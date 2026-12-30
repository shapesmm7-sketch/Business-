import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Info,
  Link2,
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
  SlidersHorizontal,
  Star,
  Tag,
  Trash2,
  TrendingUp,
  UserCircle2,
  X,
  XCircle,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { CloudflareService } from '../../services/cloudflareService';
import {
  IntegrationsService,
  peekOAuthReturnContext,
  saveOAuthReturnContext,
} from '../../services/integrationsService';
import { QRHostingService } from '../../services/qrHostingService';
import { normalizeEmailHref } from '../../services/gmailMarketingService';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';
import { GbpMediaUploadField } from './GbpMediaUploadField';
import { ConfirmActionModal } from '../ConfirmActionModal';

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

interface CategoryOption {
  name: string;
  displayName: string;
}

interface OpeningDateValue {
  year?: number;
  month?: number;
  day?: number;
}

interface SpecialHourPeriod {
  startDate?: OpeningDateValue;
  endDate?: OpeningDateValue;
  closed?: boolean;
  openTime?: { hours?: number; minutes?: number };
  closeTime?: { hours?: number; minutes?: number };
}

interface SpecialHourDraft {
  date: string;
  closed: boolean;
  openTime: string;
  closeTime: string;
}

interface GbpAttributeItem {
  name: string;
  valueType?: string;
  values?: Array<boolean | string | number>;
  repeatedEnumValue?: {
    setValues?: string[];
    unsetValues?: string[];
  };
  uriValues?: Array<{ uri: string }>;
}

interface GbpAttributeMetadataItem {
  parent: string;
  valueType: string;
  displayName: string;
  groupDisplayName?: string;
  isDeprecated?: boolean;
  valueMetadata?: Array<{
    value: string | boolean;
    displayName: string;
  }>;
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
  additionalCategories?: CategoryOption[];
  description?: string;
  regularHours?: { periods?: RegularHourPeriod[] };
  specialHours?: { specialHourPeriods?: SpecialHourPeriod[] };
  openStatus?: string;
  openingDate?: OpeningDateValue;
  labels?: string[];
  serviceItems?: RawServiceItem[];
  hasPendingEdits?: boolean;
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
  event?: {
    title?: string;
    schedule?: {
      startDate?: { year?: number; month?: number; day?: number };
      endDate?: { year?: number; month?: number; day?: number };
    };
  };
  offer?: {
    couponCode?: string;
    redeemOnlineUrl?: string;
    termsConditions?: string;
  };
}

interface GbpMediaItem {
  name: string;
  mediaFormat: string;
  category: string;
  googleUrl: string;
  createTime?: string;
}

interface GbpMerchantProductItem {
  name: string;
  offerId: string;
  title: string;
  category: string;
  description: string;
  price?: string;
  currency?: string;
  imageUrl: string;
  landingUrl?: string;
  dataSource: string;
  contentLanguage?: string;
  feedLabel: string;
  approvalStatus: 'PENDING' | 'PUBLISHED' | 'NOT_APPROVED';
  statusLabel: 'Pending' | 'Published' | 'Not approved';
  statusDetail: string;
  rejectionReasons: string[];
  warningReasons?: string[];
  lastUpdateDate?: string;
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

type EditProfileTab = 'about' | 'contact' | 'location' | 'hours' | 'more';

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

function buildSpecialHoursDraft(periods?: SpecialHourPeriod[]): SpecialHourDraft[] {
  return (periods || [])
    .filter((p) => p?.startDate?.year && p?.startDate?.month && p?.startDate?.day)
    .map((p) => {
      const y = String(p.startDate?.year || 2026);
      const m = pad2(Number(p.startDate?.month || 1));
      const d = pad2(Number(p.startDate?.day || 1));
      const oh = Number(p.openTime?.hours ?? 9);
      const om = Number(p.openTime?.minutes ?? 0);
      const ch = Number(p.closeTime?.hours ?? 17);
      const cm = Number(p.closeTime?.minutes ?? 0);
      return {
        date: `${y}-${m}-${d}`,
        closed: Boolean(p.closed),
        openTime: `${pad2(oh)}:${pad2(om)}`,
        closeTime: `${pad2(ch)}:${pad2(cm)}`,
      };
    });
}

function resolveHoursMode(
  loc?: BusinessLocationItem
): 'OPEN_WITH_HOURS' | 'OPEN_NO_HOURS' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY' {
  if (loc?.openStatus === 'CLOSED_TEMPORARILY') return 'CLOSED_TEMPORARILY';
  if (loc?.openStatus === 'CLOSED_PERMANENTLY') return 'CLOSED_PERMANENTLY';
  if (loc?.regularHours?.periods && loc.regularHours.periods.length > 0) return 'OPEN_WITH_HOURS';
  return 'OPEN_NO_HOURS';
}

function isSafeHttpUrl(raw?: string): boolean {
  return Boolean(raw && /^https?:\/\/[^\s]+$/i.test(raw.trim()));
}

async function convertImageSrcToGbpDataUrl(src: string): Promise<string | null> {
  const cleanSrc = String(src || '').trim();
  if (!cleanSrc) return null;
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(cleanSrc)) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(null), 10000);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const maxDim = 1280;
        const minDim = 260;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(null);
          return;
        }
        if (w > maxDim || h > maxDim) {
          const r = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * r));
          h = Math.max(1, Math.round(h * r));
        }
        if (Math.min(w, h) < minDim) {
          const ur = minDim / Math.min(w, h);
          w = Math.min(maxDim, Math.round(w * ur));
          h = Math.min(maxDim, Math.round(h * ur));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);

        let du = canvas.toDataURL('image/jpeg', 0.88);
        const b64Len = du.includes(',') ? du.split(',')[1].length : du.length;
        if (b64Len < 16000) {
          du = canvas.toDataURL('image/png');
        }
        resolve(du);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = cleanSrc;
  });
}

