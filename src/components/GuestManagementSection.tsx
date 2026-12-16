import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Cloud,
  Download,
  Edit3,
  Eye,
  Filter,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  PhoneCall,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  UserCheck,
  Users,
  Utensils,
  Wine,
  X,
} from 'lucide-react';
import {
  BusinessProfile,
  BusinessWorker,
  Customer,
  GuestAmenityCatalogItem,
  GuestAmenityRequest,
  GuestAmenityStatus,
  GuestPermissionKey,
  GuestRequestPriority,
  GuestRequestStatus,
  GuestRoomAssignment,
  GuestSpecialRequest,
  GuestVisit,
  HospitalityVenueType,
  RoomQrItem,
} from '../types';
import { StorageService } from '../services/storage';
import { OrderService } from '../services/orderService';
import { OrderSyncService } from '../services/orderSyncService';
import { CloudflareService } from '../services/cloudflareService';
import { syncHotelOrdersToGuests } from '../utils/hotelGuestSync';
import { GoogleDriveService } from '../services/googleDriveService';
import { AdMobService, ADMOB_UNITS } from '../services/admobService';
import { AdMobNativeAd } from './AdMobNativeAd';
import { compressImageFile } from '../utils/imageCompressor';
import { PhoneInputField } from './PhoneInputField';
import { YearFilterBar, matchesYearFilter } from './YearFilterButton';
import { GuestProfileModal } from './GuestProfileModal';
import {
  BED_PREFERENCE_OPTIONS,
  calculateStayDurationLabel,
  generateReservationNumber,
  HOSPITALITY_VENUES,
  HOTEL_REQUEST_PRESETS,
  HOTEL_VISIT_TYPES,
  resolveHospitalityVenueType,
  RESTAURANT_BAR_REQUEST_PRESETS,
  RESTAURANT_BAR_VISIT_TYPES,
} from '../utils/guestHelpers';

type GuestDashboardFilter =
  | 'all'
  | 'expected'
  | 'checked_in'
  | 'checked_out'
  | 'reservations'
  | 'requests';

interface GuestManagementSectionProps {
  business: BusinessProfile;
  currency: string;
  customers: Customer[];
  workers: BusinessWorker[];
  availableYears: string[];
  yearFilter: string;
  onYearFilterChange: (year: string) => void;
  isDriveConnected: boolean;
  isConnectingDrive: boolean;
  onOpenDrivePrompt: () => void;
  onBusinessUpdated: (updated: BusinessProfile) => void;
  onDataChanged: () => void;
  onExportPdf: () => void;
  onExportPhoto: () => void;
  showToast: (msg: string) => void;
  showConfirm: (title: string, message: string, onConfirm: () => void) => void;
}

const ACTIVE_OPERATOR_KEY = 'brivu_active_guest_operator_id_v1';

const STATUS_BADGE_MAP: Record<GuestVisit['status'], string> = {
  Expected: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  'Checked In': 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  'Checked Out': 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  Cancelled: 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800/50',
  'No Show': 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700',
};

const QUICK_AMENITY_PRESETS = [
  'Extra towels',
  'Extra pillows',
  'Blankets',
  'Toiletries',
  'Drinking water',
  'Room cleaning',
  'Laundry',
  'Wi-Fi assistance',
  'Air conditioning',
  'Room service',
];

const toLocalTimeStr = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

const buildCheckoutDateAndIso = (
  dateStr: string,
  timeStr: string,
  defaultDate: string
): { date?: string; iso?: string } => {
  const cleanDate = dateStr.trim();
  const cleanTime = timeStr.trim();
  if (!cleanDate && !cleanTime) return { date: undefined, iso: undefined };
  const effectiveDate = cleanDate || defaultDate;
  if (!cleanTime) return { date: effectiveDate, iso: undefined };
  const parsed = new Date(`${effectiveDate}T${cleanTime}`);
  if (Number.isNaN(parsed.getTime())) return { date: effectiveDate, iso: undefined };
  return { date: effectiveDate, iso: parsed.toISOString() };
};

