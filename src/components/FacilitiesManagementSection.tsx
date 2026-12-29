import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Edit3,
  History,
  Image as ImageIcon,
  Loader2,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  Waves,
  X,
} from 'lucide-react';
import {
  BusinessRoom,
  BusinessWorker,
  Customer,
  FacilityAdditionalFee,
  FacilityPresetKey,
  FacilityPricingMethod,
  FacilityUsageRecord,
  GuestVisit,
  HotelFacility,
  InventoryDebt,
} from '../types';
import { formatCurrency } from '../utils/currencies';
import { StorageService } from '../services/storage';
import {
  FACILITY_PRESETS,
  FacilityService,
  FacilityTimeframe,
  computeFacilityAnalytics,
  formatPricingMethodLabel,
  formatPricingUnitShort,
} from '../services/facilityService';
import { CloudflareService } from '../services/cloudflareService';
import { QRHostingService } from '../services/qrHostingService';
import { compressImageFile } from '../utils/imageCompressor';
import { computeSharedRoomFacilityPhotoUsage, extractPhotoList } from '../utils/planEntitlements';
import { FacilityUsageModal } from './FacilityUsageModal';

const resolveOnlinePhotoUrl = (rawUrl?: string): string => {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/files/')) {
    return `https://briivu.com${trimmed}`;
  }
  return trimmed
    .replace(/^https?:\/\/brivu\.shapesmm7\.workers\.dev(?=\/|$)/i, 'https://briivu.com')
    .replace(/^https?:\/\/brivu\.shapesmm\.com(?=\/|$)/i, 'https://briivu.com');
};

interface FacilitiesManagementSectionProps {
  currency: string;
  workers: BusinessWorker[];
  customers: Customer[];
  guestVisits: GuestVisit[];
  debts: InventoryDebt[];
  onDataChanged?: () => void;
  onOpenDebtsTab?: () => void;
  onOpenSalesTab?: () => void;
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
  analyticsOnly?: boolean;
  facilitiesOnly?: boolean;
}

type SubView = 'overview' | 'facilities' | 'usage';

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const FACILITY_EXTRA_FEE_SUGGESTIONS: Record<string, string[]> = {
  swimming_pool: ['Swimming Costume', 'Towel Hire', 'Locker Rental', 'Swimming Goggles', 'Life Jacket'],
  sauna: ['Towel Hire', 'Bathrobe Rental', 'Locker Rental'],
  steam_bath: ['Towel Hire', 'Bathrobe Rental', 'Locker Rental'],
  gym: ['Towel Hire', 'Locker Rental', 'Personal Trainer'],
  spa_massage: ['Aromatherapy Oil Upgrade', 'Hot Stone Add-On', 'Bathrobe Rental'],
  conference_facilities: [],
  custom: ['Towel Hire', 'Locker Rental', 'Equipment Rental'],
};

