import {
  BrivuUser,
  BusinessDepartment,
  BusinessOrder,
  BusinessRoom,
  BusinessTypeId,
  BusinessWorker,
  HospitalityVenueType,
  InventoryProduct,
  MenuCategory,
  MenuItem,
  MenuItemVariant,
  OrderItem,
  OrderPermissionKey,
  OrderStatus,
  OrderType,
  QrPermissionKey,
  RoomOrderStatus,
  RoomStayType,
  StaffOrderPermissions,
  StaffQrPermissions,
  WorkerAllowedPages,
  WorkerPageKey,
} from '../types';
import { getBusinessTypeConfig } from './businessTypeConfig';
import { roundCurrency } from './unitConversion';

export const DEFAULT_WORKER_ALLOWED_PAGES: WorkerAllowedPages = {
  orders: true,
  services: false,
  sales: false,
  stock: false,
  qrHosting: false,
  receipts: false,
  customers: false,
  expense: false,
  debts: false,
  report: false,
  shoppingList: false,
  workers: false,
  sectorWorkspace: false,
};

export const DEFAULT_GENERAL_WORKER_ALLOWED_PAGES: WorkerAllowedPages = {
  orders: false,
  services: false,
  sales: true,
  stock: true,
  qrHosting: false,
  receipts: true,
  customers: false,
  expense: false,
  debts: false,
  report: false,
  shoppingList: false,
  workers: false,
  sectorWorkspace: false,
};

export const ALL_OFF_ALLOWED_PAGES: WorkerAllowedPages = {
  orders: false,
  services: false,
  sales: false,
  stock: false,
  qrHosting: false,
  receipts: false,
  customers: false,
  expense: false,
  debts: false,
  report: false,
  shoppingList: false,
  workers: false,
  sectorWorkspace: false,
};

export function getDefaultWorkerAllowedPages(_businessType?: BusinessTypeId): WorkerAllowedPages {
  return { ...ALL_OFF_ALLOWED_PAGES };
}

export const FULL_OWNER_ALLOWED_PAGES: WorkerAllowedPages = {
  orders: true,
  services: true,
  sales: true,
  stock: true,
  qrHosting: true,
  receipts: true,
  customers: true,
  expense: true,
  debts: true,
  report: true,
  shoppingList: true,
  workers: true,
  sectorWorkspace: true,
};

export const WORKER_PAGE_OPTIONS: {
  key: WorkerPageKey;
  label: string;
  description: string;
}[] = [
  { key: 'orders', label: 'Orders', description: 'Orders dispatch, menu & room orders' },
  { key: 'services', label: 'Facilities & Services', description: 'Pool, sauna, gym, spa, conference & customer usage' },
  { key: 'sales', label: 'Sales', description: 'Record & view business sales' },
  { key: 'stock', label: 'Stock', description: 'View & manage stock inventory' },
  { key: 'qrHosting', label: 'QR Code', description: 'Host QR code, menu & rooms QR' },
  { key: 'receipts', label: 'Receipts & Invoices', description: 'Create & view receipts, invoices & quotes' },
  { key: 'customers', label: 'Clients / Guests', description: 'View & manage guests and clients' },
  { key: 'expense', label: 'Expenses', description: 'View & log business expenses' },
  { key: 'debts', label: 'Debts', description: 'Track customer credit & debts' },
  { key: 'report', label: 'Reports', description: 'View business & order reports' },
  { key: 'shoppingList', label: 'List', description: 'View restock & shopping list' },
  { key: 'sectorWorkspace', label: 'Operations Workspace', description: 'Manage sector operations (students, bulk orders, fleet, jobs, etc.)' },
  { key: 'workers', label: 'Staff', description: 'View & manage assigned staff' },
];

export function getWorkerPageOptionsForBusiness(businessType?: BusinessTypeId): {
  key: WorkerPageKey;
  label: string;
  description: string;
}[] {
  const cfg = getBusinessTypeConfig(businessType);
  const isHotel = !businessType || businessType === 'hotels-restaurant';
  const options: { key: WorkerPageKey; label: string; description: string }[] = [];
  if (isHotel) {
    options.push(
      { key: 'orders', label: 'Orders', description: 'Orders dispatch, menu & room orders' },
      { key: 'services', label: 'Facilities & Services', description: 'Pool, sauna, gym, spa, conference & customer usage' }
    );
  }
  options.push(
    { key: 'stock', label: cfg.inventoryLabels.stockTitle, description: cfg.inventoryLabels.stockSub },
    { key: 'sales', label: cfg.inventoryLabels.salesTitle, description: cfg.inventoryLabels.salesSub },
    { key: 'receipts', label: 'Receipts & Invoices', description: 'Create & view receipts, invoices & quotations' },
    { key: 'customers', label: cfg.inventoryLabels.clientsTitle, description: cfg.inventoryLabels.clientsSub },
    { key: 'expense', label: cfg.inventoryLabels.expensesTitle, description: cfg.inventoryLabels.expensesSub },
    { key: 'debts', label: cfg.inventoryLabels.debtsTitle, description: cfg.inventoryLabels.debtsSub },
    { key: 'shoppingList', label: cfg.inventoryLabels.shoppingTitle, description: cfg.inventoryLabels.shoppingSub },
    { key: 'sectorWorkspace', label: cfg.workspaceTitle, description: cfg.workspaceSubtitle },
    { key: 'qrHosting', label: 'QR Code', description: cfg.qrBannerSubtitle },
    { key: 'report', label: 'Reports', description: 'View sales, profit & business analytics' },
    { key: 'workers', label: cfg.inventoryLabels.staffTitle, description: cfg.inventoryLabels.staffSub }
  );
  return options;
}

export function resolveWorkerAllowedPages(
  worker?: Partial<BusinessWorker> | null,
  authUser?: Partial<BrivuUser> | null,
  _businessType?: BusinessTypeId
): WorkerAllowedPages {
  const hasExplicitWorker = Boolean(
    worker?.allowedPages &&
      typeof worker.allowedPages === 'object' &&
      Object.keys(worker.allowedPages).length > 0
  );
  const hasExplicitAuth = Boolean(
    authUser?.allowedPages &&
      typeof authUser.allowedPages === 'object' &&
      Object.keys(authUser.allowedPages).length > 0
  );
  if (hasExplicitWorker || hasExplicitAuth) {
    return {
      ...ALL_OFF_ALLOWED_PAGES,
      ...(hasExplicitAuth ? authUser!.allowedPages : {}),
      ...(hasExplicitWorker ? worker!.allowedPages : {}),
    };
  }
  return { ...ALL_OFF_ALLOWED_PAGES };
}

export const DEFAULT_WORKER_QR_PERMISSIONS: StaffQrPermissions = {
  viewQrSection: false,
  uploadQrPhotosAndItems: false,
  editQrPhotosAndItems: false,
  deleteQrPhotosAndItems: false,
};

export const FULL_QR_ACCESS_PERMISSIONS: StaffQrPermissions = {
  viewQrSection: true,
  uploadQrPhotosAndItems: true,
  editQrPhotosAndItems: true,
  deleteQrPhotosAndItems: true,
};

export const QR_PERMISSION_OPTIONS: {
  key: QrPermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'viewQrSection',
    label: 'View QR Code Section',
    description: 'View QR codes, share links, download PNG/PDF stands & preview customer pages',
  },
  {
    key: 'uploadQrPhotosAndItems',
    label: 'Upload Photos, Images & Add Items',
    description: 'Upload menu/gallery photos, logos, cover banners & add new QR items, rooms, events or links',
  },
  {
    key: 'editQrPhotosAndItems',
    label: 'Edit QR Items, Photos & Details',
    description: 'Edit existing QR items, photo titles/prices, business info, WiFi, contacts & QR colors',
  },
  {
    key: 'deleteQrPhotosAndItems',
    label: 'Delete QR Photos, Items & Pages',
    description: 'Delete uploaded QR photos, menu items, categories, rooms, events, links or QR pages',
  },
];

