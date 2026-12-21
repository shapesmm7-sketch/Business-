import React, { useEffect, useState } from 'react';
import {
  FileText,
  ChevronRight,
  LayoutGrid,
  Scan,
  Lock,
} from 'lucide-react';
import { ActiveScreen, BusinessProfile, Receipt, InventoryTab, QrCategoryId } from '../types';
import { t } from '../utils/i18n';
import { AdMobNativeAd } from './AdMobNativeAd';
import { ADMOB_UNITS } from '../services/admobService';
import { CategoryPhotoIcon, CategoryPhotoKind } from './CategoryPhotoIcon';
import { getBusinessTypeConfig } from '../utils/businessTypeConfig';
import { StorageService } from '../services/storage';

interface HomeScreenProps {
  business: BusinessProfile;
  stats: {
    totalReceipts: number;
    totalInvoices?: number;
    todayReceipts: number;
    todaySales: number;
    pendingInvoices?: number;
    totalOutstanding?: number;
    recentReceipts: Receipt[];
  };
  activeTemplate: string;
  onNavigate: (screen: ActiveScreen) => void;
  onNavigateToInventory?: (
    tab?: InventoryTab,
    showAddInline?: boolean,
    explicitCategory?: 'products' | 'money' | 'people' | null
  ) => void;
  onNavigateToQrCategory?: (category: QrCategoryId) => void;
  onNavigateToSectorWorkspace?: (sectionKey?: string) => void;
  onSelectReceipt: (receipt: Receipt) => void;
  onShareReceipt: (receipt: Receipt) => void;
  onOpenCustomerView?: (page: any) => void;
  onOpenQrScanner?: () => void;
}

