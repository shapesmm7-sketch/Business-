import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BedDouble,
  CalendarClock,
  Check,
  CheckCircle2,
  Edit3,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  Power,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BusinessBranch, BusinessOrder, BusinessRoom, HotelFacility } from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { QRHostingService } from '../services/qrHostingService';
import { compressImageFile } from '../utils/imageCompressor';
import { OrderActor, OrderService } from '../services/orderService';
import { formatCurrency } from '../utils/currencies';
import { computeSharedRoomFacilityPhotoUsage } from '../utils/planEntitlements';

interface RoomManagementSectionProps {
  currency: string;
  orders: BusinessOrder[];
  canManageRooms: boolean;
  canCreateOrders: boolean;
  canUpdateStatus: boolean;
  actor: OrderActor;
  onBookRoom: (room: BusinessRoom) => void;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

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

export const RoomManagementSection: React.FC<RoomManagementSectionProps> = ({
  currency,
  orders,
  canManageRooms,
  canCreateOrders,
  canUpdateStatus,
  actor,
  onBookRoom,
  onDataChanged,
  showToast,
}) => {
  const [rooms, setRooms] = useState<BusinessRoom[]>(() => {
    const reconciled = StorageService.reconcileRoomsBidirectional();
    return reconciled.businessRooms;
  });
  const [hotelFacilities, setHotelFacilities] = useState<HotelFacility[]>(() => StorageService.getHotelFacilities());
  const [branches] = useState<BusinessBranch[]>(() => StorageService.getBranches());
  const [entitlements, setEntitlements] = useState(() => StorageService.getEntitlements());
  const [showForm, setShowForm] = useState(false);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [roomNumber, setRoomNumber] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomType, setRoomType] = useState('Standard');
  const [branchId, setBranchId] = useState('');
  const [overnightPrice, setOvernightPrice] = useState('');
  const [shortStayPrice, setShortStayPrice] = useState('');
  const [shortStayHours, setShortStayHours] = useState('4');
  const [hourlyPrice, setHourlyPrice] = useState('');
  const [occupancy, setOccupancy] = useState('2 Guests');
  const [amenitiesText, setAmenitiesText] = useState('');
  const [description, setDescription] = useState('');
  const [formPhotos, setFormPhotos] = useState<string[]>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingDeleteRoom, setPendingDeleteRoom] = useState<BusinessRoom | null>(null);
  const [isDeletingRoom, setIsDeletingRoom] = useState(false);
  const [togglingRoomId, setTogglingRoomId] = useState<string | null>(null);
  const [pendingCancelReservation, setPendingCancelReservation] = useState<{
    room: BusinessRoom;
    order: BusinessOrder;
  } | null>(null);
  const [isCancellingReservation, setIsCancellingReservation] = useState(false);
  const [pendingCheckInOrder, setPendingCheckInOrder] = useState<BusinessOrder | null>(null);
  const [checkInExpectedOutInput, setCheckInExpectedOutInput] = useState('');
  const [isSubmittingCheckIn, setIsSubmittingCheckIn] = useState(false);

  const maxRooms = entitlements.maxRooms;
  const maxRoomPhotos = entitlements.maxRoomPhotos;
  const maxPhotosPerRoom = entitlements.maxPhotosPerRoom;

  const sharedPhotoQuota = useMemo(
    () =>
      computeSharedRoomFacilityPhotoUsage({
        maxTotalPhotos: maxRoomPhotos,
        rooms,
        facilities: hotelFacilities,
        excludeRoomId: editingRoomId,
        draftPhotosCount: formPhotos.length,
      }),
    [maxRoomPhotos, rooms, hotelFacilities, editingRoomId, formPhotos.length]
  );
  const totalUsedRoomPhotos = sharedPhotoQuota.totalUsedPhotos;
  const otherRoomsPhotosCount = sharedPhotoQuota.otherItemsPhotosCount;
  const remainingTotalPhotoSlots = sharedPhotoQuota.remainingSlots;

  useEffect(() => {
    const syncState = () => {
      const reconciled = StorageService.reconcileRoomsBidirectional();
      setRooms(reconciled.businessRooms);
      setHotelFacilities(StorageService.getHotelFacilities());
      setEntitlements(StorageService.getEntitlements());
    };
    window.addEventListener('brivu_data_refreshed', syncState);
    window.addEventListener('brivu_subscription_changed', syncState);
    window.addEventListener('brivu_auth_changed', syncState);
    window.addEventListener('brivu_orders_changed', syncState);
    window.addEventListener('brivu_facilities_changed', syncState);
    window.addEventListener('storage', syncState);
    return () => {
      window.removeEventListener('brivu_data_refreshed', syncState);
      window.removeEventListener('brivu_subscription_changed', syncState);
      window.removeEventListener('brivu_auth_changed', syncState);
      window.removeEventListener('brivu_orders_changed', syncState);
      window.removeEventListener('brivu_facilities_changed', syncState);
      window.removeEventListener('storage', syncState);
    };
  }, []);

  const reloadRooms = () => {
    setRooms(StorageService.getBusinessRooms());
    onDataChanged();
  };

  const resetForm = () => {
    setEditingRoomId(null);
    setRoomNumber('');
    setRoomName('');
    setRoomType('Standard');
    setBranchId('');
    setOvernightPrice('');
    setShortStayPrice('');
    setShortStayHours('4');
    setHourlyPrice('');
    setOccupancy('2 Guests');
    setAmenitiesText('');
    setDescription('');
    setFormPhotos([]);
    setIsAvailable(true);
    setShowForm(false);
  };

  const roomFormRef = useRef<HTMLFormElement | null>(null);

  const openEditRoom = (r: BusinessRoom) => {
    setEditingRoomId(r.id);
    setRoomNumber(r.roomNumber);
    setRoomName(r.name);
    setRoomType(r.roomType || 'Standard');
    setBranchId(r.branchId || '');
    setOvernightPrice(String(r.overnightPrice || 0));
    setShortStayPrice(String(r.shortStayPrice || 0));
    setShortStayHours(String(r.shortStayDurationHours || 4));
    setHourlyPrice(r.hourlyPrice ? String(r.hourlyPrice) : '');
    setOccupancy(r.occupancy || '2 Guests');
    setAmenitiesText((r.amenities || []).join(', '));
    setDescription(r.description || '');
    setFormPhotos(Array.isArray(r.photos) ? r.photos.filter(Boolean) : []);
    setIsAvailable(r.isAvailable !== false);
    setShowForm(true);
    setTimeout(() => {
      roomFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0) return;

    const perRoomSlots = maxPhotosPerRoom - formPhotos.length;
    const totalPlanSlots = maxRoomPhotos - (otherRoomsPhotosCount + formPhotos.length);
    const availableSlots = Math.min(perRoomSlots, totalPlanSlots);
    if (availableSlots <= 0) {
      if (totalPlanSlots <= 0) {
        showToast(
          `Limit reached: Maximum ${maxRoomPhotos} shared room & service photos allowed on your plan (${sharedPhotoQuota.roomPhotosCount} room + ${sharedPhotoQuota.facilityPhotosCount} service).`
        );
      } else {
        showToast(`Maximum of ${maxPhotosPerRoom} photos per room allowed on your plan.`);
      }
      if (e.target) e.target.value = '';
      return;
    }

    setIsUploadingPhoto(true);
    try {
      const filesToProcess = files.slice(0, availableSlots);
      const uploadedUrls: string[] = [];

      for (let i = 0; i < filesToProcess.length; i++) {
        const file = filesToProcess[i];
        let finalUrl = '';
        const slotId = `room_photo_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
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
        if (finalUrl) uploadedUrls.push(finalUrl);
      }

      if (uploadedUrls.length > 0) {
        const maxAllowedForRoom = Math.min(maxPhotosPerRoom, Math.max(0, maxRoomPhotos - otherRoomsPhotosCount));
        setFormPhotos((prev) => [...prev, ...uploadedUrls].slice(0, maxAllowedForRoom));
        showToast(`${uploadedUrls.length} room photo(s) attached!`);
      }
    } catch {
      showToast('Failed to process room photo.');
    } finally {
      setIsUploadingPhoto(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemoveFormPhoto = (index: number) => {
    const targetUrl = formPhotos[index];
    if (targetUrl) {
      CloudflareService.deleteFile(targetUrl).catch(() => {});
    }
    setFormPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const syncSavedRoomOnline = async (room: BusinessRoom) => {
    const nextQrRooms = StorageService.syncBusinessRoomToQrRooms(room);
    const businessProfile = StorageService.getProfile();
    const matchedQr = nextQrRooms.find(
      (q) =>
        q.id === room.linkedQrRoomId ||
        q.id === room.qrRoomId ||
        q.id === room.id ||
        q.name.trim().toLowerCase() === room.name.trim().toLowerCase()
    );
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.saveRoomToD1(room).catch(() => {});
      if (matchedQr) {
        QRHostingService.syncRoomPage(matchedQr, businessProfile, nextQrRooms).catch(() => {});
      }
      QRHostingService.syncCustomerOrdersPage(businessProfile).catch(() => {});
    }
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRooms || !roomNumber.trim()) return;
    if (!editingRoomId && rooms.length >= maxRooms) {
      showToast(`Limit reached: Maximum ${maxRooms} rooms allowed on your plan.`);
      return;
    }

    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const existing = editingRoomId ? rooms.find((r) => r.id === editingRoomId) : undefined;
      const maxAllowedForRoom = Math.min(maxPhotosPerRoom, Math.max(0, maxRoomPhotos - otherRoomsPhotosCount));
      const room: BusinessRoom = {
        id: editingRoomId || `broom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        roomNumber: roomNumber.trim(),
        name: roomName.trim() || `Room ${roomNumber.trim()}`,
        roomType: roomType.trim() || 'Standard',
        branchId: branchId || undefined,
        overnightPrice: Math.max(0, parseFloat(overnightPrice) || 0),
        shortStayPrice: Math.max(0, parseFloat(shortStayPrice) || 0),
        shortStayDurationHours: Math.max(1, parseInt(shortStayHours, 10) || 4),
        hourlyPrice: parseFloat(hourlyPrice) > 0 ? parseFloat(hourlyPrice) : undefined,
        occupancy: occupancy.trim() || '2 Guests',
        amenities: amenitiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        photos: formPhotos.slice(0, maxAllowedForRoom),
        description: description.trim() || undefined,
        isAvailable,
        qrRoomId: existing?.qrRoomId || existing?.linkedQrRoomId,
        linkedQrRoomId: existing?.linkedQrRoomId || existing?.qrRoomId,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      StorageService.saveBusinessRoom(room);
      await syncSavedRoomOnline(room);
      reloadRooms();
      resetForm();
      showToast(editingRoomId ? `Updated ${room.name} & synced to QR!` : `Added ${room.name} & synced to QR!`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleRoomAvailability = async (room: BusinessRoom, nextAvailable: boolean) => {
    if (!canManageRooms && !canUpdateStatus) return;
    setTogglingRoomId(room.id);
    try {
      const updatedRoom: BusinessRoom = {
        ...room,
        isAvailable: nextAvailable,
        updatedAt: new Date().toISOString(),
      };
      StorageService.saveBusinessRoom(updatedRoom);
      await syncSavedRoomOnline(updatedRoom);
      reloadRooms();
      showToast(
        nextAvailable
          ? `${room.name} is now Available for bookings!`
          : `${room.name} marked Unavailable / Booked.`
      );
    } finally {
      setTogglingRoomId(null);
    }
  };

  const canDeleteRooms = canManageRooms && StorageService.canAdminDelete();

  const confirmDeleteRoom = async () => {
    const room = pendingDeleteRoom;
    if (!room || !canDeleteRooms || isDeletingRoom) return;
    setIsDeletingRoom(true);
    try {
      if (Array.isArray(room.photos)) {
        for (const ph of room.photos) {
          if (ph) CloudflareService.deleteFile(ph).catch(() => {});
        }
      }
      const { remainingQrRooms, remainingBusinessRooms, deletedIds } =
        StorageService.removeSyncedQrAndBusinessRoom(room.id);
      setRooms(remainingBusinessRooms);
      onDataChanged();
      setPendingDeleteRoom(null);

      const businessProfile = StorageService.getProfile();
      if (StorageService.getAuthSession()?.sessionToken) {
        await CloudflareService.deleteRoomInD1(room.id, deletedIds).catch(() => {});
        await QRHostingService.removeRoomPage(
          room.linkedQrRoomId || room.qrRoomId || room.id,
          businessProfile,
          remainingQrRooms
        ).catch(() => {});
        QRHostingService.syncCustomerOrdersPage(businessProfile).catch(() => {});
      }
      showToast(`Deleted ${room.name}`);
    } finally {
      setIsDeletingRoom(false);
    }
  };

  const confirmCancelReservationAndFreeRoom = async () => {
    if (!pendingCancelReservation || isCancellingReservation) return;
    const { room, order } = pendingCancelReservation;
    setIsCancellingReservation(true);
    try {
      const res = await OrderService.transitionOrderStatus(order.id, 'Cancelled', actor, {
        reason: `Released ${room.name} to Available`,
      });
      if (!res.success) {
        showToast(res.error || 'Could not cancel reservation.');
        return;
      }
      if (room.isAvailable === false) {
        const updatedRoom: BusinessRoom = {
          ...room,
          isAvailable: true,
          updatedAt: new Date().toISOString(),
        };
        StorageService.saveBusinessRoom(updatedRoom);
        await syncSavedRoomOnline(updatedRoom);
      }
      setPendingCancelReservation(null);
      reloadRooms();
      showToast(`${room.name} booking cancelled and turned Available!`);
    } finally {
      setIsCancellingReservation(false);
    }
  };

  const roomLiveStates = useMemo(() => {
    const activeRoomOrders = orders.filter(
      (o) =>
        (o.orderKind === 'room' || o.orderType === 'room_booking') &&
        !['Completed', 'Cancelled', 'Checked Out', 'No Show'].includes(o.status) &&
        o.roomStatus !== 'Checked Out' &&
        o.roomStatus !== 'Cancelled'
    );

    const map = new Map<
      string,
      {
        status: 'Available' | 'Occupied' | 'Reserved' | 'Unavailable';
        checkedInOrder?: BusinessOrder;
        upcomingReservations: BusinessOrder[];
      }
    >();

    for (const rm of rooms) {
      const numNorm = rm.roomNumber.trim().toLowerCase();
      const matching = activeRoomOrders.filter(
        (o) =>
          o.roomBooking?.roomId === rm.id ||
          String(o.roomBooking?.roomNumber || o.roomNumber || '')
            .replace(/^room\s+/i, '')
            .trim()
            .toLowerCase() === numNorm
      );

      // Strictly only currently Checked In marks the room Occupied now!
      const checkedInOrder = matching.find(
        (o) => o.status === 'Checked In' || o.roomStatus === 'Checked In'
      );
      const upcomingReservations = matching
        .filter((o) => o.status === 'Reserved' || o.roomStatus === 'Reserved')
        .sort((a, b) =>
          (a.roomBooking?.checkInAt || a.createdAt).localeCompare(b.roomBooking?.checkInAt || b.createdAt)
        );

      const liveStatus: 'Available' | 'Occupied' | 'Reserved' | 'Unavailable' = checkedInOrder
        ? 'Occupied'
        : rm.isAvailable === false
        ? 'Unavailable'
        : upcomingReservations.length > 0
        ? 'Reserved'
        : 'Available';

      map.set(rm.id, {
        status: liveStatus,
        checkedInOrder,
        upcomingReservations,
      });
    }

    return map;
  }, [rooms, orders]);

  const toLocalDateTimeInputValue = (iso?: string): string => {
    const baseDate = iso ? new Date(iso) : new Date(Date.now() + 86400000);
    const d = Number.isNaN(baseDate.getTime()) ? new Date(Date.now() + 86400000) : baseDate;
    if (!iso) {
      d.setHours(11, 0, 0, 0);
    }
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  };

  const openRoomCheckInModal = (order: BusinessOrder) => {
    setPendingCheckInOrder(order);
    setCheckInExpectedOutInput(toLocalDateTimeInputValue(order.roomBooking?.expectedCheckoutAt));
  };

  const confirmRoomCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingCheckInOrder || isSubmittingCheckIn) return;
    let expectedCheckoutAt: string | undefined = undefined;
    if (checkInExpectedOutInput.trim()) {
      const parsed = new Date(checkInExpectedOutInput.trim());
      if (Number.isNaN(parsed.getTime())) {
        showToast('Please select a valid checkout date and time.');
        return;
      }
      expectedCheckoutAt = parsed.toISOString();
    }
    setIsSubmittingCheckIn(true);
    try {
      const res = await OrderService.transitionOrderStatus(pendingCheckInOrder.id, 'Checked In', actor, {
        expectedCheckoutAt,
      });
      if (!res.success) {
        showToast(res.error || 'Failed to check in guest.');
        return;
      }
      showToast(
        `Room ${pendingCheckInOrder.roomBooking?.roomNumber || pendingCheckInOrder.roomNumber} -> Checked In`
      );
      setPendingCheckInOrder(null);
      onDataChanged();
    } finally {
      setIsSubmittingCheckIn(false);
    }
  };

  const handleRoomTransition = async (order: BusinessOrder, nextStatus: 'Checked In' | 'Checked Out') => {
    if (nextStatus === 'Checked In') {
      openRoomCheckInModal(order);
      return;
    }
    const res = await OrderService.transitionOrderStatus(order.id, nextStatus, actor);
    if (!res.success) {
      showToast(res.error || `Failed to update room status to ${nextStatus}`);
      return;
    }
    showToast(`Room ${order.roomBooking?.roomNumber || order.roomNumber} -> ${nextStatus}`);
    onDataChanged();
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
            <BedDouble className="w-4 h-4 text-[#0E6A33]" />
            <span>Rooms, Stay Rates &amp; Live Occupancy</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 tabular-nums">
              {rooms.length} Rooms · {totalUsedRoomPhotos}/{maxRoomPhotos} Room &amp; Service Photos
            </span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Synced automatically with QR Code Rooms &amp; Customer Orders. Upload room photos and configure overnight, short-stay &amp; hourly rates.
          </p>
        </div>
        {canManageRooms && (
          <button
            type="button"
            disabled={rooms.length >= maxRooms}
            onClick={() => {
              if (rooms.length >= maxRooms) {
                showToast(`Limit reached: Maximum ${maxRooms} rooms allowed on your plan.`);
                return;
              }
              resetForm();
              setShowForm(true);
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{rooms.length >= maxRooms ? `Max ${maxRooms} Reached` : 'Add Room'}</span>
          </button>
        )}
      </div>

      {showForm && canManageRooms && (
        <form
          ref={roomFormRef}
          onSubmit={handleSaveRoom}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-300 dark:border-emerald-800 p-4 space-y-3"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
              {editingRoomId ? 'Edit Room & Photos' : 'Register New Room'}
            </span>
            <button type="button" onClick={resetForm} className="text-slate-400 hover:text-slate-600 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Room Photos Upload — Prominent at Top for Immediate Mobile & Desktop Visibility */}
          <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    Room Photos ({formPhotos.length}/{maxPhotosPerRoom} · {remainingTotalPhotoSlots} plan slots left)
                  </span>
                </span>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Visible immediately in Orders, QR Code Rooms &amp; live Customer Orders page.
                </p>
              </div>
              <label
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition shrink-0 ${
                  isUploadingPhoto || remainingTotalPhotoSlots <= 0 || formPhotos.length >= maxPhotosPerRoom
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs'
                }`}
              >
                {isUploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{isUploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={isUploadingPhoto || remainingTotalPhotoSlots <= 0 || formPhotos.length >= maxPhotosPerRoom}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>

            {formPhotos.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-0.5">
                {formPhotos.map((url, idx) => (
                  <div key={`${url}_${idx}`} className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 group bg-white dark:bg-slate-900">
                    <img
                      src={url}
                      alt={`Room photo ${idx + 1}`}
                      className="w-full h-full object-contain"
                      referrerPolicy="no-referrer"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveFormPhoto(idx)}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm cursor-pointer"
                      aria-label="Remove photo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Room Number *
              </label>
              <input
                type="text"
                required
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                placeholder="101"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Room Label / Name
              </label>
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Room 101 · Executive"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Room Type
              </label>
              <input
                type="text"
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                placeholder="Standard / Deluxe / Suite"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Overnight Price ({currency}) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={overnightPrice}
                onChange={(e) => setOvernightPrice(e.target.value)}
                placeholder="80000"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Short Stay Price ({currency}) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={shortStayPrice}
                onChange={(e) => setShortStayPrice(e.target.value)}
                placeholder="40000"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Short Stay Hours
              </label>
              <input
                type="number"
                min="1"
                value={shortStayHours}
                onChange={(e) => setShortStayHours(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Hourly Price (Optional)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={hourlyPrice}
                onChange={(e) => setHourlyPrice(e.target.value)}
                placeholder="15000"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Occupancy / Capacity
              </label>
              <input
                type="text"
                value={occupancy}
                onChange={(e) => setOccupancy(e.target.value)}
                placeholder="2 Guests"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Branch
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
              >
                <option value="">All / Main Branch</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Amenities (comma separated)
              </label>
              <input
                type="text"
                value={amenitiesText}
                onChange={(e) => setAmenitiesText(e.target.value)}
                placeholder="Wi-Fi, AC, Hot Shower, TV, Breakfast Included"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Room Description (Optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Highlight bed style, view, balcony, or breakfast notes shown to guests..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs resize-none"
              />
            </div>

            <div className="sm:col-span-3 flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="text-[11px] font-bold text-slate-800 dark:text-white">
                  Booking Availability
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {isAvailable
                    ? 'Room is open for bookings on live Customer Orders & QR Rooms.'
                    : 'Room is marked Unavailable / Booked and hidden from open booking slots.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAvailable((prev) => !prev)}
                className={`min-h-[34px] px-3 rounded-xl text-[11px] font-extrabold transition cursor-pointer shrink-0 ${
                  isAvailable
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                }`}
              >
                {isAvailable ? 'Available' : 'Unavailable / Booked'}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[36px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploadingPhoto}
              className="min-h-[36px] px-4 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              <span>{isSaving ? 'Saving...' : 'Save Room'}</span>
            </button>
          </div>
        </form>
      )}

      {rooms.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <BedDouble className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-extrabold text-slate-800 dark:text-white">No Rooms Registered Yet</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Register hotel or lodge rooms with photos, overnight, and short-stay pricing to manage bookings, check-ins, and live Customer Orders.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {rooms.map((rm) => {
            const live = roomLiveStates.get(rm.id) || { status: rm.isAvailable === false ? 'Unavailable' : 'Available', upcomingReservations: [] };
            const statusColor =
              live.status === 'Occupied'
                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                : live.status === 'Unavailable'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                : live.status === 'Reserved'
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
            const statusLabel = live.status === 'Unavailable' ? 'Booked / Unavailable' : live.status;
            const roomPhotos = Array.isArray(rm.photos) ? rm.photos.filter(Boolean) : [];
            const isToggling = togglingRoomId === rm.id;

            return (
              <div
                key={rm.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
              >
                {roomPhotos.length > 0 ? (
                  <div className="relative h-36 bg-slate-100 dark:bg-slate-800">
                    <img
                      src={roomPhotos[0]}
                      alt={rm.name}
                      className="w-full h-full object-contain"
                      referrerPolicy="no-referrer"
                    />
                    {roomPhotos.length > 1 && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-slate-950/75 text-white text-[10px] font-bold">
                        {roomPhotos.length} photos
                      </span>
                    )}
                  </div>
                ) : (
                  canManageRooms && (
                    <button
                      type="button"
                      onClick={() => openEditRoom(rm)}
                      className="h-20 bg-slate-50 dark:bg-slate-800/50 border-b border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2 text-[11px] font-bold text-slate-500 hover:text-emerald-700 hover:bg-emerald-50/40 transition cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4 text-emerald-600" />
                      <span>Add Room Photo</span>
                    </button>
                  )
                )}

                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-slate-900 dark:text-white">
                            {rm.name}
                          </span>
                          <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Room #{rm.roomNumber} · {rm.roomType} · {rm.occupancy || '2 Guests'}
                        </div>
                      </div>
                      {canManageRooms && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditRoom(rm)}
                            aria-label={`Edit ${rm.name}`}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {canDeleteRooms && (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteRoom(rm)}
                              aria-label={`Delete ${rm.name}`}
                              className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div
                      className={`grid gap-2 text-[11px] ${
                        (rm.hourlyPrice || 0) > 0 ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <div className="text-slate-400 font-semibold">Overnight</div>
                        <div className="font-black text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(rm.overnightPrice, currency)}
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <div className="text-slate-400 font-semibold">
                          Short Stay ({rm.shortStayDurationHours || 4}h)
                        </div>
                        <div className="font-black text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(rm.shortStayPrice, currency)}
                        </div>
                      </div>
                      {(rm.hourlyPrice || 0) > 0 && (
                        <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                          <div className="text-slate-400 font-semibold">Hourly</div>
                          <div className="font-black text-slate-900 dark:text-white tabular-nums">
                            {formatCurrency(rm.hourlyPrice || 0, currency)}
                          </div>
                        </div>
                      )}
                    </div>

                    {live.checkedInOrder && (
                      <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900 text-[11px] space-y-1">
                        <div className="font-extrabold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>
                            In-House: {live.checkedInOrder.customerName || 'Guest'} (#{live.checkedInOrder.orderNumber})
                          </span>
                        </div>
                        {live.checkedInOrder.roomBooking && (
                          <div className="text-rose-700 dark:text-rose-300">
                            Exp Out:{' '}
                            {new Date(live.checkedInOrder.roomBooking.expectedCheckoutAt).toLocaleString([], {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {live.upcomingReservations.length > 0 && (
                      <div className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 text-[11px]">
                        <div className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>
                            {live.upcomingReservations.length} Upcoming Reservation
                            {live.upcomingReservations.length > 1 ? 's' : ''} · Next:{' '}
                            {new Date(
                              live.upcomingReservations[0].roomBooking?.checkInAt ||
                                live.upcomingReservations[0].createdAt
                            ).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {canCreateOrders && rm.isAvailable !== false && (
                      <button
                        type="button"
                        onClick={() => onBookRoom(rm)}
                        className="min-h-[34px] px-3 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        Book Room
                      </button>
                    )}

                    {(canManageRooms || canUpdateStatus) && rm.isAvailable === false && (
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => handleToggleRoomAvailability(rm, true)}
                        className="min-h-[34px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isToggling ? 'Updating...' : 'Turn Available'}</span>
                      </button>
                    )}

                    {canManageRooms && rm.isAvailable !== false && !live.checkedInOrder && (
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => handleToggleRoomAvailability(rm, false)}
                        className="min-h-[34px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        <Power className="w-3 h-3" />
                        <span>{isToggling ? 'Saving...' : 'Mark Booked / Unavailable'}</span>
                      </button>
                    )}

                    {canUpdateStatus && live.upcomingReservations[0] && !live.checkedInOrder && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRoomTransition(live.upcomingReservations[0], 'Checked In')}
                          className="min-h-[34px] px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>Check In</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingCancelReservation({
                              room: rm,
                              order: live.upcomingReservations[0],
                            })
                          }
                          className="min-h-[34px] px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Make Available</span>
                        </button>
                      </>
                    )}

                    {canUpdateStatus && live.checkedInOrder && (
                      <button
                        type="button"
                        onClick={() => handleRoomTransition(live.checkedInOrder!, 'Checked Out')}
                        className="min-h-[34px] px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Check Out</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DELETE ROOM CONFIRMATION MODAL */}
      {pendingDeleteRoom &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
            onClick={() => !isDeletingRoom && setPendingDeleteRoom(null)}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 text-slate-900 dark:text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-black">Delete Room?</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Are you sure you want to delete <span className="font-bold text-slate-800 dark:text-white">{pendingDeleteRoom.name}</span> (Room #{pendingDeleteRoom.roomNumber})? This will remove it from Hotel Orders, QR Code Rooms, and your live Customer Orders page.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isDeletingRoom}
                  onClick={() => setPendingDeleteRoom(null)}
                  className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeletingRoom}
                  onClick={confirmDeleteRoom}
                  className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isDeletingRoom ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>{isDeletingRoom ? 'Deleting...' : 'Yes, Delete'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* CANCEL RESERVATION & MAKE AVAILABLE MODAL */}
      {pendingCancelReservation &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
            onClick={() => !isCancellingReservation && setPendingCancelReservation(null)}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 text-slate-900 dark:text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-black">Make {pendingCancelReservation.room.name} Available?</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Cancel reservation #{pendingCancelReservation.order.orderNumber} ({pendingCancelReservation.order.customerName || 'Guest'}) and mark this room Available again?
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isCancellingReservation}
                  onClick={() => setPendingCancelReservation(null)}
                  className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Keep Reservation
                </button>
                <button
                  type="button"
                  disabled={isCancellingReservation}
                  onClick={confirmCancelReservationAndFreeRoom}
                  className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isCancellingReservation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{isCancellingReservation ? 'Updating...' : 'Yes, Make Available'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* CHECK IN & SCHEDULED CHECKOUT TIME MODAL */}
      {pendingCheckInOrder &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
            onClick={() => !isSubmittingCheckIn && setPendingCheckInOrder(null)}
          >
            <form
              onSubmit={confirmRoomCheckIn}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 text-slate-900 dark:text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-sky-100 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <LogIn className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-black">
                      Check In Room {pendingCheckInOrder.roomBooking?.roomNumber || pendingCheckInOrder.roomNumber}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {pendingCheckInOrder.customerName || 'Guest'} · #{pendingCheckInOrder.orderNumber}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isSubmittingCheckIn}
                  onClick={() => setPendingCheckInOrder(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Scheduled Checkout Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={checkInExpectedOutInput}
                  onChange={(e) => setCheckInExpectedOutInput(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                  The room and guest stay will automatically check out when this scheduled checkout time is reached.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSubmittingCheckIn}
                  onClick={() => setPendingCheckInOrder(null)}
                  className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCheckIn}
                  className="min-h-[38px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingCheckIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                  <span>{isSubmittingCheckIn ? 'Checking In...' : 'Confirm Check-In'}</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};


