import {
  BusinessWorker,
  StaffLossRecord,
  StaffSalaryPaymentRecord,
  StaffSaleRecord,
} from '../types';
import { getCurrencyConfig, roundMoney } from './currencies';

export interface StaffAccrualResult {
  hasStartDate: boolean;
  hasStarted: boolean;
  startDateStr: string;
  asOfDateStr: string;
  salaryPeriod: 'daily' | 'weekly' | 'monthly';
  baseRate: number;
  completedCycles: number;
  partialDays: number;
  partialCycleLength: number;
  equivalentCycles: number;
  totalDaysWorked: number;
  accruedBaseSalary: number;
  cycleSummaryLabel: string;
  cycleShortLabel: string;
}

export interface StaffPayrollSummary extends StaffAccrualResult {
  allowances: number;
  commissions: number;
  lossesDeducted: number;
  grossEarned: number;
  totalPaid: number;
  balanceDue: number;
  overpaidAmount: number;
  paymentCount: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function getLocalTodayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeIsoDate(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  const prefix = trimmed.slice(0, 10);
  if (!ISO_DATE_RE.test(prefix)) return '';
  const [y, m, d] = prefix.split('-').map(Number);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return '';
  }
  return prefix;
}

function parseUtcParts(dateStr: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month, day };
}

function getUtcMs(dateStr: string): number {
  const { year, month, day } = parseUtcParts(dateStr);
  return Date.UTC(year, month - 1, day);
}

function getDaysInUtcMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function addCalendarMonthsClamped(
  startYear: number,
  startMonth1Based: number,
  startDay: number,
  monthsToAdd: number
): string {
  const zeroMonth = startMonth1Based - 1 + monthsToAdd;
  const targetYear = startYear + Math.floor(zeroMonth / 12);
  const targetMonth1Based = ((zeroMonth % 12) + 12) % 12 + 1;
  const maxDay = getDaysInUtcMonth(targetYear, targetMonth1Based);
  const clampedDay = Math.min(startDay, maxDay);
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth1Based).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

function calendarDiffDays(startStr: string, endStr: string): number {
  return Math.round((getUtcMs(endStr) - getUtcMs(startStr)) / (1000 * 60 * 60 * 24));
}

/**
 * Automatically calculates a worker's accrued base salary from `worker.startDate`
 * up to `asOfDate` (default: today) based on their `salaryPeriod` (`daily` | `weekly` | `monthly`).
 *
 * - Daily: Counts inclusive calendar days worked from startDate to today.
 * - Weekly: Counts completed 7-day weeks plus prorated days worked in the active week.
 * - Monthly: Counts completed calendar months from startDate plus prorated days in the active month.
 *   Exact anniversaries (e.g., Sep 1 -> Dec 1 or Sep 10 -> Dec 10) yield exact whole months (e.g., 3 x monthly salary).
 * - If startDate is in the future, accrued salary is 0.
 * - If startDate is omitted on an older profile, falls back cleanly to 1 base period.
 */
