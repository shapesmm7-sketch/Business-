import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  BedDouble,
  BookOpen,
  Building2,
  Bus,
  CalendarCheck2,
  CalendarRange,
  ChevronRight,
  Compass,
  CreditCard,
  FileText,
  GraduationCap,
  HeartPulse,
  Layers,
  Lock,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sliders,
  TrendingUp,
  Trophy,
  Truck,
  Users,
  UtensilsCrossed,
  Wallet,
  Warehouse,
} from 'lucide-react';
import { AppSettings, BusinessProfile, InventoryProduct, MoreFeatureKey } from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { MoreFeaturesInventoryPanel } from './MoreFeaturesInventoryPanel';
import { MoreFeaturesFinancePanel } from './MoreFeaturesFinancePanel';
import { MoreFeaturesManagementPanel } from './MoreFeaturesManagementPanel';
import { SchoolLibraryPanel } from './school/SchoolLibraryPanel';
import { SchoolTransportPanel } from './school/SchoolTransportPanel';
import { SchoolBoardingPanel } from './school/SchoolBoardingPanel';
import { SchoolMealsPanel } from './school/SchoolMealsPanel';
import { SchoolUniformsPanel } from './school/SchoolUniformsPanel';
import { SchoolMarksPanel } from './school/SchoolMarksPanel';
import { SchoolHealthPanel } from './school/health/SchoolHealthPanel';
import { SchoolTermManagementPanel } from './school/SchoolTermManagementPanel';
import { SchoolExamsPanel } from './school/SchoolExamsPanel';
import { SchoolSportsPanel } from './school/SchoolSportsPanel';
import { SchoolTripsPanel } from './school/SchoolTripsPanel';
import { SCHOOL_SECTION_KEYS, getSchoolRecords } from './school/schoolShared';
import { SetDefaultPageButton } from './SetDefaultPageButton';

interface MoreFeaturesScreenProps {
  business: BusinessProfile;
  settings: AppSettings;
  initialFeature?: MoreFeatureKey | null;
  onUpdateSettings: (updated: AppSettings) => void;
  onUpdateBusiness: (updated: BusinessProfile) => void;
  onOpenStudentRegistration?: () => void;
  onOpenExpenses?: () => void;
  onSellInventoryProduct?: (productId: string) => void;
  onBack: () => void;
}

interface FeatureCardItem {
  key: MoreFeatureKey;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  accentText: string;
}

interface FeatureCategorySection {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  accentText: string;
  items: FeatureCardItem[];
}