export function resolveWorkerQrPermissions(
  worker?: Partial<BusinessWorker> | null,
  authUser?: Partial<BrivuUser> | null
): StaffQrPermissions {
  const allowedPages = resolveWorkerAllowedPages(worker, authUser);
  if (!allowedPages.qrHosting) {
    return { ...DEFAULT_WORKER_QR_PERMISSIONS };
  }
  const explicit = worker?.qrPermissions || authUser?.qrPermissions;
  if (!explicit) {
    return { ...FULL_QR_ACCESS_PERMISSIONS };
  }
  return {
    viewQrSection: explicit.viewQrSection !== false,
    uploadQrPhotosAndItems: explicit.uploadQrPhotosAndItems !== false,
    editQrPhotosAndItems: explicit.editQrPhotosAndItems !== false,
    deleteQrPhotosAndItems: explicit.deleteQrPhotosAndItems !== false,
  };
}

export function countEnabledWorkerPages(allowed: WorkerAllowedPages, businessType?: BusinessTypeId): number {
  const keys =
    businessType && businessType !== 'hotels-restaurant'
      ? (Object.keys(DEFAULT_WORKER_ALLOWED_PAGES) as WorkerPageKey[]).filter(
          (k) => k !== 'orders' && k !== 'services'
        )
      : (Object.keys(DEFAULT_WORKER_ALLOWED_PAGES) as WorkerPageKey[]);
  return keys.filter((k) => Boolean(allowed[k])).length;
}

export function getFirstAllowedWorkerTarget(
  allowed: WorkerAllowedPages,
  businessType?: BusinessTypeId
): {
  screen: 'inventory' | 'qr-hosting' | 'receipts-invoices' | 'sector-workspace';
  tab?: 'orders' | 'services' | 'sales' | 'stock' | 'shoppingList' | 'expense' | 'debts' | 'report' | 'customers' | 'workers';
  category?: 'products' | 'money' | 'people';
} {
  const isHotel = !businessType || businessType === 'hotels-restaurant';
  if (isHotel && allowed.orders) return { screen: 'inventory', tab: 'orders', category: 'products' };
  if (isHotel && allowed.services) return { screen: 'inventory', tab: 'services', category: 'products' };
  if (allowed.sales) return { screen: 'inventory', tab: 'sales', category: 'products' };
  if (allowed.stock) return { screen: 'inventory', tab: 'stock', category: 'products' };
  if (allowed.sectorWorkspace) return { screen: 'sector-workspace' };
  if (allowed.receipts) return { screen: 'receipts-invoices' };
  if (allowed.qrHosting) return { screen: 'qr-hosting' };
  if (allowed.customers) return { screen: 'inventory', tab: 'customers', category: 'people' };
  if (allowed.expense) return { screen: 'inventory', tab: 'expense', category: 'money' };
  if (allowed.debts) return { screen: 'inventory', tab: 'debts', category: 'money' };
  if (allowed.report) return { screen: 'inventory', tab: 'report', category: 'money' };
  if (allowed.shoppingList) return { screen: 'inventory', tab: 'shoppingList', category: 'products' };
  if (allowed.workers) return { screen: 'inventory', tab: 'workers', category: 'people' };
  if (allowed.orders) return { screen: 'inventory', tab: 'orders', category: 'products' };
  return { screen: 'inventory', tab: isHotel ? 'orders' : 'sales', category: 'products' };
}

export function buildAdminOrderPermissions(perms: {
  view?: boolean;
  add?: boolean;
  edit?: boolean;
  delete?: boolean;
}): StaffOrderPermissions {
  const canView = Boolean(perms.view);
  const canAdd = Boolean(perms.add);
  const canEdit = Boolean(perms.edit);
  const canDelete = Boolean(perms.delete);
  return {
    createOrders: canAdd,
    viewOrders: canView,
    viewOwnOrders: canView,
    viewAssignedOrders: canView,
    viewDepartmentOrders: canView,
    viewAllOrders: canView,
    acceptOrders: canEdit,
    prepareItems: canEdit,
    updateOrderStatus: canEdit,
    forwardOrders: canEdit,
    recordPayments: canAdd || canEdit,
    completePayments: canEdit,
    confirmPaymentVerification: canEdit,
    applyDiscounts: canEdit,
    overridePrices: canEdit,
    cancelOrders: canEdit || canDelete,
    refundOrders: canEdit,
    manageMenus: canAdd || canEdit,
    manageRooms: canAdd || canEdit,
    manageWorkers: canAdd || canEdit,
    manageDepartments: canAdd || canEdit,
    printTicketsAndReceipts: canView,
    viewReports: canView,
    viewDepartments: canView,
    viewWorkers: canView,
    viewPerformance: canView,
    viewActivityLog: canView,
    deleteOrders: canDelete,
    deleteStock: canDelete,
    deleteStaff: canDelete,
    deleteGuests: canDelete,
    deleteSales: canDelete,
    deleteDebts: canDelete,
    viewFacilities: canView,
    manageFacilities: canAdd || canEdit,
    recordFacilityUsage: canAdd || canEdit,
    editFacilityPayments: canEdit,
    deleteFacilities: canDelete,
    manageStock: canAdd || canEdit,
    createSales: canAdd,
    editSales: canEdit,
    createReceipts: canAdd,
    editReceipts: canEdit,
    deleteReceipts: canDelete,
    manageExpenses: canAdd || canEdit,
    manageDebts: canAdd || canEdit,
    manageCustomers: canAdd || canEdit,
    manageShoppingList: canAdd || canEdit,
  };
}

export function buildAdminQrPermissions(perms: {
  view?: boolean;
  add?: boolean;
  edit?: boolean;
  delete?: boolean;
}): StaffQrPermissions {
  return {
    viewQrSection: Boolean(perms.view),
    uploadQrPhotosAndItems: Boolean(perms.add),
    editQrPhotosAndItems: Boolean(perms.edit),
    deleteQrPhotosAndItems: Boolean(perms.delete),
  };
}

export const ALL_OFF_ORDER_PERMISSIONS: StaffOrderPermissions = {
  createOrders: false,
  viewOrders: false,
  viewOwnOrders: false,
  viewAssignedOrders: false,
  viewDepartmentOrders: false,
  viewAllOrders: false,
  acceptOrders: false,
  prepareItems: false,
  updateOrderStatus: false,
  forwardOrders: false,
  recordPayments: false,
  completePayments: false,
  confirmPaymentVerification: false,
  applyDiscounts: false,
  overridePrices: false,
  cancelOrders: false,
  refundOrders: false,
  manageMenus: false,
  manageRooms: false,
  manageWorkers: false,
  manageDepartments: false,
  printTicketsAndReceipts: false,
  viewReports: false,
  viewDepartments: false,
  viewWorkers: false,
  viewPerformance: false,
  viewActivityLog: false,
  deleteOrders: false,
  deleteStock: false,
  deleteStaff: false,
  deleteGuests: false,
  deleteSales: false,
  deleteDebts: false,
  viewFacilities: false,
  manageFacilities: false,
  recordFacilityUsage: false,
  editFacilityPayments: false,
  deleteFacilities: false,
  manageStock: false,
  createSales: false,
  editSales: false,
  createReceipts: false,
  editReceipts: false,
  deleteReceipts: false,
  manageExpenses: false,
  deleteExpenses: false,
  manageDebts: false,
  manageCustomers: false,
  manageShoppingList: false,
  deleteShoppingList: false,
  manageSectorRecords: false,
  deleteSectorRecords: false,
};

export const DEFAULT_STAFF_ORDER_PERMISSIONS: StaffOrderPermissions = {
  ...ALL_OFF_ORDER_PERMISSIONS,
};

