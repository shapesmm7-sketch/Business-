import React, { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Check,
  ClipboardList,
  Layers,
  MapPin,
  Minus,
  Package,
  Plus,
  PlusCircle,
  Scan,
  Search,
  ShoppingBag,
  Trash2,
  User,
  Utensils,
  Wine,
  X,
} from 'lucide-react';
import {
  BusinessOrder,
  Customer,
  HospitalityVenueType,
  InventoryProduct,
  OrderType,
  QRMenuItem,
  RoomQrItem,
} from '../types';
import { StorageService } from '../services/storage';
import { OrderActor, OrderService } from '../services/orderService';
import { formatCurrency } from '../utils/currencies';
import {
  calculateOrderTotals,
  getDefaultOrderTypeForVenue,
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
  getSellableUnits,
  getUnitSellingPrice,
  roundCurrency,
  roundStockQty,
} from '../utils/unitConversion';
import { useUsbBarcodeScanner } from '../hooks/useUsbBarcodeScanner';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PhoneInputField } from './PhoneInputField';

interface DraftOrderLine {
  key: string;
  productId?: string;
  menuItemId?: string;
  itemName: string;
  quantity: number;
  unitId?: string;
  unitName?: string;
  conversionToBase: number;
  unitPrice: number;
  costPerBase: number;
  variant?: string;
  specialInstructions?: string;
  isCustom?: boolean;
}

interface CreateOrderModalProps {
  isOpen: boolean;
  venueType: HospitalityVenueType;
  currency: string;
  customers: Customer[];
  products: InventoryProduct[];
  editingOrder?: BusinessOrder | null;
  actor?: OrderActor;
  onClose: () => void;
  onSaved: (order: BusinessOrder) => void;
  showToast: (msg: string) => void;
}