function formatServiceTypeLabel(id?: string): string {
  if (!id) return 'Service';
  return id
    .replace(/^job_type_id:/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface GoogleBusinessProfileWorkspaceProps extends GoogleWorkspaceProps {
  mode?: 'profile' | 'shopping';
}

export const GoogleBusinessProfileWorkspace: React.FC<GoogleBusinessProfileWorkspaceProps> = ({
  business,
  connection,
  onBack,
  onRefreshStatus,
  onBanner,
  onOAuthConnect,
  onDisconnect,
  isConnecting,
  onOpenService,
  mode = 'profile',
}) => {
  const isShoppingMode = mode === 'shopping';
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
  const [activeView, setActiveView] = useState<GbpView>(() => {
    const ctx = peekOAuthReturnContext();
    if ((isShoppingMode || ctx?.gbpView === 'products') && initialLocations.length > 0) {
      return 'products';
    }
    return initialLocations.length > 0 ? 'home' : 'accounts';
  });
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const autoFetchedRef = useRef(false);
  const prevOAuthAtRef = useRef<string | undefined>(connection?.lastOAuthAt);
  const pendingReturnGbpViewRef = useRef<string | undefined>(
    peekOAuthReturnContext()?.gbpView
  );
  const loadedMediaForRef = useRef<string>('');
  const loadedPostsForRef = useRef<string>('');
  const loadedProductsForRef = useRef<string>('');
  const loadedReviewsForRef = useRef<string>('');
  const loadedPerfForRef = useRef<string>('');
  const loadedAttrsForRef = useRef<string>('');
  const productPollTimerRef = useRef<number | null>(null);
  const productFormRef = useRef<HTMLFormElement | null>(null);

  // Profile Info Editing state (Google Business information 5-tab editor)
  const [editTab, setEditTab] = useState<EditProfileTab>('about');
  const [editTitle, setEditTitle] = useState<string>(selectedLoc?.title || '');
  const [editStoreCode, setEditStoreCode] = useState<string>(selectedLoc?.storeCode || '');
  const [editCategoryId, setEditCategoryId] = useState<string>(selectedLoc?.primaryCategoryId || '');
  const [editCategoryLabel, setEditCategoryLabel] = useState<string>(selectedLoc?.primaryCategory || '');
  const [editAdditionalCategories, setEditAdditionalCategories] = useState<CategoryOption[]>(
    Array.isArray(selectedLoc?.additionalCategories) ? selectedLoc.additionalCategories : []
  );
  const [editDescription, setEditDescription] = useState<string>(selectedLoc?.description || '');
  const [editOpeningYear, setEditOpeningYear] = useState<string>(
    selectedLoc?.openingDate?.year ? String(selectedLoc.openingDate.year) : ''
  );
  const [editOpeningMonth, setEditOpeningMonth] = useState<string>(
    selectedLoc?.openingDate?.month ? String(selectedLoc.openingDate.month) : ''
  );
  const [editOpeningDay, setEditOpeningDay] = useState<string>(
    selectedLoc?.openingDate?.day ? String(selectedLoc.openingDate.day) : ''
  );

  // Contact tab state
  const [editPhone, setEditPhone] = useState<string>(selectedLoc?.primaryPhone || '');
  const [editAdditionalPhones, setEditAdditionalPhones] = useState<string[]>(
    Array.isArray(selectedLoc?.additionalPhones) ? selectedLoc.additionalPhones : []
  );
  const [newExtraPhone, setNewExtraPhone] = useState<string>('');
  const [editWebsite, setEditWebsite] = useState<string>(selectedLoc?.websiteUri || '');

  // Location tab state
  const [showStorefront, setShowStorefront] = useState<boolean>(
    Boolean(selectedLoc?.storefrontAddress?.addressLines?.length)
  );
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
  const [serviceAreaList, setServiceAreaList] = useState<string[]>(
    Array.isArray(selectedLoc?.serviceAreaPlaces) ? selectedLoc.serviceAreaPlaces : []
  );
  const [newServiceArea, setNewServiceArea] = useState<string>('');

  // Hours tab state
  const [editHoursMode, setEditHoursMode] = useState<
    'OPEN_WITH_HOURS' | 'OPEN_NO_HOURS' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY'
  >(() => resolveHoursMode(selectedLoc));
  const [editHours, setEditHours] = useState<DayHoursState[]>(() =>
    buildWeekHours(selectedLoc?.regularHours?.periods)
  );
  const [editSpecialHours, setEditSpecialHours] = useState<SpecialHourDraft[]>(() =>
    buildSpecialHoursDraft(selectedLoc?.specialHours?.specialHourPeriods)
  );
  const [newSpecialDate, setNewSpecialDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  // More tab state (Google Attributes + Store code / Labels)
  const [attrMeta, setAttrMeta] = useState<GbpAttributeMetadataItem[]>([]);
  const [attrValues, setAttrValues] = useState<Record<string, GbpAttributeItem>>({});
  const [dirtyAttrIds, setDirtyAttrIds] = useState<string[]>([]);
  const [editLabelsList, setEditLabelsList] = useState<string[]>(
    Array.isArray(selectedLoc?.labels) ? selectedLoc.labels : []
  );
  const [newLabelInput, setNewLabelInput] = useState<string>('');

  // Services Editing state
  const [serviceItems, setServiceItems] = useState<RawServiceItem[]>(
    Array.isArray(selectedLoc?.serviceItems) ? selectedLoc.serviceItems : []
  );
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcDesc, setNewSvcDesc] = useState('');
  const [newSvcPrice, setNewSvcPrice] = useState('');

  // Category search helper
  const [catQuery, setCatQuery] = useState('');
  const [catOptions, setCatOptions] = useState<CategoryOption[]>([]);

  // Posts & Composer state
  const inventoryProducts = useMemo(() => StorageService.getInventoryProducts(), []);
  const productCategories = useMemo(() => StorageService.getProductCategories(), []);
  const [posts, setPosts] = useState<GbpPostItem[]>([]);
  const [postTopic, setPostTopic] = useState<'STANDARD' | 'OFFER' | 'EVENT'>('STANDARD');
  const [postSummary, setPostSummary] = useState('');
  const [postPhotoUrl, setPostPhotoUrl] = useState('');

  // Add Product composer state
  const [addProdSearch, setAddProdSearch] = useState('');
  const [selectedStockProductId, setSelectedStockProductId] = useState('');
  const [addProdPhotoUrl, setAddProdPhotoUrl] = useState('');
  const [addProdPhotoPreview, setAddProdPhotoPreview] = useState('');
  const [addProdPhotoDataUrl, setAddProdPhotoDataUrl] = useState('');
  const [addProdName, setAddProdName] = useState('');
  const [addProdCategory, setAddProdCategory] = useState('');
  const [addProdCustomCategory, setAddProdCustomCategory] = useState('');
  const [addProdPrice, setAddProdPrice] = useState('');
  const [addProdDescription, setAddProdDescription] = useState('');
  const [addProdLandingUrl, setAddProdLandingUrl] = useState('');
  const [customGbpCategories, setCustomGbpCategories] = useState<string[]>([]);
  const stockPhotoJobRef = useRef(0);
  const [merchantProducts, setMerchantProducts] = useState<GbpMerchantProductItem[]>([]);
  const [merchantIdActive, setMerchantIdActive] = useState<string>(
    connection?.config?.merchantId || ''
  );
  const [merchantIdInput, setMerchantIdInput] = useState<string>(
    connection?.config?.merchantId || ''
  );
  const [showMerchantIdEdit, setShowMerchantIdEdit] = useState(false);
  const [merchantAccounts, setMerchantAccounts] = useState<
    Array<{ merchantId: string; accountName: string }>
  >([]);
  const [gbpMerchantLinked, setGbpMerchantLinked] = useState<boolean>(false);
  const [merchantSetupIssue, setMerchantSetupIssue] = useState<{
    error: string;
    needsMerchantReauth?: boolean;
    needsMerchantApiEnable?: boolean;
    needsMerchantId?: boolean;
    noMerchantAccount?: boolean;
  } | null>(null);
  const [showManualMerchantIdInput, setShowManualMerchantIdInput] = useState(false);
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  const [verifyStoreUrl, setVerifyStoreUrl] = useState<string>(
    connection?.config?.merchantStoreUrl || ''
  );
  const [verifyTagInput, setVerifyTagInput] = useState<string>(
    connection?.config?.siteVerificationToken
      ? `<meta name="google-site-verification" content="${connection.config.siteVerificationToken}" />`
      : connection?.config?.siteVerificationFile || ''
  );
  const [savedVerifyToken, setSavedVerifyToken] = useState<string>(
    connection?.config?.siteVerificationToken || ''
  );
  const [savedVerifyFile, setSavedVerifyFile] = useState<string>(
    connection?.config?.siteVerificationFile || ''
  );
  const [homepageUri, setHomepageUri] = useState<string>(
    connection?.config?.merchantStoreUrl || ''
  );
  const [homepageClaimed, setHomepageClaimed] = useState<boolean>(false);
  const [verifyFeedbackMsg, setVerifyFeedbackMsg] = useState<string>('');
  const [showStoreVerifyPanel, setShowStoreVerifyPanel] = useState<boolean>(false);
  const [copiedStoreUrl, setCopiedStoreUrl] = useState<boolean>(false);

  const [postCtaType, setPostCtaType] = useState<string>('LEARN_MORE');
  const [postCtaUrl, setPostCtaUrl] = useState<string>(business.website || '');
  const [postEventTitle, setPostEventTitle] = useState('');
  const [postStartDate, setPostStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [postEndDate, setPostEndDate] = useState(() =>
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  );
  const [postCoupon, setPostCoupon] = useState('');
  const [postTerms, setPostTerms] = useState('');

  // Edit Post & Delete Confirmation state
  const [editingPost, setEditingPost] = useState<GbpPostItem | null>(null);
  const [editPostSummary, setEditPostSummary] = useState('');
  const [editPostPhotoUrl, setEditPostPhotoUrl] = useState('');
  const [editPostPhotoPreview, setEditPostPhotoPreview] = useState('');
  const [editPostPhotoDataUrl, setEditPostPhotoDataUrl] = useState('');
  const [editPostRemoveMedia, setEditPostRemoveMedia] = useState(false);
  const [editPostCtaType, setEditPostCtaType] = useState<string>('NONE');
  const [editPostCtaUrl, setEditPostCtaUrl] = useState<string>('');
  const [editPostEventTitle, setEditPostEventTitle] = useState('');
  const [editPostStartDate, setEditPostStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [editPostEndDate, setEditPostEndDate] = useState(() =>
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  );
  const [editPostCoupon, setEditPostCoupon] = useState('');
  const [editPostTerms, setEditPostTerms] = useState('');
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'post' | 'media' | 'review-reply' | 'product';
    targetName: string;
    label: string;
    productItem?: GbpMerchantProductItem;
  } | null>(null);

  // Photos / Media / Logo / Cover state
  const [mediaItems, setMediaItems] = useState<GbpMediaItem[]>([]);
  const [photoFilter, setPhotoFilter] = useState<string>('ALL');
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaDataUrl, setNewMediaDataUrl] = useState('');
  const [newMediaCategory, setNewMediaCategory] = useState('EXTERIOR');
  const [logoUploadUrl, setLogoUploadUrl] = useState('');
  const [logoUploadDataUrl, setLogoUploadDataUrl] = useState('');
  const [coverUploadUrl, setCoverUploadUrl] = useState('');
  const [coverUploadDataUrl, setCoverUploadDataUrl] = useState('');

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
  const [newCatOptions, setNewCatOptions] = useState<CategoryOption[]>([]);
  const [newPhone, setNewPhone] = useState(business.phone || '');
  const [newWebsite, setNewWebsite] = useState(business.website || '');
  const [newAddressLine, setNewAddressLine] = useState(business.address || '');
  const [newLocality, setNewLocality] = useState('Kampala');
  const [newRegionCode, setNewRegionCode] = useState(business.countryCode || 'UG');
  const [newDescription, setNewDescription] = useState(business.description || '');

  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsgState] = useState<string>(() =>
    initialLocations.length === 0 && typeof connection?.lastSummary?.locationError === 'string'
      ? connection.lastSummary.locationError
      : ''
  );
  const setErrorMsg = (msg: string) => {
    setErrorMsgState(msg);
    if (msg) {
      onBanner('error', msg);
    }
  };

  const selectLocation = (loc: BusinessLocationItem) => {
    setSelectedLocName(loc.name);
    setShowProfileMenu(false);
    setEditTitle(loc.title || '');
    setEditStoreCode(loc.storeCode || '');
    setEditCategoryId(loc.primaryCategoryId || '');
    setEditCategoryLabel(loc.primaryCategory || '');
    setEditAdditionalCategories(
      Array.isArray(loc.additionalCategories) ? loc.additionalCategories : []
    );
    setEditDescription(loc.description || '');
    setEditOpeningYear(loc.openingDate?.year ? String(loc.openingDate.year) : '');
    setEditOpeningMonth(loc.openingDate?.month ? String(loc.openingDate.month) : '');
    setEditOpeningDay(loc.openingDate?.day ? String(loc.openingDate.day) : '');
    setEditPhone(loc.primaryPhone || '');
    setEditAdditionalPhones(Array.isArray(loc.additionalPhones) ? loc.additionalPhones : []);
    setNewExtraPhone('');
    setEditWebsite(loc.websiteUri || '');
    setShowStorefront(Boolean(loc.storefrontAddress?.addressLines?.length));
    setEditAddressLine(loc.storefrontAddress?.addressLines?.[0] || '');
    setEditLocality(loc.storefrontAddress?.locality || '');
    setEditAdminArea(loc.storefrontAddress?.administrativeArea || '');
    setEditPostalCode(loc.storefrontAddress?.postalCode || '');
    setEditRegionCode(loc.storefrontAddress?.regionCode || 'UG');
    setServiceAreaList(Array.isArray(loc.serviceAreaPlaces) ? loc.serviceAreaPlaces : []);
    setNewServiceArea('');
    setEditHoursMode(resolveHoursMode(loc));
    setEditHours(buildWeekHours(loc.regularHours?.periods));
    setEditSpecialHours(buildSpecialHoursDraft(loc.specialHours?.specialHourPeriods));
    setEditLabelsList(Array.isArray(loc.labels) ? loc.labels : []);
    setNewLabelInput('');
    setAttrMeta([]);
    setAttrValues({});
    setDirtyAttrIds([]);
    setServiceItems(Array.isArray(loc.serviceItems) ? loc.serviceItems : []);
    setPostCtaUrl(loc.websiteUri || business.website || '');
    setPosts([]);
    setMediaItems([]);
    setReviews([]);
    setReviewsMeta(null);
    setInsights(null);
    loadedMediaForRef.current = '';
    loadedPostsForRef.current = '';
    loadedProductsForRef.current = '';
    loadedReviewsForRef.current = '';
    loadedPerfForRef.current = '';
    loadedAttrsForRef.current = '';
  };

  useEffect(() => {
    return () => {
      if (productPollTimerRef.current !== null) {
        window.clearTimeout(productPollTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const nextOAuthAt = connection?.lastOAuthAt;
    if (nextOAuthAt && nextOAuthAt !== prevOAuthAtRef.current) {
      prevOAuthAtRef.current = nextOAuthAt;
      setMerchantSetupIssue(null);
      setShowManualMerchantIdInput(false);
      setErrorMsgState('');
      loadedProductsForRef.current = '';
      if (activeView === 'products' && selectedLoc?.name) {
        void handleLoadMerchantProducts(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection?.lastOAuthAt]);

  const triggerReconnectGoogle = () => {
    if (activeView === 'products') {
      saveOAuthReturnContext({
        section: 'google',
        provider: 'google:google-business-profile',
        googleServiceId: 'google-business-profile',
        gbpView: 'products',
      });
    }
    return onOAuthConnect();
  };

  useEffect(() => {
    const cfgId = connection?.config?.merchantId || '';
    if (cfgId && !merchantIdActive) {
      setMerchantIdActive(cfgId);
      setMerchantIdInput(cfgId);
    }
    if (connection?.config?.siteVerificationToken && !savedVerifyToken) {
      setSavedVerifyToken(connection.config.siteVerificationToken);
      if (!verifyTagInput) {
        setVerifyTagInput(
          `<meta name="google-site-verification" content="${connection.config.siteVerificationToken}" />`
        );
      }
    }
    if (connection?.config?.siteVerificationFile && !savedVerifyFile) {
      setSavedVerifyFile(connection.config.siteVerificationFile);
      if (!verifyTagInput) {
        setVerifyTagInput(connection.config.siteVerificationFile);
      }
    }
    if (connection?.config?.merchantStoreUrl && !verifyStoreUrl) {
      setVerifyStoreUrl(connection.config.merchantStoreUrl);
      setHomepageUri(connection.config.merchantStoreUrl);
    }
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
      setErrorMsgState('');
      if (!selectedLocName) {
        selectLocation(nextLocs[0]);
        const returnView = pendingReturnGbpViewRef.current;
        pendingReturnGbpViewRef.current = undefined;
        setActiveView(isShoppingMode || returnView === 'products' ? 'products' : 'home');
      }
    } else if (nextLocErr) {
      setErrorMsgState(nextLocErr);
    }
    if (!connection?.connected) {
      autoFetchedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    connection?.connected,
    connection?.config?.merchantId,
    connection?.config?.siteVerificationToken,
    connection?.config?.siteVerificationFile,
    connection?.config?.merchantStoreUrl,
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
        if (activeView === 'accounts') setActiveView(isShoppingMode ? 'products' : 'home');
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

  const handleLoadMerchantProducts = async (silent = false, overrideMerchantId?: string) => {
    if (!selectedLoc?.name) return;
    if (!silent) {
      setBusy('products');
      setErrorMsgState('');
    }
    const regionCode =
      (selectedLoc.storefrontAddress?.regionCode || business.countryCode || 'UG')
        .trim()
        .toUpperCase()
        .slice(0, 2) || 'UG';
    const contentLanguage =
      String(business.language || 'en')
        .trim()
        .replace(/_/g, '-')
        .toLowerCase()
        .split('-')[0]
        .replace(/[^a-z]/g, '')
        .slice(0, 2) || 'en';
    const targetMerchantId = (overrideMerchantId ?? merchantIdActive).replace(/[^0-9]/g, '');

    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'list_products', {
      regionCode,
      feedLabel: regionCode,
      contentLanguage,
      ...(targetMerchantId ? { merchantId: targetMerchantId } : {}),
    });
    if (!silent) setBusy(null);

    if (res.ok && res.result) {
      const mId = String(res.result.merchantId || targetMerchantId || '');
      if (mId) {
        setMerchantIdActive(mId);
        setMerchantIdInput(mId);
      }
      if (Array.isArray(res.result.merchantAccounts)) {
        setMerchantAccounts(res.result.merchantAccounts);
      }
      setGbpMerchantLinked(Boolean(res.result.gbpLinked));
      setHomepageClaimed(Boolean(res.result.homepageClaimed));
      if (res.result.homepageUri) {
        setHomepageUri(String(res.result.homepageUri));
        if (!verifyStoreUrl) setVerifyStoreUrl(String(res.result.homepageUri));
      }
      if (res.result.siteVerificationToken) {
        setSavedVerifyToken(String(res.result.siteVerificationToken));
      }
      if (res.result.siteVerificationFile) {
        setSavedVerifyFile(String(res.result.siteVerificationFile));
      }
      setMerchantProducts(Array.isArray(res.result.products) ? res.result.products : []);
      setMerchantSetupIssue(null);
      loadedProductsForRef.current = selectedLoc.name;
      if (!silent) {
        onBanner('success', `Synced ${Array.isArray(res.result.products) ? res.result.products.length : 0} product(s) from Google Products.`);
      }
    } else {
      if (Array.isArray(res.merchantAccounts) && res.merchantAccounts.length > 0) {
        setMerchantAccounts(res.merchantAccounts);
      }
      setMerchantSetupIssue({
        error: res.error || 'Could not connect to Google Products.',
        needsMerchantReauth: res.needsMerchantReauth,
        needsMerchantApiEnable: res.needsMerchantApiEnable,
        needsMerchantId: res.needsMerchantId,
        noMerchantAccount: res.noMerchantAccount,
      });
      if (!silent) {
        setErrorMsg(res.error || 'Could not load Google Products.');
      }
    }
  };

  const handleSaveMerchantId = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanId = merchantIdInput.replace(/[^0-9]/g, '').trim();
    if (!cleanId) {
      setErrorMsg('Enter your numeric Google Merchant Center ID.');
      return;
    }
    setBusy('save-merchant');
    setErrorMsgState('');
    const saved = await IntegrationsService.saveGoogleConfig({
      serviceId: 'google-business-profile',
      merchantId: cleanId,
    });
    setBusy(null);
    if (!saved.ok) {
      setErrorMsg(saved.error || 'Could not save Merchant Center ID.');
      return;
    }
    setMerchantIdActive(cleanId);
    setMerchantIdInput(cleanId);
    setShowMerchantIdEdit(false);
    await onRefreshStatus();
    await handleLoadMerchantProducts(false, cleanId);
  };

  const handleLinkMerchantAccount = async () => {
    const cleanId = (merchantIdInput || merchantIdActive).replace(/[^0-9]/g, '').trim();
    if (!cleanId) {
      setErrorMsg('Enter or select a Google Merchant Center ID first.');
      return;
    }
    setBusy('link-merchant');
    setErrorMsgState('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'link_merchant_gbp', {
      merchantId: cleanId,
      gbpEmail: connection?.accountEmail || business.email || '',
    });
    setBusy(null);
    if (res.ok) {
      setGbpMerchantLinked(true);
      await onRefreshStatus();
      onBanner('success', `Linked "${selectedLoc?.title || 'your Business Profile'}" with Google Products (Merchant Center #${cleanId}).`);
    } else {
      setErrorMsg(res.error || 'Could not link Business Profile with Google Merchant Center.');
    }
  };

  const handleCopyStoreUrl = async (urlToCopy: string) => {
    const clean = urlToCopy.trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedStoreUrl(true);
      window.setTimeout(() => setCopiedStoreUrl(false), 2200);
    } catch {
      onBanner('info', `Copy your Briivu store URL: ${clean}`);
    }
  };

  const handleVerifyMerchantStore = async (e?: React.FormEvent, claimOnly = false) => {
    e?.preventDefault();
    const effectiveUrl = (verifyStoreUrl || stockCatalogUrl || '').trim();
    const cleanStoreUrl = effectiveUrl ? normalizeEmailHref(effectiveUrl) : '';
    if (effectiveUrl && !cleanStoreUrl) {
      setErrorMsg('Enter a valid Briivu store URL starting with https://');
      return;
    }
    if (!claimOnly && !verifyTagInput.trim() && !savedVerifyToken && !savedVerifyFile) {
      setErrorMsg(
        'Paste the Google HTML tag (<meta name="google-site-verification" content="..." />) or filename (googleXXXX.html) from Google Merchant Center.'
      );
      return;
    }

    setBusy('verify-store');
    setErrorMsgState('');
    setVerifyFeedbackMsg('');

    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'verify_store', {
      merchantId: (merchantIdInput || merchantIdActive).replace(/[^0-9]/g, '') || undefined,
      storeUrl: cleanStoreUrl || undefined,
      verificationTag: claimOnly ? undefined : verifyTagInput.trim(),
      claimOnly,
    });
    setBusy(null);

    if (res.ok && res.result) {
      if (res.result.siteVerificationToken) {
        setSavedVerifyToken(String(res.result.siteVerificationToken));
      }
      if (res.result.siteVerificationFile) {
        setSavedVerifyFile(String(res.result.siteVerificationFile));
      }
      if (res.result.homepageUri) {
        setHomepageUri(String(res.result.homepageUri));
        setVerifyStoreUrl(String(res.result.homepageUri));
      } else if (cleanStoreUrl) {
        setVerifyStoreUrl(cleanStoreUrl);
      }
      const isClaimed = Boolean(res.result.homepageClaimed);
      setHomepageClaimed(isClaimed);
      const feedback = res.result.claimError
        ? `HTML verification is now live on your Briivu store page! Now click "Verify website" in Google Merchant Center to finish claiming. (${res.result.claimError})`
        : String(res.result.claimMessage || 'HTML verification saved on your Briivu store page.');
      setVerifyFeedbackMsg(feedback);
      await onRefreshStatus();
      onBanner(
        'success',
        isClaimed
          ? 'Your Briivu online store is now verified & claimed in Google Merchant Center!'
          : 'Google verification HTML tag is live on your Briivu store page! Finish clicking "Verify website" in Google Merchant Center.'
      );
    } else {
      setErrorMsg(res.error || 'Could not save store verification details.');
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

  const handleLoadAttributes = async (silent = false) => {
    if (!selectedLoc?.name) return;
    const key = `${selectedLoc.name}|${editCategoryId}|${editRegionCode}`;
    if (!silent) {
      setBusy('attrs');
      setErrorMsg('');
    }
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'attributes', {
      locationName: selectedLoc.name,
      primaryCategoryId: editCategoryId || selectedLoc.primaryCategoryId,
      regionCode: editRegionCode || selectedLoc.storefrontAddress?.regionCode || 'UG',
    });
    if (!silent) setBusy(null);
    if (res.ok && res.result) {
      const list: GbpAttributeItem[] = Array.isArray(res.result.attributes)
        ? res.result.attributes
        : [];
      const meta: GbpAttributeMetadataItem[] = Array.isArray(res.result.metadata)
        ? res.result.metadata
        : [];
      const valueMap: Record<string, GbpAttributeItem> = {};
      for (const item of list) {
        if (item?.name) valueMap[item.name] = item;
      }
      setAttrMeta(meta);
      setAttrValues(valueMap);
      setDirtyAttrIds([]);
      loadedAttrsForRef.current = key;
    } else if (!silent) {
      setErrorMsg(res.error || 'Could not load Google Business attributes.');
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
    if (activeView === 'products' && loadedProductsForRef.current !== selectedLoc.name) {
      void handleLoadMerchantProducts(true);
    }
    if (activeView === 'reviews' && loadedReviewsForRef.current !== selectedLoc.name) {
      void handleLoadReviews(true);
    }
    if (activeView === 'performance' && loadedPerfForRef.current !== selectedLoc.name) {
      void handleLoadPerformance(true);
    }
    if (activeView === 'edit-profile' && editTab === 'more') {
      const attrKey = `${selectedLoc.name}|${editCategoryId}|${editRegionCode}`;
      if (loadedAttrsForRef.current !== attrKey) {
        void handleLoadAttributes(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, editTab, isConnected, selectedLoc?.name]);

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
    if (!selectedLoc)
      return {
        score: 0,
        missing: [] as Array<{ label: string; view: GbpView; tab?: EditProfileTab }>,
      };
    const checks: Array<{ ok: boolean; label: string; view: GbpView; tab?: EditProfileTab }> = [
      { ok: Boolean(selectedLoc.primaryCategory), label: 'Category', view: 'edit-profile', tab: 'about' },
      { ok: Boolean(selectedLoc.description && selectedLoc.description.length > 20), label: 'Description', view: 'edit-profile', tab: 'about' },
      { ok: Boolean(selectedLoc.primaryPhone), label: 'Phone number', view: 'edit-profile', tab: 'contact' },
      { ok: Boolean(selectedLoc.websiteUri), label: 'Website', view: 'edit-profile', tab: 'contact' },
      { ok: Boolean(selectedLoc.address || selectedLoc.serviceAreaPlaces?.length), label: 'Location / Service area', view: 'edit-profile', tab: 'location' },
      { ok: Boolean(selectedLoc.regularHours?.periods?.length), label: 'Opening hours', view: 'edit-profile', tab: 'hours' },
      { ok: Boolean(currentLogo), label: 'Logo', view: 'logo' },
      { ok: Boolean(currentCover), label: 'Cover photo', view: 'cover' },
      { ok: mediaItems.length >= 2, label: 'Photos', view: 'photos' },
      { ok: serviceItems.length > 0, label: 'Services', view: 'services' },
    ];
    const done = checks.filter((c) => c.ok).length;
    return {
      score: Math.round((done / checks.length) * 100),
      missing: checks.filter((c) => !c.ok).map(({ label, view, tab }) => ({ label, view, tab })),
    };
  }, [selectedLoc, currentLogo, currentCover, mediaItems.length, serviceItems.length]);

  const openSection = (view: GbpView, tab?: EditProfileTab) => {
    setErrorMsg('');
    setShowProfileMenu(false);
    if (view === 'hours') {
      setEditTab('hours');
      setActiveView('edit-profile');
      return;
    }
    if (view === 'edit-profile') {
      setEditTab(tab || 'about');
    } else if (view === 'add-update') {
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

  const applyLocationUpdate = async (
    busyKey: string,
    payload: Record<string, any>,
    successMsg: string
  ) => {
    if (!selectedLoc) return;
    setBusy(busyKey);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'update_location', {
      locationName: selectedLoc.name,
      ...payload,
    });
    setBusy(null);
    if (res.ok) {
      if (Array.isArray(res.result?.locations)) {
        setLocations(res.result.locations);
        const updated = res.result.locations.find((l: BusinessLocationItem) => l.name === selectedLoc.name);
        if (updated) {
          setEditAdditionalCategories(
            Array.isArray(updated.additionalCategories) ? updated.additionalCategories : []
          );
        }
      }
      await onRefreshStatus();
      onBanner('success', successMsg);
    } else {
      setErrorMsg(res.error || 'Could not update Google Business Profile.');
    }
  };

  const handleSaveAbout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc) return;
    if (!editTitle.trim()) {
      setErrorMsg('Business name cannot be empty.');
      return;
    }
    const yearNum = Number(editOpeningYear);
    const monthNum = Number(editOpeningMonth || 1);
    const dayNum = Number(editOpeningDay || 1);
    const openingDate =
      editOpeningYear.trim() && Number.isFinite(yearNum) && yearNum > 1900
        ? {
            year: Math.floor(yearNum),
            month: Math.min(12, Math.max(1, Math.floor(monthNum))),
            day: Math.min(31, Math.max(1, Math.floor(dayNum))),
          }
        : undefined;

    await applyLocationUpdate(
      'save-about',
      {
        title: editTitle.trim(),
        primaryCategoryId: editCategoryId || undefined,
        additionalCategoryIds: editAdditionalCategories.map((c) => c.name),
        description: editDescription,
        ...(openingDate ? { openStatus: selectedLoc.openStatus || 'OPEN', openingDate } : {}),
      },
      'About details saved to Google Business Profile.'
    );
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc) return;
    const cleanedExtras = editAdditionalPhones.map((p) => p.trim()).filter(Boolean).slice(0, 2);
    await applyLocationUpdate(
      'save-contact',
      {
        primaryPhone: editPhone.trim(),
        additionalPhones: cleanedExtras,
        websiteUri: editWebsite.trim() || undefined,
      },
      'Contact information saved to Google Business Profile.'
    );
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc) return;
    const payload: Record<string, any> = {};
    if (showStorefront && (editAddressLine.trim() || editLocality.trim())) {
      payload.storefrontAddress = {
        regionCode: editRegionCode.trim() || 'UG',
        addressLines: editAddressLine.trim() ? [editAddressLine.trim()] : [],
        locality: editLocality.trim(),
        administrativeArea: editAdminArea.trim(),
        postalCode: editPostalCode.trim(),
      };
    }
    if (serviceAreaList.length > 0) {
      payload.serviceAreaPlaces = serviceAreaList;
      payload.showStorefrontAddress = showStorefront && Boolean(editAddressLine.trim());
    }
    if (Object.keys(payload).length === 0) {
      setErrorMsg('Enter a storefront address or add at least one service area before saving.');
      return;
    }
    await applyLocationUpdate(
      'save-location',
      payload,
      'Location & service areas saved to Google Business Profile.'
    );
  };

  const handleSaveHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc) return;
    const openStatus =
      editHoursMode === 'CLOSED_TEMPORARILY'
        ? 'CLOSED_TEMPORARILY'
        : editHoursMode === 'CLOSED_PERMANENTLY'
          ? 'CLOSED_PERMANENTLY'
          : 'OPEN';

    const periods =
      editHoursMode === 'OPEN_WITH_HOURS'
        ? editHours
            .filter((d) => d.open)
            .map((d) => ({
              openDay: d.day,
              openTime: parseTimeStr(d.openTime, 8),
              closeDay: d.day,
              closeTime: parseTimeStr(d.closeTime, 18),
            }))
        : editHoursMode === 'OPEN_NO_HOURS'
          ? []
          : undefined;

    const specialHourPeriods = editSpecialHours
      .map((sp) => {
        const [y, m, d] = sp.date.split('-').map((n) => Number(n));
        if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
        return {
          startDate: { year: y, month: m, day: d },
          endDate: { year: y, month: m, day: d },
          closed: sp.closed,
          ...(sp.closed
            ? {}
            : {
                openTime: parseTimeStr(sp.openTime, 9),
                closeTime: parseTimeStr(sp.closeTime, 17),
              }),
        };
      })
      .filter(Boolean);

    await applyLocationUpdate(
      'save-hours',
      {
        openStatus,
        ...(periods !== undefined ? { regularHours: { periods } } : {}),
        specialHours: { specialHourPeriods },
      },
      'Opening hours saved to Google.'
    );
  };

  const handleSaveAttributes = async () => {
    if (!selectedLoc) return;
    if (dirtyAttrIds.length === 0) {
      setErrorMsg('Change at least one attribute before saving.');
      return;
    }
    const payloadAttrs = dirtyAttrIds
      .map((id) => attrValues[id])
      .filter((a): a is GbpAttributeItem => Boolean(a && a.name));

    setBusy('save-attrs');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction(
      'google-business-profile',
      'update_attributes',
      {
        locationName: selectedLoc.name,
        attributeMask: dirtyAttrIds,
        attributes: payloadAttrs,
      }
    );
    setBusy(null);
    if (res.ok) {
      setDirtyAttrIds([]);
      onBanner('success', 'Business attributes saved to Google.');
    } else {
      setErrorMsg(res.error || 'Could not update business attributes.');
    }
  };

  const handleSaveMoreDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc) return;
    await applyLocationUpdate(
      'save-more',
      {
        storeCode: editStoreCode.trim(),
        labels: editLabelsList,
      },
      'Store code & labels saved to Google.'
    );
  };

  const setPrimaryCategoryChoice = (cat: CategoryOption) => {
    const prevPrimary: CategoryOption | null =
      editCategoryId && editCategoryLabel
        ? { name: editCategoryId, displayName: editCategoryLabel }
        : null;
    setEditCategoryId(cat.name);
    setEditCategoryLabel(cat.displayName);
    setEditAdditionalCategories((prev) => {
      const withoutNew = prev.filter((item) => item.name !== cat.name);
      if (prevPrimary && prevPrimary.name !== cat.name && withoutNew.length < 9) {
        return [prevPrimary, ...withoutNew.filter((item) => item.name !== prevPrimary.name)];
      }
      return withoutNew;
    });
  };

  const addAdditionalCategoryChoice = (cat: CategoryOption) => {
    if (cat.name === editCategoryId) return;
    setEditAdditionalCategories((prev) => {
      if (prev.some((c) => c.name === cat.name) || prev.length >= 9) return prev;
      return [...prev, cat];
    });
  };

  const updateAttributeDraft = (meta: GbpAttributeMetadataItem, nextItem: GbpAttributeItem) => {
    setAttrValues((prev) => ({ ...prev, [meta.parent]: nextItem }));
    setDirtyAttrIds((prev) => (prev.includes(meta.parent) ? prev : [...prev, meta.parent]));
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

  const formatGbpDateIso = (d?: { year?: number; month?: number; day?: number }, fallback?: string) => {
    if (d?.year && d?.month && d?.day) {
      return `${String(d.year).padStart(4, '0')}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
    }
    return fallback || new Date().toISOString().slice(0, 10);
  };

  const openEditPostModal = (post: GbpPostItem) => {
    setErrorMsgState('');
    setEditingPost(post);
    setEditPostSummary(post.summary || '');
    setEditPostPhotoUrl('');
    setEditPostPhotoPreview(post.mediaUrl || '');
    setEditPostPhotoDataUrl('');
    setEditPostRemoveMedia(false);
    setEditPostCtaType(post.callToAction?.actionType || 'NONE');
    setEditPostCtaUrl(
      post.callToAction?.url ||
        post.offer?.redeemOnlineUrl ||
        selectedLoc?.websiteUri ||
        business.website ||
        ''
    );
    setEditPostEventTitle(post.event?.title || '');
    setEditPostStartDate(
      formatGbpDateIso(post.event?.schedule?.startDate, new Date().toISOString().slice(0, 10))
    );
    setEditPostEndDate(
      formatGbpDateIso(
        post.event?.schedule?.endDate,
        new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
      )
    );
    setEditPostCoupon(post.offer?.couponCode || '');
    setEditPostTerms(post.offer?.termsConditions || '');
  };

  const handleSaveEditedPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;
    const cleanSummary = editPostSummary.trim();
    if (!cleanSummary) {
      setErrorMsg('Write your post message before saving.');
      return;
    }

    const topicType = ['STANDARD', 'OFFER', 'EVENT'].includes(editingPost.topicType)
      ? editingPost.topicType
      : 'STANDARD';

    setBusy(`edit-post:${editingPost.name}`);
    setErrorMsgState('');

    let resolvedMediaUrl = editPostPhotoUrl.trim();
    const isUsableExternalMedia =
      Boolean(resolvedMediaUrl) &&
      isSafeHttpUrl(resolvedMediaUrl) &&
      !/\.webp(?:[?#]|$)/i.test(resolvedMediaUrl) &&
      !/googleusercontent\.com/i.test(resolvedMediaUrl);
    if (!isUsableExternalMedia) {
      resolvedMediaUrl = '';
      if (!editPostRemoveMedia && editPostPhotoDataUrl) {
        const isPng = editPostPhotoDataUrl.startsWith('data:image/png');
        const upRes = await CloudflareService.uploadFile({
          filename: `gbp_edit_${Date.now()}.${isPng ? 'png' : 'jpg'}`,
          data: editPostPhotoDataUrl,
          mimeType: isPng ? 'image/png' : 'image/jpeg',
          folder: 'photos',
          force: true,
          skipOptimization: true,
          timeoutMs: 45000,
        }).catch(() => null);
        if (upRes?.success && upRes.url && /^https?:\/\//i.test(upRes.url)) {
          resolvedMediaUrl = upRes.url;
          setEditPostPhotoUrl(upRes.url);
        }
      }
    }

    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'update_post', {
      postName: editingPost.name,
      topicType,
      summary: cleanSummary,
      ...(editPostRemoveMedia
        ? { removeMedia: true }
        : resolvedMediaUrl
          ? { mediaUrl: resolvedMediaUrl }
          : editPostPhotoDataUrl
            ? { imageDataUrl: editPostPhotoDataUrl }
            : {}),
      ...(topicType !== 'OFFER'
        ? {
            ctaType: editPostCtaType,
            ctaUrl: editPostCtaUrl.trim() || undefined,
          }
        : {}),
      ...(topicType !== 'STANDARD'
        ? {
            eventTitle: editPostEventTitle.trim() || undefined,
            startDate: editPostStartDate,
            endDate: editPostEndDate,
          }
        : {}),
      ...(topicType === 'OFFER'
        ? {
            couponCode: editPostCoupon.trim(),
            redeemUrl: isSafeHttpUrl(editPostCtaUrl) ? editPostCtaUrl.trim() : '',
            terms: editPostTerms.trim(),
          }
        : {}),
    });

    setBusy(null);
    if (res.ok && res.result?.post) {
      const updatedPost: GbpPostItem = res.result.post;
      setPosts((prev) =>
        prev.map((item) =>
          item.name === editingPost.name
            ? {
                ...updatedPost,
                mediaUrl: editPostRemoveMedia
                  ? undefined
                  : updatedPost.mediaUrl || editPostPhotoPreview || item.mediaUrl,
              }
            : item
        )
      );
      setEditingPost(null);
      onBanner('success', 'Post updated on Google Business Profile!');
    } else {
      setErrorMsg(res.error || 'Could not update post.');
    }
  };

  const handleDeletePost = async (postName: string) => {
    setBusy(`del-post:${postName}`);
    setErrorMsgState('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'delete_post', {
      postName,
    });
    setBusy(null);
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.name !== postName));
      onBanner('success', 'Post removed from Google Business Profile.');
    } else {
      setErrorMsg(res.error || 'Could not delete post.');
    }
  };

  const handlePublishMedia = async (
    category: string,
    url: string,
    done?: () => void,
    imageDataUrl?: string
  ) => {
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    const cleanDataUrl = (imageDataUrl || '').trim();
    const cleanUrl = (url || '').trim();
    if (!cleanDataUrl && !isSafeHttpUrl(cleanUrl)) {
      setErrorMsg('Upload a JPG or PNG photo from your device or enter a valid public URL starting with https://');
      return;
    }
    setBusy(`add-media:${category}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'add_media', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
      category,
      ...(cleanUrl && isSafeHttpUrl(cleanUrl) ? { sourceUrl: cleanUrl } : {}),
      ...(cleanDataUrl ? { imageDataUrl: cleanDataUrl } : {}),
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
    setErrorMsgState('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'delete_media', {
      mediaName,
    });
    setBusy(null);
    if (res.ok) {
      setMediaItems((prev) => prev.filter((m) => m.name !== mediaName));
      onBanner('success', 'Photo removed from profile.');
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
    setErrorMsgState('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'delete_review_reply', {
      reviewName,
    });
    setBusy(null);
    if (res.ok) {
      setReviews((prev) =>
        prev.map((r) => (r.name === reviewName ? { ...r, replyComment: undefined } : r))
      );
      onBanner('success', 'Review reply removed.');
    } else {
      setErrorMsg(res.error || 'Could not remove review reply.');
    }
  };

  const handleDeleteMerchantProduct = async (prod: GbpMerchantProductItem) => {
    setBusy(`del-product:${prod.offerId}`);
    setErrorMsgState('');
    const regionCode =
      (selectedLoc?.storefrontAddress?.regionCode || business.countryCode || 'UG')
        .trim()
        .toUpperCase()
        .slice(0, 2) || 'UG';
    const defaultContentLanguage =
      String(business.language || 'en')
        .trim()
        .replace(/_/g, '-')
        .toLowerCase()
        .split('-')[0]
        .replace(/[^a-z]/g, '')
        .slice(0, 2) || 'en';
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'delete_product', {
      merchantId: merchantIdActive || undefined,
      offerId: prod.offerId,
      dataSource: prod.dataSource,
      contentLanguage: prod.contentLanguage || defaultContentLanguage,
      feedLabel: prod.feedLabel || regionCode,
    });
    setBusy(null);
    if (res.ok) {
      setMerchantProducts((prev) => prev.filter((p) => p.offerId !== prod.offerId));
      if (editingOfferId === prod.offerId) {
        resetAddProductForm();
      }
      onBanner('success', `"${prod.title}" removed from Google Products.`);
    } else {
      setErrorMsg(res.error || 'Could not delete product from Google Products.');
    }
  };

  const handleConfirmPendingDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    if (target.kind === 'post') {
      await handleDeletePost(target.targetName);
    } else if (target.kind === 'media') {
      await handleDeleteMedia(target.targetName);
    } else if (target.kind === 'review-reply') {
      await handleDeleteReviewReply(target.targetName);
    } else if (target.kind === 'product' && target.productItem) {
      await handleDeleteMerchantProduct(target.productItem);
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

  const stockCatalogUrl = useMemo(() => {
    const ownerEmail = StorageService.getAuthUser()?.email || business.email;
    const url = QRHostingService.getStockQrUrl(business.name || selectedLoc?.title, ownerEmail);
    return normalizeEmailHref(url) || '';
  }, [business.name, business.email, selectedLoc?.title]);

  const gbpProductCategoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of productCategories) {
      if (c?.name?.trim()) set.add(c.name.trim());
    }
    for (const p of inventoryProducts) {
      if (p?.category?.trim()) set.add(p.category.trim());
    }
    for (const c of customGbpCategories) {
      if (c.trim()) set.add(c.trim());
    }
    if (selectedLoc?.primaryCategory?.trim()) {
      set.add(selectedLoc.primaryCategory.trim());
    }
    const defaults = [
      'Featured Products',
      'New Arrivals',
      'Electronics & Accessories',
      'Fashion & Apparel',
      'Food & Beverages',
      'Health & Beauty',
      'Home & Living',
      'General Merchandise',
    ];
    for (const d of defaults) set.add(d);
    return Array.from(set);
  }, [productCategories, inventoryProducts, customGbpCategories, selectedLoc?.primaryCategory]);

  const filteredStockProducts = useMemo(() => {
    const q = addProdSearch.trim().toLowerCase();
    if (!q) return inventoryProducts;
    return inventoryProducts.filter((p) => {
      const catObj = p.categoryId ? productCategories.find((c) => c.id === p.categoryId) : undefined;
      const catName = (p.category || catObj?.name || '').toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        catName.includes(q)
      );
    });
  }, [inventoryProducts, productCategories, addProdSearch]);

  const handleSelectStockProductForGbp = (prodId: string) => {
    const prod = inventoryProducts.find((p) => p.id === prodId);
    if (!prod) return;

    const jobId = ++stockPhotoJobRef.current;
    setErrorMsg('');
    setSelectedStockProductId(prod.id);
    setAddProdName((prod.name || '').trim().slice(0, 58));

    const matchedCatObj = prod.categoryId
      ? productCategories.find((c) => c.id === prod.categoryId)
      : undefined;
    const resolvedCategory = (prod.category || matchedCatObj?.name || '').trim();
    if (resolvedCategory) {
      setCustomGbpCategories((prev) =>
        prev.includes(resolvedCategory) ? prev : [resolvedCategory, ...prev]
      );
      setAddProdCategory(resolvedCategory);
      setAddProdCustomCategory('');
    } else if (!addProdCategory) {
      setAddProdCategory('Featured Products');
    }

    setAddProdPrice(
      prod.sellingPrice && Number(prod.sellingPrice) > 0 ? String(prod.sellingPrice) : ''
    );
    setAddProdDescription((prod.description || '').trim().slice(0, 1000));

    if (!addProdLandingUrl.trim()) {
      const defaultUrl =
        stockCatalogUrl ||
        normalizeEmailHref(selectedLoc?.websiteUri) ||
        normalizeEmailHref(business.website) ||
        '';
      if (defaultUrl) setAddProdLandingUrl(defaultUrl);
    }

    const rawImg = (prod.image || '').trim();
    if (rawImg) {
      const isDirectGbpUrl =
        isSafeHttpUrl(rawImg) &&
        !/\.webp(?:[?#]|$)/i.test(rawImg) &&
        !/googleusercontent\.com/i.test(rawImg);
      setAddProdPhotoPreview(rawImg);
      setAddProdPhotoUrl(isDirectGbpUrl ? rawImg : '');
      setAddProdPhotoDataUrl('');
      void convertImageSrcToGbpDataUrl(rawImg).then(async (preparedDataUrl) => {
        if (stockPhotoJobRef.current !== jobId) return;
        if (!preparedDataUrl) return;
        setAddProdPhotoDataUrl(preparedDataUrl);
        if (!isDirectGbpUrl) {
          const isPng = preparedDataUrl.startsWith('data:image/png');
          const upRes = await CloudflareService.uploadFile({
            filename: `gbp_product_${Date.now()}.${isPng ? 'png' : 'jpg'}`,
            data: preparedDataUrl,
            mimeType: isPng ? 'image/png' : 'image/jpeg',
            folder: 'photos',
            force: true,
            skipOptimization: true,
            timeoutMs: 45000,
          }).catch(() => null);
          if (
            stockPhotoJobRef.current === jobId &&
            upRes?.success &&
            upRes.url &&
            /^https?:\/\//i.test(upRes.url)
          ) {
            setAddProdPhotoUrl(upRes.url);
          }
        }
      });
    } else {
      setAddProdPhotoPreview('');
      setAddProdPhotoUrl('');
      setAddProdPhotoDataUrl('');
    }
  };

  const resetAddProductForm = () => {
    stockPhotoJobRef.current += 1;
    setEditingOfferId(null);
    setSelectedStockProductId('');
    setAddProdPhotoUrl('');
    setAddProdPhotoPreview('');
    setAddProdPhotoDataUrl('');
    setAddProdName('');
    setAddProdCategory('');
    setAddProdCustomCategory('');
    setAddProdPrice('');
    setAddProdDescription('');
    setAddProdLandingUrl('');
  };

  const handleStartEditMerchantProduct = (prod: GbpMerchantProductItem) => {
    stockPhotoJobRef.current += 1;
    setErrorMsgState('');
    setEditingOfferId(prod.offerId);
    setSelectedStockProductId('');
    setAddProdName((prod.title || '').slice(0, 58));

    const cat = (prod.category || '').trim();
    if (cat) {
      setCustomGbpCategories((prev) => (prev.includes(cat) ? prev : [cat, ...prev]));
      setAddProdCategory(cat);
      setAddProdCustomCategory('');
    }
    setAddProdPrice(prod.price || '');
    setAddProdDescription((prod.description || '').slice(0, 1000));
    setAddProdLandingUrl(prod.landingUrl || '');
    setAddProdPhotoUrl(prod.imageUrl || '');
    setAddProdPhotoPreview(prod.imageUrl || '');
    setAddProdPhotoDataUrl('');
    window.setTimeout(() => {
      productFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handlePublishGbpProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;

    const cleanName = addProdName.trim().slice(0, 58);
    if (!cleanName) {
      setErrorMsg('Enter a Product name.');
      return;
    }

    const resolvedCat =
      addProdCategory === '__CUSTOM__'
        ? addProdCustomCategory.trim()
        : addProdCategory.trim();
    if (!resolvedCat) {
      setErrorMsg('Select a category for your product.');
      return;
    }

    let cleanLandingUrl = '';
    if (addProdLandingUrl.trim()) {
      const norm = normalizeEmailHref(addProdLandingUrl.trim());
      if (!norm) {
        setErrorMsg('Enter a valid Product landing page URL (for example: https://briivu.com).');
        return;
      }
      cleanLandingUrl = norm;
      if (norm !== addProdLandingUrl) setAddProdLandingUrl(norm);
    }
    const effectiveLandingUrl =
      cleanLandingUrl ||
      stockCatalogUrl ||
      normalizeEmailHref(selectedLoc.websiteUri) ||
      normalizeEmailHref(business.website) ||
      'https://briivu.com';

    setBusy('publish-product');
    setErrorMsgState('');

    let resolvedSourceUrl = addProdPhotoUrl.trim();
    const isUsableSourceUrl =
      Boolean(resolvedSourceUrl) &&
      isSafeHttpUrl(resolvedSourceUrl) &&
      !/\.webp(?:[?#]|$)/i.test(resolvedSourceUrl) &&
      !/googleusercontent\.com/i.test(resolvedSourceUrl);
    if (!isUsableSourceUrl) {
      resolvedSourceUrl = '';
      if (addProdPhotoDataUrl) {
        const isPng = addProdPhotoDataUrl.startsWith('data:image/png');
        const upRes = await CloudflareService.uploadFile({
          filename: `gbp_product_${Date.now()}.${isPng ? 'png' : 'jpg'}`,
          data: addProdPhotoDataUrl,
          mimeType: isPng ? 'image/png' : 'image/jpeg',
          folder: 'photos',
          force: true,
          skipOptimization: true,
          timeoutMs: 45000,
        }).catch(() => null);
        if (upRes?.success && upRes.url && /^https?:\/\//i.test(upRes.url)) {
          resolvedSourceUrl = upRes.url;
          setAddProdPhotoUrl(upRes.url);
        }
      }
    }

    const regionCode =
      (selectedLoc.storefrontAddress?.regionCode || business.countryCode || 'UG')
        .trim()
        .toUpperCase()
        .slice(0, 2) || 'UG';
    const contentLanguage =
      String(business.language || 'en')
        .trim()
        .replace(/_/g, '-')
        .toLowerCase()
        .split('-')[0]
        .replace(/[^a-z]/g, '')
        .slice(0, 2) || 'en';

    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'publish_product', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
      regionCode,
      feedLabel: regionCode,
      contentLanguage,
      storeCode: selectedLoc.storeCode || undefined,
      merchantId: merchantIdActive || undefined,
      offerId: editingOfferId || undefined,
      productName: cleanName,
      category: resolvedCat,
      price: addProdPrice.trim() || undefined,
      currency: business.currency || 'UGX',
      description: addProdDescription.trim() || undefined,
      landingUrl: effectiveLandingUrl,
      sourceUrl: resolvedSourceUrl || undefined,
      imageDataUrl: !resolvedSourceUrl && addProdPhotoDataUrl ? addProdPhotoDataUrl : undefined,
    });
    setBusy(null);

    if (res.ok && res.result?.product) {
      const publishedProd: GbpMerchantProductItem = res.result.product;
      setMerchantSetupIssue(null);
      if (res.result.merchantId) {
        setMerchantIdActive(String(res.result.merchantId));
        setMerchantIdInput(String(res.result.merchantId));
      }
      if (typeof res.result.gbpLinked === 'boolean') {
        setGbpMerchantLinked(res.result.gbpLinked);
      }
      if (addProdCategory === '__CUSTOM__' && resolvedCat) {
        setCustomGbpCategories((prev) =>
          prev.includes(resolvedCat) ? prev : [resolvedCat, ...prev]
        );
      }
      setMerchantProducts((prev) => [
        publishedProd,
        ...prev.filter((p) => p.offerId !== publishedProd.offerId),
      ]);
      const wasEditing = Boolean(editingOfferId);
      resetAddProductForm();

      if (publishedProd.approvalStatus === 'NOT_APPROVED') {
        const firstReason = publishedProd.rejectionReasons[0] || publishedProd.statusDetail;
        onBanner('error', `"${cleanName}" — Not approved by Google: ${firstReason}`);
      } else {
        onBanner(
          'success',
          `"${cleanName}" ${wasEditing ? 'updated in' : 'submitted to'} Google Products! Status: ${publishedProd.statusLabel} — ${publishedProd.statusDetail}`
        );
      }

      if (publishedProd.approvalStatus === 'PENDING') {
        if (productPollTimerRef.current !== null) {
          window.clearTimeout(productPollTimerRef.current);
        }
        productPollTimerRef.current = window.setTimeout(() => {
          void handleLoadMerchantProducts(true, String(res.result?.merchantId || merchantIdActive || ''));
        }, 12000);
      }
    } else {
      if (Array.isArray(res.merchantAccounts) && res.merchantAccounts.length > 0) {
        setMerchantAccounts(res.merchantAccounts);
      }
      if (
        res.needsMerchantReauth ||
        res.needsMerchantApiEnable ||
        res.needsMerchantId ||
        res.noMerchantAccount
      ) {
        setMerchantSetupIssue({
          error: res.error || 'Google Products connection needs setup.',
          needsMerchantReauth: res.needsMerchantReauth,
          needsMerchantApiEnable: res.needsMerchantApiEnable,
          needsMerchantId: res.needsMerchantId,
          noMerchantAccount: res.noMerchantAccount,
        });
      }
      setErrorMsg(res.error || 'Could not publish product to Google Products.');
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
    { id: 'products', label: 'Add products', icon: ShoppingBag, tint: 'bg-blue-100/90 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' },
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

  const renderSubViewBar = (
    title: string,
    subtitle?: string,
    rightSlot?: React.ReactNode,
    onBackOverride?: () => void
  ) => (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => (onBackOverride ? onBackOverride() : setActiveView('home'))}
          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          aria-label={onBackOverride ? 'Back to Google Integrations' : 'Back to Your business'}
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
            helperText="Upload directly from your phone/computer (saved as JPG/PNG for Google) or paste a public JPG/PNG URL."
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
        title={isShoppingMode ? 'Google Shopping' : 'Google Business Profile'}
        subtitle={
          isShoppingMode
            ? 'Show your business products on Google Shopping so potential customers can discover and find your products through Google Search.'
            : 'Manage your Google Search & Maps listing directly inside Briivu'
        }
        icon={isShoppingMode ? ShoppingBag : Building2}
        accentBg={isShoppingMode ? 'bg-emerald-600 text-white' : 'bg-sky-600 text-white'}
        connection={connection}
        isConnecting={isConnecting}
        onBack={onBack}
        onOAuthConnect={triggerReconnectGoogle}
        onDisconnect={onDisconnect}
      />

      {errorMsg && (() => {
        const consoleUrlMatch = errorMsg.match(/https:\/\/console\.(?:developers|cloud)\.google\.com\/[^\s)]+/i);
        const consoleUrl = consoleUrlMatch?.[0];
        const cleanMsg = consoleUrl ? errorMsg.replace(consoleUrl, '').trim() : errorMsg;
        return (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 overflow-hidden">
            <span className="leading-relaxed min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
              {cleanMsg}
            </span>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {consoleUrl && (
                <a
                  href={consoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-200 hover:bg-red-100/60 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <span>Open in Google Cloud</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {/expired|reconnect|401|auth|permission/i.test(errorMsg) && (
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={triggerReconnectGoogle}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  Reconnect Google
                </button>
              )}
            </div>
          </div>
        );
      })()}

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
                      className="w-full h-full object-contain"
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
                  className="w-full h-full object-contain"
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
                    onClick={() => openSection(tip.view, tip.tab)}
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

      {/* SECTION: BUSINESS INFORMATION (Exact Google Business Profile 5-tab editor) */}
      {activeView === 'edit-profile' && selectedLoc && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between gap-2">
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
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                    Business information
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {selectedLoc.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => handleLoadLocations(false)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy === 'load' ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>

            {/* Horizontal 5-Tab Bar matching Google Business Profile */}
            <div className="border-t border-slate-100 dark:border-slate-800 px-2 sm:px-4 flex items-center overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'about', label: 'About' },
                  { id: 'contact', label: 'Contact' },
                  { id: 'location', label: 'Location' },
                  { id: 'hours', label: 'Hours' },
                  { id: 'more', label: 'More' },
                ] as Array<{ id: EditProfileTab; label: string }>
              ).map((tab) => {
                const isActive = editTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setEditTab(tab.id);
                    }}
                    className={`relative px-4 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      isActive
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                    {isActive && (
                      <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-teal-700 dark:bg-teal-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* TAB 1: ABOUT */}
          {editTab === 'about' && (
            <form
              onSubmit={handleSaveAbout}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 max-w-3xl"
            >
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                About your business
              </div>

              {/* Business name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Business name
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>

              {/* Business category (Primary + Additional + Pending notice) */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Business category
                  </span>
                  <span className="text-[11px] text-slate-400">
                    1 primary + up to 9 additional
                  </span>
                </div>

                {selectedLoc.hasPendingEdits && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                      <p className="font-medium">
                        Your recent edits are under review by Google and may take a short time to finish updating.
                      </p>
                      <a
                        href="https://support.google.com/business/answer/3038177"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-semibold hover:underline"
                      >
                        <span>Learn more</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Current
                  </div>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                          {editCategoryLabel || 'No primary category selected'}
                        </span>
                        <span className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 text-[10px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                          PRIMARY
                        </span>
                      </div>
                    </div>

                    {editAdditionalCategories.map((cat) => (
                      <div
                        key={cat.name}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      >
                        <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                          {cat.displayName}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPrimaryCategoryChoice(cat)}
                            className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                          >
                            Make primary
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditAdditionalCategories((prev) =>
                                prev.filter((item) => item.name !== cat.name)
                              )
                            }
                            aria-label={`Remove ${cat.displayName}`}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Search to change primary or add another category
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={catQuery}
                      onChange={(e) => setCatQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSearchCategories('edit');
                        }
                      }}
                      placeholder="Search category (e.g. Recording studio, Music producer, Salon)..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => handleSearchCategories('edit')}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {busy === 'cat:edit' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      <span>Find</span>
                    </button>
                  </div>
                  {catOptions.length > 0 && (
                    <div className="space-y-1.5 pt-1 max-h-52 overflow-y-auto">
                      {catOptions.map((c) => {
                        const isPrimary = editCategoryId === c.name;
                        const isAdditional = editAdditionalCategories.some((a) => a.name === c.name);
                        return (
                          <div
                            key={c.name}
                            className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {c.displayName}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isPrimary}
                                onClick={() => setPrimaryCategoryChoice(c)}
                                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                  isPrimary
                                    ? 'bg-teal-700 text-white'
                                    : 'border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-teal-600'
                                }`}
                              >
                                {isPrimary ? 'Primary' : 'Set primary'}
                              </button>
                              {!isPrimary && (
                                <button
                                  type="button"
                                  disabled={isAdditional || editAdditionalCategories.length >= 9}
                                  onClick={() => addAdditionalCategoryChoice(c)}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                    isAdditional
                                      ? 'bg-sky-600 text-white'
                                      : 'border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-sky-600 disabled:opacity-40'
                                  }`}
                                >
                                  {isAdditional ? 'Added' : '+ Additional'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Description */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Description
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {editDescription.length}/750
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={750}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Tell customers about your business, products, and services..."
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>

              {/* Opening date */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Opening date (optional)
                  </label>
                  {(editOpeningYear || editOpeningMonth || editOpeningDay) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditOpeningYear('');
                        setEditOpeningMonth('');
                        setEditOpeningDay('');
                      }}
                      className="text-[11px] font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Year
                    </label>
                    <input
                      type="number"
                      min={1901}
                      max={2035}
                      value={editOpeningYear}
                      onChange={(e) => setEditOpeningYear(e.target.value)}
                      placeholder="2020"
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Month
                    </label>
                    <select
                      value={editOpeningMonth}
                      onChange={(e) => setEditOpeningMonth(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">Month</option>
                      {MONTH_NAMES.map((m, i) => (
                        <option key={m} value={String(i + 1)}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Day
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={editOpeningDay}
                      onChange={(e) => setEditOpeningDay(e.target.value)}
                      placeholder="1"
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'save-about' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save About to Google</span>
              </button>
            </form>
          )}

          {/* TAB 2: CONTACT */}
          {editTab === 'contact' && (
            <form
              onSubmit={handleSaveContact}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 max-w-3xl"
            >
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Contact information
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Phone number (Primary)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+256 700 000000"
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Additional phone numbers (up to 2)
                  </label>
                  {editAdditionalPhones.map((num, idx) => (
                    <div key={`${num}-${idx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={num}
                        onChange={(e) =>
                          setEditAdditionalPhones((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item))
                          )
                        }
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditAdditionalPhones((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove additional phone"
                        className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {editAdditionalPhones.length < 2 && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newExtraPhone}
                        onChange={(e) => setNewExtraPhone(e.target.value)}
                        placeholder="+256 700 000001"
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newExtraPhone.trim()) return;
                          setEditAdditionalPhones((prev) => [...prev, newExtraPhone.trim()].slice(0, 2));
                          setNewExtraPhone('');
                        }}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Website
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="url"
                    value={editWebsite}
                    onChange={(e) => setEditWebsite(e.target.value)}
                    placeholder="https://yourbusiness.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'save-contact' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save Contact to Google</span>
              </button>
            </form>
          )}

          {/* TAB 3: LOCATION */}
          {editTab === 'location' && (
            <form
              onSubmit={handleSaveLocation}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 max-w-3xl"
            >
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Location &amp; areas
              </div>

              {/* Business location */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                    <span>Business location</span>
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showStorefront}
                      onChange={(e) => setShowStorefront(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700"
                    />
                    <span>Show address to customers</span>
                  </label>
                </div>

                {showStorefront ? (
                  <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Street address
                      </label>
                      <input
                        type="text"
                        value={editAddressLine}
                        onChange={(e) => setEditAddressLine(e.target.value)}
                        placeholder="Rukanga road"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                          District / Region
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
                          Postal code
                        </label>
                        <input
                          type="text"
                          value={editPostalCode}
                          onChange={(e) => setEditPostalCode(e.target.value)}
                          placeholder="256"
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
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                    No physical address shown on Google Search &amp; Maps (service-area business).
                  </p>
                )}
              </div>

              {/* Service area */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Service area
                  </span>
                  <span className="text-[11px] text-slate-400">Up to 20 areas</span>
                </div>

                {serviceAreaList.length > 0 && (
                  <div className="space-y-1.5">
                    {serviceAreaList.map((area, idx) => (
                      <div
                        key={`${area}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200"
                      >
                        <span>{area}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setServiceAreaList((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Remove ${area}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newServiceArea}
                    onChange={(e) => setNewServiceArea(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const val = newServiceArea.trim();
                        if (val && serviceAreaList.length < 20 && !serviceAreaList.includes(val)) {
                          setServiceAreaList((prev) => [...prev, val]);
                          setNewServiceArea('');
                        }
                      }
                    }}
                    placeholder="Add city or region (e.g. Kampala, Uganda)"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = newServiceArea.trim();
                      if (!val || serviceAreaList.length >= 20) return;
                      if (!serviceAreaList.includes(val)) {
                        setServiceAreaList((prev) => [...prev, val]);
                      }
                      setNewServiceArea('');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'save-location' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save Location to Google</span>
              </button>
            </form>
          )}

          {/* TAB 4: HOURS */}
          {editTab === 'hours' && (
            <form
              onSubmit={handleSaveHours}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 max-w-3xl"
            >
              <div className="space-y-3">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Opening hours
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'OPEN_WITH_HOURS', label: 'Open with main hours' },
                      { id: 'OPEN_NO_HOURS', label: 'Open with no main hours' },
                      { id: 'CLOSED_TEMPORARILY', label: 'Temporarily closed' },
                      { id: 'CLOSED_PERMANENTLY', label: 'Permanently closed' },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.id}
                      className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2.5 cursor-pointer ${
                        editHoursMode === opt.id
                          ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="gbp-hours-mode"
                        checked={editHoursMode === opt.id}
                        onChange={() => setEditHoursMode(opt.id)}
                        className="text-teal-700"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {editHoursMode === 'OPEN_WITH_HOURS' && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Main weekly hours
                    </span>
                    <button
                      type="button"
                      onClick={applyWeekdayHoursToSat}
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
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
                            className="rounded border-slate-300 text-teal-700"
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
                </div>
              )}

              {/* Special hours (Holidays & custom dates) */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Special hours
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Set custom hours or holiday closures for specific dates.
                  </p>
                </div>

                {editSpecialHours.length > 0 && (
                  <div className="space-y-2">
                    {editSpecialHours.map((sp, idx) => (
                      <div
                        key={`${sp.date}-${idx}`}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="date"
                            value={sp.date}
                            onChange={(e) =>
                              setEditSpecialHours((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, date: e.target.value } : item
                                )
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                          />
                          <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sp.closed}
                              onChange={(e) =>
                                setEditSpecialHours((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, closed: e.target.checked } : item
                                  )
                                )
                              }
                              className="rounded border-slate-300 text-teal-700"
                            />
                            <span>Closed</span>
                          </label>
                        </div>

                        <div className="flex items-center gap-2">
                          {!sp.closed && (
                            <>
                              <input
                                type="time"
                                value={sp.openTime}
                                onChange={(e) =>
                                  setEditSpecialHours((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, openTime: e.target.value } : item
                                    )
                                  )
                                }
                                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                              />
                              <span className="text-slate-400">–</span>
                              <input
                                type="time"
                                value={sp.closeTime}
                                onChange={(e) =>
                                  setEditSpecialHours((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, closeTime: e.target.value } : item
                                    )
                                  )
                                }
                                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                              />
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditSpecialHours((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove special hours"
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={newSpecialDate}
                    onChange={(e) => setNewSpecialDate(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSpecialDate) return;
                      setEditSpecialHours((prev) => [
                        ...prev,
                        { date: newSpecialDate, closed: false, openTime: '09:00', closeTime: '17:00' },
                      ]);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add special hours</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'save-hours' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save Hours to Google</span>
              </button>
            </form>
          )}

          {/* TAB 5: MORE (Google Attributes + Store Code & Labels) */}
          {editTab === 'more' && (
            <div className="space-y-4 max-w-3xl">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <SlidersHorizontal className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                      <span>Attributes &amp; highlights</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Let customers know about amenities, accessibility, payments, and planning options.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => handleLoadAttributes(false)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busy === 'attrs' ? 'animate-spin' : ''}`} />
                      <span>Reload</span>
                    </button>
                    {dirtyAttrIds.length > 0 && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={handleSaveAttributes}
                        className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {busy === 'save-attrs' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>Save Attributes ({dirtyAttrIds.length})</span>
                      </button>
                    )}
                  </div>
                </div>

                {busy === 'attrs' && attrMeta.length === 0 ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                    <span>Loading Google Business attributes...</span>
                  </div>
                ) : attrMeta.filter((m) => !m.isDeprecated).length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    No category attributes returned for {editCategoryLabel || 'this business'} yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {Object.entries(
                      attrMeta
                        .filter((m) => !m.isDeprecated)
                        .reduce<Record<string, GbpAttributeMetadataItem[]>>((acc, item) => {
                          const group = item.groupDisplayName || 'From the business';
                          if (!acc[group]) acc[group] = [];
                          acc[group].push(item);
                          return acc;
                        }, {})
                    ).map(([groupName, items]) => (
                      <div
                        key={groupName}
                        className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {groupName}
                        </div>
                        <div className="space-y-2">
                          {items.map((meta) => {
                            const current = attrValues[meta.parent];
                            if (meta.valueType === 'BOOL') {
                              const val =
                                current?.values && typeof current.values[0] === 'boolean'
                                  ? current.values[0]
                                  : null;
                              return (
                                <div
                                  key={meta.parent}
                                  className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs"
                                >
                                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                                    {meta.displayName}
                                  </span>
                                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                                    {(
                                      [
                                        { label: 'Unset', next: null },
                                        { label: 'Yes', next: true },
                                        { label: 'No', next: false },
                                      ] as const
                                    ).map((opt) => (
                                      <button
                                        key={opt.label}
                                        type="button"
                                        onClick={() =>
                                          updateAttributeDraft(meta, {
                                            name: meta.parent,
                                            valueType: 'BOOL',
                                            values: opt.next === null ? [] : [opt.next],
                                          })
                                        }
                                        className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                          val === opt.next
                                            ? 'bg-teal-700 text-white'
                                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            }

                            if (meta.valueType === 'URL') {
                              const urlVal = current?.uriValues?.[0]?.uri || '';
                              return (
                                <div key={meta.parent} className="space-y-1 py-1 text-xs">
                                  <label className="block font-medium text-slate-700 dark:text-slate-300">
                                    {meta.displayName}
                                  </label>
                                  <input
                                    type="url"
                                    value={urlVal}
                                    onChange={(e) =>
                                      updateAttributeDraft(meta, {
                                        name: meta.parent,
                                        valueType: 'URL',
                                        uriValues: e.target.value.trim()
                                          ? [{ uri: e.target.value.trim() }]
                                          : [],
                                      })
                                    }
                                    placeholder="https://..."
                                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                                  />
                                </div>
                              );
                            }

                            if (meta.valueType === 'REPEATED_ENUM') {
                              const setVals = current?.repeatedEnumValue?.setValues || [];
                              return (
                                <div key={meta.parent} className="space-y-1.5 py-1 text-xs">
                                  <div className="font-medium text-slate-700 dark:text-slate-300">
                                    {meta.displayName}
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {(meta.valueMetadata || []).map((vm) => {
                                      const vStr = String(vm.value);
                                      const checked = setVals.includes(vStr);
                                      return (
                                        <button
                                          key={vStr}
                                          type="button"
                                          onClick={() => {
                                            const nextSet = checked
                                              ? setVals.filter((x) => x !== vStr)
                                              : [...setVals, vStr];
                                            const allValues = (meta.valueMetadata || []).map((m) =>
                                              String(m.value)
                                            );
                                            const nextUnset = allValues.filter(
                                              (x) => !nextSet.includes(x)
                                            );
                                            updateAttributeDraft(meta, {
                                              name: meta.parent,
                                              valueType: 'REPEATED_ENUM',
                                              repeatedEnumValue: {
                                                setValues: nextSet,
                                                unsetValues: nextUnset,
                                              },
                                            });
                                          }}
                                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                            checked
                                              ? 'bg-teal-700 border-teal-700 text-white'
                                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                          }`}
                                        >
                                          {checked && <Check className="w-3 h-3" />}
                                          <span>{vm.displayName}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            }

                            const enumVal = current?.values?.[0] ? String(current.values[0]) : '';
                            return (
                              <div
                                key={meta.parent}
                                className="flex flex-wrap items-center justify-between gap-2 py-1 text-xs"
                              >
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {meta.displayName}
                                </span>
                                <select
                                  value={enumVal}
                                  onChange={(e) =>
                                    updateAttributeDraft(meta, {
                                      name: meta.parent,
                                      valueType: 'ENUM',
                                      values: e.target.value ? [e.target.value] : [],
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white max-w-[220px]"
                                >
                                  <option value="">Not specified</option>
                                  {(meta.valueMetadata || []).map((vm) => (
                                    <option key={String(vm.value)} value={String(vm.value)}>
                                      {vm.displayName}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {attrMeta.filter((m) => !m.isDeprecated).length > 0 && (
                  <button
                    type="button"
                    disabled={busy !== null || dirtyAttrIds.length === 0}
                    onClick={handleSaveAttributes}
                    className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {busy === 'save-attrs' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>
                      {dirtyAttrIds.length > 0
                        ? `Save Attributes to Google (${dirtyAttrIds.length})`
                        : 'No attribute changes pending'}
                    </span>
                  </button>
                )}
              </div>

              {/* Store code & Labels moved cleanly to More (matching Google Business Profile) */}
              <form
                onSubmit={handleSaveMoreDetails}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Store code &amp; labels
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Store code (internal branch identifier)
                  </label>
                  <input
                    type="text"
                    value={editStoreCode}
                    onChange={(e) => setEditStoreCode(e.target.value)}
                    placeholder="MAIN-BRANCH"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Labels / tags (up to 10)
                  </label>
                  {editLabelsList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {editLabelsList.map((lbl, idx) => (
                        <span
                          key={`${lbl}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          <span>{lbl}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setEditLabelsList((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove ${lbl}`}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newLabelInput}
                      onChange={(e) => setNewLabelInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const val = newLabelInput.trim();
                          if (val && editLabelsList.length < 10 && !editLabelsList.includes(val)) {
                            setEditLabelsList((prev) => [...prev, val]);
                            setNewLabelInput('');
                          }
                        }
                      }}
                      placeholder="Add label (e.g. studio, delivery)"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = newLabelInput.trim();
                        if (!val || editLabelsList.length >= 10) return;
                        if (!editLabelsList.includes(val)) {
                          setEditLabelsList((prev) => [...prev, val]);
                        }
                        setNewLabelInput('');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy !== null}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {busy === 'save-more' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Save Store code &amp; Labels</span>
                </button>
              </form>
            </div>
          )}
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
                  <img src={currentLogo.googleUrl} alt="Current logo" className="w-full h-full object-contain" />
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
                onChange={(val) => {
                  setLogoUploadUrl(val);
                  if (!val) setLogoUploadDataUrl('');
                }}
                onFileReady={({ dataUrl }) => setLogoUploadDataUrl(dataUrl)}
                preferPng
                skipCloudUpload
                hasLocalFile={Boolean(logoUploadDataUrl)}
                onError={setErrorMsg}
                aspectClass="h-40"
                helperText="Upload from your device (auto-prepared as PNG/JPG for Google) or enter a public JPG/PNG URL."
              />
              <button
                type="button"
                disabled={busy !== null || (!logoUploadUrl.trim() && !logoUploadDataUrl)}
                onClick={() =>
                  handlePublishMedia(
                    'LOGO',
                    logoUploadUrl,
                    () => {
                      setLogoUploadUrl('');
                      setLogoUploadDataUrl('');
                    },
                    logoUploadDataUrl
                  )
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
                  <img src={currentCover.googleUrl} alt="Current cover" className="w-full h-full object-contain" />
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
                onChange={(val) => {
                  setCoverUploadUrl(val);
                  if (!val) setCoverUploadDataUrl('');
                }}
                onFileReady={({ dataUrl }) => setCoverUploadDataUrl(dataUrl)}
                skipCloudUpload
                hasLocalFile={Boolean(coverUploadDataUrl)}
                onError={setErrorMsg}
                aspectClass="h-44"
                helperText="Upload from your device (auto-prepared as JPG/PNG for Google) or enter a public JPG/PNG URL."
              />
              <button
                type="button"
                disabled={busy !== null || (!coverUploadUrl.trim() && !coverUploadDataUrl)}
                onClick={() =>
                  handlePublishMedia(
                    'COVER',
                    coverUploadUrl,
                    () => {
                      setCoverUploadUrl('');
                      setCoverUploadDataUrl('');
                    },
                    coverUploadDataUrl
                  )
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
                onChange={(val) => {
                  setNewMediaUrl(val);
                  if (!val) setNewMediaDataUrl('');
                }}
                onFileReady={({ dataUrl }) => setNewMediaDataUrl(dataUrl)}
                preferPng={newMediaCategory === 'LOGO'}
                skipCloudUpload
                hasLocalFile={Boolean(newMediaDataUrl)}
                onError={setErrorMsg}
                aspectClass="h-40"
                helperText="Upload from your device (auto-prepared as JPG/PNG for Google) or paste a public JPG/PNG URL."
              />
              <button
                type="button"
                disabled={busy !== null || (!newMediaUrl.trim() && !newMediaDataUrl)}
                onClick={() =>
                  handlePublishMedia(
                    newMediaCategory,
                    newMediaUrl,
                    () => {
                      setNewMediaUrl('');
                      setNewMediaDataUrl('');
                    },
                    newMediaDataUrl
                  )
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
                      <img src={m.googleUrl} alt={m.category} className="w-full h-28 object-contain" />
                      <div className="p-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                          {m.category}
                        </span>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() =>
                            setPendingDelete({
                              kind: 'media',
                              targetName: m.name,
                              label: `${m.category || 'Profile'} photo`,
                            })
                          }
                          className="text-slate-400 hover:text-red-600 cursor-pointer disabled:opacity-50"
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
                          onClick={() => openEditPostModal(p)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-sky-400 hover:text-sky-600 dark:hover:text-sky-400 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          aria-label="Edit post"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() =>
                            setPendingDelete({
                              kind: 'post',
                              targetName: p.name,
                              label: (p.event?.title || p.summary || 'this post').slice(0, 60),
                            })
                          }
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer disabled:opacity-50"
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
                        className="w-full h-36 object-contain rounded-lg border border-slate-200 dark:border-slate-700"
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
                          onClick={() =>
                            setPendingDelete({
                              kind: 'review-reply',
                              targetName: rev.name,
                              label: `your reply to ${rev.reviewerName}`,
                            })
                          }
                          className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0 disabled:opacity-50"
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

      {/* SECTION: ADD PRODUCTS */}
      {activeView === 'products' && selectedLoc && (
        <div className="space-y-4">
          {renderSubViewBar(
            isShoppingMode ? 'Google Shopping' : 'Add products',
            `Publish directly to Google Shopping for ${selectedLoc.title} and track live approval status`,
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleLoadMerchantProducts(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy === 'products' ? 'animate-spin' : ''}`} />
                <span>Refresh Statuses</span>
              </button>
              <a
                href="https://merchants.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1"
              >
                <span>Google Merchant Center</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>,
            isShoppingMode ? onBack : undefined
          )}

          {/* GOOGLE PRODUCTS CONNECTION & LINKING BAR */}
          {merchantSetupIssue ? (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/40 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-bold text-amber-950 dark:text-amber-100">
                    {merchantSetupIssue.needsMerchantId
                      ? 'Enter Your Google Merchant Center ID'
                      : 'Connect Google Products (Merchant Center)'}
                  </div>
                  <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed break-words">
                    {merchantSetupIssue.error}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pl-7">
                {merchantSetupIssue.needsMerchantReauth && (
                  <button
                    type="button"
                    disabled={isConnecting}
                    onClick={triggerReconnectGoogle}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{isConnecting ? 'Reconnecting...' : 'Reconnect Google for Products'}</span>
                  </button>
                )}
                {(merchantSetupIssue.noMerchantAccount || merchantSetupIssue.needsMerchantId) && (
                  <a
                    href="https://merchants.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Open Google Merchant Center</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleLoadMerchantProducts(false)}
                  className="px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-semibold text-amber-900 dark:text-amber-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy === 'products' ? 'animate-spin' : ''}`} />
                  <span>Retry Sync</span>
                </button>
                {merchantSetupIssue.needsMerchantReauth &&
                  !merchantSetupIssue.needsMerchantId &&
                  !merchantSetupIssue.noMerchantAccount &&
                  !showManualMerchantIdInput && (
                    <button
                      type="button"
                      onClick={() => setShowManualMerchantIdInput(true)}
                      className="px-3 py-2 rounded-lg text-[11px] font-semibold text-amber-900 dark:text-amber-200 underline cursor-pointer"
                    >
                      Enter Merchant ID
                    </button>
                  )}
              </div>

              {(!merchantSetupIssue.needsMerchantReauth ||
                merchantSetupIssue.needsMerchantId ||
                merchantSetupIssue.noMerchantAccount ||
                showManualMerchantIdInput) && (
                <form
                  onSubmit={handleSaveMerchantId}
                  className="pl-7 pt-2 border-t border-amber-200/70 dark:border-amber-800/60 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={merchantIdInput}
                    onChange={(e) => setMerchantIdInput(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="Already have a Merchant Center ID? Paste numeric ID..."
                    className="flex-1 min-w-[210px] px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null || !merchantIdInput.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    Save &amp; Connect
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                  <Package className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>Google Products</span>
                </span>
                {merchantIdActive ? (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                    Merchant #{merchantIdActive}
                  </span>
                ) : null}
                {gbpMerchantLinked ? (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    <span>Linked to {selectedLoc.title}</span>
                  </span>
                ) : merchantIdActive ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleLinkMerchantAccount()}
                    className="px-2.5 py-1 rounded-md bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/70 dark:hover:bg-amber-900/70 text-[11px] font-bold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'link-merchant' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Link2 className="w-3 h-3" />
                    )}
                    <span>Link Business Profile to Products</span>
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {merchantAccounts.length > 1 && (
                  <select
                    value={merchantIdActive}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setMerchantIdActive(nextId);
                      setMerchantIdInput(nextId);
                      void handleLoadMerchantProducts(false, nextId);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    {merchantAccounts.map((acc) => (
                      <option key={acc.merchantId} value={acc.merchantId}>
                        {acc.accountName} (#{acc.merchantId})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setShowMerchantIdEdit((prev) => !prev)}
                  className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  {showMerchantIdEdit ? 'Close ID' : 'Change Merchant ID'}
                </button>
              </div>

              {showMerchantIdEdit && (
                <form
                  onSubmit={handleSaveMerchantId}
                  className="w-full pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={merchantIdInput}
                    onChange={(e) => setMerchantIdInput(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="Enter Google Merchant Center numeric ID"
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null || !merchantIdInput.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {busy === 'save-merchant' ? 'Saving...' : 'Save ID'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* GOOGLE MERCHANT CENTER ONLINE STORE VERIFICATION (HTML TAG / HTML FILE) */}
          {(() => {
            const ownerEmailForHub = StorageService.getAuthUser()?.email || business.email;
            const briivuBizHubUrl = QRHostingService.getCustomerBusinessHubUrl(
              business.name || selectedLoc?.title,
              ownerEmailForHub
            );
            const activeDisplayStoreUrl = verifyStoreUrl || stockCatalogUrl || briivuBizHubUrl;
            const hasSavedVerify = Boolean(savedVerifyToken || savedVerifyFile);
            const isExpanded = !homepageClaimed || showStoreVerifyPanel;

            return (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      Verify Your Briivu Online Store (Google Merchant Center)
                    </h4>
                    {homepageClaimed ? (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        <span>Verified &amp; Claimed</span>
                      </span>
                    ) : hasSavedVerify ? (
                      <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-[11px] font-bold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" />
                        <span>HTML Tag Live on Store</span>
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                        Needs Store Verification
                      </span>
                    )}
                  </div>

                  {homepageClaimed && (
                    <button
                      type="button"
                      onClick={() => setShowStoreVerifyPanel((p) => !p)}
                      className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {showStoreVerifyPanel ? 'Hide Details' : 'Manage Verification'}
                    </button>
                  )}
                </div>

                {isExpanded && (
                  <form onSubmit={(e) => void handleVerifyMerchantStore(e, false)} className="space-y-3 pt-1">
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      In Google Merchant Center, choose <strong>Add an HTML tag or file</strong>, copy the{' '}
                      <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">
                        &lt;meta name="google-site-verification" ... /&gt;
                      </code>{' '}
                      tag (or HTML filename), and paste it below so Briivu automatically adds it to your store page.
                    </p>

                    {/* Step 1: Online Store URL */}
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          1. Your Briivu Online Store URL (paste this in Merchant Center)
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {stockCatalogUrl && (
                            <button
                              type="button"
                              onClick={() => setVerifyStoreUrl(stockCatalogUrl)}
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-semibold cursor-pointer"
                            >
                              Briivu Stock Store
                            </button>
                          )}
                          {briivuBizHubUrl && (
                            <button
                              type="button"
                              onClick={() => setVerifyStoreUrl(briivuBizHubUrl)}
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-semibold cursor-pointer"
                            >
                              Briivu Business Page
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={activeDisplayStoreUrl}
                          onChange={(e) => setVerifyStoreUrl(e.target.value)}
                          placeholder="https://briivu.com/qr/stock-yourshop?email=..."
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCopyStoreUrl(activeDisplayStoreUrl)}
                          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          {copiedStoreUrl ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-600">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy URL</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Step 2: Paste HTML Tag or Filename */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        2. Paste Google HTML Tag or Verification Filename
                      </label>
                      <input
                        type="text"
                        value={verifyTagInput}
                        onChange={(e) => setVerifyTagInput(e.target.value)}
                        placeholder='<meta name="google-site-verification" content="..." />  or  googleXXXX.html'
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                      />
                      {hasSavedVerify && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                          {savedVerifyToken && (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 font-mono">
                              Active Tag: {savedVerifyToken}
                            </span>
                          )}
                          {savedVerifyFile && (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 font-mono">
                              Active File: /{savedVerifyFile}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {verifyFeedbackMsg && (
                      <div className="p-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-100 leading-relaxed">
                        {verifyFeedbackMsg}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={busy !== null || (!verifyTagInput.trim() && !hasSavedVerify)}
                        className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {busy === 'verify-store' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {busy === 'verify-store' ? 'Saving & Verifying...' : 'Save Tag & Verify Store'}
                        </span>
                      </button>

                      {hasSavedVerify && merchantIdActive && !homepageClaimed && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => void handleVerifyMerchantStore(undefined, true)}
                          className="px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-bold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Verify &amp; Claim Now</span>
                        </button>
                      )}

                      <a
                        href="https://merchants.google.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <span>Open Merchant Center</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </form>
                )}
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* STOCK PICKER: Immediate compact strip on mobile, full right panel on desktop */}
            <div className="lg:col-span-5 order-1 lg:order-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Choose from your stock
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Tap any product to auto-fill its photo, name, category, price, and description.
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                  {inventoryProducts.length}
                </span>
              </div>

              {inventoryProducts.length > 0 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={addProdSearch}
                    onChange={(e) => setAddProdSearch(e.target.value)}
                    placeholder="Search stock products..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>
              )}

              {inventoryProducts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  No Briivu products in stock yet. Fill in the form below to publish a product, or add stock under Inventory.
                </div>
              ) : filteredStockProducts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  No stock product matched "{addProdSearch}".
                </div>
              ) : (
                <div className="flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-x-visible lg:overflow-y-auto lg:max-h-[600px] pb-1 lg:pb-0 lg:pr-1">
                  {filteredStockProducts.slice(0, 60).map((prod) => {
                    const isPicked = selectedStockProductId === prod.id;
                    const catObj = prod.categoryId
                      ? productCategories.find((c) => c.id === prod.categoryId)
                      : undefined;
                    const catLabel = prod.category || catObj?.name || '';
                    const hasImg = Boolean(
                      prod.image &&
                        (isSafeHttpUrl(prod.image) || prod.image.trim().startsWith('data:image/'))
                    );

                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => handleSelectStockProductForGbp(prod.id)}
                        className={`shrink-0 w-44 lg:w-full text-left p-2.5 rounded-xl border transition-all flex flex-col lg:flex-row lg:items-center gap-2.5 cursor-pointer ${
                          isPicked
                            ? 'border-sky-600 bg-sky-50/80 dark:bg-sky-950/40 ring-1 ring-sky-500/40'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:border-sky-400'
                        }`}
                      >
                        <div className="w-full h-24 lg:w-16 lg:h-16 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center border border-slate-200/70 dark:border-slate-700 relative">
                          {hasImg ? (
                            <img
                              src={prod.image}
                              alt={prod.name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <ShoppingBag className="w-5 h-5 text-slate-400" />
                          )}
                          {isPicked && (
                            <span className="lg:hidden absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-sky-600 text-white inline-flex items-center justify-center shadow-xs">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {prod.name}
                            </span>
                            {isPicked && (
                              <span className="hidden lg:inline-flex w-5 h-5 rounded-full bg-sky-600 text-white items-center justify-center shrink-0">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5 truncate">
                            {Number(prod.sellingPrice || 0).toLocaleString()} {business.currency || 'UGX'}
                            {catLabel ? (
                              <span className="text-slate-500 dark:text-slate-400 font-normal">
                                {' '}
                                · {catLabel}
                              </span>
                            ) : null}
                          </div>
                          {prod.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {prod.description}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ADD PRODUCT FORM: Matching Google's Add product sections */}
            <form
              ref={productFormRef}
              onSubmit={handlePublishGbpProduct}
              className="lg:col-span-7 order-2 lg:order-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {editingOfferId ? 'Edit Google Product' : 'Add product'}
                  </h4>
                  {editingOfferId && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                      Editing #{editingOfferId}
                    </span>
                  )}
                </div>
                {(editingOfferId || selectedStockProductId || addProdName || addProdPhotoPreview || addProdDescription) && (
                  <button
                    type="button"
                    onClick={resetAddProductForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {editingOfferId ? 'Cancel edit' : 'Clear form'}
                  </button>
                )}
              </div>

              {/* Select a photo */}
              <GbpMediaUploadField
                label="Product photo"
                value={addProdPhotoUrl}
                previewUrl={addProdPhotoPreview}
                emptyLabel="Select a photo"
                onChange={(val) => {
                  setAddProdPhotoUrl(val);
                  if (val) {
                    setAddProdPhotoPreview(val);
                    setAddProdPhotoDataUrl('');
                  } else if (!addProdPhotoDataUrl) {
                    setAddProdPhotoPreview('');
                  }
                }}
                onFileReady={({ dataUrl }) => {
                  setAddProdPhotoDataUrl(dataUrl);
                  setAddProdPhotoPreview(dataUrl);
                  setAddProdPhotoUrl('');
                }}
                onClear={() => {
                  setAddProdPhotoDataUrl('');
                  setAddProdPhotoPreview('');
                  setAddProdPhotoUrl('');
                }}
                hasLocalFile={Boolean(addProdPhotoDataUrl || addProdPhotoPreview)}
                onError={setErrorMsg}
                aspectClass="h-48"
                placeholder="https://briivu.com/photo.jpg"
                helperText="Select a photo from your device, pick a product from your stock, or paste a public JPG/PNG link."
              />

              {/* Product name* (0/58) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Product name*
                </label>
                <input
                  type="text"
                  required
                  maxLength={58}
                  value={addProdName}
                  onChange={(e) => setAddProdName(e.target.value.slice(0, 58))}
                  placeholder="Product name*"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                />
                <div className="mt-1 flex justify-end text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {addProdName.length}/58
                </div>
              </div>

              {/* Select a category* */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select a category*
                </label>
                <select
                  required={addProdCategory !== '__CUSTOM__'}
                  value={addProdCategory}
                  onChange={(e) => setAddProdCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                >
                  <option value="">Select a category*</option>
                  {gbpProductCategoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Create a new category</option>
                </select>
                {addProdCategory === '__CUSTOM__' && (
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={addProdCustomCategory}
                    onChange={(e) => setAddProdCustomCategory(e.target.value)}
                    placeholder="Type new product category name"
                    className="mt-2 w-full px-3.5 py-2 rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                  />
                )}
              </div>

              {/* Product price (UGX) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Product price ({business.currency || 'UGX'})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={addProdPrice}
                  onChange={(e) => setAddProdPrice(e.target.value)}
                  placeholder={`Product price (${business.currency || 'UGX'})`}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Optional</p>
              </div>

              {/* Product description (0/1,000) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Product description
                </label>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={addProdDescription}
                  onChange={(e) => setAddProdDescription(e.target.value.slice(0, 1000))}
                  placeholder="Product description"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                />
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Optional</span>
                  <span className="tabular-nums">{addProdDescription.length.toLocaleString()}/1,000</span>
                </div>
              </div>

              {/* Product landing page URL (Optional) (0/1,500) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Product landing page URL (Optional)
                </label>
                <input
                  type="text"
                  inputMode="url"
                  maxLength={1500}
                  value={addProdLandingUrl}
                  onChange={(e) => setAddProdLandingUrl(e.target.value.slice(0, 1500))}
                  onBlur={() => {
                    const norm = normalizeEmailHref(addProdLandingUrl);
                    if (norm && norm !== addProdLandingUrl) setAddProdLandingUrl(norm);
                  }}
                  placeholder="Product landing page URL (Optional)"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {stockCatalogUrl && (
                      <button
                        type="button"
                        onClick={() => setAddProdLandingUrl(stockCatalogUrl)}
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-semibold cursor-pointer"
                      >
                        Use Stock Link
                      </button>
                    )}
                    {(normalizeEmailHref(selectedLoc?.websiteUri) || normalizeEmailHref(business.website)) && (
                      <button
                        type="button"
                        onClick={() =>
                          setAddProdLandingUrl(
                            normalizeEmailHref(selectedLoc?.websiteUri) ||
                              normalizeEmailHref(business.website) ||
                              ''
                          )
                        }
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-semibold cursor-pointer"
                      >
                        Use Business Website
                      </button>
                    )}
                  </div>
                  <span className="tabular-nums ml-auto">
                    {addProdLandingUrl.length.toLocaleString()}/1,500
                  </span>
                </div>
                {addProdLandingUrl.trim() && !normalizeEmailHref(addProdLandingUrl) && (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-medium">
                    Please enter a valid link (for example: https://briivu.com).
                  </p>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Publishes directly to Google Products (not Updates/Posts). Google reviews it in a few minutes.
                </p>
                <button
                  type="submit"
                  disabled={busy !== null || !addProdName.trim()}
                  className="px-6 py-2.5 rounded-full bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {busy === 'publish-product' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : editingOfferId ? (
                    <Save className="w-3.5 h-3.5" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {busy === 'publish-product'
                      ? editingOfferId
                        ? 'Updating...'
                        : 'Publishing...'
                      : editingOfferId
                        ? 'Save & Update Product'
                        : 'Publish to Google Products'}
                  </span>
                </button>
              </div>
            </form>
          </div>

          {/* PUBLISHED GOOGLE PRODUCTS & LIVE APPROVAL STATUSES */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Google Products Status
                  </h4>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                    {merchantProducts.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Track whether each product is <strong className="text-amber-700 dark:text-amber-400">Pending</strong>,{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">Published</strong>, or{' '}
                  <strong className="text-rose-700 dark:text-rose-400">Not approved</strong> on Google.
                </p>
              </div>

              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleLoadMerchantProducts(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy === 'products' ? 'animate-spin' : ''}`} />
                <span>Refresh Statuses</span>
              </button>
            </div>

            {busy === 'products' && merchantProducts.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading Google Products &amp; approval statuses...</span>
              </div>
            ) : merchantProducts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl px-4">
                No products found in Google Products yet. Publish a product above — once submitted, it appears here as{' '}
                <strong>Pending</strong> while Google processes it.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {merchantProducts.map((prod) => {
                  const isPending = prod.approvalStatus === 'PENDING';
                  const isPublished = prod.approvalStatus === 'PUBLISHED';
                  const isNotApproved = prod.approvalStatus === 'NOT_APPROVED';

                  return (
                    <div
                      key={`${prod.offerId}-${prod.feedLabel}`}
                      className={`p-3.5 rounded-xl border flex flex-col gap-3 ${
                        isNotApproved
                          ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/40 dark:bg-rose-950/20'
                          : isPublished
                            ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/30 dark:bg-emerald-950/15'
                            : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/30 dark:bg-amber-950/15'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                          {prod.imageUrl ? (
                            <img
                              src={prod.imageUrl}
                              alt={prod.title}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <ShoppingBag className="w-5 h-5 text-slate-400" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <h5 className="text-xs font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                              {prod.title}
                            </h5>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 ${
                                isPublished
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                                  : isNotApproved
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                              }`}
                            >
                              {isPublished ? (
                                <Check className="w-3 h-3" />
                              ) : isNotApproved ? (
                                <XCircle className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              <span>{prod.statusLabel}</span>
                            </span>
                          </div>

                          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {prod.price && (
                              <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {Number(prod.price).toLocaleString()} {prod.currency || business.currency || 'UGX'}
                              </span>
                            )}
                            {prod.category && <span>· {prod.category}</span>}
                          </div>

                          <div
                            className={`text-[11px] font-semibold ${
                              isPublished
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : isNotApproved
                                  ? 'text-rose-700 dark:text-rose-300'
                                  : 'text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {isPending && 'Pending – Google is processing the product.'}
                            {isPublished && 'Published – Product has been accepted and published.'}
                            {isNotApproved && 'Not approved – Google rejected the product.'}
                          </div>
                        </div>
                      </div>

                      {prod.description && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                          {prod.description}
                        </p>
                      )}

                      {/* EXACT GOOGLE REJECTION REASONS */}
                      {isNotApproved && (
                        <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-100/70 dark:bg-rose-950/50 p-2.5 space-y-1">
                          <div className="text-[11px] font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Why Google rejected this product:</span>
                          </div>
                          {prod.rejectionReasons.length > 0 ? (
                            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-rose-900 dark:text-rose-100 leading-snug">
                              {prod.rejectionReasons.map((reason, idx) => (
                                <li key={idx}>{reason}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-[11px] text-rose-900 dark:text-rose-100">
                              Google rejected this product due to a policy or product data issue. Review the product photo, title, price, and landing page URL, then click Edit to fix and resubmit.
                            </p>
                          )}
                        </div>
                      )}

                      {/* OPTIONAL GOOGLE WARNINGS */}
                      {!isNotApproved && Array.isArray(prod.warningReasons) && prod.warningReasons.length > 0 && (
                        <div className="rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
                          <strong>Google note:</strong> {prod.warningReasons[0]}
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 mt-auto">
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          ID: {prod.offerId}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => handleStartEditMerchantProduct(prod)}
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() =>
                              setPendingDelete({
                                kind: 'product',
                                targetName: prod.offerId,
                                label: prod.title || 'Google product',
                                productItem: prod,
                              })
                            }
                            className="px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-slate-800 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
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
                        setActiveView(isShoppingMode ? 'products' : 'home');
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

      {/* EDIT POST MODAL */}
      {editingPost && (
        <div
          className="fixed inset-0 z-[105] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gbp-edit-post-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && busy === null) setEditingPost(null);
          }}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <h3 id="gbp-edit-post-title" className="text-sm font-bold text-slate-900 dark:text-white">
                  Edit {editingPost.topicType === 'OFFER' ? 'offer' : editingPost.topicType === 'EVENT' ? 'event' : 'post'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Update details directly on Google Search &amp; Maps
                </p>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setEditingPost(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close edit dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedPost} className="p-5 space-y-4">
              <GbpMediaUploadField
                label="Photo (optional)"
                value={editPostPhotoUrl}
                previewUrl={editPostRemoveMedia ? '' : editPostPhotoPreview}
                emptyLabel="Upload a new photo or leave unchanged"
                onChange={(val) => {
                  setEditPostRemoveMedia(false);
                  setEditPostPhotoUrl(val);
                  if (val) {
                    setEditPostPhotoPreview(val);
                    setEditPostPhotoDataUrl('');
                  } else if (!editPostPhotoDataUrl) {
                    setEditPostPhotoPreview('');
                  }
                }}
                onFileReady={({ dataUrl }) => {
                  setEditPostRemoveMedia(false);
                  setEditPostPhotoDataUrl(dataUrl);
                  setEditPostPhotoPreview(dataUrl);
                  setEditPostPhotoUrl('');
                }}
                onClear={() => {
                  setEditPostPhotoUrl('');
                  setEditPostPhotoPreview('');
                  setEditPostPhotoDataUrl('');
                  setEditPostRemoveMedia(Boolean(editingPost.mediaUrl));
                }}
                hasLocalFile={Boolean(editPostPhotoDataUrl || editPostPhotoPreview)}
                onError={setErrorMsg}
                aspectClass="h-40"
                placeholder="https://briivu.com/updated-photo.jpg"
                helperText="Upload a new JPG/PNG photo from your device, or leave the existing photo as is."
              />

              {editingPost.topicType !== 'STANDARD' && (
                <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {editingPost.topicType === 'OFFER' ? 'Offer title' : 'Event title'}
                    </label>
                    <input
                      type="text"
                      maxLength={58}
                      value={editPostEventTitle}
                      onChange={(e) => setEditPostEventTitle(e.target.value)}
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
                        value={editPostStartDate}
                        onChange={(e) => setEditPostStartDate(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        End date
                      </label>
                      <input
                        type="date"
                        value={editPostEndDate}
                        onChange={(e) => setEditPostEndDate(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  {editingPost.topicType === 'OFFER' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Coupon code (optional)
                        </label>
                        <input
                          type="text"
                          value={editPostCoupon}
                          onChange={(e) => setEditPostCoupon(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Link to redeem offer (optional)
                        </label>
                        <input
                          type="url"
                          value={editPostCtaUrl}
                          onChange={(e) => setEditPostCtaUrl(e.target.value)}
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
                          value={editPostTerms}
                          onChange={(e) => setEditPostTerms(e.target.value)}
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
                    Description
                  </label>
                  <span className="text-[10px] text-slate-400 tabular-nums">{editPostSummary.length}/1500</span>
                </div>
                <textarea
                  rows={4}
                  maxLength={1500}
                  required
                  value={editPostSummary}
                  onChange={(e) => setEditPostSummary(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {editingPost.topicType !== 'OFFER' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Button (optional)
                    </label>
                    <select
                      value={editPostCtaType}
                      onChange={(e) => setEditPostCtaType(e.target.value)}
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
                  {editPostCtaType !== 'NONE' && editPostCtaType !== 'CALL' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Link for your button
                      </label>
                      <input
                        type="url"
                        required
                        value={editPostCtaUrl}
                        onChange={(e) => setEditPostCtaUrl(e.target.value)}
                        placeholder="https://briivu.com"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setEditingPost(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy !== null || !editPostSummary.trim()}
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {busy === `edit-post:${editingPost.name}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{busy === `edit-post:${editingPost.name}` ? 'Saving...' : 'Save changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.kind === 'media'
            ? 'Delete photo from Google?'
            : pendingDelete?.kind === 'review-reply'
              ? 'Delete review reply?'
              : pendingDelete?.kind === 'product'
                ? 'Delete this Google product?'
                : 'Delete this post?'
        }
        message={
          pendingDelete
            ? pendingDelete.kind === 'product'
              ? `Are you sure you want to permanently delete "${pendingDelete.label}" from Google Products? This cannot be undone.`
              : `Are you sure you want to permanently delete "${pendingDelete.label}" from your Google Business Profile? This cannot be undone.`
            : ''
        }
        confirmLabel="Yes, Delete"
        cancelLabel="Cancel"
        busy={Boolean(busy && busy.startsWith('del-'))}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmPendingDelete()}
      />
    </div>
  );
};