export const FULL_OWNER_ORDER_PERMISSIONS: StaffOrderPermissions = {
  createOrders: true,
  viewOrders: true,
  viewOwnOrders: true,
  viewAssignedOrders: true,
  viewDepartmentOrders: true,
  viewAllOrders: true,
  acceptOrders: true,
  prepareItems: true,
  updateOrderStatus: true,
  forwardOrders: true,
  recordPayments: true,
  completePayments: true,
  confirmPaymentVerification: true,
  applyDiscounts: true,
  overridePrices: true,
  cancelOrders: true,
  refundOrders: true,
  manageMenus: true,
  manageRooms: true,
  manageWorkers: true,
  manageDepartments: true,
  printTicketsAndReceipts: true,
  viewReports: true,
  viewDepartments: true,
  viewWorkers: true,
  viewPerformance: true,
  viewActivityLog: true,
  deleteOrders: true,
  deleteStock: true,
  deleteStaff: true,
  deleteGuests: true,
  deleteSales: true,
  deleteDebts: true,
  viewFacilities: true,
  manageFacilities: true,
  recordFacilityUsage: true,
  editFacilityPayments: true,
  deleteFacilities: true,
  manageStock: true,
  createSales: true,
  editSales: true,
  createReceipts: true,
  editReceipts: true,
  deleteReceipts: true,
  manageExpenses: true,
  deleteExpenses: true,
  manageDebts: true,
  manageCustomers: true,
  manageShoppingList: true,
  deleteShoppingList: true,
  manageSectorRecords: true,
  deleteSectorRecords: true,
};

export const ORDER_PERMISSION_OPTIONS: {
  key: OrderPermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'createOrders',
    label: 'Create Orders',
    description: 'Create new menu or room orders',
  },
  {
    key: 'viewOwnOrders',
    label: 'View Own Orders',
    description: 'View orders created by this worker',
  },
  {
    key: 'viewAssignedOrders',
    label: 'View Assigned Orders',
    description: 'View orders assigned or forwarded to this worker',
  },
  {
    key: 'viewDepartmentOrders',
    label: 'View Department Queue',
    description: 'View & claim tasks routed to their assigned departments',
  },
  {
    key: 'viewOrders',
    label: 'View All Branch Orders',
    description: 'Browse all active, ready, completed, and cancelled orders in branch',
  },
  {
    key: 'acceptOrders',
    label: 'Accept / Claim Orders',
    description: 'Accept incoming orders or claim department broadcast tasks',
  },
  {
    key: 'prepareItems',
    label: 'Prepare Items',
    description: 'Update kitchen/bar preparation progress (Preparing, Ready)',
  },
  {
    key: 'updateOrderStatus',
    label: 'Update Order Status',
    description: 'Advance menu & room order statuses (Served, Checked In/Out)',
  },
  {
    key: 'forwardOrders',
    label: 'Forward Orders',
    description: 'Reassign or forward orders to another attendant or department',
  },
  {
    key: 'recordPayments',
    label: 'Record Payments',
    description: 'Record full or partial installments and submit for verification',
  },
  {
    key: 'completePayments',
    label: 'Complete Payments',
    description: 'Collect payment, finalize sales, and deduct linked inventory',
  },
  {
    key: 'confirmPaymentVerification',
    label: 'Confirm Payment Verification',
    description: 'Approve Awaiting Payment Confirmation orders as Paid/Completed',
  },
  {
    key: 'applyDiscounts',
    label: 'Apply Discounts',
    description: 'Apply authorized order discounts with reason',
  },
  {
    key: 'overridePrices',
    label: 'Override Official Prices',
    description: 'Adjust menu/room prices manually or add custom priced items',
  },
  {
    key: 'cancelOrders',
    label: 'Cancel Orders',
    description: 'Cancel uncompleted orders with a documented reason',
  },
  {
    key: 'refundOrders',
    label: 'Refund Orders',
    description: 'Issue refunds or adjustment entries on paid orders',
  },
  {
    key: 'manageMenus',
    label: 'Manage Menu & Recipes',
    description: 'Create/edit menu categories, items, prices, and recipe links',
  },
  {
    key: 'manageRooms',
    label: 'Manage Rooms & Rates',
    description: 'Configure rooms, overnight/short-stay rates, and occupancy',
  },
  {
    key: 'manageDepartments',
    label: 'Manage Departments',
    description: 'Configure Kitchen/Bar workstations and routing rules',
  },
  {
    key: 'viewDepartments',
    label: 'View Departments Tab',
    description: 'View department workstations and routing setup',
  },
  {
    key: 'manageWorkers',
    label: 'Manage Workers',
    description: 'Add/activate workers, permissions, and attendant assignments',
  },
  {
    key: 'viewWorkers',
    label: 'View Workers Tab',
    description: 'View staff directory and attendant assignments',
  },
  {
    key: 'printTicketsAndReceipts',
    label: 'Print Tickets & Receipts',
    description: 'Print department tickets, customer receipts, and PDF copies',
  },
  {
    key: 'viewReports',
    label: 'View Performance & Reports',
    description: 'View staff performance metrics and branch sales summaries',
  },
  {
    key: 'viewPerformance',
    label: 'View Performance Tab',
    description: 'View staff order performance metrics and statistics',
  },
  {
    key: 'viewActivityLog',
    label: 'View Activity Log Tab',
    description: 'View consolidated order and dispatch activity history',
  },
  {
    key: 'deleteOrders',
    label: 'Delete Pending Orders',
    description: 'Delete pending orders only (Preparing or Completed orders require Admin)',
  },
  {
    key: 'deleteStock',
    label: 'Delete Stock Records',
    description: 'Allow deleting inventory stock products and product categories',
  },
  {
    key: 'deleteStaff',
    label: 'Delete Staff Records',
    description: 'Allow deleting staff and worker accounts',
  },
  {
    key: 'deleteGuests',
    label: 'Delete Guest & Client Records',
    description: 'Allow deleting guests and customer directory profiles',
  },
  {
    key: 'deleteSales',
    label: 'Delete Sales Records',
    description: 'Allow deleting recorded sales transactions',
  },
  {
    key: 'deleteDebts',
    label: 'Delete Debt Records',
    description: 'Allow deleting customer debt records',
  },
  {
    key: 'viewFacilities',
    label: 'View Facilities & Analytics',
    description: 'View hotel facilities dashboard, revenue analytics, and customer usage logs',
  },
  {
    key: 'manageFacilities',
    label: 'Create & Edit Facilities',
    description: 'Create custom facilities, change prices, pricing methods, and assign workers',
  },
  {
    key: 'recordFacilityUsage',
    label: 'Record Facility Usage',
    description: 'Check guests or external customers into pool, sauna, gym, spa, or conference rooms',
  },
  {
    key: 'editFacilityPayments',
    label: 'Edit / Verify Facility Payments',
    description: 'Modify completed or verified facility payment records',
  },
  {
    key: 'deleteFacilities',
    label: 'Delete Facilities & Usage',
    description: 'Allow deleting configured facilities or customer usage records',
  },
  {
    key: 'manageStock',
    label: 'Add & Edit Stock Items',
    description: 'Add new products, edit prices, restock batches & adjust quantities',
  },
  {
    key: 'createSales',
    label: 'Record New Sales',
    description: 'Record new sales transactions at counter or workspace',
  },
  {
    key: 'editSales',
    label: 'Edit Sales Records',
    description: 'Modify existing sales transactions and quantities',
  },
  {
    key: 'createReceipts',
    label: 'Create Receipts, Invoices & Quotes',
    description: 'Generate new receipts, invoices, and quotations',
  },
  {
    key: 'editReceipts',
    label: 'Edit Receipts, Invoices & Quotes',
    description: 'Edit existing receipts, invoices, or quotations',
  },
  {
    key: 'deleteReceipts',
    label: 'Delete Receipts, Invoices & Quotes',
    description: 'Delete saved receipts, invoices, and quotations',
  },
  {
    key: 'manageExpenses',
    label: 'Add & Edit Expenses',
    description: 'Record and edit business expense entries',
  },
  {
    key: 'deleteExpenses',
    label: 'Delete Expense Records',
    description: 'Allow deleting logged business expenses',
  },
  {
    key: 'manageDebts',
    label: 'Add, Edit & Settle Debts / Fees',
    description: 'Record customer debts, student fees, payments, and settlements',
  },
  {
    key: 'manageCustomers',
    label: 'Add & Edit Clients / Parents',
    description: 'Add and update customer, buyer, or parent profiles',
  },
  {
    key: 'manageShoppingList',
    label: 'Add, Edit & Check Shopping / Restock List',
    description: 'Add items to buy, mark purchased, and update estimated costs',
  },
  {
    key: 'deleteShoppingList',
    label: 'Delete Shopping / Restock Items',
    description: 'Delete items and categories from the shopping or procurement list',
  },
  {
    key: 'manageSectorRecords',
    label: 'Add & Edit Operations Workspace Records',
    description: 'Add or update students, classes, trips, boda logs, bulk orders, or jobs',
  },
  {
    key: 'deleteSectorRecords',
    label: 'Delete Operations Workspace Records',
    description: 'Allow deleting sector workspace records and activity logs',
  },
];