export function computeStaffAccruedSalary(
  worker: Pick<BusinessWorker, 'salary' | 'salaryPeriod' | 'startDate'>,
  currencyCode: string = 'UGX',
  asOfDate?: Date
): StaffAccrualResult {
  const decimalPlaces = getCurrencyConfig(currencyCode).decimalPlaces ?? 0;
  const baseRate = Math.max(0, Number(worker.salary) || 0);
  const salaryPeriod: 'daily' | 'weekly' | 'monthly' =
    worker.salaryPeriod === 'daily' || worker.salaryPeriod === 'weekly'
      ? worker.salaryPeriod
      : 'monthly';
  const asOfDateStr = getLocalTodayIsoDate(asOfDate);
  const startDateStr = normalizeIsoDate(worker.startDate);

  if (!startDateStr) {
    const fallbackAmount = roundMoney(baseRate, decimalPlaces);
    const periodNoun =
      salaryPeriod === 'daily' ? 'day' : salaryPeriod === 'weekly' ? 'week' : 'month';
    return {
      hasStartDate: false,
      hasStarted: baseRate > 0,
      startDateStr: '',
      asOfDateStr,
      salaryPeriod,
      baseRate,
      completedCycles: baseRate > 0 ? 1 : 0,
      partialDays: 0,
      partialCycleLength: 1,
      equivalentCycles: baseRate > 0 ? 1 : 0,
      totalDaysWorked: 0,
      accruedBaseSalary: fallbackAmount,
      cycleSummaryLabel: `1 ${periodNoun} (start date not set)`,
      cycleShortLabel: `1 ${periodNoun}`,
    };
  }

  if (startDateStr > asOfDateStr) {
    return {
      hasStartDate: true,
      hasStarted: false,
      startDateStr,
      asOfDateStr,
      salaryPeriod,
      baseRate,
      completedCycles: 0,
      partialDays: 0,
      partialCycleLength: 1,
      equivalentCycles: 0,
      totalDaysWorked: 0,
      accruedBaseSalary: 0,
      cycleSummaryLabel: `Starts ${startDateStr}`,
      cycleShortLabel: 'Not started',
    };
  }

  const diffDays = calendarDiffDays(startDateStr, asOfDateStr);
  const totalDaysWorked = diffDays + 1; // Inclusive of startDate through today

  if (salaryPeriod === 'daily') {
    const accrued = roundMoney(baseRate * totalDaysWorked, decimalPlaces);
    const unit = totalDaysWorked === 1 ? 'day' : 'days';
    return {
      hasStartDate: true,
      hasStarted: true,
      startDateStr,
      asOfDateStr,
      salaryPeriod,
      baseRate,
      completedCycles: totalDaysWorked,
      partialDays: 0,
      partialCycleLength: 1,
      equivalentCycles: totalDaysWorked,
      totalDaysWorked,
      accruedBaseSalary: accrued,
      cycleSummaryLabel: `${totalDaysWorked} ${unit} worked`,
      cycleShortLabel: `${totalDaysWorked} ${unit}`,
    };
  }

  if (salaryPeriod === 'weekly') {
    const completedWeeks = Math.floor(totalDaysWorked / 7);
    const partialDays = totalDaysWorked % 7;
    const equivalentCycles = completedWeeks + partialDays / 7;
    const accrued = roundMoney(baseRate * equivalentCycles, decimalPlaces);

    const weekPart =
      completedWeeks > 0 ? `${completedWeeks} ${completedWeeks === 1 ? 'wk' : 'wks'}` : '';
    const dayPart = partialDays > 0 ? `${partialDays} ${partialDays === 1 ? 'day' : 'days'}` : '';
    const cycleLabel = [weekPart, dayPart].filter(Boolean).join(', ') || '0 days';

    return {
      hasStartDate: true,
      hasStarted: true,
      startDateStr,
      asOfDateStr,
      salaryPeriod,
      baseRate,
      completedCycles: completedWeeks,
      partialDays,
      partialCycleLength: 7,
      equivalentCycles,
      totalDaysWorked,
      accruedBaseSalary: accrued,
      cycleSummaryLabel: `${cycleLabel} worked`,
      cycleShortLabel: cycleLabel,
    };
  }

  // Monthly accrual: exact calendar months + prorated active month days
  const { year: startY, month: startM, day: startD } = parseUtcParts(startDateStr);
  const { year: endY, month: endM } = parseUtcParts(asOfDateStr);

  let completedMonths = Math.max(0, (endY - startY) * 12 + (endM - startM));
  let anchorDate = addCalendarMonthsClamped(startY, startM, startD, completedMonths);
  if (anchorDate > asOfDateStr && completedMonths > 0) {
    completedMonths -= 1;
    anchorDate = addCalendarMonthsClamped(startY, startM, startD, completedMonths);
  }

  const nextAnchorDate = addCalendarMonthsClamped(startY, startM, startD, completedMonths + 1);
  const cycleLengthDays = Math.max(28, calendarDiffDays(anchorDate, nextAnchorDate));
  const daysSinceAnchor = Math.max(0, calendarDiffDays(anchorDate, asOfDateStr));

  // On an exact anniversary after >=1 completed month (e.g., Sep 1 -> Dec 1), partialDays = 0 so 3 months = exact 3x.
  // Within the very first month (completedMonths === 0), count inclusive days started (min 1 on startDate)
  // so Day 1 already reflects work started rather than showing 0.
  const partialDays =
    completedMonths === 0 ? daysSinceAnchor + 1 : daysSinceAnchor;
  const effectivePartialDays = Math.min(cycleLengthDays, partialDays);
  const equivalentCycles = completedMonths + effectivePartialDays / cycleLengthDays;
  const accrued = roundMoney(baseRate * equivalentCycles, decimalPlaces);

  const monthPart =
    completedMonths > 0 ? `${completedMonths} ${completedMonths === 1 ? 'mo' : 'mos'}` : '';
  const dayPart =
    effectivePartialDays > 0
      ? `${effectivePartialDays} ${effectivePartialDays === 1 ? 'day' : 'days'}`
      : '';
  const cycleLabel = [monthPart, dayPart].filter(Boolean).join(', ') || '0 days';

  return {
    hasStartDate: true,
    hasStarted: true,
    startDateStr,
    asOfDateStr,
    salaryPeriod,
    baseRate,
    completedCycles: completedMonths,
    partialDays: effectivePartialDays,
    partialCycleLength: cycleLengthDays,
    equivalentCycles,
    totalDaysWorked,
    accruedBaseSalary: accrued,
    cycleSummaryLabel: `${cycleLabel} worked`,
    cycleShortLabel: cycleLabel,
  };
}