export const CreateOrderModal: React.FC<CreateOrderModalProps> = ({
  isOpen,
  venueType,
  currency,
  customers,
  products,
  editingOrder,
  actor,
  onClose,
  onSaved,
  showToast,
}) => {
  const isEditing = Boolean(editingOrder);
  const effectiveVenue = editingOrder?.venueType || venueType;
  const venueCopy = getVenueOrderCopy(effectiveVenue);
  const orderTypeOptions = useMemo(() => getVenueOrderTypeOptions(effectiveVenue), [effectiveVenue]);

  const [orderType, setOrderType] = useState<OrderType>(() =>
    editingOrder?.orderType || getDefaultOrderTypeForVenue(effectiveVenue)
  );
  const [customerId, setCustomerId] = useState<string>(editingOrder?.customerId || '');
  const [customerName, setCustomerName] = useState<string>(editingOrder?.customerName || '');
  const [customerPhone, setCustomerPhone] = useState<string>(editingOrder?.customerPhone || '');
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState<boolean>(false);

  const [tableNumber, setTableNumber] = useState<string>(editingOrder?.tableNumber || '');
  const [roomNumber, setRoomNumber] = useState<string>(editingOrder?.roomNumber || '');
  const [deliveryAddress, setDeliveryAddress] = useState<string>(editingOrder?.deliveryAddress || '');

  const [discountAmount, setDiscountAmount] = useState<string>(
    editingOrder?.discountAmount ? String(editingOrder.discountAmount) : ''
  );
  const [additionalCharges, setAdditionalCharges] = useState<string>(
    editingOrder?.additionalCharges ? String(editingOrder.additionalCharges) : ''
  );
  const [deliveryFee, setDeliveryFee] = useState<string>(
    editingOrder?.deliveryFee ? String(editingOrder.deliveryFee) : ''
  );
  const [notes, setNotes] = useState<string>(editingOrder?.notes || '');

  const [lines, setLines] = useState<DraftOrderLine[]>([]);
  const [sourceTab, setSourceTab] = useState<'stock' | 'menu' | 'custom'>('stock');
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

  const menuItems: QRMenuItem[] = useMemo(() => {
    if (!isOpen) return [];
    const pages = StorageService.getHostedQRPages();
    const first = pages[0];
    return Array.isArray(first?.menuItems) ? first.menuItems.filter((m) => m.isAvailable !== false) : [];
  }, [isOpen]);

  const roomsList: RoomQrItem[] = useMemo(() => {
    if (!isOpen) return [];
    return StorageService.getRoomsQrItems();
  }, [isOpen]);

  // Reset form cleanly when opened or editingOrder changes
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setIsSubmitting(false);
    setItemSearch('');
    setCustomerSearch('');
    setShowCustomerDropdown(false);
    setCustomName('');
    setCustomQty('1');
    setCustomUnit(effectiveVenue === 'bar' ? 'glass' : 'plate');
    setCustomPrice('');
    setCustomVariant('');
    setCustomNote('');

    if (editingOrder) {
      setOrderType(editingOrder.orderType);
      setCustomerId(editingOrder.customerId || '');
      setCustomerName(editingOrder.customerName || '');
      setCustomerPhone(editingOrder.customerPhone || '');
      setTableNumber(editingOrder.tableNumber || '');
      setRoomNumber(editingOrder.roomNumber || '');
      setDeliveryAddress(editingOrder.deliveryAddress || '');
      setDiscountAmount(editingOrder.discountAmount ? String(editingOrder.discountAmount) : '');
      setAdditionalCharges(editingOrder.additionalCharges ? String(editingOrder.additionalCharges) : '');
      setDeliveryFee(editingOrder.deliveryFee ? String(editingOrder.deliveryFee) : '');
      setNotes(editingOrder.notes || '');
      setLines(
        (editingOrder.items || []).map((it, idx) => ({
          key: it.id || `edit-${idx}`,
          productId: it.productId,
          menuItemId: it.menuItemId,
          itemName: it.itemName,
          quantity: it.quantity,
          unitId: it.unitId,
          unitName: it.unitName,
          conversionToBase: it.conversionToBase || 1,
          unitPrice: it.unitPrice,
          costPerBase: it.costPerBase || 0,
          variant: it.variant,
          specialInstructions: it.specialInstructions,
          isCustom: it.isCustom,
        }))
      );
    } else {
      setOrderType(getDefaultOrderTypeForVenue(effectiveVenue));
      setCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setTableNumber('');
      setRoomNumber('');
      setDeliveryAddress('');
      setDiscountAmount('');
      setAdditionalCharges('');
      setDeliveryFee('');
      setNotes('');
      setLines([]);
      setSourceTab(products.length > 0 ? 'stock' : menuItems.length > 0 ? 'menu' : 'custom');
    }
  }, [isOpen, editingOrder, effectiveVenue]);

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
    if (!q) return menuItems;
    return menuItems.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.category && m.category.toLowerCase().includes(q)) ||
        (m.description && m.description.toLowerCase().includes(q))
    );
  }, [menuItems, itemSearch]);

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
        (l) => l.productId === prod.id && (l.unitId || '') === (unit?.id || '') && !l.specialInstructions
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
          itemName: prod.name,
          quantity: 1,
          unitId: unit?.id,
          unitName,
          conversionToBase: conv,
          unitPrice,
          costPerBase,
          variant: defaultVariant,
          isCustom: false,
        },
      ];
    });
    setFormError(null);
  };

  const addMenuItemLine = (item: QRMenuItem) => {
    setLines((prev) => {
      const existingIdx = prev.findIndex((l) => l.menuItemId === item.id && !l.specialInstructions);
      if (existingIdx >= 0) {
        return prev.map((l, idx) =>
          idx === existingIdx ? { ...l, quantity: roundStockQty(l.quantity + 1) } : l
        );
      }
      return [
        ...prev,
        {
          key: `menu-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          menuItemId: item.id,
          itemName: item.name,
          quantity: 1,
          unitName: 'serving',
          conversionToBase: 1,
          unitPrice: roundCurrency(Number(item.price) || 0),
          costPerBase: 0,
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
    enabled: isOpen && !isScannerOpen,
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
        return {
          ...line,
          unitId: unit.id,
          unitName: unit.unitName,
          conversionToBase: unit.conversionToBase > 0 ? unit.conversionToBase : 1,
          unitPrice: getUnitSellingPrice(prod, unit),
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
    });
  }, [lines, discountAmount, additionalCharges, deliveryFee, orderType, editingOrder?.amountPaid]);

  const activeOrderTypeMeta = ORDER_TYPE_META[orderType];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    if (lines.length === 0) {
      setFormError('Add at least one item to submit the order.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        venueType: effectiveVenue,
        orderType,
        customerId: customerId || undefined,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        tableNumber:
          orderType === 'dine_in' || orderType === 'bar_counter' ? tableNumber.trim() || undefined : undefined,
        roomNumber: orderType === 'room_service' ? roomNumber.trim() || undefined : undefined,
        deliveryAddress: orderType === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
        items: lines.map((l) => ({
          productId: l.productId,
          menuItemId: l.menuItemId,
          itemName: l.itemName,
          quantity: l.quantity,
          unitId: l.unitId,
          unitName: l.unitName,
          conversionToBase: l.conversionToBase,
          unitPrice: l.unitPrice,
          costPerBase: l.costPerBase,
          variant: l.variant,
          specialInstructions: l.specialInstructions,
          isCustom: l.isCustom,
        })),
        discountAmount: parseFloat(discountAmount) || 0,
        additionalCharges: parseFloat(additionalCharges) || 0,
        deliveryFee: orderType === 'delivery' ? parseFloat(deliveryFee) || 0 : 0,
        notes: notes.trim() || undefined,
        actor,
      };

      const res = editingOrder
        ? OrderService.updatePendingOrder(editingOrder.id, payload)
        : OrderService.createOrder(payload);

      if (!res.success || !res.order) {
        setFormError(res.error || 'Could not save order.');
        setIsSubmitting(false);
        return;
      }

      showToast(editingOrder ? `Updated order #${res.order.orderNumber}` : `Created order #${res.order.orderNumber}`);
      onSaved(res.order);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 w-full sm:max-w-3xl max-h-[94dvh] sm:rounded-2xl rounded-t-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5 text-[#0E6A33] dark:text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {isEditing ? `Edit Order #${editingOrder?.orderNumber}` : 'Create New Order'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {venueCopy.stationLabel} · {venueCopy.prepLabel}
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
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* 1. Order Type & Location */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                1. Order Type & Destination
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 capitalize">
                {effectiveVenue} Mode
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {orderTypeOptions.map((opt) => {
                const active = orderType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setOrderType(opt.id);
                      setFormError(null);
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    {opt.id === 'room_service' && <BedDouble className="w-3.5 h-3.5 shrink-0" />}
                    {opt.id === 'bar_counter' && <Wine className="w-3.5 h-3.5 shrink-0" />}
                    {opt.id === 'dine_in' && <Utensils className="w-3.5 h-3.5 shrink-0" />}
                    {opt.id === 'takeaway' && <ShoppingBag className="w-3.5 h-3.5 shrink-0" />}
                    {opt.id === 'delivery' && <MapPin className="w-3.5 h-3.5 shrink-0" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Conditional Destination Field */}
            {activeOrderTypeMeta?.locationField === 'roomNumber' && (
              <div className="space-y-2 pt-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  {activeOrderTypeMeta.locationLabel} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  placeholder={activeOrderTypeMeta.locationPlaceholder}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {roomsList.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {roomsList.slice(0, 10).map((room) => {
                      const label = room.name;
                      const selected = roomNumber.trim().toLowerCase() === label.trim().toLowerCase();
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => setRoomNumber(label)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                            selected
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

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

          {/* 2. Customer Information (Optional for walk-in) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2. Customer / Guest (Optional for Walk-in)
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

          {/* 3. Add Items (Stock Products + Digital Menu + Custom Items) */}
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

            {/* Item Source Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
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
                <span>Menu ({menuItems.length})</span>
              </button>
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
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder={
                    sourceTab === 'stock'
                      ? 'Search stock products, SKU or barcode...'
                      : 'Search menu dishes, drinks or categories...'
                  }
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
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
                    const activeUnit = sellable.find((u) => u.id === chosenIdOrFallback(chosenUnitId, sellable)) || sellable[0];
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

            {/* Digital Menu Picker */}
            {sourceTab === 'menu' && (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-0.5">
                {filteredMenuItems.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                    No digital menu items available. Add dishes/drinks in Hotel & Menu or use Custom item.
                  </p>
                ) : (
                  filteredMenuItems.map((m) => (
                    <div
                      key={m.id}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{m.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {m.category || 'Menu Item'}
                          {m.description ? ` · ${m.description}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(Number(m.price) || 0, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => addMenuItemLine(m)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Custom / Unlinked Item Entry */}
            {sourceTab === 'custom' && (
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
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

          {/* 4. Selected Order Items Cart */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                4. Selected Items ({lines.length})
              </span>
              {lines.length > 0 && (
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                  Subtotal: {formatCurrency(totals.subtotal, currency)}
                </span>
              )}
            </div>

            {lines.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                Select products from Stock, Digital Menu, or add a Custom item above.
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
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                              {line.itemName}
                            </span>
                            {line.productId ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                Stock-Linked
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                                {line.menuItemId ? 'Menu' : 'Custom'}
                              </span>
                            )}
                          </div>
                          {linkedProd && line.conversionToBase > 1 && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              Deducts {roundStockQty(line.quantity * line.conversionToBase)} {getProductBaseUnit(linkedProd)} when prepared
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${line.itemName}`}
                          onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-12 gap-2 items-center">
                        {/* Quantity Stepper */}
                        <div className="col-span-5 sm:col-span-4 flex items-center gap-1">
                          <button
                            type="button"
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
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min="0.1"
                            step="any"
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
                            aria-label="Increase quantity"
                            onClick={() =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, quantity: roundStockQty(l.quantity + 1) } : l
                                )
                              )
                            }
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Unit Selector or Label */}
                        <div className="col-span-4 sm:col-span-3">
                          {sellable.length > 1 ? (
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
                            <div className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                              {line.unitName || 'unit'}
                            </div>
                          )}
                        </div>

                        {/* Unit Price */}
                        <div className="col-span-3 sm:col-span-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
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
                            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-right text-slate-900 dark:text-white tabular-nums"
                          />
                        </div>

                        {/* Line Total */}
                        <div className="col-span-12 sm:col-span-3 text-right text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(lineTotal, currency)}
                        </div>
                      </div>

                      {/* Optional Variant & Special Prep Instructions */}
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
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Discount ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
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
              {orderType === 'delivery' && (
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
                placeholder="Allergies, timing instructions, cutlery requests, or bar preferences..."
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
              disabled={isSubmitting || lines.length === 0}
              onClick={handleSubmit}
              className="flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{isEditing ? 'Update Order' : 'Submit Order'}</span>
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
    </div>
  );
};

function chosenIdOrFallback(chosenId: string, sellable: { id: string }[]): string {
  if (chosenId && sellable.some((u) => u.id === chosenId)) return chosenId;
  return sellable[0]?.id || '';
}
