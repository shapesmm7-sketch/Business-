export type CurrencyCode =
  | 'UGX'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'KES'
  | 'TZS'
  | 'RWF'
  | 'NGN'
  | 'GHS'
  | 'ZAR'
  | 'INR'
  | 'CAD'
  | 'AUD'
  | 'AED';

export interface CurrencyConfig {
  code: CurrencyCode | string;
  name: string;
  symbol: string;
  symbolPosition: 'prefix' | 'suffix';
  decimalPlaces: number;
  flag?: string;
}

export type PaymentMethod =
  | 'Cash'
  | 'Mobile Money'
  | 'Momo Pay'
  | 'Airtel Pay'
  | 'Bank'
  | 'Card'
  | 'Check'
  | 'Other';

export interface PaymentSplitEntry {
  method: PaymentMethod;
  amount: number;
}

export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export type ReceiptTemplateId =
  | 'modern'
  | 'classic'
  | 'minimal'
  | 'business'
  | 'compact'
  | 'executive-navy'
  | 'emerald-mint'
  | 'crimson-bold'
  | 'indigo-tech'
  | 'charcoal-amber'
  | 'ocean-breeze'
  | 'monochrome-pro'
  | 'burgundy-prestige'
  | 'slate-borderless'
  | 'retro-kraft'
  | 'luxury'
  | 'bold'
  | 'cyber'
  | 'vintage'
  | 'thermal'
  | string;

export interface ReceiptItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  inventoryProductId?: string;
  variantId?: string;
  variantName?: string;
  unitId?: string;
  unitName?: string;
  conversionToBase?: number;
  baseUnitsDeducted?: number;
  priceTier?: SalePriceTier;
  priceOverride?: PriceOverrideInfo;
}

export type TemplateFontFamily = 'helvetica' | 'times' | 'courier' | 'playfair' | 'geist';

export interface TemplateCustomization {
  headerBgColor?: string;
  headerTextColor?: string;
  headerNameColor?: string;
  headerDescColor?: string;
  headerAddressColor?: string;
  receiptTextColor?: string;
  metaTextColor?: string;
  paymentTextColor?: string;
  footerTextColor?: string;
  accentColor?: string;
  totalBgColor?: string;
  totalTextColor?: string;
  paperBgColor?: string;
  fontFamily?: TemplateFontFamily;
  badgeText?: string;
  badgeBgColor?: string;
  badgeTextColor?: string;
  tableBorderColor?: string;
}

export type CustomTemplateMap = Record<string, TemplateCustomization>;

export type BusinessTypeId =
  | 'hotels-restaurant'
  | 'school'
  | 'wholesale-retail'
  | 'wholesale'
  | 'retail'
  | 'supermarkets'
  | 'pharmacy-drug-shop'
  | 'manufacturing-industrial'
  | 'services'
  | 'transport-logistics'
  | 'others';

export interface AdditionalFeeItem {
  id: string;
  label: string;
  amount: number;
}

export interface BodaBodaLogEntry {
  id: string;
  type: 'payment' | 'missed' | 'repair' | 'mistake';
  date: string; // YYYY-MM-DD
  amount: number;
  title?: string;
  notes?: string;
  settled?: boolean;
  createdAt: string;
}

export interface SchoolClassTeacher {
  id: string;
  workerId?: string;
  teacherName: string;
  subject: string;
  entryTime: string; // HH:mm
  exitTime: string;  // HH:mm
  days?: string;
}

export interface SchoolTeacherLessonLog {
  id: string;
  classId: string;
  className: string;
  teacherSlotId?: string;
  workerId?: string;
  teacherName: string;
  subject: string;
  date: string; // YYYY-MM-DD
  entryTime?: string;
  exitTime?: string;
  status: 'attended' | 'missed';
  reason?: string;
  notes?: string;
  createdAt: string;
}

