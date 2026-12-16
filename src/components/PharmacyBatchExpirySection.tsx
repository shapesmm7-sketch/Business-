import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Edit3,
  Layers,
  Minus,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { AppSettings, InventoryProduct, SectorRecord, StockBatch, Supplier } from '../types';
import { StorageService } from '../services/storage';
import {
  BatchExpiryStatus,
  calculateBatchExpiryStatus,
  formatInventoryStockLabel,
  formatQtyNumber,
  getCostPerBaseUnit,
  getDaysUntilExpiry,
  getProductBaseUnit,
  getUnitCost,
  normalizeProductUnits,
  roundCurrency,
  roundStockQty,
  toBaseUnits,
} from '../utils/unitConversion';
import { matchesYearFilter } from './YearFilterButton';

interface PharmacyBatchExpirySectionProps {
  records: SectorRecord[];
  currency: string;
  yearFilter: string;
  onRecordsChanged: () => void;
  showToast: (msg: string) => void;
}

type BatchFilterTab =
  | 'ALL'
  | 'Expired'
  | 'Critical'
  | 'Expiring Soon'
  | 'Good'
  | 'No Expiry'
  | 'Zero Stock';

interface FlattenedBatchRow {
  product: InventoryProduct;
  batch: StockBatch;
  status: BatchExpiryStatus;
  daysLeft: number | null;
  baseUnit: string;
  costValue: number;
}

