import {
  BedPreferenceType,
  BusinessProfile,
  GuestPermissionKey,
  HospitalityVenueType,
  StaffGuestPermissions,
} from '../types';

export const DEFAULT_STAFF_GUEST_PERMISSIONS: StaffGuestPermissions = {
  registerGuests: true,
  checkInGuests: true,
  checkOutGuests: true,
  assignRooms: true,
  manageRequests: true,
  manageAmenities: true,
  viewGuestRecords: true,
};

export const GUEST_PERMISSION_OPTIONS: {
  key: GuestPermissionKey;
  label: string;
  description: string;
  hotelOnly?: boolean;
}[] = [
  {
    key: 'viewGuestRecords',
    label: 'View Guest Records',
    description: 'Open guest profiles, visit history, and active stays',
  },
  {
    key: 'registerGuests',
    label: 'Register Guests',
    description: 'Create new guest profiles, group bookings, and reservations',
  },
  {
    key: 'checkInGuests',
    label: 'Check In Guests',
    description: 'Record arrivals and check guests into stays or tables',
  },
  {
    key: 'checkOutGuests',
    label: 'Check Out Guests',
    description: 'Close active visits, record departure time, and settle charges',
  },
  {
    key: 'assignRooms',
    label: 'Assign Rooms',
    description: 'Select rooms, set bed preferences, and check room availability',
    hotelOnly: true,
  },
  {
    key: 'manageRequests',
    label: 'Manage Guest Requests',
    description: 'Create, assign, and complete special requests or instructions',
  },
  {
    key: 'manageAmenities',
    label: 'Manage Guest Amenities',
    description: 'Log room amenities, extra supplies, and optional charges',
  },
];

export const HOSPITALITY_VENUES: {
  id: HospitalityVenueType;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'hotel',
    label: 'Hotel / Lodge / Guesthouse',
    shortLabel: 'Hotel',
    description: 'Rooms, bed preferences, stay duration, amenities, check-ins & check-outs',
  },
  {
    id: 'restaurant',
    label: 'Restaurant / Dining',
    shortLabel: 'Restaurant',
    description: 'Table preferences, party size, reservations, dietary & special instructions',
  },
  {
    id: 'bar',
    label: 'Bar / Lounge / Pub',
    shortLabel: 'Bar',
    description: 'VIP seating, group bookings, event tables, reservations & guest service',
  },
];

export const BED_PREFERENCE_OPTIONS: BedPreferenceType[] = [
  'Single bed',
  'Double bed',
  'Twin beds',
  'Queen bed',
  'King bed',
  'Extra bed',
  'Baby cot',
];

export const HOTEL_VISIT_TYPES: string[] = [
  'Overnight Stay',
  'Reservation',
  'Walk-In',
  'Day Use',
  'Corporate / Conference',
  'Group Booking',
];

export const RESTAURANT_BAR_VISIT_TYPES: string[] = [
  'Walk-In',
  'Table Reservation',
  'Dine-In',
  'Group Booking',
  'VIP Table / Lounge',
  'Celebration / Event',
];

export const HOTEL_REQUEST_PRESETS: { title: string; category: string }[] = [
  { title: 'Quiet room', category: 'Room Preference' },
  { title: 'Room with a balcony', category: 'Room Preference' },
  { title: 'Non-smoking room', category: 'Room Preference' },
  { title: 'Late checkout', category: 'Timing' },
  { title: 'Early check-in', category: 'Timing' },
  { title: 'Birthday decoration', category: 'Celebration' },
  { title: 'Special meal', category: 'Dining' },
  { title: 'Vegetarian food', category: 'Dietary' },
  { title: 'Food allergies', category: 'Dietary' },
  { title: 'Accessibility requirements', category: 'Accessibility' },
  { title: 'Airport transportation', category: 'Transport' },
];

export const RESTAURANT_BAR_REQUEST_PRESETS: { title: string; category: string }[] = [
  { title: 'Window / quiet table preference', category: 'Table Preference' },
  { title: 'VIP booth / lounge seating', category: 'Table Preference' },
  { title: 'Group seating arrangement', category: 'Group Seating' },
  { title: 'Birthday arrangements', category: 'Celebration' },
  { title: 'Special food / drink instructions', category: 'Special Food' },
  { title: 'Vegetarian / vegan meal option', category: 'Dietary' },
  { title: 'Food allergies alert', category: 'Dietary' },
  { title: 'Dedicated server / bottle service', category: 'Customer Service' },
];

export function resolveHospitalityVenueType(profile?: BusinessProfile | null): HospitalityVenueType {
  if (
    profile?.hospitalityVenueType === 'hotel' ||
    profile?.hospitalityVenueType === 'restaurant' ||
    profile?.hospitalityVenueType === 'bar'
  ) {
    return profile.hospitalityVenueType;
  }
  const text = `${profile?.name || ''} ${profile?.description || ''}`.toLowerCase();
  if (/\b(bar|pub|lounge|club|tavern|nightclub)\b/.test(text) && !/\b(hotel|lodge|resort|inn)\b/.test(text)) {
    return 'bar';
  }
  if (/\b(restaurant|cafe|bistro|eatery|diner|kitchen|bakery|grill)\b/.test(text) && !/\b(hotel|lodge|resort|inn)\b/.test(text)) {
    return 'restaurant';
  }
  return 'hotel';
}

export function generateReservationNumber(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `RES-${y}${m}${d}-${rand}`;
}

export function calculateStayDurationLabel(
  startIso?: string,
  endIso?: string,
  arrivalDate?: string,
  departureDate?: string,
  isHotel = true
): string {
  const startMs = startIso ? new Date(startIso).getTime() : arrivalDate ? new Date(`${arrivalDate}T12:00:00`).getTime() : 0;
  const endMs = endIso ? new Date(endIso).getTime() : departureDate ? new Date(`${departureDate}T12:00:00`).getTime() : Date.now();
  if (!startMs || isNaN(startMs) || isNaN(endMs) || endMs <= startMs) {
    return isHotel ? '1 night' : 'Current visit';
  }
  const diffHours = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60)));
  if (isHotel) {
    const nights = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)));
    if (diffHours < 24) {
      return `${diffHours} hr${diffHours === 1 ? '' : 's'} (Day stay)`;
    }
    return `${nights} night${nights === 1 ? '' : 's'}`;
  }
  if (diffHours < 24) {
    return `${diffHours} hr${diffHours === 1 ? '' : 's'}`;
  }
  const days = Math.floor(diffHours / 24);
  return `${days} day${days === 1 ? '' : 's'}`;
}
