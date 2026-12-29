import React from 'react';
import {
  BedDouble,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Edit3,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  PhoneCall,
  Plus,
  Sparkles,
  User,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  Customer,
  GuestAmenityRequest,
  GuestRoomAssignment,
  GuestSpecialRequest,
  GuestVisit,
  HospitalityVenueType,
} from '../types';
import { calculateStayDurationLabel } from '../utils/guestHelpers';

interface GuestProfileModalProps {
  guest: Customer;
  venueType: HospitalityVenueType;
  currency: string;
  visits: GuestVisit[];
  roomAssignments: GuestRoomAssignment[];
  amenities: GuestAmenityRequest[];
  requests: GuestSpecialRequest[];
  canCheckIn: boolean;
  canCheckOut: boolean;
  canRegister: boolean;
  canManageRequests: boolean;
  canManageAmenities: boolean;
  onClose: () => void;
  onEditGuest: (guest: Customer) => void;
  onStartCheckIn: (guest: Customer, existingVisit?: GuestVisit) => void;
  onStartCheckOut: (visit: GuestVisit) => void;
  onAddRequest: (guest: Customer, visit?: GuestVisit) => void;
  onAddAmenity: (guest: Customer, visit?: GuestVisit) => void;
  onUpdateRequestStatus: (req: GuestSpecialRequest, nextStatus: GuestSpecialRequest['status']) => void;
  onUpdateAmenityStatus: (item: GuestAmenityRequest, nextStatus: GuestAmenityRequest['status']) => void;
}

const VISIT_STATUS_STYLES: Record<GuestVisit['status'], string> = {
  Expected: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  'Checked In': 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  'Checked Out': 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  Cancelled: 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800/50',
  'No Show': 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700',
};

const PRIORITY_STYLES: Record<GuestSpecialRequest['priority'], string> = {
  Urgent: 'text-rose-600 dark:text-rose-400 font-extrabold',
  High: 'text-amber-600 dark:text-amber-400 font-bold',
  Normal: 'text-slate-500 dark:text-slate-400 font-semibold',
};

