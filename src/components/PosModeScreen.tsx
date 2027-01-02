import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Search,
  Scan,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Printer,
  Clock,
  CheckCircle2,
  X,
  User,
  UserCheck,
  Wallet,
  CreditCard,
  Banknote,
  Smartphone,
  Split,
  Package,
  Download,
  Share2,
  AlertTriangle,
  Percent,
  Tag,
  Utensils,
  BedDouble,
  ClipboardList,
  LogIn,
  LogOut,
  Eye,
  Sparkles,
} from 'lucide-react';
import { resolveCloudMediaUrl } from '../utils/mediaUrl';
import {
  AppSettings,
  BusinessOrder,
  BusinessProfile,
  BusinessRoom,
  BusinessWorker,
  Customer,
  FacilityAdditionalFee,
  FacilityPricingMethod,
  HospitalityVenueType,
  HotelFacility,
  InventoryProduct,
  InventoryProductVariant,
  InventorySale,
  MenuCategory,
  MenuItem,
  MenuItemVariant,
  PaymentMethod,
  PaymentSplitEntry,
  PosDraftItem,
  PosDraftOrder,
  PriceOverrideInfo,
  ProductCategory,
  ProductUnitConfig,
  Receipt,
  SalePriceTier,
  StockDisplayMode,
  ThermalPrinterDevice,
} from '../types';
import { StorageService } from '../services/storage';
import { FacilityService, formatPricingMethodLabel, formatPricingUnitShort } from '../services/facilityService';
import { OrderActor, OrderService } from '../services/orderService';
import { BluetoothPrinterService } from '../services/bluetoothPrinterService';
import { PdfGenerator } from '../services/pdfGenerator';
import { AdMobService } from '../services/admobService';
import { formatCurrency } from '../utils/currencies';
import { resolveHospitalityVenueType } from '../utils/guestHelpers';
import {
  buildCategoryDrilldownRows,
  getDescendantCategoryIds,
} from '../utils/categoryTree';

function getPosOfferPrice(basePrice: number, offerPercent?: number): {
  originalPrice: number;
  finalPrice: number;
  offerPercent: number;
  hasOffer: boolean;
} {
  const original = Number.isFinite(Number(basePrice)) ? Math.max(0, Number(basePrice)) : 0;
  const pctRaw = Number(offerPercent);
  const pct = Number.isFinite(pctRaw) && pctRaw > 0 ? Math.min(99, Math.round(pctRaw * 100) / 100) : 0;
  if (pct <= 0 || original <= 0) {
    return { originalPrice: original, finalPrice: original, offerPercent: 0, hasOffer: false };
  }
  const discounted = Math.max(0, Math.round(original * (1 - pct / 100)));
  return { originalPrice: original, finalPrice: discounted, offerPercent: pct, hasOffer: discounted < original };
}
import {
  formatOrderLocationSummary,
  getNextActionLabel,
  getNextRecommendedStatus,
  getOrderTypeDisplayLabel,
} from '../utils/orderHelpers';
import {
  allocateStockFEFO,
  calculateBatchExpiryStatus,
  findProductAndUnitByBarcode,
  formatInventoryStockLabel,
  formatQtyNumber,
  getCostPerBaseUnit,
  getDefaultSellingUnit,
  getProductBaseUnit,
  getSellableUnits,
  getUnexpiredAvailableStockBase,
  getUnitSellingPrice,
  hasProductWholesalePriceLimits,
  isMultiUnitProduct,
  pluralizeUnitName,
  roundCurrency,
  roundStockQty,
  toBaseUnits,
  validateProductSellingPrice,
} from '../utils/unitConversion';
import { useUsbBarcodeScanner } from '../hooks/useUsbBarcodeScanner';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { ReceiptLayoutRenderer } from './ReceiptLayoutRenderer';
import { ThermalPrinterSetupModal } from './BluetoothPrinterSettings';
import { SetDefaultPageButton } from './SetDefaultPageButton';
import { CreateOrderModal } from './CreateOrderModal';
import { OrderDetailModal, ORDER_STATUS_BADGE_MAP } from './OrderDetailModal';
import { FacilityUsageModal } from './FacilityUsageModal';
import { getLocalTodayIsoDate } from '../utils/staffPayroll';

const POS_PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Mobile Money',
  'Momo Pay',
  'Airtel Pay',
  'Card',
  'Bank',
  'Check',
  'Other',
];

interface PosCartItem {
  cartId: string;
  productId?: string;
  menuItemId?: string;
  facilityId?: string;
  variantId?: string;
  variantName?: string;
  itemId?: string;
  productName: string;
  image?: string;
  unitId?: string;
  unitName: string;
  conversionToBase: number;
  quantity: number;
  unitPrice: number;
  priceTier: SalePriceTier;
  size?: string;
  color?: string;
  categoryId?: string;
  categoryName?: string;
  departmentId?: string;
  departmentName?: string;
  recipeIngredients?: MenuItem['recipeIngredients'];
  preferredBatchId?: string;
  overrideReason?: string;
}

interface PosModeScreenProps {
  business: BusinessProfile;
  products: InventoryProduct[];
  productCategories: ProductCategory[];
  customers: Customer[];
  workers: BusinessWorker[];
  appSettings: AppSettings;
  stockDisplayMode: StockDisplayMode;
  canOverrideSellingPrice: boolean;
  canSelectSpecificBatch: boolean;
  defaultPriceTier: SalePriceTier;
  actorCtx: {
    actorId: string;
    actorName: string;
    actorRole?: string;
    isOwner: boolean;
  };
  onExitPos: () => void;
  onSaleCompleted: () => void;
}