interface HomeGridButton {
  id: string;
  label: string;
  iconKind: CategoryPhotoKind;
  onClick: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  business,
  onNavigate,
  onNavigateToInventory,
  onNavigateToQrCategory,
  onNavigateToSectorWorkspace,
  onOpenQrScanner,
}) => {
  const lang = business?.language;
  const typeConfig = getBusinessTypeConfig(business?.businessType);
  const hasCustomType = Boolean(business?.businessType);
  const isSchoolMode = business?.businessType === 'school';
  const isServicesMode = business?.businessType === 'services';
  const isTransportMode = business?.businessType === 'transport-logistics';
  const isHotelMode = business?.businessType === 'hotels-restaurant';

  const [entitlements, setEntitlements] = useState(() => StorageService.getEntitlements());
  useEffect(() => {
    const syncEntitlements = () => setEntitlements(StorageService.getEntitlements());
    window.addEventListener('brivu_subscription_changed', syncEntitlements);
    window.addEventListener('brivu_auth_changed', syncEntitlements);
    window.addEventListener('brivu_data_refreshed', syncEntitlements);
    window.addEventListener('storage', syncEntitlements);
    return () => {
      window.removeEventListener('brivu_subscription_changed', syncEntitlements);
      window.removeEventListener('brivu_auth_changed', syncEntitlements);
      window.removeEventListener('brivu_data_refreshed', syncEntitlements);
      window.removeEventListener('storage', syncEntitlements);
    };
  }, []);

  const openQrCategory = (category: QrCategoryId) => {
    if (onNavigateToQrCategory) {
      onNavigateToQrCategory(category);
    } else {
      onNavigate('qr-hosting');
    }
  };

  const openInventoryTab = (
    tab: InventoryTab,
    category: 'products' | 'money' | 'people'
  ) => {
    if (onNavigateToInventory) {
      onNavigateToInventory(tab, false, category);
    } else {
      onNavigate('inventory');
    }
  };

  const openSectorScreen = (screen: ActiveScreen, sectionKey?: string) => {
    if (screen === 'sector-workspace') {
      if (onNavigateToSectorWorkspace) {
        onNavigateToSectorWorkspace(sectionKey);
      } else {
        onNavigate('sector-workspace');
      }
    } else {
      onNavigate(screen);
    }
  };

  // Extra business-specific tools from homeShortcuts that are not standard inventory tabs
  const extraProductShortcuts: HomeGridButton[] = [];
  const extraPeopleShortcuts: HomeGridButton[] = [];

  typeConfig.homeShortcuts.forEach((spec) => {
    if (spec.target.type === 'screen') {
      const targetScreen = spec.target.screen;
      const targetSectionKey = spec.target.sectionKey;
      const btn: HomeGridButton = {
        id: spec.id,
        label: spec.label,
        iconKind: spec.iconKind,
        onClick: () => openSectorScreen(targetScreen, targetSectionKey),
      };
      if (targetScreen === 'sector-workspace' && targetSectionKey === 'students') {
        extraPeopleShortcuts.push(btn);
      } else {
        extraProductShortcuts.push(btn);
      }
    } else if (spec.target.type === 'qr') {
      const qrCategory = spec.target.category;
      if (qrCategory === 'events' || spec.id === 'btn-home-shortcut-events') {
        return;
      }
      extraProductShortcuts.push({
        id: spec.id,
        label: spec.label,
        iconKind: spec.iconKind,
        onClick: () => openQrCategory(qrCategory),
      });
    }
  });

  // SECTION 1: PRODUCTS (All inventory products buttons + sector-specific product/operation/event tools)
  const hotelMenuShortcut = isHotelMode
    ? extraProductShortcuts.find((btn) => btn.id === 'btn-home-shortcut-hotel-menu')
    : undefined;
  const remainingProductShortcuts = hotelMenuShortcut
    ? extraProductShortcuts.filter((btn) => btn.id !== hotelMenuShortcut.id)
    : extraProductShortcuts;

  const productsButtons: HomeGridButton[] = [
    ...(hotelMenuShortcut ? [hotelMenuShortcut] : []),
    {
      id: 'btn-home-shortcut-stock',
      label: hasCustomType ? typeConfig.inventoryLabels.stockTitle : (t('stock', lang) || 'Stock'),
      iconKind: 'stock',
      onClick: () => openInventoryTab('stock', 'products'),
    },
    {
      id: 'btn-home-shortcut-sales',
      label: hasCustomType ? typeConfig.inventoryLabels.salesTitle : 'Sales',
      iconKind: 'sales',
      onClick: () => openInventoryTab('sales', 'products'),
    },
    ...(isHotelMode
      ? [
          {
            id: 'btn-home-shortcut-orders',
            label: 'Orders',
            iconKind: 'orders' as CategoryPhotoKind,
            onClick: () => openInventoryTab('orders', 'products'),
          },
          {
            id: 'btn-home-shortcut-services',
            label: 'Facilities & Services',
            iconKind: 'hotel-services' as CategoryPhotoKind,
            onClick: () => openInventoryTab('services', 'products'),
          },
        ]
      : []),
    {
      id: 'btn-home-shortcut-shopping',
      label: hasCustomType ? typeConfig.inventoryLabels.shoppingTitle : 'List',
      iconKind: 'shopping-list',
      onClick: () => openInventoryTab('shoppingList', 'products'),
    },
    ...remainingProductShortcuts,
  ];

  // SECTION 2: MONEY (Expenses and Debts/Fees; Reports stays in the top featured card)
  const moneyButtons: HomeGridButton[] = [
    {
      id: 'btn-home-shortcut-expenses',
      label: hasCustomType ? typeConfig.inventoryLabels.expensesTitle : (t('expenses', lang) || 'Expenses'),
      iconKind: 'expenses',
      onClick: () => openInventoryTab('expense', 'money'),
    },
    {
      id: 'btn-home-shortcut-debts',
      label: hasCustomType ? typeConfig.inventoryLabels.debtsTitle : (t('debtors', lang) || 'Debts'),
      iconKind: isSchoolMode ? 'fees' : 'debts',
      onClick: () => openInventoryTab('debts', 'money'),
    },
  ];

  // SECTION 3: PEOPLE (All inventory people buttons + Students for schools)
  const peopleButtons: HomeGridButton[] = [
    ...extraPeopleShortcuts,
    {
      id: 'btn-home-shortcut-clients',
      label: hasCustomType ? typeConfig.inventoryLabels.clientsTitle : (t('clients', lang) || 'Clients'),
      iconKind: 'clients',
      onClick: () => openInventoryTab('customers', 'people'),
    },
    ...(isSchoolMode
      ? [
          {
            id: 'btn-home-shortcut-classes',
            label: 'Classes & Teachers',
            iconKind: 'staff' as CategoryPhotoKind,
            onClick: () => openInventoryTab('classes', 'people'),
          },
        ]
      : []),
    ...(!isSchoolMode && !isServicesMode && !isHotelMode
      ? [
          {
            id: 'btn-home-shortcut-agents',
            label: isTransportMode ? 'Agents' : 'Agent',
            iconKind: 'agent' as CategoryPhotoKind,
            onClick: () => openInventoryTab('agents', 'people'),
          },
        ]
      : []),
    {
      id: 'btn-home-shortcut-staff',
      label: hasCustomType ? typeConfig.inventoryLabels.staffTitle : 'Staff',
      iconKind: 'staff',
      onClick: () => openInventoryTab('workers', 'people'),
    },
  ];

  const allHomeButtons: HomeGridButton[] = [
    ...productsButtons,
    ...moneyButtons,
    ...peopleButtons,
  ];

  const authUser = StorageService.getAuthUser();
  const isAssignedAdmin = Boolean(authUser?.isAssignedAdmin);
  const adminAccess = StorageService.getActiveAdminAccess();
  if (isAssignedAdmin && !adminAccess.permissions.view) {
    return (
      <div className="space-y-4 pt-6 pb-28 animate-fadeIn max-w-xl mx-auto">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-rose-200 dark:border-rose-900/60 p-6 text-center space-y-2 shadow-xs">
          <div className="text-sm font-black text-rose-700 dark:text-rose-300">
            Admin View Access Restricted
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Your assigned admin role ({authUser?.adminRole?.name || 'Admin'}) does not currently permit viewing records or files for {authUser?.businessOwnerEmail}. Contact the business owner to enable View access.
          </p>
        </div>
      </div>
    );
  }
  const isWorkerSession = Boolean(authUser?.isWorkerSession && !isAssignedAdmin);
  if (isWorkerSession) {
    const actorCtx = StorageService.getActiveActorContext();
    const ap = actorCtx.allowedPages;
    const workerCards: HomeGridButton[] = [
      ...(ap.sales
        ? [
            {
              id: 'btn-worker-home-sales',
              label: hasCustomType ? typeConfig.inventoryLabels.salesTitle : 'Sales',
              iconKind: 'sales' as CategoryPhotoKind,
              onClick: () => openInventoryTab('sales', 'products'),
            },
          ]
        : []),
      ...(ap.stock
        ? [
            {
              id: 'btn-worker-home-stock',
              label: hasCustomType ? typeConfig.inventoryLabels.stockTitle : (t('stock', lang) || 'Stock'),
              iconKind: 'stock' as CategoryPhotoKind,
              onClick: () => openInventoryTab('stock', 'products'),
            },
          ]
        : []),
      ...(ap.qrHosting
        ? [
            {
              id: 'btn-worker-home-qr',
              label: 'QR Code',
              iconKind: 'qr-host' as CategoryPhotoKind,
              onClick: () => onNavigate('qr-hosting'),
            },
          ]
        : []),
      ...(ap.receipts
        ? [
            {
              id: 'btn-worker-home-receipts',
              label: t('receipts_and_invoices', lang) || 'Receipts & Invoices',
              iconKind: 'receipts-invoices' as CategoryPhotoKind,
              onClick: () => onNavigate('receipts-invoices'),
            },
          ]
        : []),
      ...(ap.customers
        ? [
            {
              id: 'btn-worker-home-customers',
              label: hasCustomType ? typeConfig.inventoryLabels.clientsTitle : (t('clients', lang) || 'Clients'),
              iconKind: 'clients' as CategoryPhotoKind,
              onClick: () => openInventoryTab('customers', 'people'),
            },
          ]
        : []),
      ...(ap.expense
        ? [
            {
              id: 'btn-worker-home-expense',
              label: hasCustomType ? typeConfig.inventoryLabels.expensesTitle : (t('expenses', lang) || 'Expenses'),
              iconKind: 'expenses' as CategoryPhotoKind,
              onClick: () => openInventoryTab('expense', 'money'),
            },
          ]
        : []),
      ...(ap.debts
        ? [
            {
              id: 'btn-worker-home-debts',
              label: hasCustomType ? typeConfig.inventoryLabels.debtsTitle : (t('debtors', lang) || 'Debts'),
              iconKind: (isSchoolMode ? 'fees' : 'debts') as CategoryPhotoKind,
              onClick: () => openInventoryTab('debts', 'money'),
            },
          ]
        : []),
      ...(ap.report
        ? [
            {
              id: 'btn-worker-home-report',
              label: isTransportMode ? 'Reports' : 'Report',
              iconKind: 'report' as CategoryPhotoKind,
              onClick: () => openInventoryTab('report', 'money'),
            },
          ]
        : []),
      ...(ap.shoppingList
        ? [
            {
              id: 'btn-worker-home-list',
              label: hasCustomType ? typeConfig.inventoryLabels.shoppingTitle : 'List',
              iconKind: 'shopping-list' as CategoryPhotoKind,
              onClick: () => openInventoryTab('shoppingList', 'products'),
            },
          ]
        : []),
      ...(ap.services
        ? [
            {
              id: 'btn-worker-home-services',
              label: 'Facilities & Services',
              iconKind: 'hotel-services' as CategoryPhotoKind,
              onClick: () => openInventoryTab('services', 'products'),
            },
          ]
        : []),
      ...(ap.workers
        ? [
            {
              id: 'btn-worker-home-staff',
              label: hasCustomType ? typeConfig.inventoryLabels.staffTitle : 'Staff',
              iconKind: 'staff' as CategoryPhotoKind,
              onClick: () => openInventoryTab('workers', 'people'),
            },
          ]
        : []),
    ];

    return (
      <div className="space-y-4 pt-4 pb-28 animate-fadeIn max-w-xl mx-auto">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
          <div className="space-y-1 text-center">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              Worker Mode · {actorCtx.actorRole}
            </span>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {actorCtx.actorName}
            </h2>
            {actorCtx.branchName && (
              <p className="text-xs text-slate-500 dark:text-slate-400">Branch: {actorCtx.branchName}</p>
            )}
          </div>

          {ap.orders && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                id="btn-worker-home-orders"
                type="button"
                onClick={() => openInventoryTab('orders', 'products')}
                className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition cursor-pointer"
              >
                {!entitlements.canUseHotelOrders && <Lock className="w-4 h-4 text-amber-400" />}
                <span>Orders</span>
              </button>

              {actorCtx.permissions.createOrders !== false && entitlements.canUseHotelOrders && (
                <button
                  id="btn-worker-home-create-order"
                  type="button"
                  onClick={() => {
                    openInventoryTab('orders', 'products');
                    setTimeout(() => {
                      window.dispatchEvent(new CustomEvent('brivu_open_create_order'));
                    }, 80);
                  }}
                  className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-[#0E6A33] hover:bg-[#0B5529] text-white font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition cursor-pointer"
                >
                  <span>+ Create Order</span>
                </button>
              )}
            </div>
          )}

          {workerCards.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-0.5">
                Allowed Pages
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {workerCards.map((card) => (
                  <button
                    key={card.id}
                    id={card.id}
                    type="button"
                    onClick={card.onClick}
                    className="group bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl px-2.5 py-3 min-h-[104px] flex flex-col items-center justify-center gap-2 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/40 dark:hover:bg-slate-800 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <CategoryPhotoIcon
                      kind={card.iconKind}
                      className="w-[64px] h-[48px] group-hover:scale-105 transition-transform"
                      alt={card.label}
                    />
                    <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 text-center leading-tight line-clamp-2">
                      {card.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {StorageService.getActiveAdminAccess().permissions.view && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                id="btn-worker-home-more-features"
                type="button"
                onClick={() => onNavigate('more-features')}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/70 active:scale-[0.99] transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#0E6A33] text-white flex items-center justify-center shrink-0">
                    <LayoutGrid className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      More Features
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      Admin Management, Purchases, Cash Flow &amp; more
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pt-1 pb-36 sm:pb-40 animate-fadeIn max-w-7xl mx-auto">
      {/* TOP FEATURED BANNER: HOST QR CODE */}
      <button
        id="btn-main-qr-hosting"
        type="button"
        onClick={() => onNavigate('qr-hosting')}
        className="w-full group flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white shadow-xs active:scale-[0.99] transition-all text-left cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <CategoryPhotoIcon
            kind="qr-host"
            className="w-12 h-12 rounded-xl border-white/25 bg-white/15 group-hover:scale-105 transition-transform"
            alt="Host QR code"
          />
          <div className="min-w-0">
            <div className="text-[17px] sm:text-lg font-extrabold tracking-tight text-white leading-snug truncate">
              Host QR code
            </div>
            <p className="text-xs sm:text-[13px] text-emerald-50/90 font-normal leading-snug truncate mt-0.5">
              {typeConfig.qrBannerSubtitle}
            </p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-white/90 shrink-0 group-hover:translate-x-0.5 transition-transform" />
      </button>



      {/* QUICK ACTIONS HEADER */}
      <div className="space-y-4 pt-1">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[17px] sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t('quick_actions', lang) || 'Quick actions'}
          </h2>
        </div>

        {/* TWO FEATURED PRIMARY CARDS: RECEIPTS & INVOICES + REPORTS */}
        <div className="grid grid-cols-2 gap-3">
          {/* RECEIPTS & INVOICES */}
          <button
            id="btn-main-receipts-invoices"
            type="button"
            onClick={() => onNavigate('receipts-invoices')}
            className="group flex flex-col justify-between p-4 rounded-2xl bg-[#0B2817] hover:bg-[#10341F] dark:bg-[#0D2E1B] dark:hover:bg-[#133C24] border border-[#174128] text-white active:scale-[0.985] transition-all text-left min-h-[126px] shadow-xs cursor-pointer"
          >
            <CategoryPhotoIcon
              kind="receipts-invoices"
              className="w-11 h-11 rounded-xl bg-white/10 border-white/15 group-hover:scale-105 transition-transform"
              alt="Receipts and Invoices"
            />

            <div className="mt-2.5">
              <div className="text-[15px] sm:text-base font-extrabold tracking-tight text-white leading-tight">
                {t('receipts_and_invoices', lang)}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300/90 font-normal mt-1 leading-snug">
                Create and manage
              </p>
            </div>
          </button>

          {/* REPORTS (Replaces Inventory card at top of Home) */}
          <button
            id="btn-main-reports"
            type="button"
            onClick={() => openInventoryTab('report', 'money')}
            className="group flex flex-col justify-between p-4 rounded-2xl bg-[#E4F3E7] hover:bg-[#D7EDDC] dark:bg-emerald-950/70 dark:hover:bg-emerald-900/70 border border-[#CBE7D1] dark:border-emerald-800/70 active:scale-[0.985] transition-all text-left min-h-[126px] shadow-xs cursor-pointer"
          >
            <CategoryPhotoIcon
              kind="report"
              className="w-14 h-11 rounded-xl border-[#BCE0C4] dark:border-emerald-700/70 group-hover:scale-105 transition-transform"
              alt="Reports"
            />

            <div className="mt-2.5">
              <div className="text-[15px] sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                Reports
              </div>
              <p className="text-[11px] sm:text-xs text-slate-600 dark:text-emerald-100/80 font-normal mt-1 leading-snug">
                Sales, profit &amp; analytics
              </p>
            </div>
          </button>
        </div>

        {/* UNIFIED 3-PER-LINE GRID (No separate Products, Money, or People section gaps) */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-1">
          {allHomeButtons.map((item) => {
            const isLockedEvents = item.id === 'btn-home-shortcut-events' && !entitlements.canUseEvents;
            const isLockedOrders = item.id === 'btn-home-shortcut-orders' && !entitlements.canUseHotelOrders;
            return (
              <button
                key={item.id}
                id={item.id}
                type="button"
                onClick={item.onClick}
                className="relative group bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-2 py-2.5 min-h-[104px] flex flex-col items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.98] transition-all cursor-pointer"
              >
                {isLockedEvents && (
                  <span
                    title="Available on Growth & Enterprise plans"
                    className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 text-[9px] font-black uppercase tracking-tight"
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>Growth+</span>
                  </span>
                )}
                {isLockedOrders && (
                  <span
                    title="Available on Enterprise plan only"
                    className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/80 text-violet-800 dark:text-violet-300 text-[9px] font-black uppercase tracking-tight"
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>Enterprise</span>
                  </span>
                )}
                <CategoryPhotoIcon
                  kind={item.iconKind}
                  className="w-[72px] h-[54px] sm:w-[80px] sm:h-[60px] group-hover:scale-105 transition-transform"
                  alt={item.label}
                />
                <span className="text-[12px] sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 text-center leading-tight max-w-full px-0.5">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* MORE FEATURES BUTTON BELOW QUICK ACTIONS */}
        <button
          id="btn-home-more-features"
          type="button"
          onClick={() => onNavigate('more-features')}
          className="w-full group flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-slate-800/80 active:scale-[0.99] transition-all text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E4F3E7] dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-400 border border-[#CBE7D1] dark:border-emerald-800/70 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                More Features
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                Purchases, stock transfers, branches, cash flow, management &amp; more
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-[#0E6A33] dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        {/* BOTTOM TEXT-ICON LINKS: QUOTATION & SCAN QR CODE */}
        <div className="pt-2 px-1 flex items-center gap-6">
          <button
            id="btn-home-quotation"
            type="button"
            onClick={() => onNavigate('create-quotation')}
            className="inline-flex items-center gap-2 min-h-[44px] text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 whitespace-nowrap cursor-pointer active:opacity-70 transition"
          >
            <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 stroke-[2.2]" />
            <span>Quotation</span>
          </button>

          {onOpenQrScanner && (
            <button
              id="btn-home-scan-qr"
              type="button"
              onClick={onOpenQrScanner}
              className="inline-flex items-center gap-2 min-h-[44px] text-sm sm:text-[15px] font-extrabold text-[#0E6A33] dark:text-emerald-400 hover:text-[#0B592B] dark:hover:text-emerald-300 whitespace-nowrap cursor-pointer active:opacity-70 transition"
            >
              <Scan className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400 shrink-0 stroke-[2.2]" />
              <span>{t('scan_qr', lang) || 'Scan QR Code'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Native Advanced Ad */}
      <div className="pt-2">
        <AdMobNativeAd
          context="home"
          variant="bottom"
          unitId={ADMOB_UNITS.NATIVE_ADVANCED}
        />
      </div>

      {/* Public App Identity & Legal Links Footer */}
      <footer className="pt-2 pb-1 px-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200/70 dark:border-slate-800/80">
        <span className="font-semibold text-slate-600 dark:text-slate-300">
          Briivu · POS, Inventory, Receipts &amp; Business Integrations
        </span>
        <div className="flex items-center gap-3">
          <a
            href="/privacypolicy"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState({}, '', '/privacypolicy');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className="font-semibold hover:text-emerald-700 dark:hover:text-emerald-400 underline underline-offset-2"
          >
            Privacy Policy
          </a>
          <span aria-hidden="true">&middot;</span>
          <a
            href="/termsofuse"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState({}, '', '/termsofuse');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className="font-semibold hover:text-emerald-700 dark:hover:text-emerald-400 underline underline-offset-2"
          >
            Terms of Use
          </a>
        </div>
      </footer>
    </div>
  );
};
