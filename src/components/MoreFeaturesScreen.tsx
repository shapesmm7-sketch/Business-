import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Building2,
  CalendarRange,
  ChevronRight,
  CreditCard,
  Layers,
  Lock,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Warehouse,
} from 'lucide-react';
import { AppSettings, BusinessProfile, InventoryProduct, MoreFeatureKey } from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { MoreFeaturesInventoryPanel } from './MoreFeaturesInventoryPanel';
import { MoreFeaturesFinancePanel } from './MoreFeaturesFinancePanel';
import { MoreFeaturesManagementPanel } from './MoreFeaturesManagementPanel';
import { SetDefaultPageButton } from './SetDefaultPageButton';

interface MoreFeaturesScreenProps {
  business: BusinessProfile;
  settings: AppSettings;
  initialFeature?: MoreFeatureKey | null;
  onUpdateSettings: (updated: AppSettings) => void;
  onUpdateBusiness: (updated: BusinessProfile) => void;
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

const FEATURE_CARDS: FeatureCardItem[] = [
  {
    key: 'purchases',
    title: 'Purchases',
    subtitle: 'Stock buying & supplier invoices',
    icon: ShoppingBag,
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    accentText: 'text-[#0E6A33] dark:text-emerald-400',
  },
  {
    key: 'stock_levels',
    title: 'Stock levels',
    subtitle: 'Thresholds, low stock & valuation',
    icon: BarChart3,
    accentBg: 'bg-teal-50 dark:bg-teal-950/60',
    accentText: 'text-teal-700 dark:text-teal-400',
  },
  {
    key: 'branches',
    title: 'Branches',
    subtitle: 'Outlets & branch locations',
    icon: Building2,
    accentBg: 'bg-indigo-50 dark:bg-indigo-950/60',
    accentText: 'text-indigo-700 dark:text-indigo-400',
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
    key: 'suppliers',
    title: 'Suppliers',
    subtitle: 'Vendors & supply contacts',
    icon: Truck,
    accentBg: 'bg-amber-50 dark:bg-amber-950/60',
    accentText: 'text-amber-700 dark:text-amber-400',
  },
  {
    key: 'register_cash',
    title: 'Register Cash',
    subtitle: 'Till float, pay-ins & closing',
    icon: Wallet,
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    accentText: 'text-[#0E6A33] dark:text-emerald-400',
  },
  {
    key: 'sales_leads',
    title: 'Sales leads',
    subtitle: 'Prospects pipeline & conversion',
    icon: Users,
    accentBg: 'bg-violet-50 dark:bg-violet-950/60',
    accentText: 'text-violet-700 dark:text-violet-400',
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
    key: 'returned_items',
    title: 'Returned items',
    subtitle: 'Customer & supplier returns',
    icon: RotateCcw,
    accentBg: 'bg-rose-50 dark:bg-rose-950/60',
    accentText: 'text-rose-700 dark:text-rose-400',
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
    key: 'configurations',
    title: 'Configurations',
    subtitle: 'Currency, tax, numbering & stock',
    icon: Settings2,
    accentBg: 'bg-slate-100 dark:bg-slate-800',
    accentText: 'text-slate-700 dark:text-slate-300',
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
    key: 'financial_year',
    title: 'Financial year',
    subtitle: 'Fiscal periods & annual net',
    icon: CalendarRange,
    accentBg: 'bg-indigo-50 dark:bg-indigo-950/60',
    accentText: 'text-indigo-700 dark:text-indigo-400',
  },
  {
    key: 'activity_logs',
    title: 'Activity logs',
    subtitle: 'Audit trail of business actions',
    icon: Activity,
    accentBg: 'bg-amber-50 dark:bg-amber-950/60',
    accentText: 'text-amber-700 dark:text-amber-400',
  },
];

export const MoreFeaturesScreen: React.FC<MoreFeaturesScreenProps> = ({
  business,
  settings,
  initialFeature = null,
  onUpdateSettings,
  onUpdateBusiness,
  onBack,
}) => {
  const [activeFeature, setActiveFeature] = useState<MoreFeatureKey | null>(initialFeature || null);
  const [search, setSearch] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialFeature) {
      setActiveFeature(initialFeature);
    }
  }, [initialFeature]);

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
    };
  }, [products, refreshTick, business.currency, settings.currency]);

  const activeCard = FEATURE_CARDS.find((c) => c.key === activeFeature) || null;
  const currency = business.currency || settings.currency || 'UGX';

  const permissionSummaryLabel = useMemo(() => {
    if (adminAccess.isOwner) return 'Owner · Full Admin Access';
    if (!adminAccess.isAssignedAdmin) return 'Restricted';
    const flags = (['view', 'add', 'edit', 'delete'] as const)
      .filter((k) => adminPerms[k])
      .map((k) => k.charAt(0).toUpperCase() + k.slice(1));
    return `${adminAccess.adminRole?.name || 'Admin'} (${flags.join(' / ') || 'None'})`;
  }, [adminAccess, adminPerms]);

  const filteredCards = FEATURE_CARDS.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
  });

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

  return (
    <div className="max-w-4xl mx-auto pb-32 space-y-4 animate-fadeIn">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => (activeFeature ? setActiveFeature(null) : onBack())}
            className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-black text-slate-900 dark:text-white truncate">
              {activeCard ? activeCard.title : 'More Features'}
            </h1>
            <p className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 truncate">
              {activeCard ? activeCard.subtitle : permissionSummaryLabel}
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
          {activeFeature && (
            <button
              type="button"
              onClick={() => setActiveFeature(null)}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              All Features
            </button>
          )}
        </div>
      </div>

      {/* HUB VIEW (17 FEATURES) */}
      {!activeFeature && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search features (Purchases, Branches, Management, Cash Flow...)"
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white shadow-xs"
            />
          </div>

          <div className="grid grid-cols-4 gap-3 sm:gap-4">
            {filteredCards.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  id={`btn-more-feature-${item.key}`}
                  type="button"
                  onClick={() => setActiveFeature(item.key)}
                  className="group flex flex-col items-center text-center p-2 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/50 active:scale-[0.98] transition cursor-pointer"
                >
                  <div
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform ${item.accentBg} ${item.accentText}`}
                  >
                    <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
                  </div>
                  <div className="text-[11px] sm:text-xs font-bold text-slate-900 dark:text-white mt-2 leading-tight break-words w-full">
                    {item.title}
                  </div>
                </button>
              );
            })}
          </div>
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

      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
};