export const PosModeScreen: React.FC<PosModeScreenProps> = ({
  business,
  products,
  productCategories,
  customers,
  workers,
  appSettings,
  stockDisplayMode,
  canOverrideSellingPrice,
  canSelectSpecificBatch,
  defaultPriceTier,
  actorCtx,
  onExitPos,
  onSaleCompleted,
}) => {
  const currency = business?.currency || 'UGX';
  const warnDays = appSettings.expiryWarningDays ?? 90;
  const critDays = appSettings.expiryCriticalDays ?? 30;
  const allowNegativeInventory = Boolean(appSettings.allowNegativeInventory);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [showOutOfStock, setShowOutOfStock] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'catalog' | 'cart'>('catalog');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Hospitality / Menu / Services / Rooms / Orders POS state
  const venueType: HospitalityVenueType = useMemo(() => resolveHospitalityVenueType(business), [business]);
  const [posTab, setPosTab] = useState<'stock' | 'menu' | 'services' | 'rooms' | 'orders'>('stock');
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() => StorageService.getMenuItems());
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>(() =>
    StorageService.getMenuCategories().filter((c) => c.isActive !== false)
  );
  const [hotelFacilities, setHotelFacilities] = useState<HotelFacility[]>(() =>
    StorageService.getHotelFacilities()
  );
  const [businessRooms, setBusinessRooms] = useState<BusinessRoom[]>(() => StorageService.getBusinessRooms());
  const [orders, setOrders] = useState<BusinessOrder[]>(() => StorageService.getOrders());
  const [selectedMenuCategoryId, setSelectedMenuCategoryId] = useState<string>('all');
  const [servicePricingFilter, setServicePricingFilter] = useState<'all' | FacilityPricingMethod>('all');
  const [roomStatusFilter, setRoomStatusFilter] = useState<'all' | 'available' | 'reserved' | 'occupied'>('all');
  const [orderFilter, setOrderFilter] = useState<'active' | 'pending' | 'preparing' | 'ready' | 'rooms' | 'all'>('active');
  const [menuVariantPickerItem, setMenuVariantPickerItem] = useState<MenuItem | null>(null);
  const [showCreateOrderModal, setShowCreateOrderModal] = useState(false);
  const [createOrderInitialKind, setCreateOrderInitialKind] = useState<'menu' | 'room'>('menu');
  const [createOrderInitialRoom, setCreateOrderInitialRoom] = useState<BusinessRoom | null>(null);
  const [selectedOrderForDetail, setSelectedOrderForDetail] = useState<BusinessOrder | null>(null);
  const [posOrderType, setPosOrderType] = useState<'dine_in' | 'takeaway' | 'room_service'>('dine_in');
  const [posTableNumber, setPosTableNumber] = useState('');
  const [posRoomNumber, setPosRoomNumber] = useState('');
  const [isSubmittingPosOrder, setIsSubmittingPosOrder] = useState(false);
  const [facilityUsageModal, setFacilityUsageModal] = useState<{
    open: boolean;
    facilityId?: string;
    extraFeeId?: string;
  }>({ open: false });

  // Cart & Order state
  const [cartItems, setCartItems] = useState<PosCartItem[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [servedByWorkerId, setServedByWorkerId] = useState('');
  const [discountType, setDiscountType] = useState<'fixed' | 'percentage'>('fixed');
  const [discountInput, setDiscountInput] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [showOrderOptions, setShowOrderOptions] = useState(false);
  const [showDiscountPanel, setShowDiscountPanel] = useState(false);
  const [showPaymentPicker, setShowPaymentPicker] = useState(false);
  const [hasSelectedPayment, setHasSelectedPayment] = useState(false);

  // Payment state (configured inside Cart)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    appSettings.defaultPaymentMethod || 'Cash'
  );
  const [splitPaymentEnabled, setSplitPaymentEnabled] = useState(false);
  const [paymentSplits, setPaymentSplits] = useState<PaymentSplitEntry[]>([
    { method: 'Cash', amount: 0 },
    { method: 'Mobile Money', amount: 0 },
  ]);

  // Drafts & Scanner & Receipt modals
  const [drafts, setDrafts] = useState<PosDraftOrder[]>(() => StorageService.getPosDrafts());
  const [showDraftsModal, setShowDraftsModal] = useState(false);
  const [variantPickerProduct, setVariantPickerProduct] = useState<InventoryProduct | null>(null);
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
  const [completedReceiptModal, setCompletedReceiptModal] = useState<{
    open: boolean;
    receipt?: Receipt;
    thermalPrinted?: boolean;
    thermalMessage?: string;
  }>({ open: false });
  const [printerSetupModal, setPrinterSetupModal] = useState<{
    open: boolean;
    error?: string;
    pendingReceipt?: Receipt;
  }>({ open: false });
  const [savedPrinterDevice, setSavedPrinterDevice] = useState<ThermalPrinterDevice | undefined>(() => {
    const p = StorageService.getSavedThermalPrinter();
    return p && p.id && p.id !== 'system-default' ? p : undefined;
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const orderActor: OrderActor = useMemo(
    () => ({
      staffId: actorCtx.isOwner ? undefined : actorCtx.actorId,
      staffName: actorCtx.actorName,
    }),
    [actorCtx.isOwner, actorCtx.actorId, actorCtx.actorName]
  );

  const syncHospitalityData = () => {
    setMenuItems(StorageService.getMenuItems());
    setMenuCategories(StorageService.getMenuCategories().filter((c) => c.isActive !== false));
    setHotelFacilities(StorageService.getHotelFacilities());
    setBusinessRooms(StorageService.getBusinessRooms());
    setOrders(StorageService.getOrders());
  };

  useEffect(() => {
    const syncDrafts = () => setDrafts(StorageService.getPosDrafts());
    const syncAll = () => {
      syncDrafts();
      syncHospitalityData();
    };
    window.addEventListener('brivu_inventory_changed', syncAll);
    window.addEventListener('brivu_orders_changed', syncHospitalityData);
    window.addEventListener('brivu_facilities_changed', syncHospitalityData);
    window.addEventListener('brivu_data_refreshed_menu', syncHospitalityData);
    window.addEventListener('brivu_branch_changed', syncAll);
    return () => {
      window.removeEventListener('brivu_inventory_changed', syncAll);
      window.removeEventListener('brivu_orders_changed', syncHospitalityData);
      window.removeEventListener('brivu_facilities_changed', syncHospitalityData);
      window.removeEventListener('brivu_data_refreshed_menu', syncHospitalityData);
      window.removeEventListener('brivu_branch_changed', syncAll);
    };
  }, []);

  const hasHotelOrMenuData = useMemo(
    () =>
      business.businessType === 'hotels-restaurant' ||
      menuItems.length > 0 ||
      hotelFacilities.length > 0 ||
      businessRooms.length > 0 ||
      orders.length > 0,
    [business.businessType, menuItems.length, hotelFacilities.length, businessRooms.length, orders.length]
  );

  const activeCartHasMenuItem = useMemo(
    () => cartItems.some((c) => Boolean(c.menuItemId)),
    [cartItems]
  );

  const availableMenuItems = useMemo(
    () => menuItems.filter((m) => m.isAvailable !== false),
    [menuItems]
  );

  const availableFacilities = useMemo(
    () => hotelFacilities.filter((f) => f.isAvailable !== false),
    [hotelFacilities]
  );

  const filteredFacilities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableFacilities.filter((f) => {
      if (servicePricingFilter !== 'all' && f.pricingMethod !== servicePricingFilter) return false;
      if (!q) return true;
      const pricingLabel = formatPricingMethodLabel(f.pricingMethod).toLowerCase();
      const feeMatch = (f.additionalFees || []).some((fee) =>
        fee.name.toLowerCase().includes(q)
      );
      return (
        f.name.toLowerCase().includes(q) ||
        (f.description || '').toLowerCase().includes(q) ||
        pricingLabel.includes(q) ||
        feeMatch
      );
    });
  }, [availableFacilities, servicePricingFilter, searchQuery]);

  const filteredMenuItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchingCatIds =
      selectedMenuCategoryId !== 'all' ? getDescendantCategoryIds(selectedMenuCategoryId, menuCategories) : null;
    return availableMenuItems.filter((m) => {
      if (matchingCatIds && !matchingCatIds.has(m.categoryId)) return false;
      if (!q) return true;
      const vMatch = (m.variants || []).some((v) => v.name.toLowerCase().includes(q));
      return (
        m.name.toLowerCase().includes(q) ||
        (m.categoryName || '').toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        vMatch
      );
    });
  }, [availableMenuItems, menuCategories, selectedMenuCategoryId, searchQuery]);

  const roomStatusEntries = useMemo(() => {
    const activeStatuses = new Set(['New', 'Pending', 'Assigned', 'Accepted', 'Reserved', 'Checked In']);
    return businessRooms.map((room) => {
      const roomOrders = orders.filter((o) => {
        const isRoomOrd = o.orderKind === 'room' || o.orderType === 'room_booking';
        if (!isRoomOrd || !activeStatuses.has(o.status)) return false;
        const matchId = o.roomBooking?.roomId && o.roomBooking.roomId === room.id;
        const matchNum =
          String(o.roomBooking?.roomNumber || o.roomNumber || '').trim().toLowerCase() ===
          room.roomNumber.trim().toLowerCase();
        return Boolean(matchId || matchNum);
      });
      const checkedInOrder = roomOrders.find((o) => o.status === 'Checked In') || null;
      const reservedOrder = !checkedInOrder ? roomOrders[0] || null : null;
      const status: 'occupied' | 'reserved' | 'available' = checkedInOrder
        ? 'occupied'
        : reservedOrder
        ? 'reserved'
        : 'available';
      return {
        room,
        status,
        activeOrder: checkedInOrder || reservedOrder,
      };
    });
  }, [businessRooms, orders]);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roomStatusEntries.filter(({ room, status, activeOrder }) => {
      if (roomStatusFilter !== 'all' && status !== roomStatusFilter) return false;
      if (!q) return true;
      return (
        room.roomNumber.toLowerCase().includes(q) ||
        room.name.toLowerCase().includes(q) ||
        room.roomType.toLowerCase().includes(q) ||
        (activeOrder?.customerName || '').toLowerCase().includes(q)
      );
    });
  }, [roomStatusEntries, roomStatusFilter, searchQuery]);

  const scopedOrders = useMemo(() => {
    const fullCtx = StorageService.getActiveActorContext();
    if (
      fullCtx.isOwner ||
      fullCtx.isAssignedAdmin ||
      fullCtx.permissions.viewAllOrders ||
      fullCtx.permissions.viewOrders
    ) {
      return orders;
    }
    const opId = fullCtx.actorId || actorCtx.actorId;
    return orders.filter(
      (o) =>
        o.createdByWorkerId === opId ||
        o.staffId === opId ||
        o.assignedAttendantId === opId ||
        o.claimedByWorkerId === opId
    );
  }, [orders, actorCtx.actorId]);

  const activeOrdersList = useMemo(() => {
    const closedStatuses = new Set(['Completed', 'Cancelled', 'Refunded', 'Checked Out', 'No Show']);
    return scopedOrders.filter((o) => !closedStatuses.has(o.status));
  }, [scopedOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const closedStatuses = new Set(['Completed', 'Cancelled', 'Refunded', 'Checked Out', 'No Show']);
    return [...scopedOrders]
      .filter((o) => {
        if (orderFilter === 'active' && closedStatuses.has(o.status)) return false;
        if (orderFilter === 'pending' && !['New', 'Pending', 'Assigned', 'Accepted'].includes(o.status)) return false;
        if (orderFilter === 'preparing' && o.status !== 'Preparing') return false;
        if (orderFilter === 'ready' && !['Ready', 'Served'].includes(o.status)) return false;
        if (orderFilter === 'rooms' && o.orderKind !== 'room' && o.orderType !== 'room_booking') return false;
        if (!q) return true;
        const itemMatch = (o.items || []).some((it) => it.itemName.toLowerCase().includes(q));
        return (
          (o.orderNumber || '').toLowerCase().includes(q) ||
          (o.customerName || '').toLowerCase().includes(q) ||
          (o.tableNumber || '').toLowerCase().includes(q) ||
          (o.roomNumber || o.roomBooking?.roomNumber || '').toLowerCase().includes(q) ||
          itemMatch
        );
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [scopedOrders, orderFilter, searchQuery]);

  const addMenuItemToCart = (item: MenuItem, variant?: MenuItemVariant, qtyToAdd: number = 1) => {
    const unitPrice = roundCurrency(variant ? variant.price : item.price);
    const variantId = variant?.id;
    const variantName = variant?.name;
    setCartItems((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.menuItemId === item.id && (c.variantId || '') === (variantId || '')
      );
      if (existingIdx >= 0) {
        return prev.map((c, idx) =>
          idx === existingIdx ? { ...c, quantity: roundStockQty(c.quantity + qtyToAdd) } : c
        );
      }
      return [
        ...prev,
        {
          cartId: `mcart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          menuItemId: item.id,
          productId: variant?.linkedProductId || item.linkedProductId,
          variantId,
          variantName,
          productName: item.name,
          image: item.photoUrl,
          unitId: variant?.linkedUnitId || item.linkedUnitId,
          unitName: variant?.linkedUnitName || item.linkedUnitName || 'serving',
          conversionToBase: variant?.conversionToBase || item.conversionToBase || 1,
          quantity: qtyToAdd,
          unitPrice,
          priceTier: defaultPriceTier,
          categoryId: item.categoryId,
          categoryName: item.categoryName,
          departmentId: item.departmentId,
          departmentName: item.departmentName,
          recipeIngredients: variant?.recipeIngredients || item.recipeIngredients,
        },
      ];
    });
    showToast(`Added ${item.name}${variant ? ` (${variant.name})` : ''} to cart`);
  };

  const openFacilityUsageModal = (
    facility: HotelFacility,
    fee?: FacilityAdditionalFee
  ) => {
    if (!FacilityService.canRecordUsage()) {
      showToast('You do not have permission to record facility customer usage.');
      return;
    }
    setFacilityUsageModal({
      open: true,
      facilityId: facility.id,
      extraFeeId: fee?.id,
    });
  };

  const handleQuickOrderTransition = async (order: BusinessOrder) => {
    const isRoom = order.orderKind === 'room' || order.orderType === 'room_booking';
    const nextStatus = getNextRecommendedStatus(order.status, isRoom ? 'room' : 'menu');
    if (!nextStatus) return;
    const res = await OrderService.transitionOrderStatus(order.id, nextStatus, orderActor);
    if (!res.success) {
      showToast(res.error || `Failed to update order status to ${nextStatus}`);
      return;
    }
    syncHospitalityData();
    showToast(`${order.orderNumber || 'Order'} -> ${nextStatus}`);
  };

  const handleQuickRoomCheckInOut = async (order: BusinessOrder, nextStatus: 'Checked In' | 'Checked Out') => {
    const res = await OrderService.transitionOrderStatus(order.id, nextStatus, orderActor);
    if (!res.success) {
      showToast(res.error || `Failed to update room status to ${nextStatus}`);
      return;
    }
    syncHospitalityData();
    showToast(`Room ${order.roomBooking?.roomNumber || order.roomNumber || ''} -> ${nextStatus}`);
  };

  const handlePlacePosOrder = async () => {
    const liveActor = StorageService.getActiveActorContext();
    if (!liveActor.isOwner && !StorageService.hasCurrentActorPermission('createOrders')) {
      showToast('Permission required: Add / Create Orders');
      return;
    }
    if (cartItems.length === 0 || isSubmittingPosOrder) {
      showToast('Add items to the cart before placing an order.');
      return;
    }
    if (posOrderType === 'dine_in' && !posTableNumber.trim()) {
      showToast('Please enter a table number for Dine-in orders (or switch to Takeaway).');
      return;
    }
    if (posOrderType === 'room_service' && !posRoomNumber.trim()) {
      showToast('Please select or enter a room number for Room Service.');
      return;
    }
    setIsSubmittingPosOrder(true);
    try {
      const res = await OrderService.createOrder({
        venueType,
        orderKind: 'menu',
        orderType: posOrderType,
        customerId: customerId || undefined,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        tableNumber: posOrderType === 'dine_in' ? posTableNumber.trim() : undefined,
        roomNumber: posOrderType === 'room_service' ? posRoomNumber.trim() : undefined,
        paymentMethod: hasSelectedPayment ? paymentMethod : undefined,
        discountAmount: discountAmount > 0 ? discountAmount : undefined,
        notes: orderNotes.trim() || undefined,
        actor: orderActor,
        items: cartItems.map((c) => ({
          productId: c.productId,
          menuItemId: c.menuItemId,
          categoryId: c.categoryId,
          categoryName: c.categoryName,
          departmentId: c.departmentId,
          departmentName: c.departmentName,
          itemName: c.productName,
          quantity: c.quantity,
          unitId: c.unitId,
          unitName: c.unitName,
          conversionToBase: c.conversionToBase,
          unitPrice: c.unitPrice,
          variant: c.variantName,
          recipeIngredients: c.recipeIngredients,
          photoUrl: c.image,
          priceTier: c.priceTier,
        })),
      });
      if (!res.success) {
        showToast(res.error || 'Could not place order.');
        return;
      }
      syncHospitalityData();
      resetPosOrder();
      setPosTableNumber('');
      setPosRoomNumber('');
      setPosTab('orders');
      setMobilePanel('catalog');
      showToast(`Order ${res.order?.orderNumber || ''} placed successfully!`);
    } finally {
      setIsSubmittingPosOrder(false);
    }
  };

  const getProductVariants = (prod: InventoryProduct): InventoryProductVariant[] =>
    Array.isArray(prod.variants) && prod.variants.length > 0 ? prod.variants : [];

  const getVariantAvailableBase = (variant: InventoryProductVariant): number =>
    roundStockQty(variant.quantity || 0);

  const getMainProductAvailableBase = (prod: InventoryProduct): number => {
    const vars = getProductVariants(prod);
    if (vars.length > 0) {
      if (typeof prod.mainQuantity === 'number') {
        return roundStockQty(Math.max(0, prod.mainQuantity));
      }
      return roundStockQty(prod.quantity || 0);
    }
    const hasBatches = Array.isArray(prod.batches) && prod.batches.length > 0;
    return hasBatches
      ? getUnexpiredAvailableStockBase(prod, warnDays, critDays)
      : roundStockQty(prod.quantity || 0);
  };

  const getProductAvailableBase = (prod: InventoryProduct): number => {
    const vars = getProductVariants(prod);
    if (vars.length > 0) {
      const varSum = roundStockQty(vars.reduce((sum, v) => sum + getVariantAvailableBase(v), 0));
      if (typeof prod.mainQuantity === 'number') {
        return roundStockQty(Math.max(0, prod.mainQuantity) + varSum);
      }
      return roundStockQty(Math.max(prod.quantity || 0, varSum));
    }
    const hasBatches = Array.isArray(prod.batches) && prod.batches.length > 0;
    return hasBatches
      ? getUnexpiredAvailableStockBase(prod, warnDays, critDays)
      : roundStockQty(prod.quantity || 0);
  };

  const getCartReservedBaseForProduct = (productId: string, excludeCartId?: string): number => {
    return roundStockQty(
      cartItems.reduce((sum, item) => {
        if (item.productId !== productId || item.cartId === excludeCartId) return sum;
        return sum + toBaseUnits(item.quantity, item.conversionToBase);
      }, 0)
    );
  };

  const getCartReservedBaseForMainProduct = (productId: string, excludeCartId?: string): number => {
    return roundStockQty(
      cartItems.reduce((sum, item) => {
        if (item.productId !== productId || item.variantId || item.cartId === excludeCartId) return sum;
        return sum + toBaseUnits(item.quantity, item.conversionToBase);
      }, 0)
    );
  };

  const getCartReservedBaseForVariant = (
    productId: string,
    variantId: string,
    excludeCartId?: string
  ): number => {
    return roundStockQty(
      cartItems.reduce((sum, item) => {
        if (item.productId !== productId || item.variantId !== variantId || item.cartId === excludeCartId) return sum;
        return sum + toBaseUnits(item.quantity, item.conversionToBase);
      }, 0)
    );
  };

  // In-stock catalog sorted cleanly
  const catalogProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchingCatIds =
      selectedCategoryId !== 'all' ? getDescendantCategoryIds(selectedCategoryId, productCategories) : null;
    return products.filter((p) => {
      const availBase = getProductAvailableBase(p);
      if (!showOutOfStock && availBase <= 0) return false;
      if (matchingCatIds && !matchingCatIds.has(p.categoryId || '')) return false;
      if (!q) return true;
      const unitBarcodeMatch = (p.unitConfigs || []).some((u) =>
        String(u.barcode || '').toLowerCase().includes(q)
      );
      const variantMatch = (p.variants || []).some(
        (v) =>
          v.name.toLowerCase().includes(q) ||
          String(v.itemId || '').toLowerCase().includes(q) ||
          String(v.barcode || '').toLowerCase().includes(q) ||
          String(v.color || '').toLowerCase().includes(q)
      );
      const catName = productCategories.find((c) => c.id === p.categoryId)?.name?.toLowerCase() || '';
      return (
        p.name.toLowerCase().includes(q) ||
        String(p.itemId || '').toLowerCase().includes(q) ||
        String(p.barcode || '').toLowerCase().includes(q) ||
        String(p.color || '').toLowerCase().includes(q) ||
        (p.sizes || []).some((s) => s.toLowerCase().includes(q)) ||
        catName.includes(q) ||
        unitBarcodeMatch ||
        variantMatch
      );
    });
  }, [products, productCategories, searchQuery, selectedCategoryId, showOutOfStock, warnDays, critDays]);

  const inStockCount = useMemo(
    () => products.filter((p) => getProductAvailableBase(p) > 0).length,
    [products, warnDays, critDays]
  );

  // Totals math
  const subtotal = useMemo(
    () => roundCurrency(cartItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)),
    [cartItems]
  );
  const parsedDiscountVal = Math.max(0, parseFloat(discountInput) || 0);
  const discountAmount = useMemo(() => {
    if (parsedDiscountVal <= 0 || subtotal <= 0) return 0;
    if (discountType === 'percentage') {
      return roundCurrency(Math.min(subtotal, (subtotal * Math.min(100, parsedDiscountVal)) / 100));
    }
    return roundCurrency(Math.min(subtotal, parsedDiscountVal));
  }, [parsedDiscountVal, discountType, subtotal]);
  const grandTotal = useMemo(() => roundCurrency(Math.max(0, subtotal - discountAmount)), [subtotal, discountAmount]);
  const totalUnitsCount = useMemo(
    () => roundStockQty(cartItems.reduce((sum, i) => sum + i.quantity, 0)),
    [cartItems]
  );

  const splitTotalPaid = useMemo(
    () => roundCurrency(paymentSplits.reduce((sum, s) => sum + Math.max(0, Number(s.amount) || 0), 0)),
    [paymentSplits]
  );
  const splitBalanceDelta = useMemo(
    () => roundCurrency(splitTotalPaid - grandTotal),
    [splitTotalPaid, grandTotal]
  );

  const addVariantToCart = (
    prod: InventoryProduct,
    variant: InventoryProductVariant,
    qtyToAdd: number = 1
  ) => {
    const unitName = variant.unit || getProductBaseUnit(prod) || 'pcs';
    const rawVarPrice = roundCurrency(variant.sellingPrice || 0);
    const unitPrice = getPosOfferPrice(rawVarPrice, prod.offerPercent).finalPrice;
    const availBase = getVariantAvailableBase(variant);
    const alreadyInCart = getCartReservedBaseForVariant(prod.id, variant.id);
    const allowNeg = Boolean(allowNegativeInventory || prod.allowNegativeStock || variant.allowNegativeStock);

    if (!allowNeg && roundStockQty(availBase - (alreadyInCart + qtyToAdd)) < -1e-6) {
      showToast(
        `Insufficient stock for "${prod.name} (${variant.name})". Available: ${formatQtyNumber(availBase)} ${unitName}`
      );
      return;
    }

    setCartItems((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.productId === prod.id && (c.variantId || '') === variant.id
      );
      if (existingIdx >= 0) {
        return prev.map((c, idx) =>
          idx === existingIdx ? { ...c, quantity: roundStockQty(c.quantity + qtyToAdd) } : c
        );
      }
      return [
        ...prev,
        {
          cartId: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: prod.id,
          variantId: variant.id,
          variantName: variant.name,
          itemId: variant.itemId || prod.itemId,
          productName: prod.name,
          image: variant.image || prod.image,
          unitId: 'unit-base',
          unitName,
          conversionToBase: 1,
          quantity: qtyToAdd,
          unitPrice,
          priceTier: defaultPriceTier,
          color: variant.color || prod.color || undefined,
          categoryId: prod.categoryId,
        },
      ];
    });
    showToast(`Added ${prod.name} (${variant.name}) to cart`);
  };

  const addMainProductToCartDirect = (
    prod: InventoryProduct,
    preferredUnit?: ProductUnitConfig,
    qtyToAdd: number = 1
  ) => {
    const sellable = getSellableUnits(prod);
    const chosenUnit =
      preferredUnit ||
      getDefaultSellingUnit(prod) ||
      sellable[0] || {
        id: 'unit-base',
        unitName: getProductBaseUnit(prod),
        conversionToBase: 1,
        costPrice: getCostPerBaseUnit(prod),
        sellingPrice: prod.sellingPrice || 0,
      };

    const conv = chosenUnit.conversionToBase && chosenUnit.conversionToBase > 0 ? chosenUnit.conversionToBase : 1;
    const unitName = chosenUnit.unitName || getProductBaseUnit(prod);
    const rawUnitPrice = getUnitSellingPrice(prod, chosenUnit);
    const unitPrice = getPosOfferPrice(rawUnitPrice, prod.offerPercent).finalPrice;
    const neededBaseToAdd = toBaseUnits(qtyToAdd, conv);
    const availBase = getMainProductAvailableBase(prod);
    const alreadyInCartBase = getCartReservedBaseForMainProduct(prod.id);
    const allowNeg = Boolean(allowNegativeInventory || prod.allowNegativeStock);

    if (!allowNeg && roundStockQty(availBase - (alreadyInCartBase + neededBaseToAdd)) < -1e-6) {
      showToast(
        `Insufficient stock for "${prod.name}". Available: ${formatInventoryStockLabel(prod, stockDisplayMode, availBase)}`
      );
      return;
    }

    setCartItems((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.productId === prod.id && !c.variantId && (c.unitId || c.unitName) === (chosenUnit.id || unitName)
      );
      if (existingIdx >= 0) {
        return prev.map((c, idx) =>
          idx === existingIdx ? { ...c, quantity: roundStockQty(c.quantity + qtyToAdd) } : c
        );
      }
      return [
        ...prev,
        {
          cartId: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: prod.id,
          itemId: prod.itemId,
          productName: prod.name,
          image: prod.image,
          unitId: chosenUnit.id,
          unitName,
          conversionToBase: conv,
          quantity: qtyToAdd,
          unitPrice,
          priceTier: defaultPriceTier,
          size: prod.sizes && prod.sizes.length === 1 ? prod.sizes[0] : undefined,
          color: prod.color || undefined,
          categoryId: prod.categoryId,
        },
      ];
    });
    showToast(`Added ${prod.name} (${unitName}) to cart`);
  };

  const addProductToCart = (
    prod: InventoryProduct,
    preferredUnit?: ProductUnitConfig,
    qtyToAdd: number = 1
  ) => {
    const vars = getProductVariants(prod);
    if (vars.length > 0) {
      setVariantPickerProduct(prod);
      return;
    }
    addMainProductToCartDirect(prod, preferredUnit, qtyToAdd);
  };

  const handleScanCode = (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    const match = findProductAndUnitByBarcode(products, clean);
    if (match?.matchedVariant && match.product) {
      addVariantToCart(match.product, match.matchedVariant, 1);
      return;
    }
    if (match?.product) {
      addProductToCart(match.product, match.matchedUnit, 1);
      return;
    }
    const lower = clean.toLowerCase();
    for (const p of products) {
      const vMatch = (p.variants || []).find(
        (v) =>
          String(v.barcode || '').toLowerCase() === lower ||
          String(v.itemId || '').toLowerCase() === lower
      );
      if (vMatch) {
        addVariantToCart(p, vMatch, 1);
        return;
      }
    }
    const byId = products.find(
      (p) =>
        String(p.itemId || '').toLowerCase() === lower ||
        String(p.barcode || '').toLowerCase() === lower
    );
    if (byId) {
      addProductToCart(byId, undefined, 1);
      return;
    }
    showToast(`No stocked product found matching barcode #${clean}`);
  };

  useUsbBarcodeScanner({
    enabled: !isBarcodeScannerOpen && !showDraftsModal && !completedReceiptModal.open && !variantPickerProduct,
    onScan: handleScanCode,
  });

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const clean = searchQuery.trim();
    if (!clean) return;
    const match = findProductAndUnitByBarcode(products, clean);
    if (match?.matchedVariant && match.product) {
      e.preventDefault();
      addVariantToCart(match.product, match.matchedVariant, 1);
      setSearchQuery('');
      return;
    }
    const exactIdMatch =
      match?.product ||
      products.find(
        (p) =>
          String(p.itemId || '').toLowerCase() === clean.toLowerCase() ||
          String(p.barcode || '').toLowerCase() === clean.toLowerCase() ||
          p.name.toLowerCase() === clean.toLowerCase()
      );
    if (exactIdMatch) {
      e.preventDefault();
      addProductToCart(exactIdMatch, match?.matchedUnit, 1);
      setSearchQuery('');
    }
  };

  const updateCartItemQuantity = (cartId: string, nextQtyRaw: number) => {
    const validQty = roundStockQty(nextQtyRaw);
    if (!Number.isFinite(validQty) || validQty <= 0) {
      setCartItems((prev) => prev.filter((c) => c.cartId !== cartId));
      return;
    }
    const target = cartItems.find((c) => c.cartId === cartId);
    if (!target) return;
    const prod = target.productId ? products.find((p) => p.id === target.productId) : undefined;
    if (prod) {
      if (target.variantId) {
        const matchedVariant = getProductVariants(prod).find((v) => v.id === target.variantId);
        if (matchedVariant) {
          const availVar = getVariantAvailableBase(matchedVariant);
          const otherReservedVar = getCartReservedBaseForVariant(prod.id, target.variantId, cartId);
          const allowNegVar = Boolean(
            allowNegativeInventory || prod.allowNegativeStock || matchedVariant.allowNegativeStock
          );
          if (!allowNegVar && roundStockQty(availVar - (otherReservedVar + validQty)) < -1e-6) {
            showToast(
              `Max available for "${prod.name} (${matchedVariant.name})": ${formatQtyNumber(availVar)} ${target.unitName}`
            );
            return;
          }
        }
      } else {
        const hasVars = getProductVariants(prod).length > 0;
        const availBase = hasVars ? getMainProductAvailableBase(prod) : getProductAvailableBase(prod);
        const otherReservedBase = hasVars
          ? getCartReservedBaseForMainProduct(prod.id, cartId)
          : getCartReservedBaseForProduct(prod.id, cartId);
        const neededBase = toBaseUnits(validQty, target.conversionToBase);
        const allowNeg = Boolean(allowNegativeInventory || prod.allowNegativeStock);
        if (!allowNeg && roundStockQty(availBase - (otherReservedBase + neededBase)) < -1e-6) {
          showToast(
            `Max available for "${prod.name}": ${formatInventoryStockLabel(prod, stockDisplayMode, availBase)}`
          );
          return;
        }
      }
    }
    setCartItems((prev) => prev.map((c) => (c.cartId === cartId ? { ...c, quantity: validQty } : c)));
  };

  const handleChangeCartItemUnit = (cartId: string, unitId: string) => {
    const item = cartItems.find((c) => c.cartId === cartId);
    if (!item || !item.productId || item.variantId) return;
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) return;
    const units = getSellableUnits(prod);
    const chosen = units.find((u) => u.id === unitId);
    if (!chosen) return;
    const conv = chosen.conversionToBase > 0 ? chosen.conversionToBase : 1;
    const availBase = getProductAvailableBase(prod);
    const otherReservedBase = getCartReservedBaseForProduct(prod.id, cartId);
    const allowNeg = Boolean(allowNegativeInventory || prod.allowNegativeStock);
    if (!allowNeg && roundStockQty(availBase - (otherReservedBase + toBaseUnits(item.quantity, conv))) < -1e-6) {
      showToast(`Not enough stock for ${item.quantity} ${chosen.unitName}.`);
      return;
    }
    setCartItems((prev) =>
      prev.map((c) =>
        c.cartId === cartId
          ? {
              ...c,
              unitId: chosen.id,
              unitName: chosen.unitName,
              conversionToBase: conv,
              unitPrice: getUnitSellingPrice(prod, chosen),
            }
          : c
      )
    );
  };

  const handleSaveDraft = () => {
    if (cartItems.length === 0) {
      showToast('Add at least one product to cart before saving a draft.');
      return;
    }
    const nowIso = new Date().toISOString();
    const servedWorker = servedByWorkerId ? workers.find((w) => w.id === servedByWorkerId) : undefined;
    const draftItems: PosDraftItem[] = cartItems.map((c) => {
      const prod = c.productId ? products.find((p) => p.id === c.productId) : undefined;
      const matchedVariant = c.variantId && prod ? getProductVariants(prod).find((v) => v.id === c.variantId) : undefined;
      return {
        id: c.cartId,
        productId: c.productId,
        variantId: c.variantId,
        variantName: c.variantName,
        itemId: c.itemId,
        productName: c.productName,
        quantity: c.quantity,
        unitId: c.unitId,
        unitName: c.unitName,
        conversionToBase: c.conversionToBase,
        costPerBaseUnit: matchedVariant ? (matchedVariant.costPrice || 0) : prod ? getCostPerBaseUnit(prod) : 0,
        sellingPrice: c.unitPrice,
        totalPrice: roundCurrency(c.unitPrice * c.quantity),
        size: c.size,
        color: c.color,
        categoryId: c.categoryId,
        priceTier: c.priceTier,
        preferredBatchId: c.preferredBatchId,
      };
    });

    const draft: PosDraftOrder = {
      id: activeDraftId || `pos-draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: customerName.trim()
        ? `${customerName.trim()} (${cartItems.length} item${cartItems.length === 1 ? '' : 's'})`
        : `Draft #${(drafts.length + 1).toString().padStart(2, '0')} (${cartItems.length} item${cartItems.length === 1 ? '' : 's'})`,
      items: draftItems,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      customerId: customerId || undefined,
      servedByWorkerId: servedWorker?.id,
      servedByName: servedWorker?.name,
      discountType,
      discountValue: parsedDiscountVal || undefined,
      notes: orderNotes.trim() || undefined,
      paymentMethod,
      splitPaymentEnabled,
      paymentSplits: splitPaymentEnabled ? paymentSplits : undefined,
      date: getLocalTodayIsoDate(),
      createdAt:
        activeDraftId
          ? drafts.find((d) => d.id === activeDraftId)?.createdAt || nowIso
          : nowIso,
      updatedAt: nowIso,
    };

    StorageService.savePosDraft(draft);
    setDrafts(StorageService.getPosDrafts());
    resetPosOrder();
    showToast('Order saved to drafts! You can resume and complete it anytime.');
  };

  const handleLoadDraft = (draft: PosDraftOrder) => {
    const loadedCart: PosCartItem[] = (draft.items || []).map((item) => {
      const prod = item.productId ? products.find((p) => p.id === item.productId) : undefined;
      const matchedVariant = item.variantId && prod ? getProductVariants(prod).find((v) => v.id === item.variantId) : undefined;
      return {
        cartId: item.id || `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: item.productId,
        variantId: item.variantId,
        variantName: item.variantName || matchedVariant?.name,
        itemId: item.itemId || matchedVariant?.itemId || prod?.itemId,
        productName: item.productName,
        image: matchedVariant?.image || prod?.image,
        unitId: item.unitId,
        unitName: item.unitName || matchedVariant?.unit || (prod ? getProductBaseUnit(prod) : 'pcs'),
        conversionToBase: item.conversionToBase || 1,
        quantity: item.quantity,
        unitPrice: item.sellingPrice,
        priceTier: item.priceTier || defaultPriceTier,
        size: item.size,
        color: item.color,
        categoryId: item.categoryId,
        preferredBatchId: item.preferredBatchId,
      };
    });
    setCartItems(loadedCart);
    setActiveDraftId(draft.id);
    setCustomerName(draft.customerName || '');
    setCustomerPhone(draft.customerPhone || '');
    setCustomerId(draft.customerId || '');
    setServedByWorkerId(draft.servedByWorkerId || '');
    setDiscountType(draft.discountType || 'fixed');
    setDiscountInput(draft.discountValue ? String(draft.discountValue) : '');
    setShowDiscountPanel(Boolean(draft.discountValue && draft.discountValue > 0));
    setOrderNotes(draft.notes || '');
    setPaymentMethod(draft.paymentMethod || 'Cash');
    setSplitPaymentEnabled(Boolean(draft.splitPaymentEnabled));
    setHasSelectedPayment(Boolean(draft.paymentMethod || draft.splitPaymentEnabled));
    if (Array.isArray(draft.paymentSplits) && draft.paymentSplits.length > 0) {
      setPaymentSplits(draft.paymentSplits);
    }
    setShowDraftsModal(false);
    setMobilePanel('cart');
    showToast('Draft loaded into cart');
  };

  const handleDeleteDraft = (id: string) => {
    StorageService.deletePosDraft(id);
    setDrafts(StorageService.getPosDrafts());
    if (activeDraftId === id) {
      setActiveDraftId(null);
    }
    showToast('Draft deleted');
  };

  const resetPosOrder = () => {
    setCartItems([]);
    setActiveDraftId(null);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerId('');
    setServedByWorkerId('');
    setDiscountType('fixed');
    setDiscountInput('');
    setShowDiscountPanel(false);
    setShowPaymentPicker(false);
    setHasSelectedPayment(false);
    setOrderNotes('');
    setPaymentMethod(appSettings.defaultPaymentMethod || 'Cash');
    setSplitPaymentEnabled(false);
    setPaymentSplits([
      { method: 'Cash', amount: 0 },
      { method: 'Mobile Money', amount: 0 },
    ]);
    setMobilePanel('catalog');
  };

  const handleCompleteAndPrint = async () => {
    const liveActor = StorageService.getActiveActorContext();
    if (!liveActor.isOwner && !StorageService.hasCurrentActorPermission('createSales')) {
      showToast('Permission required: Add Sales');
      return;
    }
    if (cartItems.length === 0) {
      showToast('Cart is empty. Add products before completing the order.');
      return;
    }

    // 1. Validate combined stock & price limits for every item (per product + optional variant)
    const productDemandMap = new Map<string, { productId: string; variantId?: string; totalBaseNeeded: number }>();
    for (const item of cartItems) {
      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        showToast(`Invalid quantity for "${item.productName}".`);
        return;
      }
      if (item.productId) {
        const key = `${item.productId}::${item.variantId || ''}`;
        const prevEntry = productDemandMap.get(key);
        const addedBase = toBaseUnits(item.quantity, item.conversionToBase);
        productDemandMap.set(key, {
          productId: item.productId,
          variantId: item.variantId,
          totalBaseNeeded: roundStockQty((prevEntry?.totalBaseNeeded || 0) + addedBase),
        });
      }
    }

    for (const entry of productDemandMap.values()) {
      const check = StorageService.validateSaleStockAvailability(
        entry.productId,
        entry.totalBaseNeeded,
        1,
        0,
        undefined,
        entry.variantId
      );
      if (!check.ok) {
        showToast(check.error || 'Insufficient stock for one or more cart items.');
        return;
      }
    }

    const activeSplits: PaymentSplitEntry[] | undefined = splitPaymentEnabled
      ? paymentSplits
          .filter((s) => Number(s.amount) > 0)
          .map((s) => ({ method: s.method, amount: roundCurrency(Number(s.amount) || 0) }))
      : undefined;

    if (splitPaymentEnabled) {
      if (!activeSplits || activeSplits.length === 0) {
        showToast('Enter payment amounts for your split payment methods.');
        return;
      }
      if (splitTotalPaid + 0.01 < grandTotal) {
        showToast(
          `Split payment total (${formatCurrency(splitTotalPaid, currency)}) is less than Order Total (${formatCurrency(grandTotal, currency)}).`
        );
        return;
      }
    }

    // Determine price overrides & validation
    const overridePayloads: {
      item: PosCartItem;
      prod: InventoryProduct;
      info: PriceOverrideInfo;
    }[] = [];

    for (const item of cartItems) {
      const prod = item.productId ? products.find((p) => p.id === item.productId) : undefined;
      if (!prod) continue;
      const priceCheck = validateProductSellingPrice({
        product: prod,
        enteredUnitPrice: item.unitPrice,
        priceTier: item.priceTier,
        conversionToBase: item.conversionToBase,
        canOverride: canOverrideSellingPrice,
        currency,
        unitName: item.unitName,
      });
      if (!priceCheck.ok) {
        showToast(priceCheck.error || `Check price for "${item.productName}".`);
        return;
      }
      if (priceCheck.isOverride) {
        const officialUnit =
          getSellableUnits(prod).find((u) => u.id === item.unitId) || getDefaultSellingUnit(prod);
        overridePayloads.push({
          item,
          prod,
          info: {
            overridden: true,
            priceTier: item.priceTier,
            minAllowed: priceCheck.min,
            maxAllowed: priceCheck.max,
            officialPrice: getUnitSellingPrice(prod, officialUnit),
            overriddenById: actorCtx.actorId,
            overriddenByName: actorCtx.actorName,
            overriddenAt: new Date().toISOString(),
            reason: item.overrideReason?.trim() || 'POS Sale Override',
          },
        });
      }
    }

    const servedWorker = servedByWorkerId ? workers.find((w) => w.id === servedByWorkerId) : undefined;
    const todayStr = getLocalTodayIsoDate();
    const nowIso = new Date().toISOString();
    const primaryPaymentMethod: PaymentMethod =
      activeSplits && activeSplits.length > 0
        ? [...activeSplits].sort((a, b) => b.amount - a.amount)[0].method
        : paymentMethod;

    const amountPaid = splitPaymentEnabled ? splitTotalPaid : grandTotal;
    const balance = roundCurrency(amountPaid - grandTotal);

    const receiptNumber = StorageService.generateReceiptNumber();
    const receiptId = `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const discountRatio = subtotal > 0 ? discountAmount / subtotal : 0;

    // 2. Record each item in InventorySale (deducts stock, logs stock movement, syncs staff sales & batches)
    const appliedDeductions: NonNullable<Receipt['appliedStockDeductions']> = [];
    for (const item of cartItems) {
      const prod = item.productId ? products.find((p) => p.id === item.productId) : undefined;
      const matchedVariant = item.variantId && prod ? getProductVariants(prod).find((v) => v.id === item.variantId) : undefined;
      const lineGross = roundCurrency(item.unitPrice * item.quantity);
      const lineDiscount = roundCurrency(lineGross * discountRatio);
      const lineNetTotal = roundCurrency(Math.max(0, lineGross - lineDiscount));
      const baseUnitsDeducted = toBaseUnits(item.quantity, item.conversionToBase);
      const variantLabel = item.variantName || matchedVariant?.name;
      const variantSuffix = variantLabel ? ` (${variantLabel})` : '';
      const sizeSuffix = item.size ? ` (Size: ${item.size})` : '';
      const matchedOverride = overridePayloads.find((o) => o.item.cartId === item.cartId)?.info;

      const costPerBase = matchedVariant
        ? roundCurrency(matchedVariant.costPrice || 0)
        : prod
        ? getCostPerBaseUnit(prod)
        : 0;
      const recordedSale: InventorySale = StorageService.recordInventorySale({
        productId: prod?.id,
        variantId: item.variantId,
        variantName: variantLabel,
        itemId: item.itemId || matchedVariant?.itemId || prod?.itemId,
        productName: `${item.productName}${variantSuffix}${sizeSuffix}`,
        quantity: item.quantity,
        unitId: item.unitId,
        unitName: item.unitName,
        conversionToBase: item.conversionToBase,
        baseUnitsDeducted,
        costPerBaseUnit: costPerBase,
        size: item.size,
        color: item.color,
        costPrice: roundCurrency(costPerBase * item.conversionToBase),
        sellingPrice: item.unitPrice,
        totalPrice: lineNetTotal,
        profit: roundCurrency(lineNetTotal - baseUnitsDeducted * costPerBase),
        priceTier: prod ? item.priceTier : undefined,
        priceOverride: matchedOverride,
        customerName: customerName.trim() || undefined,
        servedByWorkerId: servedWorker?.id || undefined,
        servedByName: servedWorker?.name || undefined,
        categoryId: item.categoryId || prod?.categoryId,
        date: todayStr,
        preferredBatchId: canSelectSpecificBatch ? item.preferredBatchId : undefined,
        paymentMethod: primaryPaymentMethod,
        paymentSplits: activeSplits,
        receiptId,
        receiptNumber,
      });

      if (matchedOverride && prod) {
        StorageService.recordPriceOverride({
          source: 'sale',
          referenceId: recordedSale.id,
          referenceNumber: receiptNumber,
          productId: prod.id,
          productName: prod.name,
          unitName: item.unitName,
          conversionToBase: item.conversionToBase,
          quantity: item.quantity,
          priceTier: item.priceTier,
          enteredUnitPrice: item.unitPrice,
          minAllowed: matchedOverride.minAllowed,
          maxAllowed: matchedOverride.maxAllowed,
          officialPrice: matchedOverride.officialPrice,
          actorId: actorCtx.actorId,
          actorName: actorCtx.actorName,
          actorRole: actorCtx.actorRole,
          isOwner: actorCtx.isOwner,
          reason: matchedOverride.reason,
        });
      }

      if (prod) {
        appliedDeductions.push({
          productId: prod.id,
          productName: prod.name,
          unitName: item.unitName,
          unitQuantity: item.quantity,
          baseUnitsDeducted,
          batchAllocations: recordedSale.batchAllocations,
        });
      }
    }

    // 3. Create & save customer Receipt (skip duplicate stock deduction)
    const splitNote =
      activeSplits && activeSplits.length > 1
        ? `Split Payment: ${activeSplits
            .map((s) => `${s.method} ${formatCurrency(s.amount, currency)}`)
            .join(' + ')}`
        : '';
    const combinedNotes = [orderNotes.trim(), splitNote].filter(Boolean).join(' · ') || undefined;

    const receipt: Receipt = {
      id: receiptId,
      currency,
      documentType: 'receipt',
      receiptNumber,
      createdAt: nowIso,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      servedByWorkerId: servedWorker?.id || undefined,
      servedByName: servedWorker?.name || undefined,
      items: cartItems.map((item) => ({
        id: item.cartId,
        name: `${item.productName}${item.variantName ? ` (${item.variantName})` : ''}${item.size ? ` (${item.size})` : ''}`,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        subtotal: roundCurrency(item.unitPrice * item.quantity),
        inventoryProductId: item.productId,
        unitId: item.unitId,
        unitName: item.unitName,
        conversionToBase: item.conversionToBase,
        baseUnitsDeducted: toBaseUnits(item.quantity, item.conversionToBase),
        priceTier: item.priceTier,
      })),
      subtotal,
      discount: parsedDiscountVal,
      discountType,
      discountAmount,
      total: grandTotal,
      amountPaid,
      balance,
      paymentStatus: 'paid',
      paymentMethod: primaryPaymentMethod,
      paymentSplits: activeSplits,
      notes: combinedNotes,
      nonReturnable: true,
      template: appSettings.defaultTemplate || 'modern',
      businessSnapshot: { ...business, currency },
      appliedStockDeductions: appliedDeductions,
    };

    StorageService.saveReceipt(receipt, { skipStockDeduction: true });
    StorageService.advanceReceiptSequence();

    if (activeDraftId) {
      StorageService.deletePosDraft(activeDraftId);
      setDrafts(StorageService.getPosDrafts());
    }

    onSaleCompleted();
    AdMobService.showInterstitial('pos_sale_completed');

    showToast(`Order #${receiptNumber} completed successfully!`);

    setCompletedReceiptModal({
      open: true,
      receipt,
      thermalPrinted: false,
      thermalMessage: undefined,
    });
    resetPosOrder();
  };

  const handlePrintFromCompletedModal = async (
    overridePrinter?: ThermalPrinterDevice,
    explicitReceipt?: Receipt
  ) => {
    const rec = explicitReceipt || completedReceiptModal.receipt;
    if (!rec) return;
    const rawPrinter = overridePrinter || StorageService.getSavedThermalPrinter();
    const savedPrinter =
      rawPrinter && rawPrinter.id && rawPrinter.id !== 'system-default' ? rawPrinter : undefined;

    if (!savedPrinter) {
      setPrinterSetupModal({
        open: true,
        error: 'No thermal printer connected. Connect a Bluetooth, USB cable, or Wi-Fi/LAN thermal printer to print.',
        pendingReceipt: rec,
      });
      return;
    }

    showToast(`Sending receipt to ${savedPrinter.name}...`);
    try {
      const res = await BluetoothPrinterService.printReceipt(savedPrinter, rec);
      if (res.success) {
        showToast(res.message || `Printed to ${savedPrinter.name}!`);
        setCompletedReceiptModal((prev) =>
          prev.receipt?.id === rec.id
            ? { ...prev, thermalPrinted: true, thermalMessage: res.message || `Printed to ${savedPrinter.name}` }
            : prev
        );
        return;
      }
      setPrinterSetupModal({
        open: true,
        error: res.message || `Failed to print to ${savedPrinter.name}. Check Bluetooth, USB, or Wi-Fi/LAN connection.`,
        pendingReceipt: rec,
      });
    } catch (err: any) {
      setPrinterSetupModal({
        open: true,
        error: err?.message || `Failed to print to ${savedPrinter.name}. Check Bluetooth, USB, or Wi-Fi/LAN connection.`,
        pendingReceipt: rec,
      });
    }
  };

  const receiptDisplayPaymentMethod = (rec: Receipt): string => {
    if (Array.isArray(rec.paymentSplits) && rec.paymentSplits.length > 1) {
      return rec.paymentSplits
        .map((s) => `${s.method} (${formatCurrency(s.amount, rec.currency || currency)})`)
        .join(' + ');
    }
    return rec.paymentMethod || 'Cash';
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden">
      {/* Toast */}
      {toastMessage &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[99999] pointer-events-none px-4">
            <div className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold shadow-xl border border-emerald-500/40 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{toastMessage}</span>
            </div>
          </div>,
          document.body
        )}

      {/* TOP BAR (Minimal POS header — hides all other app features) */}
      <header className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            id="btn-pos-exit"
            type="button"
            onClick={onExitPos}
            className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 shrink-0 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="whitespace-nowrap">Exit POS</span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <SetDefaultPageButton
            variant="light"
            compact
            config={{
              screen: 'inventory',
              inventoryCategory: 'products',
              inventoryTab: 'sales',
              isPosMode: true,
              label: 'POS Page',
            }}
          />
          <button
            id="btn-pos-printer-setup"
            type="button"
            onClick={() => setPrinterSetupModal({ open: true })}
            title={
              savedPrinterDevice
                ? `Connected: ${savedPrinterDevice.name} (Bluetooth / USB / Wi-Fi / LAN)`
                : 'Connect Thermal Printer (Bluetooth / USB / Wi-Fi / LAN)'
            }
            className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
              savedPrinterDevice
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline max-w-[110px] truncate">
              {savedPrinterDevice ? savedPrinterDevice.name : 'Printer'}
            </span>
          </button>

          {/* Mobile view switch between Catalog and Cart */}
          <div className="flex lg:hidden items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setMobilePanel('catalog')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                mobilePanel === 'catalog'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Items
            </button>
            <button
              type="button"
              onClick={() => setMobilePanel('cart')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
                mobilePanel === 'cart'
                  ? 'bg-[#0E6A33] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span className="tabular-nums">Cart ({totalUnitsCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN WORKSPACE: CATALOG LEFT + CART RIGHT */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_420px] xl:grid-cols-[1fr_460px] overflow-hidden">
        {/* LEFT COLUMN: SEARCH, SCAN BARCODE & STOCK / MENU / ROOMS / ORDERS */}
        <section
          className={`flex-col min-h-0 bg-slate-50 dark:bg-slate-950 ${
            mobilePanel === 'catalog' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Search + Mode Tabs + Filters */}
          <div className="shrink-0 p-3 sm:p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            {hasHotelOrMenuData && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setPosTab('stock');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition border ${
                    posTab === 'stock'
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Stock ({inStockCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPosTab('menu');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition border ${
                    posTab === 'menu'
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Utensils className="w-3.5 h-3.5" />
                  <span>Menu ({availableMenuItems.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPosTab('services');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition border ${
                    posTab === 'services'
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Services ({availableFacilities.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPosTab('rooms');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition border ${
                    posTab === 'rooms'
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <BedDouble className="w-3.5 h-3.5" />
                  <span>Rooms ({businessRooms.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPosTab('orders');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition border ${
                    posTab === 'orders'
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Orders ({activeOrdersList.length})</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  id="input-pos-search"
                  data-usb-scanner-target="true"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={posTab === 'stock' ? handleSearchKeyDown : undefined}
                  placeholder={
                    posTab === 'menu'
                      ? 'Search menu item, drink, or category...'
                      : posTab === 'services'
                      ? 'Search pool, spa, sauna, gym, or service...'
                      : posTab === 'rooms'
                      ? 'Search room number, name, or guest...'
                      : posTab === 'orders'
                      ? 'Search order #, table, room, or guest...'
                      : 'Search product name, #ID, or scan barcode...'
                  }
                  className="w-full pl-10 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E6A33]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {posTab === 'orders' ? (
                <button
                  type="button"
                  onClick={() => {
                    setCreateOrderInitialKind('menu');
                    setCreateOrderInitialRoom(null);
                    setShowCreateOrderModal(true);
                  }}
                  className="h-10 px-3.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-xs active:scale-95 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Order</span>
                </button>
              ) : posTab === 'rooms' ? (
                <button
                  type="button"
                  onClick={() => {
                    setCreateOrderInitialKind('room');
                    setCreateOrderInitialRoom(null);
                    setShowCreateOrderModal(true);
                  }}
                  className="h-10 px-3.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-xs active:scale-95 transition cursor-pointer"
                >
                  <BedDouble className="w-4 h-4" />
                  <span>Book Room</span>
                </button>
              ) : posTab === 'services' ? null : (
                <button
                  id="btn-pos-scan-barcode"
                  type="button"
                  onClick={() => setIsBarcodeScannerOpen(true)}
                  className="h-10 px-3.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-xs active:scale-95 transition cursor-pointer"
                >
                  <Scan className="w-4 h-4" />
                  <span>Scan Barcode</span>
                </button>
              )}
            </div>

            {/* Tab-specific Filter Pills */}
            {posTab === 'stock' && (() => {
              const stockRows = buildCategoryDrilldownRows(selectedCategoryId, productCategories);
              const getStockCatStats = (catId: string) => {
                const ids = getDescendantCategoryIds(catId, productCategories);
                let count = 0;
                let qty = 0;
                for (const p of products) {
                  if (p.categoryId && ids.has(p.categoryId)) {
                    const avail = getProductAvailableBase(p);
                    if (!showOutOfStock && avail <= 0) continue;
                    count += 1;
                    qty += Math.max(0, avail);
                  }
                }
                return { count, qty: Math.round(qty * 100) / 100 };
              };
              return (
                <div className="space-y-1.5">
                  {stockRows.map((row) => (
                    <div key={`pos-scat-${row.depth}-${row.parent?.id || 'root'}`} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                        {row.depth === 0 ? (
                          <button
                            type="button"
                            onClick={() => setSelectedCategoryId('all')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                              selectedCategoryId === 'all'
                                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            All In Stock ({inStockCount})
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => row.parent && setSelectedCategoryId(row.parent.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                              selectedCategoryId === row.parent?.id
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            All {row.parent?.name} ({row.parent ? getStockCatStats(row.parent.id).qty : 0} qty)
                          </button>
                        )}
                        {row.categories.map((cat) => {
                          const isActive = row.selectedIdInRow === cat.id || selectedCategoryId === cat.id;
                          const stats = getStockCatStats(cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setSelectedCategoryId(cat.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1.5 ${
                                isActive
                                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                              }`}
                            >
                              <span>{cat.name}</span>
                              <span className={`text-[10px] px-1.5 rounded-full ${isActive ? 'bg-white/20 dark:bg-slate-900/20' : 'bg-slate-200/80 dark:bg-slate-700'}`}>
                                {stats.qty}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {row.depth === 0 && (
                        <label className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showOutOfStock}
                            onChange={(e) => setShowOutOfStock(e.target.checked)}
                            className="rounded border-slate-300 text-[#0E6A33]"
                          />
                          <span>Show out of stock</span>
                        </label>
                      )}
                    </div>
                  ))}
                  {stockRows.length === 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCategoryId('all')}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                      >
                        All In Stock ({inStockCount})
                      </button>
                      <label className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showOutOfStock}
                          onChange={(e) => setShowOutOfStock(e.target.checked)}
                          className="rounded border-slate-300 text-[#0E6A33]"
                        />
                        <span>Show out of stock</span>
                      </label>
                    </div>
                  )}
                </div>
              );
            })()}

            {posTab === 'menu' && (() => {
              const menuRows = buildCategoryDrilldownRows(selectedMenuCategoryId, menuCategories);
              const getMenuCatCount = (catId: string) => {
                const ids = getDescendantCategoryIds(catId, menuCategories);
                return availableMenuItems.filter((m) => ids.has(m.categoryId)).length;
              };
              return (
                <div className="space-y-1.5">
                  {menuRows.map((row) => (
                    <div key={`pos-mcat-${row.depth}-${row.parent?.id || 'root'}`} className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                      {row.depth === 0 ? (
                        <button
                          type="button"
                          onClick={() => setSelectedMenuCategoryId('all')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                            selectedMenuCategoryId === 'all'
                              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          All Menu ({availableMenuItems.length})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => row.parent && setSelectedMenuCategoryId(row.parent.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                            selectedMenuCategoryId === row.parent?.id
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          All {row.parent?.name} ({row.parent ? getMenuCatCount(row.parent.id) : 0})
                        </button>
                      )}
                      {row.categories.map((cat) => {
                        const isActive = row.selectedIdInRow === cat.id || selectedMenuCategoryId === cat.id;
                        const cnt = getMenuCatCount(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setSelectedMenuCategoryId(cat.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1.5 ${
                              isActive
                                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <span>{cat.name}</span>
                            <span className={`text-[10px] px-1.5 rounded-full ${isActive ? 'bg-white/20 dark:bg-slate-900/20' : 'bg-slate-200/80 dark:bg-slate-700'}`}>
                              {cnt}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                  {menuRows.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedMenuCategoryId('all')}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                    >
                      All Menu ({availableMenuItems.length})
                    </button>
                  )}
                </div>
              );
            })()}

            {posTab === 'services' && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                <button
                  type="button"
                  onClick={() => setServicePricingFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    servicePricingFilter === 'all'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  All Services ({availableFacilities.length})
                </button>
                {(['per_person', 'per_hour', 'per_session'] as FacilityPricingMethod[]).map((method) => {
                  const count = availableFacilities.filter((f) => f.pricingMethod === method).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setServicePricingFilter(method)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                        servicePricingFilter === method
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {formatPricingMethodLabel(method)} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {posTab === 'rooms' && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {(
                  [
                    { id: 'all', label: `All (${roomStatusEntries.length})` },
                    {
                      id: 'available',
                      label: `Available (${roomStatusEntries.filter((r) => r.status === 'available').length})`,
                    },
                    {
                      id: 'reserved',
                      label: `Reserved (${roomStatusEntries.filter((r) => r.status === 'reserved').length})`,
                    },
                    {
                      id: 'occupied',
                      label: `Checked In (${roomStatusEntries.filter((r) => r.status === 'occupied').length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRoomStatusFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      roomStatusFilter === f.id
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {posTab === 'orders' && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {(
                  [
                    { id: 'active', label: `Active (${activeOrdersList.length})` },
                    { id: 'pending', label: 'New / Pending' },
                    { id: 'preparing', label: 'Preparing' },
                    { id: 'ready', label: 'Ready / Served' },
                    { id: 'rooms', label: 'Rooms' },
                    { id: 'all', label: `All (${orders.length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOrderFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      orderFilter === f.id
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Left Panel Content Body */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4">
            {posTab === 'menu' ? (
              filteredMenuItems.length === 0 ? (
                <div className="max-w-md mx-auto mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-2.5">
                  <Utensils className="w-10 h-10 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                    {searchQuery.trim() ? `No menu items matching "${searchQuery.trim()}"` : 'No hotel/bar menu items yet'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add food, drinks, and menu categories in Menu Management so attendants can take orders right from POS.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                  {filteredMenuItems.map((item) => {
                    const mVars = Array.isArray(item.variants) ? item.variants.filter((v) => v.isAvailable !== false) : [];
                    const hasMVars = mVars.length > 0;
                    const cartMatches = cartItems.filter((c) => c.menuItemId === item.id);
                    const qtyInCart = roundStockQty(cartMatches.reduce((s, c) => s + c.quantity, 0));
                    const imgKey = `menu-${item.id}::${item.photoUrl || ''}`;
                    const hasImg = Boolean(item.photoUrl && !brokenImages[imgKey]);

                    return (
                      <div
                        key={item.id}
                        className={`bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                          qtyInCart > 0
                            ? 'border-[#0E6A33] ring-1 ring-[#0E6A33]/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => (hasMVars ? setMenuVariantPickerItem(item) : addMenuItemToCart(item, undefined, 1))}
                          className="text-left flex-1 flex flex-col cursor-pointer group"
                        >
                          <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            {hasImg ? (
                              <img
                                src={item.photoUrl}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                onError={() => setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))}
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 text-amber-600/70 dark:text-amber-400/70 p-3">
                                <Utensils className="w-8 h-8 mb-1 opacity-70" />
                                <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 text-center line-clamp-1">
                                  {item.name}
                                </span>
                              </div>
                            )}
                            {qtyInCart > 0 && hasMVars && (
                              <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-[#0E6A33] text-white text-[9.5px] font-extrabold">
                                {formatQtyNumber(qtyInCart)} in cart
                              </span>
                            )}
                          </div>

                          <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5">
                            <div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold truncate">
                                {item.categoryName || 'Menu'}
                              </div>
                              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug mt-0.5">
                                {item.name}
                              </h3>
                              {item.description && (
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                                  {item.description}
                                </p>
                              )}
                            </div>

                            <div className="pt-1 space-y-1">
                              {hasMVars ? (
                                <div className="space-y-0.5">
                                  <div className="flex items-center justify-between gap-1 text-[10px]">
                                    <span className="text-slate-500 dark:text-slate-400 font-semibold">Standard</span>
                                    <span className="font-extrabold font-mono text-[#0E6A33] dark:text-emerald-400">
                                      {formatCurrency(item.price, currency)}
                                    </span>
                                  </div>
                                  {mVars.slice(0, 2).map((mv) => (
                                    <div
                                      key={mv.id}
                                      className="flex items-center justify-between gap-1 text-[10px] bg-slate-50 dark:bg-slate-800/70 rounded px-1.5 py-0.5"
                                    >
                                      <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{mv.name}</span>
                                      <span className="font-extrabold font-mono text-sky-700 dark:text-sky-300 shrink-0">
                                        {formatCurrency(mv.price, currency)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-[#0E6A33] dark:text-emerald-400">
                                  {formatCurrency(item.price, currency)}
                                </div>
                              )}
                            </div>
                          </div>
                        </button>

                        <div className="px-2.5 pb-2.5">
                          {!hasMVars && qtyInCart > 0 && cartMatches.length === 1 ? (
                            <div className="flex items-center justify-between gap-1 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartItemQuantity(
                                    cartMatches[0].cartId,
                                    roundStockQty(cartMatches[0].quantity - 1)
                                  )
                                }
                                className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-extrabold font-mono text-[#0E6A33] dark:text-emerald-300">
                                {formatQtyNumber(qtyInCart)}
                              </span>
                              <button
                                type="button"
                                onClick={() => addMenuItemToCart(item, undefined, 1)}
                                className="w-8 h-8 rounded-lg bg-[#0E6A33] text-white flex items-center justify-center hover:bg-[#0B592B] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => (hasMVars ? setMenuVariantPickerItem(item) : addMenuItemToCart(item, undefined, 1))}
                              className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-[#0E6A33] dark:bg-slate-800 dark:hover:bg-[#0E6A33] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98]"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add to Cart</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : posTab === 'services' ? (
              filteredFacilities.length === 0 ? (
                <div className="max-w-md mx-auto mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-2.5">
                  <Sparkles className="w-10 h-10 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                    {searchQuery.trim()
                      ? `No services matching "${searchQuery.trim()}"`
                      : 'No hotel facilities or services yet'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add facilities and services like Swimming Pool, Sauna, Steam Bath, Gym, Spa, or Conference Hall in Facilities & Services so attendants can record customer usage right from POS.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                  {filteredFacilities.map((facility) => {
                    const primaryPhoto =
                      Array.isArray(facility.photos) && facility.photos.length > 0
                        ? facility.photos[0]
                        : facility.photoUrl;
                    const imgKey = `fac-${facility.id}::${primaryPhoto || ''}`;
                    const hasImg = Boolean(primaryPhoto && !brokenImages[imgKey]);
                    const fees = Array.isArray(facility.additionalFees)
                      ? facility.additionalFees.filter((fee) => fee && fee.id && fee.name)
                      : [];
                    const pricingUnit = formatPricingUnitShort(facility.pricingMethod);
                    const pricingLabel = formatPricingMethodLabel(facility.pricingMethod);

                    return (
                      <div
                        key={facility.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 overflow-hidden flex flex-col justify-between transition"
                      >
                        <button
                          type="button"
                          onClick={() => openFacilityUsageModal(facility)}
                          className="text-left flex-1 flex flex-col cursor-pointer group"
                        >
                          <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            {hasImg ? (
                              <img
                                src={primaryPhoto}
                                alt={facility.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                                }
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 text-emerald-700/70 dark:text-emerald-400/70 p-3">
                                <Sparkles className="w-8 h-8 mb-1 opacity-75" />
                                <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 text-center line-clamp-1">
                                  {facility.name}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5">
                            <div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold truncate">
                                Service · {pricingLabel}
                              </div>
                              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug mt-0.5">
                                {facility.name}
                              </h3>
                              {facility.description && (
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                                  {facility.description}
                                </p>
                              )}
                            </div>

                            <div className="pt-1 flex items-baseline gap-1">
                              <span className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-[#0E6A33] dark:text-emerald-400">
                                {formatCurrency(facility.price, currency)}
                              </span>
                              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                / {pricingUnit}
                              </span>
                            </div>
                          </div>
                        </button>

                        {fees.length > 0 && (
                          <div className="px-2.5 pb-2 space-y-1">
                            {fees.map((fee) => (
                              <button
                                key={fee.id}
                                type="button"
                                onClick={() => openFacilityUsageModal(facility, fee)}
                                className="w-full flex items-center justify-between gap-1.5 text-[10px] bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800 rounded-lg px-2 py-1 text-left transition cursor-pointer"
                              >
                                <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                                  + {fee.name}
                                </span>
                                <span className="font-mono font-extrabold text-sky-700 dark:text-sky-300 shrink-0">
                                  {formatCurrency(fee.price, currency)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="px-2.5 pb-2.5">
                          <button
                            type="button"
                            onClick={() => openFacilityUsageModal(facility)}
                            className="w-full py-2 px-3 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98]"
                          >
                            <ClipboardList className="w-3.5 h-3.5" />
                            <span>Record Usage</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : posTab === 'rooms' ? (
              filteredRooms.length === 0 ? (
                <div className="max-w-md mx-auto mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-2.5">
                  <BedDouble className="w-10 h-10 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                    {searchQuery.trim() ? `No rooms matching "${searchQuery.trim()}"` : 'No hotel rooms found'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add rooms in Room Management to check guests in and manage room bookings right from POS.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredRooms.map(({ room, status, activeOrder }) => {
                    const photo = Array.isArray(room.photos) && room.photos.length > 0 ? room.photos[0] : '';
                    const statusBadge =
                      status === 'occupied'
                        ? { label: 'Checked In', cls: 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800' }
                        : status === 'reserved'
                        ? { label: 'Reserved', cls: 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800' }
                        : { label: 'Available', cls: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' };

                    return (
                      <div
                        key={room.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-xs"
                      >
                        <div>
                          <div className="relative aspect-[4/3] sm:h-52 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            {photo ? (
                              <img src={photo} alt={room.name} className="w-full h-full object-cover object-center" />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                                <BedDouble className="w-8 h-8 opacity-60" />
                                <span className="text-[10px] font-bold mt-1">Room {room.roomNumber}</span>
                              </div>
                            )}
                            <span
                              className={`absolute top-2 right-2 px-2 py-0.5 rounded-lg text-[10px] font-extrabold border backdrop-blur-xs ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-lg bg-slate-900/80 text-white text-[10px] font-mono font-extrabold">
                              #{room.roomNumber}
                            </span>
                          </div>

                          <div className="p-3 space-y-1.5">
                            <div className="min-w-0">
                              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {room.name || `Room ${room.roomNumber}`}
                              </h3>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {room.roomType}{room.occupancy ? ` · ${room.occupancy}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-mono font-bold text-[#0E6A33] dark:text-emerald-400">
                              <span>{formatCurrency(room.overnightPrice || 0, currency)} / night</span>
                              {room.shortStayPrice > 0 && (
                                <span className="text-slate-500 dark:text-slate-400 font-semibold">
                                  {formatCurrency(room.shortStayPrice, currency)} / {room.shortStayDurationHours || 4}h
                                </span>
                              )}
                            </div>
                            {activeOrder && (
                              <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-[10.5px] space-y-0.5">
                                <div className="font-extrabold text-slate-800 dark:text-slate-100 truncate">
                                  Guest: {activeOrder.customerName || 'Walk-in Guest'}
                                </div>
                                {activeOrder.roomBooking?.expectedCheckoutAt && (
                                  <div className="text-slate-500 dark:text-slate-400">
                                    Out: {new Date(activeOrder.roomBooking.expectedCheckoutAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="px-3 pb-3 flex items-center gap-2">
                          {status === 'available' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCreateOrderInitialKind('room');
                                setCreateOrderInitialRoom(room);
                                setShowCreateOrderModal(true);
                              }}
                              className="flex-1 py-2 px-3 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <LogIn className="w-3.5 h-3.5" />
                              <span>Check In / Book</span>
                            </button>
                          ) : status === 'reserved' && activeOrder ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleQuickRoomCheckInOut(activeOrder, 'Checked In')}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <LogIn className="w-3.5 h-3.5" />
                                <span>Check In</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedOrderForDetail(activeOrder)}
                                className="py-2 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </button>
                            </>
                          ) : activeOrder ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setSelectedOrderForDetail(activeOrder)}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Manage</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleQuickRoomCheckInOut(activeOrder, 'Checked Out')}
                                className="py-2 px-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 text-amber-800 dark:text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Check Out</span>
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : posTab === 'orders' ? (
              filteredOrders.length === 0 ? (
                <div className="max-w-md mx-auto mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3">
                  <ClipboardList className="w-10 h-10 text-slate-400 mx-auto" />
                  <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                    {searchQuery.trim() ? `No orders matching "${searchQuery.trim()}"` : 'No orders found'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateOrderInitialKind('menu');
                      setCreateOrderInitialRoom(null);
                      setShowCreateOrderModal(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
                  >
                    + Create New Order
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredOrders.map((ord) => {
                    const isRoom = ord.orderKind === 'room' || ord.orderType === 'room_booking';
                    const nextStatus = getNextRecommendedStatus(ord.status, isRoom ? 'room' : 'menu');
                    const nextLabel = getNextActionLabel(ord.status, isRoom ? 'room' : 'menu');
                    const statusCls = ORDER_STATUS_BADGE_MAP[ord.status] || 'bg-slate-100 text-slate-700 border-slate-200';
                    const locSummary = formatOrderLocationSummary(ord);
                    const totalPaid = Number(ord.amountPaid || 0);
                    const totalAmt = Number(ord.totalAmount || 0);
                    const isPaid = ord.paymentStatus === 'paid' || (totalAmt > 0 && totalPaid + 0.01 >= totalAmt);

                    return (
                      <div
                        key={ord.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 hover:border-slate-300 dark:hover:border-slate-700 transition"
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedOrderForDetail(ord)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedOrderForDetail(ord);
                            }
                          }}
                          className="flex items-start justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-mono font-black text-slate-900 dark:text-white">
                                {ord.orderNumber}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${statusCls}`}>
                                {ord.status}
                              </span>
                              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                {getOrderTypeDisplayLabel(ord)}
                              </span>
                            </div>
                            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                              {locSummary || ord.customerName || 'Walk-in Order'}
                              {ord.customerName && locSummary ? ` · ${ord.customerName}` : ''}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                              {(ord.items || []).map((i) => `${i.quantity}x ${i.itemName}`).join(', ') || 'Room Booking'}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs sm:text-sm font-extrabold font-mono text-[#0E6A33] dark:text-emerald-400">
                              {formatCurrency(totalAmt, currency)}
                            </div>
                            <div className={`text-[10px] font-bold capitalize ${isPaid ? 'text-emerald-600' : 'text-amber-600'}`}>
                              {isPaid ? 'Paid' : ord.paymentStatus || 'Unpaid'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderForDetail(ord)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                          >
                            View Details
                          </button>
                          {nextStatus && nextLabel && (
                            <button
                              type="button"
                              onClick={() => void handleQuickOrderTransition(ord)}
                              className="px-3 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-[11px] font-extrabold cursor-pointer"
                            >
                              {nextLabel}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : catalogProducts.length === 0 ? (
              <div className="max-w-md mx-auto mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3">
                <Package className="w-10 h-10 text-slate-400 mx-auto" />
                <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                  {searchQuery.trim()
                    ? `No stocked items matching "${searchQuery.trim()}"`
                    : 'No products currently in stock'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {searchQuery.trim()
                    ? 'Try another name, item ID, barcode, or clear your filter.'
                    : 'Add stock quantities in Inventory or Purchases to sell products in POS Mode.'}
                </p>
                {!showOutOfStock && products.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowOutOfStock(true)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition cursor-pointer"
                  >
                    Show Out-of-Stock Products ({products.length})
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {catalogProducts.map((prod) => {
                  const vars = getProductVariants(prod);
                  const hasVariants = vars.length > 0;
                  const availBase = getProductAvailableBase(prod);
                  const defUnit = getDefaultSellingUnit(prod);
                  const unitPrice = getUnitSellingPrice(prod, defUnit);
                  const unitName = defUnit.unitName || getProductBaseUnit(prod);
                  const cartMatches = cartItems.filter((c) => c.productId === prod.id);
                  const qtyInCart = roundStockQty(cartMatches.reduce((s, c) => s + c.quantity, 0));
                  const category = productCategories.find((c) => c.id === prod.categoryId);
                  const imgKey = `${prod.id}::${prod.image || ''}`;
                  const hasValidImage = Boolean(prod.image && !brokenImages[imgKey]);
                  const distinctVariantImages = hasVariants
                    ? vars
                        .map((v) => resolveCloudMediaUrl(v.image))
                        .filter(
                          (img): img is string =>
                            Boolean(img && img !== resolveCloudMediaUrl(prod.image) && !brokenImages[`${prod.id}::${img}`])
                        )
                        .filter((img, idx, arr) => arr.indexOf(img) === idx)
                    : [];
                  const hasMulti = isMultiUnitProduct(prod);
                  const isOutOfStock = availBase <= 0;

                  return (
                    <div
                      key={prod.id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                        qtyInCart > 0
                          ? 'border-[#0E6A33] ring-1 ring-[#0E6A33]/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      {/* Photo Container */}
                      <button
                        type="button"
                        onClick={() => addProductToCart(prod, defUnit, 1)}
                        className="text-left flex-1 flex flex-col cursor-pointer group"
                      >
                        <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          {hasVariants && distinctVariantImages.length > 0 ? (
                            <div
                              className={`w-full h-full grid gap-0.5 bg-slate-200/80 dark:bg-slate-700/80 ${
                                hasValidImage ? 'grid-cols-2' : distinctVariantImages.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                              }`}
                            >
                              {hasValidImage && (
                                <div className="relative w-full h-full bg-slate-50 dark:bg-slate-800/80 overflow-hidden">
                                  <img
                                    src={resolveCloudMediaUrl(prod.image)}
                                    alt={prod.name}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                                    }
                                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                  />
                                  <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-slate-900/75 text-white text-[8px] font-bold leading-none">
                                    Main
                                  </span>
                                </div>
                              )}
                              <div
                                className={`w-full h-full grid gap-0.5 ${
                                  (hasValidImage ? distinctVariantImages.length : distinctVariantImages.length - 1) > 1
                                    ? 'grid-rows-2'
                                    : 'grid-rows-1'
                                }`}
                              >
                                {distinctVariantImages.slice(0, hasValidImage ? 2 : 2).map((vImg, idx) => {
                                  const vKey = `${prod.id}::${vImg}`;
                                  const extraCount = distinctVariantImages.length - 2;
                                  return (
                                    <div
                                      key={vImg}
                                      className="relative w-full h-full bg-slate-50 dark:bg-slate-800/80 overflow-hidden"
                                    >
                                      <img
                                        src={vImg}
                                        alt={`${prod.name} variant ${idx + 1}`}
                                        referrerPolicy="no-referrer"
                                        onError={() =>
                                          setBrokenImages((prev) => ({ ...prev, [vKey]: true }))
                                        }
                                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                      />
                                      <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-[#0E6A33]/85 text-white text-[8px] font-bold leading-none">
                                        {idx === 1 && extraCount > 0 ? `+${extraCount}` : 'Var'}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : hasValidImage ? (
                            <img
                              src={resolveCloudMediaUrl(prod.image)}
                              alt={prod.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                              }
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-800 dark:to-slate-900 text-slate-400 dark:text-slate-500 p-3">
                              <Package className="w-8 h-8 mb-1 opacity-70" />
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 text-center line-clamp-1">
                                {prod.name}
                              </span>
                            </div>
                          )}
                          {qtyInCart > 0 && hasVariants && (
                            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-[#0E6A33] text-white text-[9.5px] font-extrabold shadow-xs">
                              {formatQtyNumber(qtyInCart)} in cart
                            </span>
                          )}
                          {Number(prod.offerPercent || 0) > 0 && (
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[9.5px] font-extrabold shadow-xs tabular-nums">
                              -{Number(prod.offerPercent)}% OFF
                            </span>
                          )}
                        </div>

                        {/* Product Details */}
                        <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5">
                          <div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                              <span className="font-mono font-semibold">#{prod.itemId}</span>
                              {category && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{category.name}</span>
                                </>
                              )}
                            </div>
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug mt-0.5">
                              {prod.name}
                            </h3>
                            {(prod.color || (prod.sizes && prod.sizes.length > 0)) && (
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {[prod.color, prod.sizes?.length ? `Sizes: ${prod.sizes.join(', ')}` : '']
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>

                          <div className="pt-1 space-y-1">
                            {hasVariants ? (
                              <div className="space-y-1">
                                {/* Main Product price & details */}
                                {(() => {
                                  const mOffer = getPosOfferPrice(unitPrice, prod.offerPercent);
                                  return (
                                    <div className="flex items-center justify-between gap-1 text-[10.5px] leading-tight">
                                      <span className="text-slate-600 dark:text-slate-300 font-semibold truncate">
                                        Main{prod.sizes?.length ? ` (${prod.sizes.join(', ')})` : ''}
                                      </span>
                                      <span className="font-extrabold font-mono tabular-nums shrink-0 flex items-center gap-1">
                                        {mOffer.hasOffer && (
                                          <span className="text-slate-400 line-through font-normal text-[9.5px]">
                                            {formatCurrency(mOffer.originalPrice, currency)}
                                          </span>
                                        )}
                                        <span className={mOffer.hasOffer ? 'text-rose-600 dark:text-rose-400' : 'text-[#0E6A33] dark:text-emerald-400'}>
                                          {formatCurrency(mOffer.finalPrice, currency)}
                                        </span>
                                      </span>
                                    </div>
                                  );
                                })()}
                                {/* Variant prices & details */}
                                {vars.slice(0, 3).map((v) => {
                                  const vUnit = v.unit || unitName;
                                  const vOffer = getPosOfferPrice(Number(v.sellingPrice || 0), prod.offerPercent);
                                  return (
                                    <div
                                      key={v.id}
                                      className="flex items-center justify-between gap-1 text-[10px] leading-tight bg-slate-50 dark:bg-slate-800/70 rounded px-1.5 py-0.5"
                                    >
                                      <span className="text-slate-700 dark:text-slate-200 font-bold truncate">
                                        {v.name}
                                        {v.color ? ` · ${v.color}` : ''}
                                        <span className="font-normal text-slate-500 dark:text-slate-400">
                                          {' '}({formatQtyNumber(v.quantity || 0)} {vUnit})
                                        </span>
                                      </span>
                                      <span className="font-extrabold font-mono tabular-nums shrink-0 flex items-center gap-1">
                                        {vOffer.hasOffer && (
                                          <span className="text-slate-400 line-through font-normal text-[9px]">
                                            {formatCurrency(vOffer.originalPrice, currency)}
                                          </span>
                                        )}
                                        <span className={vOffer.hasOffer ? 'text-rose-600 dark:text-rose-400' : 'text-sky-700 dark:text-sky-300'}>
                                          {formatCurrency(vOffer.finalPrice, currency)}
                                        </span>
                                      </span>
                                    </div>
                                  );
                                })}
                                {vars.length > 3 && (
                                  <div className="text-[9.5px] font-bold text-slate-400">
                                    +{vars.length - 3} more variant{vars.length - 3 === 1 ? '' : 's'}
                                  </div>
                                )}
                              </div>
                            ) : (
                              (() => {
                                const offer = getPosOfferPrice(unitPrice, prod.offerPercent);
                                return (
                                  <div className="space-y-0.5">
                                    {offer.hasOffer && (
                                      <div className="flex items-center gap-1.5 text-[10.5px]">
                                        <span className="font-mono text-slate-400 dark:text-slate-500 line-through tabular-nums">
                                          {formatCurrency(offer.originalPrice, currency)}
                                        </span>
                                        <span className="px-1 py-0.2 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[9px] font-extrabold tabular-nums">
                                          -{offer.offerPercent}%
                                        </span>
                                      </div>
                                    )}
                                    <div className={`text-xs sm:text-sm font-extrabold font-mono tabular-nums ${offer.hasOffer ? 'text-rose-600 dark:text-rose-400' : 'text-[#0E6A33] dark:text-emerald-400'}`}>
                                      {formatCurrency(offer.finalPrice, currency)}
                                      <span className="text-[10px] font-sans font-semibold text-slate-500 dark:text-slate-400">
                                        {' '}
                                        / {unitName}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })()
                            )}
                            <div
                              className={`text-[10.5px] font-semibold tabular-nums ${
                                isOutOfStock
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {isOutOfStock
                                ? 'Out of stock'
                                : hasVariants
                                ? `In Stock: ${formatQtyNumber(availBase)} (+${vars.length} var)`
                                : `In Stock: ${formatInventoryStockLabel(prod, stockDisplayMode, availBase)}`}
                              {!hasVariants && hasMulti ? ' · Multi-unit' : ''}
                            </div>
                          </div>
                        </div>
                      </button>

                      {/* Add to Cart / Quick Stepper */}
                      <div className="px-2.5 pb-2.5">
                        {!hasVariants && qtyInCart > 0 && cartMatches.length === 1 ? (
                          <div className="flex items-center justify-between gap-1 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartItemQuantity(
                                  cartMatches[0].cartId,
                                  roundStockQty(cartMatches[0].quantity - 1)
                                )
                              }
                              className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                              aria-label={`Decrease ${prod.name}`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-extrabold font-mono tabular-nums text-[#0E6A33] dark:text-emerald-300">
                              {formatQtyNumber(qtyInCart)} {cartMatches[0].unitName}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                addProductToCart(
                                  prod,
                                  getSellableUnits(prod).find((u) => u.id === cartMatches[0].unitId),
                                  1
                                )
                              }
                              className="w-8 h-8 rounded-lg bg-[#0E6A33] text-white flex items-center justify-center hover:bg-[#0B592B] cursor-pointer"
                              aria-label={`Increase ${prod.name}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addProductToCart(prod, defUnit, 1)}
                            className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-[#0E6A33] dark:bg-slate-800 dark:hover:bg-[#0E6A33] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add to Cart</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: CART ITEMS & CUSTOMER / ORDER DETAILS */}
        <aside
          className={`flex-col min-h-0 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 ${
            mobilePanel === 'cart' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Cart Header */}
          <div className="shrink-0 px-3 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShoppingCart className="w-4 h-4 text-[#0E6A33] shrink-0" />
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                Current Order ({cartItems.length} item{cartItems.length === 1 ? '' : 's'})
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                id="btn-pos-open-drafts"
                type="button"
                onClick={() => {
                  setDrafts(StorageService.getPosDrafts());
                  setShowDraftsModal(true);
                }}
                className="h-8 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Drafts ({drafts.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowOrderOptions((v) => !v)}
                className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                {showOrderOptions ? 'Hide Details' : 'Customer & Note'}
              </button>
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={resetPosOrder}
                  className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Optional Customer, Staff & Note Drawer */}
          {showOrderOptions && (
            <div className="shrink-0 px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10.5px] font-bold text-slate-500 block mb-0.5">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    list="pos-customers-datalist"
                    value={customerName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomerName(val);
                      const matched = customers.find((c) => c.name.toLowerCase() === val.trim().toLowerCase());
                      if (matched) {
                        setCustomerId(matched.id);
                        if (matched.contact) setCustomerPhone(matched.contact);
                      } else {
                        setCustomerId('');
                      }
                    }}
                    placeholder="Walk-in Customer"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  />
                  <datalist id="pos-customers-datalist">
                    {customers.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="text-[10.5px] font-bold text-slate-500 block mb-0.5">
                    Served By
                  </label>
                  <select
                    value={servedByWorkerId}
                    onChange={(e) => setServedByWorkerId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  >
                    <option value="">Default ({actorCtx.actorName})</option>
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[10.5px] font-bold text-slate-500 block mb-0.5">
                  Order Note
                </label>
                <input
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Optional note..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>
          )}

          {/* Cart Items Scroll Area */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {cartItems.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center p-6 space-y-2">
                <ShoppingCart className="w-10 h-10 text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  Cart is empty
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[240px]">
                  Tap products, search by name, or scan a barcode to add items to this order.
                </p>
              </div>
            ) : (
              cartItems.map((item) => {
                const prod = item.productId ? products.find((p) => p.id === item.productId) : undefined;
                const sellUnits = prod ? getSellableUnits(prod) : [];
                const saleBatches =
                  prod && Array.isArray(prod.batches)
                    ? prod.batches.filter(
                        (b) =>
                          roundStockQty(b.remainingQuantityBase || 0) > 0 &&
                          calculateBatchExpiryStatus(b.expiryDate, warnDays, critDays) !== 'Expired'
                      )
                    : [];
                const lineTotal = roundCurrency(item.unitPrice * item.quantity);

                return (
                  <div key={item.cartId} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {item.productName}
                          {item.variantName && (
                            <span className="ml-1.5 text-[#0E6A33] dark:text-emerald-400">
                              · {item.variantName}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                          {item.itemId && <span className="font-mono">#{item.itemId}</span>}
                          {item.size && <span>· Size: {item.size}</span>}
                          {item.color && <span>· {item.color}</span>}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCartItems((prev) => prev.filter((c) => c.cartId !== item.cartId))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 rounded-lg transition cursor-pointer"
                        aria-label={`Remove ${item.productName}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Qty + Unit + Editable Price + Line Total */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItemQuantity(item.cartId, roundStockQty(item.quantity - 1))
                          }
                          className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={item.quantity}
                          onChange={(e) =>
                            updateCartItemQuantity(item.cartId, parseFloat(e.target.value) || 0)
                          }
                          className="w-14 text-center py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold font-mono tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItemQuantity(item.cartId, roundStockQty(item.quantity + 1))
                          }
                          className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      {!item.variantId && sellUnits.length > 1 ? (
                        <select
                          value={item.unitId || ''}
                          onChange={(e) => handleChangeCartItemUnit(item.cartId, e.target.value)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold"
                        >
                          {sellUnits.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.unitName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-500">
                          {item.unitName}
                        </span>
                      )}

                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-400">@</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={item.unitPrice}
                          onChange={(e) => {
                            const nextPrice = parseFloat(e.target.value) || 0;
                            setCartItems((prev) =>
                              prev.map((c) =>
                                c.cartId === item.cartId ? { ...c, unitPrice: nextPrice } : c
                              )
                            );
                          }}
                          className="w-20 text-right px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums"
                        />
                      </div>

                      <div className="text-xs font-extrabold font-mono tabular-nums text-slate-900 dark:text-white ml-auto">
                        {formatCurrency(lineTotal, currency)}
                      </div>
                    </div>

                    {/* Optional Batch / Size / Tier controls if product configures them */}
                    {(saleBatches.length > 0 && canSelectSpecificBatch) ||
                    (prod?.sizes && prod.sizes.length > 1) ||
                    (prod && hasProductWholesalePriceLimits(prod)) ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {prod && hasProductWholesalePriceLimits(prod) && (
                          <button
                            type="button"
                            onClick={() =>
                              setCartItems((prev) =>
                                prev.map((c) =>
                                  c.cartId === item.cartId
                                    ? {
                                        ...c,
                                        priceTier: c.priceTier === 'retail' ? 'wholesale' : 'retail',
                                      }
                                    : c
                                )
                              )
                            }
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold capitalize cursor-pointer"
                          >
                            Tier: {item.priceTier}
                          </button>
                        )}
                        {prod?.sizes && prod.sizes.length > 1 && (
                          <select
                            value={item.size || ''}
                            onChange={(e) =>
                              setCartItems((prev) =>
                                prev.map((c) =>
                                  c.cartId === item.cartId ? { ...c, size: e.target.value } : c
                                )
                              )
                            }
                            className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-semibold"
                          >
                            <option value="">Size</option>
                            {prod.sizes.map((sz) => (
                              <option key={sz} value={sz}>
                                {sz}
                              </option>
                            ))}
                          </select>
                        )}
                        {saleBatches.length > 0 && canSelectSpecificBatch && (
                          <select
                            value={item.preferredBatchId || ''}
                            onChange={(e) =>
                              setCartItems((prev) =>
                                prev.map((c) =>
                                  c.cartId === item.cartId
                                    ? { ...c, preferredBatchId: e.target.value }
                                    : c
                                )
                              )
                            }
                            className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-semibold"
                          >
                            <option value="">Auto Batch (FEFO)</option>
                            {saleBatches.map((b) => (
                              <option key={b.id} value={b.id}>
                                #{b.batchNumber || 'Batch'} ({formatQtyNumber(b.remainingQuantityBase)})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          {/* CART CONTROLS: DISCOUNT BUTTON & ADD PAYMENT METHOD (INSIDE CART ONLY) */}
          <div className="shrink-0 max-h-[58vh] overflow-y-auto border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                id="btn-pos-cart-discount"
                type="button"
                onClick={() => setShowDiscountPanel((v) => !v)}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  discountAmount > 0 || showDiscountPanel
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                <Percent className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {discountAmount > 0
                    ? `Discount (-${formatCurrency(discountAmount, currency)})`
                    : 'Discount'}
                </span>
              </button>

              <button
                id="btn-pos-cart-add-payment"
                type="button"
                onClick={() => setShowPaymentPicker((v) => !v)}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  hasSelectedPayment || showPaymentPicker
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                }`}
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {splitPaymentEnabled
                    ? `Split (${paymentSplits.filter((s) => Number(s.amount) > 0).length})`
                    : hasSelectedPayment
                    ? paymentMethod
                    : '+ Add Payment Method'}
                </span>
              </button>
            </div>

            {/* Discount Editor (shown when Discount button clicked) */}
            {showDiscountPanel && (
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800/70 space-y-2 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                    Order Discount
                  </span>
                  {discountInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountInput('');
                        setShowDiscountPanel(false);
                      }}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    id="input-pos-cart-discount"
                    type="number"
                    min="0"
                    step="any"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    placeholder={discountType === 'percentage' ? 'e.g. 10' : 'e.g. 2000'}
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold font-mono"
                  />
                  <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDiscountType('fixed')}
                      className={`px-2.5 py-1.5 rounded-md text-[11px] font-extrabold cursor-pointer ${
                        discountType === 'fixed'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {currency}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountType('percentage')}
                      className={`px-2.5 py-1.5 rounded-md text-[11px] font-extrabold cursor-pointer ${
                        discountType === 'percentage'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      %
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Payment Method & Split Picker (inside Cart when Add Payment Method clicked) */}
            {showPaymentPicker && (
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800/70 space-y-2.5 animate-fadeIn">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                    Choose Payment Method
                  </span>
                  <button
                    id="btn-pos-toggle-split-payment"
                    type="button"
                    onClick={() => {
                      const next = !splitPaymentEnabled;
                      setSplitPaymentEnabled(next);
                      setHasSelectedPayment(true);
                      if (next && grandTotal > 0 && paymentSplits.every((s) => !s.amount)) {
                        setPaymentSplits([
                          { method: paymentMethod || 'Cash', amount: grandTotal },
                          { method: paymentMethod === 'Mobile Money' ? 'Cash' : 'Mobile Money', amount: 0 },
                        ]);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border flex items-center gap-1 cursor-pointer transition ${
                      splitPaymentEnabled
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                    }`}
                  >
                    <Split className="w-3 h-3" />
                    <span>{splitPaymentEnabled ? 'Single Method' : 'Split Payment'}</span>
                  </button>
                </div>

                {!splitPaymentEnabled ? (
                  <div className="flex flex-wrap gap-1.5">
                    {POS_PAYMENT_METHODS.map((method) => {
                      const active = hasSelectedPayment && paymentMethod === method;
                      return (
                        <button
                          key={method}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(method);
                            setHasSelectedPayment(true);
                            setSplitPaymentEnabled(false);
                            setShowPaymentPicker(false);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                            active
                              ? 'bg-[#0E6A33] text-white shadow-2xs'
                              : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {method}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {paymentSplits.map((split, idx) => (
                      <div key={`pos-split-${idx}`} className="flex items-center gap-1.5">
                        <select
                          value={split.method}
                          onChange={(e) =>
                            setPaymentSplits((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, method: e.target.value as PaymentMethod } : s
                              )
                            )
                          }
                          className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold"
                        >
                          {POS_PAYMENT_METHODS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={split.amount || ''}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setPaymentSplits((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, amount: val } : s))
                            );
                          }}
                          placeholder="Amount"
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono font-bold tabular-nums"
                        />
                        {splitBalanceDelta < 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const needed = roundCurrency(
                                (Number(split.amount) || 0) + Math.abs(splitBalanceDelta)
                              );
                              setPaymentSplits((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, amount: needed } : s))
                              );
                            }}
                            className="px-2 py-1.5 rounded-lg bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-[10px] font-bold whitespace-nowrap cursor-pointer"
                          >
                            Fill
                          </button>
                        )}
                        {paymentSplits.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPaymentSplits((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-rose-500 cursor-pointer"
                            aria-label="Remove split method"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentSplits((prev) => [...prev, { method: 'Card', amount: 0 }])
                        }
                        className="text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Another Method</span>
                      </button>
                      <span
                        className={`font-mono tabular-nums ${
                          splitBalanceDelta < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {splitBalanceDelta < 0
                          ? `Remaining: ${formatCurrency(Math.abs(splitBalanceDelta), currency)}`
                          : splitBalanceDelta > 0
                          ? `Change: ${formatCurrency(splitBalanceDelta, currency)}`
                          : 'Paid in Full'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Cart Totals Summary & Checkout Actions (Inside Cart Only) */}
            {cartItems.length > 0 && (
              <div className="pt-1.5 space-y-2.5 text-xs">
                {(activeCartHasMenuItem || (hasHotelOrMenuData && posTab === 'menu')) && (
                  <div className="p-2.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/60 space-y-2">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'dine_in', label: 'Dine-in' },
                          { id: 'takeaway', label: 'Takeaway' },
                          { id: 'room_service', label: 'Room Service' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setPosOrderType(t.id)}
                          className={`flex-1 py-1 rounded-lg text-[10.5px] font-extrabold transition cursor-pointer ${
                            posOrderType === t.id
                              ? 'bg-sky-600 text-white'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    {posOrderType === 'dine_in' && (
                      <input
                        type="text"
                        value={posTableNumber}
                        onChange={(e) => setPosTableNumber(e.target.value)}
                        placeholder="Table Number (e.g. T1, Bar Counter)"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                    )}
                    {posOrderType === 'room_service' && (
                      businessRooms.length > 0 ? (
                        <select
                          value={posRoomNumber}
                          onChange={(e) => setPosRoomNumber(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                        >
                          <option value="">Select Room...</option>
                          {businessRooms.map((r) => (
                            <option key={r.id} value={r.roomNumber}>
                              Room {r.roomNumber} · {r.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={posRoomNumber}
                          onChange={(e) => setPosRoomNumber(e.target.value)}
                          placeholder="Room Number (e.g. 101)"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                        />
                      )
                    )}
                  </div>
                )}

                <div className="space-y-0.5">
                  {discountAmount > 0 && (
                    <>
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span>Subtotal</span>
                        <span className="font-mono font-semibold">{formatCurrency(subtotal, currency)}</span>
                      </div>
                      <div className="flex items-center justify-between text-amber-700 dark:text-amber-400 font-semibold">
                        <span>Discount</span>
                        <span className="font-mono">-{formatCurrency(discountAmount, currency)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between font-extrabold text-slate-900 dark:text-white text-sm">
                    <span>
                      Total ({totalUnitsCount} {pluralizeUnitName('item', totalUnitsCount)})
                    </span>
                    <span className="font-mono">{formatCurrency(grandTotal, currency)}</span>
                  </div>
                </div>

                {activeCartHasMenuItem && (
                  <button
                    type="button"
                    disabled={isSubmittingPosOrder}
                    onClick={() => void handlePlacePosOrder()}
                    className="w-full h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition"
                  >
                    <ClipboardList className="w-4 h-4 shrink-0" />
                    <span>{isSubmittingPosOrder ? 'Placing Order...' : 'Place Order (Kitchen / Bar)'}</span>
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <button
                    id="btn-pos-save-draft"
                    type="button"
                    onClick={handleSaveDraft}
                    className="h-11 px-3.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 text-amber-900 dark:text-amber-200 text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition"
                  >
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>Save Draft</span>
                  </button>

                  <button
                    id="btn-pos-complete-order"
                    type="button"
                    onClick={handleCompleteAndPrint}
                    className="flex-1 h-11 px-4 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>Complete &amp; Print Receipt</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* MOBILE CATALOG FOOTER: SHOW CONTINUE TO CART ONLY AFTER ITEMS ARE ADDED */}
      {mobilePanel === 'catalog' && cartItems.length > 0 && (
        <footer className="lg:hidden shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-2.5 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
          <button
            id="btn-pos-continue-to-cart"
            type="button"
            onClick={() => setMobilePanel('cart')}
            className="w-full h-11 px-5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition"
          >
            <span>Continue to Cart</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </footer>
      )}

      {/* BARCODE SCANNER MODAL */}
      <BarcodeScannerModal
        isOpen={isBarcodeScannerOpen}
        currency={currency}
        instantScan={true}
        onClose={() => setIsBarcodeScannerOpen(false)}
        onScanResult={({ scannedCode, matchedProduct, matchedVariant, matchedUnit }) => {
          if (matchedProduct && matchedVariant) {
            addVariantToCart(matchedProduct, matchedVariant, 1);
          } else if (matchedProduct) {
            addProductToCart(matchedProduct, matchedUnit, 1);
          } else if (scannedCode) {
            handleScanCode(scannedCode);
          }
          setIsBarcodeScannerOpen(false);
        }}
      />

      {/* MAIN PRODUCT & VARIANT SELECTION MODAL */}
      {variantPickerProduct &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setVariantPickerProduct(null)}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    Add to Cart · {variantPickerProduct.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Choose the main product or a variant to sell
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVariantPickerProduct(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
                {/* Main Product Row */}
                {(() => {
                  const p = variantPickerProduct;
                  const defUnit = getDefaultSellingUnit(p);
                  const mainUnitName = defUnit.unitName || getProductBaseUnit(p) || 'pcs';
                  const mainPrice = getUnitSellingPrice(p, defUnit);
                  const mainAvail = getMainProductAvailableBase(p);
                  const mainCartItem = cartItems.find(
                    (c) => c.productId === p.id && !c.variantId
                  );
                  const mainInCartQty = mainCartItem ? roundStockQty(mainCartItem.quantity) : 0;
                  const allowNegMain = Boolean(allowNegativeInventory || p.allowNegativeStock);
                  const isMainOut = !allowNegMain && roundStockQty(mainAvail - getCartReservedBaseForMainProduct(p.id)) <= 0;
                  const mainDetails = [p.color, p.sizes?.length ? p.sizes.join(', ') : '']
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <div
                      className={`w-full p-3 rounded-xl border transition space-y-2.5 ${
                        mainInCartQty > 0
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-[#0E6A33]'
                          : isMainOut
                          ? 'opacity-60 bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                          : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {p.image ? (
                            <img
                              src={p.image}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-xl object-contain bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-400">
                              <Package className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {p.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 dark:bg-slate-700 text-white text-[9px] font-bold uppercase tracking-wide shrink-0">
                                Main
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                              {p.itemId && <span className="font-mono">#{p.itemId}</span>}
                              {mainDetails && <span>· {mainDetails}</span>}
                              <span>
                                · Stock: {formatQtyNumber(mainAvail)} {mainUnitName}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          {(() => {
                            const mOffer = getPosOfferPrice(mainPrice, p.offerPercent);
                            return (
                              <div className="space-y-0.5">
                                {mOffer.hasOffer && (
                                  <div className="text-[10px] font-mono text-slate-400 line-through tabular-nums">
                                    {formatCurrency(mOffer.originalPrice, currency)}
                                  </div>
                                )}
                                <div className={`text-xs sm:text-sm font-extrabold font-mono ${mOffer.hasOffer ? 'text-rose-600 dark:text-rose-400' : 'text-[#0E6A33] dark:text-emerald-400'}`}>
                                  {formatCurrency(mOffer.finalPrice, currency)}
                                </div>
                              </div>
                            );
                          })()}
                          {mainInCartQty <= 0 && (
                            <button
                              type="button"
                              disabled={isMainOut}
                              onClick={() => addMainProductToCartDirect(p, defUnit, 1)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-[11px] font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {mainCartItem && mainInCartQty > 0 && (
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-900/60">
                          <span className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-300">
                            Quantity ({mainCartItem.unitName})
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartItemQuantity(
                                  mainCartItem.cartId,
                                  roundStockQty(mainCartItem.quantity - 1)
                                )
                              }
                              className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                              aria-label={`Decrease ${p.name}`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={mainCartItem.quantity}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                if (Number.isFinite(val)) {
                                  updateCartItemQuantity(mainCartItem.cartId, val);
                                }
                              }}
                              className="w-16 text-center py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold font-mono text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() => addMainProductToCartDirect(p, defUnit, 1)}
                              className="w-8 h-8 rounded-lg bg-[#0E6A33] text-white flex items-center justify-center hover:bg-[#0B592B] cursor-pointer"
                              aria-label={`Increase ${p.name}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Variant Rows */}
                {getProductVariants(variantPickerProduct).map((variant) => {
                  const vAvail = getVariantAvailableBase(variant);
                  const vCartItem = cartItems.find(
                    (c) => c.productId === variantPickerProduct.id && c.variantId === variant.id
                  );
                  const inCartQty = vCartItem ? roundStockQty(vCartItem.quantity) : 0;
                  const vUnit = variant.unit || getProductBaseUnit(variantPickerProduct) || 'pcs';
                  const allowNegVar = Boolean(
                    allowNegativeInventory || variantPickerProduct.allowNegativeStock || variant.allowNegativeStock
                  );
                  const isOut = !allowNegVar && roundStockQty(vAvail - getCartReservedBaseForVariant(variantPickerProduct.id, variant.id)) <= 0;

                  return (
                    <div
                      key={variant.id}
                      className={`w-full p-3 rounded-xl border transition space-y-2.5 ${
                        inCartQty > 0
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-[#0E6A33]'
                          : isOut
                          ? 'opacity-60 bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                          : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {resolveCloudMediaUrl(variant.image || variantPickerProduct.image) ? (
                            <img
                              src={resolveCloudMediaUrl(variant.image || variantPickerProduct.image)}
                              alt={variant.name}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-xl object-contain bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-400">
                              <Package className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {variant.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 text-[9px] font-bold uppercase tracking-wide shrink-0">
                                Variant
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                              {variant.itemId && <span className="font-mono">#{variant.itemId}</span>}
                              {variant.color && <span>· {variant.color}</span>}
                              <span>
                                · Stock: {formatQtyNumber(vAvail)} {vUnit}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          {(() => {
                            const vOffer = getPosOfferPrice(Number(variant.sellingPrice || 0), variantPickerProduct.offerPercent);
                            return (
                              <div className="space-y-0.5">
                                {vOffer.hasOffer && (
                                  <div className="text-[10px] font-mono text-slate-400 line-through tabular-nums">
                                    {formatCurrency(vOffer.originalPrice, currency)}
                                  </div>
                                )}
                                <div className={`text-xs sm:text-sm font-extrabold font-mono ${vOffer.hasOffer ? 'text-rose-600 dark:text-rose-400' : 'text-[#0E6A33] dark:text-emerald-400'}`}>
                                  {formatCurrency(vOffer.finalPrice, currency)}
                                </div>
                              </div>
                            );
                          })()}
                          {inCartQty <= 0 && (
                            <button
                              type="button"
                              disabled={isOut}
                              onClick={() => addVariantToCart(variantPickerProduct, variant, 1)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-[11px] font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {vCartItem && inCartQty > 0 && (
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-900/60">
                          <span className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-300">
                            Quantity ({vUnit})
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartItemQuantity(
                                  vCartItem.cartId,
                                  roundStockQty(vCartItem.quantity - 1)
                                )
                              }
                              className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                              aria-label={`Decrease ${variant.name}`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={vCartItem.quantity}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                if (Number.isFinite(val)) {
                                  updateCartItemQuantity(vCartItem.cartId, val);
                                }
                              }}
                              className="w-16 text-center py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold font-mono text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() => addVariantToCart(variantPickerProduct, variant, 1)}
                              className="w-8 h-8 rounded-lg bg-[#0E6A33] text-white flex items-center justify-center hover:bg-[#0B592B] cursor-pointer"
                              aria-label={`Increase ${variant.name}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setVariantPickerProduct(null)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
                >
                  Add Another Product
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVariantPickerProduct(null);
                    setMobilePanel('cart');
                  }}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Go to Cart ({cartItems.length})</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* DRAFTS MODAL */}
      {showDraftsModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Saved POS Drafts ({drafts.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDraftsModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {drafts.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
                    No saved drafts yet. Use "Save Draft" in POS Mode to hold an order and finish it later.
                  </div>
                ) : (
                  drafts.map((d) => {
                    const draftTotal = roundCurrency(
                      (d.items || []).reduce((s, i) => s + (i.totalPrice || i.sellingPrice * i.quantity), 0)
                    );
                    return (
                      <div
                        key={d.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {d.title || d.customerName || 'POS Draft Order'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {d.items.length} item{d.items.length === 1 ? '' : 's'} ·{' '}
                            {formatCurrency(draftTotal, currency)} · {d.paymentMethod}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Saved {new Date(d.updatedAt || d.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadDraft(d)}
                            className="px-3 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold cursor-pointer"
                          >
                            Resume
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDraft(d.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            aria-label="Delete draft"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* IMMEDIATE CUSTOMER RECEIPT PRINT MODAL */}
      {completedReceiptModal.open &&
        completedReceiptModal.receipt &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[95] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Order Completed · #{completedReceiptModal.receipt.receiptNumber}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {completedReceiptModal.thermalPrinted
                        ? completedReceiptModal.thermalMessage || 'Sent directly to thermal printer'
                        : 'Customer receipt ready to print or share'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCompletedReceiptModal({ open: false })}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 bg-slate-100 dark:bg-slate-950">
                <ReceiptLayoutRenderer
                  data={{
                    storeName: business?.name || 'QuickReceipt Business',
                    businessDescription: business?.description,
                    phone: business?.phone,
                    email: business?.email,
                    address: business?.address,
                    taxNumber: business?.taxNumber,
                    logo: business?.logo,
                    signature: business?.signature,
                    customFooter: business?.customFooter,
                    receiptNumber: completedReceiptModal.receipt.receiptNumber,
                    createdAt: completedReceiptModal.receipt.createdAt,
                    customerName: completedReceiptModal.receipt.customerName,
                    customerPhone: completedReceiptModal.receipt.customerPhone,
                    servedBy: completedReceiptModal.receipt.servedByName,
                    documentType: 'receipt',
                    paymentMethod: receiptDisplayPaymentMethod(completedReceiptModal.receipt),
                    paymentStatus: completedReceiptModal.receipt.paymentStatus,
                    items: completedReceiptModal.receipt.items,
                    subtotal: completedReceiptModal.receipt.subtotal,
                    discountAmount: completedReceiptModal.receipt.discountAmount,
                    total: completedReceiptModal.receipt.total,
                    amountPaid: completedReceiptModal.receipt.amountPaid,
                    balance: completedReceiptModal.receipt.balance,
                    notes: completedReceiptModal.receipt.notes,
                    nonReturnable: completedReceiptModal.receipt.nonReturnable,
                    currency: completedReceiptModal.receipt.currency || currency,
                    template: completedReceiptModal.receipt.template,
                    isSample: false,
                  }}
                />
              </div>

              <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  id="btn-pos-print-receipt-now"
                  type="button"
                  onClick={() => handlePrintFromCompletedModal()}
                  className="py-2.5 px-3 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!completedReceiptModal.receipt) return;
                    const res = await PdfGenerator.downloadPdf(completedReceiptModal.receipt);
                    showToast(res.message);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!completedReceiptModal.receipt) return;
                    const res = await PdfGenerator.shareReceiptPdf(completedReceiptModal.receipt);
                    if (!res.shared && res.message) showToast(res.message);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCompletedReceiptModal({ open: false })}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold cursor-pointer"
                >
                  Next Sale
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <ThermalPrinterSetupModal
        isOpen={printerSetupModal.open}
        initialError={printerSetupModal.error}
        onClose={() => {
          const p = StorageService.getSavedThermalPrinter();
          setSavedPrinterDevice(p && p.id && p.id !== 'system-default' ? p : undefined);
          setPrinterSetupModal({ open: false });
        }}
        onPrinterConnected={async (printer) => {
          const rec = printerSetupModal.pendingReceipt;
          setSavedPrinterDevice(printer);
          setPrinterSetupModal({ open: false });
          if (rec) {
            await handlePrintFromCompletedModal(printer, rec);
          } else {
            showToast(`Connected to ${printer.name}!`);
          }
        }}
      />

      {/* MENU ITEM VARIANT SELECTION MODAL */}
      {menuVariantPickerItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setMenuVariantPickerItem(null)}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    Add to Cart · {menuVariantPickerItem.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Choose standard size or a variant
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuVariantPickerItem(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
                {(() => {
                  const m = menuVariantPickerItem;
                  const stdCartItem = cartItems.find((c) => c.menuItemId === m.id && !c.variantId);
                  const stdQty = stdCartItem ? roundStockQty(stdCartItem.quantity) : 0;
                  return (
                    <div
                      className={`p-3 rounded-xl border space-y-2 ${
                        stdQty > 0
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-[#0E6A33]'
                          : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {m.photoUrl ? (
                            <img src={m.photoUrl} alt={m.name} className="w-11 h-11 rounded-xl object-contain shrink-0 border border-slate-200 dark:border-slate-700" />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-slate-800 flex items-center justify-center text-amber-600 shrink-0">
                              <Utensils className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{m.name}</div>
                            <span className="text-[10px] font-bold text-slate-500">Standard</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <div className="text-xs font-extrabold font-mono text-[#0E6A33] dark:text-emerald-400">
                            {formatCurrency(m.price, currency)}
                          </div>
                          {stdQty <= 0 && (
                            <button
                              type="button"
                              onClick={() => addMenuItemToCart(m, undefined, 1)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E6A33] text-white text-[11px] font-bold cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </div>
                      {stdCartItem && stdQty > 0 && (
                        <div className="flex items-center justify-between pt-2 border-t border-emerald-200/70 dark:border-emerald-900/60">
                          <span className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-300">Quantity</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateCartItemQuantity(stdCartItem.cartId, roundStockQty(stdCartItem.quantity - 1))}
                              className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={stdCartItem.quantity}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                if (Number.isFinite(val)) updateCartItemQuantity(stdCartItem.cartId, val);
                              }}
                              className="w-16 text-center py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => addMenuItemToCart(m, undefined, 1)}
                              className="w-8 h-8 rounded-lg bg-[#0E6A33] text-white flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {(menuVariantPickerItem.variants || [])
                  .filter((v) => v.isAvailable !== false)
                  .map((mv) => {
                    const mvCartItem = cartItems.find(
                      (c) => c.menuItemId === menuVariantPickerItem.id && c.variantId === mv.id
                    );
                    const mvQty = mvCartItem ? roundStockQty(mvCartItem.quantity) : 0;
                    return (
                      <div
                        key={mv.id}
                        className={`p-3 rounded-xl border space-y-2 ${
                          mvQty > 0
                            ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-[#0E6A33]'
                            : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{mv.name}</div>
                            <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400">Variant</span>
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <div className="text-xs font-extrabold font-mono text-[#0E6A33] dark:text-emerald-400">
                              {formatCurrency(mv.price, currency)}
                            </div>
                            {mvQty <= 0 && (
                              <button
                                type="button"
                                onClick={() => addMenuItemToCart(menuVariantPickerItem, mv, 1)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E6A33] text-white text-[11px] font-bold cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add</span>
                              </button>
                            )}
                          </div>
                        </div>
                        {mvCartItem && mvQty > 0 && (
                          <div className="flex items-center justify-between pt-2 border-t border-emerald-200/70 dark:border-emerald-900/60">
                            <span className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-300">Quantity</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => updateCartItemQuantity(mvCartItem.cartId, roundStockQty(mvCartItem.quantity - 1))}
                                className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={mvCartItem.quantity}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  if (Number.isFinite(val)) updateCartItemQuantity(mvCartItem.cartId, val);
                                }}
                                className="w-16 text-center py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => addMenuItemToCart(menuVariantPickerItem, mv, 1)}
                                className="w-8 h-8 rounded-lg bg-[#0E6A33] text-white flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMenuVariantPickerItem(null)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
                >
                  Add Another Item
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuVariantPickerItem(null);
                    setMobilePanel('cart');
                  }}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Go to Cart ({cartItems.length})</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <CreateOrderModal
        isOpen={showCreateOrderModal}
        venueType={venueType}
        currency={currency}
        customers={customers}
        products={products}
        initialOrderKind={createOrderInitialKind}
        initialRoom={createOrderInitialRoom}
        actor={orderActor}
        onClose={() => {
          setShowCreateOrderModal(false);
          setCreateOrderInitialRoom(null);
        }}
        onSaved={(savedOrd) => {
          setShowCreateOrderModal(false);
          setCreateOrderInitialRoom(null);
          syncHospitalityData();
          setPosTab(savedOrd.orderKind === 'room' || savedOrd.orderType === 'room_booking' ? 'rooms' : 'orders');
          showToast(`Order ${savedOrd.orderNumber || ''} saved!`);
        }}
        showToast={showToast}
      />

      <OrderDetailModal
        order={selectedOrderForDetail}
        currency={currency}
        activeOperator={actorCtx.isOwner ? null : workers.find((w) => w.id === actorCtx.actorId) || null}
        actor={orderActor}
        workers={workers}
        departments={StorageService.getDepartments()}
        allOrders={orders}
        onClose={() => setSelectedOrderForDetail(null)}
        onOrderUpdated={(updated) => {
          setSelectedOrderForDetail(updated);
          syncHospitalityData();
        }}
        onOrderDeleted={() => {
          setSelectedOrderForDetail(null);
          syncHospitalityData();
        }}
        onRequestEdit={() => {
          setSelectedOrderForDetail(null);
          setCreateOrderInitialKind('menu');
          setShowCreateOrderModal(true);
        }}
        showToast={showToast}
      />

      <FacilityUsageModal
        isOpen={facilityUsageModal.open}
        onClose={() => setFacilityUsageModal({ open: false })}
        currency={currency}
        facilities={hotelFacilities}
        workers={workers}
        customers={customers}
        initialFacilityId={facilityUsageModal.facilityId}
        initialExtraFeeId={facilityUsageModal.extraFeeId}
        onSaved={() => {
          syncHospitalityData();
          onSaleCompleted();
        }}
        notify={(_type, msg) => showToast(msg)}
      />
    </div>
  );
};