export const FacilitiesManagementSection: React.FC<FacilitiesManagementSectionProps> = ({
  currency,
  workers,
  customers,
  guestVisits,
  debts,
  onDataChanged,
  onOpenDebtsTab,
  onOpenSalesTab,
  notify,
  analyticsOnly = false,
  facilitiesOnly = false,
}) => {
  const [facilities, setFacilities] = useState<HotelFacility[]>(() => StorageService.getHotelFacilities());
  const [usages, setUsages] = useState<FacilityUsageRecord[]>(() => StorageService.getFacilityUsages());
  const [rooms, setRooms] = useState<BusinessRoom[]>(() => StorageService.reconcileRoomsBidirectional().businessRooms);
  const [entitlements, setEntitlements] = useState(() => StorageService.getEntitlements());

  const [subView, setSubView] = useState<SubView>(() => (facilitiesOnly ? 'facilities' : 'overview'));
  const effectiveSubView: SubView = facilitiesOnly
    ? 'facilities'
    : analyticsOnly && subView === 'facilities'
    ? 'overview'
    : subView;
  const [timeframe, setTimeframe] = useState<FacilityTimeframe>('month');
  const [customDate, setCustomDate] = useState<string>(() => getTodayDateString());
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [drawerCustomerFilter, setDrawerCustomerFilter] = useState<'all' | 'paid' | 'unpaid'>('all');

  // Usage log filters
  const [usageSearch, setUsageSearch] = useState('');
  const [usageFacilityFilter, setUsageFacilityFilter] = useState<string>('all');
  const [usagePaymentFilter, setUsagePaymentFilter] = useState<'all' | 'paid' | 'unpaid' | 'partial'>('all');
  const [usageTypeFilter, setUsageTypeFilter] = useState<'all' | 'resident' | 'external'>('all');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  // Facility modal state
  const [facilityModalOpen, setFacilityModalOpen] = useState(false);
  const [editingFacility, setEditingFacility] = useState<HotelFacility | null>(null);
  const [facPresetKey, setFacPresetKey] = useState<FacilityPresetKey>('swimming_pool');
  const [facName, setFacName] = useState('');
  const [facDescription, setFacDescription] = useState('');
  const [facPrice, setFacPrice] = useState('');
  const [facPricingMethod, setFacPricingMethod] = useState<FacilityPricingMethod>('per_person');
  const [facIsAvailable, setFacIsAvailable] = useState(true);
  const [facAssignedWorkerIds, setFacAssignedWorkerIds] = useState<string[]>([]);
  const [facAdditionalFees, setFacAdditionalFees] = useState<
    Array<{ id: string; name: string; price: string }>
  >([]);
  const [facPhotos, setFacPhotos] = useState<string[]>([]);
  const [isUploadingFacPhoto, setIsUploadingFacPhoto] = useState(false);
  const [savingFacility, setSavingFacility] = useState(false);

  // Usage modal state
  const [usageModalOpen, setUsageModalOpen] = useState(false);
  const [editingUsage, setEditingUsage] = useState<FacilityUsageRecord | null>(null);
  const [usagePreselectedFacilityId, setUsagePreselectedFacilityId] = useState<string | undefined>(undefined);

  // Delete confirmation modal
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'facility' | 'usage';
    id: string;
    label: string;
  } | null>(null);

  const actor = StorageService.getActiveActorContext();
  const canManage = FacilityService.canManageFacilities();
  const canRecord = FacilityService.canRecordUsage();
  const canEditPaid = FacilityService.canEditCompletedPayment();
  const canDelete = FacilityService.canDeleteFacilityOrUsage();

  const reloadLocal = useCallback(() => {
    setFacilities(StorageService.getHotelFacilities());
    setUsages(StorageService.getFacilityUsages());
    setRooms(StorageService.reconcileRoomsBidirectional().businessRooms);
    setEntitlements(StorageService.getEntitlements());
  }, []);

  useEffect(() => {
    reloadLocal();
    const onChanged = () => reloadLocal();
    window.addEventListener('brivu_facilities_changed', onChanged);
    window.addEventListener('brivu_inventory_changed', onChanged);
    window.addEventListener('brivu_data_refreshed', onChanged);
    window.addEventListener('brivu_subscription_changed', onChanged);
    window.addEventListener('brivu_auth_changed', onChanged);
    window.addEventListener('brivu_orders_changed', onChanged);
    window.addEventListener('storage', onChanged);
    return () => {
      window.removeEventListener('brivu_facilities_changed', onChanged);
      window.removeEventListener('brivu_inventory_changed', onChanged);
      window.removeEventListener('brivu_data_refreshed', onChanged);
      window.removeEventListener('brivu_subscription_changed', onChanged);
      window.removeEventListener('brivu_auth_changed', onChanged);
      window.removeEventListener('brivu_orders_changed', onChanged);
      window.removeEventListener('storage', onChanged);
    };
  }, [reloadLocal]);

  const sharedPhotoQuota = useMemo(
    () =>
      computeSharedRoomFacilityPhotoUsage({
        maxTotalPhotos: entitlements.maxRoomPhotos,
        rooms,
        facilities,
        excludeFacilityId: editingFacility?.id || null,
        draftPhotosCount: facPhotos.length,
      }),
    [entitlements.maxRoomPhotos, rooms, facilities, editingFacility?.id, facPhotos.length]
  );

  // Initial D1 sync when mounted
  useEffect(() => {
    if (!StorageService.getAuthSession()?.sessionToken) return;
    let active = true;
    void (async () => {
      const [facRes, usageRes] = await Promise.all([
        CloudflareService.fetchFacilitiesFromD1().catch(() => ({ success: false as const })),
        CloudflareService.fetchFacilityUsagesFromD1().catch(() => ({ success: false as const })),
      ]);
      if (!active) return;
      let changed = false;
      if (facRes.success && Array.isArray(facRes.facilities)) {
        const map = new Map(StorageService.getHotelFacilities().map((f) => [f.id, f]));
        for (const inc of facRes.facilities) {
          const prev = map.get(inc.id);
          const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : -1;
          const incTs = inc?.updatedAt ? new Date(inc.updatedAt).getTime() : 0;
          if (!prev || incTs >= prevTs) {
            map.set(inc.id, inc);
            changed = true;
          }
        }
        if (changed) StorageService.saveHotelFacilities(Array.from(map.values()));
      }
      if (usageRes.success && Array.isArray(usageRes.usages)) {
        const uMap = new Map(StorageService.getFacilityUsages().map((u) => [u.id, u]));
        let uChanged = false;
        for (const inc of usageRes.usages) {
          const prev = uMap.get(inc.id);
          const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : -1;
          const incTs = inc?.updatedAt ? new Date(inc.updatedAt).getTime() : 0;
          if (!prev || incTs >= prevTs) {
            uMap.set(inc.id, inc);
            uChanged = true;
          }
        }
        if (uChanged) {
          StorageService.saveFacilityUsages(Array.from(uMap.values()));
          changed = true;
        }
      }
      if (changed) reloadLocal();
    })();
    return () => {
      active = false;
    };
  }, [reloadLocal]);

  const branchIdScope = !actor.isOwner && actor.branchId && actor.branchId !== 'all' ? actor.branchId : undefined;

  const analytics = useMemo(
    () =>
      computeFacilityAnalytics({
        facilities,
        usages,
        debts,
        timeframe,
        customDate,
        branchIdFilter: branchIdScope,
      }),
    [facilities, usages, debts, timeframe, customDate, branchIdScope]
  );

  const selectedFacility = useMemo(
    () => (selectedFacilityId ? facilities.find((f) => f.id === selectedFacilityId) || null : null),
    [facilities, selectedFacilityId]
  );

  const selectedFacilityMetrics = useMemo(() => {
    if (!selectedFacilityId) return null;
    return analytics.facilityBreakdown.find((r) => r.facilityId === selectedFacilityId) || null;
  }, [analytics.facilityBreakdown, selectedFacilityId]);

  const selectedFacilityUsages = useMemo(() => {
    if (!selectedFacilityId) return [];
    return analytics.periodUsages
      .filter((u) => u.facilityId === selectedFacilityId)
      .filter((u) => {
        if (drawerCustomerFilter === 'paid') return u.paymentStatus === 'paid';
        if (drawerCustomerFilter === 'unpaid') return u.paymentStatus !== 'paid';
        return true;
      })
      .sort((a, b) => String(b.usedAt || b.createdAt).localeCompare(String(a.usedAt || a.createdAt)));
  }, [analytics.periodUsages, selectedFacilityId, drawerCustomerFilter]);

  const filteredUsages = useMemo(() => {
    const q = usageSearch.trim().toLowerCase();
    return analytics.periodUsages
      .filter((u) => {
        if (usageFacilityFilter !== 'all' && u.facilityId !== usageFacilityFilter) return false;
        if (usagePaymentFilter !== 'all' && u.paymentStatus !== usagePaymentFilter) return false;
        if (usageTypeFilter !== 'all' && u.customerType !== usageTypeFilter) return false;
        if (q) {
          const hay = [
            u.customerName,
            u.customerPhone,
            u.roomNumber,
            u.facilityName,
            u.assignedWorkerName,
            u.registeredByName,
            u.notes,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => String(b.usedAt || b.createdAt).localeCompare(String(a.usedAt || a.createdAt)));
  }, [analytics.periodUsages, usageSearch, usageFacilityFilter, usagePaymentFilter, usageTypeFilter]);

  const activeWorkers = useMemo(
    () => workers.filter((w) => w && w.isActive !== false),
    [workers]
  );

  const openAddFacilityModal = (presetKey: FacilityPresetKey = 'swimming_pool') => {
    if (!canManage) {
      notify?.('error', 'Only Admin or authorized workers can add or edit facilities.');
      return;
    }
    const preset = FACILITY_PRESETS.find((p) => p.key === presetKey) || FACILITY_PRESETS[0];
    setEditingFacility(null);
    setFacPresetKey(preset.key);
    setFacName(preset.key === 'custom' ? '' : preset.name);
    setFacDescription(preset.key === 'custom' ? '' : preset.description);
    setFacPrice('');
    setFacPricingMethod(preset.defaultPricingMethod);
    setFacIsAvailable(true);
    setFacAssignedWorkerIds([]);
    setFacAdditionalFees([]);
    setFacPhotos([]);
    setFacilityModalOpen(true);
  };

  const openEditFacilityModal = (fac: HotelFacility) => {
    if (!canManage) {
      notify?.('error', 'Only Admin or authorized workers can edit facilities.');
      return;
    }
    setEditingFacility(fac);
    setFacPresetKey(fac.presetKey || 'custom');
    setFacName(fac.name);
    setFacDescription(fac.description || '');
    setFacPrice(String(fac.price));
    setFacPricingMethod(fac.pricingMethod);
    setFacIsAvailable(fac.isAvailable !== false);
    setFacAssignedWorkerIds(fac.assignedWorkerIds || []);
    setFacAdditionalFees(
      (fac.additionalFees || []).map((fee) => ({
        id: fee.id,
        name: fee.name,
        price: String(fee.price),
      }))
    );
    setFacPhotos(extractPhotoList(fac).slice(0, 1));
    setFacilityModalOpen(true);
  };

  const handleFacilityPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = (e.target.files || [])[0] as File | undefined;
    if (!file) return;

    const latestRooms = StorageService.reconcileRoomsBidirectional().businessRooms;
    const latestFacilities = StorageService.getHotelFacilities();
    const latestEntitlements = StorageService.getEntitlements();
    const liveQuota = computeSharedRoomFacilityPhotoUsage({
      maxTotalPhotos: latestEntitlements.maxRoomPhotos,
      rooms: latestRooms,
      facilities: latestFacilities,
      excludeFacilityId: editingFacility?.id || null,
      draftPhotosCount: 0,
    });

    if (liveQuota.maxSlotsForCurrentItem <= 0) {
      notify?.(
        'error',
        `Photo limit reached: Maximum ${latestEntitlements.maxRoomPhotos} shared room & service photos allowed on your plan (${liveQuota.roomPhotosCount} room + ${liveQuota.facilityPhotosCount} service).`
      );
      if (e.target) e.target.value = '';
      return;
    }

    setIsUploadingFacPhoto(true);
    try {
      let finalUrl = '';
      const slotId = `facility_photo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      try {
        const uploadRes = await CloudflareService.uploadFile({
          data: file,
          filename: `${slotId}.webp`,
          mimeType: file.type || 'image/jpeg',
          folder: 'photos',
          force: true,
          slotId,
        });
        if (uploadRes.success && uploadRes.url) {
          finalUrl = resolveOnlinePhotoUrl(uploadRes.url) || uploadRes.url;
        }
      } catch {}

      if (!finalUrl) {
        finalUrl = await compressImageFile(file, {
          maxDimension: 960,
          mimeType: 'image/webp',
          quality: 0.8,
          maxBytes: 120 * 1024,
        });
      }

      if (finalUrl) {
        const previousUrl = facPhotos[0];
        if (previousUrl && previousUrl !== finalUrl) {
          CloudflareService.deleteFile(previousUrl).catch(() => {});
        }
        setFacPhotos([finalUrl]);
        notify?.('success', previousUrl ? 'Facility photo replaced!' : 'Facility photo attached!');
      }
    } catch {
      notify?.('error', 'Failed to process facility photo.');
    } finally {
      setIsUploadingFacPhoto(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemoveFacilityPhoto = (index: number) => {
    const targetUrl = facPhotos[index];
    if (targetUrl) {
      CloudflareService.deleteFile(targetUrl).catch(() => {});
    }
    setFacPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingFacility || isUploadingFacPhoto) return;
    setSavingFacility(true);
    try {
      const sanitizedAdditionalFees: FacilityAdditionalFee[] = facAdditionalFees
        .map((fee) => ({
          id: fee.id,
          name: fee.name.trim(),
          price: Math.max(0, Number(fee.price) || 0),
        }))
        .filter((fee) => fee.name.length > 0);
      const res = await FacilityService.saveFacility({
        id: editingFacility?.id,
        presetKey: facPresetKey,
        name: facName,
        description: facDescription,
        price: Number(facPrice) || 0,
        pricingMethod: facPricingMethod,
        additionalFees: sanitizedAdditionalFees,
        photos: facPhotos.slice(0, Math.min(1, sharedPhotoQuota.maxSlotsForCurrentItem)),
        isAvailable: facIsAvailable,
        assignedWorkerIds: facAssignedWorkerIds,
      });
      if (!res.ok) {
        notify?.('error', res.error || 'Could not save facility.');
        return;
      }
      if (StorageService.getAuthSession()?.sessionToken) {
        QRHostingService.syncCustomerOrdersPage(StorageService.getProfile()).catch(() => {});
      }
      setFacilityModalOpen(false);
      reloadLocal();
      onDataChanged?.();
      notify?.('success', editingFacility ? `${res.facility?.name} updated.` : `${res.facility?.name} added.`);
    } finally {
      setSavingFacility(false);
    }
  };

  const handleToggleFacilityAvailability = async (fac: HotelFacility) => {
    if (!canManage) return;
    const res = await FacilityService.saveFacility({
      id: fac.id,
      name: fac.name,
      price: fac.price,
      pricingMethod: fac.pricingMethod,
      additionalFees: fac.additionalFees,
      isAvailable: !fac.isAvailable,
    });
    if (res.ok) {
      reloadLocal();
      onDataChanged?.();
      notify?.('info', `${fac.name} marked ${!fac.isAvailable ? 'Available' : 'Unavailable'}.`);
    }
  };

  const openRecordUsageModal = (preselectedFacilityId?: string) => {
    if (!canRecord) {
      notify?.('error', 'You do not have permission to record facility customer usage.');
      return;
    }
    const availableFacs = facilities.filter((f) => f.isAvailable !== false);
    const chosenFac =
      (preselectedFacilityId && facilities.find((f) => f.id === preselectedFacilityId)) ||
      availableFacs[0] ||
      facilities[0];

    if (!chosenFac) {
      notify?.('info', 'Please add at least one hotel facility first.');
      if (canManage) openAddFacilityModal('swimming_pool');
      return;
    }

    setEditingUsage(null);
    setUsagePreselectedFacilityId(chosenFac.id);
    setUsageModalOpen(true);
  };

  const openEditUsageModal = (usage: FacilityUsageRecord) => {
    if (usage.paymentStatus === 'paid' && !canEditPaid) {
      notify?.('error', 'Completed facility payments are locked for your role.');
      return;
    }
    if (usage.paymentStatus !== 'paid' && !canRecord && !canEditPaid) {
      notify?.('error', 'You do not have permission to edit this usage record.');
      return;
    }
    setEditingUsage(usage);
    setUsagePreselectedFacilityId(usage.facilityId);
    setUsageModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    if (confirmDelete.kind === 'facility') {
      const res = await FacilityService.deleteFacility(confirmDelete.id);
      if (!res.ok) {
        notify?.('error', res.error || 'Unable to delete facility.');
      } else {
        if (selectedFacilityId === confirmDelete.id) setSelectedFacilityId(null);
        if (StorageService.getAuthSession()?.sessionToken) {
          QRHostingService.syncCustomerOrdersPage(StorageService.getProfile()).catch(() => {});
        }
        notify?.('success', `${confirmDelete.label} deleted.`);
      }
    } else {
      const res = await FacilityService.deleteUsageRecord(confirmDelete.id);
      if (!res.ok) {
        notify?.('error', res.error || 'Unable to delete usage record.');
      } else {
        notify?.('success', `Usage record removed.`);
      }
    }
    setConfirmDelete(null);
    reloadLocal();
    onDataChanged?.();
  };

  const maxPopularCount = Math.max(1, ...(analytics.popularFacilities.map((f) => f.totalCustomers)));
  const maxRevenueAmount = Math.max(1, ...(analytics.revenueComparison.map((f) => f.revenueReceived)));

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 sm:p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              Hotel Facilities &amp; Services
            </h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 tabular-nums">
              {sharedPhotoQuota.totalUsedPhotos}/{entitlements.maxRoomPhotos} Shared Photos (Rooms &amp; Services)
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            {facilitiesOnly
              ? 'Manage your swimming pool, sauna, steam bath, gym, spa, and conference room listings. All service orders are placed from the POS page.'
              : 'Swimming pool, sauna, steam bath, gym, spa, conference rooms & customer accounting synced with Sales and Debts.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!analyticsOnly && canManage && (
            <button
              type="button"
              onClick={() => openAddFacilityModal('swimming_pool')}
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-emerald-600" />
              Add Facility
            </button>
          )}
          {!analyticsOnly && !facilitiesOnly && canRecord && (
            <button
              type="button"
              onClick={() => openRecordUsageModal(selectedFacilityId || undefined)}
              className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Record Usage
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs & Timeframe Controls */}
      {!facilitiesOnly && (
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg w-full lg:w-auto overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubView('overview')}
            className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              effectiveSubView === 'overview'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Dashboard & Analytics
          </button>
          {!analyticsOnly && (
            <button
              type="button"
              onClick={() => setSubView('facilities')}
              className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                effectiveSubView === 'facilities'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Facilities ({facilities.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubView('usage')}
            className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              effectiveSubView === 'usage'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Customer Usage ({analytics.periodUsages.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'today', label: 'Daily' },
                { id: 'week', label: 'Weekly' },
                { id: 'month', label: 'Monthly' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Date' },
              ] as Array<{ id: FacilityTimeframe; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeframe(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === opt.id
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {timeframe === 'custom' && (
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          )}
        </div>
      </div>
      )}

      {/* KPI Strip */}
      {!facilitiesOnly && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Revenue Received (Paid)</div>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums font-mono">
            {formatCurrency(analytics.totalRevenueReceived, currency)}
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Synced to Sales</span>
            {onOpenSalesTab && (
              <button
                type="button"
                onClick={onOpenSalesTab}
                className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium inline-flex items-center gap-0.5"
              >
                Sales <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Paid Users</div>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono">
            {analytics.totalPaidUsers}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Confirmed settled services
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Customers Using Facilities</div>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono">
            {analytics.totalCustomersUsingFacilities}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {analytics.activeFacilities} of {analytics.totalFacilities} facilities active
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Unpaid Balances (In Debts)</div>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums font-mono">
            {formatCurrency(analytics.totalOutstandingDebt, currency)}
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{analytics.totalUnpaidOrPartialUsers} pending in Debts</span>
            {onOpenDebtsTab && (
              <button
                type="button"
                onClick={onOpenDebtsTab}
                className="text-amber-700 dark:text-amber-400 hover:underline font-medium inline-flex items-center gap-0.5"
              >
                Debts <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Selected Individual Facility Dashboard */}
      {!facilitiesOnly && selectedFacility && selectedFacilityMetrics && (
        <div className="border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 rounded-xl p-4 sm:p-5 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Facility Dashboard</span>
                <span aria-hidden="true">·</span>
                <span>{formatPricingMethodLabel(selectedFacility.pricingMethod)}</span>
                <span aria-hidden="true">·</span>
                <span className={selectedFacility.isAvailable ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                  {selectedFacility.isAvailable ? 'Available' : 'Unavailable'}
                </span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {selectedFacility.name}
              </h3>
              {selectedFacility.description && (
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{selectedFacility.description}</p>
              )}
              <div className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 tabular-nums">
                Rate: <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono">{formatCurrency(selectedFacility.price, currency)}</span> / {formatPricingUnitShort(selectedFacility.pricingMethod)}
                {selectedFacility.assignedWorkerNames && selectedFacility.assignedWorkerNames.length > 0 && (
                  <>
                    {' '}· Staff: {selectedFacility.assignedWorkerNames.join(', ')}
                  </>
                )}
              </div>
              {selectedFacility.additionalFees && selectedFacility.additionalFees.length > 0 && (
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Additional fees:{' '}
                  <span className="text-slate-800 dark:text-slate-200 font-medium">
                    {selectedFacility.additionalFees
                      .map((f) => `${f.name} (${formatCurrency(f.price, currency)})`)
                      .join(', ')}
                  </span>
                </div>
              )}
              {extractPhotoList(selectedFacility).length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {extractPhotoList(selectedFacility).map((phUrl, pIdx) => (
                    <img
                      key={`${selectedFacility.id}_dash_ph_${pIdx}`}
                      src={phUrl}
                      alt={`${selectedFacility.name} ${pIdx + 1}`}
                      className="w-16 h-12 rounded-lg object-contain border border-slate-200 dark:border-slate-700"
                      referrerPolicy="no-referrer"
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canRecord && (
                <button
                  type="button"
                  onClick={() => openRecordUsageModal(selectedFacility.id)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Record Customer
                </button>
              )}
              {canManage && (
                <button
                  type="button"
                  onClick={() => openEditFacilityModal(selectedFacility)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedFacilityId(null)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                title="Close Facility Dashboard"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Daily / Weekly / Monthly Performance Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Paid Users (Selected Period)</div>
              <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono mt-0.5">
                {selectedFacilityMetrics.paidUsers} / {selectedFacilityMetrics.totalCustomers}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Daily Revenue (Today)</div>
              <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums font-mono mt-0.5">
                {formatCurrency(selectedFacilityMetrics.dailyRevenue, currency)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Weekly Revenue</div>
              <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono mt-0.5">
                {formatCurrency(selectedFacilityMetrics.weeklyRevenue, currency)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Monthly Revenue</div>
              <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono mt-0.5">
                {formatCurrency(selectedFacilityMetrics.monthlyRevenue, currency)}
              </div>
            </div>
          </div>

          {/* Facility Users & Paid Records Filter */}
          <div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Facility Customers & Paid Users ({selectedFacilityUsages.length})
              </h4>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
                {(
                  [
                    { id: 'all', label: 'All Customers' },
                    { id: 'paid', label: 'Paid Users' },
                    { id: 'unpaid', label: 'Pending in Debts' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDrawerCustomerFilter(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      drawerCustomerFilter === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {selectedFacilityUsages.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                No customer records for {selectedFacility.name} in this period.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {selectedFacilityUsages.map((u) => {
                  const isPaid = u.paymentStatus === 'paid';
                  const isLockedForEdit = isPaid && !canEditPaid;
                  return (
                    <div
                      key={u.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                          <span>{u.customerName}</span>
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            · {u.customerType === 'resident' ? `Hotel Resident${u.roomNumber ? ` (Room ${u.roomNumber})` : ''}` : 'External Guest'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {u.usageDate} {u.usageTime} · {u.unitsCount} {formatPricingUnitShort(u.pricingMethod)} · Registered by {u.registeredByName}
                          {u.assignedWorkerName ? ` · Assigned: ${u.assignedWorkerName}` : ''}
                        </div>
                        {u.selectedAdditionalFees && u.selectedAdditionalFees.length > 0 && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                            Extras: {u.selectedAdditionalFees.map((f) => `${f.name} ×${f.quantity} (${formatCurrency(f.subtotal, currency)})`).join(', ')}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums font-mono">
                            {formatCurrency(u.totalAmount, currency)}
                          </div>
                          <div
                            className={`text-[11px] font-medium ${
                              isPaid
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : u.paymentStatus === 'partial'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {isPaid
                              ? `Paid · ${u.paymentMethod || 'Cash'}`
                              : u.paymentStatus === 'partial'
                              ? `Partial (${formatCurrency(u.amountPaid, currency)} paid)`
                              : 'Unpaid (In Debts)'}
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          {!isPaid && onOpenDebtsTab && (
                            <button
                              type="button"
                              onClick={onOpenDebtsTab}
                              className="px-2 py-1 text-[11px] font-medium rounded border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20"
                              title="Settle in Debts tab"
                            >
                              Settle Debt
                            </button>
                          )}
                          {(canRecord || canEditPaid) && (
                            <button
                              type="button"
                              onClick={() => openEditUsageModal(u)}
                              disabled={isLockedForEdit}
                              className={`p-1.5 rounded border border-slate-200 dark:border-slate-700 ${
                                isLockedForEdit
                                  ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                              title={isLockedForEdit ? 'Locked: Completed payment' : 'Edit usage record'}
                            >
                              {isLockedForEdit ? <Lock className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW 1: OVERVIEW & ANALYTICS */}
      {effectiveSubView === 'overview' && (
        <div className="space-y-6">
          {facilities.length === 0 ? (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 sm:p-8 text-center">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
                <Waves className="w-6 h-6" />
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                Set Up Hotel Facilities & Services
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto mt-1">
                Create your hotel facilities (Swimming Pool, Sauna, Steam Bath, Gym, Spa & Massage, Conference Rooms) with custom rates and assigned workers.
              </p>
              {canManage && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {FACILITY_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => openAddFacilityModal(preset.key)}
                      className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                    >
                      + {preset.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Popularity & Revenue Comparison */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Most Popular Facilities</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Ranked by customer visits in selected period</p>
                    </div>
                    <Users className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="space-y-3">
                    {analytics.popularFacilities.map((row) => {
                      const pct = Math.round((row.totalCustomers / maxPopularCount) * 100);
                      return (
                        <button
                          key={row.facilityId}
                          type="button"
                          onClick={() => setSelectedFacilityId(row.facilityId)}
                          className="w-full text-left group"
                        >
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                              {row.facilityName}
                            </span>
                            <span className="text-slate-600 dark:text-slate-400 tabular-nums font-mono">
                              {row.totalCustomers} users · {row.paidUsers} paid
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-600 transition-all"
                              style={{ width: `${Math.max(row.totalCustomers > 0 ? 6 : 0, pct)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Revenue Comparison Between Facilities</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Paid revenue received (unpaid amounts excluded)</p>
                    </div>
                    <Activity className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="space-y-3">
                    {analytics.revenueComparison.map((row) => {
                      const pct = Math.round((row.revenueReceived / maxRevenueAmount) * 100);
                      return (
                        <button
                          key={row.facilityId}
                          type="button"
                          onClick={() => setSelectedFacilityId(row.facilityId)}
                          className="w-full text-left group"
                        >
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                              {row.facilityName}
                            </span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums font-mono">
                              {formatCurrency(row.revenueReceived, currency)}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-slate-800 dark:bg-emerald-500 transition-all"
                              style={{ width: `${Math.max(row.revenueReceived > 0 ? 6 : 0, pct)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Per-Facility Performance Table */}
              <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Facility Performance Breakdown</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Click any facility row to inspect paid users and customer history</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40">
                        <th className="py-2.5 px-4">Facility</th>
                        <th className="py-2.5 px-3 text-right">Customers</th>
                        <th className="py-2.5 px-3 text-right">Paid Users</th>
                        <th className="py-2.5 px-3 text-right">Daily</th>
                        <th className="py-2.5 px-3 text-right">Weekly</th>
                        <th className="py-2.5 px-3 text-right">Monthly</th>
                        <th className="py-2.5 px-4 text-right">Period Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {analytics.revenueComparison.map((row) => (
                        <tr
                          key={row.facilityId}
                          onClick={() => setSelectedFacilityId(row.facilityId)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{row.facilityName}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {formatPricingMethodLabel(row.pricingMethod)} · {row.isAvailable ? 'Available' : 'Unavailable'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-mono text-slate-800 dark:text-slate-200">
                            {row.totalCustomers}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-mono text-slate-800 dark:text-slate-200">
                            {row.paidUsers}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-mono text-slate-600 dark:text-slate-400">
                            {formatCurrency(row.dailyRevenue, currency)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-mono text-slate-600 dark:text-slate-400">
                            {formatCurrency(row.weeklyRevenue, currency)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-mono text-slate-600 dark:text-slate-400">
                            {formatCurrency(row.monthlyRevenue, currency)}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(row.revenueReceived, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* SUBVIEW 2: FACILITIES CATALOG */}
      {effectiveSubView === 'facilities' && (
        <div className="space-y-4">
          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">Quick Add:</span>
              {FACILITY_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => openAddFacilityModal(preset.key)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                >
                  + {preset.name}
                </button>
              ))}
            </div>
          )}

          {facilities.length === 0 ? (
            <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No facilities configured yet. Use one of the quick templates above or click Add Facility.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {facilities.map((fac) => {
                const metrics = analytics.facilityBreakdown.find((b) => b.facilityId === fac.id);
                const facImages = extractPhotoList(fac);
                return (
                  <div
                    key={fac.id}
                    className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden flex flex-col justify-between gap-4"
                  >
                    <div>
                      {facImages.length > 0 ? (
                        <div className="relative aspect-[4/3] sm:h-48 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <img
                            src={facImages[0]}
                            alt={fac.name}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          {facImages.length > 1 && (
                            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-slate-950/75 text-white text-[10px] font-bold">
                              {facImages.length} photos
                            </span>
                          )}
                        </div>
                      ) : (
                        canManage && (
                          <button
                            type="button"
                            onClick={() => openEditFacilityModal(fac)}
                            className="w-full h-16 bg-slate-50 dark:bg-slate-800/40 border-b border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2 text-[11px] font-bold text-slate-500 hover:text-emerald-700 hover:bg-emerald-50/40 transition cursor-pointer"
                          >
                            <ImageIcon className="w-4 h-4 text-emerald-600" />
                            <span>Add Facility Photo</span>
                          </button>
                        )
                      )}

                      <div className="p-4 pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {formatPricingMethodLabel(fac.pricingMethod)}
                            <span aria-hidden="true"> · </span>
                            <span className={fac.isAvailable ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                              {fac.isAvailable ? 'Available' : 'Unavailable'}
                            </span>
                          </div>
                          <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {fac.name}
                          </h4>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono">
                            {formatCurrency(fac.price, currency)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            per {formatPricingUnitShort(fac.pricingMethod)}
                          </div>
                        </div>
                      </div>

                      {fac.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">{fac.description}</p>
                      )}

                      {!facilitiesOnly && (
                        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          <span>Paid Users: <strong className="text-slate-900 dark:text-slate-100">{metrics?.paidUsers || 0}</strong></span>
                          <span>Revenue: <strong className="text-emerald-700 dark:text-emerald-400 font-mono">{formatCurrency(metrics?.revenueReceived || 0, currency)}</strong></span>
                        </div>
                      )}

                      {fac.additionalFees && fac.additionalFees.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Additional Fees: </span>
                          {fac.additionalFees.map((fee) => `${fee.name} (${formatCurrency(fee.price, currency)})`).join(' · ')}
                        </div>
                      )}

                      {fac.assignedWorkerNames && fac.assignedWorkerNames.length > 0 && (
                        <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Assigned: {fac.assignedWorkerNames.join(', ')}
                        </div>
                      )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-1.5">

                        {!facilitiesOnly && canRecord && fac.isAvailable && (
                          <button
                            type="button"
                            onClick={() => openRecordUsageModal(fac.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            Record Usage
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleFacilityAvailability(fac)}
                              className="px-2 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              {fac.isAvailable ? 'Pause' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditFacilityModal(fac)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                              title="Edit Facility"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'facility', id: fac.id, label: fac.name })}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="Delete Facility"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 3: CUSTOMER USAGE LOG & STAFF ACCOUNTABILITY */}
      {effectiveSubView === 'usage' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={usageSearch}
                onChange={(e) => setUsageSearch(e.target.value)}
                placeholder="Search customer, room, facility, worker..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              value={usageFacilityFilter}
              onChange={(e) => setUsageFacilityFilter(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Facilities</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            <select
              value={usagePaymentFilter}
              onChange={(e) => setUsagePaymentFilter(e.target.value as any)}
              className="px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Payment Statuses</option>
              <option value="paid">Paid Users (In Sales)</option>
              <option value="unpaid">Unpaid (In Debts)</option>
              <option value="partial">Partial Payment (In Debts)</option>
            </select>

            <select
              value={usageTypeFilter}
              onChange={(e) => setUsageTypeFilter(e.target.value as any)}
              className="px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Customer Types</option>
              <option value="resident">Hotel Residents</option>
              <option value="external">External Walk-In Guests</option>
            </select>
          </div>

          {filteredUsages.length === 0 ? (
            <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No customer facility usage records match the current filters.
              </p>
              {canRecord && facilities.length > 0 && (
                <button
                  type="button"
                  onClick={() => openRecordUsageModal()}
                  className="mt-3 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Record First Customer Usage
                </button>
              )}
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
              {filteredUsages.map((u) => {
                const isPaid = u.paymentStatus === 'paid';
                const isLocked = isPaid && !canEditPaid;
                const linkedDebt = debts.find((d) => d.id === u.debtId || d.sourceFacilityUsageId === u.id);
                const outstanding =
                  isPaid
                    ? 0
                    : linkedDebt
                    ? Math.max(0, Number(linkedDebt.amount || 0) - Number(linkedDebt.paidAmount || 0))
                    : Math.max(0, Number(u.totalAmount || 0) - Number(u.amountPaid || 0));
                const showHistory = expandedHistoryId === u.id;

                return (
                  <div key={u.id} className="p-4 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                          <span>{u.customerName}</span>
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            · {u.customerType === 'resident' ? `Hotel Resident${u.roomNumber ? ` · Room ${u.roomNumber}` : ''}` : 'External Customer'}
                            {u.customerPhone ? ` · ${u.customerPhone}` : ''}
                          </span>
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-semibold">{u.facilityName}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="tabular-nums">
                            {u.unitsCount} {formatPricingUnitShort(u.pricingMethod)} × {formatCurrency(u.unitPrice, currency)}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span className="tabular-nums">{u.usageDate} {u.usageTime}</span>
                        </div>
                        {u.selectedAdditionalFees && u.selectedAdditionalFees.length > 0 && (
                          <div className="text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                            + Additional Payments:{' '}
                            {u.selectedAdditionalFees
                              .map((f) => `${f.name} ×${f.quantity} (${formatCurrency(f.subtotal, currency)})`)
                              .join(', ')}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Registered by: <strong className="text-slate-700 dark:text-slate-300">{u.registeredByName}</strong>
                          {u.assignedWorkerName && (
                            <>
                              {' '}· Assigned staff: <strong className="text-slate-700 dark:text-slate-300">{u.assignedWorkerName}</strong>
                            </>
                          )}
                          {u.paymentProcessedByName && (
                            <>
                              {' '}· Payment handled by: <strong className="text-slate-700 dark:text-slate-300">{u.paymentProcessedByName}</strong>
                            </>
                          )}
                        </div>
                        {u.notes && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 italic">{u.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 shrink-0">
                        <div className="sm:text-right">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono">
                            {formatCurrency(u.totalAmount, currency)}
                          </div>
                          <div
                            className={`text-xs font-semibold ${
                              isPaid
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : u.paymentStatus === 'partial'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {isPaid
                              ? `Paid · ${u.paymentMethod || 'Cash'}`
                              : `Balance ${formatCurrency(outstanding, currency)} in Debts`}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setExpandedHistoryId(showHistory ? null : u.id)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            title="Activity History"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          {!isPaid && onOpenDebtsTab && (
                            <button
                              type="button"
                              onClick={onOpenDebtsTab}
                              className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20"
                            >
                              Settle in Debts
                            </button>
                          )}
                          {(canRecord || canEditPaid) && (
                            <button
                              type="button"
                              onClick={() => openEditUsageModal(u)}
                              disabled={isLocked}
                              className={`p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 ${
                                isLocked
                                  ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                              title={isLocked ? 'Locked: Completed payment' : 'Edit Usage / Payment'}
                            >
                              {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'usage',
                                  id: u.id,
                                  label: `${u.customerName} (${u.facilityName})`,
                                })
                              }
                              className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                              title="Delete Usage Record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {showHistory && u.activityHistory && u.activityHistory.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Staff Activity Log
                        </div>
                        {u.activityHistory.map((h) => (
                          <div key={h.id} className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between gap-2">
                            <span>{h.summary}</span>
                            <span className="tabular-nums font-mono shrink-0 text-slate-400">
                              {new Date(h.at).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT FACILITY MODAL */}
      {facilityModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingFacility ? 'Edit Hotel Facility' : 'Add Hotel Facility or Service'}
              </h3>
              <button
                type="button"
                onClick={() => setFacilityModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFacility} className="p-5 space-y-4">
              {!editingFacility && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Service Preset
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {FACILITY_PRESETS.map((preset) => (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => {
                          setFacPresetKey(preset.key);
                          if (preset.key !== 'custom') {
                            setFacName(preset.name);
                            setFacDescription(preset.description);
                          } else {
                            setFacName('');
                            setFacDescription('');
                          }
                          setFacPricingMethod(preset.defaultPricingMethod);
                        }}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                          facPresetKey === preset.key
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Facility / Service Name *
                </label>
                <input
                  type="text"
                  required
                  value={facName}
                  onChange={(e) => setFacName(e.target.value)}
                  placeholder="e.g., Swimming Pool, Sauna, Conference Hall A"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={facDescription}
                  onChange={(e) => setFacDescription(e.target.value)}
                  placeholder="Optional details (towels included, max capacity, hours...)"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Facility / Service Single Photo Upload — Max 1 Photo per Service */}
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        Facility Photo ({Math.min(1, facPhotos.length)}/1 · {sharedPhotoQuota.totalWithDraft}/{entitlements.maxRoomPhotos} shared)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {sharedPhotoQuota.maxSlotsForCurrentItem > 0
                        ? `Upload 1 photo for this facility/service (${sharedPhotoQuota.remainingSlots} shared slot(s) remaining).`
                        : `Limit reached (${sharedPhotoQuota.totalWithDraft}/${entitlements.maxRoomPhotos} room & service photos).`}
                    </p>
                  </div>
                  <label
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition shrink-0 ${
                      isUploadingFacPhoto || sharedPhotoQuota.maxSlotsForCurrentItem <= 0
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs'
                    }`}
                  >
                    {isUploadingFacPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>
                      {isUploadingFacPhoto
                        ? 'Uploading...'
                        : sharedPhotoQuota.maxSlotsForCurrentItem <= 0
                        ? 'Limit Reached'
                        : facPhotos.length > 0
                        ? 'Replace Photo'
                        : 'Upload Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploadingFacPhoto || sharedPhotoQuota.maxSlotsForCurrentItem <= 0}
                      onChange={handleFacilityPhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {facPhotos.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {facPhotos.slice(0, 1).map((url, idx) => (
                      <div
                        key={`${url}_${idx}`}
                        className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <img
                          src={url}
                          alt="Facility photo"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveFacilityPhoto(idx)}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm cursor-pointer"
                          aria-label="Remove facility photo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Price ({currency}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={facPrice}
                    onChange={(e) => setFacPrice(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pricing Method *
                  </label>
                  <select
                    value={facPricingMethod}
                    onChange={(e) => setFacPricingMethod(e.target.value as FacilityPricingMethod)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="per_person">Per Person</option>
                    <option value="per_session">Per Session</option>
                    <option value="per_hour">Per Hour</option>
                  </select>
                </div>
              </div>

              {/* Optional Additional Fees / Extra Payments */}
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/30">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Additional Fees / Extra Payments (Optional)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Add optional add-on charges such as swimming costume, towel hire, locker, or other extra payments.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFacAdditionalFees((prev) => [
                        ...prev,
                        { id: `facfee_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, name: '', price: '' },
                      ])
                    }
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Fee
                  </button>
                </div>

                {/* Quick Fee Suggestions */}
                <div className="flex flex-wrap gap-1.5">
                  {(FACILITY_EXTRA_FEE_SUGGESTIONS[facPresetKey] || FACILITY_EXTRA_FEE_SUGGESTIONS.custom).map(
                    (label) => {
                      const exists = facAdditionalFees.some(
                        (f) => f.name.trim().toLowerCase() === label.toLowerCase()
                      );
                      return (
                        <button
                          key={label}
                          type="button"
                          disabled={exists}
                          onClick={() =>
                            setFacAdditionalFees((prev) => [
                              ...prev,
                              {
                                id: `facfee_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                name: label,
                                price: '',
                              },
                            ])
                          }
                          className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                            exists
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 cursor-default'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-emerald-500'
                          }`}
                        >
                          {exists ? `✓ ${label}` : `+ ${label}`}
                        </button>
                      );
                    }
                  )}
                </div>

                {facAdditionalFees.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {facAdditionalFees.map((fee, idx) => (
                      <div key={fee.id} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={fee.name}
                          onChange={(e) =>
                            setFacAdditionalFees((prev) =>
                              prev.map((row, rIdx) => (rIdx === idx ? { ...row, name: e.target.value } : row))
                            )
                          }
                          placeholder="e.g., Swimming Costume"
                          className="col-span-7 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={fee.price}
                          onChange={(e) =>
                            setFacAdditionalFees((prev) =>
                              prev.map((row, rIdx) => (rIdx === idx ? { ...row, price: e.target.value } : row))
                            )
                          }
                          placeholder={`Price (${currency})`}
                          className="col-span-4 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFacAdditionalFees((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                          }
                          className="col-span-1 p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center"
                          title="Remove additional fee"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Available for Customer Use</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Disable temporarily during maintenance or cleaning
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFacIsAvailable((v) => !v)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                    facIsAvailable
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {facIsAvailable ? 'Available' : 'Unavailable'}
                </button>
              </div>

              {activeWorkers.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Assigned Workers (Optional)
                  </label>
                  <div className="max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                    {activeWorkers.map((w) => {
                      const checked = facAssignedWorkerIds.includes(w.id);
                      return (
                        <label
                          key={w.id}
                          className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <span className="text-slate-800 dark:text-slate-200 font-medium">
                            {w.name} {w.role ? `(${w.role})` : ''}
                          </span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setFacAssignedWorkerIds((prev) =>
                                checked ? prev.filter((id) => id !== w.id) : [...prev, w.id]
                              )
                            }
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setFacilityModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFacility || isUploadingFacPhoto}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                >
                  {savingFacility ? 'Saving...' : editingFacility ? 'Update Facility' : 'Save Facility'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD / UPDATE CUSTOMER USAGE MODAL */}
      <FacilityUsageModal
        isOpen={usageModalOpen}
        onClose={() => setUsageModalOpen(false)}
        currency={currency}
        facilities={facilities}
        workers={workers}
        customers={customers}
        guestVisits={guestVisits}
        initialFacilityId={usagePreselectedFacilityId}
        editingUsage={editingUsage}
        onSaved={() => {
          reloadLocal();
          onDataChanged?.();
        }}
        notify={notify}
      />

      {/* DELETE CONFIRMATION MODAL */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Delete {confirmDelete.kind === 'facility' ? 'Facility' : 'Usage Record'}?
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Are you sure you want to remove <strong>{confirmDelete.label}</strong>?
              {confirmDelete.kind === 'usage' &&
                ' Any linked Sales or Debts record created by this usage will also be cleaned up.'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