export const GuestManagementSection: React.FC<GuestManagementSectionProps> = ({
  business,
  currency,
  customers,
  workers,
  availableYears,
  yearFilter,
  onYearFilterChange,
  isDriveConnected,
  isConnectingDrive,
  onOpenDrivePrompt,
  onBusinessUpdated,
  onDataChanged,
  onExportPdf,
  onExportPhoto,
  showToast,
  showConfirm,
}) => {
  const venueType: HospitalityVenueType = resolveHospitalityVenueType(business);
  const isHotel = venueType === 'hotel';
  const todayStr = new Date().toISOString().split('T')[0];

  // Persistent Guest Management Collections
  const [visits, setVisits] = useState<GuestVisit[]>(() => StorageService.getGuestVisits());
  const [roomAssignments, setRoomAssignments] = useState<GuestRoomAssignment[]>(() =>
    StorageService.getGuestRoomAssignments()
  );
  const [amenities, setAmenities] = useState<GuestAmenityRequest[]>(() =>
    StorageService.getGuestAmenities()
  );
  const [amenityCatalog, setAmenityCatalog] = useState<GuestAmenityCatalogItem[]>(() =>
    StorageService.getGuestAmenityCatalog()
  );
  const [requests, setRequests] = useState<GuestSpecialRequest[]>(() =>
    StorageService.getGuestRequests()
  );
  const [qrRooms] = useState<RoomQrItem[]>(() => StorageService.getRoomsQrItems());

  const reloadGuestCollections = () => {
    setVisits(StorageService.getGuestVisits());
    setRoomAssignments(StorageService.getGuestRoomAssignments());
    setAmenities(StorageService.getGuestAmenities());
    setAmenityCatalog(StorageService.getGuestAmenityCatalog());
    setRequests(StorageService.getGuestRequests());
    onDataChanged();
  };

  // Active Operator / Staff Permissions Enforcement
  const [activeOperatorId, setActiveOperatorId] = useState<string>(
    () => localStorage.getItem(ACTIVE_OPERATOR_KEY) || 'owner'
  );
  const activeOperator: BusinessWorker | null = useMemo(() => {
    if (!activeOperatorId || activeOperatorId === 'owner') return null;
    return workers.find((w) => w.id === activeOperatorId) || null;
  }, [activeOperatorId, workers]);

  const handleOperatorChange = (id: string) => {
    setActiveOperatorId(id);
    try {
      localStorage.setItem(ACTIVE_OPERATOR_KEY, id);
    } catch {}
  };

  const can = (perm: GuestPermissionKey): boolean =>
    StorageService.hasWorkerGuestPermission(activeOperator, perm);

  const actorMeta = () => ({
    performedByWorkerId: activeOperator?.id,
    performedByName: activeOperator?.name || 'Owner',
  });

  // Dashboard Filters & Search
  const [activeFilter, setActiveFilter] = useState<GuestDashboardFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [requestStatusFilter, setRequestStatusFilter] = useState<
    'all' | GuestRequestStatus
  >('all');

  // Guest Registration / Edit Form States
  const [showRegisterForm, setShowRegisterForm] = useState<boolean>(false);
  const [editingGuestId, setEditingGuestId] = useState<string | null>(null);
  const [linkedReturningGuestId, setLinkedReturningGuestId] = useState<string | null>(null);
  const [guestName, setGuestName] = useState<string>('');
  const [guestPhone, setGuestPhone] = useState<string>('');
  const [guestLocation, setGuestLocation] = useState<string>('');
  const [guestEmail, setGuestEmail] = useState<string>('');
  const [guestNotes, setGuestNotes] = useState<string>('');
  const [guestProfilePic, setGuestProfilePic] = useState<string | undefined>(undefined);
  const [isUploadingPic, setIsUploadingPic] = useState<boolean>(false);
  const guestPhotoInputRef = useRef<HTMLInputElement>(null);

  // Visit Info inside Registration Form (collapsible)
  const [includeVisitOnSave, setIncludeVisitOnSave] = useState<boolean>(true);
  const [expandVisitSection, setExpandVisitSection] = useState<boolean>(true);
  const [expandRoomSection, setExpandRoomSection] = useState<boolean>(true);
  const [expandExtrasSection, setExpandExtrasSection] = useState<boolean>(false);

  const [adultsCount, setAdultsCount] = useState<number>(1);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [isGroupBooking, setIsGroupBooking] = useState<boolean>(false);
  const [accompanyingCount, setAccompanyingCount] = useState<number>(0);
  const [visitType, setVisitType] = useState<string>(
    isHotel ? HOTEL_VISIT_TYPES[0] : RESTAURANT_BAR_VISIT_TYPES[0]
  );
  const [arrivalDate, setArrivalDate] = useState<string>(todayStr);
  const [expectedDepartureDate, setExpectedDepartureDate] = useState<string>('');
  const [expectedDepartureTime, setExpectedDepartureTime] = useState<string>('');
  const [reservationNumber, setReservationNumber] = useState<string>(() =>
    generateReservationNumber()
  );
  const [initialVisitStatus, setInitialVisitStatus] = useState<'Expected' | 'Checked In'>(
    'Expected'
  );
  const [tablePreference, setTablePreference] = useState<string>('');
  const [visitSpecialNotes, setVisitSpecialNotes] = useState<string>('');

  // Room & Bed Fields inside Registration Form (Hotels Only)
  const [regRoomNumber, setRegRoomNumber] = useState<string>('');
  const [regRoomType, setRegRoomType] = useState<string>('Standard');
  const [regRoomsBooked, setRegRoomsBooked] = useState<number>(1);
  const [regOccupantsCount, setRegOccupantsCount] = useState<number>(1);
  const [regBedPreference, setRegBedPreference] = useState<string>('Double bed');
  const [regBedRequired, setRegBedRequired] = useState<'mandatory' | 'optional'>('optional');

  // Optional Initial Request & Amenities in Registration Form
  const [regRequestTitle, setRegRequestTitle] = useState<string>('');
  const [regRequestPriority, setRegRequestPriority] = useState<GuestRequestPriority>('Normal');
  const [regSelectedAmenities, setRegSelectedAmenities] = useState<string[]>([]);
  const [manualAmenityInput, setManualAmenityInput] = useState<string>('');

  // Active Modals
  const [viewingGuest, setViewingGuest] = useState<Customer | null>(null);
  const [showCheckInModal, setShowCheckInModal] = useState<boolean>(false);
  const [showCheckOutModal, setShowCheckOutModal] = useState<boolean>(false);
  const [showRequestModal, setShowRequestModal] = useState<boolean>(false);
  const [showAmenityModal, setShowAmenityModal] = useState<boolean>(false);

  // Check-In Modal State
  const [ciMode, setCiMode] = useState<'existing' | 'new'>('existing');
  const [ciGuestId, setCiGuestId] = useState<string>('');
  const [ciVisitId, setCiVisitId] = useState<string>('');
  const [ciGuestSearch, setCiGuestSearch] = useState<string>('');
  const [ciNewName, setCiNewName] = useState<string>('');
  const [ciNewPhone, setCiNewPhone] = useState<string>('');
  const [ciNewLocation, setCiNewLocation] = useState<string>('');
  const [ciAdults, setCiAdults] = useState<number>(1);
  const [ciChildren, setCiChildren] = useState<number>(0);
  const [ciIsGroup, setCiIsGroup] = useState<boolean>(false);
  const [ciAccompanying, setCiAccompanying] = useState<number>(0);
  const [ciVisitType, setCiVisitType] = useState<string>(
    isHotel ? HOTEL_VISIT_TYPES[0] : RESTAURANT_BAR_VISIT_TYPES[0]
  );
  const [ciDepartureDate, setCiDepartureDate] = useState<string>('');
  const [ciDepartureTime, setCiDepartureTime] = useState<string>('');
  const [ciRoomNumber, setCiRoomNumber] = useState<string>('');
  const [ciRoomType, setCiRoomType] = useState<string>('Standard');
  const [ciRoomsBooked, setCiRoomsBooked] = useState<number>(1);
  const [ciBedPreference, setCiBedPreference] = useState<string>('Double bed');
  const [ciBedRequired, setCiBedRequired] = useState<'mandatory' | 'optional'>('optional');
  const [ciTablePreference, setCiTablePreference] = useState<string>('');
  const [ciSpecialRequest, setCiSpecialRequest] = useState<string>('');

  // Check-Out Modal State
  const [coVisitId, setCoVisitId] = useState<string>('');
  const [coCharges, setCoCharges] = useState<string>('');
  const [coChargeNotes, setCoChargeNotes] = useState<string>('');

  // Request Modal State
  const [reqGuestId, setReqGuestId] = useState<string>('');
  const [reqVisitId, setReqVisitId] = useState<string>('');
  const [reqTitle, setReqTitle] = useState<string>('');
  const [reqCategory, setReqCategory] = useState<string>(
    isHotel ? 'Room Preference' : 'Table Preference'
  );
  const [reqPriority, setReqPriority] = useState<GuestRequestPriority>('Normal');
  const [reqDescription, setReqDescription] = useState<string>('');
  const [reqAssignedWorkerId, setReqAssignedWorkerId] = useState<string>('');
  const [reqCompletionNotes, setReqCompletionNotes] = useState<string>('');
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);

  // Amenity Modal State
  const [amGuestId, setAmGuestId] = useState<string>('');
  const [amVisitId, setAmVisitId] = useState<string>('');
  const [amQuantities, setAmQuantities] = useState<Record<string, number>>({});
  const [amAssignedWorkerId, setAmAssignedWorkerId] = useState<string>('');
  const [amNotes, setAmNotes] = useState<string>('');
  const [newCustomAmenityName, setNewCustomAmenityName] = useState<string>('');
  const [newCustomAmenityPrice, setNewCustomAmenityPrice] = useState<string>('');
  const [editingPriceItemId, setEditingPriceItemId] = useState<string | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState<string>('');

  useEffect(() => {
    setVisitType(isHotel ? HOTEL_VISIT_TYPES[0] : RESTAURANT_BAR_VISIT_TYPES[0]);
    setCiVisitType(isHotel ? HOTEL_VISIT_TYPES[0] : RESTAURANT_BAR_VISIT_TYPES[0]);
    setReqCategory(isHotel ? 'Room Preference' : 'Table Preference');
  }, [isHotel]);

  // Automatic hotel room/guest checkout at scheduled checkout time + live order/guest sync listener
  useEffect(() => {
    const syncAndRefresh = async () => {
      try {
        if (syncHotelOrdersToGuests(StorageService.getOrders()).changed) {
          reloadGuestCollections();
        }
        await OrderSyncService.syncOnce().catch(() => {});
        const res = await OrderService.processExpiredRoomCheckouts();
        if (res.checkedOutOrderIds.length > 0 || res.checkedOutVisitIds.length > 0) {
          reloadGuestCollections();
        }
      } catch {}
    };
    void syncAndRefresh();
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const res = await OrderService.processExpiredRoomCheckouts();
          if (res.checkedOutOrderIds.length > 0 || res.checkedOutVisitIds.length > 0) {
            reloadGuestCollections();
          }
        } catch {}
      })();
    }, 15000);
    const onExternalUpdate = () => {
      setVisits(StorageService.getGuestVisits());
      setRoomAssignments(StorageService.getGuestRoomAssignments());
      setAmenities(StorageService.getGuestAmenities());
      setRequests(StorageService.getGuestRequests());
    };
    window.addEventListener('brivu_inventory_changed', onExternalUpdate);
    window.addEventListener('brivu_orders_changed', onExternalUpdate);
    window.addEventListener('brivu_guests_changed', onExternalUpdate);
    window.addEventListener('brivu_data_refreshed', onExternalUpdate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('brivu_inventory_changed', onExternalUpdate);
      window.removeEventListener('brivu_orders_changed', onExternalUpdate);
      window.removeEventListener('brivu_guests_changed', onExternalUpdate);
      window.removeEventListener('brivu_data_refreshed', onExternalUpdate);
    };
  }, []);

  // Returning Guest Auto-Recognition when typing in registration form
  const detectedReturningGuest = useMemo(() => {
    if (editingGuestId || linkedReturningGuestId) return undefined;
    if (!guestPhone.trim() && guestName.trim().length < 3) return undefined;
    return StorageService.findExistingGuestByPhoneOrName(guestName, guestPhone);
  }, [editingGuestId, linkedReturningGuestId, guestName, guestPhone, customers]);

  const regRoomAvailability = useMemo(() => {
    if (!isHotel || !regRoomNumber.trim()) return { available: true };
    return StorageService.checkRoomAvailability(
      regRoomNumber,
      arrivalDate || todayStr,
      expectedDepartureDate || undefined
    );
  }, [isHotel, regRoomNumber, arrivalDate, expectedDepartureDate, todayStr, roomAssignments, visits]);

  const ciRoomAvailability = useMemo(() => {
    if (!isHotel || !ciRoomNumber.trim()) return { available: true };
    return StorageService.checkRoomAvailability(
      ciRoomNumber,
      todayStr,
      ciDepartureDate || undefined,
      ciVisitId || undefined
    );
  }, [isHotel, ciRoomNumber, todayStr, ciDepartureDate, ciVisitId, roomAssignments, visits]);

  // Summary Metrics
  const dashboardMetrics = useMemo(() => {
    const activeCheckedIn = visits.filter((v) => v.status === 'Checked In');
    const expectedArrivals = visits.filter((v) => v.status === 'Expected');
    const expectedCheckouts = activeCheckedIn.filter(
      (v) => v.expectedDepartureDate && v.expectedDepartureDate <= todayStr
    );
    const todaysReservations = visits.filter(
      (v) =>
        (v.arrivalDate === todayStr || v.createdAt.slice(0, 10) === todayStr) &&
        (v.status === 'Expected' ||
          v.status === 'Checked In' ||
          v.visitType.toLowerCase().includes('reserv'))
    );
    const pendingRequests = requests.filter(
      (r) => r.status === 'Pending' || r.status === 'In Progress'
    );
    return {
      totalGuests: customers.length,
      checkedInCount: activeCheckedIn.length,
      expectedArrivalsCount: expectedArrivals.length,
      expectedCheckoutsCount: expectedCheckouts.length,
      todaysReservationsCount: todaysReservations.length,
      pendingRequestsCount: pendingRequests.length,
    };
  }, [customers, visits, requests, todayStr]);

  // Helpers to get guest's latest/active visit and room
  const getGuestVisitsMap = useMemo(() => {
    const map = new Map<string, GuestVisit[]>();
    visits.forEach((v) => {
      const list = map.get(v.guestId) || [];
      list.push(v);
      map.set(v.guestId, list);
    });
    map.forEach((list, k) => {
      list.sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      );
      map.set(k, list);
    });
    return map;
  }, [visits]);

  const getRoomForVisit = (visitId?: string): GuestRoomAssignment | undefined => {
    if (!visitId) return undefined;
    return roomAssignments.find(
      (r) => r.visitId === visitId && r.status !== 'Cancelled'
    );
  };

  // Filtered Guest Cards
  const filteredGuestCards = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return customers.filter((c) => {
      const gVisits = getGuestVisitsMap.get(c.id) || [];
      const activeCheckedIn = gVisits.find((v) => v.status === 'Checked In');
      const expectedVisit = gVisits.find((v) => v.status === 'Expected');
      const latestVisit = activeCheckedIn || expectedVisit || gVisits[0];

      if (yearFilter !== 'all') {
        const matchGuestYear = matchesYearFilter(yearFilter, c.createdAt);
        const matchVisitYear = gVisits.some((v) =>
          matchesYearFilter(yearFilter, v.arrivalDate, v.createdAt)
        );
        if (!matchGuestYear && !matchVisitYear) return false;
      }

      if (activeFilter === 'expected' && !gVisits.some((v) => v.status === 'Expected')) {
        return false;
      }
      if (activeFilter === 'checked_in' && !activeCheckedIn) {
        return false;
      }
      if (
        activeFilter === 'checked_out' &&
        !gVisits.some((v) => v.status === 'Checked Out')
      ) {
        return false;
      }
      if (
        activeFilter === 'reservations' &&
        !gVisits.some(
          (v) =>
            v.status === 'Expected' ||
            v.visitType.toLowerCase().includes('reserv') ||
            Boolean(v.reservationNumber)
        )
      ) {
        return false;
      }

      if (!q) return true;
      const roomMatches = isHotel
        ? gVisits.some((v) => {
            const rm = getRoomForVisit(v.id);
            return (
              rm &&
              ((rm.roomNumber && rm.roomNumber.toLowerCase().includes(q)) ||
                (rm.assignedRoom && rm.assignedRoom.toLowerCase().includes(q)))
            );
          })
        : false;
      const visitMatches = gVisits.some(
        (v) =>
          (v.reservationNumber && v.reservationNumber.toLowerCase().includes(q)) ||
          (v.visitType && v.visitType.toLowerCase().includes(q)) ||
          (latestVisit?.tablePreference &&
            latestVisit.tablePreference.toLowerCase().includes(q))
      );

      return (
        c.name.toLowerCase().includes(q) ||
        c.contact.toLowerCase().includes(q) ||
        (c.location && c.location.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.notes && c.notes.toLowerCase().includes(q)) ||
        roomMatches ||
        visitMatches
      );
    });
  }, [
    customers,
    getGuestVisitsMap,
    roomAssignments,
    yearFilter,
    activeFilter,
    searchQuery,
    isHotel,
  ]);

  // Filtered Requests Queue (for Requests tab)
  const filteredRequestsList = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return requests
      .filter((r) => {
        if (requestStatusFilter !== 'all' && r.status !== requestStatusFilter) {
          return false;
        }
        if (!q) return true;
        const guest = customers.find((c) => c.id === r.guestId);
        const visit = visits.find((v) => v.id === r.visitId);
        const rm = isHotel && visit ? getRoomForVisit(visit.id) : undefined;
        return (
          r.title.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          (guest && guest.name.toLowerCase().includes(q)) ||
          (guest && guest.contact.toLowerCase().includes(q)) ||
          (visit && visit.reservationNumber.toLowerCase().includes(q)) ||
          (rm && rm.roomNumber.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const rank: Record<GuestRequestStatus, number> = {
          Pending: 0,
          'In Progress': 1,
          Completed: 2,
          Cancelled: 3,
        };
        if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
        return new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime();
      });
  }, [requests, requestStatusFilter, searchQuery, customers, visits, roomAssignments, isHotel]);

  // Photo Upload Handler (enforces Google Drive gate + WebP compression)
  const handlePickGuestPhoto = () => {
    if (!GoogleDriveService.isConnected()) {
      onOpenDrivePrompt();
      return;
    }
    guestPhotoInputRef.current?.click();
  };

  const handleGuestPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!GoogleDriveService.isConnected()) {
      onOpenDrivePrompt();
      if (guestPhotoInputRef.current) guestPhotoInputRef.current.value = '';
      return;
    }
    try {
      setIsUploadingPic(true);
      const compressed = await compressImageFile(file, {
        maxDimension: 600,
        quality: 0.72,
        mimeType: 'image/webp',
        maxBytes: 90 * 1024,
      });
      setGuestProfilePic(compressed);
      showToast('Compressed photo ready — saves to Google Drive');
    } catch (err) {
      console.warn('Guest photo compression failed:', err);
      showToast('Could not process photo');
    } finally {
      setIsUploadingPic(false);
      if (guestPhotoInputRef.current) guestPhotoInputRef.current.value = '';
    }
  };

  const resetRegisterForm = () => {
    setEditingGuestId(null);
    setLinkedReturningGuestId(null);
    setGuestName('');
    setGuestPhone('');
    setGuestLocation('');
    setGuestEmail('');
    setGuestNotes('');
    setGuestProfilePic(undefined);
    setIncludeVisitOnSave(true);
    setAdultsCount(1);
    setChildrenCount(0);
    setIsGroupBooking(false);
    setAccompanyingCount(0);
    setVisitType(isHotel ? HOTEL_VISIT_TYPES[0] : RESTAURANT_BAR_VISIT_TYPES[0]);
    setArrivalDate(todayStr);
    setExpectedDepartureDate('');
    setExpectedDepartureTime('');
    setReservationNumber(generateReservationNumber());
    setInitialVisitStatus('Expected');
    setTablePreference('');
    setVisitSpecialNotes('');
    setRegRoomNumber('');
    setRegRoomType('Standard');
    setRegRoomsBooked(1);
    setRegOccupantsCount(1);
    setRegBedPreference('Double bed');
    setRegBedRequired('optional');
    setRegRequestTitle('');
    setRegRequestPriority('Normal');
    setRegSelectedAmenities([]);
    setShowRegisterForm(false);
  };

  const handleOpenEditGuest = (cust: Customer) => {
    if (!can('registerGuests')) {
      showToast('You do not have permission to edit guest records');
      return;
    }
    setEditingGuestId(cust.id);
    setLinkedReturningGuestId(null);
    setGuestName(cust.name);
    setGuestPhone(cust.contact);
    setGuestLocation(cust.location || '');
    setGuestEmail(cust.email || '');
    setGuestNotes(cust.notes || '');
    setGuestProfilePic(cust.profilePic);
    setIncludeVisitOnSave(false);
    setShowRegisterForm(true);
  };

  const handleUseReturningGuest = (cust: Customer) => {
    setLinkedReturningGuestId(cust.id);
    setEditingGuestId(null);
    setGuestName(cust.name);
    setGuestPhone(cust.contact);
    setGuestLocation(cust.location || '');
    setGuestEmail(cust.email || '');
    setGuestNotes(cust.notes || '');
    setGuestProfilePic(cust.profilePic);
    setIncludeVisitOnSave(true);
    showToast(`Linked returning guest: ${cust.name}`);
  };

  const handleSaveGuestRegistration = (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('registerGuests')) {
      showToast('Permission required: Register Guests');
      return;
    }
    if (!guestName.trim()) {
      showToast('Please enter guest name');
      return;
    }
    if (!guestPhone.trim()) {
      showToast('Please enter guest phone number');
      return;
    }

    if (includeVisitOnSave && initialVisitStatus === 'Checked In' && !can('checkInGuests')) {
      showToast('Permission required: Check In Guests');
      return;
    }

    if (
      includeVisitOnSave &&
      isHotel &&
      regRoomNumber.trim() &&
      !can('assignRooms')
    ) {
      showToast('Permission required: Assign Rooms');
      return;
    }

    if (
      includeVisitOnSave &&
      isHotel &&
      regRoomNumber.trim() &&
      !regRoomAvailability.available
    ) {
      showToast(regRoomAvailability.reason || 'Selected room is unavailable');
      return;
    }

    const nowIso = new Date().toISOString();
    let targetGuest: Customer;

    if (editingGuestId) {
      StorageService.updateCustomer(editingGuestId, {
        name: guestName.trim(),
        contact: guestPhone.trim(),
        location: guestLocation.trim() || undefined,
        email: guestEmail.trim() || undefined,
        profilePic: guestProfilePic,
        notes: guestNotes.trim() || undefined,
      });
      targetGuest = {
        id: editingGuestId,
        name: guestName.trim(),
        contact: guestPhone.trim(),
        location: guestLocation.trim() || undefined,
        email: guestEmail.trim() || undefined,
        profilePic: guestProfilePic,
        notes: guestNotes.trim() || undefined,
        createdAt:
          customers.find((c) => c.id === editingGuestId)?.createdAt || nowIso,
      };
    } else if (linkedReturningGuestId) {
      StorageService.updateCustomer(linkedReturningGuestId, {
        name: guestName.trim(),
        contact: guestPhone.trim(),
        location: guestLocation.trim() || undefined,
        email: guestEmail.trim() || undefined,
        profilePic: guestProfilePic,
        notes: guestNotes.trim() || undefined,
      });
      targetGuest = {
        id: linkedReturningGuestId,
        name: guestName.trim(),
        contact: guestPhone.trim(),
        location: guestLocation.trim() || undefined,
        email: guestEmail.trim() || undefined,
        profilePic: guestProfilePic,
        notes: guestNotes.trim() || undefined,
        createdAt:
          customers.find((c) => c.id === linkedReturningGuestId)?.createdAt ||
          nowIso,
      };
    } else {
      targetGuest = StorageService.addCustomer({
        name: guestName.trim(),
        contact: guestPhone.trim(),
        location: guestLocation.trim() || undefined,
        email: guestEmail.trim() || undefined,
        profilePic: guestProfilePic,
        notes: guestNotes.trim() || undefined,
      });
    }

    if (guestProfilePic && GoogleDriveService.isConnected()) {
      GoogleDriveService.syncStockQuietly().catch(() => {});
    }

    if (includeVisitOnSave) {
      const existingActive = visits.find(
        (v) => v.guestId === targetGuest.id && v.status === 'Checked In'
      );
      if (initialVisitStatus === 'Checked In' && existingActive) {
        showToast(`${targetGuest.name} is already Checked In. Saved as Expected instead.`);
      }
      const effectiveStatus: GuestVisit['status'] =
        initialVisitStatus === 'Checked In' && !existingActive
          ? 'Checked In'
          : 'Expected';

      const actor = actorMeta();
      const visitId = `visit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const regCheckout = isHotel
        ? buildCheckoutDateAndIso(
            expectedDepartureDate,
            expectedDepartureTime,
            arrivalDate || todayStr
          )
        : { date: expectedDepartureDate || undefined, iso: undefined };
      const newVisit: GuestVisit = {
        id: visitId,
        guestId: targetGuest.id,
        guestNameSnapshot: targetGuest.name,
        guestPhoneSnapshot: targetGuest.contact,
        reservationNumber:
          reservationNumber.trim() || generateReservationNumber(),
        venueType,
        isGroupBooking,
        adultsCount: Math.max(1, Number(adultsCount) || 1),
        childrenCount: Math.max(0, Number(childrenCount) || 0),
        accompanyingCount: isGroupBooking
          ? Math.max(0, Number(accompanyingCount) || 0)
          : 0,
        visitType,
        arrivalDate: arrivalDate || todayStr,
        expectedDepartureDate: regCheckout.date,
        expectedCheckOutAt: regCheckout.iso,
        actualCheckInAt: effectiveStatus === 'Checked In' ? nowIso : undefined,
        status: effectiveStatus,
        tablePreference: !isHotel ? tablePreference.trim() || undefined : undefined,
        specialNotes: visitSpecialNotes.trim() || undefined,
        checkedInByWorkerId:
          effectiveStatus === 'Checked In' ? actor.performedByWorkerId : undefined,
        checkedInByName:
          effectiveStatus === 'Checked In' ? actor.performedByName : undefined,
        createdByWorkerId: actor.performedByWorkerId,
        createdByName: actor.performedByName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      StorageService.saveGuestVisit(newVisit);

      if (isHotel && regRoomNumber.trim()) {
        const roomAssign: GuestRoomAssignment = {
          id: `groom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          visitId,
          guestId: targetGuest.id,
          roomNumber: regRoomNumber.trim(),
          roomType: regRoomType.trim() || undefined,
          assignedRoom: regRoomNumber.trim(),
          roomsBooked: Math.max(1, Number(regRoomsBooked) || 1),
          occupantsCount: Math.max(
            1,
            Number(regOccupantsCount) ||
              (Number(adultsCount) || 1) +
                (Number(childrenCount) || 0) +
                (isGroupBooking ? Number(accompanyingCount) || 0 : 0)
          ),
          bedPreference: regBedPreference || undefined,
          bedPreferenceRequired: regBedRequired,
          checkInDate: arrivalDate || todayStr,
          expectedCheckoutDate: regCheckout.date,
          status: effectiveStatus === 'Checked In' ? 'Occupied' : 'Reserved',
          assignedByWorkerId: actor.performedByWorkerId,
          assignedByName: actor.performedByName,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        StorageService.saveGuestRoomAssignment(roomAssign);
      }

      if (regRequestTitle.trim() && can('manageRequests')) {
        const presetMatch = (
          isHotel ? HOTEL_REQUEST_PRESETS : RESTAURANT_BAR_REQUEST_PRESETS
        ).find(
          (p) => p.title.toLowerCase() === regRequestTitle.trim().toLowerCase()
        );
        StorageService.saveGuestRequest({
          id: `greq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          visitId,
          guestId: targetGuest.id,
          title: regRequestTitle.trim(),
          category: presetMatch?.category || (isHotel ? 'Guest Request' : 'Service Request'),
          priority: regRequestPriority,
          performedByWorkerId: actor.performedByWorkerId,
          performedByName: actor.performedByName,
          requestedAt: nowIso,
          status: 'Pending',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      if (regSelectedAmenities.length > 0 && can('manageAmenities')) {
        regSelectedAmenities.forEach((amName, idx) => {
          const catItem = amenityCatalog.find(
            (item) => item.name.toLowerCase() === amName.toLowerCase()
          );
          const price =
            catItem?.defaultPrice && catItem.defaultPrice > 0
              ? catItem.defaultPrice
              : undefined;
          StorageService.saveGuestAmenity({
            id: `gam-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            visitId,
            guestId: targetGuest.id,
            amenityName: amName,
            quantity: 1,
            unitPrice: price,
            totalCharge: price,
            requestedAt: nowIso,
            performedByWorkerId: actor.performedByWorkerId,
            performedByName: actor.performedByName,
            status: 'Requested',
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        });
      }
    }

    AdMobService.showInterstitial('customer_saved');
    showToast(
      editingGuestId
        ? 'Guest contact info updated (history preserved)'
        : includeVisitOnSave
          ? `${targetGuest.name} registered & visit saved`
          : `${targetGuest.name} saved to Guest Directory`
    );
    resetRegisterForm();
    reloadGuestCollections();
    CloudflareService.syncAllToCloudflare().catch(() => {});
  };

  const canDeleteGuestRecords = StorageService.canDeleteRecord('deleteGuests');

  const handleDeleteGuest = (cust: Customer) => {
    if (!StorageService.canDeleteRecord('deleteGuests')) {
      showToast('Permission required: Delete Guests Records');
      return;
    }
    showConfirm(
      `Delete Guest ${cust.name}?`,
      'This will remove this guest profile from the directory.',
      () => {
        StorageService.deleteCustomer(cust.id);
        reloadGuestCollections();
        CloudflareService.syncAllToCloudflare().catch(() => {});
        showToast('Guest removed');
      }
    );
  };

  // --- CHECK-IN MODAL LAUNCH & SAVE ---
  const openCheckInModal = (guest?: Customer, existingVisit?: GuestVisit) => {
    if (!can('checkInGuests')) {
      showToast('Permission required: Check In Guests');
      return;
    }
    if (guest) {
      const alreadyCheckedIn = visits.find(
        (v) => v.guestId === guest.id && v.status === 'Checked In'
      );
      if (alreadyCheckedIn) {
        showToast(`${guest.name} is already Checked In. Please check out first.`);
        setViewingGuest(guest);
        return;
      }
      setCiMode('existing');
      setCiGuestId(guest.id);
      setCiVisitId(existingVisit?.id || '');
      setCiAdults(existingVisit?.adultsCount || 1);
      setCiChildren(existingVisit?.childrenCount || 0);
      setCiIsGroup(existingVisit?.isGroupBooking || false);
      setCiAccompanying(existingVisit?.accompanyingCount || 0);
      setCiVisitType(
        existingVisit?.visitType ||
          (isHotel ? HOTEL_VISIT_TYPES[0] : RESTAURANT_BAR_VISIT_TYPES[0])
      );
      setCiDepartureDate(existingVisit?.expectedDepartureDate || '');
      setCiDepartureTime(toLocalTimeStr(existingVisit?.expectedCheckOutAt));
      setCiTablePreference(existingVisit?.tablePreference || '');
      const existingRoom = existingVisit
        ? getRoomForVisit(existingVisit.id)
        : undefined;
      setCiRoomNumber(existingRoom?.roomNumber || '');
      setCiRoomType(existingRoom?.roomType || 'Standard');
      setCiRoomsBooked(existingRoom?.roomsBooked || 1);
      setCiBedPreference(existingRoom?.bedPreference || 'Double bed');
      setCiBedRequired(existingRoom?.bedPreferenceRequired || 'optional');
    } else {
      setCiMode(customers.length > 0 ? 'existing' : 'new');
      setCiGuestId('');
      setCiVisitId('');
      setCiNewName('');
      setCiNewPhone('');
      setCiNewLocation('');
      setCiAdults(1);
      setCiChildren(0);
      setCiIsGroup(false);
      setCiAccompanying(0);
      setCiVisitType(isHotel ? HOTEL_VISIT_TYPES[0] : RESTAURANT_BAR_VISIT_TYPES[0]);
      setCiDepartureDate('');
      setCiDepartureTime('');
      setCiRoomNumber('');
      setCiRoomType('Standard');
      setCiRoomsBooked(1);
      setCiBedPreference('Double bed');
      setCiBedRequired('optional');
      setCiTablePreference('');
    }
    setCiGuestSearch('');
    setCiSpecialRequest('');
    setShowCheckInModal(true);
  };

  const handleConfirmCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('checkInGuests')) {
      showToast('Permission required: Check In Guests');
      return;
    }
    const nowIso = new Date().toISOString();
    const actor = actorMeta();
    let targetGuest: Customer | undefined;

    if (ciMode === 'new') {
      if (!can('registerGuests')) {
        showToast('Permission required: Register Guests');
        return;
      }
      if (!ciNewName.trim() || !ciNewPhone.trim()) {
        showToast('Please enter guest name and phone number');
        return;
      }
      const existing = StorageService.findExistingGuestByPhoneOrName(
        ciNewName,
        ciNewPhone
      );
      targetGuest =
        existing ||
        StorageService.addCustomer({
          name: ciNewName.trim(),
          contact: ciNewPhone.trim(),
          location: ciNewLocation.trim() || undefined,
        });
    } else {
      targetGuest = customers.find((c) => c.id === ciGuestId);
      if (!targetGuest) {
        showToast('Please select a guest to check in');
        return;
      }
    }

    const alreadyCheckedIn = visits.find(
      (v) =>
        v.guestId === targetGuest!.id &&
        v.status === 'Checked In' &&
        v.id !== ciVisitId
    );
    if (alreadyCheckedIn) {
      showToast(`${targetGuest.name} already has an active Checked-In stay`);
      return;
    }

    if (isHotel && ciRoomNumber.trim()) {
      if (!can('assignRooms')) {
        showToast('Permission required: Assign Rooms');
        return;
      }
      if (!ciRoomAvailability.available) {
        showToast(ciRoomAvailability.reason || 'Room is not available');
        return;
      }
    }

    const targetVisitId =
      ciVisitId ||
      `visit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const prevVisit = visits.find((v) => v.id === ciVisitId);
    const ciCheckout = isHotel
      ? buildCheckoutDateAndIso(
          ciDepartureDate,
          ciDepartureTime,
          prevVisit?.arrivalDate || todayStr
        )
      : { date: ciDepartureDate || undefined, iso: undefined };
    const updatedVisit: GuestVisit = {
      id: targetVisitId,
      guestId: targetGuest.id,
      guestNameSnapshot: targetGuest.name,
      guestPhoneSnapshot: targetGuest.contact,
      reservationNumber:
        prevVisit?.reservationNumber || generateReservationNumber(),
      venueType,
      isGroupBooking: ciIsGroup,
      adultsCount: Math.max(1, Number(ciAdults) || 1),
      childrenCount: Math.max(0, Number(ciChildren) || 0),
      accompanyingCount: ciIsGroup ? Math.max(0, Number(ciAccompanying) || 0) : 0,
      visitType: ciVisitType,
      arrivalDate: prevVisit?.arrivalDate || todayStr,
      expectedDepartureDate: ciCheckout.date || prevVisit?.expectedDepartureDate || undefined,
      expectedCheckOutAt: ciCheckout.iso,
      actualCheckInAt: nowIso,
      status: 'Checked In',
      tablePreference: !isHotel
        ? ciTablePreference.trim() || prevVisit?.tablePreference || undefined
        : undefined,
      specialNotes: prevVisit?.specialNotes,
      checkedInByWorkerId: actor.performedByWorkerId,
      checkedInByName: actor.performedByName,
      createdByWorkerId: prevVisit?.createdByWorkerId || actor.performedByWorkerId,
      createdByName: prevVisit?.createdByName || actor.performedByName,
      sourceOrderId: prevVisit?.sourceOrderId,
      createdAt: prevVisit?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    StorageService.saveGuestVisit(updatedVisit);

    if (updatedVisit.sourceOrderId) {
      const linkedOrder = StorageService.getOrders().find(
        (o) => o.id === updatedVisit.sourceOrderId
      );
      if (linkedOrder) {
        if (
          linkedOrder.roomBooking &&
          ciCheckout.iso &&
          linkedOrder.roomBooking.expectedCheckoutAt !== ciCheckout.iso
        ) {
          StorageService.saveOrder({
            ...linkedOrder,
            roomBooking: {
              ...linkedOrder.roomBooking,
              expectedCheckoutAt: ciCheckout.iso,
              actualCheckInAt: linkedOrder.roomBooking.actualCheckInAt || nowIso,
            },
            updatedAt: nowIso,
          });
        }
        if (linkedOrder.status !== 'Checked In') {
          void OrderService.transitionOrderStatus(
            updatedVisit.sourceOrderId,
            'Checked In',
            { staffId: actor.performedByWorkerId, staffName: actor.performedByName },
            { reason: 'Checked in from Guests page' }
          ).catch(() => {});
        }
      }
    }

    if (isHotel && ciRoomNumber.trim()) {
      const existingRoomAssign = getRoomForVisit(targetVisitId);
      const totalOcc =
        Math.max(1, Number(ciAdults) || 1) +
        Math.max(0, Number(ciChildren) || 0) +
        (ciIsGroup ? Math.max(0, Number(ciAccompanying) || 0) : 0);
      StorageService.saveGuestRoomAssignment({
        id:
          existingRoomAssign?.id ||
          `groom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        visitId: targetVisitId,
        guestId: targetGuest.id,
        roomNumber: ciRoomNumber.trim(),
        roomType: ciRoomType.trim() || undefined,
        assignedRoom: ciRoomNumber.trim(),
        roomsBooked: Math.max(1, Number(ciRoomsBooked) || 1),
        occupantsCount: totalOcc,
        bedPreference: ciBedPreference || undefined,
        bedPreferenceRequired: ciBedRequired,
        checkInDate: updatedVisit.arrivalDate,
        expectedCheckoutDate: updatedVisit.expectedDepartureDate,
        status: 'Occupied',
        assignedByWorkerId: actor.performedByWorkerId,
        assignedByName: actor.performedByName,
        createdAt: existingRoomAssign?.createdAt || nowIso,
        updatedAt: nowIso,
      });
    }

    if (ciSpecialRequest.trim() && can('manageRequests')) {
      StorageService.saveGuestRequest({
        id: `greq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        visitId: targetVisitId,
        guestId: targetGuest.id,
        title: ciSpecialRequest.trim(),
        category: isHotel ? 'Check-In Instruction' : 'Table / Service Instruction',
        priority: 'Normal',
        performedByWorkerId: actor.performedByWorkerId,
        performedByName: actor.performedByName,
        requestedAt: nowIso,
        status: 'Pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    setShowCheckInModal(false);
    reloadGuestCollections();
    CloudflareService.syncAllToCloudflare().catch(() => {});
    showToast(`${targetGuest.name} checked in successfully`);
  };

  // --- CHECK-OUT MODAL LAUNCH & SAVE ---
  const checkedInVisits = useMemo(
    () => visits.filter((v) => v.status === 'Checked In'),
    [visits]
  );

  const openCheckOutModal = (visit?: GuestVisit) => {
    if (!can('checkOutGuests')) {
      showToast('Permission required: Check Out Guests');
      return;
    }
    if (visit && visit.status === 'Checked Out') {
      showToast('This visit is already checked out.');
      return;
    }
    const target = visit || checkedInVisits[0];
    if (!target) {
      showToast('There are no currently checked-in guests to check out.');
      return;
    }
    setCoVisitId(target.id);
    const visitAms = amenities.filter(
      (a) => a.visitId === target.id && a.status !== 'Declined'
    );
    const pricedAmenityTotal = visitAms.reduce(
      (sum, a) => sum + (Number(a.totalCharge) || 0),
      0
    );
    const existingCharge = Number(target.outstandingCharges) || 0;
    const prefill = existingCharge || pricedAmenityTotal;
    setCoCharges(prefill > 0 ? String(prefill) : '');
    setCoChargeNotes(target.chargeNotes || '');
    setShowCheckOutModal(true);
  };

  const selectedCoVisit = useMemo(
    () => visits.find((v) => v.id === coVisitId),
    [visits, coVisitId]
  );

  const handleConfirmCheckOut = (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('checkOutGuests')) {
      showToast('Permission required: Check Out Guests');
      return;
    }
    if (!selectedCoVisit) return;
    if (selectedCoVisit.status === 'Checked Out') {
      showToast('Guest is already checked out.');
      return;
    }
    const nowIso = new Date().toISOString();
    const actor = actorMeta();
    const parsedCharges = parseFloat(coCharges) || 0;

    StorageService.saveGuestVisit({
      ...selectedCoVisit,
      actualCheckOutAt: nowIso,
      status: 'Checked Out',
      outstandingCharges: parsedCharges > 0 ? parsedCharges : undefined,
      chargeNotes: coChargeNotes.trim() || undefined,
      checkedOutByWorkerId: actor.performedByWorkerId,
      checkedOutByName: actor.performedByName,
      updatedAt: nowIso,
    });

    // Release any occupied room assignments for this visit
    roomAssignments
      .filter((r) => r.visitId === selectedCoVisit.id && r.status !== 'Released')
      .forEach((r) => {
        StorageService.saveGuestRoomAssignment({
          ...r,
          status: 'Released',
          updatedAt: nowIso,
        });
      });

    if (selectedCoVisit.sourceOrderId) {
      const linkedOrder = StorageService.getOrders().find(
        (o) => o.id === selectedCoVisit.sourceOrderId
      );
      if (linkedOrder && linkedOrder.status !== 'Checked Out') {
        void OrderService.transitionOrderStatus(
          selectedCoVisit.sourceOrderId,
          'Checked Out',
          { staffId: actor.performedByWorkerId, staffName: actor.performedByName },
          { reason: 'Checked out from Guests page' }
        ).catch(() => {});
      }
    }

    setShowCheckOutModal(false);
    reloadGuestCollections();
    CloudflareService.syncAllToCloudflare().catch(() => {});
    showToast(`${selectedCoVisit.guestNameSnapshot} checked out`);
  };

  // --- REQUEST MODAL HANDLERS ---
  const openRequestModal = (guest?: Customer, visit?: GuestVisit, editReq?: GuestSpecialRequest) => {
    if (!can('manageRequests')) {
      showToast('Permission required: Manage Guest Requests');
      return;
    }
    if (editReq) {
      setEditingRequestId(editReq.id);
      setReqGuestId(editReq.guestId);
      setReqVisitId(editReq.visitId);
      setReqTitle(editReq.title);
      setReqCategory(editReq.category);
      setReqPriority(editReq.priority);
      setReqDescription(editReq.description || '');
      setReqAssignedWorkerId(editReq.assignedWorkerId || '');
      setReqCompletionNotes(editReq.completionNotes || '');
    } else {
      setEditingRequestId(null);
      const targetGuestId = guest?.id || customers[0]?.id || '';
      const targetVisits = targetGuestId ? getGuestVisitsMap.get(targetGuestId) || [] : [];
      const fallbackVisit =
        visit ||
        targetVisits.find((v) => v.status === 'Checked In') ||
        targetVisits[0];
      setReqGuestId(targetGuestId);
      setReqVisitId(fallbackVisit?.id || '');
      setReqTitle('');
      setReqCategory(isHotel ? 'Room Preference' : 'Table Preference');
      setReqPriority('Normal');
      setReqDescription('');
      setReqAssignedWorkerId('');
      setReqCompletionNotes('');
    }
    setShowRequestModal(true);
  };

  const handleSaveRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('manageRequests')) {
      showToast('Permission required: Manage Guest Requests');
      return;
    }
    if (!reqGuestId) {
      showToast('Please select a guest');
      return;
    }
    if (!reqTitle.trim()) {
      showToast('Please enter or pick a guest request');
      return;
    }
    const nowIso = new Date().toISOString();
    const actor = actorMeta();
    const assignedWorker = workers.find((w) => w.id === reqAssignedWorkerId);
    const prev = editingRequestId
      ? requests.find((r) => r.id === editingRequestId)
      : undefined;

    StorageService.saveGuestRequest({
      id:
        editingRequestId ||
        `greq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      visitId: reqVisitId,
      guestId: reqGuestId,
      title: reqTitle.trim(),
      description: reqDescription.trim() || undefined,
      category: reqCategory.trim() || 'Special Request',
      priority: reqPriority,
      assignedWorkerId: assignedWorker?.id,
      assignedWorkerName: assignedWorker?.name,
      performedByWorkerId: actor.performedByWorkerId,
      performedByName: actor.performedByName,
      requestedAt: prev?.requestedAt || nowIso,
      status: prev?.status || 'Pending',
      completionNotes: reqCompletionNotes.trim() || undefined,
      createdAt: prev?.createdAt || nowIso,
      updatedAt: nowIso,
    });

    setShowRequestModal(false);
    reloadGuestCollections();
    showToast(editingRequestId ? 'Guest request updated' : 'Guest request logged');
  };

  const handleUpdateRequestStatus = (
    req: GuestSpecialRequest,
    nextStatus: GuestRequestStatus
  ) => {
    if (!can('manageRequests')) {
      showToast('Permission required: Manage Guest Requests');
      return;
    }
    const actor = actorMeta();
    StorageService.saveGuestRequest({
      ...req,
      status: nextStatus,
      performedByWorkerId: actor.performedByWorkerId,
      performedByName: actor.performedByName,
      updatedAt: new Date().toISOString(),
    });
    reloadGuestCollections();
    showToast(`Request marked ${nextStatus}`);
  };

  // --- AMENITY MODAL HANDLERS ---
  const openAmenityModal = (guest?: Customer, visit?: GuestVisit) => {
    if (!can('manageAmenities')) {
      showToast('Permission required: Manage Guest Amenities');
      return;
    }
    const targetGuestId = guest?.id || customers[0]?.id || '';
    const targetVisits = targetGuestId ? getGuestVisitsMap.get(targetGuestId) || [] : [];
    const fallbackVisit =
      visit ||
      targetVisits.find((v) => v.status === 'Checked In') ||
      targetVisits[0];
    setAmGuestId(targetGuestId);
    setAmVisitId(fallbackVisit?.id || '');
    setAmQuantities({});
    setAmAssignedWorkerId('');
    setAmNotes('');
    setNewCustomAmenityName('');
    setNewCustomAmenityPrice('');
    setEditingPriceItemId(null);
    setShowAmenityModal(true);
  };

  const handleAddCustomCatalogAmenity = () => {
    if (!newCustomAmenityName.trim()) {
      showToast('Enter custom amenity name');
      return;
    }
    const parsedPrice = parseFloat(newCustomAmenityPrice);
    const item: GuestAmenityCatalogItem = {
      id: `amenity-cust-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: newCustomAmenityName.trim(),
      defaultPrice: !isNaN(parsedPrice) && parsedPrice > 0 ? parsedPrice : undefined,
      isCustom: true,
      createdAt: new Date().toISOString(),
    };
    StorageService.saveGuestAmenityCatalogItem(item);
    setAmenityCatalog(StorageService.getGuestAmenityCatalog());
    setAmQuantities((prev) => ({ ...prev, [item.id]: 1 }));
    setNewCustomAmenityName('');
    setNewCustomAmenityPrice('');
    showToast(`Added "${item.name}" to amenities`);
  };

  const handleSaveCatalogPrice = (item: GuestAmenityCatalogItem) => {
    const parsed = parseFloat(editingPriceValue);
    StorageService.saveGuestAmenityCatalogItem({
      ...item,
      defaultPrice: !isNaN(parsed) && parsed > 0 ? parsed : undefined,
    });
    setAmenityCatalog(StorageService.getGuestAmenityCatalog());
    setEditingPriceItemId(null);
    setEditingPriceValue('');
    showToast(
      !isNaN(parsed) && parsed > 0
        ? `Set price for ${item.name}: ${currency} ${parsed.toLocaleString()}`
        : `${item.name} set to complimentary (no charge)`
    );
  };

  const handleSaveSelectedAmenities = (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('manageAmenities')) {
      showToast('Permission required: Manage Guest Amenities');
      return;
    }
    if (!amGuestId) {
      showToast('Please select a guest');
      return;
    }
    const selectedEntries = amenityCatalog.filter(
      (item) => (amQuantities[item.id] || 0) > 0
    );
    if (selectedEntries.length === 0) {
      showToast('Select at least one amenity and quantity');
      return;
    }

    const nowIso = new Date().toISOString();
    const actor = actorMeta();
    const assignedWorker = workers.find((w) => w.id === amAssignedWorkerId);

    selectedEntries.forEach((item, idx) => {
      const qty = Math.max(1, amQuantities[item.id] || 1);
      // Only calculate charges when the business configured a unit price > 0
      const configuredUnitPrice =
        item.defaultPrice && item.defaultPrice > 0 ? item.defaultPrice : undefined;
      const totalCharge =
        configuredUnitPrice !== undefined ? configuredUnitPrice * qty : undefined;

      StorageService.saveGuestAmenity({
        id: `gam-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        visitId: amVisitId,
        guestId: amGuestId,
        amenityName: item.name,
        quantity: qty,
        unitPrice: configuredUnitPrice,
        totalCharge,
        requestedAt: nowIso,
        assignedWorkerId: assignedWorker?.id,
        assignedWorkerName: assignedWorker?.name,
        performedByWorkerId: actor.performedByWorkerId,
        performedByName: actor.performedByName,
        status: 'Requested',
        notes: amNotes.trim() || undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    });

    setShowAmenityModal(false);
    reloadGuestCollections();
    showToast(
      `Logged ${selectedEntries.length} amenit${selectedEntries.length === 1 ? 'y' : 'ies'} for guest`
    );
  };

  const handleUpdateAmenityStatus = (
    item: GuestAmenityRequest,
    nextStatus: GuestAmenityStatus
  ) => {
    if (!can('manageAmenities')) {
      showToast('Permission required: Manage Guest Amenities');
      return;
    }
    const actor = actorMeta();
    StorageService.saveGuestAmenity({
      ...item,
      status: nextStatus,
      performedByWorkerId: actor.performedByWorkerId,
      performedByName: actor.performedByName,
      updatedAt: new Date().toISOString(),
    });
    reloadGuestCollections();
    showToast(`${item.amenityName}: ${nextStatus}`);
  };

  const handleCloseViewingProfile = () => setViewingGuest(null);

  // Guard if active staff operator doesn't have View Guest Records permission
  if (!can('viewGuestRecords')) {
    return (
      <div className="space-y-3 animate-fadeIn pb-8">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 mx-auto flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            Guest Records Access Restricted
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {activeOperator?.name} does not currently have permission to view Guest Records.
            Switch back to Owner or update staff permissions under Staff.
          </p>
          <div className="pt-1 flex justify-center">
            <select
              value={activeOperatorId}
              onChange={(e) => handleOperatorChange(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value="owner">Owner / Full Access</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  Staff: {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 animate-fadeIn pb-8">
      {/* Header & Venue + Operator Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl px-4 py-3.5 shadow-sm border border-sky-100 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold shrink-0">
              {venueType === 'hotel' ? (
                <BedDouble className="w-5 h-5" />
              ) : venueType === 'bar' ? (
                <Wine className="w-5 h-5" />
              ) : (
                <Utensils className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-wider">
                  Guests Management
                </h3>
                <span className="text-xs font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                  · {customers.length} Guest{customers.length === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isHotel
                  ? 'Registrations, check-ins, room & bed assignments, amenities & special requests'
                  : venueType === 'bar'
                    ? 'Table reservations, VIP lounge check-ins, party sizes & guest arrangements'
                    : 'Table reservations, dining check-ins, party sizes & dietary requests'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onExportPdf}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center gap-1 border border-slate-200 dark:border-slate-700 transition"
              title="Export Guests List (PDF)"
            >
              <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={onExportPhoto}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center gap-1 border border-slate-200 dark:border-slate-700 transition"
              title="Save Guests List as Image"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Photo</span>
            </button>
          </div>
        </div>

        {/* Acting Staff Desk Selector */}
        {workers.length > 0 && (
          <div className="flex items-center justify-end pt-2.5 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <select
                value={activeOperatorId}
                onChange={(e) => handleOperatorChange(e.target.value)}
                aria-label="Acting staff operator"
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200"
              >
                <option value="owner">Desk Mode: Owner (Full Access)</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    Staff: {w.name}
                    {w.role ? ` (${w.role})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Prominent Guest Management Action Button */}
        <div className="flex items-center pt-1">
          <button
            type="button"
            disabled={!can('registerGuests')}
            onClick={() => {
              if (showRegisterForm) {
                resetRegisterForm();
              } else {
                setEditingGuestId(null);
                setLinkedReturningGuestId(null);
                setReservationNumber(generateReservationNumber());
                setShowRegisterForm(true);
              }
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] disabled:opacity-45 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition active:scale-[0.98]"
          >
            {showRegisterForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showRegisterForm ? 'Close Form' : 'Register Guest'}</span>
          </button>
        </div>
      </div>

      {/* Top Summary Cards (5 Cards — Adapted for Hotels vs Restaurants & Bars) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <button
          type="button"
          onClick={() => setActiveFilter('all')}
          className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 text-left hover:border-sky-300 transition"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total Guests
          </span>
          <span className="text-lg font-black text-slate-900 dark:text-white tabular-nums mt-0.5 block">
            {dashboardMetrics.totalGuests}
          </span>
        </button>

        {isHotel ? (
          <>
            <button
              type="button"
              onClick={() => setActiveFilter('checked_in')}
              className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 text-left hover:border-emerald-300 transition"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Checked In
              </span>
              <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 block">
                {dashboardMetrics.checkedInCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter('expected')}
              className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 text-left hover:border-amber-300 transition"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Expected Arrivals
              </span>
              <span className="text-lg font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 block">
                {dashboardMetrics.expectedArrivalsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter('checked_in')}
              className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 text-left hover:border-sky-300 transition"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Expected Checkouts
              </span>
              <span className="text-lg font-black text-sky-600 dark:text-sky-400 tabular-nums mt-0.5 block">
                {dashboardMetrics.expectedCheckoutsCount}
              </span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setActiveFilter('reservations')}
              className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 text-left hover:border-sky-300 transition"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Today&apos;s Reservations
              </span>
              <span className="text-lg font-black text-sky-600 dark:text-sky-400 tabular-nums mt-0.5 block">
                {dashboardMetrics.todaysReservationsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter('expected')}
              className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 text-left hover:border-amber-300 transition"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Expected Guests
              </span>
              <span className="text-lg font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 block">
                {dashboardMetrics.expectedArrivalsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter('checked_in')}
              className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 text-left hover:border-emerald-300 transition"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Checked In
              </span>
              <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 block">
                {dashboardMetrics.checkedInCount}
              </span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setActiveFilter('requests')}
          className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 text-left hover:border-rose-300 transition"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Pending Requests
          </span>
          <span className="text-lg font-black text-rose-600 dark:text-rose-400 tabular-nums mt-0.5 block">
            {dashboardMetrics.pendingRequestsCount}
          </span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'all', label: 'All Guests' },
            { id: 'expected', label: 'Expected' },
            { id: 'checked_in', label: 'Checked In' },
            { id: 'checked_out', label: 'Checked Out' },
            { id: 'reservations', label: 'Reservations' },
            { id: 'requests', label: `Requests (${dashboardMetrics.pendingRequestsCount})` },
          ] as { id: GuestDashboardFilter; label: string }[]
        ).map((tab) => {
          const active = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                active
                  ? 'bg-[#0E6A33] text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <YearFilterBar
        id="guests-year-filter"
        selectedYear={yearFilter}
        years={availableYears}
        onChange={onYearFilterChange}
      />

      {/* UPGRADED GUEST REGISTRATION / EDIT FORM */}
      {showRegisterForm && (
        <form
          onSubmit={handleSaveGuestRegistration}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 shadow-md border border-sky-200 dark:border-slate-700 space-y-4 animate-fadeIn"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <span className="text-xs font-black uppercase tracking-wider text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
              <User className="w-4 h-4" />
              <span>
                {editingGuestId
                  ? 'Edit Guest Details'
                  : linkedReturningGuestId
                    ? 'New Visit for Returning Guest'
                    : `Register ${isHotel ? 'Hotel Guest' : venueType === 'bar' ? 'Bar Guest' : 'Restaurant Guest'}`}
              </span>
            </span>
            <button
              type="button"
              onClick={resetRegisterForm}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Returning Guest Quick Picker */}
          {!editingGuestId && customers.length > 0 && (
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Returning Guest? Link an existing profile instead of creating a duplicate:
              </div>
              <select
                value={linkedReturningGuestId || ''}
                onChange={(e) => {
                  const picked = customers.find((c) => c.id === e.target.value);
                  if (picked) {
                    handleUseReturningGuest(picked);
                  } else {
                    setLinkedReturningGuestId(null);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white"
              >
                <option value="">-- Register Brand New Guest --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.contact})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Auto-detected Returning Guest Banner */}
          {detectedReturningGuest && (
            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-emerald-900 dark:text-emerald-200">
                Matching guest profile found: <strong>{detectedReturningGuest.name}</strong> ({detectedReturningGuest.contact}). Reuse profile to keep visit history together?
              </div>
              <button
                type="button"
                onClick={() => handleUseReturningGuest(detectedReturningGuest)}
                className="px-3 py-1.5 rounded-xl bg-[#0E6A33] text-white text-xs font-bold"
              >
                Use Existing Profile
              </button>
            </div>
          )}

          {/* Profile Photo Card (Google Drive Gated + WebP Compressed) */}
          <div className="flex flex-col sm:flex-row items-center gap-3.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <div className="relative shrink-0">
              {guestProfilePic ? (
                <img
                  src={guestProfilePic}
                  alt="Guest preview"
                  className="w-16 h-16 rounded-2xl object-cover ring-2 ring-sky-500/30 shadow-xs"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-dashed border-sky-300 dark:border-slate-600 flex items-center justify-center text-slate-400">
                  <User className="w-6 h-6" />
                </div>
              )}
              {isUploadingPic && (
                <div className="absolute inset-0 bg-black/40 rounded-2xl flex items-center justify-center">
                  <Loader2 className="w-5 h-5 text-white animate-spin" />
                </div>
              )}
            </div>

            <div className="flex-1 text-center sm:text-left space-y-1">
              <div className="text-xs font-bold text-slate-800 dark:text-white flex items-center justify-center sm:justify-start gap-1.5">
                <Camera className="w-3.5 h-3.5 text-sky-500" />
                <span>Guest Profile Picture (Optional)</span>
              </div>
              <p className="text-[10px] text-slate-400">
                {isDriveConnected
                  ? 'Compressed automatically and backed up to your Google Drive'
                  : 'Connect Google Drive first to upload & save guest photos'}
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <input
                  ref={guestPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleGuestPhotoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handlePickGuestPhoto}
                  disabled={isUploadingPic}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{guestProfilePic ? 'Change Photo' : 'Upload Photo'}</span>
                </button>
                {!isDriveConnected && (
                  <button
                    type="button"
                    disabled={isConnectingDrive}
                    onClick={onOpenDrivePrompt}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    {isConnectingDrive ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Cloud className="w-3.5 h-3.5" />
                    )}
                    <span>Connect Google Drive</span>
                  </button>
                )}
                {guestProfilePic && (
                  <button
                    type="button"
                    onClick={() => setGuestProfilePic(undefined)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Core Contact Details (Preserved Fields) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                {isGroupBooking ? 'Primary Guest Name' : 'Guest Name'} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="e.g. Sarah Nakato"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div>
              <PhoneInputField
                id="input-guest-phone"
                label="Phone Number"
                required
                value={guestPhone}
                onChange={(val) => setGuestPhone(val)}
                placeholder="700 123 456"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                Location / Address
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={guestLocation}
                  onChange={(e) => setGuestLocation(e.target.value)}
                  placeholder="e.g. Kampala, Kololo Plot 12"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                Email Address (Optional)
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="guest@example.com"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                Notes / Remarks (Optional)
              </label>
              <textarea
                rows={2}
                value={guestNotes}
                onChange={(e) => setGuestNotes(e.target.value)}
                placeholder="e.g. Regular VIP guest, prefers morning coffee"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {/* Toggle Visit Information when editing existing profile */}
          {editingGuestId && (
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 pt-1">
              <input
                type="checkbox"
                checked={includeVisitOnSave}
                onChange={(e) => setIncludeVisitOnSave(e.target.checked)}
                className="rounded border-slate-300 text-[#0E6A33]"
              />
              <span>Also log a new visit / booking for this guest</span>
            </label>
          )}

          {/* EXPANDABLE SECTION 1: GUEST VISIT INFORMATION */}
          {includeVisitOnSave && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandVisitSection((prev) => !prev)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs font-black text-slate-800 dark:text-white"
              >
                <span className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-sky-600" />
                  <span>Guest Visit & Booking Information</span>
                </span>
                {expandVisitSection ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {expandVisitSection && (
                <div className="p-3.5 space-y-3 bg-white dark:bg-slate-900">
                  {/* Individual vs Group Booking Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Booking Type
                    </span>
                    <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setIsGroupBooking(false)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                          !isGroupBooking
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Individual Guest
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsGroupBooking(true)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                          isGroupBooking
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Group Booking
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Adults
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={adultsCount}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value) || 1);
                          setAdultsCount(val);
                          setRegOccupantsCount(
                            val + childrenCount + (isGroupBooking ? accompanyingCount : 0)
                          );
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Children
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={childrenCount}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          setChildrenCount(val);
                          setRegOccupantsCount(
                            adultsCount + val + (isGroupBooking ? accompanyingCount : 0)
                          );
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    {isGroupBooking && (
                      <div className="col-span-2 sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          People Accompanying Primary Guest
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={accompanyingCount}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setAccompanyingCount(val);
                            setRegOccupantsCount(adultsCount + childrenCount + val);
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                        />
                      </div>
                    )}
                    <div className={isGroupBooking ? 'col-span-2 sm:col-span-2' : 'col-span-2'}>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Visit Type
                      </label>
                      <select
                        value={visitType}
                        onChange={(e) => setVisitType(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                      >
                        {(isHotel ? HOTEL_VISIT_TYPES : RESTAURANT_BAR_VISIT_TYPES).map((vt) => (
                          <option key={vt} value={vt}>
                            {vt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Reservation / Ref No.
                      </label>
                      <input
                        type="text"
                        value={reservationNumber}
                        onChange={(e) => setReservationNumber(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Arrival Date
                      </label>
                      <input
                        type="date"
                        value={arrivalDate}
                        onChange={(e) => setArrivalDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        {isHotel ? 'Expected Departure & Time' : 'End Date (Optional)'}
                      </label>
                      {isHotel ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="date"
                            min={arrivalDate}
                            value={expectedDepartureDate}
                            onChange={(e) => setExpectedDepartureDate(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                          />
                          <input
                            type="time"
                            value={expectedDepartureTime}
                            onChange={(e) => setExpectedDepartureTime(e.target.value)}
                            title="Checkout Time (auto-checks out when reached)"
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                          />
                        </div>
                      ) : (
                        <input
                          type="date"
                          min={arrivalDate}
                          value={expectedDepartureDate}
                          onChange={(e) => setExpectedDepartureDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                        />
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Initial Visit Status
                      </label>
                      <select
                        value={initialVisitStatus}
                        onChange={(e) =>
                          setInitialVisitStatus(e.target.value as 'Expected' | 'Checked In')
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                      >
                        <option value="Expected">Expected / Reserved</option>
                        {can('checkInGuests') && (
                          <option value="Checked In">Check In Immediately</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Visit Special Notes
                      </label>
                      <input
                        type="text"
                        value={visitSpecialNotes}
                        onChange={(e) => setVisitSpecialNotes(e.target.value)}
                        placeholder="e.g. Late night flight, airport transfer"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* EXPANDABLE SECTION 2: HOTEL ROOM & BED PREFERENCES (Strictly Hotel Only) */}
          {includeVisitOnSave && isHotel && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandRoomSection((prev) => !prev)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs font-black text-slate-800 dark:text-white"
              >
                <span className="flex items-center gap-2">
                  <BedDouble className="w-4 h-4 text-emerald-600" />
                  <span>Room & Bed Preferences (Hotel)</span>
                </span>
                {expandRoomSection ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {expandRoomSection && (
                <div className="p-3.5 space-y-3 bg-white dark:bg-slate-900">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Room Number / Name
                      </label>
                      <input
                        type="text"
                        list="brivu-hotel-rooms-datalist"
                        value={regRoomNumber}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRegRoomNumber(val);
                          const matchedQr = qrRooms.find(
                            (r) => r.name.toLowerCase() === val.trim().toLowerCase()
                          );
                          if (matchedQr?.bedType) {
                            setRegBedPreference(matchedQr.bedType);
                          }
                        }}
                        placeholder="e.g. 101, Suite 4"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                      />
                      <datalist id="brivu-hotel-rooms-datalist">
                        {qrRooms.map((rm) => (
                          <option key={rm.id} value={rm.name} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Room Type
                      </label>
                      <input
                        type="text"
                        value={regRoomType}
                        onChange={(e) => setRegRoomType(e.target.value)}
                        placeholder="e.g. Standard, Deluxe, Executive"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Rooms
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={regRoomsBooked}
                          onChange={(e) =>
                            setRegRoomsBooked(Math.max(1, Number(e.target.value) || 1))
                          }
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Occupants
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={regOccupantsCount}
                          onChange={(e) =>
                            setRegOccupantsCount(Math.max(1, Number(e.target.value) || 1))
                          }
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {regRoomNumber.trim() && (
                    <div
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                        regRoomAvailability.available
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {regRoomAvailability.available ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Room {regRoomNumber} is available for selected dates</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{regRoomAvailability.reason}</span>
                        </>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Bed Preference
                      </label>
                      <select
                        value={regBedPreference}
                        onChange={(e) => setRegBedPreference(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                      >
                        {BED_PREFERENCE_OPTIONS.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Bed Preference Requirement
                      </label>
                      <select
                        value={regBedRequired}
                        onChange={(e) =>
                          setRegBedRequired(e.target.value as 'mandatory' | 'optional')
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                      >
                        <option value="optional">Optional Preference</option>
                        <option value="mandatory">Mandatory Requirement</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* RESTAURANT & BAR TABLE PREFERENCES (Hotel-Only fields strictly hidden) */}
          {includeVisitOnSave && !isHotel && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                Table / Seating Preference
              </label>
              <input
                type="text"
                value={tablePreference}
                onChange={(e) => setTablePreference(e.target.value)}
                placeholder={
                  venueType === 'bar'
                    ? 'e.g. VIP Lounge Booth 2, Patio Bar Table'
                    : 'e.g. Window Table 4, Garden Terrace, Quiet Corner'
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white"
              />
              <div className="flex flex-wrap gap-1.5">
                {(venueType === 'bar'
                  ? ['VIP Lounge', 'Bar Counter', 'Patio Deck', 'Group Booth', 'Live Stage View']
                  : ['Window Table', 'Quiet Corner', 'Outdoor Terrace', 'Family Booth', 'Private Dining']
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTablePreference(preset)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-sky-400"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* EXPANDABLE SECTION 3: INITIAL REQUEST & AMENITIES */}
          {includeVisitOnSave && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandExtrasSection((prev) => !prev)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs font-black text-slate-800 dark:text-white"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-600" />
                  <span>Special Requests & Amenities (Optional)</span>
                </span>
                {expandExtrasSection ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {expandExtrasSection && (
                <div className="p-3.5 space-y-3 bg-white dark:bg-slate-900">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Special Request / Instruction
                      </label>
                      <input
                        type="text"
                        value={regRequestTitle}
                        onChange={(e) => setRegRequestTitle(e.target.value)}
                        placeholder="Type custom request or pick preset below"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Priority
                      </label>
                      <select
                        value={regRequestPriority}
                        onChange={(e) =>
                          setRegRequestPriority(e.target.value as GuestRequestPriority)
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                      >
                        <option value="Normal">Normal</option>
                        <option value="High">High</option>
                        <option value="Urgent">Urgent</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(isHotel
                      ? HOTEL_REQUEST_PRESETS
                      : RESTAURANT_BAR_REQUEST_PRESETS
                    ).map((preset) => (
                      <button
                        key={preset.title}
                        type="button"
                        onClick={() => setRegRequestTitle(preset.title)}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-[10px] font-bold text-slate-700 dark:text-slate-300 transition"
                      >
                        + {preset.title}
                      </button>
                    ))}
                  </div>

                  {isHotel && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                        Quick Amenities to Include
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_AMENITY_PRESETS.map((amenityName) => {
                          const picked = regSelectedAmenities.includes(amenityName);
                          return (
                            <button
                              key={amenityName}
                              type="button"
                              onClick={() =>
                                setRegSelectedAmenities((prev) =>
                                  picked
                                    ? prev.filter((n) => n !== amenityName)
                                    : [...prev, amenityName]
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                                picked
                                  ? 'bg-[#0E6A33] border-[#0E6A33] text-white'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {picked ? '✓ ' : '+ '}
                              {amenityName}
                            </button>
                          );
                        })}
                      </div>

                      {/* Manual Amenity Input */}
                      <div className="pt-1.5 flex items-center gap-2">
                        <input
                          type="text"
                          value={manualAmenityInput}
                          onChange={(e) => setManualAmenityInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (manualAmenityInput.trim()) {
                                const val = manualAmenityInput.trim();
                                if (!regSelectedAmenities.includes(val)) {
                                  setRegSelectedAmenities((prev) => [...prev, val]);
                                }
                                setManualAmenityInput('');
                              }
                            }
                          }}
                          placeholder="Type custom amenity and press Add..."
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (manualAmenityInput.trim()) {
                              const val = manualAmenityInput.trim();
                              if (!regSelectedAmenities.includes(val)) {
                                setRegSelectedAmenities((prev) => [...prev, val]);
                              }
                              setManualAmenityInput('');
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0"
                        >
                          Add Amenity
                        </button>
                      </div>

                      {/* Selected Custom / Manual Amenities Badge List */}
                      {regSelectedAmenities.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {regSelectedAmenities.map((item) => (
                            <span
                              key={item}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold"
                            >
                              <span>{item}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRegSelectedAmenities((prev) => prev.filter((n) => n !== item))
                                }
                                className="hover:text-rose-600"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={resetRegisterForm}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-sm transition flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {editingGuestId
                  ? 'Save Guest Updates'
                  : initialVisitStatus === 'Checked In' && includeVisitOnSave
                    ? 'Register & Check In'
                    : 'Save Guest'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            isHotel
              ? 'Search by guest name, phone, room number, or reservation number...'
              : 'Search by guest name, phone, reservation number, or table note...'
          }
          className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* REQUESTS QUEUE VIEW */}
      {activeFilter === 'requests' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Filter className="w-3.5 h-3.5 text-sky-600" />
              <span>Status:</span>
              <select
                value={requestStatusFilter}
                onChange={(e) =>
                  setRequestStatusFilter(e.target.value as 'all' | GuestRequestStatus)
                }
                className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                <option value="all">All Requests</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
            {can('manageRequests') && (
              <button
                type="button"
                onClick={() => openRequestModal()}
                className="px-3 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Request</span>
              </button>
            )}
          </div>

          {filteredRequestsList.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
              <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-xs font-black text-slate-700 dark:text-slate-200 uppercase">
                No Guest Requests Found
              </div>
              <p className="text-[11px] text-slate-400">
                Log special instructions, dietary preferences, celebration arrangements, or service requests here.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredRequestsList.map((req) => {
                const guest = customers.find((c) => c.id === req.guestId);
                const visit = visits.find((v) => v.id === req.visitId);
                const rm = isHotel && visit ? getRoomForVisit(visit.id) : undefined;
                return (
                  <div
                    key={req.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-slate-900 dark:text-white">
                          {req.title}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold uppercase ${
                            req.priority === 'Urgent'
                              ? 'text-rose-600'
                              : req.priority === 'High'
                                ? 'text-amber-600'
                                : 'text-slate-500'
                          }`}
                        >
                          · {req.priority}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          · {req.category}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        Guest: <strong>{guest?.name || visit?.guestNameSnapshot || 'Guest'}</strong>
                        {rm?.roomNumber ? ` · Room ${rm.roomNumber}` : ''}
                        {visit?.reservationNumber ? ` · ${visit.reservationNumber}` : ''}
                        {req.assignedWorkerName ? ` · Assigned to ${req.assignedWorkerName}` : ''}
                      </div>
                      {req.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {req.description}
                        </p>
                      )}
                      {req.completionNotes && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                          Completion: {req.completionNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {can('manageRequests') ? (
                        <>
                          <select
                            value={req.status}
                            onChange={(e) =>
                              handleUpdateRequestStatus(
                                req,
                                e.target.value as GuestRequestStatus
                              )
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white"
                          >
                            <option value="Pending">Pending</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => openRequestModal(guest, visit, req)}
                            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 text-slate-600 dark:text-slate-300"
                            title="Edit Request"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {canDeleteGuestRecords && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!StorageService.canDeleteRecord('deleteGuests')) {
                                  showToast('Permission required: Delete Guests Records');
                                  return;
                                }
                                showConfirm(
                                  'Delete Request?',
                                  `Remove "${req.title}"?`,
                                  () => {
                                    StorageService.deleteGuestRequest(req.id);
                                    reloadGuestCollections();
                                    showToast('Request deleted');
                                  }
                                );
                              }}
                              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-slate-600 dark:text-slate-300"
                              title="Delete Request"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="text-xs font-bold text-slate-600">{req.status}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : customers.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-dashed border-sky-200 dark:border-slate-800 shadow-xs space-y-2.5">
          <div className="w-12 h-12 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 mx-auto flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
            No Guests Registered Yet
          </h4>
          <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
            Register guests, track check-ins and check-outs, manage special requests, and view repeat guest visit history.
          </p>
          {can('registerGuests') && (
            <button
              type="button"
              onClick={() => setShowRegisterForm(true)}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-sm transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register First Guest</span>
            </button>
          )}
        </div>
      ) : filteredGuestCards.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 text-center border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          No guests match your current filter or search.
        </div>
      ) : (
        /* GUEST DIRECTORY & ACTIVE STAY CARDS */
        <div className="grid grid-cols-1 gap-2.5">
          {filteredGuestCards.map((cust, index) => {
            const gVisits = getGuestVisitsMap.get(cust.id) || [];
            const activeCheckedIn = gVisits.find((v) => v.status === 'Checked In');
            const expectedVisit = gVisits.find((v) => v.status === 'Expected');
            const displayVisit = activeCheckedIn || expectedVisit || gVisits[0];
            const displayRoom =
              isHotel && displayVisit ? getRoomForVisit(displayVisit.id) : undefined;
            const openReqs = requests.filter(
              (r) =>
                r.guestId === cust.id &&
                (r.status === 'Pending' || r.status === 'In Progress')
            );
            const guestAmenitiesCount = amenities.filter(
              (a) => a.guestId === cust.id && a.status !== 'Declined'
            ).length;

            const initials =
              cust.name
                .split(' ')
                .map((p) => p[0])
                .filter(Boolean)
                .slice(0, 2)
                .join('')
                .toUpperCase() || 'G';
            const cleanPhone = (cust.contact || '').replace(/[^\d+]/g, '');

            return (
              <React.Fragment key={cust.id}>
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 shadow-2xs border border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-slate-700 transition space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div
                      onClick={() => setViewingGuest(cust)}
                      className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer"
                    >
                      {cust.profilePic ? (
                        <img
                          src={cust.profilePic}
                          alt={cust.name}
                          className="w-11 h-11 rounded-2xl object-cover ring-2 ring-sky-500/20 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-2xl bg-sky-700 text-white flex items-center justify-center font-black text-xs shrink-0">
                          {initials}
                        </div>
                      )}

                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                            {cust.name}
                          </h4>
                          {displayVisit && (
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${STATUS_BADGE_MAP[displayVisit.status]}`}
                            >
                              {displayVisit.status}
                            </span>
                          )}
                          {gVisits.length > 0 && (
                            <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                              · {gVisits.length} visit{gVisits.length === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold tabular-nums">
                            <Phone className="w-3 h-3" />
                            {cust.contact}
                          </span>
                          {cust.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-emerald-500" />
                              <span className="truncate max-w-[180px]">{cust.location}</span>
                            </span>
                          )}
                          {displayVisit?.reservationNumber && (
                            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {displayVisit.reservationNumber}
                            </span>
                          )}
                        </div>

                        {/* Contextual Visit Info Line (Adapted by Hotel vs Restaurant/Bar) */}
                        {displayVisit && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
                            <span>
                              {displayVisit.adultsCount} adult
                              {displayVisit.adultsCount === 1 ? '' : 's'}
                              {displayVisit.childrenCount > 0
                                ? `, ${displayVisit.childrenCount} child`
                                : ''}
                              {displayVisit.isGroupBooking
                                ? ` · Group (+${displayVisit.accompanyingCount})`
                                : ''}
                            </span>

                            {isHotel && displayRoom && (
                              <span className="font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1">
                                <BedDouble className="w-3.5 h-3.5 text-sky-600" />
                                Room {displayRoom.roomNumber}
                                {displayRoom.bedPreference
                                  ? ` · ${displayRoom.bedPreference}`
                                  : ''}
                              </span>
                            )}

                            {!isHotel && displayVisit.tablePreference && (
                              <span className="font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1">
                                <Utensils className="w-3.5 h-3.5 text-sky-600" />
                                {displayVisit.tablePreference}
                              </span>
                            )}

                            <span>
                              {displayVisit.arrivalDate}
                              {displayVisit.expectedDepartureDate
                                ? ` → ${displayVisit.expectedDepartureDate}${
                                    displayVisit.expectedCheckOutAt
                                      ? ` (${new Date(displayVisit.expectedCheckOutAt).toLocaleTimeString([], {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })})`
                                      : ''
                                  }`
                                : ''}
                            </span>

                            {openReqs.length > 0 && (
                              <span className="text-rose-600 dark:text-rose-400 font-bold">
                                · {openReqs.length} open request{openReqs.length === 1 ? '' : 's'}
                              </span>
                            )}
                            {guestAmenitiesCount > 0 && (
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                · {guestAmenitiesCount} amenit
                                {guestAmenitiesCount === 1 ? 'y' : 'ies'}
                              </span>
                            )}
                          </div>
                        )}

                        {cust.notes && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 italic truncate max-w-xl">
                            Note: {cust.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Quick Guest Card Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100 dark:border-slate-800">
                      {activeCheckedIn ? (
                        can('checkOutGuests') && (
                          <button
                            type="button"
                            onClick={() => openCheckOutModal(activeCheckedIn)}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1"
                          >
                            <LogOut className="w-3 h-3" />
                            <span>Check Out</span>
                          </button>
                        )
                      ) : (
                        can('checkInGuests') && (
                          <button
                            type="button"
                            onClick={() => openCheckInModal(cust, expectedVisit)}
                            className="px-2.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-[11px] font-extrabold inline-flex items-center gap-1"
                          >
                            <LogIn className="w-3 h-3" />
                            <span>Check In</span>
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => setViewingGuest(cust)}
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 hover:text-sky-600 text-slate-600 dark:text-slate-300 transition"
                        title="Open Full Guest Profile & History"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      {can('manageRequests') && (
                        <button
                          type="button"
                          onClick={() => openRequestModal(cust, displayVisit)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 hover:text-sky-600 text-slate-600 dark:text-slate-300 transition"
                          title="Add Special Request"
                        >
                          <ClipboardList className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {can('manageAmenities') && (
                        <button
                          type="button"
                          onClick={() => openAmenityModal(cust, displayVisit)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-600 text-slate-600 dark:text-slate-300 transition"
                          title="Add Guest Amenity"
                        >
                          <Package className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <a
                        href={`tel:${cleanPhone}`}
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-600 text-slate-600 dark:text-slate-300 transition"
                        title="Call Guest"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                      </a>

                      <a
                        href={`https://wa.me/${cleanPhone.replace('+', '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-600 text-slate-600 dark:text-slate-300 transition"
                        title="WhatsApp Guest"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>

                      {can('registerGuests') && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEditGuest(cust)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 hover:text-sky-600 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                            title="Edit Guest Info"
                          >
                            <Edit3 className="w-3 h-3 text-sky-600" />
                            <span>Edit</span>
                          </button>
                          {canDeleteGuestRecords && (
                            <button
                              type="button"
                              onClick={() => handleDeleteGuest(cust)}
                              className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-slate-600 dark:text-slate-300 transition"
                              title="Delete Guest"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {(index + 1) % 6 === 0 && (
                  <div key={`inline-admob-guest-${cust.id}`} className="py-1">
                    <AdMobNativeAd
                      context="inventory"
                      variant="in-feed"
                      unitId={ADMOB_UNITS.NATIVE_ADVANCED}
                    />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* FULL GUEST PROFILE & VISIT HISTORY MODAL */}
      {viewingGuest && (
        <GuestProfileModal
          guest={viewingGuest}
          venueType={venueType}
          currency={currency}
          visits={visits.filter((v) => v.guestId === viewingGuest.id)}
          roomAssignments={roomAssignments.filter((r) => r.guestId === viewingGuest.id)}
          amenities={amenities.filter((a) => a.guestId === viewingGuest.id)}
          requests={requests.filter((q) => q.guestId === viewingGuest.id)}
          canCheckIn={can('checkInGuests')}
          canCheckOut={can('checkOutGuests')}
          canRegister={can('registerGuests')}
          canManageRequests={can('manageRequests')}
          canManageAmenities={can('manageAmenities')}
          onClose={handleCloseViewingProfile}
          onEditGuest={handleOpenEditGuest}
          onStartCheckIn={(g, v) => {
            setViewingGuest(null);
            openCheckInModal(g, v);
          }}
          onStartCheckOut={(v) => {
            setViewingGuest(null);
            openCheckOutModal(v);
          }}
          onAddRequest={(g, v) => {
            setViewingGuest(null);
            openRequestModal(g, v);
          }}
          onAddAmenity={(g, v) => {
            setViewingGuest(null);
            openAmenityModal(g, v);
          }}
          onUpdateRequestStatus={handleUpdateRequestStatus}
          onUpdateAmenityStatus={handleUpdateAmenityStatus}
        />
      )}

      {/* CHECK-IN MODAL */}
      {showCheckInModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <form
            onSubmit={handleConfirmCheckIn}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl animate-scaleUp"
          >
            <div className="p-4 bg-sky-700 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <LogIn className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black">Guest Check-In</h3>
                  <p className="text-[11px] text-sky-100">
                    {isHotel
                      ? 'Assign room, record arrival time & party size'
                      : 'Record guest arrival, party size & table preferences'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckInModal(false)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              {/* Toggle Returning Guest vs New Guest */}
              {can('registerGuests') && (
                <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setCiMode('existing')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                      ciMode === 'existing'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Select Existing Guest
                  </button>
                  <button
                    type="button"
                    onClick={() => setCiMode('new')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                      ciMode === 'new'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Register New Guest
                  </button>
                </div>
              )}

              {ciMode === 'existing' ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={ciGuestSearch}
                    onChange={(e) => setCiGuestSearch(e.target.value)}
                    placeholder="Filter guests by name or phone..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                  <select
                    required
                    value={ciGuestId}
                    onChange={(e) => {
                      const gid = e.target.value;
                      setCiGuestId(gid);
                      const exp = visits.find(
                        (v) => v.guestId === gid && v.status === 'Expected'
                      );
                      setCiVisitId(exp?.id || '');
                      if (exp) {
                        setCiAdults(exp.adultsCount);
                        setCiChildren(exp.childrenCount);
                        setCiIsGroup(exp.isGroupBooking);
                        setCiAccompanying(exp.accompanyingCount);
                        setCiDepartureDate(exp.expectedDepartureDate || '');
                        setCiDepartureTime(toLocalTimeStr(exp.expectedCheckOutAt));
                        setCiTablePreference(exp.tablePreference || '');
                        const rm = getRoomForVisit(exp.id);
                        if (rm) {
                          setCiRoomNumber(rm.roomNumber);
                          setCiRoomType(rm.roomType || 'Standard');
                          setCiRoomsBooked(rm.roomsBooked);
                          setCiBedPreference(rm.bedPreference || 'Double bed');
                          setCiBedRequired(rm.bedPreferenceRequired);
                        }
                      } else {
                        setCiDepartureDate('');
                        setCiDepartureTime('');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    <option value="">-- Choose Guest --</option>
                    {customers
                      .filter((c) => {
                        const q = ciGuestSearch.toLowerCase().trim();
                        if (!q) return true;
                        return (
                          c.name.toLowerCase().includes(q) ||
                          c.contact.toLowerCase().includes(q)
                        );
                      })
                      .map((c) => {
                        const isCurrentlyIn = visits.some(
                          (v) => v.guestId === c.id && v.status === 'Checked In'
                        );
                        const hasExpected = visits.some(
                          (v) => v.guestId === c.id && v.status === 'Expected'
                        );
                        return (
                          <option key={c.id} value={c.id} disabled={isCurrentlyIn}>
                            {c.name} ({c.contact})
                            {isCurrentlyIn
                              ? ' — Already Checked In'
                              : hasExpected
                                ? ' — Expected Reservation'
                                : ''}
                          </option>
                        );
                      })}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Guest Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={ciNewName}
                      onChange={(e) => setCiNewName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                    />
                  </div>
                  <PhoneInputField
                    id="input-checkin-guest-phone"
                    label="Phone Number"
                    required
                    value={ciNewPhone}
                    onChange={(val) => setCiNewPhone(val)}
                    placeholder="700 123 456"
                  />
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Address / Location (Optional)
                    </label>
                    <input
                      type="text"
                      value={ciNewLocation}
                      onChange={(e) => setCiNewLocation(e.target.value)}
                      placeholder="City / town"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Party Size & Group */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Adults
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={ciAdults}
                    onChange={(e) => setCiAdults(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Children
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={ciChildren}
                    onChange={(e) => setCiChildren(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Group Size +
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={ciAccompanying}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      setCiAccompanying(val);
                      setCiIsGroup(val > 0);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Visit Type
                  </label>
                  <select
                    value={ciVisitType}
                    onChange={(e) => setCiVisitType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    {(isHotel ? HOTEL_VISIT_TYPES : RESTAURANT_BAR_VISIT_TYPES).map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                  </select>
                </div>
                {isHotel && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Checkout Date
                      </label>
                      <input
                        type="date"
                        min={todayStr}
                        value={ciDepartureDate}
                        onChange={(e) => setCiDepartureDate(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Checkout Time
                      </label>
                      <input
                        type="time"
                        value={ciDepartureTime}
                        onChange={(e) => setCiDepartureTime(e.target.value)}
                        title="Automatically checks guest out when this time arrives"
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Hotel-only Room Assignment */}
              {isHotel ? (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                    <BedDouble className="w-4 h-4 text-sky-600" />
                    <span>Room & Bed Assignment</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Room Number
                      </label>
                      <input
                        type="text"
                        list="brivu-hotel-rooms-datalist"
                        value={ciRoomNumber}
                        onChange={(e) => setCiRoomNumber(e.target.value)}
                        placeholder="e.g. 204"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        Bed Preference
                      </label>
                      <select
                        value={ciBedPreference}
                        onChange={(e) => setCiBedPreference(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                      >
                        {BED_PREFERENCE_OPTIONS.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {ciRoomNumber.trim() && (
                    <div
                      className={`p-2 rounded-xl border text-[11px] font-bold ${
                        ciRoomAvailability.available
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {ciRoomAvailability.available
                        ? `Room ${ciRoomNumber} is available`
                        : ciRoomAvailability.reason}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Table / Seating Preference
                  </label>
                  <input
                    type="text"
                    value={ciTablePreference}
                    onChange={(e) => setCiTablePreference(e.target.value)}
                    placeholder="e.g. Table 7, VIP Lounge Booth"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Special Requests / Arrival Note (Optional)
                </label>
                <input
                  type="text"
                  value={ciSpecialRequest}
                  onChange={(e) => setCiSpecialRequest(e.target.value)}
                  placeholder="e.g. Food allergy alert, late checkout, birthday setup"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCheckInModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isHotel && Boolean(ciRoomNumber.trim()) && !ciRoomAvailability.available}
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] disabled:opacity-45 text-white text-xs font-extrabold flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirm Check-In</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CHECK-OUT MODAL */}
      {showCheckOutModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <form
            onSubmit={handleConfirmCheckOut}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl animate-scaleUp"
          >
            <div className="p-4 bg-amber-500 text-slate-950 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LogOut className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-black">Guest Check-Out</h3>
                  <p className="text-[11px] font-semibold text-slate-900/80">
                    Record departure time, stay duration & any charges
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckOutModal(false)}
                className="p-1.5 rounded-xl bg-black/10 hover:bg-black/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Select Checked-In Guest *
                </label>
                <select
                  required
                  value={coVisitId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setCoVisitId(nextId);
                    const vAms = amenities.filter(
                      (a) => a.visitId === nextId && a.status !== 'Declined'
                    );
                    const total = vAms.reduce(
                      (sum, a) => sum + (Number(a.totalCharge) || 0),
                      0
                    );
                    setCoCharges(total > 0 ? String(total) : '');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  {checkedInVisits.map((v) => {
                    const rm = isHotel ? getRoomForVisit(v.id) : undefined;
                    return (
                      <option key={v.id} value={v.id}>
                        {v.guestNameSnapshot}
                        {rm?.roomNumber ? ` — Room ${rm.roomNumber}` : ''} ({v.reservationNumber})
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedCoVisit && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Checked In:</span>
                    <span className="font-bold text-slate-800 dark:text-white">
                      {selectedCoVisit.actualCheckInAt
                        ? new Date(selectedCoVisit.actualCheckInAt).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : selectedCoVisit.arrivalDate}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Calculated Duration:</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {calculateStayDurationLabel(
                        selectedCoVisit.actualCheckInAt,
                        new Date().toISOString(),
                        selectedCoVisit.arrivalDate,
                        todayStr,
                        isHotel
                      )}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Additional Services / Outstanding Charges ({currency}) — Optional
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={coCharges}
                  onChange={(e) => setCoCharges(e.target.value)}
                  placeholder="0 (leave blank if fully settled)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Charge / Departure Notes (Optional)
                </label>
                <input
                  type="text"
                  value={coChargeNotes}
                  onChange={(e) => setCoChargeNotes(e.target.value)}
                  placeholder="e.g. Laundry + minibar settled by cash"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCheckOutModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Complete Check-Out</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* GUEST REQUESTS MODAL */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <form
            onSubmit={handleSaveRequest}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl animate-scaleUp"
          >
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-sky-400" />
                <h3 className="text-sm font-black">
                  {editingRequestId ? 'Edit Guest Request' : 'Log Guest Request / Instruction'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Guest *
                  </label>
                  <select
                    required
                    value={reqGuestId}
                    onChange={(e) => {
                      const gid = e.target.value;
                      setReqGuestId(gid);
                      const vList = getGuestVisitsMap.get(gid) || [];
                      setReqVisitId(
                        (vList.find((v) => v.status === 'Checked In') || vList[0])?.id ||
                          ''
                      );
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="">-- Select Guest --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.contact})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Related Visit (Optional)
                  </label>
                  <select
                    value={reqVisitId}
                    onChange={(e) => setReqVisitId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="">Profile-wide / General</option>
                    {(getGuestVisitsMap.get(reqGuestId) || []).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.reservationNumber} · {v.status} ({v.arrivalDate})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Request Title *
                </label>
                <input
                  type="text"
                  required
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  placeholder="Enter custom request or tap a preset below"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {(isHotel
                    ? HOTEL_REQUEST_PRESETS
                    : RESTAURANT_BAR_REQUEST_PRESETS
                  ).map((p) => (
                    <button
                      key={p.title}
                      type="button"
                      onClick={() => {
                        setReqTitle(p.title);
                        setReqCategory(p.category);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-sky-950/60 text-[10px] font-bold text-slate-700 dark:text-slate-200 transition"
                    >
                      {p.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={reqCategory}
                    onChange={(e) => setReqCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={reqPriority}
                    onChange={(e) =>
                      setReqPriority(e.target.value as GuestRequestPriority)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Assign Staff
                  </label>
                  <select
                    value={reqAssignedWorkerId}
                    onChange={(e) => setReqAssignedWorkerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="">Unassigned</option>
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Description / Details
                </label>
                <textarea
                  rows={2}
                  value={reqDescription}
                  onChange={(e) => setReqDescription(e.target.value)}
                  placeholder="Specific instructions for staff..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              {editingRequestId && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Completion Notes
                  </label>
                  <input
                    type="text"
                    value={reqCompletionNotes}
                    onChange={(e) => setReqCompletionNotes(e.target.value)}
                    placeholder="e.g. Delivered and confirmed with guest"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{editingRequestId ? 'Update Request' : 'Save Request'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* GUEST AMENITIES MODAL */}
      {showAmenityModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <form
            onSubmit={handleSaveSelectedAmenities}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl animate-scaleUp"
          >
            <div className="p-4 bg-emerald-800 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-emerald-300" />
                <div>
                  <h3 className="text-sm font-black">Guest Amenities Management</h3>
                  <p className="text-[11px] text-emerald-100">
                    Select multiple amenities per stay. Pricing is optional (no charge unless set).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAmenityModal(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Guest *
                  </label>
                  <select
                    required
                    value={amGuestId}
                    onChange={(e) => {
                      const gid = e.target.value;
                      setAmGuestId(gid);
                      const vList = getGuestVisitsMap.get(gid) || [];
                      setAmVisitId(
                        (vList.find((v) => v.status === 'Checked In') || vList[0])?.id ||
                          ''
                      );
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="">-- Select Guest --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.contact})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Assign Staff Member
                  </label>
                  <select
                    value={amAssignedWorkerId}
                    onChange={(e) => setAmAssignedWorkerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                  >
                    <option value="">Unassigned</option>
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Amenity Catalog Selection Grid with Optional Price Editor */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Amenities Catalog (Tap + to select quantity)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {amenityCatalog.map((item) => {
                    const qty = amQuantities[item.id] || 0;
                    const hasPrice = item.defaultPrice && item.defaultPrice > 0;
                    const isEditingPrice = editingPriceItemId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`p-2.5 rounded-xl border transition space-y-1.5 ${
                          qty > 0
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700'
                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {hasPrice
                                ? `${currency} ${item.defaultPrice!.toLocaleString()} / unit`
                                : 'Complimentary (no auto-charge)'}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setAmQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: Math.max(0, (prev[item.id] || 0) - 1),
                                }))
                              }
                              className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black"
                            >
                              -
                            </button>
                            <span className="w-6 text-center text-xs font-black tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setAmQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: (prev[item.id] || 0) + 1,
                                }))
                              }
                              className="w-7 h-7 rounded-lg bg-[#0E6A33] text-white text-xs font-black"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {isEditingPrice ? (
                          <div className="flex items-center gap-1.5 pt-1">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={editingPriceValue}
                              onChange={(e) => setEditingPriceValue(e.target.value)}
                              placeholder={`Price (${currency}, 0=free)`}
                              className="flex-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveCatalogPrice(item)}
                              className="px-2 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPriceItemId(item.id);
                              setEditingPriceValue(
                                hasPrice ? String(item.defaultPrice) : ''
                              );
                            }}
                            className="text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                          >
                            {hasPrice ? 'Edit optional price' : 'Set optional price'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Add Custom Amenity */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  Add Custom Amenity
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newCustomAmenityName}
                    onChange={(e) => setNewCustomAmenityName(e.target.value)}
                    placeholder="e.g. Electric kettle, Iron & board"
                    className="flex-1 min-w-[140px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={newCustomAmenityPrice}
                    onChange={(e) => setNewCustomAmenityPrice(e.target.value)}
                    placeholder={`Opt. Price (${currency})`}
                    className="w-28 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomCatalogAmenity}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold"
                  >
                    + Add
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Delivery / Staff Note (Optional)
                </label>
                <input
                  type="text"
                  value={amNotes}
                  onChange={(e) => setAmNotes(e.target.value)}
                  placeholder="e.g. Deliver before 8:00 PM"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              {/* Recent Amenities for Selected Guest */}
              {amGuestId &&
                amenities.filter((a) => a.guestId === amGuestId).length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">
                      Logged Amenities for Selected Guest
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {amenities
                        .filter((a) => a.guestId === amGuestId)
                        .map((am) => (
                          <div
                            key={am.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs"
                          >
                            <span className="font-bold truncate">
                              {am.amenityName} × {am.quantity}
                              {Number(am.totalCharge) > 0
                                ? ` (${currency} ${Number(am.totalCharge).toLocaleString()})`
                                : ''}
                            </span>
                            <select
                              value={am.status}
                              onChange={(e) =>
                                handleUpdateAmenityStatus(
                                  am,
                                  e.target.value as GuestAmenityStatus
                                )
                              }
                              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                            >
                              <option value="Requested">Requested</option>
                              <option value="Approved">Approved</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Completed">Completed</option>
                              <option value="Declined">Declined</option>
                            </select>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowAmenityModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Log Selected Amenities</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