const GENERAL_FEATURE_SECTIONS: FeatureCategorySection[] = [
  {
    id: 'inventory-stock',
    title: 'Inventory & Stock',
    subtitle: 'Stock levels, batches, transfers, adjustments & returns',
    icon: Layers,
    accentBg: 'bg-teal-50 dark:bg-teal-950/60',
    accentText: 'text-teal-700 dark:text-teal-400',
    items: [
      {
        key: 'stock_levels',
        title: 'Stock levels',
        subtitle: 'Thresholds, low stock & valuation',
        icon: BarChart3,
        accentBg: 'bg-teal-50 dark:bg-teal-950/60',
        accentText: 'text-teal-700 dark:text-teal-400',
      },
      {
        key: 'batches',
        title: 'Batches',
        subtitle: 'Lot tracking & expiry dates',
        icon: Layers,
        accentBg: 'bg-sky-50 dark:bg-sky-950/60',
        accentText: 'text-sky-700 dark:text-sky-400',
      },
      {
        key: 'stock_transfers',
        title: 'Stock transfers',
        subtitle: 'Move goods across stores',
        icon: ArrowLeftRight,
        accentBg: 'bg-cyan-50 dark:bg-cyan-950/60',
        accentText: 'text-cyan-700 dark:text-cyan-400',
      },
      {
        key: 'stock_adjustment',
        title: 'Stock adjustment',
        subtitle: 'Audit corrections, damage & loss',
        icon: Sliders,
        accentBg: 'bg-orange-50 dark:bg-orange-950/60',
        accentText: 'text-orange-700 dark:text-orange-400',
      },
      {
        key: 'stores',
        title: 'Stores',
        subtitle: 'Warehouses & storage rooms',
        icon: Warehouse,
        accentBg: 'bg-slate-100 dark:bg-slate-800',
        accentText: 'text-slate-700 dark:text-slate-300',
      },
      {
        key: 'returned_items',
        title: 'Returned items',
        subtitle: 'Customer & supplier returns',
        icon: RotateCcw,
        accentBg: 'bg-rose-50 dark:bg-rose-950/60',
        accentText: 'text-rose-700 dark:text-rose-400',
      },
    ],
  },
  {
    id: 'purchasing-sales',
    title: 'Purchasing & Sales',
    subtitle: 'Purchases, suppliers & sales leads pipeline',
    icon: ShoppingBag,
    accentBg: 'bg-amber-50 dark:bg-amber-950/60',
    accentText: 'text-amber-700 dark:text-amber-400',
    items: [
      {
        key: 'purchases',
        title: 'Purchases',
        subtitle: 'Stock buying & supplier invoices',
        icon: ShoppingBag,
        accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
        accentText: 'text-[#0E6A33] dark:text-emerald-400',
      },
      {
        key: 'suppliers',
        title: 'Suppliers',
        subtitle: 'Vendors & supply contacts',
        icon: Truck,
        accentBg: 'bg-amber-50 dark:bg-amber-950/60',
        accentText: 'text-amber-700 dark:text-amber-400',
      },
      {
        key: 'sales_leads',
        title: 'Sales leads',
        subtitle: 'Prospects pipeline & conversion',
        icon: Users,
        accentBg: 'bg-violet-50 dark:bg-violet-950/60',
        accentText: 'text-violet-700 dark:text-violet-400',
      },
    ],
  },
  {
    id: 'finance-cash',
    title: 'Finance & Cash',
    subtitle: 'Cash register, cash flow, transfers & fiscal years',
    icon: Wallet,
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    accentText: 'text-[#0E6A33] dark:text-emerald-400',
    items: [
      {
        key: 'register_cash',
        title: 'Register Cash',
        subtitle: 'Till float, pay-ins & closing',
        icon: Wallet,
        accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
        accentText: 'text-[#0E6A33] dark:text-emerald-400',
      },
      {
        key: 'cash_flow',
        title: 'Cash Flow',
        subtitle: 'Cash in vs out & net cash',
        icon: TrendingUp,
        accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
        accentText: 'text-[#0E6A33] dark:text-emerald-400',
      },
      {
        key: 'money_transactions',
        title: 'Money Transactions',
        subtitle: 'Cash, bank & mobile transfers',
        icon: CreditCard,
        accentBg: 'bg-blue-50 dark:bg-blue-950/60',
        accentText: 'text-blue-700 dark:text-blue-400',
      },
      {
        key: 'financial_year',
        title: 'Financial year',
        subtitle: 'Fiscal periods & annual net',
        icon: CalendarRange,
        accentBg: 'bg-indigo-50 dark:bg-indigo-950/60',
        accentText: 'text-indigo-700 dark:text-indigo-400',
      },
    ],
  },
  {
    id: 'business-admin',
    title: 'Business & Administration',
    subtitle: 'Branches, admin roles, configurations & activity logs',
    icon: ShieldCheck,
    accentBg: 'bg-indigo-50 dark:bg-indigo-950/60',
    accentText: 'text-indigo-700 dark:text-indigo-400',
    items: [
      {
        key: 'branches',
        title: 'Branches',
        subtitle: 'Outlets & branch locations',
        icon: Building2,
        accentBg: 'bg-indigo-50 dark:bg-indigo-950/60',
        accentText: 'text-indigo-700 dark:text-indigo-400',
      },
      {
        key: 'management',
        title: 'Management',
        subtitle: 'Admins & distinct Admin Roles',
        icon: ShieldCheck,
        accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
        accentText: 'text-[#0E6A33] dark:text-emerald-400',
      },
      {
        key: 'configurations',
        title: 'Configurations',
        subtitle: 'Currency, tax, numbering & stock',
        icon: Settings2,
        accentBg: 'bg-slate-100 dark:bg-slate-800',
        accentText: 'text-slate-700 dark:text-slate-300',
      },
      {
        key: 'activity_logs',
        title: 'Activity logs',
        subtitle: 'Audit trail of business actions',
        icon: Activity,
        accentBg: 'bg-amber-50 dark:bg-amber-950/60',
        accentText: 'text-amber-700 dark:text-amber-400',
      },
    ],
  },
];