export const PharmacyBatchExpirySection: React.FC<PharmacyBatchExpirySectionProps> = ({
  records,
  currency,
  yearFilter,
  onRecordsChanged,
  showToast,
}) => {
  const [products, setProducts] = useState<InventoryProduct[]>(() =>
    StorageService.getInventoryProducts()
  );
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => StorageService.getSuppliers());
  const [settings, setSettings] = useState<AppSettings>(() => StorageService.getSettings());

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<BatchFilterTab>('ALL');
  const [showThresholdConfig, setShowThresholdConfig] = useState(false);
  const [warningDaysInput, setWarningDaysInput] = useState<string>(() =>
    String(StorageService.getSettings().expiryWarningDays ?? 90)
  );
  const [criticalDaysInput, setCriticalDaysInput] = useState<string>(() =>
    String(StorageService.getSettings().expiryCriticalDays ?? 30)
  );

  // Edit batch state
  const [editingRow, setEditingRow] = useState<{ productId: string; batch: StockBatch } | null>(null);
  const [editBatchNumber, setEditBatchNumber] = useState('');
  const [editMfgDate, setEditMfgDate] = useState('');
  const [editExpiryDate, setEditExpiryDate] = useState('');
  const [editNoExpiry, setEditNoExpiry] = useState(false);
  const [editUnitCost, setEditUnitCost] = useState('');
  const [editSupplierName, setEditSupplierName] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Write off confirmation state
  const [pendingWriteOff, setPendingWriteOff] = useState<FlattenedBatchRow | null>(null);

  // Receive new batch modal state
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [receiveProductSearch, setReceiveProductSearch] = useState('');
  const [selectedReceiveProductId, setSelectedReceiveProductId] = useState('');
  const [receiveUnitId, setReceiveUnitId] = useState('');
  const [receiveQty, setReceiveQty] = useState<number>(1);
  const [receiveUnitCost, setReceiveUnitCost] = useState('');
  const [receivePurchaseDate, setReceivePurchaseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [receiveBatchNumber, setReceiveBatchNumber] = useState('');
  const [receiveMfgDate, setReceiveMfgDate] = useState('');
  const [receiveExpiryDate, setReceiveExpiryDate] = useState('');
  const [receiveNoExpiry, setReceiveNoExpiry] = useState(false);
  const [receiveSupplierId, setReceiveSupplierId] = useState('');
  const [receiveNotes, setReceiveNotes] = useState('');

  // Link legacy unlinked record modal
  const [linkingLegacyRecord, setLinkingLegacyRecord] = useState<SectorRecord | null>(null);
  const [linkTargetProductId, setLinkTargetProductId] = useState('');

  const syncAll = () => {
    setProducts(StorageService.getInventoryProducts());
    setSuppliers(StorageService.getSuppliers());
    const s = StorageService.getSettings();
    setSettings(s);
    setWarningDaysInput(String(s.expiryWarningDays ?? 90));
    setCriticalDaysInput(String(s.expiryCriticalDays ?? 30));
  };

  useEffect(() => {
    const mig = StorageService.migrateLegacyPharmacyExpiryRecords();
    if (mig.migratedCount > 0) {
      onRecordsChanged();
      showToast(`Synced ${mig.migratedCount} legacy expiry record${mig.migratedCount === 1 ? '' : 's'} into Stock Batches.`);
    }
    StorageService.checkAndNotifyBatchExpiries();
    syncAll();

    const handler = () => syncAll();
    window.addEventListener('brivu_inventory_changed', handler);
    window.addEventListener('brivu_data_refreshed', handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener('brivu_inventory_changed', handler);
      window.removeEventListener('brivu_data_refreshed', handler);
      window.removeEventListener('storage', handler);
    };
  }, []);

  const warningDays = settings.expiryWarningDays ?? 90;
  const criticalDays = settings.expiryCriticalDays ?? 30;

  const allBatchRows = useMemo<FlattenedBatchRow[]>(() => {
    const rows: FlattenedBatchRow[] = [];
    for (const prod of products) {
      const batches = Array.isArray(prod.batches) ? prod.batches : [];
      const baseUnit = getProductBaseUnit(prod);
      for (const batch of batches) {
        if (
          yearFilter !== 'all' &&
          !matchesYearFilter(yearFilter, batch.purchaseDate || prod.createdAt, batch.createdAt || prod.updatedAt)
        ) {
          continue;
        }
        const status = calculateBatchExpiryStatus(batch.expiryDate, warningDays, criticalDays);
        const daysLeft = getDaysUntilExpiry(batch.expiryDate);
        const unitCost = Number(batch.unitCost ?? getCostPerBaseUnit(prod));
        const costValue = roundCurrency((batch.remainingQuantityBase || 0) * unitCost);
        rows.push({
          product: prod,
          batch,
          status,
          daysLeft,
          baseUnit,
          costValue,
        });
      }
    }
    rows.sort((a, b) => {
      if ((a.batch.remainingQuantityBase > 0) !== (b.batch.remainingQuantityBase > 0)) {
        return a.batch.remainingQuantityBase > 0 ? -1 : 1;
      }
      if (!a.batch.expiryDate && b.batch.expiryDate) return 1;
      if (a.batch.expiryDate && !b.batch.expiryDate) return -1;
      if (a.batch.expiryDate && b.batch.expiryDate) {
        return a.batch.expiryDate.localeCompare(b.batch.expiryDate);
      }
      return (b.batch.createdAt || '').localeCompare(a.batch.createdAt || '');
    });
    return rows;
  }, [products, yearFilter, warningDays, criticalDays]);

  const activeRows = useMemo(
    () => allBatchRows.filter((r) => (r.batch.remainingQuantityBase || 0) > 0),
    [allBatchRows]
  );

  const summary = useMemo(() => {
    let expiredCount = 0;
    let criticalCount = 0;
    let expiringSoonCount = 0;
    let valueAtRisk = 0;
    for (const r of activeRows) {
      if (r.status === 'Expired') {
        expiredCount++;
        valueAtRisk = roundCurrency(valueAtRisk + r.costValue);
      } else if (r.status === 'Critical') {
        criticalCount++;
        valueAtRisk = roundCurrency(valueAtRisk + r.costValue);
      } else if (r.status === 'Expiring Soon') {
        expiringSoonCount++;
      }
    }
    return {
      totalActiveBatches: activeRows.length,
      expiredCount,
      criticalCount,
      expiringSoonCount,
      valueAtRisk,
    };
  }, [activeRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allBatchRows.filter((r) => {
      const rem = r.batch.remainingQuantityBase || 0;
      if (statusFilter === 'Zero Stock') {
        if (rem > 0) return false;
      } else {
        if (rem <= 0) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        r.product.name.toLowerCase().includes(q) ||
        r.product.itemId.toLowerCase().includes(q) ||
        (r.batch.batchNumber || '').toLowerCase().includes(q) ||
        (r.batch.supplierName || '').toLowerCase().includes(q)
      );
    });
  }, [allBatchRows, statusFilter, searchQuery]);

  const unlinkedLegacyRecords = useMemo(
    () => records.filter((r) => !r.notes?.includes('[Migrated to Stock Batches]')),
    [records]
  );

  const handleSaveThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    const crit = Math.max(1, Math.min(365, parseInt(criticalDaysInput, 10) || 30));
    const warn = Math.max(crit + 1, Math.min(730, parseInt(warningDaysInput, 10) || 90));
    const nextSettings: AppSettings = {
      ...StorageService.getSettings(),
      expiryWarningDays: warn,
      expiryCriticalDays: crit,
    };
    StorageService.saveSettings(nextSettings);
    setSettings(nextSettings);
    setWarningDaysInput(String(warn));
    setCriticalDaysInput(String(crit));
    setShowThresholdConfig(false);
    StorageService.checkAndNotifyBatchExpiries();
    showToast(`Expiry alerts updated: Warning ${warn}d • Critical ${crit}d`);
  };

  const openEditBatch = (row: FlattenedBatchRow) => {
    setEditingRow({ productId: row.product.id, batch: row.batch });
    setEditBatchNumber(row.batch.batchNumber || '');
    setEditMfgDate(row.batch.manufacturingDate || '');
    setEditExpiryDate(row.batch.expiryDate || '');
    setEditNoExpiry(!row.batch.expiryDate);
    setEditUnitCost(String(row.batch.unitCost ?? getCostPerBaseUnit(row.product)));
    setEditSupplierName(row.batch.supplierName || '');
    setEditNotes(row.batch.notes || '');
  };

  const handleSaveEditBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    const ok = StorageService.updateProductBatch(editingRow.productId, editingRow.batch.id, {
      batchNumber: editBatchNumber.trim() || editingRow.batch.batchNumber,
      manufacturingDate: editMfgDate.trim() || undefined,
      expiryDate: editNoExpiry ? undefined : (editExpiryDate.trim() || undefined),
      unitCost: Math.max(0, parseFloat(editUnitCost) || 0),
      supplierName: editSupplierName.trim() || undefined,
      notes: editNotes.trim() || undefined,
      needsReview: false,
    });
    if (ok) {
      setEditingRow(null);
      syncAll();
      showToast('Batch details saved!');
    } else {
      showToast('Failed to update batch.');
    }
  };

  const handleConfirmWriteOff = () => {
    if (!pendingWriteOff) return;
    const res = StorageService.writeOffExpiredBatch(
      pendingWriteOff.product.id,
      pendingWriteOff.batch.id,
      `Expired stock write-off (${pendingWriteOff.batch.batchNumber || 'Unnumbered'})`
    );
    if (res.success) {
      showToast(
        `Wrote off ${formatQtyNumber(res.removedBase)} ${pendingWriteOff.baseUnit} from ${pendingWriteOff.batch.batchNumber ? `Batch #${pendingWriteOff.batch.batchNumber}` : 'Unnumbered Batch'}.`
      );
      setPendingWriteOff(null);
      syncAll();
    } else {
      showToast('Could not write off batch.');
    }
  };

  const openReceiveBatchModal = (preselectedProduct?: InventoryProduct) => {
    const targetProd = preselectedProduct || products[0];
    setReceiveProductSearch('');
    setSelectedReceiveProductId(targetProd?.id || '');
    if (targetProd) {
      const norm = normalizeProductUnits(targetProd);
      const defPurch =
        norm.unitConfigs.find((u) => u.isPurchaseDefault) ||
        norm.unitConfigs.find((u) => u.unitName.toLowerCase() === norm.purchaseUnit.toLowerCase()) ||
        norm.unitConfigs[0];
      setReceiveUnitId(defPurch.id);
      setReceiveUnitCost(String(getUnitCost(targetProd, defPurch)));
    } else {
      setReceiveUnitId('');
      setReceiveUnitCost('');
    }
    setReceiveQty(1);
    setReceivePurchaseDate(new Date().toISOString().slice(0, 10));
    setReceiveBatchNumber('');
    setReceiveMfgDate('');
    setReceiveExpiryDate('');
    setReceiveNoExpiry(false);
    setReceiveSupplierId('');
    setReceiveNotes('');
    setShowReceiveModal(true);
  };

  const handleSubmitReceiveBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const targetProd = products.find((p) => p.id === selectedReceiveProductId);
    if (!targetProd) {
      showToast('Select a medicine or stock product first.');
      return;
    }
    if (receiveQty <= 0) {
      showToast('Enter a quantity greater than 0.');
      return;
    }
    const norm = normalizeProductUnits(targetProd);
    const chosenUnit = norm.unitConfigs.find((u) => u.id === receiveUnitId) || norm.unitConfigs[0];
    const supplier = suppliers.find((s) => s.id === receiveSupplierId);
    const unitCostVal = Math.max(0, parseFloat(receiveUnitCost) || getUnitCost(targetProd, chosenUnit));

    const res = StorageService.recordStockPurchase({
      productId: targetProd.id,
      supplierId: supplier?.id,
      supplierName: supplier?.name,
      unitId: chosenUnit.id,
      unitName: chosenUnit.unitName,
      quantityInUnit: roundStockQty(receiveQty),
      conversionToBase: chosenUnit.conversionToBase,
      unitCost: unitCostVal,
      date: receivePurchaseDate || new Date().toISOString().slice(0, 10),
      batchNumber: receiveBatchNumber.trim() || undefined,
      manufacturingDate: receiveMfgDate || undefined,
      expiryDate: receiveNoExpiry ? undefined : (receiveExpiryDate.trim() || undefined),
      notes: receiveNotes.trim() || undefined,
      updateProductPurchaseCost: unitCostVal > 0,
    });

    if (!res.success) {
      showToast(res.error || 'Could not receive batch.');
      return;
    }
    setShowReceiveModal(false);
    syncAll();
    const batchTxt = receiveBatchNumber.trim();
    showToast(
      batchTxt
        ? res.matchedExistingBatch
          ? `Added stock to existing Batch #${batchTxt} for ${targetProd.name}!`
          : `Received Batch #${batchTxt} for ${targetProd.name}!`
        : `Received stock for ${targetProd.name}!`
    );
  };

  const handleLinkLegacyToProduct = () => {
    if (!linkingLegacyRecord || !linkTargetProductId) return;
    const prod = products.find((p) => p.id === linkTargetProductId);
    if (!prod) return;
    const qty = Math.max(0, roundStockQty(Number(linkingLegacyRecord.quantity ?? 0)));
    const norm = normalizeProductUnits(prod);
    if (qty > 0) {
      StorageService.recordStockPurchase({
        productId: prod.id,
        supplierName: linkingLegacyRecord.partyName || undefined,
        unitId: 'unit-base',
        unitName: norm.baseUnit,
        quantityInUnit: qty,
        conversionToBase: 1,
        unitCost: getCostPerBaseUnit(prod),
        date: linkingLegacyRecord.date || new Date().toISOString().slice(0, 10),
        batchNumber: linkingLegacyRecord.codeOrRef || `LEG-${linkingLegacyRecord.id.slice(-4)}`,
        expiryDate: linkingLegacyRecord.dueOrExpiryDate || undefined,
        notes: linkingLegacyRecord.notes || 'Linked from legacy Expiry & Rx record',
        updateProductPurchaseCost: false,
      });
    }
    StorageService.saveSectorRecord({
      ...linkingLegacyRecord,
      notes: `${linkingLegacyRecord.notes ? `${linkingLegacyRecord.notes} ` : ''}[Migrated to Stock Batches]`,
      updatedAt: new Date().toISOString(),
    });
    setLinkingLegacyRecord(null);
    onRecordsChanged();
    syncAll();
    showToast(`Linked "${linkingLegacyRecord.title}" to ${prod.name}.`);
  };

  const selectedReceiveProduct = useMemo(
    () => products.find((p) => p.id === selectedReceiveProductId),
    [products, selectedReceiveProductId]
  );

  return (
    <div className="space-y-3">
      {/* Live Batch Monitor Summary Strip */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Live Stock Batch Monitor · Automatic FEFO
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
              {summary.totalActiveBatches} Active {summary.totalActiveBatches === 1 ? 'Batch' : 'Batches'}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowThresholdConfig((v) => !v)}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
              title="Configure expiry alert thresholds"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Alerts: {warningDays}d / {criticalDays}d</span>
            </button>
            <button
              type="button"
              onClick={() => openReceiveBatchModal()}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs active:scale-95 transition cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Receive Batch</span>
            </button>
          </div>
        </div>

        {/* Expiry Alert Threshold Settings Drawer */}
        {showThresholdConfig && (
          <form
            onSubmit={handleSaveThresholds}
            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 animate-fadeIn"
          >
            <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
              Configure Automatic Expiry Warning Windows
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                  Warning Window (Days)
                </label>
                <input
                  type="number"
                  min={2}
                  max={730}
                  value={warningDaysInput}
                  onChange={(e) => setWarningDaysInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                  Critical Window (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={criticalDaysInput}
                  onChange={(e) => setCriticalDaysInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowThresholdConfig(false)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-[#0E6A33] text-white text-xs font-extrabold"
              >
                Save Thresholds
              </button>
            </div>
          </form>
        )}

        {/* Metrics Strip */}
        <div className="grid grid-cols-4 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-[10px] font-semibold text-rose-500">Expired</div>
            <div className="text-sm font-black text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
              {summary.expiredCount}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold text-orange-500">Critical (≤{criticalDays}d)</div>
            <div className="text-sm font-black text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
              {summary.criticalCount}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold text-amber-600">Soon (≤{warningDays}d)</div>
            <div className="text-sm font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
              {summary.expiringSoonCount}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold text-slate-500">Value at Risk</div>
            <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
              {currency} {summary.valueAtRisk.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Unlinked Legacy Records Review Banner */}
      {unlinkedLegacyRecords.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {unlinkedLegacyRecords.length} Legacy Expiry {unlinkedLegacyRecords.length === 1 ? 'Record Needs Review' : 'Records Need Review'}
              </span>
            </div>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {unlinkedLegacyRecords.map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-amber-200/80 dark:border-amber-900/50 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white truncate">{rec.title}</div>
                  <div className="text-[10.5px] text-slate-500">
                    {rec.codeOrRef ? `Batch: ${rec.codeOrRef} • ` : ''}
                    {rec.dueOrExpiryDate ? `Exp: ${rec.dueOrExpiryDate} • ` : ''}
                    Qty: {rec.quantity ?? 0}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setLinkingLegacyRecord(rec);
                      setLinkTargetProductId(products[0]?.id || '');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[10.5px] font-extrabold"
                  >
                    Link to Stock
                  </button>
                  {StorageService.canAdminDelete() && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!StorageService.canAdminDelete()) return;
                        StorageService.deleteSectorRecord(rec.id);
                        onRecordsChanged();
                        showToast('Legacy record removed.');
                      }}
                      className="p-1 text-slate-400 hover:text-rose-500"
                      title="Dismiss record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by medicine, SKU, batch #, or supplier..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0E6A33]"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            ['ALL', 'Expired', 'Critical', 'Expiring Soon', 'Good', 'No Expiry', 'Zero Stock'] as BatchFilterTab[]
          ).map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap transition shrink-0 ${
                  active
                    ? st === 'Expired'
                      ? 'bg-rose-600 text-white'
                      : st === 'Critical'
                      ? 'bg-orange-600 text-white'
                      : st === 'Expiring Soon'
                      ? 'bg-amber-600 text-white'
                      : 'bg-[#0E6A33] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            );
          })}
        </div>
      </div>

      {/* Batch Cards List */}
      {filteredRows.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
            <Layers className="w-6 h-6" />
          </div>
          <p className="text-sm font-extrabold text-slate-800 dark:text-white">
            No {statusFilter === 'ALL' ? 'active' : statusFilter.toLowerCase()} batches found
          </p>
          <p className="text-xs text-slate-500">
            Receive stock batches in Stock or tap Receive Batch above to start tracking expiry dates.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredRows.map((row) => {
            const { product, batch, status, daysLeft, baseUnit, costValue } = row;
            const statusCls =
              status === 'Expired'
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                : status === 'Critical'
                ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300'
                : status === 'Expiring Soon'
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                : status === 'No Expiry'
                ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300';

            return (
              <div
                key={`${product.id}::${batch.id}`}
                className={`bg-white dark:bg-slate-900 rounded-2xl p-3.5 border shadow-xs space-y-2 ${
                  status === 'Expired' && batch.remainingQuantityBase > 0
                    ? 'border-rose-300 dark:border-rose-800/80'
                    : status === 'Critical' && batch.remainingQuantityBase > 0
                    ? 'border-orange-300 dark:border-orange-800/80'
                    : 'border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {product.name}
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                        {batch.batchNumber ? `Batch #${batch.batchNumber}` : 'Unnumbered Batch'}
                      </span>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${statusCls}`}>
                        {status}
                        {daysLeft !== null &&
                          (daysLeft < 0 ? ` • ${Math.abs(daysLeft)}d ago` : ` • ${daysLeft}d left`)}
                      </span>
                      {batch.needsReview && (
                        <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                          Needs Review
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                      Remaining:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {formatInventoryStockLabel(product, 'both', batch.remainingQuantityBase)}
                      </strong>
                      <span className="text-slate-400">
                        {' '}
                        (of {formatQtyNumber(batch.originalQuantityBase)} {baseUnit})
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-400 mt-0.5 flex flex-wrap gap-x-2">
                      <span>
                        {batch.expiryDate ? `Exp: ${batch.expiryDate}` : 'Does not expire'}
                      </span>
                      {batch.purchaseDate && <span>• Recv: {batch.purchaseDate}</span>}
                      {batch.supplierName && <span>• {batch.supplierName}</span>}
                      <span>
                        • Value: {currency} {costValue.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => openEditBatch(row)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit Batch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openReceiveBatchModal(product)}
                    className="px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 text-sky-700 dark:text-sky-300 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Restock</span>
                  </button>
                  {status === 'Expired' && batch.remainingQuantityBase > 0 && (
                    <button
                      type="button"
                      onClick={() => setPendingWriteOff(row)}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold flex items-center gap-1"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      <span>Write Off</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* EDIT BATCH MODAL */}
      {editingRow &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <form
              onSubmit={handleSaveEditBatch}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {editingRow.batch.batchNumber ? `Edit Batch #${editingRow.batch.batchNumber}` : 'Edit Batch'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                    Batch / Lot #
                  </label>
                  <input
                    type="text"
                    value={editBatchNumber}
                    onChange={(e) => setEditBatchNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                    Unit Cost (Each) ({currency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editUnitCost}
                    onChange={(e) => setEditUnitCost(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                    Mfg Date
                  </label>
                  <input
                    type="date"
                    value={editMfgDate}
                    onChange={(e) => setEditMfgDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    disabled={editNoExpiry}
                    value={editNoExpiry ? '' : editExpiryDate}
                    onChange={(e) => setEditExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs disabled:opacity-50"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editNoExpiry}
                  onChange={(e) => {
                    setEditNoExpiry(e.target.checked);
                    if (e.target.checked) setEditExpiryDate('');
                  }}
                  className="rounded border-slate-300 text-sky-600"
                />
                <span>Does not expire</span>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={editSupplierName}
                  onChange={(e) => setEditSupplierName(e.target.value)}
                  placeholder="Supplier (optional)"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Notes"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* WRITE OFF CONFIRM MODAL */}
      {pendingWriteOff &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Write Off Expired Batch?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Remove {formatQtyNumber(pendingWriteOff.batch.remainingQuantityBase)} expired {pendingWriteOff.baseUnit} of{' '}
                  <strong>{pendingWriteOff.product.name}</strong> ({pendingWriteOff.batch.batchNumber ? `Batch #${pendingWriteOff.batch.batchNumber}` : 'Unnumbered Batch'}) from usable stock?
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingWriteOff(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmWriteOff}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
                >
                  Confirm Write-Off
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* RECEIVE NEW BATCH MODAL */}
      {showReceiveModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <form
              onSubmit={handleSubmitReceiveBatch}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#0E6A33] text-white flex items-center justify-center">
                    <Truck className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Receive Stock Batch
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowReceiveModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase block">
                  Select Medicine / Product *
                </label>
                <input
                  type="text"
                  value={receiveProductSearch}
                  onChange={(e) => setReceiveProductSearch(e.target.value)}
                  placeholder="Filter products..."
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <select
                  value={selectedReceiveProductId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setSelectedReceiveProductId(pid);
                    const p = products.find((item) => item.id === pid);
                    if (p) {
                      const norm = normalizeProductUnits(p);
                      const defP = norm.unitConfigs.find((u) => u.isPurchaseDefault) || norm.unitConfigs[0];
                      setReceiveUnitId(defP.id);
                      setReceiveUnitCost(String(getUnitCost(p, defP)));
                    }
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  required
                >
                  <option value="">-- Choose product --</option>
                  {products
                    .filter((p) => {
                      const q = receiveProductSearch.trim().toLowerCase();
                      return !q || p.name.toLowerCase().includes(q) || p.itemId.toLowerCase().includes(q);
                    })
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatQtyNumber(p.quantity)} {getProductBaseUnit(p)})
                      </option>
                    ))}
                </select>
              </div>

              {selectedReceiveProduct && (() => {
                const norm = normalizeProductUnits(selectedReceiveProduct);
                const chosenUnit = norm.unitConfigs.find((u) => u.id === receiveUnitId) || norm.unitConfigs[0];
                return (
                  <>
                    {norm.unitConfigs.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {norm.unitConfigs.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              setReceiveUnitId(u.id);
                              setReceiveUnitCost(String(getUnitCost(selectedReceiveProduct, u)));
                            }}
                            className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border ${
                              chosenUnit.id === u.id
                                ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {u.unitName} {u.conversionToBase > 1 ? `(×${formatQtyNumber(u.conversionToBase)})` : ''}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                          Qty ({chosenUnit.unitName})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={receiveQty}
                          onChange={(e) => setReceiveQty(Math.max(0.01, parseFloat(e.target.value) || 1))}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                          Cost / {chosenUnit.unitName} ({currency})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={receiveUnitCost}
                          onChange={(e) => setReceiveUnitCost(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                          Purchase Date
                        </label>
                        <input
                          type="date"
                          value={receivePurchaseDate}
                          onChange={(e) => setReceivePurchaseDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                          Batch / Lot #
                        </label>
                        <input
                          type="text"
                          value={receiveBatchNumber}
                          onChange={(e) => setReceiveBatchNumber(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                          Mfg Date (Optional)
                        </label>
                        <input
                          type="date"
                          value={receiveMfgDate}
                          onChange={(e) => setReceiveMfgDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">
                          Expiry Date
                        </label>
                        <input
                          type="date"
                          disabled={receiveNoExpiry}
                          value={receiveNoExpiry ? '' : receiveExpiryDate}
                          onChange={(e) => setReceiveExpiryDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs disabled:opacity-50"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={receiveNoExpiry}
                        onChange={(e) => {
                          setReceiveNoExpiry(e.target.checked);
                          if (e.target.checked) setReceiveExpiryDate('');
                        }}
                        className="rounded border-slate-300 text-sky-600"
                      />
                      <span>Does not expire</span>
                    </label>

                    <select
                      value={receiveSupplierId}
                      onChange={(e) => setReceiveSupplierId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                    >
                      <option value="">Supplier (Optional)</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={receiveNotes}
                      onChange={(e) => setReceiveNotes(e.target.value)}
                      placeholder="Notes / Invoice # (Optional)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                    />
                  </>
                );
              })()}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReceiveModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold"
                >
                  Confirm Batch
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* LINK LEGACY RECORD TO PRODUCT MODAL */}
      {linkingLegacyRecord &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Link Legacy Batch "{linkingLegacyRecord.title}"
              </h3>
              <p className="text-xs text-slate-500">
                Choose the stock product this expiry record belongs to so FEFO &amp; stock totals sync automatically.
              </p>
              <select
                value={linkTargetProductId}
                onChange={(e) => setLinkTargetProductId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setLinkingLegacyRecord(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleLinkLegacyToProduct}
                  className="px-4 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold"
                >
                  Link Record
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
