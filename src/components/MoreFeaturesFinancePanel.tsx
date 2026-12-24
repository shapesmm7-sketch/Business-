import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  Clock,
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
  StaffShiftSchedule,
  StockDisplayMode,
} from '../types';
import { StorageService } from '../services/storage';
import { saveFile } from '../services/fileSaver';
import { formatCurrency, SUPPORTED_CURRENCIES } from '../utils/currencies';
import { roundCurrency } from '../utils/unitConversion';
import { PhoneInputField } from './PhoneInputField';
import { CashRegisterAnalyticsSection, CashRegisterLedgerSection } from './CashRegisterAnalyticsSection';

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

  useEffect(() => {
    const syncSessionsAndData = () => {
      setSessions(StorageService.getCashRegisterSessions());
      setTransactions(StorageService.getMoneyTransactions());
      setActivityLogs(StorageService.getActivityLogs());
    };
    window.addEventListener('brivu_more_features_changed', syncSessionsAndData);
    window.addEventListener('brivu_data_refreshed', syncSessionsAndData);
    window.addEventListener('brivu_inventory_changed', syncSessionsAndData);
    window.addEventListener('storage', syncSessionsAndData);
    return () => {
      window.removeEventListener('brivu_more_features_changed', syncSessionsAndData);
      window.removeEventListener('brivu_data_refreshed', syncSessionsAndData);
      window.removeEventListener('brivu_inventory_changed', syncSessionsAndData);
      window.removeEventListener('storage', syncSessionsAndData);
    };
  }, []);

  // ==================== 1. REGISTER CASH STATE ====================
  const [showOpenRegForm, setShowOpenRegForm] = useState(false);
  const [regName, setRegName] = useState('Main Till');
  const [regWorkerId, setRegWorkerId] = useState('');
  const [regCashierName, setRegCashierName] = useState('');
  const [regBranchId, setRegBranchId] = useState('');
  const [regFloat, setRegFloat] = useState('');
  const [regEndTime, setRegEndTime] = useState('');
  const [regNotes, setRegNotes] = useState('');
  const [moveSessionId, setMoveSessionId] = useState<string | null>(null);
  const [moveType, setMoveType] = useState<'cash_in' | 'cash_out' | 'cash_drop'>('cash_in');
  const [moveAmount, setMoveAmount] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [closeSessionId, setCloseSessionId] = useState<string | null>(null);
  const [countedCash, setCountedCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [editEndSessionId, setEditEndSessionId] = useState<string | null>(null);
  const [editEndTimeValue, setEditEndTimeValue] = useState('');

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
  const [leadValue, setLeadValue] = useState('');
  const [leadStage, setLeadStage] = useState<SalesLeadStage>('New');
  const [leadStaffId, setLeadStaffId] = useState('');
  const [leadFollowUp, setLeadFollowUp] = useState('');
  const [leadNotes, setLeadNotes] = useState('');
  const [confirmConvertLead, setConfirmConvertLead] = useState<SalesLead | null>(null);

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
  const [cfgAutoRegEnabled, setCfgAutoRegEnabled] = useState(Boolean(settings.autoCashRegisterEnabled));
  const [cfgShiftSchedules, setCfgShiftSchedules] = useState<StaffShiftSchedule[]>(() =>
    Array.isArray(settings.staffShiftSchedules) ? settings.staffShiftSchedules : []
  );
  const [newShiftWorkerId, setNewShiftWorkerId] = useState('');
  const [newShiftName, setNewShiftName] = useState('');
  const [newShiftStart, setNewShiftStart] = useState('08:00');
  const [newShiftEnd, setNewShiftEnd] = useState('19:00');
  const [newShiftFloat, setNewShiftFloat] = useState('');
  const [newShiftRegName, setNewShiftRegName] = useState('');
  const [newShiftBranchId, setNewShiftBranchId] = useState('');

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
    const formatDateTime = (iso?: string) => {
      if (!iso) return '—';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleString(undefined, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    };

    const computeScheduledEndIso = (endHHmm: string, fromDate = new Date()): string | undefined => {
      if (!/^\d{2}:\d{2}$/.test(endHHmm)) return undefined;
      const [hh, mm] = endHHmm.split(':').map(Number);
      const endDt = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate(), hh, mm, 0, 0);
      if (endDt.getTime() <= fromDate.getTime()) {
        endDt.setDate(endDt.getDate() + 1);
      }
      return endDt.toISOString();
    };

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Register Cash ({openSessions.length} Open)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically records every payment, sale, fee, expense &amp; payout when open, with full shift analytics.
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
              const selectedWorker = workers.find((w) => w.id === regWorkerId);
              const cashier = regCashierName.trim() || selectedWorker?.name || '';
              if (!cashier) {
                showToast('Please enter your name or choose a worker from the list.');
                return;
              }
              const br = branches.find((b) => b.id === regBranchId);
              const scheduledEndAt = regEndTime ? computeScheduledEndIso(regEndTime) : undefined;
              StorageService.openCashRegister({
                registerName: regName.trim() || 'Main Till',
                openingFloat: Number(regFloat) || 0,
                openedByName: cashier,
                assignedWorkerId: selectedWorker?.id,
                scheduledEndTime: regEndTime || undefined,
                scheduledEndAt,
                branchId: br?.id,
                branchName: br?.name,
                notes: regNotes.trim() || undefined,
              });
              setShowOpenRegForm(false);
              setRegFloat('');
              setRegWorkerId('');
              setRegCashierName('');
              setRegEndTime('');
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Choose from Existing Workers</label>
                <select
                  value={regWorkerId}
                  onChange={(e) => {
                    const wid = e.target.value;
                    setRegWorkerId(wid);
                    const w = workers.find((x) => x.id === wid);
                    if (w) {
                      setRegCashierName(w.name);
                      const sch = (settings.staffShiftSchedules || []).find(
                        (sc) => sc.enabled && (sc.workerId === w.id || sc.staffName.toLowerCase() === w.name.toLowerCase())
                      );
                      if (sch) {
                        if (sch.endTime) setRegEndTime(sch.endTime);
                        if (sch.registerName) setRegName(sch.registerName);
                        if (sch.defaultFloat && !regFloat) setRegFloat(String(sch.defaultFloat));
                        if (sch.branchId) setRegBranchId(sch.branchId);
                      }
                    }
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">-- Select Worker (or type name below) --</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} {w.role ? `(${w.role})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Cashier / Staff Name *</label>
                <input
                  type="text"
                  value={regCashierName}
                  onChange={(e) => {
                    setRegCashierName(e.target.value);
                    if (regWorkerId) {
                      const w = workers.find((x) => x.id === regWorkerId);
                      if (w && w.name !== e.target.value) setRegWorkerId('');
                    }
                  }}
                  placeholder="Enter your name or pick a worker"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Register / Till Name *</label>
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Main Till"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Opening Float ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={regFloat}
                  onChange={(e) => setRegFloat(e.target.value)}
                  placeholder="Enter opening float"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Branch</label>
                <select
                  value={regBranchId}
                  onChange={(e) => setRegBranchId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">All / Default Branch</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Auto-Close Time (Optional)</label>
                <input
                  type="time"
                  value={regEndTime}
                  onChange={(e) => setRegEndTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500">Shift Notes (Optional)</label>
                <input
                  type="text"
                  value={regNotes}
                  onChange={(e) => setRegNotes(e.target.value)}
                  placeholder="Shift notes (optional)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
              >
                Start Shift
              </button>
            </div>
          </form>
        )}

        <CashRegisterAnalyticsSection sessions={sessions} currency={currency} />

        {openSessions.map((s) => {
          const metrics = StorageService.getCashRegisterSessionMetrics(s);
          const expected = metrics.expectedDrawerCash;
          const totalCashOut = roundCurrency(metrics.autoCashOut + metrics.manualCashOut);

          return (
            <div
              key={s.id}
              className="bg-white dark:bg-slate-900 border-2 border-[#0E6A33]/40 dark:border-emerald-700/60 rounded-2xl p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950 text-[#0E6A33] dark:text-emerald-300">
                      Open Shift
                    </span>
                    {s.autoOpened && (
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                        Auto-Opened
                      </span>
                    )}
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">{s.registerName}</span>
                    {s.branchName && <span className="text-xs text-slate-500">· {s.branchName}</span>}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 space-y-0.5">
                    <div>
                      Staff: <strong className="text-slate-700 dark:text-slate-200">{s.openedByName}</strong> · Started:{' '}
                      {formatDateTime(s.openedAt)}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-600" />
                        Closing Time:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {s.scheduledEndTime
                            ? `${s.scheduledEndTime}${s.scheduledEndAt ? ` (${new Date(s.scheduledEndAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}`
                            : 'Manual (no auto-close)'}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (editEndSessionId === s.id) {
                            setEditEndSessionId(null);
                          } else {
                            setEditEndSessionId(s.id);
                            setEditEndTimeValue(s.scheduledEndTime || '19:00');
                          }
                        }}
                        className="px-2 py-0.5 rounded-md border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-950/40"
                      >
                        Change Closing Time
                      </button>
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] font-bold text-slate-500">Expected Drawer Cash</div>
                  <div className="text-lg font-black text-[#0E6A33] dark:text-emerald-400">
                    {formatCurrency(expected, currency)}
                  </div>
                  {metrics.nonCashIn > 0 && (
                    <div className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400">
                      All Methods In: {formatCurrency(metrics.totalMoneyInAllMethods, currency)}
                    </div>
                  )}
                </div>
              </div>

              {editEndSessionId === s.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!editEndTimeValue) return;
                    const newEndAt = computeScheduledEndIso(editEndTimeValue, new Date(Math.max(Date.now(), new Date(s.openedAt).getTime())));
                    StorageService.updateCashRegisterClosingTime(s.id, editEndTimeValue, newEndAt);
                    setEditEndSessionId(null);
                    reloadAll();
                    showToast(`Closing time updated to ${editEndTimeValue}.`);
                  }}
                  className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl p-3 flex flex-wrap items-center gap-2"
                >
                  <label className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    New Closing Time:
                  </label>
                  <input
                    type="time"
                    value={editEndTimeValue}
                    onChange={(e) => setEditEndTimeValue(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    required
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Save Time
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditEndSessionId(null)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                  <div className="text-slate-500">Opening Float</div>
                  <div className="font-extrabold text-slate-900 dark:text-white">{formatCurrency(metrics.openingFloat, currency)}</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                  <div className="text-slate-500">Auto Cash In</div>
                  <div className="font-extrabold text-[#0E6A33] dark:text-emerald-400">+{formatCurrency(metrics.cashSalesAndInflows, currency)}</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                  <div className="text-slate-500">Manual Cash In</div>
                  <div className="font-extrabold text-emerald-700 dark:text-emerald-400">+{formatCurrency(metrics.manualCashIn, currency)}</div>
                </div>
                <div className="bg-indigo-50/70 dark:bg-indigo-950/30 rounded-xl p-2.5">
                  <div className="text-indigo-700 dark:text-indigo-300">Digital / Bank In</div>
                  <div className="font-extrabold text-indigo-700 dark:text-indigo-300">+{formatCurrency(metrics.nonCashIn, currency)}</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                  <div className="text-slate-500">Cash Out</div>
                  <div className="font-extrabold text-orange-600 dark:text-orange-400">-{formatCurrency(totalCashOut, currency)}</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2.5">
                  <div className="text-slate-500">Safe Drops</div>
                  <div className="font-extrabold text-rose-600 dark:text-rose-400">-{formatCurrency(metrics.cashDrops, currency)}</div>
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
                    + Cash In / Out / Drop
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
                      onChange={(e) => setMoveType(e.target.value as 'cash_in' | 'cash_out' | 'cash_drop')}
                      className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      <option value="cash_in">Cash In (Pay-In)</option>
                      <option value="cash_out">Cash Out (Payout)</option>
                      <option value="cash_drop">Cash Drop (Safe Drop)</option>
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
                      totalCashSales: metrics.cashSalesAndInflows,
                      totalCashIn: metrics.manualCashIn,
                      totalCashOut: totalCashOut,
                      totalCashDrops: metrics.cashDrops,
                      totalAllMethodsIn: metrics.totalMoneyInAllMethods,
                      totalNonCashIn: metrics.nonCashIn,
                      totalAllMethodsOut: metrics.totalMoneyOutAllMethods,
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

              <CashRegisterLedgerSection
                session={s}
                currency={currency}
                defaultExpanded={openSessions.length === 1}
              />
            </div>
          );
        })}

        {sessions.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs text-slate-500">
            No cash register shifts opened yet. Click Open Register to track your till float and daily cash reconciliation.
          </div>
        )}

        {closedSessions.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
              Closed Shifts ({closedSessions.length})
            </h4>
            {closedSessions.map((s) => {
              const metrics = StorageService.getCashRegisterSessionMetrics(s);
              const sCashIn = s.totalCashIn ?? metrics.manualCashIn;
              const sCashOut = s.totalCashOut ?? roundCurrency(metrics.autoCashOut + metrics.manualCashOut);
              const sCashDrops = s.totalCashDrops ?? metrics.cashDrops;
              const sCashSales = s.totalCashSales ?? metrics.cashSalesAndInflows;
              const sNonCashIn = s.totalNonCashIn ?? metrics.nonCashIn;
              const sAllIn = s.totalAllMethodsIn ?? metrics.totalMoneyInAllMethods;
              const totalAmount = s.actualCountedCash ?? s.expectedClosingCash ?? metrics.expectedDrawerCash;

              return (
                <div
                  key={s.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">{s.registerName}</span>
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          Closed
                        </span>
                        {s.autoClosed && (
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                            Auto-Closed
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        Staff: <strong>{s.openedByName}</strong>
                        {s.branchName ? ` · ${s.branchName}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Started: <strong>{formatDateTime(s.openedAt)}</strong> · Closed:{' '}
                        <strong>{formatDateTime(s.closedAt)}</strong>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 shrink-0">
                      <div className="text-right">
                        <div className="text-[10px] font-bold uppercase text-slate-400">Drawer Counted</div>
                        <div className="text-base font-black text-slate-900 dark:text-white">
                          {formatCurrency(totalAmount, currency)}
                        </div>
                        {sNonCashIn > 0 && (
                          <div className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400">
                            All Methods: {formatCurrency(sAllIn, currency)}
                          </div>
                        )}
                        <div
                          className={`text-[11px] font-extrabold ${
                            (s.variance || 0) === 0
                              ? 'text-[#0E6A33]'
                              : (s.variance || 0) > 0
                              ? 'text-indigo-600'
                              : 'text-rose-600'
                          }`}
                        >
                          Var: {(s.variance || 0) >= 0 ? '+' : ''}
                          {formatCurrency(s.variance || 0, currency)}
                        </div>
                      </div>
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

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2">
                      <div className="text-[10px] text-slate-500">Opening Float</div>
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {formatCurrency(s.openingFloat, currency)}
                      </div>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2">
                      <div className="text-[10px] text-slate-500">Auto Cash In</div>
                      <div className="font-extrabold text-[#0E6A33] dark:text-emerald-400">
                        +{formatCurrency(sCashSales, currency)}
                      </div>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2">
                      <div className="text-[10px] text-slate-500">Manual Cash In</div>
                      <div className="font-extrabold text-emerald-700 dark:text-emerald-400">
                        +{formatCurrency(sCashIn, currency)}
                      </div>
                    </div>
                    <div className="bg-indigo-50/70 dark:bg-indigo-950/30 rounded-xl p-2">
                      <div className="text-[10px] text-indigo-700 dark:text-indigo-300">Digital / Bank</div>
                      <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                        +{formatCurrency(sNonCashIn, currency)}
                      </div>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2">
                      <div className="text-[10px] text-slate-500">Cash Out</div>
                      <div className="font-extrabold text-orange-600 dark:text-orange-400">
                        -{formatCurrency(sCashOut, currency)}
                      </div>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-2">
                      <div className="text-[10px] text-slate-500">Safe Drops</div>
                      <div className="font-extrabold text-rose-600 dark:text-rose-400">
                        -{formatCurrency(sCashDrops, currency)}
                      </div>
                    </div>
                  </div>
                  {s.notes && <div className="text-[11px] text-slate-500 italic">{s.notes}</div>}
                  <CashRegisterLedgerSection session={s} currency={currency} />
                </div>
              );
            })}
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
                  setLeadValue('');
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
              <PhoneInputField
                compact
                value={leadPhone}
                onChange={setLeadPhone}
                placeholder="Phone Number *"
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
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Follow-up Date
                </label>
                <input
                  type="date"
                  value={leadFollowUp}
                  onChange={(e) => setLeadFollowUp(e.target.value)}
                  title="Follow-up date"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Notes
                </label>
                <input
                  type="text"
                  value={leadNotes}
                  onChange={(e) => setLeadNotes(e.target.value)}
                  placeholder="Add lead notes..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>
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
                    </div>
                    <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 mt-1 flex items-center gap-1">
                      <CalendarRange className="w-3 h-3" />
                      <span>Follow-up Date: {lead.followUpDate || 'Not scheduled'}</span>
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
                        onClick={() => setConfirmConvertLead(lead)}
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
                          setLeadValue(lead.expectedValue ? String(lead.expectedValue) : '');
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

        {confirmConvertLead && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-xl">
              <div className="space-y-1.5">
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Convert Lead to Client?
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Are you sure you want to convert <strong>{confirmConvertLead.name}</strong> to a client?
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmConvertLead(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = confirmConvertLead;
                    StorageService.convertSalesLeadToCustomer(target.id);
                    setConfirmConvertLead(null);
                    reloadAll();
                    showToast(`"${target.name}" converted to Client.`);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
                >
                  Yes, Convert
                </button>
              </div>
            </div>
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
            autoCashRegisterEnabled: cfgAutoRegEnabled,
            staffShiftSchedules: cfgShiftSchedules,
          };
          onUpdateSettings(updatedSettings);
          if (business.currency !== cfgCurrency || business.customFooter !== cfgFooter) {
            onUpdateBusiness({ ...business, currency: cfgCurrency, customFooter: cfgFooter });
          }
          StorageService.processAutoCashRegisters(updatedSettings);
          StorageService.logActivity({
            module: 'Configurations',
            action: 'edited',
            summary: `Updated business configurations (Currency: ${cfgCurrency}, Tax: ${cfgTaxRate}%, Auto-Register: ${cfgAutoRegEnabled ? 'ON' : 'OFF'})`,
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

        {/* Auto Cash Register & Staff Shift Schedules */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0E6A33]" />
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Auto Cash Register &amp; Staff Shifts
                </h4>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                When turned on, Briivu automatically opens a cash register for each scheduled staff shift and closes it at their shift end time with recorded sales. Users can still adjust the closing time on an open register if a replacement delays.
              </p>
            </div>
            <button
              type="button"
              disabled={!adminPerms.edit}
              onClick={() => setCfgAutoRegEnabled((v) => !v)}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                cfgAutoRegEnabled
                  ? 'bg-[#0E6A33] text-white'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {cfgAutoRegEnabled ? 'Auto-Register: ON' : 'Auto-Register: OFF'}
            </button>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 space-y-3">
            <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
              Staff Shift Schedules ({cfgShiftSchedules.length})
            </div>

            {cfgShiftSchedules.length === 0 ? (
              <p className="text-xs text-slate-500">
                No staff shifts configured yet. Add a worker below to set their working start and end time.
              </p>
            ) : (
              <div className="space-y-2">
                {cfgShiftSchedules.map((sch) => (
                  <div
                    key={sch.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sch.enabled}
                          disabled={!adminPerms.edit}
                          onChange={(e) =>
                            setCfgShiftSchedules((prev) =>
                              prev.map((row) => (row.id === sch.id ? { ...row, enabled: e.target.checked } : row))
                            )
                          }
                        />
                        <span className="font-extrabold text-slate-900 dark:text-white">{sch.staffName}</span>
                      </label>
                      {sch.registerName && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          {sch.registerName}
                        </span>
                      )}
                      {sch.branchName && (
                        <span className="text-[10px] text-slate-500">· {sch.branchName}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-500">Start</span>
                        <input
                          type="time"
                          value={sch.startTime}
                          disabled={!adminPerms.edit}
                          onChange={(e) =>
                            setCfgShiftSchedules((prev) =>
                              prev.map((row) => (row.id === sch.id ? { ...row, startTime: e.target.value } : row))
                            )
                          }
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-500">End</span>
                        <input
                          type="time"
                          value={sch.endTime}
                          disabled={!adminPerms.edit}
                          onChange={(e) =>
                            setCfgShiftSchedules((prev) =>
                              prev.map((row) => (row.id === sch.id ? { ...row, endTime: e.target.value } : row))
                            )
                          }
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                        />
                      </div>
                      {adminPerms.edit && (
                        <button
                          type="button"
                          onClick={() =>
                            setCfgShiftSchedules((prev) => prev.filter((row) => row.id !== sch.id))
                          }
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 cursor-pointer"
                          title="Remove shift"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {adminPerms.edit && (
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <select
                  value={newShiftWorkerId}
                  onChange={(e) => {
                    const wid = e.target.value;
                    setNewShiftWorkerId(wid);
                    const w = workers.find((x) => x.id === wid);
                    if (w) setNewShiftName(w.name);
                  }}
                  className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="">Pick Staff / Worker...</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} {w.role ? `(${w.role})` : ''}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newShiftName}
                  onChange={(e) => setNewShiftName(e.target.value)}
                  placeholder="Or type staff name"
                  className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  type="time"
                  value={newShiftStart}
                  onChange={(e) => setNewShiftStart(e.target.value)}
                  title="Shift start time"
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  type="time"
                  value={newShiftEnd}
                  onChange={(e) => setNewShiftEnd(e.target.value)}
                  title="Shift end time"
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  type="text"
                  value={newShiftRegName}
                  onChange={(e) => setNewShiftRegName(e.target.value)}
                  placeholder="Till name (optional)"
                  className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={newShiftFloat}
                  onChange={(e) => setNewShiftFloat(e.target.value)}
                  placeholder={`Default float (${currency})`}
                  className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <select
                  value={newShiftBranchId}
                  onChange={(e) => setNewShiftBranchId(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="">Default Branch</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const name = newShiftName.trim();
                    if (!name) {
                      showToast('Select or enter a staff name for the shift.');
                      return;
                    }
                    const br = branches.find((b) => b.id === newShiftBranchId);
                    setCfgShiftSchedules((prev) => [
                      ...prev,
                      {
                        id: `shf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                        workerId: newShiftWorkerId || undefined,
                        staffName: name,
                        startTime: newShiftStart || '08:00',
                        endTime: newShiftEnd || '19:00',
                        defaultFloat: Number(newShiftFloat) || 0,
                        registerName: newShiftRegName.trim() || undefined,
                        branchId: br?.id,
                        branchName: br?.name,
                        enabled: true,
                      },
                    ]);
                    setNewShiftWorkerId('');
                    setNewShiftName('');
                    setNewShiftFloat('');
                    setNewShiftRegName('');
                    showToast(`Added shift for ${name}. Click Save Configurations to apply.`);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold cursor-pointer"
                >
                  + Add Shift
                </button>
              </div>
            )}
          </div>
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
