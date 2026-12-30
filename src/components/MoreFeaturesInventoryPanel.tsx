import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Building2,
  Check,
  Edit3,
  Eye,
  FileText,
  Lock,
  MapPin,
  Package,
  Plus,
  RotateCcw,
  Search,
  Sliders,
  Trash2,
  Truck,
  Wallet,
  Warehouse,
  X,
} from 'lucide-react';
import {
  AdminCrudPermissions,
  BusinessBranch,
  BusinessStore,
  InventoryProduct,
  MoreFeatureKey,
  PaymentMethod,
  ReturnedItemRecord,
  StockMovement,
  StockPurchase,
  StockTransferRecord,
  StockTransferStatus,
  Supplier,
  SupplierPayment,
} from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { formatCurrency } from '../utils/currencies';
import {
  formatInventoryStockLabel,
  getProductBaseUnit,
  getProductLowStockThreshold,
  getProductStockValuation,
  isProductLowStock,
  normalizeProductUnits,
  roundStockQty,
  toBaseUnits,
} from '../utils/unitConversion';
import { PharmacyBatchExpirySection } from './PharmacyBatchExpirySection';
import { PurchasesFeaturePanel } from './PurchasesFeaturePanel';
import { PhoneInputField } from './PhoneInputField';
import { ConfirmActionModal } from './ConfirmActionModal';

interface MoreFeaturesInventoryPanelProps {
  feature: Extract<
    MoreFeatureKey,
    | 'purchases'
    | 'stock_levels'
    | 'branches'
    | 'batches'
    | 'suppliers'
    | 'stock_transfers'
    | 'stock_adjustment'
    | 'returned_items'
    | 'stores'
  >;
  currency: string;
  products: InventoryProduct[];
  adminPerms: AdminCrudPermissions;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

export const MoreFeaturesInventoryPanel: React.FC<MoreFeaturesInventoryPanelProps> = ({
  feature,
  currency,
  products,
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const [search, setSearch] = useState('');

  // Shared refreshed local states
  const [purchases, setPurchases] = useState<StockPurchase[]>(() => StorageService.getStockPurchases());
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => StorageService.getSuppliers());
  const [branches, setBranches] = useState<BusinessBranch[]>(() => StorageService.getBranches());
  const [stores, setStores] = useState<BusinessStore[]>(() => StorageService.getStores());
  const [transfers, setTransfers] = useState<StockTransferRecord[]>(() => StorageService.getStockTransfers());
  const [returnsList, setReturnsList] = useState<ReturnedItemRecord[]>(() => StorageService.getReturnedItems());
  const [movements, setMovements] = useState<StockMovement[]>(() => StorageService.getStockMovements());

  const reloadAll = () => {
    setPurchases(StorageService.getStockPurchases());
    setSuppliers(StorageService.getSuppliers());
    setBranches(StorageService.getBranches());
    setStores(StorageService.getStores());
    setTransfers(StorageService.getStockTransfers());
    setReturnsList(StorageService.getReturnedItems());
    setMovements(StorageService.getStockMovements());
    onDataChanged();
  };

  // ==================== 2. STOCK LEVELS STATE ====================
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [editingThresholdId, setEditingThresholdId] = useState<string | null>(null);
  const [thresholdDraft, setThresholdDraft] = useState('');

  // ==================== 3. BRANCHES STATE ====================
  const [activeBranchId, setActiveBranchId] = useState<string>(() => StorageService.getActiveBranchId());
  const [showBranchForm, setShowBranchForm] = useState(false);
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [brName, setBrName] = useState('');
  const [brLocation, setBrLocation] = useState('');
  const [brPhone, setBrPhone] = useState('');
  const [brAddress, setBrAddress] = useState('');
  const [brEmail, setBrEmail] = useState('');
  const [brPassword, setBrPassword] = useState('');
  const [brActive, setBrActive] = useState(true);
  const [brDefault, setBrDefault] = useState(false);
  const [pendingBranchSwitch, setPendingBranchSwitch] = useState<{
    targetId: string;
    fromLabel: string;
    toLabel: string;
  } | null>(null);

  const requestSwitchBranch = (branchId: string, branchLabel: string) => {
    if (branchId === activeBranchId) return;
    const fromLabel =
      activeBranchId === 'main'
        ? 'Main Branch (HQ)'
        : branches.find((b) => b.id === activeBranchId)?.name || 'Current Branch';
    setPendingBranchSwitch({ targetId: branchId, fromLabel, toLabel: branchLabel });
  };

  const handleSwitchBranch = (branchId: string, branchLabel: string) => {
    StorageService.setActiveBranchId(branchId);
    setActiveBranchId(branchId);
    setManagingSupplier(null);
    reloadAll();
    showToast(`Switched to ${branchLabel}`);
  };

  // ==================== 4. SUPPLIERS STATE ====================
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supNotes, setSupNotes] = useState('');
  const [managingSupplier, setManagingSupplier] = useState<Supplier | null>(null);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>(() => StorageService.getSupplierPayments());
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');

  // ==================== 5. STORES STATE ====================
  const [showStoreForm, setShowStoreForm] = useState(false);
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [stName, setStName] = useState('');
  const [stCode, setStCode] = useState('');
  const [stBranchId, setStBranchId] = useState('');
  const [stLocation, setStLocation] = useState('');
  const [stManager, setStManager] = useState('');
  const [stDefault, setStDefault] = useState(false);
  const [stActive, setStActive] = useState(true);
  const [stNotes, setStNotes] = useState('');
  const [viewingStoreId, setViewingStoreId] = useState<string | null>(null);

  // ==================== 6. STOCK TRANSFERS STATE ====================
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [editingTransferId, setEditingTransferId] = useState<string | null>(null);
  const [transferTab, setTransferTab] = useState<'all' | 'drafts' | 'active' | 'completed'>('all');
  const [trProductId, setTrProductId] = useState('');
  const [trUnitId, setTrUnitId] = useState('');
  const [trQty, setTrQty] = useState('1');
  const [trFromBranchId, setTrFromBranchId] = useState('');
  const [trToBranchId, setTrToBranchId] = useState('');
  const [trFromStoreId, setTrFromStoreId] = useState('');
  const [trToStoreId, setTrToStoreId] = useState('');
  const [trStatus, setTrStatus] = useState<StockTransferStatus>('Completed');
  const [trDate, setTrDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [trNotes, setTrNotes] = useState('');

  const trSelectedProduct = useMemo(() => products.find((p) => p.id === trProductId) || null, [products, trProductId]);
  const trUnits = useMemo(() => (trSelectedProduct ? normalizeProductUnits(trSelectedProduct).unitConfigs : []), [trSelectedProduct]);
  const trSelectedUnit = useMemo(() => trUnits.find((u) => u.id === trUnitId) || trUnits[0] || null, [trUnits, trUnitId]);

  // ==================== 7. STOCK ADJUSTMENT STATE ====================
  const [adjProductId, setAdjProductId] = useState('');
  const [adjMode, setAdjMode] = useState<'add' | 'deduct' | 'set' | 'damage' | 'loss'>('add');
  const [adjUnitId, setAdjUnitId] = useState('');
  const [adjQty, setAdjQty] = useState('1');
  const [adjBatchId, setAdjBatchId] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjDate, setAdjDate] = useState(() => new Date().toISOString().slice(0, 10));

  const adjSelectedProduct = useMemo(() => products.find((p) => p.id === adjProductId) || null, [products, adjProductId]);
  const adjUnits = useMemo(() => (adjSelectedProduct ? normalizeProductUnits(adjSelectedProduct).unitConfigs : []), [adjSelectedProduct]);
  const adjSelectedUnit = useMemo(() => adjUnits.find((u) => u.id === adjUnitId) || adjUnits[0] || null, [adjUnits, adjUnitId]);

  // ==================== 8. RETURNED ITEMS STATE ====================
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [retType, setRetType] = useState<'customer_return' | 'supplier_return'>('customer_return');
  const [retProductId, setRetProductId] = useState('');
  const [retUnitId, setRetUnitId] = useState('');
  const [retQty, setRetQty] = useState('1');
  const [retCondition, setRetCondition] = useState<'good' | 'damaged' | 'expired'>('good');
  const [retRestock, setRetRestock] = useState(true);
  const [retParty, setRetParty] = useState('');
  const [retRefund, setRetRefund] = useState('');
  const [retReason, setRetReason] = useState('');
  const [retDate, setRetDate] = useState(() => new Date().toISOString().slice(0, 10));