const FEATURE_CARDS: FeatureCardItem[] = GENERAL_FEATURE_SECTIONS.flatMap((section) => section.items);

const SCHOOL_FEATURE_CARDS: FeatureCardItem[] = [
  {
    key: 'school_library',
    title: 'Library',
    subtitle: 'Books, categories, borrowing & overdue tracking',
    icon: BookOpen,
    accentBg: 'bg-indigo-50 dark:bg-indigo-950/60',
    accentText: 'text-indigo-700 dark:text-indigo-400',
  },
  {
    key: 'school_transport',
    title: 'Transport',
    subtitle: 'Buses, drivers, routes, stops & transport fees',
    icon: Bus,
    accentBg: 'bg-amber-50 dark:bg-amber-950/60',
    accentText: 'text-amber-700 dark:text-amber-400',
  },
  {
    key: 'school_boarding',
    title: 'Boarding',
    subtitle: 'Dormitories, rooms, bed allocation & occupancy',
    icon: BedDouble,
    accentBg: 'bg-cyan-50 dark:bg-cyan-950/60',
    accentText: 'text-cyan-700 dark:text-cyan-400',
  },
  {
    key: 'school_meals',
    title: 'Meals',
    subtitle: 'Meal plans, menus, food supplies & budgets',
    icon: UtensilsCrossed,
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    accentText: 'text-[#0E6A33] dark:text-emerald-400',
  },
  {
    key: 'school_uniforms',
    title: 'Uniforms',
    subtitle: 'Sizes, colors, stock, sales & balances',
    icon: Shirt,
    accentBg: 'bg-violet-50 dark:bg-violet-950/60',
    accentText: 'text-violet-700 dark:text-violet-400',
  },
  {
    key: 'school_marks',
    title: 'Marks & Grading',
    subtitle: 'Terms, marks entry, grades & report cards',
    icon: GraduationCap,
    accentBg: 'bg-rose-50 dark:bg-rose-950/60',
    accentText: 'text-rose-700 dark:text-rose-400',
  },
  {
    key: 'school_exams',
    title: 'Tests & Exams',
    subtitle: 'Create exam papers, question bank, PDF export & printing',
    icon: FileText,
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    accentText: 'text-[#0E6A33] dark:text-emerald-400',
  },
  {
    key: 'school_sports',
    title: 'Sports',
    subtitle: 'Teams, players, matches, scores, inter-school & standings',
    icon: Trophy,
    accentBg: 'bg-amber-50 dark:bg-amber-950/60',
    accentText: 'text-amber-700 dark:text-amber-400',
  },
  {
    key: 'school_trips',
    title: 'Trips',
    subtitle: 'Excursions, transport, parent consent, attendance & budgets',
    icon: Compass,
    accentBg: 'bg-cyan-50 dark:bg-cyan-950/60',
    accentText: 'text-cyan-700 dark:text-cyan-400',
  },
  {
    key: 'school_health',
    title: 'Health Department',
    subtitle: 'Student medical profiles, clinic visits & records',
    icon: HeartPulse,
    accentBg: 'bg-teal-50 dark:bg-teal-950/60',
    accentText: 'text-teal-700 dark:text-teal-400',
  },
  {
    key: 'school_terms',
    title: 'Term Management',
    subtitle: 'Create, start & close terms, student promotion & academic history',
    icon: CalendarCheck2,
    accentBg: 'bg-sky-50 dark:bg-sky-950/60',
    accentText: 'text-sky-700 dark:text-sky-400',
  },
  {
    key: 'school_expenses',
    title: 'Expenses',
    subtitle: 'Track utilities, upkeep, salaries & school spending',
    icon: Wallet,
    accentBg: 'bg-rose-50 dark:bg-rose-950/60',
    accentText: 'text-rose-700 dark:text-rose-400',
  },
];

const SCHOOL_FEATURE_KEY_SET = new Set<MoreFeatureKey>(SCHOOL_FEATURE_CARDS.map((c) => c.key));

