import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRightLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  MapPin,
  Package,
  Paperclip,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Truck,
  Upload,
  UserPlus,
  Warehouse,
  X,
} from 'lucide-react';
import {
  AdminCrudPermissions,
  BusinessBranch,
  BusinessStore,
  InventoryProduct,
  PaymentMethod,
  ProductCategory,
  ProductUnitConfig,
  PurchaseAttachment,
  PurchaseFolder,
  PurchaseStatus,
  StockBatch,
  StockPurchase,
  StockPurchaseItem,
  Supplier,
} from '../types';
import { StorageService } from '../services/storage';
import { formatCurrency } from '../utils/currencies';
import { PhoneInputField } from './PhoneInputField';
import {
  MULTI_UNIT_PRESETS,
  formatInventoryStockLabel,
  formatQtyNumber,
  normalizeProductUnits,
  pluralizeUnitName,
  roundCurrency,
  roundStockQty,
  roundUnitCost,
  toBaseUnits,
} from '../utils/unitConversion';

interface PurchasesFeaturePanelProps {
  currency: string;
  products: InventoryProduct[];
  suppliers: Supplier[];
  stores: BusinessStore[];
  branches: BusinessBranch[];
  purchases: StockPurchase[];
  adminPerms: AdminCrudPermissions;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

interface SmallerUnitSectionDraft {
  id: string;
  unitName: string;
  qtyPerParent: string;
  sellingPrice: string;
  barcode: string;
  isSellable: boolean;
}

interface PurchaseItemDraft {
  draftId: string;
  mode: 'existing' | 'new';
  productId: string;
  name: string;
  itemId: string;
  barcode: string;
  category: string;
  description: string;
  color: string;
  sizesInput: string;
  unitId: string;
  unitName: string;
  conversionToBase: number;
  quantity: string;
  unitCost: string; // Cost Price (Each)
  sellingPrice: string; // Selling Price (Each)
  taxPercent: string;
  // Batch & Dates
  showBatchSection: boolean;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  doesNotExpire: boolean;
  // Units & Conversion
  showUnitsSection: boolean;
  multiUnitEnabled: boolean;
  mainUnitName: string;
  smallerSections: SmallerUnitSectionDraft[];
  allowNegativeStock: boolean;
  // Advanced product settings
  showAdvancedSection: boolean;
  lowStockLevel: string;
  maxStockLevel: string;
  minRetailPrice: string;
  maxRetailPrice: string;
  minWholesalePrice: string;
  maxWholesalePrice: string;
  // Destination
  destinationType: 'stock' | 'store' | 'split' | 'unallocated';
  storeId: string;
  stockSplitQty: string;
  storeSplits: Array<{ id: string; storeId: string; quantity: string }>;
  // UI collapse
  collapsed: boolean;
}

interface CsvPreviewRow {
  id: string;
  name: string;
  category: string;
  barcode: string;
  baseUnit: string;
  quantity: number;
  costPrice: number;
  sellingPrice: number;
  lowStockLevel?: number;
  minRetailPrice?: number;
  maxRetailPrice?: number;
  minWholesalePrice?: number;
  maxWholesalePrice?: number;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  description: string;
  status: 'valid' | 'duplicate_name' | 'duplicate_barcode' | 'invalid';
  errorReason: string;
  selected: boolean;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'Mobile Money',
  'Momo Pay',
  'Airtel Pay',
  'Bank',
  'Card',
  'Check',
  'Other',
];

const PURCHASE_STATUSES: PurchaseStatus[] = ['Completed', 'Pending', 'Shipping', 'Cancelled'];

const STATUS_BADGE_MAP: Record<PurchaseStatus, string> = {
  Completed: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  Pending: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  Shipping: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  Cancelled: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

function createEmptyItemDraft(products: InventoryProduct[]): PurchaseItemDraft {
  const firstProd = products[0];
  if (firstProd) {
    return populateDraftFromProduct(firstProd, {
      draftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      collapsed: false,
    });
  }
  return {
    draftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mode: 'new',
    productId: '',
    name: '',
    itemId: '',
    barcode: '',
    category: '',
    description: '',
    color: '',
    sizesInput: '',
    unitId: 'unit-main',
    unitName: 'pcs',
    conversionToBase: 1,
    quantity: '1',
    unitCost: '',
    sellingPrice: '',
    taxPercent: '0',
    showBatchSection: false,
    batchNumber: '',
    manufacturingDate: '',
    expiryDate: '',
    doesNotExpire: false,
    showUnitsSection: false,
    multiUnitEnabled: false,
    mainUnitName: 'Box',
    smallerSections: [],
    allowNegativeStock: false,
    showAdvancedSection: false,
    lowStockLevel: '',
    maxStockLevel: '',
    minRetailPrice: '',
    maxRetailPrice: '',
    minWholesalePrice: '',
    maxWholesalePrice: '',
    destinationType: 'stock',
    storeId: '',
    stockSplitQty: '0',
    storeSplits: [],
    collapsed: false,
  };
}

function buildSectionsFromProduct(prod: InventoryProduct): {
  mainUnitName: string;
  mainCost: number;
  mainSell: number;
  sections: SmallerUnitSectionDraft[];
} {
  const norm = normalizeProductUnits(prod);
  const sortedDesc = [...norm.unitConfigs].sort((a, b) => b.conversionToBase - a.conversionToBase);
  const top = sortedDesc[0];
  const rest = sortedDesc.slice(1);
  const topConv = Math.max(1, top?.conversionToBase || 1);
  const mainCost =
    top?.purchasePrice && top.purchasePrice > 0
      ? top.purchasePrice
      : roundCurrency((prod.costPrice || 0) * topConv);
  const mainSell =
    top?.sellingPrice && top.sellingPrice > 0
      ? top.sellingPrice
      : roundCurrency((prod.sellingPrice || 0) * topConv);

  const sections: SmallerUnitSectionDraft[] = rest.map((u, idx) => {
    const parentConv = idx === 0 ? topConv : Math.max(1, rest[idx - 1].conversionToBase);
    const qtyPerParent = roundStockQty(parentConv / Math.max(0.0001, u.conversionToBase));
    return {
      id: u.id || `sec-${Date.now()}-${idx}`,
      unitName: u.unitName,
      qtyPerParent: String(qtyPerParent),
      sellingPrice: String(u.sellingPrice || 0),
      barcode: u.barcode || '',
      isSellable: u.isSellable !== false,
    };
  });

  return {
    mainUnitName: top?.unitName || norm.purchaseUnit || prod.unit || 'Box',
    mainCost,
    mainSell,
    sections,
  };
}

function populateDraftFromProduct(
  prod: InventoryProduct,
  overrides?: Partial<PurchaseItemDraft>
): PurchaseItemDraft {
  const norm = normalizeProductUnits(prod);
  const preferredUnit =
    norm.unitConfigs.find((u) => u.unitName.toLowerCase() === norm.purchaseUnit.toLowerCase()) ||
    norm.unitConfigs[0];
  const unitBreak = buildSectionsFromProduct(prod);
  const unitCostVal =
    preferredUnit?.purchasePrice && preferredUnit.purchasePrice > 0
      ? preferredUnit.purchasePrice
      : roundCurrency((prod.costPrice || 0) * (preferredUnit?.conversionToBase || 1));
  const unitSellVal =
    preferredUnit?.sellingPrice && preferredUnit.sellingPrice > 0
      ? preferredUnit.sellingPrice
      : roundCurrency((prod.sellingPrice || 0) * (preferredUnit?.conversionToBase || 1));

  return {
    draftId: overrides?.draftId || `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mode: 'existing',
    productId: prod.id,
    name: prod.name,
    itemId: prod.itemId || '',
    barcode: prod.barcode || '',
    category: prod.category || '',
    description: prod.description || '',
    color: prod.color || '',
    sizesInput: Array.isArray(prod.sizes) ? prod.sizes.join(', ') : '',
    unitId: preferredUnit?.id || 'unit-main',
    unitName: preferredUnit?.unitName || norm.baseUnit,
    conversionToBase: preferredUnit?.conversionToBase || 1,
    quantity: '1',
    unitCost: unitCostVal ? String(unitCostVal) : '',
    sellingPrice: unitSellVal ? String(unitSellVal) : '',
    taxPercent: String(prod.taxPercent ?? 0),
    showBatchSection: false,
    batchNumber: '',
    manufacturingDate: '',
    expiryDate: '',
    doesNotExpire: false,
    showUnitsSection: false,
    multiUnitEnabled: norm.multiUnitEnabled,
    mainUnitName: unitBreak.mainUnitName,
    smallerSections: unitBreak.sections,
    allowNegativeStock: Boolean(prod.allowNegativeStock),
    showAdvancedSection: false,
    lowStockLevel: prod.lowStockLevel !== undefined ? String(prod.lowStockLevel) : '',
    maxStockLevel: prod.maxStockLevel !== undefined ? String(prod.maxStockLevel) : '',
    minRetailPrice: prod.minRetailPrice !== undefined ? String(prod.minRetailPrice) : '',
    maxRetailPrice: prod.maxRetailPrice !== undefined ? String(prod.maxRetailPrice) : '',
    minWholesalePrice: prod.minWholesalePrice !== undefined ? String(prod.minWholesalePrice) : '',
    maxWholesalePrice: prod.maxWholesalePrice !== undefined ? String(prod.maxWholesalePrice) : '',
    destinationType: 'stock',
    storeId: '',
    stockSplitQty: '0',
    storeSplits: [],
    collapsed: false,
    ...overrides,
  };
}

function computeTopDownBreakdown(
  topName: string,
  mainCost: number,
  mainSell: number,
  sections: SmallerUnitSectionDraft[]
) {
  const cleanMain = topName.trim() || 'Box';
  const validSections = sections.filter((s) => s.unitName.trim() || (parseFloat(s.sellingPrice) || 0) > 0);
  if (validSections.length === 0) {
    return {
      isMulti: false,
      mainUnitName: cleanMain,
      topConversionToBase: 1,
      baseUnitName: cleanMain || 'pcs',
      costPerBaseUnit: mainCost,
      baseSellingPrice: mainSell,
      levels: [] as Array<{
        id: string;
        unitName: string;
        parentName: string;
        qtyPerParent: number;
        cumFactorFromTop: number;
        conversionToBase: number;
        autoCost: number;
        autoCostRounded: number;
        sellingPrice: number;
        profit: number;
        barcode?: string;
        isSellable: boolean;
        isMain: boolean;
        isSmallest: boolean;
      }>,
    };
  }

  let cum = 1;
  const cumFactors: number[] = [];
  for (let i = 0; i < validSections.length; i++) {
    const q = Math.max(0.0001, parseFloat(validSections[i].qtyPerParent) || 1);
    cum = roundStockQty(cum * q);
    cumFactors.push(cum);
  }
  const topConv = cumFactors[cumFactors.length - 1] || 1;
  const leafUnitName = validSections[validSections.length - 1].unitName.trim() || 'pcs';
  const costPerBase = topConv > 0 ? roundUnitCost(mainCost / topConv) : mainCost;
  const leafSell = Math.max(0, parseFloat(validSections[validSections.length - 1].sellingPrice) || 0);

  const levels = [
    {
      id: 'unit-main',
      unitName: cleanMain,
      parentName: '',
      qtyPerParent: 1,
      cumFactorFromTop: 1,
      conversionToBase: topConv,
      autoCost: mainCost,
      autoCostRounded: roundCurrency(mainCost),
      sellingPrice: mainSell,
      profit: roundCurrency(mainSell - mainCost),
      barcode: undefined as string | undefined,
      isSellable: true,
      isMain: true,
      isSmallest: false,
    },
    ...validSections.map((sec, idx) => {
      const cumFromTop = cumFactors[idx];
      const convToBase = roundStockQty(topConv / cumFromTop);
      const autoCostExact = cumFromTop > 0 ? roundUnitCost(mainCost / cumFromTop) : 0;
      const autoCostDisplay = roundCurrency(autoCostExact);
      const sellVal = Math.max(0, parseFloat(sec.sellingPrice) || 0);
      const parentName =
        idx === 0 ? cleanMain : validSections[idx - 1].unitName.trim() || `Section #${idx + 1}`;
      return {
        id: sec.id,
        unitName: sec.unitName.trim(),
        parentName,
        qtyPerParent: Math.max(0.0001, parseFloat(sec.qtyPerParent) || 1),
        cumFactorFromTop: cumFromTop,
        conversionToBase: convToBase,
        autoCost: autoCostExact,
        autoCostRounded: autoCostDisplay,
        sellingPrice: sellVal,
        profit: roundCurrency(sellVal - autoCostExact),
        barcode: sec.barcode.trim() || undefined,
        isSellable: sec.isSellable !== false,
        isMain: false,
        isSmallest: idx === validSections.length - 1,
      };
    }),
  ];

  return {
    isMulti: true,
    mainUnitName: cleanMain,
    topConversionToBase: topConv,
    baseUnitName: leafUnitName,
    costPerBaseUnit: costPerBase,
    baseSellingPrice: leafSell,
    levels,
  };
}

function getNormalizedPurchaseItems(purchase: StockPurchase): StockPurchaseItem[] {
  if (Array.isArray(purchase.items) && purchase.items.length > 0) {
    return purchase.items;
  }
  const qty = Number(purchase.quantityInUnit || 0);
  const conv = Math.max(0.0001, Number(purchase.conversionToBase || 1));
  const allocStock =
    purchase.destinationType === 'store'
      ? 0
      : purchase.destinationType === 'split'
      ? Number(purchase.stockQuantityInUnit || 0)
      : purchase.destinationType === 'unallocated'
      ? 0
      : qty;
  const allocStores = Array.isArray(purchase.storeSplits)
    ? purchase.storeSplits
    : purchase.storeId
    ? [
        {
          storeId: purchase.storeId,
          storeName: purchase.storeName || 'Store',
          quantityInUnit: qty,
          baseUnits: toBaseUnits(qty, conv),
        },
      ]
    : [];
  const totalAlloc = roundStockQty(allocStock + allocStores.reduce((s, sp) => s + sp.quantityInUnit, 0));
  return [
    {
      id: `${purchase.id}-item-0`,
      productId: purchase.productId,
      productName: purchase.productName,
      unitId: purchase.unitId,
      unitName: purchase.unitName,
      quantityInUnit: qty,
      conversionToBase: conv,
      baseUnitsTotal: toBaseUnits(qty, conv),
      unitCost: purchase.unitCost,
      totalCost: purchase.totalCost,
      batchNumber: purchase.batchNumber,
      manufacturingDate: purchase.manufacturingDate,
      expiryDate: purchase.expiryDate,
      destinationType: purchase.destinationType === 'mixed' ? 'split' : (purchase.destinationType || 'stock'),
      allocatedToStockInUnit: allocStock,
      allocatedToStores: allocStores,
      allocatedQuantityInUnit: totalAlloc,
      unallocatedQuantityInUnit: Math.max(0, roundStockQty(qty - totalAlloc)),
      allocationHistory: [],
    },
  ];
}

