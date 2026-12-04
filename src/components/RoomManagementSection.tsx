import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  CalendarClock,
  Check,
  Edit3,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { BusinessBranch, BusinessOrder, BusinessRoom } from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { OrderActor, OrderService } from '../services/orderService';
import { formatCurrency } from '../utils/currencies';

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
  const [rooms, setRooms] = useState<BusinessRoom[]>(() => StorageService.getBusinessRooms());
  const [branches] = useState<BusinessBranch[]>(() => StorageService.getBranches());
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
  const [isAvailable, setIsAvailable] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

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
    setIsAvailable(true);
    setShowForm(false);
  };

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
    setIsAvailable(r.isAvailable !== false);
    setShowForm(true);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRooms || !roomNumber.trim()) return;
    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const existing = editingRoomId ? rooms.find((r) => r.id === editingRoomId) : undefined;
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
        photos: existing?.photos || [],
        description: description.trim() || undefined,
        isAvailable,
        linkedQrRoomId: existing?.linkedQrRoomId,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      StorageService.saveBusinessRoom(room);
      if (StorageService.getAuthSession()?.sessionToken) {
        await CloudflareService.saveRoomToD1(room);
      }
      reloadRooms();
      resetForm();
      showToast(editingRoomId ? `Updated ${room.name}` : `Added ${room.name}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteRoom = async (room: BusinessRoom) => {
    if (!canManageRooms) return;
    StorageService.deleteBusinessRoom(room.id);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.deleteRoomInD1(room.id);
    }
    reloadRooms();
    showToast(`Removed ${room.name}`);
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
        status: 'Available' | 'Occupied' | 'Reserved';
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

      const liveStatus: 'Available' | 'Occupied' | 'Reserved' = checkedInOrder
        ? 'Occupied'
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

  const handleRoomTransition = async (order: BusinessOrder, nextStatus: 'Checked In' | 'Checked Out') => {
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
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <BedDouble className="w-4 h-4 text-[#0E6A33]" />
            <span>Rooms, Stay Rates & Live Occupancy</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Configure overnight, short-stay & hourly rates. Future reservations preserve current room availability.
          </p>
        </div>
        {canManageRooms && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Room</span>
          </button>
        )}
      </div>

      {showForm && canManageRooms && (
        <form
          onSubmit={handleSaveRoom}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-300 dark:border-emerald-800 p-4 space-y-3"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
              {editingRoomId ? 'Edit Room' : 'Register New Room'}
            </span>
            <button type="button" onClick={resetForm} className="text-slate-400 hover:text-slate-600 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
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
              disabled={isSaving}
              className="min-h-[36px] px-4 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Save Room</span>
            </button>
          </div>
        </form>
      )}

      {rooms.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <BedDouble className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-extrabold text-slate-800 dark:text-white">No Rooms Registered Yet</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Register hotel or lodge rooms with overnight and short-stay pricing to manage bookings, check-ins, and availability.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {rooms.map((rm) => {
            const live = roomLiveStates.get(rm.id) || { status: 'Available', upcomingReservations: [] };
            const statusColor =
              live.status === 'Occupied'
                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200'
                : live.status === 'Reserved'
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200';

            return (
              <div
                key={rm.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        {rm.name}
                      </span>
                      <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${statusColor}`}>
                        {live.status}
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
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRoom(rm)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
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

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {canCreateOrders && (
                    <button
                      type="button"
                      onClick={() => onBookRoom(rm)}
                      className="min-h-[34px] px-3 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      Book Room
                    </button>
                  )}
                  {canUpdateStatus && live.upcomingReservations[0] && !live.checkedInOrder && (
                    <button
                      type="button"
                      onClick={() => handleRoomTransition(live.upcomingReservations[0], 'Checked In')}
                      className="min-h-[34px] px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Check In</span>
                    </button>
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
            );
          })}
        </div>
      )}
    </div>
  );
};