export const MoreFeaturesScreen: React.FC<MoreFeaturesScreenProps> = ({
  business,
  settings,
  initialFeature = null,
  onUpdateSettings,
  onUpdateBusiness,
  onOpenStudentRegistration,
  onOpenExpenses,
  onSellInventoryProduct,
  onBack,
}) => {
  const isSchoolMode = business?.businessType === 'school';
  const [activeFeature, setActiveFeature] = useState<MoreFeatureKey | null>(() => {
    if (!initialFeature) return null;
    if (SCHOOL_FEATURE_KEY_SET.has(initialFeature) && business?.businessType !== 'school') {
      return null;
    }
    return initialFeature;
  });
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(() => {
    if (!initialFeature) return null;
    if (SCHOOL_FEATURE_KEY_SET.has(initialFeature)) {
      return business?.businessType === 'school' ? 'school-management' : null;
    }
    return (
      GENERAL_FEATURE_SECTIONS.find((s) => s.items.some((i) => i.key === initialFeature))?.id ||
      null
    );
  });
  const [search, setSearch] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialFeature) {
      if (SCHOOL_FEATURE_KEY_SET.has(initialFeature) && !isSchoolMode) {
        setActiveFeature(null);
        setActiveCategoryId(null);
      } else {
        setActiveFeature(initialFeature);
        if (SCHOOL_FEATURE_KEY_SET.has(initialFeature)) {
          setActiveCategoryId('school-management');
        } else {
          setActiveCategoryId(
            GENERAL_FEATURE_SECTIONS.find((s) => s.items.some((i) => i.key === initialFeature))
              ?.id || null
          );
        }
      }
    }
  }, [initialFeature, isSchoolMode]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  const triggerSubscribedCloudSync = () => {
    const ent = StorageService.getEntitlements();
    const session = StorageService.getAuthSession();
    if (ent.autoCloudSync && session?.sessionToken) {
      CloudflareService.syncAllToCloudflare().catch(() => {});
    }
  };

  const handleMoreFeatureDataChanged = () => {
    setRefreshTick((t) => t + 1);
    triggerSubscribedCloudSync();
  };

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  useEffect(() => {
    const onRefresh = () => setRefreshTick((t) => t + 1);
    window.addEventListener('brivu_more_features_changed', onRefresh);
    window.addEventListener('brivu_inventory_changed', onRefresh);
    window.addEventListener('brivu_branch_changed', onRefresh);
    window.addEventListener('brivu_data_restored', onRefresh);
    window.addEventListener('brivu_data_refreshed', onRefresh);
    return () => {
      window.removeEventListener('brivu_more_features_changed', onRefresh);
      window.removeEventListener('brivu_inventory_changed', onRefresh);
      window.removeEventListener('brivu_branch_changed', onRefresh);
      window.removeEventListener('brivu_data_restored', onRefresh);
      window.removeEventListener('brivu_data_refreshed', onRefresh);
    };
  }, []);

  const products: InventoryProduct[] = useMemo(
    () => StorageService.getInventoryProducts(),
    [refreshTick]
  );

  const adminAccess = useMemo(() => StorageService.getActiveAdminAccess(), [refreshTick]);
  const adminPerms = adminAccess.permissions;

  const badgeCounts = useMemo<Record<MoreFeatureKey, string>>(() => {
    const purchasesCount = StorageService.getStockPurchases().length;
    const branchesCount = StorageService.getBranches().length;
    const batchesCount = products.reduce((sum, p) => sum + (Array.isArray(p.batches) ? p.batches.length : 0), 0);
    const suppliersCount = StorageService.getSuppliers().length;
    const openTills = StorageService.getCashRegisterSessions().filter((s) => s.status === 'open').length;
    const leadsCount = StorageService.getSalesLeads().length;
    const transfersCount = StorageService.getStockTransfers().length;
    const returnsCount = StorageService.getReturnedItems().length;
    const storesCount = StorageService.getStores().length;
    const mtxCount = StorageService.getMoneyTransactions().length;
    const adminsCount = StorageService.getAdminMembers().length;
    const fyActive = StorageService.getFinancialYears().find((y) => y.status === 'Active');
    const logsCount = StorageService.getActivityLogs().length;

    const libBooksCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.LIB_BOOKS).length : 0;
    const trRoutesCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.TR_ROUTES).length : 0;
    const bdDormsCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.BD_DORMS).length : 0;
    const mlPlansCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.ML_PLANS).length : 0;
    const ufItemsCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.UF_ITEMS).length : 0;
    const mkEntriesCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.MK_ENTRIES).length : 0;
    const hlVisitsCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.HL_VISITS).length : 0;
    const exPapersCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.EX_PAPERS).length : 0;
    const spTeamsCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.SP_TEAMS).length : 0;
    const tpTripsCount = isSchoolMode ? getSchoolRecords(SCHOOL_SECTION_KEYS.TP_TRIPS).length : 0;
    const schoolTermsList = isSchoolMode ? StorageService.getSchoolTerms() : [];
    const activeSchoolTermObj = schoolTermsList.find((t) => t.status === 'active');
    const schoolExpensesCount = isSchoolMode ? StorageService.getInventoryExpenses().length : 0;

    return {
      purchases: `${purchasesCount} recorded`,
      stock_levels: `${products.length} products`,
      branches: `${branchesCount} branch${branchesCount === 1 ? '' : 'es'}`,
      batches: `${batchesCount} batch${batchesCount === 1 ? '' : 'es'}`,
      suppliers: `${suppliersCount} supplier${suppliersCount === 1 ? '' : 's'}`,
      register_cash: openTills > 0 ? `${openTills} open till` : 'Closed',
      sales_leads: `${leadsCount} lead${leadsCount === 1 ? '' : 's'}`,
      stock_transfers: `${transfersCount} transfer${transfersCount === 1 ? '' : 's'}`,
      stock_adjustment: 'Live stock audit',
      returned_items: `${returnsCount} return${returnsCount === 1 ? '' : 's'}`,
      stores: `${storesCount} store${storesCount === 1 ? '' : 's'}`,
      cash_flow: 'Inflows & outflows',
      money_transactions: `${mtxCount} entr${mtxCount === 1 ? 'y' : 'ies'}`,
      configurations: business.currency || settings.currency || 'UGX',
      management: `${adminsCount} admin${adminsCount === 1 ? '' : 's'}`,
      financial_year: fyActive ? fyActive.label : 'Fiscal years',
      activity_logs: `${logsCount} log${logsCount === 1 ? '' : 's'}`,
      school_library: `${libBooksCount} book${libBooksCount === 1 ? '' : 's'}`,
      school_transport: `${trRoutesCount} route${trRoutesCount === 1 ? '' : 's'}`,
      school_boarding: `${bdDormsCount} dorm${bdDormsCount === 1 ? '' : 's'}`,
      school_meals: `${mlPlansCount} plan${mlPlansCount === 1 ? '' : 's'}`,
      school_uniforms: `${ufItemsCount} item${ufItemsCount === 1 ? '' : 's'}`,
      school_marks: `${mkEntriesCount} mark${mkEntriesCount === 1 ? '' : 's'}`,
      school_exams: `${exPapersCount} paper${exPapersCount === 1 ? '' : 's'}`,
      school_sports: `${spTeamsCount} team${spTeamsCount === 1 ? '' : 's'}`,
      school_trips: `${tpTripsCount} trip${tpTripsCount === 1 ? '' : 's'}`,
      school_health: `${hlVisitsCount} visit${hlVisitsCount === 1 ? '' : 's'}`,
      school_terms: activeSchoolTermObj ? activeSchoolTermObj.name : `${schoolTermsList.length} terms`,
      school_expenses: `${schoolExpensesCount} recorded`,
    };
  }, [products, refreshTick, business.currency, settings.currency, isSchoolMode]);

  const availableCards = useMemo(
    () => (isSchoolMode ? [...FEATURE_CARDS, ...SCHOOL_FEATURE_CARDS] : FEATURE_CARDS),
    [isSchoolMode]
  );

  const activeCard = availableCards.find((c) => c.key === activeFeature) || null;
  const currency = business.currency || settings.currency || 'UGX';

  const permissionSummaryLabel = useMemo(() => {
    if (adminAccess.isOwner) return 'Owner · Full Admin Access';
    if (!adminAccess.isAssignedAdmin) return 'Restricted';
    const flags = (['view', 'add', 'edit', 'delete'] as const)
      .filter((k) => adminPerms[k])
      .map((k) => k.charAt(0).toUpperCase() + k.slice(1));
    return `${adminAccess.adminRole?.name || 'Admin'} (${flags.join(' / ') || 'None'})`;
  }, [adminAccess, adminPerms]);

  const allCategorySections = useMemo<FeatureCategorySection[]>(() => {
    if (!isSchoolMode) return GENERAL_FEATURE_SECTIONS;
    const schoolSection: FeatureCategorySection = {
      id: 'school-management',
      title: 'School Management',
      subtitle: 'Library, transport, boarding, meals, uniforms, marks, exams, sports, trips & terms',
      icon: GraduationCap,
      accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
      accentText: 'text-[#0E6A33] dark:text-emerald-400',
      items: SCHOOL_FEATURE_CARDS,
    };
    const financeSection = GENERAL_FEATURE_SECTIONS.find((s) => s.id === 'finance-cash');
    const otherSections = GENERAL_FEATURE_SECTIONS.filter((s) => s.id !== 'finance-cash');
    return financeSection
      ? [schoolSection, financeSection, ...otherSections]
      : [schoolSection, ...otherSections];
  }, [isSchoolMode]);

  const activeCategory = useMemo(
    () => allCategorySections.find((s) => s.id === activeCategoryId) || null,
    [allCategorySections, activeCategoryId]
  );

  const visibleSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const baseSections = activeCategory ? [activeCategory] : allCategorySections;

    return baseSections
      .map((section) => {
        if (!q) return section;
        const sectionMatches =
          section.title.toLowerCase().includes(q) ||
          section.subtitle.toLowerCase().includes(q);
        const items = sectionMatches
          ? section.items
          : section.items.filter(
              (item) =>
                item.title.toLowerCase().includes(q) ||
                item.subtitle.toLowerCase().includes(q)
            );
        return { ...section, items };
      })
      .filter((section) => section.items.length > 0);
  }, [allCategorySections, activeCategory, search]);

  const handleHeaderBack = () => {
    if (activeFeature) {
      setActiveFeature(null);
      return;
    }
    if (activeCategory) {
      setActiveCategoryId(null);
      setSearch('');
      return;
    }
    onBack();
  };

  if (!adminPerms.view) {
    return (
      <div className="max-w-xl mx-auto pt-6 pb-28 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Management Access Required</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Your current account does not have an active Management Admin Role with View permission.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const hasSearchQuery = search.trim().length > 0;

  return (
    <div className="max-w-4xl mx-auto pb-32 space-y-4 animate-fadeIn">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleHeaderBack}
            className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-black text-slate-900 dark:text-white truncate">
              {activeCard
                ? activeCard.title
                : activeCategory
                ? activeCategory.title
                : 'More Features'}
            </h1>
            <p className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 truncate">
              {activeCard
                ? activeCard.subtitle
                : activeCategory
                ? `${activeCategory.items.length} module${activeCategory.items.length === 1 ? '' : 's'} · ${activeCategory.subtitle}`
                : permissionSummaryLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <SetDefaultPageButton
            config={{
              screen: 'more-features',
              moreFeatureKey: activeFeature,
              label: activeCard ? `More Features · ${activeCard.title}` : 'More Features',
            }}
            compact
            onFeedback={showToast}
          />
          {(activeFeature || activeCategory) && (
            <button
              type="button"
              onClick={() => {
                setActiveFeature(null);
                setActiveCategoryId(null);
                setSearch('');
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              All Categories
            </button>
          )}
        </div>
      </div>

      {/* HUB VIEW: CATEGORIES LIST OR OPENED CATEGORY FEATURES */}
      {!activeFeature && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeCategory
                  ? `Search inside ${activeCategory.title}...`
                  : 'Search categories or features (Inventory, Cash Flow, School...)'
              }
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white shadow-xs"
            />
          </div>

          {!activeCategory && !hasSearchQuery ? (
            /* CLEAN CATEGORIES-ONLY VIEW */
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Feature Categories
                </h2>
                <span className="text-[10.5px] font-bold text-slate-400">
                  {allCategorySections.length} categories
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {allCategorySections.map((section) => {
                  const CategoryIcon = section.icon;
                  return (
                    <button
                      key={section.id}
                      id={`btn-more-category-${section.id}`}
                      type="button"
                      onClick={() => {
                        setActiveCategoryId(section.id);
                        setSearch('');
                      }}
                      className="group w-full flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/70 active:scale-[0.99] transition text-left shadow-xs cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform ${section.accentBg} ${section.accentText}`}
                        >
                          <CategoryIcon className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-black text-slate-900 dark:text-white leading-tight truncate">
                            {section.title}
                          </div>
                          <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                            {section.subtitle}
                          </p>
                          <span className="inline-block text-[10.5px] font-bold text-[#0E6A33] dark:text-emerald-400 mt-1">
                            {section.items.length} module{section.items.length === 1 ? '' : 's'}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-[#0E6A33] dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : visibleSections.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-2">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No matching features found
              </p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-xs font-extrabold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Clear search
              </button>
            </div>
          ) : (
            /* OPENED CATEGORY VIEW OR SEARCH RESULTS VIEW */
            <div className="space-y-4">
              {visibleSections.map((section, idx) => (
                <div
                  key={section.id}
                  className={`space-y-2.5 ${
                    idx > 0 ? 'pt-3 border-t border-slate-200/70 dark:border-slate-800' : 'pt-1'
                  }`}
                >
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[11px] font-black uppercase tracking-wider text-[#0E6A33] dark:text-emerald-400">
                      {section.title}
                    </h2>
                    <span className="text-[10.5px] font-bold text-slate-400">
                      {section.items.length} module{section.items.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-3 sm:gap-4">
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.key}
                          id={`btn-more-feature-${item.key}`}
                          type="button"
                          onClick={() => {
                            if (item.key === 'school_expenses' && onOpenExpenses) {
                              onOpenExpenses();
                              return;
                            }
                            setActiveCategoryId(section.id);
                            setActiveFeature(item.key);
                          }}
                          className="group flex flex-col items-center text-center p-1.5 sm:p-2 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/50 active:scale-[0.98] transition cursor-pointer"
                        >
                          <div
                            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform ${item.accentBg} ${item.accentText}`}
                          >
                            <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
                          </div>
                          <div className="text-[10.5px] sm:text-xs font-bold text-slate-900 dark:text-white mt-2 leading-tight break-normal w-full">
                            {item.title}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DETAIL VIEWS */}
      {activeFeature &&
        (activeFeature === 'purchases' ||
          activeFeature === 'stock_levels' ||
          activeFeature === 'branches' ||
          activeFeature === 'batches' ||
          activeFeature === 'suppliers' ||
          activeFeature === 'stock_transfers' ||
          activeFeature === 'stock_adjustment' ||
          activeFeature === 'returned_items' ||
          activeFeature === 'stores') && (
          <MoreFeaturesInventoryPanel
            feature={activeFeature}
            currency={currency}
            products={products}
            adminPerms={adminPerms}
            onDataChanged={handleMoreFeatureDataChanged}
            showToast={showToast}
          />
        )}

      {activeFeature &&
        (activeFeature === 'register_cash' ||
          activeFeature === 'sales_leads' ||
          activeFeature === 'cash_flow' ||
          activeFeature === 'money_transactions' ||
          activeFeature === 'configurations' ||
          activeFeature === 'financial_year' ||
          activeFeature === 'activity_logs') && (
          <MoreFeaturesFinancePanel
            feature={activeFeature}
            business={business}
            settings={settings}
            adminPerms={adminPerms}
            onUpdateSettings={onUpdateSettings}
            onUpdateBusiness={onUpdateBusiness}
            onDataChanged={handleMoreFeatureDataChanged}
            showToast={showToast}
          />
        )}

      {activeFeature === 'management' && (
        <MoreFeaturesManagementPanel
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_library' && (
        <SchoolLibraryPanel
          currency={currency}
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
          onSellBook={onSellInventoryProduct}
        />
      )}

      {isSchoolMode && activeFeature === 'school_transport' && (
        <SchoolTransportPanel
          currency={currency}
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_boarding' && (
        <SchoolBoardingPanel
          currency={currency}
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_meals' && (
        <SchoolMealsPanel
          currency={currency}
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_uniforms' && (
        <SchoolUniformsPanel
          currency={currency}
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_marks' && (
        <SchoolMarksPanel
          business={business}
          currency={currency}
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_exams' && (
        <SchoolExamsPanel
          business={business}
          currency={currency}
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_sports' && (
        <SchoolSportsPanel
          currency={currency}
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_trips' && (
        <SchoolTripsPanel
          currency={currency}
          adminPerms={adminPerms}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_health' && (
        <SchoolHealthPanel
          business={business}
          adminPerms={adminPerms}
          onOpenStudentRegistration={onOpenStudentRegistration}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {isSchoolMode && activeFeature === 'school_terms' && (
        <SchoolTermManagementPanel
          business={business}
          currency={currency}
          adminPerms={adminPerms}
          onOpenStudentRegistration={onOpenStudentRegistration}
          onDataChanged={handleMoreFeatureDataChanged}
          showToast={showToast}
        />
      )}

      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
};
