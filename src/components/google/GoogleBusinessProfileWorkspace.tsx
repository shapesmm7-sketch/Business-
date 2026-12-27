import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  Calendar,
  ChevronDown,
  Clock,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  ListChecks,
  Loader2,
  MapPin,
  Megaphone,
  MessageSquare,
  Package,
  Pencil,
  Phone,
  Plus,
  PlusCircle,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  TrendingUp,
  UserCircle2,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { IntegrationsService } from '../../services/integrationsService';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';
import { GbpMediaUploadField } from './GbpMediaUploadField';

interface GbpAccountItem {
  name: string;
  accountName: string;
  type?: string;
}

interface RegularHourPeriod {
  openDay: string;
  openTime?: { hours?: number; minutes?: number };
  closeDay?: string;
  closeTime?: { hours?: number; minutes?: number };
}

interface StorefrontAddress {
  regionCode?: string;
  administrativeArea?: string;
  locality?: string;
  postalCode?: string;
  addressLines?: string[];
}

interface RawServiceItem {
  structuredServiceItem?: {
    serviceTypeId?: string;
    description?: string;
  };
  freeFormServiceItem?: {
    category?: string;
    label?: {
      displayName?: string;
      description?: string;
    };
  };
  price?: {
    currencyCode?: string;
    units?: string | number;
    nanos?: number;
  };
  isOffered?: boolean;
}

interface BusinessLocationItem {
  accountName: string;
  accountDisplayName?: string;
  name: string;
  title: string;
  storeCode?: string;
  websiteUri?: string;
  primaryPhone?: string;
  additionalPhones?: string[];
  address?: string;
  storefrontAddress?: StorefrontAddress;
  serviceAreaPlaces?: string[];
  primaryCategory?: string;
  primaryCategoryId?: string;
  description?: string;
  regularHours?: { periods?: RegularHourPeriod[] };
  openStatus?: string;
  labels?: string[];
  serviceItems?: RawServiceItem[];
  mapsUri?: string;
  newReviewUri?: string;
}

interface ReviewItem {
  reviewId: string;
  name: string;
  reviewerName: string;
  starRating: string;
  comment: string;
  createTime: string;
  replyComment?: string;
  replyUpdateTime?: string;
}

interface GbpPostItem {
  name: string;
  topicType: string;
  summary: string;
  state: string;
  createTime: string;
  searchUrl?: string;
  mediaUrl?: string;
  callToAction?: { actionType?: string; url?: string };
  event?: { title?: string };
  offer?: { couponCode?: string; redeemOnlineUrl?: string };
}

interface GbpMediaItem {
  name: string;
  mediaFormat: string;
  category: string;
  googleUrl: string;
  createTime?: string;
}

interface GbpInsights {
  totalViews: number;
  searchViews: number;
  mapsViews: number;
  websiteClicks: number;
  callClicks: number;
  directionRequests: number;
}

interface DayHoursState {
  day: string;
  label: string;
  open: boolean;
  openTime: string;
  closeTime: string;
}

type GbpView =
  | 'home'
  | 'edit-profile'
  | 'advertise'
  | 'reviews'
  | 'photos'
  | 'hours'
  | 'services'
  | 'add-offer'
  | 'add-event'
  | 'add-update'
  | 'logo'
  | 'cover'
  | 'posts'
  | 'performance'
  | 'products'
  | 'accounts';

const DAYS_OF_WEEK: Array<{ day: string; label: string }> = [
  { day: 'MONDAY', label: 'Monday' },
  { day: 'TUESDAY', label: 'Tuesday' },
  { day: 'WEDNESDAY', label: 'Wednesday' },
  { day: 'THURSDAY', label: 'Thursday' },
  { day: 'FRIDAY', label: 'Friday' },
  { day: 'SATURDAY', label: 'Saturday' },
  { day: 'SUNDAY', label: 'Sunday' },
];

const STAR_MAP: Record<string, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

const PHOTO_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'EXTERIOR', label: 'Exterior' },
  { id: 'INTERIOR', label: 'Interior' },
  { id: 'PRODUCT', label: 'Product' },
  { id: 'AT_WORK', label: 'At work' },
  { id: 'TEAMS', label: 'Team' },
  { id: 'LOGO', label: 'Logo' },
  { id: 'COVER', label: 'Cover' },
  { id: 'ADDITIONAL', label: 'General' },
];

function pad2(n: number): string {
  return String(Math.max(0, Math.min(59, Math.floor(n)))).padStart(2, '0');
}

function buildWeekHours(periods?: RegularHourPeriod[]): DayHoursState[] {
  return DAYS_OF_WEEK.map(({ day, label }) => {
    const match = (periods || []).find((p) => p.openDay === day);
    if (!match) {
      return { day, label, open: false, openTime: '08:00', closeTime: '18:00' };
    }
    const oh = Number(match.openTime?.hours ?? 8);
    const om = Number(match.openTime?.minutes ?? 0);
    const ch = Number(match.closeTime?.hours ?? 18);
    const cm = Number(match.closeTime?.minutes ?? 0);
    return {
      day,
      label,
      open: true,
      openTime: `${pad2(oh)}:${pad2(om)}`,
      closeTime: `${pad2(ch)}:${pad2(cm)}`,
    };
  });
}

function parseTimeStr(val: string, fallbackHour: number): { hours: number; minutes: number } {
  const [h, m] = String(val || '').split(':').map((x) => Number(x));
  if (Number.isFinite(h) && h >= 0 && h <= 24) {
    return { hours: h, minutes: Number.isFinite(m) && m >= 0 && m < 60 ? m : 0 };
  }
  return { hours: fallbackHour, minutes: 0 };
}

function isSafeHttpUrl(raw?: string): boolean {
  return Boolean(raw && /^https?:\/\/[^\s]+$/i.test(raw.trim()));
}

