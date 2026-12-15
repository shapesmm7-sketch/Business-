import {
  FacilityActivityEntry,
  FacilityAdditionalFee,
  FacilityPaymentStatus,
  FacilityPresetKey,
  FacilityPricingMethod,
  FacilitySelectedAdditionalFee,
  FacilityUsageRecord,
  HotelFacility,
  InventoryDebt,
  InventorySale,
} from '../types';
import { CloudflareService } from './cloudflareService';
import { StorageService } from './storage';
import { roundCurrency } from '../utils/unitConversion';
import { computeSharedRoomFacilityPhotoUsage, extractPhotoList } from '../utils/planEntitlements';

export interface FacilityPresetSpec {
  key: FacilityPresetKey;
  name: string;
  description: string;
  defaultPricingMethod: FacilityPricingMethod;
}

export const FACILITY_PRESETS: FacilityPresetSpec[] = [
  {
    key: 'swimming_pool',
    name: 'Swimming Pool',
    description: 'Pool day pass, poolside access & towels',
    defaultPricingMethod: 'per_person',
  },
  {
    key: 'sauna',
    name: 'Sauna',
    description: 'Dry heat sauna session',
    defaultPricingMethod: 'per_session',
  },
  {
    key: 'steam_bath',
    name: 'Steam Bath',
    description: 'Herbal & warm steam room session',
    defaultPricingMethod: 'per_session',
  },
  {
    key: 'gym',
    name: 'Gym',
    description: 'Fitness center & workout equipment pass',
    defaultPricingMethod: 'per_person',
  },
  {
    key: 'spa_massage',
    name: 'Spa & Massage',
    description: 'Wellness therapy, massage & facial care',
    defaultPricingMethod: 'per_session',
  },
  {
    key: 'conference_facilities',
    name: 'Conference Facilities',
    description: 'Meeting hall, projector & conference seating',
    defaultPricingMethod: 'per_hour',
  },
  {
    key: 'custom',
    name: 'Custom Hotel Service',
    description: 'Other custom hotel facility or recreation service',
    defaultPricingMethod: 'per_session',
  },
];

export function formatPricingMethodLabel(method: FacilityPricingMethod): string {
  switch (method) {
    case 'per_person':
      return 'Per Person';
    case 'per_hour':
      return 'Per Hour';
    case 'per_session':
    default:
      return 'Per Session';
  }
}

export function formatPricingUnitShort(method: FacilityPricingMethod): string {
  switch (method) {
    case 'per_hour':
      return 'hr';
    case 'per_person':
      return 'person';
    case 'per_session':
    default:
      return 'session';
  }
}

export type FacilityTimeframe =
  | 'today'
  | 'week'
  | 'month'
  | 'year'
  | 'custom-year'
  | 'custom'
  | 'all';

export interface FacilityPerformanceRow {
  facilityId: string;
  facilityName: string;
  pricingMethod: FacilityPricingMethod;
  isAvailable: boolean;
  totalCustomers: number;
  paidUsers: number;
  unpaidOrPartialCount: number;
  revenueReceived: number;
  outstandingDebt: number;
  dailyRevenue: number;
  weeklyRevenue: number;
  monthlyRevenue: number;
}

export interface FacilityAnalyticsSummary {
  totalFacilities: number;
  activeFacilities: number;
  totalCustomersUsingFacilities: number;
  totalPaidUsers: number;
  totalUnpaidOrPartialUsers: number;
  totalRevenueReceived: number;
  totalOutstandingDebt: number;
  facilityBreakdown: FacilityPerformanceRow[];
  popularFacilities: FacilityPerformanceRow[];
  revenueComparison: FacilityPerformanceRow[];
  periodUsages: FacilityUsageRecord[];
}

function getDateBounds() {
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = String(now.getMonth() + 1).padStart(2, '0');
  const curDay = String(now.getDate()).padStart(2, '0');
  const todayStr = `${curYear}-${curMonth}-${curDay}`;

  const dayOfWeek = now.getDay();
  const diffToMonday = (dayOfWeek + 6) % 7;
  const monday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday);
  const sunday = new Date(curYear, now.getMonth(), now.getDate() - diffToMonday + 6);
  const mondayStr = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
  const sundayStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;
  const thisMonthStr = `${curYear}-${curMonth}`;
  const thisYearStr = `${curYear}`;

  return { todayStr, mondayStr, sundayStr, thisMonthStr, thisYearStr };
}