export function computeWorkerPayrollSummary(params: {
  worker: BusinessWorker;
  currencyCode?: string;
  payments?: StaffSalaryPaymentRecord[];
  losses?: StaffLossRecord[];
  sales?: StaffSaleRecord[];
  includeCommissions?: boolean;
  includeLosses?: boolean;
  asOfDate?: Date;
}): StaffPayrollSummary {
  const {
    worker,
    currencyCode = 'UGX',
    payments = [],
    losses = [],
    sales = [],
    includeCommissions = true,
    includeLosses = true,
    asOfDate,
  } = params;

  const decimalPlaces = getCurrencyConfig(currencyCode).decimalPlaces ?? 0;
  const accrual = computeStaffAccruedSalary(worker, currencyCode, asOfDate);

  const workerPayments = payments.filter((p) => p && p.workerId === worker.id);
  const allowances = roundMoney(
    workerPayments
      .filter((p) => p.type === 'allowance')
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
    decimalPlaces
  );
  const totalPaid = roundMoney(
    workerPayments
      .filter((p) => p.type === 'salary' || p.type === 'advance')
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
    decimalPlaces
  );

  const workerSales = includeCommissions
    ? sales.filter((s) => s && s.workerId === worker.id)
    : [];
  const commissions = roundMoney(
    workerSales.reduce((sum, s) => sum + (Number(s.commission) || 0), 0),
    decimalPlaces
  );

  const workerLosses = includeLosses
    ? losses.filter((l) => l && l.workerId === worker.id && l.status === 'deducted')
    : [];
  const lossesDeducted = roundMoney(
    workerLosses.reduce((sum, l) => sum + (Number(l.amount) || 0), 0),
    decimalPlaces
  );

  const grossEarned = Math.max(
    0,
    roundMoney(
      accrual.accruedBaseSalary + allowances + commissions - lossesDeducted,
      decimalPlaces
    )
  );
  const balanceDue = Math.max(0, roundMoney(grossEarned - totalPaid, decimalPlaces));
  const overpaidAmount =
    totalPaid > grossEarned ? roundMoney(totalPaid - grossEarned, decimalPlaces) : 0;

  return {
    ...accrual,
    allowances,
    commissions,
    lossesDeducted,
    grossEarned,
    totalPaid,
    balanceDue,
    overpaidAmount,
    paymentCount: workerPayments.filter((p) => p.type === 'salary' || p.type === 'advance').length,
  };
}

/**
 * Returns responsive Tailwind font-size classes for formatted currency figures so
 * multi-digit amounts automatically shrink to remain fully readable without truncation.
 */
export function getResponsiveMoneySizeClass(
  formattedText: string,
  variant: 'card' | 'kpi' | 'strip' = 'card'
): string {
  const len = (formattedText || '').trim().length;

  if (variant === 'kpi') {
    if (len <= 9) return 'text-base sm:text-lg';
    if (len <= 13) return 'text-sm sm:text-base';
    if (len <= 17) return 'text-xs sm:text-sm';
    return 'text-[10.5px] sm:text-xs';
  }

  if (variant === 'strip') {
    if (len <= 8) return 'text-xs sm:text-sm';
    if (len <= 11) return 'text-[11px] sm:text-xs';
    if (len <= 14) return 'text-[10px] sm:text-[11px]';
    return 'text-[9px] sm:text-[10px]';
  }

  // 'card' — compact 3-column summary cards (Earned / Accrued, Paid Amount, Balance Due)
  if (len <= 7) return 'text-sm sm:text-base';
  if (len <= 10) return 'text-[11px] sm:text-sm';
  if (len <= 13) return 'text-[10px] sm:text-xs';
  if (len <= 16) return 'text-[9px] sm:text-[11px]';
  return 'text-[8.5px] sm:text-[10px]';
}