function formatServiceTypeLabel(id?: string): string {
  if (!id) return 'Service';
  return id
    .replace(/^job_type_id:/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const GoogleBusinessProfileWorkspace: React.FC<GoogleWorkspaceProps> = ({
  business,
  connection,
  onBack,
  onRefreshStatus,
  onBanner,
  onOAuthConnect,
  onDisconnect,
  isConnecting,
  onOpenService,
}) => {
  const initialAccounts: GbpAccountItem[] = Array.isArray(connection?.lastSummary?.accounts)
    ? connection.lastSummary.accounts
    : [];
  const initialLocations: BusinessLocationItem[] = Array.isArray(connection?.lastSummary?.locations)
    ? connection.lastSummary.locations
    : [];

  const [accounts, setAccounts] = useState<GbpAccountItem[]>(initialAccounts);
  const [locations, setLocations] = useState<BusinessLocationItem[]>(initialLocations);
  const [selectedLocName, setSelectedLocName] = useState<string>(initialLocations[0]?.name || '');
  const selectedLoc = locations.find((l) => l.name === selectedLocName) || locations[0];

  const isConnected = Boolean(connection?.connected);
  const [activeView, setActiveView] = useState<GbpView>(
    initialLocations.length > 0 ? 'home' : 'accounts'
  );
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const autoFetchedRef = useRef(false);
  const loadedMediaForRef = useRef<string>('');
  const loadedPostsForRef = useRef<string>('');
  const loadedReviewsForRef = useRef<string>('');
  const loadedPerfForRef = useRef<string>('');

  // Profile Info Editing state
  const [editTitle, setEditTitle] = useState<string>(selectedLoc?.title || '');
  const [editStoreCode, setEditStoreCode] = useState<string>(selectedLoc?.storeCode || '');
  const [editCategoryId, setEditCategoryId] = useState<string>(selectedLoc?.primaryCategoryId || '');
  const [editCategoryLabel, setEditCategoryLabel] = useState<string>(selectedLoc?.primaryCategory || '');
  const [editPhone, setEditPhone] = useState<string>(selectedLoc?.primaryPhone || '');
  const [editAdditionalPhone, setEditAdditionalPhone] = useState<string>(
    selectedLoc?.additionalPhones?.[0] || ''
  );
  const [editWebsite, setEditWebsite] = useState<string>(selectedLoc?.websiteUri || '');
  const [editDescription, setEditDescription] = useState<string>(selectedLoc?.description || '');
  const [editAddressLine, setEditAddressLine] = useState<string>(
    selectedLoc?.storefrontAddress?.addressLines?.[0] || ''
  );
  const [editLocality, setEditLocality] = useState<string>(
    selectedLoc?.storefrontAddress?.locality || ''
  );
  const [editAdminArea, setEditAdminArea] = useState<string>(
    selectedLoc?.storefrontAddress?.administrativeArea || ''
  );
  const [editPostalCode, setEditPostalCode] = useState<string>(
    selectedLoc?.storefrontAddress?.postalCode || ''
  );
  const [editRegionCode, setEditRegionCode] = useState<string>(
    selectedLoc?.storefrontAddress?.regionCode || 'UG'
  );
  const [editServiceAreasText, setEditServiceAreasText] = useState<string>(
    (selectedLoc?.serviceAreaPlaces || []).join(', ')
  );
  const [editOpenStatus, setEditOpenStatus] = useState<string>(selectedLoc?.openStatus || 'OPEN');
  const [editLabelsText, setEditLabelsText] = useState<string>((selectedLoc?.labels || []).join(', '));
  const [editHours, setEditHours] = useState<DayHoursState[]>(() =>
    buildWeekHours(selectedLoc?.regularHours?.periods)
  );

  // Services Editing state
  const [serviceItems, setServiceItems] = useState<RawServiceItem[]>(
    Array.isArray(selectedLoc?.serviceItems) ? selectedLoc.serviceItems : []
  );
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcDesc, setNewSvcDesc] = useState('');
  const [newSvcPrice, setNewSvcPrice] = useState('');

  // Category search helper
  const [catQuery, setCatQuery] = useState('');
  const [catOptions, setCatOptions] = useState<Array<{ name: string; displayName: string }>>([]);

  // Posts & Composer state
  const inventoryProducts = useMemo(() => StorageService.getInventoryProducts(), []);
  const [posts, setPosts] = useState<GbpPostItem[]>([]);
  const [postTopic, setPostTopic] = useState<'STANDARD' | 'OFFER' | 'EVENT'>('STANDARD');
  const [postSummary, setPostSummary] = useState('');
  const [postPhotoUrl, setPostPhotoUrl] = useState('');
  const [postCtaType, setPostCtaType] = useState<string>('LEARN_MORE');
  const [postCtaUrl, setPostCtaUrl] = useState<string>(business.website || '');
  const [postEventTitle, setPostEventTitle] = useState('');
  const [postStartDate, setPostStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [postEndDate, setPostEndDate] = useState(() =>
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  );
  const [postCoupon, setPostCoupon] = useState('');
  const [postTerms, setPostTerms] = useState('');

  // Photos / Media / Logo / Cover state
  const [mediaItems, setMediaItems] = useState<GbpMediaItem[]>([]);
  const [photoFilter, setPhotoFilter] = useState<string>('ALL');
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaCategory, setNewMediaCategory] = useState('EXTERIOR');
  const [logoUploadUrl, setLogoUploadUrl] = useState('');
  const [coverUploadUrl, setCoverUploadUrl] = useState('');

  // Reviews & Insights state
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [reviewsMeta, setReviewsMeta] = useState<{ avg: number; total: number } | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [insights, setInsights] = useState<GbpInsights | null>(null);

  // Create New Google Business Profile state
  const [createAccountName, setCreateAccountName] = useState<string>(initialAccounts[0]?.name || '');
  const [newTitle, setNewTitle] = useState(business.name || '');
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [newCatQuery, setNewCatQuery] = useState((business.businessType || '').replace(/_/g, ' '));
  const [newCatOptions, setNewCatOptions] = useState<Array<{ name: string; displayName: string }>>([]);
  const [newPhone, setNewPhone] = useState(business.phone || '');
  const [newWebsite, setNewWebsite] = useState(business.website || '');
  const [newAddressLine, setNewAddressLine] = useState(business.address || '');
  const [newLocality, setNewLocality] = useState('Kampala');
  const [newRegionCode, setNewRegionCode] = useState(business.countryCode || 'UG');
  const [newDescription, setNewDescription] = useState(business.description || '');

  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>(() =>
    initialLocations.length === 0 && typeof connection?.lastSummary?.locationError === 'string'
      ? connection.lastSummary.locationError
      : ''
  );

  const selectLocation = (loc: BusinessLocationItem) => {
    setSelectedLocName(loc.name);
    setShowProfileMenu(false);
    setEditTitle(loc.title || '');
    setEditStoreCode(loc.storeCode || '');
    setEditCategoryId(loc.primaryCategoryId || '');
    setEditCategoryLabel(loc.primaryCategory || '');
    setEditPhone(loc.primaryPhone || '');
    setEditAdditionalPhone(loc.additionalPhones?.[0] || '');
    setEditWebsite(loc.websiteUri || '');
    setEditDescription(loc.description || '');
    setEditAddressLine(loc.storefrontAddress?.addressLines?.[0] || '');
    setEditLocality(loc.storefrontAddress?.locality || '');
    setEditAdminArea(loc.storefrontAddress?.administrativeArea || '');
    setEditPostalCode(loc.storefrontAddress?.postalCode || '');
    setEditRegionCode(loc.storefrontAddress?.regionCode || 'UG');
    setEditServiceAreasText((loc.serviceAreaPlaces || []).join(', '));
    setEditOpenStatus(loc.openStatus || 'OPEN');
    setEditLabelsText((loc.labels || []).join(', '));
    setEditHours(buildWeekHours(loc.regularHours?.periods));
    setServiceItems(Array.isArray(loc.serviceItems) ? loc.serviceItems : []);
    setPostCtaUrl(loc.websiteUri || business.website || '');
    setPosts([]);
    setMediaItems([]);
    setReviews([]);
    setReviewsMeta(null);
    setInsights(null);
    loadedMediaForRef.current = '';
    loadedPostsForRef.current = '';
    loadedReviewsForRef.current = '';
    loadedPerfForRef.current = '';
  };

  useEffect(() => {
    const nextAccs: GbpAccountItem[] = Array.isArray(connection?.lastSummary?.accounts)
      ? connection.lastSummary.accounts
      : [];
    const nextLocs: BusinessLocationItem[] = Array.isArray(connection?.lastSummary?.locations)
      ? connection.lastSummary.locations
      : [];
    const nextLocErr =
      typeof connection?.lastSummary?.locationError === 'string'
        ? connection.lastSummary.locationError
        : '';
    if (nextAccs.length > 0) {
      setAccounts(nextAccs);
      if (!createAccountName) setCreateAccountName(nextAccs[0].name);
    }
    if (nextLocs.length > 0) {
      setLocations(nextLocs);
      setErrorMsg('');
      if (!selectedLocName) {
        selectLocation(nextLocs[0]);
        setActiveView('home');
      }
    } else if (nextLocErr) {
      setErrorMsg(nextLocErr);
    }
    if (!connection?.connected) {
      autoFetchedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    connection?.connected,
    connection?.lastSummary?.locations,
    connection?.lastSummary?.accounts,
    connection?.lastSummary?.locationError,
  ]);

  const handleLoadLocations = async (silent = false) => {
    setBusy('load');
    if (!silent) setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'fetch');
    setBusy(null);
    if (res.ok && res.result) {
      const accs: GbpAccountItem[] = Array.isArray(res.result.accounts) ? res.result.accounts : [];
      const locs: BusinessLocationItem[] = Array.isArray(res.result.locations)
        ? res.result.locations
        : [];
      const locErr =
        typeof res.result.locationError === 'string' ? res.result.locationError.trim() : '';
      setAccounts(accs);
      if (accs[0] && !createAccountName) setCreateAccountName(accs[0].name);
      setLocations(locs);
      if (locs[0]) {
        const keep = locs.find((l) => l.name === selectedLocName) || locs[0];
        selectLocation(keep);
        if (activeView === 'accounts') setActiveView('home');
        setErrorMsg('');
      } else if (locErr) {
        setErrorMsg(locErr);
      } else {
        setErrorMsg('');
      }
      await onRefreshStatus();
      if (!silent) {
        if (locs.length > 0) {
          onBanner('success', `Synced ${locs.length} Google Business Profile location(s).`);
        } else if (locErr) {
          onBanner('error', locErr);
        } else if (accs.length > 0) {
          onBanner(
            'info',
            `Connected to ${accs.length} Google account(s), but Google returned 0 locations yet.`
          );
        } else {
          onBanner(
            'info',
            'Connected to Google. No business locations found yet — you can create a new one below.'
          );
        }
      }
    } else {
      setErrorMsg(res.error || 'Could not load Business Profile locations.');
    }
  };

  useEffect(() => {
    if (isConnected && locations.length === 0 && !autoFetchedRef.current) {
      autoFetchedRef.current = true;
      void handleLoadLocations(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected]);

  const handleLoadMedia = async (silent = false) => {
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    if (!silent) {
      setBusy('media');
      setErrorMsg('');
    }
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'media', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
    });
    if (!silent) setBusy(null);
    if (res.ok && res.result) {
      setMediaItems(Array.isArray(res.result.mediaItems) ? res.result.mediaItems : []);
      loadedMediaForRef.current = selectedLoc.name;
    } else if (!silent) {
      setErrorMsg(res.error || 'Could not load profile photos.');
    }
  };

  const handleLoadPosts = async (silent = false) => {
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    if (!silent) {
      setBusy('posts');
      setErrorMsg('');
    }
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'posts', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
    });
    if (!silent) setBusy(null);
    if (res.ok && res.result) {
      setPosts(Array.isArray(res.result.posts) ? res.result.posts : []);
      loadedPostsForRef.current = selectedLoc.name;
    } else if (!silent) {
      setErrorMsg(res.error || 'Could not load Google Posts.');
    }
  };

  const handleLoadReviews = async (silent = false) => {
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    if (!silent) {
      setBusy('reviews');
      setErrorMsg('');
    }
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'reviews', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
    });
    if (!silent) setBusy(null);
    if (res.ok && res.result) {
      setReviews(Array.isArray(res.result.reviews) ? res.result.reviews : []);
      setReviewsMeta({
        avg: Number(res.result.averageRating || 0),
        total: Number(res.result.totalReviewCount || 0),
      });
      loadedReviewsForRef.current = selectedLoc.name;
    } else if (!silent) {
      setErrorMsg(res.error || 'Could not load customer reviews.');
    }
  };

  const handleLoadPerformance = async (silent = false) => {
    if (!selectedLoc?.name) return;
    if (!silent) {
      setBusy('perf');
      setErrorMsg('');
    }
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'performance', {
      locationName: selectedLoc.name,
    });
    if (!silent) setBusy(null);
    if (res.ok && res.result?.insights) {
      setInsights(res.result.insights);
      loadedPerfForRef.current = selectedLoc.name;
    } else if (!silent) {
      setErrorMsg(res.error || 'Could not load profile performance.');
    }
  };

  // Auto-load live media when a location is selected (powers Logo, Cover photo, Photos, Profile strength)
  useEffect(() => {
    if (!isConnected || !selectedLoc?.name || !selectedLoc?.accountName) return;
    if (loadedMediaForRef.current !== selectedLoc.name) {
      void handleLoadMedia(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected, selectedLoc?.name]);

  // Auto-load view data when opening a section directly (just like Google Business Profile!)
  useEffect(() => {
    if (!isConnected || !selectedLoc?.name || !selectedLoc?.accountName) return;
    if (activeView === 'posts' && loadedPostsForRef.current !== selectedLoc.name) {
      void handleLoadPosts(true);
    }
    if (activeView === 'reviews' && loadedReviewsForRef.current !== selectedLoc.name) {
      void handleLoadReviews(true);
    }
    if (activeView === 'performance' && loadedPerfForRef.current !== selectedLoc.name) {
      void handleLoadPerformance(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, isConnected, selectedLoc?.name]);

  const currentLogo = useMemo(
    () => mediaItems.find((m) => m.category === 'LOGO'),
    [mediaItems]
  );
  const currentCover = useMemo(
    () => mediaItems.find((m) => m.category === 'COVER'),
    [mediaItems]
  );

  // Real profile strength calculation based on Google Business Profile completeness
  const profileStrength = useMemo(() => {
    if (!selectedLoc) return { score: 0, missing: [] as Array<{ label: string; view: GbpView }> };
    const checks: Array<{ ok: boolean; label: string; view: GbpView }> = [
      { ok: Boolean(selectedLoc.primaryCategory), label: 'Category', view: 'edit-profile' },
      { ok: Boolean(selectedLoc.description && selectedLoc.description.length > 20), label: 'Description', view: 'edit-profile' },
      { ok: Boolean(selectedLoc.primaryPhone), label: 'Phone number', view: 'edit-profile' },
      { ok: Boolean(selectedLoc.websiteUri), label: 'Website', view: 'edit-profile' },
      { ok: Boolean(selectedLoc.address), label: 'Location / Service area', view: 'edit-profile' },
      { ok: Boolean(selectedLoc.regularHours?.periods?.length), label: 'Opening hours', view: 'hours' },
      { ok: Boolean(currentLogo), label: 'Logo', view: 'logo' },
      { ok: Boolean(currentCover), label: 'Cover photo', view: 'cover' },
      { ok: mediaItems.length >= 2, label: 'Photos', view: 'photos' },
      { ok: serviceItems.length > 0, label: 'Services', view: 'services' },
    ];
    const done = checks.filter((c) => c.ok).length;
    return {
      score: Math.round((done / checks.length) * 100),
      missing: checks.filter((c) => !c.ok).map(({ label, view }) => ({ label, view })),
    };
  }, [selectedLoc, currentLogo, currentCover, mediaItems.length, serviceItems.length]);

  const openSection = (view: GbpView) => {
    setErrorMsg('');
    setShowProfileMenu(false);
    if (view === 'add-update') {
      setPostTopic('STANDARD');
    } else if (view === 'add-offer') {
      setPostTopic('OFFER');
    } else if (view === 'add-event') {
      setPostTopic('EVENT');
    } else if (view === 'photos') {
      setPhotoFilter('ALL');
    }
    setActiveView(view);
  };

  const handleSearchCategories = async (mode: 'edit' | 'create') => {
    const q = (mode === 'edit' ? catQuery : newCatQuery).trim();
    const region = (mode === 'edit' ? editRegionCode : newRegionCode).trim() || 'UG';
    if (q.length < 2) {
      setErrorMsg('Enter at least 2 characters to search Google Business categories.');
      return;
    }
    setBusy(`cat:${mode}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'search_categories', {
      query: q,
      regionCode: region,
    });
    setBusy(null);
    if (res.ok && res.result) {
      const list = Array.isArray(res.result.categories) ? res.result.categories : [];
      if (mode === 'edit') setCatOptions(list);
      else setNewCatOptions(list);
      if (list.length === 0) {
        setErrorMsg(`No Google category matched "${q}". Try a broader word like Shop, Studio, or Salon.`);
      }
    } else {
      setErrorMsg(res.error || 'Category search failed.');
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected) {
      void onOAuthConnect();
      return;
    }
    if (!newTitle.trim() || !newCategoryId) {
      setErrorMsg('Enter your business name and search/pick a Google Business category.');
      return;
    }
    setBusy('create-loc');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'create_location', {
      accountName: createAccountName || accounts[0]?.name || undefined,
      title: newTitle.trim(),
      primaryCategoryId: newCategoryId,
      primaryPhone: newPhone.trim() || undefined,
      websiteUri: newWebsite.trim() || undefined,
      addressLine: newAddressLine.trim() || undefined,
      locality: newLocality.trim() || undefined,
      regionCode: newRegionCode.trim() || 'UG',
      description: newDescription.trim() || undefined,
    });
    setBusy(null);
    if (res.ok && res.result) {
      const locs: BusinessLocationItem[] = Array.isArray(res.result.locations)
        ? res.result.locations
        : [];
      setLocations(locs);
      const newest = locs[locs.length - 1] || locs[0];
      if (newest) selectLocation(newest);
      await onRefreshStatus();
      onBanner('success', `Google Business Profile "${newTitle.trim()}" created!`);
      setActiveView('home');
    } else {
      setErrorMsg(res.error || 'Could not create Google Business Profile.');
    }
  };

  const handleUpdateProfileInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc) return;
    setBusy('update-profile');
    setErrorMsg('');
    const labels = editLabelsText
      .split(',')
      .map((l) => l.trim())
      .filter(Boolean);
    const serviceAreaPlaces = editServiceAreasText
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    const payload: Record<string, any> = {
      locationName: selectedLoc.name,
      title: editTitle.trim() || undefined,
      storeCode: editStoreCode.trim(),
      primaryCategoryId: editCategoryId || undefined,
      primaryPhone: editPhone.trim() || undefined,
      additionalPhones: editAdditionalPhone.trim() ? [editAdditionalPhone.trim()] : [],
      websiteUri: editWebsite.trim() || undefined,
      description: editDescription,
      openStatus: editOpenStatus,
      labels,
    };

    if (editAddressLine.trim() || editLocality.trim()) {
      payload.storefrontAddress = {
        regionCode: editRegionCode.trim() || 'UG',
        addressLines: editAddressLine.trim() ? [editAddressLine.trim()] : [],
        locality: editLocality.trim(),
        administrativeArea: editAdminArea.trim(),
        postalCode: editPostalCode.trim(),
      };
    }
    if (serviceAreaPlaces.length > 0) {
      payload.serviceAreaPlaces = serviceAreaPlaces;
      payload.showStorefrontAddress = Boolean(editAddressLine.trim());
    }

    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'update_location', payload);
    setBusy(null);
    if (res.ok) {
      if (Array.isArray(res.result?.locations)) {
        setLocations(res.result.locations);
      }
      await onRefreshStatus();
      onBanner('success', 'Business profile details updated on Google.');
    } else {
      setErrorMsg(res.error || 'Could not update Google Business Profile.');
    }
  };

  const handleUpdateHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc) return;
    setBusy('update-hours');
    setErrorMsg('');
    const periods = editHours
      .filter((d) => d.open)
      .map((d) => ({
        openDay: d.day,
        openTime: parseTimeStr(d.openTime, 8),
        closeDay: d.day,
        closeTime: parseTimeStr(d.closeTime, 18),
      }));

    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'update_location', {
      locationName: selectedLoc.name,
      openStatus: editOpenStatus,
      regularHours: { periods },
    });
    setBusy(null);
    if (res.ok) {
      if (Array.isArray(res.result?.locations)) {
        setLocations(res.result.locations);
      }
      await onRefreshStatus();
      onBanner('success', 'Opening hours saved to Google.');
    } else {
      setErrorMsg(res.error || 'Could not update opening hours.');
    }
  };

  const handleAddServiceDraft = () => {
    const name = newSvcName.trim();
    if (!name) {
      setErrorMsg('Enter a service name before adding it.');
      return;
    }
    const category = selectedLoc?.primaryCategoryId || 'categories/gcid:business_to_business_service';
    const priceNum = Number(newSvcPrice);
    const nextItem: RawServiceItem = {
      freeFormServiceItem: {
        category: category.startsWith('categories/') ? category : `categories/${category}`,
        label: {
          displayName: name.slice(0, 100),
          ...(newSvcDesc.trim() ? { description: newSvcDesc.trim().slice(0, 300) } : {}),
        },
      },
      ...(newSvcPrice.trim() && Number.isFinite(priceNum) && priceNum >= 0
        ? {
            price: {
              currencyCode: (business.currency || 'UGX').slice(0, 3).toUpperCase(),
              units: String(Math.floor(priceNum)),
              nanos: 0,
            },
          }
        : {}),
      isOffered: true,
    };
    setServiceItems((prev) => [...prev, nextItem]);
    setNewSvcName('');
    setNewSvcDesc('');
    setNewSvcPrice('');
    setErrorMsg('');
  };

  const handleSaveServices = async () => {
    if (!selectedLoc) return;
    setBusy('update-services');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'update_location', {
      locationName: selectedLoc.name,
      serviceItems,
    });
    setBusy(null);
    if (res.ok) {
      if (Array.isArray(res.result?.locations)) {
        setLocations(res.result.locations);
      }
      await onRefreshStatus();
      onBanner('success', 'Services saved to your Google Business Profile.');
    } else {
      setErrorMsg(res.error || 'Could not save services to Google.');
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    if (!postSummary.trim()) {
      setErrorMsg('Write your post message before publishing.');
      return;
    }
    setBusy('create-post');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'create_post', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
      topicType: postTopic,
      summary: postSummary.trim(),
      mediaUrl: postPhotoUrl.trim() || undefined,
      ctaType: postTopic === 'OFFER' ? 'NONE' : postCtaType,
      ctaUrl: postTopic === 'OFFER' ? undefined : postCtaUrl.trim() || undefined,
      eventTitle: postTopic !== 'STANDARD' ? postEventTitle.trim() : undefined,
      startDate: postTopic !== 'STANDARD' ? postStartDate : undefined,
      endDate: postTopic !== 'STANDARD' ? postEndDate : undefined,
      couponCode: postTopic === 'OFFER' ? postCoupon.trim() : undefined,
      redeemUrl: postTopic === 'OFFER' && isSafeHttpUrl(postCtaUrl) ? postCtaUrl.trim() : undefined,
      terms: postTopic === 'OFFER' ? postTerms.trim() : undefined,
    });
    setBusy(null);
    if (res.ok && res.result?.post) {
      setPosts((prev) => [res.result.post, ...prev]);
      setPostSummary('');
      setPostEventTitle('');
      setPostCoupon('');
      setPostTerms('');
      setPostPhotoUrl('');
      onBanner(
        'success',
        postTopic === 'OFFER'
          ? 'Offer published to Google!'
          : postTopic === 'EVENT'
            ? 'Event published to Google!'
            : 'Update published to Google!'
      );
      setActiveView('posts');
    } else {
      setErrorMsg(res.error || 'Could not publish Google Business Profile post.');
    }
  };

  const handleDeletePost = async (postName: string) => {
    setBusy(`del-post:${postName}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'delete_post', {
      postName,
    });
    setBusy(null);
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.name !== postName));
      onBanner('info', 'Post removed from Google Business Profile.');
    } else {
      setErrorMsg(res.error || 'Could not delete post.');
    }
  };

  const handlePublishMedia = async (category: string, url: string, done?: () => void) => {
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    if (!isSafeHttpUrl(url)) {
      setErrorMsg('Upload a photo from your device or enter a valid public URL starting with https://');
      return;
    }
    setBusy(`add-media:${category}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'add_media', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
      category,
      sourceUrl: url.trim(),
    });
    setBusy(null);
    if (res.ok && res.result?.mediaItem) {
      setMediaItems((prev) => {
        if (category === 'LOGO' || category === 'COVER') {
          return [res.result.mediaItem, ...prev.filter((m) => m.category !== category)];
        }
        return [res.result.mediaItem, ...prev];
      });
      done?.();
      onBanner(
        'success',
        category === 'LOGO'
          ? 'Logo published to your Google Business Profile!'
          : category === 'COVER'
            ? 'Cover photo published to your Google Business Profile!'
            : 'Photo added to your Google Business Profile!'
      );
    } else {
      setErrorMsg(res.error || 'Could not publish photo.');
    }
  };

  const handleDeleteMedia = async (mediaName: string) => {
    setBusy(`del-media:${mediaName}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'delete_media', {
      mediaName,
    });
    setBusy(null);
    if (res.ok) {
      setMediaItems((prev) => prev.filter((m) => m.name !== mediaName));
      onBanner('info', 'Photo removed from profile.');
    } else {
      setErrorMsg(res.error || 'Could not delete photo.');
    }
  };

  const handleReplyReview = async (review: ReviewItem) => {
    const comment = (replyDrafts[review.name] || '').trim();
    if (!comment) return;
    setBusy(`reply:${review.name}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'reply_review', {
      reviewName: review.name,
      comment,
    });
    setBusy(null);
    if (res.ok) {
      setReviews((prev) =>
        prev.map((r) => (r.name === review.name ? { ...r, replyComment: comment } : r))
      );
      setReplyDrafts((prev) => ({ ...prev, [review.name]: '' }));
      onBanner('success', 'Reply published to Google review.');
    } else {
      setErrorMsg(res.error || 'Could not send reply.');
    }
  };

  const handleDeleteReviewReply = async (reviewName: string) => {
    setBusy(`del-reply:${reviewName}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'delete_review_reply', {
      reviewName,
    });
    setBusy(null);
    if (res.ok) {
      setReviews((prev) =>
        prev.map((r) => (r.name === reviewName ? { ...r, replyComment: undefined } : r))
      );
      onBanner('info', 'Review reply removed.');
    } else {
      setErrorMsg(res.error || 'Could not remove review reply.');
    }
  };

  const handleImportProductToPost = (prodId: string, topic: 'STANDARD' | 'OFFER' | 'EVENT' = postTopic) => {
    const prod = inventoryProducts.find((p) => p.id === prodId);
    if (!prod) return;
    const priceLabel = prod.sellingPrice
      ? `${Number(prod.sellingPrice).toLocaleString()} ${business.currency || 'UGX'}`
      : '';
    setPostSummary(
      `${prod.name}${priceLabel ? ` — Available now for ${priceLabel}` : ''}! ${
        prod.description || `Visit ${selectedLoc?.title || business.name} or contact us to order today.`
      }`.slice(0, 1500)
    );
    if (isSafeHttpUrl(prod.image)) {
      setPostPhotoUrl(prod.image || '');
    }
    if (topic === 'OFFER') {
      setPostEventTitle(`${prod.name} Special`.slice(0, 58));
    } else if (topic === 'EVENT') {
      setPostEventTitle(`${prod.name} Launch`.slice(0, 58));
    }
  };

  const applyWeekdayHoursToSat = () => {
    const monday = editHours.find((d) => d.day === 'MONDAY');
    if (!monday) return;
    setEditHours((prev) =>
      prev.map((d) =>
        d.day === 'SUNDAY'
          ? d
          : { ...d, open: monday.open, openTime: monday.openTime, closeTime: monday.closeTime }
      )
    );
  };

  // All Google Business Profile sections matching BOTH user screenshots (Maps + Search)
  const actionGridItems: Array<{
    id: GbpView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
  }> = [
    { id: 'edit-profile', label: 'Edit profile', icon: Pencil, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'advertise', label: 'Advertise', icon: TrendingUp, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'photos', label: 'Add photo', icon: ImageIcon, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'hours', label: 'Hours', icon: Clock, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'services', label: 'Edit services', icon: ListChecks, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'add-offer', label: 'Add offer', icon: Tag, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'add-event', label: 'Add event', icon: Calendar, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'add-update', label: 'Add update', icon: Megaphone, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'logo', label: 'Logo', icon: UserCircle2, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'cover', label: 'Cover photo', icon: ImagePlus, tint: 'bg-cyan-100/90 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
    { id: 'posts', label: 'Posts', icon: Package, tint: 'bg-blue-100/90 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' },
    { id: 'performance', label: 'Performance', icon: TrendingUp, tint: 'bg-blue-100/90 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' },
    { id: 'products', label: 'Edit products', icon: ShoppingBag, tint: 'bg-blue-100/90 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' },
    { id: 'accounts', label: 'Profiles', icon: PlusCircle, tint: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  ];

  const filteredPhotos = useMemo(() => {
    if (photoFilter === 'ALL') return mediaItems;
    return mediaItems.filter((m) => m.category === photoFilter);
  }, [mediaItems, photoFilter]);

  const strengthRingOffset = useMemo(() => {
    const circumference = 2 * Math.PI * 20;
    return circumference - (profileStrength.score / 100) * circumference;
  }, [profileStrength.score]);

  const renderSubViewBar = (title: string, subtitle?: string, rightSlot?: React.ReactNode) => (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setActiveView('home')}
          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          aria-label="Back to Your business"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{title}</h3>
          {subtitle && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
          )}
        </div>
      </div>
      {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
    </div>
  );

  const renderPostComposer = (mode: 'STANDARD' | 'OFFER' | 'EVENT') => {
    const title =
      mode === 'OFFER' ? 'Add offer' : mode === 'EVENT' ? 'Add event' : 'Add update';
    const subtitle =
      mode === 'OFFER'
        ? 'Share a promotion or coupon code on Google Search & Maps'
        : mode === 'EVENT'
          ? 'Promote an upcoming event with start and end dates'
          : 'Share news, new arrivals, or announcements with customers';

    return (
      <div className="space-y-4">
        {renderSubViewBar(
          title,
          `${selectedLoc?.title || 'Google Business'} · ${subtitle}`,
          <button
            type="button"
            onClick={() => openSection('posts')}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            View all posts
          </button>
        )}

        <form
          onSubmit={handleCreatePost}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 max-w-2xl"
        >
          {inventoryProducts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Quick-fill from your Briivu inventory
              </span>
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleImportProductToPost(e.target.value, mode);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 max-w-[220px]"
              >
                <option value="">Choose a product...</option>
                {inventoryProducts.slice(0, 40).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <GbpMediaUploadField
            label="Photo (optional)"
            value={postPhotoUrl}
            onChange={setPostPhotoUrl}
            onError={setErrorMsg}
            placeholder="https://yourstore.com/product-photo.jpg"
            helperText="Upload directly from your phone/computer or paste a public image URL."
            aspectClass="h-44"
          />

          {mode !== 'STANDARD' && (
            <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {mode === 'OFFER' ? 'Offer title' : 'Event title'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={58}
                  value={postEventTitle}
                  onChange={(e) => setPostEventTitle(e.target.value)}
                  placeholder={mode === 'OFFER' ? '20% Off Weekend Sale' : 'Grand Opening Day'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Start date
                  </label>
                  <input
                    type="date"
                    required
                    value={postStartDate}
                    onChange={(e) => setPostStartDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    End date
                  </label>
                  <input
                    type="date"
                    required
                    value={postEndDate}
                    onChange={(e) => setPostEndDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              {mode === 'OFFER' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Coupon code (optional)
                    </label>
                    <input
                      type="text"
                      value={postCoupon}
                      onChange={(e) => setPostCoupon(e.target.value)}
                      placeholder="SAVE20"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Link to redeem offer (optional)
                    </label>
                    <input
                      type="url"
                      value={postCtaUrl}
                      onChange={(e) => setPostCtaUrl(e.target.value)}
                      placeholder="https://yourstore.com/offer"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Terms and conditions (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      value={postTerms}
                      onChange={(e) => setPostTerms(e.target.value)}
                      placeholder="Valid while stock lasts."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                {mode === 'OFFER' ? 'Offer details' : mode === 'EVENT' ? 'Event details' : 'Description'}
              </label>
              <span className="text-[10px] text-slate-400 tabular-nums">{postSummary.length}/1500</span>
            </div>
            <textarea
              rows={4}
              maxLength={1500}
              required
              value={postSummary}
              onChange={(e) => setPostSummary(e.target.value)}
              placeholder={
                mode === 'OFFER'
                  ? 'Describe the discount or promotion customers receive...'
                  : mode === 'EVENT'
                    ? 'Tell customers what to expect at your event...'
                    : 'Add a description to your update...'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>

          {mode !== 'OFFER' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Add a button (optional)
                </label>
                <select
                  value={postCtaType}
                  onChange={(e) => setPostCtaType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="NONE">None</option>
                  <option value="LEARN_MORE">Learn more</option>
                  <option value="SHOP">Buy / Shop</option>
                  <option value="ORDER">Order online</option>
                  <option value="BOOK">Book</option>
                  <option value="SIGN_UP">Sign up</option>
                  <option value="CALL">Call now</option>
                </select>
              </div>
              {postCtaType !== 'NONE' && postCtaType !== 'CALL' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Link for your button
                  </label>
                  <input
                    type="url"
                    required
                    value={postCtaUrl}
                    onChange={(e) => setPostCtaUrl(e.target.value)}
                    placeholder="https://yourstore.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy !== null}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {busy === 'create-post' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>
              {mode === 'OFFER'
                ? 'Post offer on Google'
                : mode === 'EVENT'
                  ? 'Post event on Google'
                  : 'Post update on Google'}
            </span>
          </button>
        </form>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Business Profile"
        subtitle="Manage your Google Search & Maps listing directly inside Briivu"
        icon={Building2}
        accentBg="bg-sky-600 text-white"
        connection={connection}
        isConnecting={isConnecting}
        onBack={onBack}
        onOAuthConnect={onOAuthConnect}
        onDisconnect={onDisconnect}
      />

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-2">
          <span className="leading-relaxed">{errorMsg}</span>
          {/expired|reconnect|401|auth/i.test(errorMsg) && (
            <button
              type="button"
              disabled={isConnecting}
              onClick={onOAuthConnect}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              Reconnect Google
            </button>
          )}
        </div>
      )}

      {/* HOME HUB: Google Business Profile "Your business" + Exact Action Grid */}
      {activeView === 'home' && selectedLoc && (
        <div className="space-y-4">
          {/* Your business header card (mirroring Google Maps & Search) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => openSection('logo')}
                  className="relative w-14 h-14 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center shrink-0 overflow-hidden cursor-pointer group"
                  title="Update Logo"
                >
                  {currentLogo?.googleUrl ? (
                    <img
                      src={currentLogo.googleUrl}
                      alt={selectedLoc.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Building2 className="w-6 h-6 text-sky-600" />
                  )}
                  <span className="sr-only">Change logo</span>
                </button>

                <div className="min-w-0 flex-1 relative">
                  <button
                    type="button"
                    onClick={() => setShowProfileMenu((p) => !p)}
                    className="inline-flex items-center gap-1.5 text-left group cursor-pointer max-w-full"
                  >
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                      {selectedLoc.title}
                    </h3>
                    <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        showProfileMenu ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showProfileMenu && (
                    <div className="absolute left-0 top-full mt-1.5 z-20 w-72 max-w-[90vw] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg p-1.5 space-y-1">
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        Your businesses ({locations.length})
                      </div>
                      {locations.map((loc) => (
                        <button
                          key={loc.name}
                          type="button"
                          onClick={() => selectLocation(loc)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs cursor-pointer ${
                            selectedLoc.name === loc.name
                              ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 font-semibold'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div className="truncate font-semibold">{loc.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {loc.address || loc.primaryCategory || 'Google Business'}
                          </div>
                        </button>
                      ))}
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-1 mt-1">
                        <button
                          type="button"
                          onClick={() => openSection('accounts')}
                          className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                          <span>Add or switch profile</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {selectedLoc.address || selectedLoc.primaryCategory || 'Google Business Profile'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 mt-1.5">
                    {selectedLoc.mapsUri && (
                      <a
                        href={selectedLoc.mapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                      >
                        <span>See Business Profile</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => handleLoadLocations(false)}
                      className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${busy === 'load' ? 'animate-spin' : ''}`} />
                      <span>Sync</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Profile Strength indicator (matching Google Maps card) */}
              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shrink-0">
                <div className="text-right">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Profile strength
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {profileStrength.missing.length === 0
                      ? 'All set!'
                      : `${profileStrength.missing.length} tip${profileStrength.missing.length === 1 ? '' : 's'} left`}
                  </div>
                </div>
                <div className="relative w-12 h-12 flex items-center justify-center">
                  <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
                    <circle
                      cx="24"
                      cy="24"
                      r="20"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                      className="text-slate-200 dark:text-slate-700"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="20"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 20}
                      strokeDashoffset={strengthRingOffset}
                      className="text-teal-600 dark:text-teal-400 transition-all"
                    />
                  </svg>
                  <span className="absolute text-[11px] font-bold text-slate-900 dark:text-white tabular-nums">
                    {profileStrength.score}%
                  </span>
                </div>
              </div>
            </div>

            {currentCover?.googleUrl && (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-28 sm:h-36">
                <img
                  src={currentCover.googleUrl}
                  alt={`${selectedLoc.title} cover`}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => openSection('cover')}
                  className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-slate-900"
                >
                  <ImagePlus className="w-3 h-3" />
                  <span>Edit cover</span>
                </button>
              </div>
            )}

            {/* Exact Google Business Profile Quick-Action Grid (Maps + Search sections) */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="grid grid-cols-4 gap-y-5 gap-x-2 sm:gap-x-4 py-2">
                {actionGridItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openSection(item.id)}
                      className="flex flex-col items-center gap-2 text-center group cursor-pointer focus:outline-none"
                    >
                      <span
                        className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95 ${item.tint}`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] sm:text-xs font-medium text-slate-800 dark:text-slate-200 leading-tight max-w-[82px]">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quick next-step tips matching "Recommended actions" */}
          {profileStrength.missing.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Complete your profile
              </div>
              <div className="flex flex-wrap gap-2">
                {profileStrength.missing.slice(0, 5).map((tip) => (
                  <button
                    key={tip.label}
                    type="button"
                    onClick={() => openSection(tip.view)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-sky-400 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    + Add {tip.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION: EDIT PROFILE */}
      {activeView === 'edit-profile' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar('Edit profile', `Update business info for ${selectedLoc.title}`)}
          <form
            onSubmit={handleUpdateProfileInfo}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 max-w-3xl"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Business name
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Store code (optional)
                </label>
                <input
                  type="text"
                  value={editStoreCode}
                  onChange={(e) => setEditStoreCode(e.target.value)}
                  placeholder="MAIN-BRANCH"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Category Search & Picker */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Primary category</span>
                <span className="font-bold text-sky-700 dark:text-sky-400">
                  {editCategoryLabel || 'Unassigned'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={catQuery}
                  onChange={(e) => setCatQuery(e.target.value)}
                  placeholder="Search category (e.g. Recording studio, Store, Salon)..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => handleSearchCategories('edit')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  <span>Find</span>
                </button>
              </div>
              {catOptions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {catOptions.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => {
                        setEditCategoryId(c.name);
                        setEditCategoryLabel(c.displayName);
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                        editCategoryId === c.name
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {c.displayName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Description
                </label>
                <span className="text-[10px] text-slate-400 tabular-nums">{editDescription.length}/750</span>
              </div>
              <textarea
                rows={3}
                maxLength={750}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Tell customers about your business, products, and services..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Phone number
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+256 700 000000"
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Secondary phone (optional)
                </label>
                <input
                  type="text"
                  value={editAdditionalPhone}
                  onChange={(e) => setEditAdditionalPhone(e.target.value)}
                  placeholder="+256 700 000001"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Website
              </label>
              <div className="relative">
                <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="url"
                  value={editWebsite}
                  onChange={(e) => setEditWebsite(e.target.value)}
                  placeholder="https://yourbusiness.com"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-600" />
                <span>Location &amp; Service areas</span>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Street address (leave empty for service-area businesses)
                </label>
                <input
                  type="text"
                  value={editAddressLine}
                  onChange={(e) => setEditAddressLine(e.target.value)}
                  placeholder="Rukanga road"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    City / Town
                  </label>
                  <input
                    type="text"
                    value={editLocality}
                    onChange={(e) => setEditLocality(e.target.value)}
                    placeholder="Kabwohe"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    District / Area
                  </label>
                  <input
                    type="text"
                    value={editAdminArea}
                    onChange={(e) => setEditAdminArea(e.target.value)}
                    placeholder="Western Region"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Country (ISO)
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    value={editRegionCode}
                    onChange={(e) => setEditRegionCode(e.target.value.toUpperCase())}
                    placeholder="UG"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs uppercase text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Service areas (comma-separated, e.g. Kampala, Mbarara, Western Uganda)
                </label>
                <input
                  type="text"
                  value={editServiceAreasText}
                  onChange={(e) => setEditServiceAreasText(e.target.value)}
                  placeholder="Kampala, Uganda, Mbarara, Uganda"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Labels / tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={editLabelsText}
                  onChange={(e) => setEditLabelsText(e.target.value)}
                  placeholder="studio, retail, delivery"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy !== null}
              className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {busy === 'update-profile' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save changes to Google</span>
            </button>
          </form>
        </div>
      )}

      {/* SECTION: HOURS */}
      {activeView === 'hours' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar('Hours', `Set regular opening hours & status for ${selectedLoc.title}`)}
          <form
            onSubmit={handleUpdateHours}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 max-w-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="w-full sm:w-56">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Business status
                </label>
                <select
                  value={editOpenStatus}
                  onChange={(e) => setEditOpenStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="OPEN">Open with main hours</option>
                  <option value="CLOSED_TEMPORARILY">Temporarily closed</option>
                  <option value="CLOSED_PERMANENTLY">Permanently closed</option>
                </select>
              </div>
              <button
                type="button"
                onClick={applyWeekdayHoursToSat}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                Copy Monday to Mon–Sat
              </button>
            </div>

            <div className="space-y-2">
              {editHours.map((d, idx) => (
                <div
                  key={d.day}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200 w-32 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={d.open}
                      onChange={(e) =>
                        setEditHours((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, open: e.target.checked } : item
                          )
                        )
                      }
                      className="rounded border-slate-300 text-sky-600"
                    />
                    <span>{d.label}</span>
                  </label>
                  {d.open ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={d.openTime}
                        onChange={(e) =>
                          setEditHours((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, openTime: e.target.value } : item
                            )
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                      />
                      <span className="text-slate-400">–</span>
                      <input
                        type="time"
                        value={d.closeTime}
                        onChange={(e) =>
                          setEditHours((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, closeTime: e.target.value } : item
                            )
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                  ) : (
                    <span className="text-slate-400 text-xs font-medium">Closed</span>
                  )}
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy !== null}
              className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {busy === 'update-hours' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save hours to Google</span>
            </button>
          </form>
        </div>
      )}

      {/* SECTION: EDIT SERVICES */}
      {activeView === 'services' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar(
            'Edit services',
            `Services offered under ${selectedLoc.primaryCategory || selectedLoc.title}`,
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleSaveServices}
              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busy === 'update-services' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save to Google</span>
            </button>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Add custom service</h4>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Service name
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={newSvcName}
                  onChange={(e) => setNewSvcName(e.target.value)}
                  placeholder="e.g. Audio Mixing, Home Delivery"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={newSvcDesc}
                  onChange={(e) => setNewSvcDesc(e.target.value)}
                  placeholder="Short description of what is included..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Price in {business.currency || 'UGX'} (optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={newSvcPrice}
                  onChange={(e) => setNewSvcPrice(e.target.value)}
                  placeholder="50000"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={handleAddServiceDraft}
                className="w-full py-2 px-4 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add service</span>
              </button>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                After adding or removing services, tap <strong>Save to Google</strong> to publish changes.
              </p>
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Your services ({serviceItems.length})
              </div>
              {serviceItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  No services listed yet. Add your first custom service on the left.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {serviceItems.map((svc, idx) => {
                    const isCustom = Boolean(svc.freeFormServiceItem);
                    const label = isCustom
                      ? svc.freeFormServiceItem?.label?.displayName || 'Custom service'
                      : formatServiceTypeLabel(svc.structuredServiceItem?.serviceTypeId);
                    const desc = isCustom
                      ? svc.freeFormServiceItem?.label?.description
                      : svc.structuredServiceItem?.description;
                    const priceText = svc.price?.units
                      ? `${Number(svc.price.units).toLocaleString()} ${svc.price.currencyCode || ''}`
                      : '';
                    const offered = svc.isOffered !== false;

                    return (
                      <div
                        key={`${label}-${idx}`}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {label}
                            </span>
                            {priceText && (
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {priceText}
                              </span>
                            )}
                          </div>
                          {desc && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{desc}</p>
                          )}
                          <div className="text-[10px] text-slate-400">
                            {isCustom ? 'Custom service' : 'Google suggested service'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={offered}
                              onChange={(e) =>
                                setServiceItems((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, isOffered: e.target.checked } : item
                                  )
                                )
                              }
                              className="rounded border-slate-300 text-sky-600"
                            />
                            <span>Offered</span>
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setServiceItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove service"
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: LOGO */}
      {activeView === 'logo' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar('Logo', `Help customers recognize ${selectedLoc.title} on Google`)}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-36 h-36 rounded-full border-2 border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800 flex items-center justify-center">
                {currentLogo?.googleUrl ? (
                  <img src={currentLogo.googleUrl} alt="Current logo" className="w-full h-full object-cover" />
                ) : (
                  <UserCircle2 className="w-12 h-12 text-slate-400" />
                )}
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {currentLogo ? 'Current Google Logo' : 'No logo uploaded yet'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Square image works best (at least 250 × 250 px).
              </p>
              {currentLogo && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => handleDeleteMedia(currentLogo.name)}
                  className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove current logo</span>
                </button>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <GbpMediaUploadField
                label="Choose new logo"
                value={logoUploadUrl}
                onChange={setLogoUploadUrl}
                onError={setErrorMsg}
                aspectClass="h-40"
                helperText="Upload from your device or enter a public HTTPS image URL."
              />
              <button
                type="button"
                disabled={busy !== null || !logoUploadUrl.trim()}
                onClick={() =>
                  handlePublishMedia('LOGO', logoUploadUrl, () => setLogoUploadUrl(''))
                }
                className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'add-media:LOGO' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Publish logo to Google</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: COVER PHOTO */}
      {activeView === 'cover' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar('Cover photo', `Main banner shown at the top of ${selectedLoc.title}`)}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 max-w-4xl">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800 h-48 flex items-center justify-center">
                {currentCover?.googleUrl ? (
                  <img src={currentCover.googleUrl} alt="Current cover" className="w-full h-full object-cover" />
                ) : (
                  <ImagePlus className="w-10 h-10 text-slate-400" />
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {currentCover ? 'Current Cover Photo' : 'No cover photo yet'}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Wide 16:9 landscape photo works best (e.g. 1024 × 576 px).
                  </p>
                </div>
                {currentCover && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => handleDeleteMedia(currentCover.name)}
                    className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <GbpMediaUploadField
                label="Choose new cover photo"
                value={coverUploadUrl}
                onChange={setCoverUploadUrl}
                onError={setErrorMsg}
                aspectClass="h-44"
                helperText="Upload from your device or enter a public HTTPS image URL."
              />
              <button
                type="button"
                disabled={busy !== null || !coverUploadUrl.trim()}
                onClick={() =>
                  handlePublishMedia('COVER', coverUploadUrl, () => setCoverUploadUrl(''))
                }
                className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'add-media:COVER' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Publish cover photo to Google</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: PHOTOS / ADD PHOTO */}
      {activeView === 'photos' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar(
            'Photos',
            `${mediaItems.length} photo(s) on ${selectedLoc.title}`,
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleLoadMedia(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy === 'media' ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5 h-fit">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Add photo</h4>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Photo category
                </label>
                <select
                  value={newMediaCategory}
                  onChange={(e) => setNewMediaCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="EXTERIOR">Exterior / Storefront</option>
                  <option value="INTERIOR">Interior</option>
                  <option value="PRODUCT">Product</option>
                  <option value="AT_WORK">At work</option>
                  <option value="TEAMS">Team</option>
                  <option value="COVER">Cover photo</option>
                  <option value="LOGO">Logo</option>
                  <option value="ADDITIONAL">General photo</option>
                </select>
              </div>
              <GbpMediaUploadField
                label="Select photo"
                value={newMediaUrl}
                onChange={setNewMediaUrl}
                onError={setErrorMsg}
                aspectClass="h-40"
              />
              <button
                type="button"
                disabled={busy !== null || !newMediaUrl.trim()}
                onClick={() =>
                  handlePublishMedia(newMediaCategory, newMediaUrl, () => setNewMediaUrl(''))
                }
                className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy?.startsWith('add-media:') ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                <span>Publish photo to Google</span>
              </button>
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {PHOTO_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPhotoFilter(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      photoFilter === cat.id
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {filteredPhotos.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  No photos in this category yet. Upload one on the left.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredPhotos.map((m) => (
                    <div
                      key={m.name}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-800/40"
                    >
                      <img src={m.googleUrl} alt={m.category} className="w-full h-28 object-cover" />
                      <div className="p-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                          {m.category}
                        </span>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleDeleteMedia(m.name)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Remove photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: DEDICATED POST COMPOSERS (Add update, Add offer, Add event) */}
      {activeView === 'add-update' && selectedLoc && renderPostComposer('STANDARD')}
      {activeView === 'add-offer' && selectedLoc && renderPostComposer('OFFER')}
      {activeView === 'add-event' && selectedLoc && renderPostComposer('EVENT')}

      {/* SECTION: POSTS FEED */}
      {activeView === 'posts' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar(
            'Posts',
            `Updates, offers, and events live on ${selectedLoc.title}`,
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleLoadPosts(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy === 'posts' ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => openSection('add-update')}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Megaphone className="w-4 h-4 text-sky-600" />
              <span>Add update</span>
            </button>
            <button
              type="button"
              onClick={() => openSection('add-offer')}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Tag className="w-4 h-4 text-emerald-600" />
              <span>Add offer</span>
            </button>
            <button
              type="button"
              onClick={() => openSection('add-event')}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-indigo-600" />
              <span>Add event</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            {posts.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                No published posts yet. Use Add update, Add offer, or Add event above.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {posts.map((p) => (
                  <div
                    key={p.name}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300 uppercase">
                        {p.topicType} · {p.state}
                      </span>
                      <div className="flex items-center gap-2">
                        {p.searchUrl && (
                          <a
                            href={p.searchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                          >
                            <span>View</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleDeletePost(p.name)}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Delete post"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {p.mediaUrl && (
                      <img
                        src={p.mediaUrl}
                        alt="Post media"
                        className="w-full h-36 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    {p.event?.title && (
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-sky-600" />
                        <span>{p.event.title}</span>
                      </div>
                    )}
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {p.summary}
                    </p>
                    {p.offer?.couponCode && (
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <Tag className="w-3 h-3" />
                        <span>Code: {p.offer.couponCode}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: REVIEWS */}
      {activeView === 'reviews' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar(
            'Reviews',
            reviewsMeta
              ? `${reviewsMeta.avg.toFixed(1)} stars · ${reviewsMeta.total} reviews`
              : `Read and reply to customer reviews for ${selectedLoc.title}`,
            <div className="flex items-center gap-2">
              {selectedLoc.newReviewUri && (
                <a
                  href={selectedLoc.newReviewUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1"
                >
                  <span>Get more reviews</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => handleLoadReviews(false)}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy === 'reviews' ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            {reviews.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                {busy === 'reviews'
                  ? 'Loading customer reviews...'
                  : 'No reviews yet. Share your review link to invite happy customers!'}
              </div>
            ) : (
              reviews.map((rev) => {
                const stars = STAR_MAP[rev.starRating] || 5;
                return (
                  <div
                    key={rev.name || rev.reviewId}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {rev.reviewerName}
                      </span>
                      <div className="flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    {rev.comment && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {rev.comment}
                      </p>
                    )}
                    {rev.replyComment ? (
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 flex items-start justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <div>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Response from owner:{' '}
                          </span>
                          {rev.replyComment}
                        </div>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => handleDeleteReviewReply(rev.name)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                          aria-label="Delete reply"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={replyDrafts[rev.name] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [rev.name]: e.target.value }))
                          }
                          placeholder="Write your public reply..."
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={busy !== null || !(replyDrafts[rev.name] || '').trim()}
                          onClick={() => handleReplyReview(rev)}
                          className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                        >
                          Reply
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SECTION: PERFORMANCE */}
      {activeView === 'performance' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar(
            'Performance',
            `Last 30 days of customer interactions for ${selectedLoc.title}`,
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleLoadPerformance(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy === 'perf' ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}

          {insights ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Profile views</div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                  {insights.totalViews.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {insights.searchViews.toLocaleString()} Search · {insights.mapsViews.toLocaleString()} Maps
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Customer interactions</div>
                <div className="text-2xl font-bold text-sky-600 dark:text-sky-400 tabular-nums mt-1">
                  {(
                    insights.websiteClicks +
                    insights.callClicks +
                    insights.directionRequests
                  ).toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Clicks, calls &amp; directions</div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 col-span-2 lg:col-span-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">Website clicks</div>
                <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                  {insights.websiteClicks.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {insights.callClicks.toLocaleString()} Calls · {insights.directionRequests.toLocaleString()} Directions
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {busy === 'perf' ? 'Loading performance metrics...' : 'Click Refresh to pull your last 30 days of Google Search & Maps reach.'}
            </div>
          )}
        </div>
      )}

      {/* SECTION: ADVERTISE (jumps straight into Briivu's Google Ads workspace) */}
      {activeView === 'advertise' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar('Advertise', `Promote ${selectedLoc.title} on Google Search & Maps`)}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-w-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Reach more customers with Google Ads
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Boost your Briivu products or upload an external product, launch a live Google Ads campaign, and track clicks, spend, and results right inside Briivu.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onOpenService?.('google-ads')}
                className="px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Megaphone className="w-4 h-4" />
                <span>Open Google Ads Manager</span>
              </button>
              <a
                href="https://ads.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <span>Google Ads Console</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: EDIT PRODUCTS */}
      {activeView === 'products' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar(
            'Edit products',
            `Promote your Briivu inventory on ${selectedLoc.title}`,
            <a
              href="https://business.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1"
            >
              <span>Google Product Editor</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tap any Briivu product below to publish it directly as a Google Update or Special Offer on Search &amp; Maps.
            </p>
            {inventoryProducts.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                No Briivu products in inventory yet. Add products under Inventory to feature them on Google.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {inventoryProducts.slice(0, 30).map((prod) => (
                  <div
                    key={prod.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50/50 dark:bg-slate-800/30 flex flex-col"
                  >
                    {isSafeHttpUrl(prod.image) ? (
                      <img src={prod.image} alt={prod.name} className="w-full h-32 object-cover" />
                    ) : (
                      <div className="w-full h-24 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <ShoppingBag className="w-6 h-6 text-slate-400" />
                      </div>
                    )}
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {prod.name}
                        </div>
                        <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                          {Number(prod.sellingPrice || 0).toLocaleString()} {business.currency || 'UGX'}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            handleImportProductToPost(prod.id, 'STANDARD');
                            openSection('add-update');
                          }}
                          className="py-1.5 px-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Post update
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleImportProductToPost(prod.id, 'OFFER');
                            openSection('add-offer');
                          }}
                          className="py-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                        >
                          Add offer
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: CONNECT / SWITCH / CREATE PROFILE */}
      {(activeView === 'accounts' || !selectedLoc) && (
        <div className="space-y-4">
          {selectedLoc &&
            renderSubViewBar('Profiles', 'Switch Google account, pick a location, or create a new profile')}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Connected Google Account
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Sign in with Google OAuth to load your Business Profiles automatically.
                  </p>
                </div>
                {isConnected && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => handleLoadLocations(false)}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${busy === 'load' ? 'animate-spin' : ''}`} />
                    <span>Sync</span>
                  </button>
                )}
              </div>

              {!isConnected ? (
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={onOAuthConnect}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isConnecting ? 'Connecting...' : 'Connect with Google OAuth'}</span>
                </button>
              ) : (
                <div className="p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-emerald-900 dark:text-emerald-100">
                    Connected: <strong>{connection?.accountEmail || connection?.accountName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={onOAuthConnect}
                    className="text-sky-700 dark:text-sky-300 font-semibold hover:underline cursor-pointer"
                  >
                    Switch Account
                  </button>
                </div>
              )}

              {locations.length > 0 ? (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Your Google Business Profiles ({locations.length})
                  </div>
                  {locations.map((loc) => (
                    <button
                      key={loc.name}
                      type="button"
                      onClick={() => {
                        selectLocation(loc);
                        setActiveView('home');
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                        selectedLoc?.name === loc.name
                          ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-sky-400'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{loc.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {loc.primaryCategory || 'Business'} {loc.address ? `· ${loc.address}` : ''}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                isConnected &&
                accounts.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Detected Google Business Accounts ({accounts.length})
                    </div>
                    {accounts.map((acc) => (
                      <div
                        key={acc.name}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {acc.accountName || acc.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {acc.type || 'Account'} · Click Sync to retry loading locations
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Claim or verify on Google?</span>
                <a
                  href="https://business.google.com/create"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1 hover:underline shrink-0"
                >
                  <span>Open Google Business</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <form
              onSubmit={handleCreateLocation}
              className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Create a New Google Business Profile
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Launch a new Google Business listing straight from Briivu using your business details.
                </p>
              </div>

              {accounts.length > 1 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Google Business Account Folder
                  </label>
                  <select
                    value={createAccountName}
                    onChange={(e) => setCreateAccountName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.name} value={acc.name}>
                        {acc.accountName} ({acc.type || 'Account'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Business Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="My Shop Ltd"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+256 700 000000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Google Business Category (required)
                  </span>
                  {newCategoryLabel && (
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      Selected: {newCategoryLabel}
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCatQuery}
                    onChange={(e) => setNewCatQuery(e.target.value)}
                    placeholder="Search category (e.g. Boutique, Studio, School)..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => handleSearchCategories('create')}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    <span>Search</span>
                  </button>
                </div>
                {newCatOptions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {newCatOptions.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => {
                          setNewCategoryId(c.name);
                          setNewCategoryLabel(c.displayName);
                        }}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                          newCategoryId === c.name
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {c.displayName}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Street / Physical Address
                  </label>
                  <input
                    type="text"
                    value={newAddressLine}
                    onChange={(e) => setNewAddressLine(e.target.value)}
                    placeholder="Plot 10 Main Street"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    City / Town
                  </label>
                  <input
                    type="text"
                    required
                    value={newLocality}
                    onChange={(e) => setNewLocality(e.target.value)}
                    placeholder="Kampala"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Website URL (optional)
                  </label>
                  <input
                    type="url"
                    value={newWebsite}
                    onChange={(e) => setNewWebsite(e.target.value)}
                    placeholder="https://yourbusiness.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Country (ISO)
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    value={newRegionCode}
                    onChange={(e) => setNewRegionCode(e.target.value.toUpperCase())}
                    placeholder="UG"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs uppercase text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Business Description (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={750}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Tell customers what you offer..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'create-loc' ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
                <span>Create Google Business Profile</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