export const PurchasesFeaturePanel: React.FC<PurchasesFeaturePanelProps> = ({
  currency,
  products,
  suppliers,
  stores,
  branches,
  purchases,
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  // Active View: 'list' | 'create' | 'details'
  const [view, setView] = useState<'list' | 'create' | 'details'>('list');
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null);

  // List Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseStatus>('all');
  const [dateFilterMode, setDateFilterMode] = useState<'all' | 'date' | 'month' | 'range'>('all');
  const [filterDate, setFilterDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [filterMonth, setFilterMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');

  // Purchase Folders (isolated by active branch/business via StorageService)
  const [purchaseFolders, setPurchaseFolders] = useState<PurchaseFolder[]>(() =>
    StorageService.getPurchaseFolders()
  );
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [folderSearchQuery, setFolderSearchQuery] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [showCreateFolderModal, setShowCreateFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolder, setEditingFolder] = useState<PurchaseFolder | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [deletingFolder, setDeletingFolder] = useState<PurchaseFolder | null>(null);

  const reloadPurchaseFolders = () => {
    setPurchaseFolders(StorageService.getPurchaseFolders());
  };

  // Product categories
  const [categories, setCategories] = useState<ProductCategory[]>(() => StorageService.getProductCategories());
  const [inlineCategoryDraftId, setInlineCategoryDraftId] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Create Form State (Single Transaction)
  const [supplierId, setSupplierId] = useState('');
  const [showInlineSupplierForm, setShowInlineSupplierForm] = useState(false);
  const [newSupName, setNewSupName] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newSupEmail, setNewSupEmail] = useState('');
  const [newSupAddress, setNewSupAddress] = useState('');

  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [purchaseStatus, setPurchaseStatus] = useState<PurchaseStatus>('Completed');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [amountPaid, setAmountPaid] = useState('');
  const [amountPaidTouched, setAmountPaidTouched] = useState(false);
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [attachments, setAttachments] = useState<PurchaseAttachment[]>([]);
  const [previewAttachment, setPreviewAttachment] = useState<PurchaseAttachment | null>(null);

  // Inline Store Creator (shared for item destination & Manage Destination — never uses window.prompt)
  const [inlineStoreTargetKey, setInlineStoreTargetKey] = useState<string | null>(null);
  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreCode, setNewStoreCode] = useState('');
  const [newStoreLocation, setNewStoreLocation] = useState('');
  const [inlineStoreCallback, setInlineStoreCallback] = useState<((newStoreId: string) => void) | null>(null);

  // Multi-product draft items
  const [itemDrafts, setItemDrafts] = useState<PurchaseItemDraft[]>(() => [createEmptyItemDraft(products)]);

  // Purchase-Level Advanced Settings & Bulk CSV Import
  const [showPurchaseAdvanced, setShowPurchaseAdvanced] = useState(false);
  const [batchUploadModalOpen, setBatchUploadModalOpen] = useState(false);
  const [batchPreviewRows, setBatchPreviewRows] = useState<CsvPreviewRow[]>([]);

  // Final Review modal
  const [showFinalReview, setShowFinalReview] = useState(false);

  // Details page: follow-up payment & Manage Destination modal
  const [followUpPayInput, setFollowUpPayInput] = useState('');
  const [showFollowUpPayBox, setShowFollowUpPayBox] = useState(false);
  const [manageItem, setManageItem] = useState<StockPurchaseItem | null>(null);
  const [allocStockQty, setAllocStockQty] = useState('0');
  const [allocStoreSplits, setAllocStoreSplits] = useState<Array<{ id: string; storeId: string; quantity: string }>>([]);
  const [allocNotes, setAllocNotes] = useState('');

  const selectedPurchase = useMemo(
    () => purchases.find((p) => p.id === selectedPurchaseId) || null,
    [purchases, selectedPurchaseId]
  );

  const draftSummary = useMemo(() => {
    let subtotal = 0;
    let taxAmount = 0;
    let totalUnits = 0;
    for (const it of itemDrafts) {
      const qty = Math.max(0, Number(it.quantity) || 0);
      const cost = Math.max(0, Number(it.unitCost) || 0);
      const tax = Math.max(0, Number(it.taxPercent) || 0);
      const lineBase = roundCurrency(qty * cost);
      const lineTax = tax > 0 ? roundCurrency(lineBase * (tax / 100)) : 0;
      subtotal = roundCurrency(subtotal + lineBase);
      taxAmount = roundCurrency(taxAmount + lineTax);
      totalUnits = roundStockQty(totalUnits + qty);
    }
    const grandTotal = roundCurrency(subtotal + taxAmount);
    const paidVal = amountPaidTouched
      ? Math.max(0, Math.min(grandTotal, roundCurrency(Number(amountPaid) || 0)))
      : grandTotal;
    const balanceDue = Math.max(0, roundCurrency(grandTotal - paidVal));
    return { subtotal, taxAmount, grandTotal, totalUnits, paidVal, balanceDue };
  }, [itemDrafts, amountPaid, amountPaidTouched]);

  // Filtered purchases list
  const statusCounts = useMemo(() => {
    const counts: Record<'all' | PurchaseStatus, number> = {
      all: purchases.length,
      Completed: 0,
      Pending: 0,
      Shipping: 0,
      Cancelled: 0,
    };
    for (const p of purchases) {
      const st: PurchaseStatus = p.status || 'Completed';
      counts[st] = (counts[st] || 0) + 1;
    }
    return counts;
  }, [purchases]);

  const filteredPurchases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchases.filter((p) => {
      const st: PurchaseStatus = p.status || 'Completed';
      if (statusFilter !== 'all' && st !== statusFilter) return false;

      if (dateFilterMode === 'date' && filterDate && p.date !== filterDate) return false;
      if (dateFilterMode === 'month' && filterMonth && !p.date.startsWith(filterMonth)) return false;
      if (dateFilterMode === 'range') {
        if (filterStartDate && p.date < filterStartDate) return false;
        if (filterEndDate && p.date > filterEndDate) return false;
      }

      if (!q) return true;
      const items = getNormalizedPurchaseItems(p);
      const itemMatch = items.some(
        (it) =>
          it.productName.toLowerCase().includes(q) ||
          (it.barcode || '').toLowerCase().includes(q) ||
          (it.itemId || '').toLowerCase().includes(q) ||
          (it.batchNumber || '').toLowerCase().includes(q)
      );
      return (
        itemMatch ||
        p.productName.toLowerCase().includes(q) ||
        (p.referenceNumber || '').toLowerCase().includes(q) ||
        (p.supplierName || '').toLowerCase().includes(q) ||
        (p.batchNumber || '').toLowerCase().includes(q) ||
        (p.notes || '').toLowerCase().includes(q)
      );
    });
  }, [purchases, searchQuery, statusFilter, dateFilterMode, filterDate, filterMonth, filterStartDate, filterEndDate]);

  const folderIdSet = useMemo(() => new Set(purchaseFolders.map((f) => f.id)), [purchaseFolders]);
  const activeFolder = activeFolderId ? purchaseFolders.find((f) => f.id === activeFolderId) || null : null;

  const folderStatsMap = useMemo(() => {
    const map = new Map<string, { count: number; totalValue: number }>();
    for (const f of purchaseFolders) {
      map.set(f.id, { count: 0, totalValue: 0 });
    }
    for (const p of purchases) {
      if (p.folderId && map.has(p.folderId)) {
        const entry = map.get(p.folderId)!;
        entry.count += 1;
        entry.totalValue += Number(p.totalCost || 0);
      }
    }
    return map;
  }, [purchaseFolders, purchases]);

  const filteredFolders = useMemo(() => {
    const q = folderSearchQuery.trim().toLowerCase();
    if (!q) return purchaseFolders;
    return purchaseFolders.filter((f) => f.name.toLowerCase().includes(q));
  }, [purchaseFolders, folderSearchQuery]);

  const visiblePurchases = useMemo(() => {
    if (!activeFolderId) return filteredPurchases;
    return filteredPurchases.filter((p) => p.folderId === activeFolderId);
  }, [filteredPurchases, activeFolderId]);

  const uncategorizedPurchases = useMemo(
    () => filteredPurchases.filter((p) => !p.folderId || !folderIdSet.has(p.folderId)),
    [filteredPurchases, folderIdSet]
  );

  // ==================== HELPERS ====================

  const updateDraft = (draftId: string, updater: (prev: PurchaseItemDraft) => PurchaseItemDraft) => {
    setItemDrafts((prev) => prev.map((it) => (it.draftId === draftId ? updater(it) : it)));
  };

  const resetCreateForm = () => {
    setSupplierId('');
    setShowInlineSupplierForm(false);
    setNewSupName('');
    setNewSupPhone('');
    setNewSupEmail('');
    setNewSupAddress('');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setSelectedFolderId(activeFolderId && activeFolderId !== '__uncategorized__' ? activeFolderId : '');
    setPurchaseStatus('Completed');
    setPaymentMethod('Cash');
    setAmountPaid('');
    setAmountPaidTouched(false);
    setPurchaseNotes('');
    setAttachments([]);
    setShowPurchaseAdvanced(false);
    setShowFinalReview(false);
    setItemDrafts([createEmptyItemDraft(products)]);
  };

  const handleCreatePurchaseFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      showToast('Enter a folder name.');
      return;
    }
    StorageService.addPurchaseFolder(trimmed);
    reloadPurchaseFolders();
    setNewFolderName('');
    setShowCreateFolderModal(false);
    onDataChanged();
    showToast(`Folder "${trimmed}" created.`);
  };

  const handleRenamePurchaseFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFolder) return;
    const trimmed = editingFolderName.trim();
    if (!trimmed) {
      showToast('Enter a folder name.');
      return;
    }
    StorageService.renamePurchaseFolder(editingFolder.id, trimmed);
    reloadPurchaseFolders();
    setEditingFolder(null);
    setEditingFolderName('');
    onDataChanged();
    showToast(`Folder renamed to "${trimmed}".`);
  };

  const handleConfirmDeletePurchaseFolder = () => {
    if (!deletingFolder) return;
    const name = deletingFolder.name;
    StorageService.deletePurchaseFolder(deletingFolder.id);
    if (activeFolderId === deletingFolder.id) {
      setActiveFolderId(null);
    }
    reloadPurchaseFolders();
    setDeletingFolder(null);
    onDataChanged();
    showToast(`Folder "${name}" deleted. Purchases moved to Uncategorized.`);
  };

  const handleMovePurchaseFolder = (purchaseId: string, folderId: string) => {
    StorageService.movePurchaseToFolder(purchaseId, folderId || undefined);
    reloadPurchaseFolders();
    onDataChanged();
    if (folderId) {
      const target = purchaseFolders.find((f) => f.id === folderId);
      showToast(`Moved to "${target?.name || 'folder'}".`);
    } else {
      showToast('Moved to Uncategorized Purchases.');
    }
  };

  const handleSaveInlineSupplier = () => {
    if (!newSupName.trim()) {
      showToast('Enter a supplier name.');
      return;
    }
    const created = StorageService.saveSupplier({
      name: newSupName.trim(),
      phone: newSupPhone.trim() || undefined,
      email: newSupEmail.trim() || undefined,
      address: newSupAddress.trim() || undefined,
    });
    setSupplierId(created.id);
    setShowInlineSupplierForm(false);
    setNewSupName('');
    setNewSupPhone('');
    setNewSupEmail('');
    setNewSupAddress('');
    onDataChanged();
    showToast(`Supplier "${created.name}" created and selected.`);
  };

  const openInlineStoreCreator = (targetKey: string, onCreated: (newStoreId: string) => void) => {
    setInlineStoreTargetKey(targetKey);
    setNewStoreName('');
    setNewStoreCode('');
    setNewStoreLocation('');
    setInlineStoreCallback(() => onCreated);
  };

  const handleSaveInlineStore = () => {
    if (!newStoreName.trim()) {
      showToast('Enter a store or warehouse name.');
      return;
    }
    const created = StorageService.saveStore({
      name: newStoreName.trim(),
      code: newStoreCode.trim().toUpperCase() || undefined,
      location: newStoreLocation.trim() || undefined,
      branchId: branches[0]?.id || undefined,
      branchName: branches[0]?.name || undefined,
      isDefault: false,
      isActive: true,
      stockByProduct: {},
    });
    onDataChanged();
    if (inlineStoreCallback) inlineStoreCallback(created.id);
    setInlineStoreTargetKey(null);
    setInlineStoreCallback(null);
    setNewStoreName('');
    setNewStoreCode('');
    setNewStoreLocation('');
    showToast(`Store "${created.name}" created.`);
  };

  const handleSaveInlineCategory = (draftId: string) => {
    if (!newCategoryName.trim()) {
      showToast('Enter a category name.');
      return;
    }
    const created = StorageService.addProductCategory(newCategoryName.trim());
    setCategories(StorageService.getProductCategories());
    updateDraft(draftId, (d) => ({ ...d, category: created.name }));
    setInlineCategoryDraftId(null);
    setNewCategoryName('');
    showToast(`Category "${created.name}" added.`);
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>, attachToPurchaseId?: string) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const loaded: PurchaseAttachment[] = [];
    for (const file of files) {
      if (file.size > 4 * 1024 * 1024) {
        showToast(`"${file.name}" is larger than 4 MB. Please upload a smaller image or PDF.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      }).catch(() => '');

      if (!dataUrl) continue;
      loaded.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
        uploadedAt: new Date().toISOString(),
      });
    }

    if (loaded.length === 0) return;

    if (attachToPurchaseId && selectedPurchase) {
      const next = [...(selectedPurchase.attachments || []), ...loaded];
      StorageService.updatePurchasePaymentOrStatus(attachToPurchaseId, { attachments: next });
      onDataChanged();
      showToast(`Attached ${loaded.length} ${loaded.length === 1 ? 'file' : 'files'} to purchase.`);
    } else {
      setAttachments((prev) => [...prev, ...loaded]);
      showToast(`Attached ${loaded.length} supplier ${loaded.length === 1 ? 'file' : 'files'}.`);
    }
  };

  const getAvailableUnitsForDraft = (draft: PurchaseItemDraft): ProductUnitConfig[] => {
    const costVal = Math.max(0, parseFloat(draft.unitCost) || 0);
    const sellVal = Math.max(0, parseFloat(draft.sellingPrice) || 0);
    const breakdown = computeTopDownBreakdown(draft.mainUnitName, costVal, sellVal, draft.smallerSections);
    if (draft.multiUnitEnabled && breakdown.isMulti) {
      return breakdown.levels.map((l) => ({
        id: l.id,
        unitName: l.unitName,
        conversionToBase: l.conversionToBase,
        purchasePrice: l.autoCostRounded,
        sellingPrice: l.sellingPrice,
        barcode: l.barcode,
        isBase: l.isSmallest,
        isPurchaseDefault: l.isMain,
        isSellable: l.isSellable,
      }));
    }
    if (draft.mode === 'existing' && draft.productId) {
      const prod = products.find((p) => p.id === draft.productId);
      if (prod) {
        return normalizeProductUnits(prod).unitConfigs;
      }
    }
    return [
      {
        id: 'unit-main',
        unitName: draft.unitName.trim() || 'pcs',
        conversionToBase: 1,
        purchasePrice: costVal,
        sellingPrice: sellVal,
        isBase: true,
        isPurchaseDefault: true,
        isSellable: true,
      },
    ];
  };

  // ==================== CSV BULK IMPORT ====================

  const parseCSVLine = (text: string): string[] => {
    const result: string[] = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') {
        if (inQuotes && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(cell.trim());
        cell = '';
      } else {
        cell += char;
      }
    }
    result.push(cell.trim());
    return result;
  };

  const handleDownloadCsvTemplate = () => {
    const csvContent = [
      'Name,Category,Barcode,Base Unit,Opening Quantity,Buying Cost,Selling Price,Low Stock Level,Min Retail Price,Max Retail Price,Min Wholesale Price,Max Wholesale Price,Batch Number,Manufacturing Date,Expiry Date,Description',
      'Paracetamol 500mg,Pharmaceuticals,616110022334,Tablet,100,50,100,20,80,120,70,110,BATCH-001,2026-01-01,2028-12-31,Pain reliever tablets',
      'Amoxicillin 250mg,Pharmaceuticals,616110022335,Capsule,50,200,350,10,300,400,280,380,AMX-99,2026-02-01,2027-06-30,Antibiotic capsules',
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'brivu_purchase_products_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('CSV template downloaded.');
  };

  const handleBatchCsvSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = String(ev.target?.result || '');
        const lines = text.split(/\r\n|\n/);
        if (lines.length < 2) {
          showToast('Uploaded CSV file is empty or missing product rows.');
          return;
        }

        const existingProducts = StorageService.getInventoryProducts();
        const existingNames = new Set(existingProducts.map((p) => p.name.trim().toLowerCase()));
        const existingBarcodes = new Set(
          existingProducts
            .flatMap((p) => [
              p.barcode ? p.barcode.trim().toLowerCase() : '',
              p.itemId ? p.itemId.trim().toLowerCase() : '',
            ])
            .filter(Boolean)
        );

        const parsedRows: CsvPreviewRow[] = [];
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;
          const cols = parseCSVLine(line);
          const name = cols[0] || '';
          const category = cols[1] || '';
          const barcode = cols[2] || '';
          const baseUnit = cols[3] || 'pcs';
          const quantity = parseFloat(cols[4]) || 1;
          const costPrice = parseFloat(cols[5]) || 0;
          const sellingPrice = parseFloat(cols[6]) || 0;
          const lowStockLevel = cols[7] ? parseFloat(cols[7]) : undefined;
          const minRetailPrice = cols[8] ? parseFloat(cols[8]) : undefined;
          const maxRetailPrice = cols[9] ? parseFloat(cols[9]) : undefined;
          const minWholesalePrice = cols[10] ? parseFloat(cols[10]) : undefined;
          const maxWholesalePrice = cols[11] ? parseFloat(cols[11]) : undefined;
          const batchNumber = cols[12] || '';
          const manufacturingDate = cols[13] || '';
          const expiryDate = cols[14] || '';
          const description = cols[15] || '';

          let status: CsvPreviewRow['status'] = 'valid';
          let errorReason = '';

          if (!name) {
            status = 'invalid';
            errorReason = 'Missing product name';
          } else if (costPrice < 0 || sellingPrice < 0 || quantity < 0) {
            status = 'invalid';
            errorReason = 'Prices or quantity cannot be negative';
          } else if (existingNames.has(name.toLowerCase())) {
            status = 'duplicate_name';
            errorReason = 'Matches existing Stock product (will link without duplicating)';
          } else if (barcode && existingBarcodes.has(barcode.toLowerCase())) {
            status = 'duplicate_barcode';
            errorReason = 'Barcode matches existing Stock product (will link)';
          }

          parsedRows.push({
            id: `csv-row-${i}-${Math.random().toString(36).slice(2, 6)}`,
            name,
            category,
            barcode,
            baseUnit,
            quantity: quantity > 0 ? quantity : 1,
            costPrice,
            sellingPrice,
            lowStockLevel: lowStockLevel !== undefined && !isNaN(lowStockLevel) ? lowStockLevel : undefined,
            minRetailPrice: minRetailPrice !== undefined && !isNaN(minRetailPrice) ? minRetailPrice : undefined,
            maxRetailPrice: maxRetailPrice !== undefined && !isNaN(maxRetailPrice) ? maxRetailPrice : undefined,
            minWholesalePrice: minWholesalePrice !== undefined && !isNaN(minWholesalePrice) ? minWholesalePrice : undefined,
            maxWholesalePrice: maxWholesalePrice !== undefined && !isNaN(maxWholesalePrice) ? maxWholesalePrice : undefined,
            batchNumber,
            manufacturingDate,
            expiryDate,
            description,
            status,
            errorReason,
            selected: status !== 'invalid',
          });
        }

        setBatchPreviewRows(parsedRows);
        setBatchUploadModalOpen(true);
      } catch {
        showToast('Could not parse CSV file. Check columns and try again.');
      }
    };
    reader.readAsText(file);
  };

  const handleAddCsvRowsToPurchase = () => {
    const selectedRows = batchPreviewRows.filter((r) => r.selected && r.status !== 'invalid');
    if (selectedRows.length === 0) {
      showToast('Select at least one valid row to add.');
      return;
    }

    const existingProds = StorageService.getInventoryProducts();
    const newDrafts: PurchaseItemDraft[] = selectedRows.map((row) => {
      const matched = existingProds.find(
        (p) =>
          p.name.trim().toLowerCase() === row.name.trim().toLowerCase() ||
          (row.barcode && p.barcode?.trim().toLowerCase() === row.barcode.trim().toLowerCase())
      );

      if (matched) {
        return populateDraftFromProduct(matched, {
          quantity: String(row.quantity || 1),
          unitCost: String(row.costPrice || matched.costPrice || 0),
          sellingPrice: String(row.sellingPrice || matched.sellingPrice || 0),
          batchNumber: row.batchNumber,
          manufacturingDate: row.manufacturingDate,
          expiryDate: row.expiryDate,
          showBatchSection: Boolean(row.batchNumber || row.manufacturingDate || row.expiryDate),
          lowStockLevel: row.lowStockLevel !== undefined ? String(row.lowStockLevel) : matched.lowStockLevel !== undefined ? String(matched.lowStockLevel) : '',
          minRetailPrice: row.minRetailPrice !== undefined ? String(row.minRetailPrice) : '',
          maxRetailPrice: row.maxRetailPrice !== undefined ? String(row.maxRetailPrice) : '',
          minWholesalePrice: row.minWholesalePrice !== undefined ? String(row.minWholesalePrice) : '',
          maxWholesalePrice: row.maxWholesalePrice !== undefined ? String(row.maxWholesalePrice) : '',
          collapsed: true,
        });
      }

      return {
        draftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        mode: 'new',
        productId: '',
        name: row.name.trim(),
        itemId: row.barcode.trim() || '',
        barcode: row.barcode.trim(),
        category: row.category.trim(),
        description: row.description.trim(),
        color: '',
        sizesInput: '',
        unitId: 'unit-main',
        unitName: row.baseUnit.trim() || 'pcs',
        conversionToBase: 1,
        quantity: String(row.quantity || 1),
        unitCost: String(row.costPrice || 0),
        sellingPrice: String(row.sellingPrice || 0),
        taxPercent: '0',
        showBatchSection: Boolean(row.batchNumber || row.manufacturingDate || row.expiryDate),
        batchNumber: row.batchNumber,
        manufacturingDate: row.manufacturingDate,
        expiryDate: row.expiryDate,
        doesNotExpire: false,
        showUnitsSection: false,
        multiUnitEnabled: false,
        mainUnitName: row.baseUnit.trim() || 'pcs',
        smallerSections: [],
        allowNegativeStock: false,
        showAdvancedSection: Boolean(
          row.lowStockLevel !== undefined ||
            row.minRetailPrice !== undefined ||
            row.maxRetailPrice !== undefined ||
            row.minWholesalePrice !== undefined ||
            row.maxWholesalePrice !== undefined
        ),
        lowStockLevel: row.lowStockLevel !== undefined ? String(row.lowStockLevel) : '',
        maxStockLevel: '',
        minRetailPrice: row.minRetailPrice !== undefined ? String(row.minRetailPrice) : '',
        maxRetailPrice: row.maxRetailPrice !== undefined ? String(row.maxRetailPrice) : '',
        minWholesalePrice: row.minWholesalePrice !== undefined ? String(row.minWholesalePrice) : '',
        maxWholesalePrice: row.maxWholesalePrice !== undefined ? String(row.maxWholesalePrice) : '',
        destinationType: 'stock',
        storeId: '',
        stockSplitQty: '0',
        storeSplits: [],
        collapsed: true,
      };
    });

    setItemDrafts((prev) => {
      const nonEmpty = prev.filter((d) => d.name.trim() !== '' || d.mode === 'existing' && d.productId);
      const isSinglePristineBlank =
        prev.length === 1 && !prev[0].name.trim() && prev[0].mode === 'new';
      return isSinglePristineBlank ? newDrafts : [...nonEmpty, ...newDrafts];
    });
    setBatchUploadModalOpen(false);
    setBatchPreviewRows([]);
    showToast(`Added ${newDrafts.length} products to this purchase.`);
  };

  const handleSaveCsvDirectlyToStock = () => {
    const validNew = batchPreviewRows.filter((r) => r.selected && r.status === 'valid');
    if (validNew.length === 0) {
      showToast('No brand-new valid rows selected for direct Stock catalog import.');
      return;
    }
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    let added = 0;

    for (const row of validNew) {
      const qtyBase = roundStockQty(row.quantity || 0);
      const batches: StockBatch[] =
        qtyBase > 0
          ? [
              {
                id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                batchNumber: row.batchNumber.trim() || 'BATCH-IMPORT',
                manufacturingDate: row.manufacturingDate.trim() || undefined,
                expiryDate: row.expiryDate.trim() || undefined,
                originalQuantityBase: qtyBase,
                remainingQuantityBase: qtyBase,
                purchaseUnitName: row.baseUnit || 'pcs',
                purchaseUnitCost: row.costPrice,
                unitCost: row.costPrice,
                purchaseDate: todayIso,
                notes: 'Imported via Purchases CSV upload',
                createdAt: nowIso,
                updatedAt: nowIso,
              },
            ]
          : [];

      const ok = StorageService.saveInventoryProduct({
        id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        itemId: row.barcode.trim() || `ITEM-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        barcode: row.barcode.trim() || undefined,
        name: row.name.trim(),
        description: row.description.trim() || undefined,
        quantity: qtyBase,
        unit: row.baseUnit.trim() || 'pcs',
        baseUnit: row.baseUnit.trim() || 'pcs',
        purchaseUnit: row.baseUnit.trim() || 'pcs',
        purchaseConversion: 1,
        purchaseUnitCost: row.costPrice,
        costPrice: row.costPrice,
        sellingPrice: row.sellingPrice,
        taxPercent: 0,
        category: row.category.trim() || undefined,
        lowStockLevel: row.lowStockLevel,
        minRetailPrice: row.minRetailPrice,
        maxRetailPrice: row.maxRetailPrice,
        minWholesalePrice: row.minWholesalePrice,
        maxWholesalePrice: row.maxWholesalePrice,
        batches,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      if (ok) added++;
    }

    onDataChanged();
    setBatchUploadModalOpen(false);
    setBatchPreviewRows([]);
    showToast(`Imported ${added} new ${added === 1 ? 'product' : 'products'} directly into Stock.`);
  };

  // ==================== SUBMIT & FINAL REVIEW VALIDATION ====================

  const validateAndOpenReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPerms.add) {
      showToast('Your admin role does not allow adding purchases.');
      return;
    }
    if (itemDrafts.length === 0) {
      showToast('Add at least one product to this purchase.');
      return;
    }

    for (let i = 0; i < itemDrafts.length; i++) {
      const it = itemDrafts[i];
      if (!it.name.trim()) {
        showToast(`Product #${i + 1} needs a product name.`);
        return;
      }
      const qty = Number(it.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        showToast(`Enter a valid quantity (> 0) for "${it.name}".`);
        return;
      }
      const cost = Number(it.unitCost || 0);
      if (!Number.isFinite(cost) || cost < 0) {
        showToast(`Cost Price (Each) for "${it.name}" cannot be negative.`);
        return;
      }
      if (it.destinationType === 'store' && !it.storeId) {
        showToast(`Select a store destination for "${it.name}" or choose Allocate Later.`);
        return;
      }
      if (it.destinationType === 'split') {
        const stockPart = Math.max(0, Number(it.stockSplitQty) || 0);
        const storesPart = it.storeSplits.reduce((s, sp) => s + Math.max(0, Number(sp.quantity) || 0), 0);
        const allocated = roundStockQty(stockPart + storesPart);
        if (allocated > roundStockQty(qty) + 1e-6) {
          showToast(
            `Allocated (${allocated}) for "${it.name}" exceeds purchased quantity (${qty}).`
          );
          return;
        }
        for (const sp of it.storeSplits) {
          if (Number(sp.quantity) > 0 && !sp.storeId) {
            showToast(`Choose a store for each split row on "${it.name}".`);
            return;
          }
        }
      }
    }

    setShowFinalReview(true);
  };

  const handleConfirmSavePurchase = () => {
    if (!adminPerms.add) {
      showToast('Your admin role does not allow adding purchases.');
      return;
    }

    const sup = suppliers.find((s) => s.id === supplierId);
    const preparedItems = itemDrafts.map((it) => {
      const availUnits = getAvailableUnitsForDraft(it);
      const activeUnit =
        availUnits.find((u) => u.id === it.unitId || u.unitName.toLowerCase() === it.unitName.toLowerCase()) ||
        availUnits[0];
      const costVal = Math.max(0, Number(it.unitCost) || 0);
      const sellVal = it.sellingPrice.trim() ? Math.max(0, Number(it.sellingPrice) || 0) : undefined;
      const topDown = computeTopDownBreakdown(
        it.mainUnitName,
        costVal,
        sellVal ?? 0,
        it.smallerSections
      );

      const sizes = it.sizesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      return {
        productId: it.mode === 'existing' ? it.productId : undefined,
        isNewProduct: it.mode === 'new',
        name: it.name.trim(),
        itemId: it.itemId.trim() || undefined,
        barcode: it.barcode.trim() || undefined,
        category: it.category.trim() || undefined,
        description: it.description.trim() || undefined,
        color: it.color.trim() || undefined,
        sizes: sizes.length > 0 ? sizes : undefined,
        unitId: activeUnit?.id || it.unitId,
        unitName: activeUnit?.unitName || it.unitName.trim() || 'pcs',
        quantityInUnit: Number(it.quantity),
        conversionToBase: activeUnit?.conversionToBase || it.conversionToBase || 1,
        unitCost: costVal,
        sellingPrice: sellVal,
        taxPercent: Math.max(0, Number(it.taxPercent) || 0),
        batchNumber: it.batchNumber.trim() || undefined,
        manufacturingDate: it.manufacturingDate || undefined,
        expiryDate: it.doesNotExpire ? undefined : it.expiryDate || undefined,
        doesNotExpire: it.doesNotExpire,
        multiUnitEnabled: it.multiUnitEnabled && topDown.isMulti,
        mainUnitName: topDown.isMulti ? topDown.mainUnitName : it.unitName.trim() || 'pcs',
        baseUnit: topDown.isMulti ? topDown.baseUnitName : it.unitName.trim() || 'pcs',
        unitConfigs: topDown.isMulti ? availUnits : undefined,
        allowNegativeStock: it.allowNegativeStock,
        lowStockLevel: it.lowStockLevel.trim() ? Number(it.lowStockLevel) : undefined,
        maxStockLevel: it.maxStockLevel.trim() ? Number(it.maxStockLevel) : undefined,
        minRetailPrice: it.minRetailPrice.trim() ? Number(it.minRetailPrice) : undefined,
        maxRetailPrice: it.maxRetailPrice.trim() ? Number(it.maxRetailPrice) : undefined,
        minWholesalePrice: it.minWholesalePrice.trim() ? Number(it.minWholesalePrice) : undefined,
        maxWholesalePrice: it.maxWholesalePrice.trim() ? Number(it.maxWholesalePrice) : undefined,
        destinationType: it.destinationType,
        storeId: it.destinationType === 'store' ? it.storeId : undefined,
        storeName:
          it.destinationType === 'store'
            ? stores.find((s) => s.id === it.storeId)?.name
            : undefined,
        stockQuantityInUnit:
          it.destinationType === 'split' ? Math.max(0, Number(it.stockSplitQty) || 0) : undefined,
        storeSplits:
          it.destinationType === 'split'
            ? it.storeSplits
                .filter((sp) => sp.storeId && Number(sp.quantity) > 0)
                .map((sp) => ({
                  storeId: sp.storeId,
                  storeName: stores.find((s) => s.id === sp.storeId)?.name || 'Store',
                  quantityInUnit: Number(sp.quantity),
                }))
            : undefined,
      };
    });

    const res = StorageService.recordMultiItemPurchase({
      supplierId: sup?.id,
      supplierName: sup?.name,
      folderId: selectedFolderId || undefined,
      date: purchaseDate,
      status: purchaseStatus,
      paymentMethod,
      amountPaid: draftSummary.paidVal,
      attachments,
      notes: purchaseNotes.trim() || undefined,
      items: preparedItems,
    });

    if (!res.success || !res.purchase) {
      showToast(res.error || 'Could not save purchase.');
      return;
    }

    setShowFinalReview(false);
    resetCreateForm();
    onDataChanged();
    setSelectedPurchaseId(res.purchase.id);
    setView('details');
    showToast(`Purchase ${res.purchase.referenceNumber || ''} saved successfully.`);
  };

  // ==================== MANAGE DESTINATION (DETAILS PAGE) ====================

  const openManageDestination = (item: StockPurchaseItem) => {
    setManageItem(item);
    setAllocStockQty(String(item.unallocatedQuantityInUnit));
    setAllocStoreSplits([]);
    setAllocNotes('');
  };

  const handleConfirmManageAllocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPurchase || !manageItem) return;
    if (!adminPerms.edit && !adminPerms.add) {
      showToast('Your admin role does not permit allocating destinations.');
      return;
    }

    const stockQty = Math.max(0, roundStockQty(Number(allocStockQty) || 0));
    const storeList = allocStoreSplits
      .filter((s) => Number(s.quantity) > 0)
      .map((s) => ({
        storeId: s.storeId,
        storeName: stores.find((st) => st.id === s.storeId)?.name || 'Store',
        quantityInUnit: Math.max(0, roundStockQty(Number(s.quantity) || 0)),
      }));

    for (const sp of storeList) {
      if (!sp.storeId) {
        showToast('Select a store for each store allocation row.');
        return;
      }
    }

    const totalRequested = roundStockQty(stockQty + storeList.reduce((sum, s) => sum + s.quantityInUnit, 0));
    if (totalRequested <= 0) {
      showToast('Enter at least one quantity to allocate.');
      return;
    }
    if (totalRequested > roundStockQty(manageItem.unallocatedQuantityInUnit) + 1e-6) {
      showToast(
        `Cannot allocate ${totalRequested} ${manageItem.unitName}. Only ${manageItem.unallocatedQuantityInUnit} ${manageItem.unitName} remain unallocated.`
      );
      return;
    }

    const res = StorageService.allocatePurchaseItemDestination({
      purchaseId: selectedPurchase.id,
      itemId: manageItem.id,
      stockQuantityInUnit: stockQty,
      storeSplits: storeList,
      date: new Date().toISOString().slice(0, 10),
      notes: allocNotes.trim() || undefined,
    });

    if (!res.success) {
      showToast(res.error || 'Could not allocate stock.');
      return;
    }

    onDataChanged();
    setManageItem(null);
    showToast(`Allocated ${totalRequested} ${manageItem.unitName} of ${manageItem.productName}.`);
  };

  // ==================== INLINE STORE CREATOR RENDERER ====================

  const renderInlineStoreCreator = (targetKey: string) => {
    if (inlineStoreTargetKey !== targetKey) return null;
    return (
      <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
            Create New Store / Warehouse
          </span>
          <button
            type="button"
            onClick={() => setInlineStoreTargetKey(null)}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={newStoreName}
            onChange={(e) => setNewStoreName(e.target.value)}
            placeholder="Store Name *"
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={newStoreCode}
            onChange={(e) => setNewStoreCode(e.target.value)}
            placeholder="Code (e.g. WH-02)"
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={newStoreLocation}
            onChange={(e) => setNewStoreLocation(e.target.value)}
            placeholder="Location (Optional)"
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setInlineStoreTargetKey(null)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveInlineStore}
            className="px-3 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
          >
            Create Store
          </button>
        </div>
      </div>
    );
  };

  // ==================== ATTACHMENT PREVIEW MODAL ====================

  const renderAttachmentModal = () => {
    if (!previewAttachment) return null;
    const isPdf =
      previewAttachment.mimeType.includes('pdf') ||
      previewAttachment.name.toLowerCase().endsWith('.pdf');
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {previewAttachment.name}
              </h4>
              <p className="text-[11px] text-slate-500">
                {Math.max(1, Math.round(previewAttachment.size / 1024))} KB
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={previewAttachment.dataUrl}
                download={previewAttachment.name}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-auto p-4 bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
            {isPdf ? (
              <iframe
                src={previewAttachment.dataUrl}
                title={previewAttachment.name}
                className="w-full h-[65vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
              />
            ) : (
              <img
                src={previewAttachment.dataUrl}
                alt={previewAttachment.name}
                className="max-w-full max-h-[65vh] rounded-xl object-contain"
              />
            )}
          </div>
        </div>
      </div>
    );
  };

  // ==================== VIEW 3: PURCHASE DETAILS PAGE ====================

  if (view === 'details' && selectedPurchase) {
    const items = getNormalizedPurchaseItems(selectedPurchase);
    const status: PurchaseStatus = selectedPurchase.status || 'Completed';
    const totalCost = roundCurrency(selectedPurchase.totalCost || 0);
    const amountPaidVal =
      selectedPurchase.amountPaid !== undefined ? roundCurrency(selectedPurchase.amountPaid) : totalCost;
    const balanceVal =
      selectedPurchase.balanceDue !== undefined
        ? roundCurrency(selectedPurchase.balanceDue)
        : Math.max(0, roundCurrency(totalCost - amountPaidVal));
    const totalPurchasedQty = items.reduce((s, it) => s + it.quantityInUnit, 0);
    const totalAllocatedQty = items.reduce((s, it) => s + it.allocatedQuantityInUnit, 0);
    const totalUnallocatedQty = items.reduce((s, it) => s + it.unallocatedQuantityInUnit, 0);

    return (
      <div className="space-y-4">
        {renderAttachmentModal()}

        {/* Back Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedPurchaseId(null);
              setView('list');
            }}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Purchases</span>
          </button>

          <div className="flex items-center gap-2">
            {adminPerms.edit && (
              <select
                value={status}
                onChange={(e) => {
                  const nextStatus = e.target.value as PurchaseStatus;
                  StorageService.updatePurchasePaymentOrStatus(selectedPurchase.id, { status: nextStatus });
                  onDataChanged();
                  showToast(`Purchase status updated to ${nextStatus}.`);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                {PURCHASE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    Status: {st}
                  </option>
                ))}
              </select>
            )}
            {adminPerms.delete && (
              <button
                type="button"
                onClick={() => {
                  StorageService.deleteStockPurchase(selectedPurchase.id);
                  setSelectedPurchaseId(null);
                  setView('list');
                  onDataChanged();
                  showToast('Purchase deleted.');
                }}
                className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                title="Delete purchase"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Purchase Summary Header Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-bold text-slate-500">
                  {selectedPurchase.referenceNumber || selectedPurchase.id.slice(-8).toUpperCase()}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-extrabold ${STATUS_BADGE_MAP[status]}`}
                >
                  {status}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {selectedPurchase.supplierName || 'Direct / Walk-in Purchase'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Date: <strong className="text-slate-700 dark:text-slate-200">{selectedPurchase.date}</strong>
                {' · '}
                Payment:{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {selectedPurchase.paymentMethod || 'Cash'}
                </strong>
                {' · '}
                {items.length} {items.length === 1 ? 'Product' : 'Products'}
              </p>
              {adminPerms.edit && (
                <div className="pt-1 flex items-center gap-2">
                  <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <select
                    value={
                      selectedPurchase.folderId &&
                      purchaseFolders.some((f) => f.id === selectedPurchase.folderId)
                        ? selectedPurchase.folderId
                        : ''
                    }
                    onChange={(e) => handleMovePurchaseFolder(selectedPurchase.id, e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <option value="">Uncategorized Purchases</option>
                    {purchaseFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        Folder: {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="text-right tabular-nums">
              <div className="text-[11px] font-bold uppercase text-slate-500">Purchase Total</div>
              <div className="text-xl font-black text-slate-900 dark:text-white">
                {formatCurrency(totalCost, currency)}
              </div>
            </div>
          </div>

          {/* Payment & Allocation Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <div className="text-[10.5px] font-bold uppercase text-slate-500">Amount Paid</div>
              <div className="text-sm font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums mt-0.5">
                {formatCurrency(amountPaidVal, currency)}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <div className="text-[10.5px] font-bold uppercase text-slate-500">Balance Due</div>
              <div
                className={`text-sm font-black tabular-nums mt-0.5 ${
                  balanceVal > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {formatCurrency(balanceVal, currency)}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <div className="text-[10.5px] font-bold uppercase text-slate-500">Allocated</div>
              <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatQtyNumber(totalAllocatedQty)} / {formatQtyNumber(totalPurchasedQty)}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <div className="text-[10.5px] font-bold uppercase text-slate-500">Unallocated</div>
              <div
                className={`text-sm font-black tabular-nums mt-0.5 ${
                  totalUnallocatedQty > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatQtyNumber(totalUnallocatedQty)}
              </div>
            </div>
          </div>

          {balanceVal > 0 && adminPerms.edit && (
            <div className="pt-1">
              {!showFollowUpPayBox ? (
                <button
                  type="button"
                  onClick={() => {
                    setFollowUpPayInput(String(balanceVal));
                    setShowFollowUpPayBox(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[#0E6A33] dark:text-emerald-300 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Record Payment Toward Balance</span>
                </button>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min="0.01"
                    max={balanceVal}
                    step="any"
                    value={followUpPayInput}
                    onChange={(e) => setFollowUpPayInput(e.target.value)}
                    placeholder={`Max ${balanceVal}`}
                    className="w-40 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const addPay = Math.max(0, Number(followUpPayInput) || 0);
                      if (addPay <= 0) {
                        showToast('Enter a positive payment amount.');
                        return;
                      }
                      StorageService.updatePurchasePaymentOrStatus(selectedPurchase.id, {
                        additionalPayment: addPay,
                      });
                      setShowFollowUpPayBox(false);
                      onDataChanged();
                      showToast('Payment recorded on purchase.');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Save Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFollowUpPayBox(false)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {selectedPurchase.notes && (
            <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
              <span className="font-bold text-slate-700 dark:text-slate-200">Notes: </span>
              {selectedPurchase.notes}
            </div>
          )}
        </div>

        {/* Supplier Invoices / Receipts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-[#0E6A33]" />
                <span>Supplier Invoices &amp; Receipts ({selectedPurchase.attachments?.length || 0})</span>
              </h4>
              <p className="text-[11px] text-slate-500">Attached manually for record keeping.</p>
            </div>
            {adminPerms.edit && (
              <label className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Add File</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  onChange={(e) => handleAttachmentUpload(e, selectedPurchase.id)}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {!selectedPurchase.attachments || selectedPurchase.attachments.length === 0 ? (
            <div className="text-xs text-slate-400 italic">No invoices or receipts attached to this purchase.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {selectedPurchase.attachments.map((att) => {
                const isImage = att.mimeType.startsWith('image/');
                return (
                  <div
                    key={att.id}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2"
                  >
                    <div
                      onClick={() => setPreviewAttachment(att)}
                      className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                    >
                      {isImage ? (
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="w-10 h-10 rounded-lg object-contain border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {att.name}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          {Math.max(1, Math.round(att.size / 1024))} KB
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewAttachment(att)}
                        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                        title="Preview"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={att.dataUrl}
                        download={att.name}
                        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                        title="Download"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Individual Product Items under this Purchase */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Purchased Products ({items.length})
            </h4>
            {totalUnallocatedQty > 0 && status !== 'Cancelled' && (
              <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                Use &ldquo;Manage Destination&rdquo; below to allocate remaining units
              </span>
            )}
          </div>

          {items.map((item, idx) => {
            const pct =
              item.quantityInUnit > 0
                ? Math.min(100, Math.round((item.allocatedQuantityInUnit / item.quantityInUnit) * 100))
                : 0;
            const isFullyAllocated = item.unallocatedQuantityInUnit <= 0;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-black flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <h5 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {item.productName}
                      </h5>
                      {item.category && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                          {item.category}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
                      <span>
                        Qty:{' '}
                        <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                          {item.quantityInUnit} {item.unitName}
                        </strong>
                        {item.conversionToBase > 1 && (
                          <span> ({item.baseUnitsTotal} {item.baseUnit || 'base units'})</span>
                        )}
                      </span>
                      <span>
                        Cost Price (Each):{' '}
                        <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatCurrency(item.unitCost, currency)}
                        </strong>
                      </span>
                      {item.sellingPrice !== undefined && item.sellingPrice > 0 && (
                        <span>
                          Selling Price (Each):{' '}
                          <strong className="text-sky-600 dark:text-sky-400 tabular-nums">
                            {formatCurrency(item.sellingPrice, currency)}
                          </strong>
                        </span>
                      )}
                      {item.taxPercent !== undefined && item.taxPercent > 0 && (
                        <span>Tax: {item.taxPercent}%</span>
                      )}
                      {item.batchNumber && <span>Batch: {item.batchNumber}</span>}
                      {item.manufacturingDate && <span>Mfg: {item.manufacturingDate}</span>}
                      {item.expiryDate && <span className="text-amber-600 dark:text-amber-400">Exp: {item.expiryDate}</span>}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(item.totalCost, currency)}
                    </div>
                    {status !== 'Cancelled' && (adminPerms.edit || adminPerms.add) && (
                      <button
                        type="button"
                        onClick={() => openManageDestination(item)}
                        disabled={isFullyAllocated}
                        className={`mt-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 ml-auto cursor-pointer transition ${
                          isFullyAllocated
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-default'
                            : 'bg-[#0E6A33] hover:bg-[#0B5529] text-white'
                        }`}
                      >
                        {isFullyAllocated ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Fully Allocated</span>
                          </>
                        ) : (
                          <>
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Manage Destination</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Allocation Progress & Breakdown */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-slate-600 dark:text-slate-300">
                        Purchased:{' '}
                        <strong className="text-slate-900 dark:text-white tabular-nums">
                          {item.quantityInUnit} {item.unitName}
                        </strong>
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Allocated:{' '}
                        <strong className="tabular-nums">
                          {item.allocatedQuantityInUnit} {item.unitName}
                        </strong>
                      </span>
                      <span
                        className={
                          item.unallocatedQuantityInUnit > 0
                            ? 'text-amber-600 dark:text-amber-400 font-bold'
                            : 'text-slate-500'
                        }
                      >
                        Unallocated:{' '}
                        <strong className="tabular-nums">
                          {item.unallocatedQuantityInUnit} {item.unitName}
                        </strong>
                      </span>
                    </div>
                    <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 tabular-nums">
                      {pct}%
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full bg-[#0E6A33] dark:bg-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Destination Chips */}
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {item.allocatedToStockInUnit > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                        <Warehouse className="w-3 h-3 text-emerald-600" />
                        <span>
                          Main Stock: {item.allocatedToStockInUnit} {item.unitName}
                        </span>
                      </span>
                    )}
                    {item.allocatedToStores.map((sp) => (
                      <span
                        key={sp.storeId}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                      >
                        <Building2 className="w-3 h-3 text-sky-600" />
                        <span>
                          {sp.storeName}: {sp.quantityInUnit} {item.unitName}
                        </span>
                      </span>
                    ))}
                    {item.allocatedQuantityInUnit === 0 && (
                      <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                        Not allocated to Main Stock or any Store yet.
                      </span>
                    )}
                  </div>

                  {/* Allocation History */}
                  {Array.isArray(item.allocationHistory) && item.allocationHistory.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Allocation &amp; Movement History
                      </div>
                      {item.allocationHistory.map((h) => (
                        <div
                          key={h.id}
                          className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2"
                        >
                          <span>
                            {h.date} ·{' '}
                            <strong className="text-slate-800 dark:text-slate-100">
                              {h.quantityInUnit} {item.unitName}
                            </strong>{' '}
                            &rarr; {h.destinationType === 'stock' ? 'Main Stock' : h.storeName}
                            {h.notes ? ` (${h.notes})` : ''}
                          </span>
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            +{h.baseUnits} {item.baseUnit || 'base'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* MANAGE DESTINATION MODAL */}
        {manageItem && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleConfirmManageAllocation}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Manage Destination
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {manageItem.productName} · Remaining Unallocated:{' '}
                    <strong className="text-amber-600 dark:text-amber-400 tabular-nums">
                      {manageItem.unallocatedQuantityInUnit} {manageItem.unitName}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setManageItem(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAllocStockQty(String(manageItem.unallocatedQuantityInUnit));
                    setAllocStoreSplits([]);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                >
                  All Remaining &rarr; Main Stock
                </button>
                {stores[0] && (
                  <button
                    type="button"
                    onClick={() => {
                      setAllocStockQty('0');
                      setAllocStoreSplits([
                        {
                          id: `sp-${Date.now()}`,
                          storeId: stores[0].id,
                          quantity: String(manageItem.unallocatedQuantityInUnit),
                        },
                      ]);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-[11px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer"
                  >
                    All Remaining &rarr; {stores[0].name}
                  </button>
                )}
              </div>

              {/* Main Stock Quantity */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Warehouse className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Allocate to Main Stock</span>
                  </label>
                  <span className="text-[11px] font-bold text-slate-500">{manageItem.unitName}</span>
                </div>
                <input
                  type="number"
                  min="0"
                  max={manageItem.unallocatedQuantityInUnit}
                  step="any"
                  value={allocStockQty}
                  onChange={(e) => setAllocStockQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold tabular-nums"
                />
              </div>

              {/* Store Allocations */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    Allocate to Stores ({allocStoreSplits.length})
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        openInlineStoreCreator('manage-dest', (newId) => {
                          setAllocStoreSplits((prev) => [
                            ...prev,
                            { id: `sp-${Date.now()}`, storeId: newId, quantity: '0' },
                          ]);
                        })
                      }
                      className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New Store</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const unused = stores.find((s) => !allocStoreSplits.some((a) => a.storeId === s.id)) || stores[0];
                        setAllocStoreSplits((prev) => [
                          ...prev,
                          { id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`, storeId: unused?.id || '', quantity: '0' },
                        ]);
                      }}
                      className="text-xs font-extrabold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Store Row</span>
                    </button>
                  </div>
                </div>

                {renderInlineStoreCreator('manage-dest')}

                {allocStoreSplits.map((sp) => (
                  <div
                    key={sp.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap sm:flex-nowrap items-center gap-2"
                  >
                    <select
                      value={sp.storeId}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__new__') {
                          openInlineStoreCreator('manage-dest', (newId) => {
                            setAllocStoreSplits((prev) =>
                              prev.map((row) => (row.id === sp.id ? { ...row, storeId: newId } : row))
                            );
                          });
                          return;
                        }
                        setAllocStoreSplits((prev) =>
                          prev.map((row) => (row.id === sp.id ? { ...row, storeId: val } : row))
                        );
                      }}
                      className="flex-1 min-w-[140px] px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                    >
                      <option value="">-- Choose Store --</option>
                      <option value="__new__">+ Add New Store...</option>
                      {stores.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name} {st.code ? `(${st.code})` : ''}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        max={manageItem.unallocatedQuantityInUnit}
                        step="any"
                        value={sp.quantity}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAllocStoreSplits((prev) =>
                            prev.map((row) => (row.id === sp.id ? { ...row, quantity: val } : row))
                          );
                        }}
                        className="w-24 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-right tabular-nums"
                      />
                      <span className="text-[11px] font-bold text-slate-500">{manageItem.unitName}</span>
                      <button
                        type="button"
                        onClick={() => setAllocStoreSplits((prev) => prev.filter((row) => row.id !== sp.id))}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Allocation Live Check */}
              {(() => {
                const stockNum = Math.max(0, Number(allocStockQty) || 0);
                const storeSum = allocStoreSplits.reduce((s, r) => s + Math.max(0, Number(r.quantity) || 0), 0);
                const total = roundStockQty(stockNum + storeSum);
                const remaining = roundStockQty(manageItem.unallocatedQuantityInUnit - total);
                const over = total > manageItem.unallocatedQuantityInUnit + 1e-6;
                return (
                  <div
                    className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between tabular-nums ${
                      over
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    }`}
                  >
                    <span>
                      Allocating: {total} {manageItem.unitName}
                    </span>
                    <span>
                      {over
                        ? `Exceeds by ${roundStockQty(total - manageItem.unallocatedQuantityInUnit)}`
                        : `Remaining after: ${Math.max(0, remaining)} ${manageItem.unitName}`}
                    </span>
                  </div>
                );
              })()}

              <input
                type="text"
                value={allocNotes}
                onChange={(e) => setAllocNotes(e.target.value)}
                placeholder="Allocation note (optional)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setManageItem(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
                >
                  Confirm Allocation
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW 2: CREATE MULTI-PRODUCT PURCHASE ====================

  if (view === 'create') {
    const supNamePreview = suppliers.find((s) => s.id === supplierId)?.name || 'Direct / Walk-in';

    return (
      <div className="space-y-4">
        {renderAttachmentModal()}

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setView('list')}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Purchases</span>
          </button>
          <span className="text-xs font-bold text-slate-500">
            {itemDrafts.length} {itemDrafts.length === 1 ? 'Product' : 'Products'} in Purchase
          </span>
        </div>

        <form onSubmit={validateAndOpenReview} className="space-y-4">
          {/* SECTION A: SUPPLIER, DATE, STATUS, PAYMENT */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3.5">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Purchase Transaction Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Supplier Selector + Inline Add */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Supplier (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInlineSupplierForm((v) => !v)}
                    className="text-xs font-extrabold text-[#0E6A33] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{showInlineSupplierForm ? 'Close' : 'Add New Supplier'}</span>
                  </button>
                </div>
                <select
                  value={supplierId}
                  onChange={(e) => {
                    if (e.target.value === '__new_sup__') {
                      setShowInlineSupplierForm(true);
                      return;
                    }
                    setSupplierId(e.target.value);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">-- Direct / Walk-in Supplier --</option>
                  <option value="__new_sup__">+ Add New Supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.phone ? `(${s.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Single Purchase Date */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Purchase Date</label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  required
                />
              </div>

              {/* Purchase Folder */}
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Purchase Folder (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedFolderId}
                    onChange={(e) => setSelectedFolderId(e.target.value)}
                    className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Uncategorized Purchases</option>
                    {purchaseFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setNewFolderName('');
                      setShowCreateFolderModal(true);
                    }}
                    className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>+ Folder</span>
                  </button>
                </div>
              </div>
            </div>

            {showInlineSupplierForm && (
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
                <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                  New Supplier Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newSupName}
                    onChange={(e) => setNewSupName(e.target.value)}
                    placeholder="Supplier / Company Name *"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  />
                  <PhoneInputField
                    compact
                    value={newSupPhone}
                    onChange={setNewSupPhone}
                    placeholder="Phone Number"
                  />
                  <input
                    type="email"
                    value={newSupEmail}
                    onChange={(e) => setNewSupEmail(e.target.value)}
                    placeholder="Email (Optional)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={newSupAddress}
                    onChange={(e) => setNewSupAddress(e.target.value)}
                    placeholder="Address (Optional)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInlineSupplierForm(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveInlineSupplier}
                    className="px-3.5 py-1.5 rounded-lg bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Save Supplier
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              {/* Purchase Status */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Status</label>
                <select
                  value={purchaseStatus}
                  onChange={(e) => setPurchaseStatus(e.target.value as PurchaseStatus)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  {PURCHASE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Payment Method */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>

              {/* Amount Paid */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Amount Paid ({currency})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAmountPaidTouched(false);
                      setAmountPaid(String(draftSummary.grandTotal));
                    }}
                    className="text-[10.5px] font-bold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Full
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={amountPaidTouched ? amountPaid : String(draftSummary.grandTotal)}
                  onChange={(e) => {
                    setAmountPaidTouched(true);
                    setAmountPaid(e.target.value);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              {/* Balance Due */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Balance Due ({currency})
                </label>
                <div
                  className={`px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm font-black tabular-nums ${
                    draftSummary.balanceDue > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {formatCurrency(draftSummary.balanceDue, currency)}
                </div>
              </div>
            </div>

            {purchaseStatus === 'Cancelled' && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-semibold">
                Cancelled purchases are saved for history only and will not add stock or store inventory.
              </div>
            )}

            <input
              type="text"
              value={purchaseNotes}
              onChange={(e) => setPurchaseNotes(e.target.value)}
              placeholder="Purchase notes, delivery reference, driver or invoice memo (optional)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>

          {/* SECTION B: MANUAL SUPPLIER INVOICE / RECEIPT UPLOAD (NO AI / NO OCR) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Paperclip className="w-4 h-4 text-[#0E6A33]" />
                  <span>Supplier Invoices / Receipts ({attachments.length})</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Manually attach one or multiple supplier invoices or receipts for this entire purchase. Enter product details below.
                </p>
              </div>
              <label className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Attach Files</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  onChange={(e) => handleAttachmentUpload(e)}
                  className="hidden"
                />
              </label>
            </div>

            {attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {attachments.map((att) => {
                  const isImage = att.mimeType.startsWith('image/');
                  return (
                    <div
                      key={att.id}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2"
                    >
                      <div
                        onClick={() => setPreviewAttachment(att)}
                        className="flex items-center gap-2 min-w-0 cursor-pointer"
                      >
                        {isImage ? (
                          <img
                            src={att.dataUrl}
                            alt={att.name}
                            className="w-9 h-9 rounded-lg object-contain shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {att.name}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {Math.max(1, Math.round(att.size / 1024))} KB
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* SECTION C: PURCHASED PRODUCTS LIST (MULTI-PRODUCT) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Purchased Products ({itemDrafts.length})
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Add multiple existing or new products to this purchase before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setItemDrafts((prev) => [
                    ...prev.map((d) => ({ ...d, collapsed: false })),
                    createEmptyItemDraft(products),
                  ])
                }
                className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Product</span>
              </button>
            </div>

            {itemDrafts.map((draft, idx) => {
              const qtyNum = Math.max(0, Number(draft.quantity) || 0);
              const costNum = Math.max(0, Number(draft.unitCost) || 0);
              const sellNum = Math.max(0, Number(draft.sellingPrice) || 0);
              const taxNum = Math.max(0, Number(draft.taxPercent) || 0);
              const lineTotal = roundCurrency(
                qtyNum * costNum * (taxNum > 0 ? 1 + taxNum / 100 : 1)
              );
              const availableUnits = getAvailableUnitsForDraft(draft);
              const unitBreak = computeTopDownBreakdown(
                draft.mainUnitName,
                costNum,
                sellNum,
                draft.smallerSections
              );

              return (
                <div
                  key={draft.draftId}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
                >
                  {/* Card Header */}
                  <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div
                      onClick={() =>
                        updateDraft(draft.draftId, (d) => ({ ...d, collapsed: !d.collapsed }))
                      }
                      className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1"
                    >
                      <span className="w-6 h-6 rounded-lg bg-[#0E6A33] text-white text-[11px] font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {draft.name.trim() || `Product Item #${idx + 1}`}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate tabular-nums">
                          {qtyNum} {draft.unitName} × {formatCurrency(costNum, currency)} ={' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {formatCurrency(lineTotal, currency)}
                          </strong>
                          {' · '}
                          {draft.destinationType === 'stock'
                            ? 'Main Stock'
                            : draft.destinationType === 'store'
                            ? stores.find((s) => s.id === draft.storeId)?.name || 'Select Store'
                            : draft.destinationType === 'split'
                            ? 'Split Stock & Stores'
                            : 'Allocate Later'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(draft.draftId, (d) => ({ ...d, collapsed: !d.collapsed }))
                        }
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        {draft.collapsed ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronUp className="w-4 h-4" />
                        )}
                      </button>
                      {itemDrafts.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setItemDrafts((prev) => prev.filter((it) => it.draftId !== draft.draftId))
                          }
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Card Body */}
                  {!draft.collapsed && (
                    <div className="p-4 space-y-3.5">
                      {/* Existing Product vs New Product Switch */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const fallback = products[0];
                            if (fallback) {
                              updateDraft(draft.draftId, () =>
                                populateDraftFromProduct(fallback, { draftId: draft.draftId })
                              );
                            } else {
                              updateDraft(draft.draftId, (d) => ({ ...d, mode: 'existing' }));
                            }
                          }}
                          className={`py-2 px-3 rounded-xl border text-xs font-extrabold cursor-pointer ${
                            draft.mode === 'existing'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-[#0E6A33] text-[#0E6A33] dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Choose Existing Product
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(draft.draftId, (d) => ({
                              ...d,
                              mode: 'new',
                              productId: '',
                              name: d.mode === 'existing' ? '' : d.name,
                              itemId: d.mode === 'existing' ? '' : d.itemId,
                              barcode: d.mode === 'existing' ? '' : d.barcode,
                              unitName: d.mode === 'existing' ? 'pcs' : d.unitName,
                              conversionToBase: 1,
                              unitCost: d.mode === 'existing' ? '' : d.unitCost,
                              sellingPrice: d.mode === 'existing' ? '' : d.sellingPrice,
                            }))
                          }
                          className={`py-2 px-3 rounded-xl border text-xs font-extrabold cursor-pointer ${
                            draft.mode === 'new'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-[#0E6A33] text-[#0E6A33] dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          + Add New Product
                        </button>
                      </div>

                      {draft.mode === 'existing' ? (
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Select Stock Product *
                          </label>
                          <select
                            value={draft.productId}
                            onChange={(e) => {
                              const pid = e.target.value;
                              if (pid === '__new_prod__') {
                                updateDraft(draft.draftId, (d) => ({
                                  ...d,
                                  mode: 'new',
                                  productId: '',
                                  name: '',
                                  unitCost: '',
                                  sellingPrice: '',
                                }));
                                return;
                              }
                              const prod = products.find((p) => p.id === pid);
                              if (prod) {
                                updateDraft(draft.draftId, () =>
                                  populateDraftFromProduct(prod, { draftId: draft.draftId })
                                );
                              }
                            }}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                            required
                          >
                            <option value="">-- Select Product --</option>
                            <option value="__new_prod__">+ Add New Product Inline...</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({formatInventoryStockLabel(p, 'both')})
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="space-y-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                Product Name *
                              </label>
                              <input
                                type="text"
                                value={draft.name}
                                onChange={(e) =>
                                  updateDraft(draft.draftId, (d) => ({ ...d, name: e.target.value }))
                                }
                                placeholder="e.g. Cooking Oil 5L"
                                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                                required
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                Barcode / SKU / Item ID
                              </label>
                              <input
                                type="text"
                                value={draft.barcode || draft.itemId}
                                onChange={(e) =>
                                  updateDraft(draft.draftId, (d) => ({
                                    ...d,
                                    barcode: e.target.value,
                                    itemId: e.target.value,
                                  }))
                                }
                                placeholder="Optional SKU or barcode"
                                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                  Category
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlineCategoryDraftId(
                                      inlineCategoryDraftId === draft.draftId ? null : draft.draftId
                                    );
                                    setNewCategoryName('');
                                  }}
                                  className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  + New
                                </button>
                              </div>
                              <select
                                value={draft.category}
                                onChange={(e) =>
                                  updateDraft(draft.draftId, (d) => ({ ...d, category: e.target.value }))
                                }
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              >
                                <option value="">No Category</option>
                                {categories.map((c) => (
                                  <option key={c.id} value={c.name}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                Color (Optional)
                              </label>
                              <input
                                type="text"
                                value={draft.color}
                                onChange={(e) =>
                                  updateDraft(draft.draftId, (d) => ({ ...d, color: e.target.value }))
                                }
                                placeholder="e.g. Red, Black"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                Sizes (Comma-separated)
                              </label>
                              <input
                                type="text"
                                value={draft.sizesInput}
                                onChange={(e) =>
                                  updateDraft(draft.draftId, (d) => ({
                                    ...d,
                                    sizesInput: e.target.value,
                                  }))
                                }
                                placeholder="e.g. S, M, L"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                            </div>
                          </div>

                          {inlineCategoryDraftId === draft.draftId && (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={newCategoryName}
                                onChange={(e) => setNewCategoryName(e.target.value)}
                                placeholder="New category name"
                                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveInlineCategory(draft.draftId)}
                                className="px-3 py-1.5 rounded-lg bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
                              >
                                Save Category
                              </button>
                            </div>
                          )}

                          <input
                            type="text"
                            value={draft.description}
                            onChange={(e) =>
                              updateDraft(draft.draftId, (d) => ({
                                ...d,
                                description: e.target.value,
                              }))
                            }
                            placeholder="Description / product notes (optional)"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                        </div>
                      )}

                      {/* QUANTITY, UNIT, COST PRICE (EACH), SELLING PRICE (EACH) */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Unit
                          </label>
                          {availableUnits.length > 1 || draft.mode === 'existing' ? (
                            <select
                              value={draft.unitId}
                              onChange={(e) => {
                                const selected = availableUnits.find((u) => u.id === e.target.value);
                                if (selected) {
                                  updateDraft(draft.draftId, (d) => ({
                                    ...d,
                                    unitId: selected.id,
                                    unitName: selected.unitName,
                                    conversionToBase: selected.conversionToBase,
                                    unitCost:
                                      selected.purchasePrice && selected.purchasePrice > 0
                                        ? String(selected.purchasePrice)
                                        : d.unitCost,
                                    sellingPrice:
                                      selected.sellingPrice && selected.sellingPrice > 0
                                        ? String(selected.sellingPrice)
                                        : d.sellingPrice,
                                  }));
                                }
                              }}
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                            >
                              {availableUnits.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.unitName} (x{u.conversionToBase})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={draft.unitName}
                              onChange={(e) =>
                                updateDraft(draft.draftId, (d) => ({
                                  ...d,
                                  unitName: e.target.value,
                                  mainUnitName: d.multiUnitEnabled ? d.mainUnitName : e.target.value,
                                }))
                              }
                              placeholder="e.g. pcs, Box, kg"
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                            />
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Quantity *
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={draft.quantity}
                            onChange={(e) =>
                              updateDraft(draft.draftId, (d) => ({ ...d, quantity: e.target.value }))
                            }
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                            required
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Cost Price (Each) ({currency})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={draft.unitCost}
                            onChange={(e) =>
                              updateDraft(draft.draftId, (d) => ({ ...d, unitCost: e.target.value }))
                            }
                            placeholder="0"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Selling Price (Each) ({currency})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={draft.sellingPrice}
                            onChange={(e) =>
                              updateDraft(draft.draftId, (d) => ({
                                ...d,
                                sellingPrice: e.target.value,
                              }))
                            }
                            placeholder="0"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                          />
                        </div>
                      </div>

                      {/* TAX PERCENT SECTION (Same as Stock Add Product page) */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                          Tax Percent
                        </label>
                        <div className="relative flex items-center max-w-xs">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            max="100"
                            value={draft.taxPercent}
                            onChange={(e) =>
                              updateDraft(draft.draftId, (d) => ({ ...d, taxPercent: e.target.value }))
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white pr-8 tabular-nums"
                          />
                          <span className="absolute right-3 text-xs font-bold text-slate-400 pointer-events-none">
                            %
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Ignore taxes if already included in cost price.
                        </p>
                      </div>

                      {/* UNITS & CONVERSION SECTION */}
                      <div>
                        {!draft.showUnitsSection ? (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(draft.draftId, (d) => ({
                                ...d,
                                showUnitsSection: true,
                                multiUnitEnabled: true,
                                mainUnitName: d.mainUnitName || d.unitName || 'Box',
                              }))
                            }
                            className="w-full p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 border border-emerald-200/80 dark:border-emerald-800/70 flex items-center justify-between text-left transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                <ArrowRightLeft className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 block">
                                  Units &amp; Conversion (Optional)
                                </span>
                                <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 block truncate">
                                  {draft.multiUnitEnabled && unitBreak.isMulti
                                    ? unitBreak.levels
                                        .map((l) => `${l.unitName}: ${currency} ${l.sellingPrice.toLocaleString()}`)
                                        .join(' • ')
                                    : 'Optional: Configure main unit and smaller selling sections (e.g. Box, Packet, Piece)'}
                                </span>
                              </div>
                            </div>
                            <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 shrink-0 ml-2">
                              Configure &rarr;
                            </span>
                          </button>
                        ) : (
                          <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-emerald-200 dark:border-emerald-800/60">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <ArrowRightLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                  Units &amp; Conversion
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <select
                                  value=""
                                  onChange={(e) => {
                                    const preset = MULTI_UNIT_PRESETS.find((p) => p.id === e.target.value);
                                    if (!preset) return;
                                    const topSell = parseFloat(draft.sellingPrice) || 0;
                                    const sortedDesc = [
                                      ...preset.extraUnits.map((u) => ({
                                        unitName: u.unitName,
                                        conversionToBase: u.conversionToBase,
                                        isSellable: u.isSellable !== false,
                                      })),
                                      { unitName: preset.baseUnit, conversionToBase: 1, isSellable: true },
                                    ]
                                      .filter(
                                        (item, index, arr) =>
                                          arr.findIndex(
                                            (x) => x.unitName.toLowerCase() === item.unitName.toLowerCase()
                                          ) === index
                                      )
                                      .sort((a, b) => b.conversionToBase - a.conversionToBase);
                                    const topUnit = sortedDesc[0];
                                    const restUnits = sortedDesc.slice(1);
                                    const topConv = Math.max(1, topUnit?.conversionToBase || 1);
                                    const nextSections: SmallerUnitSectionDraft[] = restUnits.map((u, sIdx) => {
                                      const parentConv =
                                        sIdx === 0 ? topConv : Math.max(1, restUnits[sIdx - 1].conversionToBase);
                                      const qtyInParent = roundStockQty(
                                        parentConv / Math.max(0.0001, u.conversionToBase)
                                      );
                                      const suggestedSell =
                                        topSell > 0 ? roundCurrency((topSell * u.conversionToBase) / topConv) : 0;
                                      return {
                                        id: `sec-${Date.now()}-${sIdx}`,
                                        unitName: u.unitName,
                                        qtyPerParent: String(qtyInParent),
                                        sellingPrice: suggestedSell > 0 ? String(suggestedSell) : '',
                                        barcode: '',
                                        isSellable: u.isSellable !== false,
                                      };
                                    });
                                    updateDraft(draft.draftId, (d) => ({
                                      ...d,
                                      multiUnitEnabled: true,
                                      mainUnitName: topUnit?.unitName || preset.purchaseUnit,
                                      unitName: topUnit?.unitName || preset.purchaseUnit,
                                      conversionToBase: topConv,
                                      smallerSections: nextSections,
                                    }));
                                  }}
                                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold"
                                >
                                  <option value="">Apply Preset...</option>
                                  {MULTI_UNIT_PRESETS.map((pr) => (
                                    <option key={pr.id} value={pr.id}>
                                      {pr.label}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraft(draft.draftId, (d) => ({
                                      ...d,
                                      multiUnitEnabled: false,
                                      smallerSections: [],
                                      showUnitsSection: false,
                                    }))
                                  }
                                  className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-rose-600 cursor-pointer"
                                >
                                  Single Unit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraft(draft.draftId, (d) => ({ ...d, showUnitsSection: false }))
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
                                >
                                  Done
                                </button>
                              </div>
                            </div>

                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                Section #1 &bull; Main Unit (From Cost &amp; Selling Price (Each) Above)
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                                <div>
                                  <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                                    Main Unit Name
                                  </label>
                                  <input
                                    type="text"
                                    value={draft.mainUnitName}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        mainUnitName: e.target.value,
                                        unitName: e.target.value || d.unitName,
                                      }))
                                    }
                                    placeholder="e.g. Box, Carton, Sack"
                                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                                  />
                                </div>
                                <div className="p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 text-[10.5px] space-y-0.5 tabular-nums">
                                  <div className="flex justify-between">
                                    <span className="text-slate-500">Cost / {draft.mainUnitName || 'Box'}:</span>
                                    <span className="font-bold">{currency} {costNum.toLocaleString()}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-slate-500">Sell / {draft.mainUnitName || 'Box'}:</span>
                                    <span className="font-extrabold text-sky-600">{currency} {sellNum.toLocaleString()}</span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                                  Smaller Selling Sections
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraft(draft.draftId, (d) => ({
                                      ...d,
                                      multiUnitEnabled: true,
                                      smallerSections: [
                                        ...d.smallerSections,
                                        {
                                          id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                          unitName: d.smallerSections.length === 0 ? 'Packet' : 'Piece',
                                          qtyPerParent: '12',
                                          sellingPrice: '',
                                          barcode: '',
                                          isSellable: true,
                                        },
                                      ],
                                    }))
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add Section</span>
                                </button>
                              </div>

                              {draft.smallerSections.map((sec, sIdx) => {
                                const parentLabel =
                                  sIdx === 0
                                    ? draft.mainUnitName.trim() || 'Box'
                                    : draft.smallerSections[sIdx - 1].unitName.trim() || `Section #${sIdx + 1}`;
                                let cumFromTop = 1;
                                for (let k = 0; k <= sIdx; k++) {
                                  cumFromTop = roundStockQty(
                                    cumFromTop * Math.max(0.0001, parseFloat(draft.smallerSections[k].qtyPerParent) || 1)
                                  );
                                }
                                const autoCostExact = cumFromTop > 0 ? costNum / cumFromTop : 0;
                                const autoCostDisplay = roundCurrency(autoCostExact);
                                const secSell = Math.max(0, parseFloat(sec.sellingPrice) || 0);
                                const secProfit = roundCurrency(secSell - autoCostExact);

                                return (
                                  <div
                                    key={sec.id}
                                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2 text-[10px]">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-extrabold uppercase">Section #{sIdx + 2}</span>
                                        <span className="font-mono text-slate-500">
                                          &bull; Auto Cost (Each): {currency} {autoCostDisplay.toLocaleString()}
                                        </span>
                                        {secSell > 0 && (
                                          <span
                                            className={`font-mono font-extrabold ${
                                              secProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                            }`}
                                          >
                                            &bull; Profit: {secProfit >= 0 ? '+' : ''}
                                            {currency} {secProfit.toLocaleString()}
                                          </span>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateDraft(draft.draftId, (d) => ({
                                            ...d,
                                            smallerSections: d.smallerSections.filter((x) => x.id !== sec.id),
                                          }))
                                        }
                                        className="text-rose-500 p-0.5 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                      <div>
                                        <label className="text-[9.5px] font-bold text-slate-400 block mb-0.5">
                                          Section Name
                                        </label>
                                        <input
                                          type="text"
                                          value={sec.unitName}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            updateDraft(draft.draftId, (d) => ({
                                              ...d,
                                              smallerSections: d.smallerSections.map((x) =>
                                                x.id === sec.id ? { ...x, unitName: val } : x
                                              ),
                                            }));
                                          }}
                                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[9.5px] font-bold text-slate-400 block mb-0.5">
                                          1 {parentLabel} = ? {sec.unitName || 'units'}
                                        </label>
                                        <input
                                          type="number"
                                          step="any"
                                          min="0.0001"
                                          value={sec.qtyPerParent}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            updateDraft(draft.draftId, (d) => ({
                                              ...d,
                                              smallerSections: d.smallerSections.map((x) =>
                                                x.id === sec.id ? { ...x, qtyPerParent: val } : x
                                              ),
                                            }));
                                          }}
                                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold tabular-nums"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[9.5px] font-bold text-slate-400 block mb-0.5">
                                          Selling Price (Each) ({currency})
                                        </label>
                                        <input
                                          type="number"
                                          step="any"
                                          min="0"
                                          value={sec.sellingPrice}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            updateDraft(draft.draftId, (d) => ({
                                              ...d,
                                              smallerSections: d.smallerSections.map((x) =>
                                                x.id === sec.id ? { ...x, sellingPrice: val } : x
                                              ),
                                            }));
                                          }}
                                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold tabular-nums"
                                        />
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                                      <label className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={sec.isSellable}
                                          onChange={(e) => {
                                            const checked = e.target.checked;
                                            updateDraft(draft.draftId, (d) => ({
                                              ...d,
                                              smallerSections: d.smallerSections.map((x) =>
                                                x.id === sec.id ? { ...x, isSellable: checked } : x
                                              ),
                                            }));
                                          }}
                                        />
                                        <span>Enable selling</span>
                                      </label>
                                      <span className="text-[10px] font-semibold text-slate-400">
                                        1 {draft.mainUnitName || 'Box'} = {formatQtyNumber(cumFromTop)}{' '}
                                        {pluralizeUnitName(sec.unitName || 'unit', cumFromTop)}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={draft.allowNegativeStock}
                                onChange={(e) =>
                                  updateDraft(draft.draftId, (d) => ({
                                    ...d,
                                    allowNegativeStock: e.target.checked,
                                  }))
                                }
                              />
                              <span>Allow negative stock sales for this item</span>
                            </label>
                          </div>
                        )}
                      </div>

                      {/* ADVANCED SETTINGS (BATCH DATES + STOCK & PRICE LIMITS) */}
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(draft.draftId, (d) => ({
                              ...d,
                              showAdvancedSection: !d.showAdvancedSection,
                            }))
                          }
                          className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-slate-100/70 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                              <SlidersHorizontal className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                  Advanced Settings (Optional)
                                </span>
                                {Boolean(
                                  draft.batchNumber ||
                                    draft.manufacturingDate ||
                                    draft.expiryDate ||
                                    draft.lowStockLevel ||
                                    draft.maxStockLevel ||
                                    draft.minRetailPrice ||
                                    draft.maxRetailPrice ||
                                    draft.minWholesalePrice ||
                                    draft.maxWholesalePrice
                                ) && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                                    Configured
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                Batch number, expiry dates &amp; stock/price limits
                              </p>
                            </div>
                          </div>
                          {draft.showAdvancedSection ? (
                            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                        </button>

                        {draft.showAdvancedSection && (
                          <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200 dark:border-slate-700 space-y-3.5">
                            {/* SECTION 1: BATCH NUMBER, MANUFACTURED & EXPIRY DATES */}
                            <div>
                              {!draft.showBatchSection &&
                              !draft.batchNumber &&
                              !draft.manufacturingDate &&
                              !draft.expiryDate ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDraft(draft.draftId, (d) => ({
                                      ...d,
                                      showBatchSection: true,
                                    }))
                                  }
                                  className="w-full px-3 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-400 text-left flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 cursor-pointer"
                                >
                                  <span className="flex items-center gap-1.5">
                                    <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                                    <span>+ Batch Number, Manufactured &amp; Expiry Dates (Optional)</span>
                                  </span>
                                  <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400">
                                    Batch / Dates &rarr;
                                  </span>
                                </button>
                              ) : (
                                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2.5">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                      <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                        Batch Number, Manufactured &amp; Expiry Dates (Optional)
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateDraft(draft.draftId, (d) => ({
                                          ...d,
                                          showBatchSection: false,
                                        }))
                                      }
                                      className="text-[11px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                                    >
                                      Hide
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div>
                                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                                        Batch / Lot #
                                      </label>
                                      <input
                                        type="text"
                                        value={draft.batchNumber}
                                        onChange={(e) =>
                                          updateDraft(draft.draftId, (d) => ({
                                            ...d,
                                            batchNumber: e.target.value,
                                          }))
                                        }
                                        placeholder="Optional"
                                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                                        Manufactured Date
                                      </label>
                                      <input
                                        type="date"
                                        value={draft.manufacturingDate}
                                        onChange={(e) =>
                                          updateDraft(draft.draftId, (d) => ({
                                            ...d,
                                            manufacturingDate: e.target.value,
                                          }))
                                        }
                                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                                        Expiry Date
                                      </label>
                                      <input
                                        type="date"
                                        disabled={draft.doesNotExpire}
                                        value={draft.doesNotExpire ? '' : draft.expiryDate}
                                        onChange={(e) =>
                                          updateDraft(draft.draftId, (d) => ({
                                            ...d,
                                            expiryDate: e.target.value,
                                          }))
                                        }
                                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold disabled:opacity-50"
                                      />
                                    </div>
                                  </div>
                                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={draft.doesNotExpire}
                                      onChange={(e) =>
                                        updateDraft(draft.draftId, (d) => ({
                                          ...d,
                                          doesNotExpire: e.target.checked,
                                          expiryDate: e.target.checked ? '' : d.expiryDate,
                                        }))
                                      }
                                    />
                                    <span>Does not expire</span>
                                  </label>
                                </div>
                              )}
                            </div>

                            {/* SECTION 2: PRODUCT STOCK & PRICE LIMITS */}
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2.5">
                              <div className="flex items-center gap-1.5">
                                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                  Product Stock &amp; Price Limits (Optional)
                                </span>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                <div>
                                  <label className="text-[10.5px] font-bold text-slate-500 block mb-0.5">
                                    Low Stock Alert
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={draft.lowStockLevel}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        lowStockLevel: e.target.value,
                                      }))
                                    }
                                    placeholder="e.g. 5"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10.5px] font-bold text-slate-500 block mb-0.5">
                                    Max Stock Level
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={draft.maxStockLevel}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        maxStockLevel: e.target.value,
                                      }))
                                    }
                                    placeholder="Optional"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10.5px] font-bold text-slate-500 block mb-0.5">
                                    Min Retail Price ({currency})
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={draft.minRetailPrice}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        minRetailPrice: e.target.value,
                                      }))
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10.5px] font-bold text-slate-500 block mb-0.5">
                                    Max Retail Price ({currency})
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={draft.maxRetailPrice}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        maxRetailPrice: e.target.value,
                                      }))
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10.5px] font-bold text-slate-500 block mb-0.5">
                                    Min Wholesale ({currency})
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={draft.minWholesalePrice}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        minWholesalePrice: e.target.value,
                                      }))
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10.5px] font-bold text-slate-500 block mb-0.5">
                                    Max Wholesale ({currency})
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={draft.maxWholesalePrice}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        maxWholesalePrice: e.target.value,
                                      }))
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* WHERE PRODUCT GOES */}
                      <div className="space-y-2 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                          <span>Where should this product go?</span>
                          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {draft.destinationType === 'stock'
                              ? 'Add to Main Stock'
                              : draft.destinationType === 'store'
                              ? 'Send to Store'
                              : draft.destinationType === 'split'
                              ? 'Split Stock & Stores'
                              : 'Allocate Later'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(draft.draftId, (d) => ({ ...d, destinationType: 'stock' }))
                            }
                            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border cursor-pointer ${
                              draft.destinationType === 'stock'
                                ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <Warehouse className="w-3.5 h-3.5" />
                            <span>Add to Stock</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(draft.draftId, (d) => ({
                                ...d,
                                destinationType: 'store',
                                storeId: d.storeId || stores[0]?.id || '',
                              }))
                            }
                            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border cursor-pointer ${
                              draft.destinationType === 'store'
                                ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <Building2 className="w-3.5 h-3.5" />
                            <span>Send to Store</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(draft.draftId, (d) => {
                                if (d.storeSplits.length > 0) {
                                  return { ...d, destinationType: 'split' };
                                }
                                const q = Number(d.quantity) || 0;
                                const half = Math.floor(q / 2);
                                return {
                                  ...d,
                                  destinationType: 'split',
                                  stockSplitQty: String(half),
                                  storeSplits: stores[0]
                                    ? [{ id: `sp-${Date.now()}`, storeId: stores[0].id, quantity: String(q - half) }]
                                    : [],
                                };
                              })
                            }
                            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border cursor-pointer ${
                              draft.destinationType === 'split'
                                ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            <span>Split Qty</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(draft.draftId, (d) => ({
                                ...d,
                                destinationType: 'unallocated',
                              }))
                            }
                            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border cursor-pointer ${
                              draft.destinationType === 'unallocated'
                                ? 'bg-amber-600 text-white border-amber-600'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Allocate Later</span>
                          </button>
                        </div>

                        {draft.destinationType === 'store' && (
                          <div className="pt-1.5 space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <label>Destination Store *</label>
                              <button
                                type="button"
                                onClick={() =>
                                  openInlineStoreCreator(draft.draftId, (newId) =>
                                    updateDraft(draft.draftId, (d) => ({ ...d, storeId: newId }))
                                  )
                                }
                                className="text-[#0E6A33] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>New Store</span>
                              </button>
                            </div>
                            <select
                              value={draft.storeId}
                              onChange={(e) => {
                                if (e.target.value === '__new_store__') {
                                  openInlineStoreCreator(draft.draftId, (newId) =>
                                    updateDraft(draft.draftId, (d) => ({ ...d, storeId: newId }))
                                  );
                                  return;
                                }
                                updateDraft(draft.draftId, (d) => ({ ...d, storeId: e.target.value }));
                              }}
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                              required
                            >
                              <option value="">-- Select Store --</option>
                              <option value="__new_store__">+ Add New Store...</option>
                              {stores.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.name} {st.code ? `(${st.code})` : ''}
                                </option>
                              ))}
                            </select>
                            {renderInlineStoreCreator(draft.draftId)}
                          </div>
                        )}

                        {draft.destinationType === 'split' && (
                          <div className="pt-1.5 space-y-2.5">
                            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                              <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                <Warehouse className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Main Stock Qty</span>
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={draft.stockSplitQty}
                                  onChange={(e) =>
                                    updateDraft(draft.draftId, (d) => ({
                                      ...d,
                                      stockSplitQty: e.target.value,
                                    }))
                                  }
                                  className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-right tabular-nums"
                                />
                                <span className="text-[11px] font-bold text-slate-500">{draft.unitName}</span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>Stores ({draft.storeSplits.length})</span>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openInlineStoreCreator(`${draft.draftId}-split`, (newId) =>
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        storeSplits: [
                                          ...d.storeSplits,
                                          { id: `sp-${Date.now()}`, storeId: newId, quantity: '0' },
                                        ],
                                      }))
                                    )
                                  }
                                  className="text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>New Store</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const unused =
                                      stores.find((s) => !draft.storeSplits.some((sp) => sp.storeId === s.id)) ||
                                      stores[0];
                                    updateDraft(draft.draftId, (d) => ({
                                      ...d,
                                      storeSplits: [
                                        ...d.storeSplits,
                                        {
                                          id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`,
                                          storeId: unused?.id || '',
                                          quantity: '0',
                                        },
                                      ],
                                    }));
                                  }}
                                  className="text-[#0E6A33] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add Store Split</span>
                                </button>
                              </div>
                            </div>

                            {renderInlineStoreCreator(`${draft.draftId}-split`)}

                            {draft.storeSplits.map((sp) => (
                              <div
                                key={sp.id}
                                className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap sm:flex-nowrap items-center gap-2"
                              >
                                <select
                                  value={sp.storeId}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === '__new_store__') {
                                      openInlineStoreCreator(`${draft.draftId}-split`, (newId) =>
                                        updateDraft(draft.draftId, (d) => ({
                                          ...d,
                                          storeSplits: d.storeSplits.map((row) =>
                                            row.id === sp.id ? { ...row, storeId: newId } : row
                                          ),
                                        }))
                                      );
                                      return;
                                    }
                                    updateDraft(draft.draftId, (d) => ({
                                      ...d,
                                      storeSplits: d.storeSplits.map((row) =>
                                        row.id === sp.id ? { ...row, storeId: val } : row
                                      ),
                                    }));
                                  }}
                                  className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                >
                                  <option value="">-- Choose Store --</option>
                                  <option value="__new_store__">+ Add New Store...</option>
                                  {stores.map((st) => (
                                    <option key={st.id} value={st.id}>
                                      {st.name}
                                    </option>
                                  ))}
                                </select>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={sp.quantity}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        storeSplits: d.storeSplits.map((row) =>
                                          row.id === sp.id ? { ...row, quantity: val } : row
                                        ),
                                      }));
                                    }}
                                    className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-right tabular-nums"
                                  />
                                  <span className="text-[11px] text-slate-500">{draft.unitName}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateDraft(draft.draftId, (d) => ({
                                        ...d,
                                        storeSplits: d.storeSplits.filter((row) => row.id !== sp.id),
                                      }))
                                    }
                                    className="p-1.5 text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}

                            {(() => {
                              const stockPart = Math.max(0, Number(draft.stockSplitQty) || 0);
                              const storesPart = draft.storeSplits.reduce(
                                (s, row) => s + Math.max(0, Number(row.quantity) || 0),
                                0
                              );
                              const allocatedSum = roundStockQty(stockPart + storesPart);
                              const diff = roundStockQty(qtyNum - allocatedSum);
                              return (
                                <div
                                  className={`px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between tabular-nums ${
                                    diff < -1e-6
                                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                                  }`}
                                >
                                  <span>
                                    Allocated: {allocatedSum} / {qtyNum} {draft.unitName}
                                  </span>
                                  <span>
                                    {diff < -1e-6
                                      ? `Over by ${Math.abs(diff)}`
                                      : diff > 0
                                      ? `${diff} unallocated (can allocate later)`
                                      : 'Fully allocated'}
                                  </span>
                                </div>
                              );
                            })()}
                          </div>
                        )}

                        {draft.destinationType === 'unallocated' && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 pt-1">
                            This product will stay unallocated until you assign destinations from Purchase Details.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={() =>
                setItemDrafts((prev) => [...prev, createEmptyItemDraft(products)])
              }
              className="w-full py-3 rounded-2xl border border-dashed border-emerald-400 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs font-extrabold text-[#0E6A33] dark:text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Another Product to This Purchase</span>
            </button>
          </div>

          {/* SECTION D: ADVANCED SETTINGS (BULK CSV IMPORT) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPurchaseAdvanced((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Advanced Settings
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Batch Product Upload (Bulk CSV Import)
                  </div>
                </div>
              </div>
              {showPurchaseAdvanced ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showPurchaseAdvanced && (
              <div className="px-4 pb-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div>
                  <h4 className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Batch Product Upload (Bulk CSV Import)</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Upload 100+ products via CSV template and add them directly to this purchase or save to Stock.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="px-3 py-2 rounded-xl bg-slate-200/80 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Template</span>
                  </button>
                  <label className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold cursor-pointer flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload File</span>
                    <input
                      type="file"
                      accept=".csv,.txt"
                      onChange={handleBatchCsvSelected}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* BOTTOM PURCHASE SUMMARY & REVIEW BUTTON */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              <div>
                <div className="text-slate-500 font-bold">Subtotal</div>
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {formatCurrency(draftSummary.subtotal, currency)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 font-bold">Tax</div>
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {formatCurrency(draftSummary.taxAmount, currency)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 font-bold">Amount Paid</div>
                <div className="text-sm font-extrabold text-[#0E6A33] dark:text-emerald-400">
                  {formatCurrency(draftSummary.paidVal, currency)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 font-bold">Purchase Total</div>
                <div className="text-base font-black text-slate-900 dark:text-white">
                  {formatCurrency(draftSummary.grandTotal, currency)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setView('list')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Review &amp; Save Purchase</span>
              </button>
            </div>
          </div>
        </form>

        {/* CSV PREVIEW MODAL */}
        {batchUploadModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    CSV Product Import Preview ({batchPreviewRows.length})
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Select rows to add directly into this purchase or save brand-new products to Stock.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBatchUploadModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-auto p-4 space-y-2">
                {batchPreviewRows.map((row) => (
                  <label
                    key={row.id}
                    className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer ${
                      row.status === 'invalid'
                        ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={row.status === 'invalid'}
                      checked={row.selected}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setBatchPreviewRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, selected: checked } : r))
                        );
                      }}
                      className="mt-1"
                    />
                    <div className="flex-1 min-w-0 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900 dark:text-white">{row.name || '(Unnamed)'}</span>
                        <span className="text-slate-500">
                          {row.quantity} {row.baseUnit} &bull; Cost (Each): {formatCurrency(row.costPrice, currency)} &bull; Sell (Each):{' '}
                          {formatCurrency(row.sellingPrice, currency)}
                        </span>
                      </div>
                      {row.errorReason && (
                        <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                          {row.errorReason}
                        </div>
                      )}
                    </div>
                  </label>
                ))}
              </div>
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBatchUploadModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCsvDirectlyToStock}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                >
                  Save New Only to Stock
                </button>
                <button
                  type="button"
                  onClick={handleAddCsvRowsToPurchase}
                  className="px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
                >
                  Add Selected to Purchase
                </button>
              </div>
            </div>
          </div>
        )}

        {/* FINAL REVIEW MODAL */}
        {showFinalReview && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Final Purchase Review
                  </h4>
                  <p className="text-xs text-slate-500">
                    Confirm products, prices, payment, and Stock/Store allocations before saving.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFinalReview(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                  <div>
                    <div className="text-slate-500">Supplier</div>
                    <div className="font-extrabold text-slate-900 dark:text-white">{supNamePreview}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Date &amp; Status</div>
                    <div className="font-extrabold text-slate-900 dark:text-white">
                      {purchaseDate} &bull; {purchaseStatus}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Payment</div>
                    <div className="font-extrabold text-slate-900 dark:text-white">
                      {paymentMethod} &bull; Paid {formatCurrency(draftSummary.paidVal, currency)}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {itemDrafts.map((it, idx) => {
                    const qty = Number(it.quantity) || 0;
                    const cost = Number(it.unitCost) || 0;
                    const tax = Number(it.taxPercent) || 0;
                    const total = roundCurrency(qty * cost * (tax > 0 ? 1 + tax / 100 : 1));
                    return (
                      <div
                        key={it.draftId}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-extrabold text-slate-900 dark:text-white">
                            {idx + 1}. {it.name} {it.mode === 'new' ? '(New Product)' : ''}
                          </div>
                          <div className="text-slate-500">
                            {qty} {it.unitName} &bull; Cost (Each): {formatCurrency(cost, currency)}
                            {it.sellingPrice ? ` • Sell (Each): ${formatCurrency(Number(it.sellingPrice), currency)}` : ''}
                            {tax > 0 ? ` • Tax ${tax}%` : ''}
                          </div>
                          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            Destination:{' '}
                            {purchaseStatus === 'Cancelled'
                              ? 'None (Cancelled)'
                              : it.destinationType === 'stock'
                              ? `Main Stock (${qty} ${it.unitName})`
                              : it.destinationType === 'store'
                              ? `${stores.find((s) => s.id === it.storeId)?.name || 'Store'} (${qty} ${it.unitName})`
                              : it.destinationType === 'split'
                              ? `Split: Stock (${it.stockSplitQty || 0}) + ${it.storeSplits.length} Store(s)`
                              : 'Allocate Later (Unallocated)'}
                          </div>
                        </div>
                        <div className="font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                          {formatCurrency(total, currency)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <div>
                    <span className="text-slate-600 dark:text-slate-300">Grand Total: </span>
                    <strong className="text-base font-black text-slate-900 dark:text-white">
                      {formatCurrency(draftSummary.grandTotal, currency)}
                    </strong>
                  </div>
                  <div className="flex items-center gap-3">
                    <span>
                      Paid:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-300">
                        {formatCurrency(draftSummary.paidVal, currency)}
                      </strong>
                    </span>
                    <span>
                      Balance:{' '}
                      <strong className={draftSummary.balanceDue > 0 ? 'text-rose-600' : ''}>
                        {formatCurrency(draftSummary.balanceDue, currency)}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFinalReview(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Back to Edit
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSavePurchase}
                  className="px-5 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm &amp; Save Purchase</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW 1: PURCHASES LIST, FOLDERS & FILTERS ====================

  const totalSpend = visiblePurchases.reduce((sum, p) => sum + Number(p.totalCost || 0), 0);
  const totalOutstanding = visiblePurchases.reduce(
    (sum, p) => sum + Number(p.balanceDue || 0),
    0
  );

  const renderPurchaseRow = (p: StockPurchase) => {
    const items = getNormalizedPurchaseItems(p);
    const st: PurchaseStatus = p.status || 'Completed';
    const totalUnalloc = items.reduce((s, it) => s + it.unallocatedQuantityInUnit, 0);
    const balance = Number(p.balanceDue || 0);
    const attachCount = p.attachments?.length || 0;
    const validFolderId = p.folderId && folderIdSet.has(p.folderId) ? p.folderId : '';

    return (
      <div
        key={p.id}
        onClick={() => {
          setSelectedPurchaseId(p.id);
          setView('details');
        }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 rounded-2xl p-4 flex items-start justify-between gap-3 cursor-pointer transition"
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono font-bold text-slate-500">
              {p.referenceNumber || p.id.slice(-8).toUpperCase()}
            </span>
            <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              {p.supplierName || 'Direct / Walk-in Purchase'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${STATUS_BADGE_MAP[st]}`}
            >
              {st}
            </span>
            {totalUnalloc > 0 && st !== 'Cancelled' && (
              <span className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold">
                {formatQtyNumber(totalUnalloc)} Unallocated
              </span>
            )}
            {attachCount > 0 && (
              <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold flex items-center gap-1">
                <Paperclip className="w-2.5 h-2.5" />
                <span>{attachCount}</span>
              </span>
            )}
          </div>

          <div className="text-xs text-slate-700 dark:text-slate-300 font-semibold truncate">
            {items.length === 1
              ? `${items[0].productName} (${items[0].quantityInUnit} ${items[0].unitName})`
              : `${items.length} products: ${items.map((it) => `${it.productName} × ${it.quantityInUnit}`).join(', ')}`}
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>{p.date}</span>
            {p.paymentMethod && <span>&bull; {p.paymentMethod}</span>}
            {balance > 0 && (
              <span className="text-rose-600 dark:text-rose-400 font-bold tabular-nums">
                &bull; Bal: {formatCurrency(balance, currency)}
              </span>
            )}
          </div>

          {adminPerms.edit && purchaseFolders.length > 0 && (
            <div
              className="pt-1 flex items-center gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              <Folder className="w-3 h-3 text-slate-400 shrink-0" />
              <select
                value={validFolderId}
                onChange={(e) => handleMovePurchaseFolder(p.id, e.target.value)}
                className="px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                title="Move purchase to folder"
              >
                <option value="">Uncategorized</option>
                {purchaseFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
          <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(p.totalCost, currency)}
          </div>
          <span className="text-[11px] font-extrabold text-[#0E6A33] dark:text-emerald-400 flex items-center gap-1">
            <span>Details</span>
            <ExternalLink className="w-3 h-3" />
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Header Bar with + Create Folder & New Purchase Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activeFolder && (
            <button
              type="button"
              onClick={() => setActiveFolderId(null)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Back to all folders"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
              {activeFolder ? (
                <>
                  <FolderOpen className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{activeFolder.name}</span>
                </>
              ) : (
                <span>Purchases Overview</span>
              )}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeFolder && adminPerms.edit && (
            <button
              type="button"
              onClick={() => {
                setEditingFolder(activeFolder);
                setEditingFolderName(activeFolder.name);
              }}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Rename</span>
            </button>
          )}
          {activeFolder && adminPerms.delete && (
            <button
              type="button"
              onClick={() => setDeletingFolder(activeFolder)}
              className="px-3 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
          {!activeFolder && adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                setNewFolderName('');
                setShowCreateFolderModal(true);
              }}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
            >
              <FolderPlus className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
              <span>+ Create Folder</span>
            </button>
          )}
          {adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                resetCreateForm();
                setView('create');
              }}
              className="px-4 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              <span>New Purchase</span>
            </button>
          )}
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Purchases</div>
          <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
            {visiblePurchases.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Spend</div>
          <div className="text-lg font-black text-[#0E6A33] dark:text-emerald-400 mt-0.5 tabular-nums">
            {formatCurrency(totalSpend, currency)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Balance Due</div>
          <div
            className={`text-lg font-black mt-0.5 tabular-nums ${
              totalOutstanding > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
            }`}
          >
            {formatCurrency(totalOutstanding, currency)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500 uppercase">
            {activeFolder ? 'In Folder' : 'Folders'}
          </div>
          <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
            {activeFolder ? folderStatsMap.get(activeFolder.id)?.count || 0 : purchaseFolders.length}
          </div>
        </div>
      </div>

      {/* Purchase Folders Grid (Root view) */}
      {!activeFolder && (purchaseFolders.length > 0) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Folder className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
              <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                Purchase Folders ({purchaseFolders.length})
              </h4>
            </div>
            <div className="relative flex items-center sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={folderSearchQuery}
                onChange={(e) => setFolderSearchQuery(e.target.value)}
                placeholder="Search folders..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {filteredFolders.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
              No folders match &ldquo;{folderSearchQuery}&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredFolders.map((folder) => {
                const stats = folderStatsMap.get(folder.id) || { count: 0, totalValue: 0 };
                return (
                  <div
                    key={folder.id}
                    onClick={() => setActiveFolderId(folder.id)}
                    className="group p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 hover:border-[#0E6A33] dark:hover:border-emerald-600 transition cursor-pointer flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#0E6A33]/10 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <Folder className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {folder.name}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {stats.count} {stats.count === 1 ? 'purchase' : 'purchases'}
                          </div>
                        </div>
                      </div>
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {adminPerms.edit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFolder(folder);
                              setEditingFolderName(folder.name);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                            title="Rename folder"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {adminPerms.delete && (
                          <button
                            type="button"
                            onClick={() => setDeletingFolder(folder)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            title="Delete folder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                      <span className="text-[10.5px] font-bold uppercase text-slate-500">
                        Total Value
                      </span>
                      <span className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                        {formatCurrency(stats.totalValue, currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Filters Bar (Search + Status Filter + Date/Month/Range Filter) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products, supplier, reference # or batch..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={dateFilterMode}
              onChange={(e) =>
                setDateFilterMode(e.target.value as 'all' | 'date' | 'month' | 'range')
              }
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              <option value="all">All Dates</option>
              <option value="date">Specific Date</option>
              <option value="month">By Month</option>
              <option value="range">Date Range</option>
            </select>

            {dateFilterMode === 'date' && (
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              />
            )}
            {dateFilterMode === 'month' && (
              <input
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              />
            )}
            {dateFilterMode === 'range' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={filterStartDate}
                  onChange={(e) => setFilterStartDate(e.target.value)}
                  className="px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  value={filterEndDate}
                  onChange={(e) => setFilterEndDate(e.target.value)}
                  className="px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>
            )}
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', ...PURCHASE_STATUSES] as const).map((st) => {
            const active = statusFilter === st;
            const label = st === 'all' ? 'All Status' : st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  active
                    ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                {label} ({statusCounts[st] || 0})
              </button>
            );
          })}
        </div>
      </div>

      {/* Folder View Purchases OR Uncategorized Purchases Section */}
      {activeFolder ? (
        visiblePurchases.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center space-y-2">
            <FolderOpen className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
              No purchases in &ldquo;{activeFolder.name}&rdquo;
            </div>
            <p className="text-xs text-slate-500">
              Record a new purchase in this folder or move existing purchases here using their folder selector.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visiblePurchases.map(renderPurchaseRow)}
          </div>
        )
      ) : (
        <div className="space-y-2.5">
          {purchaseFolders.length > 0 && (
            <div className="flex items-center justify-between pt-1">
              <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Uncategorized Purchases ({uncategorizedPurchases.length})
              </h4>
            </div>
          )}

          {uncategorizedPurchases.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center space-y-2">
              <Package className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {purchaseFolders.length > 0 && purchases.length > 0
                  ? 'All matching purchases are organized into folders'
                  : 'No matching purchases found'}
              </div>
              <p className="text-xs text-slate-500">
                {purchases.length === 0
                  ? 'Record multi-product stock purchases, attach supplier invoices, and organize them into folders.'
                  : 'Open a folder above to view assigned purchases, or adjust your filters.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {uncategorizedPurchases.map(renderPurchaseRow)}
            </div>
          )}
        </div>
      )}

      {/* Create Folder Modal */}
      {showCreateFolderModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePurchaseFolder}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
                <span>Create Purchase Folder</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateFolderModal(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Folder Name *
              </label>
              <input
                type="text"
                autoFocus
                required
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. December Purchases, Kitchen Supplies"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateFolderModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Folder Modal */}
      {editingFolder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRenamePurchaseFolder}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Rename Folder
              </h3>
              <button
                type="button"
                onClick={() => setEditingFolder(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                New Folder Name *
              </label>
              <input
                type="text"
                autoFocus
                required
                value={editingFolderName}
                onChange={(e) => setEditingFolderName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingFolder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Folder Confirmation Modal (preserves all purchase records) */}
      {deletingFolder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Delete &ldquo;{deletingFolder.name}&rdquo;?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Deleting this folder will <strong>not</strong> delete any purchase records. Any purchases inside it will be moved safely to <strong>Uncategorized Purchases</strong>.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingFolder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePurchaseFolder}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Delete Folder
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
