import React, { useMemo, useState } from 'react';
import {
  ChefHat,
  Edit3,
  Plus,
  Trash2,
  UtensilsCrossed,
  Wallet,
  Wheat,
} from 'lucide-react';
import { PaymentMethod, SectorRecord } from '../../types';
import { formatCurrency } from '../../utils/currencies';
import { ConfirmActionModal } from '../ConfirmActionModal';
import {
  SCHOOL_PAYMENT_METHODS,
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolExpenses,
  getSchoolProducts,
  getSchoolRecords,
  getSchoolSuppliers,
  makeSchoolRecordId,
  recordSchoolExpense,
  saveSchoolRecord,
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

type MealsTab = 'plans' | 'served' | 'supplies' | 'budgets';

const MEAL_GROUPS = [
  'All Students',
  'Boarders',
  'Day Scholars',
  'Nursery',
  'Primary',
  'Secondary',
  'Special Diet',
  'Staff',
];

const MEAL_TYPES = ['Breakfast', 'Mid-Morning Break', 'Lunch', 'Supper / Dinner', 'Snack'];

export const SchoolMealsPanel: React.FC<SchoolModuleProps> = ({
  currency,
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const [tab, setTab] = useState<MealsTab>('plans');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  const plans = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.ML_PLANS), [tick]);
  const supplies = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.ML_SUPPLIES), [tick]);
  const served = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.ML_SERVED), [tick]);
  const budgets = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.ML_BUDGETS), [tick]);
  const products = useMemo(() => getSchoolProducts(), [tick]);
  const suppliers = useMemo(() => getSchoolSuppliers(), [tick]);
  const allExpenses = useMemo(() => getSchoolExpenses(), [tick]);

  const mealExpenses = useMemo(
    () =>
      allExpenses.filter((e) =>
        (e.category || '').toLowerCase().includes('meal') ||
        (e.category || '').toLowerCase().includes('kitchen') ||
        (e.category || '').toLowerCase().includes('food')
      ),
    [allExpenses]
  );

  // Plan modal
  const [planOpen, setPlanOpen] = useState(false);
  const [editPlan, setEditPlan] = useState<SectorRecord | null>(null);
  const [planName, setPlanName] = useState('');
  const [planGroup, setPlanGroup] = useState(MEAL_GROUPS[0]);
  const [planType, setPlanType] = useState('Lunch');
  const [planMenu, setPlanMenu] = useState('');
  const [planCost, setPlanCost] = useState('');
  const [planNotes, setPlanNotes] = useState('');

  // Supply modal
  const [supOpen, setSupOpen] = useState(false);
  const [editSup, setEditSup] = useState<SectorRecord | null>(null);
  const [supName, setSupName] = useState('');
  const [supQty, setSupQty] = useState('1');
  const [supUnit, setSupUnit] = useState('kg');
  const [supReorder, setSupReorder] = useState('5');
  const [supSupplierId, setSupSupplierId] = useState('');
  const [supProductId, setSupProductId] = useState('');
  const [supNotes, setSupNotes] = useState('');

  // Served log modal
  const [srvOpen, setSrvOpen] = useState(false);
  const [srvDate, setSrvDate] = useState(todayIsoDate());
  const [srvGroup, setSrvGroup] = useState(MEAL_GROUPS[0]);
  const [srvType, setSrvType] = useState('Lunch');
  const [srvCount, setSrvCount] = useState('');
  const [srvMenu, setSrvMenu] = useState('');

  // Budget / Expense modals
  const [budOpen, setBudOpen] = useState(false);
  const [budLabel, setBudLabel] = useState('');
  const [budAmount, setBudAmount] = useState('');
  const [budPeriod, setBudPeriod] = useState('Term Budget');

  const [expOpen, setExpOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(todayIsoDate());
  const [expMethod, setExpMethod] = useState<PaymentMethod>('Cash');
  const [expSupplier, setExpSupplier] = useState('');
  const [expNotes, setExpNotes] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const stats = useMemo(() => {
    const totalServed = served.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
    const totalBudget = budgets.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    const totalSpent = mealExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const lowSupplies = supplies.filter((s) => {
      const qty = Number(s.quantity) || 0;
      const min = Number(s.schoolMeta?.reorderLevel) || 0;
      return min > 0 && qty <= min;
    }).length;
    return { totalServed, totalBudget, totalSpent, lowSupplies };
  }, [served, budgets, mealExpenses, supplies]);

  const openPlanForm = (p?: SectorRecord) => {
    setEditPlan(p || null);
    setPlanName(p?.title || '');
    setPlanGroup(p?.category || MEAL_GROUPS[0]);
    setPlanType(String(p?.schoolMeta?.mealType || 'Lunch'));
    setPlanMenu(p?.subtitle || '');
    setPlanCost(p?.amount !== undefined ? String(p.amount) : '');
    setPlanNotes(p?.notes || '');
    setPlanOpen(true);
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) {
      showToast('Enter meal plan name.');
      return;
    }
    saveSchoolRecord(
      {
        id: editPlan?.id || makeSchoolRecordId('mealplan'),
        sectionKey: SCHOOL_SECTION_KEYS.ML_PLANS,
        title: planName.trim(),
        subtitle: planMenu.trim() || undefined,
        category: planGroup,
        amount: Math.max(0, Number(planCost) || 0),
        status: 'Active',
        notes: planNotes.trim() || undefined,
        schoolMeta: { mealType: planType },
        createdAt: editPlan?.createdAt,
      },
      {
        module: 'Meals Management',
        action: editPlan ? 'edited' : 'added',
        summary: `${editPlan ? 'Updated' : 'Created'} meal plan "${planName.trim()}" (${planGroup})`,
      }
    );
    setPlanOpen(false);
    showToast(editPlan ? 'Meal plan updated.' : 'Meal plan created.');
    reload();
  };

  const openSupplyForm = (s?: SectorRecord) => {
    setEditSup(s || null);
    setSupName(s?.title || '');
    setSupQty(String(s?.quantity ?? 0));
    setSupUnit(s?.unit || 'kg');
    setSupReorder(String(s?.schoolMeta?.reorderLevel ?? 5));
    setSupSupplierId(String(s?.schoolMeta?.supplierId || ''));
    setSupProductId(String(s?.schoolMeta?.inventoryProductId || ''));
    setSupNotes(s?.notes || '');
    setSupOpen(true);
  };

  const handleSaveSupply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) {
      showToast('Enter supply or ingredient name.');
      return;
    }
    const qty = Math.max(0, Number(supQty) || 0);
    const reorder = Math.max(0, Number(supReorder) || 0);
    const supplier = suppliers.find((x) => x.id === supSupplierId);
    saveSchoolRecord(
      {
        id: editSup?.id || makeSchoolRecordId('mlsup'),
        sectionKey: SCHOOL_SECTION_KEYS.ML_SUPPLIES,
        title: supName.trim(),
        subtitle: supplier ? `Supplier: ${supplier.name}` : undefined,
        quantity: qty,
        unit: supUnit.trim() || 'kg',
        partyName: supplier?.name || undefined,
        status: reorder > 0 && qty <= reorder ? 'Low Stock' : 'In Stock',
        notes: supNotes.trim() || undefined,
        schoolMeta: {
          reorderLevel: reorder,
          supplierId: supSupplierId || undefined,
          inventoryProductId: supProductId || undefined,
        },
        createdAt: editSup?.createdAt,
      },
      {
        module: 'Meals Management',
        action: editSup ? 'edited' : 'added',
        summary: `${editSup ? 'Updated' : 'Added'} food supply "${supName.trim()}" (${qty} ${supUnit})`,
      }
    );
    setSupOpen(false);
    showToast('Food supply saved.');
    reload();
  };

  const handleSaveServed = (e: React.FormEvent) => {
    e.preventDefault();
    const count = Math.max(1, Math.floor(Number(srvCount) || 0));
    if (!count) {
      showToast('Enter number of students served.');
      return;
    }
    saveSchoolRecord(
      {
        id: makeSchoolRecordId('mlsrv'),
        sectionKey: SCHOOL_SECTION_KEYS.ML_SERVED,
        title: `${srvType} · ${srvGroup}`,
        subtitle: srvMenu.trim() || undefined,
        category: srvGroup,
        quantity: count,
        unit: 'meals',
        date: srvDate,
        status: 'Served',
        schoolMeta: { mealType: srvType },
      },
      {
        module: 'Meals Management',
        action: 'added',
        summary: `Served ${count} ${srvType} meals to ${srvGroup}`,
      }
    );
    setSrvOpen(false);
    setSrvCount('');
    setSrvMenu('');
    showToast(`Logged ${count} meals served.`);
    reload();
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!budLabel.trim()) {
      showToast('Enter budget label.');
      return;
    }
    saveSchoolRecord(
      {
        id: makeSchoolRecordId('mlbud'),
        sectionKey: SCHOOL_SECTION_KEYS.ML_BUDGETS,
        title: budLabel.trim(),
        category: budPeriod,
        amount: Math.max(0, Number(budAmount) || 0),
        date: todayIsoDate(),
        status: 'Active',
      },
      {
        module: 'Meals Management',
        action: 'added',
        summary: `Set meal budget "${budLabel.trim()}" (${formatCurrency(Number(budAmount) || 0, currency)})`,
      }
    );
    setBudOpen(false);
    setBudLabel('');
    setBudAmount('');
    showToast('Meal budget added.');
    reload();
  };

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, Number(expAmount) || 0);
    if (!expTitle.trim() || amt <= 0) {
      showToast('Enter expense title and amount.');
      return;
    }
    recordSchoolExpense({
      title: expTitle.trim(),
      category: 'School Meals',
      amount: amt,
      date: expDate,
      paymentMethod: expMethod,
      partyName: expSupplier.trim() || undefined,
      notes: expNotes.trim() || undefined,
      alsoLogMoneyTx: true,
    });
    setExpOpen(false);
    setExpTitle('');
    setExpAmount('');
    setExpSupplier('');
    setExpNotes('');
    showToast('Meal expense recorded in Expenses & Cash Flow.');
    reload();
  };

  const remainingBudget = stats.totalBudget - stats.totalSpent;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Meal Plans" value={plans.length} sub="Across student groups" tone="slate" />
        <SchoolStatCard label="Meals Served" value={stats.totalServed} sub={`${served.length} logs`} tone="emerald" />
        <SchoolStatCard
          label="Meal Spend"
          value={formatCurrency(stats.totalSpent, currency)}
          sub={stats.totalBudget > 0 ? `of ${formatCurrency(stats.totalBudget, currency)} budget` : 'Expenses synced'}
          tone={stats.totalBudget > 0 && remainingBudget < 0 ? 'rose' : 'blue'}
        />
        <SchoolStatCard
          label="Low Supplies"
          value={stats.lowSupplies}
          sub={`${supplies.length} tracked items`}
          tone={stats.lowSupplies > 0 ? 'amber' : 'emerald'}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchoolSubTabs
          tabs={[
            { key: 'plans', label: 'Plans & Menus', count: plans.length },
            { key: 'served', label: 'Meals Served', count: served.length },
            { key: 'supplies', label: 'Food Supplies', count: supplies.length },
            { key: 'budgets', label: 'Budget & Expenses', count: budgets.length + mealExpenses.length },
          ]}
          active={tab}
          onChange={setTab}
        />

        {adminPerms.add && (
          <div className="flex items-center gap-1.5">
            {tab === 'budgets' ? (
              <>
                <button type="button" onClick={() => setBudOpen(true)} className={schoolSecondaryBtnCls}>
                  <span>Add Budget</span>
                </button>
                <button type="button" onClick={() => setExpOpen(true)} className={schoolPrimaryBtnCls}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log Expense</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() =>
                  tab === 'plans'
                    ? openPlanForm()
                    : tab === 'supplies'
                    ? openSupplyForm()
                    : setSrvOpen(true)
                }
                className={schoolPrimaryBtnCls}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {tab === 'plans' ? 'Add Meal Plan' : tab === 'supplies' ? 'Add Supply' : 'Log Served'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* PLANS TAB */}
      {tab === 'plans' && (
        <div className="space-y-2.5">
          {plans.length === 0 ? (
            <SchoolEmptyState
              icon={ChefHat}
              title="No Meal Plans Yet"
              description="Create daily or weekly menus for different groups such as Day Scholars, Boarders, Nursery, Primary, or Special Diets."
              actionLabel={adminPerms.add ? 'Create Meal Plan' : undefined}
              onAction={() => openPlanForm()}
            />
          ) : (
            plans.map((p) => (
              <div key={p.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{p.title}</h4>
                    <SchoolBadge label={p.category || 'All Students'} tone="indigo" />
                    <SchoolBadge label={String(p.schoolMeta?.mealType || 'Meal')} tone="emerald" />
                    {Number(p.amount) > 0 && (
                      <SchoolBadge label={`${formatCurrency(p.amount || 0, currency)}/head`} tone="slate" />
                    )}
                  </div>
                  {p.subtitle && <p className="text-[11px] text-slate-600 dark:text-slate-300">{p.subtitle}</p>}
                  {p.notes && <p className="text-[10.5px] text-slate-400">{p.notes}</p>}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {adminPerms.edit && (
                    <button
                      type="button"
                      onClick={() => openPlanForm(p)}
                      className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ id: p.id, label: `meal plan "${p.title}"` })}
                      className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MEALS SERVED TAB */}
      {tab === 'served' && (
        <div className="space-y-2.5">
          {served.length === 0 ? (
            <SchoolEmptyState
              icon={UtensilsCrossed}
              title="No Meals Served Logged"
              description="Track daily meals served per meal time and student group."
              actionLabel={adminPerms.add ? 'Log Meals Served' : undefined}
              onAction={() => setSrvOpen(true)}
            />
          ) : (
            served.map((s) => (
              <div key={s.id} className={`${schoolCardCls} flex items-center justify-between gap-3`}>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{s.title}</h4>
                    <SchoolBadge label={`${s.quantity || 0} meals`} tone="emerald" />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {s.date} {s.subtitle ? `· ${s.subtitle}` : ''}
                  </p>
                </div>
                {adminPerms.delete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ id: s.id, label: `meal log "${s.title}"` })}
                    className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SUPPLIES TAB */}
      {tab === 'supplies' && (
        <div className="space-y-2.5">
          {supplies.length === 0 ? (
            <SchoolEmptyState
              icon={Wheat}
              title="No Food Supplies Added"
              description="Track kitchen ingredients like posho, beans, rice, and cooking oil. Link items directly to your existing Suppliers & Stock."
              actionLabel={adminPerms.add ? 'Add Food Supply' : undefined}
              onAction={() => openSupplyForm()}
            />
          ) : (
            supplies.map((s) => {
              const qty = Number(s.quantity) || 0;
              const min = Number(s.schoolMeta?.reorderLevel) || 0;
              const low = min > 0 && qty <= min;
              return (
                <div key={s.id} className={`${schoolCardCls} flex items-center justify-between gap-3`}>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{s.title}</h4>
                      <SchoolBadge
                        label={`${qty} ${s.unit || 'kg'}`}
                        tone={low ? 'amber' : 'emerald'}
                      />
                      {low && <SchoolBadge label="Low Stock" tone="rose" />}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.subtitle || 'Kitchen store'} {min > 0 ? `· Reorder at ${min} ${s.unit || 'kg'}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => openSupplyForm(s)}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: s.id, label: `supply "${s.title}"` })}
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

      {/* BUDGETS & EXPENSES TAB */}
      {tab === 'budgets' && (
        <div className="space-y-3">
          {budgets.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Budgets</h4>
              {budgets.map((b) => (
                <div key={b.id} className={`${schoolCardCls} flex items-center justify-between gap-3`}>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h5 className="text-sm font-extrabold text-slate-900 dark:text-white">{b.title}</h5>
                      <SchoolBadge label={b.category || 'Budget'} tone="indigo" />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Allocated: {formatCurrency(b.amount || 0, currency)}
                    </p>
                  </div>
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ id: b.id, label: `budget "${b.title}"` })}
                      className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
              Meal Expenses (synced with Expenses &amp; Cash Flow)
            </h4>
            {mealExpenses.length === 0 ? (
              <SchoolEmptyState
                icon={Wallet}
                title="No Meal Expenses Yet"
                description="Expenses logged here automatically appear in your school Expenses and Money Transactions ledgers."
                actionLabel={adminPerms.add ? 'Log Meal Expense' : undefined}
                onAction={() => setExpOpen(true)}
              />
            ) : (
              mealExpenses.map((e) => (
                <div key={e.id} className={`${schoolCardCls} flex items-center justify-between gap-3`}>
                  <div className="min-w-0">
                    <h5 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{e.title}</h5>
                    <p className="text-[11px] text-slate-500">
                      {e.date} {e.notes ? `· ${e.notes}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-black text-rose-600 dark:text-rose-400 shrink-0">
                    {formatCurrency(e.amount, currency)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Plan Modal */}
      <SchoolModal open={planOpen} title={editPlan ? 'Edit Meal Plan' : 'Create Meal Plan'} onClose={() => setPlanOpen(false)}>
        <form onSubmit={handleSavePlan} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Plan Name *</label>
            <input type="text" value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder="e.g. Boarders Lunch Plan" className={schoolInputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Student Group</label>
              <select value={planGroup} onChange={(e) => setPlanGroup(e.target.value)} className={schoolInputCls}>
                {MEAL_GROUPS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Meal Type</label>
              <select value={planType} onChange={(e) => setPlanType(e.target.value)} className={schoolInputCls}>
                {MEAL_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Menu Items</label>
            <input type="text" value={planMenu} onChange={(e) => setPlanMenu(e.target.value)} placeholder="e.g. Posho, Beans, Greens, Fruit" className={schoolInputCls} />
          </div>
          <div>
            <label className={schoolLabelCls}>Est. Cost per Student ({currency})</label>
            <input type="number" min={0} value={planCost} onChange={(e) => setPlanCost(e.target.value)} className={schoolInputCls} />
          </div>
          <div>
            <label className={schoolLabelCls}>Schedule / Notes</label>
            <input type="text" value={planNotes} onChange={(e) => setPlanNotes(e.target.value)} placeholder="e.g. Mon, Wed, Fri" className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setPlanOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Plan</button>
          </div>
        </form>
      </SchoolModal>

      {/* Supply Modal */}
      <SchoolModal open={supOpen} title={editSup ? 'Edit Food Supply' : 'Add Food Supply'} onClose={() => setSupOpen(false)}>
        <form onSubmit={handleSaveSupply} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Ingredient / Supply Name *</label>
            <input type="text" value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="e.g. Maize Flour (Posho)" className={schoolInputCls} required />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Quantity</label>
              <input type="number" min={0} step="any" value={supQty} onChange={(e) => setSupQty(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Unit</label>
              <input type="text" value={supUnit} onChange={(e) => setSupUnit(e.target.value)} placeholder="kg / bags / L" className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Low Alert</label>
              <input type="number" min={0} value={supReorder} onChange={(e) => setSupReorder(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          {suppliers.length > 0 && (
            <div>
              <label className={schoolLabelCls}>Link Existing Supplier (optional)</label>
              <select value={supSupplierId} onChange={(e) => setSupSupplierId(e.target.value)} className={schoolInputCls}>
                <option value="">None</option>
                {suppliers.map((x) => (
                  <option key={x.id} value={x.id}>{x.name}</option>
                ))}
              </select>
            </div>
          )}
          {products.length > 0 && (
            <div>
              <label className={schoolLabelCls}>Link Existing Stock Item (optional)</label>
              <select value={supProductId} onChange={(e) => setSupProductId(e.target.value)} className={schoolInputCls}>
                <option value="">None</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.quantity})</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input type="text" value={supNotes} onChange={(e) => setSupNotes(e.target.value)} className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setSupOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Supply</button>
          </div>
        </form>
      </SchoolModal>

      {/* Served Log Modal */}
      <SchoolModal open={srvOpen} title="Log Meals Served" onClose={() => setSrvOpen(false)}>
        <form onSubmit={handleSaveServed} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Date</label>
              <input type="date" value={srvDate} onChange={(e) => setSrvDate(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Meal Type</label>
              <select value={srvType} onChange={(e) => setSrvType(e.target.value)} className={schoolInputCls}>
                {MEAL_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Student Group</label>
              <select value={srvGroup} onChange={(e) => setSrvGroup(e.target.value)} className={schoolInputCls}>
                {MEAL_GROUPS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Meals Served *</label>
              <input type="number" min={1} value={srvCount} onChange={(e) => setSrvCount(e.target.value)} placeholder="e.g. 240" className={schoolInputCls} required />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Menu Served</label>
            <input type="text" value={srvMenu} onChange={(e) => setSrvMenu(e.target.value)} placeholder="e.g. Rice & Beans" className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setSrvOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Log Meals</button>
          </div>
        </form>
      </SchoolModal>

      {/* Budget Modal */}
      <SchoolModal open={budOpen} title="Add Meal Budget" onClose={() => setBudOpen(false)}>
        <form onSubmit={handleSaveBudget} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Budget Name *</label>
            <input type="text" value={budLabel} onChange={(e) => setBudLabel(e.target.value)} placeholder="e.g. Term 1 Kitchen Budget" className={schoolInputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Period</label>
              <select value={budPeriod} onChange={(e) => setBudPeriod(e.target.value)} className={schoolInputCls}>
                <option value="Term Budget">Term Budget</option>
                <option value="Monthly Budget">Monthly Budget</option>
                <option value="Weekly Budget">Weekly Budget</option>
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Amount ({currency}) *</label>
              <input type="number" min={0} value={budAmount} onChange={(e) => setBudAmount(e.target.value)} className={schoolInputCls} required />
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setBudOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Budget</button>
          </div>
        </form>
      </SchoolModal>

      {/* Expense Modal */}
      <SchoolModal open={expOpen} title="Log Meal Expense" subtitle="Automatically recorded in Expenses & Money Transactions" onClose={() => setExpOpen(false)}>
        <form onSubmit={handleSaveExpense} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Expense Title *</label>
            <input type="text" value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="e.g. 5 Bags of Maize Flour" className={schoolInputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Amount ({currency}) *</label>
              <input type="number" min={1} value={expAmount} onChange={(e) => setExpAmount(e.target.value)} className={schoolInputCls} required />
            </div>
            <div>
              <label className={schoolLabelCls}>Date</label>
              <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Payment Method</label>
              <select value={expMethod} onChange={(e) => setExpMethod(e.target.value as PaymentMethod)} className={schoolInputCls}>
                {SCHOOL_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Supplier / Vendor</label>
              <input type="text" list="school-ml-suppliers" value={expSupplier} onChange={(e) => setExpSupplier(e.target.value)} className={schoolInputCls} />
              <datalist id="school-ml-suppliers">
                {suppliers.map((s) => <option key={s.id} value={s.name} />)}
              </datalist>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input type="text" value={expNotes} onChange={(e) => setExpNotes(e.target.value)} className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setExpOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Expense</button>
          </div>
        </form>
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Meal Record?"
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'Meals Management',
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
