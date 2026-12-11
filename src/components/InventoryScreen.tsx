import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { saveJsPdf, saveFile, ensureStoragePermission } from '../services/fileSaver';
import { t } from '../utils/i18n';
import {
  Printer,
  PlusCircle,
  Tag,
  LayoutGrid,
  ClipboardList,
  Camera,
  Search,
  ArrowUpDown,
  Calendar,
  Download,
  Trash2,
  Edit3,
  TrendingUp,
  Package,
  Plus,
  Minus,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Receipt as ReceiptIcon,
  X,
  Info,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Cloud,
  User,
  ArrowLeft,
  Loader2,
  Hash,
  Users,
  Phone,
  MessageCircle,
  Send,
  Check,
  Share2,
  Clock,
  PieChart,
  BarChart3,
  ShoppingCart,
  CheckSquare,
  ListTodo,
  FolderPlus,
  Scan,
  MapPin,
  Mail,
  PhoneCall,
  UserCheck,
  Briefcase,
  Store,
  DollarSign,
  CalendarDays,
  CalendarCheck,
  IdCard,
  Upload,
  Image as ImageIcon,
  ArrowUpRight,
  Boxes,
  Eye,
  EyeOff,
  RotateCcw,
  List,
  Layers,
  Wallet,
  ChevronLeft,
  BarChart2,
  History,
  Truck,
  ArrowRightLeft,
  SlidersHorizontal,
  Lock,
  ShieldCheck,
  KeyRound,
  Crown,
} from 'lucide-react';
import {
  BusinessProfile,
  InventoryProduct,
  InventorySale,
  InventoryExpense,
  InventoryDebt,
  InventoryTab,
  ShoppingListItem,
  ShoppingCategory,
  ProductCategory,
  Customer,
  BusinessAgent,
  BusinessWorker,
  StaffSaleRecord,
  StaffLossRecord,
  StaffSalaryPaymentRecord,
  AgentLedgerRecord,
  ProductUnitConfig,
  Supplier,
  StockPurchase,
  StockMovement,
  StockDisplayMode,
  AppSettings,
  SectorRecord,
  AdditionalFeeItem,
  Receipt,
  StaffGuestPermissions,
  StaffOrderPermissions,
  StaffQrPermissions,
  ThermalPrinterDevice,
  WorkerAllowedPages,
  WorkerPageKey,
  GuestVisit,
  HotelFacility,
  FacilityUsageRecord,
} from '../types';
import { GUEST_PERMISSION_OPTIONS, DEFAULT_STAFF_GUEST_PERMISSIONS } from '../utils/guestHelpers';
import {
  DEFAULT_STAFF_ORDER_PERMISSIONS,
  DEFAULT_WORKER_ALLOWED_PAGES,
  DEFAULT_WORKER_QR_PERMISSIONS,
  FULL_OWNER_ALLOWED_PAGES,
  FULL_OWNER_ORDER_PERMISSIONS,
  FULL_QR_ACCESS_PERMISSIONS,
  GENERAL_PERMISSION_GROUPS,
  GENERAL_WORKER_ROLE_PRESETS,
  ORDER_PERMISSION_OPTIONS,
  QR_PERMISSION_OPTIONS,
  WORKER_ROLE_PRESETS,
  getDefaultWorkerAllowedPages,
  getGeneralRolePreset,
  getRolePresetPermissions,
  getWorkerPageOptionsForBusiness,
  countEnabledWorkerPages,
  getFirstAllowedWorkerTarget,
  resolveWorkerAllowedPages,
  resolveWorkerQrPermissions,
} from '../utils/orderHelpers';
import { StorageService } from '../services/storage';
import { syncHotelOrdersToGuests } from '../utils/hotelGuestSync';
import { CloudflareService } from '../services/cloudflareService';
import { GoogleDriveService } from '../services/googleDriveService';
import { AdMobService, ADMOB_UNITS } from '../services/admobService';
import { AdMobNativeAd } from './AdMobNativeAd';
import { compressImageFile } from '../utils/imageCompressor';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { StaffManageModal } from './StaffManageModal';
import { AgentManageModal } from './AgentManageModal';
import { GuestManagementSection } from './GuestManagementSection';
import { OrdersManagementSection } from './OrdersManagementSection';
import { FacilitiesManagementSection } from './FacilitiesManagementSection';
import { computeFacilityAnalytics } from '../services/facilityService';
import { PhoneInputField } from './PhoneInputField';
import { jsPDF } from 'jspdf';
import { BluetoothPrinterService } from '../services/bluetoothPrinterService';
import { ThermalPrinterSetupModal } from './BluetoothPrinterSettings';
import { PdfGenerator } from '../services/pdfGenerator';
import { SetDefaultPageButton } from './SetDefaultPageButton';
import { CategoryPhotoIcon, CategoryPhotoKind } from './CategoryPhotoIcon';
import { getBusinessTypeConfig } from '../utils/businessTypeConfig';
import { SchoolTermBar, useSchoolTerms, isDateInSchoolTerm } from './SchoolTermBar';
import { SchoolClassesSection } from './SchoolClassesSection';
import { YearFilterBar, YearFilterButton, getYearFilterOptions, matchesYearFilter } from './YearFilterButton';
import {
  MULTI_UNIT_PRESETS,
  findProductAndUnitByBarcode,
  formatBaseStock,
  formatInventoryStockLabel,
  formatQtyNumber,
  formatStockBreakdown,
  getCostPerBaseUnit,
  getDefaultSellingUnit,
  getProductBaseUnit,
  getProductStockValuation,
  getSellableUnits,
  getUnitCost,
  getUnitSellingPrice,
  isMultiUnitProduct,
  normalizeProductUnits,
  roundCurrency,
  roundStockQty,
  toBaseUnits,
  validateUnitConfigs,
} from '../utils/unitConversion';
import { useUsbBarcodeScanner } from '../hooks/useUsbBarcodeScanner';
import {
  computeStaffAccruedSalary,
  computeWorkerPayrollSummary,
  getLocalTodayIsoDate,
  getResponsiveMoneySizeClass,
  StaffPayrollSummary,
} from '../utils/staffPayroll';

interface InventoryScreenProps {
  business: BusinessProfile;
  initialTab?: InventoryTab;
  initialCategory?: 'products' | 'money' | 'people' | null;
  initialShowAddInline?: boolean;
  entryOrigin?: 'home' | 'inventory';
  resetTick?: number;
  onNavigateHome: () => void;
  onCategoryChange?: (category: 'products' | 'money' | 'people' | null) => void;
  onCreateReceiptWithItem?: (item: { name: string; unitPrice: number; quantity: number }) => void;
  onCreateInvoiceWithItem?: (item: { name: string; unitPrice: number; quantity: number }) => void;
  onNavigateUpgrade?: () => void;
}

const COMMON_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL'];

export const InventoryScreen: React.FC<InventoryScreenProps> = ({
  business,
  initialTab = 'stock',
  initialCategory,
  initialShowAddInline = false,
  entryOrigin = 'inventory',
  resetTick = 0,
  onNavigateHome,
  onCategoryChange,
  onCreateReceiptWithItem,
  onCreateInvoiceWithItem,
  onNavigateUpgrade,
}) => {
  const [activeTab, setActiveTab] = useState<InventoryTab>(initialTab);
  const [entitlements, setEntitlements] = useState(() => StorageService.getEntitlements());
  const [activeBusiness, setActiveBusiness] = useState<BusinessProfile>(business);
  useEffect(() => {
    setActiveBusiness(business);
  }, [business]);
  const currency = activeBusiness.currency || business.currency || 'UGX';

  const resolveCategoryFromTab = (
    tab: InventoryTab,
    explicitCat?: 'products' | 'money' | 'people' | null
  ): 'products' | 'money' | 'people' | null => {
    if (explicitCat !== undefined) return explicitCat;
    if (tab === 'expense' || tab === 'debts' || tab === 'report') return 'money';
    if (tab === 'customers' || tab === 'agents' || tab === 'workers' || tab === 'classes') return 'people';
    if (tab === 'stock' || tab === 'sales' || tab === 'orders' || tab === 'services' || tab === 'shoppingList') return 'products';
    return null;
  };

  const [currentCategory, setCurrentCategory] = useState<'products' | 'money' | 'people' | null>(() =>
    resolveCategoryFromTab(initialTab, initialCategory)
  );
  const [localEntryOrigin, setLocalEntryOrigin] = useState<'home' | 'inventory'>(entryOrigin);
  const [, setResetTick] = useState(0);

  useEffect(() => {
    onCategoryChange?.(currentCategory);
  }, [currentCategory, onCategoryChange]);

  const typeConfig = getBusinessTypeConfig(business?.businessType);
  const isSchoolMode = business?.businessType === 'school';
  const isTransportMode = business?.businessType === 'transport-logistics';
  const isServicesMode = business?.businessType === 'services';
  const isHotelMode = business?.businessType === 'hotels-restaurant';
  const { terms: schoolTerms, activeTerm: activeSchoolTerm, setActiveTerm: setActiveSchoolTerm } = useSchoolTerms();
  const actorCtx = StorageService.getActiveActorContext();
  const isWorkerMode = !actorCtx.isOwner;
  const isTabAllowedForActor = (tab: InventoryTab): boolean => {
    if (!isWorkerMode) return true;
    if (actorCtx.worker && actorCtx.worker.isActive === false) return false;
    const mapTabToPage: Partial<Record<InventoryTab, WorkerPageKey>> = {
      orders: 'orders',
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
    const pageKey = mapTabToPage[tab];
    if (!pageKey) return false;
    return Boolean(actorCtx.allowedPages?.[pageKey]);
  };

  useEffect(() => {
    const requestedSafe = (isSchoolMode || isServicesMode || isHotelMode) && initialTab === 'agents' ? 'workers' : initialTab;
    const allowedFallback = getFirstAllowedWorkerTarget(actorCtx.allowedPages, business?.businessType);
    const fallbackTab: InventoryTab = allowedFallback.tab || (isHotelMode ? 'orders' : 'sales');
    const fallbackCategory: 'products' | 'money' | 'people' | null = allowedFallback.category || 'products';
    const safeTab = isWorkerMode && !isTabAllowedForActor(requestedSafe) ? fallbackTab : requestedSafe;
    setActiveTab(safeTab);
    setCurrentCategory(
      resolveCategoryFromTab(
        safeTab,
        isWorkerMode && !isTabAllowedForActor(requestedSafe) ? fallbackCategory : initialCategory
      )
    );
    setLocalEntryOrigin(entryOrigin);
  }, [initialTab, initialCategory, entryOrigin, resetTick, isSchoolMode, isServicesMode, isHotelMode, isWorkerMode]);

  const getSectionMeta = (
    tab: InventoryTab
  ): { title: string; subtitle: string; photoKind: CategoryPhotoKind } => {
    const lang = business?.language;
    const invLabels = typeConfig.inventoryLabels;
    const hasCustomType = Boolean(business?.businessType);
    switch (tab) {
      case 'stock':
        return {
          title: hasCustomType ? invLabels.stockTitle : (t('stock', lang) || invLabels.stockTitle),
          subtitle: invLabels.stockSub,
          photoKind: 'stock',
        };
      case 'sales':
        return {
          title: hasCustomType ? invLabels.salesTitle : (t('sales_record', lang) || invLabels.salesTitle),
          subtitle: invLabels.salesSub,
          photoKind: 'sales',
        };
      case 'orders':
        return {
          title: 'Orders',
          subtitle: 'Kitchen, bar, table & room service orders',
          photoKind: 'orders',
        };
      case 'services':
        return {
          title: 'Facilities & Services',
          subtitle: 'Pool, sauna, gym, spa, conference & guest usage',
          photoKind: 'hotel-services',
        };
      case 'shoppingList':
        return {
          title: hasCustomType ? invLabels.shoppingTitle : 'List',
          subtitle: invLabels.shoppingSub,
          photoKind: 'shopping-list',
        };
      case 'expense':
        return {
          title: hasCustomType ? invLabels.expensesTitle : (t('expenses', lang) || invLabels.expensesTitle),
          subtitle: invLabels.expensesSub,
          photoKind: 'expenses',
        };
      case 'debts':
        return {
          title: hasCustomType ? invLabels.debtsTitle : (t('debtors', lang) || invLabels.debtsTitle),
          subtitle: invLabels.debtsSub,
          photoKind: isSchoolMode ? 'fees' : 'debts',
        };
      case 'report':
        return {
          title: t('reports', lang) || 'Report',
          subtitle: 'Sales, profit & business summaries',
          photoKind: 'report',
        };
      case 'customers':
        return {
          title: hasCustomType ? invLabels.clientsTitle : (t('clients', lang) || invLabels.clientsTitle),
          subtitle: invLabels.clientsSub,
          photoKind: 'clients',
        };
      case 'agents':
        return {
          title: t('agents', lang) || 'Agent',
          subtitle: 'Sales agents & item ledgers',
          photoKind: 'agent',
        };
      case 'workers':
        return {
          title: hasCustomType ? invLabels.staffTitle : (t('staff', lang) || invLabels.staffTitle),
          subtitle: invLabels.staffSub,
          photoKind: 'staff',
        };
      default:
        return {
          title: t('inventory', lang) || 'Inventory',
          subtitle: 'Products, money and people',
          photoKind: 'inventory',
        };
    }
  };
  const openedSectionMeta = getSectionMeta(activeTab);

  // Data states
  const [products, setProducts] = useState<InventoryProduct[]>(() => StorageService.getInventoryProducts());
  const [sales, setSales] = useState<InventorySale[]>(() => StorageService.getInventorySales());
  const [staffSales, setStaffSales] = useState<StaffSaleRecord[]>(() => StorageService.getStaffSales());
  const [staffLosses, setStaffLosses] = useState<StaffLossRecord[]>(() => StorageService.getStaffLosses());
  const [staffSalaryPayments, setStaffSalaryPayments] = useState<StaffSalaryPaymentRecord[]>(() =>
    StorageService.getStaffSalaryPayments()
  );
  const [agentLedger, setAgentLedger] = useState<AgentLedgerRecord[]>(() => StorageService.getAgentLedger());
  const [expenses, setExpenses] = useState<InventoryExpense[]>(() => StorageService.getInventoryExpenses());
  const [debts, setDebts] = useState<InventoryDebt[]>(() => StorageService.getInventoryDebts());
  const [stats, setStats] = useState(() => StorageService.getInventoryStats());
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => StorageService.getSuppliers());
  const [stockPurchases, setStockPurchases] = useState<StockPurchase[]>(() => StorageService.getStockPurchases());
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() => StorageService.getStockMovements());
  const [appSettings, setAppSettings] = useState<AppSettings>(() => StorageService.getSettings());
  const [schoolStudentRecords, setSchoolStudentRecords] = useState<SectorRecord[]>(() =>
    StorageService.getSectorRecords('school').filter((r) => r.sectionKey === 'students')
  );
  const [guestVisits, setGuestVisits] = useState<GuestVisit[]>(() => StorageService.getGuestVisits());
  const [hotelFacilities, setHotelFacilities] = useState<HotelFacility[]>(() => StorageService.getHotelFacilities());
  const [facilityUsages, setFacilityUsages] = useState<FacilityUsageRecord[]>(() => StorageService.getFacilityUsages());

  const stockDisplayMode: StockDisplayMode = appSettings.stockDisplayMode || 'both';
  const allowNegativeInventory = Boolean(appSettings.allowNegativeInventory);

  const handleChangeStockDisplayMode = (mode: StockDisplayMode) => {
    const next = { ...StorageService.getSettings(), stockDisplayMode: mode };
    StorageService.saveSettings(next);
    setAppSettings(next);
  };

  const handleToggleNegativeInventory = () => {
    const next = { ...StorageService.getSettings(), allowNegativeInventory: !allowNegativeInventory };
    StorageService.saveSettings(next);
    setAppSettings(next);
    showToast(next.allowNegativeInventory ? 'Negative stock sales enabled' : 'Negative stock protection enabled');
  };

  useEffect(() => {
    const handleSync = () => {
      setProducts(StorageService.getInventoryProducts());
      setSales(StorageService.getInventorySales());
      setStaffSales(StorageService.getStaffSales());
      setStaffLosses(StorageService.getStaffLosses());
      setStaffSalaryPayments(StorageService.getStaffSalaryPayments());
      setAgentLedger(StorageService.getAgentLedger());
      setExpenses(StorageService.getInventoryExpenses());
      setDebts(StorageService.getInventoryDebts());
      setStats(StorageService.getInventoryStats());
      setSuppliers(StorageService.getSuppliers());
      setStockPurchases(StorageService.getStockPurchases());
      setStockMovements(StorageService.getStockMovements());
      setAppSettings(StorageService.getSettings());
      setSchoolStudentRecords(
        StorageService.getSectorRecords('school').filter((r) => r.sectionKey === 'students')
      );
      syncHotelOrdersToGuests(StorageService.getOrders());
      setGuestVisits(StorageService.getGuestVisits());
      setHotelFacilities(StorageService.getHotelFacilities());
      setFacilityUsages(StorageService.getFacilityUsages());
      setCustomers(StorageService.getCustomers());
      setAgents(StorageService.getAgents());
      setWorkers(StorageService.getWorkers());
      setShoppingList(StorageService.getShoppingListItems());
      setShoppingCategories(StorageService.getShoppingCategories());
      setProductCategories(StorageService.getProductCategories());
      setStockViewMode(StorageService.getStockViewMode());
      setEntitlements(StorageService.getEntitlements());
      setBrokenImageKeys({});
    };
    const handleSubSync = () => setEntitlements(StorageService.getEntitlements());
    window.addEventListener('brivu_auth_changed', handleSync);
    window.addEventListener('brivu_subscription_changed', handleSubSync);
    window.addEventListener('storage_updated', handleSync);
    window.addEventListener('brivu_data_restored', handleSync);
    window.addEventListener('brivu_data_refreshed', handleSync);
    window.addEventListener('brivu_inventory_changed', handleSync);
    window.addEventListener('brivu_staff_changed', handleSync);
    window.addEventListener('brivu_facilities_changed', handleSync);
    window.addEventListener('brivu_guests_changed', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('brivu_auth_changed', handleSync);
      window.removeEventListener('brivu_subscription_changed', handleSubSync);
      window.removeEventListener('storage_updated', handleSync);
      window.removeEventListener('brivu_data_restored', handleSync);
      window.removeEventListener('brivu_data_refreshed', handleSync);
      window.removeEventListener('brivu_inventory_changed', handleSync);
      window.removeEventListener('brivu_staff_changed', handleSync);
      window.removeEventListener('brivu_facilities_changed', handleSync);
      window.removeEventListener('brivu_guests_changed', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Shopping List States
  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>(() => StorageService.getShoppingListItems());
  const [shoppingCategories, setShoppingCategories] = useState<ShoppingCategory[]>(() => StorageService.getShoppingCategories());
  const [shoppingItemName, setShoppingItemName] = useState<string>('');
  const [shoppingItemQty, setShoppingItemQty] = useState<string>('');
  const [shoppingItemSize, setShoppingItemSize] = useState<string>('');
  const [shoppingItemEstPrice, setShoppingItemEstPrice] = useState<string>('');
  const [shoppingItemColor, setShoppingItemColor] = useState<string>('');
  const [shoppingItemNotes, setShoppingItemNotes] = useState<string>('');
  const [shoppingItemCategoryId, setShoppingItemCategoryId] = useState<string>('');
  const [shoppingSearchQuery, setShoppingSearchQuery] = useState<string>('');
  const [shoppingFilter, setShoppingFilter] = useState<'all' | 'unchecked' | 'checked' | 'hidden'>('all');
  const [shoppingCategoryFilter, setShoppingCategoryFilter] = useState<string>('all');
  const [shoppingYearFilter, setShoppingYearFilter] = useState<string>(() => localStorage.getItem('brivu_global_year') || 'all');
  const [editingShoppingId, setEditingShoppingId] = useState<string | null>(null);
  const [showShoppingForm, setShowShoppingForm] = useState<boolean>(false);
  const [showCategoryForm, setShowCategoryForm] = useState<boolean>(false);
  const [showNewCategoryInline, setShowNewCategoryInline] = useState<boolean>(false);
  const [newCategoryName, setNewCategoryName] = useState<string>('');
  const [newCategoryColor, setNewCategoryColor] = useState<string>('#64748b');

  const handleGlobalYearChange = (yr: string) => {
    localStorage.setItem('brivu_global_year', yr);
    window.dispatchEvent(new CustomEvent('brivu_global_year_changed', { detail: { year: yr } }));
    setStockYearFilter(yr);
    setShoppingYearFilter(yr);
    setCustomerYearFilter(yr);
    setAgentYearFilter(yr);
    setWorkerYearFilter(yr);
    const targetYr = yr !== 'all' ? yr : String(new Date().getFullYear());
    setSaleSelectedYear(targetYr);
    setExpenseSelectedYear(targetYr);
    setDebtSelectedYear(targetYr);
    setReportSelectedYear(targetYr);
    if (yr !== 'all') {
      setSaleDateFilter('custom-year');
      setExpenseFilter('custom-year');
      setDebtTimeFilter('custom-year');
      setReportTimeFilter('custom-year');
    } else {
      setSaleDateFilter('all');
      setExpenseFilter('all');
      setDebtTimeFilter('all');
      setReportTimeFilter('all');
    }
  };

  useEffect(() => {
    const handleGlobalYear = (e: any) => {
      const yr = e?.detail?.year || localStorage.getItem('brivu_global_year') || 'all';
      setStockYearFilter(yr);
      setShoppingYearFilter(yr);
      setCustomerYearFilter(yr);
      setAgentYearFilter(yr);
      setWorkerYearFilter(yr);
      const targetYr = yr !== 'all' ? yr : String(new Date().getFullYear());
      setSaleSelectedYear(targetYr);
      setExpenseSelectedYear(targetYr);
      setDebtSelectedYear(targetYr);
      setReportSelectedYear(targetYr);
      if (yr !== 'all') {
        setSaleDateFilter('custom-year');
        setExpenseFilter('custom-year');
        setDebtTimeFilter('custom-year');
        setReportTimeFilter('custom-year');
      } else {
        setSaleDateFilter('all');
        setExpenseFilter('all');
        setDebtTimeFilter('all');
        setReportTimeFilter('all');
      }
    };
    window.addEventListener('brivu_global_year_changed', handleGlobalYear);
    return () => window.removeEventListener('brivu_global_year_changed', handleGlobalYear);
  }, []);

  // Product Category States
  const [productCategories, setProductCategories] = useState<ProductCategory[]>(() => StorageService.getProductCategories());
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('all');
  const [stockYearFilter, setStockYearFilter] = useState<string>(() => localStorage.getItem('brivu_global_year') || 'all');
  const [showProductCategoryForm, setShowProductCategoryForm] = useState<boolean>(false);
  const [newProductCategoryName, setNewProductCategoryName] = useState<string>('');
  const [newProductCategoryColor, setNewProductCategoryColor] = useState<string>('#64748b');
  const [showAddProductInline, setShowAddProductInline] = useState<boolean>(initialShowAddInline);
  const [isAddProductBarcodeScannerOpen, setIsAddProductBarcodeScannerOpen] = useState<boolean>(false);
  const [isSaleBarcodeScannerOpen, setIsSaleBarcodeScannerOpen] = useState<boolean>(false);
  const [isDebtBarcodeScannerOpen, setIsDebtBarcodeScannerOpen] = useState<boolean>(false);

  // Edit Sale States
  const [editingSale, setEditingSale] = useState<InventorySale | null>(null);
  const [editSaleQuantity, setEditSaleQuantity] = useState<number>(1);
  const [editSalePrice, setEditSalePrice] = useState<number>(0);
  const [editSaleCustomer, setEditSaleCustomer] = useState<string>('');
  const [editSaleUnitId, setEditSaleUnitId] = useState<string>('');
  const [editSaleServedByWorkerId, setEditSaleServedByWorkerId] = useState<string>('');

  const convertSaleToReceipt = (sale: InventorySale): Receipt => {
    const currency = business?.currency || 'UGX';
    const receiptNumber = sale.itemId ? (sale.itemId.startsWith('#') ? sale.itemId : `#${sale.itemId}`) : `#${sale.id.slice(-5)}`;
    return {
      id: sale.id,
      documentType: 'receipt',
      receiptNumber,
      createdAt: sale.createdAt || `${sale.date}T00:00:00.000Z`,
      customerName: sale.customerName || undefined,
      items: [
        {
          id: `item-${sale.id}`,
          name: sale.productName,
          quantity: sale.quantity,
          unitPrice: sale.sellingPrice,
          subtotal: sale.totalPrice,
          unitName: sale.unitName,
          conversionToBase: sale.conversionToBase,
          baseUnitsDeducted: sale.baseUnitsDeducted,
        },
      ],
      total: sale.totalPrice,
      subtotal: sale.totalPrice,
      amountPaid: sale.totalPrice,
      balance: 0,
      paymentStatus: 'paid',
      paymentMethod: 'Cash',
      discount: 0,
      discountType: 'fixed',
      discountAmount: 0,
      template: 'modern',
      servedByName: sale.servedByName || undefined,
      servedByWorkerId: sale.servedByWorkerId || undefined,
      businessSnapshot: {
        name: business?.name || 'Brivu Business',
        phone: business?.phone || '',
        email: business?.email || '',
        address: business?.address || '',
        currency,
      },
    };
  };

  const [salePrinterModal, setSalePrinterModal] = useState<{
    open: boolean;
    error?: string;
    pendingSale?: InventorySale;
  }>({ open: false });

  const handlePrintSaleRecord = async (sale: InventorySale, overridePrinter?: ThermalPrinterDevice) => {
    const receipt = convertSaleToReceipt(sale);
    const rawPrinter = overridePrinter || StorageService.getSavedThermalPrinter();
    const savedPrinter =
      rawPrinter && rawPrinter.id && rawPrinter.id !== 'system-default' ? rawPrinter : undefined;

    if (!savedPrinter) {
      setSalePrinterModal({
        open: true,
        error: 'No thermal printer connected. Connect a Bluetooth, USB, Wi-Fi, or LAN printer to print.',
        pendingSale: sale,
      });
      return;
    }

    showToast(`Sending to ${savedPrinter.name}...`);
    try {
      const res = await BluetoothPrinterService.printReceipt(savedPrinter, receipt);
      if (res.success) {
        showToast(res.message || `Printed successfully to ${savedPrinter.name}!`);
        return;
      }
      setSalePrinterModal({
        open: true,
        error: res.message || `Failed to print to ${savedPrinter.name}.`,
        pendingSale: sale,
      });
    } catch (err: any) {
      setSalePrinterModal({
        open: true,
        error: err?.message || `Failed to print to ${savedPrinter.name}.`,
        pendingSale: sale,
      });
    }
  };

  const handleDownloadSaleRecord = async (sale: InventorySale) => {
    const receipt = convertSaleToReceipt(sale);
    try {
      const res = await PdfGenerator.downloadPdf(receipt);
      showToast(res.message);
    } catch (err: any) {
      showToast(err?.message || 'Error generating PDF download');
    }
  };

  const handleShareSaleRecord = async (sale: InventorySale) => {
    const receipt = convertSaleToReceipt(sale);
    try {
      const res = await PdfGenerator.shareReceiptPdf(receipt);
      if (!res.shared) {
        showToast(res.message || 'Share dismissed');
      }
    } catch (err: any) {
      showToast(err?.message || 'Error sharing sale receipt');
    }
  };

  const handleStartEditSale = (sale: InventorySale) => {
    setEditingSale(sale);
    setEditSaleQuantity(sale.quantity);
    setEditSalePrice(sale.sellingPrice);
    setEditSaleCustomer(sale.customerName || '');
    setEditSaleUnitId(sale.unitId || '');
    setEditSaleServedByWorkerId(sale.servedByWorkerId || '');
  };

  const handleSaveEditSale = () => {
    if (!editingSale) return;
    const validQty = roundStockQty(editSaleQuantity);
    if (!Number.isFinite(validQty) || validQty <= 0) {
      showToast('Quantity must be greater than 0');
      return;
    }

    const linkedProd = editingSale.productId
      ? products.find((p) => p.id === editingSale.productId)
      : undefined;
    let unitUpdate: Partial<InventorySale> = {};
    if (linkedProd) {
      const units = getSellableUnits(linkedProd);
      const chosen = units.find((u) => u.id === editSaleUnitId) || units.find((u) => u.unitName === editingSale.unitName) || getDefaultSellingUnit(linkedProd);
      if (chosen) {
        const costPerBase = getCostPerBaseUnit(linkedProd);
        unitUpdate = {
          unitId: chosen.id,
          unitName: chosen.unitName,
          conversionToBase: chosen.conversionToBase,
          baseUnitsDeducted: toBaseUnits(validQty, chosen.conversionToBase),
          costPerBaseUnit: costPerBase,
        };
      }
    }

    const assignedWorker = editSaleServedByWorkerId
      ? workers.find((w) => w.id === editSaleServedByWorkerId)
      : undefined;

    const ok = StorageService.updateInventorySale(editingSale.id, {
      quantity: validQty,
      sellingPrice: editSalePrice,
      customerName: editSaleCustomer,
      servedByWorkerId: editSaleServedByWorkerId,
      servedByName: assignedWorker ? assignedWorker.name : '',
      ...unitUpdate,
    });
    if (!ok) {
      showToast('Insufficient stock for the updated quantity/unit!');
      return;
    }
    refreshData();
    setEditingSale(null);
    showToast(
      isTransportMode
        ? 'Trip income updated successfully'
        : isServicesMode
        ? 'Service income updated successfully'
        : 'Sale updated successfully'
    );
  };

  // Logged-in account state (for showing header Cloud Sync button)
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() =>
    Boolean(StorageService.getAuthUser()?.email)
  );
  useEffect(() => {
    const syncAuth = (e: any) => {
      if (e && 'detail' in e) {
        setIsLoggedIn(Boolean(e.detail?.email));
      } else {
        setIsLoggedIn(Boolean(StorageService.getAuthUser()?.email));
      }
    };
    window.addEventListener('brivu_auth_changed', syncAuth);
    return () => window.removeEventListener('brivu_auth_changed', syncAuth);
  }, []);

  // Toast / notification feedback (auto-dismisses after 3 seconds)
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const [confirmModalState, setConfirmModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmModalState({
      isOpen: true,
      title,
      message,
      onConfirm,
    });
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  // Compulsory Google Drive gate for Stock, Client, Agent & Staff photo uploads
  const [isDriveConnected, setIsDriveConnected] = useState<boolean>(() => GoogleDriveService.isConnected());
  const [isConnectingDrive, setIsConnectingDrive] = useState<boolean>(false);
  const [drivePhotoPromptReason, setDrivePhotoPromptReason] = useState<string | null>(null);
  const [pendingPhotoTarget, setPendingPhotoTarget] = useState<'product' | 'customer' | 'agent' | 'worker' | null>(null);

  useEffect(() => {
    const syncDriveState = () => setIsDriveConnected(GoogleDriveService.isConnected());
    window.addEventListener('brivu_google_drive_changed', syncDriveState);
    window.addEventListener('brivu_data_restored', syncDriveState);
    window.addEventListener('focus', syncDriveState);
    return () => {
      window.removeEventListener('brivu_google_drive_changed', syncDriveState);
      window.removeEventListener('brivu_data_restored', syncDriveState);
      window.removeEventListener('focus', syncDriveState);
    };
  }, []);

  const triggerPhotoPickerForTarget = (target: 'product' | 'customer' | 'agent' | 'worker') => {
    if (target === 'product') fileInputRef.current?.click();
    else if (target === 'customer') custFileInputRef.current?.click();
    else if (target === 'agent') agentFileInputRef.current?.click();
    else if (target === 'worker') workerFileInputRef.current?.click();
  };

  const handleOpenGatedPhotoPicker = (
    label: string,
    target: 'product' | 'customer' | 'agent' | 'worker'
  ) => {
    const connected = GoogleDriveService.isConnected();
    setIsDriveConnected(connected);
    if (!connected) {
      setDrivePhotoPromptReason(label);
      setPendingPhotoTarget(target);
      showToast(`Connect Google Drive first to upload ${label} photos.`);
      return;
    }
    triggerPhotoPickerForTarget(target);
  };

  const handleConnectDriveFromPhotoPrompt = async () => {
    if (isConnectingDrive) return;
    setIsConnectingDrive(true);
    try {
      const account = await GoogleDriveService.connectGoogleDrive();
      const connected = Boolean(account?.connected || GoogleDriveService.isConnected());
      setIsDriveConnected(connected);
      if (connected) {
        const nextTarget = pendingPhotoTarget;
        setDrivePhotoPromptReason(null);
        setPendingPhotoTarget(null);
        showToast(`Google Drive connected (${account?.email || 'Ready'}). Photos will be saved to your Drive!`);
        GoogleDriveService.scheduleStockAutoSync(400);
        if (nextTarget) {
          setTimeout(() => triggerPhotoPickerForTarget(nextTarget), 150);
        }
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not connect Google Drive. Please try again.');
    } finally {
      setIsConnectingDrive(false);
    }
  };

  // Customer Directory States (rendered below stock section)
  const [customers, setCustomers] = useState<Customer[]>(() => StorageService.getCustomers());
  const [customerSearchQuery, setCustomerSearchQuery] = useState<string>('');
  const [customerYearFilter, setCustomerYearFilter] = useState<string>(() => localStorage.getItem('brivu_global_year') || 'all');
  const [showAddCustomerForm, setShowAddCustomerForm] = useState<boolean>(false);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [custDirectoryName, setCustDirectoryName] = useState<string>('');
  const [customerLocation, setCustomerLocation] = useState<string>('');
  const [customerContact, setCustomerContact] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [customerNotes, setCustomerNotes] = useState<string>('');
  const [custProfilePic, setCustProfilePic] = useState<string | undefined>(undefined);
  const [isUploadingCustPic, setIsUploadingCustPic] = useState<boolean>(false);
  const custFileInputRef = useRef<HTMLInputElement>(null);

  // Business Agent Directory States
  const [agents, setAgents] = useState<BusinessAgent[]>(() => StorageService.getAgents());
  const [agentSearchQuery, setAgentSearchQuery] = useState<string>('');
  const [agentYearFilter, setAgentYearFilter] = useState<string>(() => localStorage.getItem('brivu_global_year') || 'all');
  const [showAddAgentForm, setShowAddAgentForm] = useState<boolean>(false);
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [agentNameInput, setAgentNameInput] = useState<string>('');
  const [agentShopNameInput, setAgentShopNameInput] = useState<string>('');
  const [agentAddressInput, setAgentAddressInput] = useState<string>('');
  const [agentContactInput, setAgentContactInput] = useState<string>('');
  const [agentEmailInput, setAgentEmailInput] = useState<string>('');
  const [agentNotesInput, setAgentNotesInput] = useState<string>('');
  const [agentProfilePic, setAgentProfilePic] = useState<string | undefined>(undefined);
  const [isUploadingAgentPic, setIsUploadingAgentPic] = useState<boolean>(false);
  const [managingAgent, setManagingAgent] = useState<BusinessAgent | null>(null);
  const agentFileInputRef = useRef<HTMLInputElement>(null);

  // Business Worker / Staff Directory States
  const [workers, setWorkers] = useState<BusinessWorker[]>(() => StorageService.getWorkers());
  const [workerSearchQuery, setWorkerSearchQuery] = useState<string>('');
  const [workerYearFilter, setWorkerYearFilter] = useState<string>(() => localStorage.getItem('brivu_global_year') || 'all');
  const [showAddWorkerForm, setShowAddWorkerForm] = useState<boolean>(false);
  const [editingWorkerId, setEditingWorkerId] = useState<string | null>(null);
  const [workerNameInput, setWorkerNameInput] = useState<string>('');
  const [workerPhoneInput, setWorkerPhoneInput] = useState<string>('');
  const [workerEmailInput, setWorkerEmailInput] = useState<string>('');
  const [workerNinInput, setWorkerNinInput] = useState<string>('');
  const [workerAddressInput, setWorkerAddressInput] = useState<string>('');
  const [workerStartDateInput, setWorkerStartDateInput] = useState<string>('');
  const [workerSalaryInput, setWorkerSalaryInput] = useState<string>('');
  const [workerSalaryPeriod, setWorkerSalaryPeriod] = useState<'monthly' | 'weekly' | 'daily'>('monthly');
  const [workerWorkDaysInput, setWorkerWorkDaysInput] = useState<string>('');
  const [workerWorkHoursInput, setWorkerWorkHoursInput] = useState<string>('');
  const [workerRoleInput, setWorkerRoleInput] = useState<string>('');
  const [workerNotesInput, setWorkerNotesInput] = useState<string>('');
  const [workerGuestPermissions, setWorkerGuestPermissions] = useState<StaffGuestPermissions>(() => ({
    ...DEFAULT_STAFF_GUEST_PERMISSIONS,
  }));
  const [workerOrderPermissions, setWorkerOrderPermissions] = useState<StaffOrderPermissions>(() => ({
    ...DEFAULT_STAFF_ORDER_PERMISSIONS,
  }));
  const [workerAllowedPages, setWorkerAllowedPages] = useState<WorkerAllowedPages>(() =>
    getDefaultWorkerAllowedPages(business?.businessType)
  );
  const [workerQrPermissions, setWorkerQrPermissions] = useState<StaffQrPermissions>(() => ({
    ...DEFAULT_WORKER_QR_PERMISSIONS,
  }));
  const [workerBranchIdInput, setWorkerBranchIdInput] = useState<string>('');
  const [workerDefaultAttendantIdInput, setWorkerDefaultAttendantIdInput] = useState<string>('');
  const [workerIsAttendantInput, setWorkerIsAttendantInput] = useState<boolean>(false);
  const [workerIsActiveInput, setWorkerIsActiveInput] = useState<boolean>(true);
  const [workerLoginPasswordInput, setWorkerLoginPasswordInput] = useState<string>('');
  const [workerLoginPinInput, setWorkerLoginPinInput] = useState<string>('');
  const [isSavingWorker, setIsSavingWorker] = useState<boolean>(false);
  const [workerRolePreset, setWorkerRolePreset] = useState<string>('');
  const [branches] = useState(() => StorageService.getBranches());
  const [workerProfilePic, setWorkerProfilePic] = useState<string | undefined>(undefined);
  const [isUploadingWorkerPic, setIsUploadingWorkerPic] = useState<boolean>(false);
  const workerFileInputRef = useRef<HTMLInputElement>(null);
  const [expandedWorkerIds, setExpandedWorkerIds] = useState<Record<string, boolean>>({});
  const [managedWorker, setManagedWorker] = useState<BusinessWorker | null>(null);
  const [managedWorkerInitialTab, setManagedWorkerInitialTab] = useState<'sales' | 'losses' | 'incidents' | 'payroll' | 'analytics' | 'manage_attendance' | 'duties' | 'guest_access' | 'order_access'>('sales');
  const [quickPayWorker, setQuickPayWorker] = useState<BusinessWorker | null>(null);
  const [quickPayAmount, setQuickPayAmount] = useState<string>('');
  const [quickPayType, setQuickPayType] = useState<'salary' | 'advance' | 'allowance'>('salary');
  const [quickPayDate, setQuickPayDate] = useState<string>(() => getLocalTodayIsoDate());
  const [quickPayNotes, setQuickPayNotes] = useState<string>('');

  const toggleWorkerExpand = (id: string) => {
    setExpandedWorkerIds(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // Profile Picture Upload Handlers (compressed to WebP & synced to Google Drive)
  const handleCustPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!GoogleDriveService.isConnected()) {
      setDrivePhotoPromptReason(isSchoolMode ? 'parent' : 'client / guest');
      setPendingPhotoTarget('customer');
      showToast('Please connect Google Drive first to upload photos.');
      if (custFileInputRef.current) custFileInputRef.current.value = '';
      return;
    }
    try {
      setIsUploadingCustPic(true);
      const compressed = await compressImageFile(file, {
        maxDimension: 600,
        quality: 0.72,
        mimeType: 'image/webp',
        maxBytes: 90 * 1024,
      });
      setCustProfilePic(compressed);
      showToast('Compressed photo ready — saves to Google Drive!');
    } catch (err) {
      console.warn('Failed to compress client photo:', err);
      showToast('Could not process photo');
    } finally {
      setIsUploadingCustPic(false);
      if (custFileInputRef.current) {
        custFileInputRef.current.value = '';
      }
    }
  };

  const handleAgentPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!GoogleDriveService.isConnected()) {
      setDrivePhotoPromptReason('agent');
      setPendingPhotoTarget('agent');
      showToast('Please connect Google Drive first to upload photos.');
      if (agentFileInputRef.current) agentFileInputRef.current.value = '';
      return;
    }
    try {
      setIsUploadingAgentPic(true);
      const compressed = await compressImageFile(file, {
        maxDimension: 600,
        quality: 0.72,
        mimeType: 'image/webp',
        maxBytes: 90 * 1024,
      });
      setAgentProfilePic(compressed);
      showToast('Compressed agent photo ready — saves to Google Drive!');
    } catch (err) {
      console.warn('Failed to compress agent photo:', err);
      showToast('Could not process photo');
    } finally {
      setIsUploadingAgentPic(false);
      if (agentFileInputRef.current) {
        agentFileInputRef.current.value = '';
      }
    }
  };

  const handleWorkerPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!GoogleDriveService.isConnected()) {
      setDrivePhotoPromptReason('staff member');
      setPendingPhotoTarget('worker');
      showToast('Please connect Google Drive first to upload photos.');
      if (workerFileInputRef.current) workerFileInputRef.current.value = '';
      return;
    }
    try {
      setIsUploadingWorkerPic(true);
      const compressed = await compressImageFile(file, {
        maxDimension: 600,
        quality: 0.72,
        mimeType: 'image/webp',
        maxBytes: 90 * 1024,
      });
      setWorkerProfilePic(compressed);
      showToast('Compressed staff photo ready — saves to Google Drive!');
    } catch (err) {
      console.warn('Failed to compress worker photo:', err);
      showToast('Could not process photo');
    } finally {
      setIsUploadingWorkerPic(false);
      if (workerFileInputRef.current) {
        workerFileInputRef.current.value = '';
      }
    }
  };

  const refreshData = () => {
    setProducts(StorageService.getInventoryProducts());
    setSales(StorageService.getInventorySales());
    setStaffSales(StorageService.getStaffSales());
    setStaffLosses(StorageService.getStaffLosses());
    setStaffSalaryPayments(StorageService.getStaffSalaryPayments());
    setAgentLedger(StorageService.getAgentLedger());
    setExpenses(StorageService.getInventoryExpenses());
    setDebts(StorageService.getInventoryDebts());
    setShoppingList(StorageService.getShoppingListItems());
    setShoppingCategories(StorageService.getShoppingCategories());
    setProductCategories(StorageService.getProductCategories());
    setCustomers(StorageService.getCustomers());
    setAgents(StorageService.getAgents());
    setWorkers(StorageService.getWorkers());
    setSuppliers(StorageService.getSuppliers());
    setStockPurchases(StorageService.getStockPurchases());
    setStockMovements(StorageService.getStockMovements());
    setSchoolStudentRecords(
      StorageService.getSectorRecords('school').filter((r) => r.sectionKey === 'students')
    );
    setGuestVisits(StorageService.getGuestVisits());
    setHotelFacilities(StorageService.getHotelFacilities());
    setFacilityUsages(StorageService.getFacilityUsages());
    setAppSettings(StorageService.getSettings());
    setStats(StorageService.getInventoryStats());
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custDirectoryName.trim()) {
      showToast(isSchoolMode ? 'Please enter parent name' : 'Please enter customer name');
      return;
    }
    if (!customerContact.trim()) {
      showToast('Please enter contact / phone number');
      return;
    }

    if (editingCustomerId) {
      StorageService.updateCustomer(editingCustomerId, {
        name: custDirectoryName.trim(),
        location: customerLocation.trim() || undefined,
        contact: customerContact.trim(),
        email: customerEmail.trim() || undefined,
        profilePic: custProfilePic,
        notes: customerNotes.trim() || undefined,
      });
      if (custProfilePic && GoogleDriveService.isConnected()) {
        GoogleDriveService.syncStockQuietly().catch(() => {});
      }
      showToast(
        isSchoolMode
          ? (custProfilePic ? 'Parent saved to Cloud & photo backed up to Google Drive!' : 'Parent details updated!')
          : (custProfilePic ? 'Client saved to Cloud & photo backed up to Google Drive!' : 'Client details updated!')
      );
    } else {
      StorageService.addCustomer({
        name: custDirectoryName.trim(),
        location: customerLocation.trim() || undefined,
        contact: customerContact.trim(),
        email: customerEmail.trim() || undefined,
        profilePic: custProfilePic,
        notes: customerNotes.trim() || undefined,
      });
      if (custProfilePic && GoogleDriveService.isConnected()) {
        GoogleDriveService.syncStockQuietly().catch(() => {});
      }
      showToast(
        isSchoolMode
          ? (custProfilePic ? 'Parent added to Cloud & photo saved to Google Drive!' : 'Parent added to directory!')
          : (custProfilePic ? 'Client added to Cloud & photo saved to Google Drive!' : 'Client added to directory!')
      );
    }
    AdMobService.showInterstitial('customer_saved');

    setEditingCustomerId(null);
    setCustDirectoryName('');
    setCustomerLocation('');
    setCustomerContact('');
    setCustomerEmail('');
    setCustProfilePic(undefined);
    setCustomerNotes('');
    setShowAddCustomerForm(false);
    refreshData();
  };

  const handleEditCustomer = (cust: Customer) => {
    setEditingCustomerId(cust.id);
    setCustDirectoryName(cust.name);
    setCustomerLocation(cust.location || '');
    setCustomerContact(cust.contact);
    setCustomerEmail(cust.email || '');
    setCustProfilePic(cust.profilePic);
    setCustomerNotes(cust.notes || '');
    setShowAddCustomerForm(true);
  };

  const handleDeleteCustomer = (id: string, name: string) => {
    const actor = StorageService.getActiveActorContext();
    if (!actor.isOwner && !StorageService.hasCurrentActorPermission('deleteGuests')) {
      showToast('Permission required: Delete Guests / Clients Records');
      return;
    }
    showConfirm(
      `Delete ${name}?`,
      isSchoolMode ? 'Are you sure you want to remove this parent?' : 'Are you sure you want to remove this client?',
      () => {
        StorageService.deleteCustomer(id);
        refreshData();
        showToast(isSchoolMode ? 'Parent removed' : 'Client removed');
      }
    );
  };

  const handleCancelCustomerForm = () => {
    setEditingCustomerId(null);
    setCustDirectoryName('');
    setCustomerLocation('');
    setCustomerContact('');
    setCustomerEmail('');
    setCustProfilePic(undefined);
    setCustomerNotes('');
    setShowAddCustomerForm(false);
  };

  const yearFilteredCustomers = useMemo(() => {
    const termStudentRecords =
      isSchoolMode && activeSchoolTerm !== 'all'
        ? schoolStudentRecords.filter((r) =>
            isDateInSchoolTerm(r.date || r.createdAt?.slice(0, 10), activeSchoolTerm, schoolTerms)
          )
        : [];
    const yearStudentRecords =
      isSchoolMode && customerYearFilter !== 'all'
        ? schoolStudentRecords.filter((r) => matchesYearFilter(customerYearFilter, r.date, r.createdAt))
        : [];
    const normPhoneTail = (val?: string) => (val || '').replace(/\D/g, '').slice(-9);

    return customers.filter((c) => {
      if (isSchoolMode && activeSchoolTerm !== 'all') {
        const custDate = c.createdAt ? c.createdAt.slice(0, 10) : '';
        const matchesTermByDate = isDateInSchoolTerm(custDate, activeSchoolTerm, schoolTerms);
        const cPhone = normPhoneTail(c.contact);
        const cName = c.name.trim().toLowerCase();
        const matchesTermByStudent = termStudentRecords.some((st) => {
          const sPhone = normPhoneTail(st.partyPhone);
          const sName = (st.partyName || '').trim().toLowerCase();
          return (cPhone && sPhone && cPhone === sPhone) || (cName && sName && cName === sName);
        });
        if (!matchesTermByDate && !matchesTermByStudent) return false;
      }
      if (customerYearFilter !== 'all') {
        const matchesYearByDate = matchesYearFilter(customerYearFilter, c.createdAt);
        const cPhone = normPhoneTail(c.contact);
        const cName = c.name.trim().toLowerCase();
        const matchesYearByStudent =
          isSchoolMode &&
          yearStudentRecords.some((st) => {
            const sPhone = normPhoneTail(st.partyPhone);
            const sName = (st.partyName || '').trim().toLowerCase();
            return (cPhone && sPhone && cPhone === sPhone) || (cName && sName && cName === sName);
          });
        if (!matchesYearByDate && !matchesYearByStudent) return false;
      }
      return true;
    });
  }, [customers, customerYearFilter, isSchoolMode, activeSchoolTerm, schoolTerms, schoolStudentRecords]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearchQuery.toLowerCase().trim();
    if (!q) return yearFilteredCustomers;
    return yearFilteredCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.location && c.location.toLowerCase().includes(q)) ||
        c.contact.toLowerCase().includes(q) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.notes && c.notes.toLowerCase().includes(q))
    );
  }, [yearFilteredCustomers, customerSearchQuery]);

  const handleSaveAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentNameInput.trim()) {
      showToast('Please enter agent name');
      return;
    }
    if (!agentContactInput.trim()) {
      showToast('Please enter contact / phone number');
      return;
    }

    if (editingAgentId) {
      StorageService.updateAgent(editingAgentId, {
        agentName: agentNameInput.trim(),
        shopName: agentShopNameInput.trim() || undefined,
        address: agentAddressInput.trim() || undefined,
        contact: agentContactInput.trim(),
        email: agentEmailInput.trim() || undefined,
        profilePic: agentProfilePic,
        notes: agentNotesInput.trim() || undefined,
      });
      if (agentProfilePic && GoogleDriveService.isConnected()) {
        GoogleDriveService.syncStockQuietly().catch(() => {});
      }
      showToast(agentProfilePic ? 'Agent details saved & photo backed up to Google Drive!' : 'Agent details updated!');
    } else {
      StorageService.addAgent({
        agentName: agentNameInput.trim(),
        shopName: agentShopNameInput.trim() || undefined,
        address: agentAddressInput.trim() || undefined,
        contact: agentContactInput.trim(),
        email: agentEmailInput.trim() || undefined,
        profilePic: agentProfilePic,
        notes: agentNotesInput.trim() || undefined,
      });
      if (agentProfilePic && GoogleDriveService.isConnected()) {
        GoogleDriveService.syncStockQuietly().catch(() => {});
      }
      showToast(agentProfilePic ? 'Agent added & photo saved to Google Drive!' : 'Agent added to directory!');
    }
    AdMobService.showInterstitial('agent_saved');

    setEditingAgentId(null);
    setAgentNameInput('');
    setAgentShopNameInput('');
    setAgentAddressInput('');
    setAgentContactInput('');
    setAgentEmailInput('');
    setAgentProfilePic(undefined);
    setAgentNotesInput('');
    setShowAddAgentForm(false);
    refreshData();
  };

  const handleEditAgent = (agent: BusinessAgent) => {
    setEditingAgentId(agent.id);
    setAgentNameInput(agent.agentName);
    setAgentShopNameInput(agent.shopName || '');
    setAgentAddressInput(agent.address || '');
    setAgentContactInput(agent.contact);
    setAgentEmailInput(agent.email || '');
    setAgentProfilePic(agent.profilePic);
    setAgentNotesInput(agent.notes || '');
    setShowAddAgentForm(true);
  };

  const handleDeleteAgent = (id: string, name: string) => {
    showConfirm(`Delete ${name}?`, 'Are you sure you want to remove this agent?', () => {
      StorageService.deleteAgent(id);
      refreshData();
      showToast('Agent removed');
    });
  };

  const handleCancelAgentForm = () => {
    setEditingAgentId(null);
    setAgentNameInput('');
    setAgentShopNameInput('');
    setAgentAddressInput('');
    setAgentContactInput('');
    setAgentEmailInput('');
    setAgentProfilePic(undefined);
    setAgentNotesInput('');
    setShowAddAgentForm(false);
  };

  const yearFilteredAgents = useMemo(() => {
    if (agentYearFilter === 'all') return agents;
    return agents.filter((a) => {
      if (matchesYearFilter(agentYearFilter, a.createdAt)) return true;
      return agentLedger.some(
        (l) => l.agentId === a.id && matchesYearFilter(agentYearFilter, l.date, l.createdAt)
      );
    });
  }, [agents, agentLedger, agentYearFilter]);

  const filteredAgents = useMemo(() => {
    if (!agentSearchQuery.trim()) return yearFilteredAgents;
    const q = agentSearchQuery.toLowerCase().trim();
    return yearFilteredAgents.filter(
      (a) =>
        a.agentName.toLowerCase().includes(q) ||
        (a.shopName && a.shopName.toLowerCase().includes(q)) ||
        (a.address && a.address.toLowerCase().includes(q)) ||
        a.contact.toLowerCase().includes(q) ||
        (a.email && a.email.toLowerCase().includes(q)) ||
        (a.notes && a.notes.toLowerCase().includes(q))
    );
  }, [yearFilteredAgents, agentSearchQuery]);

  const handleSaveWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingWorker) return;
    if (!actorCtx.isOwner && !StorageService.hasCurrentActorPermission('manageWorkers')) {
      showToast('Permission required: Add & Edit Staff');
      return;
    }
    if (!workerNameInput.trim()) {
      showToast('Please enter staff name');
      return;
    }
    if (!workerPhoneInput.trim()) {
      showToast('Please enter phone / contact number');
      return;
    }

    const trimmedEmail = workerEmailInput.trim().toLowerCase();
    const trimmedPw = workerLoginPasswordInput.trim();
    const trimmedPin = workerLoginPinInput.trim();
    if ((trimmedPw || trimmedPin) && !trimmedEmail) {
      showToast('Please enter a staff email address to enable Staff Login');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      showToast('Please enter a valid staff email address');
      return;
    }
    if (trimmedPw && trimmedPw.length < 4) {
      showToast('Device login password must be at least 4 characters');
      return;
    }
    if (trimmedPin && !/^\d{4,8}$/.test(trimmedPin)) {
      showToast('Quick Staff PIN must be 4 to 8 digits');
      return;
    }

    const existingWorkerRecord = editingWorkerId
      ? workers.find((w) => w.id === editingWorkerId)
      : undefined;

    const salaryNum = parseFloat(workerSalaryInput.replace(/,/g, '')) || 0;
    const chosenBranch = branches.find((b) => b.id === workerBranchIdInput);
    const chosenAttendant = workers.find((w) => w.id === workerDefaultAttendantIdInput);
    const resolvedQrPerms = resolveWorkerQrPermissions({
      allowedPages: workerAllowedPages,
      qrPermissions: workerQrPermissions,
    });
    const accessFields = {
      orderPermissions: workerOrderPermissions,
      allowedPages: workerAllowedPages,
      qrPermissions: resolvedQrPerms,
      isActive: workerIsActiveInput,
      passwordConfigured: Boolean(trimmedPw || existingWorkerRecord?.passwordConfigured),
      hasPinConfigured: Boolean(trimmedPin || existingWorkerRecord?.hasPinConfigured),
    };
    const hospitalityFields = isHotelMode
      ? {
          ...accessFields,
          guestPermissions: workerGuestPermissions,
          branchId: workerBranchIdInput || undefined,
          branchName: chosenBranch?.name || undefined,
          defaultAttendantId: workerDefaultAttendantIdInput || undefined,
          defaultAttendantName: chosenAttendant?.name || undefined,
          isAttendant: workerIsAttendantInput,
        }
      : accessFields;

    setIsSavingWorker(true);
    try {
      let savedRecord: BusinessWorker | undefined;
      if (editingWorkerId) {
        StorageService.updateWorker(editingWorkerId, {
          name: workerNameInput.trim(),
          phone: workerPhoneInput.trim(),
          email: trimmedEmail || undefined,
          nin: workerNinInput.trim() || undefined,
          homeAddress: workerAddressInput.trim() || undefined,
          profilePic: workerProfilePic,
          startDate: workerStartDateInput.trim() || undefined,
          salary: salaryNum,
          salaryPeriod: workerSalaryPeriod,
          workDays: workerWorkDaysInput.trim() || undefined,
          workHours: workerWorkHoursInput.trim() || undefined,
          role: workerRoleInput.trim() || undefined,
          notes: workerNotesInput.trim() || undefined,
          ...hospitalityFields,
        });
        savedRecord = StorageService.getWorkers().find((w) => w.id === editingWorkerId);
        if (workerProfilePic && GoogleDriveService.isConnected()) {
          GoogleDriveService.syncStockQuietly().catch(() => {});
        }
      } else {
        savedRecord = StorageService.addWorker({
          name: workerNameInput.trim(),
          phone: workerPhoneInput.trim(),
          email: trimmedEmail || undefined,
          nin: workerNinInput.trim() || undefined,
          homeAddress: workerAddressInput.trim() || undefined,
          profilePic: workerProfilePic,
          startDate: workerStartDateInput.trim() || undefined,
          salary: salaryNum,
          salaryPeriod: workerSalaryPeriod,
          workDays: workerWorkDaysInput.trim() || undefined,
          workHours: workerWorkHoursInput.trim() || undefined,
          role: workerRoleInput.trim() || undefined,
          notes: workerNotesInput.trim() || undefined,
          ...hospitalityFields,
        });
        if (workerProfilePic && GoogleDriveService.isConnected()) {
          GoogleDriveService.syncStockQuietly().catch(() => {});
        }
      }

      const hasCredentialsToSave = Boolean(trimmedPw || trimmedPin);
      const hasCloudSession = Boolean(StorageService.getAuthSession()?.sessionToken);
      const shouldSyncWorkerToD1 = Boolean(
        savedRecord &&
          hasCloudSession &&
          (isHotelMode ||
            hasCredentialsToSave ||
            Boolean(savedRecord.email || savedRecord.passwordConfigured || savedRecord.hasPinConfigured))
      );
      let d1Synced = false;
      if (savedRecord && shouldSyncWorkerToD1) {
        const d1Res = await CloudflareService.saveWorkerToD1(savedRecord, {
          password: trimmedPw || undefined,
          pin: trimmedPin || undefined,
        });
        if (!d1Res.success) {
          showToast(d1Res.message || 'Staff saved locally, but failed to save permissions/login to Cloudflare.');
          refreshData();
          if (savedRecord && !editingWorkerId) {
            setEditingWorkerId(savedRecord.id);
          }
          return;
        }
        d1Synced = true;
        if (d1Res.worker) {
          StorageService.updateWorker(savedRecord.id, d1Res.worker);
        }
      } else if (hasCredentialsToSave && !hasCloudSession) {
        showToast('Saved locally. Sign in to your Brivu account first to enable Staff Device Login.');
        refreshData();
        return;
      }

      if (hasCredentialsToSave && d1Synced) {
        showToast(
          editingWorkerId
            ? 'Staff updated & login credentials saved to cloud!'
            : 'Staff added & login credentials saved to cloud!'
        );
      } else if (editingWorkerId) {
        showToast(
          d1Synced
            ? 'Staff details & permissions saved!'
            : workerProfilePic
            ? 'Staff updated & photo backed up to Google Drive!'
            : 'Staff details updated!'
        );
      } else {
        showToast(
          d1Synced
            ? 'Staff member added & synced to cloud!'
            : workerProfilePic
            ? 'Staff added & photo saved to Google Drive!'
            : 'Staff member added!'
        );
      }

      AdMobService.showInterstitial('staff_saved');

      setEditingWorkerId(null);
      setWorkerNameInput('');
      setWorkerPhoneInput('');
      setWorkerEmailInput('');
      setWorkerNinInput('');
      setWorkerAddressInput('');
      setWorkerProfilePic(undefined);
      setWorkerStartDateInput('');
      setWorkerSalaryInput('');
      setWorkerSalaryPeriod('monthly');
      setWorkerWorkDaysInput('');
      setWorkerWorkHoursInput('');
      setWorkerRoleInput('');
      setWorkerNotesInput('');
      setWorkerGuestPermissions({ ...DEFAULT_STAFF_GUEST_PERMISSIONS });
      setWorkerOrderPermissions({ ...DEFAULT_STAFF_ORDER_PERMISSIONS });
      setWorkerAllowedPages(getDefaultWorkerAllowedPages(business?.businessType));
      setWorkerQrPermissions({ ...DEFAULT_WORKER_QR_PERMISSIONS });
      setWorkerBranchIdInput('');
      setWorkerDefaultAttendantIdInput('');
      setWorkerIsAttendantInput(false);
      setWorkerIsActiveInput(true);
      setWorkerLoginPasswordInput('');
      setWorkerLoginPinInput('');
      setWorkerRolePreset('');
      setShowAddWorkerForm(false);
      refreshData();
    } finally {
      setIsSavingWorker(false);
    }
  };

  const handleEditWorker = (w: BusinessWorker) => {
    if (!actorCtx.isOwner && !StorageService.hasCurrentActorPermission('manageWorkers')) {
      showToast('Permission required: Add & Edit Staff');
      return;
    }
    setEditingWorkerId(w.id);
    setWorkerNameInput(w.name);
    setWorkerPhoneInput(w.phone);
    setWorkerEmailInput(w.email || '');
    setWorkerNinInput(w.nin || '');
    setWorkerAddressInput(w.homeAddress || '');
    setWorkerProfilePic(w.profilePic);
    setWorkerStartDateInput(w.startDate || '');
    setWorkerSalaryInput(w.salary ? String(w.salary) : '');
    setWorkerSalaryPeriod(w.salaryPeriod || 'monthly');
    setWorkerWorkDaysInput(w.workDays || '');
    setWorkerWorkHoursInput(w.workHours || '');
    setWorkerRoleInput(w.role || '');
    setWorkerNotesInput(w.notes || '');
    setWorkerGuestPermissions({
      ...DEFAULT_STAFF_GUEST_PERMISSIONS,
      ...(w.guestPermissions || {}),
    });
    setWorkerOrderPermissions({
      ...DEFAULT_STAFF_ORDER_PERMISSIONS,
      ...(w.orderPermissions || {}),
    });
    const resolvedPages = resolveWorkerAllowedPages(w, null, business?.businessType);
    setWorkerAllowedPages(resolvedPages);
    setWorkerQrPermissions(resolveWorkerQrPermissions({ ...w, allowedPages: resolvedPages }));
    setWorkerBranchIdInput(w.branchId || '');
    setWorkerDefaultAttendantIdInput(w.defaultAttendantId || '');
    setWorkerIsAttendantInput(Boolean(w.isAttendant));
    setWorkerIsActiveInput(w.isActive !== false);
    setWorkerLoginPasswordInput('');
    setWorkerLoginPinInput('');
    setWorkerRolePreset('');
    setShowAddWorkerForm(true);
  };

  const handleDeleteWorker = (id: string, name: string) => {
    const actor = StorageService.getActiveActorContext();
    if (!actor.isOwner && !StorageService.hasCurrentActorPermission('deleteStaff')) {
      showToast('Permission required: Delete Staff Members');
      return;
    }
    showConfirm(`Delete Staff Member ${name}?`, 'Are you sure you want to remove this staff profile?', () => {
      StorageService.deleteWorker(id);
      if (StorageService.getAuthSession()?.sessionToken) {
        CloudflareService.deleteWorkerInD1(id).catch(() => {});
      }
      refreshData();
      showToast('Staff member removed');
    });
  };

  const handleCancelWorkerForm = () => {
    setEditingWorkerId(null);
    setWorkerNameInput('');
    setWorkerPhoneInput('');
    setWorkerEmailInput('');
    setWorkerNinInput('');
    setWorkerAddressInput('');
    setWorkerProfilePic(undefined);
    setWorkerStartDateInput('');
    setWorkerSalaryInput('');
    setWorkerSalaryPeriod('monthly');
    setWorkerWorkDaysInput('');
    setWorkerWorkHoursInput('');
    setWorkerRoleInput('');
    setWorkerNotesInput('');
    setWorkerGuestPermissions({ ...DEFAULT_STAFF_GUEST_PERMISSIONS });
    setWorkerOrderPermissions({ ...DEFAULT_STAFF_ORDER_PERMISSIONS });
    setWorkerAllowedPages(getDefaultWorkerAllowedPages(business?.businessType));
    setWorkerQrPermissions({ ...DEFAULT_WORKER_QR_PERMISSIONS });
    setWorkerBranchIdInput('');
    setWorkerDefaultAttendantIdInput('');
    setWorkerIsAttendantInput(false);
    setWorkerIsActiveInput(true);
    setWorkerLoginPasswordInput('');
    setWorkerLoginPinInput('');
    setWorkerRolePreset('');
    setShowAddWorkerForm(false);
  };

  const yearFilteredWorkers = useMemo(() => {
    const activeTermObj =
      isSchoolMode && activeSchoolTerm !== 'all'
        ? schoolTerms.find((term) => term.id === activeSchoolTerm)
        : undefined;

    return workers.filter((w) => {
      if (activeTermObj && activeTermObj.endDate) {
        const startStr = (w.startDate || w.createdAt || '').slice(0, 10);
        if (startStr && startStr > activeTermObj.endDate) return false;
      }
      if (workerYearFilter !== 'all') {
        if (!matchesYearFilter(workerYearFilter, w.startDate, w.createdAt)) return false;
      }
      return true;
    });
  }, [workers, workerYearFilter, isSchoolMode, activeSchoolTerm, schoolTerms]);

  const filteredWorkers = useMemo(() => {
    const q = workerSearchQuery.toLowerCase().trim();
    if (!q) return yearFilteredWorkers;
    return yearFilteredWorkers.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.phone.toLowerCase().includes(q) ||
        (w.email && w.email.toLowerCase().includes(q)) ||
        (w.nin && w.nin.toLowerCase().includes(q)) ||
        (w.homeAddress && w.homeAddress.toLowerCase().includes(q)) ||
        (w.role && w.role.toLowerCase().includes(q)) ||
        (w.workDays && w.workDays.toLowerCase().includes(q)) ||
        (w.workHours && w.workHours.toLowerCase().includes(q)) ||
        (w.notes && w.notes.toLowerCase().includes(q))
    );
  }, [yearFilteredWorkers, workerSearchQuery]);

  const totalMonthlyPayroll = useMemo(() => {
    return yearFilteredWorkers.reduce((acc, w) => {
      const sal = w.salary || 0;
      if (w.salaryPeriod === 'daily') return acc + sal * 26;
      if (w.salaryPeriod === 'weekly') return acc + sal * 4.33;
      return acc + sal;
    }, 0);
  }, [yearFilteredWorkers]);

  const workerPayrollMap = useMemo(() => {
    const map = new Map<string, StaffPayrollSummary>();
    workers.forEach((w) => {
      map.set(
        w.id,
        computeWorkerPayrollSummary({
          worker: w,
          currencyCode: currency,
          payments: staffSalaryPayments,
          losses: staffLosses,
          sales: staffSales,
          includeCommissions: !isSchoolMode && !isServicesMode,
          includeLosses: !isSchoolMode,
        })
      );
    });
    return map;
  }, [workers, currency, staffSalaryPayments, staffLosses, staffSales, isSchoolMode, isServicesMode]);

  const workerPayrollTotals = useMemo(() => {
    let totalAccrued = 0;
    let totalPaid = 0;
    let totalBalance = 0;
    yearFilteredWorkers.forEach((w) => {
      const summary = workerPayrollMap.get(w.id);
      if (summary) {
        totalAccrued += summary.grossEarned;
        totalPaid += summary.totalPaid;
        totalBalance += summary.balanceDue;
      }
    });
    return { totalAccrued, totalPaid, totalBalance };
  }, [yearFilteredWorkers, workerPayrollMap]);

  const openQuickStaffPayModal = (worker: BusinessWorker) => {
    const summary = workerPayrollMap.get(worker.id);
    const defaultAmt =
      summary && summary.balanceDue > 0
        ? summary.balanceDue
        : Math.max(0, Number(worker.salary) || 0);
    setQuickPayWorker(worker);
    setQuickPayType('salary');
    setQuickPayDate(getLocalTodayIsoDate());
    setQuickPayAmount(defaultAmt > 0 ? String(defaultAmt) : '');
    setQuickPayNotes(
      summary?.hasStartDate && summary.cycleShortLabel
        ? `Salary payment (${summary.cycleShortLabel})`
        : ''
    );
  };

  const handleSaveQuickStaffPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPayWorker) return;
    const amt = parseFloat(quickPayAmount);
    if (isNaN(amt) || amt <= 0) {
      showToast('Please enter a valid payment amount');
      return;
    }
    StorageService.addStaffSalaryPayment({
      workerId: quickPayWorker.id,
      date: quickPayDate || getLocalTodayIsoDate(),
      amount: amt,
      type: quickPayType,
      notes: quickPayNotes.trim() || undefined,
    });
    setStaffSalaryPayments(StorageService.getStaffSalaryPayments());
    showToast(
      `Recorded ${quickPayType} for ${quickPayWorker.name}: ${currency} ${amt.toLocaleString()}`
    );
    setQuickPayWorker(null);
    setQuickPayAmount('');
    setQuickPayNotes('');
  };

  /* -------------------------------------------------------------------------- */
  /* TAB 1: ADD PRODUCT FORM STATE                                              */
  /* -------------------------------------------------------------------------- */
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [itemId, setItemId] = useState<string>(() => StorageService.getNextInventoryItemId());
  const [name, setName] = useState<string>('');
  const [productCategoryId, setProductCategoryId] = useState<string>('');
  const [image, setImage] = useState<string | undefined>(undefined);
  const [showSizes, setShowSizes] = useState<boolean>(false);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [customSizeInput, setCustomSizeInput] = useState<string>('');
  const [productColor, setProductColor] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [costPrice, setCostPrice] = useState<string>('0.0');
  const [sellingPrice, setSellingPrice] = useState<string>('0.0');
  const [taxPercent, setTaxPercent] = useState<string>('0');
  const [isCompressingImage, setIsCompressingImage] = useState<boolean>(false);
  const [productDescription, setProductDescription] = useState<string>('');
  const [stockViewMode, setStockViewMode] = useState<'grid' | 'list'>(() => StorageService.getStockViewMode());
  const [showInlineCategoryInput, setShowInlineCategoryInput] = useState<boolean>(false);
  const [quickCategoryName, setQuickCategoryName] = useState<string>('');
  const [brokenImageKeys, setBrokenImageKeys] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Multi-Unit Inventory & Unit Conversion states (Add/Edit Product Form)
  const [baseUnit, setBaseUnit] = useState<string>('pcs');
  const [multiUnitEnabled, setMultiUnitEnabled] = useState<boolean>(false);
  const [showUnitsSection, setShowUnitsSection] = useState<boolean>(false);
  const [purchaseUnit, setPurchaseUnit] = useState<string>('');
  const [purchaseConversion, setPurchaseConversion] = useState<string>('1');
  const [purchaseUnitCost, setPurchaseUnitCost] = useState<string>('');
  const [initialPurchaseQty, setInitialPurchaseQty] = useState<string>('');
  const [unitConfigs, setUnitConfigs] = useState<ProductUnitConfig[]>([]);
  const [allowProductNegativeStock, setAllowProductNegativeStock] = useState<boolean>(false);
  const [unitBarcodeScanTargetId, setUnitBarcodeScanTargetId] = useState<string | null>(null);

  const resetUnitFormState = () => {
    setBaseUnit('pcs');
    setMultiUnitEnabled(false);
    setShowUnitsSection(false);
    setPurchaseUnit('');
    setPurchaseConversion('1');
    setPurchaseUnitCost('');
    setInitialPurchaseQty('');
    setUnitConfigs([]);
    setAllowProductNegativeStock(false);
    setUnitBarcodeScanTargetId(null);
  };

  const applyMultiUnitPreset = (presetId: string) => {
    const preset = MULTI_UNIT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const baseSelling = parseFloat(sellingPrice) || 0;
    const baseCost = parseFloat(costPrice) || 0;
    setBaseUnit(preset.baseUnit);
    setMultiUnitEnabled(true);
    setShowUnitsSection(true);
    setPurchaseUnit(preset.purchaseUnit);
    setPurchaseConversion(String(preset.purchaseConversion));
    if (baseCost > 0) {
      setPurchaseUnitCost(String(roundCurrency(baseCost * preset.purchaseConversion)));
    }
    setUnitConfigs(
      preset.extraUnits.map((u, idx) => ({
        id: `unit-${Date.now()}-${idx}-${u.unitName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        unitName: u.unitName,
        conversionToBase: u.conversionToBase,
        sellingPrice: baseSelling > 0 ? roundCurrency(baseSelling * u.conversionToBase) : 0,
        purchasePrice:
          u.unitName.toLowerCase() === preset.purchaseUnit.toLowerCase() && baseCost > 0
            ? roundCurrency(baseCost * u.conversionToBase)
            : undefined,
        isBase: false,
        isPurchaseDefault: u.unitName.toLowerCase() === preset.purchaseUnit.toLowerCase(),
        isSellable: u.isSellable !== false,
      }))
    );
    showToast(`Applied "${preset.label}" template`);
  };

  const handleAddCustomSellingUnit = () => {
    const baseSelling = parseFloat(sellingPrice) || 0;
    const newRow: ProductUnitConfig = {
      id: `unit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      unitName: '',
      conversionToBase: 10,
      sellingPrice: baseSelling > 0 ? roundCurrency(baseSelling * 10) : 0,
      isBase: false,
      isSellable: true,
    };
    setUnitConfigs((prev) => [...prev, newRow]);
    setMultiUnitEnabled(true);
  };

  const autoGenerateItemId = () => {
    const nextId = StorageService.getNextInventoryItemId();
    setItemId(nextId);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!GoogleDriveService.isConnected()) {
      setDrivePhotoPromptReason('stock product');
      setPendingPhotoTarget('product');
      showToast('Please connect Google Drive first to upload product photos.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    try {
      setIsCompressingImage(true);
      const compressed = await compressImageFile(file, {
        maxDimension: 600,
        quality: 0.72,
        mimeType: 'image/webp',
        maxBytes: 90 * 1024,
      });
      setImage(compressed);
      showToast('Compressed photo ready — saves to Google Drive!');
    } catch (err) {
      console.warn('Failed to compress image:', err);
      showToast('Could not process photo');
    } finally {
      setIsCompressingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const toggleSizeTag = (sizeTag: string) => {
    if (selectedSizes.includes(sizeTag)) {
      setSelectedSizes(selectedSizes.filter((s) => s !== sizeTag));
    } else {
      setSelectedSizes([...selectedSizes, sizeTag]);
    }
  };

  const removeSizeTag = (sizeTag: string) => {
    setSelectedSizes((prev) => prev.filter((s) => s !== sizeTag));
  };

  const addSizesFromInput = () => {
    if (!customSizeInput.trim()) return;
    // Split by commas, semicolons, slashes, or newlines to allow adding multiple sizes at once
    const parsed = customSizeInput
      .split(/[,;\n/]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (parsed.length === 0) return;

    const nextSizes = [...selectedSizes];
    for (const size of parsed) {
      if (!nextSizes.includes(size)) {
        nextSizes.push(size);
      }
    }
    setSelectedSizes(nextSizes);
    setCustomSizeInput('');
  };

  const addPresetGroup = (group: string[]) => {
    const nextSizes = [...selectedSizes];
    for (const size of group) {
      if (!nextSizes.includes(size)) {
        nextSizes.push(size);
      }
    }
    setSelectedSizes(nextSizes);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Please enter an item name');
      return;
    }

    const targetItemId = itemId.trim() || StorageService.getNextInventoryItemId();

    // Prevent duplicate product Item ID
    const duplicateProduct = products.find(
      (p) => p.itemId.trim().toLowerCase() === targetItemId.toLowerCase() && p.id !== editingProductId
    );

    if (duplicateProduct) {
      showToast(`Cannot add product: Item ID "${targetItemId}" is already used by "${duplicateProduct.name}".`);
      return;
    }

    const trimmedBaseUnit = baseUnit.trim() || 'pcs';
    const cost = Math.max(0, parseFloat(costPrice) || 0);
    const selling = Math.max(0, parseFloat(sellingPrice) || 0);
    const tax = Math.max(0, parseFloat(taxPercent) || 0);
    const purchConvNum = parseFloat(purchaseConversion) || 1;
    const purchCostNum = parseFloat(purchaseUnitCost) || 0;
    const trimmedPurchaseUnit = purchaseUnit.trim() || trimmedBaseUnit;

    let finalUnitConfigs: ProductUnitConfig[] | undefined = undefined;
    let derivedCostPerBase = cost;

    if (multiUnitEnabled || unitConfigs.length > 0 || trimmedPurchaseUnit.toLowerCase() !== trimmedBaseUnit.toLowerCase() || purchConvNum > 1) {
      if (purchConvNum <= 0 || !Number.isFinite(purchConvNum)) {
        showToast('Purchase unit conversion quantity must be greater than 0.');
        return;
      }
      if (purchCostNum > 0 && purchConvNum > 0) {
        derivedCostPerBase = roundCurrency(purchCostNum / purchConvNum);
      }

      const assembled: ProductUnitConfig[] = [
        {
          id: 'unit-base',
          unitName: trimmedBaseUnit,
          conversionToBase: 1,
          purchasePrice: derivedCostPerBase,
          sellingPrice: selling,
          barcode: targetItemId,
          isBase: true,
          isSellable: true,
        },
      ];

      for (const uc of unitConfigs) {
        if (!uc.unitName.trim() && unitConfigs.length === 1 && !multiUnitEnabled) continue;
        assembled.push({
          ...uc,
          unitName: uc.unitName.trim(),
          conversionToBase: Number(uc.conversionToBase),
          sellingPrice: Math.max(0, Number(uc.sellingPrice) || 0),
          purchasePrice: uc.purchasePrice !== undefined ? Math.max(0, Number(uc.purchasePrice) || 0) : undefined,
          barcode: uc.barcode?.trim() || undefined,
          isBase: false,
          isSellable: uc.isSellable !== false,
        });
      }

      if (
        trimmedPurchaseUnit.toLowerCase() !== trimmedBaseUnit.toLowerCase() &&
        !assembled.some((u) => u.unitName.toLowerCase() === trimmedPurchaseUnit.toLowerCase())
      ) {
        assembled.push({
          id: `unit-purch-${Date.now()}`,
          unitName: trimmedPurchaseUnit,
          conversionToBase: roundStockQty(purchConvNum),
          purchasePrice: purchCostNum > 0 ? purchCostNum : roundCurrency(derivedCostPerBase * purchConvNum),
          sellingPrice: selling > 0 ? roundCurrency(selling * purchConvNum) : 0,
          isBase: false,
          isPurchaseDefault: true,
          isSellable: true,
        });
      }

      const validation = validateUnitConfigs(trimmedBaseUnit, assembled);
      if (!validation.valid) {
        showToast(validation.error || 'Please check your unit configuration.');
        return;
      }

      // Check barcode collisions against other products
      for (const u of assembled) {
        if (!u.barcode) continue;
        const matched = findProductAndUnitByBarcode(
          products.filter((p) => p.id !== editingProductId),
          u.barcode
        );
        if (matched) {
          showToast(`Barcode "${u.barcode}" on unit "${u.unitName}" is already used by "${matched.product.name}".`);
          return;
        }
      }

      finalUnitConfigs = assembled;
    }

    const canonicalQty = roundStockQty(allowProductNegativeStock || allowNegativeInventory ? quantity : Math.max(0, quantity));

    const product: InventoryProduct = {
      id: editingProductId || `prod-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      itemId: targetItemId,
      barcode: targetItemId,
      name: name.trim(),
      description: productDescription.trim() || undefined,
      image,
      sizes: selectedSizes.length > 0 ? selectedSizes : undefined,
      color: productColor.trim() || undefined,
      quantity: canonicalQty,
      unit: trimmedBaseUnit,
      baseUnit: trimmedBaseUnit,
      purchaseUnit: trimmedPurchaseUnit,
      purchaseConversion: purchConvNum > 0 ? roundStockQty(purchConvNum) : 1,
      purchaseUnitCost: purchCostNum > 0 ? purchCostNum : roundCurrency(derivedCostPerBase * (purchConvNum > 0 ? purchConvNum : 1)),
      unitConfigs: finalUnitConfigs,
      multiUnitEnabled: Boolean(finalUnitConfigs && finalUnitConfigs.length > 1),
      allowNegativeStock: allowProductNegativeStock || undefined,
      costPrice: derivedCostPerBase,
      sellingPrice: selling,
      taxPercent: tax,
      categoryId: productCategoryId || undefined,
      createdAt: editingProductId ? (products.find((p) => p.id === editingProductId)?.createdAt || new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const saved = StorageService.saveInventoryProduct(product);
    refreshData();

    if (saved) {
      if (image && GoogleDriveService.isConnected()) {
        GoogleDriveService.syncStockQuietly().catch(() => {});
      }
      showToast(
        editingProductId
          ? (image ? 'Product details saved to Cloud & photo updated on Google Drive!' : 'Product details updated!')
          : (image ? 'Product details saved to Cloud & photo backed up to Google Drive!' : 'Product saved to inventory!')
      );
      AdMobService.showInterstitial('product_saved');
    } else {
      showToast(`Could not save: Product with ID "${targetItemId}" already exists.`);
      return;
    }

    // Reset form
    setEditingProductId(null);
    setName('');
    setProductDescription('');
    setProductCategoryId('');
    setImage(undefined);
    setSelectedSizes([]);
    setShowSizes(false);
    setProductColor('');
    setQuantity(1);
    setCostPrice('0.0');
    setSellingPrice('0.0');
    setTaxPercent('0');
    resetUnitFormState();
    setItemId(StorageService.getNextInventoryItemId());
    setShowAddProductInline(false);
    setShowInlineCategoryInput(false);
    setQuickCategoryName('');
  };

  const handleCreateQuickCategory = () => {
    if (!quickCategoryName.trim()) {
      showToast('Please enter a category name');
      return;
    }
    const exists = productCategories.some(
      (c) => c.name.toLowerCase() === quickCategoryName.trim().toLowerCase()
    );
    if (exists) {
      showToast('Category already exists.');
      const existingCat = productCategories.find(
        (c) => c.name.toLowerCase() === quickCategoryName.trim().toLowerCase()
      );
      if (existingCat) {
        setProductCategoryId(existingCat.id);
      }
      setQuickCategoryName('');
      setShowInlineCategoryInput(false);
      return;
    }

    const colors = ['#f43f5e', '#ec4899', '#d946ef', '#a855f7', '#8b5cf6', '#6366f1', '#3b82f6', '#0ea5e9', '#06b6d4', '#14b8a6', '#10b981', '#22c55e', '#84cc16', '#eab308', '#f97316'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    const created = StorageService.addProductCategory(quickCategoryName.trim(), randomColor);
    setQuickCategoryName('');
    setShowInlineCategoryInput(false);
    refreshData();
    setProductCategoryId(created.id);
    showToast(`Category "${created.name}" created and selected!`);
  };

  const startEditProduct = (prod: InventoryProduct) => {
    const norm = normalizeProductUnits(prod);
    setEditingProductId(prod.id);
    setItemId(prod.itemId);
    setName(prod.name);
    setProductDescription(prod.description || '');
    setProductCategoryId(prod.categoryId || '');
    setImage(prod.image);
    setSelectedSizes(prod.sizes || []);
    setShowSizes((prod.sizes && prod.sizes.length > 0) || false);
    setProductColor(prod.color || '');
    setQuantity(roundStockQty(prod.quantity));
    setCostPrice(String(norm.costPerBaseUnit));
    setSellingPrice(String(norm.baseSellingPrice));
    setTaxPercent(String(prod.taxPercent || 0));

    setBaseUnit(norm.baseUnit);
    setMultiUnitEnabled(norm.multiUnitEnabled);
    setShowUnitsSection(norm.multiUnitEnabled);
    setPurchaseUnit(norm.purchaseUnit !== norm.baseUnit ? norm.purchaseUnit : '');
    setPurchaseConversion(String(norm.purchaseConversion));
    setPurchaseUnitCost(norm.purchaseUnitCost > 0 && norm.purchaseConversion > 1 ? String(norm.purchaseUnitCost) : '');
    setInitialPurchaseQty('');
    setUnitConfigs(norm.unitConfigs.filter((u) => !u.isBase));
    setAllowProductNegativeStock(Boolean(prod.allowNegativeStock));

    setShowAddProductInline(true);
    setCurrentCategory('products');
    setActiveTab('stock');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* -------------------------------------------------------------------------- */
  /* TAB 2: SALES FORM STATE                                                    */
  /* -------------------------------------------------------------------------- */
  const [saleDate, setSaleDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [saleRouteInput, setSaleRouteInput] = useState<string>('');
  const [saleVehicleInput, setSaleVehicleInput] = useState<string>('');
  const [saleWaybillInput, setSaleWaybillInput] = useState<string>('');
  const [saleFareInput, setSaleFareInput] = useState<string>('');
  const [selectedProductForSale, setSelectedProductForSale] = useState<InventoryProduct | null>(null);
  const [saleUnitId, setSaleUnitId] = useState<string>('');
  const [showSaleUnitsSection, setShowSaleUnitsSection] = useState<boolean>(false);
  const [saleBaseUnit, setSaleBaseUnit] = useState<string>('pcs');
  const [saleMultiUnitEnabled, setSaleMultiUnitEnabled] = useState<boolean>(false);
  const [salePurchaseUnit, setSalePurchaseUnit] = useState<string>('');
  const [salePurchaseConversion, setSalePurchaseConversion] = useState<string>('1');
  const [salePurchaseUnitCost, setSalePurchaseUnitCost] = useState<string>('');
  const [saleBaseSellingPrice, setSaleBaseSellingPrice] = useState<string>('');
  const [saleUnitConfigs, setSaleUnitConfigs] = useState<ProductUnitConfig[]>([]);
  const [saleUnitBarcodeScanTargetId, setSaleUnitBarcodeScanTargetId] = useState<string | null>(null);
  const [saleItemId, setSaleItemId] = useState<string>('');
  const [saleSearchQuery, setSaleSearchQuery] = useState<string>('');
  const [saleSelectedSize, setSaleSelectedSize] = useState<string>('');
  const [saleSelectedColor, setSaleSelectedColor] = useState<string>('');
  const [saleQuantity, setSaleQuantity] = useState<number>(1);
  const [saleSoldPrice, setSaleSoldPrice] = useState<string>('0.0');
  const [saleCategoryId, setSaleCategoryId] = useState<string>('');
  const [showSaleCategoryInput, setShowSaleCategoryInput] = useState<boolean>(false);
  const [saleQuickCategoryName, setSaleQuickCategoryName] = useState<string>('');
  const [showAddCustomer, setShowAddCustomer] = useState<boolean>(false);
  const [customerName, setCustomerName] = useState<string>('');
  const [saleServedByWorkerId, setSaleServedByWorkerId] = useState<string>('');
  const [saleSortOrder, setSaleSortOrder] = useState<'latest' | 'amount'>('latest');
  const [saleFilterQuery, setSaleFilterQuery] = useState<string>('');
  const [saleDateFilter, setSaleDateFilter] = useState<'today' | 'week' | 'month' | 'year' | 'custom-year' | 'custom' | 'all'>('all');
  const [saleSelectedYear, setSaleSelectedYear] = useState<string>(() => String(new Date().getFullYear()));
  const [saleCustomFilterDate, setSaleCustomFilterDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [showSaleForm, setShowSaleForm] = useState<boolean>(false);

  /* -------------------------------------------------------------------------- */
  /* TAB 4: EXPENSES FORM & FILTER STATE                                        */
  /* -------------------------------------------------------------------------- */
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expenseTitle, setExpenseTitle] = useState<string>('');
  const [expenseAmount, setExpenseAmount] = useState<string>('');
  const [expenseNotes, setExpenseNotes] = useState<string>('');
  const [expenseDate, setExpenseDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [expenseFilter, setExpenseFilter] = useState<'today' | 'week' | 'month' | 'year' | 'custom-year' | 'all'>('all');
  const [expenseSelectedYear, setExpenseSelectedYear] = useState<string>(() => String(new Date().getFullYear()));
  const [showExpenseForm, setShowExpenseForm] = useState<boolean>(false);

  const totalRecordedExpenses = useMemo(() => {
    return expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
  }, [expenses]);

  const getExpenseDateStr = (exp: InventoryExpense): string => {
    if (exp.date && exp.date.length >= 10) return exp.date.substring(0, 10);
    if (exp.createdAt && exp.createdAt.length >= 10) return exp.createdAt.substring(0, 10);
    return '';
  };

  const filteredExpenses = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    const dayOfWeek = now.getDay();
    const diffToMonday = (dayOfWeek + 6) % 7;
    const monday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday);
    const sunday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday + 6);
    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;

    const thisMonthStr = `${curYear}-${curMonth}`;
    const thisYearStr = `${curYear}`;

    return expenses.filter((exp) => {
      const d = getExpenseDateStr(exp);
      if (isSchoolMode && !isDateInSchoolTerm(d, activeSchoolTerm, schoolTerms)) return false;
      if (!d) return expenseFilter === 'all';
      if (expenseFilter === 'today') return d === todayStr;
      if (expenseFilter === 'week') return d >= mondayStr && d <= sundayStr;
      if (expenseFilter === 'month') return d.startsWith(thisMonthStr);
      if (expenseFilter === 'year') return d.startsWith(thisYearStr);
      if (expenseFilter === 'custom-year') return d.startsWith(expenseSelectedYear);
      return true;
    });
  }, [expenses, expenseFilter, expenseSelectedYear, isSchoolMode, activeSchoolTerm, schoolTerms]);

  const filteredExpensesTotal = useMemo(() => {
    return filteredExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);
  }, [filteredExpenses]);

  const filteredPeriodSalesTotal = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    const dayOfWeek = now.getDay();
    const diffToMonday = (dayOfWeek + 6) % 7;
    const monday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday);
    const sunday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday + 6);
    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;

    const thisMonthStr = `${curYear}-${curMonth}`;
    const thisYearStr = `${curYear}`;

    return sales.reduce((sum, s) => {
      const sDate = (s.date && s.date.length >= 10) ? s.date.substring(0, 10) : (s.createdAt ? s.createdAt.substring(0, 10) : '');
      if (isSchoolMode && !isDateInSchoolTerm(sDate, activeSchoolTerm, schoolTerms)) return sum;
      if (!sDate) return expenseFilter === 'all' ? sum + (s.totalPrice || 0) : sum;
      let match = false;
      if (expenseFilter === 'today') match = sDate === todayStr;
      else if (expenseFilter === 'week') match = sDate >= mondayStr && sDate <= sundayStr;
      else if (expenseFilter === 'month') match = sDate.startsWith(thisMonthStr);
      else if (expenseFilter === 'year') match = sDate.startsWith(thisYearStr);
      else if (expenseFilter === 'custom-year') match = sDate.startsWith(expenseSelectedYear);
      else match = true;
      return match ? sum + (s.totalPrice || 0) : sum;
    }, 0);
  }, [sales, expenseFilter, expenseSelectedYear, isSchoolMode, activeSchoolTerm, schoolTerms]);

  const filteredNetProfit = useMemo(() => {
    return filteredPeriodSalesTotal - filteredExpensesTotal;
  }, [filteredPeriodSalesTotal, filteredExpensesTotal]);

  const handleCreateSaleQuickCategory = () => {
    if (!saleQuickCategoryName.trim()) {
      showToast('Please enter a category name');
      return;
    }
    const exists = productCategories.some(
      (c) => c.name.toLowerCase() === saleQuickCategoryName.trim().toLowerCase()
    );
    if (exists) {
      showToast('Category already exists.');
      const existingCat = productCategories.find(
        (c) => c.name.toLowerCase() === saleQuickCategoryName.trim().toLowerCase()
      );
      if (existingCat) {
        setSaleCategoryId(existingCat.id);
      }
      setSaleQuickCategoryName('');
      setShowSaleCategoryInput(false);
      return;
    }

    const colors = ['#f43f5e', '#ec4899', '#d946ef', '#a855f7', '#8b5cf6', '#6366f1', '#3b82f6', '#0ea5e9', '#06b6d4', '#14b8a6', '#10b981', '#22c55e', '#84cc16', '#eab308', '#f97316'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    const created = StorageService.addProductCategory(saleQuickCategoryName.trim(), randomColor);
    setSaleQuickCategoryName('');
    setShowSaleCategoryInput(false);
    refreshData();
    setSaleCategoryId(created.id);
    showToast(`Category "${created.name}" created and selected!`);
  };

  const handleCreateDebtQuickCategory = () => {
    if (!debtQuickCategoryName.trim()) {
      showToast('Please enter a category name');
      return;
    }
    const exists = productCategories.some(
      (c) => c.name.toLowerCase() === debtQuickCategoryName.trim().toLowerCase()
    );
    if (exists) {
      showToast('Category already exists.');
      const existingCat = productCategories.find(
        (c) => c.name.toLowerCase() === debtQuickCategoryName.trim().toLowerCase()
      );
      if (existingCat) {
        setDebtCategoryId(existingCat.id);
      }
      setDebtQuickCategoryName('');
      setShowDebtCategoryInput(false);
      return;
    }

    const colors = ['#f43f5e', '#ec4899', '#d946ef', '#a855f7', '#8b5cf6', '#6366f1', '#3b82f6', '#0ea5e9', '#06b6d4', '#14b8a6', '#10b981', '#22c55e', '#84cc16', '#eab308', '#f97316'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    const created = StorageService.addProductCategory(debtQuickCategoryName.trim(), randomColor);
    setDebtQuickCategoryName('');
    setShowDebtCategoryInput(false);
    refreshData();
    setDebtCategoryId(created.id);
    showToast(`Category "${created.name}" created and selected!`);
  };

  const resetSaleUnitState = () => {
    setSaleUnitId('');
    setShowSaleUnitsSection(false);
    setSaleBaseUnit('pcs');
    setSaleMultiUnitEnabled(false);
    setSalePurchaseUnit('');
    setSalePurchaseConversion('1');
    setSalePurchaseUnitCost('');
    setSaleBaseSellingPrice('');
    setSaleUnitConfigs([]);
    setSaleUnitBarcodeScanTargetId(null);
  };

  const saleSellableUnits = useMemo<ProductUnitConfig[]>(() => {
    const trimmedBase = saleBaseUnit.trim() || (selectedProductForSale ? getProductBaseUnit(selectedProductForSale) : 'pcs');
    const baseSellingVal =
      saleBaseSellingPrice !== ''
        ? Math.max(0, parseFloat(saleBaseSellingPrice) || 0)
        : selectedProductForSale
          ? normalizeProductUnits(selectedProductForSale).baseSellingPrice
          : 0;
    const baseCostVal = selectedProductForSale ? getCostPerBaseUnit(selectedProductForSale) : 0;

    const units: ProductUnitConfig[] = [
      {
        id: 'unit-base',
        unitName: trimmedBase,
        conversionToBase: 1,
        purchasePrice: baseCostVal,
        sellingPrice: baseSellingVal,
        barcode: selectedProductForSale?.barcode || selectedProductForSale?.itemId,
        isBase: true,
        isSellable: true,
      },
    ];

    for (const uc of saleUnitConfigs) {
      if (!uc.unitName.trim() || !Number.isFinite(uc.conversionToBase) || uc.conversionToBase <= 0) continue;
      if (units.some((u) => u.unitName.toLowerCase() === uc.unitName.trim().toLowerCase())) continue;
      units.push({
        ...uc,
        unitName: uc.unitName.trim(),
        conversionToBase: roundStockQty(uc.conversionToBase),
        sellingPrice: Math.max(0, Number(uc.sellingPrice) || 0),
        isBase: false,
        isSellable: uc.isSellable !== false,
      });
    }

    const trimmedPurch = salePurchaseUnit.trim();
    const purchConvNum = parseFloat(salePurchaseConversion) || 1;
    if (
      trimmedPurch &&
      trimmedPurch.toLowerCase() !== trimmedBase.toLowerCase() &&
      purchConvNum > 1 &&
      !units.some((u) => u.unitName.toLowerCase() === trimmedPurch.toLowerCase())
    ) {
      const purchCostNum = parseFloat(salePurchaseUnitCost) || 0;
      units.push({
        id: `unit-purch-${trimmedPurch.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        unitName: trimmedPurch,
        conversionToBase: roundStockQty(purchConvNum),
        purchasePrice: purchCostNum > 0 ? purchCostNum : roundCurrency(baseCostVal * purchConvNum),
        sellingPrice: baseSellingVal > 0 ? roundCurrency(baseSellingVal * purchConvNum) : 0,
        isBase: false,
        isPurchaseDefault: true,
        isSellable: true,
      });
    }

    return units;
  }, [
    selectedProductForSale,
    saleBaseUnit,
    saleBaseSellingPrice,
    saleUnitConfigs,
    salePurchaseUnit,
    salePurchaseConversion,
    salePurchaseUnitCost,
  ]);

  const activeSaleUnit = useMemo(() => {
    if (saleSellableUnits.length === 0) return undefined;
    const found = saleSellableUnits.find((u) => u.id === saleUnitId);
    if (found) return found;
    if (selectedProductForSale) {
      const def = getDefaultSellingUnit(selectedProductForSale);
      return saleSellableUnits.find((u) => u.id === def.id || u.unitName.toLowerCase() === def.unitName.toLowerCase()) || saleSellableUnits[0];
    }
    return saleSellableUnits[0];
  }, [saleSellableUnits, saleUnitId, selectedProductForSale]);

  const getActiveSaleUnitPrice = (unit?: ProductUnitConfig): number => {
    const baseSellingVal =
      saleBaseSellingPrice !== ''
        ? Math.max(0, parseFloat(saleBaseSellingPrice) || 0)
        : selectedProductForSale
          ? normalizeProductUnits(selectedProductForSale).baseSellingPrice
          : 0;
    if (!unit) return baseSellingVal;
    if (unit.sellingPrice > 0) return roundCurrency(unit.sellingPrice);
    if (baseSellingVal > 0) return roundCurrency(baseSellingVal * unit.conversionToBase);
    return selectedProductForSale ? getUnitSellingPrice(selectedProductForSale, unit) : 0;
  };

  // Handle product selection in sale form
  const handleSelectProductForSale = (prod: InventoryProduct, preferredUnit?: ProductUnitConfig) => {
    const norm = normalizeProductUnits(prod);
    const unit = preferredUnit || getDefaultSellingUnit(prod);
    setSelectedProductForSale(prod);
    setSaleBaseUnit(norm.baseUnit);
    setSaleMultiUnitEnabled(norm.multiUnitEnabled);
    setSalePurchaseUnit(norm.purchaseUnit !== norm.baseUnit ? norm.purchaseUnit : '');
    setSalePurchaseConversion(String(norm.purchaseConversion));
    setSalePurchaseUnitCost(norm.purchaseUnitCost > 0 && norm.purchaseConversion > 1 ? String(norm.purchaseUnitCost) : '');
    setSaleBaseSellingPrice(String(norm.baseSellingPrice || prod.sellingPrice || 0));
    setSaleUnitConfigs(norm.unitConfigs.filter((u) => !u.isBase));
    setSaleUnitId(unit.id);
    setSaleItemId(unit.barcode || prod.itemId);
    setSaleSearchQuery(prod.name);
    setSaleSelectedSize('');
    if (prod.categoryId) {
      setSaleCategoryId(prod.categoryId);
    }
    const qty = saleQuantity > 0 ? saleQuantity : 1;
    const unitPrice = getUnitSellingPrice(prod, unit);
    setSaleSoldPrice(String(roundCurrency(unitPrice * qty)));
    setShowSaleForm(true);
  };

  const handleAddSaleSellingUnit = () => {
    const baseSell = parseFloat(saleBaseSellingPrice) || selectedProductForSale?.sellingPrice || 0;
    const newRow: ProductUnitConfig = {
      id: `unit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      unitName: '',
      conversionToBase: 1,
      sellingPrice: baseSell,
      isBase: false,
      isSellable: true,
    };
    setSaleMultiUnitEnabled(true);
    setShowSaleUnitsSection(true);
    setSaleUnitConfigs((prev) => [...prev, newRow]);
  };

  const handleSaveSaleUnitsToProduct = () => {
    if (!selectedProductForSale) return;
    const trimmedBase = saleBaseUnit.trim() || 'pcs';
    const purchConvNum = parseFloat(salePurchaseConversion) || 1;
    const purchCostNum = parseFloat(salePurchaseUnitCost) || 0;
    const trimmedPurchaseUnit = salePurchaseUnit.trim() || trimmedBase;
    const baseSellingNum = Math.max(0, parseFloat(saleBaseSellingPrice) || selectedProductForSale.sellingPrice || 0);
    const costPerBase =
      purchCostNum > 0 && purchConvNum > 0
        ? roundCurrency(purchCostNum / purchConvNum)
        : getCostPerBaseUnit(selectedProductForSale);

    if (purchConvNum <= 0 || !Number.isFinite(purchConvNum)) {
      showToast('Purchase unit conversion quantity must be greater than 0.');
      return;
    }

    const assembled: ProductUnitConfig[] = [
      {
        id: 'unit-base',
        unitName: trimmedBase,
        conversionToBase: 1,
        purchasePrice: costPerBase,
        sellingPrice: baseSellingNum,
        barcode: selectedProductForSale.barcode || selectedProductForSale.itemId,
        isBase: true,
        isSellable: true,
      },
    ];

    for (const uc of saleUnitConfigs) {
      if (!uc.unitName.trim() && saleUnitConfigs.length === 1 && !saleMultiUnitEnabled) continue;
      assembled.push({
        ...uc,
        unitName: uc.unitName.trim(),
        conversionToBase: Number(uc.conversionToBase),
        sellingPrice: Math.max(0, Number(uc.sellingPrice) || 0),
        purchasePrice: uc.purchasePrice !== undefined ? Math.max(0, Number(uc.purchasePrice) || 0) : undefined,
        barcode: uc.barcode?.trim() || undefined,
        isBase: false,
        isSellable: uc.isSellable !== false,
      });
    }

    if (
      trimmedPurchaseUnit.toLowerCase() !== trimmedBase.toLowerCase() &&
      !assembled.some((u) => u.unitName.toLowerCase() === trimmedPurchaseUnit.toLowerCase())
    ) {
      assembled.push({
        id: `unit-purch-${Date.now()}`,
        unitName: trimmedPurchaseUnit,
        conversionToBase: roundStockQty(purchConvNum),
        purchasePrice: purchCostNum > 0 ? purchCostNum : roundCurrency(costPerBase * purchConvNum),
        sellingPrice: baseSellingNum > 0 ? roundCurrency(baseSellingNum * purchConvNum) : 0,
        isBase: false,
        isPurchaseDefault: true,
        isSellable: true,
      });
    }

    const validation = validateUnitConfigs(trimmedBase, assembled);
    if (!validation.valid) {
      showToast(validation.error || 'Please check your unit configuration.');
      return;
    }

    for (const u of assembled) {
      if (!u.barcode) continue;
      const matched = findProductAndUnitByBarcode(
        products.filter((p) => p.id !== selectedProductForSale.id),
        u.barcode
      );
      if (matched) {
        showToast(`Barcode "${u.barcode}" on unit "${u.unitName}" is already used by "${matched.product.name}".`);
        return;
      }
    }

    const updatedProduct: InventoryProduct = {
      ...selectedProductForSale,
      unit: trimmedBase,
      baseUnit: trimmedBase,
      purchaseUnit: trimmedPurchaseUnit,
      purchaseConversion: purchConvNum > 0 ? roundStockQty(purchConvNum) : 1,
      purchaseUnitCost: purchCostNum > 0 ? purchCostNum : roundCurrency(costPerBase * (purchConvNum > 0 ? purchConvNum : 1)),
      costPrice: costPerBase,
      sellingPrice: baseSellingNum,
      unitConfigs: assembled,
      multiUnitEnabled: assembled.length > 1,
      updatedAt: new Date().toISOString(),
    };

    const ok = StorageService.saveInventoryProduct(updatedProduct);
    if (ok) {
      setSelectedProductForSale(updatedProduct);
      refreshData();
      showToast(`Units & conversion saved to "${updatedProduct.name}"!`);
    } else {
      showToast('Could not save unit changes to product.');
    }
  };

  // Handle selling unit selection change in sale form
  const handleSaleUnitChange = (newUnitId: string) => {
    setSaleUnitId(newUnitId);
    const unit = saleSellableUnits.find((u) => u.id === newUnitId) || activeSaleUnit;
    const qty = saleQuantity > 0 ? saleQuantity : 1;
    const unitPrice = getActiveSaleUnitPrice(unit);
    if (unitPrice > 0 || selectedProductForSale) {
      setSaleSoldPrice(String(roundCurrency(unitPrice * qty)));
    }
  };

  // Handle direct Product ID or unit barcode input
  const handleSaleItemIdChange = (val: string) => {
    setSaleItemId(val);
    const trimmed = val.trim();
    if (!trimmed) {
      if (selectedProductForSale) {
        setSelectedProductForSale(null);
        resetSaleUnitState();
      }
      return;
    }
    const found = findProductAndUnitByBarcode(products, trimmed);
    if (found) {
      handleSelectProductForSale(found.product, found.matchedUnit);
    }
  };

  // Recalculate sold total when quantity changes (supports decimals like 2.5 kg)
  const handleSaleQuantityChange = (newQty: number) => {
    const validQty = Number.isFinite(newQty) && newQty > 0 ? roundStockQty(newQty) : 1;
    setSaleQuantity(validQty);
    const unitPrice = getActiveSaleUnitPrice(activeSaleUnit);
    if (selectedProductForSale || unitPrice > 0) {
      setSaleSoldPrice(String(roundCurrency(unitPrice * validQty)));
    }
  };

  const handleRecordSale = (e: React.FormEvent) => {
    e.preventDefault();
    if (isTransportMode || isServicesMode) {
      const fare = parseFloat(saleFareInput) || 0;
      if (!saleRouteInput.trim()) {
        showToast(
          isTransportMode
            ? 'Please enter route (origin → destination)'
            : 'Please enter the service provided'
        );
        return;
      }
      if (fare <= 0) {
        showToast(
          isTransportMode
            ? 'Please enter a valid trip fare / income amount'
            : 'Please enter a valid service income amount'
        );
        return;
      }
      const servedWorker = saleServedByWorkerId
        ? workers.find((w) => w.id === saleServedByWorkerId)
        : undefined;
      StorageService.recordInventorySale({
        productName: saleRouteInput.trim(),
        quantity: 1,
        costPrice: 0,
        sellingPrice: fare,
        totalPrice: fare,
        profit: fare,
        size: saleVehicleInput.trim() || undefined,
        itemId: saleWaybillInput.trim() || undefined,
        customerName: customerName.trim() || undefined,
        servedByWorkerId: servedWorker?.id || undefined,
        servedByName: servedWorker?.name || undefined,
        date: saleDate,
      });
      refreshData();
      showToast(isTransportMode ? 'Trip income recorded successfully!' : 'Service income recorded successfully!');
      AdMobService.showInterstitial(isTransportMode ? 'trip_income_recorded' : 'service_income_recorded');
      setSaleRouteInput('');
      setSaleVehicleInput('');
      setSaleWaybillInput('');
      setSaleFareInput('');
      setCustomerName('');
      setSaleServedByWorkerId('');
      setShowSaleForm(false);
      return;
    }
    const totalSold = parseFloat(saleSoldPrice) || 0;
    if (totalSold <= 0 && !selectedProductForSale && !saleSearchQuery.trim()) {
      showToast('Please select a product or enter a sale description');
      return;
    }
    if (!Number.isFinite(saleQuantity) || saleQuantity <= 0) {
      showToast('Sale quantity must be greater than 0.');
      return;
    }

    const conv = activeSaleUnit?.conversionToBase && activeSaleUnit.conversionToBase > 0 ? activeSaleUnit.conversionToBase : 1;
    const unitName =
      activeSaleUnit?.unitName ||
      (selectedProductForSale ? getProductBaseUnit(selectedProductForSale) : saleBaseUnit.trim() || undefined);
    const baseUnitsDeducted = toBaseUnits(saleQuantity, conv);

    if (selectedProductForSale) {
      const avail = StorageService.validateSaleStockAvailability(selectedProductForSale.id, saleQuantity, conv);
      if (!avail.ok) {
        showToast(avail.error || 'Insufficient stock!');
        return;
      }
    }

    const sizeNote = saleSelectedSize ? ` (Size: ${saleSelectedSize})` : '';
    const baseProdName = selectedProductForSale?.name || saleSearchQuery.trim() || 'General Sale';
    const prodName = `${baseProdName}${sizeNote}`;
    const costPerBaseUnit = selectedProductForSale ? getCostPerBaseUnit(selectedProductForSale) : 0;
    const totalCost = roundCurrency(costPerBaseUnit * baseUnitsDeducted);
    const profit = roundCurrency(totalSold - totalCost);

    const remainingStockAfterSale = selectedProductForSale
      ? roundStockQty(selectedProductForSale.quantity - baseUnitsDeducted)
      : undefined;

    const servedWorker = saleServedByWorkerId
      ? workers.find((w) => w.id === saleServedByWorkerId)
      : undefined;

    StorageService.recordInventorySale({
      productId: selectedProductForSale?.id,
      itemId: saleItemId.trim() || selectedProductForSale?.itemId,
      productName: prodName,
      quantity: saleQuantity,
      unitId: activeSaleUnit?.id,
      unitName,
      conversionToBase: conv,
      baseUnitsDeducted,
      costPerBaseUnit,
      size: saleSelectedSize.trim() || undefined,
      color: saleSelectedColor.trim() || undefined,
      costPrice: roundCurrency(costPerBaseUnit * conv),
      sellingPrice: roundCurrency(totalSold / saleQuantity),
      totalPrice: roundCurrency(totalSold),
      profit,
      customerName: customerName.trim() || undefined,
      servedByWorkerId: servedWorker?.id || undefined,
      servedByName: servedWorker?.name || undefined,
      categoryId: saleCategoryId || selectedProductForSale?.categoryId || undefined,
      date: saleDate,
      remainingStock: remainingStockAfterSale,
    });

    refreshData();
    if (selectedProductForSale) {
      const remLabel = formatInventoryStockLabel(selectedProductForSale, stockDisplayMode, remainingStockAfterSale);
      showToast(
        `Sale recorded! ${formatQtyNumber(saleQuantity)} ${unitName || 'unit'} sold • Remaining: ${remLabel}`
      );
    } else {
      showToast('Sale recorded & saved!');
    }
    AdMobService.showInterstitial('sale_recorded');

    // Reset sale form
    setSelectedProductForSale(null);
    resetSaleUnitState();
    setSaleItemId('');
    setSaleSearchQuery('');
    setSaleSelectedSize('');
    setSaleSelectedColor('');
    setSaleQuantity(1);
    setSaleSoldPrice('0.0');
    setSaleCategoryId('');
    setShowSaleCategoryInput(false);
    setSaleQuickCategoryName('');
    setCustomerName('');
    setSaleServedByWorkerId('');
    setShowAddCustomer(false);
    setShowSaleForm(false);
  };

  const handleRecordExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(expenseAmount) || 0;
    if (!expenseTitle.trim() || amount <= 0) {
      showToast('Please enter expense title and valid amount');
      return;
    }

    if (editingExpenseId) {
      StorageService.updateInventoryExpense({
        id: editingExpenseId,
        title: expenseTitle.trim(),
        amount,
        notes: expenseNotes.trim() || undefined,
        date: expenseDate,
        createdAt: expenses.find((e) => e.id === editingExpenseId)?.createdAt || new Date().toISOString(),
      });
      showToast('Expense updated & saved to Cloud Storage!');
      setEditingExpenseId(null);
    } else {
      StorageService.recordInventoryExpense({
        title: expenseTitle.trim(),
        amount,
        notes: expenseNotes.trim() || undefined,
        date: expenseDate,
      });
      showToast('Expense recorded & saved to Cloud Storage!');
    }

    refreshData();
    AdMobService.showInterstitial('expense_recorded');

    setExpenseTitle('');
    setExpenseAmount('');
    setExpenseNotes('');
    setShowExpenseForm(false);
  };

  const startEditExpense = (exp: InventoryExpense) => {
    setEditingExpenseId(exp.id);
    setExpenseTitle(exp.title);
    setExpenseAmount(String(exp.amount));
    setExpenseNotes(exp.notes || '');
    setExpenseDate(exp.date || new Date().toISOString().split('T')[0]);
    setShowExpenseForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditExpense = () => {
    setEditingExpenseId(null);
    setExpenseTitle('');
    setExpenseAmount('');
    setExpenseNotes('');
    setShowExpenseForm(false);
  };

  const handleDeleteExpense = (id: string, title: string) => {
    showConfirm(
      'Confirm Deletion',
      `Delete expense "${title}"?`,
      () => {
        StorageService.deleteInventoryExpense(id);
        refreshData();
        showToast('Expense deleted.');
      }
    );
  };

  /* -------------------------------------------------------------------------- */
  /* TAB 5: DEBTS & DEMANDS FORM & FILTER STATE                                 */
  /* -------------------------------------------------------------------------- */
  const [debtCustomerName, setDebtCustomerName] = useState<string>('');
  const [debtPhone, setDebtPhone] = useState<string>('');
  const [debtProductTaken, setDebtProductTaken] = useState<string>('');
  const [debtQuantity, setDebtQuantity] = useState<number>(1);
  const [debtSize, setDebtSize] = useState<string>('');
  const [debtColor, setDebtColor] = useState<string>('');
  const [debtAmount, setDebtAmount] = useState<string>('');
  const [debtPaidAmount, setDebtPaidAmount] = useState<string>('');
  const [debtAdditionalFees, setDebtAdditionalFees] = useState<Array<{ id: string; label: string; amount: string }>>([]);
  const [payingStudentFeeRecord, setPayingStudentFeeRecord] = useState<SectorRecord | null>(null);
  const [studentFeePayInput, setStudentFeePayInput] = useState<string>('');
  const [editingStudentFeeRecord, setEditingStudentFeeRecord] = useState<SectorRecord | null>(null);
  const [editStudentFeeName, setEditStudentFeeName] = useState<string>('');
  const [editStudentFeeClass, setEditStudentFeeClass] = useState<string>('');
  const [editStudentFeeTotal, setEditStudentFeeTotal] = useState<string>('');
  const [editStudentFeePaid, setEditStudentFeePaid] = useState<string>('');
  const [editStudentAdditionalFees, setEditStudentAdditionalFees] = useState<Array<{ id: string; label: string; amount: string }>>([]);
  const [debtDescription, setDebtDescription] = useState<string>('');
  const [debtCategoryId, setDebtCategoryId] = useState<string>('');
  const [showDebtCategoryInput, setShowDebtCategoryInput] = useState<boolean>(false);
  const [debtQuickCategoryName, setDebtQuickCategoryName] = useState<string>('');
  const [debtDate, setDebtDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [debtDueDate, setDebtDueDate] = useState<string>('');
  const [editingDebtId, setEditingDebtId] = useState<string | null>(null);
  const [showDebtForm, setShowDebtForm] = useState<boolean>(false);
  const [settleDebtModalOpen, setSettleDebtModalOpen] = useState<boolean>(false);
  const [debtToSettle, setDebtToSettle] = useState<InventoryDebt | null>(null);
  const [settleType, setSettleType] = useState<'full' | 'partial'>('full');
  const [partialAmount, setPartialAmount] = useState<string>('');
  const [debtStatusFilter, setDebtStatusFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [debtTimeFilter, setDebtTimeFilter] = useState<'today' | 'week' | 'month' | 'year' | 'custom-year' | 'custom' | 'all'>('all');
  const [debtSelectedYear, setDebtSelectedYear] = useState<string>(() => String(new Date().getFullYear()));
  const [debtCustomFilterDate, setDebtCustomFilterDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [debtSearchQuery, setDebtSearchQuery] = useState<string>('');
  const [expandedDebts, setExpandedDebts] = useState<Record<string, boolean>>({});
  const [debtStockPickerOpen, setDebtStockPickerOpen] = useState<boolean>(false);
  const [debtStockSearchQuery, setDebtStockSearchQuery] = useState<string>('');
  const [studentPickerOpen, setStudentPickerOpen] = useState<boolean>(false);
  const [selectedProductForDebt, setSelectedProductForDebt] = useState<InventoryProduct | null>(null);
  const [debtUnitId, setDebtUnitId] = useState<string>('');
  const [showDebtUnitsSection, setShowDebtUnitsSection] = useState<boolean>(false);

  const debtSellableUnits = useMemo<ProductUnitConfig[]>(() => {
    if (!selectedProductForDebt) return [];
    return getSellableUnits(selectedProductForDebt);
  }, [selectedProductForDebt]);

  const activeDebtUnit = useMemo(() => {
    if (!selectedProductForDebt) return undefined;
    return debtSellableUnits.find((u) => u.id === debtUnitId) || getDefaultSellingUnit(selectedProductForDebt);
  }, [selectedProductForDebt, debtSellableUnits, debtUnitId]);

  const handleSelectProductForDebt = (prod: InventoryProduct, preferredUnit?: ProductUnitConfig) => {
    const unit = preferredUnit || getDefaultSellingUnit(prod);
    setSelectedProductForDebt(prod);
    setDebtUnitId(unit.id);
    setShowDebtUnitsSection(true);
    setDebtProductTaken(prod.name);
    if (prod.categoryId) {
      setDebtCategoryId(prod.categoryId);
    }
    if (prod.sizes?.length && !debtSize) {
      setDebtSize(prod.sizes[0]);
    }
    if (prod.color && !debtColor) {
      setDebtColor(prod.color);
    }
    const qty = debtQuantity > 0 ? debtQuantity : 1;
    const unitPrice = getUnitSellingPrice(prod, unit);
    if (unitPrice > 0) {
      setDebtAmount(String(roundCurrency(unitPrice * qty)));
    }
  };

  const handleDebtUnitChange = (newUnitId: string) => {
    setDebtUnitId(newUnitId);
    if (!selectedProductForDebt) return;
    const units = getSellableUnits(selectedProductForDebt);
    const unit = units.find((u) => u.id === newUnitId) || getDefaultSellingUnit(selectedProductForDebt);
    const qty = debtQuantity > 0 ? debtQuantity : 1;
    const unitPrice = getUnitSellingPrice(selectedProductForDebt, unit);
    if (unitPrice > 0) {
      setDebtAmount(String(roundCurrency(unitPrice * qty)));
    }
  };

  const handleDebtQuantityChange = (newQty: number) => {
    const validQty = Number.isFinite(newQty) && newQty > 0 ? roundStockQty(newQty) : 1;
    setDebtQuantity(validQty);
    if (selectedProductForDebt) {
      const unitPrice = getUnitSellingPrice(selectedProductForDebt, activeDebtUnit);
      if (unitPrice > 0) {
        setDebtAmount(String(roundCurrency(unitPrice * validQty)));
      }
    }
  };

  const timeFilteredDebts = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    const dayOfWeek = now.getDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - diffToMonday);
    const mondayStr = monday.toISOString().split('T')[0];

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const sundayStr = sunday.toISOString().split('T')[0];

    const thisMonthStr = `${curYear}-${curMonth}`;
    const thisYearStr = `${curYear}`;

    return debts.filter((d) => {
      const dateStr = (d.date && d.date.length >= 10) ? d.date.substring(0, 10) : (d.createdAt ? d.createdAt.substring(0, 10) : '');
      if (isSchoolMode && !isDateInSchoolTerm(dateStr, activeSchoolTerm, schoolTerms)) return false;
      if (!dateStr) return debtTimeFilter === 'all';
      if (debtTimeFilter === 'today') return dateStr === todayStr;
      if (debtTimeFilter === 'week') return dateStr >= mondayStr && dateStr <= sundayStr;
      if (debtTimeFilter === 'month') return dateStr.startsWith(thisMonthStr);
      if (debtTimeFilter === 'year') return dateStr.startsWith(thisYearStr);
      if (debtTimeFilter === 'custom-year') return dateStr.startsWith(debtSelectedYear);
      if (debtTimeFilter === 'custom') return dateStr === debtCustomFilterDate;
      return true;
    });
  }, [debts, debtTimeFilter, debtSelectedYear, debtCustomFilterDate, isSchoolMode, activeSchoolTerm, schoolTerms]);

  const totalOutstandingDebts = useMemo(() => {
    return timeFilteredDebts
      .filter((d) => d.status !== 'paid')
      .reduce((sum, d) => sum + Math.max(0, d.amount - (d.paidAmount || 0)), 0);
  }, [timeFilteredDebts]);

  const totalRecoveredDebts = useMemo(() => {
    return timeFilteredDebts.reduce((sum, d) => sum + (d.paidAmount || (d.status === 'paid' ? d.amount : 0)), 0);
  }, [timeFilteredDebts]);

  const unpaidDebtsCount = useMemo(() => {
    return timeFilteredDebts.filter((d) => d.status !== 'paid').length;
  }, [timeFilteredDebts]);

  const filteredDebts = useMemo(() => {
    return timeFilteredDebts.filter((d) => {
      if (debtStatusFilter === 'unpaid' && d.status === 'paid') return false;
      if (debtStatusFilter === 'paid' && d.status !== 'paid') return false;
      if (debtSearchQuery.trim()) {
        const q = debtSearchQuery.toLowerCase();
        const matchName = d.customerName.toLowerCase().includes(q);
        const matchPhone = (d.phone || '').toLowerCase().includes(q);
        const matchProduct = d.productTaken.toLowerCase().includes(q);
        const matchDesc = (d.description || '').toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchProduct && !matchDesc) return false;
      }
      return true;
    });
  }, [timeFilteredDebts, debtStatusFilter, debtSearchQuery]);

  const schoolStudentFeeRecords = useMemo(() => {
    if (!isSchoolMode) return [];
    return schoolStudentRecords.filter(
      (r) => (Number(r.amount) || 0) > 0 || (Number(r.amountPaid) || 0) > 0
    );
  }, [isSchoolMode, schoolStudentRecords]);

  const timeFilteredSchoolStudents = useMemo(() => {
    if (!isSchoolMode) return [];
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    const dayOfWeek = now.getDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - diffToMonday);
    const mondayStr = monday.toISOString().split('T')[0];

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const sundayStr = sunday.toISOString().split('T')[0];

    const thisMonthStr = `${curYear}-${curMonth}`;
    const thisYearStr = `${curYear}`;

    return schoolStudentRecords.filter((r) => {
      if ((Number(r.amount) || 0) <= 0 && (Number(r.amountPaid) || 0) <= 0) return false;
      const dateStr = (r.date && r.date.length >= 10) ? r.date.substring(0, 10) : (r.createdAt ? r.createdAt.substring(0, 10) : '');
      if (!isDateInSchoolTerm(dateStr, activeSchoolTerm, schoolTerms)) return false;
      if (!dateStr) return debtTimeFilter === 'all';
      if (debtTimeFilter === 'today') return dateStr === todayStr;
      if (debtTimeFilter === 'week') return dateStr >= mondayStr && dateStr <= sundayStr;
      if (debtTimeFilter === 'month') return dateStr.startsWith(thisMonthStr);
      if (debtTimeFilter === 'year') return dateStr.startsWith(thisYearStr);
      if (debtTimeFilter === 'custom-year') return dateStr.startsWith(debtSelectedYear);
      if (debtTimeFilter === 'custom') return dateStr === debtCustomFilterDate;
      return true;
    });
  }, [isSchoolMode, schoolStudentRecords, debtTimeFilter, debtSelectedYear, debtCustomFilterDate, activeSchoolTerm, schoolTerms]);

  const schoolFeeTotals = useMemo(() => {
    const directBilled = timeFilteredDebts.reduce((sum, d) => sum + d.amount, 0);
    const ledgerBilled = timeFilteredSchoolStudents.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const ledgerPaid = timeFilteredSchoolStudents.reduce((sum, r) => sum + (Number(r.amountPaid) || 0), 0);
    const ledgerBalance = timeFilteredSchoolStudents.reduce(
      (sum, r) => sum + Math.max(0, (Number(r.amount) || 0) - (Number(r.amountPaid) || 0)),
      0
    );
    return {
      totalFees: directBilled + ledgerBilled,
      paidFees: totalRecoveredDebts + ledgerPaid,
      balanceFees: totalOutstandingDebts + ledgerBalance,
    };
  }, [timeFilteredDebts, timeFilteredSchoolStudents, totalRecoveredDebts, totalOutstandingDebts]);

  const totalFeeRecordsCount = timeFilteredDebts.length + timeFilteredSchoolStudents.length;

  const unpaidFeeRecordsCount = useMemo(() => {
    const directUnpaid = timeFilteredDebts.filter((d) => d.status !== 'paid').length;
    const schoolUnpaid = timeFilteredSchoolStudents.filter((r) => {
      const tot = Number(r.amount) || 0;
      const paid = Number(r.amountPaid) || 0;
      return Math.max(0, tot - paid) > 0;
    }).length;
    return directUnpaid + schoolUnpaid;
  }, [timeFilteredDebts, timeFilteredSchoolStudents]);

  const paidFeeRecordsCount = totalFeeRecordsCount - unpaidFeeRecordsCount;

  const filteredSchoolStudents = useMemo(() => {
    return timeFilteredSchoolStudents.filter((r) => {
      const tot = Number(r.amount) || 0;
      const paid = Number(r.amountPaid) || 0;
      const bal = Math.max(0, tot - paid);
      const isSettled = tot > 0 && bal <= 0;
      if (debtStatusFilter === 'unpaid' && isSettled) return false;
      if (debtStatusFilter === 'paid' && !isSettled) return false;
      if (debtSearchQuery.trim()) {
        const q = debtSearchQuery.toLowerCase();
        const matchName = (r.title || '').toLowerCase().includes(q);
        const matchSubtitle = (r.subtitle || '').toLowerCase().includes(q);
        if (!matchName && !matchSubtitle) return false;
      }
      return true;
    });
  }, [timeFilteredSchoolStudents, debtStatusFilter, debtSearchQuery]);

  const handleSaveStudentFeePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingStudentFeeRecord) return;
    const payVal = parseFloat(studentFeePayInput);
    if (isNaN(payVal) || payVal <= 0) {
      showToast('Please enter a valid payment amount');
      return;
    }
    const totalFee = Number(payingStudentFeeRecord.amount) || 0;
    const prevPaid = Number(payingStudentFeeRecord.amountPaid) || 0;
    const nextPaid = prevPaid + payVal;
    const nextStatus =
      totalFee > 0 && nextPaid >= totalFee
        ? 'Paid Full'
        : nextPaid > 0
        ? 'Partial Fee'
        : payingStudentFeeRecord.status || 'Pending';

    StorageService.saveSectorRecord({
      ...payingStudentFeeRecord,
      amountPaid: nextPaid,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
    setPayingStudentFeeRecord(null);
    setStudentFeePayInput('');
    refreshData();
    showToast(`Recorded fee payment for ${payingStudentFeeRecord.title}`);
  };

  const handleSaveEditedStudentFee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudentFeeRecord) return;
    const baseTuition = Math.max(0, parseFloat(editStudentFeeTotal) || 0);
    const validExtras: AdditionalFeeItem[] = editStudentAdditionalFees
      .map((f) => ({
        id: f.id,
        label: f.label.trim() || 'Additional Fee',
        amount: Math.max(0, parseFloat(f.amount) || 0),
      }))
      .filter((f) => f.amount > 0);
    const extrasSum = validExtras.reduce((sum, f) => sum + f.amount, 0);
    const tot = baseTuition + extrasSum;
    if (isNaN(tot) || tot < 0) {
      showToast('Please enter a valid total fee amount');
      return;
    }
    const paid = parseFloat(editStudentFeePaid);
    const paidVal = !isNaN(paid) && paid >= 0 ? Math.min(tot, paid) : 0;

    const updated: SectorRecord = {
      ...editingStudentFeeRecord,
      title: editStudentFeeName.trim() || editingStudentFeeRecord.title,
      subtitle: editStudentFeeClass.trim() || undefined,
      amount: tot,
      amountPaid: paidVal,
      additionalFees: validExtras.length > 0 ? validExtras : undefined,
      updatedAt: new Date().toISOString(),
    };
    StorageService.saveSectorRecord(updated);
    showToast(`Fee record for ${updated.title} updated successfully!`);
    setEditingStudentFeeRecord(null);
    setEditStudentAdditionalFees([]);
    refreshData();
  };

  const handleSaveDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtCustomerName.trim()) {
      showToast(isSchoolMode ? 'Please enter student name' : isServicesMode ? 'Please enter client name' : 'Please enter customer name');
      return;
    }
    if (!debtProductTaken.trim()) {
      showToast(
        isSchoolMode
          ? 'Please specify the fee type or term'
          : isServicesMode
            ? 'Please enter the service or reason for debt'
            : 'Please specify the product taken'
      );
      return;
    }
    const validAdditionalFees: AdditionalFeeItem[] = isSchoolMode
      ? debtAdditionalFees
          .map((f) => ({
            id: f.id,
            label: f.label.trim() || 'Additional Fee',
            amount: Math.max(0, parseFloat(f.amount) || 0),
          }))
          .filter((f) => f.amount > 0)
      : [];
    const additionalTotal = validAdditionalFees.reduce((sum, f) => sum + f.amount, 0);
    const baseAmount = Math.max(0, parseFloat(debtAmount) || 0);
    const amount = baseAmount + additionalTotal;
    if (isNaN(amount) || amount <= 0) {
      showToast('Please enter a valid amount');
      return;
    }
    const rawPaid = parseFloat(debtPaidAmount);
    const paidVal = !isNaN(rawPaid) && rawPaid > 0 ? Math.min(amount, rawPaid) : 0;
    const resolvedStatus: 'unpaid' | 'partial' | 'paid' =
      paidVal >= amount ? 'paid' : paidVal > 0 ? 'partial' : 'unpaid';

    if (editingDebtId) {
      const existingDebt = debts.find((d) => d.id === editingDebtId);
      const useExplicitPaid = debtPaidAmount.trim() !== '';
      const nextPaid = useExplicitPaid ? paidVal : (existingDebt?.paidAmount || 0);
      const nextStatus: 'unpaid' | 'partial' | 'paid' =
        nextPaid >= amount ? 'paid' : nextPaid > 0 ? 'partial' : 'unpaid';
      StorageService.updateInventoryDebt(editingDebtId, {
        customerName: debtCustomerName.trim(),
        phone: debtPhone.trim(),
        productId: !isSchoolMode && !isServicesMode ? selectedProductForDebt?.id : undefined,
        productTaken: debtProductTaken.trim(),
        quantity: isServicesMode ? 1 : (debtQuantity || 1),
        unitId: !isSchoolMode && !isServicesMode ? activeDebtUnit?.id : undefined,
        unitName:
          !isSchoolMode && !isServicesMode
            ? activeDebtUnit?.unitName || (selectedProductForDebt ? getProductBaseUnit(selectedProductForDebt) : undefined)
            : undefined,
        conversionToBase:
          !isSchoolMode && !isServicesMode
            ? activeDebtUnit?.conversionToBase || (selectedProductForDebt ? 1 : undefined)
            : undefined,
        size: isServicesMode ? undefined : (debtSize.trim() || undefined),
        color: isServicesMode ? undefined : (debtColor.trim() || undefined),
        amount,
        paidAmount: nextPaid,
        additionalFees: validAdditionalFees.length > 0 ? validAdditionalFees : undefined,
        status: nextStatus,
        description: debtDescription.trim() || undefined,
        categoryId: isServicesMode ? undefined : (debtCategoryId || undefined),
        date: debtDate,
        dueDate: debtDueDate || undefined,
      });
      showToast(
        isSchoolMode
          ? `Fee record for ${debtCustomerName} updated!`
          : `Debt record for ${debtCustomerName} updated & saved to Cloud Storage!`
      );
      setEditingDebtId(null);
      setShowDebtForm(false);
    } else {
      StorageService.recordInventoryDebt({
        customerName: debtCustomerName.trim(),
        phone: debtPhone.trim(),
        productId: !isSchoolMode && !isServicesMode ? selectedProductForDebt?.id : undefined,
        productTaken: debtProductTaken.trim(),
        quantity: isServicesMode ? 1 : (debtQuantity || 1),
        unitId: !isSchoolMode && !isServicesMode ? activeDebtUnit?.id : undefined,
        unitName:
          !isSchoolMode && !isServicesMode
            ? activeDebtUnit?.unitName || (selectedProductForDebt ? getProductBaseUnit(selectedProductForDebt) : undefined)
            : undefined,
        conversionToBase:
          !isSchoolMode && !isServicesMode
            ? activeDebtUnit?.conversionToBase || (selectedProductForDebt ? 1 : undefined)
            : undefined,
        size: isServicesMode ? undefined : (debtSize.trim() || undefined),
        color: isServicesMode ? undefined : (debtColor.trim() || undefined),
        amount,
        additionalFees: validAdditionalFees.length > 0 ? validAdditionalFees : undefined,
        description: debtDescription.trim() || undefined,
        categoryId: isServicesMode ? undefined : (debtCategoryId || undefined),
        date: debtDate,
        dueDate: debtDueDate || undefined,
        status: resolvedStatus,
        paidAmount: paidVal,
        settledAt: resolvedStatus === 'paid' ? new Date().toISOString() : undefined,
        payments: paidVal > 0 ? [{ amount: paidVal, date: new Date().toISOString() }] : [],
      });
      showToast(
        isSchoolMode
          ? `Fee record for ${debtCustomerName} saved!`
          : `Debt for ${debtCustomerName} recorded & saved to Cloud Storage!`
      );
      setShowDebtForm(false);
    }
    AdMobService.showInterstitial('debt_recorded');

    // Reset form
    setDebtCustomerName('');
    setDebtPhone('');
    setDebtProductTaken('');
    setSelectedProductForDebt(null);
    setDebtUnitId('');
    setShowDebtUnitsSection(false);
    setDebtQuantity(1);
    setDebtSize('');
    setDebtColor('');
    setDebtAmount('');
    setDebtPaidAmount('');
    setDebtAdditionalFees([]);
    setDebtDescription('');
    setDebtCategoryId('');
    setShowDebtCategoryInput(false);
    setDebtQuickCategoryName('');
    setDebtDate(new Date().toISOString().split('T')[0]);
    setDebtDueDate('');
    refreshData();
  };

  const startEditDebt = (debt: InventoryDebt) => {
    const existingExtras = (debt.additionalFees || []).map((f) => ({
      id: f.id,
      label: f.label,
      amount: String(f.amount || ''),
    }));
    const extrasSum = (debt.additionalFees || []).reduce((sum, f) => sum + (Number(f.amount) || 0), 0);
    const baseAmt = Math.max(0, (Number(debt.amount) || 0) - extrasSum);
    const linkedProd =
      (debt.productId ? products.find((p) => p.id === debt.productId) : undefined) ||
      products.find((p) => p.name.toLowerCase() === (debt.productTaken || '').trim().toLowerCase()) ||
      null;

    setEditingDebtId(debt.id);
    setShowDebtForm(true);
    setDebtCustomerName(debt.customerName);
    setDebtPhone(debt.phone || '');
    setDebtProductTaken(debt.productTaken || '');
    setSelectedProductForDebt(linkedProd);
    setDebtUnitId(debt.unitId || '');
    setShowDebtUnitsSection(Boolean(linkedProd));
    setDebtQuantity(debt.quantity || 1);
    setDebtSize(debt.size || '');
    setDebtColor(debt.color || '');
    setDebtAmount(String(baseAmt));
    setDebtPaidAmount(debt.paidAmount !== undefined ? String(debt.paidAmount) : '');
    setDebtAdditionalFees(existingExtras);
    setDebtDescription(debt.description || '');
    setDebtCategoryId(debt.categoryId || '');
    setShowDebtCategoryInput(false);
    setDebtQuickCategoryName('');
    setDebtDate(debt.date || new Date().toISOString().split('T')[0]);
    setDebtDueDate(debt.dueDate || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditDebt = () => {
    setEditingDebtId(null);
    setShowDebtForm(false);
    setDebtCustomerName('');
    setDebtPhone('');
    setDebtProductTaken('');
    setSelectedProductForDebt(null);
    setDebtUnitId('');
    setShowDebtUnitsSection(false);
    setDebtQuantity(1);
    setDebtSize('');
    setDebtColor('');
    setDebtAmount('');
    setDebtPaidAmount('');
    setDebtAdditionalFees([]);
    setDebtDescription('');
    setDebtCategoryId('');
    setShowDebtCategoryInput(false);
    setDebtQuickCategoryName('');
    setDebtDate(new Date().toISOString().split('T')[0]);
    setDebtDueDate('');
    setDebtStockPickerOpen(false);
    setDebtStockSearchQuery('');
  };

  const handleDeleteDebt = (id: string, name: string) => {
    const actor = StorageService.getActiveActorContext();
    if (!actor.isOwner && !StorageService.hasCurrentActorPermission('deleteDebts')) {
      showToast('Permission required: Delete Debts Records');
      return;
    }
    showConfirm(
      'Confirm Deletion',
      `Delete debt record for "${name}"?`,
      () => {
        StorageService.deleteInventoryDebt(id);
        refreshData();
        showToast('Debt record deleted.');
      }
    );
  };

  const handleToggleDebtStatus = (debt: InventoryDebt) => {
    if (debt.status === 'paid') {
      StorageService.updateInventoryDebt(debt.id, {
        status: 'unpaid',
        paidAmount: 0,
        settledAt: undefined,
        payments: []
      });
      refreshData();
      showToast(`Marked ${debt.customerName}'s debt as UNPAID and cleared payment history.`);
    } else {
      setDebtToSettle(debt);
      setSettleType('full');
      setPartialAmount('');
      setSettleDebtModalOpen(true);
    }
  };

  const submitDebtSettlement = () => {
    if (!debtToSettle) return;
    
    const now = new Date().toISOString();
    const currentPayments = debtToSettle.payments || [];
    
    if (settleType === 'full') {
      const remainingAmount = Math.max(0, debtToSettle.amount - (debtToSettle.paidAmount || 0));
      const newPayment = { amount: remainingAmount, date: now };
      
      StorageService.updateInventoryDebt(debtToSettle.id, {
        status: 'paid',
        paidAmount: debtToSettle.amount,
        settledAt: now,
        payments: [...currentPayments, newPayment]
      });
      refreshData();
      showToast(`Marked ${debtToSettle.customerName}'s debt as fully PAID & synced to Cloud Storage!`);
    } else {
      const pAmt = parseFloat(partialAmount) || 0;
      if (pAmt <= 0) {
        showToast('Please enter a valid partial amount.');
        return;
      }
      
      const newPayment = { amount: pAmt, date: now };
      const currentPaid = debtToSettle.paidAmount || 0;
      const newPaidTotal = currentPaid + pAmt;
      const remaining = debtToSettle.amount - newPaidTotal;
      
      if (remaining <= 0) {
        StorageService.updateInventoryDebt(debtToSettle.id, {
          status: 'paid',
          paidAmount: debtToSettle.amount,
          settledAt: now,
          payments: [...currentPayments, newPayment]
        });
        refreshData();
        showToast(`Marked ${debtToSettle.customerName}'s debt as fully PAID & synced to Cloud Storage!`);
      } else {
        StorageService.updateInventoryDebt(debtToSettle.id, {
          paidAmount: newPaidTotal,
          status: 'partial',
          payments: [...currentPayments, newPayment]
        });
        refreshData();
        showToast(`Recorded payment of ${currency} ${pAmt.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} for ${debtToSettle.customerName} & synced to Cloud Storage!`);
      }
    }
    setSettleDebtModalOpen(false);
    setDebtToSettle(null);
  };

  const handleSendDebtReminderWhatsApp = (debt: InventoryDebt) => {
    let cleanPhone = (debt.phone || '').replace(/[^0-9+]/g, '');
    if (cleanPhone.startsWith('0')) {
      cleanPhone = '256' + cleanPhone.substring(1);
    } else if (cleanPhone.startsWith('+')) {
      cleanPhone = cleanPhone.substring(1);
    }

    const remainingAmount = Math.max(0, debt.amount - (debt.paidAmount || 0));
    const formattedDate = debt.date ? new Date(debt.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'recently';
    const formattedDueDate = debt.dueDate ? new Date(debt.dueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    
    const reminderText = `Hello ${debt.customerName},\n\nThis is a friendly reminder from *${business.name || 'our shop'}* regarding the pending balance of *${currency} ${remainingAmount.toLocaleString()}* for *${debt.productTaken}* taken on ${formattedDate}.${formattedDueDate ? `\nPayment Due Date: ${formattedDueDate}` : ''}\n\n*Payment Details:*\n${business.mobileMoneyMerchant ? `• Mobile Money: ${business.mobileMoneyMerchant} (${business.mobileMoneyName || ''})\n` : ''}${business.bankAccountNumber ? `• Bank: ${business.bankName || ''} - A/C: ${business.bankAccountNumber}\n` : ''}${business.phone ? `• Contact: ${business.phone}\n` : ''}\nKindly clear the balance at your earliest convenience. Thank you!`;

    if (cleanPhone) {
      window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(reminderText)}`, '_blank');
    } else {
      navigator.clipboard?.writeText(reminderText);
      showToast('Debtor phone missing. Reminder message copied to clipboard!');
    }
  };

  const handleDeleteSale = (id: string) => {
    const actor = StorageService.getActiveActorContext();
    if (!actor.isOwner && !StorageService.hasCurrentActorPermission('deleteSales')) {
      showToast('Permission required: Delete Sales Records');
      return;
    }
    if (id.startsWith('staff_')) {
      const staffSaleId = id.replace('staff_', '');
      showConfirm(
        'Confirm Deletion',
        'Delete this staff sale record?',
        () => {
          StorageService.deleteStaffSale(staffSaleId);
          refreshData();
          showToast('Staff sale record removed.');
        }
      );
      return;
    }
    showConfirm(
      'Confirm Deletion',
      'Delete this sale record? (Stock will be restored to inventory)',
      () => {
        StorageService.deleteInventorySale(id, true);
        refreshData();
        showToast('Sale removed and stock restored.');
      }
    );
  };

  /* -------------------------------------------------------------------------- */
  /* TAB 3: STOCK STATE & MULTI-UNIT MODALS                                     */
  /* -------------------------------------------------------------------------- */
  const [stockSearch, setStockSearch] = useState<string>('');
  const [stockFilter, setStockFilter] = useState<'all' | 'in-stock' | 'low' | 'out'>('all');
  const [restockModalProduct, setRestockModalProduct] = useState<InventoryProduct | null>(null);
  const [restockQtyInput, setRestockQtyInput] = useState<number>(1);
  const [restockUnitId, setRestockUnitId] = useState<string>('');
  const [restockSupplierId, setRestockSupplierId] = useState<string>('');
  const [restockUnitCost, setRestockUnitCost] = useState<string>('');
  const [restockBatchNumber, setRestockBatchNumber] = useState<string>('');
  const [restockMfgDate, setRestockMfgDate] = useState<string>('');
  const [restockExpiryDate, setRestockExpiryDate] = useState<string>('');
  const [restockNotes, setRestockNotes] = useState<string>('');
  const [showQuickSupplierAdd, setShowQuickSupplierAdd] = useState<boolean>(false);
  const [quickSupName, setQuickSupName] = useState<string>('');
  const [quickSupPhone, setQuickSupPhone] = useState<string>('');

  const [sellModalProduct, setSellModalProduct] = useState<InventoryProduct | null>(null);
  const [sellQtyInput, setSellQtyInput] = useState<number>(1);
  const [sellUnitId, setSellUnitId] = useState<string>('');
  const [sellTotalPriceInput, setSellTotalPriceInput] = useState<string>('');
  const [sellModalServedByWorkerId, setSellModalServedByWorkerId] = useState<string>('');

  // Adjust / Return / Damaged / Loss Modal
  const [adjustModalProduct, setAdjustModalProduct] = useState<InventoryProduct | null>(null);
  const [adjustType, setAdjustType] = useState<'return' | 'damage' | 'loss' | 'adjustment'>('return');
  const [adjustDirection, setAdjustDirection] = useState<'add' | 'deduct' | 'set'>('add');
  const [adjustUnitId, setAdjustUnitId] = useState<string>('');
  const [adjustQty, setAdjustQty] = useState<string>('1');
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjustPartyName, setAdjustPartyName] = useState<string>('');

  // Stock Movements / Purchases / Suppliers Hub Modal
  const [showHistoryHubModal, setShowHistoryHubModal] = useState<boolean>(false);
  const [historyHubTab, setHistoryHubTab] = useState<'movements' | 'purchases' | 'suppliers'>('movements');
  const [historySearch, setHistorySearch] = useState<string>('');
  const [newSupplierName, setNewSupplierName] = useState<string>('');
  const [newSupplierPhone, setNewSupplierPhone] = useState<string>('');
  const [newSupplierAddress, setNewSupplierAddress] = useState<string>('');
  const [newSupplierNotes, setNewSupplierNotes] = useState<string>('');

  const openRestockModal = (prod: InventoryProduct, preferredUnit?: ProductUnitConfig) => {
    const norm = normalizeProductUnits(prod);
    const defaultPurchUnit =
      preferredUnit ||
      norm.unitConfigs.find((u) => u.isPurchaseDefault) ||
      norm.unitConfigs.find((u) => u.unitName.toLowerCase() === norm.purchaseUnit.toLowerCase()) ||
      norm.unitConfigs[0];
    setRestockModalProduct(prod);
    setRestockUnitId(defaultPurchUnit.id);
    setRestockQtyInput(1);
    setRestockUnitCost(String(getUnitCost(prod, defaultPurchUnit)));
    setRestockSupplierId('');
    setRestockBatchNumber(`B-${Date.now().toString().slice(-6)}`);
    setRestockMfgDate('');
    setRestockExpiryDate(new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10));
    setRestockNotes('');
    setShowQuickSupplierAdd(false);
  };

  const openSellModal = (prod: InventoryProduct, preferredUnit?: ProductUnitConfig) => {
    const unit = preferredUnit || getDefaultSellingUnit(prod);
    setSellModalProduct(prod);
    setSellUnitId(unit.id);
    setSellQtyInput(1);
    setSellTotalPriceInput(String(getUnitSellingPrice(prod, unit)));
    setSellModalServedByWorkerId('');
  };

  const openAdjustModal = (prod: InventoryProduct) => {
    const unit = getDefaultSellingUnit(prod);
    setAdjustModalProduct(prod);
    setAdjustType('return');
    setAdjustDirection('add');
    setAdjustUnitId(unit.id);
    setAdjustQty('1');
    setAdjustReason('');
    setAdjustPartyName('');
  };

  // Desktop USB/Bluetooth HID Barcode Scanner integration for Stock & Sales tabs
  useUsbBarcodeScanner({
    enabled:
      currentCategory === 'products' &&
      (activeTab === 'stock' || activeTab === 'sales') &&
      !isAddProductBarcodeScannerOpen &&
      !isSaleBarcodeScannerOpen &&
      !isDebtBarcodeScannerOpen &&
      !restockModalProduct &&
      !sellModalProduct &&
      !adjustModalProduct &&
      !editingSale &&
      !showHistoryHubModal,
    onScan: (code) => {
      const found = findProductAndUnitByBarcode(products, code);
      if (activeTab === 'sales') {
        if (found) {
          handleSelectProductForSale(found.product, found.matchedUnit);
          showToast(`Scanned "${found.product.name}" (${found.matchedUnit.unitName})`);
        } else {
          setSelectedProductForSale(null);
          setSaleItemId(code);
          setSaleSearchQuery((prev) => (prev.trim() ? prev : `Barcode #${code}`));
          setShowSaleForm(true);
          showToast(`Scanned unknown barcode #${code}`);
        }
      } else if (activeTab === 'stock') {
        if (showAddProductInline) {
          if (unitBarcodeScanTargetId) {
            setUnitConfigs((prev) =>
              prev.map((u) => (u.id === unitBarcodeScanTargetId ? { ...u, barcode: code } : u))
            );
            setUnitBarcodeScanTargetId(null);
            showToast(`Unit barcode ${code} filled!`);
          } else {
            setItemId(code);
            showToast(`Barcode ${code} filled into Item ID`);
          }
        } else if (found) {
          if (found.product.quantity > 0 || allowNegativeInventory || found.product.allowNegativeStock) {
            openSellModal(found.product, found.matchedUnit);
            showToast(`Quick Sell: ${found.product.name} (${found.matchedUnit.unitName})`);
          } else {
            openRestockModal(found.product, found.matchedUnit);
            showToast(`Out of stock: Restocking ${found.product.name}`);
          }
        } else {
          setEditingProductId(null);
          resetUnitFormState();
          setShowAddProductInline(true);
          setItemId(code);
          showToast(`New barcode ${code} ready to add`);
        }
      }
    },
  });

  const yearFilteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (isSchoolMode && activeSchoolTerm !== 'all') {
        const pDate = p.createdAt ? p.createdAt.slice(0, 10) : '';
        if (!isDateInSchoolTerm(pDate, activeSchoolTerm, schoolTerms)) return false;
      }
      if (stockYearFilter !== 'all') {
        if (!matchesYearFilter(stockYearFilter, p.createdAt, p.updatedAt)) return false;
      }
      return true;
    });
  }, [products, stockYearFilter, isSchoolMode, activeSchoolTerm, schoolTerms]);

  const stockAnalytics = useMemo(() => {
    let totalItems = 0;
    let totalCostValue = 0;
    let totalRetailValue = 0;

    yearFilteredProducts.forEach((p) => {
      const val = getProductStockValuation(p);
      totalItems = roundStockQty(totalItems + val.baseQty);
      totalCostValue = roundCurrency(totalCostValue + val.totalCostValue);
      totalRetailValue = roundCurrency(totalRetailValue + val.totalRetailValue);
    });

    return {
      totalItems,
      totalCostValue,
      totalRetailValue,
      potentialProfit: roundCurrency(totalRetailValue - totalCostValue),
    };
  }, [yearFilteredProducts]);

  const stockLowCount = useMemo(
    () => yearFilteredProducts.filter((p) => p.quantity > 0 && p.quantity < 5).length,
    [yearFilteredProducts]
  );

  const stockOutCount = useMemo(
    () => yearFilteredProducts.filter((p) => p.quantity <= 0).length,
    [yearFilteredProducts]
  );

  const filteredProducts = useMemo(() => {
    return yearFilteredProducts.filter((p) => {
      const q = stockSearch.trim().toLowerCase();
      const matchUnitBarcode =
        Array.isArray(p.unitConfigs) &&
        p.unitConfigs.some(
          (u) =>
            (u.barcode && u.barcode.toLowerCase().includes(q)) ||
            u.unitName.toLowerCase().includes(q)
        );
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.itemId.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        matchUnitBarcode;
      if (!matchSearch) return false;

      // Filter by stock level status
      if (stockFilter === 'in-stock' && p.quantity <= 0) return false;
      if (stockFilter === 'low' && (p.quantity <= 0 || p.quantity >= 5)) return false;
      if (stockFilter === 'out' && p.quantity > 0) return false;

      // Filter by productCategoryFilter
      if (productCategoryFilter !== 'all') {
        const itemCatId = p.categoryId || '';
        if (itemCatId !== productCategoryFilter) return false;
      }

      return true;
    });
  }, [yearFilteredProducts, stockSearch, stockFilter, productCategoryFilter]);

  const handleConfirmRestock = () => {
    if (!restockModalProduct || restockQtyInput <= 0) return;
    const norm = normalizeProductUnits(restockModalProduct);
    const chosenUnit = norm.unitConfigs.find((u) => u.id === restockUnitId) || norm.unitConfigs[0];
    const supplier = suppliers.find((s) => s.id === restockSupplierId);
    const unitCostVal = Math.max(0, parseFloat(restockUnitCost) || getUnitCost(restockModalProduct, chosenUnit));

    const res = StorageService.recordStockPurchase({
      productId: restockModalProduct.id,
      supplierId: supplier?.id,
      supplierName: supplier?.name,
      unitId: chosenUnit.id,
      unitName: chosenUnit.unitName,
      quantityInUnit: roundStockQty(restockQtyInput),
      conversionToBase: chosenUnit.conversionToBase,
      unitCost: unitCostVal,
      batchNumber: restockBatchNumber.trim() || undefined,
      manufacturingDate: restockMfgDate || undefined,
      expiryDate: restockExpiryDate || undefined,
      notes: restockNotes.trim() || undefined,
      updateProductPurchaseCost: unitCostVal > 0,
    });

    if (!res.success) {
      showToast(res.error || 'Could not record purchase.');
      return;
    }

    refreshData();
    const addedBase = toBaseUnits(restockQtyInput, chosenUnit.conversionToBase);
    showToast(
      `Received +${formatQtyNumber(restockQtyInput)} ${chosenUnit.unitName} (${formatQtyNumber(addedBase)} ${norm.baseUnit}) for ${restockModalProduct.name}!`
    );
    setRestockModalProduct(null);
  };

  const handleConfirmSell = () => {
    if (!sellModalProduct || sellQtyInput <= 0) return;
    const units = getSellableUnits(sellModalProduct);
    const chosenUnit = units.find((u) => u.id === sellUnitId) || getDefaultSellingUnit(sellModalProduct);
    const avail = StorageService.validateSaleStockAvailability(
      sellModalProduct.id,
      sellQtyInput,
      chosenUnit.conversionToBase
    );
    if (!avail.ok) {
      showToast(avail.error || 'Not enough items in stock!');
      return;
    }

    const totalPrice = parseFloat(sellTotalPriceInput);
    const effectiveTotal =
      Number.isFinite(totalPrice) && totalPrice >= 0
        ? roundCurrency(totalPrice)
        : roundCurrency(getUnitSellingPrice(sellModalProduct, chosenUnit) * sellQtyInput);
    const costPerBaseUnit = getCostPerBaseUnit(sellModalProduct);
    const baseUnitsDeducted = toBaseUnits(sellQtyInput, chosenUnit.conversionToBase);
    const profit = roundCurrency(effectiveTotal - baseUnitsDeducted * costPerBaseUnit);

    const servedWorker = sellModalServedByWorkerId
      ? workers.find((w) => w.id === sellModalServedByWorkerId)
      : undefined;

    StorageService.recordInventorySale({
      productId: sellModalProduct.id,
      itemId: chosenUnit.barcode || sellModalProduct.itemId,
      productName: sellModalProduct.name,
      quantity: roundStockQty(sellQtyInput),
      unitId: chosenUnit.id,
      unitName: chosenUnit.unitName,
      conversionToBase: chosenUnit.conversionToBase,
      baseUnitsDeducted,
      costPerBaseUnit,
      costPrice: roundCurrency(costPerBaseUnit * chosenUnit.conversionToBase),
      sellingPrice: roundCurrency(effectiveTotal / sellQtyInput),
      totalPrice: effectiveTotal,
      profit,
      servedByWorkerId: servedWorker?.id || undefined,
      servedByName: servedWorker?.name || undefined,
      date: new Date().toISOString().split('T')[0],
    });
    refreshData();
    showToast(`${formatQtyNumber(sellQtyInput)} ${chosenUnit.unitName} of ${sellModalProduct.name} sold!`);
    setSellModalProduct(null);
    setSellModalServedByWorkerId('');
  };

  const handleConfirmAdjustStock = () => {
    if (!adjustModalProduct) return;
    const qtyNum = parseFloat(adjustQty);
    if (!Number.isFinite(qtyNum) || (adjustDirection !== 'set' && qtyNum <= 0) || (adjustDirection === 'set' && qtyNum < 0)) {
      showToast('Enter a valid quantity.');
      return;
    }
    const norm = normalizeProductUnits(adjustModalProduct);
    const chosenUnit = norm.unitConfigs.find((u) => u.id === adjustUnitId) || norm.unitConfigs[0];

    const res = StorageService.recordStockAdjustment({
      productId: adjustModalProduct.id,
      type: adjustType,
      direction: adjustType === 'return' ? 'add' : adjustType === 'damage' || adjustType === 'loss' ? 'deduct' : adjustDirection,
      unitName: chosenUnit.unitName,
      unitQuantity: roundStockQty(qtyNum),
      conversionToBase: chosenUnit.conversionToBase,
      reason: adjustReason.trim() || undefined,
      partyName: adjustPartyName.trim() || undefined,
    });

    if (!res.success) {
      showToast(res.error || 'Could not update stock.');
      return;
    }
    refreshData();
    showToast(
      `Stock updated for ${adjustModalProduct.name}: ${formatInventoryStockLabel(adjustModalProduct, stockDisplayMode, res.stockAfterBase)}`
    );
    setAdjustModalProduct(null);
  };

  const handleDeleteProduct = (id: string, prodName: string) => {
    const actor = StorageService.getActiveActorContext();
    if (!actor.isOwner && !StorageService.hasCurrentActorPermission('deleteStock')) {
      showToast('Permission required: Delete Stock Items');
      return;
    }
    showConfirm(
      'Confirm Deletion',
      `Are you sure you want to delete "${prodName}" from inventory?`,
      () => {
        const prod = StorageService.getInventoryProducts().find((p) => p.id === id);
        StorageService.deleteInventoryProduct(id);
        if (StorageService.getAuthSession()?.sessionToken) {
          CloudflareService.deleteProductInD1(id).catch(() => {});
          if (prod?.image && (prod.image.includes('/api/files/') || prod.image.startsWith('http'))) {
            CloudflareService.deleteFile(prod.image).catch(() => {});
          }
          if (CloudflareService.shouldAutoSyncData()) {
            CloudflareService.syncAllToCloudflare().catch(() => {});
          }
        }
        refreshData();
        showToast('Product deleted.');
      }
    );
  };

  const handleCreateProductCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductCategoryName.trim()) {
      showToast('Please enter a category name');
      return;
    }
    const exists = productCategories.some(
      (c) => c.name.toLowerCase() === newProductCategoryName.trim().toLowerCase()
    );
    if (exists) {
      showToast('Category already exists.');
      return;
    }

    const created = StorageService.addProductCategory(newProductCategoryName.trim(), newProductCategoryColor);
    setNewProductCategoryName('');
    setShowProductCategoryForm(false);
    refreshData();
    showToast(`Category "${created.name}" created & saved to Cloud Storage!`);
  };

  const handleDeleteProductCategory = (id: string, name: string) => {
    const actor = StorageService.getActiveActorContext();
    if (!actor.isOwner && !StorageService.hasCurrentActorPermission('deleteStock')) {
      showToast('Permission required: Delete Stock Categories');
      return;
    }
    showConfirm(
      'Delete Category',
      `Are you sure you want to delete "${name}"? Products in this category will become Uncategorized.`,
      () => {
        StorageService.deleteProductCategory(id);
        if (productCategoryFilter === id) {
          setProductCategoryFilter('all');
        }
        refreshData();
        showToast('Category deleted.');
      }
    );
  };

  /* -------------------------------------------------------------------------- */
  /* TAB 6: SHOPPING LIST STATE & HANDLERS                                      */
  /* -------------------------------------------------------------------------- */
  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) {
      showToast('Please enter a category name');
      return;
    }
    const exists = shoppingCategories.some(
      (c) => c.name.toLowerCase() === newCategoryName.trim().toLowerCase()
    );
    if (exists) {
      showToast('Category already exists.');
      return;
    }

    const created = StorageService.addShoppingCategory(newCategoryName.trim(), newCategoryColor);
    setNewCategoryName('');
    setShowNewCategoryInline(false);
    refreshData();
    setShoppingItemCategoryId(created.id);
    showToast(`Category "${created.name}" created & saved to Cloud Storage!`);
  };

  const handleDeleteCategory = (id: string, name: string) => {
    showConfirm(
      'Delete Category',
      `Delete category "${name}"? Items in this category will become uncategorized.`,
      () => {
        StorageService.deleteShoppingCategory(id);
        refreshData();
        if (shoppingCategoryFilter === id) {
          setShoppingCategoryFilter('all');
        }
        if (shoppingItemCategoryId === id) {
          setShoppingItemCategoryId('');
        }
        showToast(`Category "${name}" deleted.`);
      }
    );
  };

  const handleSaveShoppingItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shoppingItemName.trim()) {
      showToast('Please enter item name');
      return;
    }
    const qty = shoppingItemQty.trim() || '1';
    const estPrice = parseFloat(shoppingItemEstPrice) || undefined;

    if (editingShoppingId) {
      StorageService.updateShoppingListItem(editingShoppingId, {
        name: shoppingItemName.trim(),
        quantity: qty,
        size: shoppingItemSize.trim() || undefined,
        color: shoppingItemColor.trim() || undefined,
        estimatedPrice: estPrice,
        notes: shoppingItemNotes.trim() || undefined,
        categoryId: shoppingItemCategoryId || undefined,
      });
      showToast('Shopping item updated & saved to Cloud Storage!');
    } else {
      StorageService.addShoppingListItem({
        name: shoppingItemName.trim(),
        quantity: qty,
        size: shoppingItemSize.trim() || undefined,
        color: shoppingItemColor.trim() || undefined,
        estimatedPrice: estPrice,
        notes: shoppingItemNotes.trim() || undefined,
        categoryId: shoppingItemCategoryId || undefined,
      });
      showToast('Item added to shopping list & saved to Cloud Storage!');
    }
    AdMobService.showInterstitial('shopping_item_saved');

    cancelEditShoppingItem();
    refreshData();
  };

  const startEditShoppingItem = (item: ShoppingListItem) => {
    setEditingShoppingId(item.id);
    setShowShoppingForm(true);
    setShoppingItemName(item.name);
    setShoppingItemQty(item.quantity);
    setShoppingItemSize(item.size || '');
    setShoppingItemColor(item.color || '');
    setShoppingItemEstPrice(item.estimatedPrice !== undefined ? String(item.estimatedPrice) : '');
    setShoppingItemNotes(item.notes || '');
    setShoppingItemCategoryId(item.categoryId || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditShoppingItem = () => {
    setEditingShoppingId(null);
    setShowShoppingForm(false);
    setShoppingItemName('');
    setShoppingItemQty('');
    setShoppingItemSize('');
    setShoppingItemColor('');
    setShoppingItemEstPrice('');
    setShoppingItemNotes('');
    setShoppingItemCategoryId('');
    setShowNewCategoryInline(false);
    setNewCategoryName('');
  };

  const handleDeleteShoppingItem = (id: string, name: string) => {
    showConfirm(
      'Confirm Deletion',
      `Remove "${name}" from your shopping list?`,
      () => {
        StorageService.deleteShoppingListItem(id);
        refreshData();
        showToast('Item removed.');
      }
    );
  };

  const handleToggleShoppingItemChecked = (id: string, checked: boolean) => {
    StorageService.updateShoppingListItem(id, { checked });
    refreshData();
  };

  const handleClearCheckedShoppingItems = () => {
    showConfirm(
      'Clear Completed Items',
      'Are you sure you want to clear all completed items from your shopping list?',
      () => {
        StorageService.clearCheckedShoppingListItems();
        refreshData();
        showToast('Completed items cleared.');
      }
    );
  };

  const handleClearAllShoppingItems = () => {
    showConfirm(
      'Clear All Items',
      'Are you sure you want to completely clear your shopping list?',
      () => {
        StorageService.clearAllShoppingListItems();
        refreshData();
        showToast('Shopping list cleared.');
      }
    );
  };

  const yearFilteredShoppingList = useMemo(() => {
    return shoppingList.filter((item) => {
      if (isSchoolMode && activeSchoolTerm !== 'all') {
        const iDate = item.createdAt ? item.createdAt.slice(0, 10) : '';
        if (!isDateInSchoolTerm(iDate, activeSchoolTerm, schoolTerms)) return false;
      }
      if (shoppingYearFilter !== 'all') {
        if (!matchesYearFilter(shoppingYearFilter, item.createdAt)) return false;
      }
      return true;
    });
  }, [shoppingList, shoppingYearFilter, isSchoolMode, activeSchoolTerm, schoolTerms]);

  // Filter and search shopping list items
  const filteredShoppingList = useMemo(() => {
    return yearFilteredShoppingList.filter((item) => {
      // Hidden filter handling
      if (shoppingFilter === 'hidden') {
        if (!item.hidden) return false;
      } else {
        // Active views: strictly exclude hidden items
        if (item.hidden) return false;
        if (shoppingFilter === 'checked' && !item.checked) return false;
        if (shoppingFilter === 'unchecked' && item.checked) return false;
      }

      // Check category filter
      if (shoppingCategoryFilter !== 'all') {
        const itemCatId = item.categoryId || '';
        if (itemCatId !== shoppingCategoryFilter) return false;
      }

      // Check search keyword
      if (shoppingSearchQuery.trim()) {
        const q = shoppingSearchQuery.toLowerCase();
        const matchName = item.name.toLowerCase().includes(q);
        const matchNotes = (item.notes || '').toLowerCase().includes(q);
        if (!matchName && !matchNotes) return false;
      }
      return true;
    });
  }, [yearFilteredShoppingList, shoppingFilter, shoppingCategoryFilter, shoppingSearchQuery]);

  // Calculate total budget (strictly active non-hidden items)
  const shoppingBudgetSummary = useMemo(() => {
    let totalEstimated = 0;
    let checkedEstimated = 0;

    yearFilteredShoppingList.filter((item) => !item.hidden).forEach((item) => {
      const price = item.estimatedPrice || 0;
      // Extract numeric prefix from quantity e.g. "5 kg" -> 5
      const qtyNum = parseFloat(item.quantity) || 1;
      const itemCost = price * qtyNum;

      totalEstimated += itemCost;
      if (item.checked) {
        checkedEstimated += itemCost;
      }
    });

    return { totalEstimated, checkedEstimated };
  }, [yearFilteredShoppingList]);

  // Combined sales list: Merges inventory sales with unlinked staff sales records (avoiding duplicates)
  const allSalesCombined = useMemo(() => {
    const existingSaleIds = new Set(sales.map((s) => s.id));
    const staffAsInventorySales: (InventorySale & { isStaffSale?: boolean; workerName?: string })[] = staffSales
      .filter((ss) => !ss.sourceSaleId || !existingSaleIds.has(ss.sourceSaleId))
      .map((ss) => {
        const worker = workers.find((w) => w.id === ss.workerId);
        const workerName = worker ? worker.name : 'Staff Member';
        return {
          id: `staff_${ss.id}`,
          productName: `${ss.itemSold}`,
          quantity: 1,
          costPrice: 0,
          sellingPrice: ss.amount,
          totalPrice: ss.amount,
          profit: Math.max(0, ss.amount - (ss.commission || 0)),
          customerName: ss.customerName || undefined,
          servedByWorkerId: ss.workerId,
          servedByName: workerName,
          date: ss.date ? ss.date.substring(0, 10) : (ss.createdAt ? ss.createdAt.substring(0, 10) : ''),
          createdAt: ss.createdAt || new Date().toISOString(),
          isStaffSale: true,
          workerName: workerName,
        };
      });

    return [...sales, ...staffAsInventorySales];
  }, [sales, staffSales, workers]);

  /* -------------------------------------------------------------------------- */
  /* TAB 4: REPORT STATE                                                        */
  /* -------------------------------------------------------------------------- */
  const [reportTimeFilter, setReportTimeFilter] = useState<'today' | 'week' | 'month' | 'year' | 'custom-year' | 'custom' | 'all'>('all');
  const [reportSelectedYear, setReportSelectedYear] = useState<string>(() => String(new Date().getFullYear()));
  const [reportCustomFilterDate, setReportCustomFilterDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [reportMetricView, setReportMetricView] = useState<'sales' | 'profit'>('sales');

  const availableInventoryYears = useMemo(
    () =>
      getYearFilterOptions([
        ...products.map((p) => p.createdAt || p.updatedAt),
        ...sales.map((s) => s.date || s.createdAt),
        ...expenses.map((e) => e.date || e.createdAt),
        ...debts.map((d) => d.date || d.createdAt),
        ...schoolStudentRecords.map((r) => r.date || r.createdAt),
        ...shoppingList.map((s) => s.createdAt),
        ...agentLedger.map((a) => a.date || a.createdAt),
        ...staffSales.map((s) => s.date || s.createdAt),
        ...workers.map((w) => w.startDate || w.createdAt),
        ...customers.map((c) => c.createdAt),
        ...agents.map((a) => a.createdAt),
      ]),
    [products, sales, expenses, debts, schoolStudentRecords, shoppingList, agentLedger, staffSales, workers, customers, agents]
  );

  const periodSales = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    const dayOfWeek = now.getDay();
    const diffToMonday = (dayOfWeek + 6) % 7;
    const monday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday);
    const sunday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday + 6);

    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;

    const thisMonthStr = `${curYear}-${curMonth}`;
    const thisYearStr = `${curYear}`;

    return allSalesCombined
      .filter((s) => {
        const sDate = s.date || (s.createdAt ? s.createdAt.split('T')[0] : '');
        if (isSchoolMode && !isDateInSchoolTerm(sDate, activeSchoolTerm, schoolTerms)) return false;
        if (!sDate) return reportTimeFilter === 'all';
        if (reportTimeFilter === 'today') return sDate === todayStr;
        if (reportTimeFilter === 'week') return sDate >= mondayStr && sDate <= sundayStr;
        if (reportTimeFilter === 'month') return sDate.startsWith(thisMonthStr);
        if (reportTimeFilter === 'year') return sDate.startsWith(thisYearStr);
        if (reportTimeFilter === 'custom-year') return sDate.startsWith(reportSelectedYear);
        if (reportTimeFilter === 'custom') return sDate === reportCustomFilterDate;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [allSalesCombined, reportTimeFilter, reportSelectedYear, reportCustomFilterDate, isSchoolMode, activeSchoolTerm, schoolTerms]);

  const periodTotalSales = useMemo(() => {
    return periodSales.reduce((acc, s) => acc + s.totalPrice, 0);
  }, [periodSales]);

  const periodTotalProfit = useMemo(() => {
    return periodSales.reduce((acc, s) => acc + s.profit, 0);
  }, [periodSales]);

  // Per-Agent Consignment & Ledger Analytics for Report Period
  const agentPeriodAnalytics = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    const dayOfWeek = now.getDay();
    const diffToMonday = (dayOfWeek + 6) % 7;
    const monday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday);
    const sunday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday + 6);
    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;

    const thisMonthStr = `${curYear}-${curMonth}`;
    const thisYearStr = `${curYear}`;

    const isDateMatch = (dStr: string) => {
      if (!dStr) return reportTimeFilter === 'all';
      if (reportTimeFilter === 'today') return dStr === todayStr;
      if (reportTimeFilter === 'week') return dStr >= mondayStr && dStr <= sundayStr;
      if (reportTimeFilter === 'month') return dStr.startsWith(thisMonthStr);
      if (reportTimeFilter === 'year') return dStr.startsWith(thisYearStr);
      if (reportTimeFilter === 'custom-year') return dStr.startsWith(reportSelectedYear);
      if (reportTimeFilter === 'custom') return dStr === reportCustomFilterDate;
      return true;
    };

    const periodLedger = agentLedger.filter((a) => isDateMatch(a.date || (a.createdAt ? a.createdAt.split('T')[0] : '')));
    const totalConsignmentTaken = periodLedger.reduce((sum, a) => sum + (a.totalAmount || 0), 0);
    const totalCashPaid = periodLedger.reduce((sum, a) => sum + (a.cashPaid || 0), 0);
    const totalRemainingBalance = periodLedger.reduce((sum, a) => sum + (a.remainingBalance || 0), 0);

    const agentBreakdown = agents.map((agent) => {
      const aRecords = periodLedger.filter((r) => r.agentId === agent.id);
      return {
        agent,
        recordCount: aRecords.length,
        takenValue: aRecords.reduce((sum, r) => sum + (r.totalAmount || 0), 0),
        cashPaid: aRecords.reduce((sum, r) => sum + (r.cashPaid || 0), 0),
        remainingBalance: aRecords.reduce((sum, r) => sum + (r.remainingBalance || 0), 0),
      };
    });

    return {
      periodLedger,
      totalConsignmentTaken,
      totalCashPaid,
      totalRemainingBalance,
      agentBreakdown,
    };
  }, [agents, agentLedger, reportTimeFilter, reportSelectedYear, reportCustomFilterDate]);

  // Per-Worker Staff Sales & Performance Analytics for Report Period
  const workerPeriodSalesAnalytics = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    const dayOfWeek = now.getDay();
    const diffToMonday = (dayOfWeek + 6) % 7;
    const monday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday);
    const sunday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday + 6);
    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;

    const thisMonthStr = `${curYear}-${curMonth}`;
    const thisYearStr = `${curYear}`;

    const isDateMatch = (dStr: string) => {
      if (isSchoolMode && !isDateInSchoolTerm(dStr, activeSchoolTerm, schoolTerms)) return false;
      if (!dStr) return reportTimeFilter === 'all';
      if (reportTimeFilter === 'today') return dStr === todayStr;
      if (reportTimeFilter === 'week') return dStr >= mondayStr && dStr <= sundayStr;
      if (reportTimeFilter === 'month') return dStr.startsWith(thisMonthStr);
      if (reportTimeFilter === 'year') return dStr.startsWith(thisYearStr);
      if (reportTimeFilter === 'custom-year') return dStr.startsWith(reportSelectedYear);
      if (reportTimeFilter === 'custom') return dStr === reportCustomFilterDate;
      return true;
    };

    const periodStaffSales = staffSales.filter((s) => isDateMatch(s.date || (s.createdAt ? s.createdAt.split('T')[0] : '')));
    const totalStaffSalesVolume = periodStaffSales.reduce((sum, s) => sum + (s.amount || 0), 0);
    const totalStaffCommissions = periodStaffSales.reduce((sum, s) => sum + (s.commission || 0), 0);

    const workerBreakdown = workers.map((worker) => {
      const wSales = periodStaffSales.filter((s) => s.workerId === worker.id);
      return {
        worker,
        salesCount: wSales.length,
        totalSales: wSales.reduce((sum, s) => sum + (s.amount || 0), 0),
        totalCommission: wSales.reduce((sum, s) => sum + (s.commission || 0), 0),
      };
    });

    return {
      periodStaffSales,
      totalStaffSalesVolume,
      totalStaffCommissions,
      workerBreakdown,
    };
  }, [workers, staffSales, reportTimeFilter, reportSelectedYear, reportCustomFilterDate, isSchoolMode, activeSchoolTerm, schoolTerms]);

  const reportMetrics = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    const dayOfWeek = now.getDay();
    const diffToMonday = (dayOfWeek + 6) % 7;
    const monday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday);
    const sunday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday + 6);
    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;

    const thisMonthStr = `${curYear}-${curMonth}`;
    const thisYearStr = `${curYear}`;

    const isDateMatch = (dStr: string) => {
      if (isSchoolMode && !isDateInSchoolTerm(dStr, activeSchoolTerm, schoolTerms)) return false;
      if (!dStr) return reportTimeFilter === 'all';
      if (reportTimeFilter === 'today') return dStr === todayStr;
      if (reportTimeFilter === 'week') return dStr >= mondayStr && dStr <= sundayStr;
      if (reportTimeFilter === 'month') return dStr.startsWith(thisMonthStr);
      if (reportTimeFilter === 'year') return dStr.startsWith(thisYearStr);
      if (reportTimeFilter === 'custom-year') return dStr.startsWith(reportSelectedYear);
      if (reportTimeFilter === 'custom') return dStr === reportCustomFilterDate;
      return true;
    };

    // Calculate Sales items
    const pSales = sales.filter(s => isDateMatch(s.date || (s.createdAt ? s.createdAt.split('T')[0] : '')));
    const itemsSold = pSales.reduce((acc, s) => acc + (s.quantity || 1), 0);

    // Calculate Expenses
    const pExpenses = expenses.filter(e => isDateMatch(e.date || (e.createdAt ? e.createdAt.split('T')[0] : '')));
    const totalExpenses = pExpenses.reduce((acc, e) => acc + (e.amount || 0), 0);

    // Calculate Debts
    const pDebts = debts.filter(d => isDateMatch(d.date || (d.createdAt ? d.createdAt.split('T')[0] : '')));
    const totalDebtsDemanded = pDebts.reduce((acc, d) => acc + d.amount, 0);
    const totalDebtsPaid = pDebts.reduce((acc, d) => acc + (d.paidAmount || (d.status === 'paid' ? d.amount : 0)), 0);

    // Calculate Shopping List
    const pShopping = shoppingList.filter(s => isDateMatch(s.createdAt ? s.createdAt.split('T')[0] : ''));
    const totalShoppingCost = pShopping.reduce((acc, s) => acc + ((s.estimatedCost || s.estimatedPrice || 0) * (parseFloat(s.quantity) || 1)), 0);

    return {
      itemsSold,
      totalExpenses,
      totalDebtsDemanded,
      totalDebtsPaid,
      totalShoppingCost
    };
  }, [sales, expenses, debts, shoppingList, reportTimeFilter, reportSelectedYear, reportCustomFilterDate, isSchoolMode, activeSchoolTerm, schoolTerms]);

  const facilityReportAnalytics = useMemo(() => {
    return computeFacilityAnalytics({
      facilities: hotelFacilities,
      usages: facilityUsages,
      debts,
      timeframe: reportTimeFilter,
      customYear: reportSelectedYear,
      customDate: reportCustomFilterDate,
    });
  }, [hotelFacilities, facilityUsages, debts, reportTimeFilter, reportSelectedYear, reportCustomFilterDate]);

  // Dynamic Chart Breakdown according to active timeframe filter
  const reportChartData = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    if (reportTimeFilter === 'today' || reportTimeFilter === 'custom') {
      const dateLabel = reportTimeFilter === 'today'
        ? 'Today'
        : new Date(reportCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

      const blocks = [
        { label: '4 AM', tooltip: '12am - 4am', hours: [0, 1, 2, 3] },
        { label: '8 AM', tooltip: '4am - 8am', hours: [4, 5, 6, 7] },
        { label: '12 PM', tooltip: '8am - 12pm', hours: [8, 9, 10, 11] },
        { label: '4 PM', tooltip: '12pm - 4pm', hours: [12, 13, 14, 15] },
        { label: '8 PM', tooltip: '4pm - 8pm', hours: [16, 17, 18, 19] },
        { label: '11 PM', tooltip: '8pm - 11:59pm', hours: [20, 21, 22, 23] },
      ];
      const items = blocks.map((b) => ({ label: b.label, tooltip: b.tooltip, sales: 0, profit: 0 }));

      for (const s of periodSales) {
        let h = 12;
        if (s.createdAt && s.createdAt.includes('T')) {
          const timePart = s.createdAt.split('T')[1];
          h = parseInt(timePart.split(':')[0], 10) || 12;
        }
        const idx = Math.min(5, Math.floor(h / 4));
        items[idx].sales += s.totalPrice;
        items[idx].profit += s.profit;
      }

      return {
        items,
        chartTitle: reportTimeFilter === 'today' ? "TODAY'S HOURLY ACTIVITY" : `ACTIVITY FOR ${dateLabel.toUpperCase()}`,
        subtitle: dateLabel,
      };
    }

    if (reportTimeFilter === 'week') {
      const dayOfWeek = now.getDay();
      const diffToMonday = (dayOfWeek + 6) % 7;
      const monday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday);

      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const items = days.map((dayName, idx) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + idx);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const daySales = periodSales.filter((s) => (s.date || (s.createdAt ? s.createdAt.split('T')[0] : '')) === dateStr);
        return {
          label: dayName,
          tooltip: `${dayName} (${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })})`,
          sales: daySales.reduce((acc, s) => acc + s.totalPrice, 0),
          profit: daySales.reduce((acc, s) => acc + s.profit, 0),
        };
      });

      return {
        items,
        chartTitle: "THIS WEEK'S BREAKDOWN",
        subtitle: `${monday.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} - ${new Date(monday.getTime() + 6 * 86400000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`,
      };
    }

    if (reportTimeFilter === 'year' || reportTimeFilter === 'custom-year') {
      const targetYear = reportTimeFilter === 'custom-year' ? (Number(reportSelectedYear) || curYear) : curYear;
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const items = months.map((mName, idx) => {
        const mPrefix = `${targetYear}-${String(idx + 1).padStart(2, '0')}`;
        const mSales = periodSales.filter((s) => (s.date || (s.createdAt ? s.createdAt.split('T')[0] : '')).startsWith(mPrefix));
        return {
          label: mName,
          tooltip: `${mName} ${targetYear}`,
          sales: mSales.reduce((acc, s) => acc + s.totalPrice, 0),
          profit: mSales.reduce((acc, s) => acc + s.profit, 0),
        };
      });

      return {
        items,
        chartTitle: `${targetYear} MONTHLY BREAKDOWN`,
        subtitle: `Full Year ${targetYear}`,
      };
    }

    if (reportTimeFilter === 'all') {
      const items: { label: string; tooltip: string; sales: number; profit: number }[] = [];
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const mPrefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const mLabel = d.toLocaleDateString('en-US', { month: 'short' });
        const mTooltip = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        const mSales = periodSales.filter((s) => (s.date || (s.createdAt ? s.createdAt.split('T')[0] : '')).startsWith(mPrefix));
        items.push({
          label: mLabel,
          tooltip: mTooltip,
          sales: mSales.reduce((acc, s) => acc + s.totalPrice, 0),
          profit: mSales.reduce((acc, s) => acc + s.profit, 0),
        });
      }

      return {
        items,
        chartTitle: 'ALL-TIME MONTHLY TREND',
        subtitle: 'Past 12 Months',
      };
    }

    // Default: This Month (1..daysInMonth)
    const daysInMonth = new Date(curYear, curMonth + 1, 0).getDate();
    const items: { label: string; tooltip: string; sales: number; profit: number }[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dayStr = `${curYear}-${String(curMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dSales = periodSales.filter((s) => (s.date || (s.createdAt ? s.createdAt.split('T')[0] : '')) === dayStr);
      items.push({
        label: `${d}`,
        tooltip: `Day ${d} (${new Date(curYear, curMonth, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })})`,
        sales: dSales.reduce((acc, s) => acc + s.totalPrice, 0),
        profit: dSales.reduce((acc, s) => acc + s.profit, 0),
      });
    }

    const monthName = now.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    return {
      items,
      chartTitle: 'DAILY SALES',
      subtitle: monthName,
    };
  }, [periodSales, reportTimeFilter, reportSelectedYear, reportCustomFilterDate]);

  const maxChartValue = useMemo(() => {
    let max = 0;
    for (const d of reportChartData.items) {
      const val = reportMetricView === 'sales' ? d.sales : d.profit;
      if (val > max) max = val;
    }
    return max || 1;
  }, [reportChartData, reportMetricView]);

  // Filtered sales for SALES tab bottom list
  const filteredSalesList = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    const dayOfWeek = now.getDay();
    const diffToMonday = (dayOfWeek + 6) % 7;
    const monday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday);
    const sunday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday + 6);

    const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;

    const thisMonthStr = `${curYear}-${curMonth}`;
    const thisYearStr = `${curYear}`;

    return allSalesCombined
      .filter((s) => {
        const sDate = s.date || (s.createdAt ? s.createdAt.split('T')[0] : '');
        if (isSchoolMode && !isDateInSchoolTerm(sDate, activeSchoolTerm, schoolTerms)) return false;
        if (!sDate) return saleDateFilter === 'all';
        if (saleDateFilter === 'today') return sDate === todayStr;
        if (saleDateFilter === 'week') return sDate >= mondayStr && sDate <= sundayStr;
        if (saleDateFilter === 'month') return sDate.startsWith(thisMonthStr);
        if (saleDateFilter === 'year') return sDate.startsWith(thisYearStr);
        if (saleDateFilter === 'custom-year') return sDate.startsWith(saleSelectedYear);
        if (saleDateFilter === 'custom') return sDate === saleCustomFilterDate;
        return true;
      })
      .filter((s) => {
        if (!saleFilterQuery) return true;
        return (
          s.productName.toLowerCase().includes(saleFilterQuery.toLowerCase()) ||
          (s.customerName && s.customerName.toLowerCase().includes(saleFilterQuery.toLowerCase()))
        );
      })
      .sort((a, b) => {
        if (saleSortOrder === 'amount') return b.totalPrice - a.totalPrice;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [allSalesCombined, saleDateFilter, saleSelectedYear, saleCustomFilterDate, saleFilterQuery, saleSortOrder, isSchoolMode, activeSchoolTerm, schoolTerms]);

  const totalSalesAmountForPeriod = useMemo(() => {
    return filteredSalesList.reduce((sum, s) => sum + (s.totalPrice || 0), 0);
  }, [filteredSalesList]);

  const totalItemsSoldForPeriod = useMemo(() => {
    return roundStockQty(filteredSalesList.reduce((sum, s) => sum + (s.quantity ?? 1), 0));
  }, [filteredSalesList]);

  const getReportPeriodTitle = () => {
    if (reportTimeFilter === 'today') return "Today's Report";
    if (reportTimeFilter === 'week') return "This Week's Report";
    if (reportTimeFilter === 'month') return "This Month's Report";
    if (reportTimeFilter === 'year') return "This Year's Report";
    if (reportTimeFilter === 'custom-year') return `${reportSelectedYear} Report`;
    if (reportTimeFilter === 'custom') {
      return `Report for ${new Date(reportCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;
    }
    return 'All Time Report';
  };

  const getSalePeriodTitle = () => {
    const noun = isTransportMode ? 'Trip Income' : isServicesMode ? 'Service Income' : 'Sales';
    if (saleDateFilter === 'today') return `Today's ${noun}`;
    if (saleDateFilter === 'week') return `This Week's ${noun}`;
    if (saleDateFilter === 'month') return `This Month's ${noun}`;
    if (saleDateFilter === 'year') return `This Year's ${noun}`;
    if (saleDateFilter === 'custom-year') return `${saleSelectedYear} ${noun}`;
    if (saleDateFilter === 'custom') {
      return `${noun} for ${new Date(saleCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;
    }
    return `All Time ${noun}`;
  };

  const getExpensePeriodTitle = () => {
    if (expenseFilter === 'today') return "Today's Expenses";
    if (expenseFilter === 'week') return "This Week's Expenses";
    if (expenseFilter === 'month') return "This Month's Expenses";
    if (expenseFilter === 'year') return "This Year's Expenses";
    if (expenseFilter === 'custom-year') return `${expenseSelectedYear} Expenses`;
    return 'All Time Expenses';
  };

  const getDebtPeriodTitle = () => {
    if (debtTimeFilter === 'today') return isSchoolMode ? "Today's Fees" : "Today's Debts";
    if (debtTimeFilter === 'week') return isSchoolMode ? "This Week's Fees" : "This Week's Debts";
    if (debtTimeFilter === 'month') return isSchoolMode ? "This Month's Fees" : "This Month's Debts";
    if (debtTimeFilter === 'year') return isSchoolMode ? "This Year's Fees" : "This Year's Debts";
    if (debtTimeFilter === 'custom-year') return `${debtSelectedYear} ${isSchoolMode ? 'Fees' : 'Debts'}`;
    if (debtTimeFilter === 'custom') {
      return `${isSchoolMode ? 'Fees' : 'Debts'} for ${new Date(debtCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;
    }
    return isSchoolMode ? 'All Time Fees' : 'All Time Debts';
  };

  const handleSaveShoppingListPhoto = async () => {
    try {
      showToast('Generating shopping list photo...');
      await ensureStoragePermission();

      const activeItems = yearFilteredShoppingList.filter((item) => {
        if (item.hidden) return false;
        if (shoppingCategoryFilter !== 'all' && item.categoryId !== shoppingCategoryFilter) return false;
        if (shoppingFilter === 'unchecked' && item.checked) return false;
        if (shoppingFilter === 'checked' && !item.checked) return false;
        if (shoppingSearchQuery.trim()) {
          const q = shoppingSearchQuery.toLowerCase().trim();
          const matchName = item.name.toLowerCase().includes(q);
          const matchNotes = item.notes && item.notes.toLowerCase().includes(q);
          if (!matchName && !matchNotes) return false;
        }
        return true;
      });

      const activeCategoryObj = shoppingCategoryFilter !== 'all' ? shoppingCategories.find(c => c.id === shoppingCategoryFilter) : null;
      const categoryName = activeCategoryObj ? activeCategoryObj.name.toUpperCase() : null;

      const totalEstimated = activeItems.reduce((acc, item) => acc + ((item.estimatedPrice || 0) * (parseFloat(item.quantity) || 1)), 0);
      const checkedEstimated = activeItems.filter(i => i.checked).reduce((acc, item) => acc + ((item.estimatedPrice || 0) * (parseFloat(item.quantity) || 1)), 0);
      const toBuyCount = activeItems.filter((item) => !item.checked).length;

      // Ultra-High Resolution Canvas setup (3x scale factor: 2400px width for crystal clear photo quality)
      const canvas = document.createElement('canvas');
      const scale = 3;
      const baseWidth = 800;
      const width = baseWidth * scale; // 2400px
      
      let baseHeight = 350;
      if (categoryName) baseHeight += 30; // space for category banner
      if (activeItems.length === 0) {
        baseHeight += 100;
      } else {
        baseHeight += 35; // table headers row
        activeItems.forEach((item) => {
          baseHeight += item.notes ? 65 : 52;
        });
      }
      baseHeight += 60; // footer
      const height = baseHeight * scale;

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        showToast('Could not initialize canvas');
        return;
      }

      ctx.scale(scale, scale);

      // 1. Background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, baseWidth, baseHeight);

      // Top gradient bar
      const grad = ctx.createLinearGradient(0, 0, baseWidth, 0);
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(1, '#0ea5e9');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, baseWidth, 8);

      let curY = 32;

      // 2. Category Badge on Top (if selected)
      if (categoryName) {
        ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
        const catTextWidth = ctx.measureText(categoryName).width;
        const catWidth = catTextWidth + 32;
        const catX = (baseWidth - catWidth) / 2;
        
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.roundRect(catX, curY, catWidth, 24, 12);
        ctx.fill();
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#0369a1';
        ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
        ctx.fillText(categoryName, baseWidth / 2, curY + 16);

        curY += 45; // Give clean vertical gap so title never overlaps
      }

      // Title
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0284c7';
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('SHOPPING LIST REPORT', baseWidth / 2, curY);

      curY += 26;
      if (business?.name) {
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
        ctx.fillText(business.name, baseWidth / 2, curY);
        curY += 22;
      }

      // Date and Time string with AM/PM format (no 'Generated' word)
      ctx.fillStyle = '#64748b';
      ctx.font = '12px system-ui, -apple-system, sans-serif';
      const now = new Date();
      const dateFormatted = now.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const timeFormatted = now.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      ctx.fillText(`${dateFormatted}, ${timeFormatted}`, baseWidth / 2, curY);

      curY += 28;

      // 3. Summary Cards Box
      const boxX = 36;
      const boxWidth = baseWidth - boxX * 2;
      const boxHeight = 74;

      const drawRoundRect = (x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      };

      drawRoundRect(boxX, curY, boxWidth, boxHeight, 14, '#f8fafc', '#e2e8f0');

      const colWidth = boxWidth / 3;

      // Col 1: Total Budget
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
      ctx.fillText('TOTAL BUDGET', boxX + colWidth * 0.5, curY + 28);
      ctx.fillStyle = '#0284c7';
      ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${currency} ${totalEstimated.toLocaleString()}`, boxX + colWidth * 0.5, curY + 52);

      // Divider 1
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(boxX + colWidth, curY + 16);
      ctx.lineTo(boxX + colWidth, curY + boxHeight - 16);
      ctx.stroke();

      // Col 2: Completed / Bought
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
      ctx.fillText('COMPLETED', boxX + colWidth * 1.5, curY + 28);
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${currency} ${checkedEstimated.toLocaleString()}`, boxX + colWidth * 1.5, curY + 52);

      // Divider 2
      ctx.beginPath();
      ctx.moveTo(boxX + colWidth * 2, curY + 16);
      ctx.lineTo(boxX + colWidth * 2, curY + boxHeight - 16);
      ctx.stroke();

      // Col 3: To Buy
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
      ctx.fillText('TO BUY', boxX + colWidth * 2.5, curY + 28);
      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${toBuyCount} items`, boxX + colWidth * 2.5, curY + 52);

      curY += boxHeight + 30;

      // 4. Section Header: ITEMS CHECKLIST
      ctx.textAlign = 'left';
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(`ITEMS CHECKLIST (${activeItems.length})`, boxX, curY);

      curY += 12;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(boxX, curY);
      ctx.lineTo(boxX + boxWidth, curY);
      ctx.stroke();

      curY += 18;

      if (activeItems.length === 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'italic 13px system-ui, -apple-system, sans-serif';
        ctx.fillText('No shopping list items recorded.', width / 2, curY + 30);
        curY += 60;
      } else {
        // Table Header Row: ITEM NAME | QTY | EST. PRICE | TOTAL BUDGET | STATUS
        ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'left';
        ctx.fillText('ITEM NAME', boxX + 26, curY);
        ctx.textAlign = 'center';
        ctx.fillText('QTY', boxX + 310, curY);
        ctx.textAlign = 'right';
        ctx.fillText('EST. PRICE', boxX + 440, curY);
        ctx.fillText('TOTAL', boxX + 580, curY);
        ctx.textAlign = 'center';
        ctx.fillText('STATUS', boxX + 695, curY);

        curY += 6;
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(boxX, curY);
        ctx.lineTo(boxX + boxWidth, curY);
        ctx.stroke();

        curY += 18;

        activeItems.forEach((item) => {
          const cat = shoppingCategories.find((c) => c.id === item.categoryId)?.name || '';
          const qtyNum = parseFloat(item.quantity) || 1;
          const unitPrice = item.estimatedPrice || 0;
          const totalCost = unitPrice * qtyNum;
          const priceStr = item.estimatedPrice ? `${currency} ${item.estimatedPrice.toLocaleString()}` : '-';
          const totalStr = totalCost > 0 ? `${currency} ${totalCost.toLocaleString()}` : '-';
          const qtyDisplay = item.quantity && item.quantity.trim() !== '' ? item.quantity : '1';
          const isDone = Boolean(item.checked);

          // Checkbox circle
          ctx.beginPath();
          ctx.arc(boxX + 10, curY + 2, 7, 0, Math.PI * 2);
          if (isDone) {
            ctx.fillStyle = '#10b981';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(boxX + 7, curY + 2);
            ctx.lineTo(boxX + 9.5, curY + 5);
            ctx.lineTo(boxX + 13.5, curY - 1);
            ctx.stroke();
          } else {
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          // Item Name
          ctx.textAlign = 'left';
          ctx.fillStyle = isDone ? '#64748b' : '#0f172a';
          ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
          ctx.fillText(item.name, boxX + 26, curY + 6);

          // Details: Note only (Category names omitted from shopping list)
          let detailParts: string[] = [];
          if (item.notes) detailParts.push(`Note: ${item.notes}`);

          if (detailParts.length > 0) {
            ctx.fillStyle = '#64748b';
            ctx.font = '11px system-ui, -apple-system, sans-serif';
            ctx.fillText(detailParts.join('  •  '), boxX + 26, curY + 22);
          }

          // QTY (Centered)
          ctx.textAlign = 'center';
          ctx.fillStyle = '#334155';
          ctx.font = '12px system-ui, -apple-system, sans-serif';
          ctx.fillText(qtyDisplay, boxX + 310, curY + 6);

          // EST. PRICE (Unit Price, right-aligned)
          ctx.textAlign = 'right';
          ctx.fillStyle = '#475569';
          ctx.font = '12px system-ui, -apple-system, sans-serif';
          ctx.fillText(priceStr, boxX + 440, curY + 6);

          // TOTAL BUDGET (Line Total, right-aligned, bold)
          ctx.textAlign = 'right';
          ctx.fillStyle = isDone ? '#10b981' : '#0284c7';
          ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
          ctx.fillText(totalStr, boxX + 580, curY + 6);

          // Status Badge Pill
          const statusText = isDone ? 'BOUGHT' : 'TO BUY';
          const statusColor = isDone ? '#10b981' : '#f59e0b';
          const statusBg = isDone ? '#ecfdf5' : '#fffbeb';
          const badgeWidth = 62;
          drawRoundRect(boxX + 664, curY - 6, badgeWidth, 20, 6, statusBg, statusColor);
          ctx.textAlign = 'center';
          ctx.fillStyle = statusColor;
          ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
          ctx.fillText(statusText, boxX + 664 + badgeWidth / 2, curY + 7);

          // Line separator
          curY += (item.notes || cat) ? 46 : 38;
          ctx.strokeStyle = '#f1f5f9';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(boxX, curY);
          ctx.lineTo(boxX + boxWidth, curY);
          ctx.stroke();
          curY += 14;
        });
      }

      // 5. Footer
      curY += 10;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.fillText('Powered by Brivu app', baseWidth / 2, curY);

      // Save image
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `Shopping_List_${timestamp}.png`;
      const res = await saveFile({
        data: dataUrl,
        filename,
        mimeType: 'image/png',
        title: 'Shopping List Photo',
        destination: 'photos',
      });

      if (res.success) {
        showToast('Shopping list photo saved to Gallery / Pictures!');
        AdMobService.showInterstitial('shopping_list_photo_saved');
      } else {
        showToast(res.message || 'Failed to save photo');
      }
    } catch (err) {
      console.warn('Error saving shopping list photo:', err);
      showToast('Could not save shopping list photo');
    }
  };

  const handleSaveReportPhoto = async (targetSection?: 'stock' | 'sales' | 'expense' | 'debts' | 'shoppingList' | 'report' | 'customers' | 'agents' | 'workers') => {
    const section = targetSection || activeTab;
    if (section === 'shoppingList') {
      return handleSaveShoppingListPhoto();
    }

    try {
      showToast('Generating report photo...');
      await ensureStoragePermission();

      const scale = 3;
      const baseWidth = 800;
      const boxX = 36;
      const boxWidth = baseWidth - boxX * 2;

      let reportTitle = 'BUSINESS REPORT';
      let summaryCards: { label: string; value: string; color?: string }[] = [];
      let columns: { header: string; x: number; align: 'left' | 'center' | 'right' }[] = [];
      let rows: string[][] = [];

      if (section === 'workers') {
        reportTitle = 'STAFF & PAYROLL DIRECTORY REPORT';
        summaryCards = [
          { label: 'TOTAL STAFF', value: `${filteredWorkers.length}` },
          { label: 'TOTAL ACCRUED', value: `${currency} ${workerPayrollTotals.totalAccrued.toLocaleString()}`, color: '#0284c7' },
          { label: 'TOTAL PAID', value: `${currency} ${workerPayrollTotals.totalPaid.toLocaleString()}`, color: '#15803d' },
          { label: 'BALANCE DUE', value: `${currency} ${workerPayrollTotals.totalBalance.toLocaleString()}`, color: '#b45309' },
        ];
        columns = [
          { header: '#', x: boxX + 16, align: 'left' },
          { header: 'NAME & ROLE', x: boxX + 46, align: 'left' },
          { header: 'EARNED', x: boxX + 340, align: 'right' },
          { header: 'PAID', x: boxX + 510, align: 'right' },
          { header: 'BALANCE DUE', x: boxX + boxWidth - 16, align: 'right' },
        ];
        rows = filteredWorkers.map((w, idx) => {
          const payroll = workerPayrollMap.get(w.id);
          return [
            String(idx + 1),
            w.role ? `${w.name} (${w.role})` : w.name,
            `${currency} ${(payroll ? payroll.grossEarned : w.salary || 0).toLocaleString()}`,
            `${currency} ${(payroll ? payroll.totalPaid : 0).toLocaleString()}`,
            `${currency} ${(payroll ? payroll.balanceDue : w.salary || 0).toLocaleString()}`,
          ];
        });
      } else if (section === 'agents') {
        reportTitle = 'AGENTS DIRECTORY REPORT';
        summaryCards = [
          { label: 'TOTAL AGENTS', value: `${filteredAgents.length}` },
          { label: 'TOTAL CONSIGNMENT', value: `${currency} ${agentPeriodAnalytics.totalConsignmentTaken.toLocaleString()}`, color: '#0284c7' },
          { label: 'REMAINING BALANCE', value: `${currency} ${agentPeriodAnalytics.totalRemainingBalance.toLocaleString()}`, color: '#d97706' },
        ];
        columns = [
          { header: '#', x: boxX + 16, align: 'left' },
          { header: 'AGENT NAME', x: boxX + 60, align: 'left' },
          { header: 'SHOP / LOCATION', x: boxX + 280, align: 'left' },
          { header: 'CONTACT', x: boxX + 500, align: 'left' },
          { header: 'OWED', x: boxX + boxWidth - 16, align: 'right' },
        ];
        rows = filteredAgents.map((a, idx) => {
          const ab = agentPeriodAnalytics.agentBreakdown.find(b => b.agent.id === a.id);
          const bal = ab ? ab.remainingBalance : ((a as any).balance || 0);
          return [
            String(idx + 1),
            a.agentName,
            a.shopName || a.address || '-',
            a.contact || '-',
            `${currency} ${bal.toLocaleString()}`,
          ];
        });
      } else if (section === 'customers') {
        reportTitle = isSchoolMode ? 'PARENTS DIRECTORY REPORT' : 'CLIENT DIRECTORY REPORT';
        summaryCards = [
          { label: isSchoolMode ? 'TOTAL PARENTS' : 'TOTAL CLIENTS', value: `${filteredCustomers.length}` },
          {
            label: isSchoolMode ? 'PENDING FEES' : 'ACTIVE DEBTS',
            value: `${unpaidDebtsCount} ${isSchoolMode ? 'records' : 'clients'}`,
            color: '#d97706',
          },
        ];
        columns = [
          { header: '#', x: boxX + 16, align: 'left' },
          { header: isSchoolMode ? 'PARENT NAME' : 'CLIENT NAME', x: boxX + 60, align: 'left' },
          { header: 'CONTACT / PHONE', x: boxX + 320, align: 'left' },
          { header: 'LOCATION / NOTES', x: boxX + 520, align: 'left' },
          { header: 'DATE', x: boxX + boxWidth - 16, align: 'right' },
        ];
        rows = filteredCustomers.map((c, idx) => [
          String(idx + 1),
          c.name,
          c.contact || '-',
          c.location || '-',
          c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-GB') : '-',
        ]);
      } else if (section === 'sales') {
        reportTitle = isTransportMode
          ? 'TRIP INCOME REPORT'
          : isServicesMode
          ? 'SERVICE INCOME REPORT'
          : 'SALES PERFORMANCE REPORT';
        summaryCards = [
          {
            label: isTransportMode ? 'TOTAL TRIP INCOME' : isServicesMode ? 'TOTAL SERVICE INCOME' : 'TOTAL SALES',
            value: `${currency} ${periodTotalSales.toLocaleString()}`,
            color: '#059669',
          },
          {
            label: isTransportMode ? 'NET FARE REVENUE' : isServicesMode ? 'NET SERVICE REVENUE' : 'GROSS PROFIT',
            value: `${currency} ${periodTotalProfit.toLocaleString()}`,
            color: '#0284c7',
          },
          {
            label: isTransportMode ? 'TRIPS LOGGED' : isServicesMode ? 'SERVICES LOGGED' : 'TRANSACTIONS',
            value: `${periodSales.length}`,
          },
        ];
        columns = [
          { header: 'DATE', x: boxX + 16, align: 'left' },
          { header: isTransportMode ? 'ROUTE' : isServicesMode ? 'SERVICE' : 'PRODUCT', x: boxX + 130, align: 'left' },
          { header: isTransportMode ? 'TRIPS' : isServicesMode ? 'JOBS' : 'QTY', x: boxX + 370, align: 'center' },
          { header: isTransportMode ? 'FARE' : isServicesMode ? 'FEE' : 'TOTAL', x: boxX + 520, align: 'right' },
          { header: isTransportMode || isServicesMode ? 'NET' : 'PROFIT', x: boxX + boxWidth - 16, align: 'right' },
        ];
        rows = periodSales.map(s => [
          (s.date || s.createdAt || '').substring(0, 10),
          s.productName,
          `${formatQtyNumber(s.quantity)}${s.unitName ? ` ${s.unitName}` : ''}`,
          `${currency} ${s.totalPrice.toLocaleString()}`,
          `${currency} ${s.profit.toLocaleString()}`,
        ]);
      } else if (section === 'stock') {
        reportTitle = 'STOCK INVENTORY REPORT';
        summaryCards = [
          { label: 'TOTAL BASE UNITS', value: `${formatQtyNumber(stockAnalytics.totalItems)}` },
          { label: 'COST ASSET VALUE', value: `${currency} ${stockAnalytics.totalCostValue.toLocaleString()}` },
          { label: 'RETAIL VALUE', value: `${currency} ${stockAnalytics.totalRetailValue.toLocaleString()}`, color: '#059669' },
        ];
        columns = [
          { header: 'PRODUCT', x: boxX + 16, align: 'left' },
          { header: 'CATEGORY', x: boxX + 260, align: 'left' },
          { header: 'STOCK', x: boxX + 440, align: 'center' },
          { header: 'BUY/SELL', x: boxX + 580, align: 'right' },
          { header: 'VALUE', x: boxX + boxWidth - 16, align: 'right' },
        ];
        rows = yearFilteredProducts.map(p => {
          const cat = productCategories.find(c => c.id === p.categoryId)?.name || 'General';
          const val = getProductStockValuation(p);
          return [
            p.name,
            cat,
            formatStockBreakdown(p),
            `${val.costPerBaseUnit.toLocaleString()} / ${val.baseSellingPrice.toLocaleString()}`,
            `${currency} ${val.totalRetailValue.toLocaleString()}`,
          ];
        });
      } else if (section === 'expense') {
        reportTitle = 'EXPENSES REPORT';
        summaryCards = [
          { label: 'TOTAL EXPENSES', value: `${currency} ${filteredExpensesTotal.toLocaleString()}`, color: '#e11d48' },
          { label: 'RECORDS', value: `${filteredExpenses.length}` },
        ];
        columns = [
          { header: 'DATE', x: boxX + 16, align: 'left' },
          { header: 'TITLE', x: boxX + 130, align: 'left' },
          { header: 'CATEGORY', x: boxX + 380, align: 'left' },
          { header: 'AMOUNT', x: boxX + boxWidth - 16, align: 'right' },
        ];
        rows = filteredExpenses.map(e => [
          (e.date || e.createdAt || '').substring(0, 10),
          e.title,
          e.category || 'General',
          `${currency} ${e.amount.toLocaleString()}`,
        ]);
      } else if (section === 'debts') {
        reportTitle = 'DEBTS & CREDIT REPORT';
        summaryCards = [
          { label: 'OUTSTANDING', value: `${currency} ${totalOutstandingDebts.toLocaleString()}`, color: '#e11d48' },
          { label: 'RECOVERED', value: `${currency} ${totalRecoveredDebts.toLocaleString()}`, color: '#059669' },
          { label: 'UNPAID COUNT', value: `${unpaidDebtsCount} records` },
        ];
        columns = [
          { header: 'DATE', x: boxX + 16, align: 'left' },
          { header: 'CUSTOMER', x: boxX + 120, align: 'left' },
          { header: 'ITEM / INFO', x: boxX + 340, align: 'left' },
          { header: 'STATUS', x: boxX + 540, align: 'center' },
          { header: 'AMOUNT', x: boxX + boxWidth - 16, align: 'right' },
        ];
        rows = timeFilteredDebts.map(d => [
          (d.date || d.createdAt || '').substring(0, 10),
          d.customerName,
          d.productTaken || d.description || '-',
          (d.status || (d.isPaid ? 'paid' : 'unpaid')).toUpperCase(),
          `${currency} ${d.amount.toLocaleString()}`,
        ]);
      } else {
        reportTitle = 'BUSINESS PERFORMANCE REPORT';
        const netProfit = periodTotalProfit - reportMetrics.totalExpenses;
        summaryCards = [
          { label: 'TOTAL SALES', value: `${currency} ${periodTotalSales.toLocaleString()}`, color: '#059669' },
          { label: 'TOTAL EXPENSES', value: `${currency} ${reportMetrics.totalExpenses.toLocaleString()}`, color: '#e11d48' },
          { label: 'NET ESTIMATED INCOME', value: `${currency} ${netProfit.toLocaleString()}`, color: netProfit >= 0 ? '#0284c7' : '#e11d48' },
        ];
        columns = [
          { header: 'METRIC', x: boxX + 16, align: 'left' },
          { header: 'DETAILS', x: boxX + 340, align: 'left' },
          { header: 'VALUE', x: boxX + boxWidth - 16, align: 'right' },
        ];
        rows = [
          ['Total Sales Volume', `${periodSales.length} total orders recorded`, `${currency} ${periodTotalSales.toLocaleString()}`],
          ['Gross Sales Profit', 'Calculated across product margin', `${currency} ${periodTotalProfit.toLocaleString()}`],
          ['Total Period Expenses', `${filteredExpenses.length} expense transactions`, `${currency} ${reportMetrics.totalExpenses.toLocaleString()}`],
          ['Net Estimated Profit', 'Gross Sales Profit - Expenses', `${currency} ${netProfit.toLocaleString()}`],
          ['Current Stock Value', `${stockAnalytics.totalItems} available units`, `${currency} ${stockAnalytics.totalCostValue.toLocaleString()}`],
          ['Agent Consignment Owed', `${agentPeriodAnalytics.totalRemainingBalance.toLocaleString()} pending`, `${currency} ${agentPeriodAnalytics.totalRemainingBalance.toLocaleString()}`],
          ['Customer Debt Balance', `${unpaidDebtsCount} unpaid balances`, `${currency} ${totalOutstandingDebts.toLocaleString()}`],
          ...(isHotelMode && (hotelFacilities.length > 0 || facilityUsages.length > 0)
            ? [
                ['Facility Revenue Received', `${facilityReportAnalytics.totalPaidUsers} paid users (included in Sales)`, `${currency} ${facilityReportAnalytics.totalRevenueReceived.toLocaleString()}`],
                ['Facility Customer Usage', `${facilityReportAnalytics.totalCustomersUsingFacilities} total facility visits`, `${facilityReportAnalytics.totalPaidUsers} paid`],
                ['Outstanding Facility Debts', 'Unpaid/partial facility balances (excluded from revenue)', `${currency} ${facilityReportAnalytics.totalOutstandingDebt.toLocaleString()}`],
              ]
            : []),
        ];
      }

      let baseHeight = 240;
      if (summaryCards.length > 0) baseHeight += 80;
      baseHeight += 40;
      baseHeight += Math.max(rows.length * 36, 60);
      baseHeight += 60;
      const height = baseHeight * scale;
      const width = baseWidth * scale;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        showToast('Could not initialize canvas');
        return;
      }
      ctx.scale(scale, scale);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, baseWidth, baseHeight);

      const grad = ctx.createLinearGradient(0, 0, baseWidth, 0);
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(1, '#0ea5e9');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, baseWidth, 8);

      let curY = 36;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0284c7';
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(reportTitle, baseWidth / 2, curY);

      curY += 24;
      if (business?.name) {
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
        ctx.fillText(business.name, baseWidth / 2, curY);
        curY += 20;
      }

      ctx.fillStyle = '#64748b';
      ctx.font = '12px system-ui, -apple-system, sans-serif';
      const now = new Date();
      const dateFormatted = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      const timeFormatted = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
      ctx.fillText(`${dateFormatted}, ${timeFormatted}`, baseWidth / 2, curY);

      curY += 24;

      if (summaryCards.length > 0) {
        const boxHeight = 64;
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.roundRect(boxX, curY, boxWidth, boxHeight, 12);
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.stroke();

        const cardW = boxWidth / summaryCards.length;
        summaryCards.forEach((c, i) => {
          const cx = boxX + cardW * i + cardW / 2;
          ctx.textAlign = 'center';
          ctx.fillStyle = '#64748b';
          ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
          ctx.fillText(c.label, cx, curY + 22);

          ctx.fillStyle = c.color || '#0f172a';
          ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
          ctx.fillText(c.value, cx, curY + 44);

          if (i < summaryCards.length - 1) {
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(boxX + cardW * (i + 1), curY + 12);
            ctx.lineTo(boxX + cardW * (i + 1), curY + boxHeight - 12);
            ctx.stroke();
          }
        });
        curY += boxHeight + 20;
      }

      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
      columns.forEach(col => {
        ctx.textAlign = col.align;
        ctx.fillText(col.header, col.x, curY);
      });

      curY += 6;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(boxX, curY);
      ctx.lineTo(boxX + boxWidth, curY);
      ctx.stroke();
      curY += 16;

      if (rows.length === 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'center';
        ctx.font = 'italic 12px system-ui, -apple-system, sans-serif';
        ctx.fillText('No records available for this period.', baseWidth / 2, curY + 14);
        curY += 36;
      } else {
        ctx.font = '11px system-ui, -apple-system, sans-serif';
        rows.forEach((row, rIdx) => {
          if (rIdx % 2 === 1) {
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(boxX, curY - 12, boxWidth, 26);
          }
          row.forEach((cell, cIdx) => {
            const col = columns[cIdx];
            if (!col) return;
            ctx.textAlign = col.align;
            ctx.fillStyle = cIdx === 0 ? '#64748b' : '#1e293b';
            ctx.fillText(cell, col.x, curY + 4);
          });
          curY += 28;
        });
      }

      curY += 16;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.fillText('Powered by Brivu app', baseWidth / 2, curY);

      const dataUrl = canvas.toDataURL('image/png', 1.0);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `${reportTitle.replace(/\s+/g, '_')}_${timestamp}.png`;
      const res = await saveFile({
        data: dataUrl,
        filename,
        mimeType: 'image/png',
        title: reportTitle,
        destination: 'photos',
      });

      if (res.success) {
        showToast('Report photo saved to Gallery / Pictures!');
        AdMobService.showInterstitial('report_photo_saved');
      } else {
        showToast(res.message || 'Failed to save photo');
      }
    } catch (err) {
      console.warn('Error saving report photo:', err);
      showToast('Could not save report photo');
    }
  };

  // Section-specific PDF export: Each section exports strictly its own report
  const handleExportReport = async (targetSection?: 'stock' | 'sales' | 'expense' | 'debts' | 'shoppingList' | 'report' | 'customers' | 'agents' | 'workers') => {
    try {
      const section = targetSection || activeTab;
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 15;
      let y = 20;

      const applyReportFooter = (pdfDoc: jsPDF) => {
        const pageCount = pdfDoc.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
          pdfDoc.setPage(i);
          pdfDoc.setFont('helvetica', 'normal');
          pdfDoc.setFontSize(8.5);
          pdfDoc.setTextColor(148, 163, 184);
          pdfDoc.text('Powered by Brivu app', pageWidth / 2, 287, { align: 'center' });
        }
      };

      // -------------------------------------------------------------
      // 0B. STAFF DIRECTORY REPORT
      // -------------------------------------------------------------
      if (section === 'workers') {
        const reportTitle = 'BUSINESS STAFF DIRECTORY';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(reportTitle, pageWidth / 2, y, { align: 'center' });
        y += 7;

        if (business?.name) {
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(business.name, pageWidth / 2, y, { align: 'center' });
          y += 5;
        }

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, pageWidth / 2, y, { align: 'center' });
        y += 10;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Staff & Payroll Summary', margin, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`Total Staff: ${filteredWorkers.length}`, margin, y);
        doc.text(`Accrued: ${currency} ${workerPayrollTotals.totalAccrued.toLocaleString()}   |   Paid: ${currency} ${workerPayrollTotals.totalPaid.toLocaleString()}   |   Balance Due: ${currency} ${workerPayrollTotals.totalBalance.toLocaleString()}`, margin + 38, y);
        y += 8;

        // Table headers
        doc.setFillColor(14, 165, 233);
        doc.rect(margin, y, pageWidth - 2 * margin, 7, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);

        const colIdx = margin + 2;
        const colName = margin + 7;
        const colPhone = margin + 54;
        const colRate = margin + 84;
        const colEarned = margin + 116;
        const colPaid = margin + 144;
        const colBalance = margin + 168;

        doc.text('#', colIdx, y + 5);
        doc.text('NAME & ROLE', colName, y + 5);
        doc.text('PHONE', colPhone, y + 5);
        doc.text('RATE', colRate, y + 5);
        doc.text('EARNED', colEarned, y + 5);
        doc.text('PAID', colPaid, y + 5);
        doc.text('BALANCE', colBalance, y + 5);
        y += 8;

        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');

        if (filteredWorkers.length === 0) {
          doc.text('No staff registered yet.', margin + 4, y + 5);
          y += 8;
        } else {
          filteredWorkers.forEach((w, index) => {
            if (y > 270) {
              doc.addPage();
              y = 20;
            }
            if (index % 2 === 1) {
              doc.setFillColor(248, 250, 252);
              doc.rect(margin, y - 2, pageWidth - 2 * margin, 7, 'F');
            }
            const payroll = workerPayrollMap.get(w.id);
            doc.text(`${index + 1}`, colIdx, y + 3);
            const nameAndRole = w.role ? `${w.name} (${w.role})` : w.name;
            doc.text(nameAndRole.substring(0, 24), colName, y + 3);
            doc.text((w.phone || '-').substring(0, 14), colPhone, y + 3);
            const periodLabel = w.salaryPeriod === 'daily' ? '/d' : w.salaryPeriod === 'weekly' ? '/wk' : '/mo';
            doc.text(`${(w.salary || 0).toLocaleString()}${periodLabel}`, colRate, y + 3);
            doc.text(`${(payroll ? payroll.grossEarned : w.salary || 0).toLocaleString()}`, colEarned, y + 3);
            doc.text(`${(payroll ? payroll.totalPaid : 0).toLocaleString()}`, colPaid, y + 3);
            doc.text(`${(payroll ? payroll.balanceDue : w.salary || 0).toLocaleString()}`, colBalance, y + 3);
            y += 6;
          });
        }

        const dateStr = new Date().toISOString().split('T')[0];
        const pdfFilename = `Staff_Directory_${dateStr}.pdf`;
        applyReportFooter(doc);
        const res = await saveJsPdf(doc, pdfFilename, 'Staff Directory');
        if (res.success) {
          showToast(res.message);
        } else {
          showToast('Failed to export PDF');
        }
        return;
      }

      // -------------------------------------------------------------
      // 0A. AGENTS DIRECTORY REPORT
      // -------------------------------------------------------------
      if (section === 'agents') {
        const reportTitle = 'BUSINESS AGENTS DIRECTORY & CONTACTS LIST';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(reportTitle, pageWidth / 2, y, { align: 'center' });
        y += 7;

        if (business?.name) {
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(business.name, pageWidth / 2, y, { align: 'center' });
          y += 5;
        }

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, pageWidth / 2, y, { align: 'center' });
        y += 10;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Agents Summary', margin, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`Total Business Agents: ${filteredAgents.length}`, margin, y);
        y += 8;

        // Table headers
        doc.setFillColor(14, 165, 233);
        doc.rect(margin, y, pageWidth - 2 * margin, 7, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);

        const colIdx = margin + 3;
        const colName = margin + 12;
        const colShop = margin + 60;
        const colContact = margin + 105;
        const colAddr = margin + 145;

        doc.text('#', colIdx, y + 5);
        doc.text('AGENT NAME', colName, y + 5);
        doc.text('SHOP NAME', colShop, y + 5);
        doc.text('CONTACT / PHONE', colContact, y + 5);
        doc.text('ADDRESS / LOCATION', colAddr, y + 5);
        y += 8;

        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');

        if (filteredAgents.length === 0) {
          doc.text('No agents registered yet.', margin + 4, y + 5);
          y += 8;
        } else {
          filteredAgents.forEach((a, index) => {
            if (y > 270) {
              doc.addPage();
              y = 20;
            }
            if (index % 2 === 1) {
              doc.setFillColor(248, 250, 252);
              doc.rect(margin, y - 2, pageWidth - 2 * margin, 7, 'F');
            }
            doc.text(`${index + 1}`, colIdx, y + 3);
            doc.text(a.agentName.substring(0, 24), colName, y + 3);
            doc.text((a.shopName || 'N/A').substring(0, 22), colShop, y + 3);
            doc.text(a.contact.substring(0, 20), colContact, y + 3);
            doc.text((a.address || 'N/A').substring(0, 20), colAddr, y + 3);
            y += 6;
          });
        }

        const dateStr = new Date().toISOString().split('T')[0];
        const pdfFilename = `Agents_Directory_${dateStr}.pdf`;
        applyReportFooter(doc);
        const res = await saveJsPdf(doc, pdfFilename, 'Agents Directory');
        if (res.success) {
          showToast(res.message);
        } else {
          showToast('Failed to export PDF');
        }
        return;
      }

      // -------------------------------------------------------------
      // 0. CLIENT DIRECTORY REPORT (ONLY CLIENTS)
      // -------------------------------------------------------------
      if (section === 'customers') {
        const reportTitle = isSchoolMode ? 'PARENTS DIRECTORY & CONTACTS LIST' : 'CLIENT DIRECTORY & CONTACTS LIST';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(reportTitle, pageWidth / 2, y, { align: 'center' });
        y += 7;

        if (business?.name) {
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(business.name, pageWidth / 2, y, { align: 'center' });
          y += 5;
        }

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, pageWidth / 2, y, { align: 'center' });
        y += 10;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(isSchoolMode ? 'Parent Summary' : 'Client Summary', margin, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`${isSchoolMode ? 'Total Parents on Record' : 'Total Clients on Record'}: ${filteredCustomers.length}`, margin, y);
        y += 8;

        // Table headers
        doc.setFillColor(2, 132, 199);
        doc.rect(margin, y, pageWidth - 2 * margin, 7, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);

        const colIdx = margin + 3;
        const colName = margin + 12;
        const colContact = margin + 65;
        const colLoc = margin + 110;
        const colDate = margin + 155;

        doc.text('#', colIdx, y + 5);
        doc.text(isSchoolMode ? 'PARENT NAME' : 'CLIENT NAME', colName, y + 5);
        doc.text('CONTACT / PHONE', colContact, y + 5);
        doc.text('LOCATION / ADDRESS', colLoc, y + 5);
        doc.text('DATE ADDED', colDate, y + 5);
        y += 8;

        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');

        if (filteredCustomers.length === 0) {
          doc.text(isSchoolMode ? 'No parents registered yet.' : 'No clients registered yet.', margin + 4, y + 5);
          y += 8;
        } else {
          filteredCustomers.forEach((c, index) => {
            if (y > 270) {
              doc.addPage();
              y = 20;
            }
            if (index % 2 === 1) {
              doc.setFillColor(248, 250, 252);
              doc.rect(margin, y - 2, pageWidth - 2 * margin, 7, 'F');
            }
            doc.text(`${index + 1}`, colIdx, y + 3);
            doc.text(c.name.substring(0, 30), colName, y + 3);
            doc.text(c.contact.substring(0, 25), colContact, y + 3);
            doc.text((c.location || 'N/A').substring(0, 25), colLoc, y + 3);
            doc.text(new Date(c.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), colDate, y + 3);
            y += 6;
          });
        }

        const dateStr = new Date().toISOString().split('T')[0];
        const pdfFilename = `${isSchoolMode ? 'Parent_Directory' : 'Client_Directory'}_${dateStr}.pdf`;
        applyReportFooter(doc);
        const res = await saveJsPdf(doc, pdfFilename, isSchoolMode ? 'Parent Directory' : 'Client Directory');
        if (res.success) {
          showToast(res.message);
        } else {
          showToast('Failed to export PDF');
        }
        return;
      }

      // -------------------------------------------------------------
      // 1. SHOPPING LIST REPORT (ONLY SHOPPING LIST ITEMS)
      // -------------------------------------------------------------
      if (section === 'shoppingList') {
        const activeShoppingList = yearFilteredShoppingList.filter((item) => {
          if (item.hidden) return false;
          if (shoppingCategoryFilter !== 'all' && item.categoryId !== shoppingCategoryFilter) return false;
          if (shoppingFilter === 'unchecked' && item.checked) return false;
          if (shoppingFilter === 'checked' && !item.checked) return false;
          if (shoppingSearchQuery.trim()) {
            const q = shoppingSearchQuery.toLowerCase().trim();
            const matchName = item.name.toLowerCase().includes(q);
            const matchNotes = item.notes && item.notes.toLowerCase().includes(q);
            if (!matchName && !matchNotes) return false;
          }
          return true;
        });

        const activeCategoryObj = shoppingCategoryFilter !== 'all' ? shoppingCategories.find(c => c.id === shoppingCategoryFilter) : null;
        const pdfCategoryTitle = activeCategoryObj ? ` (${activeCategoryObj.name.toUpperCase()})` : '';

        const toBuyCount = activeShoppingList.filter((item) => !item.checked).length;
        const totalEstimated = activeShoppingList.reduce((acc, item) => acc + ((item.estimatedPrice || 0) * (parseFloat(item.quantity) || 1)), 0);
        const checkedEstimated = activeShoppingList.filter(i => i.checked).reduce((acc, item) => acc + ((item.estimatedPrice || 0) * (parseFloat(item.quantity) || 1)), 0);
        const now = new Date();
        const pdfDateFormatted = now.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        const pdfTimeFormatted = now.toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });
        const dateStr = `${pdfDateFormatted}, ${pdfTimeFormatted}`;

        const boxX = margin;
        const boxWidth = pageWidth - margin * 2;

        const drawPageHeader = (isFirstPage: boolean) => {
          // Top accent bar
          doc.setFillColor(2, 132, 199);
          doc.rect(0, 0, pageWidth, 3.5, 'F');

          if (isFirstPage) {
            y = 12;

            if (activeCategoryObj) {
              const catNameUpper = activeCategoryObj.name.toUpperCase();
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(8);
              const textW = doc.getTextWidth(catNameUpper);
              const badgeW = textW + 12;
              doc.setFillColor(224, 242, 254);
              doc.setDrawColor(2, 132, 199);
              doc.setLineWidth(0.3);
              doc.roundedRect(pageWidth / 2 - badgeW / 2, y, badgeW, 5.5, 2, 2, 'FD');
              doc.setTextColor(3, 105, 161);
              doc.text(catNameUpper, pageWidth / 2, y + 3.8, { align: 'center' });
              y += 10;
            }

            // Title
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(15);
            doc.setTextColor(2, 132, 199);
            doc.text('SHOPPING LIST REPORT', pageWidth / 2, y, { align: 'center' });
            y += 5.5;

            // Business name
            if (business?.name) {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(12);
              doc.setTextColor(30, 41, 59);
              doc.text(business.name, pageWidth / 2, y, { align: 'center' });
              y += 5.5;
            }

            // Date & Time string without 'Generated:' prefix
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(100, 116, 139);
            doc.text(dateStr, pageWidth / 2, y, { align: 'center' });
            y += 6.5;

            // 3-Column Summary Cards Box
            const boxHeight = 17;
            doc.setFillColor(248, 250, 252);
            doc.setDrawColor(226, 232, 240);
            doc.setLineWidth(0.35);
            doc.roundedRect(boxX, y, boxWidth, boxHeight, 3, 3, 'FD');

            const colW = boxWidth / 3;

            // Col 1: Total Budget
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            doc.setTextColor(100, 116, 139);
            doc.text('TOTAL BUDGET', boxX + colW * 0.5, y + 6, { align: 'center' });
            doc.setFontSize(10.5);
            doc.setTextColor(2, 132, 199);
            doc.text(`${currency} ${totalEstimated.toLocaleString()}`, boxX + colW * 0.5, y + 12.5, { align: 'center' });

            // Divider 1
            doc.setDrawColor(226, 232, 240);
            doc.line(boxX + colW, y + 3, boxX + colW, y + boxHeight - 3);

            // Col 2: Completed
            doc.setFontSize(7);
            doc.setTextColor(100, 116, 139);
            doc.text('COMPLETED', boxX + colW * 1.5, y + 6, { align: 'center' });
            doc.setFontSize(10.5);
            doc.setTextColor(16, 185, 129);
            doc.text(`${currency} ${checkedEstimated.toLocaleString()}`, boxX + colW * 1.5, y + 12.5, { align: 'center' });

            // Divider 2
            doc.line(boxX + colW * 2, y + 3, boxX + colW * 2, y + boxHeight - 3);

            // Col 3: To Buy
            doc.setFontSize(7);
            doc.setTextColor(100, 116, 139);
            doc.text('TO BUY', boxX + colW * 2.5, y + 6, { align: 'center' });
            doc.setFontSize(10.5);
            doc.setTextColor(245, 158, 11);
            doc.text(`${toBuyCount} items`, boxX + colW * 2.5, y + 12.5, { align: 'center' });

            y += boxHeight + 8;

            // Section Header
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10.5);
            doc.setTextColor(51, 65, 85);
            doc.text(`ITEMS CHECKLIST (${activeShoppingList.length})`, boxX, y);
            y += 2.5;
            doc.setDrawColor(203, 213, 225);
            doc.setLineWidth(0.4);
            doc.line(boxX, y, boxX + boxWidth, y);
            y += 5;
          } else {
            y = 14;
          }

          // Table Headers Row: ITEM NAME | QTY | EST. PRICE | TOTAL BUDGET | STATUS
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(100, 116, 139);
          doc.text('ITEM NAME', boxX + 6, y);
          doc.text('QTY', boxX + 78, y, { align: 'center' });
          doc.text('EST. PRICE', boxX + 114, y, { align: 'right' });
          doc.text('TOTAL', boxX + 152, y, { align: 'right' });
          doc.text('STATUS', boxX + 172, y, { align: 'center' });

          y += 2;
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.25);
          doc.line(boxX, y, boxX + boxWidth, y);
          y += 4.5;
        };

        drawPageHeader(true);

        if (activeShoppingList.length === 0) {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(9);
          doc.setTextColor(148, 163, 184);
          doc.text('No shopping list items recorded.', pageWidth / 2, y + 8, { align: 'center' });
          y += 20;
        } else {
          activeShoppingList.forEach((item) => {
            if (y > 265) {
              doc.addPage();
              drawPageHeader(false);
            }

            const cat = shoppingCategories.find((c) => c.id === item.categoryId)?.name || '';
            const qtyNum = parseFloat(item.quantity) || 1;
            const unitPrice = item.estimatedPrice || 0;
            const totalCost = unitPrice * qtyNum;
            const priceStr = item.estimatedPrice ? `${currency} ${item.estimatedPrice.toLocaleString()}` : '-';
            const totalStr = totalCost > 0 ? `${currency} ${totalCost.toLocaleString()}` : '-';
            const qtyDisplay = item.quantity && item.quantity.trim() !== '' ? item.quantity : '1';
            const isDone = Boolean(item.checked);

            // Checkbox Circle
            const circleX = boxX + 2.5;
            const circleY = y - 1;
            if (isDone) {
              doc.setFillColor(16, 185, 129);
              doc.circle(circleX, circleY, 1.6, 'F');
              doc.setDrawColor(255, 255, 255);
              doc.setLineWidth(0.4);
              doc.line(circleX - 0.7, circleY, circleX - 0.1, circleY + 0.7);
              doc.line(circleX - 0.1, circleY + 0.7, circleX + 0.8, circleY - 0.6);
            } else {
              doc.setDrawColor(203, 213, 225);
              doc.setLineWidth(0.3);
              doc.circle(circleX, circleY, 1.6, 'S');
            }

            // Item Name (Max width 68mm)
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            if (isDone) {
              doc.setTextColor(100, 116, 139);
            } else {
              doc.setTextColor(15, 23, 42);
            }
            const nameLine = doc.splitTextToSize(item.name, 68)[0];
            doc.text(nameLine, boxX + 6, y);

            // Subtitle: Note only (Category names omitted from shopping list)
            let detailParts: string[] = [];
            if (item.notes && item.notes.trim() !== '') detailParts.push(`Note: ${item.notes.trim()}`);
            const hasDetails = detailParts.length > 0;
            if (hasDetails) {
              doc.setFont('helvetica', 'italic');
              doc.setFontSize(7.2);
              doc.setTextColor(100, 116, 139);
              const detailLine = doc.splitTextToSize(detailParts.join('  •  '), 68)[0];
              doc.text(detailLine, boxX + 6, y + 3.8);
            }

            // QTY (Centered)
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(51, 65, 85);
            doc.text(qtyDisplay, boxX + 78, y, { align: 'center' });

            // EST. PRICE (Unit Price, right-aligned)
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(71, 85, 105);
            doc.text(priceStr, boxX + 114, y, { align: 'right' });

            // TOTAL BUDGET (Line Total, bold, right-aligned)
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            if (isDone) {
              doc.setTextColor(16, 185, 129);
            } else {
              doc.setTextColor(2, 132, 199);
            }
            doc.text(totalStr, boxX + 152, y, { align: 'right' });

            // STATUS (Rounded Pill Badge)
            const badgeW = 19;
            const badgeH = 4.8;
            const badgeX = boxX + 162.5;
            const badgeY = y - 3.4;
            if (isDone) {
              doc.setFillColor(236, 253, 245);
              doc.setDrawColor(16, 185, 129);
              doc.setLineWidth(0.25);
              doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.4, 1.4, 'FD');
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6.8);
              doc.setTextColor(16, 185, 129);
              doc.text('BOUGHT', badgeX + badgeW / 2, y - 0.2, { align: 'center' });
            } else {
              doc.setFillColor(255, 251, 235);
              doc.setDrawColor(245, 158, 11);
              doc.setLineWidth(0.25);
              doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.4, 1.4, 'FD');
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6.8);
              doc.setTextColor(245, 158, 11);
              doc.text('TO BUY', badgeX + badgeW / 2, y - 0.2, { align: 'center' });
            }

            // Row divider line
            const rowBottom = y + (hasDetails ? 6.5 : 4.5);
            doc.setDrawColor(241, 245, 249);
            doc.setLineWidth(0.2);
            doc.line(boxX, rowBottom, boxX + boxWidth, rowBottom);
            y = rowBottom + 4.5;
          });
        }

        applyReportFooter(doc);

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const pdfFilename = `Shopping_List_${timestamp}.pdf`;
        const res = await saveJsPdf(doc, pdfFilename, 'Shopping List');
        if (res.success) {
          showToast(res.message);
        } else {
          showToast('Failed to export PDF');
        }
        return;
      }

      // -------------------------------------------------------------
      // 2. SALES REPORT (ONLY SALES RECORDS)
      // -------------------------------------------------------------
      if (section === 'sales') {
        const reportTitle = isTransportMode
          ? 'TRIP INCOME REPORT'
          : isServicesMode
          ? 'SERVICE INCOME REPORT'
          : 'SALES REPORT';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(reportTitle, pageWidth / 2, y, { align: 'center' });
        y += 7;

        if (business?.name) {
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(business.name, pageWidth / 2, y, { align: 'center' });
          y += 5;
        }

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`Period: ${getSalePeriodTitle()} • Generated: ${new Date().toLocaleDateString('en-GB')}`, pageWidth / 2, y, { align: 'center' });
        y += 10;

        // Sales Summary
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(
          isTransportMode
            ? 'Trip Income Summary'
            : isServicesMode
            ? 'Service Income Summary'
            : 'Sales Summary',
          margin,
          y
        );
        y += 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        const totalSalesAmount = filteredSalesList.reduce((sum, s) => sum + (s.totalPrice || 0), 0);
        const totalProfitAmount = filteredSalesList.reduce((sum, s) => sum + (s.profit || 0), 0);
        const totalItemsCount = filteredSalesList.reduce((sum, s) => sum + (s.quantity || 1), 0);

        doc.text(
          `${isTransportMode ? 'Total Trip Income' : isServicesMode ? 'Total Service Income' : 'Total Sales Revenue'}: ${currency} ${totalSalesAmount.toLocaleString()}`,
          margin,
          y
        );
        y += 5;
        if (!isTransportMode && !isServicesMode) {
          doc.text(`Total Estimated Profit: ${currency} ${totalProfitAmount.toLocaleString()}`, margin, y);
          y += 5;
        }
        doc.text(
          isTransportMode
            ? `Trips Logged: ${filteredSalesList.length}`
            : isServicesMode
            ? `Services Logged: ${filteredSalesList.length}`
            : `Total Items Sold: ${totalItemsCount} units  |  Transactions: ${filteredSalesList.length}`,
          margin,
          y
        );
        y += 10;

        // Sales Table Header
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(
          isTransportMode
            ? 'Trip Income Records'
            : isServicesMode
            ? 'Service Income Records'
            : 'Sales Records',
          margin,
          y
        );
        y += 6;
        doc.setFont('courier', 'bold');
        doc.setFontSize(8);

        doc.text('DATE', margin, y);
        doc.text(isTransportMode ? 'ROUTE' : isServicesMode ? 'SERVICE' : 'PRODUCT', margin + 25, y);
        doc.text(isTransportMode ? 'TRIP' : isServicesMode ? 'JOB' : 'QTY', margin + 85, y);
        doc.text(isTransportMode ? 'FARE' : isServicesMode ? 'FEE' : 'TOTAL', margin + 102, y);
        doc.text(isTransportMode || isServicesMode ? 'NET' : 'PROFIT', margin + 130, y);
        doc.text('CLIENT', margin + 155, y);

        y += 2;
        doc.line(margin, y, pageWidth - margin, y);
        y += 4;

        doc.setFont('courier', 'normal');

        if (filteredSalesList.length === 0) {
          doc.text(
            isTransportMode
              ? 'No trip income recorded for this period.'
              : isServicesMode
              ? 'No service income recorded for this period.'
              : 'No sales recorded for this period.',
            margin,
            y
          );
          y += 6;
        } else {
          filteredSalesList.forEach((s) => {
            if (y > 270) {
              doc.addPage();
              y = 20;
              doc.setFont('courier', 'bold');
              doc.text('DATE', margin, y);
              doc.text(isTransportMode ? 'ROUTE' : isServicesMode ? 'SERVICE' : 'PRODUCT', margin + 25, y);
              doc.text(isTransportMode ? 'TRIP' : isServicesMode ? 'JOB' : 'QTY', margin + 85, y);
              doc.text(isTransportMode ? 'FARE' : isServicesMode ? 'FEE' : 'TOTAL', margin + 102, y);
              doc.text(isTransportMode || isServicesMode ? 'NET' : 'PROFIT', margin + 130, y);
              doc.text('CLIENT', margin + 155, y);
              y += 2;
              doc.line(margin, y, pageWidth - margin, y);
              y += 4;
              doc.setFont('courier', 'normal');
            }
            const dateStr = (s.date || s.createdAt || '').substring(0, 10);
            const prodName = s.productName.length > 25 ? s.productName.substring(0, 23) + '..' : s.productName;
            const client = (s.customerName || '-').length > 18 ? (s.customerName || '-').substring(0, 16) + '..' : (s.customerName || '-');

            doc.text(dateStr, margin, y);
            doc.text(prodName, margin + 25, y);
            doc.text(`${formatQtyNumber(s.quantity)}${s.unitName ? ` ${s.unitName.slice(0, 5)}` : ''}`, margin + 85, y);
            doc.text(`${s.totalPrice.toLocaleString()}`, margin + 102, y);
            doc.text(`${s.profit.toLocaleString()}`, margin + 130, y);
            doc.text(client, margin + 155, y);
            y += 4;
          });
        }

        const pdfFilename = `${
          isTransportMode ? 'Trip_Income_Report' : isServicesMode ? 'Service_Income_Report' : 'Sales_Report'
        }_${saleDateFilter === 'custom-year' ? saleSelectedYear : saleDateFilter}_${new Date().toISOString().split('T')[0]}.pdf`;
        applyReportFooter(doc);
        const res = await saveJsPdf(
          doc,
          pdfFilename,
          isTransportMode ? 'Trip Income Report' : isServicesMode ? 'Service Income Report' : 'Sales Report'
        );
        if (res.success) {
          showToast(res.message);
        } else {
          showToast('Failed to export PDF');
        }
        return;
      }

      // -------------------------------------------------------------
      // 3. STOCK REPORT (ONLY STOCK INVENTORY)
      // -------------------------------------------------------------
      if (section === 'stock') {
        const reportTitle = 'STOCK INVENTORY REPORT';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(reportTitle, pageWidth / 2, y, { align: 'center' });
        y += 7;

        if (business?.name) {
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(business.name, pageWidth / 2, y, { align: 'center' });
          y += 5;
        }

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`Current Stock Status as of ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, pageWidth / 2, y, { align: 'center' });
        y += 10;

        // Stock Summary
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Stock Valuation Summary', margin, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`Total Product Types (SKUs): ${yearFilteredProducts.length}  |  Total Base Units in Stock: ${formatQtyNumber(stockAnalytics.totalItems)}`, margin, y);
        y += 5;
        doc.text(`Total Cost Value: ${currency} ${stockAnalytics.totalCostValue.toLocaleString()}`, margin, y);
        y += 5;
        doc.text(`Total Retail Valuation: ${currency} ${stockAnalytics.totalRetailValue.toLocaleString()}`, margin, y);
        y += 5;
        const potentialProfit = stockAnalytics.potentialProfit;
        doc.text(`Potential Gross Profit: ${currency} ${potentialProfit.toLocaleString()}`, margin, y);
        y += 5;
        const inStockCount = yearFilteredProducts.filter((p) => p.quantity > 0).length;
        doc.text(`Stock Status: ${inStockCount} In-Stock, ${stockLowCount} Low-Stock (<5), ${stockOutCount} Out-of-Stock`, margin, y);
        y += 10;

        // Stock Table Header
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Products Inventory List', margin, y);
        y += 6;
        doc.setFont('courier', 'bold');
        doc.setFontSize(8);

        doc.text('ID', margin, y);
        doc.text('PRODUCT', margin + 15, y);
        doc.text('CATEGORY', margin + 68, y);
        doc.text('QTY', margin + 104, y);
        doc.text('COST', margin + 125, y);
        doc.text('SELL', margin + 146, y);
        doc.text('VALUE', margin + 165, y);

        y += 2;
        doc.line(margin, y, pageWidth - margin, y);
        y += 4;

        doc.setFont('courier', 'normal');

        if (yearFilteredProducts.length === 0) {
          doc.text('No products in stock.', margin, y);
          y += 6;
        } else {
          yearFilteredProducts.forEach((p) => {
            if (y > 270) {
              doc.addPage();
              y = 20;
              doc.setFont('courier', 'bold');
              doc.text('ID', margin, y);
              doc.text('PRODUCT', margin + 15, y);
              doc.text('CATEGORY', margin + 68, y);
              doc.text('QTY', margin + 104, y);
              doc.text('COST', margin + 125, y);
              doc.text('SELL', margin + 146, y);
              doc.text('VALUE', margin + 165, y);
              y += 2;
              doc.line(margin, y, pageWidth - margin, y);
              y += 4;
              doc.setFont('courier', 'normal');
            }
            const idStr = p.itemId ? `#${p.itemId}` : '-';
            const prodName = p.name.length > 25 ? p.name.substring(0, 23) + '..' : p.name;
            const cat = productCategories.find((c) => c.id === p.categoryId)?.name || 'General';
            const catName = cat.length > 16 ? cat.substring(0, 14) + '..' : cat;
            const val = getProductStockValuation(p);
            const qtyLabel = `${formatQtyNumber(p.quantity)} ${getProductBaseUnit(p)}`.slice(0, 11);

            doc.text(idStr, margin, y);
            doc.text(prodName, margin + 15, y);
            doc.text(catName, margin + 68, y);
            doc.text(qtyLabel, margin + 104, y);
            doc.text(`${val.costPerBaseUnit.toLocaleString()}`, margin + 125, y);
            doc.text(`${val.baseSellingPrice.toLocaleString()}`, margin + 146, y);
            doc.text(`${val.totalRetailValue.toLocaleString()}`, margin + 165, y);
            y += 4;
          });
        }

        const pdfFilename = `Stock_Report_${new Date().toISOString().split('T')[0]}.pdf`;
        applyReportFooter(doc);
        const res = await saveJsPdf(doc, pdfFilename, 'Stock Report');
        if (res.success) {
          showToast(res.message);
        } else {
          showToast('Failed to export PDF');
        }
        return;
      }

      // -------------------------------------------------------------
      // 4. EXPENSES REPORT (ONLY EXPENSES)
      // -------------------------------------------------------------
      if (section === 'expense') {
        const reportTitle = 'EXPENSES REPORT';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(reportTitle, pageWidth / 2, y, { align: 'center' });
        y += 7;

        if (business?.name) {
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(business.name, pageWidth / 2, y, { align: 'center' });
          y += 5;
        }

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`Period: ${getExpensePeriodTitle()} • Generated: ${new Date().toLocaleDateString('en-GB')}`, pageWidth / 2, y, { align: 'center' });
        y += 10;

        // Expenses Summary
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Expenses Summary', margin, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`Total Expenses: ${currency} ${filteredExpensesTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, margin, y);
        y += 5;
        doc.text(`Total Recorded Entries: ${filteredExpenses.length}`, margin, y);
        y += 10;

        // Expenses Table Header
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Expense Entries', margin, y);
        y += 6;
        doc.setFont('courier', 'bold');
        doc.setFontSize(8);

        doc.text('DATE', margin, y);
        doc.text('TITLE', margin + 25, y);
        doc.text('CATEGORY', margin + 85, y);
        doc.text('NOTES', margin + 120, y);
        doc.text('AMOUNT', margin + 155, y);

        y += 2;
        doc.line(margin, y, pageWidth - margin, y);
        y += 4;

        doc.setFont('courier', 'normal');

        if (filteredExpenses.length === 0) {
          doc.text('No expenses recorded for this period.', margin, y);
          y += 6;
        } else {
          filteredExpenses.forEach((e) => {
            if (y > 270) {
              doc.addPage();
              y = 20;
              doc.setFont('courier', 'bold');
              doc.text('DATE', margin, y);
              doc.text('TITLE', margin + 25, y);
              doc.text('CATEGORY', margin + 85, y);
              doc.text('NOTES', margin + 120, y);
              doc.text('AMOUNT', margin + 155, y);
              y += 2;
              doc.line(margin, y, pageWidth - margin, y);
              y += 4;
              doc.setFont('courier', 'normal');
            }
            const dateStr = (e.date || e.createdAt || '').substring(0, 10);
            const title = e.title.length > 28 ? e.title.substring(0, 26) + '..' : e.title;
            const cat = (e.category || '-').length > 18 ? (e.category || '-').substring(0, 16) + '..' : (e.category || '-');
            const notes = (e.notes || '-').length > 18 ? (e.notes || '-').substring(0, 16) + '..' : (e.notes || '-');

            doc.text(dateStr, margin, y);
            doc.text(title, margin + 25, y);
            doc.text(cat, margin + 85, y);
            doc.text(notes, margin + 120, y);
            doc.text(`${currency} ${e.amount.toLocaleString()}`, margin + 155, y);
            y += 4;
          });

          y += 4;
          doc.setFont('courier', 'bold');
          doc.text(`TOTAL: ${currency} ${filteredExpensesTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, margin + 120, y);
        }

        const pdfFilename = `Expenses_Report_${expenseFilter === 'custom-year' ? expenseSelectedYear : expenseFilter}_${new Date().toISOString().split('T')[0]}.pdf`;
        applyReportFooter(doc);
        const res = await saveJsPdf(doc, pdfFilename, 'Expenses Report');
        if (res.success) {
          showToast(res.message);
        } else {
          showToast('Failed to export PDF');
        }
        return;
      }

      // -------------------------------------------------------------
      // 5. DEBTS REPORT (ONLY DEBTS & CUSTOMER CREDIT)
      // -------------------------------------------------------------
      if (section === 'debts') {
        const reportTitle = 'DEBTS & CREDIT REPORT';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text(reportTitle, pageWidth / 2, y, { align: 'center' });
        y += 7;

        if (business?.name) {
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(business.name, pageWidth / 2, y, { align: 'center' });
          y += 5;
        }

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`Period: ${getDebtPeriodTitle()} • Generated: ${new Date().toLocaleDateString('en-GB')}`, pageWidth / 2, y, { align: 'center' });
        y += 10;

        // Debts Summary
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Debts Summary', margin, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`Total Outstanding / Demanded: ${currency} ${totalOutstandingDebts.toLocaleString()}`, margin, y);
        y += 5;
        doc.text(`Total Recovered / Paid: ${currency} ${totalRecoveredDebts.toLocaleString()}`, margin, y);
        y += 5;
        doc.text(`Total Records: ${timeFilteredDebts.length} (${unpaidDebtsCount} currently unpaid or partial)`, margin, y);
        y += 10;

        // Debts Table Header
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Debts & Demands List', margin, y);
        y += 6;
        doc.setFont('courier', 'bold');
        doc.setFontSize(8);

        doc.text('DATE', margin, y);
        doc.text('CUSTOMER', margin + 22, y);
        doc.text('PHONE', margin + 62, y);
        doc.text('ITEM/INFO', margin + 92, y);
        doc.text('STATUS', margin + 130, y);
        doc.text('AMOUNT', margin + 155, y);

        y += 2;
        doc.line(margin, y, pageWidth - margin, y);
        y += 4;

        doc.setFont('courier', 'normal');

        if (timeFilteredDebts.length === 0) {
          doc.text('No debts recorded for this period.', margin, y);
          y += 6;
        } else {
          timeFilteredDebts.forEach((d) => {
            if (y > 270) {
              doc.addPage();
              y = 20;
              doc.setFont('courier', 'bold');
              doc.text('DATE', margin, y);
              doc.text('CUSTOMER', margin + 22, y);
              doc.text('PHONE', margin + 62, y);
              doc.text('ITEM/INFO', margin + 92, y);
              doc.text('STATUS', margin + 130, y);
              doc.text('AMOUNT', margin + 155, y);
              y += 2;
              doc.line(margin, y, pageWidth - margin, y);
              y += 4;
              doc.setFont('courier', 'normal');
            }
            const dateStr = (d.date || d.createdAt || '').substring(0, 10);
            const cust = d.customerName.length > 20 ? d.customerName.substring(0, 18) + '..' : d.customerName;
            const phone = (d.phone || '-').length > 15 ? (d.phone || '-').substring(0, 13) + '..' : (d.phone || '-');
            const item = (d.productTaken || d.description || '-').length > 18 ? (d.productTaken || d.description || '-').substring(0, 16) + '..' : (d.productTaken || d.description || '-');
            const status = (d.status || (d.isPaid ? 'paid' : 'unpaid')).toUpperCase();

            doc.text(dateStr, margin, y);
            doc.text(cust, margin + 22, y);
            doc.text(phone, margin + 62, y);
            doc.text(item, margin + 92, y);
            doc.text(status, margin + 130, y);
            doc.text(`${currency} ${d.amount.toLocaleString()}`, margin + 155, y);
            y += 4;
          });
        }

        const pdfFilename = `Debts_Report_${debtTimeFilter === 'custom-year' ? debtSelectedYear : debtTimeFilter}_${new Date().toISOString().split('T')[0]}.pdf`;
        applyReportFooter(doc);
        const res = await saveJsPdf(doc, pdfFilename, 'Debts Report');
        if (res.success) {
          showToast(res.message);
        } else {
          showToast('Failed to export PDF');
        }
        return;
      }

      // -------------------------------------------------------------
      // 6. BUSINESS REPORT (COMBINED OVERVIEW FOR REPORT TAB)
      // -------------------------------------------------------------
      const reportTitle = 'BUSINESS PERFORMANCE & INVENTORY REPORT';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text(reportTitle, pageWidth / 2, y, { align: 'center' });
      y += 7;

      if (business?.name) {
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.text(business.name, pageWidth / 2, y, { align: 'center' });
        y += 5;
      }

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text(`Period: ${getReportPeriodTitle()} • Generated: ${new Date().toLocaleDateString('en-GB')}`, pageWidth / 2, y, { align: 'center' });
      y += 10;

      // Executive Financial Summary
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Financial & Operational Summary', margin, y);
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Total Sales (Inc. Staff Logged): ${currency} ${periodTotalSales.toLocaleString()}`, margin, y);
      y += 5;
      doc.text(`Staff Logged Sales Volume: ${currency} ${workerPeriodSalesAnalytics.totalStaffSalesVolume.toLocaleString()} (${workerPeriodSalesAnalytics.periodStaffSales.length} records)`, margin, y);
      y += 5;
      doc.text(`Gross Sales Profit: ${currency} ${periodTotalProfit.toLocaleString()}`, margin, y);
      y += 5;
      doc.text(`Total Period Expenses: ${currency} ${reportMetrics.totalExpenses.toLocaleString()}`, margin, y);
      y += 5;
      const netProfit = periodTotalProfit - reportMetrics.totalExpenses;
      doc.text(`Net Estimated Income: ${currency} ${netProfit.toLocaleString()}`, margin, y);
      y += 5;
      doc.text(`Stock Asset Value: ${currency} ${stockAnalytics.totalCostValue.toLocaleString()} (${stockAnalytics.totalItems} units available)`, margin, y);
      y += 5;
      if (!isSchoolMode && !isTransportMode && !isServicesMode && !isHotelMode) {
        doc.text(`Agent Owed Balance: ${currency} ${agentPeriodAnalytics.totalRemainingBalance.toLocaleString()} (${agentPeriodAnalytics.totalConsignmentTaken.toLocaleString()} taken)`, margin, y);
        y += 5;
      }
      doc.text(`Customer Outstanding Debts: ${currency} ${totalOutstandingDebts.toLocaleString()}`, margin, y);
      y += 10;

      // Sales Table
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Sales History', margin, y);
      y += 6;
      doc.setFont('courier', 'bold');
      doc.setFontSize(8);

      doc.text('DATE', margin, y);
      doc.text('PRODUCT', margin + 25, y);
      doc.text('QTY', margin + 85, y);
      doc.text('TOTAL', margin + 100, y);
      doc.text('PROFIT', margin + 130, y);

      y += 2;
      doc.line(margin, y, pageWidth - margin, y);
      y += 4;

      doc.setFont('courier', 'normal');

      periodSales.forEach((s) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
          doc.setFont('courier', 'bold');
          doc.text('DATE', margin, y);
          doc.text('PRODUCT', margin + 25, y);
          doc.text('QTY', margin + 85, y);
          doc.text('TOTAL', margin + 100, y);
          doc.text('PROFIT', margin + 130, y);
          y += 2;
          doc.line(margin, y, pageWidth - margin, y);
          y += 4;
          doc.setFont('courier', 'normal');
        }
        const dateStr = (s.date || s.createdAt || '').substring(0, 10);
        const prodName = s.productName.length > 25 ? s.productName.substring(0, 23) + '..' : s.productName;
        doc.text(dateStr, margin, y);
        doc.text(prodName, margin + 25, y);
        doc.text(String(s.quantity), margin + 85, y);
        doc.text(`${s.totalPrice.toLocaleString()}`, margin + 100, y);
        doc.text(`${s.profit.toLocaleString()}`, margin + 130, y);
        y += 4;
      });

      y += 8;
      if (y > 240) {
        doc.addPage();
        y = 20;
      }

      // Stock Table
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Current Stock Overview', margin, y);
      y += 6;
      doc.setFont('courier', 'bold');
      doc.setFontSize(8);

      doc.text('PRODUCT', margin, y);
      doc.text('STOCK', margin + 65, y);
      doc.text('COST', margin + 85, y);
      doc.text('SELL', margin + 115, y);
      doc.text('VALUE', margin + 145, y);

      y += 2;
      doc.line(margin, y, pageWidth - margin, y);
      y += 4;

      doc.setFont('courier', 'normal');

      products.forEach((p) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
          doc.setFont('courier', 'bold');
          doc.text('PRODUCT', margin, y);
          doc.text('STOCK', margin + 65, y);
          doc.text('COST', margin + 85, y);
          doc.text('SELL', margin + 115, y);
          doc.text('VALUE', margin + 145, y);
          y += 2;
          doc.line(margin, y, pageWidth - margin, y);
          y += 4;
          doc.setFont('courier', 'normal');
        }
        const prodName = p.name.length > 30 ? p.name.substring(0, 28) + '..' : p.name;
        doc.text(prodName, margin, y);
        doc.text(String(p.quantity), margin + 65, y);
        doc.text(`${p.costPrice.toLocaleString()}`, margin + 85, y);
        doc.text(`${p.sellingPrice.toLocaleString()}`, margin + 115, y);
        doc.text(`${(p.quantity * p.sellingPrice).toLocaleString()}`, margin + 145, y);
        y += 4;
      });

      // Agent Consignment & Ledger Overview Table
      if (!isSchoolMode && !isTransportMode && !isServicesMode && !isHotelMode) {
        y += 8;
        if (y > 240) {
          doc.addPage();
          y = 20;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Agent Consignment & Ledger Summary', margin, y);
        y += 6;
        doc.setFont('courier', 'bold');
        doc.setFontSize(8);

        doc.text('AGENT', margin, y);
        doc.text('SHOP/LOC', margin + 50, y);
        doc.text('TAKEN VALUE', margin + 95, y);
        doc.text('CASH PAID', margin + 130, y);
        doc.text('OWED BAL', margin + 160, y);

        y += 2;
        doc.line(margin, y, pageWidth - margin, y);
        y += 4;

        doc.setFont('courier', 'normal');

        agentPeriodAnalytics.agentBreakdown.forEach((ab) => {
          if (y > 270) {
            doc.addPage();
            y = 20;
            doc.setFont('courier', 'bold');
            doc.text('AGENT', margin, y);
            doc.text('SHOP/LOC', margin + 50, y);
            doc.text('TAKEN VALUE', margin + 95, y);
            doc.text('CASH PAID', margin + 130, y);
            doc.text('OWED BAL', margin + 160, y);
            y += 2;
            doc.line(margin, y, pageWidth - margin, y);
            y += 4;
            doc.setFont('courier', 'normal');
          }
          const name = ab.agent.agentName.length > 22 ? ab.agent.agentName.substring(0, 20) + '..' : ab.agent.agentName;
          const shop = (ab.agent.shopName || '-').length > 20 ? (ab.agent.shopName || '-').substring(0, 18) + '..' : (ab.agent.shopName || '-');
          doc.text(name, margin, y);
          doc.text(shop, margin + 50, y);
          doc.text(`${ab.takenValue.toLocaleString()}`, margin + 95, y);
          doc.text(`${ab.cashPaid.toLocaleString()}`, margin + 130, y);
          doc.text(`${ab.remainingBalance.toLocaleString()}`, margin + 160, y);
          y += 4;
        });
      }

      // Staff Sales & Performance Overview Table
      y += 8;
      if (y > 240) {
        doc.addPage();
        y = 20;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Staff Sales & Commission Summary', margin, y);
      y += 6;
      doc.setFont('courier', 'bold');
      doc.setFontSize(8);

      doc.text('STAFF MEMBER', margin, y);
      doc.text('ROLE', margin + 55, y);
      doc.text('SALES QTY', margin + 95, y);
      doc.text('TOTAL SALES', margin + 125, y);
      doc.text('COMMISSION', margin + 160, y);

      y += 2;
      doc.line(margin, y, pageWidth - margin, y);
      y += 4;

      doc.setFont('courier', 'normal');

      workerPeriodSalesAnalytics.workerBreakdown.forEach((wb) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
          doc.setFont('courier', 'bold');
          doc.text('STAFF MEMBER', margin, y);
          doc.text('ROLE', margin + 55, y);
          doc.text('SALES QTY', margin + 95, y);
          doc.text('TOTAL SALES', margin + 125, y);
          doc.text('COMMISSION', margin + 160, y);
          y += 2;
          doc.line(margin, y, pageWidth - margin, y);
          y += 4;
          doc.setFont('courier', 'normal');
        }
        const wName = wb.worker.name.length > 24 ? wb.worker.name.substring(0, 22) + '..' : wb.worker.name;
        const wRole = (wb.worker.role || '-').length > 18 ? (wb.worker.role || '-').substring(0, 16) + '..' : (wb.worker.role || '-');
        doc.text(wName, margin, y);
        doc.text(wRole, margin + 55, y);
        doc.text(String(wb.salesCount), margin + 95, y);
        doc.text(`${wb.totalSales.toLocaleString()}`, margin + 125, y);
        doc.text(`${wb.totalCommission.toLocaleString()}`, margin + 160, y);
        y += 4;
      });

      if (isHotelMode && facilityReportAnalytics.facilityBreakdown.length > 0) {
        y += 8;
        if (y > 240) {
          doc.addPage();
          y = 20;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Hotel Facilities & Services Performance', margin, y);
        y += 5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(
          `Paid Revenue Received: ${currency} ${facilityReportAnalytics.totalRevenueReceived.toLocaleString()} (${facilityReportAnalytics.totalPaidUsers} paid users) | Outstanding Debts: ${currency} ${facilityReportAnalytics.totalOutstandingDebt.toLocaleString()}`,
          margin,
          y
        );
        y += 6;
        doc.setFont('courier', 'bold');
        doc.text('FACILITY', margin, y);
        doc.text('USERS', margin + 62, y);
        doc.text('PAID', margin + 85, y);
        doc.text('REVENUE', margin + 112, y);
        doc.text('UNPAID DEBT', margin + 152, y);
        y += 2;
        doc.line(margin, y, pageWidth - margin, y);
        y += 4;
        doc.setFont('courier', 'normal');
        facilityReportAnalytics.facilityBreakdown.forEach((fb) => {
          if (y > 270) {
            doc.addPage();
            y = 20;
            doc.setFont('courier', 'bold');
            doc.text('FACILITY', margin, y);
            doc.text('USERS', margin + 62, y);
            doc.text('PAID', margin + 85, y);
            doc.text('REVENUE', margin + 112, y);
            doc.text('UNPAID DEBT', margin + 152, y);
            y += 2;
            doc.line(margin, y, pageWidth - margin, y);
            y += 4;
            doc.setFont('courier', 'normal');
          }
          const fName = fb.facilityName.length > 26 ? fb.facilityName.substring(0, 24) + '..' : fb.facilityName;
          doc.text(fName, margin, y);
          doc.text(String(fb.totalCustomers), margin + 62, y);
          doc.text(String(fb.paidUsers), margin + 85, y);
          doc.text(`${fb.revenueReceived.toLocaleString()}`, margin + 112, y);
          doc.text(`${fb.outstandingDebt.toLocaleString()}`, margin + 152, y);
          y += 4;
        });
      }

      const pdfFilename = `Business_Report_${reportTimeFilter === 'custom-year' ? reportSelectedYear : reportTimeFilter}_${new Date().toISOString().split('T')[0]}.pdf`;
      applyReportFooter(doc);
      const res = await saveJsPdf(doc, pdfFilename, 'Business Report');
      if (res.success) {
        showToast(res.message);
      } else {
        showToast('Failed to export PDF');
      }
    } catch (err) {
      console.error('Error generating PDF:', err);
      showToast('Failed to export PDF');
    }
  };


  const renderAddProductForm = () => {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-xl border border-sky-100 dark:border-slate-800 animate-fadeIn">
        {editingProductId && (
          <div className="mb-4 flex items-center justify-between p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
            <span className="font-semibold">Editing Product #{itemId}</span>
            <button
              type="button"
              onClick={() => {
                setEditingProductId(null);
                setName('');
                setImage(undefined);
                setSelectedSizes([]);
                setQuantity(1);
                setCostPrice('0.0');
                setSellingPrice('0.0');
                setItemId(StorageService.getNextInventoryItemId());
              }}
              className="font-bold text-amber-700 underline"
            >
              Cancel Edit
            </button>
          </div>
        )}

        <form onSubmit={handleSaveProduct} className="space-y-4">
          {/* Product Photo Upload - Google Drive Required */}
          <div className="flex flex-col items-center justify-center pt-1 pb-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={isCompressingImage}
              onClick={() => handleOpenGatedPhotoPicker('stock product', 'product')}
              className="w-24 h-24 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition flex items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-600 relative overflow-hidden group shadow-inner"
              title="Upload product photo (saved to Google Drive)"
            >
              {isCompressingImage ? (
                <div className="flex flex-col items-center justify-center text-sky-600 dark:text-sky-400 p-1">
                  <Loader2 className="w-6 h-6 animate-spin mb-1" />
                  <span className="text-[9px] font-bold">Compressing...</span>
                </div>
              ) : image ? (
                <img src={image} alt="Product" className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 group-hover:scale-105 transition-transform">
                  <div className="w-12 h-12 rounded-full border-4 border-slate-300 dark:border-slate-600 flex items-center justify-center">
                    <Camera className="w-6 h-6 text-slate-400" />
                  </div>
                </div>
              )}
            </button>
            {!isDriveConnected ? (
              <div className="mt-2 flex flex-col items-center gap-1.5 text-center">
                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  Connect Google Drive to upload &amp; save product photos
                </span>
                <button
                  type="button"
                  disabled={isConnectingDrive}
                  onClick={() => handleConnectDriveFromPhotoPrompt()}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-xs"
                >
                  {isConnectingDrive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cloud className="w-3.5 h-3.5" />}
                  <span>{isConnectingDrive ? 'Connecting...' : 'Connect Google Drive'}</span>
                </button>
              </div>
            ) : (
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1.5">
                Auto-compressed WebP • Saved to Google Drive
              </span>
            )}
            {image && (
              <button
                type="button"
                onClick={() => setImage(undefined)}
                className="text-[11px] text-rose-500 font-semibold mt-1 hover:underline"
              >
                Remove Photo
              </button>
            )}
          </div>

          {/* ITEM ID (With AUTO button & Duplicate Warning) */}
          {(() => {
            const trimmedInputId = itemId.trim();
            const duplicateProduct = trimmedInputId
              ? products.find(
                  (p) => p.itemId.trim().toLowerCase() === trimmedInputId.toLowerCase() && p.id !== editingProductId
                )
              : null;

            return (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    ITEM ID / BARCODE
                  </label>
                  <button
                    id="btn-scan-barcode-add-product"
                    type="button"
                    onClick={() => setIsAddProductBarcodeScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-xs font-bold transition active:scale-95 shadow-2xs"
                    title="Scan product barcode with camera"
                  >
                    <Scan className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Scan Barcode</span>
                  </button>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="input-product-item-id"
                    type="text"
                    value={itemId}
                    onChange={(e) => setItemId(e.target.value)}
                    className={`w-full px-4 py-3 rounded-xl border bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-sm focus:ring-2 focus:outline-none pr-24 ${
                      duplicateProduct
                        ? 'border-rose-500 focus:ring-rose-500 text-rose-600 dark:text-rose-400'
                        : 'border-slate-200 dark:border-slate-700 focus:ring-sky-500'
                    }`}
                    placeholder="e.g. 1"
                  />
                  <div className="absolute right-1.5 flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setIsAddProductBarcodeScannerOpen(true)}
                      className="p-1.5 text-slate-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-slate-700 dark:hover:text-sky-400 rounded-lg transition"
                      title="Scan Barcode"
                    >
                      <Scan className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={autoGenerateItemId}
                      className="px-2.5 py-1.5 text-xs font-extrabold text-sky-600 dark:text-sky-400 uppercase hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition"
                    >
                      AUTO
                    </button>
                  </div>
                </div>
                {duplicateProduct && (
                  <p className="text-[11px] font-semibold text-rose-500 flex items-center gap-1 mt-1">
                    <span>⚠️ ID #{trimmedInputId} is already used by "{duplicateProduct.name}". Please choose another ID or tap AUTO.</span>
                  </p>
                )}
              </div>
            );
          })()}

          {/* ITEM NAME */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              ITEM NAME
            </label>
            <input
              id="input-product-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Nike Air Max, White Shirt"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
              required
            />
          </div>

          {/* CATEGORY */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                CATEGORY
              </label>
            </div>
            <div className="flex gap-2">
              <select
                value={productCategoryId}
                onChange={(e) => setProductCategoryId(e.target.value)}
                className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
              >
                <option value="">No Category</option>
                {productCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowInlineCategoryInput(!showInlineCategoryInput)}
                className="px-3.5 py-3 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900 border border-sky-100 dark:border-sky-800 text-sky-600 dark:text-sky-400 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 transition active:scale-95"
                title="Create new category"
              >
                <Plus className="w-4 h-4" />
                <span className="text-[11px]">New</span>
              </button>
            </div>

            {/* Quick Inline Category Creation */}
            {showInlineCategoryInput && (
              <div className="mt-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5 animate-fadeIn">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                  Quick Add Category
                </span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickCategoryName}
                    onChange={(e) => setQuickCategoryName(e.target.value)}
                    placeholder="e.g. Shoes, Accessories"
                    className="flex-1 px-3.5 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateQuickCategory();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleCreateQuickCategory}
                    className="px-4 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-extrabold rounded-xl shadow-xs transition active:scale-95 shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* + Add Size (Expandable variant options) */}
          <div className="pt-1">
            {!showSizes ? (
              selectedSizes.length > 0 ? (
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      <span>{selectedSizes.length} {selectedSizes.length === 1 ? 'Size' : 'Sizes'} Added</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSizes(true)}
                      className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      + Add More / Edit
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedSizes.map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-700 shadow-2xs"
                      >
                        <span>{s}</span>
                        <button
                          type="button"
                          onClick={() => removeSizeTag(s)}
                          className="text-slate-400 hover:text-rose-500 transition ml-0.5"
                          title={`Remove size ${s}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSizes(true)}
                  className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1.5 py-0.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add Sizes</span>
                </button>
              )
            ) : (
              <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-extrabold text-slate-800 dark:text-white block">
                      Product Sizes
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSizes(false)}
                    className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-300 dark:hover:bg-slate-600 transition"
                  >
                    Done
                  </button>
                </div>

                {/* Active Added Sizes List */}
                {selectedSizes.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                        Added Sizes ({selectedSizes.length}):
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedSizes([])}
                        className="text-[11px] text-rose-500 hover:underline font-semibold"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                      {selectedSizes.map((size) => (
                        <span
                          key={size}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-sky-600 text-white shadow-2xs"
                        >
                          <span>{size}</span>
                          <button
                            type="button"
                            onClick={() => removeSizeTag(size)}
                            className="hover:bg-white/20 rounded-full p-0.5 transition"
                            title={`Remove size ${size}`}
                          >
                            <X className="w-3 h-3 text-white" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Input to type ANY custom size or comma-separated sizes */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                    Type size or comma-separated list
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="input-product-sizes"
                      type="text"
                      value={customSizeInput}
                      onChange={(e) => setCustomSizeInput(e.target.value)}
                      placeholder="e.g. 38, 39, 40, 41, 42 or S, M, L, XL"
                      className="flex-1 px-3.5 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:outline-none"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addSizesFromInput();
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={addSizesFromInput}
                      className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold rounded-xl shadow-xs transition active:scale-95 shrink-0"
                    >
                      + Add Size
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Type size and press Enter, or separate multiple with commas.
                  </p>
                </div>

                {/* Sizes chips: XS, S, M, L, XL, XXL, etc. */}
                <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-slate-700/60">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Sizes:
                    </span>
                    <button
                      type="button"
                      onClick={() => addPresetGroup(['S', 'M', 'L', 'XL', 'XXL'])}
                      className="text-[10px] font-bold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40 px-2 py-0.5 rounded-md hover:bg-sky-100 transition"
                    >
                      + Add S to XXL
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_SIZES.map((size) => {
                      const isSelected = selectedSizes.includes(size);
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => toggleSizeTag(size)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                            isSelected
                              ? 'bg-sky-600 text-white shadow-2xs'
                              : 'bg-white dark:bg-slate-700/80 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* COLOR */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              COLOR (OPTIONAL)
            </label>
            <input
              id="input-product-color"
              type="text"
              value={productColor}
              onChange={(e) => setProductColor(e.target.value)}
              placeholder="e.g. Red, Black, Royal Blue, Silver"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
            />
          </div>

          {/* QUANTITY & BASE UNIT */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  TOTAL STOCK ({(baseUnit || 'pcs').toUpperCase()})
                </label>
                {selectedSizes.length > 0 && (
                  <span className="text-[10px] text-sky-600 dark:text-sky-400 font-bold">
                    Across {selectedSizes.length} {selectedSizes.length === 1 ? 'size' : 'sizes'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(allowProductNegativeStock || allowNegativeInventory ? -999999 : 0, roundStockQty(q - 1)))}
                  className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 flex items-center justify-center font-bold text-lg active:scale-95 transition"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="input-product-quantity"
                  type="number"
                  step="any"
                  min={allowProductNegativeStock || allowNegativeInventory ? undefined : '0'}
                  value={quantity}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    const safeVal = Number.isFinite(parsed) ? roundStockQty(parsed) : 0;
                    setQuantity(allowProductNegativeStock || allowNegativeInventory ? safeVal : Math.max(0, safeVal));
                  }}
                  className="flex-1 text-center px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-base focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => roundStockQty(q + 1))}
                  className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 flex items-center justify-center font-bold text-lg active:scale-95 transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                BASE UNIT
              </label>
              <input
                id="input-product-base-unit"
                type="text"
                value={baseUnit}
                onChange={(e) => setBaseUnit(e.target.value)}
                placeholder="pcs, tablet, kg"
                className="w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {/* COST PRICE & SELLING PRICE (2 Columns) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                COST / {baseUnit.trim() || 'UNIT'}
              </label>
              <div className="relative flex items-center">
                <input
                  id="input-product-cost-price"
                  type="number"
                  step="any"
                  min="0"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="w-full px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none pr-12"
                />
                <span className="absolute right-3 text-xs font-bold text-slate-400 pointer-events-none">
                  {currency}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                SELL / {baseUnit.trim() || 'UNIT'}
              </label>
              <div className="relative flex items-center">
                <input
                  id="input-product-selling-price"
                  type="number"
                  step="any"
                  min="0"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none pr-12"
                />
                <span className="absolute right-3 text-xs font-bold text-slate-400 pointer-events-none">
                  {currency}
                </span>
              </div>
            </div>
          </div>

          {/* UNITS & CONVERSION (Multi-Unit Inventory Setup) */}
          <div className="pt-1">
            {!showUnitsSection ? (
              <button
                type="button"
                id="btn-toggle-units-conversion"
                onClick={() => {
                  setShowUnitsSection(true);
                  setMultiUnitEnabled(true);
                }}
                className="w-full p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 border border-emerald-200/80 dark:border-emerald-800/70 flex items-center justify-between text-left transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <ArrowRightLeft className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 block">
                      Units & Conversion
                    </span>
                    <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 block truncate">
                      {multiUnitEnabled && (unitConfigs.length > 0 || purchaseUnit)
                        ? `Base: ${baseUnit || 'pcs'} • ${purchaseUnit ? `Purchase: ${purchaseUnit} (${purchaseConversion} ${baseUnit || 'pcs'})` : `${unitConfigs.length} selling units`}`
                        : 'Optional: Buy in Boxes/Crates/Sacks & sell in smaller units'}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 shrink-0 ml-2">
                  Configure →
                </span>
              </button>
            ) : (
              <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-emerald-200 dark:border-emerald-800/60 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      Units & Conversion
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {multiUnitEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setMultiUnitEnabled(false);
                          setPurchaseUnit('');
                          setPurchaseConversion('1');
                          setPurchaseUnitCost('');
                          setInitialPurchaseQty('');
                          setUnitConfigs([]);
                          setShowUnitsSection(false);
                        }}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        Single Unit Only
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowUnitsSection(false)}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold"
                    >
                      Done
                    </button>
                  </div>
                </div>



                {/* Purchase Unit Configuration */}
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                    Purchase Unit & Conversion
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                        Purchase Unit
                      </label>
                      <input
                        type="text"
                        value={purchaseUnit}
                        onChange={(e) => setPurchaseUnit(e.target.value)}
                        placeholder="e.g. Box, Crate, Sack"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                        1 {purchaseUnit.trim() || 'Unit'} = ? {baseUnit.trim() || 'pcs'}
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0.0001"
                        value={purchaseConversion}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setPurchaseConversion(valStr);
                          const conv = parseFloat(valStr);
                          const pCost = parseFloat(purchaseUnitCost);
                          const pQty = parseFloat(initialPurchaseQty);
                          if (Number.isFinite(conv) && conv > 0) {
                            if (Number.isFinite(pCost) && pCost > 0) {
                              setCostPrice(String(roundCurrency(pCost / conv)));
                            }
                            if (!editingProductId && Number.isFinite(pQty) && pQty >= 0) {
                              setQuantity(toBaseUnits(pQty, conv));
                            }
                          }
                        }}
                        placeholder="e.g. 50"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                        Cost per {purchaseUnit.trim() || 'Purchase Unit'} ({currency})
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={purchaseUnitCost}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setPurchaseUnitCost(valStr);
                          const pCost = parseFloat(valStr);
                          const conv = parseFloat(purchaseConversion) || 1;
                          if (Number.isFinite(pCost) && pCost >= 0 && conv > 0) {
                            setCostPrice(String(roundCurrency(pCost / conv)));
                          }
                        }}
                        placeholder="e.g. 4000"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                      />
                    </div>
                    {!editingProductId && (
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                          Purchase Qty ({purchaseUnit.trim() || 'Units'})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={initialPurchaseQty}
                          onChange={(e) => {
                            const valStr = e.target.value;
                            setInitialPurchaseQty(valStr);
                            const pQty = parseFloat(valStr);
                            const conv = parseFloat(purchaseConversion) || 1;
                            if (Number.isFinite(pQty) && pQty >= 0 && conv > 0) {
                              setQuantity(toBaseUnits(pQty, conv));
                            }
                          }}
                          placeholder="e.g. 2"
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Additional Selling Units */}
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                      Selling Units & Barcodes
                    </span>
                    <button
                      type="button"
                      onClick={handleAddCustomSellingUnit}
                      className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[11px] font-extrabold flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Unit</span>
                    </button>
                  </div>

                  {/* Base unit summary row */}
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-[11px]">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      1. Base: <span className="text-emerald-600 dark:text-emerald-400">{baseUnit.trim() || 'pcs'}</span> (= 1)
                    </span>
                    <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                      Sell: {currency} {(parseFloat(sellingPrice) || 0).toLocaleString()}
                    </span>
                  </div>

                  {unitConfigs.map((uc, idx) => (
                    <div
                      key={uc.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">
                          Unit #{idx + 2}
                        </span>
                        <button
                          type="button"
                          onClick={() => setUnitConfigs((prev) => prev.filter((item) => item.id !== uc.id))}
                          className="text-rose-500 hover:text-rose-600 p-0.5"
                          title="Remove unit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <div>
                          <label className="text-[9.5px] font-bold text-slate-400 block">Unit Name</label>
                          <input
                            type="text"
                            value={uc.unitName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setUnitConfigs((prev) =>
                                prev.map((item) => (item.id === uc.id ? { ...item, unitName: val } : item))
                              );
                            }}
                            placeholder="Box / Strip"
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                          />
                        </div>
                        <div>
                          <label className="text-[9.5px] font-bold text-slate-400 block">
                            = {baseUnit.trim() || 'base'}
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0.0001"
                            value={uc.conversionToBase}
                            onChange={(e) => {
                              const conv = parseFloat(e.target.value) || 0;
                              setUnitConfigs((prev) =>
                                prev.map((item) => (item.id === uc.id ? { ...item, conversionToBase: conv } : item))
                              );
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="text-[9.5px] font-bold text-slate-400 block">
                            Sell ({currency})
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={uc.sellingPrice}
                            onChange={(e) => {
                              const sp = parseFloat(e.target.value) || 0;
                              setUnitConfigs((prev) =>
                                prev.map((item) => (item.id === uc.id ? { ...item, sellingPrice: sp } : item))
                              );
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={uc.barcode || ''}
                          onChange={(e) => {
                            const bc = e.target.value;
                            setUnitConfigs((prev) =>
                              prev.map((item) => (item.id === uc.id ? { ...item, barcode: bc } : item))
                            );
                          }}
                          placeholder={`Optional barcode for ${uc.unitName || 'unit'}`}
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setUnitBarcodeScanTargetId(uc.id);
                            setIsAddProductBarcodeScannerOpen(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold flex items-center gap-1 shrink-0"
                        >
                          <Scan className="w-3.5 h-3.5" />
                          <span>Scan</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Live Multi-Unit Summary & Allow Negative Stock */}
                {(() => {
                  const baseName = baseUnit.trim() || 'pcs';
                  const costBase = parseFloat(costPrice) || 0;
                  const sellBase = parseFloat(sellingPrice) || 0;
                  const draftProd: InventoryProduct = {
                    id: 'draft',
                    itemId: itemId || '0',
                    name: name || 'Product',
                    quantity,
                    unit: baseName,
                    baseUnit: baseName,
                    purchaseUnit: purchaseUnit.trim() || baseName,
                    purchaseConversion: parseFloat(purchaseConversion) || 1,
                    unitConfigs: [
                      {
                        id: 'unit-base',
                        unitName: baseName,
                        conversionToBase: 1,
                        sellingPrice: sellBase,
                        purchasePrice: costBase,
                        isBase: true,
                        isSellable: true,
                      },
                      ...unitConfigs.filter((u) => u.unitName.trim() && u.conversionToBase > 0),
                    ],
                    multiUnitEnabled: true,
                    costPrice: costBase,
                    sellingPrice: sellBase,
                    taxPercent: 0,
                    createdAt: '',
                    updatedAt: '',
                  };
                  const totalCostPreview = roundCurrency(quantity * costBase);
                  const totalRetailPreview = roundCurrency(quantity * sellBase);
                  return (
                    <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 text-[11px] space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-300 font-semibold">Live Stock View:</span>
                        <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                          {formatInventoryStockLabel(draftProd, 'both')}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Cost / {baseName}:</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {currency} {costBase.toLocaleString()} (Stock Cost: {currency} {totalCostPreview.toLocaleString()})
                        </span>
                      </div>
                      {sellBase > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-500">Potential Sales Value:</span>
                          <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                            {currency} {totalRetailPreview.toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={allowProductNegativeStock}
                    onChange={(e) => setAllowProductNegativeStock(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Allow negative stock sales for this item</span>
                </label>
              </div>
            )}
          </div>

          {/* TAX PERCENT */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Tax Percent
            </label>
            <div className="relative flex items-center">
              <input
                id="input-product-tax-percent"
                type="number"
                step="any"
                min="0"
                max="100"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none pr-10"
              />
              <span className="absolute right-3 text-xs font-bold text-slate-400 pointer-events-none">
                %
              </span>
            </div>
            <p className="text-[11px] text-slate-400 pt-0.5">
              Ignore taxes if already included in cost price.
            </p>
          </div>

          {/* CUSTOMER DESCRIPTION (OPTIONAL) */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              DESCRIPTION (OPTIONAL)
            </label>
            <textarea
              rows={2}
              value={productDescription}
              onChange={(e) => setProductDescription(e.target.value)}
              placeholder="Add key features or product notes..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none resize-none"
            />
          </div>

          {/* SAVE BUTTON */}
          <div className="pt-2">
            <button
              id="btn-inventory-save-product"
              type="submit"
              className="w-full py-4 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-sm uppercase tracking-wider shadow-lg shadow-emerald-900/15 active:scale-[0.99] transition"
            >
              {editingProductId ? 'UPDATE PRODUCT' : 'SAVE'}
            </button>
          </div>
        </form>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F9F7] dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-36 sm:pb-40 flex flex-col transition-colors">
      {/* Toast alert (Centered prominently in screen) */}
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

      {/* TOP APP BAR */}
      {isWorkerMode ? (
        <div className="sticky top-0 z-30 bg-[#F7F9F7]/95 dark:bg-slate-950/95 backdrop-blur-md pt-3 pb-3 px-4 border-b border-slate-200/60 dark:border-slate-800/70">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {(countEnabledWorkerPages(actorCtx.allowedPages) > 1 || currentCategory === null || activeTab !== 'orders') && (
                <button
                  id="btn-worker-topbar-back"
                  type="button"
                  onClick={onNavigateHome}
                  className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs text-slate-800 dark:text-slate-100 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition shrink-0 cursor-pointer"
                  title="Return to Home"
                  aria-label="Return to Home"
                >
                  <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
                </button>
              )}
              <CategoryPhotoIcon
                kind={currentCategory === null ? 'inventory' : openedSectionMeta.photoKind}
                className="w-9 h-9 rounded-xl shrink-0 border border-slate-200/70 dark:border-slate-700/70 bg-white shadow-2xs"
                alt={currentCategory === null ? 'Allowed Pages' : openedSectionMeta.title}
              />
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight leading-none truncate">
                  {currentCategory === null ? 'Worker Workspace' : openedSectionMeta.title}
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {actorCtx.actorName} ({actorCtx.actorRole})
                </p>
              </div>
            </div>


              {countEnabledWorkerPages(actorCtx.allowedPages) > 1 && (
                <button
                  id="btn-worker-topbar-home"
                  type="button"
                  onClick={onNavigateHome}
                  className="h-9 px-3.5 rounded-full bg-[#EAF6EC] dark:bg-emerald-950/80 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/80 text-[#0E6A33] dark:text-emerald-300 text-xs font-extrabold transition active:scale-95 cursor-pointer"
                >
                  {t('home', business?.language)}
                </button>
              )}
          </div>
        </div>
      ) : currentCategory === null ? (
        <div className="sticky top-0 z-30 bg-[#F7F9F7]/95 dark:bg-slate-950/95 backdrop-blur-md pt-3 pb-3 px-4 border-b border-slate-200/60 dark:border-slate-800/70">
          <div className="max-w-xl mx-auto flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <button
                id="btn-inventory-back"
                type="button"
                onClick={onNavigateHome}
                className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs text-slate-800 dark:text-slate-100 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition shrink-0 cursor-pointer"
                title="Return to Home"
                aria-label="Return to Home"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
              </button>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-[22px] font-extrabold text-slate-900 dark:text-white tracking-tight leading-none truncate">
                  {t('inventory', business?.language)}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                  Products, money and people
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <SetDefaultPageButton
                variant="light"
                compact
                config={{
                  screen: 'inventory',
                  inventoryCategory: null,
                  label: 'Inventory',
                }}
              />
              {isLoggedIn && (
                <button
                  type="button"
                  onClick={() => {
                    refreshData();
                    showToast('All inventory sections synced with Cloud Storage!');
                  }}
                  className="h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition active:scale-95 border border-slate-200/90 dark:border-slate-800 shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  title={t('cloud_sync', business?.language)}
                >
                  <Cloud className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
                  <span className="hidden sm:inline">{t('cloud_sync', business?.language)}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateHome}
                className="h-9 px-4 rounded-full bg-[#EAF6EC] dark:bg-emerald-950/80 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/80 text-[#0E6A33] dark:text-emerald-300 text-xs sm:text-sm font-extrabold transition active:scale-95 cursor-pointer"
              >
                {t('home', business?.language)}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="sticky top-0 z-30 bg-[#F7F9F7]/95 dark:bg-slate-950/95 backdrop-blur-md pt-3 pb-3 px-4 border-b border-slate-200/60 dark:border-slate-800/70">
          <div className="max-w-xl mx-auto flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                id="btn-inventory-section-back"
                type="button"
                onClick={onNavigateHome}
                className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs text-slate-800 dark:text-slate-100 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition shrink-0 cursor-pointer"
                title="Back to Home"
                aria-label="Back to Home"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
              </button>
              <CategoryPhotoIcon
                kind={openedSectionMeta.photoKind}
                className="w-10 h-10 rounded-xl shrink-0 border border-slate-200/70 dark:border-slate-700/70 bg-white shadow-2xs"
                alt={openedSectionMeta.title}
              />
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-none truncate">
                  {openedSectionMeta.title}
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {openedSectionMeta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <SetDefaultPageButton
                variant="light"
                compact
                config={{
                  screen: 'inventory',
                  inventoryCategory: currentCategory,
                  inventoryTab: activeTab,
                  label: `Inventory · ${openedSectionMeta.title}`,
                }}
              />
              {isLoggedIn && (
                <button
                  type="button"
                  onClick={() => {
                    refreshData();
                    showToast('All inventory sections synced with Cloud Storage!');
                  }}
                  className="h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition active:scale-95 border border-slate-200/90 dark:border-slate-800 shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  title={t('cloud_sync', business?.language)}
                >
                  <Cloud className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
                  <span className="hidden sm:inline">{t('cloud_sync', business?.language)}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateHome}
                className="h-9 px-4 rounded-full bg-[#EAF6EC] dark:bg-emerald-950/80 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/80 text-[#0E6A33] dark:text-emerald-300 text-xs sm:text-sm font-extrabold transition active:scale-95 cursor-pointer"
              >
                {t('home', business?.language)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT CONTAINER */}
      <div className="max-w-xl mx-auto w-full px-4 pt-4 flex-1">
        {isSchoolMode && currentCategory !== null && (
          <div className="mb-3">
            <SchoolTermBar
              terms={schoolTerms}
              activeTerm={activeSchoolTerm}
              onSelectTerm={setActiveSchoolTerm}
              compact
            />
          </div>
        )}
        {/* RESTRICTED TAB NOTICE FOR WORKER MODE */}
        {currentCategory !== null && isWorkerMode && !isTabAllowedForActor(activeTab) && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-7 text-center border border-amber-200 dark:border-amber-900/50 shadow-sm space-y-3 my-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Worker Mode — Restricted Section
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
              Signed in as <span className="font-bold">{actorCtx.actorName}</span> ({actorCtx.actorRole}). Only authorized owners or managers can access this financial or inventory adjustment section.
            </p>
            <button
              type="button"
              onClick={() => {
                const target = getFirstAllowedWorkerTarget(actorCtx.allowedPages);
                if (target.tab) {
                  setCurrentCategory(target.category || 'products');
                  setActiveTab(target.tab);
                } else {
                  onNavigateHome();
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold transition cursor-pointer"
            >
              {actorCtx.allowedPages.orders ? 'Open Orders Dispatch' : 'Back to Allowed Pages'}
            </button>
          </div>
        )}

        {/* MAIN INVENTORY SCREEN BODY: PRODUCTS, MONEY, PEOPLE */}
        {currentCategory === null && (
          isWorkerMode ? (
            <div className="space-y-4 py-3 animate-fadeIn pb-8">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2.5 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ShieldCheck className="w-5 h-5 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        Worker Mode · {actorCtx.actorName} ({actorCtx.actorRole})
                      </p>
                      {actorCtx.branchName && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          Branch: {actorCtx.branchName}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {actorCtx.allowedPages.orders && actorCtx.permissions.createOrders !== false && entitlements.canUseHotelOrders && (
                  <button
                    id="btn-inv-card-create-order"
                    type="button"
                    onClick={() => {
                      setLocalEntryOrigin('inventory');
                      setCurrentCategory('products');
                      setActiveTab('orders');
                      setTimeout(() => {
                        window.dispatchEvent(new CustomEvent('brivu_open_create_order'));
                      }, 40);
                    }}
                    className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Order</span>
                  </button>
                )}

                <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-1">
                  {(
                    [
                      { tab: 'orders' as InventoryTab, category: 'products' as const, kind: 'orders' as CategoryPhotoKind, label: 'Orders', id: 'btn-inv-card-orders' },
                      ...(isHotelMode || actorCtx.allowedPages.services
                        ? [{ tab: 'services' as InventoryTab, category: 'products' as const, kind: 'hotel-services' as CategoryPhotoKind, label: 'Facilities & Services', id: 'btn-inv-card-services' }]
                        : []),
                      { tab: 'sales' as InventoryTab, category: 'products' as const, kind: 'sales' as CategoryPhotoKind, label: business?.businessType ? typeConfig.inventoryLabels.salesTitle : 'Sales', id: 'btn-inv-card-sales' },
                      { tab: 'stock' as InventoryTab, category: 'products' as const, kind: 'stock' as CategoryPhotoKind, label: business?.businessType ? typeConfig.inventoryLabels.stockTitle : (t('stock', business?.language) || 'Stock'), id: 'btn-inv-card-stock' },
                      { tab: 'shoppingList' as InventoryTab, category: 'products' as const, kind: 'shopping-list' as CategoryPhotoKind, label: business?.businessType ? typeConfig.inventoryLabels.shoppingTitle : 'List', id: 'btn-inv-card-list' },
                      { tab: 'expense' as InventoryTab, category: 'money' as const, kind: 'expenses' as CategoryPhotoKind, label: business?.businessType ? typeConfig.inventoryLabels.expensesTitle : (t('expenses', business?.language) || 'Expenses'), id: 'btn-inv-card-expenses' },
                      { tab: 'debts' as InventoryTab, category: 'money' as const, kind: (isSchoolMode ? 'fees' : 'debts') as CategoryPhotoKind, label: business?.businessType ? typeConfig.inventoryLabels.debtsTitle : (t('debtors', business?.language) || 'Debts'), id: 'btn-inv-card-debts' },
                      { tab: 'report' as InventoryTab, category: 'money' as const, kind: 'report' as CategoryPhotoKind, label: isTransportMode ? 'Reports' : 'Report', id: 'btn-inv-card-report' },
                      { tab: 'customers' as InventoryTab, category: 'people' as const, kind: 'clients' as CategoryPhotoKind, label: business?.businessType ? typeConfig.inventoryLabels.clientsTitle : (t('clients', business?.language) || 'Clients'), id: 'btn-inv-card-clients' },
                      { tab: 'workers' as InventoryTab, category: 'people' as const, kind: 'staff' as CategoryPhotoKind, label: business?.businessType ? typeConfig.inventoryLabels.staffTitle : 'Staff', id: 'btn-inv-card-staff' },
                    ]
                  )
                    .filter((item) => isTabAllowedForActor(item.tab))
                    .map((item) => (
                      <button
                        key={item.tab}
                        id={item.id}
                        type="button"
                        onClick={() => {
                          setLocalEntryOrigin('inventory');
                          setCurrentCategory(item.category);
                          setActiveTab(item.tab);
                        }}
                        className="relative group bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl px-2 py-3 min-h-[108px] flex flex-col items-center justify-center gap-2 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/40 dark:hover:bg-slate-800 active:scale-[0.98] transition-all cursor-pointer"
                      >
                        {item.tab === 'orders' && !entitlements.canUseHotelOrders && (
                          <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 border border-amber-300/70 text-amber-800 dark:text-amber-300 text-[9px] font-black uppercase">
                            <Lock className="w-2.5 h-2.5" />
                            Enterprise
                          </span>
                        )}
                        <CategoryPhotoIcon
                          kind={item.kind}
                          className="w-[64px] h-[48px] sm:w-[74px] sm:h-[54px] group-hover:scale-105 transition-transform"
                          alt={item.label}
                        />
                        <span className="text-[12px] sm:text-xs font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                          {item.label}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            </div>
          ) : (
          <div className="space-y-5 py-1 animate-fadeIn pb-8">

            {/* SECTION 1: PRODUCTS */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-0.5">
                {t('products_category', business?.language) || 'PRODUCTS'}
              </h2>
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                {isTabAllowedForActor('stock') && (
                  <button
                    id="btn-inv-card-stock"
                    type="button"
                    onClick={() => {
                      setLocalEntryOrigin('inventory');
                      setCurrentCategory('products');
                      setActiveTab('stock');
                    }}
                    className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <CategoryPhotoIcon
                      kind="stock"
                      className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                      alt={typeConfig.inventoryLabels.stockTitle}
                    />
                    <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                      {business?.businessType ? typeConfig.inventoryLabels.stockTitle : (t('stock', business?.language) || 'Stock')}
                    </span>
                  </button>
                )}

                {isTabAllowedForActor('sales') && (
                  <button
                    id="btn-inv-card-sales"
                    type="button"
                    onClick={() => {
                      setLocalEntryOrigin('inventory');
                      setCurrentCategory('products');
                      setActiveTab('sales');
                    }}
                    className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <CategoryPhotoIcon
                      kind="sales"
                      className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                      alt="Sales"
                    />
                    <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                      {business?.businessType ? typeConfig.inventoryLabels.salesTitle : 'Sales'}
                    </span>
                  </button>
                )}

                {isHotelMode && isTabAllowedForActor('orders') && (
                  <button
                    id="btn-inv-card-orders"
                    type="button"
                    onClick={() => {
                      setLocalEntryOrigin('inventory');
                      setCurrentCategory('products');
                      setActiveTab('orders');
                    }}
                    className="relative group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    {!entitlements.canUseHotelOrders && (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 border border-amber-300/70 text-amber-800 dark:text-amber-300 text-[9px] font-black uppercase">
                        <Lock className="w-2.5 h-2.5" />
                        Enterprise
                      </span>
                    )}
                    <CategoryPhotoIcon
                      kind="orders"
                      className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                      alt="Orders"
                    />
                    <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                      Orders
                    </span>
                  </button>
                )}

                {isHotelMode && isTabAllowedForActor('services') && (
                  <button
                    id="btn-inv-card-services"
                    type="button"
                    onClick={() => {
                      setLocalEntryOrigin('inventory');
                      setCurrentCategory('products');
                      setActiveTab('services');
                    }}
                    className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <CategoryPhotoIcon
                      kind="hotel-services"
                      className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                      alt="Facilities & Services"
                    />
                    <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                      Facilities & Services
                    </span>
                  </button>
                )}

                {isTabAllowedForActor('shoppingList') && (
                  <button
                    id="btn-inv-card-list"
                    type="button"
                    onClick={() => {
                      setLocalEntryOrigin('inventory');
                      setCurrentCategory('products');
                      setActiveTab('shoppingList');
                    }}
                    className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <CategoryPhotoIcon
                      kind="shopping-list"
                      className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                      alt="List"
                    />
                    <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                      {business?.businessType ? typeConfig.inventoryLabels.shoppingTitle : 'List'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* SECTION 2: MONEY */}
            {(!isWorkerMode || isTabAllowedForActor('expense') || isTabAllowedForActor('debts') || isTabAllowedForActor('report')) && (
              <div className="space-y-2.5">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-0.5">
                  {t('money_category', business?.language) || 'MONEY'}
                </h2>
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  {isTabAllowedForActor('expense') && (
                    <button
                      id="btn-inv-card-expenses"
                      type="button"
                      onClick={() => {
                        setLocalEntryOrigin('inventory');
                        setCurrentCategory('money');
                        setActiveTab('expense');
                      }}
                      className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <CategoryPhotoIcon
                        kind="expenses"
                        className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                        alt={t('expenses', business?.language) || 'Expenses'}
                      />
                      <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                        {business?.businessType ? typeConfig.inventoryLabels.expensesTitle : (t('expenses', business?.language) || 'Expenses')}
                      </span>
                    </button>
                  )}

                  {isTabAllowedForActor('debts') && (
                    <button
                      id="btn-inv-card-debts"
                      type="button"
                      onClick={() => {
                        setLocalEntryOrigin('inventory');
                        setCurrentCategory('money');
                        setActiveTab('debts');
                      }}
                      className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <CategoryPhotoIcon
                        kind={isSchoolMode ? 'fees' : 'debts'}
                        className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                        alt={typeConfig.inventoryLabels.debtsTitle}
                      />
                      <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                        {business?.businessType ? typeConfig.inventoryLabels.debtsTitle : (t('debtors', business?.language) || 'Debts')}
                      </span>
                    </button>
                  )}

                  {isTabAllowedForActor('report') && (
                    <button
                      id="btn-inv-card-report"
                      type="button"
                      onClick={() => {
                        setLocalEntryOrigin('inventory');
                        setCurrentCategory('money');
                        setActiveTab('report');
                      }}
                      className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <CategoryPhotoIcon
                        kind="report"
                        className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                        alt="Report"
                      />
                      <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                        {isTransportMode ? 'Reports' : 'Report'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* SECTION 3: PEOPLE */}
            {(!isWorkerMode || isTabAllowedForActor('customers') || isTabAllowedForActor('workers')) && (
              <div className="space-y-2.5">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-0.5">
                  {t('people_category', business?.language) || 'PEOPLE'}
                </h2>
                <div className={`grid ${isServicesMode || isHotelMode ? 'grid-cols-2' : 'grid-cols-3'} gap-2.5 sm:gap-3`}>
                  {isTabAllowedForActor('customers') && (
                    <button
                      id="btn-inv-card-clients"
                      type="button"
                      onClick={() => {
                        setLocalEntryOrigin('inventory');
                        setCurrentCategory('people');
                        setActiveTab('customers');
                      }}
                      className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <CategoryPhotoIcon
                        kind="clients"
                        className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                        alt={typeConfig.inventoryLabels.clientsTitle}
                      />
                      <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                        {business?.businessType ? typeConfig.inventoryLabels.clientsTitle : (t('clients', business?.language) || 'Clients')}
                      </span>
                    </button>
                  )}

                  {!isWorkerMode && !isSchoolMode && !isServicesMode && !isHotelMode && (
                    <button
                      id="btn-inv-card-agent"
                      type="button"
                      onClick={() => {
                        setLocalEntryOrigin('inventory');
                        setCurrentCategory('people');
                        setActiveTab('agents');
                      }}
                      className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <CategoryPhotoIcon
                        kind="agent"
                        className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                        alt="Agent"
                      />
                      <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                        Agent
                      </span>
                    </button>
                  )}

                  {!isWorkerMode && isSchoolMode && (
                    <button
                      id="btn-inv-card-classes"
                      type="button"
                      onClick={() => {
                        setLocalEntryOrigin('inventory');
                        setCurrentCategory('people');
                        setActiveTab('classes');
                      }}
                      className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <CategoryPhotoIcon
                        kind="staff"
                        className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                        alt="Classes & Teachers"
                      />
                      <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                        Classes & Teachers
                      </span>
                    </button>
                  )}

                  {isTabAllowedForActor('workers') && (
                    <button
                      id="btn-inv-card-staff"
                      type="button"
                      onClick={() => {
                        setLocalEntryOrigin('inventory');
                        setCurrentCategory('people');
                        setActiveTab('workers');
                      }}
                      className="group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-3 min-h-[112px] flex flex-col items-center justify-center gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <CategoryPhotoIcon
                        kind="staff"
                        className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                        alt={typeConfig.inventoryLabels.staffTitle}
                      />
                      <span className="text-[12.5px] sm:text-sm font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                        {business?.businessType ? typeConfig.inventoryLabels.staffTitle : 'Staff'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Native Advanced Ad below main inventory grids */}
            <div className="pt-2">
              <AdMobNativeAd
                context="inventory"
                variant="compact"
                unitId={ADMOB_UNITS.NATIVE_ADVANCED}
              />
            </div>
          </div>
          )
        )}
        {/* ==================================================================== */}
        {/* SECTION 2: SALES TAB (Screenshot 2)                                  */}
        {/* ==================================================================== */}
        {currentCategory === 'products' && activeTab === 'sales' && isTabAllowedForActor('sales') && (
          <div className="space-y-3 animate-fadeIn">
            {/* Top of Sales / Trip Income Page: Add Button */}
            <button
              id="btn-add-sale"
              type="button"
              onClick={() => setShowSaleForm((prev) => !prev)}
              className={`w-full py-3 px-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.99] cursor-pointer ${
                showSaleForm
                  ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  : 'bg-[#0E6A33] hover:bg-[#0B592B] text-white'
              }`}
            >
              {showSaleForm ? (
                <>
                  <X className="w-4 h-4" />{' '}
                  {isTransportMode
                    ? 'Close Trip Income Form'
                    : isServicesMode
                    ? 'Close Service Income Form'
                    : t('close_sale_form', business?.language)}
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-white" />{' '}
                  {isTransportMode
                    ? 'Add Trip Income'
                    : isServicesMode
                    ? 'Add Service Income'
                    : t('add_sale', business?.language)}
                </>
              )}
            </button>

            {/* Collapsible Sold Details / Trip Income / Service Income Form Card */}
            {showSaleForm && (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-lg border border-sky-100 dark:border-slate-800 space-y-4 animate-fadeIn">
                <form onSubmit={handleRecordSale} className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                        {isTransportMode
                          ? 'Trip Income Details'
                          : isServicesMode
                          ? 'Service Income Details'
                          : t('sold_details', business?.language)}
                      </h3>
                      <p className="text-[11px] text-slate-400">{t('tap_date_backdate', business?.language)}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Date Picker Pill */}
                      <div className="relative">
                        <input
                          type="date"
                          value={saleDate}
                          onChange={(e) => setSaleDate(e.target.value)}
                          className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
                        />
                        <div className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-sky-600" />
                          <span>{new Date(saleDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                          <ChevronDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowSaleForm(false)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        title="Close form"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isTransportMode || isServicesMode ? (
                    <>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                          {isTransportMode ? 'Route (Origin → Destination)' : 'Service / Job Provided'}{' '}
                          <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="input-trip-route"
                          type="text"
                          value={saleRouteInput}
                          onChange={(e) => setSaleRouteInput(e.target.value)}
                          placeholder={
                            isTransportMode
                              ? 'e.g. Kampala → Mbarara Cargo Run'
                              : 'e.g. Hair Styling, Laptop Repair, Plumbing Check'
                          }
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-medium focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          required
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                          {isTransportMode
                            ? `Trip Fare / Income Amount (${currency})`
                            : `Service Income Amount (${currency})`}{' '}
                          <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <input
                            id="input-trip-fare"
                            type="number"
                            step="any"
                            min="0"
                            value={saleFareInput}
                            onChange={(e) => setSaleFareInput(e.target.value)}
                            placeholder={isTransportMode ? 'e.g. 250000' : 'e.g. 50000'}
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none pr-14"
                            required
                          />
                          <span className="absolute right-3 text-xs font-bold text-slate-400 pointer-events-none">
                            {currency}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                            {isTransportMode
                              ? 'Vehicle / Plate & Driver (Optional)'
                              : 'Staff / Specialist (Optional)'}
                          </label>
                          <input
                            id="input-trip-vehicle"
                            type="text"
                            value={saleVehicleInput}
                            onChange={(e) => setSaleVehicleInput(e.target.value)}
                            placeholder={
                              isTransportMode ? 'e.g. UBK 412T · Musa' : 'e.g. Sarah, Tech John'
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                            {isTransportMode
                              ? 'Waybill / Trip Ref (Optional)'
                              : 'Job / Ticket Ref (Optional)'}
                          </label>
                          <input
                            id="input-trip-waybill"
                            type="text"
                            value={saleWaybillInput}
                            onChange={(e) => setSaleWaybillInput(e.target.value)}
                            placeholder={isTransportMode ? 'e.g. WB-2091' : 'e.g. JOB-104'}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-xs font-semibold focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                          {isTransportMode
                            ? 'Passenger / Client Name (Optional)'
                            : 'Client Name (Optional)'}
                        </label>
                        <input
                          id="input-trip-client"
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder={
                            isTransportMode
                              ? 'e.g. Nile Traders Ltd, Walk-in Passenger'
                              : 'e.g. Brenda Namukasa, Walk-in Client'
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-sky-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                          Served By (Optional)
                        </label>
                        <select
                          id="select-sale-served-by-alt"
                          aria-label="Served By Staff"
                          value={saleServedByWorkerId}
                          onChange={(e) => setSaleServedByWorkerId(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:ring-2 focus:ring-sky-500 focus:outline-none"
                        >
                          <option value="">Not assigned (Optional)</option>
                          {workers.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}{w.role ? ` (${w.role})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        id="btn-record-sold"
                        type="submit"
                        className="w-full py-4 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-sm uppercase tracking-wider shadow-lg shadow-emerald-900/15 active:scale-[0.99] transition"
                      >
                        {isTransportMode ? 'Record Trip Income' : 'Record Service Income'}
                      </button>
                    </>
                  ) : (
                    <>

                  {/* SECTION 1: PRODUCT NAME / STOCK SEARCH */}
                  <div className="space-y-1 relative">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                        {t('product_name', business?.language)}
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          id="btn-scan-barcode-sale-top"
                          type="button"
                          onClick={() => setIsSaleBarcodeScannerOpen(true)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-xs font-bold transition active:scale-95 shadow-2xs"
                          title="Scan product barcode with camera"
                        >
                          <Scan className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{t('scan_item', business?.language) || 'Scan Barcode'}</span>
                        </button>

                        {products.length > 0 ? (
                          <select
                            aria-label="Pick Product from Stock"
                            value={selectedProductForSale?.id || ''}
                            onChange={(e) => {
                              const found = products.find((p) => p.id === e.target.value);
                              if (found) {
                                handleSelectProductForSale(found);
                              }
                            }}
                            className="text-[10px] font-bold py-1 px-2 rounded-xl bg-sky-50 dark:bg-slate-700 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-slate-600 cursor-pointer focus:outline-none"
                          >
                            <option value="">{t('pick_from_stock', business?.language)}</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} (#{p.itemId})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              showToast('No products in stock yet. Please add products in the Stock tab first.');
                            }}
                            className="text-[10px] font-bold py-1 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 transition"
                          >
                            {t('pick_from_stock', business?.language)}
                          </button>
                        )}

                        {selectedProductForSale && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProductForSale(null);
                              resetSaleUnitState();
                              setSaleItemId('');
                              setSaleSearchQuery('');
                              setSaleSelectedSize('');
                            }}
                            className="text-[11px] text-rose-500 hover:underline"
                          >
                            {t('clear_selection', business?.language)}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        id="input-sale-product-name"
                        type="text"
                        value={saleSearchQuery}
                        onChange={(e) => {
                          setSaleSearchQuery(e.target.value);
                          if (selectedProductForSale && selectedProductForSale.name !== e.target.value) {
                            setSelectedProductForSale(null);
                          }
                        }}
                        placeholder={t('enter_product_name', business?.language)}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                        required
                      />
                    </div>

                    {/* Stock Autocomplete dropdown if query typed and no specific product selected */}
                    {saleSearchQuery && !selectedProductForSale && (
                      <div className="absolute top-full left-0 right-0 z-20 mt-1 max-h-48 overflow-y-auto bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-lg divide-y divide-slate-100 dark:divide-slate-700">
                        {products
                          .filter(
                            (p) =>
                              p.name.toLowerCase().includes(saleSearchQuery.toLowerCase()) ||
                              p.itemId.toLowerCase().includes(saleSearchQuery.toLowerCase())
                          )
                          .map((prod) => (
                            <button
                              key={prod.id}
                              type="button"
                              onClick={() => handleSelectProductForSale(prod)}
                              className="w-full px-3 py-2.5 text-left text-xs hover:bg-sky-50 dark:hover:bg-slate-700 flex items-center justify-between transition"
                            >
                                <div>
                                  <span className="font-bold text-slate-800 dark:text-slate-200">
                                    #{prod.itemId} {prod.name}
                                  </span>
                                  <span className="text-[11px] text-slate-400 block">
                                    Stock: {formatInventoryStockLabel(prod, stockDisplayMode)}
                                  </span>
                                </div>
                                <span className="font-bold text-sky-600 dark:text-sky-400 font-mono">
                                  {currency} {prod.sellingPrice.toLocaleString()} / {getProductBaseUnit(prod)}
                                </span>
                              </button>
                            ))}
                        </div>
                      )}

                    {selectedProductForSale && (
                      <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 pt-0.5">
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Selected: #{selectedProductForSale.itemId} ({formatInventoryStockLabel(selectedProductForSale, stockDisplayMode)})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProductForSale(null);
                            resetSaleUnitState();
                            setSaleItemId('');
                            setSaleSearchQuery('');
                            setSaleSelectedSize('');
                          }}
                          className="text-rose-500 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {/* SECTION 2: PRODUCT ID */}
                  <div className="space-y-1 relative">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                        PRODUCT ID / BARCODE
                      </label>
                      {selectedProductForSale && (
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          #{selectedProductForSale.itemId} matched
                        </span>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                      <input
                        id="input-sale-product-id"
                        type="text"
                        value={saleItemId}
                        onChange={(e) => handleSaleItemIdChange(e.target.value)}
                        placeholder="e.g. 1"
                        className="w-full pl-10 pr-32 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                      />
                      <div className="absolute right-2 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setIsSaleBarcodeScannerOpen(true)}
                          className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-slate-700 rounded-lg transition"
                          title="Scan Product Barcode"
                        >
                          <Scan className="w-4 h-4" />
                        </button>
                        {products.length > 0 ? (
                          <select
                            aria-label="Pick Product ID"
                            value={selectedProductForSale?.id || ''}
                            onChange={(e) => {
                              const found = products.find((p) => p.id === e.target.value);
                              if (found) {
                                handleSelectProductForSale(found);
                              }
                            }}
                            className="text-[11px] font-bold py-1 px-2 rounded-lg bg-sky-50 dark:bg-slate-700 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-slate-600 cursor-pointer focus:outline-none"
                          >
                            <option value="">Pick ID ▾</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                #{p.itemId} - {p.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              showToast('No products in stock yet. Please add products in the Stock tab first.');
                            }}
                            className="text-[11px] font-bold py-1 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 transition"
                            title="No products in stock yet"
                          >
                            Pick ID ▾
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Stock Autocomplete dropdown when typing Product ID */}
                    {saleItemId && !selectedProductForSale && (
                      <div className="absolute top-full left-0 right-0 z-20 mt-1 max-h-44 overflow-y-auto bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-lg divide-y divide-slate-100 dark:divide-slate-700">
                        {products
                          .filter((p) =>
                            p.itemId.toLowerCase().includes(saleItemId.toLowerCase())
                          )
                          .map((prod) => (
                            <button
                              key={prod.id}
                              type="button"
                              onClick={() => handleSelectProductForSale(prod)}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-sky-50 dark:hover:bg-slate-700 flex items-center justify-between transition"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                                  #{prod.itemId}
                                </span>
                                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[160px]">
                                  {prod.name}
                                </span>
                              </div>
                                <div className="text-right">
                                  <span className="font-bold text-sky-600 dark:text-sky-400 font-mono block">
                                    {currency} {prod.sellingPrice.toLocaleString()} / {getProductBaseUnit(prod)}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    {formatInventoryStockLabel(prod, stockDisplayMode)}
                                  </span>
                                </div>
                              </button>
                            ))}
                        </div>
                      )}
                  </div>

                  {/* Size & Color section for Sales */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                          Size (Optional)
                        </label>
                        {saleSelectedSize && (
                          <button
                            type="button"
                            onClick={() => setSaleSelectedSize('')}
                            className="text-[10px] text-rose-500 hover:underline"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={saleSelectedSize}
                        onChange={(e) => setSaleSelectedSize(e.target.value)}
                        placeholder="e.g. XL, 42, Medium"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:ring-2 focus:ring-sky-500 focus:outline-none"
                      />
                      {selectedProductForSale && selectedProductForSale.sizes && selectedProductForSale.sizes.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {selectedProductForSale.sizes.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setSaleSelectedSize((prev) => (prev === sz ? '' : sz))}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                                saleSelectedSize === sz
                                  ? 'bg-sky-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                          Color (Optional)
                        </label>
                        {saleSelectedColor && (
                          <button
                            type="button"
                            onClick={() => setSaleSelectedColor('')}
                            className="text-[10px] text-rose-500 hover:underline"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={saleSelectedColor}
                        onChange={(e) => setSaleSelectedColor(e.target.value)}
                        placeholder="e.g. Red, Blue, Black"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:ring-2 focus:ring-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* SECTION: CATEGORY */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                        Category
                      </label>
                      {saleCategoryId && (
                        <button
                          type="button"
                          onClick={() => setSaleCategoryId('')}
                          className="text-[10px] text-rose-500 hover:underline"
                        >
                          Clear Category
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <select
                        id="select-sale-category"
                        aria-label="Sale Category"
                        value={saleCategoryId}
                        onChange={(e) => setSaleCategoryId(e.target.value)}
                        className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                      >
                        <option value="">No Category / General</option>
                        {productCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                      <button
                        id="btn-new-sale-category"
                        type="button"
                        onClick={() => setShowSaleCategoryInput(!showSaleCategoryInput)}
                        className="px-3 py-2 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900 border border-sky-100 dark:border-sky-800 text-sky-600 dark:text-sky-400 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1 transition active:scale-95 shrink-0"
                        title="Create new category"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span className="text-[11px]">New</span>
                      </button>
                    </div>

                    {/* Inline Quick Category Creation for Sale Form */}
                    {showSaleCategoryInput && (
                      <div className="mt-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 animate-fadeIn">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Create New Category
                        </span>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={saleQuickCategoryName}
                            onChange={(e) => setSaleQuickCategoryName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleCreateSaleQuickCategory();
                              }
                            }}
                            placeholder="e.g. Groceries, Shoes, Electronics..."
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                          />
                          <button
                            type="button"
                            onClick={handleCreateSaleQuickCategory}
                            className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-lg transition shadow-xs"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* BASE UNIT, UNITS & CONVERSION (Matched with Stock Form) */}
                  <div className="space-y-2 pt-0.5">
                    {!showSaleUnitsSection ? (
                      <button
                        type="button"
                        id="btn-toggle-sale-units-conversion"
                        onClick={() => {
                          setShowSaleUnitsSection(true);
                          setSaleMultiUnitEnabled(true);
                        }}
                        className="w-full p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 border border-emerald-200/80 dark:border-emerald-800/70 flex items-center justify-between text-left transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <ArrowRightLeft className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 block">
                              Base, Units & Conversion
                            </span>
                            <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 block truncate">
                              {saleUnitConfigs.length > 0 || salePurchaseUnit
                                ? `Base: ${saleBaseUnit || 'pcs'} • ${salePurchaseUnit ? `Purchase: ${salePurchaseUnit} (${salePurchaseConversion} ${saleBaseUnit || 'pcs'})` : `${saleSellableUnits.length} selling units`}`
                                : `Base: ${saleBaseUnit || 'pcs'} • Add selling units or box/crate conversions`}
                            </span>
                          </div>
                        </div>
                        <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 shrink-0 ml-2">
                          Configure →
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-emerald-200 dark:border-emerald-800/60 animate-fadeIn">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ArrowRightLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                              Base, Units & Conversion
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {saleMultiUnitEnabled && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSaleMultiUnitEnabled(false);
                                  setSalePurchaseUnit('');
                                  setSalePurchaseConversion('1');
                                  setSalePurchaseUnitCost('');
                                  setSaleUnitConfigs([]);
                                  setSaleUnitId('unit-base');
                                  setShowSaleUnitsSection(false);
                                }}
                                className="px-2 py-1 rounded-lg text-[10px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                Single Unit Only
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowSaleUnitsSection(false)}
                              className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold"
                            >
                              Done
                            </button>
                          </div>
                        </div>

                        {/* Base Unit & Base Selling Price */}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                              Base Unit
                            </label>
                            <input
                              id="input-sale-base-unit"
                              type="text"
                              value={saleBaseUnit}
                              onChange={(e) => setSaleBaseUnit(e.target.value)}
                              placeholder="pcs, bottle, kg"
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                              Sell / {saleBaseUnit.trim() || 'Unit'} ({currency})
                            </label>
                            <input
                              id="input-sale-base-selling-price"
                              type="number"
                              step="any"
                              min="0"
                              value={saleBaseSellingPrice}
                              onChange={(e) => {
                                const valStr = e.target.value;
                                setSaleBaseSellingPrice(valStr);
                                const sp = parseFloat(valStr) || 0;
                                if ((!activeSaleUnit || activeSaleUnit.isBase) && saleQuantity > 0 && sp >= 0) {
                                  setSaleSoldPrice(String(roundCurrency(sp * saleQuantity)));
                                }
                              }}
                              placeholder="0"
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>

                        {/* Purchase Unit & Conversion */}
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 space-y-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                            Purchase Unit & Conversion
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                                Purchase Unit
                              </label>
                              <input
                                type="text"
                                value={salePurchaseUnit}
                                onChange={(e) => setSalePurchaseUnit(e.target.value)}
                                placeholder="e.g. Box, Crate, Sack"
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                                1 {salePurchaseUnit.trim() || 'Unit'} = ? {saleBaseUnit.trim() || 'pcs'}
                              </label>
                              <input
                                type="number"
                                step="any"
                                min="0.0001"
                                value={salePurchaseConversion}
                                onChange={(e) => setSalePurchaseConversion(e.target.value)}
                                placeholder="e.g. 24"
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 block mb-0.5">
                              Cost per {salePurchaseUnit.trim() || 'Purchase Unit'} ({currency})
                            </label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={salePurchaseUnitCost}
                              onChange={(e) => setSalePurchaseUnitCost(e.target.value)}
                              placeholder="Optional bulk cost"
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                            />
                          </div>
                        </div>

                        {/* Selling Units & Barcodes */}
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                              Selling Units & Barcodes
                            </span>
                            <button
                              type="button"
                              onClick={handleAddSaleSellingUnit}
                              className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[11px] font-extrabold flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add Unit</span>
                            </button>
                          </div>

                          <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-[11px]">
                            <span className="font-bold text-slate-700 dark:text-slate-200">
                              1. Base: <span className="text-emerald-600 dark:text-emerald-400">{saleBaseUnit.trim() || 'pcs'}</span> (= 1)
                            </span>
                            <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                              Sell: {currency} {getActiveSaleUnitPrice(saleSellableUnits[0]).toLocaleString()}
                            </span>
                          </div>

                          {saleUnitConfigs.map((uc, idx) => (
                            <div
                              key={uc.id}
                              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">
                                  Unit #{idx + 2}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSaleUnitConfigs((prev) => prev.filter((item) => item.id !== uc.id))}
                                  className="text-rose-500 hover:text-rose-600 p-0.5"
                                  title="Remove unit"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                <div>
                                  <label className="text-[9.5px] font-bold text-slate-400 block">Unit Name</label>
                                  <input
                                    type="text"
                                    value={uc.unitName}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setSaleUnitConfigs((prev) =>
                                        prev.map((item) => (item.id === uc.id ? { ...item, unitName: val } : item))
                                      );
                                    }}
                                    placeholder="Box / Crate"
                                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9.5px] font-bold text-slate-400 block">
                                    = {saleBaseUnit.trim() || 'base'}
                                  </label>
                                  <input
                                    type="number"
                                    step="any"
                                    min="0.0001"
                                    value={uc.conversionToBase}
                                    onChange={(e) => {
                                      const conv = parseFloat(e.target.value) || 0;
                                      setSaleUnitConfigs((prev) =>
                                        prev.map((item) => (item.id === uc.id ? { ...item, conversionToBase: conv } : item))
                                      );
                                    }}
                                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9.5px] font-bold text-slate-400 block">
                                    Sell ({currency})
                                  </label>
                                  <input
                                    type="number"
                                    step="any"
                                    min="0"
                                    value={uc.sellingPrice}
                                    onChange={(e) => {
                                      const sp = parseFloat(e.target.value) || 0;
                                      setSaleUnitConfigs((prev) =>
                                        prev.map((item) => (item.id === uc.id ? { ...item, sellingPrice: sp } : item))
                                      );
                                      if (activeSaleUnit?.id === uc.id && saleQuantity > 0) {
                                        setSaleSoldPrice(String(roundCurrency(sp * saleQuantity)));
                                      }
                                    }}
                                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                                  />
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={uc.barcode || ''}
                                  onChange={(e) => {
                                    const bc = e.target.value;
                                    setSaleUnitConfigs((prev) =>
                                      prev.map((item) => (item.id === uc.id ? { ...item, barcode: bc } : item))
                                    );
                                  }}
                                  placeholder={`Optional barcode for ${uc.unitName || 'unit'}`}
                                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSaleUnitBarcodeScanTargetId(uc.id);
                                    setIsSaleBarcodeScannerOpen(true);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold flex items-center gap-1 shrink-0"
                                >
                                  <Scan className="w-3.5 h-3.5" />
                                  <span>Scan</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        {selectedProductForSale && (
                          <button
                            type="button"
                            id="btn-save-sale-units-to-product"
                            onClick={handleSaveSaleUnitsToProduct}
                            className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition active:scale-[0.99]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Save Units & Conversion to Stock Product</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Quantity Sold, Selling Unit Selector & Stock Balance Tracker */}
                  {(() => {
                    const sellableUnits = saleSellableUnits;
                    const saleConv = activeSaleUnit?.conversionToBase && activeSaleUnit.conversionToBase > 0 ? activeSaleUnit.conversionToBase : 1;
                    const saleUnitName = activeSaleUnit?.unitName || (selectedProductForSale ? getProductBaseUnit(selectedProductForSale) : saleBaseUnit.trim() || 'unit');
                    const deductedBase = toBaseUnits(saleQuantity, saleConv);
                    const unitSellingPrice = getActiveSaleUnitPrice(activeSaleUnit);
                    const costPerBase = selectedProductForSale ? getCostPerBaseUnit(selectedProductForSale) : 0;
                    const expectedTotal = roundCurrency(unitSellingPrice * saleQuantity);
                    const projectedBalance = selectedProductForSale
                      ? roundStockQty(selectedProductForSale.quantity - deductedBase)
                      : 0;
                    const estimatedProfit = roundCurrency((parseFloat(saleSoldPrice) || expectedTotal) - costPerBase * deductedBase);

                    return (
                      <>
                        {sellableUnits.length > 1 && (
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                              Selling Unit
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {sellableUnits.map((u) => {
                                const isActive = activeSaleUnit?.id === u.id;
                                const uPrice = getActiveSaleUnitPrice(u);
                                return (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => handleSaleUnitChange(u.id)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition flex items-center gap-1.5 ${
                                      isActive
                                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                                    }`}
                                  >
                                    <span>{u.unitName}</span>
                                    {u.conversionToBase > 1 && (
                                      <span className={`text-[10px] ${isActive ? 'text-emerald-100' : 'text-slate-400'}`}>
                                        (={formatQtyNumber(u.conversionToBase)} {saleBaseUnit.trim() || 'pcs'})
                                      </span>
                                    )}
                                    <span className={`font-mono text-[10px] ${isActive ? 'text-white' : 'text-sky-600 dark:text-sky-400'}`}>
                                      • {currency} {uPrice.toLocaleString()}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                              Quantity Sold
                            </label>
                            {selectedProductForSale && (
                              <span
                                className={`text-[11px] font-extrabold text-right ${
                                  projectedBalance < 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : projectedBalance === 0
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {projectedBalance >= 0
                                  ? `Left: ${formatInventoryStockLabel(selectedProductForSale, stockDisplayMode, projectedBalance)}`
                                  : `${formatQtyNumber(Math.abs(projectedBalance))} ${getProductBaseUnit(selectedProductForSale)} over stock!`}
                              </span>
                            )}
                          </div>

                          {/* Stepper Buttons and Input */}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaleQuantityChange(Math.max(0.01, roundStockQty(saleQuantity - 1)))}
                              disabled={saleQuantity <= 0.01}
                              className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold text-lg active:scale-95 transition disabled:opacity-30 disabled:pointer-events-none"
                              title="Decrease quantity"
                            >
                              <Minus className="w-5 h-5" />
                            </button>

                            <div className="flex-1 relative">
                              <input
                                id="input-sale-quantity"
                                type="number"
                                step="any"
                                min="0.01"
                                value={saleQuantity}
                                onChange={(e) => handleSaleQuantityChange(parseFloat(e.target.value))}
                                placeholder="1"
                                className="w-full text-center px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold text-base focus:ring-2 focus:ring-sky-500 focus:outline-none"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 pointer-events-none">
                                {saleUnitName}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleSaleQuantityChange(roundStockQty(saleQuantity + 1))}
                              className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold text-lg active:scale-95 transition"
                              title="Increase quantity by 1"
                            >
                              <Plus className="w-5 h-5" />
                            </button>
                          </div>

                          {/* Stock Balance & Calculation Breakdown Card */}
                          {selectedProductForSale && (
                            <div className="p-3 rounded-2xl bg-gradient-to-br from-sky-50/70 to-slate-50 dark:from-slate-800/80 dark:to-slate-800/40 border border-sky-100 dark:border-slate-700 space-y-2 mt-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[10px]">
                                  Stock Balance & Conversion
                                </span>
                                {projectedBalance >= 0 ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                    <CheckCircle2 className="w-3 h-3" />
                                    {projectedBalance === 0 ? 'All Stock Sold' : 'Stock Available'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                                    <AlertTriangle className="w-3 h-3" />
                                    Exceeds Stock
                                  </span>
                                )}
                              </div>

                              {/* 3 Step Visual: In Stock -> Selling -> Remaining Balance */}
                              <div className="grid grid-cols-3 gap-2 text-center">
                                <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                    In Stock
                                  </span>
                                  <span className="text-xs font-extrabold text-slate-800 dark:text-white leading-tight block mt-0.5">
                                    {formatQtyNumber(selectedProductForSale.quantity)} {getProductBaseUnit(selectedProductForSale)}
                                  </span>
                                </div>
                                <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-200 dark:border-sky-800 shadow-2xs">
                                  <span className="text-[10px] uppercase font-bold text-sky-700 dark:text-sky-300 block">
                                    Selling Now
                                  </span>
                                  <span className="text-xs font-extrabold text-sky-600 dark:text-sky-400 leading-tight block mt-0.5">
                                    -{formatQtyNumber(deductedBase)} {getProductBaseUnit(selectedProductForSale)}
                                  </span>
                                </div>
                                <div
                                  className={`p-2 rounded-xl border shadow-2xs ${
                                    projectedBalance < 0
                                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800'
                                      : projectedBalance === 0
                                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
                                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                                  }`}
                                >
                                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">
                                    Balance Left
                                  </span>
                                  <span
                                    className={`text-xs font-extrabold leading-tight block mt-0.5 ${
                                      projectedBalance < 0
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : projectedBalance === 0
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-emerald-600 dark:text-emerald-400'
                                    }`}
                                  >
                                    {formatInventoryStockLabel(selectedProductForSale, 'breakdown', projectedBalance)}
                                  </span>
                                </div>
                              </div>

                              {/* Pricing and Profit Breakdown */}
                              <div className="pt-1 text-[11px] text-slate-600 dark:text-slate-300 space-y-1 border-t border-slate-200/60 dark:border-slate-700/60">
                                <div className="flex justify-between items-center">
                                  <span className="text-slate-500">Price / {saleUnitName}:</span>
                                  <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                                    {currency} {unitSellingPrice.toLocaleString()}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center">
                                  <span className="text-slate-500">Total Calculation:</span>
                                  <span className="font-bold text-sky-600 dark:text-sky-400">
                                    {formatQtyNumber(saleQuantity)} × {currency} {unitSellingPrice.toLocaleString()} = {currency}{' '}
                                    {expectedTotal.toLocaleString()}
                                  </span>
                                </div>
                                {costPerBase > 0 && (
                                  <div className="flex justify-between items-center">
                                    <span className="text-slate-500">Estimated Profit:</span>
                                    <span className={`font-bold ${estimatedProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                                      {estimatedProfit >= 0 ? '+' : ''}{currency} {estimatedProfit.toLocaleString()}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Sold at (Total Price) */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                              Sold At (Total Price)
                            </label>
                            {selectedProductForSale && Math.abs((parseFloat(saleSoldPrice) || 0) - expectedTotal) > 0.01 && (
                              <button
                                type="button"
                                onClick={() => setSaleSoldPrice(String(expectedTotal))}
                                className="text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                              >
                                ↺ Reset to {currency} {expectedTotal.toLocaleString()}
                              </button>
                            )}
                          </div>
                          <div className="relative flex items-center">
                            <input
                              id="input-sale-total-price"
                              type="number"
                              step="any"
                              min="0"
                              value={saleSoldPrice}
                              onChange={(e) => setSaleSoldPrice(e.target.value)}
                              placeholder="Sold at (Total Price)"
                              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none pr-14"
                              required
                            />
                            <span className="absolute right-3 text-xs font-bold text-slate-400 pointer-events-none">
                              {currency}
                            </span>
                          </div>
                          {saleQuantity > 0 && parseFloat(saleSoldPrice) > 0 && (
                            <div className="text-[11px] text-slate-400 px-1">
                              Effective rate:{' '}
                              <span className="font-bold text-slate-700 dark:text-slate-300">
                                {currency} {((parseFloat(saleSoldPrice) || 0) / saleQuantity).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                              </span>{' '}
                              per {saleUnitName}
                            </div>
                          )}
                        </div>
                      </>
                    );
                  })()}

                  {/* + Add customer name */}
                  <div className="pt-0.5">
                    {!showAddCustomer ? (
                      <button
                        type="button"
                        onClick={() => setShowAddCustomer(true)}
                        className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        + Add customer name
                      </button>
                    ) : (
                      <div className="space-y-1 animate-fadeIn">
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                          Customer Name
                        </label>
                        <input
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="e.g. Walk-in Client, Grace K."
                          className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      </div>
                    )}
                  </div>

                  {/* Served By Staff (Optional) */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      Served By (Optional)
                    </label>
                    <select
                      id="select-sale-served-by"
                      aria-label="Served By Staff"
                      value={saleServedByWorkerId}
                      onChange={(e) => setSaleServedByWorkerId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    >
                      <option value="">Not assigned (Optional)</option>
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}{w.role ? ` (${w.role})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* SOLD BUTTON */}
                  <button
                    id="btn-record-sold"
                    type="submit"
                    className="w-full py-4 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-sm uppercase tracking-wider shadow-lg shadow-emerald-900/15 active:scale-[0.99] transition"
                  >
                    SOLD
                  </button>
                    </>
                  )}
                </form>
              </div>
            )}

            {/* Other sections shown only after sales have been added */}
            {allSalesCombined.length > 0 && (
              <>
                {/* Timeframe Filter Buttons: Today | This Week | This Month | This Year | Year | All Time */}
            <div className="bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center gap-1 overflow-x-auto no-scrollbar">
              {[
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'year', label: 'This Year' },
              ].map((f) => {
                const active = saleDateFilter === f.id;
                return (
                  <button
                    key={f.id}
                    id={`btn-sale-filter-${f.id}`}
                    type="button"
                    onClick={() => setSaleDateFilter(f.id as any)}
                    className={`flex-1 min-w-[72px] py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap ${
                      active
                        ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
              <YearFilterButton
                id="btn-sale-filter-custom-year"
                variant="inventory"
                active={saleDateFilter === 'custom-year'}
                selectedYear={saleSelectedYear}
                years={availableInventoryYears}
                onSelectYear={(yr) => handleGlobalYearChange(yr)}
              />
              <button
                id="btn-sale-filter-all"
                type="button"
                onClick={() => handleGlobalYearChange('all')}
                className={`flex-1 min-w-[72px] py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap ${
                  saleDateFilter === 'all'
                    ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                All Time
              </button>
            </div>

            {/* Sales / Trip Income Stats Summary Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 shadow-sm border border-slate-200/80 dark:border-slate-800 flex items-center justify-around gap-2">
              <div className="text-center flex-1">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                  {isTransportMode ? 'Total Trip Income' : isServicesMode ? 'Total Service Income' : 'Total Sale'}
                </span>
                <span className="text-xs sm:text-sm font-extrabold font-mono text-slate-900 dark:text-white">
                  {currency} {totalSalesAmountForPeriod.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />

              <div className="text-center flex-1">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                  {isTransportMode ? 'Trips Logged' : isServicesMode ? 'Services Logged' : 'Items Sold'}
                </span>
                <span className="text-xs sm:text-sm font-extrabold font-mono text-[#0E6A33] dark:text-emerald-400">
                  {isTransportMode
                    ? `${filteredSalesList.length} ${filteredSalesList.length === 1 ? 'trip' : 'trips'}`
                    : isServicesMode
                    ? `${filteredSalesList.length} ${filteredSalesList.length === 1 ? 'service' : 'services'}`
                    : `${formatQtyNumber(totalItemsSoldForPeriod)} ${totalItemsSoldForPeriod === 1 ? 'unit' : 'units'}`}
                </span>
              </div>
            </div>

            {/* Bottom Section: Dynamic Header • X records */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-100 px-1">
                <span className="font-extrabold text-sm">
                  {getSalePeriodTitle()} • {filteredSalesList.length} records
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="relative">
                    <input
                      type="date"
                      value={saleCustomFilterDate}
                      onChange={(e) => {
                        setSaleCustomFilterDate(e.target.value);
                        setSaleDateFilter('custom');
                      }}
                      className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
                      title="Filter by specific date"
                    />
                    <button
                      type="button"
                      className={`px-2.5 py-1 rounded-lg flex items-center gap-1 font-semibold transition border ${
                        saleDateFilter === 'custom'
                          ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                          : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200/90 dark:border-slate-700 shadow-2xs'
                      }`}
                    >
                      <Calendar className="w-3 h-3" />
                      <span>{saleDateFilter === 'custom' ? new Date(saleCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Date'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSaleSortOrder(saleSortOrder === 'latest' ? 'amount' : 'latest')}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-2xs flex items-center gap-1 font-semibold transition"
                  >
                    <ArrowUpDown className="w-3 h-3" />
                    <span>Sort</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportReport('sales')}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-2xs flex items-center gap-1 font-semibold transition"
                    title={
                      isTransportMode
                        ? 'Export Trip Income Report (PDF)'
                        : isServicesMode
                        ? 'Export Service Income Report (PDF)'
                        : 'Export Sales Report (PDF)'
                    }
                  >
                    <Download className="w-3 h-3 text-[#0E6A33] dark:text-emerald-400" />
                    <span>Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveReportPhoto('sales')}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-2xs flex items-center gap-1 font-semibold transition"
                    title={
                      isTransportMode
                        ? 'Save Trip Income Report as Image'
                        : isServicesMode
                        ? 'Save Service Income Report as Image'
                        : 'Save Sales Report as Image'
                    }
                  >
                    <Download className="w-3 h-3 text-[#0E6A33] dark:text-emerald-400" />
                    <span>Image</span>
                  </button>
                </div>
              </div>

              {/* Filtered Sales / Trip Income / Service Income List */}
              {filteredSalesList.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 text-center text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                  <p className="text-xs">
                    {saleDateFilter === 'today' && (isTransportMode ? 'No trip income recorded yet today.' : isServicesMode ? 'No service income recorded yet today.' : 'No sales recorded yet today.')}
                    {saleDateFilter === 'week' && (isTransportMode ? 'No trip income recorded this week.' : isServicesMode ? 'No service income recorded this week.' : 'No sales recorded this week.')}
                    {saleDateFilter === 'month' && (isTransportMode ? 'No trip income recorded this month.' : isServicesMode ? 'No service income recorded this month.' : 'No sales recorded this month.')}
                    {saleDateFilter === 'year' && (isTransportMode ? 'No trip income recorded this year.' : isServicesMode ? 'No service income recorded this year.' : 'No sales recorded this year.')}
                    {saleDateFilter === 'custom-year' && (isTransportMode ? `No trip income recorded in ${saleSelectedYear}.` : isServicesMode ? `No service income recorded in ${saleSelectedYear}.` : `No sales recorded in ${saleSelectedYear}.`)}
                    {saleDateFilter === 'custom' && `${isTransportMode ? 'No trip income' : isServicesMode ? 'No service income' : 'No sales'} recorded on ${new Date(saleCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}.`}
                    {saleDateFilter === 'all' && (isTransportMode ? 'No trip income recorded yet.' : isServicesMode ? 'No service income recorded yet.' : 'No sales recorded yet.')}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredSalesList.map((sale, index) => (
                    <React.Fragment key={sale.id}>
                      <div
                        className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 shadow-sm border border-sky-100 dark:border-slate-800 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            {sale.itemId && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-bold">
                                {isTransportMode || isServicesMode ? `Ref: #${sale.itemId}` : `ID: #${sale.itemId}`}
                              </span>
                            )}
                            <span>{sale.productName}</span>
                            {sale.categoryId && (() => {
                              const cat = productCategories.find((c) => c.id === sale.categoryId);
                              return cat ? (
                                <span
                                  className="px-1.5 py-0.5 rounded-md text-[10px] font-bold"
                                  style={{
                                    backgroundColor: `${cat.color || '#0284c7'}18`,
                                    color: cat.color || '#0284c7',
                                  }}
                                >
                                  {cat.name}
                                </span>
                              ) : null;
                            })()}
                            {(sale as any).isStaffSale ? (
                              <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 font-extrabold text-[10px] flex items-center gap-1">
                                <User className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                                <span>
                                  {isTransportMode
                                    ? `Driver: ${(sale as any).workerName}`
                                    : isServicesMode
                                    ? `Staff: ${(sale as any).workerName}`
                                    : `Staff Sale (${(sale as any).workerName})`}
                                </span>
                              </span>
                            ) : !isTransportMode && !isServicesMode ? (
                              <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 font-extrabold text-[10px]">
                                Qty: {formatQtyNumber(sale.quantity)} {sale.unitName || 'sold'}
                                {(sale.conversionToBase || 1) > 1 && sale.baseUnitsDeducted ? ` (−${formatQtyNumber(sale.baseUnitsDeducted)} base)` : ''}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-extrabold text-[10px]">
                                {isTransportMode ? 'Trip Income' : 'Service Income'}
                              </span>
                            )}
                            {sale.size && (
                              <span className="px-1.5 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-extrabold text-[10px]">
                                {isTransportMode
                                  ? `Vehicle: ${sale.size}`
                                  : isServicesMode
                                  ? `Staff: ${sale.size}`
                                  : `Size: ${sale.size}`}
                              </span>
                            )}
                            {sale.color && (
                              <span className="px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 font-extrabold text-[10px]">
                                Color: {sale.color}
                              </span>
                            )}
                            {sale.servedByName && !(sale as any).isStaffSale && (
                              <span className="px-1.5 py-0.5 rounded-md bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 font-extrabold text-[10px] inline-flex items-center gap-1">
                                <UserCheck className="w-3 h-3" />
                                Served by: {sale.servedByName}
                              </span>
                            )}
                            {sale.remainingStock !== undefined && (() => {
                              const linkedP = sale.productId ? products.find((p) => p.id === sale.productId) : undefined;
                              const remText = linkedP
                                ? formatInventoryStockLabel(linkedP, stockDisplayMode, sale.remainingStock)
                                : formatQtyNumber(sale.remainingStock);
                              return (
                                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[10px]">
                                  Balance left: {remText}
                                </span>
                              );
                            })()}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                            {sale.customerName && <span>Client: <strong className="text-slate-600 dark:text-slate-300">{sale.customerName}</strong></span>}
                            {sale.customerName && !isTransportMode && !isServicesMode && sale.quantity > 1 && <span>•</span>}
                            {!isTransportMode && !isServicesMode && sale.quantity > 0 && <span>({currency} {sale.sellingPrice.toLocaleString()} / {sale.unitName || 'unit'})</span>}
                            {(isTransportMode || isServicesMode) && (sale.date || sale.createdAt) && (
                              <span>{sale.customerName ? '• ' : ''}{sale.date || sale.createdAt.slice(0, 10)}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 sm:gap-1.5">
                          <span className="font-extrabold text-sm font-mono text-slate-900 dark:text-white mr-1">
                            {currency} {sale.totalPrice.toLocaleString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => handlePrintSaleRecord(sale)}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition rounded-lg"
                            title="Print receipt"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadSaleRecord(sale)}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition rounded-lg"
                            title="Download PDF receipt"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareSaleRecord(sale)}
                            className="p-1.5 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 transition rounded-lg"
                            title="Share PDF receipt"
                          >
                            <Share2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEditSale(sale)}
                            className="p-1.5 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 transition rounded-lg"
                            title={
                              isTransportMode
                                ? 'Edit trip income'
                                : isServicesMode
                                ? 'Edit service income'
                                : 'Edit sale'
                            }
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSale(sale.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-500 transition rounded-lg"
                            title={
                              isTransportMode
                                ? 'Delete trip income'
                                : isServicesMode
                                ? 'Delete service income'
                                : 'Delete sale'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {(index + 1) % 6 === 0 && (
                        <div key={`inline-admob-sale-${sale.id}`} className="py-1">
                          <AdMobNativeAd
                            context="inventory"
                            variant="in-feed"
                            unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                          />
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
              </>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 2B: UNIVERSAL ORDERS TAB (Hotels, Restaurants & Bars)       */}
        {/* ==================================================================== */}
        {currentCategory === 'products' && activeTab === 'orders' && (
          !entitlements.canUseHotelOrders ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-violet-200 dark:border-violet-800/70 shadow-sm text-center space-y-4 my-4">
              <div className="w-14 h-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center mx-auto">
                <Lock className="w-7 h-7" />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/70 text-violet-800 dark:text-violet-300 text-[10px] font-black uppercase tracking-wider">
                  Enterprise Plan Exclusive
                </span>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Hotel Orders Requires Enterprise
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Upgrade to Enterprise to unlock Hotel Orders & Dispatch, live Kitchen/Bar/Room service queues, QR Customer Self-Ordering (Menu, Rooms & Services), and up to 50 rooms with 100 room photos.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (localEntryOrigin === 'home') {
                      onNavigateHome();
                    } else {
                      setCurrentCategory(null);
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                >
                  Back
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
            <OrdersManagementSection
              business={activeBusiness}
              currency={currency}
              products={products}
              customers={customers}
              workers={workers}
              onBusinessUpdated={(updated) => {
                setActiveBusiness(updated);
                window.dispatchEvent(new CustomEvent('brivu_data_restored'));
              }}
              onDataChanged={refreshData}
              showToast={showToast}
              showConfirm={showConfirm}
            />
          )
        )}

        {/* ==================================================================== */}
        {/* SECTION 2C: HOTEL FACILITIES & SERVICES TAB                         */}
        {/* ==================================================================== */}
        {currentCategory === 'products' && activeTab === 'services' && isTabAllowedForActor('services') && (
          <FacilitiesManagementSection
            currency={currency}
            workers={workers}
            customers={customers}
            guestVisits={guestVisits}
            debts={debts}
            onDataChanged={refreshData}
            onOpenDebtsTab={() => {
              setCurrentCategory('money');
              setActiveTab('debts');
            }}
            onOpenSalesTab={() => {
              setCurrentCategory('products');
              setActiveTab('sales');
            }}
            notify={(_, msg) => showToast(msg)}
          />
        )}

        {/* ==================================================================== */}
        {/* SECTION 3: STOCK TAB (Screenshot 3)                                  */}
        {/* ==================================================================== */}
        {currentCategory === 'products' && activeTab === 'stock' && isTabAllowedForActor('stock') && (
          <div className="space-y-2 animate-fadeIn pb-6">
            <YearFilterBar
              id="stock-year-filter"
              selectedYear={stockYearFilter}
              years={availableInventoryYears}
              onChange={handleGlobalYearChange}
            />

            {/* Inline Add Product Form */}
            {showAddProductInline && (
              <div className="mb-4">
                <div className="flex justify-between items-center mb-2 px-1">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Add New Product</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddProductInline(false)}
                    className="text-xs font-bold text-[#0E6A33] dark:text-emerald-400 hover:underline"
                  >
                    Hide
                  </button>
                </div>
                {renderAddProductForm()}
              </div>
            )}

            {products.length === 0 ? (
              /* Show empty state message only if add form is closed */
              !showAddProductInline && (
                <div className="flex flex-col items-center justify-center py-16 px-6 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
                  <div className="w-20 h-20 rounded-full bg-[#EAF6EC] dark:bg-emerald-950/60 flex items-center justify-center mb-4">
                    <LayoutGrid className="w-10 h-10 text-[#0E6A33] dark:text-emerald-400" />
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">{t('no_products_yet', business?.language)}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t('tap_to_add_first_product', business?.language)}</p>
                  <button
                    type="button"
                    onClick={() => setShowAddProductInline(true)}
                    className="mt-5 px-6 py-3 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-xs shadow-sm active:scale-95 transition cursor-pointer"
                  >
                    {t('add_first_product', business?.language)}
                  </button>
                </div>
              )
            ) : yearFilteredProducts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-2.5">
                <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                  <Package className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">
                  No products recorded in {stockYearFilter}
                </h4>
                <p className="text-xs text-slate-400">
                  Switch to All Years or select another year to view your stock items.
                </p>
                <button
                  type="button"
                  onClick={() => setStockYearFilter('all')}
                  className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-sm transition"
                >
                  Show All Years
                </button>
              </div>
            ) : (
              /* Populated Stock Manager */
              <div className="space-y-2">
                {/* Stock Analytics Overview */}
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-sky-100 dark:border-slate-800 shadow-sm flex flex-col justify-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{t('items_available', business?.language)}</span>
                    <span className="text-lg font-black text-slate-800 dark:text-white">{formatQtyNumber(stockAnalytics.totalItems)}</span>
                    <span className="text-[10px] text-slate-400 font-medium">Base units across {yearFilteredProducts.length} items</span>
                  </div>
                  <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-sky-100 dark:border-slate-800 shadow-sm flex flex-col justify-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{t('total_stock_cost', business?.language)}</span>
                    <span className="text-lg font-black text-sky-600 dark:text-sky-400">{currency} {stockAnalytics.totalCostValue.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">Retail: {currency} {stockAnalytics.totalRetailValue.toLocaleString()}</span>
                  </div>
                </div>

                {/* Multi-Unit Stock Display, History & Negative Stock Controls */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 bg-white dark:bg-slate-900 rounded-xl px-2.5 py-2 shadow-xs border border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                    {([
                      { id: 'breakdown', label: 'Units' },
                      { id: 'base', label: 'Base' },
                      { id: 'both', label: 'Both' },
                    ] as const).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleChangeStockDisplayMode(m.id)}
                        className={`px-2 py-1 rounded-md text-[10px] font-extrabold transition ${
                          stockDisplayMode === m.id
                            ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowHistoryHubModal(true)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-[10.5px] font-extrabold flex items-center gap-1 transition"
                    >
                      <History className="w-3 h-3" />
                      <span>History & Suppliers ({stockMovements.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleNegativeInventory}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                        allowNegativeInventory
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                      title="Toggle whether products can be sold below 0 stock"
                    >
                      {allowNegativeInventory ? 'Neg Stock: ON' : 'Neg Stock: OFF'}
                    </button>
                  </div>
                </div>

                {/* Category Action Panel */}
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-xl px-2.5 py-2.5 shadow-xs border border-sky-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddProductInline(!showAddProductInline);
                        setShowProductCategoryForm(false);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition ${
                        showAddProductInline
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                          : 'bg-sky-600 hover:bg-sky-700 text-white'
                      }`}
                    >
                      {showAddProductInline ? (
                        <>
                          <X className="w-3.5 h-3.5" /> {t('close', business?.language)}
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> {t('add_product', business?.language)}
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowProductCategoryForm(!showProductCategoryForm);
                        setShowAddProductInline(false);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition ${
                        showProductCategoryForm
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {showProductCategoryForm ? (
                        <>
                          <X className="w-3.5 h-3.5" /> {t('close', business?.language)}
                        </>
                      ) : (
                        <>
                          <Tag className="w-3.5 h-3.5" /> {t('create_category', business?.language)}
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExportReport('stock')}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 shadow-sm transition bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 border border-slate-200 dark:border-slate-700"
                    title="Export Stock Report (PDF)"
                  >
                    <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>{t('export', business?.language)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveReportPhoto('stock')}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 shadow-sm transition bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 border border-slate-200 dark:border-slate-700"
                    title="Save Stock Report as Image"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{t('photo', business?.language)}</span>
                  </button>
                </div>

                {/* Collapsible Create Product Category Form */}
                {showProductCategoryForm && (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-lg border border-sky-100 dark:border-slate-800 animate-fadeIn space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center font-bold">
                          <Tag className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">
                          Create Product Category
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowProductCategoryForm(false)}
                        className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                            Category Name *
                          </label>
                          <input
                            type="text"
                            value={newProductCategoryName}
                            onChange={(e) => setNewProductCategoryName(e.target.value)}
                            placeholder="e.g. Shoes, Shirts, Electronics..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                            required
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                            Color Tag
                          </label>
                          <div className="flex items-center gap-1.5 h-9">
                            {[
                              { color: '#3b82f6', name: 'Blue' },
                              { color: '#10b981', name: 'Emerald' },
                              { color: '#8b5cf6', name: 'Purple' },
                              { color: '#f59e0b', name: 'Amber' },
                              { color: '#ef4444', name: 'Red' },
                              { color: '#ec4899', name: 'Pink' },
                              { color: '#64748b', name: 'Slate' },
                            ].map((preset) => (
                              <button
                                key={preset.color}
                                type="button"
                                onClick={() => setNewProductCategoryColor(preset.color)}
                                className={`w-5 h-5 rounded-full transition-all ${
                                  newProductCategoryColor === preset.color
                                    ? 'ring-2 ring-offset-1 ring-sky-500 scale-110'
                                    : 'hover:scale-105'
                                }`}
                                style={{ backgroundColor: preset.color }}
                                title={preset.name}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-2 pt-1.5">
                        <button
                          type="button"
                          onClick={handleCreateProductCategory}
                          className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs uppercase tracking-wider shadow-md transition"
                        >
                          Save Category
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowProductCategoryForm(false);
                            setNewProductCategoryName('');
                          }}
                          className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Product Category Filter Pills */}
                {productCategories.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2 bg-slate-50/50 dark:bg-slate-900/30 px-2 rounded-xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider whitespace-nowrap mr-1 flex items-center gap-1">
                      <Tag className="w-3 h-3 text-sky-500" /> Category:
                    </span>
                    <button
                      type="button"
                      onClick={() => setProductCategoryFilter('all')}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-extrabold flex items-center gap-1.5 transition whitespace-nowrap ${
                        productCategoryFilter === 'all'
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60 hover:bg-slate-100'
                      }`}
                    >
                      <span>All Categories</span>
                      <span className="bg-slate-200/50 dark:bg-slate-700 px-1.5 rounded-full text-[9px]">
                        {yearFilteredProducts.length}
                      </span>
                    </button>

                    {productCategories.map((cat) => {
                      const count = yearFilteredProducts.filter((prod) => prod.categoryId === cat.id).length;
                      const isSelected = productCategoryFilter === cat.id;
                      return (
                        <div key={cat.id} className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setProductCategoryFilter(cat.id)}
                            className={`px-3 py-1.5 rounded-xl text-[10px] font-extrabold flex items-center gap-1.5 transition whitespace-nowrap ${
                              isSelected
                                ? 'text-white shadow-xs font-black'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60 hover:bg-slate-100'
                            }`}
                            style={{
                              backgroundColor: isSelected ? cat.color || '#64748b' : undefined,
                            }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: isSelected ? '#ffffff' : cat.color || '#64748b' }}
                            />
                            <span>{cat.name}</span>
                            <span className={`px-1.5 rounded-full text-[9px] ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                              {count}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteProductCategory(cat.id, cat.name);
                            }}
                            className="p-1 rounded-lg bg-slate-100 hover:bg-rose-100 dark:bg-slate-800 dark:hover:bg-rose-950 text-slate-400 hover:text-rose-500 transition"
                            title={`Delete category ${cat.name}`}
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Search & Filter bar - Compact with View Mode Toggle */}
                <div className="bg-white dark:bg-slate-900 rounded-xl px-2.5 py-2 shadow-xs border border-sky-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="relative flex items-center flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={stockSearch}
                        onChange={(e) => setStockSearch(e.target.value)}
                        placeholder="Search products by name or ID..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <button
                      id="btn-scan-barcode-stock-tab"
                      type="button"
                      onClick={() => setIsAddProductBarcodeScannerOpen(true)}
                      className="p-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 flex items-center gap-1 text-[11px] font-bold transition shrink-0 cursor-pointer"
                      title="Scan Barcode to check or add stock"
                    >
                      <Scan className="w-3.5 h-3.5" />
                      <span className="hidden xs:inline">Scan</span>
                    </button>

                    {/* View Mode Toggle: Grid vs List */}
                    <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg shrink-0 border border-slate-200/80 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => {
                          setStockViewMode('grid');
                          StorageService.setStockViewMode('grid');
                        }}
                        className={`p-1.5 rounded-md flex items-center gap-1 text-[11px] font-bold transition ${
                          stockViewMode === 'grid'
                            ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                        title="Grid View (Photo Grid)"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Grid</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStockViewMode('list');
                          StorageService.setStockViewMode('list');
                        }}
                        className={`p-1.5 rounded-md flex items-center gap-1 text-[11px] font-bold transition ${
                          stockViewMode === 'list'
                            ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                        title="List View (Detailed List)"
                      >
                        <List className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">List</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[11px] scrollbar-none">
                    <button
                      type="button"
                      onClick={() => setStockFilter('all')}
                      className={`px-2 py-0.5 rounded-md font-bold transition shrink-0 ${
                        stockFilter === 'all'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      All ({yearFilteredProducts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockFilter('in-stock')}
                      className={`px-2 py-0.5 rounded-md font-bold transition shrink-0 ${
                        stockFilter === 'in-stock'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      In Stock ({yearFilteredProducts.filter((p) => p.quantity > 0).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockFilter('low')}
                      className={`px-2 py-0.5 rounded-md font-bold transition shrink-0 ${
                        stockFilter === 'low'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Low Stock ({stockLowCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockFilter('out')}
                      className={`px-2 py-0.5 rounded-md font-bold transition shrink-0 ${
                        stockFilter === 'out'
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Out ({stockOutCount})
                    </button>
                  </div>
                </div>

                {filteredProducts.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-slate-100 dark:border-slate-800 shadow-xs space-y-2">
                    <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                      <Package className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No products found</p>
                    <p className="text-xs text-slate-400">Try adjusting your search query or category filter</p>
                  </div>
                ) : stockViewMode === 'grid' ? (
                  /* ========================================================== */
                  /* FEATURE 1: 2-COLUMN MODERN PRODUCT GRID (Jiji style)        */
                  /* ========================================================== */
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    {filteredProducts.map((prod, index) => {
                      const isOutOfStock = prod.quantity === 0;
                      const isLowStock = prod.quantity > 0 && prod.quantity < 5;
                      const catObj = productCategories.find((c) => c.id === prod.categoryId);

                      return (
                        <React.Fragment key={prod.id}>
                          <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-xs border border-sky-100 dark:border-slate-800 flex flex-col hover:border-sky-300 transition group">
                            {/* Card Image Header with Overlaid Badges */}
                            <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              {prod.image && !brokenImageKeys[`${prod.id}::${prod.image}`] ? (
                                <img
                                  src={prod.image}
                                  alt={prod.name}
                                  onError={() => setBrokenImageKeys((prev) => ({ ...prev, [`${prod.id}::${prod.image}`]: true }))}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-sky-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 text-sky-600 dark:text-sky-400 p-2 overflow-hidden">
                                  <Package className="w-8 h-8 opacity-40 mb-1" />
                                  <span className="text-[9px] font-mono font-bold text-slate-400 truncate max-w-full px-1">#{prod.itemId.length > 8 ? `...${prod.itemId.slice(-6)}` : prod.itemId}</span>
                                </div>
                              )}

                              {/* Overlaid Badges */}
                              {/* Top-Left: Category badge */}
                              {catObj && (
                                <div className="absolute top-2 left-2 z-10">
                                  <span
                                    className="text-[9px] font-black px-2 py-0.5 rounded-md text-white shadow-xs drop-shadow-xs"
                                    style={{ backgroundColor: catObj.color || '#64748b' }}
                                  >
                                    {catObj.name}
                                  </span>
                                </div>
                              )}

                                {/* Bottom-Left: Stock Status Indicator */}
                                <div className="absolute bottom-2 left-2 right-2 z-10">
                                  <span
                                    className={`text-[9.5px] font-extrabold px-2 py-0.5 rounded-full shadow-xs backdrop-blur-xs inline-flex items-center gap-1 max-w-full ${
                                      prod.quantity <= 0
                                        ? 'bg-rose-500/90 text-white'
                                        : isLowStock
                                        ? 'bg-amber-500/90 text-white'
                                        : 'bg-emerald-600/90 text-white'
                                    }`}
                                  >
                                    <span className="text-[8px] shrink-0">
                                      {prod.quantity <= 0 ? '🔴' : isLowStock ? '🟠' : '🟢'}
                                    </span>
                                    <span className="truncate">
                                      {prod.quantity === 0
                                        ? 'Out of Stock'
                                        : formatInventoryStockLabel(prod, stockDisplayMode)}
                                    </span>
                                  </span>
                                </div>
                              </div>

                              {/* Card Content */}
                              <div className="p-2.5 flex-1 flex flex-col justify-between space-y-2">
                                <div>
                                  <div className="flex items-center gap-1 text-[9px] text-slate-400 font-mono font-bold mb-0.5">
                                    <span>#{prod.itemId}</span>
                                    {isMultiUnitProduct(prod) && (
                                      <span className="px-1 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-sans">
                                        Multi-Unit
                                      </span>
                                    )}
                                  </div>
                                  <h4 className="font-extrabold text-xs sm:text-[13px] text-slate-900 dark:text-white line-clamp-2 leading-tight">
                                    {prod.name}
                                  </h4>

                                  {/* Size & Color tags */}
                                  <div className="flex items-center gap-1 flex-wrap mt-1">
                                    {prod.sizes && prod.sizes.length > 0 && (
                                      <span className="text-[9px] px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 truncate max-w-[80px]">
                                        {prod.sizes.join(', ')}
                                      </span>
                                    )}
                                    {prod.color && (
                                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 font-bold truncate max-w-[70px]">
                                        {prod.color}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Price Section */}
                                <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80">
                                  <div className="font-mono font-black text-xs sm:text-sm text-sky-600 dark:text-sky-400 truncate">
                                    {currency} {prod.sellingPrice.toLocaleString()} <span className="text-[9px] font-sans text-slate-400">/ {getProductBaseUnit(prod)}</span>
                                  </div>
                                  {isMultiUnitProduct(prod) && (
                                    <div className="text-[9px] text-emerald-700 dark:text-emerald-400 font-semibold truncate">
                                      {getSellableUnits(prod)
                                        .filter((u) => !u.isBase)
                                        .slice(0, 2)
                                        .map((u) => `${u.unitName}: ${u.sellingPrice.toLocaleString()}`)
                                        .join(' • ')}
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between text-[9px] text-slate-400">
                                    <span>Cost: {getCostPerBaseUnit(prod).toLocaleString()}</span>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                      +{(prod.sellingPrice - getCostPerBaseUnit(prod)).toLocaleString()}
                                    </span>
                                  </div>
                                </div>

                                {/* Action Row */}
                                <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-1">
                                  <div className="flex items-center gap-1 flex-1">
                                    <button
                                      type="button"
                                      onClick={() => openRestockModal(prod)}
                                      className="flex-1 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 font-bold text-[10px] flex items-center justify-center gap-0.5"
                                      title="Receive / Purchase Stock"
                                    >
                                      <Plus className="w-2.5 h-2.5" />
                                      <span>Stock</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openSellModal(prod)}
                                      disabled={prod.quantity <= 0 && !allowNegativeInventory && !prod.allowNegativeStock}
                                      className="flex-1 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] flex items-center justify-center gap-0.5 disabled:opacity-40"
                                      title="Record Sale"
                                    >
                                      <Tag className="w-2.5 h-2.5" />
                                      <span>Sell</span>
                                    </button>
                                  </div>

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => openAdjustModal(prod)}
                                      className="p-1 text-slate-400 hover:text-amber-600 transition rounded"
                                      title="Return, Damage or Adjust Stock"
                                    >
                                      <SlidersHorizontal className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => startEditProduct(prod)}
                                      className="p-1 text-slate-400 hover:text-sky-600 transition rounded"
                                      title="Edit Product"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteProduct(prod.id, prod.name)}
                                      className="p-1 text-slate-400 hover:text-rose-500 transition rounded"
                                      title="Delete Product"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {(index + 1) % 6 === 0 && (
                              <div key={`inline-admob-grid-${prod.id}`} className="col-span-2 py-1">
                                <AdMobNativeAd
                                  context="inventory"
                                  variant="in-feed"
                                  unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                                />
                              </div>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  ) : (
                    /* ========================================================== */
                    /* LIST VIEW (Existing detailed compact layout)               */
                    /* ========================================================== */
                    <div className="space-y-1.5">
                      {filteredProducts.map((prod, index) => {
                        const isOutOfStock = prod.quantity === 0;
                        const isLowStock = prod.quantity > 0 && prod.quantity < 5;
                        const catObj = productCategories.find((c) => c.id === prod.categoryId);

                        return (
                          <React.Fragment key={prod.id}>
                            <div
                              className="bg-white dark:bg-slate-900 rounded-xl px-2.5 py-2 shadow-xs border border-sky-100 dark:border-slate-800 transition hover:border-sky-300"
                            >
                            {/* Top Row: Thumbnail + Item info + Stock Badge */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {prod.image && !brokenImageKeys[`${prod.id}::${prod.image}`] ? (
                                  <img
                                    src={prod.image}
                                    alt={prod.name}
                                    onError={() => setBrokenImageKeys((prev) => ({ ...prev, [`${prod.id}::${prod.image}`]: true }))}
                                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex items-center justify-center text-sky-600 dark:text-sky-400 font-mono font-extrabold text-[11px] shrink-0 overflow-hidden">
                                    #{prod.itemId}
                                  </div>
                                )}

                                <div className="min-w-0 flex-1">
                                  {/* Row 1: #ID + Product Name + Size tags */}
                                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                    <span className="text-[9px] px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono font-bold shrink-0">
                                      <span className="truncate max-w-full">#{prod.itemId.length > 6 ? prod.itemId.slice(-4) : prod.itemId}</span>
                                    </span>
                                    {catObj && (
                                      <span
                                        className="text-[9px] font-black px-1.5 py-0.2 rounded text-white shrink-0"
                                        style={{ backgroundColor: catObj.color || '#64748b' }}
                                      >
                                        {catObj.name}
                                      </span>
                                    )}
                                    <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                      {prod.name}
                                    </h4>
                                    {isMultiUnitProduct(prod) && (
                                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-extrabold shrink-0">
                                        Multi-Unit
                                      </span>
                                    )}
                                    {prod.sizes && prod.sizes.length > 0 && (
                                      <span className="text-[9px] text-slate-400 font-medium shrink-0 truncate max-w-[65px]">
                                        ({prod.sizes.join(',')})
                                      </span>
                                    )}
                                    {prod.color && (
                                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-extrabold shrink-0">
                                        Color: {prod.color}
                                      </span>
                                    )}
                                  </div>

                                  {/* Row 2: Price details in one compact line */}
                                  <div className="flex items-center gap-2 text-[10.5px] mt-0.5 flex-wrap">
                                    <span className="font-extrabold text-sky-600 dark:text-sky-400 font-mono">
                                      {currency} {prod.sellingPrice.toLocaleString()} / {getProductBaseUnit(prod)}
                                    </span>
                                    <span className="text-slate-400 text-[9.5px]">
                                      Cost: {getCostPerBaseUnit(prod).toLocaleString()}
                                    </span>
                                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 text-[9.5px]">
                                      +{(prod.sellingPrice - getCostPerBaseUnit(prod)).toLocaleString()}
                                    </span>
                                    {isMultiUnitProduct(prod) && (
                                      <span className="text-[9.5px] text-emerald-700 dark:text-emerald-400 font-semibold">
                                        ({getSellableUnits(prod)
                                          .filter((u) => !u.isBase)
                                          .slice(0, 2)
                                          .map((u) => `${u.unitName}: ${u.sellingPrice.toLocaleString()}`)
                                          .join(' • ')})
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Stock Status Badge */}
                              <div className="shrink-0 flex flex-col items-end gap-1 max-w-[44%]">
                                <span
                                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full inline-flex items-center gap-1 text-right ${
                                    prod.quantity <= 0
                                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                      : isLowStock
                                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                      : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  <span className="text-[8px] shrink-0">
                                    {prod.quantity <= 0 ? '🔴' : isLowStock ? '🟠' : '🟢'}
                                  </span>
                                  <span>{prod.quantity === 0 ? 'Out' : formatInventoryStockLabel(prod, stockDisplayMode)}</span>
                                </span>
                              </div>
                            </div>

                            {/* Bottom Row: Quick Actions Bar */}
                            <div className="flex items-center justify-between pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openRestockModal(prod)}
                                  className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 font-bold transition flex items-center gap-1 text-[10px]"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                  <span>Restock</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openSellModal(prod)}
                                  disabled={prod.quantity <= 0 && !allowNegativeInventory && !prod.allowNegativeStock}
                                  className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-bold transition flex items-center gap-1 text-[10px] disabled:opacity-40"
                                >
                                  <Tag className="w-2.5 h-2.5" />
                                  <span>Sell</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openAdjustModal(prod)}
                                  className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 font-bold transition flex items-center gap-1 text-[10px]"
                                  title="Return, Damage or Adjust Stock"
                                >
                                  <SlidersHorizontal className="w-2.5 h-2.5" />
                                  <span>Adjust</span>
                                </button>

                                {/* Create Receipt or Invoice with this item */}
                                {onCreateReceiptWithItem && (
                                  <button
                                    type="button"
                                    onClick={() => onCreateReceiptWithItem({ name: prod.name, unitPrice: prod.sellingPrice, quantity: 1 })}
                                    className="p-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                                    title="Create receipt with this product"
                                  >
                                    <ReceiptIcon className="w-3 h-3" />
                                  </button>
                                )}

                                {onCreateInvoiceWithItem && (
                                  <button
                                    type="button"
                                    onClick={() => onCreateInvoiceWithItem({ name: prod.name, unitPrice: prod.sellingPrice, quantity: 1 })}
                                    className="p-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                                    title="Create invoice with this product"
                                  >
                                    <FileText className="w-3 h-3" />
                                  </button>
                                )}
                              </div>

                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => startEditProduct(prod)}
                                  className="p-1 text-slate-400 hover:text-sky-600 transition rounded"
                                  title="Edit product"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(prod.id, prod.name)}
                                  className="p-1 text-slate-400 hover:text-rose-500 transition rounded"
                                  title="Delete product"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                        </div>
                        {(index + 1) % 6 === 0 && (
                          <div key={`inline-admob-prod-${prod.id}`} className="py-1">
                            <AdMobNativeAd
                              context="inventory"
                              variant="in-feed"
                              unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                            />
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 4: EXPENSES TAB                                              */}
        {/* ==================================================================== */}
        {currentCategory === 'money' && activeTab === 'expense' && isTabAllowedForActor('expense') && (
          <div className="space-y-3 animate-fadeIn pb-6">
            {/* Top of Expenses Page: Add Expense Button */}
            <button
              id="btn-add-expense"
              type="button"
              onClick={() => setShowExpenseForm((prev) => !prev)}
              className={`w-full py-3 px-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.99] cursor-pointer ${
                showExpenseForm
                  ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  : 'bg-[#0E6A33] hover:bg-[#0B592B] text-white'
              }`}
            >
              {showExpenseForm ? (
                <>
                  <X className="w-4 h-4" /> {t('close', business?.language)}
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-white" /> {t('add_expense', business?.language)}
                </>
              )}
            </button>

            {/* Collapsible Expense Form Card (Shown when Add expense is clicked) */}
            {showExpenseForm && (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-xl border border-sky-100 dark:border-slate-800 space-y-4 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                      {editingExpenseId ? 'Edit Expense Record' : t('record_expense', business?.language)}
                    </h3>
                    <p className="text-[11px] text-slate-400">{t('record_expense_sub', business?.language)}</p>
                  </div>

                  {/* Date Picker Pill */}
                  <div className="relative">
                    <input
                      type="date"
                      value={expenseDate}
                      onChange={(e) => setExpenseDate(e.target.value)}
                      className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
                    />
                    <div className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-sky-600" />
                      <span>{new Date(expenseDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </div>
                </div>

                <form onSubmit={handleRecordExpense} className="space-y-3.5">
                  {/* Expense Title */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      {t('expense_title', business?.language)}
                    </label>
                    <input
                      type="text"
                      value={expenseTitle}
                      onChange={(e) => setExpenseTitle(e.target.value)}
                      placeholder="e.g. Shop Rent, Stock Transport, Electricity"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                      required
                    />
                  </div>

                  {/* Amount */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      Amount ({currency})
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={expenseAmount}
                        onChange={(e) => setExpenseAmount(e.target.value)}
                        placeholder="0.0"
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none pr-14"
                        required
                      />
                      <span className="absolute right-3 text-xs font-bold text-slate-400 pointer-events-none">
                        {currency}
                      </span>
                    </div>
                  </div>

                  {/* Optional Notes */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={expenseNotes}
                      onChange={(e) => setExpenseNotes(e.target.value)}
                      placeholder="Additional details, invoice / receipt ref..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    />
                  </div>

                  {/* Submit button */}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 py-4 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-sm uppercase tracking-wider shadow-lg shadow-emerald-900/15 active:scale-[0.99] transition"
                    >
                      {editingExpenseId ? 'UPDATE EXPENSE' : 'RECORD EXPENSE'}
                    </button>
                    {editingExpenseId && (
                      <button
                        type="button"
                        onClick={cancelEditExpense}
                        className="px-4 py-4 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition"
                      >
                        CANCEL
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}

            {/* Other sections shown only after expenses have been added */}
            {expenses.length > 0 && (
              <>
                {/* Top Summary Banner for Expenses */}
                <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-400 font-medium block">
                      {expenseFilter === 'today' && "Today's Expenses"}
                      {expenseFilter === 'week' && "This Week's Expenses"}
                      {expenseFilter === 'month' && "This Month's Expenses"}
                      {expenseFilter === 'year' && "This Year's Expenses"}
                      {expenseFilter === 'custom-year' && `${expenseSelectedYear} Expenses`}
                      {expenseFilter === 'all' && 'Total Expenses (All Time)'}
                    </span>
                    <span className="text-lg sm:text-xl font-extrabold text-rose-600 dark:text-rose-400 font-mono mt-0.5 block">
                      {currency} {filteredExpensesTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="text-right border-l border-slate-200 dark:border-slate-700 pl-4 sm:pl-6">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">ENTRIES</span>
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 font-mono">
                        {filteredExpenses.length} recorded
                      </span>
                    </div>
                  </div>
                </div>

                {/* Timeframe Filter Buttons: Today | This Week | This Month | This Year | Year | All Time */}
                <div className="bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {[
                    { id: 'today', label: 'Today' },
                    { id: 'week', label: 'This Week' },
                    { id: 'month', label: 'This Month' },
                    { id: 'year', label: 'This Year' },
                  ].map((f) => {
                    const active = expenseFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        id={`btn-expense-filter-${f.id}`}
                        type="button"
                        onClick={() => setExpenseFilter(f.id as any)}
                        className={`flex-1 min-w-[72px] py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap ${
                          active
                            ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                  <YearFilterButton
                    id="btn-expense-filter-custom-year"
                    variant="inventory"
                    active={expenseFilter === 'custom-year'}
                    selectedYear={expenseSelectedYear}
                    years={availableInventoryYears}
                    onSelectYear={(yr) => handleGlobalYearChange(yr)}
                  />
                  <button
                    id="btn-expense-filter-all"
                    type="button"
                    onClick={() => handleGlobalYearChange('all')}
                    className={`flex-1 min-w-[72px] py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap ${
                      expenseFilter === 'all'
                        ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    All Time
                  </button>
                </div>

                {/* Expenses History List */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-100 px-1">
                    <span className="font-extrabold text-sm">
                      {expenseFilter === 'today' && "Today's Expenses"}
                      {expenseFilter === 'week' && "This Week's Expenses"}
                      {expenseFilter === 'month' && "This Month's Expenses"}
                      {expenseFilter === 'year' && "This Year's Expenses"}
                      {expenseFilter === 'custom-year' && `${expenseSelectedYear} Expenses`}
                      {expenseFilter === 'all' && 'All Expenses'} • {filteredExpenses.length} records
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-xs bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded-lg shadow-2xs">
                        Total: {currency} {filteredExpensesTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleExportReport('expense')}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-2xs flex items-center gap-1 font-semibold transition"
                        title="Export Expenses Report (PDF)"
                      >
                        <Download className="w-3 h-3 text-[#0E6A33] dark:text-emerald-400" />
                        <span>Export</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveReportPhoto('expense')}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-2xs flex items-center gap-1 font-semibold transition"
                        title="Save Expenses Report as Image"
                      >
                        <Download className="w-3 h-3 text-[#0E6A33] dark:text-emerald-400" />
                        <span>Image</span>
                      </button>
                    </div>
                  </div>

                  {filteredExpenses.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 text-center text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                      <p className="text-xs">
                        {expenseFilter === 'all'
                          ? 'No expenses recorded yet. Click "+ Add expense" above to log business expenditures.'
                          : `No expenses found for ${
                              expenseFilter === 'today'
                                ? 'today'
                                : expenseFilter === 'week'
                                ? 'this week'
                                : expenseFilter === 'month'
                                ? 'this month'
                                : expenseFilter === 'custom-year'
                                ? expenseSelectedYear
                                : 'this year'
                            }.`}
                      </p>
                      {expenseFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setExpenseFilter('all')}
                          className="mt-2 text-xs font-bold text-[#0E6A33] dark:text-emerald-400 underline hover:opacity-80 transition"
                        >
                          Show all time expenses
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredExpenses.map((exp, index) => (
                        <React.Fragment key={exp.id}>
                          <div
                            className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 shadow-sm border border-sky-100 dark:border-slate-800 flex items-center justify-between"
                          >
                            <div className="min-w-0 flex-1 pr-2">
                              <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                                <span>{exp.title}</span>
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                <span>{new Date(exp.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                                {exp.notes && (
                                  <span>• <span className="text-slate-500 italic">{exp.notes}</span></span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-extrabold text-sm font-mono text-rose-600 dark:text-rose-400">
                                - {currency} {exp.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                              <button
                                type="button"
                                onClick={() => startEditExpense(exp)}
                                className="p-1.5 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 transition rounded-lg"
                                title="Edit expense"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteExpense(exp.id, exp.title)}
                                className="p-1.5 text-slate-400 hover:text-rose-500 transition rounded-lg"
                                title="Delete expense"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          {(index + 1) % 6 === 0 && (
                            <div key={`inline-admob-exp-${exp.id}`} className="py-1">
                              <AdMobNativeAd
                                context="inventory"
                                variant="in-feed"
                                unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                              />
                            </div>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 5: DEBTS & DEMANDS TAB                                       */}
        {/* ==================================================================== */}
        {currentCategory === 'money' && activeTab === 'debts' && isTabAllowedForActor('debts') && (
          <div className="space-y-3 animate-fadeIn">
            {/* Top of Debts Page: Add new debt Button */}
            <button
              id="btn-add-debt"
              type="button"
              onClick={() => {
                if (showDebtForm || editingDebtId) {
                  cancelEditDebt();
                } else {
                  setShowDebtForm(true);
                }
              }}
              className={`w-full py-3 px-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.99] cursor-pointer ${
                showDebtForm || editingDebtId
                  ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  : 'bg-[#0E6A33] hover:bg-[#0B592B] text-white'
              }`}
            >
              {showDebtForm || editingDebtId ? (
                <>
                  <X className="w-4 h-4" /> {t('close', business?.language)}
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-white" /> {isSchoolMode ? 'Add Student Fee' : t('add_debt', business?.language)}
                </>
              )}
            </button>

            {/* Collapsible Record / Edit Debt Form Card (Shown when Add new debt is clicked) */}
            {(showDebtForm || editingDebtId) && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 shadow-lg border border-sky-100 dark:border-slate-800 animate-fadeIn">
                <div className="flex items-center justify-between mb-3 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 flex items-center justify-center font-bold">
                      <Users className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white">
                        {editingDebtId
                          ? (isSchoolMode ? 'Edit Student Fee' : t('edit', business?.language))
                          : (isSchoolMode ? 'Add Student Fee' : t('add_debt', business?.language))}
                      </h3>
                      <p className="text-[10px] text-slate-400">
                        {isSchoolMode
                          ? 'Record total fee, paid fees & balance for a student'
                          : isServicesMode
                            ? 'Record client name, service, amount & balance owed'
                            : t('record_debt_sub', business?.language)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={cancelEditDebt}
                    className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveDebt} className="space-y-3">
                  <div className={`grid grid-cols-1 ${isSchoolMode ? '' : 'sm:grid-cols-2'} gap-2.5`}>
                    {/* 1. Debtor / Student Name */}
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {isSchoolMode ? 'Student Name' : isServicesMode ? 'Client Name' : t('customer_name', business?.language)} *
                        </label>
                        {isSchoolMode && (
                          <button
                            type="button"
                            onClick={() => setStudentPickerOpen(true)}
                            className="text-[10px] font-bold text-[#0E6A33] dark:text-emerald-400 hover:underline flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800"
                          >
                            <Users className="w-3 h-3" /> Pick Student
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={debtCustomerName}
                          onChange={(e) => setDebtCustomerName(e.target.value)}
                          placeholder={isSchoolMode ? 'e.g. Sarah Nakato' : 'e.g. John Mukasa'}
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                        />
                      </div>
                    </div>

                    {/* 2. Phone Number (Hidden in School mode) */}
                    {!isSchoolMode && (
                      <div>
                        <PhoneInputField
                          id="input-debt-phone"
                          label={
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Phone Number
                            </span>
                          }
                          value={debtPhone}
                          onChange={(val) => setDebtPhone(val)}
                          placeholder="700 123 456"
                          compact
                        />
                      </div>
                    )}
                  </div>

                  {/* 3. Product Taken / Service / Fee Type */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {isSchoolMode ? 'Fee Type / Term' : isServicesMode ? 'Service / Reason for Debt' : 'Product Taken'} *
                      </label>
                      {!isSchoolMode && !isServicesMode && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            id="btn-scan-barcode-debt"
                            type="button"
                            onClick={() => setIsDebtBarcodeScannerOpen(true)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-[10px] font-bold transition active:scale-95 shadow-2xs"
                            title="Scan product barcode with camera"
                          >
                            <Scan className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>{t('scan_item', business?.language) || 'Scan Barcode'}</span>
                          </button>
                          <button
                            id="btn-debt-pick-stock"
                            type="button"
                            onClick={() => {
                              if (products.length === 0) {
                                showToast('No products in stock yet. Please add products in the Stock tab first.');
                              } else {
                                setDebtStockSearchQuery('');
                                setDebtStockPickerOpen(true);
                              }
                            }}
                            className="text-[10px] font-bold text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 flex items-center gap-1 transition py-0.5 px-2 rounded-lg bg-sky-50 dark:bg-slate-800 border border-sky-100 dark:border-slate-700 hover:bg-sky-100"
                          >
                            <Package className="w-3 h-3" />
                            <span>Pick from stock</span>
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="relative">
                      {isSchoolMode || isServicesMode ? (
                        <FileText className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      ) : (
                        <Package className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      )}
                      <input
                        type="text"
                        required
                        value={debtProductTaken}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDebtProductTaken(val);
                          if (selectedProductForDebt && selectedProductForDebt.name !== val) {
                            setSelectedProductForDebt(null);
                            setDebtUnitId('');
                            setShowDebtUnitsSection(false);
                          }
                        }}
                        placeholder={
                          isSchoolMode
                            ? 'e.g. Term 2 Tuition, Uniform, Exam Fees'
                            : isServicesMode
                              ? 'e.g. Laptop repair balance, Consultation fee, Event styling'
                              : 'Type product name, scan barcode or pick from stock'
                        }
                        className={`w-full pl-8 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500 ${
                          isSchoolMode || isServicesMode ? 'pr-2.5' : 'pr-28'
                        }`}
                      />
                      {!isSchoolMode && !isServicesMode && (
                        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setIsDebtBarcodeScannerOpen(true)}
                            className="p-1 rounded-md text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition"
                            title="Scan Barcode"
                          >
                            <Scan className="w-3.5 h-3.5" />
                          </button>
                          {products.length > 0 ? (
                            <select
                              aria-label="Quick pick product from stock"
                              value={selectedProductForDebt?.id || ''}
                              onChange={(e) => {
                                const found = products.find((p) => p.id === e.target.value);
                                if (found) {
                                  handleSelectProductForDebt(found);
                                }
                              }}
                              className="text-[10px] font-bold py-1 px-1.5 rounded-md bg-white dark:bg-slate-700 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-slate-600 cursor-pointer focus:outline-none"
                            >
                              <option value="">Stock ▾</option>
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} (#{p.itemId}) - {currency} {p.sellingPrice}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                showToast('No products in stock yet. Please add products in the Stock tab first.');
                              }}
                              className="text-[10px] font-bold py-0.5 px-1.5 rounded-md bg-slate-200/60 dark:bg-slate-700 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-600"
                            >
                              Stock ▾
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Linked Stock Product Base, Units & Conversion Panel for Debts */}
                    {!isSchoolMode && !isServicesMode && selectedProductForDebt && (() => {
                      const norm = normalizeProductUnits(selectedProductForDebt);
                      const activeConv = activeDebtUnit?.conversionToBase && activeDebtUnit.conversionToBase > 0 ? activeDebtUnit.conversionToBase : 1;
                      const activeUnitName = activeDebtUnit?.unitName || norm.baseUnit;
                      const unitPrice = getUnitSellingPrice(selectedProductForDebt, activeDebtUnit);
                      const baseEquivQty = toBaseUnits(debtQuantity, activeConv);
                      const calculatedAmt = roundCurrency(unitPrice * (debtQuantity || 1));

                      return (
                        <div className="mt-2 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2.5 animate-fadeIn">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="text-[11px] font-extrabold text-emerald-900 dark:text-emerald-200 truncate">
                                #{selectedProductForDebt.itemId} · Base: {norm.baseUnit}
                                {norm.purchaseUnit.toLowerCase() !== norm.baseUnit.toLowerCase() || norm.purchaseConversion > 1
                                  ? ` • Buy: ${norm.purchaseUnit} (${formatQtyNumber(norm.purchaseConversion)} ${norm.baseUnit})`
                                  : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setShowDebtUnitsSection((v) => !v)}
                                className="text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                              >
                                {showDebtUnitsSection ? 'Hide' : 'Units'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedProductForDebt(null);
                                  setDebtUnitId('');
                                  setShowDebtUnitsSection(false);
                                }}
                                className="text-[10px] font-bold text-rose-500 hover:underline"
                              >
                                Clear
                              </button>
                            </div>
                          </div>

                          {showDebtUnitsSection && (
                            <div className="space-y-2">
                              {debtSellableUnits.length > 0 && (
                                <div className="space-y-1">
                                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                                    Units & Conversion ({formatInventoryStockLabel(selectedProductForDebt, stockDisplayMode)})
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {debtSellableUnits.map((u) => {
                                      const isSelected = activeDebtUnit?.id === u.id;
                                      const uPrice = getUnitSellingPrice(selectedProductForDebt, u);
                                      return (
                                        <button
                                          key={u.id}
                                          type="button"
                                          onClick={() => handleDebtUnitChange(u.id)}
                                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition flex items-center gap-1 ${
                                            isSelected
                                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                                          }`}
                                        >
                                          <span>{u.unitName}</span>
                                          {u.conversionToBase > 1 && (
                                            <span className={`text-[9.5px] ${isSelected ? 'text-emerald-100' : 'text-slate-400'}`}>
                                              (={formatQtyNumber(u.conversionToBase)} {norm.baseUnit})
                                            </span>
                                          )}
                                          <span className={`font-mono text-[10px] ${isSelected ? 'text-white' : 'text-sky-600 dark:text-sky-400'}`}>
                                            • {currency} {uPrice.toLocaleString()}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center pt-0.5">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleDebtQuantityChange(Math.max(0.01, roundStockQty(debtQuantity - 1)))}
                                    disabled={debtQuantity <= 0.01}
                                    className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold disabled:opacity-40"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <div className="flex-1 relative">
                                    <input
                                      id="input-debt-quantity"
                                      type="number"
                                      step="any"
                                      min="0.01"
                                      value={debtQuantity}
                                      onChange={(e) => handleDebtQuantityChange(parseFloat(e.target.value))}
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-slate-900 dark:text-white pr-14 text-center"
                                    />
                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none truncate max-w-[48px]">
                                      {activeUnitName}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleDebtQuantityChange(roundStockQty(debtQuantity + 1))}
                                    className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
                                  <span>
                                    {formatQtyNumber(debtQuantity)} {activeUnitName}
                                    {activeConv > 1 ? ` = ${formatQtyNumber(baseEquivQty)} ${norm.baseUnit}` : ''}
                                  </span>
                                  <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-300">
                                    {currency} {calculatedAmt.toLocaleString()}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Category (Optional - Hidden in School and Services modes) */}
                  {!isSchoolMode && !isServicesMode && (
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Category
                        </label>
                        {debtCategoryId && (
                          <button
                            type="button"
                            onClick={() => setDebtCategoryId('')}
                            className="text-[10px] text-rose-500 hover:underline"
                          >
                            Clear Category
                          </button>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <select
                          id="select-debt-category"
                          aria-label="Debt Category"
                          value={debtCategoryId}
                          onChange={(e) => setDebtCategoryId(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-xs focus:ring-1.5 focus:ring-sky-500 focus:outline-none"
                        >
                          <option value="">No Category / General</option>
                          {productCategories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                        <button
                          id="btn-new-debt-category"
                          type="button"
                          onClick={() => setShowDebtCategoryInput(!showDebtCategoryInput)}
                          className="px-2.5 py-1.5 bg-sky-50 dark:bg-slate-800 border border-sky-100 dark:border-slate-700 text-sky-600 dark:text-sky-400 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1 transition active:scale-95 shrink-0"
                          title="Create new category"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span className="text-[11px]">New</span>
                        </button>
                      </div>

                      {/* Inline Quick Category Creation for Debt Form */}
                      {showDebtCategoryInput && (
                        <div className="mt-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 animate-fadeIn">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Create New Category
                          </span>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={debtQuickCategoryName}
                              onChange={(e) => setDebtQuickCategoryName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCreateDebtQuickCategory();
                                }
                              }}
                              placeholder="e.g. Groceries, Shoes, Electronics..."
                              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                            />
                            <button
                              type="button"
                              onClick={handleCreateDebtQuickCategory}
                              className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-lg transition shadow-xs"
                            >
                              Add
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {/* 4. Total Amount / School Tuition Fee */}
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                        {isSchoolMode
                          ? `School Fee (${currency})${debtAdditionalFees.some((f) => (parseFloat(f.amount) || 0) > 0) ? '' : ' *'}`
                          : `Amount (${currency}) *`}
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required={!(isSchoolMode && debtAdditionalFees.some((f) => (parseFloat(f.amount) || 0) > 0))}
                        value={debtAmount}
                        onChange={(e) => setDebtAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-bold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                      />
                    </div>

                    {/* Paid Amount (Paid Fees) */}
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                        {isSchoolMode ? `Paid Fees (${currency})` : `Amount Paid (${currency})`}
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={debtPaidAmount}
                        onChange={(e) => setDebtPaidAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-bold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Additional Fees Section (School Mode only) */}
                  {isSchoolMode && (
                    <div className="space-y-2 pt-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Other Fees (Registration, Admission, Uniform, etc.)
                        </span>
                        <button
                          id="btn-debt-add-additional-fee"
                          type="button"
                          onClick={() =>
                            setDebtAdditionalFees((prev) => [
                              ...prev,
                              {
                                id: `dfee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                label: '',
                                amount: '',
                              },
                            ])
                          }
                          className="px-2.5 py-1 rounded-xl bg-[#EAF6EC] dark:bg-emerald-950/70 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/70 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-1 transition active:scale-95 cursor-pointer shrink-0"
                        >
                          <Plus className="w-3 h-3 stroke-[2.5]" />
                          <span>Additional Fee</span>
                        </button>
                      </div>

                      {debtAdditionalFees.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                          <div className="flex flex-wrap items-center gap-1">
                            {['Registration', 'Admission', 'Uniform Fee', 'Exam Fee', 'Development'].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  setDebtAdditionalFees((prev) => {
                                    const emptyIdx = prev.findIndex((item) => !item.label.trim());
                                    if (emptyIdx !== -1) {
                                      return prev.map((item, idx) =>
                                        idx === emptyIdx ? { ...item, label: preset } : item
                                      );
                                    }
                                    return [
                                      ...prev,
                                      {
                                        id: `dfee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                        label: preset,
                                        amount: '',
                                      },
                                    ];
                                  })
                                }
                                className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-[#0E6A33] dark:hover:text-emerald-300 transition cursor-pointer"
                              >
                                + {preset}
                              </button>
                            ))}
                          </div>

                          <div className="space-y-1.5">
                            {debtAdditionalFees.map((extra, idx) => (
                              <div key={extra.id} className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={extra.label}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDebtAdditionalFees((prev) =>
                                      prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                                    );
                                  }}
                                  placeholder="e.g. Registration, Uniform"
                                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-emerald-500"
                                />
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={extra.amount}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDebtAdditionalFees((prev) =>
                                      prev.map((item, i) => (i === idx ? { ...item, amount: val } : item))
                                    );
                                  }}
                                  placeholder={`0 (${currency})`}
                                  className="w-24 sm:w-28 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono font-bold focus:outline-none focus:ring-1.5 focus:ring-emerald-500"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDebtAdditionalFees((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition shrink-0"
                                  title="Remove additional fee"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(() => {
                    const baseAmt = Math.max(0, parseFloat(debtAmount) || 0);
                    const extrasAmt = isSchoolMode
                      ? debtAdditionalFees.reduce((sum, f) => sum + Math.max(0, parseFloat(f.amount) || 0), 0)
                      : 0;
                    const combinedTotal = baseAmt + extrasAmt;
                    if (combinedTotal <= 0) return null;
                    const paidVal = Math.max(0, parseFloat(debtPaidAmount) || 0);
                    const bal = Math.max(0, combinedTotal - paidVal);
                    return (
                      <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-1 text-[11px]">
                        {isSchoolMode && extrasAmt > 0 && (
                          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                            <span>School Fee + Additional Fees:</span>
                            <span className="font-mono font-semibold">
                              {currency} {baseAmt.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} + {currency} {extrasAmt.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        )}
                        {isSchoolMode && extrasAmt > 0 && (
                          <div className="flex items-center justify-between font-extrabold text-slate-800 dark:text-slate-100">
                            <span>Total Fee:</span>
                            <span className="font-mono text-[#0E6A33] dark:text-emerald-400">
                              {currency} {combinedTotal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-500 dark:text-slate-400">
                            {isSchoolMode ? 'Fee Balance:' : 'Remaining Balance:'}
                          </span>
                          <span className="font-mono font-extrabold text-amber-600 dark:text-amber-400">
                            {currency} {bal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {/* 5. Date Taken */}
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                        {isSchoolMode ? 'Fee Date' : isServicesMode ? 'Debt Date' : 'Date Taken'}
                      </label>
                      <input
                        type="date"
                        value={debtDate}
                        onChange={(e) => setDebtDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                      />
                    </div>

                    {/* 6. Due Date */}
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                        Due Date (Optional)
                      </label>
                      <input
                        type="date"
                        value={debtDueDate}
                        onChange={(e) => setDebtDueDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Quantity, Size, and Color inputs for Debts (Non-School, Non-Services mode only) */}
                  {!isSchoolMode && !isServicesMode && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                          Quantity Taken
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={debtQuantity || ''}
                          onChange={(e) => setDebtQuantity(parseInt(e.target.value, 10) || 1)}
                          placeholder="e.g. 1"
                          className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                          Size (Optional)
                        </label>
                        <input
                          type="text"
                          value={debtSize}
                          onChange={(e) => setDebtSize(e.target.value)}
                          placeholder="e.g. XL, 42, Medium"
                          className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                          Color (Optional)
                        </label>
                        <input
                          type="text"
                          value={debtColor}
                          onChange={(e) => setDebtColor(e.target.value)}
                          placeholder="e.g. Red, Blue, Black"
                          className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* 7. Description / Notes */}
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                      Notes / Agreement
                    </label>
                    <input
                      type="text"
                      value={debtDescription}
                      onChange={(e) => setDebtDescription(e.target.value)}
                      placeholder="e.g. Promised to pay by 15th via Mobile Money"
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-1.5 focus:ring-sky-500"
                    />
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-xs uppercase tracking-wider shadow-md active:scale-[0.99] transition"
                  >
                    {editingDebtId
                      ? (isSchoolMode ? 'UPDATE FEE RECORD' : 'UPDATE DEBT RECORD')
                      : (isSchoolMode ? 'SAVE FEE RECORD' : isServicesMode ? 'SAVE DEBT' : 'SAVE DEBT / DEMAND')}
                  </button>
                </form>
              </div>
            )}

            {/* Other sections shown when fees/debts or student tuition records exist */}
            {(debts.length > 0 || (isSchoolMode && schoolStudentFeeRecords.length > 0)) && (
              <>
                {/* 1. Dynamic Header with Specific Date, Export, Image Buttons (on top of days filter) */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-100 px-1">
                  <span className="font-extrabold text-sm">
                    {debtTimeFilter === 'today' && (isSchoolMode ? "Today's Fees" : "Today's Debts")}
                    {debtTimeFilter === 'week' && (isSchoolMode ? "This Week's Fees" : "This Week's Debts")}
                    {debtTimeFilter === 'month' && (isSchoolMode ? "This Month's Fees" : "This Month's Debts")}
                    {debtTimeFilter === 'year' && (isSchoolMode ? "This Year's Fees" : "This Year's Debts")}
                    {debtTimeFilter === 'custom-year' && `${debtSelectedYear} ${isSchoolMode ? 'Fees' : 'Debts'}`}
                    {debtTimeFilter === 'custom' && `${isSchoolMode ? 'Fees' : 'Debts'} for ${new Date(debtCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`}
                    {debtTimeFilter === 'all' && (isSchoolMode ? 'Fee Records' : 'All Debts')} • {totalFeeRecordsCount} records
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="relative">
                      <input
                        type="date"
                        value={debtCustomFilterDate}
                        onChange={(e) => {
                          setDebtCustomFilterDate(e.target.value);
                          setDebtTimeFilter('custom');
                        }}
                        className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
                        title="Filter by specific date"
                      />
                      <button
                        type="button"
                        className={`px-2.5 py-1 rounded-lg flex items-center gap-1 font-semibold transition border ${
                          debtTimeFilter === 'custom'
                            ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                            : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200/90 dark:border-slate-700 shadow-2xs'
                        }`}
                      >
                        <Calendar className="w-3 h-3" />
                        <span>{debtTimeFilter === 'custom' ? new Date(debtCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Date'}</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleExportReport('debts')}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-2xs flex items-center gap-1 font-semibold transition"
                      title="Export Report (PDF)"
                    >
                      <Download className="w-3 h-3 text-[#0E6A33] dark:text-emerald-400" />
                      <span>Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveReportPhoto('debts')}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-2xs flex items-center gap-1 font-semibold transition"
                      title="Save Report as Image"
                    >
                      <Download className="w-3 h-3 text-[#0E6A33] dark:text-emerald-400" />
                      <span>Image</span>
                    </button>
                  </div>
                </div>

                {/* 2. Days Filter (Today | This Week | This Month | This Year | Year | All Time) */}
                <div className="bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {[
                    { id: 'today', label: 'Today' },
                    { id: 'week', label: 'This Week' },
                    { id: 'month', label: 'This Month' },
                    { id: 'year', label: 'This Year' },
                  ].map((f) => {
                    const active = debtTimeFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        id={`btn-debt-filter-${f.id}`}
                        type="button"
                        onClick={() => setDebtTimeFilter(f.id as any)}
                        className={`flex-1 min-w-[72px] py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap ${
                          active
                            ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                  <YearFilterButton
                    id="btn-debt-filter-custom-year"
                    variant="inventory"
                    active={debtTimeFilter === 'custom-year'}
                    selectedYear={debtSelectedYear}
                    years={availableInventoryYears}
                    onSelectYear={(yr) => handleGlobalYearChange(yr)}
                  />
                  <button
                    id="btn-debt-filter-all"
                    type="button"
                    onClick={() => handleGlobalYearChange('all')}
                    className={`flex-1 min-w-[72px] py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap ${
                      debtTimeFilter === 'all'
                        ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    All Time
                  </button>
                </div>

                {/* 3. Dashboard Summary Cards */}
                {isSchoolMode ? (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 shadow-sm border border-slate-200/80 dark:border-slate-800 grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-800">
                    <div className="text-center px-1.5">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                        Total Fees
                      </span>
                      <span className="text-xs sm:text-sm font-extrabold font-mono text-slate-900 dark:text-white">
                        {currency} {schoolFeeTotals.totalFees.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="text-center px-1.5">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                        Paid Fees
                      </span>
                      <span className="text-xs sm:text-sm font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                        {currency} {schoolFeeTotals.paidFees.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="text-center px-1.5">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                        Balance
                      </span>
                      <span className="text-xs sm:text-sm font-extrabold font-mono text-rose-600 dark:text-rose-400">
                        {currency} {schoolFeeTotals.balanceFees.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 shadow-sm border border-slate-200/80 dark:border-slate-800 flex items-center justify-around gap-2">
                    <div className="text-center flex-1">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                        Total Demanded
                      </span>
                      <span className="text-xs sm:text-sm font-extrabold font-mono text-rose-600 dark:text-rose-400">
                        {currency} {totalOutstandingDebts.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
                    <div className="text-center flex-1">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                        Total Paid
                      </span>
                      <span className="text-xs sm:text-sm font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                        {currency} {totalRecoveredDebts.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                )}

                {/* 4. Filter Pills (All | Balance Due | Paid Full) */}
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
                  <button
                    type="button"
                    onClick={() => setDebtStatusFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      debtStatusFilter === 'all'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    All ({totalFeeRecordsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDebtStatusFilter('unpaid')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      debtStatusFilter === 'unpaid'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {isSchoolMode ? `Balance Due (${unpaidFeeRecordsCount})` : `Demanding (${unpaidFeeRecordsCount})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDebtStatusFilter('paid')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      debtStatusFilter === 'paid'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {isSchoolMode ? `Paid Full (${paidFeeRecordsCount})` : `Settled (${paidFeeRecordsCount})`}
                  </button>
                </div>

                {/* Search Bar on top of students fee ledger */}
                <div className="relative pt-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 mt-0.5" />
                  <input
                    type="text"
                    value={debtSearchQuery}
                    onChange={(e) => setDebtSearchQuery(e.target.value)}
                    placeholder={isSchoolMode ? 'Search student, fee...' : 'Search debtor name, phone, product...'}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-1.5 focus:ring-sky-500 shadow-2xs"
                  />
                  {debtSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setDebtSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs mt-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* 5. Students Fee Ledger */}
                {isSchoolMode && filteredSchoolStudents.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between px-1">
                      <span className="font-extrabold text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                        Students Fee Ledger ({filteredSchoolStudents.length})
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        Synced from Students
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {filteredSchoolStudents.map((stu) => {
                        const feeTotal = Number(stu.amount) || 0;
                        const feePaid = Number(stu.amountPaid) || 0;
                        const feeBal = Math.max(0, feeTotal - feePaid);
                        const isFeeSettled = feeTotal > 0 && feeBal <= 0;
                        return (
                          <div
                            key={stu.id}
                            className={`bg-white dark:bg-slate-900 rounded-xl px-3 py-2.5 shadow-xs border ${
                              isFeeSettled
                                ? 'border-emerald-200 dark:border-emerald-950/60 bg-emerald-50/20'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                                    {stu.title}
                                  </span>
                                  {stu.subtitle && (
                                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                      · {stu.subtitle}
                                    </span>
                                  )}
                                  <span
                                    className={`text-[9px] font-black px-1.5 py-0.2 rounded shrink-0 ${
                                      isFeeSettled
                                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                        : feePaid > 0
                                        ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                                        : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                                    }`}
                                  >
                                    {isFeeSettled ? 'PAID FULL' : feePaid > 0 ? 'PARTIAL' : 'BALANCE DUE'}
                                  </span>
                                </div>
                              </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {feeBal > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayingStudentFeeRecord(stu);
                                    setStudentFeePayInput(String(feeBal));
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                                >
                                  + Pay
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const existingExtras = (stu.additionalFees || []).map((f) => ({
                                    id: f.id,
                                    label: f.label,
                                    amount: String(f.amount || ''),
                                  }));
                                  const extrasSum = (stu.additionalFees || []).reduce(
                                    (sum, f) => sum + (Number(f.amount) || 0),
                                    0
                                  );
                                  const baseTuition = Math.max(0, (Number(stu.amount) || 0) - extrasSum);
                                  setEditingStudentFeeRecord(stu);
                                  setEditStudentFeeName(stu.title);
                                  setEditStudentFeeClass(stu.subtitle || '');
                                  setEditStudentFeeTotal(String(baseTuition));
                                  setEditStudentFeePaid(String(stu.amountPaid || ''));
                                  setEditStudentAdditionalFees(existingExtras);
                                }}
                                className="p-1.5 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                title="Edit student fee record"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2 mt-2 bg-slate-50 dark:bg-slate-800/40 rounded-lg p-2 border border-slate-100 dark:border-slate-800">
                              <div className="flex flex-col">
                                <span className="text-[9px] font-bold text-slate-400 uppercase">Total Fee</span>
                                <span className="text-[11px] sm:text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                                  {currency} {feeTotal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                              <div className="flex flex-col">
                                <span className="text-[9px] font-bold text-slate-400 uppercase">Paid Fees</span>
                                <span className="text-[11px] sm:text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  {currency} {feePaid.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                              <div className="flex flex-col">
                                <span className="text-[9px] font-bold text-slate-400 uppercase">Balance</span>
                                <span className={`text-[11px] sm:text-xs font-mono font-bold ${isFeeSettled ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                  {currency} {feeBal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                            </div>
                            {stu.additionalFees && stu.additionalFees.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1 mt-1.5">
                                {stu.additionalFees.map((extra) => (
                                  <span
                                    key={extra.id}
                                    className="px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 text-[9px] font-bold text-[#0E6A33] dark:text-emerald-300"
                                  >
                                    +{extra.label}: {currency} {extra.amount.toLocaleString()}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 7. Fee Records list container */}
                <div className="space-y-2 pt-1">

              {/* High-Density Compact Debt / Fee Cards */}
              {filteredDebts.length === 0 && (!isSchoolMode || filteredSchoolStudents.length === 0) ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 text-center text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                  <p className="text-xs font-medium">
                    {debtTimeFilter === 'all'
                      ? debtSearchQuery
                        ? (isSchoolMode ? 'No student fee records match your search.' : 'No debt records match your search.')
                        : debtStatusFilter === 'unpaid'
                        ? (isSchoolMode ? 'No pending fee balances! All students are cleared.' : 'No outstanding debts! All records are cleared.')
                        : debtStatusFilter === 'paid'
                        ? (isSchoolMode ? 'No fully paid fee records found.' : 'No settled debt records found.')
                        : (isSchoolMode ? 'No fee records added yet. Click "+ Add Student Fee" above to record fees, paid amounts & balances.' : 'No debt records logged yet. Click "+ Add new debt" above to add people owing money.')
                      : debtTimeFilter === 'custom'
                      ? `No ${isSchoolMode ? 'fee' : 'debt'} records found for ${new Date(debtCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}.`
                      : `No ${isSchoolMode ? 'fee' : 'debt'} records found for ${
                          debtTimeFilter === 'today'
                            ? 'today'
                            : debtTimeFilter === 'week'
                            ? 'this week'
                            : debtTimeFilter === 'month'
                            ? 'this month'
                            : debtTimeFilter === 'custom-year'
                            ? debtSelectedYear
                            : 'this year'
                        }.`}
                  </p>
                  {debtTimeFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setDebtTimeFilter('all')}
                      className="mt-2 text-xs font-bold text-[#0E6A33] dark:text-emerald-400 underline hover:opacity-80 transition"
                    >
                      View all time records
                    </button>
                  )}
                </div>
              ) : filteredDebts.length > 0 ? (
                <div className="space-y-1.5">
                  {filteredDebts.map((debt, index) => {
                    const isPaid = debt.status === 'paid';
                    const isOverdue =
                      !isPaid &&
                      debt.dueDate &&
                      new Date(debt.dueDate) < new Date(new Date().toISOString().split('T')[0]);

                    return (
                      <React.Fragment key={debt.id}>
                        <div
                          className={`bg-white dark:bg-slate-900 rounded-xl px-3 py-2 sm:py-2.5 shadow-xs border transition hover:shadow-sm ${
                          isPaid
                            ? 'border-emerald-200 dark:border-emerald-950/60 bg-emerald-50/20'
                            : isOverdue
                            ? 'border-rose-300 dark:border-rose-900/60 bg-rose-50/20'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {/* Line 1: Debtor / Student Name + Status Badge */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <span className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                              {debt.customerName}
                            </span>

                            {isPaid ? (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.2 rounded shrink-0">
                                <Check className="w-2.5 h-2.5" /> PAID
                              </span>
                            ) : debt.status === 'partial' || (debt.paidAmount && debt.paidAmount > 0) ? (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-black bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-1.5 py-0.2 rounded shrink-0">
                                <PieChart className="w-2.5 h-2.5" /> PARTIAL
                              </span>
                            ) : isOverdue ? (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-black bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 px-1.5 py-0.2 rounded shrink-0">
                                <AlertTriangle className="w-2.5 h-2.5" /> OVERDUE
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-black bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 px-1.5 py-0.2 rounded shrink-0">
                                <Clock className="w-2.5 h-2.5" /> {isSchoolMode ? 'BALANCE DUE' : 'DEMANDING'}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Amounts Grid */}
                        {isSchoolMode ? (
                          <div className="grid grid-cols-3 gap-2 mt-2 bg-slate-50 dark:bg-slate-800/40 rounded-lg p-2 border border-slate-100 dark:border-slate-800">
                            <div className="flex flex-col">
                              <span className="text-[9px] font-bold text-slate-400 uppercase">Total Fee</span>
                              <span className="text-[11px] sm:text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                                {currency} {debt.amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div className="flex flex-col">
                              <span className="text-[9px] font-bold text-slate-400 uppercase">Paid Fees</span>
                              <span className="text-[11px] sm:text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                {currency} {(isPaid ? debt.amount : (debt.paidAmount || 0)).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div className="flex flex-col">
                              <span className="text-[9px] font-bold text-slate-400 uppercase">Balance</span>
                              <span className={`text-[11px] sm:text-xs font-mono font-bold ${isPaid ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                {currency} {(isPaid ? 0 : Math.max(0, debt.amount - (debt.paidAmount || 0))).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className={`grid gap-2 mt-2 bg-slate-50 dark:bg-slate-800/40 rounded-lg p-2 border border-slate-100 dark:border-slate-800 ${
                            (!isPaid && (debt.paidAmount || 0) > 0) ? 'grid-cols-3' : isPaid ? 'grid-cols-2' : 'grid-cols-1'
                          }`}>
                            <div className="flex flex-col">
                              <span className="text-[9px] font-bold text-slate-400 uppercase">
                                {(!isPaid && (debt.paidAmount || 0) === 0) ? 'Demanding' : 'Total Demanded'}
                              </span>
                              <span className={`text-[11px] sm:text-xs font-mono font-bold ${(!isPaid && (debt.paidAmount || 0) === 0) ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300'}`}>
                                {currency} {debt.amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                            
                            {(!isPaid && (debt.paidAmount || 0) > 0) && (
                              <div className="flex flex-col">
                                <span className="text-[9px] font-bold text-slate-400 uppercase">Already Paid</span>
                                <span className="text-[11px] sm:text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  {currency} {(debt.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                            )}

                            {(isPaid || (!isPaid && (debt.paidAmount || 0) > 0)) && (
                              <div className="flex flex-col">
                                <span className="text-[9px] font-bold text-slate-400 uppercase">
                                  {isPaid ? 'Fully Paid' : 'Debt Balance'}
                                </span>
                                <span className={`text-[11px] sm:text-xs font-mono font-bold ${isPaid ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                  {currency} {isPaid ? debt.amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : Math.max(0, debt.amount - (debt.paidAmount || 0)).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedDebts(prev => ({...prev, [debt.id]: !prev[debt.id]}))}
                          className="w-full mt-2 py-1 flex items-center justify-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition bg-slate-50/50 hover:bg-slate-100 dark:bg-slate-800/20 dark:hover:bg-slate-800/50 rounded-md border border-slate-100 dark:border-slate-800/50"
                        >
                          {expandedDebts[debt.id] ? (
                            <>See Less <ChevronUp className="w-3 h-3" /></>
                          ) : (
                            <>See More <ChevronDown className="w-3 h-3" /></>
                          )}
                        </button>

                        {expandedDebts[debt.id] && (
                          <div className="animate-fadeIn">
                            {/* Line 2: Product Taken • Phone • Date/Due • Note preview & Action buttons */}
                            <div className="flex items-center justify-between gap-2 mt-2 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                              <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 truncate max-w-[140px] sm:max-w-[200px]">
                                  {isServicesMode || isSchoolMode ? (
                                    <FileText className="w-3 h-3 text-sky-600 shrink-0" />
                                  ) : (
                                    <Package className="w-3 h-3 text-sky-600 shrink-0" />
                                  )}
                                  <span className="truncate">{debt.productTaken}</span>
                                </span>
                                {debt.sourceFacilityName && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/60 text-teal-700 dark:text-teal-300 font-bold text-[9px] shrink-0">
                                    Facility: {debt.sourceFacilityName}
                                  </span>
                                )}
                                {debt.additionalFees && debt.additionalFees.length > 0 && debt.additionalFees.map((extra) => (
                                  <span
                                    key={extra.id}
                                    className="px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 text-[#0E6A33] dark:text-emerald-300 font-bold text-[9px] shrink-0"
                                  >
                                    +{extra.label}: {currency} {extra.amount.toLocaleString()}
                                  </span>
                                ))}
                                {debt.quantity && (debt.quantity > 1 || debt.unitName) && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 font-extrabold text-[9px] shrink-0">
                                    Qty: {formatQtyNumber(debt.quantity)}{debt.unitName ? ` ${debt.unitName}` : ''}
                                  </span>
                                )}
                                {debt.size && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-extrabold text-[9px] shrink-0">
                                    Size: {debt.size}
                                  </span>
                                )}
                                {debt.color && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 font-extrabold text-[9px] shrink-0">
                                    Color: {debt.color}
                                  </span>
                                )}

                                {debt.categoryId && (() => {
                                  const cat = productCategories.find((c) => c.id === debt.categoryId);
                                  return cat ? (
                                    <span
                                      className="px-1.5 py-0.5 rounded-md text-[9px] font-bold shrink-0"
                                      style={{
                                        backgroundColor: `${cat.color || '#0284c7'}18`,
                                        color: cat.color || '#0284c7',
                                      }}
                                    >
                                      {cat.name}
                                    </span>
                                  ) : null;
                                })()}

                                {debt.phone && (
                                  <a
                                    href={`tel:${debt.phone}`}
                                    className="flex items-center gap-0.5 text-sky-600 dark:text-sky-400 hover:underline shrink-0 font-medium"
                                  >
                                    <Phone className="w-2.5 h-2.5" />
                                    <span>{debt.phone}</span>
                                  </a>
                                )}

                                <span className="text-[10px] text-slate-400 shrink-0">
                                  {debt.dueDate ? (
                                    <span className={isOverdue ? 'text-rose-600 font-bold' : ''}>
                                      Due {new Date(debt.dueDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                                    </span>
                                  ) : (
                                    <span>{new Date(debt.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                                  )}
                                </span>
                              </div>

                              {/* Compact Action Buttons */}
                              <div className="flex items-center gap-1 shrink-0 ml-auto pt-0.5 sm:pt-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleDebtStatus(debt)}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 transition ${
                                    isPaid
                                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                      : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                  }`}
                                  title={isPaid ? 'Mark as Unpaid' : 'Mark as Settled / Paid'}
                                >
                                  <Check className="w-2.5 h-2.5" />
                                  {isPaid ? 'Unpay' : 'Settle'}
                                </button>

                                {debt.status === 'partial' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      showConfirm(
                                        'Reset Partial Payments',
                                        'Are you sure you want to clear all partial payments and mark as unpaid?',
                                        () => {
                                          StorageService.updateInventoryDebt(debt.id, {
                                            status: 'unpaid',
                                            paidAmount: 0,
                                            payments: []
                                          });
                                          refreshData();
                                          showToast('Partial payments reset.');
                                        }
                                      );
                                    }}
                                    className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800 transition"
                                    title="Reset all payments"
                                  >
                                    Reset
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleSendDebtReminderWhatsApp(debt)}
                                  className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-0.5 transition"
                                  title="Send WhatsApp Reminder"
                                >
                                  <MessageCircle className="w-3 h-3 text-emerald-600" />
                                  <span className="hidden xs:inline">WhatsApp</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => startEditDebt(debt)}
                                  className="p-1 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                  title="Edit record"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteDebt(debt.id, debt.customerName)}
                                  className="p-1 text-slate-400 hover:text-rose-500 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                                  title="Delete record"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Always-visible Notes / Description box */}
                            {Boolean(debt.description?.trim()) && (
                              <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-start gap-1.5 text-xs text-slate-700 dark:text-slate-200 bg-amber-50/80 dark:bg-amber-950/30 px-2.5 py-1.5 rounded-lg border border-amber-200/60 dark:border-amber-900/40 w-full">
                                <span className="font-extrabold text-amber-700 dark:text-amber-400 text-[10px] uppercase tracking-wider shrink-0 mt-[1px]">
                                  Note:
                                </span>
                                <span className="italic leading-snug break-words flex-1 text-[11px]">
                                  "{debt.description}"
                                </span>
                              </div>
                            )}

                            {/* Payment History */}
                            {debt.payments && debt.payments.length > 0 && (
                              <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1">
                                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                                  <CheckCircle2 className="w-2.5 h-2.5" /> Payment History ({debt.payments.length})
                                </div>
                                <div className="space-y-0.5">
                                  {debt.payments.map((payment, idx) => (
                                    <div key={idx} className="flex items-center justify-between text-[10px] bg-slate-50 dark:bg-slate-800/40 px-2 py-1 rounded">
                                      <span className="text-slate-500 dark:text-slate-400">
                                        {new Date(payment.date).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}
                                      </span>
                                      <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                                        + {currency} {payment.amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      {(index + 1) % 6 === 0 && (
                        <div key={`inline-admob-debt-${debt.id}`} className="py-1">
                          <AdMobNativeAd
                            context="inventory"
                            variant="in-feed"
                            unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                          />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
                </div>
              ) : null}
            </div>
              </>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 7: SHOPPING LIST TAB                                         */}
        {/* ==================================================================== */}
        {currentCategory === 'products' && activeTab === 'shoppingList' && isTabAllowedForActor('shoppingList') && (
          <div id="shopping-list-main-card" className="space-y-3 animate-fadeIn bg-white dark:bg-slate-900 p-2 rounded-2xl">
            {/* Header Title */}
            <div className="flex items-center justify-between bg-white dark:bg-slate-900 rounded-xl px-4 py-3 shadow-xs border border-sky-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-wider">
                    {t('shopping_list', business?.language)}
                  </h3>
                  <p className="text-[10px] font-medium text-slate-400">
                    {t('plan_track_items_sub', business?.language)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveShoppingListPhoto}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs flex items-center gap-1 transition border border-emerald-100 dark:border-emerald-800 shadow-2xs"
                  title="Save Shopping List as Image"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('save_photo', business?.language)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportReport('shoppingList')}
                  className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 font-extrabold text-xs flex items-center gap-1.5 transition border border-sky-100 dark:border-sky-800 shadow-2xs"
                  title="Export Shopping List (PDF)"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>{t('export_pdf', business?.language)}</span>
                </button>
              </div>
            </div>

            <YearFilterBar
              id="shopping-year-filter"
              selectedYear={shoppingYearFilter}
              years={availableInventoryYears}
              onChange={handleGlobalYearChange}
            />

            {/* If no items have been added yet, show only the Add Shopping Item button */}
            {shoppingList.length === 0 && (
              <button
                id="btn-add-shopping-item-empty"
                type="button"
                onClick={() => {
                  setShowCategoryForm(false);
                  if (showShoppingForm) {
                    cancelEditShoppingItem();
                  } else {
                    setShowShoppingForm(true);
                  }
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-sm shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {showShoppingForm ? (
                  <>
                    <X className="w-4 h-4" /> {t('close', business?.language)}
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" /> {t('add_shopping_item', business?.language)}
                  </>
                )}
              </button>
            )}

            {shoppingList.length > 0 && yearFilteredShoppingList.length === 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 text-center border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-2.5">
                <p className="text-sm font-extrabold text-slate-800 dark:text-white">
                  No shopping items in {shoppingYearFilter}
                </p>
                <p className="text-xs text-slate-400">
                  Switch back to All Years or add an item for this year.
                </p>
                <button
                  type="button"
                  onClick={() => setShoppingYearFilter('all')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-sm transition"
                >
                  Show All Years
                </button>
              </div>
            )}

            {/* Other sections shown only after shopping list items have been added */}
            {yearFilteredShoppingList.length > 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-sky-100 dark:border-slate-800">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="border-r border-slate-100 dark:border-slate-800 pr-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                      {t('total_budget', business?.language)}
                    </span>
                    <span className="text-sm font-extrabold font-mono text-sky-600 dark:text-sky-400 block mt-0.5">
                      {currency} {shoppingBudgetSummary.totalEstimated.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="border-r border-slate-100 dark:border-slate-800 px-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                      {t('completed', business?.language)}
                    </span>
                    <span className="text-sm font-extrabold font-mono text-emerald-600 dark:text-emerald-400 block mt-0.5">
                      {currency} {shoppingBudgetSummary.checkedEstimated.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="pl-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                      {t('to_buy', business?.language)}
                    </span>
                    <span className="text-sm font-extrabold font-mono text-amber-500 block mt-0.5">
                      {yearFilteredShoppingList.filter((item) => !item.checked).length} items
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                {yearFilteredShoppingList.length > 0 && (
                  <div className="mt-3">
                    <div className="flex justify-between items-center text-[10px] text-slate-400 font-semibold mb-1">
                      <span>{t('shopping_progress', business?.language)}</span>
                      <span>
                        {Math.round(
                          (yearFilteredShoppingList.filter((i) => i.checked).length / yearFilteredShoppingList.length) * 100
                        )}
                        % {t('completed', business?.language)}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-500 h-1.5 rounded-full transition-all duration-300"
                        style={{
                          width: `${
                            (yearFilteredShoppingList.filter((i) => i.checked).length / yearFilteredShoppingList.length) * 100
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Toggle Form and Clear List Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setShowCategoryForm(false);
                        if (showShoppingForm) {
                          cancelEditShoppingItem();
                        } else {
                          setShowShoppingForm(true);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition ${
                        showShoppingForm
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                          : 'bg-[#0E6A33] hover:bg-[#0B592B] text-white'
                      }`}
                    >
                      {showShoppingForm ? (
                        <>
                          <X className="w-3.5 h-3.5" /> {t('close', business?.language)}
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> {t('add_shopping_item', business?.language)}
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        cancelEditShoppingItem();
                        setShowShoppingForm(false);
                        setShowCategoryForm(!showCategoryForm);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition ${
                        showCategoryForm
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {showCategoryForm ? (
                        <>
                          <X className="w-3.5 h-3.5" /> {t('close_category', business?.language)}
                        </>
                      ) : (
                        <>
                          <Tag className="w-3.5 h-3.5" /> {t('create_category', business?.language)}
                        </>
                      )}
                    </button>
                  </div>

                  {shoppingList.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      {shoppingList.some((i) => i.checked) && (
                        <button
                          type="button"
                          onClick={handleClearCheckedShoppingItems}
                          className="px-2.5 py-1.5 rounded-xl text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition border border-amber-200 dark:border-amber-900/50"
                          title="Clear completed items"
                        >
                          {t('clear_checked', business?.language)}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleClearAllShoppingItems}
                        className="px-2.5 py-1.5 rounded-xl text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition border border-rose-200 dark:border-rose-900/50"
                        title="Clear whole list"
                      >
                        {t('clear_all', business?.language)}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Collapsible Create Category Form */}
            {showCategoryForm && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-lg border border-sky-100 dark:border-slate-800 animate-fadeIn space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center font-bold">
                      <Tag className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">
                      Create Category
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCategoryForm(false)}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        Category Name *
                      </label>
                      <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="e.g. Groceries, Drinks, Clothes..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        Color Tag
                      </label>
                      <div className="flex items-center gap-1.5 h-9">
                        {[
                          { color: '#64748b', name: 'Slate' },
                          { color: '#10b981', name: 'Emerald' },
                          { color: '#3b82f6', name: 'Blue' },
                          { color: '#8b5cf6', name: 'Purple' },
                          { color: '#f59e0b', name: 'Amber' },
                          { color: '#ef4444', name: 'Red' },
                          { color: '#ec4899', name: 'Pink' },
                        ].map((preset) => (
                          <button
                            key={preset.color}
                            type="button"
                            onClick={() => setNewCategoryColor(preset.color)}
                            className={`w-5 h-5 rounded-full transition-all ${
                              newCategoryColor === preset.color
                                ? 'ring-2 ring-offset-1 ring-sky-500 scale-110'
                                : 'hover:scale-105'
                            }`}
                            style={{ backgroundColor: preset.color }}
                            title={preset.name}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        handleCreateCategory({ preventDefault: () => {} } as any);
                        setShowCategoryForm(false);
                      }}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs uppercase tracking-wider shadow-md transition"
                    >
                      Save Category
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCategoryForm(false);
                        setNewCategoryName('');
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Collapsible Add/Edit Form */}
            {showShoppingForm && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-lg border border-sky-100 dark:border-slate-800 animate-fadeIn">
                <div className="flex items-center justify-between mb-3 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 flex items-center justify-center font-bold">
                      <ListTodo className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">
                      {editingShoppingId ? 'Edit Shopping Item' : 'Add Shopping Item'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={cancelEditShoppingItem}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveShoppingItem} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        Item Name *
                      </label>
                      <input
                        type="text"
                        list="inventory-products-suggestions"
                        value={shoppingItemName}
                        onChange={(e) => setShoppingItemName(e.target.value)}
                        placeholder="Type item name to buy..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                        required
                      />
                      <datalist id="inventory-products-suggestions">
                        {products.map((p) => (
                          <option key={p.id} value={p.name} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        Quantity / Unit *
                      </label>
                      <input
                        type="text"
                        value={shoppingItemQty}
                        onChange={(e) => setShoppingItemQty(e.target.value)}
                        placeholder="e.g. 5, 10kg, 2 boxes"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        Size (Optional)
                      </label>
                      <input
                        type="text"
                        value={shoppingItemSize}
                        onChange={(e) => setShoppingItemSize(e.target.value)}
                        placeholder="e.g. XL, 42, Medium, 500ml"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        Est. Unit Price ({currency})
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={shoppingItemEstPrice}
                        onChange={(e) => setShoppingItemEstPrice(e.target.value)}
                        placeholder="Optional cost"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        Color (Optional)
                      </label>
                      <input
                        type="text"
                        value={shoppingItemColor}
                        onChange={(e) => setShoppingItemColor(e.target.value)}
                        placeholder="e.g. Red, Blue"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        Notes / Brand
                      </label>
                      <input
                        type="text"
                        value={shoppingItemNotes}
                        onChange={(e) => setShoppingItemNotes(e.target.value)}
                        placeholder="e.g. Super Basmati"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Category
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowNewCategoryInline(!showNewCategoryInline)}
                          className="text-[10px] text-sky-600 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 font-bold flex items-center gap-0.5"
                        >
                          {showNewCategoryInline ? '✕ Close' : '+ New Category'}
                        </button>
                      </div>
                      <select
                        value={shoppingItemCategoryId}
                        onChange={(e) => setShoppingItemCategoryId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                      >
                        <option value="">No Category</option>
                        {shoppingCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {showNewCategoryInline && (
                    <div className="p-3 rounded-xl bg-sky-50/50 dark:bg-slate-800/40 border border-sky-100/60 dark:border-slate-700 space-y-2.5 animate-fadeIn">
                      <span className="text-[10px] font-black text-slate-500 dark:text-slate-300 uppercase tracking-wider block">
                        Create New Category
                      </span>
                      <div className="flex flex-col sm:flex-row gap-2.5 items-end">
                        <div className="flex-1 w-full">
                          <input
                            type="text"
                            value={newCategoryName}
                            onChange={(e) => setNewCategoryName(e.target.value)}
                            placeholder="e.g., Groceries, Drinks, Spices..."
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 self-center sm:self-end">
                          <span className="text-[9px] font-bold text-slate-400 uppercase">Color Tag:</span>
                          <div className="flex items-center gap-1.5">
                            {[
                              { color: '#64748b', name: 'Slate' },
                              { color: '#10b981', name: 'Emerald' },
                              { color: '#3b82f6', name: 'Blue' },
                              { color: '#8b5cf6', name: 'Purple' },
                              { color: '#f59e0b', name: 'Amber' },
                              { color: '#ef4444', name: 'Red' },
                              { color: '#ec4899', name: 'Pink' },
                            ].map((preset) => (
                              <button
                                key={preset.color}
                                type="button"
                                onClick={() => setNewCategoryColor(preset.color)}
                                className={`w-4 h-4 rounded-full transition-all ${
                                  newCategoryColor === preset.color
                                    ? 'ring-2 ring-offset-1 ring-sky-500 scale-110'
                                    : 'hover:scale-105'
                                }`}
                                style={{ backgroundColor: preset.color }}
                                title={preset.name}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="flex gap-1.5 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={handleCreateCategory}
                            className="flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-black uppercase tracking-wider"
                          >
                            Save Category
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2 pt-1.5">
                    <button
                      type="submit"
                      className="flex-1 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-xs uppercase tracking-wider shadow-md transition"
                    >
                      {editingShoppingId ? 'Update Item' : 'Add To List'}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditShoppingItem}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* List & Filtering Section (Shown only after items have been added) */}
            {yearFilteredShoppingList.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setShoppingFilter('all')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                        shoppingFilter === 'all'
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {t('all_filter', business?.language)} ({yearFilteredShoppingList.filter((i) => !i.hidden).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShoppingFilter('unchecked')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                        shoppingFilter === 'unchecked'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {t('to_buy_filter', business?.language)} ({yearFilteredShoppingList.filter((i) => !i.checked && !i.hidden).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShoppingFilter('checked')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                        shoppingFilter === 'checked'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {t('completed_filter', business?.language)} ({yearFilteredShoppingList.filter((i) => i.checked && !i.hidden).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShoppingFilter('hidden')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                        shoppingFilter === 'hidden'
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {t('hidden_filter', business?.language)} ({yearFilteredShoppingList.filter((i) => i.hidden).length})
                    </button>
                  </div>

                  {/* Compact Search Bar */}
                  <div className="relative min-w-[150px]">
                    <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={shoppingSearchQuery}
                      onChange={(e) => setShoppingSearchQuery(e.target.value)}
                      placeholder={t('search_items_placeholder', business?.language)}
                      className="w-full pl-7 pr-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[11px] focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                    {shoppingSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setShoppingSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Category Filter Pills */}
                {shoppingCategories.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2 bg-slate-50/50 dark:bg-slate-900/30 px-2 rounded-xl border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider whitespace-nowrap mr-1 flex items-center gap-1">
                      <Tag className="w-3 h-3 text-sky-500" /> {t('category_label', business?.language)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShoppingCategoryFilter('all')}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-extrabold flex items-center gap-1.5 transition whitespace-nowrap ${
                        shoppingCategoryFilter === 'all'
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60 hover:bg-slate-100'
                      }`}
                    >
                      <span>{t('all_categories', business?.language)}</span>
                      <span className="bg-slate-200/50 dark:bg-slate-700 px-1.5 rounded-full text-[9px]">
                        {yearFilteredShoppingList.length}
                      </span>
                    </button>

                    {shoppingCategories.map((cat) => {
                      const count = yearFilteredShoppingList.filter((item) => item.categoryId === cat.id).length;
                      const isSelected = shoppingCategoryFilter === cat.id;
                      return (
                        <div key={cat.id} className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShoppingCategoryFilter(cat.id)}
                            className={`px-3 py-1.5 rounded-xl text-[10px] font-extrabold flex items-center gap-1.5 transition whitespace-nowrap ${
                              isSelected
                                ? 'text-white shadow-xs font-black'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60 hover:bg-slate-100'
                            }`}
                            style={{
                              backgroundColor: isSelected ? cat.color || '#64748b' : undefined,
                            }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: isSelected ? '#ffffff' : cat.color || '#64748b' }}
                            />
                            <span>{cat.name}</span>
                            <span className={`px-1.5 rounded-full text-[9px] ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                              {count}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCategory(cat.id, cat.name);
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-700/60"
                            title={`Delete "${cat.name}" category`}
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Sub-actions for Checked & Hidden views */}
                {shoppingFilter === 'checked' && filteredShoppingList.length > 0 && (
                  <div className="flex justify-end pb-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        showConfirm(
                          'Hide Completed Lists',
                          'Move all completed lists to the Hidden section? They will not appear on exported PDFs or saved photos, but can be restored anytime from the Hidden tab.',
                          () => {
                            filteredShoppingList.forEach((i) => {
                              StorageService.updateShoppingListItem(i.id, { hidden: true, hiddenAt: new Date().toISOString() });
                            });
                            refreshData();
                            showToast('Completed lists moved to Hidden section');
                          }
                        );
                      }}
                      className="px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 text-purple-700 dark:text-purple-300 text-[11px] font-bold flex items-center gap-1.5 transition border border-purple-200 dark:border-purple-800/50"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Hide All Completed</span>
                    </button>
                  </div>
                )}

                {shoppingFilter === 'hidden' && (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200/80 dark:border-purple-900/40 text-purple-900 dark:text-purple-200 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-[11px]">
                      <EyeOff className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                      <span>Hidden lists are archived and will not appear on PDFs or saved photos</span>
                    </div>
                    {filteredShoppingList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          filteredShoppingList.forEach((i) => {
                            StorageService.updateShoppingListItem(i.id, { hidden: false });
                          });
                          refreshData();
                          showToast('All hidden lists restored to active shopping list');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold flex items-center gap-1 shadow-xs transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore All</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Items List */}
                {filteredShoppingList.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 text-center text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                    <p className="text-xs font-medium">
                      {shoppingSearchQuery
                        ? 'No shopping items match your search.'
                        : shoppingFilter === 'hidden'
                        ? 'No hidden lists found. Completed lists marked as hidden will appear here.'
                        : shoppingFilter === 'unchecked'
                        ? 'All items bought! Good job.'
                        : shoppingFilter === 'checked'
                        ? 'No items have been checked off yet.'
                        : 'Your shopping list is empty. Add items above to prepare for your shopping trip.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filteredShoppingList.map((item, index) => {
                      const priceNum = item.estimatedPrice || 0;
                      const qtyVal = parseFloat(item.quantity) || 1;
                      const totalCost = priceNum * qtyVal;
                      const catObj = shoppingCategories.find((c) => c.id === item.categoryId);

                      return (
                        <React.Fragment key={item.id}>
                          <div
                            className={`bg-white dark:bg-slate-900 rounded-xl p-2.5 sm:p-3 border transition flex items-center justify-between gap-3 ${
                            item.hidden
                              ? 'border-purple-200 dark:border-purple-950/60 bg-purple-50/20 dark:bg-purple-950/10'
                              : item.checked
                              ? 'border-emerald-100 dark:border-emerald-950/40 bg-emerald-50/20 dark:bg-emerald-950/5 opacity-75'
                              : 'border-slate-100 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {/* Checked Checkbox Icon */}
                            {!item.hidden && (
                              <button
                                type="button"
                                onClick={() => handleToggleShoppingItemChecked(item.id, !item.checked)}
                                className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
                                  item.checked
                                    ? 'bg-emerald-500 border-emerald-500 text-white'
                                    : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:border-sky-500'
                                }`}
                              >
                                {item.checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </button>
                            )}

                            {item.hidden && (
                              <div className="w-5 h-5 rounded-md bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                                <EyeOff className="w-3.5 h-3.5" />
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-xs font-bold block truncate ${
                                    item.hidden
                                      ? 'text-purple-900 dark:text-purple-200'
                                      : item.checked
                                      ? 'line-through text-slate-400 dark:text-slate-500'
                                      : 'text-slate-800 dark:text-white'
                                  }`}
                                >
                                  {item.name}
                                </span>
                                {item.hidden && (
                                  <span className="text-[8px] sm:text-[9px] font-black px-1.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 uppercase tracking-wider inline-block">
                                    HIDDEN
                                  </span>
                                )}
                                {catObj && (
                                  <span
                                    className="text-[8px] sm:text-[9px] font-black px-1.5 py-0.5 rounded-full text-white uppercase tracking-wider inline-block transform scale-95"
                                    style={{ backgroundColor: catObj.color || '#64748b' }}
                                  >
                                    {catObj.name}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                                <span className="font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.2 rounded font-mono">
                                  {t('qty', business?.language)}: {item.quantity}
                                </span>
                                {item.size && (
                                  <span className="font-extrabold bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 px-1.5 py-0.2 rounded">
                                    Size: {item.size}
                                  </span>
                                )}
                                {item.color && (
                                  <span className="font-extrabold bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 px-1.5 py-0.2 rounded">
                                    Color: {item.color}
                                  </span>
                                )}
                                {item.estimatedPrice !== undefined && (
                                  <span className="font-medium">
                                    {t('est', business?.language)}: {currency} {item.estimatedPrice.toLocaleString()}
                                  </span>
                                )}
                                {item.notes && (
                                  <span className="italic truncate max-w-[120px] sm:max-w-[180px]">
                                    • {item.notes}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 sm:gap-3">
                            {/* Estimated Total Cost */}
                            {item.estimatedPrice !== undefined && (
                              <span
                                className={`text-xs font-black font-mono text-right whitespace-nowrap ${
                                  item.hidden
                                    ? 'text-purple-700 dark:text-purple-300'
                                    : item.checked
                                    ? 'text-emerald-600/70 dark:text-emerald-400/70 line-through'
                                    : 'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {currency} {totalCost.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                              </span>
                            )}

                            {/* Hide List button for completed items */}
                            {item.checked && !item.hidden && (
                              <button
                                type="button"
                                onClick={() => {
                                  StorageService.updateShoppingListItem(item.id, { hidden: true, hiddenAt: new Date().toISOString() });
                                  refreshData();
                                  showToast(`"${item.name}" moved to Hidden lists`);
                                }}
                                className="px-2 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 text-purple-700 dark:text-purple-300 text-[10px] font-bold flex items-center gap-1 transition border border-purple-200 dark:border-purple-800/60 shrink-0"
                                title="Hide list from active view & PDFs"
                              >
                                <EyeOff className="w-3 h-3" />
                                <span>Hide List</span>
                              </button>
                            )}

                            {/* Restore button for hidden items */}
                            {item.hidden && (
                              <button
                                type="button"
                                onClick={() => {
                                  StorageService.updateShoppingListItem(item.id, { hidden: false });
                                  refreshData();
                                  showToast(`"${item.name}" restored to active list`);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold flex items-center gap-1 transition border border-emerald-200 dark:border-emerald-800/60 shrink-0"
                                title="Restore list to active view"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Restore</span>
                              </button>
                            )}

                            <div className="flex items-center gap-1 border-l border-slate-100 dark:border-slate-800 pl-2">
                              {!item.hidden && (
                                <button
                                  type="button"
                                  onClick={() => startEditShoppingItem(item)}
                                  className="p-1 text-slate-400 hover:text-[#0E6A33] dark:hover:text-emerald-400 transition rounded-lg"
                                  title="Edit item"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteShoppingItem(item.id, item.name)}
                                className="p-1 text-slate-400 hover:text-rose-500 transition rounded-lg"
                                title="Delete item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                        {(index + 1) % 6 === 0 && (
                          <div key={`inline-admob-shop-${item.id}`} className="py-1">
                            <AdMobNativeAd
                              context="inventory"
                              variant="in-feed"
                              unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                            />
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 6: REPORT TAB                                                */}
        {/* ==================================================================== */}
        {currentCategory === 'money' && activeTab === 'report' && isTabAllowedForActor('report') && (
          <div className="space-y-3.5 animate-fadeIn">
            {sales.length === 0 && (!isHotelMode || facilityUsages.length === 0) ? (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-sky-100 dark:border-slate-800 shadow-lg space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 flex items-center justify-center mx-auto">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  {t('no_sales_data_yet', business?.language)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  {t('no_sales_reports_sub', business?.language)}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentCategory('products');
                    setActiveTab('sales');
                    setShowSaleForm(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-bold text-xs shadow-sm transition inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> {t('go_to_sales_record', business?.language)}
                </button>
              </div>
            ) : (
              <>
                {/* Timeframe Filter Buttons: Today | This Week | This Month | This Year | Year | All Time */}
                <div className="bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {[
                    { id: 'today', label: t('today', business?.language) },
                    { id: 'week', label: t('this_week', business?.language) },
                    { id: 'month', label: t('this_month', business?.language) },
                    { id: 'year', label: t('this_year', business?.language) },
                  ].map((f) => {
                    const active = reportTimeFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        id={`btn-report-filter-${f.id}`}
                        type="button"
                        onClick={() => setReportTimeFilter(f.id as any)}
                        className={`flex-1 min-w-[72px] py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap ${
                          active
                            ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                  <YearFilterButton
                    id="btn-report-filter-custom-year"
                    variant="inventory"
                    active={reportTimeFilter === 'custom-year'}
                    selectedYear={reportSelectedYear}
                    years={availableInventoryYears}
                    onSelectYear={(yr) => handleGlobalYearChange(yr)}
                  />
                  <button
                    id="btn-report-filter-all"
                    type="button"
                    onClick={() => handleGlobalYearChange('all')}
                    className={`flex-1 min-w-[72px] py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap ${
                      reportTimeFilter === 'all'
                        ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {t('all_time', business?.language) || 'All Time'}
                  </button>
                </div>

            {/* Top Period Header & Action Controls */}
            <div className="flex flex-wrap items-center justify-between text-xs text-slate-800 dark:text-slate-100 px-1 gap-2">
              <span className="font-extrabold text-sm truncate">
                {getReportPeriodTitle()} • {periodSales.length} records
              </span>

              <div className="flex items-center gap-2 shrink-0">
                {/* Specific Date Filter Button */}
                <div className="relative">
                  <input
                    type="date"
                    value={reportCustomFilterDate}
                    onChange={(e) => {
                      setReportCustomFilterDate(e.target.value);
                      setReportTimeFilter('custom');
                    }}
                    className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
                    title="Filter by specific date"
                  />
                  <button
                    type="button"
                    className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 font-semibold text-xs transition border shadow-2xs ${
                      reportTimeFilter === 'custom'
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                        : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200/90 dark:border-slate-700'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {reportTimeFilter === 'custom'
                        ? new Date(reportCustomFilterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
                        : 'Date'}
                    </span>
                  </button>
                </div>

                {/* Export Button */}
                <button
                  type="button"
                  onClick={() => handleExportReport('report')}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-bold text-xs shadow-md hover:bg-slate-50 flex items-center gap-1.5 border border-sky-100 dark:border-slate-800 transition"
                  title="Export Report (PDF)"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600" />
                  <span>Export</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveReportPhoto('report')}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-bold text-xs shadow-md hover:bg-slate-50 flex items-center gap-1.5 border border-sky-100 dark:border-slate-800 transition"
                  title="Save Report as Image"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Image</span>
                </button>
              </div>
            </div>

            {/* Metric Cards Grid */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {/* Sales */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  SALES
                </span>
                <span className="text-lg font-extrabold text-slate-900 dark:text-white font-mono mt-1 block">
                  {currency} {periodTotalSales.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                  {periodSales.length} {periodSales.length === 1 ? 'transaction' : 'transactions'}
                </span>
              </div>

              {/* Profit */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-100 dark:border-slate-800">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    PROFIT
                  </span>
                  <Info className="w-3 h-3 text-slate-400" />
                </div>
                <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-mono mt-1 block">
                  {currency} {periodTotalProfit.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </span>
              </div>

              {/* Items Sold */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Items Sold
                </span>
                <span className="text-lg font-extrabold text-slate-900 dark:text-white font-mono mt-1 block">
                  {reportMetrics.itemsSold.toLocaleString()}
                </span>
              </div>

              {/* Expenses */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Expenses
                </span>
                <span className="text-lg font-extrabold text-rose-600 dark:text-rose-400 font-mono mt-1 block">
                  {currency} {reportMetrics.totalExpenses.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </span>
              </div>

              {/* Shopping Cost */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Shopping Cost
                </span>
                <span className="text-lg font-extrabold text-amber-600 dark:text-amber-400 font-mono mt-1 block">
                  {currency} {reportMetrics.totalShoppingCost.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </span>
              </div>

              {/* Demanded Debts */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Demanded Debts
                </span>
                <span className="text-lg font-extrabold text-slate-900 dark:text-white font-mono mt-1 block">
                  {currency} {reportMetrics.totalDebtsDemanded.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </span>
              </div>

              {/* Paid Debts */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Paid Debts
                </span>
                <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-mono mt-1 block">
                  {currency} {reportMetrics.totalDebtsPaid.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </span>
              </div>

              {/* Staff Logged Sales */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-100 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Staff Sales
                </span>
                <span className="text-lg font-extrabold text-purple-600 dark:text-purple-400 font-mono mt-1 block">
                  {currency} {workerPeriodSalesAnalytics.totalStaffSalesVolume.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                  {workerPeriodSalesAnalytics.periodStaffSales.length} staff records
                </span>
              </div>

              {/* Agent Consignment Balance Owed */}
              {!isSchoolMode && !isTransportMode && !isServicesMode && !isHotelMode && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-100 dark:border-slate-800">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Agent Owed Bal
                  </span>
                  <span className="text-lg font-extrabold text-amber-600 dark:text-amber-400 font-mono mt-1 block">
                    {currency} {agentPeriodAnalytics.totalRemainingBalance.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                    {agentPeriodAnalytics.totalConsignmentTaken > 0 ? `${currency} ${agentPeriodAnalytics.totalConsignmentTaken.toLocaleString()} taken` : '0 consigned'}
                  </span>
                </div>
              )}
            </div>

            {isHotelMode && (() => {
              const allHospitalityOrders = StorageService.getOrders();
              const futureReserved = allHospitalityOrders.filter(
                (o) => o.orderType === 'room_booking' && o.status === 'Reserved'
              );
              const collectedRoomRevenue = allHospitalityOrders
                .filter((o) => o.orderType === 'room_booking' && o.salesRecorded)
                .reduce((sum, o) => sum + (o.totalAmount || 0), 0);
              const reservedPipelineTotal = futureReserved.reduce(
                (sum, o) => sum + Math.max(0, (o.totalAmount || 0) - (o.amountPaid || 0)),
                0
              );
              const reservedDeposits = futureReserved.reduce((sum, o) => sum + (o.amountPaid || 0), 0);
              if (futureReserved.length === 0 && collectedRoomRevenue === 0) return null;
              return (
                <div className="bg-indigo-50/70 dark:bg-indigo-950/30 rounded-2xl p-3.5 border border-indigo-200 dark:border-indigo-900/50 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 block">
                      Future Reserved Room Pipeline (Excluded from Sales)
                    </span>
                    <span className="text-base font-black text-indigo-950 dark:text-white font-mono tabular-nums">
                      {currency} {reservedPipelineTotal.toLocaleString()}
                    </span>
                    <span className="block text-[10px] text-indigo-600/80 dark:text-indigo-300/80 mt-0.5">
                      {futureReserved.length} upcoming reservation{futureReserved.length === 1 ? '' : 's'}
                      {reservedDeposits > 0 ? ` · ${currency} ${reservedDeposits.toLocaleString()} deposit` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 block">
                      Realized Room Stay Revenue
                    </span>
                    <span className="text-base font-black text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                      {currency} {collectedRoomRevenue.toLocaleString()}
                    </span>
                    <span className="block text-[10px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                      Counted only when verified &amp; completed
                    </span>
                  </div>
                </div>
              );
            })()}

            {isHotelMode && (hotelFacilities.length > 0 || facilityUsages.length > 0) && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Hotel Facilities &amp; Services Performance
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Paid facility revenue is included in Sales; unpaid amounts remain in Debts only.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentCategory('products');
                      setActiveTab('services');
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    Open Facilities
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 block">
                      Facility Revenue
                    </span>
                    <span className="text-sm font-black text-emerald-900 dark:text-emerald-200 font-mono tabular-nums">
                      {currency} {facilityReportAnalytics.totalRevenueReceived.toLocaleString()}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Paid Users
                    </span>
                    <span className="text-sm font-black text-slate-900 dark:text-white font-mono tabular-nums">
                      {facilityReportAnalytics.totalPaidUsers} / {facilityReportAnalytics.totalCustomersUsingFacilities}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 block">
                      Unpaid Debts
                    </span>
                    <span className="text-sm font-black text-amber-900 dark:text-amber-200 font-mono tabular-nums">
                      {currency} {facilityReportAnalytics.totalOutstandingDebt.toLocaleString()}
                    </span>
                  </div>
                </div>

                {facilityReportAnalytics.facilityBreakdown.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase text-[10px]">
                          <th className="py-1.5 pr-2 font-bold">Facility</th>
                          <th className="py-1.5 px-2 font-bold text-right">Users</th>
                          <th className="py-1.5 px-2 font-bold text-right">Paid</th>
                          <th className="py-1.5 px-2 font-bold text-right">Revenue</th>
                          <th className="py-1.5 pl-2 font-bold text-right">Debt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {facilityReportAnalytics.facilityBreakdown.map((fb) => (
                          <tr key={fb.facilityId}>
                            <td className="py-1.5 pr-2 font-semibold text-slate-800 dark:text-slate-200">
                              {fb.facilityName}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {fb.totalCustomers}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {fb.paidUsers}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                              {currency} {fb.revenueReceived.toLocaleString()}
                            </td>
                            <td className="py-1.5 pl-2 text-right font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                              {currency} {fb.outstandingDebt.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* DAILY / PERIOD BREAKDOWN Chart Card */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 shadow-lg border border-sky-100 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-400">
                    {reportChartData.chartTitle}
                  </h4>
                  <span className="text-xs text-slate-600 dark:text-slate-300 font-semibold">
                    {reportChartData.subtitle}
                  </span>
                </div>

                <div className="flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setReportMetricView('sales')}
                    className={`px-3 py-1 rounded-lg font-bold transition ${
                      reportMetricView === 'sales'
                        ? 'bg-white dark:bg-slate-700 text-sky-600 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Sales
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportMetricView('profit')}
                    className={`px-3 py-1 rounded-lg font-bold transition ${
                      reportMetricView === 'profit'
                        ? 'bg-white dark:bg-slate-700 text-emerald-600 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Profit
                  </button>
                </div>
              </div>

              {/* Chart Visualizer */}
              <div className="h-44 flex items-end gap-1 sm:gap-1.5 pt-4 pb-2 border-b border-slate-100 dark:border-slate-800">
                {reportChartData.items.map((item, idx) => {
                  const val = reportMetricView === 'sales' ? item.sales : item.profit;
                  const heightPercent = maxChartValue > 0 ? Math.max(6, (val / maxChartValue) * 100) : 6;

                  return (
                    <div
                      key={`${item.label}-${idx}`}
                      className="flex-1 flex flex-col items-center justify-end h-full group relative min-w-0"
                    >
                      {/* Tooltip on hover */}
                      <div className="absolute bottom-full mb-1 hidden group-hover:flex flex-col items-center z-30 bg-slate-900 text-white text-[9px] px-2 py-1 rounded shadow-lg whitespace-nowrap">
                        <span>{item.tooltip}</span>
                        <span className="font-bold font-mono">
                          {currency} {val.toLocaleString()}
                        </span>
                      </div>

                      <div
                        style={{ height: `${val > 0 ? heightPercent : 4}%` }}
                        className={`w-full rounded-t-sm transition-all ${
                          val > 0
                            ? reportMetricView === 'sales'
                              ? 'bg-sky-500 group-hover:bg-sky-600'
                              : 'bg-emerald-500 group-hover:bg-emerald-600'
                            : 'bg-slate-100 dark:bg-slate-800'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                <span>{reportChartData.items[0]?.label || ''}</span>
                <span>{reportChartData.items[Math.floor(reportChartData.items.length / 2)]?.label || ''}</span>
                <span>{reportChartData.items[reportChartData.items.length - 1]?.label || ''}</span>
              </div>
            </div>

            {/* AGENT CONSIGNMENT & AUDIT ANALYTICS CARD */}
            {!isSchoolMode && !isTransportMode && !isServicesMode && !isHotelMode && (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 shadow-lg border border-sky-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-800 dark:text-white">
                        Agent Consignment & Ledger Analytics
                      </h4>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Consignment stock taken, cash paid & outstanding balance owed
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold font-mono text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/80 px-2.5 py-1 rounded-xl">
                    {agentPeriodAnalytics.agentBreakdown.length} Agents
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 py-1">
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Consigned Taken</span>
                    <span className="text-sm font-black text-slate-800 dark:text-white font-mono mt-0.5 block">
                      {currency} {agentPeriodAnalytics.totalConsignmentTaken.toLocaleString()}
                    </span>
                  </div>
                  <div className="p-2.5 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-2xl border border-emerald-100 dark:border-emerald-900/40 text-center">
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">Cash Paid</span>
                    <span className="text-sm font-black text-emerald-700 dark:text-emerald-400 font-mono mt-0.5 block">
                      {currency} {agentPeriodAnalytics.totalCashPaid.toLocaleString()}
                    </span>
                  </div>
                  <div className="p-2.5 bg-amber-50/60 dark:bg-amber-950/30 rounded-2xl border border-amber-100 dark:border-amber-900/40 text-center">
                    <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">Owed Balance</span>
                    <span className="text-sm font-black text-amber-700 dark:text-amber-400 font-mono mt-0.5 block">
                      {currency} {agentPeriodAnalytics.totalRemainingBalance.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Agent Breakdown Table */}
                <div className="overflow-x-auto no-scrollbar pt-1">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase text-slate-400">
                        <th className="pb-2">Agent / Shop</th>
                        <th className="pb-2 text-right">Taken Value</th>
                        <th className="pb-2 text-right">Cash Paid</th>
                        <th className="pb-2 text-right">Balance Owed</th>
                        <th className="pb-2 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {agentPeriodAnalytics.agentBreakdown.map(({ agent, takenValue, cashPaid, remainingBalance }) => (
                        <tr key={agent.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                          <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">
                            {agent.agentName}
                            {agent.shopName && (
                              <span className="block text-[10px] text-slate-400 font-normal">{agent.shopName}</span>
                            )}
                          </td>
                          <td className="py-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
                            {currency} {takenValue.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                            {currency} {cashPaid.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right font-mono text-amber-600 dark:text-amber-400 font-extrabold">
                            {currency} {remainingBalance.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => setManagingAgent(agent)}
                              className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/80 hover:bg-sky-100 text-sky-700 dark:text-sky-300 font-bold text-[10px] transition"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))}
                      {agentPeriodAnalytics.agentBreakdown.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-4 text-center text-slate-400 text-xs italic">
                            No agents configured yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* STAFF SALES & PERFORMANCE ANALYTICS CARD */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 shadow-lg border border-sky-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-800 dark:text-white">
                      Staff Sales & Commission Analytics
                    </h4>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      Logged worker sales volume & commission payouts
                    </span>
                  </div>
                </div>
                <span className="text-xs font-extrabold font-mono text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/80 px-2.5 py-1 rounded-xl">
                  {workerPeriodSalesAnalytics.workerBreakdown.length} Staff Members
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 py-1">
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Staff Sales</span>
                  <span className="text-sm font-black text-slate-800 dark:text-white font-mono mt-0.5 block">
                    {currency} {workerPeriodSalesAnalytics.totalStaffSalesVolume.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 bg-purple-50/60 dark:bg-purple-950/30 rounded-2xl border border-purple-100 dark:border-purple-900/40 text-center">
                  <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider block">Commissions Earned</span>
                  <span className="text-sm font-black text-purple-700 dark:text-purple-400 font-mono mt-0.5 block">
                    {currency} {workerPeriodSalesAnalytics.totalStaffCommissions.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Staff Sales Breakdown Table */}
              <div className="overflow-x-auto no-scrollbar pt-1">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase text-slate-400">
                      <th className="pb-2">Staff Member</th>
                      <th className="pb-2 text-center">Sales Count</th>
                      <th className="pb-2 text-right">Total Revenue</th>
                      <th className="pb-2 text-right">Commission</th>
                      <th className="pb-2 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {workerPeriodSalesAnalytics.workerBreakdown.map(({ worker, salesCount, totalSales, totalCommission }) => (
                      <tr key={worker.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                        <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">
                          {worker.name}
                          {worker.role && (
                            <span className="block text-[10px] text-slate-400 font-normal">{worker.role}</span>
                          )}
                        </td>
                        <td className="py-2.5 text-center font-mono text-slate-600 dark:text-slate-300 font-bold">
                          {salesCount}
                        </td>
                        <td className="py-2.5 text-right font-mono text-slate-900 dark:text-white font-black">
                          {currency} {totalSales.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-right font-mono text-purple-600 dark:text-purple-400 font-extrabold">
                          {currency} {totalCommission.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => setManagedWorker(worker)}
                            className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/80 hover:bg-sky-100 text-sky-700 dark:text-sky-300 font-bold text-[10px] transition"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                    {workerPeriodSalesAnalytics.workerBreakdown.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-slate-400 text-xs italic">
                          No staff members configured yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

              </>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 7.5: AGENTS TAB (Directory in Header Row 2)                 */}
        {/* ==================================================================== */}
        {currentCategory === 'people' && activeTab === 'agents' && !isWorkerMode && !isSchoolMode && !isServicesMode && !isHotelMode && (
          <div className="space-y-3 animate-fadeIn pb-8">
            {/* Header Title & Actions Card */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-slate-900 rounded-2xl px-4 py-3.5 shadow-sm border border-sky-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-wider">
                      {t('business_agents_title', business?.language)}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                      {yearFilteredAgents.length}
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t('manage_agents_sub', business?.language)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (showAddAgentForm) {
                      handleCancelAgentForm();
                    } else {
                      setShowAddAgentForm(true);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition active:scale-[0.98] ${
                    showAddAgentForm
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                      : 'bg-[#0E6A33] hover:bg-[#0B592B] text-white'
                  }`}
                >
                  {showAddAgentForm ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>{t('close', business?.language)}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('add_agent', business?.language)}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleExportReport('agents')}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center gap-1 border border-slate-200 dark:border-slate-700 transition"
                  title="Export Agents List (PDF)"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>{t('export', business?.language)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveReportPhoto('agents')}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center gap-1 border border-slate-200 dark:border-slate-700 transition"
                  title="Save Agents List as Image"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Image</span>
                </button>
              </div>
            </div>

            <YearFilterBar
              id="agents-year-filter"
              selectedYear={agentYearFilter}
              years={availableInventoryYears}
              onChange={handleGlobalYearChange}
            />

            {/* Add / Edit Agent Form */}
            {showAddAgentForm && (
              <form
                onSubmit={handleSaveAgent}
                className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-200 dark:border-slate-700 space-y-3 animate-fadeIn"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" />
                    {editingAgentId ? 'Edit Agent Details' : 'Add New Agent'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelAgentForm}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Profile Picture Upload Card */}
                <div className="flex flex-col sm:flex-row items-center gap-3.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                  <div className="relative group shrink-0">
                    {agentProfilePic ? (
                      <img
                        src={agentProfilePic}
                        alt="Agent preview"
                        className="w-16 h-16 rounded-2xl object-cover ring-2 ring-sky-500/30 shadow-xs"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-50 to-sky-100 dark:from-slate-800 dark:to-slate-700 border border-dashed border-sky-300 dark:border-slate-600 flex flex-col items-center justify-center text-slate-400">
                        <User className="w-6 h-6 text-slate-400" />
                      </div>
                    )}
                    {isUploadingAgentPic && (
                      <div className="absolute inset-0 bg-black/40 rounded-2xl flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-white animate-spin" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 text-center sm:text-left space-y-1">
                    <div className="text-xs font-bold text-slate-800 dark:text-white flex items-center justify-center sm:justify-start gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-sky-500" />
                      <span>Agent Profile Picture</span>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      {isDriveConnected
                        ? 'Compressed automatically and backed up to your Google Drive'
                        : 'Connect Google Drive first to upload & save agent photos'}
                    </p>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                      <input
                        ref={agentFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAgentPhotoUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => handleOpenGatedPhotoPicker('agent', 'agent')}
                        disabled={isUploadingAgentPic}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-[0.98] shadow-2xs"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{agentProfilePic ? 'Change Photo' : 'Upload Photo'}</span>
                      </button>

                      {!isDriveConnected && (
                        <button
                          type="button"
                          disabled={isConnectingDrive}
                          onClick={() => {
                            setPendingPhotoTarget('agent');
                            handleConnectDriveFromPhotoPrompt();
                          }}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-[0.98] shadow-2xs"
                        >
                          {isConnectingDrive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cloud className="w-3.5 h-3.5" />}
                          <span>Connect Google Drive</span>
                        </button>
                      )}

                      {agentProfilePic && (
                        <button
                          type="button"
                          onClick={() => setAgentProfilePic(undefined)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-900/40 dark:hover:text-rose-300 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1 transition"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Agent Name */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Agent Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={agentNameInput}
                        onChange={(e) => setAgentNameInput(e.target.value)}
                        placeholder="e.g. David Mukasa / John Kato"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Shop Name */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Shop / Outlet Name
                    </label>
                    <div className="relative">
                      <Store className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={agentShopNameInput}
                        onChange={(e) => setAgentShopNameInput(e.target.value)}
                        placeholder="e.g. Mukasa Electronics & Spares"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Contact / Phone */}
                  <div>
                    <PhoneInputField
                      id="input-agent-phone"
                      label="Contact / Phone"
                      required
                      value={agentContactInput}
                      onChange={(val) => setAgentContactInput(val)}
                      placeholder="700 123 456"
                    />
                  </div>

                  {/* Address / Location */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Shop Address / Location
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={agentAddressInput}
                        onChange={(e) => setAgentAddressInput(e.target.value)}
                        placeholder="e.g. Equatoria Mall, Shop G-12, Kampala"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Email (Optional) */}
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Email Address (Optional)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={agentEmailInput}
                        onChange={(e) => setAgentEmailInput(e.target.value)}
                        placeholder="e.g. agent@example.com"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Notes / Remarks */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Notes / Remarks (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={agentNotesInput}
                    onChange={(e) => setAgentNotesInput(e.target.value)}
                    placeholder="e.g. Regional distribution agent for Jinja branch, weekly deliveries on Tuesday"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCancelAgentForm}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-sm transition active:scale-[0.98] flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{editingAgentId ? 'Update Agent' : 'Save Agent'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Search Bar */}
            {yearFilteredAgents.length > 0 && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={agentSearchQuery}
                  onChange={(e) => setAgentSearchQuery(e.target.value)}
                  placeholder="Search agents by name, shop, address, or contact..."
                  className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                {agentSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setAgentSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Agent Cards List */}
            {agents.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-dashed border-sky-200 dark:border-slate-800 shadow-xs space-y-2.5">
                <div className="w-12 h-12 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 mx-auto flex items-center justify-center">
                  <Briefcase className="w-6 h-6" />
                </div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {t('no_agents_added', business?.language)}
                </h4>
                <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                  {t('no_agents_sub', business?.language)}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddAgentForm(true)}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-sm transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('add_first_agent', business?.language)}</span>
                </button>
              </div>
            ) : filteredAgents.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 text-center border border-slate-100 dark:border-slate-800 text-xs text-slate-500 space-y-2">
                {yearFilteredAgents.length === 0 && agentYearFilter !== 'all' ? (
                  <>
                    <p className="font-bold text-slate-700 dark:text-slate-200">
                      No agents recorded for {agentYearFilter}
                    </p>
                    <button
                      type="button"
                      onClick={() => setAgentYearFilter('all')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-sm transition"
                    >
                      Show All Years
                    </button>
                  </>
                ) : (
                  <p>No agents found matching "{agentSearchQuery}"</p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5">
                {filteredAgents.map((agent, index) => {
                  const initials =
                    agent.agentName
                      .split(' ')
                      .map((p) => p[0])
                      .filter(Boolean)
                      .slice(0, 2)
                      .join('')
                      .toUpperCase() || 'A';

                  const cleanPhone = agent.contact.replace(/[^\d+]/g, '');

                  return (
                    <React.Fragment key={agent.id}>
                      <div
                        className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 shadow-xs border border-sky-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-sky-300 dark:hover:border-slate-700 transition"
                      >
                      <div className="flex items-start sm:items-center gap-3">
                        {agent.profilePic ? (
                          <img
                            src={agent.profilePic}
                            alt={agent.agentName}
                            className="w-10 h-10 rounded-full object-cover ring-2 ring-sky-500/20 shadow-xs shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-sky-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                            {initials}
                          </div>
                        )}

                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs font-black text-slate-800 dark:text-white truncate">
                              {agent.agentName}
                            </h4>
                            {agent.shopName && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                <Store className="w-3 h-3 text-sky-500 shrink-0" />
                                <span className="truncate max-w-[150px]">{agent.shopName}</span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            {/* Contact / Phone */}
                            <a
                              href={`tel:${cleanPhone}`}
                              className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold hover:underline"
                              title="Call agent"
                            >
                              <Phone className="w-3 h-3 text-sky-500 shrink-0" />
                              <span>{agent.contact}</span>
                            </a>

                            {/* Address / Location */}
                            {agent.address && (
                              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium">
                                <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                                <span className="truncate max-w-[200px]">{agent.address}</span>
                              </span>
                            )}

                            {/* Email if any */}
                            {agent.email && (
                              <span className="inline-flex items-center gap-1 text-slate-400 text-[10px]">
                                <Mail className="w-3 h-3 shrink-0" />
                                <span className="truncate max-w-[150px]">{agent.email}</span>
                              </span>
                            )}
                          </div>

                          {agent.notes && (
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 italic pt-0.5 truncate max-w-md">
                              Note: {agent.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Agent Quick Actions */}
                      <div className="flex items-center gap-1.5 self-end sm:self-center border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100 dark:border-slate-800 shrink-0">
                        {/* Manage Agent Button */}
                        <button
                          type="button"
                          id={`btn-manage-agent-${agent.id}`}
                          onClick={() => setManagingAgent(agent)}
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-sky-700 hover:from-indigo-700 hover:to-sky-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition active:scale-95 cursor-pointer shrink-0"
                          title="Manage items taken, prices, cash paid & remaining balance"
                        >
                          <Briefcase className="w-3.5 h-3.5" />
                          <span>Manage {agent.agentName ? agent.agentName.trim().split(/\s+/)[0] : 'Agent'}</span>
                        </button>

                        {/* Call Button */}
                        <a
                          href={`tel:${cleanPhone}`}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                          title="Call agent"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                        </a>

                        {/* WhatsApp Button */}
                        <a
                          href={`https://wa.me/${cleanPhone.replace('+', '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                          title="WhatsApp message"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>

                        {/* Edit Agent */}
                        <button
                          type="button"
                          onClick={() => handleEditAgent(agent)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                          title="Edit agent details"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {/* Delete Agent */}
                        <button
                          type="button"
                          onClick={() => handleDeleteAgent(agent.id, agent.agentName)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                          title="Delete agent"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {(index + 1) % 6 === 0 && (
                      <div key={`inline-admob-agent-${agent.id}`} className="py-1">
                        <AdMobNativeAd
                          context="inventory"
                          variant="in-feed"
                          unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                        />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 7B: WORKERS TAB (Top-level Staff Directory)                  */}
        {/* ==================================================================== */}
        {currentCategory === 'people' && activeTab === 'workers' && isTabAllowedForActor('workers') && (
          <div className="space-y-3 animate-fadeIn pb-8">
            {/* Header Title & Actions Card */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-slate-900 rounded-2xl px-4 py-3.5 shadow-sm border border-sky-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-wider">
                      {t('staff_list_title', business?.language)}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                      {yearFilteredWorkers.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('manage_staff_sub', business?.language)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  id="btn-export-workers-pdf"
                  type="button"
                  onClick={() => handleExportReport('workers')}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition shadow-sm border border-slate-200/60 dark:border-slate-700"
                  title="Export Staff Directory PDF"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span className="hidden sm:inline">{t('export_pdf', business?.language)}</span>
                </button>

                <button
                  id="btn-export-workers-photo"
                  type="button"
                  onClick={() => handleSaveReportPhoto('workers')}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition shadow-sm border border-slate-200/60 dark:border-slate-700"
                  title="Save Staff Directory as Image"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden sm:inline">{t('save_photo', business?.language)}</span>
                </button>

                <button
                  id="btn-toggle-add-worker"
                  type="button"
                  onClick={() => {
                    if (showAddWorkerForm) {
                      handleCancelWorkerForm();
                    } else {
                      setShowAddWorkerForm(true);
                    }
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-sm ${
                    showAddWorkerForm
                      ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300'
                      : 'bg-[#0E6A33] hover:bg-[#0B592B] text-white shadow-emerald-900/15'
                  }`}
                >
                  {showAddWorkerForm ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>{t('close', business?.language)}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('add_staff', business?.language)}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <YearFilterBar
              id="workers-year-filter"
              selectedYear={workerYearFilter}
              years={availableInventoryYears}
              onChange={handleGlobalYearChange}
            />

            {/* Micro Stats Strip */}
            {yearFilteredWorkers.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 shadow-sm border border-sky-100 dark:border-slate-800 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block leading-tight">Total Staff</span>
                    <span className="text-sm font-extrabold text-slate-800 dark:text-white leading-tight block truncate">
                      {yearFilteredWorkers.length}
                    </span>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl p-2.5 sm:p-3 shadow-sm border border-sky-100 dark:border-slate-800 flex items-center gap-2.5 sm:gap-3">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold shrink-0">
                    <DollarSign className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block leading-tight">Total Accrued</span>
                    {(() => {
                      const val = workerPayrollTotals.totalAccrued.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                      return (
                        <span className={`font-extrabold text-slate-800 dark:text-white leading-tight block tabular-nums break-words ${getResponsiveMoneySizeClass(`${currency} ${val}`, 'strip')}`}>
                          {currency} <span className="whitespace-nowrap">{val}</span>
                        </span>
                      );
                    })()}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl p-2.5 sm:p-3 shadow-sm border border-emerald-100 dark:border-slate-800 flex items-center gap-2.5 sm:gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block leading-tight">Total Paid</span>
                    {(() => {
                      const val = workerPayrollTotals.totalPaid.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                      return (
                        <span className={`font-extrabold text-emerald-600 dark:text-emerald-400 leading-tight block tabular-nums break-words ${getResponsiveMoneySizeClass(`${currency} ${val}`, 'strip')}`}>
                          {currency} <span className="whitespace-nowrap">{val}</span>
                        </span>
                      );
                    })()}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl p-2.5 sm:p-3 shadow-sm border border-amber-100 dark:border-slate-800 flex items-center gap-2.5 sm:gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block leading-tight">Balance Due</span>
                    {(() => {
                      const val = workerPayrollTotals.totalBalance.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                      return (
                        <span className={`font-extrabold text-amber-600 dark:text-amber-400 leading-tight block tabular-nums break-words ${getResponsiveMoneySizeClass(`${currency} ${val}`, 'strip')}`}>
                          {currency} <span className="whitespace-nowrap">{val}</span>
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* ADD / EDIT WORKER FORM CARD */}
            {showAddWorkerForm && (
              <form
                onSubmit={handleSaveWorker}
                className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 shadow-lg border border-sky-200 dark:border-slate-800 space-y-4 animate-scaleUp"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <h4 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-sky-600" />
                    {editingWorkerId
                      ? (isServicesMode ? 'Edit Worker Profile' : 'Edit Staff Profile')
                      : (isServicesMode ? 'Add New Worker' : 'Add New Staff Member')}
                  </h4>
                  <button
                    type="button"
                    onClick={handleCancelWorkerForm}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Worker Profile Picture Upload Card */}
                <div className="flex flex-col sm:flex-row items-center gap-3.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                  <div className="relative group shrink-0">
                    {workerProfilePic ? (
                      <img
                        src={workerProfilePic}
                        alt="Staff preview"
                        className="w-16 h-16 rounded-2xl object-cover ring-2 ring-sky-500/30 shadow-xs"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-sky-50 to-indigo-100 dark:from-slate-800 dark:to-slate-700 border border-dashed border-sky-300 dark:border-slate-600 flex flex-col items-center justify-center text-slate-400">
                        <User className="w-6 h-6 text-slate-400" />
                      </div>
                    )}
                    {isUploadingWorkerPic && (
                      <div className="absolute inset-0 bg-black/40 rounded-2xl flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-white animate-spin" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 text-center sm:text-left space-y-1">
                    <div className="text-xs font-bold text-slate-800 dark:text-white flex items-center justify-center sm:justify-start gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-sky-500" />
                      <span>Staff Profile Picture</span>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      {isDriveConnected
                        ? 'Compressed automatically and backed up to your Google Drive'
                        : 'Connect Google Drive first to upload & save staff photos'}
                    </p>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                      <input
                        ref={workerFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleWorkerPhotoUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => handleOpenGatedPhotoPicker('staff member', 'worker')}
                        disabled={isUploadingWorkerPic}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-[0.98] shadow-2xs"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{workerProfilePic ? 'Change Photo' : 'Upload Photo'}</span>
                      </button>

                      {!isDriveConnected && (
                        <button
                          type="button"
                          disabled={isConnectingDrive}
                          onClick={() => {
                            setPendingPhotoTarget('worker');
                            handleConnectDriveFromPhotoPrompt();
                          }}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-[0.98] shadow-2xs"
                        >
                          {isConnectingDrive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cloud className="w-3.5 h-3.5" />}
                          <span>Connect Google Drive</span>
                        </button>
                      )}

                      {workerProfilePic && (
                        <button
                          type="button"
                          onClick={() => setWorkerProfilePic(undefined)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-900/40 dark:hover:text-rose-300 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1 transition"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Worker Name */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      {isServicesMode ? 'Worker Name' : 'Staff Name'} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={workerNameInput}
                        onChange={(e) => setWorkerNameInput(e.target.value)}
                        placeholder="e.g. John Mukasa"
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  {/* Role / Job Title */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Role / Job Title
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={workerRoleInput}
                        onChange={(e) => setWorkerRoleInput(e.target.value)}
                        placeholder={
                          isSchoolMode
                            ? 'e.g. Teacher, Bursar, Secretary, Matron, Cleaner'
                            : isServicesMode
                              ? 'e.g. Stylist, Technician, Cleaner, Receptionist'
                              : 'e.g. Cashier, Sales Rep, Storekeeper'
                        }
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  {/* Phone / Contact */}
                  <div>
                    <PhoneInputField
                      id="input-worker-phone"
                      label="Phone Number"
                      required
                      value={workerPhoneInput}
                      onChange={(val) => setWorkerPhoneInput(val)}
                      placeholder="772 123 456"
                    />
                  </div>

                  {/* Email */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Staff Login Email <span className="text-slate-400 font-normal">(For Staff Login)</span>
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        value={workerEmailInput}
                        onChange={(e) => setWorkerEmailInput(e.target.value)}
                        placeholder="e.g. john@quickmart.ug"
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  {/* National ID / NIN */}
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      National ID / NIN Number <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={workerNinInput}
                        onChange={(e) => setWorkerNinInput(e.target.value)}
                        placeholder="e.g. CM95012345678A"
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <IdCard className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  {/* Home Address */}
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Home Address / Residence
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={workerAddressInput}
                        onChange={(e) => setWorkerAddressInput(e.target.value)}
                        placeholder="e.g. Plot 14 Ntinda Road, House 8, Kampala"
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  {/* Day Started Working */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Day Started Working
                    </label>
                    <div className="relative">
                      <input
                        type="date"
                        value={workerStartDateInput}
                        onChange={(e) => setWorkerStartDateInput(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>

                  {/* Salary Amount & Period */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      {isServicesMode ? 'Wages/Salary Payment Cycle' : `Salary (${currency}) & Payment Cycle`}
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={workerSalaryInput}
                          onChange={(e) => setWorkerSalaryInput(e.target.value)}
                          placeholder="e.g. 500000"
                          className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                        <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      </div>
                      <select
                        value={workerSalaryPeriod}
                        onChange={(e) => setWorkerSalaryPeriod(e.target.value as 'monthly' | 'weekly' | 'daily')}
                        className="py-2 px-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        <option value="monthly">Per Month</option>
                        <option value="weekly">Per Week</option>
                        <option value="daily">Per Day</option>
                      </select>
                    </div>
                  </div>

                  {/* Live Auto-Accrued Salary Preview */}
                  {(parseFloat(workerSalaryInput) > 0 || workerStartDateInput) && (() => {
                    const preview = computeStaffAccruedSalary(
                      {
                        salary: parseFloat(workerSalaryInput) || 0,
                        salaryPeriod: workerSalaryPeriod,
                        startDate: workerStartDateInput || undefined,
                      },
                      currency
                    );
                    return (
                      <div className="sm:col-span-2 px-3 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-semibold">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Auto-Accrued Salary ({preview.cycleSummaryLabel}):
                          </span>
                        </div>
                        <span className="font-black text-emerald-700 dark:text-emerald-300">
                          {currency} {preview.accruedBaseSalary.toLocaleString()}
                        </span>
                      </div>
                    );
                  })()}

                  {/* Working Days */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Days Supposed to Work
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={workerWorkDaysInput}
                        onChange={(e) => setWorkerWorkDaysInput(e.target.value)}
                        placeholder="e.g. Monday - Saturday"
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <CalendarDays className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                    {/* Quick preset pills */}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {['Mon - Sat', 'Mon - Fri', 'All 7 Days', 'Weekends Only'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setWorkerWorkDaysInput(preset)}
                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 hover:text-sky-700 dark:hover:bg-slate-700 text-[10px] text-slate-600 dark:text-slate-400 font-medium transition"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Working Hours / Time */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Time / Hours Supposed to Work
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={workerWorkHoursInput}
                        onChange={(e) => setWorkerWorkHoursInput(e.target.value)}
                        placeholder="e.g. 8:00 AM - 5:00 PM"
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                    {/* Quick preset pills */}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {['8:00 AM - 5:00 PM', '8:30 AM - 6:00 PM', '9:00 AM - 8:00 PM', 'Day Shift', 'Night Shift'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setWorkerWorkHoursInput(preset)}
                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 hover:text-sky-700 dark:hover:bg-slate-700 text-[10px] text-slate-600 dark:text-slate-400 font-medium transition"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Additional Notes */}
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Notes & Responsibilities <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={workerNotesInput}
                      onChange={(e) => setWorkerNotesInput(e.target.value)}
                      placeholder="e.g. Next of kin contact, assigned to counter 1, keyholder"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
                    />
                  </div>

                  {/* Brivu Access, Role Preset & Staff Login Credentials (All Business Types) */}
                  <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
                        <span>
                          {isHotelMode
                            ? 'Worker Access, Branch & Attendant Routing'
                            : 'Brivu Login & Staff Access Setup'}
                        </span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={workerIsActiveInput}
                          onChange={(e) => setWorkerIsActiveInput(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>{workerIsActiveInput ? 'Active' : 'Suspended'}</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className={`space-y-1 ${!isHotelMode ? 'sm:col-span-2' : ''}`}>
                        <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">
                          Role Preset
                        </label>
                        <select
                          value={workerRolePreset}
                          onChange={(e) => {
                            const presetKey = e.target.value;
                            setWorkerRolePreset(presetKey);
                            if (presetKey) {
                              if (isHotelMode) {
                                const matched = WORKER_ROLE_PRESETS.find((p) => p === presetKey);
                                if (matched) {
                                  if (!workerRoleInput.trim()) setWorkerRoleInput(matched);
                                  setWorkerOrderPermissions(getRolePresetPermissions(matched));
                                  const lower = matched.toLowerCase();
                                  if (
                                    lower.includes('cashier') ||
                                    lower.includes('manager') ||
                                    lower.includes('attendant') ||
                                    lower.includes('reception')
                                  ) {
                                    setWorkerIsAttendantInput(true);
                                  }
                                }
                              } else {
                                const matched = GENERAL_WORKER_ROLE_PRESETS.find((p) => p === presetKey);
                                if (matched) {
                                  if (!workerRoleInput.trim()) setWorkerRoleInput(matched);
                                  const preset = getGeneralRolePreset(matched, business?.businessType);
                                  setWorkerOrderPermissions(preset.permissions);
                                  setWorkerAllowedPages(preset.allowedPages);
                                  setWorkerQrPermissions(preset.qrPermissions);
                                }
                              }
                            }
                          }}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-white"
                        >
                          <option value="">Custom Permissions</option>
                          {(isHotelMode ? WORKER_ROLE_PRESETS : GENERAL_WORKER_ROLE_PRESETS).map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      </div>

                      {isHotelMode && (
                        <>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">
                              Assigned Branch
                            </label>
                            <select
                              value={workerBranchIdInput}
                              onChange={(e) => setWorkerBranchIdInput(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-white"
                            >
                              <option value="">Main / All Branches</option>
                              {branches.map((b) => (
                                <option key={b.id} value={b.id}>{b.name}</option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">
                              Designated Cashier / Attendant
                            </label>
                            <select
                              value={workerDefaultAttendantIdInput}
                              onChange={(e) => setWorkerDefaultAttendantIdInput(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-white"
                            >
                              <option value="">None (Use Broadcast / Manual)</option>
                              {workers
                                .filter((w) => w.id !== editingWorkerId && w.isActive !== false)
                                .map((w) => (
                                  <option key={w.id} value={w.id}>
                                    {w.name}{w.role ? ` (${w.role})` : ''}
                                  </option>
                                ))}
                            </select>
                          </div>

                          <div className="flex items-end pb-1">
                            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={workerIsAttendantInput}
                                onChange={(e) => setWorkerIsAttendantInput(e.target.checked)}
                                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                              />
                              <span>Can receive orders as Cashier / Attendant</span>
                            </label>
                          </div>
                        </>
                      )}

                      {(() => {
                        const editingWorkerRecord = editingWorkerId
                          ? workers.find((w) => w.id === editingWorkerId)
                          : undefined;
                        return (
                          <>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1">
                                <span>
                                  Device Login Password {editingWorkerRecord?.passwordConfigured ? '' : '(Optional)'}
                                </span>
                                {editingWorkerRecord?.passwordConfigured && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 text-[9px] font-extrabold normal-case">
                                    Saved in Cloud
                                  </span>
                                )}
                              </label>
                              <input
                                type="password"
                                value={workerLoginPasswordInput}
                                onChange={(e) => setWorkerLoginPasswordInput(e.target.value)}
                                placeholder={
                                  editingWorkerRecord?.passwordConfigured
                                    ? '•••••• (Saved — enter new to change)'
                                    : 'Min 4 chars for staff login'
                                }
                                minLength={workerLoginPasswordInput ? 4 : undefined}
                                maxLength={128}
                                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-white"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1">
                                <span>Quick Staff PIN (4-8 digits)</span>
                                {editingWorkerRecord?.hasPinConfigured && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 text-[9px] font-extrabold normal-case">
                                    Saved in Cloud
                                  </span>
                                )}
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={workerLoginPinInput}
                                onChange={(e) => setWorkerLoginPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
                                placeholder={
                                  editingWorkerRecord?.hasPinConfigured
                                    ? '•••• (Saved — enter new to change)'
                                    : 'e.g. 1234'
                                }
                                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-slate-800 dark:text-white"
                              />
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Visible Pages After Login + QR Code Permissions (All Business Types) */}
                  <div className="sm:col-span-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                        <LayoutGrid className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Visible Brivu Pages After Login &amp; QR Code Access</span>
                      </span>
                      <div className="flex items-center gap-2 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => {
                            setWorkerAllowedPages(getDefaultWorkerAllowedPages(business?.businessType));
                            setWorkerQrPermissions({ ...DEFAULT_WORKER_QR_PERMISSIONS });
                          }}
                          className="text-slate-500 hover:underline cursor-pointer"
                        >
                          {isHotelMode ? 'Orders Only' : 'Default Pages'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWorkerAllowedPages({
                              ...FULL_OWNER_ALLOWED_PAGES,
                              orders: isHotelMode,
                              services: isHotelMode,
                            });
                            setWorkerQrPermissions({ ...FULL_QR_ACCESS_PERMISSIONS });
                          }}
                          className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Allow All Pages
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {getWorkerPageOptionsForBusiness(business?.businessType).map((pageOpt) => {
                        const enabled = Boolean(workerAllowedPages[pageOpt.key]);
                        return (
                          <button
                            key={pageOpt.key}
                            type="button"
                            onClick={() => {
                              const nextEnabled = !enabled;
                              setWorkerAllowedPages((prev) => ({
                                ...prev,
                                [pageOpt.key]: nextEnabled,
                              }));
                              if (pageOpt.key === 'qrHosting') {
                                setWorkerQrPermissions(
                                  nextEnabled ? { ...FULL_QR_ACCESS_PERMISSIONS } : { ...DEFAULT_WORKER_QR_PERMISSIONS }
                                );
                              }
                            }}
                            className={`px-2.5 py-2 rounded-xl border text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                              enabled
                                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-slate-900 dark:text-white'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            <span className="text-[11px] font-bold truncate">{pageOpt.label}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shrink-0 ${
                                enabled
                                  ? 'bg-[#0E6A33] text-white'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {enabled ? 'ON' : 'OFF'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {workerAllowedPages.qrHosting && (
                      <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                            <Scan className="w-3.5 h-3.5 text-emerald-600" />
                            <span>QR Code Permissions (Upload, Edit &amp; Delete)</span>
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                            <button
                              type="button"
                              onClick={() => setWorkerQrPermissions({ ...FULL_QR_ACCESS_PERMISSIONS })}
                              className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                            >
                              Full QR Access
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setWorkerQrPermissions({
                                  viewQrSection: true,
                                  uploadQrPhotosAndItems: true,
                                  editQrPhotosAndItems: true,
                                  deleteQrPhotosAndItems: false,
                                })
                              }
                              className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              Upload &amp; Edit (No Delete)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setWorkerQrPermissions({
                                  viewQrSection: true,
                                  uploadQrPhotosAndItems: true,
                                  editQrPhotosAndItems: false,
                                  deleteQrPhotosAndItems: false,
                                })
                              }
                              className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              Upload Only
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {QR_PERMISSION_OPTIONS.map((opt) => {
                            const enabled = Boolean(workerQrPermissions[opt.key]);
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() =>
                                  setWorkerQrPermissions((prev) => ({
                                    ...prev,
                                    [opt.key]: opt.key === 'viewQrSection' ? true : !prev[opt.key],
                                  }))
                                }
                                className={`px-2.5 py-2 rounded-xl border text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                                  enabled
                                    ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-slate-900 dark:text-white'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                <div className="min-w-0">
                                  <span className="text-[11px] font-bold block truncate">{opt.label}</span>
                                  <span className="text-[9.5px] text-slate-500 dark:text-slate-400 block truncate">
                                    {opt.description}
                                  </span>
                                </div>
                                <span
                                  className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shrink-0 ${
                                    enabled
                                      ? 'bg-[#0E6A33] text-white'
                                      : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                  }`}
                                >
                                  {enabled ? 'ALLOW' : 'DENY'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Hospitality Guest Management Permissions */}
                  {isHotelMode && (
                    <div className="sm:col-span-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-sky-600" />
                          <span>Guest Management Permissions</span>
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          Tap to allow or restrict
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {GUEST_PERMISSION_OPTIONS.map((opt) => {
                          const enabled = Boolean(workerGuestPermissions[opt.key]);
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() =>
                                setWorkerGuestPermissions((prev) => ({
                                  ...prev,
                                  [opt.key]: !prev[opt.key],
                                }))
                              }
                              className={`px-2.5 py-2 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                                enabled
                                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-slate-900 dark:text-white'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <span className="text-[11px] font-bold truncate">{opt.label}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shrink-0 ${
                                  enabled
                                    ? 'bg-[#0E6A33] text-white'
                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {enabled ? 'ALLOW' : 'OFF'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Orders Permissions (Hospitality) OR Brivu Record Permissions (All Other Businesses) */}
                  {isHotelMode ? (
                    <div className="sm:col-span-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                          <ClipboardList className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Orders Management Permissions</span>
                        </span>
                        <div className="flex items-center gap-2 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => setWorkerOrderPermissions({ ...FULL_OWNER_ORDER_PERMISSIONS })}
                            className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Allow All
                          </button>
                          <button
                            type="button"
                            onClick={() => setWorkerOrderPermissions({ ...DEFAULT_STAFF_ORDER_PERMISSIONS })}
                            className="text-slate-500 hover:underline cursor-pointer"
                          >
                            Reset Default
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {ORDER_PERMISSION_OPTIONS.map((opt) => {
                          const enabled = Boolean(workerOrderPermissions[opt.key]);
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() =>
                                setWorkerOrderPermissions((prev) => ({
                                  ...prev,
                                  [opt.key]: !prev[opt.key],
                                }))
                              }
                              className={`px-2.5 py-2 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                                enabled
                                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-slate-900 dark:text-white'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <span className="text-[11px] font-bold truncate">{opt.label}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shrink-0 ${
                                  enabled
                                    ? 'bg-[#0E6A33] text-white'
                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {enabled ? 'ALLOW' : 'OFF'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="sm:col-span-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                          <ClipboardList className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Brivu Record Permissions (Add, Edit &amp; Delete)</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() =>
                              setWorkerOrderPermissions({
                                ...FULL_OWNER_ORDER_PERMISSIONS,
                                deleteOrders: false,
                                deleteStock: false,
                                deleteStaff: false,
                                deleteGuests: false,
                                deleteSales: false,
                                deleteDebts: false,
                                deleteFacilities: false,
                                deleteReceipts: false,
                                deleteExpenses: false,
                                deleteShoppingList: false,
                                deleteSectorRecords: false,
                              })
                            }
                            className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                          >
                            Add &amp; Edit (No Delete)
                          </button>
                          <button
                            type="button"
                            onClick={() => setWorkerOrderPermissions({ ...FULL_OWNER_ORDER_PERMISSIONS })}
                            className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            Allow All (incl. Delete)
                          </button>
                          <button
                            type="button"
                            onClick={() => setWorkerOrderPermissions({ ...DEFAULT_STAFF_ORDER_PERMISSIONS })}
                            className="text-slate-500 hover:underline cursor-pointer"
                          >
                            Reset Default
                          </button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {GENERAL_PERMISSION_GROUPS.map((group) => (
                          <div key={group.id} className="space-y-1">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              {group.title}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {group.permissions.map((opt) => {
                                const enabled = Boolean(workerOrderPermissions[opt.key]);
                                return (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() =>
                                      setWorkerOrderPermissions((prev) => ({
                                        ...prev,
                                        [opt.key]: !prev[opt.key],
                                      }))
                                    }
                                    className={`px-2.5 py-2 rounded-xl border text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                                      enabled
                                        ? opt.isDanger
                                          ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-slate-900 dark:text-white'
                                          : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-slate-900 dark:text-white'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <span className="text-[11px] font-bold block truncate">{opt.label}</span>
                                      <span className="text-[9.5px] text-slate-500 dark:text-slate-400 block truncate">
                                        {opt.description}
                                      </span>
                                    </div>
                                    <span
                                      className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shrink-0 ${
                                        enabled
                                          ? opt.isDanger
                                            ? 'bg-amber-600 text-white'
                                            : 'bg-[#0E6A33] text-white'
                                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                      }`}
                                    >
                                      {enabled ? 'ALLOW' : 'OFF'}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handleCancelWorkerForm}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingWorker}
                    className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-sky-600/20 transition active:scale-95"
                  >
                    {isSavingWorker ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isSavingWorker
                        ? 'Saving to Cloudflare...'
                        : editingWorkerId
                        ? (isServicesMode ? 'Update Worker' : 'Update Staff Member')
                        : (isServicesMode ? 'Save Worker' : 'Save Staff Member')}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {/* SEARCH INPUT */}
            <div className="relative">
              <input
                id="search-workers-input"
                type="text"
                value={workerSearchQuery}
                onChange={(e) => setWorkerSearchQuery(e.target.value)}
                placeholder="Search staff by name, phone, address, schedule or role..."
                className="w-full pl-9 pr-8 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 shadow-sm"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              {workerSearchQuery && (
                <button
                  type="button"
                  onClick={() => setWorkerSearchQuery('')}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* WORKERS LIST */}
            {filteredWorkers.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 mx-auto flex items-center justify-center">
                  <UserCheck className="w-6 h-6" />
                </div>
                {workers.length > 0 && yearFilteredWorkers.length === 0 && workerYearFilter !== 'all' ? (
                  <>
                    <div>
                      <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                        No staff recorded for {workerYearFilter}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                        Switch to All Years or select another year to see all staff members.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWorkerYearFilter('all')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold shadow-sm transition"
                    >
                      Show All Years
                    </button>
                  </>
                ) : (
                  <>
                    <div>
                      <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                        {workerSearchQuery ? 'No staff match your search' : t('no_staff_registered', business?.language)}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                        {workerSearchQuery
                          ? 'Try searching with different keywords.'
                          : t('no_staff_sub', business?.language)}
                      </p>
                    </div>
                    {!workerSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setShowAddWorkerForm(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold shadow-sm transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t('add_first_staff', business?.language)}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredWorkers.map((worker, index) => {
                  const cleanPhone = worker.phone ? worker.phone.replace(/[^0-9+]/g, '') : '';
                  const initials = worker.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()
                    .substring(0, 2);

                  const periodLabel =
                    worker.salaryPeriod === 'daily'
                      ? '/ day'
                      : worker.salaryPeriod === 'weekly'
                      ? '/ week'
                      : '/ month';

                  const isExpanded = !!expandedWorkerIds[worker.id];
                  const payroll = workerPayrollMap.get(worker.id);

                  return (
                    <React.Fragment key={worker.id}>
                      <div
                        className="bg-white dark:bg-slate-900 rounded-2xl p-3 sm:p-3.5 shadow-sm border border-slate-100 dark:border-slate-800 hover:border-sky-200 dark:hover:border-slate-700 transition space-y-2.5"
                      >
                      {/* Top Row (Required Info Only): Avatar, Name, Role & More Info Toggle */}
                      <div className="flex items-center justify-between gap-2.5">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => toggleWorkerExpand(worker.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleWorkerExpand(worker.id);
                            }
                          }}
                          className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 cursor-pointer text-left"
                        >
                          {worker.profilePic ? (
                            <img
                              src={worker.profilePic}
                              alt={worker.name}
                              className="w-10 h-10 rounded-2xl object-cover ring-2 ring-sky-500/20 shadow-sm shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-600 to-sky-400 text-white flex items-center justify-center font-black text-sm shadow-sm shrink-0">
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug break-words">
                              {worker.name}
                            </h4>
                            {worker.role && (
                              <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                                {worker.role}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleWorkerExpand(worker.id)}
                          className="py-1.5 px-2.5 sm:px-3 rounded-xl bg-slate-50 hover:bg-sky-50 dark:bg-slate-800/60 dark:hover:bg-slate-800 text-slate-600 hover:text-sky-600 dark:text-slate-300 dark:hover:text-sky-400 text-xs font-bold flex items-center gap-1.5 transition border border-slate-200/60 dark:border-slate-700/60 shrink-0 cursor-pointer"
                        >
                          <Info className="w-3.5 h-3.5 text-sky-500" />
                          <span>{isExpanded ? 'Hide Info' : 'More Info'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </button>
                      </div>

                      {/* Expandable Details Section */}
                      {isExpanded && (
                        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 animate-fadeIn">
                          {/* Login Status & Quick Actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(worker.passwordConfigured || worker.hasPinConfigured) && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 text-[9.5px] font-extrabold shrink-0">
                                  {worker.passwordConfigured && worker.hasPinConfigured
                                    ? '✓ Password & PIN Saved'
                                    : worker.passwordConfigured
                                    ? '✓ Password Saved'
                                    : '✓ PIN Saved'}
                                </span>
                              )}
                            </div>

                            {/* Quick Actions */}
                            <div className="flex items-center gap-1.5 ml-auto shrink-0">
                              {/* Brivu Permissions & Login Quick Button */}
                              {actorCtx.isOwner && (
                                <button
                                  type="button"
                                  id={`btn-worker-permissions-${worker.id}`}
                                  onClick={() => {
                                    setManagedWorkerInitialTab('order_access');
                                    setManagedWorker(worker);
                                  }}
                                  className="p-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-[#0E6A33] dark:text-emerald-400 transition cursor-pointer"
                                  title="Brivu Permissions & Staff Login"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* Manage Attendance Quick Icon Button */}
                              <button
                                type="button"
                                id={`btn-worker-quick-attendance-${worker.id}`}
                                onClick={() => {
                                  setManagedWorkerInitialTab('manage_attendance');
                                  setManagedWorker(worker);
                                }}
                                className="p-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 text-sky-600 dark:text-sky-400 transition cursor-pointer"
                                title="Attendance Management"
                              >
                                <CalendarCheck className="w-3.5 h-3.5" />
                              </button>

                              {/* Call Button */}
                              {cleanPhone && (
                                <a
                                  href={`tel:${cleanPhone}`}
                                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                                  title="Call staff member"
                                >
                                  <PhoneCall className="w-3.5 h-3.5" />
                                </a>
                              )}

                              {/* WhatsApp Button */}
                              {cleanPhone && (
                                <a
                                  href={`https://wa.me/${cleanPhone.replace('+', '')}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                                  title="WhatsApp message"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              )}

                              {/* Edit Staff */}
                              {(actorCtx.isOwner || actorCtx.permissions.manageWorkers) && (
                                <button
                                  type="button"
                                  onClick={() => handleEditWorker(worker)}
                                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                                  title="Edit staff details"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* Delete Staff */}
                              {(actorCtx.isOwner || actorCtx.permissions.deleteStaff) && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWorker(worker.id, worker.name)}
                                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                                  title="Delete staff member"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Accrued Salary, Paid Amount & Balance Due Strip */}
                          {payroll && (
                            <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 p-2.5 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                                <span className="font-semibold">
                                  Rate: {currency} {(worker.salary || 0).toLocaleString()} {periodLabel}
                                  {payroll.startDateStr ? ` • Started ${payroll.startDateStr}` : ''}
                                </span>
                                <span className="font-bold text-sky-700 dark:text-sky-300">
                                  {payroll.cycleSummaryLabel}
                                </span>
                              </div>
                              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                                <div className="min-w-0">
                                  <span className="text-[9.5px] uppercase font-bold text-slate-400 block">Earned</span>
                                  <span className={`font-extrabold text-slate-800 dark:text-white block tabular-nums leading-tight break-words ${getResponsiveMoneySizeClass(`${currency} ${payroll.grossEarned.toLocaleString()}`, 'strip')}`}>
                                    {currency}{' '}
                                    <span className="whitespace-nowrap">{payroll.grossEarned.toLocaleString()}</span>
                                  </span>
                                </div>
                                <div className="min-w-0">
                                  <span className="text-[9.5px] uppercase font-bold text-slate-400 block">Paid Amount</span>
                                  <span className={`font-extrabold text-emerald-600 dark:text-emerald-400 block tabular-nums leading-tight break-words ${getResponsiveMoneySizeClass(`${currency} ${payroll.totalPaid.toLocaleString()}`, 'strip')}`}>
                                    {currency}{' '}
                                    <span className="whitespace-nowrap">{payroll.totalPaid.toLocaleString()}</span>
                                  </span>
                                </div>
                                <div className="min-w-0 text-right">
                                  <span className="text-[9.5px] uppercase font-bold text-slate-400 block">
                                    {payroll.overpaidAmount > 0 ? 'Overpaid' : 'Balance Due'}
                                  </span>
                                  {(() => {
                                    const dueStr = (
                                      payroll.overpaidAmount > 0
                                        ? payroll.overpaidAmount
                                        : payroll.balanceDue
                                    ).toLocaleString();
                                    return (
                                      <span
                                        className={`font-black block tabular-nums leading-tight break-words ${getResponsiveMoneySizeClass(`${currency} ${dueStr}`, 'strip')} ${
                                          payroll.balanceDue > 0
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-emerald-600 dark:text-emerald-400'
                                        }`}
                                      >
                                        {currency}{' '}
                                        <span className="whitespace-nowrap">{dueStr}</span>
                                      </span>
                                    );
                                  })()}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Action Bar: Manage Staff, Mark Paid & Brivu Permissions */}
                          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              id={`btn-worker-manage-${worker.id}`}
                              onClick={() => {
                                setManagedWorkerInitialTab('payroll');
                                setManagedWorker(worker);
                              }}
                              className="flex-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs transition active:scale-[0.98] cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5 text-white" />
                              <span>
                                Manage {worker.name ? worker.name.trim().split(/\s+/).slice(-1)[0] : 'Staff'}
                              </span>
                            </button>

                            {(actorCtx.isOwner || actorCtx.permissions.manageWorkers) && (
                              <button
                                type="button"
                                id={`btn-worker-pay-${worker.id}`}
                                onClick={() => openQuickStaffPayModal(worker)}
                                className="py-1.5 px-3 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition active:scale-[0.98] cursor-pointer"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                <span>
                                  {payroll && payroll.balanceDue > 0 ? 'Mark Paid' : 'Pay / Advance'}
                                </span>
                              </button>
                            )}

                            {actorCtx.isOwner && (
                              <button
                                type="button"
                                id={`btn-worker-access-${worker.id}`}
                                onClick={() => {
                                  setManagedWorkerInitialTab('order_access');
                                  setManagedWorker(worker);
                                }}
                                className="py-1.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition border border-emerald-200/80 dark:border-emerald-800/60 cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Permissions &amp; Login</span>
                              </button>
                            )}
                          </div>

                          {/* Contact Details (Phone, Email, NIN) */}
                          {(worker.phone || worker.email || worker.nin) && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-2.5 border border-slate-100 dark:border-slate-800">
                              {worker.phone && (
                                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-sky-500" />
                                  {worker.phone}
                                </span>
                              )}
                              {worker.email && (
                                <span className="flex items-center gap-1 text-[11px]">
                                  <Mail className="w-3 h-3 text-slate-400" />
                                  {worker.email}
                                </span>
                              )}
                              {worker.nin && (
                                <span className="flex items-center gap-1 text-[11px] bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md font-mono font-semibold border border-slate-200 dark:border-slate-700">
                                  <IdCard className="w-3 h-3 text-sky-500" />
                                  NIN: {worker.nin}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Home Address */}
                          {worker.homeAddress && (
                            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-2.5 py-1.5 border border-slate-100 dark:border-slate-800">
                              <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span className="font-medium text-[11px] truncate">
                                <strong className="text-slate-700 dark:text-slate-200">Home Address:</strong> {worker.homeAddress}
                              </span>
                            </div>
                          )}

                          {/* Bottom Grid: Salary, Start Date, Work Days, Work Time */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                            {/* Salary */}
                            <div className="bg-emerald-50/70 dark:bg-emerald-950/40 rounded-xl p-2 border border-emerald-100 dark:border-emerald-900/40">
                              <span className="text-[9.5px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block leading-tight">
                                Salary
                              </span>
                              <span className="font-extrabold text-xs text-emerald-800 dark:text-emerald-300">
                                {currency} {worker.salary ? worker.salary.toLocaleString() : '0'}{' '}
                                <span className="text-[10px] font-normal">{periodLabel}</span>
                              </span>
                            </div>

                            {/* Date Started */}
                            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2 border border-slate-100 dark:border-slate-800">
                              <span className="text-[9.5px] uppercase font-bold text-slate-400 block leading-tight flex items-center gap-1">
                                <Calendar className="w-2.5 h-2.5" /> Started Date
                              </span>
                              <span className="font-bold text-xs text-slate-800 dark:text-white">
                                {worker.startDate
                                  ? new Date(worker.startDate).toLocaleDateString('en-GB', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })
                                  : 'Not specified'}
                              </span>
                            </div>

                            {/* Working Days */}
                            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2 border border-slate-100 dark:border-slate-800">
                              <span className="text-[9.5px] uppercase font-bold text-slate-400 block leading-tight flex items-center gap-1">
                                <CalendarDays className="w-2.5 h-2.5" /> Working Days
                              </span>
                              <span className="font-bold text-xs text-slate-800 dark:text-white truncate block" title={worker.workDays || 'N/A'}>
                                {worker.workDays || 'N/A'}
                              </span>
                            </div>

                            {/* Working Hours */}
                            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2 border border-slate-100 dark:border-slate-800">
                              <span className="text-[9.5px] uppercase font-bold text-slate-400 block leading-tight flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" /> Work Hours
                              </span>
                              <span className="font-bold text-xs text-slate-800 dark:text-white truncate block" title={worker.workHours || 'N/A'}>
                                {worker.workHours || 'N/A'}
                              </span>
                            </div>
                          </div>

                          {/* Notes / Responsibilities */}
                          {worker.notes && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic bg-amber-50/50 dark:bg-amber-950/20 px-2.5 py-1.5 rounded-xl border border-amber-100 dark:border-amber-900/30">
                              <strong className="text-amber-800 dark:text-amber-300 not-italic">Note:</strong> {worker.notes}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    {(index + 1) % 6 === 0 && (
                      <div key={`inline-admob-worker-${worker.id}`} className="py-1">
                        <AdMobNativeAd
                          context="inventory"
                          variant="in-feed"
                          unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                        />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 8B: CLASSES & TEACHERS TAB (School Inventory People)       */}
        {/* ==================================================================== */}
        {currentCategory === 'people' && activeTab === 'classes' && isSchoolMode && !isWorkerMode && (
          <div className="space-y-3 animate-fadeIn pb-8">
            <SchoolClassesSection
              records={StorageService.getSectorRecords('school')}
              allTabRecords={StorageService.getSectorRecords('school')}
              yearFilter="all"
              onResetYearFilter={() => {}}
              activeSchoolTerm={'all'}
              schoolTerms={StorageService.getSchoolTerms()}
              onRecordsChanged={() => {
                setResetTick((prev: number) => prev + 1);
              }}
              showToast={(msg) => showToast(msg)}
            />
          </div>
        )}

        {/* ==================================================================== */}
        {/* SECTION 8: CLIENTS TAB (Top-level Directory in Header)               */}
        {/* ==================================================================== */}
        {currentCategory === 'people' && activeTab === 'customers' && isTabAllowedForActor('customers') && (
          isHotelMode ? (
            <GuestManagementSection
              business={activeBusiness}
              currency={currency}
              customers={customers}
              workers={workers}
              availableYears={availableInventoryYears}
              yearFilter={customerYearFilter}
              onYearFilterChange={handleGlobalYearChange}
              isDriveConnected={isDriveConnected}
              isConnectingDrive={isConnectingDrive}
              onOpenDrivePrompt={() => {
                setDrivePhotoPromptReason('guest');
                setPendingPhotoTarget(null);
              }}
              onBusinessUpdated={(updated) => {
                setActiveBusiness(updated);
                window.dispatchEvent(new CustomEvent('brivu_data_restored'));
              }}
              onDataChanged={refreshData}
              onExportPdf={() => handleExportReport('customers')}
              onExportPhoto={() => handleSaveReportPhoto('customers')}
              showToast={showToast}
              showConfirm={showConfirm}
            />
          ) : (
          <div className="space-y-3 animate-fadeIn pb-8">
            {/* Header Title & Actions Card */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-slate-900 rounded-2xl px-4 py-3.5 shadow-sm border border-sky-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-wider">
                      {isSchoolMode ? 'PARENTS DIRECTORY' : t('clients_directory', business?.language)}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                      {yearFilteredCustomers.length}
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {isSchoolMode
                      ? 'Manage parent & guardian contacts, home addresses & families'
                      : t('manage_clients_sub', business?.language)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (showAddCustomerForm) {
                      handleCancelCustomerForm();
                    } else {
                      setShowAddCustomerForm(true);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition active:scale-[0.98] ${
                    showAddCustomerForm
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                      : 'bg-[#0E6A33] hover:bg-[#0B592B] text-white'
                  }`}
                >
                  {showAddCustomerForm ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>{t('close', business?.language)}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isSchoolMode ? 'Add Parent' : t('add_client', business?.language)}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleExportReport('customers')}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center gap-1 border border-slate-200 dark:border-slate-700 transition"
                  title={isSchoolMode ? 'Export Parents List (PDF)' : 'Export Clients List (PDF)'}
                >
                  <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>{t('export', business?.language)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveReportPhoto('customers')}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center gap-1 border border-slate-200 dark:border-slate-700 transition"
                  title={isSchoolMode ? 'Save Parents List as Image' : 'Save Clients List as Image'}
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('photo', business?.language)}</span>
                </button>
              </div>
            </div>

            <YearFilterBar
              id="customers-year-filter"
              selectedYear={customerYearFilter}
              years={availableInventoryYears}
              onChange={handleGlobalYearChange}
            />

            {/* Add / Edit Client Form */}
            {showAddCustomerForm && (
              <form
                onSubmit={handleSaveCustomer}
                className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border border-sky-200 dark:border-slate-700 space-y-3 animate-fadeIn"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" />
                    {editingCustomerId
                      ? isSchoolMode
                        ? 'Edit Parent Details'
                        : 'Edit Client Details'
                      : isSchoolMode
                        ? 'Add New Parent'
                        : 'Add New Client'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelCustomerForm}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Profile Picture Upload Card */}
                <div className="flex flex-col sm:flex-row items-center gap-3.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                  <div className="relative group shrink-0">
                    {custProfilePic ? (
                      <img
                        src={custProfilePic}
                        alt={isSchoolMode ? 'Parent preview' : 'Client preview'}
                        className="w-16 h-16 rounded-2xl object-cover ring-2 ring-sky-500/30 shadow-xs"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-100 dark:from-slate-800 dark:to-slate-700 border border-dashed border-sky-300 dark:border-slate-600 flex flex-col items-center justify-center text-slate-400">
                        <User className="w-6 h-6 text-slate-400" />
                      </div>
                    )}
                    {isUploadingCustPic && (
                      <div className="absolute inset-0 bg-black/40 rounded-2xl flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-white animate-spin" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 text-center sm:text-left space-y-1">
                    <div className="text-xs font-bold text-slate-800 dark:text-white flex items-center justify-center sm:justify-start gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-sky-500" />
                      <span>{isSchoolMode ? 'Parent Profile Picture' : 'Client Profile Picture'}</span>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      {isDriveConnected
                        ? 'Compressed automatically and backed up to your Google Drive'
                        : 'Connect Google Drive first to upload & save photos'}
                    </p>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                      <input
                        ref={custFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleCustPhotoUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenGatedPhotoPicker(isSchoolMode ? 'parent' : 'client / guest', 'customer')
                        }
                        disabled={isUploadingCustPic}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-[0.98] shadow-2xs"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{custProfilePic ? 'Change Photo' : 'Upload Photo'}</span>
                      </button>

                      {!isDriveConnected && (
                        <button
                          type="button"
                          disabled={isConnectingDrive}
                          onClick={() => {
                            setPendingPhotoTarget('customer');
                            handleConnectDriveFromPhotoPrompt();
                          }}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-[0.98] shadow-2xs"
                        >
                          {isConnectingDrive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cloud className="w-3.5 h-3.5" />}
                          <span>Connect Google Drive</span>
                        </button>
                      )}

                      {custProfilePic && (
                        <button
                          type="button"
                          onClick={() => setCustProfilePic(undefined)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-900/40 dark:hover:text-rose-300 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1 transition"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Client / Parent Name */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      {isSchoolMode ? 'Parent / Guardian Name' : 'Client Name'} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={custDirectoryName}
                        onChange={(e) => setCustDirectoryName(e.target.value)}
                        placeholder={isSchoolMode ? 'e.g. Mr. Joseph Mukasa / Sarah Nakato' : 'e.g. John Doe / Sarah Namatovu'}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Client Contact / Phone */}
                  <div>
                    <PhoneInputField
                      id="input-customer-phone"
                      label="Contact / Phone"
                      required
                      value={customerContact}
                      onChange={(val) => setCustomerContact(val)}
                      placeholder="700 123 456"
                    />
                  </div>

                  {/* Location / Address */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Location / Town / Address
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customerLocation}
                        onChange={(e) => setCustomerLocation(e.target.value)}
                        placeholder="e.g. Kampala Road, Plot 14, Ntinda"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {/* Email (Optional) */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Email Address (Optional)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder={isSchoolMode ? 'e.g. parent@example.com' : 'e.g. client@example.com'}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Notes / Remarks */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Notes / Remarks (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder={
                      isSchoolMode
                        ? 'e.g. Mother of Sarah Nakato (Primary 6), prefers WhatsApp updates'
                        : 'e.g. Regular buyer of bulk stock, delivery on Fridays'
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCancelCustomerForm}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-sm transition active:scale-[0.98] flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {editingCustomerId
                        ? isSchoolMode
                          ? 'Update Parent'
                          : 'Update Client'
                        : isSchoolMode
                          ? 'Save Parent'
                          : 'Save Client'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {/* Search Bar */}
            {yearFilteredCustomers.length > 0 && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearchQuery}
                  onChange={(e) => setCustomerSearchQuery(e.target.value)}
                  placeholder={
                    isSchoolMode
                      ? 'Search parents by name, location, or contact...'
                      : 'Search clients by name, location, or contact...'
                  }
                  className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                {customerSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setCustomerSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Client / Parent Cards List */}
            {customers.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-dashed border-sky-200 dark:border-slate-800 shadow-xs space-y-2.5">
                <div className="w-12 h-12 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 mx-auto flex items-center justify-center">
                  <Users className="w-6 h-6" />
                </div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {isSchoolMode ? 'NO PARENTS ADDED YET' : t('no_clients_added', business?.language)}
                </h4>
                <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                  {isSchoolMode
                    ? 'Keep your parent & guardian contacts, home addresses and student family notes organized.'
                    : t('no_clients_sub', business?.language)}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddCustomerForm(true)}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-sm transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isSchoolMode ? 'Add First Parent' : t('add_first_client', business?.language)}</span>
                </button>
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 text-center border border-slate-100 dark:border-slate-800 text-xs text-slate-500 space-y-2">
                {yearFilteredCustomers.length === 0 && customerYearFilter !== 'all' ? (
                  <>
                    <p className="font-bold text-slate-700 dark:text-slate-200">
                      {isSchoolMode
                        ? `No parents recorded for ${customerYearFilter}`
                        : `No clients recorded for ${customerYearFilter}`}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCustomerYearFilter('all')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-sm transition"
                    >
                      Show All Years
                    </button>
                  </>
                ) : (
                  <p>
                    {isSchoolMode ? 'No parents' : 'No clients'} found matching "{customerSearchQuery}"
                  </p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5">
                {filteredCustomers.map((cust, index) => {
                  const initials =
                    cust.name
                      .split(' ')
                      .map((p) => p[0])
                      .filter(Boolean)
                      .slice(0, 2)
                      .join('')
                      .toUpperCase() || 'C';

                  const cleanPhone = cust.contact.replace(/[^\d+]/g, '');

                  return (
                    <React.Fragment key={cust.id}>
                      <div
                        className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 shadow-xs border border-sky-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-sky-300 dark:hover:border-slate-700 transition"
                      >
                      <div className="flex items-start sm:items-center gap-3">
                        {cust.profilePic ? (
                          <img
                            src={cust.profilePic}
                            alt={cust.name}
                            className="w-10 h-10 rounded-full object-cover ring-2 ring-sky-500/20 shadow-xs shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-sky-700 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                            {initials}
                          </div>
                        )}

                        <div className="space-y-0.5 min-w-0">
                          <h4 className="text-xs font-black text-slate-800 dark:text-white truncate">
                            {cust.name}
                          </h4>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            {/* Contact / Phone */}
                            <a
                              href={`tel:${cleanPhone}`}
                              className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold hover:underline"
                              title={isSchoolMode ? 'Call parent' : 'Call client'}
                            >
                              <Phone className="w-3 h-3 text-sky-500 shrink-0" />
                              <span>{cust.contact}</span>
                            </a>

                            {/* Location / Address */}
                            {cust.location && (
                              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium">
                                <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                                <span className="truncate max-w-[200px]">{cust.location}</span>
                              </span>
                            )}

                            {/* Email if any */}
                            {cust.email && (
                              <span className="inline-flex items-center gap-1 text-slate-400 text-[10px]">
                                <Mail className="w-3 h-3 shrink-0" />
                                <span className="truncate max-w-[150px]">{cust.email}</span>
                              </span>
                            )}
                          </div>

                          {cust.notes && (
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 italic pt-0.5 truncate max-w-md">
                              Note: {cust.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Client Quick Actions */}
                      <div className="flex items-center gap-1.5 self-end sm:self-center border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100 dark:border-slate-800 shrink-0">
                        {/* Call Button */}
                        <a
                          href={`tel:${cleanPhone}`}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                          title={isSchoolMode ? 'Call parent' : 'Call client'}
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                        </a>

                        {/* WhatsApp Button */}
                        <a
                          href={`https://wa.me/${cleanPhone.replace('+', '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                          title="WhatsApp message"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>

                        {/* Edit Client / Parent */}
                        <button
                          type="button"
                          onClick={() => handleEditCustomer(cust)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                          title={isSchoolMode ? 'Edit parent details' : 'Edit client details'}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {/* Delete Client / Parent */}
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomer(cust.id, cust.name)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                          title={isSchoolMode ? 'Delete parent' : 'Delete client'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {(index + 1) % 6 === 0 && (
                      <div key={`inline-admob-cust-${cust.id}`} className="py-1">
                        <AdMobNativeAd
                          context="inventory"
                          variant="in-feed"
                          unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                        />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
              </div>
            )}
          </div>
          )
        )}
      </div>

      {/* STUDENT FEE PAYMENT MODAL (Synced to Students) */}
      {payingStudentFeeRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
          <form
            onSubmit={handleSaveStudentFeePayment}
            className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 max-w-sm w-full space-y-4 shadow-2xl border border-emerald-100 dark:border-slate-800 animate-scaleUp"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" /> Record Fee Payment
              </h3>
              <button
                type="button"
                onClick={() => setPayingStudentFeeRecord(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-3 border border-slate-100 dark:border-slate-800 space-y-1.5">
              <div className="font-extrabold text-slate-900 dark:text-white text-sm">
                {payingStudentFeeRecord.title}
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Total Fee</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {currency} {(Number(payingStudentFeeRecord.amount) || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Already Paid</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {currency} {(Number(payingStudentFeeRecord.amountPaid) || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between text-xs pt-1 border-t border-slate-200 dark:border-slate-700">
                <span className="font-bold text-slate-600 dark:text-slate-300">Balance Due</span>
                <span className="font-mono font-extrabold text-rose-600 dark:text-rose-400">
                  {currency} {Math.max(0, (Number(payingStudentFeeRecord.amount) || 0) - (Number(payingStudentFeeRecord.amountPaid) || 0)).toLocaleString()}
                </span>
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1.5">
                Amount Paying Now ({currency})
              </label>
              <input
                type="number"
                min="0.01"
                step="any"
                required
                value={studentFeePayInput}
                onChange={(e) => setStudentFeePayInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm uppercase tracking-wider shadow-lg active:scale-[0.99] transition"
            >
              Save Payment
            </button>
          </form>
        </div>
      )}

      {/* EDIT STUDENT FEE RECORD MODAL */}
      {editingStudentFeeRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
          <form
            onSubmit={handleSaveEditedStudentFee}
            className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 max-w-sm w-full space-y-4 shadow-2xl border border-sky-100 dark:border-slate-800 animate-scaleUp"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-sky-600" /> Edit Student Fee Record
              </h3>
              <button
                type="button"
                onClick={() => setEditingStudentFeeRecord(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Student Name
                </label>
                <input
                  type="text"
                  required
                  value={editStudentFeeName}
                  onChange={(e) => setEditStudentFeeName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Class / Subtitle (Optional)
                </label>
                <input
                  type="text"
                  value={editStudentFeeClass}
                  onChange={(e) => setEditStudentFeeClass(e.target.value)}
                  placeholder="e.g. P6 B"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  School / Tuition Fee ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required={editStudentAdditionalFees.length === 0}
                  value={editStudentFeeTotal}
                  onChange={(e) => setEditStudentFeeTotal(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Paid Fees ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={editStudentFeePaid}
                  onChange={(e) => setEditStudentFeePaid(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                    Additional Fees
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditStudentAdditionalFees((prev) => [
                        ...prev,
                        {
                          id: `efee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          label: '',
                          amount: '',
                        },
                      ])
                    }
                    className="px-2 py-1 rounded-lg bg-[#EAF6EC] dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Additional Fee
                  </button>
                </div>
                {editStudentAdditionalFees.map((extra, idx) => (
                  <div key={extra.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={extra.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditStudentAdditionalFees((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                        );
                      }}
                      placeholder="e.g. Registration, Uniform"
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold"
                    />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={extra.amount}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditStudentAdditionalFees((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, amount: val } : item))
                        );
                      }}
                      placeholder="0"
                      className="w-24 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-bold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditStudentAdditionalFees((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {editStudentAdditionalFees.length > 0 && (
                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-500">Total Combined Fee</span>
                    <span className="font-mono text-[#0E6A33] dark:text-emerald-400">
                      {currency}{' '}
                      {(
                        Math.max(0, parseFloat(editStudentFeeTotal) || 0) +
                        editStudentAdditionalFees.reduce(
                          (s, f) => s + Math.max(0, parseFloat(f.amount) || 0),
                          0
                        )
                      ).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingStudentFeeRecord(null);
                  setEditStudentAdditionalFees([]);
                }}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-extrabold text-xs uppercase tracking-wider hover:bg-slate-200 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-xs uppercase tracking-wider shadow-md transition"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STUDENT PICKER MODAL */}
      {studentPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 max-w-sm w-full space-y-4 shadow-2xl border border-sky-100 dark:border-slate-800 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-[#0E6A33]" /> Pick Student from List
              </h3>
              <button
                type="button"
                onClick={() => setStudentPickerOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
              {schoolStudentRecords.length === 0 ? (
                <div className="py-6 text-center text-slate-400 text-xs">
                  No students added yet. Please add students in the Students & Fees section first.
                </div>
              ) : (
                schoolStudentRecords.map((stu) => (
                  <button
                    key={stu.id}
                    type="button"
                    onClick={() => {
                      setDebtCustomerName(stu.title || '');
                      if (stu.partyPhone) {
                        setDebtPhone(stu.partyPhone);
                      }
                      setStudentPickerOpen(false);
                      showToast(`Selected student: ${stu.title}`);
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800 transition flex items-center justify-between group"
                  >
                    <div>
                      <div className="font-extrabold text-xs text-slate-900 dark:text-white group-hover:text-[#0E6A33] dark:group-hover:text-emerald-400">
                        {stu.title}
                      </div>
                      {stu.subtitle && (
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {stu.subtitle}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] font-bold text-[#0E6A33] dark:text-emerald-400 opacity-0 group-hover:opacity-100 transition">
                      Select →
                    </span>
                  </button>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setStudentPickerOpen(false)}
              className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-extrabold text-xs uppercase tracking-wider hover:bg-slate-200 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* SETTLE DEBT / FEE MODAL */}
      {settleDebtModalOpen && debtToSettle && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 max-w-sm w-full space-y-4 shadow-2xl border border-sky-100 dark:border-slate-800 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" /> {isSchoolMode ? 'Record Fee Payment' : 'Settle Debt'}
              </h3>
              <button
                onClick={() => setSettleDebtModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-3 border border-slate-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">{isSchoolMode ? 'Student' : 'Debtor / Demanded'}</span>
              <span className="font-extrabold text-slate-900 dark:text-white text-sm">{debtToSettle.customerName}</span>
              
              {debtToSettle.paidAmount ? (
                <>
                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <span className="text-[10px] uppercase font-bold text-slate-400">{isSchoolMode ? 'Total Fee' : 'Total Demanded'}</span>
                    <span className="font-mono font-black text-slate-700 dark:text-slate-300 text-sm">
                      {currency} {debtToSettle.amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-1 pt-1">
                    <span className="text-[10px] uppercase font-bold text-slate-400">{isSchoolMode ? 'Paid Fees' : 'Already Paid'}</span>
                    <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 text-xs">
                      {currency} {debtToSettle.paidAmount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-500">{isSchoolMode ? 'Fee Balance' : 'Debt Balance'}</span>
                    <span className="font-mono font-black text-amber-600 dark:text-amber-400 text-sm">
                      {currency} {Math.max(0, debtToSettle.amount - debtToSettle.paidAmount).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] uppercase font-bold text-slate-400">{isSchoolMode ? 'Fee Balance' : 'Demanding'}</span>
                  <span className="font-mono font-black text-rose-600 dark:text-rose-400 text-sm">
                    {currency} {debtToSettle.amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">
                Payment Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSettleType('full')}
                  className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                    settleType === 'full'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Full Payment
                </button>
                <button
                  type="button"
                  onClick={() => setSettleType('partial')}
                  className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                    settleType === 'partial'
                      ? 'bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-400'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <PieChart className="w-3.5 h-3.5" /> Partial Payment
                </button>
              </div>

              {settleType === 'partial' && (
                <div className="animate-fadeIn mt-3">
                  <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block mb-1.5">
                    Enter Amount Paid ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={partialAmount}
                    onChange={(e) => setPartialAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  {parseFloat(partialAmount) > 0 && parseFloat(partialAmount) < (debtToSettle.amount - (debtToSettle.paidAmount || 0)) && (
                    <div className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-2 bg-amber-50 dark:bg-amber-950/50 p-2 rounded-lg border border-amber-100 dark:border-amber-900/50 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" /> Debt balance will be {currency} {(debtToSettle.amount - (debtToSettle.paidAmount || 0) - parseFloat(partialAmount)).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={submitDebtSettlement}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm uppercase tracking-wider shadow-lg active:scale-[0.99] transition"
            >
              Confirm Settlement
            </button>
          </div>
        </div>
      )}

      {/* RESTOCK / PURCHASE STOCK MODAL */}
      {restockModalProduct && (() => {
        const norm = normalizeProductUnits(restockModalProduct);
        const chosenUnit = norm.unitConfigs.find((u) => u.id === restockUnitId) || norm.unitConfigs[0];
        const addedBase = toBaseUnits(restockQtyInput > 0 ? restockQtyInput : 0, chosenUnit.conversionToBase);
        const newStockBase = roundStockQty(restockModalProduct.quantity + addedBase);
        const unitCostNum = parseFloat(restockUnitCost) || 0;
        return (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-scaleUp">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center">
                    <Truck className="w-4 h-4" />
                  </div>
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                    Receive / Restock Stock
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRestockModalProduct(null)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1">
                <div className="font-extrabold text-slate-900 dark:text-white">{restockModalProduct.name}</div>
                <div className="text-slate-500 dark:text-slate-400">
                  Current Stock: <span className="font-bold text-slate-800 dark:text-slate-200">{formatInventoryStockLabel(restockModalProduct, 'both')}</span>
                </div>
              </div>

              {norm.unitConfigs.length > 1 && (
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Purchase Unit
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {norm.unitConfigs.map((u) => {
                      const active = chosenUnit.id === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setRestockUnitId(u.id);
                            setRestockUnitCost(String(getUnitCost(restockModalProduct, u)));
                          }}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                            active
                              ? 'bg-sky-600 text-white border-sky-600'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {u.unitName} {u.conversionToBase > 1 ? `(×${formatQtyNumber(u.conversionToBase)})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Qty ({chosenUnit.unitName})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRestockQtyInput((q) => Math.max(0.01, roundStockQty(q - 1)))}
                      className="w-9 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center shrink-0"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={restockQtyInput}
                      onChange={(e) => setRestockQtyInput(Math.max(0.01, parseFloat(e.target.value) || 1))}
                      className="w-full text-center py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setRestockQtyInput((q) => roundStockQty(q + 1))}
                      className="w-9 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Cost / {chosenUnit.unitName} ({currency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={restockUnitCost}
                    onChange={(e) => setRestockUnitCost(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Supplier (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowQuickSupplierAdd((v) => !v)}
                    className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    {showQuickSupplierAdd ? 'Cancel' : '+ Quick Add Supplier'}
                  </button>
                </div>
                <select
                  value={restockSupplierId}
                  onChange={(e) => setRestockSupplierId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="">Direct / Walk-in Restock</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.phone ? `(${s.phone})` : ''}
                    </option>
                  ))}
                </select>
                {showQuickSupplierAdd && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex gap-2 mt-1.5">
                    <input
                      type="text"
                      value={quickSupName}
                      onChange={(e) => setQuickSupName(e.target.value)}
                      placeholder="Supplier name *"
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="text"
                      value={quickSupPhone}
                      onChange={(e) => setQuickSupPhone(e.target.value)}
                      placeholder="Phone"
                      className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!quickSupName.trim()) {
                          showToast('Enter supplier name');
                          return;
                        }
                        const created = StorageService.saveSupplier({
                          name: quickSupName.trim(),
                          phone: quickSupPhone.trim() || undefined,
                        });
                        refreshData();
                        setRestockSupplierId(created.id);
                        setQuickSupName('');
                        setQuickSupPhone('');
                        setShowQuickSupplierAdd(false);
                        showToast(`Supplier "${created.name}" added!`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={restockNotes}
                  onChange={(e) => setRestockNotes(e.target.value)}
                  placeholder="Invoice #, batch or delivery note"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/50 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Adding:</span>
                  <span className="font-extrabold text-sky-700 dark:text-sky-300">
                    +{formatQtyNumber(restockQtyInput)} {chosenUnit.unitName} (+{formatQtyNumber(addedBase)} {norm.baseUnit})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">New Total Stock:</span>
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                    {formatInventoryStockLabel(restockModalProduct, 'both', newStockBase)}
                  </span>
                </div>
                {unitCostNum > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Purchase Cost:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {currency} {roundCurrency(unitCostNum * restockQtyInput).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRestockModalProduct(null)}
                  className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-xs text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestock}
                  className="flex-1 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 font-bold text-xs text-white shadow-md shadow-sky-600/30"
                >
                  Confirm Purchase
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Pick Product from Stock for Debt Record */}
      {debtStockPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[85vh] flex flex-col shadow-2xl border border-sky-100 dark:border-slate-800 overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-sky-50/50 dark:bg-slate-800/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-900/60 text-sky-600 dark:text-sky-300 flex items-center justify-center font-bold">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Pick Product from Stock
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Select an item to auto-fill product and selling price
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDebtStockPickerOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Bar */}
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={debtStockSearchQuery}
                  onChange={(e) => setDebtStockSearchQuery(e.target.value)}
                  placeholder="Search stock by name or category..."
                  autoFocus
                  className="w-full pl-9 pr-8 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500 text-slate-900 dark:text-white"
                />
                {debtStockSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setDebtStockSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Stock Items List */}
            <div className="flex-1 overflow-y-auto p-2 sm:p-3 divide-y divide-slate-100 dark:divide-slate-800">
              {products
                .filter((p) => {
                  if (!debtStockSearchQuery.trim()) return true;
                  const q = debtStockSearchQuery.toLowerCase();
                  return (
                    p.name.toLowerCase().includes(q) ||
                    (p.itemId && p.itemId.toLowerCase().includes(q)) ||
                    (p.barcode && p.barcode.toLowerCase().includes(q)) ||
                    (p.category && p.category.toLowerCase().includes(q))
                  );
                })
                .map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => {
                      handleSelectProductForDebt(product);
                      setDebtStockPickerOpen(false);
                    }}
                    className="w-full p-2.5 text-left rounded-xl hover:bg-sky-50/70 dark:hover:bg-slate-800 flex items-center justify-between gap-3 transition group"
                  >
                    <div className="flex-1 min-w-0">
                      <span className="font-extrabold text-xs text-slate-800 dark:text-slate-100 block truncate group-hover:text-sky-600 dark:group-hover:text-sky-400">
                        {product.name}
                      </span>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                        <span>In stock: <strong className="text-slate-600 dark:text-slate-300">{formatInventoryStockLabel(product, stockDisplayMode)}</strong></span>
                        {product.category && <span>• {product.category}</span>}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-extrabold text-xs text-sky-600 dark:text-sky-400 block font-mono">
                        {currency} {product.sellingPrice?.toLocaleString() || 0} / {getProductBaseUnit(product)}
                      </span>
                      <span className="text-[10px] text-slate-400 font-semibold">Select →</span>
                    </div>
                  </button>
                ))}
              {products.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-400">
                  No products currently in stock.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Confirm Modal */}
      {confirmModalState.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-sm shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                {confirmModalState.title}
              </h3>
              <button
                onClick={() => setConfirmModalState(prev => ({ ...prev, isOpen: false }))}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {confirmModalState.message}
            </p>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModalState(prev => ({ ...prev, isOpen: false }))}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-xs text-slate-600 dark:text-slate-300 transition hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmModalState.onConfirm();
                  setConfirmModalState(prev => ({ ...prev, isOpen: false }));
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 font-bold text-xs text-white shadow-md transition"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK SELL MODAL */}
      {sellModalProduct && (() => {
        const units = getSellableUnits(sellModalProduct);
        const chosenUnit = units.find((u) => u.id === sellUnitId) || getDefaultSellingUnit(sellModalProduct);
        const baseUnitName = getProductBaseUnit(sellModalProduct);
        const deductedBase = toBaseUnits(sellQtyInput > 0 ? sellQtyInput : 0, chosenUnit.conversionToBase);
        const remBase = roundStockQty(sellModalProduct.quantity - deductedBase);
        const unitSellPrice = getUnitSellingPrice(sellModalProduct, chosenUnit);
        const totalNum = parseFloat(sellTotalPriceInput);
        const effectiveTotal = Number.isFinite(totalNum) && totalNum >= 0 ? totalNum : roundCurrency(unitSellPrice * sellQtyInput);
        const costBase = getCostPerBaseUnit(sellModalProduct);
        const estProfit = roundCurrency(effectiveTotal - deductedBase * costBase);
        const allowNeg = Boolean(allowNegativeInventory || sellModalProduct.allowNegativeStock);

        return (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 max-w-md w-full space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-scaleUp">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  Sell Product
                </h3>
                <button
                  type="button"
                  onClick={() => setSellModalProduct(null)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 bg-emerald-50 dark:bg-emerald-900/30 rounded-2xl border border-emerald-100 dark:border-emerald-800/50 space-y-0.5">
                <div className="text-xs text-emerald-700 dark:text-emerald-300 font-extrabold uppercase tracking-wider">
                  {sellModalProduct.name}
                </div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  In Stock: {formatInventoryStockLabel(sellModalProduct, 'both')}
                </div>
              </div>

              {units.length > 1 && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Selling Unit
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {units.map((u) => {
                      const active = chosenUnit.id === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setSellUnitId(u.id);
                            setSellTotalPriceInput(String(roundCurrency(getUnitSellingPrice(sellModalProduct, u) * sellQtyInput)));
                          }}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {u.unitName} • {currency} {u.sellingPrice.toLocaleString()}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Qty ({chosenUnit.unitName})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nextQ = Math.max(0.01, roundStockQty(sellQtyInput - 1));
                        setSellQtyInput(nextQ);
                        setSellTotalPriceInput(String(roundCurrency(unitSellPrice * nextQ)));
                      }}
                      className="w-9 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center shrink-0"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={sellQtyInput}
                      onChange={(e) => {
                        const val = Math.max(0.01, parseFloat(e.target.value) || 0.01);
                        setSellQtyInput(val);
                        setSellTotalPriceInput(String(roundCurrency(unitSellPrice * val)));
                      }}
                      className="w-full text-center py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nextQ = roundStockQty(sellQtyInput + 1);
                        setSellQtyInput(nextQ);
                        setSellTotalPriceInput(String(roundCurrency(unitSellPrice * nextQ)));
                      }}
                      className="w-9 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Total Price ({currency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={sellTotalPriceInput}
                    onChange={(e) => setSellTotalPriceInput(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-sm"
                  />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Deducting:</span>
                  <span className="font-bold text-sky-600 dark:text-sky-400">
                    -{formatQtyNumber(deductedBase)} {baseUnitName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Remaining Stock:</span>
                  <span className={`font-extrabold ${remBase < 0 && !allowNeg ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {formatInventoryStockLabel(sellModalProduct, 'both', remBase)}
                  </span>
                </div>
                {costBase > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Estimated Profit:</span>
                    <span className={`font-bold ${estProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {estProfit >= 0 ? '+' : ''}{currency} {estProfit.toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Served By (Optional)
                </label>
                <select
                  aria-label="Served By Staff"
                  value={sellModalServedByWorkerId}
                  onChange={(e) => setSellModalServedByWorkerId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-xs text-slate-800 dark:text-white"
                >
                  <option value="">Not assigned (Optional)</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}{w.role ? ` (${w.role})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSellModalProduct(null)}
                  className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-xs text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSell}
                  disabled={!allowNeg && remBase < -1e-6}
                  className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-xs text-white shadow-md shadow-emerald-600/30 disabled:opacity-40"
                >
                  Confirm Sale
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* RETURN / DAMAGE / LOSS / MANUAL ADJUSTMENT MODAL */}
      {adjustModalProduct && (() => {
        const norm = normalizeProductUnits(adjustModalProduct);
        const chosenUnit = norm.unitConfigs.find((u) => u.id === adjustUnitId) || norm.unitConfigs[0];
        const qtyNum = parseFloat(adjustQty) || 0;
        const deltaBase = toBaseUnits(qtyNum > 0 ? qtyNum : 0, chosenUnit.conversionToBase);
        const effectiveDir = adjustType === 'return' ? 'add' : adjustType === 'damage' || adjustType === 'loss' ? 'deduct' : adjustDirection;
        const previewAfter = effectiveDir === 'set'
          ? roundStockQty(deltaBase)
          : effectiveDir === 'add'
            ? roundStockQty(adjustModalProduct.quantity + deltaBase)
            : roundStockQty(adjustModalProduct.quantity - deltaBase);

        return (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 max-w-md w-full space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-scaleUp">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center">
                    <SlidersHorizontal className="w-4 h-4" />
                  </div>
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                    Adjust / Return Stock
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAdjustModalProduct(null)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-xs">
                <div className="font-extrabold text-slate-900 dark:text-white">{adjustModalProduct.name}</div>
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Current Stock: <span className="font-bold text-slate-800 dark:text-slate-200">{formatInventoryStockLabel(adjustModalProduct, 'both')}</span>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {([
                  { id: 'return', label: 'Return +' },
                  { id: 'damage', label: 'Damage −' },
                  { id: 'loss', label: 'Lost −' },
                  { id: 'adjustment', label: 'Adjust' },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAdjustType(tab.id)}
                    className={`py-1.5 rounded-lg text-[11px] font-extrabold transition ${
                      adjustType === tab.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {adjustType === 'adjustment' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'add', label: 'Add (+)' },
                    { id: 'deduct', label: 'Deduct (−)' },
                    { id: 'set', label: 'Set Exact (=)' },
                  ] as const).map((dir) => (
                    <button
                      key={dir.id}
                      type="button"
                      onClick={() => setAdjustDirection(dir.id)}
                      className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                        adjustDirection === dir.id
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {dir.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Unit
                  </label>
                  <select
                    value={chosenUnit.id}
                    onChange={(e) => setAdjustUnitId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  >
                    {norm.unitConfigs.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.unitName} {u.conversionToBase > 1 ? `(×${formatQtyNumber(u.conversionToBase)})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Quantity ({chosenUnit.unitName})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={effectiveDir === 'set' ? '0' : '0.01'}
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={adjustPartyName}
                  onChange={(e) => setAdjustPartyName(e.target.value)}
                  placeholder={adjustType === 'return' ? 'Customer / Supplier' : 'Staff / Party (Optional)'}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Reason / Note"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-xs flex justify-between items-center">
                <span className="font-semibold text-slate-600 dark:text-slate-300">After Update:</span>
                <span className="font-extrabold text-amber-800 dark:text-amber-300">
                  {formatInventoryStockLabel(adjustModalProduct, 'both', previewAfter)}
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustModalProduct(null)}
                  className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-xs text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAdjustStock}
                  className="flex-1 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 font-bold text-xs text-white shadow-md"
                >
                  Apply Adjustment
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* STOCK MOVEMENTS, PURCHASES & SUPPLIERS HUB MODAL */}
      {showHistoryHubModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-emerald-50/50 dark:bg-slate-800/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Stock History, Purchases & Suppliers
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    All unit conversions, stock ledger movements & supplier directory
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryHubModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {([
                  { id: 'movements', label: `Movements (${stockMovements.length})` },
                  { id: 'purchases', label: `Purchases (${stockPurchases.length})` },
                  { id: 'suppliers', label: `Suppliers (${suppliers.length})` },
                ] as const).map((tItem) => (
                  <button
                    key={tItem.id}
                    type="button"
                    onClick={() => setHistoryHubTab(tItem.id)}
                    className={`py-1.5 rounded-lg text-[11px] font-extrabold transition ${
                      historyHubTab === tItem.id
                        ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tItem.label}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Filter by product, supplier, reason or unit..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {historyHubTab === 'movements' && (() => {
                const q = historySearch.trim().toLowerCase();
                const list = stockMovements.filter(
                  (m) =>
                    !q ||
                    m.productName.toLowerCase().includes(q) ||
                    m.type.toLowerCase().includes(q) ||
                    (m.reason || '').toLowerCase().includes(q) ||
                    (m.partyName || '').toLowerCase().includes(q) ||
                    m.unitName.toLowerCase().includes(q)
                );
                if (list.length === 0) {
                  return <div className="py-10 text-center text-xs text-slate-400">No stock movements recorded yet.</div>;
                }
                return list.slice(0, 120).map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-900 dark:text-white truncate">{m.productName}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                          m.baseDelta >= 0
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {m.type.replace('_', ' ')} • {m.baseDelta >= 0 ? '+' : ''}{formatQtyNumber(m.baseDelta)} base
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {formatQtyNumber(m.unitQuantity)} {m.unitName} • {m.reason || ''} {m.partyName ? `(${m.partyName})` : ''}
                      </span>
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-300 shrink-0">
                        {formatQtyNumber(m.stockBeforeBase)} → {formatQtyNumber(m.stockAfterBase)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">{m.date}</div>
                  </div>
                ));
              })()}

              {historyHubTab === 'purchases' && (() => {
                const q = historySearch.trim().toLowerCase();
                const list = stockPurchases.filter(
                  (p) =>
                    !q ||
                    p.productName.toLowerCase().includes(q) ||
                    (p.supplierName || '').toLowerCase().includes(q) ||
                    p.unitName.toLowerCase().includes(q)
                );
                if (list.length === 0) {
                  return <div className="py-10 text-center text-xs text-slate-400">No stock purchases recorded yet.</div>;
                }
                return list.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-900 dark:text-white truncate">{p.productName}</span>
                      <span className="font-mono font-extrabold text-sky-600 dark:text-sky-400">
                        {currency} {p.totalCost.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span>
                        +{formatQtyNumber(p.quantityInUnit)} {p.unitName} (+{formatQtyNumber(p.baseUnitsAdded)} base)
                      </span>
                      <span>{p.supplierName || 'Direct Purchase'}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {p.date} {p.notes ? `• ${p.notes}` : ''}
                    </div>
                  </div>
                ));
              })()}

              {historyHubTab === 'suppliers' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                      Add New Supplier
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newSupplierName}
                        onChange={(e) => setNewSupplierName(e.target.value)}
                        placeholder="Supplier Name *"
                        className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="text"
                        value={newSupplierPhone}
                        onChange={(e) => setNewSupplierPhone(e.target.value)}
                        placeholder="Phone"
                        className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newSupplierAddress}
                        onChange={(e) => setNewSupplierAddress(e.target.value)}
                        placeholder="Address / Location"
                        className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="text"
                        value={newSupplierNotes}
                        onChange={(e) => setNewSupplierNotes(e.target.value)}
                        placeholder="Products / Notes"
                        className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSupplierName.trim()) {
                          showToast('Enter supplier name');
                          return;
                        }
                        StorageService.saveSupplier({
                          name: newSupplierName.trim(),
                          phone: newSupplierPhone.trim() || undefined,
                          address: newSupplierAddress.trim() || undefined,
                          notes: newSupplierNotes.trim() || undefined,
                        });
                        setNewSupplierName('');
                        setNewSupplierPhone('');
                        setNewSupplierAddress('');
                        setNewSupplierNotes('');
                        refreshData();
                        showToast('Supplier saved!');
                      }}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs"
                    >
                      + Save Supplier
                    </button>
                  </div>

                  {suppliers
                    .filter((s) => !historySearch.trim() || s.name.toLowerCase().includes(historySearch.toLowerCase()))
                    .map((s) => (
                      <div
                        key={s.id}
                        className="p-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-extrabold text-slate-900 dark:text-white">{s.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {[s.phone, s.address, s.notes].filter(Boolean).join(' • ') || 'No contact details'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            StorageService.deleteSupplier(s.id);
                            refreshData();
                            showToast(`Removed supplier "${s.name}"`);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-500"
                          title="Delete supplier"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Barcode Scanner Modal for Stock & Add Product */}
      <BarcodeScannerModal
        isOpen={isAddProductBarcodeScannerOpen}
        currency={currency}
        stockMode={true}
        instantScan={Boolean(unitBarcodeScanTargetId) || (showAddProductInline && !editingProductId)}
        onClose={() => {
          setIsAddProductBarcodeScannerOpen(false);
          setUnitBarcodeScanTargetId(null);
        }}
        onAddToStock={(product, qtyToAdd, matchedUnit) => {
          const chosenUnit = matchedUnit || getDefaultSellingUnit(product);
          const res = StorageService.recordStockPurchase({
            productId: product.id,
            unitId: chosenUnit.id,
            unitName: chosenUnit.unitName,
            quantityInUnit: qtyToAdd,
            conversionToBase: chosenUnit.conversionToBase,
            unitCost: getUnitCost(product, chosenUnit),
            notes: 'Added via Barcode Scanner',
          });
          if (res.success) {
            refreshData();
            showToast(
              `Added +${formatQtyNumber(qtyToAdd)} ${chosenUnit.unitName} to "${product.name}" (${formatInventoryStockLabel(product, stockDisplayMode, res.stockAfterBase)})`
            );
          } else {
            showToast(res.error || 'Could not update stock');
          }
        }}
        onScanResult={(result) => {
          if (unitBarcodeScanTargetId) {
            setUnitConfigs((prev) =>
              prev.map((u) => (u.id === unitBarcodeScanTargetId ? { ...u, barcode: result.scannedCode } : u))
            );
            setUnitBarcodeScanTargetId(null);
            showToast(`Barcode ${result.scannedCode} assigned to unit.`);
            setIsAddProductBarcodeScannerOpen(false);
            return;
          }
          if (result.matchedProduct) {
            startEditProduct(result.matchedProduct);
            showToast(`Product "${result.matchedProduct.name}" loaded for editing.`);
          } else {
            if (!showAddProductInline) {
              setEditingProductId(null);
              resetUnitFormState();
              setShowAddProductInline(true);
            }
            setItemId(result.scannedCode);
            showToast(`Barcode ${result.scannedCode} added to Item ID.`);
          }
          setIsAddProductBarcodeScannerOpen(false);
        }}
      />

      {/* Barcode Scanner Modal for New Sale */}
      <BarcodeScannerModal
        isOpen={isSaleBarcodeScannerOpen}
        currency={currency}
        instantScan={Boolean(saleUnitBarcodeScanTargetId)}
        onClose={() => {
          setIsSaleBarcodeScannerOpen(false);
          setSaleUnitBarcodeScanTargetId(null);
        }}
        onScanResult={({ scannedCode, matchedProduct, matchedUnit }) => {
          if (saleUnitBarcodeScanTargetId) {
            setSaleUnitConfigs((prev) =>
              prev.map((u) => (u.id === saleUnitBarcodeScanTargetId ? { ...u, barcode: scannedCode } : u))
            );
            setSaleUnitBarcodeScanTargetId(null);
            showToast(`Barcode ${scannedCode} assigned to selling unit.`);
            setIsSaleBarcodeScannerOpen(false);
            return;
          }
          if (matchedProduct) {
            handleSelectProductForSale(matchedProduct, matchedUnit);
            showToast(
              `Selected "${matchedProduct.name}" (${matchedUnit?.unitName || getProductBaseUnit(matchedProduct)}) for sale`
            );
          } else if (scannedCode) {
            setSelectedProductForSale(null);
            resetSaleUnitState();
            setSaleItemId(scannedCode);
            setSaleSearchQuery((prev) => (prev.trim() ? prev : `Barcode Item #${scannedCode}`));
            setShowSaleForm(true);
            showToast(`Scanned barcode #${scannedCode} for sale`);
          }
        }}
      />

      {/* Barcode Scanner Modal for Add Debt */}
      <BarcodeScannerModal
        isOpen={isDebtBarcodeScannerOpen}
        currency={currency}
        onClose={() => setIsDebtBarcodeScannerOpen(false)}
        onScanResult={({ scannedCode, matchedProduct, matchedUnit }) => {
          setShowDebtForm(true);
          if (matchedProduct) {
            handleSelectProductForDebt(matchedProduct, matchedUnit);
            showToast(
              `Scanned "${matchedProduct.name}" (${matchedUnit?.unitName || getProductBaseUnit(matchedProduct)}) for debt record`
            );
          } else if (scannedCode) {
            setSelectedProductForDebt(null);
            setDebtUnitId('');
            setShowDebtUnitsSection(false);
            setDebtProductTaken((prev) => (prev.trim() ? prev : `Barcode Item #${scannedCode}`));
            showToast(`Scanned barcode #${scannedCode} added to debt`);
          }
        }}
      />

      {/* Staff Management Modal for Performance, Attendance, Sales, Losses, Incidents & Payroll */}
      {managedWorker && (
        <StaffManageModal
          worker={managedWorker}
          initialTab={managedWorkerInitialTab}
          currency={currency}
          businessProfile={business}
          onClose={() => setManagedWorker(null)}
          onWorkerUpdated={(updated) => {
            setWorkers(prev => prev.map(w => w.id === updated.id ? updated : w));
            setManagedWorker(updated);
          }}
        />
      )}

      {/* Quick Mark Salary Paid / Advance Modal */}
      {quickPayWorker && (() => {
        const summary = workerPayrollMap.get(quickPayWorker.id);
        return (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scaleUp p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#0E6A33] text-white flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                      Pay {quickPayWorker.name}
                    </h3>
                    {summary && (
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {summary.cycleSummaryLabel}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickPayWorker(null)}
                  className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {summary && (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Earned</span>
                    <span className="text-xs font-extrabold text-slate-800 dark:text-white block truncate">
                      {currency} {summary.grossEarned.toLocaleString()}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
                    <span className="text-[9.5px] font-bold uppercase text-emerald-700 dark:text-emerald-300 block">Paid</span>
                    <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 block truncate">
                      {currency} {summary.totalPaid.toLocaleString()}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30">
                    <span className="text-[9.5px] font-bold uppercase text-amber-700 dark:text-amber-300 block">Balance</span>
                    <span className="text-xs font-black text-amber-700 dark:text-amber-300 block truncate">
                      {currency} {summary.balanceDue.toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveQuickStaffPayment} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Payment Type
                    </label>
                    <select
                      value={quickPayType}
                      onChange={(e) => setQuickPayType(e.target.value as 'salary' | 'advance' | 'allowance')}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                    >
                      <option value="salary">Salary Paid</option>
                      <option value="advance">Salary Advance</option>
                      <option value="allowance">Allowance / Bonus</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      value={quickPayDate}
                      onChange={(e) => setQuickPayDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500">
                      Amount ({currency}) *
                    </label>
                    {summary && summary.balanceDue > 0 && (
                      <button
                        type="button"
                        onClick={() => setQuickPayAmount(String(summary.balanceDue))}
                        className="text-[10px] font-bold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Pay Full Balance ({currency} {summary.balanceDue.toLocaleString()})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={quickPayAmount}
                    onChange={(e) => setQuickPayAmount(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={quickPayNotes}
                    onChange={(e) => setQuickPayNotes(e.target.value)}
                    placeholder="e.g. Monthly salary, partial advance"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setQuickPayWorker(null)}
                    className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Mark Paid</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Agent Management Modal for Items Taken, Prices, Cash Paid & Remaining Balance */}
      {managingAgent && (
        <AgentManageModal
          agent={managingAgent}
          onClose={() => setManagingAgent(null)}
          currency={currency}
          businessProfile={business}
          products={products}
          categories={productCategories}
        />
      )}

      {/* EDIT SALE MODAL */}
      {editingSale && (() => {
        const linkedProd = editingSale.productId ? products.find((p) => p.id === editingSale.productId) : undefined;
        const sellableUnits = linkedProd ? getSellableUnits(linkedProd) : [];
        return (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scaleUp p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center">
                    <Edit3 className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {isTransportMode
                      ? `Edit Trip Income: ${editingSale.productName}`
                      : isServicesMode
                      ? `Edit Service Income: ${editingSale.productName}`
                      : `Edit Sale: ${editingSale.productName}`}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingSale(null)}
                  className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                {!isTransportMode && !isServicesMode && sellableUnits.length > 1 && linkedProd && (
                  <div>
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Selling Unit
                    </label>
                    <select
                      value={editSaleUnitId || editingSale.unitId || sellableUnits[0]?.id}
                      onChange={(e) => {
                        const chosen = sellableUnits.find((u) => u.id === e.target.value);
                        setEditSaleUnitId(e.target.value);
                        if (chosen) {
                          setEditSalePrice(getUnitSellingPrice(linkedProd, chosen));
                        }
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-xs text-slate-800 dark:text-white"
                    >
                      {sellableUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.unitName} ({currency} {u.sellingPrice.toLocaleString()})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {!isTransportMode && !isServicesMode && (
                  <div>
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Quantity Sold
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={editSaleQuantity}
                      onChange={(e) => setEditSaleQuantity(Math.max(0.01, parseFloat(e.target.value) || 0.01))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-sm text-slate-800 dark:text-white"
                    />
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    {isTransportMode
                      ? `Trip Fare / Income (${currency})`
                      : isServicesMode
                      ? `Service Income (${currency})`
                      : `Selling Price (${currency})`}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editSalePrice}
                    onChange={(e) => setEditSalePrice(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-sm text-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    {isTransportMode
                      ? 'Passenger / Client Name'
                      : isServicesMode
                      ? 'Client Name'
                      : 'Customer / Client Name'}
                  </label>
                  <input
                    type="text"
                    value={editSaleCustomer}
                    onChange={(e) => setEditSaleCustomer(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-sm text-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Served By (Optional)
                  </label>
                  <select
                    aria-label="Served By Staff"
                    value={editSaleServedByWorkerId}
                    onChange={(e) => setEditSaleServedByWorkerId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-xs text-slate-800 dark:text-white"
                  >
                    <option value="">Not assigned (Optional)</option>
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}{w.role ? ` (${w.role})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>Updated Total:</span>
                  <span className="text-sky-600 dark:text-sky-400 font-mono text-sm">
                    {currency} {roundCurrency(editSaleQuantity * editSalePrice).toLocaleString()}
                  </span>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingSale(null)}
                    className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-xs text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEditSale}
                    className="flex-1 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 font-bold text-xs text-white shadow-md"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Compulsory Google Drive Photo Gate Modal */}
      {drivePhotoPromptReason &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Cloud className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Connect Google Drive First
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Required for {drivePhotoPromptReason} photos
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDrivePhotoPromptReason(null);
                    setPendingPhotoTarget(null);
                  }}
                  className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-1.5">
                <p>
                  Brivu saves your inventory product, client/guest, agent, and staff photos directly to your personal{' '}
                  <strong className="text-slate-900 dark:text-white">Google Drive</strong> (not Brivu Cloud Storage), while keeping your inventory details synced to the cloud.
                </p>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setDrivePhotoPromptReason(null);
                    setPendingPhotoTarget(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isConnectingDrive}
                  onClick={handleConnectDriveFromPhotoPrompt}
                  className="flex-[1.5] py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md transition active:scale-[0.98]"
                >
                  {isConnectingDrive ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Cloud className="w-4 h-4" />
                  )}
                  <span>{isConnectingDrive ? 'Connecting...' : 'Connect Google Drive'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Bottom Native Advanced Ad when inside inventory category tabs */}
      {currentCategory !== null && (
        <div className="max-w-xl mx-auto w-full px-4 pt-3 pb-8">
          <AdMobNativeAd
            context="inventory"
            variant="compact"
            unitId={ADMOB_UNITS.NATIVE_ADVANCED}
          />
        </div>
      )}

      <ThermalPrinterSetupModal
        isOpen={salePrinterModal.open}
        initialError={salePrinterModal.error}
        onClose={() => setSalePrinterModal({ open: false })}
        onPrinterConnected={async (connectedPrinter) => {
          const pendingSale = salePrinterModal.pendingSale;
          setSalePrinterModal({ open: false });
          if (pendingSale) {
            await handlePrintSaleRecord(pendingSale, connectedPrinter);
          }
        }}
      />
    </div>
  );
};
