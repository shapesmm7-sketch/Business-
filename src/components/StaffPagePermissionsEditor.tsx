import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  ShieldCheck,
} from 'lucide-react';
import {
  BusinessTypeId,
  OrderPermissionKey,
  QrPermissionKey,
  StaffOrderPermissions,
  StaffQrPermissions,
  WorkerAllowedPages,
  WorkerPageKey,
} from '../types';
import {
  ALL_OFF_ALLOWED_PAGES,
  ALL_OFF_ORDER_PERMISSIONS,
  DEFAULT_WORKER_QR_PERMISSIONS,
  FULL_OWNER_ALLOWED_PAGES,
  FULL_OWNER_ORDER_PERMISSIONS,
  FULL_QR_ACCESS_PERMISSIONS,
  getWorkerPageOptionsForBusiness,
} from '../utils/orderHelpers';

interface PageActionDef {
  id: string;
  label: string;
  description: string;
  /** Mapped OrderPermissionKey flags toggled together by this action. */
  orderKeys?: OrderPermissionKey[];
  /** Optional QR permission flag toggled by this action. */
  qrKey?: QrPermissionKey;
  /** Represents read-only viewing of the page itself (always ON when page is ON unless toggled off). */
  isViewToggle?: boolean;
  isDanger?: boolean;
  category?: 'View' | 'Add' | 'Edit' | 'Status' | 'Payments' | 'Delete' | 'Other';
}