export function matchesFacilityTimeframe(
  dateStr: string,
  timeframe: FacilityTimeframe,
  customYear?: string,
  customDate?: string
): boolean {
  if (!dateStr) return timeframe === 'all';
  const clean = dateStr.slice(0, 10);
  const { todayStr, mondayStr, sundayStr, thisMonthStr, thisYearStr } = getDateBounds();
  if (timeframe === 'today') return clean === todayStr;
  if (timeframe === 'week') return clean >= mondayStr && clean <= sundayStr;
  if (timeframe === 'month') return clean.startsWith(thisMonthStr);
  if (timeframe === 'year') return clean.startsWith(thisYearStr);
  if (timeframe === 'custom-year') return Boolean(customYear && clean.startsWith(customYear));
  if (timeframe === 'custom') return Boolean(customDate && clean === customDate);
  return true;
}

export function computeFacilityAnalytics(params: {
  facilities: HotelFacility[];
  usages: FacilityUsageRecord[];
  debts: InventoryDebt[];
  timeframe: FacilityTimeframe;
  customYear?: string;
  customDate?: string;
  branchIdFilter?: string;
}): FacilityAnalyticsSummary {
  const { facilities, usages, debts, timeframe, customYear, customDate, branchIdFilter } = params;
  const { todayStr, mondayStr, sundayStr, thisMonthStr } = getDateBounds();

  const branchFilteredFacilities =
    branchIdFilter && branchIdFilter !== 'all'
      ? facilities.filter((f) => !f.branchId || f.branchId === branchIdFilter)
      : facilities;

  const branchFilteredUsages =
    branchIdFilter && branchIdFilter !== 'all'
      ? usages.filter((u) => !u.branchId || u.branchId === branchIdFilter)
      : usages;

  const periodUsages = branchFilteredUsages.filter((u) =>
    matchesFacilityTimeframe(u.usageDate || u.usedAt || u.createdAt, timeframe, customYear, customDate)
  );

  // Build map of debt balances keyed by usageId or debtId so unpaid amounts are strictly derived from existing Debts
  const debtByUsageId = new Map<string, InventoryDebt>();
  const debtById = new Map<string, InventoryDebt>();
  for (const d of debts) {
    if (!d) continue;
    debtById.set(d.id, d);
    if (d.sourceFacilityUsageId) {
      debtByUsageId.set(d.sourceFacilityUsageId, d);
    }
  }

  const rowMap = new Map<string, FacilityPerformanceRow>();
  for (const f of branchFilteredFacilities) {
    rowMap.set(f.id, {
      facilityId: f.id,
      facilityName: f.name,
      pricingMethod: f.pricingMethod,
      isAvailable: f.isAvailable !== false,
      totalCustomers: 0,
      paidUsers: 0,
      unpaidOrPartialCount: 0,
      revenueReceived: 0,
      outstandingDebt: 0,
      dailyRevenue: 0,
      weeklyRevenue: 0,
      monthlyRevenue: 0,
    });
  }

  const ensureRow = (usage: FacilityUsageRecord): FacilityPerformanceRow => {
    const existing = rowMap.get(usage.facilityId);
    if (existing) return existing;
    const fallback: FacilityPerformanceRow = {
      facilityId: usage.facilityId,
      facilityName: usage.facilityName || 'Hotel Service',
      pricingMethod: usage.pricingMethod || 'per_session',
      isAvailable: true,
      totalCustomers: 0,
      paidUsers: 0,
      unpaidOrPartialCount: 0,
      revenueReceived: 0,
      outstandingDebt: 0,
      dailyRevenue: 0,
      weeklyRevenue: 0,
      monthlyRevenue: 0,
    };
    rowMap.set(usage.facilityId, fallback);
    return fallback;
  };

  // Compute daily/weekly/monthly received revenue per facility across all paid usages (never unpaid)
  for (const u of branchFilteredUsages) {
    if (u.paymentStatus !== 'paid') continue;
    const row = ensureRow(u);
    const revDate = (u.paidAt || u.usageDate || u.usedAt || u.createdAt || '').slice(0, 10);
    const rev = roundCurrency(Number(u.totalAmount || 0));
    if (revDate === todayStr) row.dailyRevenue = roundCurrency(row.dailyRevenue + rev);
    if (revDate >= mondayStr && revDate <= sundayStr) row.weeklyRevenue = roundCurrency(row.weeklyRevenue + rev);
    if (revDate.startsWith(thisMonthStr)) row.monthlyRevenue = roundCurrency(row.monthlyRevenue + rev);
  }

  let totalPaidUsers = 0;
  let totalUnpaidOrPartialUsers = 0;
  let totalRevenueReceived = 0;
  let totalOutstandingDebt = 0;

  for (const u of periodUsages) {
    const row = ensureRow(u);
    row.totalCustomers += 1;

    if (u.paymentStatus === 'paid') {
      const paidRev = roundCurrency(Number(u.totalAmount || 0));
      row.paidUsers += 1;
      row.revenueReceived = roundCurrency(row.revenueReceived + paidRev);
      totalPaidUsers += 1;
      totalRevenueReceived = roundCurrency(totalRevenueReceived + paidRev);
    } else {
      row.unpaidOrPartialCount += 1;
      totalUnpaidOrPartialUsers += 1;
      const linkedDebt = (u.debtId && debtById.get(u.debtId)) || debtByUsageId.get(u.id);
      const remaining = linkedDebt
        ? linkedDebt.status === 'paid'
          ? 0
          : roundCurrency(Math.max(0, Number(linkedDebt.amount || 0) - Number(linkedDebt.paidAmount || 0)))
        : roundCurrency(Math.max(0, Number(u.totalAmount || 0) - Number(u.amountPaid || 0)));
      row.outstandingDebt = roundCurrency(row.outstandingDebt + remaining);
      totalOutstandingDebt = roundCurrency(totalOutstandingDebt + remaining);
    }
  }

  const facilityBreakdown = Array.from(rowMap.values());
  const popularFacilities = [...facilityBreakdown].sort(
    (a, b) => b.totalCustomers - a.totalCustomers || b.paidUsers - a.paidUsers || b.revenueReceived - a.revenueReceived
  );
  const revenueComparison = [...facilityBreakdown].sort(
    (a, b) => b.revenueReceived - a.revenueReceived || b.paidUsers - a.paidUsers
  );

  return {
    totalFacilities: branchFilteredFacilities.length,
    activeFacilities: branchFilteredFacilities.filter((f) => f.isAvailable !== false).length,
    totalCustomersUsingFacilities: periodUsages.length,
    totalPaidUsers,
    totalUnpaidOrPartialUsers,
    totalRevenueReceived,
    totalOutstandingDebt,
    facilityBreakdown,
    popularFacilities,
    revenueComparison,
    periodUsages,
  };
}