export interface GeneralPermissionGroup {
  id: string;
  title: string;
  pageKey?: WorkerPageKey;
  permissions: {
    key: OrderPermissionKey;
    label: string;
    description: string;
    isDanger?: boolean;
  }[];
}

export const GENERAL_PERMISSION_GROUPS: GeneralPermissionGroup[] = [
  {
    id: 'stock',
    title: 'Stock & Inventory',
    pageKey: 'stock',
    permissions: [
      { key: 'manageStock', label: 'Add, Edit & Restock Items', description: 'Create products, update stock counts, categories & prices' },
      { key: 'deleteStock', label: 'Delete Stock & Categories', description: 'Permanently remove products or categories', isDanger: true },
    ],
  },
  {
    id: 'sales',
    title: 'Sales & Counter',
    pageKey: 'sales',
    permissions: [
      { key: 'createSales', label: 'Record New Sales', description: 'Log new sales and deduct stock' },
      { key: 'editSales', label: 'Edit Recorded Sales', description: 'Modify existing sales records and amounts' },
      { key: 'overridePrices', label: 'Override Price Limits', description: 'Allow selling outside configured retail/wholesale price limits (logged)' },
      { key: 'deleteSales', label: 'Delete Sales Records', description: 'Delete saved sales entries', isDanger: true },
    ],
  },
  {
    id: 'receipts',
    title: 'Receipts, Invoices & Quotations',
    pageKey: 'receipts',
    permissions: [
      { key: 'createReceipts', label: 'Create Receipts, Invoices & Quotes', description: 'Issue new documents for customers' },
      { key: 'editReceipts', label: 'Edit Existing Documents', description: 'Modify existing receipts, invoices, or quotes' },
      { key: 'printTicketsAndReceipts', label: 'Print & Share PDFs', description: 'Print thermal receipts and export PDFs' },
      { key: 'deleteReceipts', label: 'Delete Documents', description: 'Delete receipts, invoices, or quotations', isDanger: true },
    ],
  },
  {
    id: 'expenses',
    title: 'Expenses',
    pageKey: 'expense',
    permissions: [
      { key: 'manageExpenses', label: 'Add & Edit Expenses', description: 'Log operating expenses and edit entries' },
      { key: 'deleteExpenses', label: 'Delete Expense Records', description: 'Delete logged expense records', isDanger: true },
    ],
  },
  {
    id: 'debts',
    title: 'Debts / Fees & Credits',
    pageKey: 'debts',
    permissions: [
      { key: 'manageDebts', label: 'Add, Edit & Record Payments', description: 'Add credit/fee records and mark installments paid' },
      { key: 'deleteDebts', label: 'Delete Debt / Fee Records', description: 'Delete debt or fee records', isDanger: true },
    ],
  },
  {
    id: 'customers',
    title: 'Clients / Parents / Customers',
    pageKey: 'customers',
    permissions: [
      { key: 'manageCustomers', label: 'Add & Edit Profiles', description: 'Create and update customer/client/parent contacts' },
      { key: 'deleteGuests', label: 'Delete Client / Parent Profiles', description: 'Delete saved customer or parent profiles', isDanger: true },
    ],
  },
  {
    id: 'sector',
    title: 'Sector Operations Workspace',
    pageKey: 'sectorWorkspace',
    permissions: [
      { key: 'manageSectorRecords', label: 'Add & Edit Records', description: 'Create and update students, classes, trips, boda logs, bulk orders, or jobs' },
      { key: 'deleteSectorRecords', label: 'Delete Workspace Records', description: 'Delete sector records and logs', isDanger: true },
    ],
  },
  {
    id: 'shopping',
    title: 'Shopping / Restock / Procurement List',
    pageKey: 'shoppingList',
    permissions: [
      { key: 'manageShoppingList', label: 'Add, Edit & Check Items', description: 'Manage items to purchase and mark bought' },
      { key: 'deleteShoppingList', label: 'Delete List Items', description: 'Remove items or categories from the list', isDanger: true },
    ],
  },
  {
    id: 'staff_reports',
    title: 'Reports & Staff Administration',
    permissions: [
      { key: 'viewReports', label: 'View Profit & Business Reports', description: 'Access financial analytics, margins & summaries' },
      { key: 'manageWorkers', label: 'Add, Edit & Manage Staff', description: 'Register team members and manage attendance/duties' },
      { key: 'deleteStaff', label: 'Delete Staff Records', description: 'Delete staff accounts from directory', isDanger: true },
    ],
  },
];

export const WORKER_ROLE_PRESETS = [
  'Waiter',
  'Cashier',
  'Receptionist',
  'Chef',
  'Bartender',
  'Room Attendant',
  'Manager',
  'Owner Delegate',
] as const;

export const GENERAL_WORKER_ROLE_PRESETS = [
  'Secretary / Admin Assistant',
  'Shop Attendant',
  'Sales Clerk',
  'Cashier',
  'Storekeeper',
  'Accountant',
  'Bursar',
  'Manager',
  'Owner Delegate',
] as const;