export interface SectorRecord {
  id: string;
  businessType: BusinessTypeId;
  sectionKey: string; // e.g., 'students', 'fees', 'batches', 'prescriptions', 'trips', 'fleet', 'bodaboda', 'production', 'materials', 'bookings', 'bulk_orders', 'shelf_items', 'preorders', 'tasks'
  title: string;
  subtitle?: string;
  codeOrRef?: string;
  category?: string;
  partyName?: string; // Student/Parent/Patient/Driver/Rider/Client/Supplier
  partyPhone?: string;
  amount?: number;
  amountPaid?: number;
  paymentMethod?: PaymentMethod;
  additionalFees?: AdditionalFeeItem[];
  bodaFrequency?: 'daily' | 'weekly';
  bodaLogs?: BodaBodaLogEntry[];
  classTeachers?: SchoolClassTeacher[];
  teacherLessonLogs?: SchoolTeacherLessonLog[];
  quantity?: number;
  unit?: string;
  date?: string; // YYYY-MM-DD or scheduled date
  dueOrExpiryDate?: string; // YYYY-MM-DD (expiry date, due date, return date)
  status?: string; // e.g. 'Active', 'Paid', 'Pending', 'Completed', 'In Transit', 'Expiring Soon'
  notes?: string;
  schoolMeta?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export type HospitalityVenueType = 'hotel' | 'restaurant' | 'bar' | 'lodge' | 'cafeteria';

export interface BusinessProfile {
  name: string;
  businessType?: BusinessTypeId;
  hospitalityVenueType?: HospitalityVenueType;
  country?: string;
  countryCode?: string; // ISO 2-letter country code e.g. 'UG', 'KE', 'NG', 'US'
  dialCode?: string; // Dialing code e.g. '+256', '+254', '+234', '+1'
  description?: string; // e.g., "Dealers in all types of men & women clothes, shoes & accessories"
  logo?: string; // base64 / data URL
  signature?: string; // base64 / data URL
  phone: string;
  whatsapp?: string;
  email?: string;
  address: string;
  taxNumber?: string;
  website?: string;
  subdomain?: string;
  previousSubdomains?: string[];
  hiddenFromSearchPages?: string[];
  currency: string;
  language?: string;
  customFooter?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  bankBranchSwift?: string;
  mobileMoneyMerchant?: string;
  mobileMoneyName?: string;
  defaultPaymentInstructions?: string;
}

export type DocumentType = 'receipt' | 'invoice' | 'quotation';

export interface Receipt {
  id: string;
  currency?: string; // Optional document-level currency override
  documentType?: DocumentType; // 'receipt' | 'invoice' | 'quotation' (default: 'receipt')
  receiptNumber: string; // or invoice number e.g. INV-01
  createdAt: string; // ISO string
  dueDate?: string; // ISO string or YYYY-MM-DD (for invoices)
  poNumber?: string; // Purchase Order / Ref No
  paymentTerms?: string; // e.g. 'Due on Receipt', 'Net 14', 'Net 30'
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerTaxNumber?: string; // Client TIN / VAT
  servedByWorkerId?: string;
  servedByName?: string;
  items: ReceiptItem[];
  subtotal: number;
  discount: number;
  discountType: 'fixed' | 'percentage';
  discountAmount: number;
  taxRate?: number; // VAT or Sales Tax rate % (e.g. 18)
  taxAmount?: number; // Calculated tax amount
  shippingFee?: number; // Delivery / Extra charge
  total: number;
  amountPaid: number;
  balance: number; // positive = change to return, negative = balance due, 0 = paid exactly
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentSplits?: PaymentSplitEntry[];
  amountInWords?: string;
  bankDetails?: string; // Payment instructions / bank details on invoice
  notes?: string;
  nonReturnable?: boolean;
  nonRefundable?: boolean;
  template: ReceiptTemplateId;
  accentColor?: string; // Optional receipt-specific override accent color
  customTheme?: TemplateCustomization; // Optional full template customization override
  businessSnapshot: BusinessProfile;
  appliedStockDeductions?: {
    productId: string;
    variantId?: string;
    variantName?: string;
    productName: string;
    unitName?: string;
    unitQuantity?: number;
    baseUnitsDeducted: number;
    batchAllocations?: BatchAllocation[];
  }[];
  branchId?: string;
}

export type ThermalPrinterConnectionType = 'bluetooth' | 'usb' | 'wifi' | 'ethernet';

export interface ThermalPrinterDevice {
  id: string;
  name: string;
  connectionType?: ThermalPrinterConnectionType;
  paperWidth: '58mm' | '80mm';
  autoPrintOnSave?: boolean;
  connectedAt?: string;
  serviceUuid?: string;
  characteristicUuid?: string;
  ipAddress?: string;
  port?: number;
  usbVendorId?: number;
  usbProductId?: number;
  usbDeviceName?: string;
}

export interface AppSettings {
  currency: string;
  receiptPrefix: string;
  nextReceiptNumber: number;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  numberPadding: number;
  defaultPaymentMethod: PaymentMethod;
  defaultTemplate: ReceiptTemplateId;
  defaultDueDateDays?: number;
  defaultPaymentTerms?: string;
  defaultTaxRate?: number;
  defaultAccentColor?: string;
  templateCustomizations?: CustomTemplateMap; // Store customizations per template ID
  customFooter: string;
  darkMode: boolean;
  hapticsEnabled: boolean;
  defaultPrinter?: ThermalPrinterDevice;
  allowNegativeInventory?: boolean;
  stockDisplayMode?: StockDisplayMode;
  expiryWarningDays?: number;
  expiryCriticalDays?: number;
  autoCashRegisterEnabled?: boolean;
  staffShiftSchedules?: StaffShiftSchedule[];
}

export interface StaffShiftSchedule {
  id: string;
  workerId?: string;
  staffName: string;
  startTime: string; // HH:mm (24h)
  endTime: string;   // HH:mm (24h)
  defaultFloat?: number;
  registerName?: string;
  branchId?: string;
  branchName?: string;
  enabled: boolean;
}

export type StockDisplayMode = 'breakdown' | 'base' | 'both';

export interface ProductUnitConfig {
  id: string;
  unitName: string;
  conversionToBase: number; // Must be > 0. Base unit = 1
  parentUnitId?: string; // Optional hierarchy parent (e.g. Box -> Blister -> Tablet)
  parentUnitQty?: number; // Optional qty of smaller parent unit per 1 of this unit
  purchasePrice?: number; // Auto-calculated cost per 1 of this unit (or entered if purchase unit)
  sellingPrice: number; // Selling price per 1 of this unit
  suggestedSellingPrice?: number; // Auto-calculated sum of child selling prices
  isSellingPriceManual?: boolean; // True when user overrides suggested larger-unit selling price
  barcode?: string; // Distinct barcode for this packaging unit
  isBase?: boolean;
  isPurchaseDefault?: boolean;
  isSellingDefault?: boolean;
  isSellable?: boolean;
}

export interface StockBatch {
  id: string;
  batchNumber: string;
  manufacturingDate?: string; // YYYY-MM-DD
  expiryDate?: string; // YYYY-MM-DD (optional if item does not expire)
  originalQuantityBase: number;
  remainingQuantityBase: number;
  purchaseUnitName?: string;
  purchaseUnitCost: number; // Cost per 1 purchase unit
  unitCost: number; // Cost per base unit for this batch
  supplierId?: string;
  supplierName?: string;
  purchaseDate?: string; // YYYY-MM-DD
  notes?: string;
  needsReview?: boolean;
  writtenOffAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BatchAllocation {
  batchId: string;
  batchNumber: string;
  expiryDate?: string;
  quantityBase: number;
  unitCost: number;
  totalCost: number;
  profit: number;
}

export interface InventoryProductVariant {
  id: string;
  name: string; // e.g. '500ml', 'XL - Black', 'Large'
  itemId: string; // SKU / item code
  barcode?: string;
  image?: string;
  color?: string;
  description?: string;
  quantity: number;
  unit?: string;
  baseUnit?: string;
  costPrice: number;
  sellingPrice: number;
  taxPercent: number;
  batches?: StockBatch[];
  allowNegativeStock?: boolean;
  lowStockLevel?: number;
  maxStockLevel?: number;
  minRetailPrice?: number;
  maxRetailPrice?: number;
  minWholesalePrice?: number;
  maxWholesalePrice?: number;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryProduct {
  id: string;
  itemId: string;
  barcode?: string;
  branchId?: string;
  name: string;
  description?: string; // Optional customer-facing product description
  image?: string;
  sizes?: string[];
  color?: string;
  quantity: number; // Always stored canonically in base units (total stock including variants when variants exist)
  mainQuantity?: number; // Main product stock kept independent of variant quantities when variants exist
  stockQuantity?: number; // Synonym/alias for quantity
  unit?: string; // Canonical/base unit label
  baseUnit?: string; // Explicit smallest tracking unit name (e.g. 'matchbox', 'tablet', 'kg')
  purchaseUnit?: string; // Default purchase unit name (e.g. 'box', 'carton', 'sack')
  purchaseConversion?: number; // Number of base units in 1 purchase unit
  purchaseUnitCost?: number; // Purchase price per 1 purchase unit
  multiUnitEnabled?: boolean;
  unitConfigs?: ProductUnitConfig[];
  variants?: InventoryProductVariant[];
  batches?: StockBatch[];
  allowNegativeStock?: boolean;
  showOnLivePage?: boolean; // Defaults to true when undefined; false hides product from live Stock QR store
  offerPercent?: number; // Optional percentage discount (0-99) shown on live Stock QR store
  lowStockLevel?: number; // Optional custom low-stock threshold in base units
  maxStockLevel?: number; // Optional custom maximum stock level in base units
  minRetailPrice?: number; // Optional min retail selling price per base unit
  maxRetailPrice?: number; // Optional max retail selling price per base unit
  minWholesalePrice?: number; // Optional min wholesale selling price per base unit
  maxWholesalePrice?: number; // Optional max wholesale selling price per base unit
  costPrice: number; // Canonical cost per base unit
  sellingPrice: number; // Canonical selling price per base unit
  taxPercent: number;
  categoryId?: string; // product category referencing ProductCategory
  category?: string; // Legacy or direct category name alias
  supplierId?: string;
  supplierName?: string;
  createdAt: string;
  updatedAt: string;
}

export type SalePriceTier = 'retail' | 'wholesale';

export interface PriceOverrideInfo {
  overridden: boolean;
  priceTier: SalePriceTier;
  minAllowed?: number;
  maxAllowed?: number;
  officialPrice?: number;
  overriddenById?: string;
  overriddenByName?: string;
  isOwner?: boolean;
  reason?: string;
  overriddenAt?: string;
}

export interface PriceOverrideRecord {
  id: string;
  source: 'sale' | 'quick_sell' | 'sale_edit' | 'receipt' | 'invoice' | 'quotation' | 'order';
  referenceId?: string;
  referenceNumber?: string;
  productId: string;
  productName: string;
  unitName?: string;
  conversionToBase?: number;
  quantity?: number;
  priceTier: SalePriceTier;
  enteredUnitPrice: number;
  minAllowed?: number;
  maxAllowed?: number;
  officialPrice?: number;
  actorId?: string;
  actorName: string;
  actorRole?: string;
  isOwner?: boolean;
  reason?: string;
  createdAt: string;
}

export interface InventorySale {
  id: string;
  productId?: string;
  variantId?: string;
  variantName?: string;
  branchId?: string;
  itemId?: string;
  productName: string;
  quantity: number; // Quantity sold in chosen unitName
  unitId?: string;
  unitName?: string; // e.g., 'Box', 'Matchbox', 'Carton'
  conversionToBase?: number; // Base units per 1 selling unit
  baseUnitsDeducted?: number; // Exact base units deducted (quantity * conversionToBase)
  costPerBaseUnit?: number;
  size?: string;
  color?: string;
  costPrice: number; // Cost per chosen selling unit
  sellingPrice: number; // Selling price per chosen selling unit
  totalPrice: number;
  profit: number;
  batchAllocations?: BatchAllocation[];
  customerName?: string;
  servedByWorkerId?: string;
  servedByName?: string;
  createdByWorkerId?: string;
  categoryId?: string; // product category referencing ProductCategory
  date: string; // YYYY-MM-DD
  createdAt: string;
  remainingStock?: number; // Stock balance remaining (in base units) right after this sale
  sourceOrderId?: string;
  sourceOrderNumber?: string;
  sourceFacilityUsageId?: string;
  sourceFacilityId?: string;
  sourceFacilityName?: string;
  priceTier?: SalePriceTier;
  priceOverride?: PriceOverrideInfo;
  paymentMethod?: PaymentMethod;
  paymentSplits?: PaymentSplitEntry[];
  receiptId?: string;
  receiptNumber?: string;
}

export interface PosDraftItem {
  id: string;
  productId?: string;
  variantId?: string;
  variantName?: string;
  itemId?: string;
  productName: string;
  quantity: number;
  unitId?: string;
  unitName?: string;
  conversionToBase: number;
  costPerBaseUnit: number;
  sellingPrice: number;
  totalPrice: number;
  size?: string;
  color?: string;
  categoryId?: string;
  priceTier?: SalePriceTier;
  preferredBatchId?: string;
  priceOverride?: PriceOverrideInfo;
}

export interface PosDraftOrder {
  id: string;
  branchId?: string;
  title?: string;
  items: PosDraftItem[];
  customerName?: string;
  customerPhone?: string;
  customerId?: string;
  servedByWorkerId?: string;
  servedByName?: string;
  discountType?: 'fixed' | 'percentage';
  discountValue?: number;
  notes?: string;
  paymentMethod: PaymentMethod;
  splitPaymentEnabled?: boolean;
  paymentSplits?: PaymentSplitEntry[];
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  branchId?: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SupplierPayment {
  id: string;
  branchId?: string;
  supplierId: string;
  supplierName: string;
  amount: number;
  paymentMethod: PaymentMethod;
  notes?: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface StockPurchaseStoreSplit {
  storeId: string;
  storeName: string;
  quantityInUnit: number;
  baseUnits?: number;
}

export type PurchaseStatus = 'Completed' | 'Pending' | 'Shipping' | 'Cancelled';

export interface PurchaseAllocationEntry {
  id: string;
  destinationType: 'stock' | 'store';
  storeId?: string;
  storeName?: string;
  quantityInUnit: number;
  baseUnits: number;
  date: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string;
}

export interface PurchaseAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  uploadedAt: string;
}

export interface StockPurchaseItem {
  id: string;
  productId: string;
  isNewProduct?: boolean;
  productName: string;
  itemId?: string;
  barcode?: string;
  category?: string;
  description?: string;
  color?: string;
  sizes?: string[];
  unitId?: string;
  unitName: string;
  quantityInUnit: number;
  conversionToBase: number;
  baseUnitsTotal: number;
  unitCost: number;
  sellingPrice?: number;
  taxPercent?: number;
  totalCost: number;
  batchNumber?: string;
  manufacturingDate?: string;
  expiryDate?: string;
  doesNotExpire?: boolean;
  multiUnitEnabled?: boolean;
  mainUnitName?: string;
  baseUnit?: string;
  unitConfigs?: ProductUnitConfig[];
  allowNegativeStock?: boolean;
  lowStockLevel?: number;
  maxStockLevel?: number;
  minRetailPrice?: number;
  maxRetailPrice?: number;
  minWholesalePrice?: number;
  maxWholesalePrice?: number;
  destinationType: 'stock' | 'store' | 'split' | 'unallocated';
  allocatedToStockInUnit: number;
  allocatedToStores: StockPurchaseStoreSplit[];
  allocatedQuantityInUnit: number;
  unallocatedQuantityInUnit: number;
  allocationHistory?: PurchaseAllocationEntry[];
}

export interface PurchaseFolder {
  id: string;
  branchId?: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockPurchase {
  id: string;
  branchId?: string;
  folderId?: string;
  referenceNumber?: string;
  productId: string;
  productName: string;
  supplierId?: string;
  supplierName?: string;
  destinationType?: 'stock' | 'store' | 'split' | 'unallocated' | 'mixed';
  storeId?: string;
  storeName?: string;
  stockQuantityInUnit?: number;
  storeSplits?: StockPurchaseStoreSplit[];
  unitId?: string;
  unitName: string;
  quantityInUnit: number;
  conversionToBase: number;
  baseUnitsAdded: number;
  unitCost: number;
  totalCost: number;
  batchNumber?: string;
  manufacturingDate?: string;
  expiryDate?: string;
  date: string; // YYYY-MM-DD
  status?: PurchaseStatus;
  paymentMethod?: PaymentMethod;
  amountPaid?: number;
  balanceDue?: number;
  items?: StockPurchaseItem[];
  attachments?: PurchaseAttachment[];
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type StockMovementType =
  | 'initial'
  | 'purchase'
  | 'sale'
  | 'receipt_sale'
  | 'return'
  | 'damage'
  | 'loss'
  | 'adjustment'
  | 'sale_edit'
  | 'sale_delete'
  | 'receipt_edit'
  | 'receipt_delete'
  | 'order_fulfilment'
  | 'order_cancel_restore';

export interface StockMovement {
  id: string;
  branchId?: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  unitName: string;
  unitQuantity: number;
  conversionToBase: number;
  baseDelta: number; // Positive for stock in, negative for stock out
  stockBeforeBase: number;
  stockAfterBase: number;
  unitCostPerBase?: number;
  totalValue?: number;
  partyName?: string;
  referenceId?: string;
  reason?: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface InventoryExpense {
  id: string;
  branchId?: string;
  title: string;
  category?: string;
  amount: number;
  date: string;
  notes?: string;
  createdAt: string;
}

export interface DebtPayment {
  amount: number;
  date: string; // ISO string with date and time
}

export interface InventoryDebt {
  id: string;
  branchId?: string;
  customerName: string; // name of the debtor / person demanded
  productTaken: string; // product/item taken
  productId?: string;
  unitId?: string;
  unitName?: string;
  conversionToBase?: number;
  quantity?: number;
  size?: string;
  color?: string;
  phone: string;        // debtor's phone number
  amount: number;       // total amount demanded/owed
  description?: string; // description / additional notes
  categoryId?: string;  // product category referencing ProductCategory
  date: string;         // date recorded (YYYY-MM-DD)
  dueDate?: string;     // optional repayment due date
  status: 'unpaid' | 'paid' | 'partial';
  isPaid?: boolean;     // Helper boolean alias for status === 'paid'
  paidAmount?: number;  // amount paid so far
  additionalFees?: AdditionalFeeItem[];
  payments?: DebtPayment[]; // History of payments made
  createdAt: string;
  settledAt?: string;
  sourceOrderId?: string;
  sourceOrderNumber?: string;
  sourceFacilityUsageId?: string;
  sourceFacilityId?: string;
  sourceFacilityName?: string;
}

export interface ProductCategory {
  id: string;
  branchId?: string;
  parentCategoryId?: string;
  name: string;
  color?: string; // Optional hex
  createdAt: string;
}

export interface ShoppingCategory {
  id: string;
  branchId?: string;
  name: string;
  color?: string; // Optional hex or tailwind class
  createdAt: string;
}

export interface ShoppingFolder {
  id: string;
  branchId?: string;
  name: string;
  notes?: string;
  color?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ShoppingListItem {
  id: string;
  branchId?: string;
  name: string;
  quantity: string; // e.g., "5", "5kg", "2 boxes"
  size?: string;
  color?: string;
  estimatedPrice?: number;
  estimatedCost?: number; // Alias for estimatedPrice
  checked: boolean;
  notes?: string;
  categoryId?: string; // category referencing ShoppingCategory
  folderId?: string; // folder referencing ShoppingFolder
  hidden?: boolean;
  hiddenAt?: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  branchId?: string;
  name: string;
  location?: string;
  contact: string;
  email?: string;
  profilePic?: string;
  notes?: string;
  createdAt: string;
}

export interface BusinessAgent {
  id: string;
  branchId?: string;
  agentName: string;
  shopName?: string;
  address?: string;
  contact: string;
  email?: string;
  profilePic?: string;
  notes?: string;
  createdAt: string;
}

export interface AgentLedgerRecord {
  id: string;
  branchId?: string;
  agentId: string;
  date: string; // YYYY-MM-DD
  itemsTaken: string; // Name or description of items taken
  quantity?: number;
  unitPrice?: number;
  totalAmount: number; // Total price / value of items taken
  cashPaid: number; // Cash paid by agent
  remainingBalance: number; // totalAmount - cashPaid
  notes?: string;
  createdAt: string;
}

export interface StaffGuestPermissions {
  registerGuests: boolean;
  checkInGuests: boolean;
  checkOutGuests: boolean;
  assignRooms: boolean;
  manageRequests: boolean;
  manageAmenities: boolean;
  viewGuestRecords: boolean;
}

export type GuestPermissionKey = keyof StaffGuestPermissions;

export type GuestVisitStatus = 'Expected' | 'Checked In' | 'Checked Out' | 'Cancelled' | 'No Show';

export type BedPreferenceType =
  | 'Single bed'
  | 'Double bed'
  | 'Twin beds'
  | 'Queen bed'
  | 'King bed'
  | 'Extra bed'
  | 'Baby cot';

export type GuestAmenityStatus = 'Requested' | 'Approved' | 'In Progress' | 'Completed' | 'Declined';

export type GuestRequestPriority = 'Normal' | 'High' | 'Urgent';
export type GuestRequestStatus = 'Pending' | 'In Progress' | 'Completed' | 'Cancelled';

export interface GuestVisit {
  id: string;
  guestId: string;
  guestNameSnapshot: string;
  guestPhoneSnapshot: string;
  reservationNumber: string;
  venueType: HospitalityVenueType;
  isGroupBooking: boolean;
  adultsCount: number;
  childrenCount: number;
  accompanyingCount: number;
  visitType: string;
  arrivalDate: string; // YYYY-MM-DD
  expectedDepartureDate?: string; // YYYY-MM-DD
  expectedCheckOutAt?: string; // Full ISO datetime when exact checkout time is specified
  actualCheckInAt?: string; // ISO string
  actualCheckOutAt?: string; // ISO string
  status: GuestVisitStatus;
  tablePreference?: string; // Restaurant & Bar seating / table note
  specialNotes?: string;
  outstandingCharges?: number;
  chargeNotes?: string;
  checkedInByWorkerId?: string;
  checkedInByName?: string;
  checkedOutByWorkerId?: string;
  checkedOutByName?: string;
  createdByWorkerId?: string;
  createdByName?: string;
  sourceOrderId?: string; // Linked BusinessOrder ID if synced from Orders & Rooms
  createdAt: string;
  updatedAt: string;
}

export interface GuestRoomAssignment {
  id: string;
  visitId: string;
  guestId: string;
  roomNumber: string;
  roomType?: string;
  assignedRoom?: string;
  roomsBooked: number;
  occupantsCount: number;
  bedPreference?: BedPreferenceType | string;
  bedPreferenceRequired: 'mandatory' | 'optional';
  checkInDate: string; // YYYY-MM-DD
  expectedCheckoutDate?: string; // YYYY-MM-DD
  status: 'Reserved' | 'Occupied' | 'Released' | 'Cancelled';
  assignedByWorkerId?: string;
  assignedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GuestAmenityCatalogItem {
  id: string;
  name: string;
  defaultPrice?: number;
  isCustom?: boolean;
  createdAt: string;
}

export interface GuestAmenityRequest {
  id: string;
  visitId: string;
  guestId: string;
  amenityName: string;
  quantity: number;
  unitPrice?: number;
  totalCharge?: number;
  requestedAt: string;
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  performedByWorkerId?: string;
  performedByName?: string;
  status: GuestAmenityStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GuestSpecialRequest {
  id: string;
  visitId: string;
  guestId: string;
  title: string;
  description?: string;
  category: string;
  priority: GuestRequestPriority;
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  performedByWorkerId?: string;
  performedByName?: string;
  requestedAt: string;
  status: GuestRequestStatus;
  completionNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessBranch {
  id: string;
  name: string;
  code?: string;
  email?: string;
  hasPassword?: boolean;
  location?: string;
  address?: string;
  phone?: string;
  isDefault?: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessDepartment {
  id: string;
  name: string;
  code: string;
  branchId?: string;
  defaultFallback?: boolean;
  workerIds?: string[];
  categoryMappings?: string[];
  productMappings?: string[];
  menuItemMappings?: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MenuCategoryKind =
  | 'food'
  | 'drink'
  | 'alcoholic_drink'
  | 'non_alcoholic_drink'
  | 'snack'
  | 'other';

export interface MenuCategory {
  id: string;
  name: string;
  parentCategoryId?: string;
  kind?: MenuCategoryKind;
  sortOrder: number;
  defaultDepartmentId?: string;
  defaultDepartmentName?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MenuItemVariant {
  id: string;
  name: string;
  price: number;
  isAvailable?: boolean;
  linkedProductId?: string;
  linkedProductName?: string;
  linkedUnitId?: string;
  linkedUnitName?: string;
  conversionToBase?: number;
  stockDeductionQty?: number;
  recipeIngredients?: MenuRecipeIngredient[];
}

export interface MenuRecipeIngredient {
  productId: string;
  productName: string;
  unitId?: string;
  unitName?: string;
  quantityInUnit: number;
  conversionToBase: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  description?: string;
  price: number;
  priceLabel?: string;
  variants?: MenuItemVariant[];
  photoUrl?: string;
  isAvailable: boolean;
  departmentId?: string;
  departmentName?: string;
  branchId?: string;
  linkedProductId?: string;
  linkedProductName?: string;
  linkedUnitId?: string;
  linkedUnitName?: string;
  conversionToBase?: number;
  recipeIngredients?: MenuRecipeIngredient[];
  qrMenuItemId?: string;
  createdAt: string;
  updatedAt: string;
}

export type RoomStayType = 'overnight' | 'short_stay' | 'hourly';

export type RoomOrderStatus =
  | 'Reserved'
  | 'Checked In'
  | 'Checked Out'
  | 'Cancelled'
  | 'No Show';

export interface BusinessRoom {
  id: string;
  roomNumber: string;
  name: string;
  roomType: string;
  branchId?: string;
  branchName?: string;
  description?: string;
  photos: string[];
  overnightPrice: number;
  shortStayPrice: number;
  shortStayDurationHours: number;
  hourlyPrice?: number;
  occupancy: string;
  bedType?: string;
  amenities: string[];
  isAvailable: boolean;
  qrRoomId?: string;
  linkedQrRoomId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoomBookingDetails {
  roomId: string;
  roomNumber: string;
  roomName?: string;
  roomType?: string;
  stayType: RoomStayType;
  checkInAt: string; // ISO datetime
  expectedCheckoutAt: string; // ISO datetime
  actualCheckInAt?: string; // ISO datetime
  actualCheckoutAt?: string; // ISO datetime
  guestsCount: number;
  pricingRuleApplied: string;
  officialRate: number;
  unitPriceUsed?: number;
  unitsCount: number; // nights, short-stay blocks, or hours
  totalStayPrice: number;
  additionalRequests?: string;
}

export interface StaffOrderPermissions {
  createOrders: boolean;
  viewOrders: boolean;
  viewOwnOrders?: boolean;
  viewAssignedOrders?: boolean;
  viewDepartmentOrders?: boolean;
  viewAllOrders?: boolean;
  acceptOrders: boolean;
  prepareItems?: boolean;
  updateOrderStatus: boolean;
  forwardOrders?: boolean;
  recordPayments?: boolean;
  completePayments: boolean;
  confirmPaymentVerification?: boolean;
  applyDiscounts?: boolean;
  overridePrices?: boolean;
  cancelOrders: boolean;
  refundOrders?: boolean;
  manageMenus?: boolean;
  manageRooms?: boolean;
  manageWorkers?: boolean;
  manageDepartments?: boolean;
  printTicketsAndReceipts: boolean;
  viewReports?: boolean;
  viewDepartments?: boolean;
  viewWorkers?: boolean;
  viewPerformance?: boolean;
  viewActivityLog?: boolean;
  deleteOrders?: boolean;
  deleteStock?: boolean;
  deleteStaff?: boolean;
  deleteGuests?: boolean;
  deleteSales?: boolean;
  deleteDebts?: boolean;
  viewFacilities?: boolean;
  manageFacilities?: boolean;
  recordFacilityUsage?: boolean;
  editFacilityPayments?: boolean;
  deleteFacilities?: boolean;
  // General Brivu record management permissions (all business types)
  manageStock?: boolean;
  createSales?: boolean;
  editSales?: boolean;
  createReceipts?: boolean;
  editReceipts?: boolean;
  deleteReceipts?: boolean;
  manageExpenses?: boolean;
  deleteExpenses?: boolean;
  manageDebts?: boolean;
  manageCustomers?: boolean;
  manageShoppingList?: boolean;
  deleteShoppingList?: boolean;
  manageSectorRecords?: boolean;
  deleteSectorRecords?: boolean;
}

export type OrderPermissionKey = keyof StaffOrderPermissions;

export type WorkerPageKey =
  | 'orders'
  | 'services'
  | 'sales'
  | 'stock'
  | 'qrHosting'
  | 'receipts'
  | 'customers'
  | 'expense'
  | 'debts'
  | 'report'
  | 'shoppingList'
  | 'workers'
  | 'sectorWorkspace';

export type WorkerAllowedPages = Record<WorkerPageKey, boolean>;

export interface StaffQrPermissions {
  viewQrSection: boolean;
  uploadQrPhotosAndItems: boolean;
  editQrPhotosAndItems: boolean;
  deleteQrPhotosAndItems: boolean;
}

export type QrPermissionKey = keyof StaffQrPermissions;

export type OrderType =
  | 'dine_in'
  | 'takeaway'
  | 'delivery'
  | 'room_service'
  | 'bar_counter'
  | 'room_booking';

export type OrderKind = 'menu' | 'room';

export type OrderSource = 'staff' | 'customer_qr';

export type OrderStatus =
  | 'Pending'
  | 'New'
  | 'Assigned'
  | 'Accepted'
  | 'Preparing'
  | 'Ready'
  | 'Served'
  | 'Awaiting Payment Confirmation'
  | 'Completed'
  | 'Cancelled'
  | RoomOrderStatus;

export type OrderPaymentStatus = 'unpaid' | 'partial' | 'paid' | 'refunded';

export type OrderAssignmentMode = 'individual' | 'department_broadcast' | 'admin';

export interface OrderItem {
  id: string;
  orderId?: string;
  productId?: string; // Linked InventoryProduct.id
  menuItemId?: string; // Linked MenuItem.id or QRMenuItem.id
  categoryId?: string;
  categoryName?: string;
  departmentId?: string;
  departmentName?: string;
  itemName: string;
  quantity: number;
  unitId?: string;
  unitName?: string;
  conversionToBase?: number;
  unitPrice: number;
  officialUnitPrice?: number;
  costPerBase?: number;
  variant?: string;
  specialInstructions?: string;
  subtotal: number;
  isCustom?: boolean;
  isRoomCharge?: boolean;
  stockDeducted?: boolean;
  baseUnitsDeducted?: number;
  recipeIngredients?: MenuRecipeIngredient[];
  photoUrl?: string;
  priceTier?: SalePriceTier;
  priceOverride?: PriceOverrideInfo;
}

export interface OrderDepartmentTask {
  id: string;
  orderId: string;
  orderNumber: string;
  departmentId: string;
  departmentName: string;
  branchId?: string;
  itemIds: string[];
  itemsSnapshot: OrderItem[];
  status: 'Pending' | 'Claimed' | 'Preparing' | 'Ready' | 'Served' | 'Cancelled';
  claimedByWorkerId?: string;
  claimedByWorkerName?: string;
  claimedAt?: string;
  preparingAt?: string;
  readyAt?: string;
  servedAt?: string;
  unresolvedRouting?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderForwardingEntry {
  id: string;
  at: string;
  forwardedById?: string;
  forwardedByName?: string;
  fromAttendantId?: string;
  fromAttendantName?: string;
  toAttendantId?: string;
  toAttendantName?: string;
  fromDepartmentId?: string;
  fromDepartmentName?: string;
  toDepartmentId?: string;
  toDepartmentName?: string;
  reason?: string;
}

export interface OrderPaymentEntry {
  id: string;
  amount: number;
  method: string;
  reference?: string;
  receivedById?: string;
  receivedByName?: string;
  verifiedById?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  notes?: string;
  paidAt: string;
}

export interface OrderRefundEntry {
  id: string;
  amount: number;
  method?: string;
  reason: string;
  refundedById?: string;
  refundedByName?: string;
  at: string;
}

export interface OrderActivityEntry {
  id: string;
  at: string;
  action: string;
  summary: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  previousStatus?: OrderStatus | string;
  newStatus?: OrderStatus | string;
  branchId?: string;
  idempotencyKey?: string;
  details?: Record<string, any>;
}

export interface OrderNotificationItem {
  id: string;
  orderId: string;
  orderNumber: string;
  eventType:
    | 'order_created'
    | 'order_assigned'
    | 'order_claimed'
    | 'order_accepted'
    | 'order_forwarded'
    | 'order_preparing'
    | 'order_ready'
    | 'order_served'
    | 'payment_recorded'
    | 'awaiting_payment_verification'
    | 'order_completed'
    | 'order_cancelled'
    | 'order_refunded'
    | 'room_checked_in'
    | 'room_checked_out'
    | 'unresolved_routing'
    | 'order_edited';
  orderStatus?: OrderStatus | string;
  previousStatus?: OrderStatus | string;
  title: string;
  message: string;
  recipientId?: string;
  recipientName?: string;
  recipientRole?: string;
  targetWorkerIds?: string[];
  targetDepartmentIds?: string[];
  targetOwner?: boolean;
  branchId?: string;
  branchName?: string;
  businessName?: string;
  isRead?: boolean;
  readAt?: string;
  readByActorIds?: string[];
  lastActionById?: string;
  lastActionByName?: string;
  lastEventKey?: string;
  notificationTag?: string;
  orderSource?: OrderSource;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  at: string; // ISO timestamp
  staffId?: string;
  staffName?: string;
  note?: string;
}

export interface OrderAppliedStockDeduction {
  productId: string;
  productName: string;
  unitId?: string;
  unitName?: string;
  unitQuantity: number;
  conversionToBase: number;
  baseUnitsDeducted: number;
  batchAllocations?: BatchAllocation[];
}

export interface BusinessOrder {
  id: string;
  orderNumber: string;
  clientRequestId?: string;
  orderKind?: OrderKind;
  orderSource?: OrderSource;
  qrPageId?: string;
  qrLabel?: string;
  customerTrackingToken?: string;
  venueType: HospitalityVenueType;
  orderType: OrderType;
  status: OrderStatus;
  roomStatus?: RoomOrderStatus;
  branchId?: string;
  branchName?: string;
  assignmentMode?: OrderAssignmentMode;
  assignedAttendantId?: string;
  assignedAttendantName?: string;
  claimedByWorkerId?: string;
  claimedByWorkerName?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  tableNumber?: string;
  roomNumber?: string;
  deliveryAddress?: string;
  staffId?: string; // Creator ID
  staffName?: string; // Creator Name
  createdByWorkerId?: string;
  createdByWorkerName?: string;
  items: OrderItem[];
  departmentTasks?: OrderDepartmentTask[];
  forwardingHistory?: OrderForwardingEntry[];
  paymentEntries?: OrderPaymentEntry[];
  refundEntries?: OrderRefundEntry[];
  activityHistory?: OrderActivityEntry[];
  roomBooking?: RoomBookingDetails;
  subtotal: number;
  discountAmount: number;
  discountApprovedBy?: string;
  discountReason?: string;
  additionalCharges: number;
  deliveryFee: number;
  totalAmount: number;
  amountPaid: number;
  refundedAmount?: number;
  balanceDue: number;
  paymentMethod?: string;
  paymentStatus: OrderPaymentStatus;
  awaitingPaymentVerificationById?: string;
  awaitingPaymentVerificationByName?: string;
  awaitingPaymentVerificationAt?: string;
  paymentVerifiedById?: string;
  paymentVerifiedByName?: string;
  paymentVerifiedAt?: string;
  unresolvedRouting?: boolean;
  notes?: string;
  cancellationReason?: string;
  stockDeducted: boolean;
  appliedStockDeductions?: OrderAppliedStockDeduction[];
  salesRecorded: boolean;
  salesTransactionIds?: string[];
  receiptId?: string;
  debtId?: string;
  statusHistory: OrderStatusHistoryEntry[];
  acceptedAt?: string;
  preparingAt?: string;
  readyAt?: string;
  servedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  syncState?: 'synced' | 'pending_offline' | 'failed';
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface OfflineOrderMutation {
  id: string;
  clientRequestId: string;
  type: 'create_order' | 'status' | 'payment' | 'forward';
  orderId: string;
  payload: any;
  createdAt: string;
}

export interface BusinessWorker {
  id: string;
  name: string;
  phone: string;
  email?: string;
  nin?: string; // National ID / NIN Number
  homeAddress?: string;
  profilePic?: string;
  startDate?: string; // YYYY-MM-DD
  salary: number;
  salaryPeriod?: 'monthly' | 'weekly' | 'daily';
  workDays?: string; // e.g. "Mon - Sat"
  workHours?: string; // e.g. "8:00 AM - 5:00 PM"
  role?: string; // e.g. "Waiter", "Cashier", "Receptionist", "Chef", "Bartender", "Manager"
  notes?: string;
  isActive?: boolean;
  branchId?: string;
  branchName?: string;
  departmentIds?: string[];
  defaultAttendantId?: string;
  defaultAttendantName?: string;
  isAttendant?: boolean;
  passwordConfigured?: boolean;
  hasPinConfigured?: boolean;
  inviteStatus?: 'pending' | 'active' | 'deactivated';
  lastLoginAt?: string;
  guestPermissions?: StaffGuestPermissions;
  orderPermissions?: StaffOrderPermissions;
  allowedPages?: WorkerAllowedPages;
  qrPermissions?: StaffQrPermissions;
  createdAt: string;
  updatedAt?: string;
}

export type StaffAttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'leave' | 'left_early';

export interface StaffAttendanceRecord {
  id: string;
  workerId: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD (optional end date for multi-day leave ranges)
  status: StaffAttendanceStatus;
  checkInTime?: string; // e.g. "08:15 AM"
  checkOutTime?: string; // e.g. "05:00 PM"
  notes?: string;
  createdAt: string;
}

export type StaffLossStatus = 'pending' | 'deducted' | 'waived' | 'repaid' | 'none';

export interface StaffLossRecord {
  id: string;
  workerId: string;
  date: string; // YYYY-MM-DD
  title: string; // Item / description of loss or damage or cash shortage
  amount: number;
  status: StaffLossStatus;
  notes?: string;
  createdAt: string;
}

export interface StaffSaleRecord {
  id: string;
  workerId: string;
  date: string; // YYYY-MM-DD
  itemSold: string; // Product / service description
  item?: string; // Alias for itemSold
  amount: number;
  commission?: number; // Optional commission/bonus earned
  customerName?: string;
  notes?: string;
  sourceSaleId?: string;
  sourceReceiptId?: string;
  createdAt: string;
}

export type StaffIncidentType = 'mistake' | 'warning' | 'appreciation' | 'note' | 'none';
export type StaffIncidentSeverity = 'minor' | 'moderate' | 'critical' | 'praise';

export interface StaffIncidentRecord {
  id: string;
  workerId: string;
  date: string; // YYYY-MM-DD
  type: StaffIncidentType;
  title: string;
  severity?: StaffIncidentSeverity;
  actionTaken?: string;
  notes?: string;
  createdAt: string;
}

export interface StaffDutyRecord {
  id: string;
  workerId: string;
  className: string; // e.g. 'Primary 6' or 'All School'
  subjectOrDuty: string; // e.g. 'Mathematics', 'Morning Assembly Duty'
  schedule?: string; // e.g. 'Mon - Fri · 8:00 AM'
  status: 'Active' | 'Covering' | 'Completed';
  notes?: string;
  date?: string; // YYYY-MM-DD
  createdAt: string;
}

export interface StaffSalaryPaymentRecord {
  id: string;
  workerId: string;
  date: string; // YYYY-MM-DD
  amount: number;
  type: 'salary' | 'advance' | 'allowance';
  notes?: string;
  createdAt: string;
}

export type SchoolTermId = string;
export type SchoolTermFilterId = 'all' | SchoolTermId;
export type SchoolTermStatus = 'planned' | 'active' | 'closed';

export interface SchoolTermConfig {
  id: SchoolTermId;
  name: string;
  academicYear?: string;
  startDate: string; // YYYY-MM-DD or ''
  endDate: string; // YYYY-MM-DD or ''
  status?: SchoolTermStatus;
  startedAt?: string;
  closedAt?: string;
  notes?: string;
  createdAt?: string;
}

export interface SchoolTermArchiveReportCard {
  studentId: string;
  studentName: string;
  admissionNo?: string;
  className: string;
  subjectsCount: number;
  totalScore: number;
  averageScore: number;
  grade?: string;
  remark?: string;
  position?: number;
  subjectBreakdown: Array<{
    subject: string;
    score: number;
    grade: string;
    examType: string;
  }>;
}

export interface SchoolTermArchiveFeeItem {
  id: string;
  source: 'tuition' | 'debt_ledger' | 'transport' | 'uniform' | 'sports' | 'trip';
  studentName: string;
  className?: string;
  phone?: string;
  label: string;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  status: string;
  date?: string;
  dueDate?: string;
}

export interface SchoolTermArchive {
  id: string;
  termId: string;
  termName: string;
  academicYear?: string;
  startDate: string;
  endDate: string;
  closedAt: string;
  closedBy?: string;
  notes?: string;
  summary: {
    totalStudents: number;
    activeStaff: number;
    totalClasses: number;
    staffAttendanceCount: number;
    teacherLessonsAttended: number;
    teacherLessonsMissed: number;
    examEntriesCount: number;
    reportCardsCount: number;
    totalFeesBilled: number;
    totalFeesCollected: number;
    totalFeesOutstanding: number;
    totalPaymentsCount: number;
    totalPaymentsAmount: number;
    totalReceiptsCount: number;
    totalReceiptsAmount: number;
    totalExpensesCount: number;
    totalExpensesAmount: number;
    totalActivitiesCount: number;
  };
  studentsSnapshot: Array<{
    id: string;
    name: string;
    className: string;
    admissionNo?: string;
    category?: string;
    parentName?: string;
    parentPhone?: string;
    tuitionAmount: number;
    tuitionPaid: number;
    feeStatus?: string;
    enrollmentStatus?: string;
  }>;
  staffSnapshot: Array<{
    id: string;
    name: string;
    role: string;
    phone?: string;
    salary?: number;
    isActive: boolean;
  }>;
  attendance: {
    staffAttendance: StaffAttendanceRecord[];
    teacherLessonLogs: SchoolTeacherLessonLog[];
    boardingLogs: SectorRecord[];
  };
  exams: {
    markEntries: SectorRecord[];
    reportCards: SchoolTermArchiveReportCard[];
  };
  fees: {
    items: SchoolTermArchiveFeeItem[];
    debts: InventoryDebt[];
  };
  payments: {
    moneyTransactions: MoneyTransaction[];
    receipts: Receipt[];
    sales: InventorySale[];
    expenses: InventoryExpense[];
    salaryPayments: StaffSalaryPaymentRecord[];
  };
  activities: {
    activityLogs: ActivityLogEntry[];
    libraryLoans: SectorRecord[];
    mealsServed: SectorRecord[];
    boardingAllocations: SectorRecord[];
    transportAssignments: SectorRecord[];
    uniformSales: SectorRecord[];
    healthVisits: SectorRecord[];
    healthEmergencies: SectorRecord[];
    healthReferrals: SectorRecord[];
    sportsActivities?: SectorRecord[];
    trips?: SectorRecord[];
  };
}

export type InventoryTab = 'add' | 'sales' | 'orders' | 'myBusiness' | 'services' | 'stock' | 'expense' | 'debts' | 'shoppingList' | 'report' | 'customers' | 'agents' | 'workers' | 'classes';

export type FacilityPricingMethod = 'per_person' | 'per_session' | 'per_hour';

export type FacilityPaymentStatus = 'paid' | 'unpaid' | 'partial';

export type FacilityPresetKey =
  | 'swimming_pool'
  | 'sauna'
  | 'steam_bath'
  | 'gym'
  | 'spa_massage'
  | 'conference_facilities'
  | 'custom';

export interface FacilityAdditionalFee {
  id: string;
  name: string;
  price: number;
}

export interface FacilitySelectedAdditionalFee {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface HotelFacility {
  id: string;
  name: string;
  presetKey?: FacilityPresetKey;
  description?: string;
  price: number;
  pricingMethod: FacilityPricingMethod;
  additionalFees?: FacilityAdditionalFee[];
  isAvailable: boolean;
  photos?: string[];
  photoUrl?: string;
  assignedWorkerIds: string[];
  assignedWorkerNames?: string[];
  branchId?: string;
  branchName?: string;
  createdByWorkerId?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FacilityActivityEntry {
  id: string;
  at: string;
  action:
    | 'usage_recorded'
    | 'usage_updated'
    | 'payment_recorded'
    | 'payment_verified'
    | 'debt_created'
    | 'debt_settled'
    | 'payment_reverted'
    | 'usage_deleted';
  summary: string;
  actorId: string;
  actorName: string;
  actorRole?: string;
  previousStatus?: FacilityPaymentStatus;
  newStatus?: FacilityPaymentStatus;
  amountDelta?: number;
}

export interface FacilityUsageRecord {
  id: string;
  facilityId: string;
  facilityName: string;
  pricingMethod: FacilityPricingMethod;
  unitPrice: number;
  unitsCount: number; // number of persons, sessions, or hours
  selectedAdditionalFees?: FacilitySelectedAdditionalFee[];
  additionalFeesTotal?: number;
  totalAmount: number;
  amountPaid: number;
  paymentStatus: FacilityPaymentStatus;
  paymentMethod?: string;
  customerType: 'resident' | 'external';
  customerId?: string;
  guestVisitId?: string;
  customerName: string;
  customerPhone?: string;
  roomNumber?: string;
  usageDate: string; // YYYY-MM-DD
  usageTime: string; // HH:mm
  usedAt: string; // ISO datetime
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  registeredByWorkerId: string;
  registeredByName: string;
  paymentProcessedByWorkerId?: string;
  paymentProcessedByName?: string;
  paidAt?: string;
  notes?: string;
  salesRecorded?: boolean;
  salesTransactionId?: string;
  debtId?: string;
  branchId?: string;
  branchName?: string;
  activityHistory?: FacilityActivityEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AppBackupData {
  version: number;
  exportedAt: string;
  brivuUserId?: string;
  profile: BusinessProfile;
  settings: AppSettings;
  receipts: Receipt[];
  deletedReceiptIds?: string[];
  inventoryProducts?: InventoryProduct[];
  deletedProductIds?: string[];
  inventorySales?: InventorySale[];
  inventoryExpenses?: InventoryExpense[];
  inventoryDebts?: InventoryDebt[];
  suppliers?: Supplier[];
  supplierPayments?: SupplierPayment[];
  stockPurchases?: StockPurchase[];
  purchaseFolders?: PurchaseFolder[];
  stockMovements?: StockMovement[];
  shoppingListItems?: ShoppingListItem[];
  shoppingCategories?: ShoppingCategory[];
  shoppingFolders?: ShoppingFolder[];
  productCategories?: ProductCategory[];
  customers?: Customer[];
  customerPayments?: CustomerPaymentRecord[];
  agents?: BusinessAgent[];
  agentLedger?: AgentLedgerRecord[];
  workers?: BusinessWorker[];
  staffAttendance?: StaffAttendanceRecord[];
  staffLosses?: StaffLossRecord[];
  staffSales?: StaffSaleRecord[];
  staffIncidents?: StaffIncidentRecord[];
  staffDuties?: StaffDutyRecord[];
  staffSalaryPayments?: StaffSalaryPaymentRecord[];
  schoolTerms?: SchoolTermConfig[];
  schoolTermArchives?: SchoolTermArchive[];
  qrHostedPages?: QRCodeHostedPage[];
  websitesQrItems?: WebsiteAppQrItem[];
  deletedWebsiteIds?: string[];
  socialsQrItems?: SocialQrItem[];
  eventsQrItems?: EventQrItem[];
  deletedEventIds?: string[];
  roomsQrItems?: RoomQrItem[];
  deletedRoomIds?: string[];
  sectorRecords?: SectorRecord[];
  deletedSectorRecordIds?: string[];
  guestVisits?: GuestVisit[];
  guestRoomAssignments?: GuestRoomAssignment[];
  guestAmenities?: GuestAmenityRequest[];
  guestAmenityCatalog?: GuestAmenityCatalogItem[];
  guestRequests?: GuestSpecialRequest[];
  orders?: BusinessOrder[];
  deletedOrderIds?: string[];
  branches?: BusinessBranch[];
  departments?: BusinessDepartment[];
  menuCategories?: MenuCategory[];
  deletedMenuCategoryIds?: string[];
  menuItems?: MenuItem[];
  deletedMenuItemIds?: string[];
  businessRooms?: BusinessRoom[];
  orderNotifications?: OrderNotificationItem[];
  hotelFacilities?: HotelFacility[];
  deletedFacilityIds?: string[];
  facilityUsages?: FacilityUsageRecord[];
  deletedFacilityUsageIds?: string[];
  priceOverrides?: PriceOverrideRecord[];
  businessStores?: BusinessStore[];
  stockTransfers?: StockTransferRecord[];
  returnedItems?: ReturnedItemRecord[];
  cashRegisterSessions?: CashRegisterSession[];
  posDrafts?: PosDraftOrder[];
  salesLeads?: SalesLead[];
  moneyTransactions?: MoneyTransaction[];
  financialYears?: FinancialYearConfig[];
  adminRoles?: AdminRole[];
  adminMembers?: BusinessAdminMember[];
  activityLogs?: ActivityLogEntry[];
  vatSettings?: VatSettings;
  efrisConfig?: EfrisAccountConfig;
  efrisMappings?: EfrisProductMapping[];
  efrisInvoices?: EfrisInvoiceRecord[];
  efrisDictionaries?: EfrisDictionaryData | null;
  efrisLogs?: EfrisFiscalLog[];
  socialConnections?: SocialAccountConnection[];
  socialPosts?: SocialScheduledPost[];
}

export type SocialPlatform =
  | 'whatsapp'
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'x_twitter'
  | 'youtube'
  | 'linkedin'
  | 'snapchat'
  | 'telegram'
  | 'pinterest'
  | 'google_maps'
  | 'threads'
  | 'discord'
  | 'twitch'
  | 'reddit'
  | 'wechat'
  | 'spotify'
  | 'yelp'
  | 'patreon'
  | 'github'
  | 'custom';

export interface WebsiteAppQrItem {
  id: string;
  title: string;
  url: string;
  type: 'website' | 'android_app' | 'ios_app' | 'web_app' | 'custom' | 'phone_link';
  phone?: string;
  phoneAction?: 'whatsapp' | 'tel';
  description?: string;
  ctaText: string;
  darkColor: string;
  lightColor: string;
  eyeColor?: string;
  boxBgColor?: string;
  boxBorderColor?: string;
  createdAt: string;
}

export interface SocialQrItem {
  id: string;
  platform: SocialPlatform;
  customPlatformName?: string;
  title: string;
  usernameOrPhone: string;
  fullUrl: string;
  prefilledMessage?: string;
  ctaText: string;
  darkColor: string;
  lightColor: string;
  eyeColor?: string;
  boxBgColor?: string;
  boxBorderColor?: string;
  createdAt: string;
}

export interface EventQrItem {
  id: string;
  title: string;
  eventDate?: string;
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  location: string;
  rsvpUrl: string;
  websiteUrl?: string;
  contactPhone?: string;
  contactEmail?: string;
  guestOfHonor?: string;
  speakers?: string[];
  description?: string;
  ctaText: string;
  photos?: string[];
  darkColor: string;
  lightColor: string;
  eyeColor?: string;
  boxBgColor?: string;
  boxBorderColor?: string;
  createdAt: string;
}

export interface RoomQrItem {
  id: string;
  name: string;
  pricePerNight: number;
  currency?: string;
  occupancy: string;
  bedType?: string;
  amenities: string[];
  description?: string;
  photos: string[];
  isAvailable: boolean;
  whatsappPhone?: string;
  ctaText?: string;
  darkColor: string;
  lightColor: string;
  eyeColor?: string;
  boxBgColor?: string;
  boxBorderColor?: string;
  createdAt: string;
}

export interface QRMenuItem {
  id: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  size?: string;
  promoPrice?: number;
  hasPromo?: boolean;
  promoDescription?: string;
  promoStartDate?: string;
  promoEndDate?: string;
  photoUrl?: string;
  isAvailable?: boolean;
  isSpecial?: boolean;
  tags?: string[];
  url?: string;
  websiteUrl?: string;
  guestOfHonor?: string;
  speakers?: string[];
  ctaText?: string;
  itemType?: string;
  phone?: string;
  phoneAction?: 'whatsapp' | 'tel';
  itemId?: string;
  color?: string;
  sizes?: string[];
  unit?: string;
  stockQuantity?: number;
  allowNegativeStock?: boolean;
  offerPercent?: number;
  variants?: PublicStockProductVariant[];
}

export interface QRBusinessPhoto {
  id: string;
  url: string;
  title?: string;
  description?: string;
  caption?: string; // Alias for description / title
  category?: string;
  badge?: string;
  version?: number;
  pageCount?: number;
  pageUrls?: string[];
}

export interface QRBusinessSocialLink {
  id: string;
  name: string;
  url: string;
}

export interface PublicStockProductVariant {
  id: string;
  name: string;
  itemId?: string;
  color?: string;
  description?: string;
  quantity: number;
  unit?: string;
  sellingPrice: number;
  offerPercent?: number;
  image?: string;
  allowNegativeStock?: boolean;
}

export interface PublicStockProduct {
  id: string;
  itemId?: string;
  name: string;
  category: string;
  categoryId?: string;
  categoryPath?: string[];
  description?: string;
  image?: string;
  sizes?: string[];
  color?: string;
  quantity: number;
  unit?: string;
  sellingPrice: number;
  offerPercent?: number;
  showOnLivePage?: boolean;
  isSchoolBook?: boolean;
  schoolBookId?: string;
  allowNegativeStock?: boolean;
  variants?: PublicStockProductVariant[];
}

export type QRCustomPagePlacement =
  | 'top_nav'
  | 'homepage_top'
  | 'homepage_after_products'
  | 'homepage_bottom'
  | 'footer';

export interface QRCustomPage {
  id: string;
  slug: string;
  title: string;
  shortDescription?: string;
  content: string;
  imageUrl?: string;
  placements: QRCustomPagePlacement[];
  isPublished?: boolean;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type QRStaffPlacement = 'after_hero' | 'after_products' | 'above_about';

export interface QRStaffMember {
  id: string;
  name: string;
  role: string;
  photoUrl?: string;
  bio?: string;
  phone?: string;
  sortOrder?: number;
  createdAt?: string;
}

export interface QRCodeHostedPage {
  id: string;
  title: string;
  businessName?: string;
  tagline?: string;
  description?: string;
  pageType: 'menu' | 'business_showcase' | 'hotel_resort' | 'catalog' | 'event' | 'events_hub' | 'room' | 'rooms_hub' | 'website' | 'websites_hub' | 'social' | 'socials_hub' | 'customer_orders' | 'stock_catalog' | string;
  logo?: string;
  coverImage?: string;
  accentColor?: string;
  theme?: 'emerald' | 'indigo' | 'amber' | 'rose' | 'slate' | 'luxury-gold';
  phone?: string;
  whatsapp?: string;
  email?: string;
  userEmail?: string;
  address?: string;
  googleMapsUrl?: string;
  wifiName?: string;
  wifiPassword?: string;
  wifiSecurity?: 'WPA' | 'WEP' | 'nopass';
  openingHours?: string;
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    tiktok?: string;
    website?: string;
  };
  customSocialLinks?: QRBusinessSocialLink[];
  photos: QRBusinessPhoto[];
  menuImages?: QRBusinessPhoto[];
  menuCategories: string[];
  menuItems: QRMenuItem[];
  websitesQrItems?: WebsiteAppQrItem[];
  socialsQrItems?: SocialQrItem[];
  eventsQrItems?: EventQrItem[];
  roomsQrItems?: RoomQrItem[];
  stockItems?: PublicStockProduct[];
  businessType?: BusinessTypeId | string;
  hospitalityServices?: PublicCustomerService[];
  customPages?: QRCustomPage[];
  staffMembers?: QRStaffMember[];
  staffSectionTitle?: string;
  staffSectionDescription?: string;
  staffSectionPlacement?: QRStaffPlacement;
  currency: string;
  language?: string;
  announcement?: string;
  allowWhatsAppOrdering?: boolean;
  allowCustomerOrdering?: boolean;
  // QR Code and Box Color Customization
  qrDarkColor?: string;
  qrLightColor?: string;
  qrEyeColor?: string; // Color for the 3 corner square boxes (top-left, top-right, bottom-left)
  qrBoxBgColor?: string;
  qrBoxBorderColor?: string;
  qrExpired?: boolean;
  graceExpired?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicCustomerMenuItem {
  id: string;
  source: 'menu_item' | 'qr_item';
  menuItemId?: string;
  categoryId?: string;
  categoryName: string;
  categoryPath?: string[];
  name: string;
  description?: string;
  price: number;
  priceLabel?: string;
  promoPrice?: number;
  hasPromo?: boolean;
  promoDescription?: string;
  variants?: MenuItemVariant[];
  photoUrl?: string;
  departmentName?: string;
  isAvailable: boolean;
  linkedProductId?: string;
}

export interface PublicCustomerRoom {
  id: string;
  source: 'business_room' | 'qr_room';
  roomNumber: string;
  name: string;
  roomType: string;
  description?: string;
  photos: string[];
  overnightPrice: number;
  shortStayPrice: number;
  shortStayDurationHours: number;
  hourlyPrice?: number;
  occupancy: string;
  bedType?: string;
  amenities: string[];
  isAvailable: boolean;
  isCurrentlyOccupied?: boolean;
  liveAvailabilityLabel?: string;
}

export interface PublicCustomerService {
  id: string;
  name: string;
  presetKey?: string;
  pricingMethod: FacilityPricingMethod;
  price: number;
  additionalFees?: FacilityAdditionalFee[];
  description?: string;
  photos?: string[];
  photoUrl?: string;
  isAvailable: boolean;
}

export interface PublicCustomerOrderStatusView {
  orderId: string;
  orderNumber: string;
  trackingToken: string;
  orderKind: OrderKind;
  orderType: OrderType;
  orderSource: 'customer_qr';
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  currency?: string;
  tableNumber?: string;
  roomNumber?: string;
  deliveryAddress?: string;
  customerName?: string;
  notes?: string;
  items: Array<{
    id: string;
    itemName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    variant?: string;
    unitName?: string;
    isRoomCharge?: boolean;
    departmentName?: string;
    specialInstructions?: string;
    photoUrl?: string;
  }>;
  roomBooking?: {
    roomNumber: string;
    roomName?: string;
    stayType: RoomStayType;
    checkInAt: string;
    expectedCheckoutAt: string;
    unitsCount: number;
    totalStayPrice: number;
    pricingRuleApplied: string;
  };
  departmentStages?: Array<{
    departmentName: string;
    status: string;
  }>;
  statusHistory: Array<{
    status: OrderStatus;
    at: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export type ActiveScreen =
  | 'home'
  | 'onboarding-business-type'
  | 'onboarding-preferences'
  | 'receipts-invoices'
  | 'create-receipt'
  | 'create-invoice'
  | 'create-quotation'
  | 'receipts'
  | 'invoices'
  | 'quotations'
  | 'inventory'
  | 'preview-receipt'
  | 'profile'
  | 'templates'
  | 'settings'
  | 'qr-hosting'
  | 'hotel-menu'
  | 'sector-workspace'
  | 'qr-customer-view'
  | 'upgrade'
  | 'app-lock-setup'
  | 'cloud-backup'
  | 'google-drive-sync'
  | 'more-features'
  | 'integrations'
  | 'bulk-sms';

export type QrCategoryId =
  | 'business'
  | 'stock'
  | 'websites'
  | 'socials'
  | 'events'
  | 'rooms'
  | 'menu'
  | 'customer-orders'
  | 'wifi'
  | 'contacts'
  | 'location';

export type IntegrationsSectionKey = 'hub' | 'tax' | 'google' | 'social';

export interface DefaultStartPageConfig {
  screen: ActiveScreen;
  docTab?: 'create' | 'list';
  inventoryTab?: InventoryTab;
  inventoryCategory?: 'products' | 'money' | 'people' | null;
  qrCategory?: QrCategoryId | null;
  isPosMode?: boolean;
  moreFeatureKey?: MoreFeatureKey | null;
  integrationsTab?: IntegrationsSectionKey;
  label: string;
}

export type SubscriptionTierId = 'basic' | 'growth' | 'enterprise';

export type SubscriptionPlanId = '1-month' | '6-months' | '1-year';

export interface UserSubscription {
  tierId?: SubscriptionTierId;
  planId: SubscriptionPlanId;
  planName: string;
  status: 'active' | 'expired' | 'canceled';
  price: number;
  formattedPrice: string;
  startDate: string;
  expiresAt: string;
  paymentMethod?: string;
  productId?: string;
  orderId?: string;
  purchaseToken?: string;
  isGooglePlay?: boolean;
  autoRenewing?: boolean;
  acknowledged?: boolean;
}

export interface AppLockConfig {
  isEnabled: boolean;
  pin: string; // Digits password (e.g., 4 or 6 digits)
  secretWord: string; // Secret word or number used for password reset/recovery
  hint?: string; // Optional reminder hint
  autoLockOnExit?: boolean; // Automatically lock on fresh tab/app start
  lastLockedAt?: string;
  updatedAt?: string;
}

export interface CloudflareConfig {
  workerUrl: string; // e.g. https://brivu-worker.subdomain.workers.dev
  apiKey?: string; // Optional secret key / token
  autoSaveFiles: boolean; // Auto-save generated receipts/invoices/reports to R2
  autoSyncData: boolean; // Auto-sync receipts & database info to D1 SQL database
  lastSyncAt?: string;
  lastStatus?: 'connected' | 'error' | 'untested';
  lastErrorMessage?: string;
  filesFolder?: string;

  // Optional Direct R2 / S3 API Configuration
  accessKeyId?: string;
  secretAccessKey?: string;
  s3EndpointUrl?: string; // e.g. https://<account_id>.r2.cloudflarestorage.com
  bucketName?: string; // e.g. brivu-files
  publicDomainUrl?: string; // e.g. https://pub-xxx.r2.dev or custom domain
}

export interface CloudflareFileRecord {
  key: string;
  filename: string;
  size: number;
  mimeType?: string;
  uploadedAt: string;
  url: string;
  folder?: string;
}

export interface CloudflareSyncResponse {
  success: boolean;
  message?: string;
  error?: string;
  timestamp?: string;
  receiptsSaved?: number;
  data?: any;
}

export interface BrivuUser {
  id: string;
  googleSub?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  profilePictureUrl?: string;
  emailVerified?: boolean;
  hasPassword?: boolean;
  hasGoogleLinked?: boolean;
  provider?: 'google' | 'email' | string;
  subscriptionStatus?: string;
  subscriptionTier?: string;
  subscriptionExpiresAt?: string;
  trialPhase?: string;
  trialInfo?: {
    isSubscribed?: boolean;
    [key: string]: any;
  };
  createdAt?: string;
  updatedAt?: string;
  syncedToCloudflare?: boolean;
  cloudflareStoredAt?: string;
  isWorkerSession?: boolean;
  isAssignedAdmin?: boolean;
  isBranchAccount?: boolean;
  adminMember?: BusinessAdminMember;
  adminRole?: AdminRole;
  adminPermissions?: AdminCrudPermissions;
  availableAdminWorkspaces?: Array<{
    businessEmail: string;
    businessName?: string;
    adminName?: string;
    adminRoleName?: string;
    permissions?: AdminCrudPermissions;
  }>;
  workerId?: string;
  businessOwnerEmail?: string;
  workerRole?: string;
  branchId?: string;
  branchName?: string;
  departmentIds?: string[];
  defaultAttendantId?: string;
  defaultAttendantName?: string;
  workerPermissions?: StaffOrderPermissions;
  guestPermissions?: StaffGuestPermissions;
  allowedPages?: WorkerAllowedPages;
  qrPermissions?: StaffQrPermissions;
  isActive?: boolean;
}

export interface BrivuAuthSession {
  sessionToken: string;
  expiresAt: number;
  userEmail: string;
  sessionId?: string;
  isWorkerSession?: boolean;
  isAssignedAdmin?: boolean;
  adminMemberId?: string;
  workerId?: string;
  businessOwnerEmail?: string;
}

export interface BrivuActiveSessionInfo {
  id: string;
  deviceLabel: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  isCurrent: boolean;
}

export interface BrivuAuthConfig {
  configured: boolean;
  googleWebClientId?: string;
  androidClientId?: string;
  authProvider?: string;
  workerUrl?: string;
  message?: string;
}

export interface BrivuAuthState {
  user: BrivuUser | null;
  session: BrivuAuthSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  lastSyncedAt?: string;
  authProvider?: string;
}

export type MoreFeatureKey =
  | 'purchases'
  | 'stock_levels'
  | 'branches'
  | 'batches'
  | 'suppliers'
  | 'register_cash'
  | 'sales_leads'
  | 'stock_transfers'
  | 'stock_adjustment'
  | 'returned_items'
  | 'stores'
  | 'cash_flow'
  | 'money_transactions'
  | 'configurations'
  | 'management'
  | 'financial_year'
  | 'activity_logs'
  | 'school_library'
  | 'school_transport'
  | 'school_boarding'
  | 'school_meals'
  | 'school_uniforms'
  | 'school_marks'
  | 'school_health'
  | 'school_terms'
  | 'school_exams'
  | 'school_sports'
  | 'school_trips'
  | 'school_expenses';

export interface BusinessStore {
  id: string;
  name: string;
  code?: string;
  branchId?: string;
  branchName?: string;
  location?: string;
  managerName?: string;
  isDefault?: boolean;
  isActive: boolean;
  stockByProduct?: Record<string, number>;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type StockTransferStatus = 'Draft' | 'Pending' | 'In Transit' | 'Completed' | 'Cancelled';

export interface StockTransferRecord {
  id: string;
  branchId?: string;
  referenceNumber: string;
  productId: string;
  productName: string;
  unitName: string;
  quantityInUnit: number;
  conversionToBase: number;
  baseUnitsTransferred: number;
  fromBranchId?: string;
  fromBranchName?: string;
  toBranchId?: string;
  toBranchName?: string;
  fromStoreId?: string;
  fromStoreName: string;
  toStoreId?: string;
  toStoreName: string;
  status: StockTransferStatus;
  date: string;
  notes?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReturnedItemRecord {
  id: string;
  branchId?: string;
  returnType: 'customer_return' | 'supplier_return';
  productId: string;
  productName: string;
  unitName: string;
  quantityInUnit: number;
  conversionToBase: number;
  baseUnitsAffected: number;
  partyName?: string;
  refundAmount?: number;
  restockInventory: boolean;
  condition: 'good' | 'damaged' | 'expired';
  reason?: string;
  date: string;
  createdByName?: string;
  createdAt: string;
}

export interface CashRegisterMovement {
  id: string;
  type: 'cash_in' | 'cash_out' | 'cash_drop';
  amount: number;
  reason: string;
  actorName?: string;
  at: string;
  isAuto?: boolean;
  source?: string;
  sourceRef?: string;
  paymentMethod?: PaymentMethod;
  partyName?: string;
}

export interface CashRegisterBreakdownItem {
  label: string;
  inAmount: number;
  outAmount: number;
  count: number;
}

export interface CashRegisterSessionMetrics {
  openingFloat: number;
  autoCashIn: number;
  legacyCashSalesFallback: number;
  cashSalesAndInflows: number;
  manualCashIn: number;
  autoCashOut: number;
  manualCashOut: number;
  cashDrops: number;
  expectedDrawerCash: number;
  nonCashIn: number;
  nonCashOut: number;
  totalMoneyInAllMethods: number;
  totalMoneyOutAllMethods: number;
  netFlowAllMethods: number;
  autoCapturedCount: number;
  byPaymentMethod: CashRegisterBreakdownItem[];
  bySource: CashRegisterBreakdownItem[];
}

export interface CashRegisterSession {
  id: string;
  registerName: string;
  branchId?: string;
  branchName?: string;
  status: 'open' | 'closed';
  openingFloat: number;
  openedAt: string;
  openedByName: string;
  assignedWorkerId?: string;
  scheduledStartTime?: string; // HH:mm
  scheduledEndTime?: string;   // HH:mm
  scheduledEndAt?: string;     // ISO timestamp for editable closing deadline
  autoOpened?: boolean;
  autoClosed?: boolean;
  closedAt?: string;
  closedByName?: string;
  totalCashSales?: number;
  totalCashIn?: number;
  totalCashOut?: number;
  totalCashDrops?: number;
  totalAllMethodsIn?: number;
  totalNonCashIn?: number;
  totalAllMethodsOut?: number;
  expectedClosingCash?: number;
  actualCountedCash?: number;
  variance?: number;
  movements: CashRegisterMovement[];
  notes?: string;
}

export type SalesLeadStage = 'New' | 'Contacted' | 'Qualified' | 'Proposal Sent' | 'Won' | 'Lost';

export interface SalesLead {
  id: string;
  branchId?: string;
  name: string;
  phone: string;
  email?: string;
  company?: string;
  source?: string;
  expectedValue: number;
  stage: SalesLeadStage;
  assignedStaffId?: string;
  assignedStaffName?: string;
  followUpDate?: string;
  convertedCustomerId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type MoneyTransactionType = 'money_in' | 'money_out';

export interface MoneyTransaction {
  id: string;
  branchId?: string;
  type: MoneyTransactionType;
  category: string;
  title: string;
  amount: number;
  paymentMethod: PaymentMethod;
  accountLabel?: string;
  partyName?: string;
  referenceNumber?: string;
  date: string;
  notes?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialYearConfig {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  status: 'Active' | 'Closed' | 'Upcoming';
  openingBalance?: number;
  notes?: string;
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCrudPermissions {
  view: boolean;
  add: boolean;
  edit: boolean;
  delete: boolean;
}

export interface AdminRole {
  id: string;
  name: string;
  description?: string;
  permissions: AdminCrudPermissions;
  isSystemDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessAdminMember {
  id: string;
  name: string;
  email: string;
  source: 'email' | 'staff';
  staffWorkerId?: string;
  staffRoleSnapshot?: string;
  adminRoleId: string;
  adminRoleName: string;
  customPermissions?: AdminCrudPermissions;
  branchId?: string;
  branchName?: string;
  hasPinConfigured?: boolean;
  passwordConfigured?: boolean;
  isActive: boolean;
  notes?: string;
  assignedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type ActivityLogAction = 'added' | 'edited' | 'deleted' | 'adjusted' | 'transferred' | 'viewed' | 'system';

export interface ActivityLogEntry {
  id: string;
  branchId?: string;
  module: string;
  action: ActivityLogAction;
  summary: string;
  actorName: string;
  actorEmail?: string;
  actorRole?: string;
  timestamp: string;
}

export interface CustomerPaymentRecord {
  id: string;
  branchId?: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  productId?: string;
  productName?: string;
  unitName?: string;
  quantity?: number;
  unitPrice?: number;
  totalAmount?: number;
  amountPaid: number;
  balanceRemaining?: number;
  paymentMethod: PaymentMethod;
  debtId?: string;
  date: string;
  notes?: string;
  createdByName?: string;
  createdAt: string;
}

export interface VatSettings {
  vatRegistered: boolean;
  tin?: string;
  vatNumber?: string;
  defaultVatRate: number;
  pricingMode: 'exclusive' | 'inclusive';
  defaultTaxCategory: 'STANDARD' | 'ZERO_RATED' | 'EXEMPT' | 'DEEMED';
  filingPeriod: 'monthly' | 'quarterly';
  autoApplyToNewProducts: boolean;
  updatedAt: string;
}

export type EfrisEnvironment = 'sandbox' | 'production';
export type EfrisTaxCategory = 'STANDARD' | 'ZERO_RATED' | 'EXEMPT' | 'DEEMED';

export interface EfrisAccountConfig {
  connected: boolean;
  environment: EfrisEnvironment;
  tin: string;
  deviceNo: string;
  ninBrn?: string;
  taxpayerId?: string;
  legalName: string;
  businessName?: string;
  branchId?: string;
  branchName?: string;
  branchCode?: string;
  emailAddress?: string;
  mobilePhone?: string;
  linePhone?: string;
  address?: string;
  placeOfBusiness?: string;
  vatRegistered?: boolean;
  operatorName?: string;
  longitude?: string;
  latitude?: string;
  endpointUrl?: string;
  integrationMode: 'system_to_system' | 'efris_middleware';
  autoSyncProducts: boolean;
  autoFiscalizeReceipts: boolean;
  hasApiSecret?: boolean;
  secretHint?: string;
  hasRsaPrivateKey?: boolean;
  rsaKeyHint?: string;
  qrCodeUrlPrefix?: string;
  dictionaryVersion?: string;
  commodityCategoryVersion?: string;
  exciseDutyVersion?: string;
  taxpayerBranchVersion?: string;
  goodsStockLimit?: string;
  lastTestedAt?: string;
  lastSyncAt?: string;
  statusMessage?: string;
  updatedAt: string;
}

export interface EfrisCustomsUnitItem {
  customsMeasureUnit: string;
  customsUnitPrice: number;
  packageScaledValueCustoms: number;
  customsScaledValue: number;
}

export interface EfrisProductMapping {
  productId: string;
  productName: string;
  sku: string;
  commodityCode: string;
  commodityName: string;
  measureUnitCode: string;
  measureUnitLabel: string;
  taxCategory: EfrisTaxCategory;
  isService?: boolean;
  haveExciseTax?: '101' | '102';
  exciseDutyCode?: string;
  exciseDutyName?: string;
  havePieceUnit?: '101' | '102';
  pieceMeasureUnit?: string;
  pieceUnitPrice?: number;
  packageScaledValue?: number;
  pieceScaledValue?: number;
  haveCustomsUnit?: '101' | '102';
  customsUnitList?: EfrisCustomsUnitItem[];
  stockQty?: number;
  sellingPrice: number;
  taxRate: number;
  syncStatus: 'synced' | 'pending' | 'needs_mapping' | 'error';
  uraGoodsCode?: string;
  uraGoodsId?: string;
  lastSyncedAt?: string;
  lastError?: string;
}

export interface EfrisFiscalLog {
  id: string;
  actionType:
    | 'connect'
    | 'test'
    | 'product_sync'
    | 'fiscal_receipt'
    | 'dictionary_sync'
    | 'stock_maintain'
    | 'credit_note'
    | 'tin_lookup'
    | 'goods_inquiry';
  referenceId?: string;
  referenceNumber?: string;
  status: 'success' | 'queued' | 'error';
  fdn?: string;
  verificationCode?: string;
  message: string;
  createdAt: string;
}

export interface EfrisCommodityCategory {
  code: string;
  name: string;
  parentCode?: string;
  level?: string;
  rate?: string;
  taxCategory: EfrisTaxCategory;
  isLeafNode: boolean;
  isService: boolean;
  isZeroRate?: boolean;
  isExempt?: boolean;
  excisable?: boolean;
  enabled?: boolean;
  description?: string;
  segmentName?: string;
  familyName?: string;
  source?: 'ura_live' | 'ura_catalog';
}

export interface EfrisUnitOption {
  code: string;
  label: string;
  name?: string;
}

export interface EfrisPayWayOption {
  code: string;
  label: string;
}

export interface EfrisBranch {
  branchId: string;
  branchName: string;
  branchCode?: string;
}

export interface EfrisExciseDutyItem {
  id?: string;
  exciseDutyCode: string;
  goodService: string;
  rateText?: string;
  rate?: string;
  unit?: string;
  currency?: string;
  type?: string;
  isLeafNode?: boolean;
}

export interface EfrisDictionaryData {
  units: EfrisUnitOption[];
  payWays: EfrisPayWayOption[];
  currencies: Array<{ code: string; name: string }>;
  branches: EfrisBranch[];
  exciseDuties: EfrisExciseDutyItem[];
  customsPackUnits?: EfrisUnitOption[];
  customsPieceUnits?: EfrisUnitOption[];
  deliveryTerms?: Array<{ code: string; name: string }>;
  categoriesCount: number;
  catalogTotalCount?: number;
  creditNoteMaxDays?: number;
  dictionaryVersion?: string;
  commodityCategoryVersion?: string;
  exciseDutyVersion?: string;
  taxpayerBranchVersion?: string;
  syncedAt?: string;
}

export interface EfrisTinLookupResult {
  tin: string;
  ninBrn?: string;
  legalName: string;
  businessName?: string;
  taxpayerType?: string; // '201' Individual | '202' Non-Individual
  governmentTIN?: string; // '1' Yes | '0' No
  address?: string;
  contactEmail?: string;
  contactNumber?: string;
  taxpayerStatus?: string;
  exemption?: {
    taxpayerType?: string; // '101' normal | '102' exempt | '103' deemed | '104' both
    exemptType?: string; // '101' VAT | '102' Excise | '103' Both
    deemedAndExemptProjectList?: Array<{
      projectId: string;
      projectName: string;
      deemedExemptCode: string;
      commodityCategoryCode?: string;
      currency?: string;
      currentAmount?: string;
    }>;
  };
}

export interface EfrisInvoiceItemInput {
  productId?: string;
  item: string;
  itemCode: string;
  qty: number;
  unitOfMeasure: string;
  unitOfMeasureLabel?: string;
  unitPrice: number;
  taxCategory: EfrisTaxCategory;
  goodsCategoryId: string;
  goodsCategoryName?: string;
  discountAmount?: number;
  orderNumber?: string;
  deemedFlag?: '1' | '2';
  exciseFlag?: '1' | '2';
  exciseDutyCode?: string;
  exciseDutyName?: string;
  exciseRate?: string;
  exciseRule?: '1' | '2';
  exciseTax?: number;
  deemedExemptCode?: string;
  vatProjectId?: string;
  vatProjectName?: string;
  totalWeight?: number;
  pieceQty?: number;
  pieceMeasureUnit?: string;
  hsCode?: string;
  hsName?: string;
}

export interface EfrisInvoiceRecord {
  id: string;
  referenceNo: string;
  invoiceId?: string;
  invoiceNo?: string;
  antifakeCode?: string;
  qrCode?: string;
  invoiceKind: '1' | '2'; // '1' Tax Invoice | '2' Receipt
  invoiceType: '1' | '2' | '4' | '5';
  invoiceIndustryCode?: string; // '101' General | '102' Export | etc.
  deliveryTermsCode?: string; // Incoterms for Export invoices ('CIF', 'FOB', etc.)
  buyerType: '0' | '1' | '2' | '3';
  buyerTin?: string;
  buyerNinBrn?: string;
  buyerLegalName?: string;
  buyerBusinessName?: string;
  buyerEmail?: string;
  buyerMobilePhone?: string;
  buyerAddress?: string;
  currency: string;
  paymentMode: string;
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
  issuedAt: string;
  status: 'fiscalized' | 'credit_pending' | 'credited' | 'cancelled' | 'error';
  creditNoteRefNo?: string;
  creditNoteId?: string;
  creditNoteNo?: string;
  creditNoteStatus?: string;
  items: EfrisInvoiceItemInput[];
  remarks?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt?: string;
}

export type SocialPlatformId =
  | 'whatsapp'
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'telegram'
  | 'threads'
  | 'linkedin'
  | 'pinterest'
  | 'tumblr'
  | 'bluesky'
  | 'mastodon';

export type SocialAnalyticsRangePreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'this_year'
  | 'custom';

export interface SocialAccountAnalytics {
  followers: number;
  reach: number;
  impressions: number;
  engagements: number;
  postsPublished: number;
  clicks: number;
  likes?: number;
  reposts?: number;
  replies?: number;
  quotes?: number;
  watchHours?: number;
}

export interface BlueskyFeedPost {
  uri: string;
  cid: string;
  text: string;
  createdAt: string;
  url: string;
  likeCount: number;
  repostCount: number;
  replyCount: number;
  quoteCount: number;
  mediaType: 'none' | 'image' | 'video';
  thumbnailUrl?: string;
}

export interface SocialAccountConnection {
  platform: SocialPlatformId;
  connected: boolean;
  authMethod: 'oauth' | 'token';
  accountName?: string;
  handle?: string;
  externalAccountId?: string;
  pageOrChannelId?: string;
  defaultRecipient?: string;
  instanceUrl?: string;
  hasSecret?: boolean;
  secretHint?: string;
  connectedAt?: string;
  lastPublishedAt?: string;
  lastAnalyticsSyncAt?: string;
  analytics?: SocialAccountAnalytics;
  errorMessage?: string;
}

export type GoogleIntegrationId =
  | 'google-maps'
  | 'google-classroom'
  | 'google-business-profile'
  | 'google-sheets'
  | 'gmail-api'
  | 'google-ads';

export interface GoogleIntegrationConnection {
  serviceId: GoogleIntegrationId;
  connected: boolean;
  authMethod: 'oauth' | 'apikey' | 'both';
  accountName?: string;
  accountEmail?: string;
  externalAccountId?: string;
  config?: {
    propertyId?: string;
    measurementId?: string;
    customerId?: string;
    loginCustomerId?: string;
    merchantId?: string;
    siteVerificationToken?: string;
    siteVerificationFile?: string;
    merchantStoreUrl?: string;
    spreadsheetId?: string;
    publisherId?: string;
    defaultAddress?: string;
    hasDeveloperToken?: boolean;
    developerTokenHint?: string;
    hasMapsApiKey?: boolean;
    mapsApiKeyHint?: string;
  };
  hasOAuthToken?: boolean;
  hasMerchantScope?: boolean;
  lastOAuthAt?: string;
  connectedAt?: string;
  lastSyncedAt?: string;
  lastSummary?: Record<string, any>;
}

export interface SocialConfiguredProviders {
  metaOAuth?: boolean;
  instagramDirectOAuth?: boolean;
  threadsOAuth?: boolean;
  tiktokOAuth?: boolean;
  youtubeOAuth?: boolean;
  linkedinOAuth?: boolean;
  pinterestOAuth?: boolean;
  pinterestEnvToken?: boolean;
  tumblrOAuth?: boolean;
  blueskyOAuth?: boolean;
  mastodonOAuth?: boolean;
  telegramApiConfigured?: boolean;
  googleOAuthConfigured?: boolean;
  googleMapsEnvKey?: boolean;
  googleAdsEnvDeveloperToken?: boolean;
  callbackUrl?: string;
  youtubeCallbackUrl?: string;
  blueskyClientMetadataUrl?: string;
}

export type SocialPostStatus = 'draft' | 'scheduled' | 'published' | 'failed';

export type TikTokPrivacyLevel =
  | 'PUBLIC_TO_EVERYONE'
  | 'MUTUAL_FOLLOW_FRIENDS'
  | 'FOLLOWER_OF_CREATOR'
  | 'SELF_ONLY';

export interface TikTokCreatorInfo {
  creatorNickname: string;
  creatorUsername?: string;
  creatorAvatarUrl?: string;
  privacyLevelOptions: TikTokPrivacyLevel[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxVideoPostDurationSec: number;
  canPost: boolean;
  cannotPostReason?: string;
}

export interface TikTokPostOptions {
  title?: string;
  privacyLevel: TikTokPrivacyLevel;
  allowComment: boolean;
  allowDuet: boolean;
  allowStitch: boolean;
  commercialDisclosure: boolean;
  brandOrganicToggle: boolean;
  brandContentToggle: boolean;
  consentConfirmed: boolean;
  videoDurationSec?: number;
}

export interface TikTokPublishStatus {
  status: string;
  failReason?: string;
  publiclyAvailablePostId?: string[];
  uploadedBytes?: number;
}

export type WhatsAppDeliveryStatus =
  | 'accepted'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed';

export interface SocialDeliveryResult {
  ok: boolean;
  externalPostId?: string;
  error?: string;
  at: string;
  deliveryStatus?: WhatsAppDeliveryStatus;
  deliveryError?: string;
  deliveryErrorCode?: number;
  deliveryErrorTitle?: string;
  deliveryUpdatedAt?: string;
  recipientPhone?: string;
}

export interface SocialScheduledPost {
  id: string;
  platforms: SocialPlatformId[];
  content: string;
  mediaUrl?: string;
  linkedProductId?: string;
  linkedProductName?: string;
  status: SocialPostStatus;
  scheduledFor?: string;
  publishedAt?: string;
  deliveryResults?: Partial<Record<SocialPlatformId, SocialDeliveryResult>>;
  createdAt: string;
  updatedAt: string;
}

export type AfpOnboardingStatus =
  | 'not_registered'
  | 'pending_platform_approval'
  | 'creating_subaccount'
  | 'pending_review'
  | 'needs_attention'
  | 'approved'
  | 'suspended'
  | 'closed';

export type AfpSiteReviewState =
  | 'PENDING_PLATFORM_APPROVAL'
  | 'REQUIRES_REVIEW'
  | 'GETTING_READY'
  | 'READY'
  | 'NEEDS_ATTENTION'
  | 'DISABLED';

export interface AfpPlatformStatus {
  approved: boolean;
  configured: boolean;
  liveAdsEnabled: boolean;
  statusCode: 'pending_google_approval' | 'missing_configuration' | 'active';
  statusLabel: string;
  creatorSharePercent: number;
  platformSharePercent: number;
  hasPlatformId: boolean;
  hasHostPublisherId: boolean;
  hasServiceAccount: boolean;
  hostPublisherIdHint?: string;
  adsTxtUrl: string;
  checklist: Array<{
    key: string;
    label: string;
    ready: boolean;
    detail: string;
  }>;
  disclosure: string;
}

export interface AfpPublisherAccount {
  id: string;
  userEmail: string;
  googleAccountName?: string;
  publisherId?: string;
  displayName: string;
  countryCode: string;
  timeZone: string;
  onboardingStatus: AfpOnboardingStatus;
  policyAcceptedAt?: string;
  adsEnabled: boolean;
  paymentsStatus: string;
  complianceNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type AfpSiteType = 'brivu_page' | 'external_website';

export interface AfpSiteRecord {
  id: string;
  userEmail: string;
  publisherAccountId: string;
  googleSiteName?: string;
  siteType: AfpSiteType;
  domain: string;
  publicPageId?: string;
  pageTitle?: string;
  reviewState: AfpSiteReviewState;
  adsTxtVerified: boolean;
  adsEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AfpSiteSetupKit {
  ok: boolean;
  siteId: string;
  siteType: AfpSiteType;
  domain: string;
  pageTitle?: string;
  readyToDeploy: boolean;
  reason?: string;
  adClient?: string;
  adHost?: string;
  adSnippet: string;
  adsTxtLines: string[];
  adsTxtTargetUrl: string;
  creatorSharePercent: number;
  platformSharePercent: number;
  instructions: string[];
}

export interface AfpAccountEventRecord {
  id: string;
  publisherAccountId: string;
  userEmail: string;
  eventType: string;
  googleEventName?: string;
  details?: Record<string, any>;
  createdAt: string;
}

export interface AfpEarningsReportRow {
  reportDate: string;
  currency: string;
  grossEarnings: number;
  creatorShareEarnings: number;
  platformCommissionEarnings: number;
  impressions: number;
  clicks: number;
  pageViews: number;
  pageViewsRpm: number;
  source: string;
  userEmail?: string;
  publisherId?: string;
}

export interface AfpEarningsSummary {
  currency: string;
  range: '30d' | '90d' | '12m';
  grossEarnings: number;
  creatorShareEarnings: number;
  platformCommissionEarnings: number;
  impressions: number;
  clicks: number;
  pageViews: number;
  averageRpm: number;
  paymentStatus: string;
  paymentModelNote: string;
  lastSyncedAt?: string;
}

export interface AfpCreatorDashboard {
  ok: boolean;
  platform: AfpPlatformStatus;
  isAdmin: boolean;
  account: AfpPublisherAccount | null;
  sites: AfpSiteRecord[];
  events: AfpAccountEventRecord[];
  earnings: {
    summary: AfpEarningsSummary;
    rows: AfpEarningsReportRow[];
  };
}

export interface AfpAdminDashboard {
  ok: boolean;
  platform: AfpPlatformStatus;
  totals: {
    currency: string;
    totalCreators: number;
    pendingApprovalCount: number;
    approvedAccountsCount: number;
    suspendedOrClosedCount: number;
    totalSites: number;
    readySitesCount: number;
    sitesNeedingReviewCount: number;
    grossEarnings: number;
    creatorShareTotal: number;
    platformCommissionTotal: number;
    impressions: number;
    clicks: number;
    pageViews: number;
  };
  accounts: AfpPublisherAccount[];
  sites: AfpSiteRecord[];
  recentReports: AfpEarningsReportRow[];
  complianceNotes: string[];
}

export interface AfpPublicAdConfig {
  enabled: boolean;
  reason?: string;
  adClient?: string;
  adHost?: string;
  publisherId?: string;
  domain?: string;
  creatorSharePercent?: number;
  platformSharePercent?: number;
}