export const FacilityService = {
  canViewFacilities(): boolean {
    const actor = StorageService.getActiveActorContext();
    if (actor.isOwner) return true;
    return Boolean(
      actor.allowedPages?.services &&
        (actor.permissions.viewFacilities ||
          actor.permissions.manageFacilities ||
          actor.permissions.recordFacilityUsage ||
          actor.permissions.viewReports)
    );
  },

  canManageFacilities(): boolean {
    const actor = StorageService.getActiveActorContext();
    if (actor.isOwner) return true;
    return Boolean(actor.allowedPages?.services && actor.permissions.manageFacilities);
  },

  canRecordUsage(): boolean {
    const actor = StorageService.getActiveActorContext();
    if (actor.isOwner) return true;
    return Boolean(
      actor.allowedPages?.services &&
        (actor.permissions.recordFacilityUsage || actor.permissions.manageFacilities)
    );
  },

  canEditCompletedPayment(): boolean {
    const actor = StorageService.getActiveActorContext();
    if (actor.isOwner) return true;
    return Boolean(
      actor.permissions.editFacilityPayments || actor.permissions.confirmPaymentVerification
    );
  },

  canDeleteFacilityOrUsage(): boolean {
    const actor = StorageService.getActiveActorContext();
    if (actor.isOwner) return true;
    return Boolean(actor.permissions.deleteFacilities);
  },

  async saveFacility(
    input: Partial<HotelFacility> & {
      name: string;
      price: number;
      pricingMethod: FacilityPricingMethod;
    }
  ): Promise<{ ok: boolean; facility?: HotelFacility; error?: string }> {
    if (!this.canManageFacilities()) {
      return { ok: false, error: 'Permission denied: Create & Edit Facilities required.' };
    }
    const cleanName = String(input.name || '').trim();
    if (!cleanName) {
      return { ok: false, error: 'Facility or service name is required.' };
    }
    const actor = StorageService.getActiveActorContext();
    const nowIso = new Date().toISOString();
    const existing = input.id
      ? StorageService.getHotelFacilities().find((f) => f.id === input.id)
      : undefined;

    const workers = StorageService.getWorkers();
    const assignedIds = Array.isArray(input.assignedWorkerIds) ? input.assignedWorkerIds : existing?.assignedWorkerIds || [];
    const assignedNames = assignedIds
      .map((wid) => workers.find((w) => w.id === wid)?.name)
      .filter((n): n is string => Boolean(n));

    const rawAdditionalFees =
      input.additionalFees !== undefined ? input.additionalFees : existing?.additionalFees;
    const sanitizedAdditionalFees: FacilityAdditionalFee[] = Array.isArray(rawAdditionalFees)
      ? rawAdditionalFees
          .map((fee, idx) => ({
            id: String(fee?.id || `facfee_${Date.now()}_${idx}`),
            name: String(fee?.name || '').trim(),
            price: roundCurrency(Math.max(0, Number(fee?.price) || 0)),
          }))
          .filter((fee) => fee.name.length > 0)
      : [];

    const rawPhotos =
      input.photos !== undefined
        ? input.photos
        : input.photoUrl !== undefined
        ? [input.photoUrl]
        : extractPhotoList(existing);
    const cleanedPhotos = Array.isArray(rawPhotos)
      ? Array.from(new Set(rawPhotos.map((p) => String(p || '').trim()).filter(Boolean)))
      : [];

    const entitlements = StorageService.getEntitlements();
    const { businessRooms } = StorageService.reconcileRoomsBidirectional();
    const allFacilities = StorageService.getHotelFacilities();
    const sharedQuota = computeSharedRoomFacilityPhotoUsage({
      maxTotalPhotos: entitlements.maxRoomPhotos,
      rooms: businessRooms,
      facilities: allFacilities,
      excludeFacilityId: existing?.id || input.id || null,
    });
    const sanitizedPhotos = cleanedPhotos.slice(0, Math.min(1, sharedQuota.maxSlotsForCurrentItem));

    const facility: HotelFacility = {
      id: existing?.id || input.id || `fac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      presetKey: input.presetKey ?? existing?.presetKey ?? 'custom',
      description: input.description !== undefined ? input.description.trim() : existing?.description,
      price: roundCurrency(Math.max(0, Number(input.price) || 0)),
      pricingMethod: input.pricingMethod || existing?.pricingMethod || 'per_session',
      additionalFees: sanitizedAdditionalFees,
      isAvailable: input.isAvailable !== undefined ? Boolean(input.isAvailable) : existing?.isAvailable !== false,
      photos: sanitizedPhotos,
      photoUrl: sanitizedPhotos[0] || undefined,
      assignedWorkerIds: assignedIds,
      assignedWorkerNames: assignedNames,
      branchId: input.branchId || existing?.branchId || (actor.branchId !== 'all' ? actor.branchId : undefined),
      branchName: input.branchName || existing?.branchName || actor.branchName,
      createdByWorkerId: existing?.createdByWorkerId || actor.actorId,
      createdByName: existing?.createdByName || actor.actorName,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    StorageService.saveHotelFacility(facility);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.saveFacilityToD1(facility).catch(() => {});
    }
    return { ok: true, facility };
  },

  async deleteFacility(facilityId: string): Promise<{ ok: boolean; error?: string }> {
    if (!this.canDeleteFacilityOrUsage() && !this.canManageFacilities()) {
      return { ok: false, error: 'Permission denied: Delete Facilities permission required.' };
    }
    if (!this.canDeleteFacilityOrUsage()) {
      return { ok: false, error: 'Only Admin or authorized workers with Delete Facilities permission can delete facilities.' };
    }
    const existing = StorageService.getHotelFacilities().find((f) => f.id === facilityId);
    for (const ph of extractPhotoList(existing)) {
      CloudflareService.deleteFile(ph).catch(() => {});
    }
    StorageService.deleteHotelFacility(facilityId);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.deleteFacilityInD1(facilityId).catch(() => {});
    }
    return { ok: true };
  },

  /**
   * Records or updates a customer facility usage entry while keeping Brivu's existing
   * Sales & Debts systems in strict single-source-of-truth sync (no duplicate records,
   * unpaid balances never count as received revenue).
   */
  async recordOrUpdateUsage(input: {
    id?: string;
    facilityId: string;
    customerType: 'resident' | 'external';
    customerId?: string;
    guestVisitId?: string;
    customerName: string;
    customerPhone?: string;
    roomNumber?: string;
    unitPrice?: number;
    unitsCount?: number;
    selectedAdditionalFees?: FacilitySelectedAdditionalFee[];
    usageDate: string;
    usageTime: string;
    assignedWorkerId?: string;
    paymentStatus: FacilityPaymentStatus;
    amountPaid?: number;
    paymentMethod?: string;
    notes?: string;
  }): Promise<{ ok: boolean; usage?: FacilityUsageRecord; error?: string }> {
    const existing = input.id
      ? StorageService.getFacilityUsages().find((u) => u.id === input.id)
      : undefined;

    const actor = StorageService.getActiveActorContext();
    if (!existing && !this.canRecordUsage()) {
      return { ok: false, error: 'Permission denied: Record Facility Usage required.' };
    }
    if (existing && existing.paymentStatus === 'paid' && !this.canEditCompletedPayment()) {
      return {
        ok: false,
        error: 'Permission denied: Only Admin or payment verifiers can edit completed facility payments.',
      };
    }

    const facility = StorageService.getHotelFacilities().find((f) => f.id === input.facilityId);
    if (!facility) {
      return { ok: false, error: 'Please select a valid facility.' };
    }
    const cleanCustomerName = String(input.customerName || '').trim();
    if (!cleanCustomerName) {
      return { ok: false, error: 'Customer or guest name is required.' };
    }

    const canOverridePrice = actor.isOwner || Boolean(actor.permissions.overridePrices);
    const resolvedUnitPrice =
      input.unitPrice !== undefined && (canOverridePrice || !existing)
        ? roundCurrency(Math.max(0, Number(input.unitPrice) || 0))
        : existing
        ? existing.unitPrice
        : facility.price;

    const unitsCount = Math.max(0.5, Number(input.unitsCount ?? existing?.unitsCount ?? 1) || 1);
    const rawSelectedExtras =
      input.selectedAdditionalFees !== undefined
        ? input.selectedAdditionalFees
        : existing?.selectedAdditionalFees || [];
    const selectedAdditionalFees: FacilitySelectedAdditionalFee[] = Array.isArray(rawSelectedExtras)
      ? rawSelectedExtras
          .map((fee) => {
            const qty = Math.max(0, Math.round(Number(fee?.quantity) || 0));
            const unitPrice = roundCurrency(Math.max(0, Number(fee?.unitPrice) || 0));
            return {
              id: String(fee?.id || `extra_${Date.now()}`),
              name: String(fee?.name || '').trim(),
              unitPrice,
              quantity: qty,
              subtotal: roundCurrency(unitPrice * qty),
            };
          })
          .filter((fee) => fee.name.length > 0 && fee.quantity > 0)
      : [];
    const additionalFeesTotal = roundCurrency(
      selectedAdditionalFees.reduce((sum, f) => sum + Number(f.subtotal || 0), 0)
    );
    const baseAmount = roundCurrency(resolvedUnitPrice * unitsCount);
    const totalAmount = roundCurrency(baseAmount + additionalFeesTotal);

    const workers = StorageService.getWorkers();
    const assignedWorker = input.assignedWorkerId
      ? workers.find((w) => w.id === input.assignedWorkerId)
      : undefined;

    const nowIso = new Date().toISOString();
    const cleanDate = (input.usageDate || nowIso.slice(0, 10)).slice(0, 10);
    const cleanTime = (input.usageTime || nowIso.slice(11, 16)).slice(0, 5);
    const usedAt = `${cleanDate}T${cleanTime}:00`;

    let requestedStatus: FacilityPaymentStatus = input.paymentStatus || 'unpaid';
    let resolvedAmountPaid =
      requestedStatus === 'paid'
        ? totalAmount
        : requestedStatus === 'partial'
        ? Math.min(totalAmount, roundCurrency(Math.max(0, Number(input.amountPaid || 0))))
        : 0;

    if (requestedStatus === 'partial' && resolvedAmountPaid <= 0) {
      requestedStatus = 'unpaid';
    } else if (requestedStatus === 'partial' && resolvedAmountPaid >= totalAmount) {
      requestedStatus = 'paid';
      resolvedAmountPaid = totalAmount;
    }

    const usageId = existing?.id || `fusage_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const unitLabel = formatPricingUnitShort(facility.pricingMethod);
    const paymentMethod = input.paymentMethod || existing?.paymentMethod || 'Cash';

    let salesTransactionId = existing?.salesTransactionId;
    let salesRecorded = false;
    let debtId = existing?.debtId;

    const extrasSummaryLabel =
      selectedAdditionalFees.length > 0
        ? ` + ${selectedAdditionalFees.map((f) => `${f.name} x${f.quantity}`).join(', ')}`
        : '';

    // 1) Accounting Integration — strict deduplication
    if (requestedStatus === 'paid') {
      // Record or update single InventorySale
      const sale = StorageService.recordCompletedOrderSale({
        skipStockAdjustment: true,
        productName: `${facility.name}${extrasSummaryLabel} · Facility Service`,
        quantity: unitsCount,
        unitName: unitLabel,
        costPrice: 0,
        sellingPrice: unitsCount > 0 ? roundCurrency(totalAmount / unitsCount) : totalAmount,
        totalPrice: totalAmount,
        profit: totalAmount,
        customerName: cleanCustomerName,
        servedByWorkerId: assignedWorker?.id || actor.actorId,
        servedByName: assignedWorker?.name || actor.actorName,
        date: cleanDate,
        sourceFacilityUsageId: usageId,
        sourceFacilityId: facility.id,
        sourceFacilityName: facility.name,
      });
      salesTransactionId = sale.id;
      salesRecorded = true;

      // If there was a linked Debt from earlier, mark it PAID without re-entering sync loop
      if (debtId) {
        StorageService.updateInventoryDebt(
          debtId,
          {
            status: 'paid',
            paidAmount: totalAmount,
            settledAt: nowIso,
          },
          true
        );
      }
    } else {
      // Unpaid or Partial: Never count unpaid amounts as received revenue -> remove any linked sale
      const matchingSales = StorageService.getInventorySales().filter(
        (s) => (salesTransactionId && s.id === salesTransactionId) || s.sourceFacilityUsageId === usageId
      );
      for (const s of matchingSales) {
        StorageService.deleteInventorySale(s.id, false);
      }
      salesTransactionId = undefined;
      salesRecorded = false;

      // Create or update single linked InventoryDebt record in Brivu's existing Debts section
      const existingDebt =
        (debtId && StorageService.getInventoryDebts().find((d) => d.id === debtId)) ||
        StorageService.getInventoryDebts().find((d) => d.sourceFacilityUsageId === usageId);

      if (existingDebt) {
        StorageService.updateInventoryDebt(
          existingDebt.id,
          {
            customerName: cleanCustomerName,
            phone: (input.customerPhone || existingDebt.phone || 'N/A').trim() || 'N/A',
            productTaken: `${facility.name}${extrasSummaryLabel}${input.roomNumber ? ` (Room ${input.roomNumber})` : ''}`,
            quantity: unitsCount,
            unitName: unitLabel,
            amount: totalAmount,
            paidAmount: resolvedAmountPaid,
            status: requestedStatus,
            description:
              input.notes?.trim() ||
              `Facility usage: ${facility.name} (${unitsCount} ${unitLabel}${extrasSummaryLabel}) · ${cleanDate} ${cleanTime}`,
            date: cleanDate,
            settledAt: undefined,
            sourceFacilityUsageId: usageId,
            sourceFacilityId: facility.id,
            sourceFacilityName: facility.name,
          },
          true
        );
        debtId = existingDebt.id;
      } else {
        const createdDebt = StorageService.recordInventoryDebt({
          customerName: cleanCustomerName,
          phone: (input.customerPhone || 'N/A').trim() || 'N/A',
          productTaken: `${facility.name}${extrasSummaryLabel}${input.roomNumber ? ` (Room ${input.roomNumber})` : ''}`,
          quantity: unitsCount,
          unitName: unitLabel,
          amount: totalAmount,
          paidAmount: resolvedAmountPaid,
          status: requestedStatus,
          payments: resolvedAmountPaid > 0 ? [{ amount: resolvedAmountPaid, date: nowIso }] : [],
          description:
            input.notes?.trim() ||
            `Facility usage: ${facility.name} (${unitsCount} ${unitLabel}${extrasSummaryLabel}) · ${cleanDate} ${cleanTime}`,
          date: cleanDate,
          sourceFacilityUsageId: usageId,
          sourceFacilityId: facility.id,
          sourceFacilityName: facility.name,
        });
        debtId = createdDebt.id;
      }
    }

    const actionType: FacilityActivityEntry['action'] = !existing
      ? requestedStatus === 'paid'
        ? 'payment_recorded'
        : 'debt_created'
      : requestedStatus === 'paid' && existing.paymentStatus !== 'paid'
      ? 'payment_verified'
      : 'usage_updated';

    const summary = !existing
      ? `${actor.actorName} recorded ${cleanCustomerName} at ${facility.name} (${requestedStatus.toUpperCase()})`
      : `${actor.actorName} updated ${facility.name} usage for ${cleanCustomerName} (${existing.paymentStatus.toUpperCase()} → ${requestedStatus.toUpperCase()})`;

    const activityEntry: FacilityActivityEntry = {
      id: `fact_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      at: nowIso,
      action: actionType,
      summary,
      actorId: actor.actorId,
      actorName: actor.actorName,
      actorRole: actor.actorRole,
      previousStatus: existing?.paymentStatus,
      newStatus: requestedStatus,
      amountDelta: resolvedAmountPaid,
    };

    const usageRecord: FacilityUsageRecord = {
      id: usageId,
      facilityId: facility.id,
      facilityName: facility.name,
      pricingMethod: facility.pricingMethod,
      unitPrice: resolvedUnitPrice,
      unitsCount,
      selectedAdditionalFees: selectedAdditionalFees.length > 0 ? selectedAdditionalFees : undefined,
      additionalFeesTotal: additionalFeesTotal > 0 ? additionalFeesTotal : undefined,
      totalAmount,
      amountPaid: resolvedAmountPaid,
      paymentStatus: requestedStatus,
      paymentMethod: requestedStatus === 'paid' || resolvedAmountPaid > 0 ? paymentMethod : undefined,
      customerType: input.customerType,
      customerId: input.customerId,
      guestVisitId: input.guestVisitId,
      customerName: cleanCustomerName,
      customerPhone: input.customerPhone?.trim() || undefined,
      roomNumber: input.roomNumber?.trim() || undefined,
      usageDate: cleanDate,
      usageTime: cleanTime,
      usedAt,
      assignedWorkerId: assignedWorker?.id || facility.assignedWorkerIds?.[0],
      assignedWorkerName: assignedWorker?.name || facility.assignedWorkerNames?.[0],
      registeredByWorkerId: existing?.registeredByWorkerId || actor.actorId,
      registeredByName: existing?.registeredByName || actor.actorName,
      paymentProcessedByWorkerId:
        requestedStatus === 'paid' || resolvedAmountPaid > 0
          ? actor.actorId
          : existing?.paymentProcessedByWorkerId,
      paymentProcessedByName:
        requestedStatus === 'paid' || resolvedAmountPaid > 0
          ? actor.actorName
          : existing?.paymentProcessedByName,
      paidAt: requestedStatus === 'paid' ? existing?.paidAt || nowIso : undefined,
      notes: input.notes?.trim() || undefined,
      salesRecorded,
      salesTransactionId,
      debtId,
      branchId: facility.branchId || (actor.branchId !== 'all' ? actor.branchId : undefined),
      branchName: facility.branchName || actor.branchName,
      activityHistory: [...(existing?.activityHistory || []), activityEntry],
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    StorageService.saveFacilityUsage(usageRecord);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.saveFacilityUsageToD1(usageRecord).catch(() => {});
    }

    return { ok: true, usage: usageRecord };
  },

  async deleteUsageRecord(usageId: string): Promise<{ ok: boolean; error?: string }> {
    if (!this.canDeleteFacilityOrUsage()) {
      return { ok: false, error: 'Permission denied: Delete Facilities & Usage required.' };
    }
    const existing = StorageService.getFacilityUsages().find((u) => u.id === usageId);
    if (!existing) {
      return { ok: false, error: 'Usage record not found.' };
    }
    if (existing.salesTransactionId) {
      StorageService.deleteInventorySale(existing.salesTransactionId, false);
    }
    if (existing.debtId) {
      StorageService.deleteInventoryDebt(existing.debtId, true);
    }
    StorageService.deleteFacilityUsage(usageId);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.deleteFacilityUsageInD1(usageId).catch(() => {});
    }
    return { ok: true };
  },
};