function getActionsForPage(pageKey: WorkerPageKey, pageLabel: string): PageActionDef[] {
  switch (pageKey) {
    case 'sales':
      return [
        { id: 'sales-view', label: 'View', description: 'Open Sales page and view own recorded sales', isViewToggle: true, category: 'View' },
        { id: 'sales-add', label: 'Add', description: 'Record new sales and deduct stock', orderKeys: ['createSales'], category: 'Add' },
        { id: 'sales-edit', label: 'Edit', description: 'Edit existing sales entries and quantities', orderKeys: ['editSales'], category: 'Edit' },
        { id: 'sales-override', label: 'Override Prices', description: 'Sell outside configured price limits', orderKeys: ['overridePrices'], category: 'Edit' },
        { id: 'sales-delete', label: 'Delete', description: 'Delete saved sales records', orderKeys: ['deleteSales'], isDanger: true, category: 'Delete' },
      ];
    case 'stock':
      return [
        { id: 'stock-view', label: 'View', description: 'View stock items, quantities, and prices', isViewToggle: true, category: 'View' },
        { id: 'stock-add', label: 'Add & Edit', description: 'Add new products, restock items, and update prices', orderKeys: ['manageStock'], category: 'Add' },
        { id: 'stock-delete', label: 'Delete', description: 'Delete stock items or categories', orderKeys: ['deleteStock'], isDanger: true, category: 'Delete' },
      ];
    case 'orders':
      return [
        { id: 'orders-view-own', label: 'View Own Orders', description: 'See orders placed or assigned to this staff member', orderKeys: ['viewOwnOrders', 'viewAssignedOrders'], category: 'View' },
        { id: 'orders-view-dept', label: 'View Department Queue', description: 'See orders sent to their department', orderKeys: ['viewDepartmentOrders'], category: 'View' },
        { id: 'orders-view-all', label: 'View All Branch Orders', description: 'See orders from every staff member (Admin only if left off)', orderKeys: ['viewOrders', 'viewAllOrders'], category: 'View' },
        { id: 'orders-add', label: 'Add Orders', description: 'Create new menu, bar, or room orders', orderKeys: ['createOrders'], category: 'Add' },
        { id: 'orders-status-prep', label: 'Status: Preparing & Ready', description: 'Move orders to Preparing and Ready', orderKeys: ['prepareItems'], category: 'Status' },
        { id: 'orders-status-done', label: 'Status: Served / Completed', description: 'Mark orders Served, Completed, or Checked In/Out', orderKeys: ['updateOrderStatus'], category: 'Status' },
        { id: 'orders-accept', label: 'Accept / Claim Orders', description: 'Accept incoming orders or claim queued tasks', orderKeys: ['acceptOrders'], category: 'Edit' },
        { id: 'orders-forward', label: 'Forward / Reassign', description: 'Forward orders to another staff member or department', orderKeys: ['forwardOrders'], category: 'Edit' },
        { id: 'orders-edit-price', label: 'Discounts & Price Edit', description: 'Apply discounts or adjust item prices', orderKeys: ['applyDiscounts', 'overridePrices'], category: 'Edit' },
        { id: 'orders-cancel', label: 'Cancel Orders', description: 'Cancel uncompleted orders', orderKeys: ['cancelOrders'], isDanger: true, category: 'Edit' },
        { id: 'orders-pay', label: 'Record Payments', description: 'Record full or partial order payments', orderKeys: ['recordPayments'], category: 'Payments' },
        { id: 'orders-pay-complete', label: 'Complete & Verify Payments', description: 'Mark orders paid and approve payment checks', orderKeys: ['completePayments', 'confirmPaymentVerification'], category: 'Payments' },
        { id: 'orders-refund', label: 'Refund Orders', description: 'Issue refunds on paid orders', orderKeys: ['refundOrders'], isDanger: true, category: 'Payments' },
        { id: 'orders-print', label: 'Print Tickets & Receipts', description: 'Print order tickets and customer receipts', orderKeys: ['printTicketsAndReceipts'], category: 'Other' },
        { id: 'orders-delete', label: 'Delete Pending Orders', description: 'Delete pending orders only', orderKeys: ['deleteOrders'], isDanger: true, category: 'Delete' },
      ];
    case 'services':
      return [
        { id: 'services-view', label: 'View', description: 'View facilities, usage logs, and rates', orderKeys: ['viewFacilities'], category: 'View' },
        { id: 'services-add', label: 'Add Usage', description: 'Check guests or customers into facilities', orderKeys: ['recordFacilityUsage'], category: 'Add' },
        { id: 'services-edit', label: 'Edit Facilities & Payments', description: 'Create/edit facilities and verify payments', orderKeys: ['manageFacilities', 'editFacilityPayments'], category: 'Edit' },
        { id: 'services-delete', label: 'Delete', description: 'Delete facilities or usage records', orderKeys: ['deleteFacilities'], isDanger: true, category: 'Delete' },
      ];
    case 'receipts':
      return [
        { id: 'receipts-view', label: 'View & Print', description: 'View, print, and share receipts, invoices, and quotes', orderKeys: ['printTicketsAndReceipts'], category: 'View' },
        { id: 'receipts-add', label: 'Add', description: 'Create new receipts, invoices, and quotations', orderKeys: ['createReceipts'], category: 'Add' },
        { id: 'receipts-edit', label: 'Edit', description: 'Edit existing receipts, invoices, and quotations', orderKeys: ['editReceipts'], category: 'Edit' },
        { id: 'receipts-delete', label: 'Delete', description: 'Delete saved receipts, invoices, or quotations', orderKeys: ['deleteReceipts'], isDanger: true, category: 'Delete' },
      ];
    case 'customers':
      return [
        { id: 'customers-view', label: 'View', description: `View ${pageLabel.toLowerCase()} list and contact details`, isViewToggle: true, category: 'View' },
        { id: 'customers-edit', label: 'Add & Edit', description: `Add or update ${pageLabel.toLowerCase()} profiles`, orderKeys: ['manageCustomers'], category: 'Edit' },
        { id: 'customers-delete', label: 'Delete', description: `Delete ${pageLabel.toLowerCase()} profiles`, orderKeys: ['deleteGuests'], isDanger: true, category: 'Delete' },
      ];
    case 'expense':
      return [
        { id: 'expense-view', label: 'View', description: 'View logged expenses', isViewToggle: true, category: 'View' },
        { id: 'expense-edit', label: 'Add & Edit', description: 'Log new expenses and edit entries', orderKeys: ['manageExpenses'], category: 'Edit' },
        { id: 'expense-delete', label: 'Delete', description: 'Delete expense records', orderKeys: ['deleteExpenses'], isDanger: true, category: 'Delete' },
      ];
    case 'debts':
      return [
        { id: 'debts-view', label: 'View', description: `View ${pageLabel.toLowerCase()} and balances`, isViewToggle: true, category: 'View' },
        { id: 'debts-edit', label: 'Add, Edit & Payments', description: 'Record balances, installments, and settlements', orderKeys: ['manageDebts'], category: 'Edit' },
        { id: 'debts-delete', label: 'Delete', description: `Delete ${pageLabel.toLowerCase()} records`, orderKeys: ['deleteDebts'], isDanger: true, category: 'Delete' },
      ];
    case 'shoppingList':
      return [
        { id: 'shopping-view', label: 'View', description: `View ${pageLabel.toLowerCase()}`, isViewToggle: true, category: 'View' },
        { id: 'shopping-edit', label: 'Add, Edit & Check', description: 'Add items to buy, edit, and mark purchased', orderKeys: ['manageShoppingList'], category: 'Edit' },
        { id: 'shopping-delete', label: 'Delete', description: 'Delete items from the list', orderKeys: ['deleteShoppingList'], isDanger: true, category: 'Delete' },
      ];
    case 'sectorWorkspace':
      return [
        { id: 'sector-view', label: 'View', description: `View ${pageLabel} records`, isViewToggle: true, category: 'View' },
        { id: 'sector-edit', label: 'Add & Edit', description: 'Create and update workspace records', orderKeys: ['manageSectorRecords'], category: 'Edit' },
        { id: 'sector-delete', label: 'Delete', description: 'Delete workspace records', orderKeys: ['deleteSectorRecords'], isDanger: true, category: 'Delete' },
      ];
    case 'qrHosting':
      return [
        { id: 'qr-view', label: 'View', description: 'View QR codes, share links, and customer pages', qrKey: 'viewQrSection', category: 'View' },
        { id: 'qr-add', label: 'Add & Upload', description: 'Upload photos and add new QR items or links', qrKey: 'uploadQrPhotosAndItems', category: 'Add' },
        { id: 'qr-edit', label: 'Edit', description: 'Edit QR items, prices, info, and colors', qrKey: 'editQrPhotosAndItems', category: 'Edit' },
        { id: 'qr-delete', label: 'Delete', description: 'Delete QR photos, items, or pages', qrKey: 'deleteQrPhotosAndItems', isDanger: true, category: 'Delete' },
      ];
    case 'report':
      return [
        { id: 'report-view', label: 'View Reports', description: 'View sales, profit, and business analytics', orderKeys: ['viewReports'], category: 'View' },
      ];
    case 'workers':
      return [
        { id: 'workers-view', label: 'View', description: 'View staff directory', orderKeys: ['viewWorkers'], category: 'View' },
        { id: 'workers-edit', label: 'Add & Edit', description: 'Add staff members and update duties or attendance', orderKeys: ['manageWorkers'], category: 'Edit' },
        { id: 'workers-delete', label: 'Delete', description: 'Delete staff accounts', orderKeys: ['deleteStaff'], isDanger: true, category: 'Delete' },
      ];
    default:
      return [];
  }
}