export function getGeneralRolePreset(
  role?: string,
  businessType?: BusinessTypeId
): {
  permissions: StaffOrderPermissions;
  allowedPages: WorkerAllowedPages;
  qrPermissions: StaffQrPermissions;
} {
  const normalized = String(role || '').trim().toLowerCase();
  const isHotel = !businessType || businessType === 'hotels-restaurant';

  if (normalized.includes('owner')) {
    return {
      permissions: { ...FULL_OWNER_ORDER_PERMISSIONS },
      allowedPages: {
        ...FULL_OWNER_ALLOWED_PAGES,
        orders: isHotel,
        services: isHotel,
      },
      qrPermissions: { ...FULL_QR_ACCESS_PERMISSIONS },
    };
  }

  if (normalized.includes('manager')) {
    return {
      permissions: {
        ...FULL_OWNER_ORDER_PERMISSIONS,
        manageWorkers: true,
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
      },
      allowedPages: {
        ...FULL_OWNER_ALLOWED_PAGES,
        orders: isHotel,
        services: isHotel,
      },
      qrPermissions: {
        ...FULL_QR_ACCESS_PERMISSIONS,
        deleteQrPhotosAndItems: false,
      },
    };
  }

  if (normalized.includes('secretary') || normalized.includes('admin assistant') || normalized.includes('assistant')) {
    return {
      permissions: {
        ...DEFAULT_STAFF_ORDER_PERMISSIONS,
        manageStock: true,
        createSales: true,
        editSales: true,
        createReceipts: true,
        editReceipts: true,
        printTicketsAndReceipts: true,
        manageExpenses: true,
        manageDebts: true,
        manageCustomers: true,
        manageShoppingList: true,
        manageSectorRecords: true,
        viewReports: true,
        recordPayments: true,
        completePayments: true,
      },
      allowedPages: {
        orders: isHotel,
        services: false,
        sales: true,
        stock: true,
        qrHosting: true,
        receipts: true,
        customers: true,
        expense: true,
        debts: true,
        report: true,
        shoppingList: true,
        workers: false,
        sectorWorkspace: true,
      },
      qrPermissions: {
        viewQrSection: true,
        uploadQrPhotosAndItems: true,
        editQrPhotosAndItems: true,
        deleteQrPhotosAndItems: false,
      },
    };
  }

  if (normalized.includes('accountant') || normalized.includes('bursar')) {
    return {
      permissions: {
        ...DEFAULT_STAFF_ORDER_PERMISSIONS,
        createSales: true,
        editSales: true,
        createReceipts: true,
        editReceipts: true,
        printTicketsAndReceipts: true,
        manageExpenses: true,
        manageDebts: true,
        manageCustomers: true,
        manageSectorRecords: businessType === 'school',
        viewReports: true,
        recordPayments: true,
        completePayments: true,
      },
      allowedPages: {
        orders: false,
        services: false,
        sales: true,
        stock: false,
        qrHosting: false,
        receipts: true,
        customers: true,
        expense: true,
        debts: true,
        report: true,
        shoppingList: true,
        workers: false,
        sectorWorkspace: businessType === 'school',
      },
      qrPermissions: { ...DEFAULT_WORKER_QR_PERMISSIONS },
    };
  }

  if (normalized.includes('store')) {
    return {
      permissions: {
        ...DEFAULT_STAFF_ORDER_PERMISSIONS,
        manageStock: true,
        manageShoppingList: true,
        createSales: false,
        createReceipts: false,
      },
      allowedPages: {
        orders: false,
        services: false,
        sales: false,
        stock: true,
        qrHosting: false,
        receipts: false,
        customers: false,
        expense: false,
        debts: false,
        report: false,
        shoppingList: true,
        workers: false,
        sectorWorkspace: false,
      },
      qrPermissions: { ...DEFAULT_WORKER_QR_PERMISSIONS },
    };
  }

  if (normalized.includes('cashier')) {
    return {
      permissions: {
        ...DEFAULT_STAFF_ORDER_PERMISSIONS,
        createSales: true,
        createReceipts: true,
        printTicketsAndReceipts: true,
        manageDebts: true,
        manageCustomers: true,
        recordPayments: true,
        completePayments: true,
      },
      allowedPages: {
        orders: false,
        services: false,
        sales: true,
        stock: true,
        qrHosting: false,
        receipts: true,
        customers: true,
        expense: false,
        debts: true,
        report: false,
        shoppingList: false,
        workers: false,
        sectorWorkspace: false,
      },
      qrPermissions: { ...DEFAULT_WORKER_QR_PERMISSIONS },
    };
  }

  // Shop Attendant / Sales Clerk / Default general staff
  return {
    permissions: {
      ...DEFAULT_STAFF_ORDER_PERMISSIONS,
      createSales: true,
      createReceipts: true,
      printTicketsAndReceipts: true,
      manageCustomers: true,
      manageShoppingList: true,
    },
    allowedPages: {
      orders: false,
      services: false,
      sales: true,
      stock: true,
      qrHosting: false,
      receipts: true,
      customers: true,
      expense: false,
      debts: false,
      report: false,
      shoppingList: true,
      workers: false,
      sectorWorkspace: false,
    },
    qrPermissions: { ...DEFAULT_WORKER_QR_PERMISSIONS },
  };
}

export function isOrderPreparingOrLater(status?: string): boolean {
  const lockedStatuses = [
    'Preparing',
    'Ready',
    'Served',
    'Awaiting Payment Confirmation',
    'Completed',
    'Checked In',
    'Checked Out',
    'Cancelled',
    'No Show',
  ];
  return lockedStatuses.includes(String(status || '').trim());
}

export function getRolePresetPermissions(role?: string): StaffOrderPermissions {
  const normalized = String(role || '').trim().toLowerCase();
  if (normalized.includes('manager') || normalized.includes('owner') || normalized.includes('admin')) {
    return {
      ...FULL_OWNER_ORDER_PERMISSIONS,
      manageWorkers: normalized.includes('owner') || normalized.includes('manager'),
      deleteOrders: false,
      deleteStock: false,
      deleteStaff: false,
      deleteGuests: false,
      deleteSales: false,
      deleteDebts: false,
      deleteFacilities: false,
    };
  }
  if (normalized.includes('cashier') || normalized.includes('attendant')) {
    return {
      ...DEFAULT_STAFF_ORDER_PERMISSIONS,
      viewOrders: true,
      viewAllOrders: true,
      createOrders: true,
      acceptOrders: true,
      prepareItems: false,
      updateOrderStatus: true,
      forwardOrders: true,
      recordPayments: true,
      completePayments: true,
      confirmPaymentVerification: false,
      applyDiscounts: false,
      overridePrices: false,
      cancelOrders: false,
      refundOrders: false,
      printTicketsAndReceipts: true,
      viewFacilities: true,
      recordFacilityUsage: true,
    };
  }
  if (normalized.includes('reception')) {
    return {
      ...DEFAULT_STAFF_ORDER_PERMISSIONS,
      viewOrders: true,
      createOrders: true,
      acceptOrders: true,
      prepareItems: false,
      updateOrderStatus: true,
      forwardOrders: true,
      recordPayments: true,
      completePayments: true,
      manageRooms: true,
      printTicketsAndReceipts: true,
      viewFacilities: true,
      recordFacilityUsage: true,
    };
  }
  if (normalized.includes('chef') || normalized.includes('kitchen') || normalized.includes('cook') || normalized.includes('bar')) {
    return {
      ...DEFAULT_STAFF_ORDER_PERMISSIONS,
      createOrders: false,
      viewOrders: false,
      viewOwnOrders: false,
      viewAssignedOrders: true,
      viewDepartmentOrders: true,
      acceptOrders: true,
      prepareItems: true,
      updateOrderStatus: true,
      forwardOrders: true,
      recordPayments: false,
      completePayments: false,
      cancelOrders: false,
      printTicketsAndReceipts: true,
    };
  }
  return {
    ...DEFAULT_STAFF_ORDER_PERMISSIONS,
    createOrders: true,
    viewOrders: false,
    viewOwnOrders: true,
    viewAssignedOrders: true,
    viewDepartmentOrders: false,
    acceptOrders: true,
    prepareItems: false,
    updateOrderStatus: true,
    forwardOrders: true,
    recordPayments: true,
    completePayments: false,
    cancelOrders: false,
    printTicketsAndReceipts: true,
  };
}

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'New',
  'Assigned',
  'Accepted',
  'Preparing',
  'Ready',
  'Served',
  'Awaiting Payment Confirmation',
  'Completed',
];

export const ROOM_ORDER_STATUS_FLOW: RoomOrderStatus[] = [
  'Reserved',
  'Checked In',
  'Checked Out',
];

export const VALID_ORDER_TRANSITIONS: Record<string, OrderStatus[]> = {
  Pending: ['Assigned', 'Accepted', 'Preparing', 'Cancelled'],
  New: ['Assigned', 'Accepted', 'Preparing', 'Cancelled'],
  Assigned: ['Accepted', 'Preparing', 'Cancelled'],
  Accepted: ['Preparing', 'Ready', 'Cancelled'],
  Preparing: ['Ready', 'Served', 'Cancelled'],
  Ready: ['Served', 'Awaiting Payment Confirmation', 'Completed', 'Cancelled'],
  Served: ['Awaiting Payment Confirmation', 'Completed', 'Cancelled'],
  'Awaiting Payment Confirmation': ['Completed', 'Served', 'Cancelled'],
  Completed: [],
  Cancelled: [],
  Reserved: ['Checked In', 'Cancelled', 'No Show'],
  'Checked In': ['Checked Out', 'Cancelled'],
  'Checked Out': [],
  'No Show': [],
};

export interface OrderTypeOption {
  id: OrderType;
  label: string;
  shortLabel: string;
  locationField?: 'tableNumber' | 'roomNumber' | 'deliveryAddress';
  locationLabel?: string;
  locationPlaceholder?: string;
}

