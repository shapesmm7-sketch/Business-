import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Check,
  Edit3,
  Lock,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Sliders,
  Trash2,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import {
  AdminCrudPermissions,
  BusinessBranch,
  BusinessStore,
  InventoryProduct,
  MoreFeatureKey,
  ReturnedItemRecord,
  StockMovement,
  StockPurchase,
  StockTransferRecord,
  StockTransferStatus,
  Supplier,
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
  roundCurrency,
  roundStockQty,
  toBaseUnits,
} from '../utils/unitConversion';
import { PharmacyBatchExpirySection } from './PharmacyBatchExpirySection';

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

  // ==================== 1. PURCHASES STATE ====================
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [pProductId, setPProductId] = useState('');
  const [pUnitId, setPUnitId] = useState('');
  const [pQty, setPQty] = useState('1');
  const [pUnitCost, setPUnitCost] = useState('');
  const [pSupplierId, setPSupplierId] = useState('');
  const [pDestination, setPDestination] = useState<'stock' | 'store' | 'split'>('stock');
  const [pStoreId, setPStoreId] = useState('');
  const [pStockSplitQty, setPStockSplitQty] = useState('0');
  const [pStoreSplits, setPStoreSplits] = useState<Array<{ id: string; storeId: string; quantity: string }>>([]);
  const [pDate, setPDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pBatchNumber, setPBatchNumber] = useState('');
  const [pMfgDate, setPMfgDate] = useState('');
  const [pExpDate, setPExpDate] = useState('');
  const [pNotes, setPNotes] = useState('');

  const pSelectedProduct = useMemo(() => products.find((p) => p.id === pProductId) || null, [products, pProductId]);
  const pUnits = useMemo(() => (pSelectedProduct ? normalizeProductUnits(pSelectedProduct).unitConfigs : []), [pSelectedProduct]);
  const pSelectedUnit = useMemo(() => pUnits.find((u) => u.id === pUnitId) || pUnits[0] || null, [pUnits, pUnitId]);

  // ==================== 2. STOCK LEVELS STATE ====================
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [editingThresholdId, setEditingThresholdId] = useState<string | null>(null);
  const [thresholdDraft, setThresholdDraft] = useState('');

  // ==================== 3. BRANCHES STATE ====================
  const [showBranchForm, setShowBranchForm] = useState(false);
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [brName, setBrName] = useState('');
  const [brLocation, setBrLocation] = useState('');
  const [brPhone, setBrPhone] = useState('');
  const [brAddress, setBrAddress] = useState('');
  const [brActive, setBrActive] = useState(true);
  const [brDefault, setBrDefault] = useState(false);

  // ==================== 4. SUPPLIERS STATE ====================
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supNotes, setSupNotes] = useState('');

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

  // ==================== 6. STOCK TRANSFERS STATE ====================
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [trProductId, setTrProductId] = useState('');
  const [trUnitId, setTrUnitId] = useState('');
  const [trQty, setTrQty] = useState('1');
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

  const handleAddNewStorePrompt = (onStoreCreated?: (storeId: string) => void) => {
    const name = window.prompt('Enter new Store / Warehouse name:');
    if (!name || !name.trim()) return;
    const code = window.prompt('Optional Store Code (e.g. WH-01):') || '';
    const newStore = StorageService.saveStore({
      name: name.trim(),
      code: code.trim().toUpperCase() || undefined,
      branchId: branches[0]?.id || undefined,
      isDefault: false,
      isActive: true,
    });
    reloadAll();
    showToast(`Store "${newStore.name}" created.`);
    if (onStoreCreated) onStoreCreated(newStore.id);
  };

  const handleRecordPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPerms.add) {
      showToast('Your admin role does not allow adding purchases.');
      return;
    }
    if (!pSelectedProduct || !pSelectedUnit) {
      showToast('Please select a product.');
      return;
    }
    const qty = Number(pQty);
    const unitCost = Number(pUnitCost || 0);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Enter a valid quantity.');
      return;
    }

    let finalStoreId: string | undefined = undefined;
    let finalStoreName: string | undefined = undefined;
    let finalStockQty: number | undefined = undefined;
    let finalSplits: Array<{ storeId: string; storeName: string; quantityInUnit: number }> | undefined = undefined;

    if (pDestination === 'store') {
      if (!pStoreId) {
        showToast('Please select a store to send purchased goods to.');
        return;
      }
      const st = stores.find((s) => s.id === pStoreId);
      finalStoreId = st?.id;
      finalStoreName = st?.name;
    } else if (pDestination === 'split') {
      const stockPart = Math.max(0, Number(pStockSplitQty) || 0);
      const splitList = pStoreSplits.map((s) => ({
        storeId: s.storeId,
        storeName: stores.find((st) => st.id === s.storeId)?.name || 'Store',
        quantityInUnit: Math.max(0, Number(s.quantity) || 0),
      }));

      for (const sp of splitList) {
        if (!sp.storeId) {
          showToast('Please select a store for each split row.');
          return;
        }
        if (sp.quantityInUnit <= 0) {
          showToast('Each store allocation quantity must be greater than 0.');
          return;
        }
      }

      const totalSplitStores = splitList.reduce((sum, s) => sum + s.quantityInUnit, 0);
      const totalAllocated = Math.round((stockPart + totalSplitStores) * 10000) / 10000;
      const targetTotal = Math.round(qty * 10000) / 10000;

      if (totalAllocated !== targetTotal) {
        showToast(
          `Allocated ${totalAllocated} ${pSelectedUnit.unitName} (${stockPart} Stock + ${totalSplitStores} Stores). Must equal total purchase of ${targetTotal} ${pSelectedUnit.unitName}.`
        );
        return;
      }

      finalStockQty = stockPart;
      finalSplits = splitList;
    }

    const sup = suppliers.find((s) => s.id === pSupplierId);
    const res = StorageService.recordStockPurchase({
      productId: pSelectedProduct.id,
      supplierId: sup?.id,
      supplierName: sup?.name,
      destinationType: pDestination,
      storeId: finalStoreId,
      storeName: finalStoreName,
      stockQuantityInUnit: finalStockQty,
      storeSplits: finalSplits,
      unitId: pSelectedUnit.id,
      unitName: pSelectedUnit.unitName,
      quantityInUnit: qty,
      conversionToBase: pSelectedUnit.conversionToBase,
      unitCost,
      batchNumber: pBatchNumber.trim() || undefined,
      manufacturingDate: pMfgDate || undefined,
      date: pDate,
      notes: pNotes.trim() || undefined,
    });
    if (!res.success) {
      showToast(res.error || 'Could not record purchase.');
      return;
    }
    const destSummary =
      pDestination === 'store'
        ? ` -> ${finalStoreName}`
        : pDestination === 'split'
        ? ` -> Split (Stock & ${finalSplits?.length || 0} Stores)`
        : ' -> Stock';

    StorageService.logActivity({
      module: 'Purchases',
      action: 'added',
      summary: `Purchased ${qty} ${pSelectedUnit.unitName} of ${pSelectedProduct.name}${destSummary} (${formatCurrency(roundCurrency(qty * unitCost), currency)})`,
    });
    setShowPurchaseForm(false);
    setPQty('1');
    setPDestination('stock');
    setPStoreId('');
    setPStockSplitQty('0');
    setPStoreSplits([]);
    setPBatchNumber('');
    setPMfgDate('');
    setPExpDate('');
    setPNotes('');
    reloadAll();
    showToast('Purchase recorded and stock updated.');
  };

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
    if (!brName.trim()) {
      showToast('Branch name is required.');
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
      isDefault: brDefault,
      isActive: brActive,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    StorageService.saveBranch(branch);
    if (StorageService.getAuthSession()?.sessionToken) {
      CloudflareService.saveBranchToD1(branch).catch(() => {});
    }
    StorageService.logActivity({
      module: 'Branches',
      action: editingBranchId ? 'edited' : 'added',
      summary: `${editingBranchId ? 'Updated' : 'Created'} branch "${branch.name}"`,
    });
    setShowBranchForm(false);
    setEditingBranchId(null);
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
    const br = branches.find((b) => b.id === stBranchId);
    StorageService.saveStore({
      id: editingStoreId || undefined,
      name: stName.trim(),
      code: stCode.trim().toUpperCase() || undefined,
      branchId: br?.id || undefined,
      branchName: br?.name || undefined,
      location: stLocation.trim() || undefined,
      managerName: stManager.trim() || undefined,
      isDefault: stDefault,
      isActive: stActive,
      notes: stNotes.trim() || undefined,
    });
    setShowStoreForm(false);
    setEditingStoreId(null);
    reloadAll();
    showToast(editingStoreId ? 'Store updated.' : 'Store created.');
  };

  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPerms.add) {
      showToast('Your admin role does not allow creating stock transfers.');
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
    const res = StorageService.createStockTransfer({
      productId: trSelectedProduct.id,
      unitName: trSelectedUnit.unitName,
      quantityInUnit: Number(trQty),
      conversionToBase: trSelectedUnit.conversionToBase,
      fromStoreId: fromStore.id,
      fromStoreName: fromStore.name,
      toStoreId: toStore.id,
      toStoreName: toStore.name,
      status: trStatus,
      date: trDate,
      notes: trNotes.trim() || undefined,
    });
    if (!res.success) {
      showToast(res.error || 'Transfer failed.');
      return;
    }
    setShowTransferForm(false);
    setTrQty('1');
    setTrNotes('');
    reloadAll();
    showToast(`Transfer ${res.transfer?.referenceNumber} recorded.`);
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
    const filtered = purchases.filter((p) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        p.productName.toLowerCase().includes(q) ||
        (p.supplierName || '').toLowerCase().includes(q) ||
        (p.batchNumber || '').toLowerCase().includes(q)
      );
    });
    const totalSpend = filtered.reduce((sum, p) => sum + Number(p.totalCost || 0), 0);

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Total Purchases</div>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">{filtered.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Purchase Spend</div>
            <div className="text-lg font-black text-[#0E6A33] dark:text-emerald-400 mt-0.5">
              {formatCurrency(totalSpend, currency)}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase">Suppliers</div>
              <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">{suppliers.length}</div>
            </div>
            {adminPerms.add && (
              <button
                type="button"
                onClick={() => {
                  if (!pProductId && products[0]) {
                    setPProductId(products[0].id);
                    const norm = normalizeProductUnits(products[0]);
                    const u =
                      norm.unitConfigs.find(
                        (uc) => uc.unitName.toLowerCase() === norm.purchaseUnit.toLowerCase()
                      ) || norm.unitConfigs[0];
                    setPUnitId(u?.id || '');
                    setPUnitCost(String(u?.purchasePrice || products[0].purchaseUnitCost || products[0].costPrice || 0));
                  }
                  setShowPurchaseForm((v) => !v);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Purchase</span>
              </button>
            )}
          </div>
        </div>

        {showPurchaseForm && (
          <form
            onSubmit={handleRecordPurchase}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">Record Stock Purchase</h4>
              <button type="button" onClick={() => setShowPurchaseForm(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Product *</label>
                <select
                  value={pProductId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    if (pid === 'add_new_product') {
                      const name = window.prompt('Enter new product name:');
                      if (name && name.trim()) {
                        const newId = `prod-${Date.now()}`;
                        const newProd: InventoryProduct = {
                          id: newId,
                          itemId: `SKU-${Date.now().toString().slice(-4)}`,
                          name: name.trim(),
                          quantity: 0,
                          costPrice: 0,
                          sellingPrice: 0,
                          taxPercent: 0,
                          unit: 'pcs',
                          baseUnit: 'pcs',
                          purchaseUnit: 'pcs',
                          purchaseConversion: 1,
                          multiUnitEnabled: false,
                          unitConfigs: [{ id: `uc-${Date.now()}`, unitName: 'pcs', conversionToBase: 1, purchasePrice: 0, sellingPrice: 0 }],
                          createdAt: new Date().toISOString(),
                          updatedAt: new Date().toISOString(),
                        };
                        StorageService.saveInventoryProduct(newProd);
                        reloadAll();
                        setPProductId(newId);
                        setPUnitId(newProd.unitConfigs[0].id);
                        setPUnitCost('0');
                      }
                      return;
                    }
                    setPProductId(pid);
                    const prod = products.find((item) => item.id === pid);
                    if (prod) {
                      const norm = normalizeProductUnits(prod);
                      const u =
                        norm.unitConfigs.find(
                          (uc) => uc.unitName.toLowerCase() === norm.purchaseUnit.toLowerCase()
                        ) || norm.unitConfigs[0];
                      setPUnitId(u?.id || '');
                      setPUnitCost(String(u?.purchasePrice || prod.purchaseUnitCost || prod.costPrice || 0));
                    }
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  required
                >
                  <option value="">-- Select Product --</option>
                  <option value="add_new_product" className="font-bold text-emerald-600 dark:text-emerald-400">➕ Add New Product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatInventoryStockLabel(p, 'both')})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Supplier (Optional)</label>
                <select
                  value={pSupplierId}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'add_new_supplier') {
                      const supNameInput = window.prompt('Enter new supplier name:');
                      if (supNameInput && supNameInput.trim()) {
                        const newSupId = `sup-${Date.now()}`;
                        StorageService.saveSupplier({
                          id: newSupId,
                          name: supNameInput.trim(),
                        });
                        reloadAll();
                        setPSupplierId(newSupId);
                      }
                      return;
                    }
                    setPSupplierId(val);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">-- Direct / Walk-in --</option>
                  <option value="add_new_supplier" className="font-bold text-emerald-600 dark:text-emerald-400">➕ Add New Supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Unit</label>
                <select
                  value={pSelectedUnit?.id || ''}
                  onChange={(e) => {
                    setPUnitId(e.target.value);
                    const u = pUnits.find((item) => item.id === e.target.value);
                    if (u && u.purchasePrice) setPUnitCost(String(u.purchasePrice));
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  {pUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unitName} (x{u.conversionToBase})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Quantity *</label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={pQty}
                  onChange={(e) => setPQty(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Cost Price (Each) ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={pUnitCost}
                  onChange={(e) => setPUnitCost(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Date</label>
                <input
                  type="date"
                  value={pDate}
                  onChange={(e) => setPDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* WHERE PRODUCTS GO */}
            <div className="space-y-2 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                <span>Where should products go?</span>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {pDestination === 'stock' ? 'Main Stock' : pDestination === 'store' ? 'Specific Store' : 'Split Allocation'}
                </span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPDestination('stock')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-extrabold flex flex-col sm:flex-row items-center justify-center gap-1.5 transition cursor-pointer border ${
                    pDestination === 'stock'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Warehouse className="w-4 h-4 shrink-0" />
                  <span>Add to Stock</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPDestination('store');
                    if (!pStoreId && stores[0]) setPStoreId(stores[0].id);
                  }}
                  className={`py-2 px-2.5 rounded-xl text-xs font-extrabold flex flex-col sm:flex-row items-center justify-center gap-1.5 transition cursor-pointer border ${
                    pDestination === 'store'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>Send to Store</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPDestination('split');
                    if (pStoreSplits.length === 0) {
                      const firstStore = stores[0];
                      const half = Math.floor(Number(pQty) / 2) || 0;
                      setPStockSplitQty(String(half));
                      if (firstStore) {
                        setPStoreSplits([{ id: `sp-${Date.now()}`, storeId: firstStore.id, quantity: String(Number(pQty) - half) }]);
                      }
                    }
                  }}
                  className={`py-2 px-2.5 rounded-xl text-xs font-extrabold flex flex-col sm:flex-row items-center justify-center gap-1.5 transition cursor-pointer border ${
                    pDestination === 'split'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <ArrowLeftRight className="w-4 h-4 shrink-0" />
                  <span>Split Stock & Stores</span>
                </button>
              </div>

              {/* DESTINATION: SEND TO STORE */}
              {pDestination === 'store' && (
                <div className="pt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                    <label>Select Destination Store *</label>
                    <button
                      type="button"
                      onClick={() => handleAddNewStorePrompt((newId) => setPStoreId(newId))}
                      className="text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New Store</span>
                    </button>
                  </div>
                  <select
                    value={pStoreId}
                    onChange={(e) => {
                      if (e.target.value === 'add_new_store') {
                        handleAddNewStorePrompt((newId) => setPStoreId(newId));
                        return;
                      }
                      setPStoreId(e.target.value);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    required
                  >
                    <option value="">-- Select Store --</option>
                    <option value="add_new_store" className="font-bold text-emerald-600 dark:text-emerald-400">➕ Add New Store...</option>
                    {stores.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} {st.code ? `(${st.code})` : ''} {st.isDefault ? '· Default' : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    All {pQty} {pSelectedUnit?.unitName || 'units'} will be sent directly to this store.
                  </p>
                </div>
              )}

              {/* DESTINATION: SPLIT STOCK & STORES */}
              {pDestination === 'split' && (
                <div className="pt-2 space-y-3">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Warehouse className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Quantity to Main Stock</span>
                      </label>
                      <span className="text-[11px] font-bold text-slate-500">
                        {pSelectedUnit?.unitName}
                      </span>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={pStockSplitQty}
                      onChange={(e) => setPStockSplitQty(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white font-bold"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                        Allocations to Stores ({pStoreSplits.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const unusedStore = stores.find((s) => !pStoreSplits.some((ps) => ps.storeId === s.id)) || stores[0];
                          setPStoreSplits((prev) => [
                            ...prev,
                            { id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`, storeId: unusedStore?.id || '', quantity: '0' },
                          ]);
                        }}
                        className="text-xs font-extrabold text-[#0E6A33] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Store Split</span>
                      </button>
                    </div>

                    {pStoreSplits.map((sp, idx) => (
                      <div
                        key={sp.id}
                        className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-wrap sm:flex-nowrap items-center gap-2"
                      >
                        <div className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-black flex items-center justify-center shrink-0">
                          #{idx + 1}
                        </div>
                        <select
                          value={sp.storeId}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'add_new_store') {
                              handleAddNewStorePrompt((newId) => {
                                setPStoreSplits((prev) =>
                                  prev.map((item) => (item.id === sp.id ? { ...item, storeId: newId } : item))
                                );
                              });
                              return;
                            }
                            setPStoreSplits((prev) =>
                              prev.map((item) => (item.id === sp.id ? { ...item, storeId: val } : item))
                            );
                          }}
                          className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        >
                          <option value="">-- Choose Store --</option>
                          <option value="add_new_store" className="font-bold text-emerald-600 dark:text-emerald-400">➕ Add New Store...</option>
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
                            step="any"
                            value={sp.quantity}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPStoreSplits((prev) =>
                                prev.map((item) => (item.id === sp.id ? { ...item, quantity: val } : item))
                              );
                            }}
                            placeholder="Qty"
                            className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white font-bold text-right"
                          />
                          <span className="text-[11px] font-bold text-slate-500 w-10 truncate">
                            {pSelectedUnit?.unitName}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPStoreSplits((prev) => prev.filter((item) => item.id !== sp.id))}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                            title="Remove Store Split"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {/* SPLIT BALANCE BAR */}
                    {(() => {
                      const totalPurchased = Number(pQty) || 0;
                      const stockVal = Number(pStockSplitQty) || 0;
                      const storesVal = pStoreSplits.reduce((acc, s) => acc + (Number(s.quantity) || 0), 0);
                      const allocatedSum = Math.round((stockVal + storesVal) * 1000) / 1000;
                      const diff = Math.round((totalPurchased - allocatedSum) * 1000) / 1000;
                      const isBalanced = Math.abs(diff) < 0.0001;

                      return (
                        <div
                          className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-between border ${
                            isBalanced
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            {isBalanced ? <Check className="w-4 h-4 text-emerald-600" /> : <Sliders className="w-4 h-4 text-amber-600" />}
                            <span>
                              Allocated: {allocatedSum} / {totalPurchased} {pSelectedUnit?.unitName} (Stock: {stockVal}, Stores: {storesVal})
                            </span>
                          </div>
                          <div>
                            {isBalanced ? (
                              <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">✓ Balanced</span>
                            ) : diff > 0 ? (
                              <span className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
                                {diff} unassigned
                              </span>
                            ) : (
                              <span className="text-[11px] font-extrabold text-rose-600 dark:text-rose-400">
                                {Math.abs(diff)} over-allocated
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={pBatchNumber}
                onChange={(e) => setPBatchNumber(e.target.value)}
                placeholder="Batch / Lot # (optional)"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={pNotes}
                onChange={(e) => setPNotes(e.target.value)}
                placeholder="Invoice / notes"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                Total: {formatCurrency(roundCurrency((Number(pQty) || 0) * (Number(pUnitCost) || 0)), currency)}
              </div>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                Save Purchase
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
            placeholder="Search purchases by product, supplier, or batch..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            No stock purchases found. Record a purchase above to automatically increase inventory and batch stock.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((p) => (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{p.productName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    +{p.quantityInUnit} {p.unitName} · {p.date}
                    {p.destinationType === 'store'
                      ? ` · Store: ${p.storeName || 'Store'}`
                      : p.destinationType === 'split'
                      ? ' · Split (Stock & Stores)'
                      : ' · Main Stock'}
                    {p.supplierName ? ` · ${p.supplierName}` : ''}
                    {p.batchNumber ? ` · Batch ${p.batchNumber}` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-black text-[#0E6A33] dark:text-emerald-400">
                    {formatCurrency(p.totalCost, currency)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {formatCurrency(p.unitCost, currency)} / {p.unitName}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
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
              <input
                type="text"
                value={brPhone}
                onChange={(e) => setBrPhone(e.target.value)}
                placeholder="Phone Number"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={brAddress}
                onChange={(e) => setBrAddress(e.target.value)}
                placeholder="Street Address"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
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
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {adminPerms.edit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBranchId(b.id);
                        setBrName(b.name);
                        setBrLocation(b.location || '');
                        setBrPhone(b.phone || '');
                        setBrAddress(b.address || '');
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
      </div>
    );
  }

  // 4. SUPPLIERS
  if (feature === 'suppliers') {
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
              <input
                type="text"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                placeholder="Phone Number"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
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
              return (
                <div
                  key={s.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-[#0E6A33]" />
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">{s.name}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {[s.phone, s.email, s.address].filter(Boolean).join(' · ') || 'No contact info'}
                    </div>
                    <div className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400">
                      {supPurchases.length} purchases · {formatCurrency(totalSpent, currency)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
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
                setEditingStoreId(null);
                setStName('');
                setStCode('');
                setStBranchId(branches[0]?.id || '');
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
                <option value="">-- Optional Branch Link --</option>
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
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Stock Transfers ({transfers.length})</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Move inventory between stores and warehouses.</p>
          </div>
          {adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                if (!trProductId && products[0]) {
                  setTrProductId(products[0].id);
                  const norm = normalizeProductUnits(products[0]);
                  const baseCfg = norm.unitConfigs.find((u) => u.isBase) || norm.unitConfigs[0];
                  setTrUnitId(baseCfg?.id || '');
                }
                if (!trFromStoreId && stores[0]) setTrFromStoreId(stores[0].id);
                if (!trToStoreId && stores[1]) setTrToStoreId(stores[1].id);
                setShowTransferForm((v) => !v);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>New Transfer</span>
            </button>
          )}
        </div>

        {stores.length < 2 && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-3 text-xs text-amber-800 dark:text-amber-300">
            Tip: Add a second store in <strong>Stores</strong> so you can transfer stock between two locations.
          </div>
        )}

        {showTransferForm && (
          <form
            onSubmit={handleCreateTransfer}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">Create Stock Transfer</h4>
              <button type="button" onClick={() => setShowTransferForm(false)} className="p-1 text-slate-400 cursor-pointer">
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
                  <option value="Completed">Completed</option>
                  <option value="In Transit">In Transit</option>
                  <option value="Pending">Pending</option>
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

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                Record Transfer
              </button>
            </div>
          </form>
        )}

        {transfers.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            No stock transfers recorded yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {transfers.map((t) => (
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
                          : t.status === 'Cancelled'
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-semibold">
                    {t.quantityInUnit} {t.unitName} · {t.fromStoreName} &rarr; {t.toStoreName} · {t.date}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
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
