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
} from 'lucide-react';
import {
  AppSettings,
  BusinessProfile,
  BusinessWorker,
  Customer,
  InventoryProduct,
  InventoryProductVariant,
  InventorySale,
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
import { BluetoothPrinterService } from '../services/bluetoothPrinterService';
import { PdfGenerator } from '../services/pdfGenerator';
import { AdMobService } from '../services/admobService';
import { formatCurrency } from '../utils/currencies';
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

  useEffect(() => {
    const syncDrafts = () => setDrafts(StorageService.getPosDrafts());
    window.addEventListener('brivu_inventory_changed', syncDrafts);
    return () => window.removeEventListener('brivu_inventory_changed', syncDrafts);
  }, []);

  const getProductVariants = (prod: InventoryProduct): InventoryProductVariant[] =>
    Array.isArray(prod.variants) && prod.variants.length > 0 ? prod.variants : [];

  const getVariantAvailableBase = (variant: InventoryProductVariant): number =>
    roundStockQty(variant.quantity || 0);

  const getProductAvailableBase = (prod: InventoryProduct): number => {
    const vars = getProductVariants(prod);
    if (vars.length > 0) {
      return roundStockQty(vars.reduce((sum, v) => sum + getVariantAvailableBase(v), 0));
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
    return products.filter((p) => {
      const availBase = getProductAvailableBase(p);
      if (!showOutOfStock && availBase <= 0) return false;
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) return false;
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
    const unitPrice = roundCurrency(variant.sellingPrice || 0);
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
    const unitPrice = getUnitSellingPrice(prod, chosenUnit);
    const neededBaseToAdd = toBaseUnits(qtyToAdd, conv);
    const availBase = getProductAvailableBase(prod);
    const alreadyInCartBase = getCartReservedBaseForProduct(prod.id);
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
        const availBase = getProductAvailableBase(prod);
        const otherReservedBase = getCartReservedBaseForProduct(prod.id, cartId);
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

          <button
            id="btn-pos-open-drafts"
            type="button"
            onClick={() => {
              setDrafts(StorageService.getPosDrafts());
              setShowDraftsModal(true);
            }}
            className="h-9 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Drafts ({drafts.length})</span>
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
        {/* LEFT COLUMN: SEARCH, SCAN BARCODE & IN-STOCK PRODUCT GRID */}
        <section
          className={`flex-col min-h-0 bg-slate-50 dark:bg-slate-950 ${
            mobilePanel === 'catalog' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Search + Scan Barcode Bar */}
          <div className="shrink-0 p-3 sm:p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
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
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search product name, #ID, or scan barcode..."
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
              <button
                id="btn-pos-scan-barcode"
                type="button"
                onClick={() => setIsBarcodeScannerOpen(true)}
                className="h-10 px-3.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-xs active:scale-95 transition cursor-pointer"
              >
                <Scan className="w-4 h-4" />
                <span>Scan Barcode</span>
              </button>
            </div>

            {/* Category Filters & Out-of-stock Toggle */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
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
                {productCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      selectedCategoryId === cat.id
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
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
          </div>

          {/* Product Grid */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4">
            {catalogProducts.length === 0 ? (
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
                  const variantPrices = vars.map((v) => Number(v.sellingPrice || 0)).filter((p) => Number.isFinite(p));
                  const minVarPrice = variantPrices.length > 0 ? Math.min(...variantPrices) : unitPrice;
                  const maxVarPrice = variantPrices.length > 0 ? Math.max(...variantPrices) : unitPrice;
                  const cartMatches = cartItems.filter((c) => c.productId === prod.id);
                  const qtyInCart = roundStockQty(cartMatches.reduce((s, c) => s + c.quantity, 0));
                  const category = productCategories.find((c) => c.id === prod.categoryId);
                  const imgKey = `${prod.id}::${prod.image || ''}`;
                  const hasValidImage = Boolean(prod.image && !brokenImages[imgKey]);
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
                          {hasValidImage ? (
                            <img
                              src={prod.image}
                              alt={prod.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                              }
                              className="w-full h-full object-contain p-1 bg-slate-50 dark:bg-slate-800/80 group-hover:scale-[1.03] transition-transform duration-200"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-800 dark:to-slate-900 text-slate-400 dark:text-slate-500 p-3">
                              <Package className="w-8 h-8 mb-1 opacity-70" />
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 text-center line-clamp-1">
                                {prod.name}
                              </span>
                            </div>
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

                          <div className="pt-1 space-y-0.5">
                            {hasVariants ? (
                              <div className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-[#0E6A33] dark:text-emerald-400">
                                {minVarPrice === maxVarPrice
                                  ? formatCurrency(minVarPrice, currency)
                                  : `${formatCurrency(minVarPrice, currency)} – ${formatCurrency(maxVarPrice, currency)}`}
                              </div>
                            ) : (
                              <div className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-[#0E6A33] dark:text-emerald-400">
                                {formatCurrency(unitPrice, currency)}
                                <span className="text-[10px] font-sans font-semibold text-slate-500 dark:text-slate-400">
                                  {' '}
                                  / {unitName}
                                </span>
                              </div>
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
                                ? `In Stock: ${formatQtyNumber(availBase)} (${vars.length} variants)`
                                : `In Stock: ${formatInventoryStockLabel(prod, stockDisplayMode, availBase)}`}
                              {!hasVariants && hasMulti ? ' · Multi-unit' : ''}
                            </div>
                          </div>
                        </div>
                      </button>

                      {/* Add to Cart / Choose Variant / Quick Stepper */}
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
                            <span>
                              {hasVariants
                                ? qtyInCart > 0
                                  ? `Select Variant (${formatQtyNumber(qtyInCart)} in cart)`
                                  : `Select Variant (${vars.length})`
                                : qtyInCart > 0
                                ? `Add More (${formatQtyNumber(qtyInCart)})`
                                : 'Add to Cart'}
                            </span>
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
          <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-[#0E6A33]" />
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Current Order ({cartItems.length} item{cartItems.length === 1 ? '' : 's'})
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowOrderOptions((v) => !v)}
                className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {showOrderOptions ? 'Hide Details' : 'Customer & Note'}
              </button>
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={resetPosOrder}
                  className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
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

      {/* VARIANT SELECTION MODAL (For Parent Products with Multiple Variants) */}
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
                    Select Variant · {variantPickerProduct.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Choose a specific variant to add to cart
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
                {getProductVariants(variantPickerProduct).map((variant) => {
                  const vAvail = getVariantAvailableBase(variant);
                  const inCartQty = getCartReservedBaseForVariant(variantPickerProduct.id, variant.id);
                  const vUnit = variant.unit || getProductBaseUnit(variantPickerProduct) || 'pcs';
                  const allowNegVar = Boolean(
                    allowNegativeInventory || variantPickerProduct.allowNegativeStock || variant.allowNegativeStock
                  );
                  const isOut = !allowNegVar && roundStockQty(vAvail - inCartQty) <= 0;

                  return (
                    <button
                      key={variant.id}
                      type="button"
                      disabled={isOut}
                      onClick={() => {
                        addVariantToCart(variantPickerProduct, variant, 1);
                      }}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition ${
                        isOut
                          ? 'opacity-55 bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 cursor-not-allowed'
                          : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-[#0E6A33] hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 cursor-pointer active:scale-[0.99]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {variant.image || variantPickerProduct.image ? (
                          <img
                            src={variant.image || variantPickerProduct.image}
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
                          <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {variant.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                            {variant.itemId && <span className="font-mono">#{variant.itemId}</span>}
                            {variant.color && <span>· {variant.color}</span>}
                            <span>
                              · Stock: {formatQtyNumber(vAvail)} {vUnit}
                            </span>
                          </div>
                          {inCartQty > 0 && (
                            <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 text-[10px] font-bold">
                              {formatQtyNumber(inCartQty)} in cart
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <div className="text-xs sm:text-sm font-extrabold font-mono text-[#0E6A33] dark:text-emerald-400">
                          {formatCurrency(variant.sellingPrice, currency)}
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E6A33] text-white text-[11px] font-bold">
                          <Plus className="w-3 h-3" />
                          <span>Add</span>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setVariantPickerProduct(null)}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold cursor-pointer"
                >
                  Done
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
    </div>
  );
};