export const ORDER_TYPE_META: Record<OrderType, OrderTypeOption> = {
  dine_in: {
    id: 'dine_in',
    label: 'Dine-in',
    shortLabel: 'Dine-in',
    locationField: 'tableNumber',
    locationLabel: 'Table / Area / Room Name',
    locationPlaceholder: 'e.g. Table 4, Garden Area or Room 101',
  },
  room_service: {
    id: 'room_service',
    label: 'Dine-in',
    shortLabel: 'Dine-in',
    locationField: 'tableNumber',
    locationLabel: 'Table / Area / Room Name',
    locationPlaceholder: 'e.g. Table 4, Garden Area or Room 101',
  },
  bar_counter: {
    id: 'bar_counter',
    label: 'Bar Counter',
    shortLabel: 'Bar Counter',
    locationField: 'tableNumber',
    locationLabel: 'Counter / Booth / Table (Optional)',
    locationPlaceholder: 'e.g. Counter 2 or VIP Booth',
  },
  takeaway: {
    id: 'takeaway',
    label: 'Takeaway',
    shortLabel: 'Takeaway',
  },
  delivery: {
    id: 'delivery',
    label: 'Delivery',
    shortLabel: 'Delivery',
    locationField: 'deliveryAddress',
    locationLabel: 'Delivery Address / Landmark',
    locationPlaceholder: 'e.g. Plot 14 Acacia Ave, Kololo',
  },
  room_booking: {
    id: 'room_booking',
    label: 'Room Booking',
    shortLabel: 'Room Booking',
    locationField: 'roomNumber',
    locationLabel: 'Room number / name',
    locationPlaceholder: 'e.g. 101 or Executive Suite',
  },
};

export function getVenueOrderTypeOptions(venueType: HospitalityVenueType): OrderTypeOption[] {
  if (venueType === 'hotel' || venueType === 'lodge') {
    return [
      ORDER_TYPE_META.dine_in,
      ORDER_TYPE_META.takeaway,
      ORDER_TYPE_META.delivery,
      ORDER_TYPE_META.bar_counter,
      ORDER_TYPE_META.room_booking,
    ];
  }
  if (venueType === 'bar') {
    return [
      ORDER_TYPE_META.bar_counter,
      ORDER_TYPE_META.dine_in,
      ORDER_TYPE_META.takeaway,
      ORDER_TYPE_META.delivery,
    ];
  }
  return [
    ORDER_TYPE_META.dine_in,
    ORDER_TYPE_META.takeaway,
    ORDER_TYPE_META.delivery,
    ORDER_TYPE_META.bar_counter,
  ];
}

export function getDefaultOrderTypeForVenue(venueType: HospitalityVenueType): OrderType {
  if (venueType === 'bar') return 'bar_counter';
  return 'dine_in';
}

export function getOrderTypeDisplayLabel(
  order: Pick<BusinessOrder, 'orderKind' | 'orderType' | 'roomBooking'>
): string {
  if (order.orderKind === 'room' || order.orderType === 'room_booking' || order.roomBooking) {
    return ORDER_TYPE_META.room_booking.label;
  }
  if (order.orderType === 'room_service') {
    return ORDER_TYPE_META.dine_in.label;
  }
  return ORDER_TYPE_META[order.orderType]?.label || order.orderType;
}

export function isCustomerOrder(
  order?: Pick<BusinessOrder, 'orderSource' | 'staffId' | 'createdByWorkerId'> | null
): boolean {
  if (!order) return false;
  return order.orderSource === 'customer_qr' || order.staffId === 'customer_qr';
}

export function getOrderSourceLabel(
  order?: Pick<BusinessOrder, 'orderSource' | 'staffId' | 'createdByWorkerId'> | null
): 'CUSTOMER ORDER' | 'STAFF ORDER' {
  return isCustomerOrder(order) ? 'CUSTOMER ORDER' : 'STAFF ORDER';
}

export function formatMenuLocationName(rawLocation?: string): string {
  const stripped = String(rawLocation || '')
    .replace(/^(?:room|rm)\s+/i, '')
    .trim();
  if (!stripped) return '';
  if (/^\d+[a-z]?$/i.test(stripped)) {
    return `Table ${stripped}`;
  }
  return stripped;
}

export function sanitizeMenuOrderReceiptText(text?: string): string {
  const raw = String(text || '').trim();
  if (!raw) return '';
  return raw
    .replace(/\bRoom Service\b/gi, 'Dine-in')
    .replace(/\bRoom\s+(?=Table\b|Counter\b|Booth\b|Bar\b|Area\b|Garden\b|Patio\b|Lounge\b|Terrace\b|Balcony\b)/gi, '')
    .replace(/(^|[·|(]\s*)Room\s+/gi, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function getVenueOrderCopy(venueType: HospitalityVenueType): {
  ticketTitle: string;
  prepLabel: string;
  stationLabel: string;
  subtitle: string;
} {
  if (venueType === 'bar') {
    return {
      ticketTitle: 'BAR ORDER TICKET',
      prepLabel: 'Bartender / Counter Prep',
      stationLabel: 'Bar Orders',
      subtitle: 'Bar counter tabs, bottle service, dine-in & takeaway orders',
    };
  }
  if (venueType === 'restaurant' || venueType === 'cafeteria') {
    return {
      ticketTitle: 'KITCHEN / BAR TICKET',
      prepLabel: 'Kitchen & Service Desk',
      stationLabel: venueType === 'cafeteria' ? 'Cafeteria Orders' : 'Restaurant Orders',
      subtitle: 'Dine-in tables, takeaway pickups, counter & delivery orders',
    };
  }
  return {
    ticketTitle: 'KITCHEN / BAR TICKET',
    prepLabel: 'Kitchen, Bar & Reception',
    stationLabel: venueType === 'lodge' ? 'Lodge & Dining Orders' : 'Hotel & Dining Orders',
    subtitle: 'Room bookings, dining tables, bar counter, takeaway & delivery orders',
  };
}

export function getNextRecommendedStatus(status: OrderStatus, orderKind?: 'menu' | 'room'): OrderStatus | null {
  if (orderKind === 'room') {
    if (status === 'Reserved') return 'Checked In';
    if (status === 'Checked In') return 'Checked Out';
    return null;
  }
  switch (status) {
    case 'Pending':
    case 'New':
    case 'Assigned':
      return 'Accepted';
    case 'Accepted':
      return 'Preparing';
    case 'Preparing':
      return 'Ready';
    case 'Ready':
      return 'Served';
    case 'Served':
      return 'Awaiting Payment Confirmation';
    case 'Awaiting Payment Confirmation':
      return 'Completed';
    default:
      return null;
  }
}

export function getNextActionLabel(status: OrderStatus, orderKind?: 'menu' | 'room'): string | null {
  if (orderKind === 'room') {
    if (status === 'Reserved') return 'Check In Guest';
    if (status === 'Checked In') return 'Check Out Guest';
    return null;
  }
  switch (status) {
    case 'Pending':
    case 'New':
    case 'Assigned':
      return 'Accept Order';
    case 'Accepted':
      return 'Start Preparing';
    case 'Preparing':
      return 'Mark Ready';
    case 'Ready':
      return 'Mark Served';
    case 'Served':
      return 'Submit for Payment Confirmation';
    case 'Awaiting Payment Confirmation':
      return 'Verify Payment & Complete';
    default:
      return null;
  }
}

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false;
  return (VALID_ORDER_TRANSITIONS[from] || []).includes(to);
}

export function calculateOrderTotals(params: {
  items: Pick<OrderItem, 'quantity' | 'unitPrice'>[];
  discountAmount?: number;
  additionalCharges?: number;
  deliveryFee?: number;
  orderType?: OrderType;
  amountPaid?: number;
  refundedAmount?: number;
}): {
  subtotal: number;
  discountAmount: number;
  additionalCharges: number;
  deliveryFee: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
} {
  const subtotal = roundCurrency(
    (params.items || []).reduce(
      (sum, item) => sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unitPrice) || 0),
      0
    )
  );
  const additionalCharges = roundCurrency(Math.max(0, Number(params.additionalCharges) || 0));
  const deliveryFee =
    params.orderType === 'delivery'
      ? roundCurrency(Math.max(0, Number(params.deliveryFee) || 0))
      : 0;
  const gross = roundCurrency(subtotal + additionalCharges + deliveryFee);
  const discountAmount = roundCurrency(Math.min(gross, Math.max(0, Number(params.discountAmount) || 0)));
  const totalAmount = roundCurrency(Math.max(0, gross - discountAmount));
  const rawPaid = roundCurrency(Math.max(0, Number(params.amountPaid) || 0));
  const refundedAmount = roundCurrency(Math.max(0, Number(params.refundedAmount) || 0));
  const netPaid = roundCurrency(Math.max(0, rawPaid - refundedAmount));
  const balanceDue = roundCurrency(Math.max(0, totalAmount - netPaid));
  const paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded' =
    refundedAmount > 0 && netPaid <= 0
      ? 'refunded'
      : totalAmount <= 0 || netPaid >= totalAmount
      ? 'paid'
      : netPaid > 0
      ? 'partial'
      : 'unpaid';

  return {
    subtotal,
    discountAmount,
    additionalCharges,
    deliveryFee,
    totalAmount,
    amountPaid: rawPaid,
    balanceDue,
    paymentStatus,
  };
}