  const retSelectedProduct = useMemo(() => products.find((p) => p.id === retProductId) || null, [products, retProductId]);
  const retUnits = useMemo(() => (retSelectedProduct ? normalizeProductUnits(retSelectedProduct).unitConfigs : []), [retSelectedProduct]);
  const retSelectedUnit = useMemo(() => retUnits.find((u) => u.id === retUnitId) || retUnits[0] || null, [retUnits, retUnitId]);

  // ==================== HANDLERS ====================

  const handleSaveThreshold = (prod: InventoryProduct) => {
    if (!adminPerms.edit) {
      showToast('Your admin role does not allow editing stock levels.');
      return;
    }
    const val = Math.max(0, Number(thresholdDraft) || 0);
    StorageService.saveInventoryProduct({
      ...prod,
      lowStockLevel: val,
      updatedAt: new Date().toISOString(),
    });
    StorageService.logActivity({
      module: 'Stock Levels',
      action: 'edited',
      summary: `Updated low-stock alert threshold for "${prod.name}" to ${val} ${getProductBaseUnit(prod)}`,
    });
    setEditingThresholdId(null);
    reloadAll();
    showToast('Low-stock threshold updated.');
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingBranchId ? !adminPerms.edit : !adminPerms.add) {
      showToast('Your admin role does not permit saving branches.');
      return;
    }
    const maxAllowed = StorageService.getMaxAllowedBranches();
    if (!editingBranchId && branches.length >= maxAllowed) {
      const tier = StorageService.getSubscription()?.tierId || 'basic';
      showToast(
        tier === 'growth'
          ? 'Growth plan allows up to 2 branches. Upgrade to Enterprise for up to 10 branches.'
          : 'Enterprise plan allows up to 10 branches.'
      );
      return;
    }
    if (StorageService.isBranchLockedAccount()) {
      showToast('Branch accounts cannot create or edit branches.');
      return;
    }
    if (!brName.trim()) {
      showToast('Branch name is required.');
      return;
    }
    const cleanEmail = brEmail.trim().toLowerCase();
    if (cleanEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        showToast('Please enter a valid branch login email.');
        return;
      }
      const ownerEmail = String(StorageService.getAuthUser()?.email || '').trim().toLowerCase();
      if (ownerEmail && cleanEmail === ownerEmail) {
        showToast('Branch email must be different from your main account email.');
        return;
      }
      const dup = branches.find((b) => b.id !== editingBranchId && b.email && b.email.trim().toLowerCase() === cleanEmail);
      if (dup) {
        showToast(`Email is already assigned to branch "${dup.name}".`);
        return;
      }
    }
    const cleanPw = brPassword.trim();
    if (cleanPw && cleanPw.length < 6) {
      showToast('Branch login password must be at least 6 characters.');
      return;
    }
    if (cleanPw && !cleanEmail) {
      showToast('Enter a branch login email before setting a branch password.');
      return;
    }
    const now = new Date().toISOString();
    const existing = branches.find((b) => b.id === editingBranchId);
    const branch: BusinessBranch = {
      id: existing?.id || `br-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: brName.trim(),
      location: brLocation.trim() || undefined,
      phone: brPhone.trim() || undefined,
      address: brAddress.trim() || undefined,
      email: cleanEmail || undefined,
      hasPassword: cleanPw ? true : existing?.hasPassword,
      isDefault: brDefault,
      isActive: brActive,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    StorageService.saveBranch(branch);
    if (StorageService.getAuthSession()?.sessionToken) {
      CloudflareService.saveBranchToD1(branch, cleanPw ? { password: cleanPw } : undefined).catch(() => {});
    }
    StorageService.logActivity({
      module: 'Branches',
      action: editingBranchId ? 'edited' : 'added',
      summary: `${editingBranchId ? 'Updated' : 'Created'} branch "${branch.name}"`,
    });
    setShowBranchForm(false);
    setEditingBranchId(null);
    setBrEmail('');
    setBrPassword('');
    reloadAll();
    showToast(editingBranchId ? 'Branch updated.' : 'Branch created.');
  };

  const handleDeleteBranch = async (branch: BusinessBranch) => {
    if (!adminPerms.delete) {
      showToast('Your admin role does not allow deleting branches.');
      return;
    }
    StorageService.deleteBranch(branch.id);
    if (StorageService.getAuthSession()?.sessionToken) {
      CloudflareService.deleteBranchInD1(branch.id).catch(() => {});
    }
    StorageService.logActivity({
      module: 'Branches',
      action: 'deleted',
      summary: `Deleted branch "${branch.name}"`,
    });
    reloadAll();
    showToast(`Deleted branch "${branch.name}".`);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingSupplierId ? !adminPerms.edit : !adminPerms.add) {
      showToast('Your admin role does not permit saving suppliers.');
      return;
    }
    if (!supName.trim()) {
      showToast('Supplier name is required.');
      return;
    }
    StorageService.saveSupplier({
      id: editingSupplierId || undefined,
      name: supName.trim(),
      phone: supPhone.trim() || undefined,
      email: supEmail.trim() || undefined,
      address: supAddress.trim() || undefined,
      notes: supNotes.trim() || undefined,
    });
    StorageService.logActivity({
      module: 'Suppliers',
      action: editingSupplierId ? 'edited' : 'added',
      summary: `${editingSupplierId ? 'Updated' : 'Added'} supplier "${supName.trim()}"`,
    });
    setShowSupplierForm(false);
    setEditingSupplierId(null);
    reloadAll();
    showToast(editingSupplierId ? 'Supplier updated.' : 'Supplier added.');
  };

  const handleDeleteSupplier = (sup: Supplier) => {
    if (!adminPerms.delete) {
      showToast('Your admin role does not allow deleting suppliers.');
      return;
    }
    StorageService.deleteSupplier(sup.id);
    StorageService.logActivity({
      module: 'Suppliers',
      action: 'deleted',
      summary: `Deleted supplier "${sup.name}"`,
    });
    reloadAll();
    showToast(`Deleted supplier "${sup.name}".`);
  };

  const handleSaveStore = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingStoreId ? !adminPerms.edit : !adminPerms.add) {
      showToast('Your admin role does not permit saving stores.');
      return;
    }
    if (!stName.trim()) {
      showToast('Store name is required.');
      return;
    }
    const currentBranchId = StorageService.getActiveBranchId();
    const resolvedBranchId = stBranchId || (currentBranchId && currentBranchId !== 'main' && currentBranchId !== 'all' ? currentBranchId : '');
    const br = branches.find((b) => b.id === resolvedBranchId);
    const saved = StorageService.saveStore({
      id: editingStoreId || undefined,
      name: stName.trim(),
      code: stCode.trim().toUpperCase() || undefined,
      branchId: br?.id || undefined,
      branchName: br?.name || 'Main Branch',
      location: stLocation.trim() || undefined,
      managerName: stManager.trim() || undefined,
      isDefault: stDefault,
      isActive: stActive,
      notes: stNotes.trim() || undefined,
    });
    setShowStoreForm(false);
    setEditingStoreId(null);
    reloadAll();
    // Ensure stores persist to Cloudflare immediately
    CloudflareService.syncAllToCloudflare().catch(() => {});
    const isDifferentBranch =
      Boolean(saved.branchId) &&
      saved.branchId !== 'main' &&
      saved.branchId !== currentBranchId;
    if (isDifferentBranch && br?.name) {
      showToast(`Store "${saved.name}" saved under "${br.name}". Switch to that branch to view it.`);
    } else {
      showToast(editingStoreId ? 'Store updated.' : 'Store created.');
    }
  };

  const submitTransfer = (overrideStatus?: StockTransferStatus) => {
    if (editingTransferId ? !adminPerms.edit : !adminPerms.add) {
      showToast('Your admin role does not allow saving stock transfers.');
      return;
    }
    if (!trSelectedProduct || !trSelectedUnit) {
      showToast('Please select a product.');
      return;
    }
    const fromStore = stores.find((s) => s.id === trFromStoreId);
    const toStore = stores.find((s) => s.id === trToStoreId);
    if (!fromStore || !toStore) {
      showToast('Select both source and destination stores.');
      return;
    }
    const fromBranch = branches.find((b) => b.id === trFromBranchId);
    const toBranch = branches.find((b) => b.id === trToBranchId);
    const finalStatus: StockTransferStatus = overrideStatus || trStatus;

    const payload = {
      productId: trSelectedProduct.id,
      unitName: trSelectedUnit.unitName,
      quantityInUnit: Number(trQty),
      conversionToBase: trSelectedUnit.conversionToBase,
      fromBranchId: fromBranch?.id || undefined,
      fromBranchName: fromBranch?.name || undefined,
      toBranchId: toBranch?.id || undefined,
      toBranchName: toBranch?.name || undefined,
      fromStoreId: fromStore.id,
      fromStoreName: fromStore.name,
      toStoreId: toStore.id,
      toStoreName: toStore.name,
      status: finalStatus,
      date: trDate,
      notes: trNotes.trim() || undefined,
    };

    const res = editingTransferId
      ? StorageService.updateStockTransfer(editingTransferId, payload)
      : StorageService.createStockTransfer(payload);

    if (!res.success) {
      showToast(res.error || 'Transfer failed.');
      return;
    }
    setShowTransferForm(false);
    setEditingTransferId(null);
    setTrQty('1');
    setTrNotes('');
    if (finalStatus === 'Draft') {
      setTransferTab('drafts');
    }
    reloadAll();
    showToast(
      finalStatus === 'Draft'
        ? `Transfer ${res.transfer?.referenceNumber} saved as draft.`
        : `Transfer ${res.transfer?.referenceNumber} ${editingTransferId ? 'updated' : 'recorded'} (${finalStatus}).`
    );
  };

  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    submitTransfer();
  };

  const handleApplyAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPerms.edit && !adminPerms.add) {
      showToast('Your admin role does not permit adjusting stock.');
      return;
    }
    if (!adjSelectedProduct || !adjSelectedUnit) {
      showToast('Please select a product.');
      return;
    }
    const typeMap: Record<typeof adjMode, 'adjustment' | 'damage' | 'loss'> = {
      add: 'adjustment',
      deduct: 'adjustment',
      set: 'adjustment',
      damage: 'damage',
      loss: 'loss',
    };
    const dirMap: Record<typeof adjMode, 'add' | 'deduct' | 'set'> = {
      add: 'add',
      deduct: 'deduct',
      set: 'set',
      damage: 'deduct',
      loss: 'deduct',
    };
    const res = StorageService.recordStockAdjustment({
      productId: adjSelectedProduct.id,
      type: typeMap[adjMode],
      direction: dirMap[adjMode],
      unitName: adjSelectedUnit.unitName,
      unitQuantity: Number(adjQty),
      conversionToBase: adjSelectedUnit.conversionToBase,
      batchId: adjBatchId || undefined,
      reason: adjReason.trim() || `Stock ${adjMode}`,
      date: adjDate,
    });
    if (!res.success) {
      showToast(res.error || 'Could not apply adjustment.');
      return;
    }
    StorageService.logActivity({
      module: 'Stock Adjustment',
      action: 'adjusted',
      summary: `Adjusted "${adjSelectedProduct.name}" (${adjMode}: ${adjQty} ${adjSelectedUnit.unitName})`,
    });
    setAdjQty('1');
    setAdjReason('');
    reloadAll();
    showToast('Stock adjustment applied.');
  };

  const handleRecordReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPerms.add) {
      showToast('Your admin role does not allow recording returns.');
      return;
    }
    if (!retSelectedProduct || !retSelectedUnit) {
      showToast('Please select a product.');
      return;
    }
    const res = StorageService.recordReturnedItem({
      returnType: retType,
      productId: retSelectedProduct.id,
      unitName: retSelectedUnit.unitName,
      quantityInUnit: Number(retQty),
      conversionToBase: retSelectedUnit.conversionToBase,
      partyName: retParty.trim() || undefined,
      refundAmount: retRefund ? Number(retRefund) : undefined,
      restockInventory: retType === 'customer_return' ? retRestock && retCondition === 'good' : false,
      condition: retCondition,
      reason: retReason.trim() || undefined,
      date: retDate,
    });
    if (!res.success) {
      showToast(res.error || 'Could not record return.');
      return;
    }
    setShowReturnForm(false);
    setRetQty('1');
    setRetParty('');
    setRetRefund('');
    setRetReason('');
    reloadAll();
    showToast('Return recorded.');
  };

  // ==================== RENDER BY FEATURE ====================

  if (feature === 'batches') {
    return (
      <PharmacyBatchExpirySection
        records={StorageService.getSectorRecords()}
        currency={currency}
        yearFilter="all"
        onRecordsChanged={reloadAll}
        showToast={showToast}
      />
    );
  }

  // 1. PURCHASES
  if (feature === 'purchases') {
    return (
      <PurchasesFeaturePanel
        currency={currency}
        products={products}
        suppliers={suppliers}
        stores={stores}
        branches={branches}
        purchases={purchases}
        adminPerms={adminPerms}
        onDataChanged={reloadAll}
        showToast={showToast}
      />
    );
  }

  // 2. STOCK LEVELS
  if (feature === 'stock_levels') {
    const outCount = products.filter((p) => (p.quantity || 0) <= 0).length;
    const lowCount = products.filter((p) => (p.quantity || 0) > 0 && isProductLowStock(p)).length;
    const totalValuation = products.reduce((sum, p) => sum + getProductStockValuation(p).totalCostValue, 0);

    const filtered = products.filter((p) => {
      const q = search.trim().toLowerCase();
      if (q && !p.name.toLowerCase().includes(q) && !(p.itemId || '').toLowerCase().includes(q)) return false;
      const qty = Number(p.quantity || 0);
      if (stockFilter === 'out_of_stock') return qty <= 0;
      if (stockFilter === 'low_stock') return qty > 0 && isProductLowStock(p);
      if (stockFilter === 'in_stock') return qty > 0 && !isProductLowStock(p);
      return true;
    });

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
            <div className="text-[11px] font-bold text-slate-500">Total SKUs</div>
            <div className="text-lg font-black text-slate-900 dark:text-white">{products.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 rounded-2xl p-3">
            <div className="text-[11px] font-bold text-amber-600">Low Stock</div>
            <div className="text-lg font-black text-amber-700 dark:text-amber-400">{lowCount}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-3">
            <div className="text-[11px] font-bold text-rose-600">Out of Stock</div>
            <div className="text-lg font-black text-rose-700 dark:text-rose-400">{outCount}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
            <div className="text-[11px] font-bold text-slate-500">Cost Valuation</div>
            <div className="text-sm sm:text-base font-black text-[#0E6A33] dark:text-emerald-400 truncate">
              {formatCurrency(totalValuation, currency)}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {([
              { id: 'all', label: 'All' },
              { id: 'in_stock', label: 'Good' },
              { id: 'low_stock', label: 'Low' },
              { id: 'out_of_stock', label: 'Out' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStockFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                  stockFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {filtered.map((p) => {
            const qty = Number(p.quantity || 0);
            const isOut = qty <= 0;
            const isLow = qty > 0 && isProductLowStock(p);
            const threshold = getProductLowStockThreshold(p);
            const valuation = getProductStockValuation(p);
            const storeBalances = stores.filter((st) => st.stockByProduct && st.stockByProduct[p.id] !== undefined);

            return (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">{p.name}</span>
                      {isOut ? (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                          Out of Stock
                        </span>
                      ) : isLow ? (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                          Low Stock
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                          In Stock
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Available: <strong className="text-slate-800 dark:text-slate-200">{formatInventoryStockLabel(p, 'both')}</strong> · Cost Value: {formatCurrency(valuation.totalCostValue, currency)}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {editingThresholdId === p.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          value={thresholdDraft}
                          onChange={(e) => setThresholdDraft(e.target.value)}
                          className="w-16 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveThreshold(p)}
                          className="p-1.5 rounded-lg bg-[#0E6A33] text-white cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingThresholdId(null)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (!adminPerms.edit) return;
                          setEditingThresholdId(p.id);
                          setThresholdDraft(String(threshold));
                        }}
                        className="text-[11px] font-bold text-slate-600 dark:text-slate-300 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Alert &le; {threshold} {getProductBaseUnit(p)}
                      </button>
                    )}
                  </div>
                </div>

                {storeBalances.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                    {storeBalances.map((st) => (
                      <span
                        key={st.id}
                        className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                      >
                        {st.name}: {roundStockQty(st.stockByProduct?.[p.id] || 0)} {getProductBaseUnit(p)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. BRANCHES
  if (feature === 'branches') {
    const isBranchLocked = StorageService.isBranchLockedAccount();
    if (isBranchLocked) {
      const currentBranch = branches[0] || {
        id: activeBranchId,
        name: StorageService.getAuthUser()?.branchName || 'Assigned Branch',
        email: StorageService.getAuthUser()?.email,
      };
      return (
        <div className="space-y-4">
          <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0E6A33] dark:text-emerald-300" />
              <span className="text-xs font-black uppercase tracking-wider text-[#0E6A33] dark:text-emerald-300">
                Your Assigned Branch
              </span>
            </div>
            <div className="text-base font-black text-slate-900 dark:text-white">{currentBranch.name}</div>
            {currentBranch.email && (
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{currentBranch.email}</div>
            )}
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              This account is locked to this branch and shares the main branch&apos;s subscription plan and cloud storage. Only the main account can switch or create branches.
            </p>
          </div>
        </div>
      );
    }
    if (!StorageService.canUseBranches()) {
      return (
        <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900 rounded-3xl p-6 text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h3 className="text-base font-black text-slate-900 dark:text-white">Branches Require Growth or Enterprise Plan</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Multi-branch management is available on Growth (up to 2 branches) and Enterprise (up to 10 branches) plans. Upgrade your subscription to unlock branches.
          </p>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('brivu_open_upgrade_modal'))}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-extrabold text-xs shadow-md cursor-pointer"
          >
            Upgrade Plan
          </button>
        </div>
      );
    }
    return (
      <div className="space-y-4">
        {/* Interactive Branch Switcher inside Branches Page */}
        <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-[#0E6A33] dark:text-emerald-300 block">
                Active Workspace Branch
              </span>
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                {activeBranchId === 'main'
                  ? 'Main Branch (HQ)'
                  : branches.find((b) => b.id === activeBranchId)?.name || 'Main Branch (HQ)'}
              </span>
            </div>
            <select
              aria-label="Switch Active Branch"
              value={activeBranchId}
              onChange={(e) => {
                const val = e.target.value;
                const label = val === 'main' ? 'Main Branch (HQ)' : branches.find((b) => b.id === val)?.name || val;
                requestSwitchBranch(val, label);
              }}
              className="px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-[#0E6A33] dark:text-emerald-300 cursor-pointer"
            >
              <option value="main">📍 Main Branch (HQ)</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  📍 {b.name}
                </option>
              ))}
            </select>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            Switching branches shows only that branch&apos;s stock, sales, suppliers, and files. All branches share your single account cloud storage limit.
          </p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Business Branches ({branches.length})</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage physical locations linked to staff, registers, and stores.
            </p>
          </div>
          {adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                const maxAllowed = StorageService.getMaxAllowedBranches();
                if (branches.length >= maxAllowed) {
                  const tier = StorageService.getSubscription()?.tierId || 'basic';
                  showToast(
                    tier === 'growth'
                      ? 'Growth plan allows up to 2 branches. Upgrade to Enterprise for up to 10 branches.'
                      : 'Enterprise plan allows up to 10 branches.'
                  );
                  return;
                }
                setEditingBranchId(null);
                setBrName('');
                setBrLocation('');
                setBrPhone('');
                setBrAddress('');
                setBrEmail('');
                setBrPassword('');
                setBrActive(true);
                setBrDefault(branches.length === 0);
                setShowBranchForm(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Branch</span>
            </button>
          )}
        </div>

        {showBranchForm && (
          <form
            onSubmit={handleSaveBranch}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingBranchId ? 'Edit Branch' : 'New Branch'}
              </h4>
              <button type="button" onClick={() => setShowBranchForm(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={brName}
                onChange={(e) => setBrName(e.target.value)}
                placeholder="Branch Name * (e.g. Kampala Main)"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                required
              />
              <input
                type="text"
                value={brLocation}
                onChange={(e) => setBrLocation(e.target.value)}
                placeholder="City / Location"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <PhoneInputField
                compact
                value={brPhone}
                onChange={setBrPhone}
                placeholder="Phone Number"
              />
              <input
                type="text"
                value={brAddress}
                onChange={(e) => setBrAddress(e.target.value)}
                placeholder="Street Address"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="email"
                value={brEmail}
                onChange={(e) => setBrEmail(e.target.value)}
                placeholder="Branch Login Email (optional)"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="password"
                value={brPassword}
                onChange={(e) => setBrPassword(e.target.value)}
                placeholder={editingBranchId ? 'New Login Password (leave blank to keep)' : 'Branch Login Password (optional)'}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Assign a branch email so this branch can sign in with Google or password and see only its own records, while sharing your main subscription plan and cloud storage. It will not be able to switch or create branches.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={brDefault} onChange={(e) => setBrDefault(e.target.checked)} />
                  <span>Main / Default Branch</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={brActive} onChange={(e) => setBrActive(e.target.checked)} />
                  <span>Active</span>
                </label>
              </div>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                {editingBranchId ? 'Save Branch' : 'Create Branch'}
              </button>
            </div>
          </form>
        )}

        {branches.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            No branches configured yet. Click Add Branch to register your outlets.
          </div>
        ) : (
          <div className="space-y-2.5">
            {branches.map((b) => (
              <div
                key={b.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#0E6A33]" />
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">{b.name}</span>
                    {b.isDefault && (
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300">
                        Default
                      </span>
                    )}
                    {b.isActive === false && (
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-500">
                        Inactive
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-3">
                    {b.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {b.location}
                      </span>
                    )}
                    {b.phone && <span>Tel: {b.phone}</span>}
                    {b.address && <span>{b.address}</span>}
                    {b.email && (
                      <span className="text-[#0E6A33] dark:text-emerald-300 font-bold">
                        Login: {b.email}{b.hasPassword ? ' (Password set)' : ' (Google sign-in)'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {activeBranchId === b.id ? (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-300 text-[11px] font-black inline-flex items-center gap-1">
                      <Check className="w-3 h-3" /> Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => requestSwitchBranch(b.id, b.name)}
                      className="px-2.5 py-1 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      Switch
                    </button>
                  )}
                  {adminPerms.edit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBranchId(b.id);
                        setBrName(b.name);
                        setBrLocation(b.location || '');
                        setBrPhone(b.phone || '');
                        setBrAddress(b.address || '');
                        setBrEmail(b.email || '');
                        setBrPassword('');
                        setBrActive(b.isActive !== false);
                        setBrDefault(Boolean(b.isDefault));
                        setShowBranchForm(true);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() => handleDeleteBranch(b)}
                      className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <ConfirmActionModal
          open={Boolean(pendingBranchSwitch)}
          title="Switch Branch?"
          message={
            pendingBranchSwitch
              ? `Are you sure you want to switch from ${pendingBranchSwitch.fromLabel} to ${pendingBranchSwitch.toLabel}? All records, settings, QR codes, integrations, and Bulk SMS will switch to ${pendingBranchSwitch.toLabel}.`
              : ''
          }
          confirmLabel="Switch Branch"
          cancelLabel="Cancel"
          onCancel={() => setPendingBranchSwitch(null)}
          onConfirm={() => {
            if (!pendingBranchSwitch) return;
            const { targetId, toLabel } = pendingBranchSwitch;
            setPendingBranchSwitch(null);
            handleSwitchBranch(targetId, toLabel);
          }}
        />
      </div>
    );
  }

  // 4. SUPPLIERS
  if (feature === 'suppliers') {
    if (managingSupplier) {
      const supPurchases = purchases.filter((p) => p.supplierId === managingSupplier.id);
      const allSales = StorageService.getInventorySales();
      const supPays = supplierPayments.filter((p) => p.supplierId === managingSupplier.id);
      const totalSuppliedValue = supPurchases.reduce((sum, p) => sum + Number(p.totalCost || 0), 0);
      const totalPaidOnPurchases = supPurchases.reduce(
        (sum, p) => sum + (p.amountPaid !== undefined ? Number(p.amountPaid) : Number(p.totalCost || 0)),
        0
      );
      const totalStandalonePayments = supPays.reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const totalPaidValue = totalPaidOnPurchases + totalStandalonePayments;
      const balanceOwed = Math.max(0, Math.round((totalSuppliedValue - totalPaidValue) * 100) / 100);

      // Products belonging strictly to this supplier (never pull in products assigned to another supplier)
      const purchaseProductIds = new Set<string>();
      supPurchases.forEach((p) => {
        if (p.productId) purchaseProductIds.add(p.productId);
        (p.items || []).forEach((it) => {
          if (it.productId) purchaseProductIds.add(it.productId);
        });
      });
      const supProducts = products.filter((prod) => {
        if (prod.supplierId) {
          return prod.supplierId === managingSupplier.id;
        }
        return purchaseProductIds.has(prod.id);
      });

      const handleRecordPayment = (e: React.FormEvent) => {
        e.preventDefault();
        const amt = parseFloat(payAmount);
        if (!Number.isFinite(amt) || amt <= 0) {
          showToast('Enter a valid payment amount greater than 0.');
          return;
        }
        StorageService.saveSupplierPayment({
          supplierId: managingSupplier.id,
          supplierName: managingSupplier.name,
          amount: amt,
          paymentMethod: payMethod,
          date: payDate || new Date().toISOString().slice(0, 10),
          notes: payNotes.trim() || undefined,
        });
        setSupplierPayments(StorageService.getSupplierPayments());
        setPayAmount('');
        setPayNotes('');
        reloadAll();
        showToast(`Recorded ${formatCurrency(amt, currency)} payment to ${managingSupplier.name}`);
      };

      const handleDeletePayment = (paymentId: string) => {
        StorageService.deleteSupplierPayment(paymentId);
        setSupplierPayments(StorageService.getSupplierPayments());
        reloadAll();
        showToast('Supplier payment deleted');
      };

      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setManagingSupplier(null)}
                className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                aria-label="Back to Suppliers"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                  {managingSupplier.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {[managingSupplier.phone, managingSupplier.email, managingSupplier.address].filter(Boolean).join(' · ') || 'Supplier Account'}
                </p>
              </div>
            </div>
          </div>

          {/* Financial Summary Cards */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Supplied</span>
              <span className="text-sm font-black text-slate-900 dark:text-white truncate block mt-0.5">
                {formatCurrency(totalSuppliedValue, currency)}
              </span>
            </div>
            <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-3">
              <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300 block">Total Paid</span>
              <span className="text-sm font-black text-[#0E6A33] dark:text-emerald-300 truncate block mt-0.5">
                {formatCurrency(totalPaidValue, currency)}
              </span>
            </div>
            <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-3">
              <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300 block">Balance Owed</span>
              <span className="text-sm font-black text-amber-700 dark:text-amber-300 truncate block mt-0.5">
                {formatCurrency(balanceOwed, currency)}
              </span>
            </div>
          </div>

          {/* Record Supplier Payment */}
          {adminPerms.add && (
            <form
              onSubmit={handleRecordPayment}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#0E6A33]" />
                  <span>Pay Supplier</span>
                </h4>
                {balanceOwed > 0 && (
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(balanceOwed))}
                    className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Pay Full Balance ({formatCurrency(balanceOwed, currency)})
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder={`Amount (${currency}) *`}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                >
                  <option value="Cash">Cash</option>
                  <option value="Mobile Money">Mobile Money</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Card">Card</option>
                  <option value="Check">Check</option>
                </select>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Reference / Invoice # / Notes (Optional)"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold shrink-0 cursor-pointer"
                >
                  Save Payment
                </button>
              </div>
            </form>
          )}

          {/* Supplier Products Sold & Remaining */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-sky-600" />
              <span>Supplier Products — Sold &amp; Remaining ({supProducts.length})</span>
            </h4>
            {supProducts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No inventory products linked to this supplier yet. Select this supplier when adding or restocking products.
              </p>
            ) : (
              <div className="space-y-2">
                {supProducts.map((prod) => {
                  const hasVariants = Array.isArray(prod.variants) && prod.variants.length > 0;
                  const remainingQty = hasVariants
                    ? prod.variants!.reduce((sum, v) => sum + Number(v.quantity || 0), 0)
                    : Number(prod.quantity || 0);
                  const prodSales = allSales.filter((sale) => sale.productId === prod.id);
                  const soldQty = prodSales.reduce((sum, sale) => sum + Number(sale.quantity || 0), 0);
                  const soldRevenue = prodSales.reduce((sum, sale) => sum + Number(sale.totalPrice || 0), 0);
                  return (
                    <div
                      key={prod.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {prod.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Sold Revenue: <strong className="text-[#0E6A33] dark:text-emerald-400">{formatCurrency(soldRevenue, currency)}</strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] shrink-0">
                        <span className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-bold">
                          Sold: {roundStockQty(soldQty)} {getProductBaseUnit(prod)}
                        </span>
                        <span
                          className={`px-2 py-1 rounded-lg font-bold ${
                            remainingQty <= 0
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          Left: {roundStockQty(remainingQty)} {getProductBaseUnit(prod)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Payment History */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100">
              Payment History ({supPays.length})
            </h4>
            {supPays.length === 0 ? (
              <p className="text-xs text-slate-500">No payments recorded for this supplier yet.</p>
            ) : (
              <div className="space-y-2">
                {supPays.map((pay) => (
                  <div
                    key={pay.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {formatCurrency(pay.amount, currency)} · <span className="text-[#0E6A33] dark:text-emerald-400">{pay.paymentMethod || 'Cash'}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {pay.date}{pay.notes ? ` · ${pay.notes}` : ''}
                      </div>
                    </div>
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() => handleDeletePayment(pay.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        title="Delete payment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    const filtered = suppliers.filter((s) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.address || '').toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Suppliers Directory ({suppliers.length})</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Vendors and wholesalers supplying your stock.</p>
          </div>
          {adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                setEditingSupplierId(null);
                setSupName('');
                setSupPhone('');
                setSupEmail('');
                setSupAddress('');
                setSupNotes('');
                setShowSupplierForm(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Supplier</span>
            </button>
          )}
        </div>

        {showSupplierForm && (
          <form
            onSubmit={handleSaveSupplier}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingSupplierId ? 'Edit Supplier' : 'Add New Supplier'}
              </h4>
              <button type="button" onClick={() => setShowSupplierForm(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Supplier Name *"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                required
              />
              <PhoneInputField
                compact
                value={supPhone}
                onChange={setSupPhone}
                placeholder="Phone Number"
              />
              <input
                type="email"
                value={supEmail}
                onChange={(e) => setSupEmail(e.target.value)}
                placeholder="Email Address"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={supAddress}
                onChange={(e) => setSupAddress(e.target.value)}
                placeholder="Location / Address"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <input
              type="text"
              value={supNotes}
              onChange={(e) => setSupNotes(e.target.value)}
              placeholder="Notes (payment terms, goods supplied...)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                {editingSupplierId ? 'Save Supplier' : 'Add Supplier'}
              </button>
            </div>
          </form>
        )}

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search suppliers..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            No suppliers found. Add suppliers to link them to stock purchases and returns.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((s) => {
              const supPurchases = purchases.filter((p) => p.supplierId === s.id);
              const totalSpent = supPurchases.reduce((sum, p) => sum + Number(p.totalCost || 0), 0);
              const totalPaidOnPurchases = supPurchases.reduce(
                (sum, p) => sum + (p.amountPaid !== undefined ? Number(p.amountPaid) : Number(p.totalCost || 0)),
                0
              );
              const totalStandalonePayments = supplierPayments
                .filter((p) => p.supplierId === s.id)
                .reduce((sum, p) => sum + Number(p.amount || 0), 0);
              const totalPaid = totalPaidOnPurchases + totalStandalonePayments;
              const balanceOwed = Math.max(0, Math.round((totalSpent - totalPaid) * 100) / 100);
              return (
                <div
                  key={s.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-[#0E6A33] shrink-0" />
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{s.name}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {[s.phone, s.email, s.address].filter(Boolean).join(' · ') || 'No contact info'}
                    </div>
                    <div className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 flex flex-wrap gap-x-2">
                      <span>{supPurchases.length} purchases · {formatCurrency(totalSpent, currency)}</span>
                      {balanceOwed > 0 && (
                        <span className="text-amber-600 dark:text-amber-400">
                          · Bal: {formatCurrency(balanceOwed, currency)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      id={`btn-manage-supplier-${s.id}`}
                      onClick={() => {
                        setSupplierPayments(StorageService.getSupplierPayments());
                        setManagingSupplier(s);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Manage
                    </button>
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSupplierId(s.id);
                          setSupName(s.name);
                          setSupPhone(s.phone || '');
                          setSupEmail(s.email || '');
                          setSupAddress(s.address || '');
                          setSupNotes(s.notes || '');
                          setShowSupplierForm(true);
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSupplier(s)}
                        className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 5. STORES
  if (feature === 'stores') {
    const viewingStore = viewingStoreId ? stores.find((st) => st.id === viewingStoreId) || null : null;

    if (viewingStore) {
      const stockMap = viewingStore.stockByProduct || {};
      const storePurchases = purchases.filter((p) => {
        if (p.storeId === viewingStore.id) return true;
        if (Array.isArray(p.storeSplits) && p.storeSplits.some((sp) => sp.storeId === viewingStore.id)) return true;
        if (
          Array.isArray(p.items) &&
          p.items.some(
            (it) =>
              Array.isArray(it.allocatedToStores) &&
              it.allocatedToStores.some((sp) => sp.storeId === viewingStore.id)
          )
        ) {
          return true;
        }
        return false;
      });

      const purchasedByProduct: Record<string, number> = {};
      const productIdSet = new Set<string>(Object.keys(stockMap));
      storePurchases.forEach((p) => {
        if (Array.isArray(p.items) && p.items.length > 0) {
          p.items.forEach((it) => {
            if (!it.productId) return;
            const splits = (it.allocatedToStores || []).filter((sp) => sp.storeId === viewingStore.id);
            splits.forEach((sp) => {
              productIdSet.add(it.productId);
              const addedBase = sp.baseUnits ?? sp.quantityInUnit * (it.conversionToBase || 1);
              purchasedByProduct[it.productId] = (purchasedByProduct[it.productId] || 0) + Number(addedBase || 0);
            });
          });
        } else if (p.productId) {
          if (p.storeId === viewingStore.id) {
            productIdSet.add(p.productId);
            purchasedByProduct[p.productId] =
              (purchasedByProduct[p.productId] || 0) + Number(p.baseUnitsAdded || p.quantityInUnit * (p.conversionToBase || 1) || 0);
          } else {
            const splits = (p.storeSplits || []).filter((sp) => sp.storeId === viewingStore.id);
            splits.forEach((sp) => {
              productIdSet.add(p.productId);
              const addedBase = sp.baseUnits ?? sp.quantityInUnit * (p.conversionToBase || 1);
              purchasedByProduct[p.productId] = (purchasedByProduct[p.productId] || 0) + Number(addedBase || 0);
            });
          }
        }
      });

      const storeProducts = Array.from(productIdSet)
        .map((pid) => {
          const prod = products.find((p) => p.id === pid);
          if (!prod) return null;
          const rawQty =
            stockMap[pid] !== undefined
              ? Number(stockMap[pid])
              : purchasedByProduct[pid] !== undefined
              ? Number(purchasedByProduct[pid])
              : viewingStore.isDefault
              ? Number(prod.quantity || 0)
              : 0;
          const qty = roundStockQty(Math.max(0, rawQty));
          const costVal = roundStockQty(qty * Number(prod.costPrice || 0));
          const sellVal = roundStockQty(qty * Number(prod.sellingPrice || 0));
          const lowThreshold = getProductLowStockThreshold(prod);
          return {
            product: prod,
            qty,
            costVal,
            sellVal,
            isLow: qty <= lowThreshold,
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
        .sort((a, b) => b.qty - a.qty);

      const totalUnits = roundStockQty(storeProducts.reduce((sum, r) => sum + r.qty, 0));
      const totalCostValue = storeProducts.reduce((sum, r) => sum + r.costVal, 0);
      const totalSellValue = storeProducts.reduce((sum, r) => sum + r.sellVal, 0);
      const potentialProfit = totalSellValue - totalCostValue;
      const totalPurchasesValue = storePurchases.reduce((sum, p) => {
        if (p.storeId === viewingStore.id) return sum + Number(p.totalCost || 0);
        const splitMatch = (p.storeSplits || []).find((sp) => sp.storeId === viewingStore.id);
        if (splitMatch && p.quantityInUnit > 0) {
          return sum + Number(p.totalCost || 0) * (splitMatch.quantityInUnit / p.quantityInUnit);
        }
        return sum;
      }, 0);

      const storeTransfers = transfers.filter(
        (t) => t.fromStoreId === viewingStore.id || t.toStoreId === viewingStore.id
      );

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setViewingStoreId(null)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Stores</span>
            </button>
            {adminPerms.edit && (
              <button
                type="button"
                onClick={() => {
                  setEditingStoreId(viewingStore.id);
                  setStName(viewingStore.name);
                  setStCode(viewingStore.code || '');
                  setStBranchId(viewingStore.branchId || '');
                  setStLocation(viewingStore.location || '');
                  setStManager(viewingStore.managerName || '');
                  setStDefault(Boolean(viewingStore.isDefault));
                  setStActive(viewingStore.isActive !== false);
                  setStNotes(viewingStore.notes || '');
                  setViewingStoreId(null);
                  setShowStoreForm(true);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Store</span>
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Warehouse className="w-5 h-5 text-[#0E6A33]" />
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{viewingStore.name}</h3>
              {viewingStore.code && (
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {viewingStore.code}
                </span>
              )}
              {viewingStore.isDefault && (
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300">
                  Default
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {[
                viewingStore.branchName ? `Branch: ${viewingStore.branchName}` : '',
                viewingStore.location,
                viewingStore.managerName ? `Keeper: ${viewingStore.managerName}` : '',
              ]
                .filter(Boolean)
                .join(' · ') || 'Active store location'}
            </p>
          </div>

          {/* Analytics Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] font-bold text-slate-500">Products in Store</div>
              <div className="text-lg font-black text-slate-900 dark:text-white">{storeProducts.length}</div>
              <div className="text-[10px] text-slate-400">{totalUnits} total base units</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] font-bold text-slate-500">Stock Cost Value</div>
              <div className="text-base font-black text-slate-900 dark:text-white">
                {formatCurrency(totalCostValue, currency)}
              </div>
              <div className="text-[10px] text-slate-400">At purchase cost</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] font-bold text-slate-500">Expected Sales Value</div>
              <div className="text-base font-black text-[#0E6A33] dark:text-emerald-400">
                {formatCurrency(totalSellValue, currency)}
              </div>
              <div className="text-[10px] text-emerald-600">
                Est. Margin: {formatCurrency(potentialProfit, currency)}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] font-bold text-slate-500">Purchases Assigned</div>
              <div className="text-lg font-black text-indigo-600 dark:text-indigo-400">{storePurchases.length}</div>
              <div className="text-[10px] text-slate-400">{formatCurrency(totalPurchasesValue, currency)}</div>
            </div>
          </div>

          {/* Products in Store */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
              Products in {viewingStore.name} ({storeProducts.length})
            </h4>
            {storeProducts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center text-xs text-slate-500">
                No products or stock allocated to this store yet. Assign stock via Purchases or Stock Transfers.
              </div>
            ) : (
              <div className="space-y-2">
                {storeProducts.map(({ product, qty, costVal, sellVal, isLow }) => (
                  <div
                    key={product.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-[#0E6A33]" />
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">{product.name}</span>
                        {product.itemId && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                            #{product.itemId}
                          </span>
                        )}
                        {isLow && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-rose-50 dark:bg-rose-950/60 text-rose-600">
                            Low Stock
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        Cost: {formatCurrency(Number(product.costPrice || 0), currency)} · Sell:{' '}
                        {formatCurrency(Number(product.sellingPrice || 0), currency)} per {getProductBaseUnit(product)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-black text-slate-900 dark:text-white">
                        {qty} {getProductBaseUnit(product)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Val: {formatCurrency(sellVal, currency)} (Cost: {formatCurrency(costVal, currency)})
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Purchases Assigned to Store */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
              Purchases Assigned ({storePurchases.length})
            </h4>
            {storePurchases.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-5 text-center text-xs text-slate-500">
                No purchases recorded for this store yet.
              </div>
            ) : (
              <div className="space-y-2">
                {storePurchases.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">{p.productName}</div>
                      <div className="text-xs text-slate-500">
                        {p.quantityInUnit} {p.unitName}
                        {p.supplierName ? ` · Supplier: ${p.supplierName}` : ''}
                        {p.date ? ` · ${p.date}` : ''}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-black text-[#0E6A33] dark:text-emerald-400">
                        {formatCurrency(Number(p.totalCost || 0), currency)}
                      </div>
                      {p.status && (
                        <span className="text-[10px] font-bold text-slate-500">{p.status}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stock Transfers History for Store */}
          {storeTransfers.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
                Stock Transfers ({storeTransfers.length})
              </h4>
              <div className="space-y-2">
                {storeTransfers.map((t) => {
                  const isIncoming = t.toStoreId === viewingStore.id;
                  return (
                    <div
                      key={t.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-extrabold text-slate-900 dark:text-white">{t.productName}</span>
                        <div className="text-slate-500">
                          {t.referenceNumber} · {t.fromStoreName} &rarr; {t.toStoreName} · {t.date}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`font-black ${isIncoming ? 'text-[#0E6A33]' : 'text-orange-600'}`}>
                          {isIncoming ? '+' : '-'}
                          {t.quantityInUnit} {t.unitName}
                        </span>
                        <div className="text-[10px] text-slate-500">{t.status}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Stores &amp; Warehouses ({stores.length})</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Organize storage rooms, shelves, and branch stockrooms.</p>
          </div>
          {adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                const currentBranchId = StorageService.getActiveBranchId();
                setEditingStoreId(null);
                setStName('');
                setStCode('');
                setStBranchId(currentBranchId && currentBranchId !== 'main' && currentBranchId !== 'all' ? currentBranchId : '');
                setStLocation('');
                setStManager('');
                setStDefault(false);
                setStActive(true);
                setStNotes('');
                setShowStoreForm(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Store</span>
            </button>
          )}
        </div>

        {showStoreForm && (
          <form
            onSubmit={handleSaveStore}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingStoreId ? 'Edit Store / Warehouse' : 'New Store / Warehouse'}
              </h4>
              <button type="button" onClick={() => setShowStoreForm(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={stName}
                onChange={(e) => setStName(e.target.value)}
                placeholder="Store Name *"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                required
              />
              <input
                type="text"
                value={stCode}
                onChange={(e) => setStCode(e.target.value)}
                placeholder="Store Code (e.g. WH-01)"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <select
                value={stBranchId}
                onChange={(e) => setStBranchId(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              >
                <option value="">Main Branch (Current)</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={stLocation}
                onChange={(e) => setStLocation(e.target.value)}
                placeholder="Location"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={stManager}
                onChange={(e) => setStManager(e.target.value)}
                placeholder="Storekeeper / Manager"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={stDefault} onChange={(e) => setStDefault(e.target.checked)} />
                  <span>Default Store</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={stActive} onChange={(e) => setStActive(e.target.checked)} />
                  <span>Active</span>
                </label>
              </div>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                {editingStoreId ? 'Save Store' : 'Create Store'}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2.5">
          {stores.map((s) => {
            const trackedCount = Object.keys(s.stockByProduct || {}).length;
            return (
              <div
                key={s.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Warehouse className="w-4 h-4 text-[#0E6A33]" />
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">{s.name}</span>
                    {s.code && (
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {s.code}
                      </span>
                    )}
                    {s.isDefault && (
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {[s.branchName ? `Branch: ${s.branchName}` : '', s.location, s.managerName ? `Keeper: ${s.managerName}` : '']
                      .filter(Boolean)
                      .join(' · ') || 'Active store location'}
                  </div>
                  {trackedCount > 0 && (
                    <div className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400">
                      {trackedCount} product allocation(s) tracked
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewingStoreId(s.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View</span>
                  </button>
                  {adminPerms.edit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStoreId(s.id);
                        setStName(s.name);
                        setStCode(s.code || '');
                        setStBranchId(s.branchId || '');
                        setStLocation(s.location || '');
                        setStManager(s.managerName || '');
                        setStDefault(Boolean(s.isDefault));
                        setStActive(s.isActive !== false);
                        setStNotes(s.notes || '');
                        setShowStoreForm(true);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {adminPerms.delete && !s.isDefault && (
                    <button
                      type="button"
                      onClick={() => {
                        StorageService.deleteStore(s.id);
                        reloadAll();
                        showToast(`Deleted store "${s.name}".`);
                      }}
                      className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 6. STOCK TRANSFERS
  if (feature === 'stock_transfers') {
    const draftTransfers = transfers.filter((t) => t.status === 'Draft');
    const activeTransfers = transfers.filter((t) => t.status === 'Pending' || t.status === 'In Transit');
    const completedTransfers = transfers.filter((t) => t.status === 'Completed' || t.status === 'Cancelled');
    const visibleTransfers =
      transferTab === 'drafts'
        ? draftTransfers
        : transferTab === 'active'
        ? activeTransfers
        : transferTab === 'completed'
        ? completedTransfers
        : transfers;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Stock Transfers ({transfers.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Move inventory between branches, stores, and warehouses, or save transfers as drafts.
            </p>
          </div>
          {adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                setEditingTransferId(null);
                if (!trProductId && products[0]) {
                  setTrProductId(products[0].id);
                  const norm = normalizeProductUnits(products[0]);
                  const baseCfg = norm.unitConfigs.find((u) => u.isBase) || norm.unitConfigs[0];
                  setTrUnitId(baseCfg?.id || '');
                }
                if (!trFromBranchId && branches[0]) setTrFromBranchId(branches[0].id);
                if (!trToBranchId && (branches[1] || branches[0])) setTrToBranchId((branches[1] || branches[0]).id);
                if (!trFromStoreId && stores[0]) setTrFromStoreId(stores[0].id);
                if (!trToStoreId && stores[1]) setTrToStoreId(stores[1].id);
                setTrStatus('Completed');
                setShowTransferForm((v) => !v);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>New Transfer</span>
            </button>
          )}
        </div>

        {/* Status & Draft Tabs */}
        <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl">
          {([
            { id: 'all', label: `All (${transfers.length})` },
            { id: 'drafts', label: `Drafts (${draftTransfers.length})` },
            { id: 'active', label: `Active (${activeTransfers.length})` },
            { id: 'completed', label: `Done (${completedTransfers.length})` },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTransferTab(tab.id)}
              className={`py-2 px-1 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                transferTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {stores.length < 2 && branches.length < 2 && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-3 text-xs text-amber-800 dark:text-amber-300">
            Tip: Add a second branch or store so you can transfer stock between two locations.
          </div>
        )}

        {showTransferForm && (
          <form
            onSubmit={handleCreateTransfer}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingTransferId ? 'Edit Stock Transfer' : 'Create Stock Transfer'}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setShowTransferForm(false);
                  setEditingTransferId(null);
                }}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={trProductId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setTrProductId(pid);
                  const prod = products.find((p) => p.id === pid);
                  if (prod) {
                    const norm = normalizeProductUnits(prod);
                    const baseCfg = norm.unitConfigs.find((u) => u.isBase) || norm.unitConfigs[0];
                    setTrUnitId(baseCfg?.id || '');
                  }
                }}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                required
              >
                <option value="">-- Select Product --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatInventoryStockLabel(p, 'both')})
                  </option>
                ))}
              </select>
              <select
                value={trSelectedUnit?.id || ''}
                onChange={(e) => setTrUnitId(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              >
                {trUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitName} (x{u.conversionToBase})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0.01"
                step="any"
                value={trQty}
                onChange={(e) => setTrQty(e.target.value)}
                placeholder="Quantity *"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                required
              />
            </div>

            {/* From Branch / To Branch */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">From Branch</label>
                <select
                  value={trFromBranchId}
                  onChange={(e) => setTrFromBranchId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">-- Source Branch --</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">To Branch</label>
                <select
                  value={trToBranchId}
                  onChange={(e) => setTrToBranchId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">-- Destination Branch --</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* From Store / To Store / Status */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">From Store</label>
                <select
                  value={trFromStoreId}
                  onChange={(e) => setTrFromStoreId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  required
                >
                  <option value="">-- Source Store --</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">To Store</label>
                <select
                  value={trToStoreId}
                  onChange={(e) => setTrToStoreId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  required
                >
                  <option value="">-- Destination Store --</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Status</label>
                <select
                  value={trStatus}
                  onChange={(e) => setTrStatus(e.target.value as StockTransferStatus)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="Draft">Draft</option>
                  <option value="Pending">Pending</option>
                  <option value="In Transit">In Transit</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="date"
                value={trDate}
                onChange={(e) => setTrDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={trNotes}
                onChange={(e) => setTrNotes(e.target.value)}
                placeholder="Notes / driver / dispatch ref"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => submitTransfer('Draft')}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Save as Draft</span>
              </button>
              <button
                type="button"
                onClick={() => submitTransfer('Completed')}
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Complete Transfer</span>
              </button>
            </div>
          </form>
        )}

        {visibleTransfers.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            {transferTab === 'drafts'
              ? 'No draft stock transfers saved yet.'
              : 'No stock transfers recorded in this section yet.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleTransfers.map((t) => (
              <div
                key={t.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black text-slate-500">{t.referenceNumber}</span>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">{t.productName}</span>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                        t.status === 'Completed'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : t.status === 'Draft'
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          : t.status === 'Cancelled'
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  {(t.fromBranchName || t.toBranchName) && (
                    <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                      Branch: {t.fromBranchName || 'Default'} &rarr; {t.toBranchName || 'Default'}
                    </div>
                  )}
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-semibold">
                    {t.quantityInUnit} {t.unitName} · {t.fromStoreName} &rarr; {t.toStoreName} · {t.date}
                  </div>
                  {t.notes && <div className="text-[11px] text-slate-400 italic">{t.notes}</div>}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {adminPerms.edit && t.status === 'Draft' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTransferId(t.id);
                        setTrProductId(t.productId);
                        const prod = products.find((p) => p.id === t.productId);
                        if (prod) {
                          const norm = normalizeProductUnits(prod);
                          const unitMatch = norm.unitConfigs.find((u) => u.unitName === t.unitName) || norm.unitConfigs[0];
                          setTrUnitId(unitMatch?.id || '');
                        }
                        setTrQty(String(t.quantityInUnit));
                        setTrFromBranchId(t.fromBranchId || '');
                        setTrToBranchId(t.toBranchId || '');
                        setTrFromStoreId(t.fromStoreId || '');
                        setTrToStoreId(t.toStoreId || '');
                        setTrStatus(t.status);
                        setTrDate(t.date);
                        setTrNotes(t.notes || '');
                        setShowTransferForm(true);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                      title="Edit draft"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {adminPerms.edit && t.status !== 'Completed' && t.status !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={() => {
                        StorageService.updateStockTransferStatus(t.id, 'Completed');
                        reloadAll();
                        showToast(`Transfer ${t.referenceNumber} completed.`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0E6A33] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Complete
                    </button>
                  )}
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() => {
                        StorageService.deleteStockTransfer(t.id);
                        reloadAll();
                      }}
                      className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 7. STOCK ADJUSTMENT
  if (feature === 'stock_adjustment') {
    const adjustmentHistory = movements.filter((m) =>
      ['adjustment', 'damage', 'loss', 'return'].includes(m.type)
    );
    const previewQty = Number(adjQty) || 0;
    const conv = adjSelectedUnit?.conversionToBase || 1;
    const baseDelta =
      adjMode === 'add'
        ? toBaseUnits(previewQty, conv)
        : adjMode === 'set'
        ? toBaseUnits(previewQty, conv) - (adjSelectedProduct?.quantity || 0)
        : -toBaseUnits(previewQty, conv);
    const afterBase = adjSelectedProduct ? roundStockQty((adjSelectedProduct.quantity || 0) + baseDelta) : 0;

    return (
      <div className="space-y-4">
        {(adminPerms.add || adminPerms.edit) && (
          <form
            onSubmit={handleApplyAdjustment}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#0E6A33]" />
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">Apply Stock Adjustment</h4>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {([
                { id: 'add', label: '+ Add Stock' },
                { id: 'deduct', label: '- Deduct' },
                { id: 'set', label: '= Set Exact' },
                { id: 'damage', label: 'Damaged' },
                { id: 'loss', label: 'Lost' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAdjMode(m.id)}
                  className={`py-2 px-2 rounded-xl border text-xs font-extrabold cursor-pointer ${
                    adjMode === m.id
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={adjProductId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setAdjProductId(pid);
                  setAdjBatchId('');
                  const prod = products.find((p) => p.id === pid);
                  if (prod) {
                    const norm = normalizeProductUnits(prod);
                    const baseCfg = norm.unitConfigs.find((u) => u.isBase) || norm.unitConfigs[0];
                    setAdjUnitId(baseCfg?.id || '');
                  }
                }}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                required
              >
                <option value="">-- Select Product --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatInventoryStockLabel(p, 'both')})
                  </option>
                ))}
              </select>

              <select
                value={adjSelectedUnit?.id || ''}
                onChange={(e) => setAdjUnitId(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              >
                {adjUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitName} (x{u.conversionToBase})
                  </option>
                ))}
              </select>

              <input
                type="number"
                min={adjMode === 'set' ? '0' : '0.01'}
                step="any"
                value={adjQty}
                onChange={(e) => setAdjQty(e.target.value)}
                placeholder="Quantity *"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                required
              />
            </div>

            {adjSelectedProduct && Array.isArray(adjSelectedProduct.batches) && adjSelectedProduct.batches.length > 0 && (
              <select
                value={adjBatchId}
                onChange={(e) => setAdjBatchId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              >
                <option value="">Auto-select batch (FEFO)</option>
                {adjSelectedProduct.batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    Batch {b.batchNumber || 'Unnumbered'} · Remaining: {b.remainingQuantityBase}{' '}
                    {getProductBaseUnit(adjSelectedProduct)}
                    {b.expiryDate ? ` · Exp ${b.expiryDate}` : ''}
                  </option>
                ))}
              </select>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Reason (e.g. Physical stock count, breakage...)"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="date"
                value={adjDate}
                onChange={(e) => setAdjDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            {adjSelectedProduct && (
              <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>
                  Current: {formatInventoryStockLabel(adjSelectedProduct, 'both')}
                </span>
                <span className="text-[#0E6A33] dark:text-emerald-400">
                  After: {afterBase} {getProductBaseUnit(adjSelectedProduct)}
                </span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                Apply Adjustment
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
            Recent Adjustments ({adjustmentHistory.length})
          </h4>
          {adjustmentHistory.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center text-xs text-slate-500">
              No stock adjustments recorded yet.
            </div>
          ) : (
            adjustmentHistory.slice(0, 60).map((m) => (
              <div
                key={m.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{m.productName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {m.reason || m.type} · {m.date}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`text-sm font-black ${
                      m.baseDelta >= 0 ? 'text-[#0E6A33] dark:text-emerald-400' : 'text-rose-600'
                    }`}
                  >
                    {m.baseDelta >= 0 ? '+' : ''}
                    {m.baseDelta}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {m.stockBeforeBase} &rarr; {m.stockAfterBase}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // 8. RETURNED ITEMS
  const totalRefund = returnsList.reduce((sum, r) => sum + Number(r.refundAmount || 0), 0);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Returned Items ({returnsList.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Total Refunds / Credits: <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalRefund, currency)}</strong>
          </p>
        </div>
        {adminPerms.add && (
          <button
            type="button"
            onClick={() => {
              if (!retProductId && products[0]) {
                setRetProductId(products[0].id);
                const norm = normalizeProductUnits(products[0]);
                const baseCfg = norm.unitConfigs.find((u) => u.isBase) || norm.unitConfigs[0];
                setRetUnitId(baseCfg?.id || '');
              }
              setShowReturnForm((v) => !v);
            }}
            className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Record Return</span>
          </button>
        )}
      </div>

      {showReturnForm && (
        <form
          onSubmit={handleRecordReturn}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">Record Returned Item</h4>
            <button type="button" onClick={() => setShowReturnForm(false)} className="p-1 text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRetType('customer_return')}
              className={`py-2 px-3 rounded-xl border text-xs font-extrabold cursor-pointer ${
                retType === 'customer_return'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-[#0E6A33] text-[#0E6A33] dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              Customer Return
            </button>
            <button
              type="button"
              onClick={() => setRetType('supplier_return')}
              className={`py-2 px-3 rounded-xl border text-xs font-extrabold cursor-pointer ${
                retType === 'supplier_return'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-[#0E6A33] text-[#0E6A33] dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              Return to Supplier
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={retProductId}
              onChange={(e) => {
                const pid = e.target.value;
                setRetProductId(pid);
                const prod = products.find((p) => p.id === pid);
                if (prod) {
                  const norm = normalizeProductUnits(prod);
                  const baseCfg = norm.unitConfigs.find((u) => u.isBase) || norm.unitConfigs[0];
                  setRetUnitId(baseCfg?.id || '');
                }
              }}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              required
            >
              <option value="">-- Select Product --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={retSelectedUnit?.id || ''}
              onChange={(e) => setRetUnitId(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            >
              {retUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.unitName}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0.01"
              step="any"
              value={retQty}
              onChange={(e) => setRetQty(e.target.value)}
              placeholder="Quantity *"
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={retCondition}
              onChange={(e) => setRetCondition(e.target.value as 'good' | 'damaged' | 'expired')}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            >
              <option value="good">Condition: Good</option>
              <option value="damaged">Condition: Damaged</option>
              <option value="expired">Condition: Expired</option>
            </select>
            <input
              type="text"
              value={retParty}
              onChange={(e) => setRetParty(e.target.value)}
              placeholder={retType === 'customer_return' ? 'Customer Name' : 'Supplier Name'}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min="0"
              step="any"
              value={retRefund}
              onChange={(e) => setRetRefund(e.target.value)}
              placeholder={`Refund / Credit (${currency})`}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={retReason}
              onChange={(e) => setRetReason(e.target.value)}
              placeholder="Reason for return"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="date"
              value={retDate}
              onChange={(e) => setRetDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>

          {retType === 'customer_return' && retCondition === 'good' && (
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input type="checkbox" checked={retRestock} onChange={(e) => setRetRestock(e.target.checked)} />
              <span>Add returned quantity back into sellable stock</span>
            </label>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
            >
              Save Return
            </button>
          </div>
        </form>
      )}

      {returnsList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
          No returned items logged yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {returnsList.map((r) => (
            <div
              key={r.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">{r.productName}</span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      r.returnType === 'customer_return'
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {r.returnType === 'customer_return' ? 'Customer Return' : 'Supplier Return'}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                    {r.condition}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {r.quantityInUnit} {r.unitName} · {r.date}
                  {r.partyName ? ` · ${r.partyName}` : ''}
                  {r.reason ? ` · ${r.reason}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {r.refundAmount !== undefined && (
                  <span className="text-xs font-black text-rose-600">{formatCurrency(r.refundAmount, currency)}</span>
                )}
                {adminPerms.delete && (
                  <button
                    type="button"
                    onClick={() => {
                      StorageService.deleteReturnedItem(r.id);
                      reloadAll();
                    }}
                    className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