export const GuestProfileModal: React.FC<GuestProfileModalProps> = ({
  guest,
  venueType,
  currency,
  visits,
  roomAssignments,
  amenities,
  requests,
  canCheckIn,
  canCheckOut,
  canRegister,
  canManageRequests,
  canManageAmenities,
  onClose,
  onEditGuest,
  onStartCheckIn,
  onStartCheckOut,
  onAddRequest,
  onAddAmenity,
  onUpdateRequestStatus,
  onUpdateAmenityStatus,
}) => {
  const isHotel = venueType === 'hotel';
  const sortedVisits = [...visits].sort(
    (a, b) =>
      new Date(b.actualCheckInAt || b.createdAt || b.arrivalDate).getTime() -
      new Date(a.actualCheckInAt || a.createdAt || a.arrivalDate).getTime()
  );
  const activeCheckedInVisit = sortedVisits.find((v) => v.status === 'Checked In');
  const latestExpectedVisit = sortedVisits.find((v) => v.status === 'Expected');
  const primaryActionVisit = activeCheckedInVisit || latestExpectedVisit || sortedVisits[0];

  const totalOutstanding = sortedVisits.reduce(
    (sum, v) => sum + (Number(v.outstandingCharges) || 0),
    0
  );
  const totalPricedAmenities = amenities.reduce((sum, a) => {
    if (a.status === 'Declined') return sum;
    return sum + (Number(a.totalCharge) || 0);
  }, 0);

  const initials =
    guest.name
      .split(' ')
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'G';

  const cleanPhone = (guest.contact || '').replace(/[^\d+]/g, '');

  const formatDateTime = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4 overflow-hidden animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 w-full max-w-3xl h-full sm:h-auto sm:max-h-[90vh] sm:rounded-3xl shadow-2xl border-0 sm:border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden animate-scaleUp">
        {/* Top Profile Header */}
        <div className="bg-slate-900 dark:bg-slate-950 text-white p-4 sm:p-5 shrink-0 border-b border-slate-800">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              {guest.profilePic ? (
                <img
                  src={guest.profilePic}
                  alt={guest.name}
                  className="w-14 h-14 rounded-2xl object-contain ring-2 ring-emerald-400/40 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-[#0E6A33] text-white flex items-center justify-center font-black text-lg shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-black text-white truncate">
                    {guest.name}
                  </h3>
                  {sortedVisits.length > 1 && (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold">
                      Returning Guest · {sortedVisits.length} Visits
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300 mt-1">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Phone className="w-3.5 h-3.5 text-sky-400" />
                    {guest.contact}
                  </span>
                  {guest.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                      {guest.location}
                    </span>
                  )}
                  {guest.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      {guest.email}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Close guest profile"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Contact & Action Bar */}
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <a
              href={`tel:${cleanPhone}`}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <PhoneCall className="w-3.5 h-3.5 text-emerald-400" />
              <span>Call</span>
            </a>
            <a
              href={`https://wa.me/${cleanPhone.replace('+', '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
              <span>WhatsApp</span>
            </a>

            {canRegister && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditGuest(guest);
                }}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                <span>Edit Contact Info</span>
              </button>
            )}

            {activeCheckedInVisit ? (
              canCheckOut && (
                <button
                  type="button"
                  onClick={() => onStartCheckOut(activeCheckedInVisit)}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 transition ml-auto"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Check Out</span>
                </button>
              )
            ) : (
              canCheckIn && (
                <button
                  type="button"
                  onClick={() => onStartCheckIn(guest, latestExpectedVisit)}
                  className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-black inline-flex items-center gap-1.5 transition ml-auto"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{latestExpectedVisit ? 'Check In Expected Visit' : 'Check In / New Visit'}</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/60 dark:bg-slate-950/40">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Total Visits
              </div>
              <div className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {sortedVisits.length}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Special Requests
              </div>
              <div className="text-base font-black text-sky-600 dark:text-sky-400 tabular-nums mt-0.5">
                {requests.length}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Amenities Logged
              </div>
              <div className="text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {amenities.length}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Extra / Balance
              </div>
              <div className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {currency} {(totalOutstanding + totalPricedAmenities).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Staff Notes & Remarks */}
          {guest.notes && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Guest Profile Notes & Preferences
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {guest.notes}
              </p>
            </div>
          )}

          {/* Action Buttons for Active / Latest Visit */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Visit & Service History
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {canManageRequests && (
                <button
                  type="button"
                  onClick={() => onAddRequest(guest, primaryActionVisit)}
                  className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 text-sky-700 dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1 border border-sky-200 dark:border-sky-800/50 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Request</span>
                </button>
              )}
              {canManageAmenities && (
                <button
                  type="button"
                  onClick={() => onAddAmenity(guest, primaryActionVisit)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1 border border-emerald-200 dark:border-emerald-800/50 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Amenity</span>
                </button>
              )}
            </div>
          </div>

          {/* Visit Timeline */}
          {sortedVisits.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 text-center border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
              <User className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                No stays or visits logged yet for {guest.name}
              </div>
              <p className="text-[11px] text-slate-400">
                Check this guest in or record a reservation to track stays, rooms, requests, and amenities.
              </p>
              {canCheckIn && (
                <button
                  type="button"
                  onClick={() => onStartCheckIn(guest)}
                  className="mt-1 px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Start Check-In</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {sortedVisits.map((visit) => {
                const visitRooms = roomAssignments.filter((r) => r.visitId === visit.id);
                const visitRequests = requests.filter((q) => q.visitId === visit.id);
                const visitAmenities = amenities.filter((a) => a.visitId === visit.id);
                const duration = calculateStayDurationLabel(
                  visit.actualCheckInAt,
                  visit.actualCheckOutAt,
                  visit.arrivalDate,
                  visit.expectedDepartureDate,
                  isHotel
                );
                const partyTotal =
                  (Number(visit.adultsCount) || 0) +
                  (Number(visit.childrenCount) || 0) +
                  (visit.isGroupBooking ? Number(visit.accompanyingCount) || 0 : 0);

                return (
                  <div
                    key={visit.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {visit.visitType || 'Visit'}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {visit.reservationNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${VISIT_STATUS_STYLES[visit.status]}`}
                          >
                            {visit.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3 text-sky-500" />
                            {visit.adultsCount} adult{visit.adultsCount === 1 ? '' : 's'}
                            {visit.childrenCount > 0 ? `, ${visit.childrenCount} child${visit.childrenCount === 1 ? '' : 'ren'}` : ''}
                            {visit.isGroupBooking && ` · Group (+${visit.accompanyingCount} accompanying, ${partyTotal} total)`}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-emerald-500" />
                            {duration}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {visit.status === 'Expected' && canCheckIn && (
                          <button
                            type="button"
                            onClick={() => onStartCheckIn(guest, visit)}
                            className="px-2.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <LogIn className="w-3 h-3" />
                            <span>Check In</span>
                          </button>
                        )}
                        {visit.status === 'Checked In' && canCheckOut && (
                          <button
                            type="button"
                            onClick={() => onStartCheckOut(visit)}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <LogOut className="w-3 h-3" />
                            <span>Check Out</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Dates & Staff Attribution */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          Arrival: <strong>{visit.arrivalDate}</strong>
                          {visit.expectedDepartureDate ? ` → ${visit.expectedDepartureDate}` : ''}
                        </span>
                      </div>
                      {visit.actualCheckInAt && (
                        <div>
                          Checked In: <strong>{formatDateTime(visit.actualCheckInAt)}</strong>
                          {visit.checkedInByName ? ` · by ${visit.checkedInByName}` : ''}
                        </div>
                      )}
                      {visit.actualCheckOutAt && (
                        <div>
                          Checked Out: <strong>{formatDateTime(visit.actualCheckOutAt)}</strong>
                          {visit.checkedOutByName ? ` · by ${visit.checkedOutByName}` : ''}
                        </div>
                      )}
                      {!isHotel && visit.tablePreference && (
                        <div className="inline-flex items-center gap-1.5">
                          <Utensils className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          <span>
                            Table / Seating: <strong>{visit.tablePreference}</strong>
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Hotel Room Assignments (Strictly Hotel Only) */}
                    {isHotel && visitRooms.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50 space-y-1">
                        {visitRooms.map((rm) => (
                          <div
                            key={rm.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-white">
                              <BedDouble className="w-4 h-4 text-sky-600" />
                              <span>Room {rm.roomNumber || rm.assignedRoom}</span>
                              {rm.roomType && (
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                  ({rm.roomType})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              {rm.roomsBooked} room{rm.roomsBooked === 1 ? '' : 's'} · {rm.occupantsCount} guest{rm.occupantsCount === 1 ? '' : 's'}
                              {rm.bedPreference ? ` · ${rm.bedPreference} (${rm.bedPreferenceRequired})` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Visit Requests */}
                    {visitRequests.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                          <ClipboardList className="w-3 h-3" />
                          <span>Special Requests ({visitRequests.length})</span>
                        </div>
                        {visitRequests.map((req) => (
                          <div
                            key={req.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 dark:text-white">
                                {req.title}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {req.category} · <span className={PRIORITY_STYLES[req.priority]}>{req.priority}</span>
                                {req.assignedWorkerName ? ` · Assigned: ${req.assignedWorkerName}` : ''}
                              </div>
                              {req.completionNotes && (
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                                  Note: {req.completionNotes}
                                </div>
                              )}
                            </div>
                            {canManageRequests ? (
                              <select
                                value={req.status}
                                onChange={(e) =>
                                  onUpdateRequestStatus(
                                    req,
                                    e.target.value as GuestSpecialRequest['status']
                                  )
                                }
                                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                              >
                                <option value="Pending">Pending</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Completed">Completed</option>
                                <option value="Cancelled">Cancelled</option>
                              </select>
                            ) : (
                              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                {req.status}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Visit Amenities */}
                    {visitAmenities.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                          <Package className="w-3 h-3" />
                          <span>Amenities ({visitAmenities.length})</span>
                        </div>
                        {visitAmenities.map((am) => (
                          <div
                            key={am.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 dark:text-white">
                                {am.amenityName} × {am.quantity}
                                {Number(am.totalCharge) > 0 && (
                                  <span className="ml-2 text-emerald-700 dark:text-emerald-300 tabular-nums">
                                    ({currency} {Number(am.totalCharge).toLocaleString()})
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {am.assignedWorkerName ? `Assigned: ${am.assignedWorkerName}` : 'Unassigned'}
                              </div>
                            </div>
                            {canManageAmenities ? (
                              <select
                                value={am.status}
                                onChange={(e) =>
                                  onUpdateAmenityStatus(
                                    am,
                                    e.target.value as GuestAmenityRequest['status']
                                  )
                                }
                                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                              >
                                <option value="Requested">Requested</option>
                                <option value="Approved">Approved</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Completed">Completed</option>
                                <option value="Declined">Declined</option>
                              </select>
                            ) : (
                              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                {am.status}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Visit Charges / Special Notes */}
                    {(visit.specialNotes || (Number(visit.outstandingCharges) || 0) > 0) && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        {visit.specialNotes && (
                          <span className="text-slate-500 dark:text-slate-400">
                            <Sparkles className="w-3 h-3 inline mr-1 text-sky-500" />
                            {visit.specialNotes}
                          </span>
                        )}
                        {(Number(visit.outstandingCharges) || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 font-extrabold text-rose-600 dark:text-rose-400 tabular-nums ml-auto">
                            <CreditCard className="w-3.5 h-3.5" />
                            Charges: {currency} {Number(visit.outstandingCharges).toLocaleString()}
                            {visit.chargeNotes ? ` (${visit.chargeNotes})` : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Unlinked guest requests or amenities (if added at guest profile level without a visit) */}
          {(() => {
            const visitIds = new Set(sortedVisits.map((v) => v.id));
            const unlinkedReqs = requests.filter((r) => !r.visitId || !visitIds.has(r.visitId));
            const unlinkedAms = amenities.filter((a) => !a.visitId || !visitIds.has(a.visitId));
            if (unlinkedReqs.length === 0 && unlinkedAms.length === 0) return null;
            return (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-sky-500" />
                  <span>General Profile Requests & Amenities</span>
                </div>
                {unlinkedReqs.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-800 dark:text-white">{req.title}</div>
                      <div className="text-[11px] text-slate-500">{req.category} · {req.priority}</div>
                    </div>
                    <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400">{req.status}</span>
                  </div>
                ))}
                {unlinkedAms.map((am) => (
                  <div
                    key={am.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-800 dark:text-white">
                        {am.amenityName} × {am.quantity}
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">{am.status}</span>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