export function calculateRoomBookingCharge(params: {
  room: Pick<BusinessRoom, 'overnightPrice' | 'shortStayPrice' | 'shortStayDurationHours' | 'hourlyPrice'>;
  stayType: RoomStayType;
  checkInAt: string;
  expectedCheckoutAt: string;
}): {
  officialRate: number;
  unitsCount: number;
  totalStayPrice: number;
  pricingRuleApplied: string;
} {
  const startMs = new Date(params.checkInAt).getTime();
  const endMs = new Date(params.expectedCheckoutAt).getTime();
  const durationHours =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
      ? (endMs - startMs) / (1000 * 60 * 60)
      : 1;

  if (params.stayType === 'short_stay') {
    const rate = roundCurrency(Math.max(0, Number(params.room.shortStayPrice) || Number(params.room.overnightPrice) || 0));
    const blockHours = Math.max(1, Number(params.room.shortStayDurationHours) || 4);
    const blocks = Math.max(1, Math.ceil(durationHours / blockHours));
    return {
      officialRate: rate,
      unitsCount: blocks,
      totalStayPrice: roundCurrency(rate * blocks),
      pricingRuleApplied: `Short Stay (${blockHours}h rate)`,
    };
  }

  if (params.stayType === 'hourly') {
    const fallbackHourly =
      Number(params.room.hourlyPrice) > 0
        ? Number(params.room.hourlyPrice)
        : Number(params.room.shortStayPrice) > 0
        ? roundCurrency(Number(params.room.shortStayPrice) / Math.max(1, Number(params.room.shortStayDurationHours) || 4))
        : roundCurrency((Number(params.room.overnightPrice) || 0) / 12);
    const hours = Math.max(1, Math.ceil(durationHours));
    return {
      officialRate: roundCurrency(fallbackHourly),
      unitsCount: hours,
      totalStayPrice: roundCurrency(fallbackHourly * hours),
      pricingRuleApplied: 'Hourly Stay Rate',
    };
  }

  const startDate = Number.isFinite(startMs) ? new Date(startMs) : new Date();
  const endDate = Number.isFinite(endMs) ? new Date(endMs) : new Date(startDate.getTime() + 86400000);
  const startDay = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const endDay = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  const dayDiff = Math.round((endDay - startDay) / 86400000);
  const nights = Math.max(1, dayDiff > 0 ? dayDiff : Math.ceil(durationHours / 24));
  const rate = roundCurrency(Math.max(0, Number(params.room.overnightPrice) || 0));
  return {
    officialRate: rate,
    unitsCount: nights,
    totalStayPrice: roundCurrency(rate * nights),
    pricingRuleApplied: 'Overnight Rate',
  };
}

export function intervalsOverlap(
  startA: string | number,
  endA: string | number,
  startB: string | number,
  endB: string | number
): boolean {
  const sA = typeof startA === 'number' ? startA : new Date(startA).getTime();
  const eA = typeof endA === 'number' ? endA : new Date(endA).getTime();
  const sB = typeof startB === 'number' ? startB : new Date(startB).getTime();
  const eB = typeof endB === 'number' ? endB : new Date(endB).getTime();
  if (!Number.isFinite(sA) || !Number.isFinite(eA) || !Number.isFinite(sB) || !Number.isFinite(eB)) {
    return false;
  }
  return sA < eB && eA > sB;
}

export function resolveItemDepartment(params: {
  item: Pick<OrderItem, 'departmentId' | 'departmentName' | 'menuItemId' | 'productId' | 'categoryId' | 'categoryName' | 'itemName' | 'isRoomCharge'>;
  departments: BusinessDepartment[];
  menuCategories?: MenuCategory[];
  menuItems?: MenuItem[];
  products?: InventoryProduct[];
}): {
  departmentId: string;
  departmentName: string;
  unresolvedRouting: boolean;
} {
  const activeDepts = (params.departments || []).filter((d) => d.isActive !== false);
  const byId = new Map(activeDepts.map((d) => [d.id, d]));

  if (params.item.departmentId && byId.has(params.item.departmentId)) {
    const d = byId.get(params.item.departmentId)!;
    return { departmentId: d.id, departmentName: d.name, unresolvedRouting: false };
  }

  if (params.item.isRoomCharge) {
    const reception = activeDepts.find(
      (d) =>
        d.code.toLowerCase().includes('reception') ||
        d.name.toLowerCase().includes('reception')
    );
    if (reception) {
      return { departmentId: reception.id, departmentName: reception.name, unresolvedRouting: false };
    }
  }

  if (params.item.menuItemId) {
    const menuMatch = (params.menuItems || []).find((m) => m.id === params.item.menuItemId);
    if (menuMatch?.departmentId && byId.has(menuMatch.departmentId)) {
      const d = byId.get(menuMatch.departmentId)!;
      return { departmentId: d.id, departmentName: d.name, unresolvedRouting: false };
    }
    const mappedDept = activeDepts.find((d) =>
      (d.menuItemMappings || []).includes(params.item.menuItemId!)
    );
    if (mappedDept) {
      return { departmentId: mappedDept.id, departmentName: mappedDept.name, unresolvedRouting: false };
    }
    if (menuMatch?.categoryId) {
      const cat = (params.menuCategories || []).find((c) => c.id === menuMatch.categoryId);
      if (cat?.defaultDepartmentId && byId.has(cat.defaultDepartmentId)) {
        const d = byId.get(cat.defaultDepartmentId)!;
        return { departmentId: d.id, departmentName: d.name, unresolvedRouting: false };
      }
    }
  }

  if (params.item.productId) {
    const prodMappedDept = activeDepts.find((d) =>
      (d.productMappings || []).includes(params.item.productId!)
    );
    if (prodMappedDept) {
      return { departmentId: prodMappedDept.id, departmentName: prodMappedDept.name, unresolvedRouting: false };
    }
  }

  const catId = params.item.categoryId;
  const catName = (params.item.categoryName || '').trim().toLowerCase();
  if (catId || catName) {
    const cat = (params.menuCategories || []).find(
      (c) => (catId && c.id === catId) || (catName && c.name.trim().toLowerCase() === catName)
    );
    if (cat?.defaultDepartmentId && byId.has(cat.defaultDepartmentId)) {
      const d = byId.get(cat.defaultDepartmentId)!;
      return { departmentId: d.id, departmentName: d.name, unresolvedRouting: false };
    }
    const catMappedDept = activeDepts.find((d) =>
      (d.categoryMappings || []).some(
        (m) => (catId && m === catId) || (catName && m.trim().toLowerCase() === catName)
      )
    );
    if (catMappedDept) {
      return { departmentId: catMappedDept.id, departmentName: catMappedDept.name, unresolvedRouting: false };
    }
  }

  const hint = `${params.item.categoryName || ''} ${params.item.itemName || ''}`.toLowerCase();
  const drinkKeywords = [
    'beer', 'cider', 'wine', 'wines', 'liquor', 'liquors', 'liqueur', 'spirit', 'whisky', 'whiskey', 'vodka', 'gin', 'rum',
    'soda', 'water', 'juice', 'cocktail', 'cocktails', 'mocktail', 'mocktails', 'bar', 'drink', 'drinks', 'beverage',
    'club', 'nile', 'heineken', 'guinness', 'tusker', 'cola', 'pepsi', 'fanta', 'sprite',
  ];
  const foodKeywords = [
    'meal', 'food', 'chicken', 'beef', 'fish', 'tilapia', 'rice', 'chips',
    'fries', 'burger', 'pizza', 'breakfast', 'lunch', 'dinner', 'soup',
    'salad', 'stew', 'roast', 'grill', 'snack', 'dessert', 'desserts', 'sweet', 'sweets', 'cake', 'pastry', 'ice cream',
    'pork', 'goat', 'pasta', 'plate',
  ];

  if (drinkKeywords.some((k) => hint.includes(k))) {
    const barDept = activeDepts.find(
      (d) => d.code.toLowerCase() === 'bar' || d.name.toLowerCase().includes('bar')
    );
    if (barDept) {
      return { departmentId: barDept.id, departmentName: barDept.name, unresolvedRouting: false };
    }
  }

  if (foodKeywords.some((k) => hint.includes(k))) {
    const kitchenDept = activeDepts.find(
      (d) => d.code.toLowerCase() === 'kitchen' || d.name.toLowerCase().includes('kitchen')
    );
    if (kitchenDept) {
      return { departmentId: kitchenDept.id, departmentName: kitchenDept.name, unresolvedRouting: false };
    }
  }

  const fallback =
    activeDepts.find((d) => d.defaultFallback) ||
    activeDepts.find((d) => d.code.toLowerCase().includes('counter')) ||
    activeDepts[0];

  if (fallback) {
    return {
      departmentId: fallback.id,
      departmentName: fallback.name,
      unresolvedRouting: true,
    };
  }

  return {
    departmentId: 'dept-unassigned',
    departmentName: 'Restaurant Counter',
    unresolvedRouting: true,
  };
}

