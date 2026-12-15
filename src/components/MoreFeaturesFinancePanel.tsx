import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  Download,
  Edit3,
  Lock,
  Plus,
  Search,
  Settings2,
  Trash2,
  TrendingUp,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ActivityLogEntry,
  AdminCrudPermissions,
  AppSettings,
  BusinessBranch,
  BusinessProfile,
  BusinessWorker,
  CashRegisterSession,
  FinancialYearConfig,
  MoneyTransaction,
  MoneyTransactionType,
  MoreFeatureKey,
  PaymentMethod,
  SalesLead,
  SalesLeadStage,
  StockDisplayMode,
} from '../types';
import { StorageService } from '../services/storage';
import { saveFile } from '../services/fileSaver';
import { formatCurrency, SUPPORTED_CURRENCIES } from '../utils/currencies';
import { roundCurrency } from '../utils/unitConversion';

interface MoreFeaturesFinancePanelProps {
  feature: Extract<
    MoreFeatureKey,
    | 'register_cash'
    | 'sales_leads'
    | 'cash_flow'
    | 'money_transactions'
    | 'configurations'
    | 'financial_year'
    | 'activity_logs'
  >;
  business: BusinessProfile;
  settings: AppSettings;
  adminPerms: AdminCrudPermissions;
  onUpdateSettings: (updated: AppSettings) => void;
  onUpdateBusiness: (updated: BusinessProfile) => void;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

const LEAD_STAGES: SalesLeadStage[] = ['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Won', 'Lost'];

const PAYMENT_METHOD_OPTIONS: PaymentMethod[] = [
  'Cash',
  'Mobile Money',
  'Momo Pay',
  'Airtel Pay',
  'Bank',
  'Card',
  'Check',
  'Other',
];

const MONEY_IN_CATEGORIES = ['Sales Deposit', 'Owner Capital', 'Debt Repayment', 'Commission / Rebate', 'Other Income'];
const MONEY_OUT_CATEGORIES = ['Bank Deposit', 'Supplier Payment', 'Rent & Utilities', 'Staff Advance', 'Tax / Fees', 'Other Outflow'];

export const MoreFeaturesFinancePanel: React.FC<MoreFeaturesFinancePanelProps> = ({
  feature,
  business,
  settings,
  adminPerms,
  onUpdateSettings,
  onUpdateBusiness,
  onDataChanged,
  showToast,
}) => {
  const currency = business.currency || settings.currency || 'UGX';

  const [sessions, setSessions] = useState<CashRegisterSession[]>(() => StorageService.getCashRegisterSessions());
  const [leads, setLeads] = useState<SalesLead[]>(() => StorageService.getSalesLeads());
  const [transactions, setTransactions] = useState<MoneyTransaction[]>(() => StorageService.getMoneyTransactions());
  const [financialYears, setFinancialYears] = useState<FinancialYearConfig[]>(() => StorageService.getFinancialYears());
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(() => StorageService.getActivityLogs());
  const [branches] = useState<BusinessBranch[]>(() => StorageService.getBranches());
  const [workers] = useState<BusinessWorker[]>(() => StorageService.getWorkers());

  const reloadAll = () => {
    setSessions(StorageService.getCashRegisterSessions());
    setLeads(StorageService.getSalesLeads());
    setTransactions(StorageService.getMoneyTransactions());
    setFinancialYears(StorageService.getFinancialYears());
    setActivityLogs(StorageService.getActivityLogs());
    onDataChanged();
  };

  // ==================== 1. REGISTER CASH STATE ====================
  const [showOpenRegForm, setShowOpenRegForm] = useState(false);
  const [regName, setRegName] = useState('Main Till');
  const [regBranchId, setRegBranchId] = useState('');
  const [regFloat, setRegFloat] = useState('0');
  const [regNotes, setRegNotes] = useState('');
  const [moveSessionId, setMoveSessionId] = useState<string | null>(null);
  const [moveType, setMoveType] = useState<'cash_in' | 'cash_out'>('cash_in');
  const [moveAmount, setMoveAmount] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [closeSessionId, setCloseSessionId] = useState<string | null>(null);
  const [countedCash, setCountedCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  // ==================== 2. SALES LEADS STATE ====================
  const [leadStageFilter, setLeadStageFilter] = useState<'ALL' | SalesLeadStage>('ALL');
  const [leadSearch, setLeadSearch] = useState('');
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadCompany, setLeadCompany] = useState('');
  const [leadSource, setLeadSource] = useState('Walk-in');
  const [leadValue, setLeadValue] = useState('0');
  const [leadStage, setLeadStage] = useState<SalesLeadStage>('New');
  const [leadStaffId, setLeadStaffId] = useState('');
  const [leadFollowUp, setLeadFollowUp] = useState('');
  const [leadNotes, setLeadNotes] = useState('');

  // ==================== 3. CASH FLOW STATE ====================
  const [cfPeriod, setCfPeriod] = useState<'today' | 'month' | 'fy' | 'all'>('month');
  const [cfSearch, setCfSearch] = useState('');

  // ==================== 4. MONEY TRANSACTIONS STATE ====================
  const [mtxTypeFilter, setMtxTypeFilter] = useState<'all' | MoneyTransactionType>('all');
  const [mtxMethodFilter, setMtxMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [mtxSearch, setMtxSearch] = useState('');
  const [showMtxForm, setShowMtxForm] = useState(false);
  const [editingMtxId, setEditingMtxId] = useState<string | null>(null);
  const [mtxType, setMtxType] = useState<MoneyTransactionType>('money_in');
  const [mtxTitle, setMtxTitle] = useState('');
  const [mtxCategory, setMtxCategory] = useState(MONEY_IN_CATEGORIES[0]);
  const [mtxAmount, setMtxAmount] = useState('');
  const [mtxMethod, setMtxMethod] = useState<PaymentMethod>('Cash');
  const [mtxAccount, setMtxAccount] = useState('');
  const [mtxParty, setMtxParty] = useState('');
  const [mtxRef, setMtxRef] = useState('');
  const [mtxDate, setMtxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mtxNotes, setMtxNotes] = useState('');

  // ==================== 5. CONFIGURATIONS STATE ====================
  const [cfgCurrency, setCfgCurrency] = useState(business.currency || settings.currency || 'UGX');
  const [cfgReceiptPrefix, setCfgReceiptPrefix] = useState(settings.receiptPrefix || 'REC-');
  const [cfgNextReceipt, setCfgNextReceipt] = useState(String(settings.nextReceiptNumber ?? 1));
  const [cfgInvoicePrefix, setCfgInvoicePrefix] = useState(settings.invoicePrefix || 'INV-');
  const [cfgNextInvoice, setCfgNextInvoice] = useState(String(settings.nextInvoiceNumber ?? 1));
  const [cfgPadding, setCfgPadding] = useState(String(settings.numberPadding ?? 3));
  const [cfgTaxRate, setCfgTaxRate] = useState(String(settings.defaultTaxRate ?? 0));
  const [cfgPayMethod, setCfgPayMethod] = useState<PaymentMethod>(settings.defaultPaymentMethod || 'Cash');
  const [cfgPayTerms, setCfgPayTerms] = useState(settings.defaultPaymentTerms || 'Due on Receipt');
  const [cfgDueDays, setCfgDueDays] = useState(String(settings.defaultDueDateDays ?? 7));
  const [cfgAllowNegStock, setCfgAllowNegStock] = useState(Boolean(settings.allowNegativeInventory));
  const [cfgStockDisplay, setCfgStockDisplay] = useState<StockDisplayMode>(settings.stockDisplayMode || 'both');
  const [cfgExpWarnDays, setCfgExpWarnDays] = useState(String(settings.expiryWarningDays ?? 90));
  const [cfgExpCritDays, setCfgExpCritDays] = useState(String(settings.expiryCriticalDays ?? 30));
  const [cfgFooter, setCfgFooter] = useState(settings.customFooter || business.customFooter || '');

  // ==================== 6. FINANCIAL YEAR STATE ====================
  const [showFyForm, setShowFyForm] = useState(false);
  const [editingFyId, setEditingFyId] = useState<string | null>(null);
  const [fyLabel, setFyLabel] = useState('');
  const [fyStart, setFyStart] = useState('');
  const [fyEnd, setFyEnd] = useState('');
  const [fyOpening, setFyOpening] = useState('0');
  const [fyStatus, setFyStatus] = useState<'Active' | 'Closed' | 'Upcoming'>('Upcoming');
  const [fyNotes, setFyNotes] = useState('');

  // ==================== 7. ACTIVITY LOGS STATE ====================
  const [logSearch, setLogSearch] = useState('');
  const [logModuleFilter, setLogModuleFilter] = useState('ALL');
  const [logActionFilter, setLogActionFilter] = useState('ALL');

  const computeCashSalesSince = (openedAtIso: string): number => {
    const openedMs = new Date(openedAtIso).getTime();
    const sales = StorageService.getInventorySales();
    const receipts = StorageService.getReceipts();
    const orders = StorageService.getOrders();

    const salesSum = sales
      .filter((s) => new Date(s.createdAt || s.date).getTime() >= openedMs && !s.sourceOrderId)
      .reduce((sum, s) => sum + Number(s.totalPrice || 0), 0);

    const receiptCashSum = receipts
      .filter(
        (r) =>
          r.documentType !== 'quotation' &&
          r.paymentMethod === 'Cash' &&
          new Date(r.createdAt).getTime() >= openedMs &&
          Number(r.amountPaid || 0) > 0
      )
      .reduce((sum, r) => sum + Number(r.amountPaid || 0), 0);

    const orderCashSum = orders
      .filter(
        (o) =>
          o.paymentStatus === 'paid' &&
          (o.paymentMethod || 'Cash') === 'Cash' &&
          new Date(o.paymentVerifiedAt || o.completedAt || o.updatedAt || o.createdAt).getTime() >= openedMs
      )
      .reduce((sum, o) => sum + Number(o.amountPaid || o.totalAmount || 0), 0);

    return roundCurrency(salesSum + receiptCashSum + orderCashSum);
  };

  // ==================== CASH FLOW COMPUTATION ====================
  const activeFy = useMemo(
    () => financialYears.find((y) => y.status === 'Active') || financialYears[0] || null,
    [financialYears]
  );

  const cashFlowSummary = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);
    const inPeriod = (dateStr?: string) => {
      const d = (dateStr || '').slice(0, 10);
      if (!d) return cfPeriod === 'all';
      if (cfPeriod === 'today') return d === today;
      if (cfPeriod === 'month') return d.startsWith(monthPrefix);
      if (cfPeriod === 'fy' && activeFy) return d >= activeFy.startDate && d <= activeFy.endDate;
      return true;
    };

    interface CfRow {
      id: string;
      direction: 'in' | 'out';
      source: string;
      title: string;
      amount: number;
      date: string;
    }

    const rows: CfRow[] = [];

    StorageService.getInventorySales().forEach((s) => {
      if (!s.sourceOrderId && inPeriod(s.date || s.createdAt)) {
        rows.push({
          id: `cf-s-${s.id}`,
          direction: 'in',
          source: 'Sales',
          title: `Sale: ${s.productName} (${s.quantity} ${s.unitName || 'unit'})`,
          amount: Number(s.totalPrice || 0),
          date: (s.date || s.createdAt).slice(0, 10),
        });
      }
    });

    StorageService.getReceipts().forEach((r) => {
      if (r.documentType !== 'quotation' && Number(r.amountPaid || 0) > 0 && inPeriod(r.createdAt)) {
        rows.push({
          id: `cf-r-${r.id}`,
          direction: 'in',
          source: r.documentType === 'invoice' ? 'Invoices' : 'Receipts',
          title: `${r.documentType === 'invoice' ? 'Invoice' : 'Receipt'} #${r.receiptNumber}${r.customerName ? ` · ${r.customerName}` : ''}`,
          amount: Number(r.amountPaid || 0),
          date: r.createdAt.slice(0, 10),
        });
      }
    });

    StorageService.getOrders().forEach((o) => {
      const orderDate = o.paymentVerifiedAt || o.completedAt || o.createdAt;
      if (o.paymentStatus === 'paid' && Number(o.amountPaid || o.totalAmount || 0) > 0 && inPeriod(orderDate)) {
        rows.push({
          id: `cf-o-${o.id}`,
          direction: 'in',
          source: 'Orders',
          title: `Order #${o.orderNumber || o.id.slice(-4)}`,
          amount: Number(o.amountPaid || o.totalAmount || 0),
          date: orderDate.slice(0, 10),
        });
      }
    });

    StorageService.getFacilityUsages().forEach((u) => {
      if (Number(u.amountPaid || 0) > 0 && inPeriod(u.usageDate || u.createdAt)) {
        rows.push({
          id: `cf-f-${u.id}`,
          direction: 'in',
          source: 'Facilities',
          title: `${u.facilityName} · ${u.customerName}`,
          amount: Number(u.amountPaid || 0),
          date: (u.usageDate || u.createdAt).slice(0, 10),
        });
      }
    });

    StorageService.getStockPurchases().forEach((p) => {
      if (Number(p.totalCost || 0) > 0 && inPeriod(p.date || p.createdAt)) {
        rows.push({
          id: `cf-p-${p.id}`,
          direction: 'out',
          source: 'Purchases',
          title: `Stock Purchase: ${p.productName}`,
          amount: Number(p.totalCost || 0),
          date: (p.date || p.createdAt).slice(0, 10),
        });
      }
    });

    StorageService.getInventoryExpenses().forEach((ex) => {
      if (Number(ex.amount || 0) > 0 && inPeriod(ex.date || ex.createdAt)) {
        rows.push({
          id: `cf-e-${ex.id}`,
          direction: 'out',
          source: 'Expenses',
          title: ex.title,
          amount: Number(ex.amount || 0),
          date: (ex.date || ex.createdAt).slice(0, 10),
        });
      }
    });

    StorageService.getStaffSalaryPayments().forEach((sp) => {
      if (Number(sp.amount || 0) > 0 && inPeriod(sp.date || sp.createdAt)) {
        rows.push({
          id: `cf-sal-${sp.id}`,
          direction: 'out',
          source: 'Payroll',
          title: `Staff ${sp.type}: ${sp.notes || sp.workerId}`,
          amount: Number(sp.amount || 0),
          date: (sp.date || sp.createdAt).slice(0, 10),
        });
      }
    });

    transactions.forEach((t) => {
      if (inPeriod(t.date || t.createdAt)) {
        rows.push({
          id: `cf-m-${t.id}`,
          direction: t.type === 'money_in' ? 'in' : 'out',
          source: t.category || 'Money Tx',
          title: t.title,
          amount: Number(t.amount || 0),
          date: (t.date || t.createdAt).slice(0, 10),
        });
      }
    });

    rows.sort((a, b) => b.date.localeCompare(a.date));
    const totalIn = roundCurrency(rows.filter((r) => r.direction === 'in').reduce((s, r) => s + r.amount, 0));
    const totalOut = roundCurrency(rows.filter((r) => r.direction === 'out').reduce((s, r) => s + r.amount, 0));
    return {
      rows,
      totalIn,
      totalOut,
      net: roundCurrency(totalIn - totalOut),
    };
  }, [cfPeriod, activeFy, transactions]);

  // ==================== 1. REGISTER CASH VIEW ====================
  if (feature === 'register_cash') {
    const openSessions = sessions.filter((s) => s.status === 'open');
    const closedSessions = sessions.filter((s) => s.status === 'closed');

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Register Cash ({openSessions.length} Open)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Track till opening float, pay-ins, cash drops, and closing variance.
            </p>
          </div>
          {adminPerms.add && (
            <button
              type="button"
              onClick={() => setShowOpenRegForm((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Open Register</span>
            </button>
          )}
        </div>

        {showOpenRegForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!adminPerms.add) return;
              const br = branches.find((b) => b.id === regBranchId);
              StorageService.openCashRegister({
                registerName: regName.trim() || 'Main Till',
                openingFloat: Number(regFloat) || 0,
                branchId: br?.id,
                branchName: br?.name,
                notes: regNotes.trim() || undefined,
              });
              setShowOpenRegForm(false);
              setRegFloat('0');
              setRegNotes('');
              reloadAll();
              showToast('Cash register opened.');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">Open New Cash Register Shift</h4>
              <button type="button" onClick={() => setShowOpenRegForm(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Register / Till Name *"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                required
              />
              <input
                type="number"
                min="0"
                step="any"
                value={regFloat}
                onChange={(e) => setRegFloat(e.target.value)}
                placeholder={`Opening Float (${currency})`}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <select
                value={regBranchId}
                onChange={(e) => setRegBranchId(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              >
                <option value="">All / Default Branch</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between gap-3">
              <input
                type="text"
                value={regNotes}
                onChange={(e) => setRegNotes(e.target.value)}
                placeholder="Shift notes (optional)"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                Start Shift
              </button>
            </div>
          </form>
        )}

        {openSessions.map((s) => {
          const cashSales = computeCashSalesSince(s.openedAt);
          const payIns = (s.movements || []).filter((m) => m.type === 'cash_in').reduce((sum, m) => sum + m.amount, 0);
          const cashOuts = (s.movements || []).filter((m) => m.type === 'cash_out').reduce((sum, m) => sum + m.amount, 0);
          const expected = roundCurrency(s.openingFloat + cashSales + payIns - cashOuts);

          return (
            <div
              key={s.id}
              className="bg-white dark:bg-slate-900 border-2 border-[#0E6A33]/40 dark:border-emerald-700/60 rounded-2xl p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950 text-[#0E6A33] dark:text-emerald-300">
                      Open Shift
                    </span>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">{s.registerName}</span>
                    {s.branchName && <span className="text-xs text-slate-500">· {s.branchName}</span>}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Opened by {s.openedByName} · {new Date(s.openedAt).toLocaleString()}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-bold text-slate-500">Expected Drawer</div>
                  <div className="text-lg font-black text-[#0E6A33] dark:text-emerald-400">
                    {formatCurrency(expected, currency)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                  <div className="text-slate-500">Opening Float</div>
                  <div className="font-extrabold text-slate-900 dark:text-white">{formatCurrency(s.openingFloat, currency)}</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                  <div className="text-slate-500">Cash Sales</div>
                  <div className="font-extrabold text-[#0E6A33] dark:text-emerald-400">+{formatCurrency(cashSales, currency)}</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                  <div className="text-slate-500">Pay-Ins</div>
                  <div className="font-extrabold text-emerald-700 dark:text-emerald-400">+{formatCurrency(payIns, currency)}</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                  <div className="text-slate-500">Cash Drops / Out</div>
                  <div className="font-extrabold text-rose-600">-{formatCurrency(cashOuts, currency)}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {(adminPerms.add || adminPerms.edit) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoveSessionId(moveSessionId === s.id ? null : s.id);
                      setCloseSessionId(null);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    + Pay-In / Cash Drop
                  </button>
                )}
                {adminPerms.edit && (
                  <button
                    type="button"
                    onClick={() => {
                      setCloseSessionId(closeSessionId === s.id ? null : s.id);
                      setMoveSessionId(null);
                      setCountedCash(String(expected));
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Close Register</span>
                  </button>
                )}
              </div>

              {moveSessionId === s.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    StorageService.addCashRegisterMovement(s.id, {
                      type: moveType,
                      amount: Number(moveAmount) || 0,
                      reason: moveReason,
                    });
                    setMoveSessionId(null);
                    setMoveAmount('');
                    setMoveReason('');
                    reloadAll();
                    showToast('Cash register movement recorded.');
                  }}
                  className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 space-y-2"
                >
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <select
                      value={moveType}
                      onChange={(e) => setMoveType(e.target.value as 'cash_in' | 'cash_out')}
                      className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      <option value="cash_in">Cash In (Pay-In)</option>
                      <option value="cash_out">Cash Out (Drop / Payout)</option>
                    </select>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={moveAmount}
                      onChange={(e) => setMoveAmount(e.target.value)}
                      placeholder="Amount *"
                      className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      required
                    />
                    <input
                      type="text"
                      value={moveReason}
                      onChange={(e) => setMoveReason(e.target.value)}
                      placeholder="Reason (e.g. Safe drop, change)"
                      className="col-span-2 sm:col-span-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      required
                    />
                    <button
                      type="submit"
                      className="col-span-2 sm:col-span-1 px-3 py-2 rounded-lg bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Save Entry
                    </button>
                  </div>
                </form>
              )}

              {closeSessionId === s.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    StorageService.closeCashRegister(s.id, {
                      expectedClosingCash: expected,
                      actualCountedCash: Number(countedCash) || 0,
                      notes: closeNotes,
                    });
                    setCloseSessionId(null);
                    setCloseNotes('');
                    reloadAll();
                    showToast('Register closed & reconciled.');
                  }}
                  className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={countedCash}
                      onChange={(e) => setCountedCash(e.target.value)}
                      placeholder={`Counted Cash (${currency})`}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                      required
                    />
                    <input
                      type="text"
                      value={closeNotes}
                      onChange={(e) => setCloseNotes(e.target.value)}
                      placeholder="Closing notes"
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold cursor-pointer"
                    >
                      Confirm Close (Var: {formatCurrency(roundCurrency((Number(countedCash) || 0) - expected), currency)})
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })}

        {sessions.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            No cash register shifts opened yet. Click Open Register to track your till float and daily cash reconciliation.
          </div>
        )}

        {closedSessions.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
              Closed Shifts ({closedSessions.length})
            </h4>
            {closedSessions.map((s) => (
              <div
                key={s.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">{s.registerName}</div>
                  <div className="text-xs text-slate-500">
                    Closed {s.closedAt ? new Date(s.closedAt).toLocaleString() : ''} · Expected{' '}
                    {formatCurrency(s.expectedClosingCash || 0, currency)} · Counted{' '}
                    {formatCurrency(s.actualCountedCash || 0, currency)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-xs font-black ${
                      (s.variance || 0) === 0
                        ? 'text-[#0E6A33]'
                        : (s.variance || 0) > 0
                        ? 'text-indigo-600'
                        : 'text-rose-600'
                    }`}
                  >
                    {(s.variance || 0) >= 0 ? '+' : ''}
                    {formatCurrency(s.variance || 0, currency)}
                  </span>
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() => {
                        StorageService.deleteCashRegisterSession(s.id);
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

  // ==================== 2. SALES LEADS VIEW ====================
  if (feature === 'sales_leads') {
    const pipelineValue = leads
      .filter((l) => l.stage !== 'Lost')
      .reduce((sum, l) => sum + Number(l.expectedValue || 0), 0);
    const wonValue = leads
      .filter((l) => l.stage === 'Won')
      .reduce((sum, l) => sum + Number(l.expectedValue || 0), 0);

    const filtered = leads.filter((l) => {
      if (leadStageFilter !== 'ALL' && l.stage !== leadStageFilter) return false;
      const q = leadSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        (l.company || '').toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
            <div className="text-[11px] font-bold text-slate-500">Total Leads</div>
            <div className="text-lg font-black text-slate-900 dark:text-white">{leads.length}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
            <div className="text-[11px] font-bold text-slate-500">Pipeline Value</div>
            <div className="text-base font-black text-indigo-600 dark:text-indigo-400">
              {formatCurrency(pipelineValue, currency)}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500">Won Deals</div>
              <div className="text-base font-black text-[#0E6A33] dark:text-emerald-400">
                {formatCurrency(wonValue, currency)}
              </div>
            </div>
            {adminPerms.add && (
              <button
                type="button"
                onClick={() => {
                  setEditingLeadId(null);
                  setLeadName('');
                  setLeadPhone('');
                  setLeadEmail('');
                  setLeadCompany('');
                  setLeadSource('Walk-in');
                  setLeadValue('0');
                  setLeadStage('New');
                  setLeadStaffId('');
                  setLeadFollowUp('');
                  setLeadNotes('');
                  setShowLeadForm(true);
                }}
                className="px-3 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Lead</span>
              </button>
            )}
          </div>
        </div>

        {showLeadForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editingLeadId ? !adminPerms.edit : !adminPerms.add) return;
              const staff = workers.find((w) => w.id === leadStaffId);
              StorageService.saveSalesLead({
                id: editingLeadId || undefined,
                name: leadName.trim(),
                phone: leadPhone.trim(),
                email: leadEmail.trim() || undefined,
                company: leadCompany.trim() || undefined,
                source: leadSource,
                expectedValue: Number(leadValue) || 0,
                stage: leadStage,
                assignedStaffId: staff?.id,
                assignedStaffName: staff?.name,
                followUpDate: leadFollowUp || undefined,
                notes: leadNotes.trim() || undefined,
              });
              setShowLeadForm(false);
              setEditingLeadId(null);
              reloadAll();
              showToast(editingLeadId ? 'Lead updated.' : 'Sales lead added.');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingLeadId ? 'Edit Sales Lead' : 'Add New Sales Lead'}
              </h4>
              <button type="button" onClick={() => setShowLeadForm(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="Contact Name *"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
              <input
                type="text"
                value={leadPhone}
                onChange={(e) => setLeadPhone(e.target.value)}
                placeholder="Phone Number *"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
              <input
                type="text"
                value={leadCompany}
                onChange={(e) => setLeadCompany(e.target.value)}
                placeholder="Company / Organization"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="email"
                value={leadEmail}
                onChange={(e) => setLeadEmail(e.target.value)}
                placeholder="Email"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="number"
                min="0"
                step="any"
                value={leadValue}
                onChange={(e) => setLeadValue(e.target.value)}
                placeholder={`Expected Deal Value (${currency})`}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <select
                value={leadStage}
                onChange={(e) => setLeadStage(e.target.value as SalesLeadStage)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {LEAD_STAGES.map((st) => (
                  <option key={st} value={st}>
                    Stage: {st}
                  </option>
                ))}
              </select>
              <select
                value={leadSource}
                onChange={(e) => setLeadSource(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {['Walk-in', 'Referral', 'WhatsApp', 'QR Code', 'Phone Call', 'Social Media', 'Other'].map((src) => (
                  <option key={src} value={src}>
                    Source: {src}
                  </option>
                ))}
              </select>
              <select
                value={leadStaffId}
                onChange={(e) => setLeadStaffId(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="">Assign Staff (Optional)</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.role})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="date"
                value={leadFollowUp}
                onChange={(e) => setLeadFollowUp(e.target.value)}
                title="Follow-up date"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                value={leadNotes}
                onChange={(e) => setLeadNotes(e.target.value)}
                placeholder="Notes"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
              >
                {editingLeadId ? 'Update Lead' : 'Save Lead'}
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={leadSearch}
              onChange={(e) => setLeadSearch(e.target.value)}
              placeholder="Search sales leads..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <select
            value={leadStageFilter}
            onChange={(e) => setLeadStageFilter(e.target.value as 'ALL' | SalesLeadStage)}
            className="px-3 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-extrabold"
          >
            <option value="ALL">All Stages</option>
            {LEAD_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            No sales leads found. Add leads to track follow-ups and convert prospects to Clients.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((lead) => (
              <div
                key={lead.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">{lead.name}</span>
                      {lead.company && <span className="text-xs text-slate-500">({lead.company})</span>}
                      {lead.convertedCustomerId && (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-emerald-50 text-[#0E6A33]">
                          Converted to Client
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {lead.phone}
                      {lead.source ? ` · ${lead.source}` : ''}
                      {lead.followUpDate ? ` · Follow-up: ${lead.followUpDate}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-black text-[#0E6A33] dark:text-emerald-400">
                      {formatCurrency(lead.expectedValue, currency)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <select
                    value={lead.stage}
                    disabled={!adminPerms.edit}
                    onChange={(e) => {
                      StorageService.saveSalesLead({ ...lead, stage: e.target.value as SalesLeadStage });
                      reloadAll();
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-extrabold"
                  >
                    {LEAD_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5">
                    {adminPerms.edit && !lead.convertedCustomerId && (
                      <button
                        type="button"
                        onClick={() => {
                          StorageService.convertSalesLeadToCustomer(lead.id);
                          reloadAll();
                          showToast(`"${lead.name}" converted to Client.`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0E6A33] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                      >
                        <UserCheck className="w-3 h-3" />
                        <span>Convert to Client</span>
                      </button>
                    )}
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLeadId(lead.id);
                          setLeadName(lead.name);
                          setLeadPhone(lead.phone);
                          setLeadEmail(lead.email || '');
                          setLeadCompany(lead.company || '');
                          setLeadSource(lead.source || 'Walk-in');
                          setLeadValue(String(lead.expectedValue || 0));
                          setLeadStage(lead.stage);
                          setLeadStaffId(lead.assignedStaffId || '');
                          setLeadFollowUp(lead.followUpDate || '');
                          setLeadNotes(lead.notes || '');
                          setShowLeadForm(true);
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() => {
                          StorageService.deleteSalesLead(lead.id);
                          reloadAll();
                        }}
                        className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==================== 3. CASH FLOW VIEW ====================
  if (feature === 'cash_flow') {
    const visibleRows = cashFlowSummary.rows.filter((r) => {
      const q = cfSearch.trim().toLowerCase();
      if (!q) return true;
      return r.title.toLowerCase().includes(q) || r.source.toLowerCase().includes(q);
    });

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl">
          {([
            { id: 'today', label: 'Today' },
            { id: 'month', label: 'This Month' },
            { id: 'fy', label: activeFy?.label || 'Active FY' },
            { id: 'all', label: 'All Time' },
          ] as const).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setCfPeriod(p.id)}
              className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer truncate px-1 ${
                cfPeriod === p.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4">
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5" /> Total Cash In
            </div>
            <div className="text-lg font-black text-[#0E6A33] dark:text-emerald-400 mt-1">
              {formatCurrency(cashFlowSummary.totalIn, currency)}
            </div>
          </div>
          <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-2xl p-4">
            <div className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5" /> Total Cash Out
            </div>
            <div className="text-lg font-black text-rose-600 dark:text-rose-400 mt-1">
              {formatCurrency(cashFlowSummary.totalOut, currency)}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <div className="text-xs font-bold text-slate-500 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> Net Cash Flow
            </div>
            <div
              className={`text-lg font-black mt-1 ${
                cashFlowSummary.net >= 0 ? 'text-[#0E6A33] dark:text-emerald-400' : 'text-rose-600'
              }`}
            >
              {formatCurrency(cashFlowSummary.net, currency)}
            </div>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={cfSearch}
            onChange={(e) => setCfSearch(e.target.value)}
            placeholder="Filter cash flow entries..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          />
        </div>

        {visibleRows.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            No cash flow movements found for this period.
          </div>
        ) : (
          <div className="space-y-2">
            {visibleRows.slice(0, 100).map((row) => (
              <div
                key={row.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{row.title}</div>
                  <div className="text-xs text-slate-500">
                    {row.source} · {row.date}
                  </div>
                </div>
                <div
                  className={`text-sm font-black shrink-0 ${
                    row.direction === 'in' ? 'text-[#0E6A33] dark:text-emerald-400' : 'text-rose-600'
                  }`}
                >
                  {row.direction === 'in' ? '+' : '-'}
                  {formatCurrency(row.amount, currency)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==================== 4. MONEY TRANSACTIONS VIEW ====================
  if (feature === 'money_transactions') {
    const filtered = transactions.filter((t) => {
      if (mtxTypeFilter !== 'all' && t.type !== mtxTypeFilter) return false;
      if (mtxMethodFilter !== 'all' && t.paymentMethod !== mtxMethodFilter) return false;
      const q = mtxSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.partyName || '').toLowerCase().includes(q)
      );
    });
    const inSum = filtered.filter((t) => t.type === 'money_in').reduce((s, t) => s + t.amount, 0);
    const outSum = filtered.filter((t) => t.type === 'money_out').reduce((s, t) => s + t.amount, 0);

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Money Transactions ({filtered.length})
            </h3>
            <p className="text-xs text-slate-500">
              In: <strong className="text-[#0E6A33]">{formatCurrency(inSum, currency)}</strong> · Out:{' '}
              <strong className="text-rose-600">{formatCurrency(outSum, currency)}</strong>
            </p>
          </div>
          {adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                setEditingMtxId(null);
                setMtxType('money_in');
                setMtxCategory(MONEY_IN_CATEGORIES[0]);
                setMtxTitle('');
                setMtxAmount('');
                setMtxMethod('Cash');
                setMtxAccount('');
                setMtxParty('');
                setMtxRef('');
                setMtxDate(new Date().toISOString().slice(0, 10));
                setMtxNotes('');
                setShowMtxForm(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Transaction</span>
            </button>
          )}
        </div>

        {showMtxForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editingMtxId ? !adminPerms.edit : !adminPerms.add) return;
              StorageService.saveMoneyTransaction({
                id: editingMtxId || undefined,
                type: mtxType,
                category: mtxCategory,
                title: mtxTitle.trim(),
                amount: Number(mtxAmount) || 0,
                paymentMethod: mtxMethod,
                accountLabel: mtxAccount.trim() || undefined,
                partyName: mtxParty.trim() || undefined,
                referenceNumber: mtxRef.trim() || undefined,
                date: mtxDate,
                notes: mtxNotes.trim() || undefined,
              });
              setShowMtxForm(false);
              setEditingMtxId(null);
              reloadAll();
              showToast('Transaction saved.');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingMtxId ? 'Edit Money Transaction' : 'New Money Transaction'}
              </h4>
              <button type="button" onClick={() => setShowMtxForm(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMtxType('money_in');
                  setMtxCategory(MONEY_IN_CATEGORIES[0]);
                }}
                className={`py-2 rounded-xl border text-xs font-extrabold cursor-pointer ${
                  mtxType === 'money_in'
                    ? 'bg-emerald-50 border-[#0E6A33] text-[#0E6A33]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                Money In (+)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMtxType('money_out');
                  setMtxCategory(MONEY_OUT_CATEGORIES[0]);
                }}
                className={`py-2 rounded-xl border text-xs font-extrabold cursor-pointer ${
                  mtxType === 'money_out'
                    ? 'bg-rose-50 border-rose-600 text-rose-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                Money Out (-)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={mtxTitle}
                onChange={(e) => setMtxTitle(e.target.value)}
                placeholder="Description / Title *"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
              <input
                type="number"
                min="0.01"
                step="any"
                value={mtxAmount}
                onChange={(e) => setMtxAmount(e.target.value)}
                placeholder={`Amount (${currency}) *`}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
              <select
                value={mtxCategory}
                onChange={(e) => setMtxCategory(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {(mtxType === 'money_in' ? MONEY_IN_CATEGORIES : MONEY_OUT_CATEGORIES).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <select
                value={mtxMethod}
                onChange={(e) => setMtxMethod(e.target.value as PaymentMethod)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                {PAYMENT_METHOD_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={mtxAccount}
                onChange={(e) => setMtxAccount(e.target.value)}
                placeholder="Account / Wallet"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                value={mtxParty}
                onChange={(e) => setMtxParty(e.target.value)}
                placeholder="Party / Person"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="date"
                value={mtxDate}
                onChange={(e) => setMtxDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
              >
                Save Transaction
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={mtxSearch}
              onChange={(e) => setMtxSearch(e.target.value)}
              placeholder="Search transactions..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <select
            value={mtxTypeFilter}
            onChange={(e) => setMtxTypeFilter(e.target.value as 'all' | MoneyTransactionType)}
            className="px-3 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold"
          >
            <option value="all">All Types</option>
            <option value="money_in">Money In</option>
            <option value="money_out">Money Out</option>
          </select>
          <select
            value={mtxMethodFilter}
            onChange={(e) => setMtxMethodFilter(e.target.value as 'all' | PaymentMethod)}
            className="px-3 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold"
          >
            <option value="all">All Methods</option>
            {PAYMENT_METHOD_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            No money transactions recorded yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((t) => (
              <div
                key={t.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{t.title}</div>
                  <div className="text-xs text-slate-500">
                    {t.category} · {t.paymentMethod} · {t.date}
                    {t.partyName ? ` · ${t.partyName}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-sm font-black ${
                      t.type === 'money_in' ? 'text-[#0E6A33] dark:text-emerald-400' : 'text-rose-600'
                    }`}
                  >
                    {t.type === 'money_in' ? '+' : '-'}
                    {formatCurrency(t.amount, currency)}
                  </span>
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() => {
                        StorageService.deleteMoneyTransaction(t.id);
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

  // ==================== 5. CONFIGURATIONS VIEW ====================
  if (feature === 'configurations') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!adminPerms.edit) {
            showToast('Your admin role does not permit editing configurations.');
            return;
          }
          const updatedSettings: AppSettings = {
            ...settings,
            currency: cfgCurrency,
            receiptPrefix: cfgReceiptPrefix.trim() || 'REC-',
            nextReceiptNumber: Math.max(1, Number(cfgNextReceipt) || 1),
            invoicePrefix: cfgInvoicePrefix.trim() || 'INV-',
            nextInvoiceNumber: Math.max(1, Number(cfgNextInvoice) || 1),
            numberPadding: Math.max(1, Math.min(8, Number(cfgPadding) || 3)),
            defaultTaxRate: Math.max(0, Number(cfgTaxRate) || 0),
            defaultPaymentMethod: cfgPayMethod,
            defaultPaymentTerms: cfgPayTerms.trim() || 'Due on Receipt',
            defaultDueDateDays: Math.max(0, Number(cfgDueDays) || 0),
            allowNegativeInventory: cfgAllowNegStock,
            stockDisplayMode: cfgStockDisplay,
            expiryWarningDays: Math.max(1, Number(cfgExpWarnDays) || 90),
            expiryCriticalDays: Math.max(1, Number(cfgExpCritDays) || 30),
            customFooter: cfgFooter,
          };
          onUpdateSettings(updatedSettings);
          if (business.currency !== cfgCurrency || business.customFooter !== cfgFooter) {
            onUpdateBusiness({ ...business, currency: cfgCurrency, customFooter: cfgFooter });
          }
          StorageService.logActivity({
            module: 'Configurations',
            action: 'edited',
            summary: `Updated business configurations (Currency: ${cfgCurrency}, Tax: ${cfgTaxRate}%)`,
          });
          reloadAll();
          showToast('Configurations saved.');
        }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-[#0E6A33]" />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Business &amp; App Configurations</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Business Currency</label>
            <select
              value={cfgCurrency}
              onChange={(e) => setCfgCurrency(e.target.value)}
              disabled={!adminPerms.edit}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} - {c.name} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Default Payment Method</label>
            <select
              value={cfgPayMethod}
              onChange={(e) => setCfgPayMethod(e.target.value as PaymentMethod)}
              disabled={!adminPerms.edit}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {PAYMENT_METHOD_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Receipt Prefix</label>
            <input
              type="text"
              value={cfgReceiptPrefix}
              onChange={(e) => setCfgReceiptPrefix(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Next Receipt #</label>
            <input
              type="number"
              min="1"
              value={cfgNextReceipt}
              onChange={(e) => setCfgNextReceipt(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Invoice Prefix</label>
            <input
              type="text"
              value={cfgInvoicePrefix}
              onChange={(e) => setCfgInvoicePrefix(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Next Invoice #</label>
            <input
              type="number"
              min="1"
              value={cfgNextInvoice}
              onChange={(e) => setCfgNextInvoice(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Number Padding</label>
            <input
              type="number"
              min="1"
              max="8"
              value={cfgPadding}
              onChange={(e) => setCfgPadding(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Default Tax Rate (%)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={cfgTaxRate}
              onChange={(e) => setCfgTaxRate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Default Payment Terms</label>
            <input
              type="text"
              value={cfgPayTerms}
              onChange={(e) => setCfgPayTerms(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Invoice Due Days</label>
            <input
              type="number"
              min="0"
              value={cfgDueDays}
              onChange={(e) => setCfgDueDays(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Stock Display Mode</label>
            <select
              value={cfgStockDisplay}
              onChange={(e) => setCfgStockDisplay(e.target.value as StockDisplayMode)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            >
              <option value="both">Both (Units &amp; Base)</option>
              <option value="breakdown">Pack Breakdown Only</option>
              <option value="base">Base Units Only</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Expiry Warning (Days)</label>
            <input
              type="number"
              min="1"
              value={cfgExpWarnDays}
              onChange={(e) => setCfgExpWarnDays(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">Critical Expiry (Days)</label>
            <input
              type="number"
              min="1"
              value={cfgExpCritDays}
              onChange={(e) => setCfgExpCritDays(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={cfgAllowNegStock}
              onChange={(e) => setCfgAllowNegStock(e.target.checked)}
            />
            <span>Allow negative inventory when selling out-of-stock items</span>
          </label>
          <input
            type="text"
            value={cfgFooter}
            onChange={(e) => setCfgFooter(e.target.value)}
            placeholder="Custom Receipt / Invoice Footer Message"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          />
        </div>

        {adminPerms.edit && (
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
            >
              Save Configurations
            </button>
          </div>
        )}
      </form>
    );
  }

  // ==================== 6. FINANCIAL YEAR VIEW ====================
  if (feature === 'financial_year') {
    const computeYearSummary = (fy: FinancialYearConfig) => {
      const inFy = (d?: string) => {
        const dt = (d || '').slice(0, 10);
        return Boolean(dt && dt >= fy.startDate && dt <= fy.endDate);
      };
      const salesRev = StorageService.getInventorySales()
        .filter((s) => !s.sourceOrderId && inFy(s.date || s.createdAt))
        .reduce((sum, s) => sum + Number(s.totalPrice || 0), 0);
      const purchCost = StorageService.getStockPurchases()
        .filter((p) => inFy(p.date || p.createdAt))
        .reduce((sum, p) => sum + Number(p.totalCost || 0), 0);
      const expCost = StorageService.getInventoryExpenses()
        .filter((ex) => inFy(ex.date || ex.createdAt))
        .reduce((sum, ex) => sum + Number(ex.amount || 0), 0);
      return {
        revenue: roundCurrency(salesRev),
        purchases: roundCurrency(purchCost),
        expenses: roundCurrency(expCost),
        net: roundCurrency(salesRev - purchCost - expCost),
      };
    };

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Financial Years ({financialYears.length})
            </h3>
            <p className="text-xs text-slate-500">Define fiscal periods and review annual financial summaries.</p>
          </div>
          {adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                const yr = new Date().getFullYear() + 1;
                setEditingFyId(null);
                setFyLabel(`FY ${yr}`);
                setFyStart(`${yr}-01-01`);
                setFyEnd(`${yr}-12-31`);
                setFyOpening('0');
                setFyStatus('Upcoming');
                setFyNotes('');
                setShowFyForm(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>New Fiscal Year</span>
            </button>
          )}
        </div>

        {showFyForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editingFyId ? !adminPerms.edit : !adminPerms.add) return;
              StorageService.saveFinancialYear({
                id: editingFyId || undefined,
                label: fyLabel.trim(),
                startDate: fyStart,
                endDate: fyEnd,
                status: fyStatus,
                openingBalance: Number(fyOpening) || 0,
                notes: fyNotes.trim() || undefined,
              });
              setShowFyForm(false);
              setEditingFyId(null);
              reloadAll();
              showToast('Financial year saved.');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingFyId ? 'Edit Financial Year' : 'Add Financial Year'}
              </h4>
              <button type="button" onClick={() => setShowFyForm(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={fyLabel}
                onChange={(e) => setFyLabel(e.target.value)}
                placeholder="Label (e.g. FY 2026) *"
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
              <input
                type="date"
                value={fyStart}
                onChange={(e) => setFyStart(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
              <input
                type="date"
                value={fyEnd}
                onChange={(e) => setFyEnd(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="number"
                step="any"
                value={fyOpening}
                onChange={(e) => setFyOpening(e.target.value)}
                placeholder={`Opening Balance (${currency})`}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <select
                value={fyStatus}
                onChange={(e) => setFyStatus(e.target.value as 'Active' | 'Closed' | 'Upcoming')}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="Active">Active</option>
                <option value="Upcoming">Upcoming</option>
                <option value="Closed">Closed</option>
              </select>
              <input
                type="text"
                value={fyNotes}
                onChange={(e) => setFyNotes(e.target.value)}
                placeholder="Notes"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
              >
                Save Financial Year
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          {financialYears.map((fy) => {
            const sum = computeYearSummary(fy);
            return (
              <div
                key={fy.id}
                className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 space-y-3 ${
                  fy.status === 'Active'
                    ? 'border-[#0E6A33] dark:border-emerald-700 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">{fy.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                          fy.status === 'Active'
                            ? 'bg-emerald-50 text-[#0E6A33]'
                            : fy.status === 'Closed'
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-indigo-50 text-indigo-700'
                        }`}
                      >
                        {fy.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {fy.startDate} &rarr; {fy.endDate}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {adminPerms.edit && fy.status !== 'Active' && (
                      <button
                        type="button"
                        onClick={() => {
                          StorageService.setActiveFinancialYear(fy.id);
                          reloadAll();
                          showToast(`${fy.label} set as Active.`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0E6A33] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Set Active</span>
                      </button>
                    )}
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFyId(fy.id);
                          setFyLabel(fy.label);
                          setFyStart(fy.startDate);
                          setFyEnd(fy.endDate);
                          setFyOpening(String(fy.openingBalance || 0));
                          setFyStatus(fy.status);
                          setFyNotes(fy.notes || '');
                          setShowFyForm(true);
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && fy.status !== 'Active' && (
                      <button
                        type="button"
                        onClick={() => {
                          StorageService.deleteFinancialYear(fy.id);
                          reloadAll();
                        }}
                        className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                    <div className="text-slate-500">Sales Revenue</div>
                    <div className="font-extrabold text-[#0E6A33] dark:text-emerald-400">
                      {formatCurrency(sum.revenue, currency)}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                    <div className="text-slate-500">Purchases</div>
                    <div className="font-extrabold text-slate-800 dark:text-slate-200">
                      {formatCurrency(sum.purchases, currency)}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                    <div className="text-slate-500">Expenses</div>
                    <div className="font-extrabold text-rose-600">{formatCurrency(sum.expenses, currency)}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                    <div className="text-slate-500">Net Period</div>
                    <div className={`font-black ${sum.net >= 0 ? 'text-[#0E6A33]' : 'text-rose-600'}`}>
                      {formatCurrency(sum.net, currency)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== 7. ACTIVITY LOGS VIEW ====================
  const modulesList = Array.from(new Set(activityLogs.map((l) => l.module))).sort();
  const filteredLogs = activityLogs.filter((log) => {
    if (logModuleFilter !== 'ALL' && log.module !== logModuleFilter) return false;
    if (logActionFilter !== 'ALL' && log.action !== logActionFilter) return false;
    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      log.summary.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      log.module.toLowerCase().includes(q)
    );
  });

  const handleExportLogs = async () => {
    const csvRows = [
      ['Timestamp', 'Module', 'Action', 'Actor', 'Role', 'Email', 'Summary'].join(','),
      ...filteredLogs.map((l) =>
        [
          l.timestamp,
          l.module,
          l.action,
          l.actorName,
          l.actorRole || '',
          l.actorEmail || '',
          `"${(l.summary || '').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ].join('\n');

    await saveFile({
      filename: `brivu-activity-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      mimeType: 'text/csv',
      data: csvRows,
    });
    showToast('Activity logs exported.');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Activity Logs ({filteredLogs.length})
          </h3>
          <p className="text-xs text-slate-500">Audit trail of additions, edits, adjustments, transfers, and admin actions.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportLogs}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          {adminPerms.delete && activityLogs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                StorageService.clearActivityLogs();
                reloadAll();
                showToast('Activity logs cleared.');
              }}
              className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-extrabold text-rose-600 cursor-pointer"
            >
              Clear Logs
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={logSearch}
            onChange={(e) => setLogSearch(e.target.value)}
            placeholder="Search logs..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <select
          value={logModuleFilter}
          onChange={(e) => setLogModuleFilter(e.target.value)}
          className="px-3 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold"
        >
          <option value="ALL">All Modules</option>
          {modulesList.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={logActionFilter}
          onChange={(e) => setLogActionFilter(e.target.value)}
          className="px-3 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold"
        >
          <option value="ALL">All Actions</option>
          {['added', 'edited', 'deleted', 'adjusted', 'transferred', 'viewed', 'system'].map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center space-y-2">
          <Activity className="w-7 h-7 text-slate-400 mx-auto" />
          <div className="text-xs text-slate-500">
            No activity logs recorded yet. Actions inside More Features &amp; Management will appear here automatically.
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredLogs.slice(0, 150).map((log) => (
            <div
              key={log.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {log.module}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300">
                    {log.action}
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
              </div>
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">{log.summary}</div>
              <div className="text-[11px] text-slate-500">
                By {log.actorName}
                {log.actorRole ? ` (${log.actorRole})` : ''}
                {log.actorEmail ? ` · ${log.actorEmail}` : ''}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
