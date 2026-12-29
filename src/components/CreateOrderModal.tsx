import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BedDouble,
  Building2,
  CalendarClock,
  Check,
  ClipboardList,
  Lock,
  MapPin,
  Minus,
  Package,
  Plus,
  PlusCircle,
  Scan,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  User,
  Users,
  Utensils,
  Wine,
  X,
} from 'lucide-react';
import {
  BusinessBranch,
  BusinessOrder,
  BusinessRoom,
  BusinessWorker,
  Customer,
  HospitalityVenueType,
  HotelFacility,
  InventoryProduct,
  MenuCategory,
  MenuItem,
  MenuRecipeIngredient,
  OrderAssignmentMode,
  OrderKind,
  OrderType,
  RoomBookingDetails,
  RoomStayType,
  SalePriceTier,
} from '../types';
import { formatPricingMethodLabel, formatPricingUnitShort } from '../services/facilityService';
import { extractPhotoList } from '../utils/planEntitlements';
import { StorageService } from '../services/storage';
import { OrderActor, OrderService } from '../services/orderService';
import { formatCurrency } from '../utils/currencies';
import {
  calculateOrderTotals,
  calculateRoomBookingCharge,
  getDefaultOrderTypeForVenue,
  getMenuOrderOptions,
  getVenueOrderCopy,
  getVenueOrderTypeOptions,
  ORDER_TYPE_META,
} from '../utils/orderHelpers';
import {
  findProductAndUnitByBarcode,
  formatInventoryStockLabel,
  getCostPerBaseUnit,
  getDefaultSellingUnit,
  getProductBaseUnit,
  getProductSellingPriceBounds,
  getSellableUnits,
  getUnitSellingPrice,
  hasProductRetailPriceLimits,
  hasProductWholesalePriceLimits,
  roundCurrency,
  roundStockQty,
  validateProductSellingPrice,
} from '../utils/unitConversion';
import { useUsbBarcodeScanner } from '../hooks/useUsbBarcodeScanner';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PhoneInputField } from './PhoneInputField';

interface DraftOrderLine {
  key: string;
  productId?: string;
  menuItemId?: string;
  categoryId?: string;
  categoryName?: string;
  departmentId?: string;
  departmentName?: string;
  itemName: string;
  quantity: number;
  unitId?: string;
  unitName?: string;
  conversionToBase: number;
  unitPrice: number;
  officialUnitPrice?: number;
  costPerBase: number;
  variant?: string;
  specialInstructions?: string;
  recipeIngredients?: MenuRecipeIngredient[];
  photoUrl?: string;
  isCustom?: boolean;
  isRoomCharge?: boolean;
  priceTier?: SalePriceTier;
  overrideReason?: string;
}

interface CreateOrderModalProps {
  isOpen: boolean;
  venueType: HospitalityVenueType;
  currency: string;
  customers: Customer[];
  products: InventoryProduct[];
  editingOrder?: BusinessOrder | null;
  initialOrderKind?: OrderKind;
  initialRoom?: BusinessRoom | null;
  actor?: OrderActor;
  onClose: () => void;
  onSaved: (order: BusinessOrder) => void;
  showToast: (msg: string) => void;
}

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultDatesForStay(stayType: RoomStayType, shortHours = 4): { checkIn: string; expectedOut: string } {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime());
  if (stayType === 'short_stay') {
    end.setHours(end.getHours() + Math.max(1, shortHours || 4));
  } else if (stayType === 'hourly') {
    end.setHours(end.getHours() + 2);
  } else {
    end.setDate(end.getDate() + 1);
    end.setHours(11, 0, 0, 0);
  }
  return {
    checkIn: toLocalDateTimeInputValue(start),
    expectedOut: toLocalDateTimeInputValue(end),
  };
}