export function generateUniqueOrderNumber(existingOrders: Pick<BusinessOrder, 'orderNumber'>[] = []): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const datePrefix = `ORD-${y}${m}${d}-`;
  let maxSeq = 0;
  const used = new Set<string>();
  for (const ord of existingOrders) {
    const num = String(ord?.orderNumber || '').trim().toUpperCase();
    if (!num) continue;
    used.add(num);
    if (num.startsWith(datePrefix)) {
      const suffix = parseInt(num.slice(datePrefix.length), 10);
      if (!isNaN(suffix) && suffix > maxSeq) maxSeq = suffix;
    }
  }
  let seq = maxSeq + 1;
  let candidate = `${datePrefix}${String(seq).padStart(3, '0')}`;
  while (used.has(candidate)) {
    seq++;
    candidate = `${datePrefix}${String(seq).padStart(3, '0')}`;
  }
  return candidate;
}

export function formatOrderLocationSummary(
  order: Pick<BusinessOrder, 'orderKind' | 'orderType' | 'tableNumber' | 'roomNumber' | 'deliveryAddress' | 'roomBooking'>
): string {
  const typeMeta = ORDER_TYPE_META[order.orderType];
  if (order.orderKind === 'room' || order.orderType === 'room_booking' || order.roomBooking) {
    const rNum = order.roomBooking?.roomNumber || order.roomNumber || '';
    const stayLabel =
      order.roomBooking?.stayType === 'short_stay'
        ? 'Short Stay'
        : order.roomBooking?.stayType === 'hourly'
        ? 'Hourly'
        : 'Overnight';
    return rNum ? `Room ${rNum.replace(/^room\s+/i, '')} · ${stayLabel}` : `Room Booking · ${stayLabel}`;
  }
  if (order.orderType === 'room_service' || order.orderType === 'dine_in') {
    const loc = formatMenuLocationName(order.tableNumber || order.roomNumber);
    return loc || 'Dine-in';
  }
  if (order.orderType === 'bar_counter') {
    const loc = formatMenuLocationName(order.tableNumber || order.roomNumber);
    return loc ? `Bar · ${loc}` : 'Bar Counter';
  }
  if (order.orderType === 'delivery') {
    return order.deliveryAddress ? `Delivery · ${order.deliveryAddress}` : 'Delivery';
  }
  return typeMeta?.label || 'Takeaway';
}

export interface ResolvedMenuOrderOption {
  key: string;
  label: string;
  price: number;
  isMain: boolean;
  variant?: MenuItemVariant;
}

export function getMainOptionLabelForVariants(variants: MenuItemVariant[]): string {
  const names = variants.map((v) => String(v?.name || '').trim().toLowerCase());
  const has = (kw: string) => names.some((n) => n === kw || n.includes(kw));

  if (has('half plate') && !has('full plate')) return 'Full Plate';
  if ((has('half') || has('quarter')) && !has('full')) return 'Full';
  if (has('short') && !has('full') && !has('tall') && !has('large')) return 'Full';
  if (has('small') && !has('large') && !has('full')) return 'Large / Full';
  if (has('large') && !has('small') && !has('regular') && !has('standard')) return 'Regular';
  if (has('double') && !has('single')) return 'Single';
  if ((has('glass') || has('tot') || has('shot')) && !has('bottle') && !has('full')) return 'Full Bottle';
  return 'Full / Standard';
}

export function getMenuOrderOptions(params: {
  mainPrice: number;
  mainLabel?: string;
  variants?: MenuItemVariant[];
}): ResolvedMenuOrderOption[] {
  const activeVariants = (params.variants || []).filter((v) => v && v.isAvailable !== false);
  const cleanMainPrice = roundCurrency(Math.max(0, Number(params.mainPrice) || 0));
  const customMainLabel = String(params.mainLabel || '').trim();

  if (activeVariants.length === 0) {
    return [
      {
        key: '__main__',
        label: customMainLabel || 'Standard',
        price: cleanMainPrice,
        isMain: true,
      },
    ];
  }

  const mainLabelSynonyms = new Set([
    'full',
    'full plate',
    'full bottle',
    'standard',
    'regular',
    'main',
    'normal',
  ]);
  const explicitMainMatch = customMainLabel
    ? activeVariants.find((v) => {
        const n = String(v.name || '').trim().toLowerCase();
        return (
          n === customMainLabel.toLowerCase() &&
          (activeVariants.length >= 2 || Math.abs(Number(v.price || 0) - cleanMainPrice) < 0.01)
        );
      })
    : activeVariants.find((v) => {
        const n = String(v.name || '').trim().toLowerCase();
        return (
          mainLabelSynonyms.has(n) &&
          (activeVariants.length >= 2 || Math.abs(Number(v.price || 0) - cleanMainPrice) < 0.01)
        );
      });

  const hasPairAlready =
    !customMainLabel &&
    ((activeVariants.some((v) => v.name.trim().toLowerCase().includes('small')) &&
      activeVariants.some((v) => v.name.trim().toLowerCase().includes('large'))) ||
      (activeVariants.some((v) => v.name.trim().toLowerCase().includes('half')) &&
        activeVariants.some((v) => v.name.trim().toLowerCase().includes('full'))));

  const skipMainOption =
    Boolean(explicitMainMatch) ||
    (hasPairAlready &&
      activeVariants.some((v) => Math.abs(Number(v.price || 0) - cleanMainPrice) < 0.01));

  const options: ResolvedMenuOrderOption[] = [];
  if (!skipMainOption && cleanMainPrice > 0) {
    options.push({
      key: '__main__',
      label: customMainLabel || getMainOptionLabelForVariants(activeVariants),
      price: cleanMainPrice,
      isMain: true,
    });
  }

  for (const v of activeVariants) {
    options.push({
      key: v.name,
      label: v.name,
      price: roundCurrency(Math.max(0, Number(v.price) || 0)),
      isMain: false,
      variant: v,
    });
  }

  return options;
}