export interface StaffPagePermissionsEditorProps {
  businessType?: BusinessTypeId;
  staffName?: string;
  allowedPages: WorkerAllowedPages;
  orderPermissions: StaffOrderPermissions;
  qrPermissions: StaffQrPermissions;
  onChange: (next: {
    allowedPages: WorkerAllowedPages;
    orderPermissions: StaffOrderPermissions;
    qrPermissions: StaffQrPermissions;
  }) => void;
}

export const StaffPagePermissionsEditor: React.FC<StaffPagePermissionsEditorProps> = ({
  businessType,
  staffName,
  allowedPages,
  orderPermissions,
  qrPermissions,
  onChange,
}) => {
  const pageOptions = getWorkerPageOptionsForBusiness(businessType);
  const isHotelMode = !businessType || businessType === 'hotels-restaurant';
  const [expandedKey, setExpandedKey] = useState<WorkerPageKey | null>(null);

  const isActionEnabled = (pageKey: WorkerPageKey, action: PageActionDef): boolean => {
    if (action.isViewToggle) return Boolean(allowedPages[pageKey]);
    if (action.qrKey) return Boolean(qrPermissions[action.qrKey]);
    if (action.orderKeys && action.orderKeys.length > 0) {
      return action.orderKeys.every((k) => Boolean(orderPermissions[k]));
    }
    return false;
  };

  const countEnabledActions = (pageKey: WorkerPageKey, pageLabel: string): number => {
    const actions = getActionsForPage(pageKey, pageLabel);
    return actions.filter((a) => isActionEnabled(pageKey, a)).length;
  };

  const togglePageVisibility = (pageKey: WorkerPageKey, pageLabel: string, forceState?: boolean) => {
    const currentlyEnabled = Boolean(allowedPages[pageKey]);
    const nextEnabled = forceState !== undefined ? forceState : !currentlyEnabled;
    const nextPages: WorkerAllowedPages = { ...allowedPages, [pageKey]: nextEnabled };
    const nextOrderPerms: StaffOrderPermissions = { ...orderPermissions };
    let nextQrPerms: StaffQrPermissions = { ...qrPermissions };
    const actions = getActionsForPage(pageKey, pageLabel);

    if (!nextEnabled) {
      // Turning a page OFF clears every action permission under it so nothing stays hidden-enabled.
      for (const act of actions) {
        if (act.orderKeys) {
          for (const k of act.orderKeys) nextOrderPerms[k] = false;
        }
      }
      if (pageKey === 'qrHosting') {
        nextQrPerms = { ...DEFAULT_WORKER_QR_PERMISSIONS };
      }
      if (expandedKey === pageKey) setExpandedKey(null);
    } else {
      // Turning a page ON grants View-only by default and expands so Admin chooses Add/Edit/Delete/Status.
      if (pageKey === 'orders') {
        nextOrderPerms.viewOwnOrders = true;
        nextOrderPerms.viewAssignedOrders = true;
      } else if (pageKey === 'services') {
        nextOrderPerms.viewFacilities = true;
      } else if (pageKey === 'receipts') {
        nextOrderPerms.printTicketsAndReceipts = true;
      } else if (pageKey === 'report') {
        nextOrderPerms.viewReports = true;
      } else if (pageKey === 'workers') {
        nextOrderPerms.viewWorkers = true;
      } else if (pageKey === 'qrHosting') {
        nextQrPerms = {
          ...DEFAULT_WORKER_QR_PERMISSIONS,
          viewQrSection: true,
        };
      }
      setExpandedKey(pageKey);
    }

    onChange({
      allowedPages: nextPages,
      orderPermissions: nextOrderPerms,
      qrPermissions: nextQrPerms,
    });
  };

  const toggleAction = (pageKey: WorkerPageKey, action: PageActionDef) => {
    if (action.isViewToggle) {
      // Turning off View hides the page completely.
      togglePageVisibility(pageKey, '', false);
      return;
    }

    const nextPages: WorkerAllowedPages = { ...allowedPages, [pageKey]: true };
    const nextOrderPerms: StaffOrderPermissions = { ...orderPermissions };
    const nextQrPerms: StaffQrPermissions = { ...qrPermissions };

    if (action.qrKey) {
      const nextVal = !qrPermissions[action.qrKey];
      nextQrPerms[action.qrKey] = nextVal;
      if (nextVal && action.qrKey !== 'viewQrSection') {
        nextQrPerms.viewQrSection = true;
      }
      if (!nextVal && action.qrKey === 'viewQrSection') {
        nextPages.qrHosting = false;
        nextQrPerms.uploadQrPhotosAndItems = false;
        nextQrPerms.editQrPhotosAndItems = false;
        nextQrPerms.deleteQrPhotosAndItems = false;
      }
    } else if (action.orderKeys && action.orderKeys.length > 0) {
      const currentlyOn = action.orderKeys.every((k) => Boolean(orderPermissions[k]));
      const nextVal = !currentlyOn;
      for (const k of action.orderKeys) {
        nextOrderPerms[k] = nextVal;
      }
    }

    onChange({
      allowedPages: nextPages,
      orderPermissions: nextOrderPerms,
      qrPermissions: nextQrPerms,
    });
  };

  const setAllForPage = (pageKey: WorkerPageKey, pageLabel: string, allow: boolean) => {
    if (!allow) {
      togglePageVisibility(pageKey, pageLabel, false);
      return;
    }
    const nextPages: WorkerAllowedPages = { ...allowedPages, [pageKey]: true };
    const nextOrderPerms: StaffOrderPermissions = { ...orderPermissions };
    let nextQrPerms: StaffQrPermissions = { ...qrPermissions };
    for (const act of getActionsForPage(pageKey, pageLabel)) {
      if (act.orderKeys) {
        for (const k of act.orderKeys) {
          // Keep View All Branch Orders unchecked in bulk unless Admin explicitly turns it ON? Wait: Allow All means all on for that page!
          nextOrderPerms[k] = true;
        }
      }
      if (act.qrKey) {
        nextQrPerms[act.qrKey] = true;
      }
    }
    onChange({
      allowedPages: nextPages,
      orderPermissions: nextOrderPerms,
      qrPermissions: nextQrPerms,
    });
  };

  const enabledPageCount = pageOptions.filter((opt) => Boolean(allowedPages[opt.key])).length;

  return (
    <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <LayoutGrid className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
            <span>Pages &amp; Permissions ({enabledPageCount} selected)</span>
          </span>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            All permissions start off. Tap any page to give {staffName || 'this staff member'} access, then choose what they can do (View, Add, Edit, Delete{isHotelMode ? ', Change Status' : ''}). Hidden pages will not appear on their screen.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-bold">
          <button
            type="button"
            onClick={() => {
              setExpandedKey(null);
              onChange({
                allowedPages: { ...ALL_OFF_ALLOWED_PAGES },
                orderPermissions: { ...ALL_OFF_ORDER_PERMISSIONS },
                qrPermissions: { ...DEFAULT_WORKER_QR_PERMISSIONS },
              });
            }}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
          >
            All Off
          </button>
          <button
            type="button"
            onClick={() => {
              onChange({
                allowedPages: {
                  ...FULL_OWNER_ALLOWED_PAGES,
                  orders: isHotelMode,
                  services: isHotelMode,
                },
                orderPermissions: { ...FULL_OWNER_ORDER_PERMISSIONS },
                qrPermissions: { ...FULL_QR_ACCESS_PERMISSIONS },
              });
            }}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[#0E6A33] dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
          >
            Allow All
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {pageOptions.map((pageOpt) => {
          const enabled = Boolean(allowedPages[pageOpt.key]);
          const isExpanded = enabled && expandedKey === pageOpt.key;
          const actions = getActionsForPage(pageOpt.key, pageOpt.label);
          const enabledActionsCount = enabled ? countEnabledActions(pageOpt.key, pageOpt.label) : 0;

          return (
            <div
              key={pageOpt.key}
              className={`rounded-2xl border transition overflow-hidden ${
                enabled
                  ? 'bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700 shadow-2xs'
                  : 'bg-white/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700/80'
              }`}
            >
              <div className="p-3 flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!enabled) {
                      togglePageVisibility(pageOpt.key, pageOpt.label, true);
                    } else {
                      setExpandedKey(isExpanded ? null : pageOpt.key);
                    }
                  }}
                  className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer"
                >
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition ${
                      enabled
                        ? 'bg-[#0E6A33] text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {pageOpt.label}
                      </span>
                      {enabled && (
                        <span className="text-[10px] font-bold text-[#0E6A33] dark:text-emerald-400">
                          {enabledActionsCount}/{actions.length} allowed
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {pageOpt.description}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => togglePageVisibility(pageOpt.key, pageOpt.label)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                      enabled
                        ? 'bg-[#0E6A33] text-white hover:bg-[#0B5529]'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300'
                    }`}
                  >
                    {enabled ? 'ON' : 'OFF'}
                  </button>
                  {enabled && (
                    <button
                      type="button"
                      onClick={() => setExpandedKey(isExpanded ? null : pageOpt.key)}
                      aria-label={isExpanded ? 'Collapse permissions' : 'Configure permissions'}
                      className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="px-3 pb-3 pt-2 border-t border-slate-100 dark:border-slate-800 bg-emerald-50/30 dark:bg-emerald-950/15 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
                      <span>Choose {pageOpt.label} permissions</span>
                    </span>
                    <div className="flex items-center gap-2 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setAllForPage(pageOpt.key, pageOpt.label, true)}
                        className="text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Allow all here
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllForPage(pageOpt.key, pageOpt.label, false)}
                        className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        Hide page
                      </button>
                    </div>
                  </div>

                  {pageOpt.key === 'orders' && (
                    <p className="text-[10px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 rounded-xl px-2.5 py-1.5">
                      Staff only see their own orders unless you turn on <strong>View All Branch Orders</strong>.
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {actions.map((action) => {
                      const on = isActionEnabled(pageOpt.key, action);
                      return (
                        <button
                          key={action.id}
                          type="button"
                          onClick={() => toggleAction(pageOpt.key, action)}
                          className={`p-2.5 rounded-xl border text-left transition flex items-start justify-between gap-2 cursor-pointer ${
                            on
                              ? action.isDanger
                                ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                                : 'bg-white dark:bg-slate-900 border-[#0E6A33] dark:border-emerald-600'
                              : 'bg-white/80 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 opacity-80'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-extrabold text-slate-900 dark:text-white leading-tight">
                              {action.label}
                            </div>
                            <div className="text-[9.5px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                              {action.description}
                            </div>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shrink-0 mt-0.5 ${
                              on
                                ? action.isDanger
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-[#0E6A33] text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {on ? 'ALLOW' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
