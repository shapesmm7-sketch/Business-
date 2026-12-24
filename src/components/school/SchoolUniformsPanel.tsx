import React, { useMemo, useState } from 'react';
import {
  Edit3,
  Plus,
  Search,
  Shirt,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { PaymentMethod, SectorRecord } from '../../types';
import { StorageService } from '../../services/storage';
import { formatCurrency } from '../../utils/currencies';
import { ConfirmActionModal } from '../ConfirmActionModal';
import {
  SCHOOL_PAYMENT_METHODS,
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolProducts,
  getSchoolRecords,
  getSchoolStudents,
  makeSchoolRecordId,
  saveSchoolRecord,
  syncSchoolFeeToFinance,
  todayIsoDate,
} from './schoolShared';
import {
  SchoolBadge,
  SchoolEmptyState,
  SchoolModal,
  SchoolStatCard,
  SchoolSubTabs,
  schoolCardCls,
  schoolInputCls,
  schoolLabelCls,
  schoolPrimaryBtnCls,
  schoolSecondaryBtnCls,
} from './SchoolUi';

type UniformTab = 'items' | 'sales';

interface UniformVariation {
  id: string;
  size: string;
  color: string;
  qty: number;
  price?: number;
}

export const SchoolUniformsPanel: React.FC<SchoolModuleProps> = ({
  currency,
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const [tab, setTab] = useState<UniformTab>('items');
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  const items = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.UF_ITEMS), [tick]);
  const distributions = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.UF_SALES), [tick]);
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const products = useMemo(() => getSchoolProducts(), [tick]);

  // Item modal
  const [itemOpen, setItemOpen] = useState(false);
  const [editItem, setEditItem] = useState<SectorRecord | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('Uniform Set');
  const [itemPrice, setItemPrice] = useState('');
  const [itemLinkedProdId, setItemLinkedProdId] = useState('');
  const [itemVariationsText, setItemVariationsText] = useState('S|Navy:10, M|Navy:15, L|Navy:10');
  const [itemNotes, setItemNotes] = useState('');

  // Sale / Distribution modal
  const [saleOpen, setSaleOpen] = useState(false);
  const [saleItemId, setSaleItemId] = useState('');
  const [saleVarKey, setSaleVarKey] = useState('');
  const [saleStudentId, setSaleStudentId] = useState('');
  const [saleQty, setSaleQty] = useState('1');
  const [saleUnitPrice, setSaleUnitPrice] = useState('');
  const [salePaid, setSalePaid] = useState('');
  const [saleMethod, setSaleMethod] = useState<PaymentMethod>('Cash');
  const [saleDate, setSaleDate] = useState(todayIsoDate());
  const [saleSyncFinance, setSaleSyncFinance] = useState(true);

  // Payment modal
  const [payTarget, setPayTarget] = useState<SectorRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payDate, setPayDate] = useState(todayIsoDate());

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const getVariations = (item: SectorRecord): UniformVariation[] => {
    const raw = item.schoolMeta?.variations;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    return [
      {
        id: 'default',
        size: 'Standard',
        color: 'Default',
        qty: Math.max(0, Number(item.quantity) || 0),
        price: Number(item.amount) || 0,
      },
    ];
  };

  const stats = useMemo(() => {
    let totalStock = 0;
    for (const item of items) {
      totalStock += getVariations(item).reduce((s, v) => s + Math.max(0, Number(v.qty) || 0), 0);
    }
    let revenue = 0;
    let paid = 0;
    for (const d of distributions) {
      revenue += Number(d.amount) || 0;
      paid += Number(d.amountPaid) || 0;
    }
    return {
      items: items.length,
      totalStock,
      soldCount: distributions.reduce((s, d) => s + (Number(d.quantity) || 0), 0),
      collected: paid,
      balance: Math.max(0, revenue - paid),
    };
  }, [items, distributions]);

  const openItemForm = (item?: SectorRecord) => {
    setEditItem(item || null);
    setItemName(item?.title || '');
    setItemCategory(item?.category || 'Uniform Set');
    setItemPrice(item?.amount !== undefined ? String(item.amount) : '');
    setItemLinkedProdId(String(item?.schoolMeta?.inventoryProductId || ''));
    if (item) {
      setItemVariationsText(
        getVariations(item)
          .map((v) => `${v.size}|${v.color}:${v.qty}`)
          .join(', ')
      );
    } else {
      setItemVariationsText('S|Navy:10, M|Navy:15, L|Navy:10');
    }
    setItemNotes(item?.notes || '');
    setItemOpen(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      showToast('Enter uniform item name.');
      return;
    }
    const basePrice = Math.max(0, Number(itemPrice) || 0);
    const variations: UniformVariation[] = itemVariationsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)
      .map((chunk, idx) => {
        const [metaPart, qtyPart] = chunk.split(':');
        const [sizePart, colorPart] = (metaPart || '').split('|');
        return {
          id: `uv-${idx + 1}`,
          size: (sizePart || 'Standard').trim(),
          color: (colorPart || 'Standard').trim(),
          qty: Math.max(0, Math.floor(Number((qtyPart || '0').trim()) || 0)),
          price: basePrice,
        };
      });

    const totalQty = variations.reduce((s, v) => s + v.qty, 0);
    saveSchoolRecord(
      {
        id: editItem?.id || makeSchoolRecordId('ufitem'),
        sectionKey: SCHOOL_SECTION_KEYS.UF_ITEMS,
        title: itemName.trim(),
        subtitle: `${variations.length} variation${variations.length === 1 ? '' : 's'}`,
        category: itemCategory.trim() || 'Uniform',
        amount: basePrice,
        quantity: totalQty,
        unit: 'pcs',
        status: totalQty > 0 ? 'In Stock' : 'Out of Stock',
        notes: itemNotes.trim() || undefined,
        schoolMeta: {
          variations,
          inventoryProductId: itemLinkedProdId || undefined,
        },
        createdAt: editItem?.createdAt,
      },
      {
        module: 'School Uniforms',
        action: editItem ? 'edited' : 'added',
        summary: `${editItem ? 'Updated' : 'Added'} uniform "${itemName.trim()}" (${totalQty} pcs)`,
      }
    );
    setItemOpen(false);
    showToast(editItem ? 'Uniform item updated.' : 'Uniform item added.');
    reload();
  };

  const openSaleForm = (presetItem?: SectorRecord) => {
    const target = presetItem || items[0];
    setSaleItemId(target?.id || '');
    const vars = target ? getVariations(target) : [];
    setSaleVarKey(vars[0] ? `${vars[0].size}|${vars[0].color}` : '');
    setSaleStudentId(students[0]?.id || '');
    setSaleQty('1');
    setSaleUnitPrice(target?.amount ? String(target.amount) : '');
    setSalePaid(target?.amount ? String(target.amount) : '0');
    setSaleMethod('Cash');
    setSaleDate(todayIsoDate());
    setSaleSyncFinance(true);
    setSaleOpen(true);
  };

  const handleSaveSale = (e: React.FormEvent) => {
    e.preventDefault();
    const item = items.find((i) => i.id === saleItemId);
    const stu = students.find((s) => s.id === saleStudentId);
    if (!item || !stu) {
      showToast('Select both a uniform item and a student.');
      return;
    }
    const qty = Math.max(1, Math.floor(Number(saleQty) || 1));
    const vars = getVariations(item);
    const varIdx = vars.findIndex((v) => `${v.size}|${v.color}` === saleVarKey);
    const chosenVar = varIdx >= 0 ? vars[varIdx] : vars[0];
    if (!chosenVar) {
      showToast('Select a variation.');
      return;
    }
    if (qty > chosenVar.qty) {
      showToast(`Only ${chosenVar.qty} left for ${chosenVar.size} / ${chosenVar.color}.`);
      return;
    }

    const unitPrice = Math.max(0, Number(saleUnitPrice) || 0);
    const total = unitPrice * qty;
    const paid = Math.min(total, Math.max(0, Number(salePaid) || 0));
    const distId = makeSchoolRecordId('ufsale');
    const status = total === 0 || paid >= total ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';

    // Deduct variation stock locally
    const nextVars = vars.map((v, i) =>
      i === (varIdx >= 0 ? varIdx : 0) ? { ...v, qty: Math.max(0, v.qty - qty) } : v
    );
    const nextTotalQty = nextVars.reduce((s, v) => s + v.qty, 0);
    saveSchoolRecord({
      ...item,
      quantity: nextTotalQty,
      status: nextTotalQty > 0 ? 'In Stock' : 'Out of Stock',
      schoolMeta: {
        ...(item.schoolMeta || {}),
        variations: nextVars,
      },
    });

    // If linked to an existing InventoryProduct, record sale through existing Sales ledger (deducts inventory stock cleanly)
    const linkedProductId = item.schoolMeta?.inventoryProductId;
    if (saleSyncFinance && linkedProductId) {
      const prod = products.find((p) => p.id === linkedProductId);
      if (prod) {
        StorageService.recordInventorySale({
          productId: prod.id,
          productName: prod.name,
          quantity: qty,
          size: chosenVar.size,
          color: chosenVar.color,
          costPrice: prod.costPrice || 0,
          sellingPrice: unitPrice,
          totalPrice: total,
          profit: total - (prod.costPrice || 0) * qty,
          customerName: stu.title,
          date: saleDate,
          paymentMethod: saleMethod,
          skipCashRegister: total > 0,
        });
      }
    }

    if (saleSyncFinance && total > 0) {
      syncSchoolFeeToFinance({
        sourceRefId: distId,
        categoryLabel: 'Uniform Payment',
        studentName: stu.title,
        parentPhone: stu.partyPhone,
        itemLabel: `${item.title} (${chosenVar.size}, ${chosenVar.color}) ×${qty}`,
        totalAmount: total,
        totalPaid: paid,
        paymentDelta: paid,
        paymentMethod: saleMethod,
        date: saleDate,
        syncDebt: true,
        syncMoneyTx: paid > 0,
      });
    }

    saveSchoolRecord(
      {
        id: distId,
        sectionKey: SCHOOL_SECTION_KEYS.UF_SALES,
        title: stu.title,
        subtitle: `${item.title} · ${chosenVar.size} / ${chosenVar.color}`,
        category: stu.subtitle || 'Student',
        partyName: stu.partyName || undefined,
        partyPhone: stu.partyPhone || undefined,
        quantity: qty,
        unit: 'pcs',
        amount: total,
        amountPaid: paid,
        date: saleDate,
        status,
        schoolMeta: {
          studentId: stu.id,
          itemId: item.id,
          size: chosenVar.size,
          color: chosenVar.color,
          syncedToFinance: saleSyncFinance,
        },
      },
      {
        module: 'School Uniforms',
        action: 'added',
        summary: `Issued ${qty}× ${item.title} (${chosenVar.size}/${chosenVar.color}) to ${stu.title}`,
      }
    );
    setSaleOpen(false);
    setTab('sales');
    showToast(`Recorded uniform issue for ${stu.title}.`);
    reload();
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const add = Math.max(0, Number(payAmount) || 0);
    if (add <= 0) {
      showToast('Enter a payment amount.');
      return;
    }
    const total = Number(payTarget.amount) || 0;
    const nextPaid = Math.min(total, (Number(payTarget.amountPaid) || 0) + add);

    if (payTarget.schoolMeta?.syncedToFinance !== false) {
      syncSchoolFeeToFinance({
        sourceRefId: payTarget.id,
        categoryLabel: 'Uniform Payment',
        studentName: payTarget.title,
        parentPhone: payTarget.partyPhone,
        itemLabel: payTarget.subtitle || 'School Uniform',
        totalAmount: total,
        totalPaid: nextPaid,
        paymentDelta: add,
        paymentMethod: payMethod,
        date: payDate,
        syncDebt: true,
        syncMoneyTx: true,
      });
    }

    saveSchoolRecord(
      {
        ...payTarget,
        amountPaid: nextPaid,
        status: nextPaid >= total ? 'Paid' : 'Partial',
      },
      {
        module: 'School Uniforms',
        action: 'edited',
        summary: `Uniform payment ${formatCurrency(add, currency)} from ${payTarget.title}`,
      }
    );
    setPayTarget(null);
    setPayAmount('');
    showToast('Uniform payment recorded.');
    reload();
  };

  const selectedSaleItem = items.find((i) => i.id === saleItemId);
  const selectedSaleVars = selectedSaleItem ? getVariations(selectedSaleItem) : [];

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return distributions.filter((d) => {
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.subtitle || '').toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q)
      );
    });
  }, [distributions, search]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Uniform Items" value={stats.items} sub={`${stats.totalStock} pcs in stock`} tone="slate" />
        <SchoolStatCard label="Issued" value={stats.soldCount} sub={`${distributions.length} orders`} tone="blue" />
        <SchoolStatCard label="Collected" value={formatCurrency(stats.collected, currency)} sub="Uniform payments" tone="emerald" />
        <SchoolStatCard
          label="Balance Due"
          value={formatCurrency(stats.balance, currency)}
          sub={stats.balance > 0 ? 'Pending balances' : 'All settled'}
          tone={stats.balance > 0 ? 'rose' : 'emerald'}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchoolSubTabs
          tabs={[
            { key: 'items', label: 'Items & Stock', count: items.length },
            { key: 'sales', label: 'Sales & Balances', count: distributions.length },
          ]}
          active={tab}
          onChange={setTab}
        />

        {adminPerms.add && (
          <div className="flex items-center gap-1.5">
            {tab === 'items' ? (
              <button type="button" onClick={() => openItemForm()} className={schoolPrimaryBtnCls}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Uniform</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={items.length === 0 || students.length === 0}
                onClick={() => openSaleForm()}
                className={schoolPrimaryBtnCls}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Issue / Sell</span>
              </button>
            )}
          </div>
        )}
      </div>

      {tab === 'items' && (
        <div className="space-y-2.5">
          {items.length === 0 ? (
            <SchoolEmptyState
              icon={Shirt}
              title="No Uniform Items Yet"
              description="Add shirts, dresses, sweaters, sportswear, and shoes with sizes, colors, and live stock quantities."
              actionLabel={adminPerms.add ? 'Add First Uniform Item' : undefined}
              onAction={() => openItemForm()}
            />
          ) : (
            items.map((item) => {
              const vars = getVariations(item);
              const total = vars.reduce((s, v) => s + v.qty, 0);
              return (
                <div key={item.id} className={`${schoolCardCls} space-y-2.5`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{item.title}</h4>
                        <SchoolBadge label={item.category || 'Uniform'} tone="indigo" />
                        <SchoolBadge label={formatCurrency(item.amount || 0, currency)} tone="emerald" />
                        <SchoolBadge label={`${total} pcs`} tone={total > 0 ? 'slate' : 'rose'} />
                      </div>
                      {item.notes && <p className="text-[11px] text-slate-500">{item.notes}</p>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {adminPerms.add && total > 0 && students.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openSaleForm(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-extrabold cursor-pointer"
                        >
                          Issue
                        </button>
                      )}
                      {adminPerms.edit && (
                        <button
                          type="button"
                          onClick={() => openItemForm(item)}
                          className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {adminPerms.delete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: item.id, label: `uniform "${item.title}"` })}
                          className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {vars.map((v) => (
                      <span
                        key={v.id}
                        className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold ${
                          v.qty === 0
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {v.size} · {v.color}: {v.qty}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'sales' && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, uniform, size, or color..."
              className={`${schoolInputCls} pl-9`}
            />
          </div>
          {filteredSales.length === 0 ? (
            <SchoolEmptyState
              icon={ShoppingBag}
              title="No Uniform Sales Recorded"
              description="Record uniform sales and distributions to students with automatic stock updates and balance tracking."
              actionLabel={adminPerms.add && items.length > 0 && students.length > 0 ? 'Issue / Sell Uniform' : undefined}
              onAction={() => openSaleForm()}
            />
          ) : (
            filteredSales.map((d) => {
              const total = Number(d.amount) || 0;
              const paid = Number(d.amountPaid) || 0;
              const bal = Math.max(0, total - paid);
              return (
                <div key={d.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{d.title}</h4>
                      <SchoolBadge label={`×${d.quantity || 1}`} tone="slate" />
                      <SchoolBadge
                        label={bal === 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid'}
                        tone={bal === 0 ? 'emerald' : paid > 0 ? 'amber' : 'rose'}
                      />
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{d.subtitle}</p>
                    <p className="text-[10.5px] text-slate-500">
                      {d.date} · Total: {formatCurrency(total, currency)} · Paid: {formatCurrency(paid, currency)} · Bal:{' '}
                      <span className={bal > 0 ? 'text-rose-600 font-bold' : 'text-emerald-600 font-bold'}>
                        {formatCurrency(bal, currency)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {bal > 0 && adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayTarget(d);
                          setPayAmount(String(bal));
                          setPayMethod('Cash');
                          setPayDate(todayIsoDate());
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0E6A33] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Pay</span>
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: d.id, label: `uniform record for "${d.title}"` })}
                        className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Uniform Item Modal */}
      <SchoolModal
        open={itemOpen}
        title={editItem ? 'Edit Uniform Item' : 'Add Uniform Item'}
        subtitle="Variations format: Size|Color:Qty (comma separated)"
        onClose={() => setItemOpen(false)}
      >
        <form onSubmit={handleSaveItem} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Item Name *</label>
              <input type="text" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="e.g. School Shirt" className={schoolInputCls} required />
            </div>
            <div>
              <label className={schoolLabelCls}>Category</label>
              <input type="text" value={itemCategory} onChange={(e) => setItemCategory(e.target.value)} placeholder="Uniform Set, Shoes..." className={schoolInputCls} />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Unit Price ({currency})</label>
            <input type="number" min={0} value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} className={schoolInputCls} />
          </div>
          <div>
            <label className={schoolLabelCls}>Sizes, Colors &amp; Stock Quantities *</label>
            <input
              type="text"
              value={itemVariationsText}
              onChange={(e) => setItemVariationsText(e.target.value)}
              placeholder="S|Navy:10, M|Navy:15, L|White:8"
              className={schoolInputCls}
              required
            />
          </div>
          {products.length > 0 && (
            <div>
              <label className={schoolLabelCls}>Link Existing Inventory Product (optional)</label>
              <select value={itemLinkedProdId} onChange={(e) => setItemLinkedProdId(e.target.value)} className={schoolInputCls}>
                <option value="">None (manage stock here)</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.quantity} in stock)</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input type="text" value={itemNotes} onChange={(e) => setItemNotes(e.target.value)} className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setItemOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Uniform</button>
          </div>
        </form>
      </SchoolModal>

      {/* Sale / Issue Modal */}
      <SchoolModal
        open={saleOpen}
        title="Issue / Sell Uniform"
        subtitle="Deducts stock & syncs balances with Fees and Money Transactions"
        onClose={() => setSaleOpen(false)}
      >
        <form onSubmit={handleSaveSale} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Student *</label>
            <select value={saleStudentId} onChange={(e) => setSaleStudentId(e.target.value)} className={schoolInputCls} required>
              <option value="">Select student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.title} {s.subtitle ? `· ${s.subtitle}` : ''}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Uniform Item *</label>
              <select
                value={saleItemId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSaleItemId(id);
                  const it = items.find((x) => x.id === id);
                  if (it) {
                    const vs = getVariations(it);
                    setSaleVarKey(vs[0] ? `${vs[0].size}|${vs[0].color}` : '');
                    setSaleUnitPrice(String(it.amount || 0));
                    setSalePaid(String((it.amount || 0) * Math.max(1, Number(saleQty) || 1)));
                  }
                }}
                className={schoolInputCls}
                required
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>{it.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Size &amp; Color *</label>
              <select value={saleVarKey} onChange={(e) => setSaleVarKey(e.target.value)} className={schoolInputCls} required>
                {selectedSaleVars.map((v) => (
                  <option key={v.id} value={`${v.size}|${v.color}`}>
                    {v.size} · {v.color} ({v.qty} left)
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Qty</label>
              <input
                type="number"
                min={1}
                value={saleQty}
                onChange={(e) => {
                  setSaleQty(e.target.value);
                  const q = Math.max(1, Number(e.target.value) || 1);
                  const p = Math.max(0, Number(saleUnitPrice) || 0);
                  setSalePaid(String(q * p));
                }}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Unit Price</label>
              <input type="number" min={0} value={saleUnitPrice} onChange={(e) => setSaleUnitPrice(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Paid Now</label>
              <input type="number" min={0} value={salePaid} onChange={(e) => setSalePaid(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Payment Method</label>
              <select value={saleMethod} onChange={(e) => setSaleMethod(e.target.value as PaymentMethod)} className={schoolInputCls}>
                {SCHOOL_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Date</label>
              <input type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={saleSyncFinance}
              onChange={(e) => setSaleSyncFinance(e.target.checked)}
              className="rounded-sm accent-[#0E6A33]"
            />
            <span>Sync with Fees, Sales &amp; Money Transactions</span>
          </label>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setSaleOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Record Issue</button>
          </div>
        </form>
      </SchoolModal>

      {/* Balance Payment Modal */}
      <SchoolModal
        open={Boolean(payTarget)}
        title="Record Uniform Payment"
        subtitle={payTarget ? `${payTarget.title} · ${payTarget.subtitle || ''}` : ''}
        onClose={() => setPayTarget(null)}
      >
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Amount ({currency}) *</label>
              <input type="number" min={1} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className={schoolInputCls} required />
            </div>
            <div>
              <label className={schoolLabelCls}>Method</label>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className={schoolInputCls}>
                {SCHOOL_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Date</label>
            <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setPayTarget(null)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Payment</button>
          </div>
        </form>
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Uniform Record?"
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'School Uniforms',
            action: 'deleted',
            summary: `Deleted ${deleteTarget.label}`,
          });
          setDeleteTarget(null);
          showToast('Deleted.');
          reload();
        }}
      />
    </div>
  );
};