export const CreateOrderModal: React.FC<CreateOrderModalProps> = ({
  isOpen,
  venueType,
  currency,
  customers,
  products,
  editingOrder,
  initialOrderKind,
  initialRoom,
  actor,
  onClose,
  onSaved,
  showToast,
}) => {
  const isEditing = Boolean(editingOrder);
  const effectiveVenue = editingOrder?.venueType || venueType;
  const venueCopy = getVenueOrderCopy(effectiveVenue);
  const orderTypeOptions = useMemo(() => getVenueOrderTypeOptions(effectiveVenue), [effectiveVenue]);

  const actorCtx = useMemo(() => (isOpen ? StorageService.getActiveActorContext() : null), [isOpen]);
  const canOverridePrices = Boolean(
    actorCtx?.isOwner || StorageService.hasCurrentActorPermission('overridePrices')
  );
  const canApplyDiscounts = Boolean(
    actorCtx?.isOwner || StorageService.hasCurrentActorPermission('applyDiscounts')
  );
  const defaultPriceTier: SalePriceTier = useMemo(
    () => (StorageService.getProfile()?.businessType === 'wholesale' ? 'wholesale' : 'retail'),
    [isOpen]
  );

  const branches: BusinessBranch[] = useMemo(
    () => (isOpen ? StorageService.getBranches().filter((b) => b.isActive !== false) : []),
    [isOpen]
  );
  const workers: BusinessWorker[] = useMemo(
    () => (isOpen ? StorageService.getWorkers().filter((w) => w.isActive !== false) : []),
    [isOpen]
  );
  const menuCategories: MenuCategory[] = useMemo(
    () => (isOpen ? StorageService.getMenuCategories().filter((c) => c.isActive !== false) : []),
    [isOpen]
  );
  const catalogMenuItems: MenuItem[] = useMemo(() => {
    if (!isOpen) return [];
    const primary = StorageService.getMenuItems().filter((m) => m.isAvailable !== false);
    if (primary.length > 0) return primary;
    // Seamless fallback to legacy hosted QR menu items if formal catalog is still empty
    const pages = StorageService.getHostedQRPages();
    const first = pages[0];
    if (!Array.isArray(first?.menuItems)) return [];
    return first.menuItems
      .filter((m) => m.isAvailable !== false)
      .map((m) => ({
        id: m.id,
        categoryId: '',
        categoryName: m.category || 'Menu',
        name: m.name,
        description: m.description,
        price: Number(m.price) || 0,
        photoUrl: m.photoUrl,
        isAvailable: m.isAvailable !== false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }));
  }, [isOpen]);

  const businessRooms: BusinessRoom[] = useMemo(() => {
    if (!isOpen) return [];
    const reconciled = StorageService.reconcileRoomsBidirectional();
    const qrRooms = reconciled.qrRooms || [];
    return (reconciled.businessRooms || []).map((r) => {
      const matchedQr = qrRooms.find(
        (qr) =>
          qr.id === r.id ||
          qr.id === r.linkedQrRoomId ||
          qr.id === r.qrRoomId ||
          qr.name.trim().toLowerCase() === r.name.trim().toLowerCase() ||
          qr.name.replace(/^room\s+/i, '').trim().toLowerCase() ===
            r.roomNumber.replace(/^room\s+/i, '').trim().toLowerCase()
      );
      const mergedPhotos = Array.from(
        new Set([...extractPhotoList(r), ...(matchedQr ? extractPhotoList(matchedQr) : [])])
      );
      return mergedPhotos.length > 0 ? { ...r, photos: mergedPhotos } : r;
    });
  }, [isOpen]);

  const hotelFacilities: HotelFacility[] = useMemo(
    () => (isOpen ? StorageService.getHotelFacilities().filter((f) => f.isAvailable !== false) : []),
    [isOpen]
  );

  const availableBusinessRooms: BusinessRoom[] = useMemo(
    () =>
      businessRooms.filter(
        (r) => r.isAvailable !== false || (Boolean(editingOrder) && editingOrder?.roomBooking?.roomId === r.id)
      ),
    [businessRooms, editingOrder]
  );

  const allowNegativeInventory = useMemo(
    () => Boolean(StorageService.getSettings()?.allowNegativeInventory),
    [isOpen]
  );

  const [orderKind, setOrderKind] = useState<OrderKind>('menu');
  const [orderType, setOrderType] = useState<OrderType>(() =>
    editingOrder?.orderType === 'room_service'
      ? 'dine_in'
      : editingOrder?.orderType || getDefaultOrderTypeForVenue(effectiveVenue)
  );
  const [branchId, setBranchId] = useState<string>('');
  const [assignmentMode, setAssignmentMode] = useState<OrderAssignmentMode>('individual');
  const [assignedAttendantId, setAssignedAttendantId] = useState<string>('');

  const [customerId, setCustomerId] = useState<string>(editingOrder?.customerId || '');
  const [customerName, setCustomerName] = useState<string>(editingOrder?.customerName || '');
  const [customerPhone, setCustomerPhone] = useState<string>(editingOrder?.customerPhone || '');
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState<boolean>(false);

  const [tableNumber, setTableNumber] = useState<string>(editingOrder?.tableNumber || '');
  const [roomNumber, setRoomNumber] = useState<string>(editingOrder?.roomNumber || '');
  const [deliveryAddress, setDeliveryAddress] = useState<string>(editingOrder?.deliveryAddress || '');

  // Room booking fields
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [stayType, setStayType] = useState<RoomStayType>('overnight');
  const [checkInAt, setCheckInAt] = useState<string>(() => defaultDatesForStay('overnight').checkIn);
  const [expectedCheckoutAt, setExpectedCheckoutAt] = useState<string>(
    () => defaultDatesForStay('overnight').expectedOut
  );
  const [customRoomRate, setCustomRoomRate] = useState<string>('');

  const [discountAmount, setDiscountAmount] = useState<string>('');
  const [additionalCharges, setAdditionalCharges] = useState<string>('');
  const [deliveryFee, setDeliveryFee] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [lines, setLines] = useState<DraftOrderLine[]>([]);
  const [sourceTab, setSourceTab] = useState<'menu' | 'stock' | 'services' | 'custom'>('menu');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<string>('all');
  const [selectedVariantByMenu, setSelectedVariantByMenu] = useState<Record<string, string>>({});
  const [variantPickerMenuItem, setVariantPickerMenuItem] = useState<MenuItem | null>(null);
  const [itemSearch, setItemSearch] = useState<string>('');
  const [selectedUnitByProduct, setSelectedUnitByProduct] = useState<Record<string, string>>({});
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Custom item fields
  const [customName, setCustomName] = useState<string>('');
  const [customQty, setCustomQty] = useState<string>('1');
  const [customUnit, setCustomUnit] = useState<string>('plate');
  const [customPrice, setCustomPrice] = useState<string>('');
  const [customVariant, setCustomVariant] = useState<string>('');
  const [customNote, setCustomNote] = useState<string>('');

  // Attendant candidates for assignment
  const attendantCandidates = useMemo(
    () =>
      workers.filter(
        (w) =>
          (!branchId || !w.branchId || w.branchId === 'all' || w.branchId === branchId) &&
          (w.isAttendant ||
            (w.role || '').toLowerCase().includes('cashier') ||
            (w.role || '').toLowerCase().includes('manager') ||
            (w.role || '').toLowerCase().includes('reception') ||
            (w.role || '').toLowerCase().includes('attendant') ||
            Boolean(w.orderPermissions?.completePayments) ||
            Boolean(w.orderPermissions?.recordPayments))
      ),
    [workers, branchId]
  );

  const selectedRoomObj = useMemo(
    () =>
      businessRooms.find(
        (r) =>
          (selectedRoomId && r.id === selectedRoomId) ||
          (roomNumber && r.roomNumber.trim().toLowerCase() === roomNumber.trim().toLowerCase())
      ) || null,
    [businessRooms, selectedRoomId, roomNumber]
  );

  const selectedRoomPhotos = useMemo(
    () => (selectedRoomObj ? extractPhotoList(selectedRoomObj) : []),
    [selectedRoomObj]
  );
  const [selectedRoomPhotoIdx, setSelectedRoomPhotoIdx] = useState<number>(0);

  useEffect(() => {
    setSelectedRoomPhotoIdx(0);
  }, [isOpen, selectedRoomId]);

  // Reset form cleanly when opened
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setIsSubmitting(false);
    setItemSearch('');
    setCustomerSearch('');
    setShowCustomerDropdown(false);
    setMenuCategoryFilter('all');
    setCustomName('');
    setCustomQty('1');
    setCustomUnit(effectiveVenue === 'bar' ? 'glass' : 'plate');
    setCustomPrice('');
    setCustomVariant('');
    setCustomNote('');

    const ctx = StorageService.getActiveActorContext();
    const creatorWorker =
      actor?.staffId ? workers.find((w) => w.id === actor.staffId) : ctx.worker;

    if (editingOrder) {
      const kind: OrderKind =
        editingOrder.orderKind === 'room' || editingOrder.orderType === 'room_booking' ? 'room' : 'menu';
      setOrderKind(kind);
      setOrderType(
        kind === 'menu' && editingOrder.orderType === 'room_service'
          ? 'dine_in'
          : editingOrder.orderType
      );
      setBranchId(editingOrder.branchId || '');
      setAssignmentMode(editingOrder.assignmentMode || 'individual');
      setAssignedAttendantId(editingOrder.assignedAttendantId || '');
      setCustomerId(editingOrder.customerId || '');
      setCustomerName(editingOrder.customerName || '');
      setCustomerPhone(editingOrder.customerPhone || '');
      setTableNumber(
        editingOrder.tableNumber ||
          (kind === 'menu'
            ? (editingOrder.roomNumber || '').replace(/^(?:room|rm)\s+/i, '').trim()
            : '')
      );
      setRoomNumber(
        kind === 'room'
          ? editingOrder.roomNumber || editingOrder.roomBooking?.roomNumber || ''
          : ''
      );
      setDeliveryAddress(editingOrder.deliveryAddress || '');
      setDiscountAmount(editingOrder.discountAmount ? String(editingOrder.discountAmount) : '');
      setAdditionalCharges(editingOrder.additionalCharges ? String(editingOrder.additionalCharges) : '');
      setDeliveryFee(editingOrder.deliveryFee ? String(editingOrder.deliveryFee) : '');
      setNotes(editingOrder.notes || '');

      if (editingOrder.roomBooking) {
        setSelectedRoomId(editingOrder.roomBooking.roomId || '');
        setStayType(editingOrder.roomBooking.stayType || 'overnight');
        setCheckInAt(
          editingOrder.roomBooking.checkInAt
            ? toLocalDateTimeInputValue(new Date(editingOrder.roomBooking.checkInAt))
            : defaultDatesForStay('overnight').checkIn
        );
        setExpectedCheckoutAt(
          editingOrder.roomBooking.expectedCheckoutAt
            ? toLocalDateTimeInputValue(new Date(editingOrder.roomBooking.expectedCheckoutAt))
            : defaultDatesForStay('overnight').expectedOut
        );
        setCustomRoomRate(String(editingOrder.roomBooking.unitPriceUsed || ''));
      }

      setLines(
        (editingOrder.items || []).map((it, idx) => ({
          key: it.id || `edit-${idx}`,
          productId: it.productId,
          menuItemId: it.menuItemId,
          categoryId: it.categoryId,
          categoryName: it.categoryName,
          departmentId: it.departmentId,
          departmentName: it.departmentName,
          itemName: it.itemName,
          quantity: it.quantity,
          unitId: it.unitId,
          unitName: it.unitName,
          conversionToBase: it.conversionToBase || 1,
          unitPrice: it.unitPrice,
          officialUnitPrice: it.officialUnitPrice,
          costPerBase: it.costPerBase || 0,
          variant: it.variant,
          specialInstructions: it.specialInstructions,
          recipeIngredients: it.recipeIngredients,
          photoUrl: it.photoUrl,
          isCustom: it.isCustom,
          isRoomCharge: it.isRoomCharge,
          priceTier: it.priceTier || defaultPriceTier,
          overrideReason: it.priceOverride?.reason,
        }))
      );
      setSourceTab(catalogMenuItems.length > 0 ? 'menu' : products.length > 0 ? 'stock' : 'custom');
    } else {
      const targetKind: OrderKind = initialOrderKind || (initialRoom ? 'room' : 'menu');
      setOrderKind(targetKind);
      setOrderType(
        targetKind === 'room' ? 'room_booking' : getDefaultOrderTypeForVenue(effectiveVenue)
      );
      const lockedBranch =
        ctx.branchId && ctx.branchId !== 'all'
          ? ctx.branchId
          : branches.length === 1
          ? branches[0].id
          : '';
      setBranchId(lockedBranch);

      const defaultAttId = creatorWorker?.defaultAttendantId || '';
      if (defaultAttId) {
        setAssignmentMode('individual');
        setAssignedAttendantId(defaultAttId);
      } else {
        setAssignmentMode(targetKind === 'room' ? 'individual' : 'department_broadcast');
        setAssignedAttendantId('');
      }

      setCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setTableNumber('');
      const firstAvailRoom = initialRoom || (targetKind === 'room' ? availableBusinessRooms[0] : undefined);
      setRoomNumber(firstAvailRoom?.roomNumber || '');
      setSelectedRoomId(firstAvailRoom?.id || '');
      setStayType('overnight');
      const dDates = defaultDatesForStay('overnight', firstAvailRoom?.shortStayDurationHours);
      setCheckInAt(dDates.checkIn);
      setExpectedCheckoutAt(dDates.expectedOut);
      setCustomRoomRate('');
      setDeliveryAddress('');
      setDiscountAmount('');
      setAdditionalCharges('');
      setDeliveryFee('');
      setNotes('');
      setLines([]);
      setSourceTab(catalogMenuItems.length > 0 ? 'menu' : products.length > 0 ? 'stock' : 'custom');
    }
  }, [isOpen, editingOrder, effectiveVenue, initialOrderKind, initialRoom]);

  // Room booking pricing computation
  const computedRoomCharge = useMemo(() => {
    if (orderKind !== 'room') return null;
    const roomRef = selectedRoomObj || {
      overnightPrice: Number(customRoomRate) || 0,
      shortStayPrice: Number(customRoomRate) || 0,
      shortStayDurationHours: 4,
      hourlyPrice: Number(customRoomRate) || 0,
    };
    const calc = calculateRoomBookingCharge({
      room: roomRef,
      stayType,
      checkInAt: checkInAt ? new Date(checkInAt).toISOString() : new Date().toISOString(),
      expectedCheckoutAt: expectedCheckoutAt
        ? new Date(expectedCheckoutAt).toISOString()
        : new Date(Date.now() + 86400000).toISOString(),
    });
    const effectiveRate =
      canOverridePrices && customRoomRate.trim() !== '' && Number(customRoomRate) >= 0
        ? roundCurrency(Number(customRoomRate))
        : calc.officialRate;
    return {
      ...calc,
      effectiveRate,
      totalCharge: roundCurrency(effectiveRate * calc.unitsCount),
    };
  }, [orderKind, selectedRoomObj, stayType, checkInAt, expectedCheckoutAt, customRoomRate, canOverridePrices]);

  // Real-time overlap validation for Room Orders
  const roomConflictWarning = useMemo(() => {
    if (!isOpen || orderKind !== 'room') return null;
    const targetNum = selectedRoomObj?.roomNumber || roomNumber.trim();
    if (!targetNum || !checkInAt || !expectedCheckoutAt) return null;
    const res = StorageService.checkRoomAvailability(
      targetNum,
      new Date(checkInAt).toISOString(),
      new Date(expectedCheckoutAt).toISOString(),
      editingOrder?.id
    );
    return res.available ? null : res.reason || 'Room already booked in this time range.';
  }, [isOpen, orderKind, selectedRoomObj, roomNumber, checkInAt, expectedCheckoutAt, editingOrder?.id]);

  // Keep room charge line synced automatically when orderKind === 'room'
  useEffect(() => {
    if (!isOpen || orderKind !== 'room' || !computedRoomCharge) return;
    const targetRoomLabel = selectedRoomObj?.roomNumber || roomNumber.trim() || 'Room';
    const stayLabel =
      stayType === 'short_stay' ? 'Short Stay' : stayType === 'hourly' ? 'Hourly Stay' : 'Overnight Stay';
    const roomLine: DraftOrderLine = {
      key: 'room-stay-primary',
      itemName: `Room ${targetRoomLabel} · ${stayLabel}`,
      quantity: computedRoomCharge.unitsCount,
      unitName: stayType === 'overnight' ? 'night' : stayType === 'hourly' ? 'hour' : 'session',
      conversionToBase: 1,
      unitPrice: computedRoomCharge.effectiveRate,
      officialUnitPrice: computedRoomCharge.officialRate,
      costPerBase: 0,
      variant: selectedRoomObj?.roomType,
      photoUrl: selectedRoomPhotos[0] || undefined,
      isCustom: false,
      isRoomCharge: true,
    };
    setLines((prev) => {
      const extras = prev.filter((l) => !l.isRoomCharge);
      return [roomLine, ...extras];
    });
  }, [isOpen, orderKind, selectedRoomObj, selectedRoomPhotos, roomNumber, stayType, computedRoomCharge]);

  const filteredCustomers = useMemo(() => {
    const q = (customerSearch || customerName).trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.contact && c.contact.toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [customers, customerSearch, customerName]);

  const filteredProducts = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 30);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.itemId && p.itemId.toLowerCase().includes(q)) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      )
      .slice(0, 30);
  }, [products, itemSearch]);

  const filteredMenuItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return catalogMenuItems.filter((m) => {
      if (menuCategoryFilter !== 'all') {
        const catIdMatch = m.categoryId === menuCategoryFilter;
        const catNameMatch =
          (m.categoryName || '').toLowerCase() ===
          (menuCategories.find((c) => c.id === menuCategoryFilter)?.name || '').toLowerCase();
        if (!catIdMatch && !catNameMatch) return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.categoryName && m.categoryName.toLowerCase().includes(q)) ||
        (m.description && m.description.toLowerCase().includes(q))
      );
    });
  }, [catalogMenuItems, itemSearch, menuCategoryFilter, menuCategories]);

  const filteredFacilities = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return hotelFacilities.filter((f) => {
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        (f.description && f.description.toLowerCase().includes(q))
      );
    });
  }, [hotelFacilities, itemSearch]);

  const addProductLine = (prod: InventoryProduct, unitIdOverride?: string) => {
    const sellable = getSellableUnits(prod);
    const chosenId = unitIdOverride || selectedUnitByProduct[prod.id];
    const unit = sellable.find((u) => u.id === chosenId) || getDefaultSellingUnit(prod);
    const unitPrice = getUnitSellingPrice(prod, unit);
    const costPerBase = getCostPerBaseUnit(prod);
    const conv = unit?.conversionToBase > 0 ? unit.conversionToBase : 1;
    const unitName = unit?.unitName || getProductBaseUnit(prod);
    const defaultVariant = prod.sizes && prod.sizes.length === 1 ? prod.sizes[0] : undefined;

    setLines((prev) => {
      const existingIdx = prev.findIndex(
        (l) => l.productId === prod.id && (l.unitId || '') === (unit?.id || '') && !l.specialInstructions && !l.isRoomCharge
      );
      if (existingIdx >= 0) {
        return prev.map((l, idx) =>
          idx === existingIdx ? { ...l, quantity: roundStockQty(l.quantity + 1) } : l
        );
      }
      return [
        ...prev,
        {
          key: `line-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          productId: prod.id,
          categoryId: prod.categoryId,
          itemName: prod.name,
          quantity: 1,
          unitId: unit?.id,
          unitName,
          conversionToBase: conv,
          unitPrice,
          officialUnitPrice: unitPrice,
          costPerBase,
          variant: defaultVariant,
          photoUrl: prod.image || undefined,
          isCustom: false,
          priceTier: defaultPriceTier,
        },
      ];
    });
    setFormError(null);
  };

  const addMenuItemLine = (item: MenuItem, explicitOptionKey?: string) => {
    const orderOptions = getMenuOrderOptions({
      mainPrice: Number(item.price) || 0,
      mainLabel: item.priceLabel,
      variants: item.variants,
    });

    if (!explicitOptionKey && orderOptions.length > 1) {
      setVariantPickerMenuItem(item);
      return;
    }

    const chosenOpt =
      (explicitOptionKey
        ? orderOptions.find((o) => o.key === explicitOptionKey)
        : undefined) || orderOptions[0];
    const chosenVariant = chosenOpt?.isMain ? undefined : chosenOpt?.variant;
    const officialPrice = roundCurrency(
      Number(chosenVariant ? chosenVariant.price : item.price) || 0
    );

    setLines((prev) => {
      const existingIdx = prev.findIndex(
        (l) =>
          l.menuItemId === item.id &&
          (l.variant || '') === (chosenVariant?.name || '') &&
          !l.specialInstructions
      );
      if (existingIdx >= 0) {
        return prev.map((l, idx) =>
          idx === existingIdx ? { ...l, quantity: roundStockQty(l.quantity + 1) } : l
        );
      }
      const vMultiplier =
        chosenVariant?.stockDeductionQty && chosenVariant.stockDeductionQty > 0
          ? chosenVariant.stockDeductionQty
          : 1;
      const vConv = roundStockQty(
        (chosenVariant?.conversionToBase || item.conversionToBase || 1) * vMultiplier
      );

      return [
        ...prev,
        {
          key: `menu-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          menuItemId: item.id,
          productId: chosenVariant?.linkedProductId || item.linkedProductId,
          categoryId: item.categoryId,
          categoryName: item.categoryName,
          departmentId: item.departmentId,
          departmentName: item.departmentName,
          itemName: item.name,
          quantity: 1,
          unitId: chosenVariant?.linkedUnitId || item.linkedUnitId,
          unitName: chosenVariant?.linkedUnitName || item.linkedUnitName || 'serving',
          conversionToBase: vConv,
          unitPrice: officialPrice,
          officialUnitPrice: officialPrice,
          costPerBase: 0,
          variant: chosenVariant?.name,
          recipeIngredients: chosenVariant?.recipeIngredients || item.recipeIngredients,
          photoUrl: item.photoUrl || undefined,
          isCustom: false,
        },
      ];
    });
    setFormError(null);
  };

  const addFacilityLine = (fac: HotelFacility) => {
    const unitLabel = formatPricingUnitShort(fac.pricingMethod);
    const facPhoto = extractPhotoList(fac)[0];
    const officialPrice = roundCurrency(Math.max(0, Number(fac.price) || 0));
    setLines((prev) => {
      const existingIdx = prev.findIndex(
        (l) => l.menuItemId === fac.id && !l.specialInstructions && !l.isRoomCharge
      );
      if (existingIdx >= 0) {
        return prev.map((l, idx) =>
          idx === existingIdx ? { ...l, quantity: roundStockQty(l.quantity + 1) } : l
        );
      }
      return [
        ...prev,
        {
          key: `srv-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          menuItemId: fac.id,
          categoryName: 'Services',
          departmentName: 'Facilities & Services',
          itemName: `${fac.name} (${formatPricingMethodLabel(fac.pricingMethod)})`,
          quantity: 1,
          unitName: unitLabel,
          conversionToBase: 1,
          unitPrice: officialPrice,
          officialUnitPrice: officialPrice,
          costPerBase: 0,
          photoUrl: facPhoto,
          isCustom: false,
        },
      ];
    });
    setFormError(null);
  };

  const handleAddCustomItem = () => {
    const cleanName = customName.trim();
    const qty = parseFloat(customQty) || 0;
    const price = parseFloat(customPrice) || 0;
    if (!cleanName) {
      setFormError('Enter an item name for the custom order item.');
      return;
    }
    if (qty <= 0) {
      setFormError('Custom item quantity must be greater than 0.');
      return;
    }
    setLines((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        itemName: cleanName,
        quantity: roundStockQty(qty),
        unitName: customUnit.trim() || 'item',
        conversionToBase: 1,
        unitPrice: roundCurrency(Math.max(0, price)),
        officialUnitPrice: roundCurrency(Math.max(0, price)),
        costPerBase: 0,
        variant: customVariant.trim() || undefined,
        specialInstructions: customNote.trim() || undefined,
        isCustom: true,
      },
    ]);
    setCustomName('');
    setCustomQty('1');
    setCustomPrice('');
    setCustomVariant('');
    setCustomNote('');
    setFormError(null);
  };

  const handleBarcodeLookup = (code: string) => {
    const match = findProductAndUnitByBarcode(products, code);
    if (!match) {
      showToast(`No product found for barcode "${code}"`);
      return;
    }
    addProductLine(match.product, match.matchedUnit.id);
    showToast(`Added ${match.product.name} (${match.matchedUnit.unitName})`);
  };

  useUsbBarcodeScanner({
    enabled: isOpen && !isScannerOpen && orderKind === 'menu',
    onScan: handleBarcodeLookup,
  });

  const handleLineUnitChange = (lineKey: string, newUnitId: string) => {
    setLines((prev) =>
      prev.map((line) => {
        if (line.key !== lineKey || !line.productId) return line;
        const prod = products.find((p) => p.id === line.productId);
        if (!prod) return line;
        const sellable = getSellableUnits(prod);
        const unit = sellable.find((u) => u.id === newUnitId);
        if (!unit) return line;
        const p = getUnitSellingPrice(prod, unit);
        return {
          ...line,
          unitId: unit.id,
          unitName: unit.unitName,
          conversionToBase: unit.conversionToBase > 0 ? unit.conversionToBase : 1,
          unitPrice: p,
          officialUnitPrice: p,
        };
      })
    );
  };

  const totals = useMemo(() => {
    return calculateOrderTotals({
      items: lines.map((l) => ({ quantity: l.quantity, unitPrice: l.unitPrice })),
      discountAmount: parseFloat(discountAmount) || 0,
      additionalCharges: parseFloat(additionalCharges) || 0,
      deliveryFee: parseFloat(deliveryFee) || 0,
      orderType,
      amountPaid: editingOrder?.amountPaid || 0,
      refundedAmount: editingOrder?.refundedAmount || 0,
    });
  }, [lines, discountAmount, additionalCharges, deliveryFee, orderType, editingOrder?.amountPaid, editingOrder?.refundedAmount]);

  const activeOrderTypeMeta = ORDER_TYPE_META[orderType];

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    if (lines.length === 0) {
      setFormError('Add at least one item to submit the order.');
      return;
    }

    let roomBookingPayload: RoomBookingDetails | undefined;
    let finalRoomNumber: string | undefined = undefined;
    const resolvedOrderType: OrderType =
      orderKind === 'room'
        ? 'room_booking'
        : orderType === 'room_service'
        ? 'dine_in'
        : orderType;

    if (orderKind === 'room') {
      const targetRoomNum = selectedRoomObj?.roomNumber || roomNumber.trim();
      if (!targetRoomNum) {
        setFormError('Select or enter a Room Number / Name for this room booking.');
        return;
      }
      if (!checkInAt || !expectedCheckoutAt || new Date(expectedCheckoutAt) <= new Date(checkInAt)) {
        setFormError('Expected Check-Out time must be after Check-In time.');
        return;
      }
      if (roomConflictWarning) {
        setFormError(roomConflictWarning);
        return;
      }
      finalRoomNumber = targetRoomNum;
      roomBookingPayload = {
        roomId: selectedRoomObj?.id || `room-ad-hoc-${targetRoomNum}`,
        roomNumber: targetRoomNum,
        roomName: selectedRoomObj?.name || `Room ${targetRoomNum}`,
        stayType,
        checkInAt: new Date(checkInAt).toISOString(),
        expectedCheckoutAt: new Date(expectedCheckoutAt).toISOString(),
        guestsCount:
          editingOrder?.roomBooking?.guestsCount ||
          Math.max(1, parseInt(String(selectedRoomObj?.occupancy || '1'), 10) || 1),
        officialRate: computedRoomCharge?.officialRate || 0,
        unitPriceUsed: computedRoomCharge?.effectiveRate || 0,
        unitsCount: computedRoomCharge?.unitsCount || 1,
        totalStayPrice: computedRoomCharge?.totalCharge || 0,
        pricingRuleApplied: computedRoomCharge?.pricingRuleApplied || '',
      };
    }

    const chosenBranch = branches.find((b) => b.id === branchId);
    const chosenAttendant = workers.find((w) => w.id === assignedAttendantId);

    setIsSubmitting(true);
    try {
      const payload = {
        venueType: effectiveVenue,
        orderKind,
        orderType: resolvedOrderType,
        branchId: chosenBranch?.id || (actorCtx?.branchId && actorCtx.branchId !== 'all' ? actorCtx.branchId : undefined),
        branchName: chosenBranch?.name || actorCtx?.branchName,
        assignmentMode,
        assignedAttendantId: assignmentMode === 'individual' ? chosenAttendant?.id : undefined,
        assignedAttendantName: assignmentMode === 'individual' ? chosenAttendant?.name : undefined,
        customerId: customerId || undefined,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        tableNumber:
          orderKind === 'menu' && (resolvedOrderType === 'dine_in' || resolvedOrderType === 'bar_counter')
            ? tableNumber.trim() || undefined
            : undefined,
        roomNumber: finalRoomNumber,
        deliveryAddress:
          orderKind === 'menu' && resolvedOrderType === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
        roomBooking: roomBookingPayload,
        items: lines.map((l) => ({
          productId: l.productId,
          menuItemId: l.menuItemId,
          categoryId: l.categoryId,
          categoryName: l.categoryName,
          departmentId: l.departmentId,
          departmentName: l.departmentName,
          itemName: l.itemName,
          quantity: l.quantity,
          unitId: l.unitId,
          unitName: l.unitName,
          conversionToBase: l.conversionToBase,
          unitPrice: l.unitPrice,
          officialUnitPrice: l.officialUnitPrice,
          costPerBase: l.costPerBase,
          variant: l.variant,
          specialInstructions: l.specialInstructions,
          recipeIngredients: l.recipeIngredients,
          photoUrl: l.photoUrl,
          isCustom: l.isCustom,
          isRoomCharge: l.isRoomCharge,
          priceTier: l.priceTier,
          ...(l.overrideReason?.trim()
            ? {
                priceOverride: {
                  overridden: true,
                  priceTier: l.priceTier || defaultPriceTier,
                  reason: l.overrideReason.trim(),
                },
              }
            : {}),
        })),
        discountAmount: canApplyDiscounts ? parseFloat(discountAmount) || 0 : editingOrder?.discountAmount || 0,
        additionalCharges: parseFloat(additionalCharges) || 0,
        deliveryFee: orderKind === 'menu' && orderType === 'delivery' ? parseFloat(deliveryFee) || 0 : 0,
        notes: notes.trim() || undefined,
        actor,
      };

      const res = editingOrder
        ? await OrderService.updatePendingOrder(editingOrder.id, payload)
        : await OrderService.createOrder(payload);

      if (!res.success || !res.order) {
        setFormError(res.error || 'Could not save order.');
        return;
      }

      if ('queuedOffline' in res && res.queuedOffline) {
        showToast(`Saved #${res.order.orderNumber} offline — will auto-sync when online.`);
      } else {
        showToast(
          editingOrder
            ? `Updated order #${res.order.orderNumber}`
            : `Created order #${res.order.orderNumber}`
        );
      }
      onSaved(res.order);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const modalContent = (
    <div className="fixed inset-0 z-[9990] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 w-full sm:max-w-3xl max-h-[92dvh] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center shrink-0">
              {orderKind === 'room' ? (
                <BedDouble className="w-5 h-5 text-[#0E6A33] dark:text-emerald-400" />
              ) : (
                <ClipboardList className="w-5 h-5 text-[#0E6A33] dark:text-emerald-400" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {isEditing
                  ? `Edit Order #${editingOrder?.orderNumber}`
                  : orderKind === 'room'
                  ? 'New Room Booking Order'
                  : 'Create New Order'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {orderKind === 'room'
                  ? 'Reception & Room Booking'
                  : `${venueCopy.stationLabel} · ${venueCopy.prepLabel}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order form"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 bg-slate-50/70 dark:bg-slate-950/40">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* 0. Order Kind & Branch / Assignment Routing */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
            {!isEditing && initialOrderKind !== 'room' && !initialRoom && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setOrderKind('menu');
                    if (orderType === 'room_booking') {
                      setOrderType(getDefaultOrderTypeForVenue(effectiveVenue));
                    }
                    setLines((prev) => prev.filter((l) => !l.isRoomCharge));
                    setFormError(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    orderKind === 'menu'
                      ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Utensils className="w-4 h-4" />
                  <span>Menu / Bar Order</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderKind('room');
                    setOrderType('room_booking');
                    setLines((prev) => prev.filter((l) => l.isRoomCharge));
                    setItemSearch('');
                    const firstAvailable = availableBusinessRooms[0];
                    if (
                      (!selectedRoomId || !availableBusinessRooms.some((r) => r.id === selectedRoomId)) &&
                      firstAvailable
                    ) {
                      setSelectedRoomId(firstAvailable.id);
                      setRoomNumber(firstAvailable.roomNumber);
                    } else if (!firstAvailable) {
                      setSelectedRoomId('');
                      setRoomNumber('');
                    }
                    setFormError(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    orderKind === 'room'
                      ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <BedDouble className="w-4 h-4" />
                  <span>Room Order / Booking</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {branches.length > 0 && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <Building2 className="w-3 h-3" />
                    <span>Branch</span>
                  </label>
                  <select
                    value={branchId}
                    disabled={Boolean(!actorCtx?.isOwner && actorCtx?.branchId && actorCtx.branchId !== 'all')}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold disabled:opacity-70"
                  >
                    <option value="">Main / Default Branch</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
                  <Users className="w-3 h-3" />
                  <span>Dispatch Routing Mode</span>
                </label>
                <select
                  value={assignmentMode}
                  onChange={(e) => setAssignmentMode(e.target.value as OrderAssignmentMode)}
                  className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  <option value="individual">Designated Cashier / Attendant</option>
                  <option value="department_broadcast">Department Queue Broadcast (Claim)</option>
                  <option value="admin">Unassigned / Manager Desk</option>
                </select>
              </div>

              {assignmentMode === 'individual' && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Assigned Cashier / Attendant
                  </label>
                  <select
                    value={assignedAttendantId}
                    onChange={(e) => setAssignedAttendantId(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="">Auto-resolve default attendant</option>
                    {attendantCandidates.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.role || 'Attendant'})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* 1A. Room Booking Panel (when orderKind === 'room') */}
          {orderKind === 'room' ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  1. Room Selection & Stay Schedule
                </span>
                {computedRoomCharge?.pricingRuleApplied && (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    {computedRoomCharge.pricingRuleApplied}
                  </span>
                )}
              </div>

              {availableBusinessRooms.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-0.5">
                    {availableBusinessRooms.map((r) => {
                      const active = selectedRoomId === r.id;
                      const rPhotos = extractPhotoList(r);
                      const coverPhoto = rPhotos[0];
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setSelectedRoomId(r.id);
                            setRoomNumber(r.roomNumber);
                            setSelectedRoomPhotoIdx(0);
                            const d = defaultDatesForStay(stayType, r.shortStayDurationHours);
                            setCheckInAt(d.checkIn);
                            setExpectedCheckoutAt(d.expectedOut);
                            setCustomRoomRate('');
                          }}
                          className={`rounded-xl border text-left transition cursor-pointer overflow-hidden flex flex-col ${
                            active
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-[#0E6A33] ring-1 ring-[#0E6A33]'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                          }`}
                        >
                          <div className="relative w-full aspect-video bg-slate-200/70 dark:bg-slate-800 overflow-hidden shrink-0">
                            {coverPhoto ? (
                              <img
                                src={coverPhoto}
                                alt={`Room ${r.roomNumber}`}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-400 dark:text-slate-500">
                                <BedDouble className="w-6 h-6" />
                              </div>
                            )}
                            {rPhotos.length > 1 && (
                              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[9px] font-bold">
                                {rPhotos.length} photos
                              </span>
                            )}
                          </div>
                          <div className="p-2.5 flex-1">
                            <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                              Room {r.roomNumber} · {r.roomType || 'Standard'}
                            </div>
                            {r.name && r.name.toLowerCase() !== `room ${r.roomNumber}`.toLowerCase() && (
                              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                                {r.name}
                              </div>
                            )}
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums mt-1">
                              Night: {formatCurrency(r.overnightPrice, currency)}
                            </div>
                            {r.shortStayPrice > 0 && (
                              <div className="text-[10px] text-emerald-700 dark:text-emerald-300 tabular-nums">
                                Short ({r.shortStayDurationHours || 4}h): {formatCurrency(r.shortStayPrice, currency)}
                              </div>
                            )}
                            {(r.hourlyPrice || 0) > 0 && (
                              <div className="text-[10px] text-sky-700 dark:text-sky-300 tabular-nums">
                                Hourly: {formatCurrency(r.hourlyPrice || 0, currency)}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedRoomObj && selectedRoomPhotos.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="flex items-start gap-3">
                        <img
                          src={selectedRoomPhotos[Math.min(selectedRoomPhotoIdx, selectedRoomPhotos.length - 1)]}
                          alt={`Selected Room ${selectedRoomObj.roomNumber}`}
                          className="w-24 h-16 sm:w-28 sm:h-20 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                            {selectedRoomObj.name || `Room ${selectedRoomObj.roomNumber}`}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            Room {selectedRoomObj.roomNumber} · {selectedRoomObj.roomType || 'Standard'}
                            {selectedRoomObj.occupancy ? ` · ${selectedRoomObj.occupancy}` : ''}
                            {selectedRoomObj.bedType ? ` · ${selectedRoomObj.bedType}` : ''}
                          </div>
                          {selectedRoomObj.amenities && selectedRoomObj.amenities.length > 0 && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                              {selectedRoomObj.amenities.join(' · ')}
                            </div>
                          )}
                          {selectedRoomPhotos.length > 1 && (
                            <div className="flex items-center gap-1.5 pt-1 overflow-x-auto scrollbar-none">
                              {selectedRoomPhotos.map((pUrl, pIdx) => (
                                <button
                                  key={`${selectedRoomObj.id}_thumb_${pIdx}`}
                                  type="button"
                                  onClick={() => setSelectedRoomPhotoIdx(pIdx)}
                                  className={`w-8 h-8 rounded-md overflow-hidden border-2 shrink-0 cursor-pointer transition ${
                                    pIdx === Math.min(selectedRoomPhotoIdx, selectedRoomPhotos.length - 1)
                                      ? 'border-[#0E6A33] scale-105'
                                      : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                                  }`}
                                >
                                  <img
                                    src={pUrl}
                                    alt={`Room photo ${pIdx + 1}`}
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {businessRooms.length > 0 && (
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      No registered rooms are currently marked Available — enter a room number / name manually below.
                    </p>
                  )}
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                    Room Number / Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder="e.g. 101 or Deluxe Suite"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                  />
                </div>
              )}

              {/* Stay Type Selector */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'overnight', label: 'Overnight Stay' },
                    { id: 'short_stay', label: 'Short Stay (Day Rest)' },
                    { id: 'hourly', label: 'Hourly Stay' },
                  ] as { id: RoomStayType; label: string }[]
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setStayType(st.id);
                      const d = defaultDatesForStay(st.id, selectedRoomObj?.shortStayDurationHours);
                      setCheckInAt(d.checkIn);
                      setExpectedCheckoutAt(d.expectedOut);
                      setCustomRoomRate('');
                    }}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      stayType === st.id
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* Dates & Optional Rate Override */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <CalendarClock className="w-3 h-3" />
                    <span>Check-In Date & Time</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={checkInAt}
                    onChange={(e) => setCheckInAt(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <CalendarClock className="w-3 h-3" />
                    <span>Expected Check-Out</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={expectedCheckoutAt}
                    onChange={(e) => setExpectedCheckoutAt(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
                    {!canOverridePrices && <Lock className="w-3 h-3 text-amber-500" />}
                    <span>Rate / Unit ({currency})</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    readOnly={!canOverridePrices}
                    value={canOverridePrices && customRoomRate !== '' ? customRoomRate : computedRoomCharge?.effectiveRate ?? 0}
                    onChange={(e) => setCustomRoomRate(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums read-only:opacity-80"
                  />
                </div>
              </div>

              {roomConflictWarning && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{roomConflictWarning}</span>
                </div>
              )}
            </div>
          ) : (
            /* 1B. Menu Order Type & Destination */
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  1. Order Type & Destination
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 capitalize">
                  {effectiveVenue} Mode
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {orderTypeOptions
                  .filter((opt) => opt.id !== 'room_booking' && opt.id !== 'room_service')
                  .map((opt) => {
                    const active = orderType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setOrderType(opt.id);
                          setFormError(null);
                        }}
                        className={`min-h-[38px] px-3 py-2 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                          active
                            ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
              </div>

              {activeOrderTypeMeta?.locationField === 'tableNumber' && (
                <div className="space-y-1.5 pt-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                    {activeOrderTypeMeta.locationLabel}{' '}
                    {orderType === 'dine_in' ? <span className="text-rose-500">*</span> : null}
                  </label>
                  <input
                    type="text"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder={activeOrderTypeMeta.locationPlaceholder}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              )}

              {activeOrderTypeMeta?.locationField === 'deliveryAddress' && (
                <div className="space-y-1.5 pt-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                    {activeOrderTypeMeta.locationLabel} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder={activeOrderTypeMeta.locationPlaceholder}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              )}
            </div>
          )}

          {/* 2. Customer Information */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2. Customer / Guest {orderKind === 'room' ? '(Guest Name)' : '(Optional for Walk-in)'}
              </span>
              {customerId && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomerId('');
                    setCustomerName('');
                    setCustomerPhone('');
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Clear guest
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Guest / Customer Name
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerName}
                    onFocus={() => setShowCustomerDropdown(true)}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setCustomerSearch(e.target.value);
                      setCustomerId('');
                      setShowCustomerDropdown(true);
                    }}
                    placeholder="Walk-in Guest or search saved guests"
                    className="w-full min-h-[40px] pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                {showCustomerDropdown && filteredCustomers.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-20 max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCustomerId(c.id);
                          setCustomerName(c.name);
                          setCustomerPhone(c.contact || '');
                          setShowCustomerDropdown(false);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.name}</span>
                        {c.contact && <span className="text-[11px] text-slate-500 shrink-0">{c.contact}</span>}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setShowCustomerDropdown(false)}
                      className="w-full px-3 py-1.5 text-[11px] font-bold text-slate-500 text-center hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Close suggestions
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Phone Number (Optional)
                </label>
                <PhoneInputField
                  value={customerPhone}
                  onChange={setCustomerPhone}
                  placeholder="Guest phone number"
                />
              </div>
            </div>
          </div>

          {/* 3. Add Items (Menu Catalog + Stock Products + Custom) — hidden for Room bookings */}
          {orderKind !== 'room' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                3. Order Items Builder
              </span>
              <button
                type="button"
                onClick={() => setIsScannerOpen(true)}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-slate-800 transition cursor-pointer"
              >
                <Scan className="w-3.5 h-3.5" />
                <span>Scan Barcode</span>
              </button>
            </div>

            <div className={`grid gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 ${hotelFacilities.length > 0 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
              <button
                type="button"
                onClick={() => setSourceTab('menu')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  sourceTab === 'menu'
                    ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>Menu ({catalogMenuItems.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('stock')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  sourceTab === 'stock'
                    ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Stock ({products.length})</span>
              </button>
              {hotelFacilities.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSourceTab('services')}
                  className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    sourceTab === 'services'
                      ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Services ({hotelFacilities.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSourceTab('custom')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  sourceTab === 'custom'
                    ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Custom</span>
              </button>
            </div>

            {sourceTab !== 'custom' && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder={
                      sourceTab === 'stock'
                        ? 'Search stock products, SKU or barcode...'
                        : sourceTab === 'services'
                        ? 'Search hotel facilities & services...'
                        : 'Search menu dishes, drinks or categories...'
                    }
                    className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                {sourceTab === 'menu' && menuCategories.length > 0 && (
                  <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setMenuCategoryFilter('all')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                        menuCategoryFilter === 'all'
                          ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      All Menu
                    </button>
                    {menuCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setMenuCategoryFilter(cat.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                          menuCategoryFilter === cat.id
                            ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Menu Catalog Picker */}
            {sourceTab === 'menu' && (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-0.5">
                {filteredMenuItems.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                    No matching menu items found. Add items in Orders → Menu or switch to Stock.
                  </p>
                ) : (
                  filteredMenuItems.map((m) => {
                    const orderOptions = getMenuOrderOptions({
                      mainPrice: Number(m.price) || 0,
                      mainLabel: m.priceLabel,
                      variants: m.variants,
                    });
                    const selectedOptionKey =
                      orderOptions.length > 1
                        ? selectedVariantByMenu[m.id] || orderOptions[0].key
                        : orderOptions[0]?.key || '__main__';
                    const selectedOption =
                      orderOptions.find((o) => o.key === selectedOptionKey) || orderOptions[0];
                    const selectedVar = selectedOption?.isMain ? undefined : selectedOption?.variant;
                    const effectivePrice = Number(selectedOption ? selectedOption.price : m.price) || 0;
                    const allOptionsOutOfStock = orderOptions.every((opt) => {
                      const optVar = opt.isMain ? undefined : opt.variant;
                      const prodRef = optVar?.linkedProductId
                        ? products.find((p) => p.id === optVar.linkedProductId)
                        : m.linkedProductId
                        ? products.find((p) => p.id === m.linkedProductId)
                        : undefined;
                      return Boolean(
                        prodRef &&
                        !prodRef.allowNegativeStock &&
                        !allowNegativeInventory &&
                        (prodRef.quantity || 0) <= 0
                      );
                    });

                    return (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {m.photoUrl && (
                            <img
                              src={m.photoUrl}
                              alt={m.name}
                              className="w-10 h-10 rounded-lg object-contain border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{m.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {m.categoryName || 'Menu'}
                              {m.departmentName ? ` · ${m.departmentName}` : ''}
                            </div>
                            {orderOptions.length > 1 && (
                              <div className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                                {orderOptions.map((opt) => (
                                  <span key={opt.key}>
                                    {opt.label}: {formatCurrency(opt.price, currency)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          {orderOptions.length > 1 && (
                            <select
                              aria-label={`Option for ${m.name}`}
                              value={selectedOption?.key || '__main__'}
                              onChange={(e) =>
                                setSelectedVariantByMenu((prev) => ({ ...prev, [m.id]: e.target.value }))
                              }
                              className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold"
                            >
                              {orderOptions.map((opt) => {
                                const optVar = opt.isMain ? undefined : opt.variant;
                                const vProd = optVar?.linkedProductId
                                  ? products.find((p) => p.id === optVar.linkedProductId)
                                  : m.linkedProductId
                                  ? products.find((p) => p.id === m.linkedProductId)
                                  : undefined;
                                const isVOutOfStock = Boolean(
                                  vProd &&
                                  !vProd.allowNegativeStock &&
                                  !allowNegativeInventory &&
                                  (vProd.quantity || 0) <= 0
                                );
                                return (
                                  <option key={opt.key} value={opt.key}>
                                    {opt.label} ({formatCurrency(opt.price, currency)}){isVOutOfStock ? ' · Out of Stock' : ''}
                                  </option>
                                );
                              })}
                            </select>
                          )}
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {formatCurrency(effectivePrice, currency)}
                            {orderOptions.length === 1 && m.priceLabel ? ` (${m.priceLabel})` : ''}
                          </span>
                          {(() => {
                            const activeProd = selectedVar?.linkedProductId
                              ? products.find((p) => p.id === selectedVar.linkedProductId)
                              : m.linkedProductId
                              ? products.find((p) => p.id === m.linkedProductId)
                              : undefined;
                            const isSelectedOutOfStock = Boolean(
                              activeProd &&
                              !activeProd.allowNegativeStock &&
                              !allowNegativeInventory &&
                              (activeProd.quantity || 0) <= 0
                            );
                            const disableAddBtn =
                              orderOptions.length > 1 ? allOptionsOutOfStock : isSelectedOutOfStock;
                            return (
                              <button
                                type="button"
                                disabled={disableAddBtn}
                                onClick={() => addMenuItemLine(m)}
                                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-white text-xs font-bold flex items-center gap-1 transition ${
                                  disableAddBtn
                                    ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed opacity-60'
                                    : 'bg-[#0E6A33] hover:bg-[#0B5529] cursor-pointer'
                                }`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{disableAddBtn ? 'Sold Out' : 'Add'}</span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Stock Products Picker */}
            {sourceTab === 'stock' && (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-0.5">
                {filteredProducts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                    No matching stock products found. Switch to Menu or Custom item.
                  </p>
                ) : (
                  filteredProducts.map((prod) => {
                    const sellable = getSellableUnits(prod);
                    const chosenUnitId = selectedUnitByProduct[prod.id] || getDefaultSellingUnit(prod)?.id || '';
                    const activeUnit =
                      sellable.find((u) => u.id === chosenIdOrFallback(chosenUnitId, sellable)) || sellable[0];
                    const unitPrice = getUnitSellingPrice(prod, activeUnit);
                    const baseLabel = formatInventoryStockLabel(prod, 'both');
                    return (
                      <div
                        key={prod.id}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{prod.name}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            Stock: {baseLabel}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                          {sellable.length > 1 ? (
                            <select
                              aria-label={`Selling unit for ${prod.name}`}
                              value={activeUnit?.id || ''}
                              onChange={(e) =>
                                setSelectedUnitByProduct((prev) => ({ ...prev, [prod.id]: e.target.value }))
                              }
                              className="min-h-[36px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-800 dark:text-white"
                            >
                              {sellable.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.unitName}
                                  {u.conversionToBase > 1 ? ` (${u.conversionToBase} ${getProductBaseUnit(prod)})` : ''}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1.5">
                              {activeUnit?.unitName || getProductBaseUnit(prod)}
                            </span>
                          )}
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                            {formatCurrency(unitPrice, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => addProductLine(prod, activeUnit?.id)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Hotel Facilities / Services Picker */}
            {sourceTab === 'services' && (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-0.5">
                {filteredFacilities.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                    No matching hotel facilities or services found.
                  </p>
                ) : (
                  filteredFacilities.map((fac) => {
                    const facImg = extractPhotoList(fac)[0];
                    return (
                      <div
                        key={fac.id}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {facImg ? (
                            <img
                              src={facImg}
                              alt={fac.name}
                              className="w-10 h-10 rounded-lg object-contain border border-slate-200 dark:border-slate-700 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/70 flex items-center justify-center shrink-0">
                              <Sparkles className="w-4 h-4 text-emerald-600" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{fac.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {formatPricingMethodLabel(fac.pricingMethod)}
                              {fac.description ? ` · ${fac.description}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {formatCurrency(fac.price, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => addFacilityLine(fac)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Custom Item Entry */}
            {sourceTab === 'custom' && (
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
                {!canOverridePrices && (
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Note: Official catalog pricing is enforced unless you hold Override Prices permission.</span>
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Item name (e.g. Grilled Tilapia)"
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    placeholder={`Unit price (${currency})`}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                    placeholder="Qty"
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                  />
                  <input
                    type="text"
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value)}
                    placeholder="Unit (plate, glass)"
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={customVariant}
                    onChange={(e) => setCustomVariant(e.target.value)}
                    placeholder="Size / Variant"
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Kitchen / Bar prep instructions (e.g. No ice, extra spicy)"
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomItem}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Custom Item</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {/* 4. Selected Order Items Cart */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {orderKind === 'room' ? '3. Room Booking Summary' : `4. Selected Items (${lines.length})`}
              </span>
              {lines.length > 0 && (
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                  Subtotal: {formatCurrency(totals.subtotal, currency)}
                </span>
              )}
            </div>

            {lines.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                {orderKind === 'room'
                  ? 'Select an available room and stay schedule above to calculate the booking total.'
                  : 'Select dishes/drinks from Menu Catalog, Stock, or add a Custom item above.'}
              </div>
            ) : (
              <div className="space-y-2">
                {lines.map((line) => {
                  const linkedProd = line.productId ? products.find((p) => p.id === line.productId) : undefined;
                  const sellable = linkedProd ? getSellableUnits(linkedProd) : [];
                  const lineTotal = roundCurrency(line.quantity * line.unitPrice);

                  return (
                    <div
                      key={line.key}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {line.photoUrl && (
                            <img
                              src={line.photoUrl}
                              alt={line.itemName}
                              className="w-9 h-9 rounded-lg object-contain border border-slate-200 dark:border-slate-700 shrink-0 mt-0.5"
                              referrerPolicy="no-referrer"
                            />
                          )}
                          <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                              {line.itemName}
                            </span>
                            {line.isRoomCharge ? (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                Room Stay
                              </span>
                            ) : line.productId ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                Stock-Linked
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                                {line.menuItemId ? 'Menu' : 'Custom'}
                              </span>
                            )}
                            {line.departmentName && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                                → {line.departmentName}
                              </span>
                            )}
                          </div>
                          {linkedProd && line.conversionToBase > 1 && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              Deducts {roundStockQty(line.quantity * line.conversionToBase)} {getProductBaseUnit(linkedProd)} when completed
                            </p>
                          )}
                          </div>
                        </div>
                        {!line.isRoomCharge && (
                          <button
                            type="button"
                            aria-label={`Remove ${line.itemName}`}
                            onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-5 sm:col-span-4 flex items-center gap-1">
                          <button
                            type="button"
                            disabled={line.isRoomCharge}
                            aria-label="Decrease quantity"
                            onClick={() =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key
                                    ? { ...l, quantity: Math.max(0.25, roundStockQty(l.quantity - 1)) }
                                    : l
                                )
                              )
                            }
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min="0.1"
                            step="any"
                            readOnly={line.isRoomCharge}
                            aria-label={`Quantity for ${line.itemName}`}
                            value={line.quantity}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, quantity: isNaN(val) ? 0 : val } : l
                                )
                              );
                            }}
                            className="w-full min-w-[44px] h-8 px-1.5 text-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={line.isRoomCharge}
                            aria-label="Increase quantity"
                            onClick={() =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, quantity: roundStockQty(l.quantity + 1) } : l
                                )
                              )
                            }
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="col-span-4 sm:col-span-3">
                          {sellable.length > 1 && !line.isRoomCharge ? (
                            <select
                              aria-label={`Unit for ${line.itemName}`}
                              value={line.unitId || ''}
                              onChange={(e) => handleLineUnitChange(line.key, e.target.value)}
                              className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-800 dark:text-white"
                            >
                              {sellable.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.unitName}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              readOnly={line.isRoomCharge}
                              aria-label={`Unit name for ${line.itemName}`}
                              value={line.unitName || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key ? { ...l, unitName: val } : l
                                  )
                                );
                              }}
                              className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-800 dark:text-white"
                            />
                          )}
                        </div>

                        <div className="col-span-3 sm:col-span-2">
                          {(() => {
                            const hasTierLimits = Boolean(
                              linkedProd &&
                                !line.isRoomCharge &&
                                (hasProductRetailPriceLimits(linkedProd) || hasProductWholesalePriceLimits(linkedProd))
                            );
                            const canEditLinePrice = Boolean(canOverridePrices || line.isRoomCharge || hasTierLimits);
                            return (
                              <input
                                type="number"
                                min="0"
                                step="any"
                                readOnly={!canEditLinePrice}
                                title={
                                  canOverridePrices
                                    ? 'Editable unit price'
                                    : hasTierLimits
                                    ? 'Editable within permitted price limits'
                                    : 'Official catalog price locked'
                                }
                                aria-label={`Unit price for ${line.itemName}`}
                                value={line.unitPrice}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  setLines((prev) =>
                                    prev.map((l) =>
                                      l.key === line.key ? { ...l, unitPrice: isNaN(val) ? 0 : Math.max(0, val) } : l
                                    )
                                  );
                                }}
                                className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-right text-slate-900 dark:text-white tabular-nums read-only:bg-slate-100 dark:read-only:bg-slate-800/70"
                              />
                            );
                          })()}
                        </div>

                        <div className="col-span-12 sm:col-span-3 text-right text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(lineTotal, currency)}
                        </div>
                      </div>

                      {linkedProd && !line.isRoomCharge && (() => {
                        const activeTier: SalePriceTier = line.priceTier || defaultPriceTier;
                        const convFactor = line.conversionToBase > 0 ? line.conversionToBase : 1;
                        const showTierToggle = hasProductWholesalePriceLimits(linkedProd);
                        const bounds = getProductSellingPriceBounds(linkedProd, activeTier, convFactor);
                        const check = validateProductSellingPrice({
                          product: linkedProd,
                          enteredUnitPrice: line.unitPrice,
                          priceTier: activeTier,
                          conversionToBase: convFactor,
                          canOverride: canOverridePrices,
                          currency,
                          unitName: line.unitName || getProductBaseUnit(linkedProd),
                        });
                        if (!showTierToggle && !bounds.hasTierRestrictions) return null;
                        return (
                          <div className="space-y-1 pt-0.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {showTierToggle && (
                                <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
                                  {(['retail', 'wholesale'] as SalePriceTier[]).map((tier) => (
                                    <button
                                      key={tier}
                                      type="button"
                                      onClick={() =>
                                        setLines((prev) =>
                                          prev.map((l) => (l.key === line.key ? { ...l, priceTier: tier } : l))
                                        )
                                      }
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold capitalize transition ${
                                        activeTier === tier
                                          ? 'bg-emerald-600 text-white'
                                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      {tier}
                                    </button>
                                  ))}
                                </div>
                              )}
                              {bounds.hasTierRestrictions && (
                                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                  {activeTier === 'wholesale' ? 'Wholesale' : 'Retail'} limit:{' '}
                                  <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                                    {bounds.min !== undefined && bounds.max !== undefined
                                      ? `${formatCurrency(bounds.min, currency)} – ${formatCurrency(bounds.max, currency)}`
                                      : bounds.min !== undefined
                                      ? `Min ${formatCurrency(bounds.min, currency)}`
                                      : `Max ${formatCurrency(bounds.max || 0, currency)}`}
                                  </span>
                                </span>
                              )}
                            </div>
                            {!check.ok && (
                              <div className="text-[10px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-2 py-1">
                                {check.error}
                              </div>
                            )}
                            {check.isOverride && (
                              <div className="space-y-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-1.5">
                                <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  Authorized price override active — recorded on save.
                                </div>
                                <input
                                  type="text"
                                  value={line.overrideReason || ''}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((l) =>
                                        l.key === line.key ? { ...l, overrideReason: e.target.value } : l
                                      )
                                    )
                                  }
                                  placeholder="Override reason (optional)"
                                  className="w-full px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-[11px] text-slate-800 dark:text-white"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {!line.isRoomCharge && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={line.variant || ''}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) => (l.key === line.key ? { ...l, variant: e.target.value } : l))
                              )
                            }
                            placeholder={
                              linkedProd?.sizes?.length
                                ? `Size/Variant (${linkedProd.sizes.join(', ')})`
                                : 'Size / Variant (optional)'
                            }
                            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-800 dark:text-white"
                          />
                          <input
                            type="text"
                            value={line.specialInstructions || ''}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, specialInstructions: e.target.value } : l
                                )
                              )
                            }
                            placeholder="Prep instructions (e.g. No ice, Well done)"
                            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-800 dark:text-white"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 5. Charges, Discount & Notes */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              5. Adjustments & Order Notes
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
                  {!canApplyDiscounts && <Lock className="w-3 h-3 text-amber-500" />}
                  <span>Discount ({currency})</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  readOnly={!canApplyDiscounts}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white tabular-nums read-only:opacity-60"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Service / Packaging Charge
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={additionalCharges}
                  onChange={(e) => setAdditionalCharges(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              {orderKind === 'menu' && orderType === 'delivery' && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Delivery Fee ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={deliveryFee}
                    onChange={(e) => setDeliveryFee(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              )}
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Order Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Allergies, timing instructions, extra towels, or bar preferences..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white resize-none"
              />
            </div>
          </div>
        </form>

        {/* Footer Totals & Submit */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center justify-between sm:block">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Order Total ({lines.length} item{lines.length === 1 ? '' : 's'})
            </span>
            <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(totals.totalAmount, currency)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSubmitting || lines.length === 0 || Boolean(roomConflictWarning)}
              onClick={() => void handleSubmit()}
              className="flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{isSubmitting ? 'Saving...' : isEditing ? 'Update Order' : 'Submit Order'}</span>
            </button>
          </div>
        </div>
      </div>

      <BarcodeScannerModal
        isOpen={isScannerOpen}
        currency={currency}
        onClose={() => setIsScannerOpen(false)}
        instantScan
        onScanResult={(res) => {
          setIsScannerOpen(false);
          if (res.matchedProduct) {
            addProductLine(res.matchedProduct, res.matchedUnit?.id);
            showToast(
              `Added ${res.matchedProduct.name}${res.matchedUnit ? ` (${res.matchedUnit.unitName})` : ''}`
            );
          } else if (res.scannedCode) {
            handleBarcodeLookup(res.scannedCode);
          }
        }}
      />

      {/* Portion / Variant Option Picker Modal when Worker clicks Add */}
      {variantPickerMenuItem && (
        <div
          className="fixed inset-0 z-[9998] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setVariantPickerMenuItem(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                  {variantPickerMenuItem.name}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select portion or size to add to order
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantPickerMenuItem(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close options"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 space-y-2">
              {getMenuOrderOptions({
                mainPrice: Number(variantPickerMenuItem.price) || 0,
                mainLabel: variantPickerMenuItem.priceLabel,
                variants: variantPickerMenuItem.variants,
              }).map((opt) => {
                const optVar = opt.isMain ? undefined : opt.variant;
                const prodRef = optVar?.linkedProductId
                  ? products.find((p) => p.id === optVar.linkedProductId)
                  : variantPickerMenuItem.linkedProductId
                  ? products.find((p) => p.id === variantPickerMenuItem.linkedProductId)
                  : undefined;
                const isOptOutOfStock = Boolean(
                  prodRef &&
                  !prodRef.allowNegativeStock &&
                  !allowNegativeInventory &&
                  (prodRef.quantity || 0) <= 0
                );

                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isOptOutOfStock}
                    onClick={() => {
                      setSelectedVariantByMenu((prev) => ({
                        ...prev,
                        [variantPickerMenuItem.id]: opt.key,
                      }));
                      addMenuItemLine(variantPickerMenuItem, opt.key);
                      setVariantPickerMenuItem(null);
                    }}
                    className={`w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-left transition ${
                      isOptOutOfStock
                        ? 'bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60 cursor-not-allowed'
                        : 'bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border-slate-200 dark:border-slate-700 hover:border-emerald-400 cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                        {opt.label}
                      </div>
                      <div className="text-xs font-bold text-[#0E6A33] dark:text-emerald-400 tabular-nums mt-0.5">
                        {formatCurrency(opt.price, currency)}
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 shrink-0 ${
                        isOptOutOfStock
                          ? 'bg-slate-300 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          : 'bg-[#0E6A33] text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isOptOutOfStock ? 'Sold Out' : `Add ${opt.label}`}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

function chosenIdOrFallback(chosenId: string, sellable: { id: string }[]): string {
  if (chosenId && sellable.some((u) => u.id === chosenId)) return chosenId;
  return sellable[0]?.id || '';
}
