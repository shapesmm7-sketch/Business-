import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BarChart3,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Layers,
  ListFilter,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Vault,
  Wallet,
} from 'lucide-react';
import {
  CashRegisterBreakdownItem,
  CashRegisterMovement,
  CashRegisterSession,
  CashRegisterSessionMetrics,
} from '../types';
import { StorageService } from '../services/storage';
import { formatCurrency } from '../utils/currencies';
import { roundCurrency } from '../utils/unitConversion';

type AnalyticsRange = 'open' | 'today' | 'week' | 'month' | 'all';
type LedgerFilter = 'all' | 'in' | 'out' | 'cash' | 'digital' | 'drops';

interface CashRegisterAnalyticsSectionProps {
  sessions: CashRegisterSession[];
  currency: string;
}

const getMethodIcon = (label: string) => {
  const lower = label.toLowerCase();
  if (lower === 'cash') return Banknote;
  if (lower.includes('mobile') || lower.includes('momo') || lower.includes('airtel')) return Smartphone;
  if (lower.includes('card') || lower.includes('bank') || lower.includes('check')) return CreditCard;
  return Wallet;
};

export const CashRegisterAnalyticsSection: React.FC<CashRegisterAnalyticsSectionProps> = ({
  sessions,
  currency,
}) => {
  const openSessions = useMemo(() => sessions.filter((s) => s.status === 'open'), [sessions]);
  const [range, setRange] = useState<AnalyticsRange>(() => (openSessions.length > 0 ? 'open' : 'all'));

  const filteredSessions = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthStr = todayStr.slice(0, 7);
    const weekAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;

    return sessions.filter((s) => {
      if (range === 'open') return s.status === 'open';
      const openedMs = new Date(s.openedAt).getTime();
      if (range === 'today') return (s.openedAt || '').slice(0, 10) === todayStr || s.status === 'open';
      if (range === 'week') return Number.isFinite(openedMs) ? openedMs >= weekAgoMs : true;
      if (range === 'month') return (s.openedAt || '').slice(0, 7) === monthStr;
      return true;
    });
  }, [sessions, range]);

  const aggregate = useMemo(() => {
    const methodMap = new Map<string, CashRegisterBreakdownItem>();
    const sourceMap = new Map<string, CashRegisterBreakdownItem>();

    let openingFloat = 0;
    let cashSalesAndInflows = 0;
    let manualCashIn = 0;
    let autoCashOut = 0;
    let manualCashOut = 0;
    let cashDrops = 0;
    let expectedDrawerCash = 0;
    let nonCashIn = 0;
    let nonCashOut = 0;
    let totalMoneyInAllMethods = 0;
    let totalMoneyOutAllMethods = 0;
    let autoCapturedCount = 0;

    const mergeBreakdown = (
      target: Map<string, CashRegisterBreakdownItem>,
      items: CashRegisterBreakdownItem[]
    ) => {
      for (const item of items) {
        const cur = target.get(item.label) || {
          label: item.label,
          inAmount: 0,
          outAmount: 0,
          count: 0,
        };
        cur.inAmount = roundCurrency(cur.inAmount + item.inAmount);
        cur.outAmount = roundCurrency(cur.outAmount + item.outAmount);
        cur.count += item.count;
        target.set(item.label, cur);
      }
    };

    for (const s of filteredSessions) {
      const m: CashRegisterSessionMetrics = StorageService.getCashRegisterSessionMetrics(s);
      openingFloat = roundCurrency(openingFloat + m.openingFloat);
      cashSalesAndInflows = roundCurrency(cashSalesAndInflows + m.cashSalesAndInflows);
      manualCashIn = roundCurrency(manualCashIn + m.manualCashIn);
      autoCashOut = roundCurrency(autoCashOut + m.autoCashOut);
      manualCashOut = roundCurrency(manualCashOut + m.manualCashOut);
      cashDrops = roundCurrency(cashDrops + m.cashDrops);
      expectedDrawerCash = roundCurrency(expectedDrawerCash + m.expectedDrawerCash);
      nonCashIn = roundCurrency(nonCashIn + m.nonCashIn);
      nonCashOut = roundCurrency(nonCashOut + m.nonCashOut);
      totalMoneyInAllMethods = roundCurrency(totalMoneyInAllMethods + m.totalMoneyInAllMethods);
      totalMoneyOutAllMethods = roundCurrency(totalMoneyOutAllMethods + m.totalMoneyOutAllMethods);
      autoCapturedCount += m.autoCapturedCount;

      mergeBreakdown(methodMap, m.byPaymentMethod);
      mergeBreakdown(sourceMap, m.bySource);
    }

    const byPaymentMethod = Array.from(methodMap.values()).sort(
      (a, b) => b.inAmount + b.outAmount - (a.inAmount + a.outAmount)
    );
    const bySource = Array.from(sourceMap.values()).sort(
      (a, b) => b.inAmount + b.outAmount - (a.inAmount + a.outAmount)
    );

    const netFlowAllMethods = roundCurrency(totalMoneyInAllMethods - totalMoneyOutAllMethods);
    const physicalCashIn = roundCurrency(cashSalesAndInflows + manualCashIn);
    const totalVolume = Math.max(
      1,
      byPaymentMethod.reduce((sum, x) => sum + x.inAmount + x.outAmount, 0)
    );

    return {
      shiftCount: filteredSessions.length,
      openingFloat,
      physicalCashIn,
      autoCashOut,
      manualCashOut,
      cashDrops,
      expectedDrawerCash,
      nonCashIn,
      nonCashOut,
      totalMoneyInAllMethods,
      totalMoneyOutAllMethods,
      netFlowAllMethods,
      autoCapturedCount,
      byPaymentMethod,
      bySource,
      totalVolume,
    };
  }, [filteredSessions]);

  if (sessions.length === 0) return null;

  const rangeTabs: { id: AnalyticsRange; label: string }[] = [
    { id: 'open', label: `Open (${openSessions.length})` },
    { id: 'today', label: 'Today' },
    { id: 'week', label: '7 Days' },
    { id: 'month', label: 'This Month' },
    { id: 'all', label: `All (${sessions.length})` },
  ];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4 shadow-xs">
      {/* Auto-capture status banner */}
      {openSessions.length > 0 && (
        <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70">
          <Sparkles className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-[11px] text-emerald-950 dark:text-emerald-200 leading-relaxed">
            <strong className="font-extrabold">Auto-Recording Active:</strong> Every payment, receipt, sale, client
            collection, fee payment, expense, and salary payout recorded anywhere in the app is automatically logged into{' '}
            <strong>{openSessions.length === 1 ? openSessions[0].registerName : `${openSessions.length} open registers`}</strong>{' '}
            so cashiers never enter money twice.
          </div>
        </div>
      )}

      {/* Header + Period Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">Cash Register Analytics</h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {aggregate.shiftCount} shift{aggregate.shiftCount === 1 ? '' : 's'} · {aggregate.autoCapturedCount} auto-recorded entries
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {rangeTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRange(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                range === tab.id
                  ? 'bg-[#0E6A33] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 rounded-xl p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-[#0E6A33] dark:text-emerald-400">
            <TrendingUp className="w-3 h-3" />
            <span>Total Money In</span>
          </div>
          <div className="text-sm font-black text-slate-900 dark:text-white mt-1">
            {formatCurrency(aggregate.totalMoneyInAllMethods, currency)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">All payment methods</div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 rounded-xl p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
            <Banknote className="w-3 h-3 text-emerald-600" />
            <span>Physical Cash In</span>
          </div>
          <div className="text-sm font-black text-[#0E6A33] dark:text-emerald-400 mt-1">
            +{formatCurrency(aggregate.physicalCashIn, currency)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Drawer cash collected</div>
        </div>

        <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 rounded-xl p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
            <Smartphone className="w-3 h-3" />
            <span>Digital / Bank</span>
          </div>
          <div className="text-sm font-black text-indigo-700 dark:text-indigo-300 mt-1">
            +{formatCurrency(aggregate.nonCashIn, currency)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">MoMo, Airtel, Bank, Card</div>
        </div>

        <div className="bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/70 dark:border-orange-800/50 rounded-xl p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-orange-700 dark:text-orange-300">
            <ArrowUpRight className="w-3 h-3" />
            <span>Total Money Out</span>
          </div>
          <div className="text-sm font-black text-orange-600 dark:text-orange-400 mt-1">
            -{formatCurrency(aggregate.totalMoneyOutAllMethods, currency)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Expenses, payouts, payroll</div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 rounded-xl p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
            <Vault className="w-3 h-3 text-rose-500" />
            <span>Safe Drops</span>
          </div>
          <div className="text-sm font-black text-rose-600 dark:text-rose-400 mt-1">
            -{formatCurrency(aggregate.cashDrops, currency)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Moved from drawer</div>
        </div>

        <div className="bg-slate-900 dark:bg-slate-800 border border-slate-800 dark:border-slate-700 rounded-xl p-3 text-white">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-300">
            <ShieldCheck className="w-3 h-3" />
            <span>{range === 'open' ? 'Drawer Balance' : 'Net Flow'}</span>
          </div>
          <div className="text-sm font-black text-white mt-1">
            {formatCurrency(
              range === 'open' ? aggregate.expectedDrawerCash : aggregate.netFlowAllMethods,
              currency
            )}
          </div>
          <div className="text-[10px] text-slate-300 mt-0.5">
            {range === 'open' ? 'Expected physical till' : 'Total In minus Out'}
          </div>
        </div>
      </div>

      {/* Breakdowns: Payment Methods & Sources */}
      {aggregate.shiftCount > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          {/* Payment Methods Breakdown */}
          <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                <Wallet className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
                <span>Money by Payment Method</span>
              </div>
              <span className="text-[10px] font-bold text-slate-400">
                {aggregate.byPaymentMethod.length} method{aggregate.byPaymentMethod.length === 1 ? '' : 's'}
              </span>
            </div>

            {aggregate.byPaymentMethod.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                No transactions recorded in this range yet.
              </div>
            ) : (
              <div className="space-y-2">
                {aggregate.byPaymentMethod.map((item) => {
                  const Icon = getMethodIcon(item.label);
                  const pct = Math.min(
                    100,
                    Math.round(((item.inAmount + item.outAmount) / aggregate.totalVolume) * 100)
                  );
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Icon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                            {item.label}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">({item.count})</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-[11px] font-extrabold">
                          {item.inAmount > 0 && (
                            <span className="text-[#0E6A33] dark:text-emerald-400">
                              +{formatCurrency(item.inAmount, currency)}
                            </span>
                          )}
                          {item.outAmount > 0 && (
                            <span className="text-orange-600 dark:text-orange-400">
                              -{formatCurrency(item.outAmount, currency)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0E6A33] dark:bg-emerald-500 transition-all"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sources Breakdown */}
          <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Money by Source / Module</span>
              </div>
              <span className="text-[10px] font-bold text-slate-400">
                {aggregate.bySource.length} source{aggregate.bySource.length === 1 ? '' : 's'}
              </span>
            </div>

            {aggregate.bySource.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                No module inflows or outflows recorded in this range yet.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {aggregate.bySource.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-700/60 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{item.label}</div>
                      <div className="text-[10px] text-slate-400">
                        {item.count} {item.count === 1 ? 'entry' : 'entries'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px] font-extrabold">
                      {item.inAmount > 0 && (
                        <span className="text-[#0E6A33] dark:text-emerald-400">
                          +{formatCurrency(item.inAmount, currency)}
                        </span>
                      )}
                      {item.outAmount > 0 && (
                        <span className="text-orange-600 dark:text-orange-400">
                          -{formatCurrency(item.outAmount, currency)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface CashRegisterLedgerSectionProps {
  session: CashRegisterSession;
  currency: string;
  defaultExpanded?: boolean;
}

export const CashRegisterLedgerSection: React.FC<CashRegisterLedgerSectionProps> = ({
  session,
  currency,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const movements = useMemo(() => session.movements || [], [session.movements]);

  const filteredMovements = useMemo(() => {
    const isCash = (m: CashRegisterMovement) => !m.paymentMethod || m.paymentMethod === 'Cash';
    return movements.filter((m) => {
      if (filter === 'in') return m.type === 'cash_in';
      if (filter === 'out') return m.type === 'cash_out';
      if (filter === 'drops') return m.type === 'cash_drop';
      if (filter === 'cash') return isCash(m) && m.type !== 'cash_drop';
      if (filter === 'digital') return !isCash(m);
      return true;
    });
  }, [movements, filter]);

  if (movements.length === 0) return null;

  const autoCount = movements.filter((m) => m.isAuto).length;
  const filterOptions: { id: LedgerFilter; label: string }[] = [
    { id: 'all', label: `All (${movements.length})` },
    { id: 'in', label: 'Money In' },
    { id: 'out', label: 'Money Out' },
    { id: 'cash', label: 'Cash Only' },
    { id: 'digital', label: 'Digital / Bank' },
    { id: 'drops', label: 'Drops' },
  ];

  return (
    <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:text-[#0E6A33] dark:hover:text-emerald-400 cursor-pointer py-1"
      >
        <span className="inline-flex items-center gap-1.5">
          <ListFilter className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
          <span>
            Register Activity Ledger ({movements.length}
            {autoCount > 0 ? ` · ${autoCount} Auto` : ''})
          </span>
        </span>
        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {expanded && (
        <div className="mt-2.5 space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {filterOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer transition ${
                  filter === opt.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {filteredMovements.length === 0 ? (
            <div className="text-[11px] text-slate-400 py-3 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl">
              No entries match this filter.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {filteredMovements.map((m) => {
                const isIn = m.type === 'cash_in';
                const isDrop = m.type === 'cash_drop';
                const timeStr = (() => {
                  const d = new Date(m.at);
                  return Number.isNaN(d.getTime())
                    ? ''
                    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                })();

                return (
                  <div
                    key={m.id}
                    className="flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-xs"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isIn
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-[#0E6A33] dark:text-emerald-400'
                            : isDrop
                            ? 'bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400'
                            : 'bg-orange-100 dark:bg-orange-950 text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        {isIn ? (
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-bold text-slate-900 dark:text-white truncate">{m.reason}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                              m.isAuto
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-[#0E6A33] dark:text-emerald-300'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {m.isAuto ? 'AUTO' : 'MANUAL'}
                          </span>
                          {m.source && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                              {m.source}
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                            {m.paymentMethod || 'Cash'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {m.partyName ? `${m.partyName} · ` : ''}
                          {m.actorName}
                          {timeStr ? ` · ${timeStr}` : ''}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`font-extrabold shrink-0 tabular-nums ${
                        isIn
                          ? 'text-[#0E6A33] dark:text-emerald-400'
                          : isDrop
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-orange-600 dark:text-orange-400'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {formatCurrency(m.amount, currency)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
