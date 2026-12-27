import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  Clock,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Megaphone,
  MessageSquare,
  Package,
  Phone,
  PlusCircle,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { IntegrationsService } from '../../services/integrationsService';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';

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
  primaryCategory?: string;
  primaryCategoryId?: string;
  description?: string;
  regularHours?: { periods?: RegularHourPeriod[] };
  openStatus?: string;
  labels?: string[];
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

type WorkspaceTab = 'posts' | 'profile' | 'photos' | 'reviews' | 'accounts';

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

export const GoogleBusinessProfileWorkspace: React.FC<GoogleWorkspaceProps> = ({
  business,
  connection,
  onBack,
  onRefreshStatus,
  onBanner,
  onOAuthConnect,
  onDisconnect,
  isConnecting,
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
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    initialLocations.length > 0 ? 'posts' : 'accounts'
  );
  const autoFetchedRef = useRef(false);

  // Full Profile Editing state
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
  const [editOpenStatus, setEditOpenStatus] = useState<string>(selectedLoc?.openStatus || 'OPEN');
  const [editLabelsText, setEditLabelsText] = useState<string>((selectedLoc?.labels || []).join(', '));
  const [editHours, setEditHours] = useState<DayHoursState[]>(() =>
    buildWeekHours(selectedLoc?.regularHours?.periods)
  );

  // Category search helper
  const [catQuery, setCatQuery] = useState('');
  const [catOptions, setCatOptions] = useState<Array<{ name: string; displayName: string }>>([]);

  // Posts state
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

  // Photos / Media state
  const [mediaItems, setMediaItems] = useState<GbpMediaItem[]>([]);
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaCategory, setNewMediaCategory] = useState('PRODUCT');

  // Reviews & Insights state
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [reviewsMeta, setReviewsMeta] = useState<{ avg: number; total: number } | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [insights, setInsights] = useState<GbpInsights | null>(null);

  // Create New Google Business Profile state (pre-filled from Briivu business)
  const [createAccountName, setCreateAccountName] = useState<string>(initialAccounts[0]?.name || '');
  const [newTitle, setNewTitle] = useState(business.name || '');
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [newCatQuery, setNewCatQuery] = useState(
    (business.businessType || '').replace(/_/g, ' ')
  );
  const [newCatOptions, setNewCatOptions] = useState<Array<{ name: string; displayName: string }>>([]);
  const [newPhone, setNewPhone] = useState(business.phone || '');
  const [newWebsite, setNewWebsite] = useState(business.website || '');
  const [newAddressLine, setNewAddressLine] = useState(business.address || '');
  const [newLocality, setNewLocality] = useState('Kampala');
  const [newRegionCode, setNewRegionCode] = useState(business.countryCode || 'UG');
  const [newDescription, setNewDescription] = useState(business.description || '');

  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const selectLocation = (loc: BusinessLocationItem) => {
    setSelectedLocName(loc.name);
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
    setEditOpenStatus(loc.openStatus || 'OPEN');
    setEditLabelsText((loc.labels || []).join(', '));
    setEditHours(buildWeekHours(loc.regularHours?.periods));
    setPostCtaUrl(loc.websiteUri || business.website || '');
    setPosts([]);
    setMediaItems([]);
    setReviews([]);
    setReviewsMeta(null);
    setInsights(null);
  };

  useEffect(() => {
    const nextAccs: GbpAccountItem[] = Array.isArray(connection?.lastSummary?.accounts)
      ? connection.lastSummary.accounts
      : [];
    const nextLocs: BusinessLocationItem[] = Array.isArray(connection?.lastSummary?.locations)
      ? connection.lastSummary.locations
      : [];
    if (nextAccs.length > 0) {
      setAccounts(nextAccs);
      if (!createAccountName) setCreateAccountName(nextAccs[0].name);
    }
    if (nextLocs.length > 0) {
      setLocations(nextLocs);
      if (!selectedLocName) {
        selectLocation(nextLocs[0]);
        setActiveTab('posts');
      }
    }
    if (!connection?.connected) {
      autoFetchedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection?.connected, connection?.lastSummary?.locations, connection?.lastSummary?.accounts]);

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
      setAccounts(accs);
      if (accs[0] && !createAccountName) setCreateAccountName(accs[0].name);
      setLocations(locs);
      if (locs[0]) {
        const keep = locs.find((l) => l.name === selectedLocName) || locs[0];
        selectLocation(keep);
        if (activeTab === 'accounts') setActiveTab('posts');
      }
      await onRefreshStatus();
      if (!silent) {
        onBanner(
          'success',
          locs.length > 0
            ? `Loaded ${locs.length} Google Business Profile location(s).`
            : 'Connected to Google. No business locations found yet — you can create a new one below.'
        );
      }
    } else if (!silent) {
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
      if (list.length === 0) setErrorMsg(`No Google category matched "${q}". Try a broader word like Shop, Restaurant, or Salon.`);
    } else {
      setErrorMsg(res.error || 'Category search failed.');
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected) {
      onOAuthConnect();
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
      setActiveTab('profile');
    } else {
      setErrorMsg(res.error || 'Could not create Google Business Profile.');
    }
  };

  const handleUpdateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc) return;
    setBusy('update');
    setErrorMsg('');
    const periods = editHours
      .filter((d) => d.open)
      .map((d) => ({
        openDay: d.day,
        openTime: parseTimeStr(d.openTime, 8),
        closeDay: d.day,
        closeTime: parseTimeStr(d.closeTime, 18),
      }));
    const labels = editLabelsText
      .split(',')
      .map((l) => l.trim())
      .filter(Boolean);

    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'update_location', {
      locationName: selectedLoc.name,
      title: editTitle.trim() || undefined,
      storeCode: editStoreCode.trim(),
      primaryCategoryId: editCategoryId || undefined,
      primaryPhone: editPhone.trim() || undefined,
      additionalPhones: editAdditionalPhone.trim() ? [editAdditionalPhone.trim()] : [],
      websiteUri: editWebsite.trim() || undefined,
      description: editDescription,
      openStatus: editOpenStatus,
      storefrontAddress: {
        regionCode: editRegionCode.trim() || 'UG',
        addressLines: editAddressLine.trim() ? [editAddressLine.trim()] : [],
        locality: editLocality.trim(),
        administrativeArea: editAdminArea.trim(),
        postalCode: editPostalCode.trim(),
      },
      regularHours: { periods },
      labels,
    });
    setBusy(null);
    if (res.ok) {
      if (Array.isArray(res.result?.locations)) {
        setLocations(res.result.locations);
      }
      await onRefreshStatus();
      onBanner('success', 'All Business Profile changes saved to Google.');
    } else {
      setErrorMsg(res.error || 'Could not update Google Business Profile.');
    }
  };

  const handleLoadPosts = async () => {
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    setBusy('posts');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'posts', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
    });
    setBusy(null);
    if (res.ok && res.result) {
      setPosts(Array.isArray(res.result.posts) ? res.result.posts : []);
    } else {
      setErrorMsg(res.error || 'Could not load Google Posts.');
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
      ctaType: postCtaType,
      ctaUrl: postCtaUrl.trim() || undefined,
      eventTitle: postTopic !== 'STANDARD' ? postEventTitle.trim() : undefined,
      startDate: postTopic !== 'STANDARD' ? postStartDate : undefined,
      endDate: postTopic !== 'STANDARD' ? postEndDate : undefined,
      couponCode: postTopic === 'OFFER' ? postCoupon.trim() : undefined,
      redeemUrl: postTopic === 'OFFER' && isSafeHttpUrl(postCtaUrl) ? postCtaUrl.trim() : undefined,
    });
    setBusy(null);
    if (res.ok && res.result?.post) {
      setPosts((prev) => [res.result.post, ...prev]);
      setPostSummary('');
      setPostEventTitle('');
      setPostCoupon('');
      onBanner('success', 'Published post to your Google Business Profile!');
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

  const handleLoadMedia = async () => {
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    setBusy('media');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'media', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
    });
    setBusy(null);
    if (res.ok && res.result) {
      setMediaItems(Array.isArray(res.result.mediaItems) ? res.result.mediaItems : []);
    } else {
      setErrorMsg(res.error || 'Could not load profile photos.');
    }
  };

  const handleAddMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    if (!isSafeHttpUrl(newMediaUrl)) {
      setErrorMsg('Enter a valid public image URL starting with https:// or http://');
      return;
    }
    setBusy('add-media');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'add_media', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
      category: newMediaCategory,
      sourceUrl: newMediaUrl.trim(),
    });
    setBusy(null);
    if (res.ok && res.result?.mediaItem) {
      setMediaItems((prev) => [res.result.mediaItem, ...prev]);
      setNewMediaUrl('');
      onBanner('success', 'Photo added to your Google Business Profile!');
    } else {
      setErrorMsg(res.error || 'Could not add photo.');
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

  const handleLoadReviewsAndInsights = async () => {
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    setBusy('reviews');
    setErrorMsg('');
    const [revRes, perfRes] = await Promise.all([
      IntegrationsService.runGoogleAction('google-business-profile', 'reviews', {
        accountName: selectedLoc.accountName,
        locationName: selectedLoc.name,
      }),
      IntegrationsService.runGoogleAction('google-business-profile', 'performance', {
        locationName: selectedLoc.name,
      }),
    ]);
    setBusy(null);
    if (revRes.ok && revRes.result) {
      setReviews(Array.isArray(revRes.result.reviews) ? revRes.result.reviews : []);
      setReviewsMeta({
        avg: Number(revRes.result.averageRating || 0),
        total: Number(revRes.result.totalReviewCount || 0),
      });
    } else {
      setErrorMsg(revRes.error || 'Could not load customer reviews.');
    }
    if (perfRes.ok && perfRes.result?.insights) {
      setInsights(perfRes.result.insights);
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

  const handleImportProductToPost = (prodId: string) => {
    const prod = inventoryProducts.find((p) => p.id === prodId);
    if (!prod) return;
    const priceLabel = prod.sellingPrice
      ? `${Number(prod.sellingPrice).toLocaleString()} ${business.currency || 'UGX'}`
      : '';
    setPostSummary(
      `${prod.name}${priceLabel ? ` — Available now for ${priceLabel}` : ''}! ${
        prod.description || `Visit ${selectedLoc?.title || business.name} or contact us to order yours today.`
      }`.slice(0, 1500)
    );
    if (isSafeHttpUrl(prod.image)) {
      setPostPhotoUrl(prod.image || '');
    }
    if (postTopic === 'OFFER') {
      setPostEventTitle(`${prod.name} Special`.slice(0, 58));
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

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Business Profile"
        subtitle="Connect or create your Google profile, update every detail & hours, publish posts, photos, and reply to reviews"
        icon={Building2}
        accentBg="bg-sky-600 text-white"
        connection={connection}
        isConnecting={isConnecting}
        onBack={onBack}
        onOAuthConnect={onOAuthConnect}
        onDisconnect={onDisconnect}
      />

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Location Switcher & Workspace Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {locations.length === 0 ? (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {isConnected
                  ? 'No Google Business Profile location found yet — sync or create one below.'
                  : 'Connect your Google account with OAuth to manage or create a Business Profile.'}
              </span>
            ) : (
              locations.map((loc) => (
                <button
                  key={loc.name}
                  type="button"
                  onClick={() => selectLocation(loc)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    selectedLoc?.name === loc.name
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {loc.title}
                </button>
              ))
            )}
          </div>

          <div className="flex items-center gap-2">
            {selectedLoc?.mapsUri && (
              <a
                href={selectedLoc.mapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <span>View on Google</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => (isConnected ? handleLoadLocations(false) : onOAuthConnect())}
              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {busy === 'load' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>{isConnected ? 'Sync Profiles' : 'Connect Google'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
          {[
            { id: 'posts' as WorkspaceTab, label: 'Posts & Updates', icon: Megaphone },
            { id: 'profile' as WorkspaceTab, label: 'Profile & Hours', icon: Save },
            { id: 'photos' as WorkspaceTab, label: 'Photos', icon: ImageIcon },
            { id: 'reviews' as WorkspaceTab, label: 'Reviews & Insights', icon: TrendingUp },
            { id: 'accounts' as WorkspaceTab, label: `Connect / Create (${locations.length})`, icon: PlusCircle },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: POSTS & UPDATES */}
      {activeTab === 'posts' && (
        selectedLoc ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleCreatePost}
              className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Post to {selectedLoc.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Publish updates, promotions, and events directly onto Google Search &amp; Maps.
                  </p>
                </div>
                {inventoryProducts.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handleImportProductToPost(e.target.value);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 max-w-[180px]"
                  >
                    <option value="">Import Briivu Product...</option>
                    {inventoryProducts.slice(0, 30).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {[
                  { id: 'STANDARD' as const, label: "What's New" },
                  { id: 'OFFER' as const, label: 'Special Offer' },
                  { id: 'EVENT' as const, label: 'Event' },
                ].map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => setPostTopic(pt.id)}
                    className={`py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      postTopic === pt.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {pt.label}
                  </button>
                ))}
              </div>

              {postTopic !== 'STANDARD' && (
                <div className="space-y-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {postTopic === 'OFFER' ? 'Offer Title' : 'Event Title'}
                    </label>
                    <input
                      type="text"
                      maxLength={58}
                      value={postEventTitle}
                      onChange={(e) => setPostEventTitle(e.target.value)}
                      placeholder={postTopic === 'OFFER' ? '20% Off Weekend Sale' : 'Grand Opening Day'}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={postStartDate}
                        onChange={(e) => setPostStartDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        End Date
                      </label>
                      <input
                        type="date"
                        value={postEndDate}
                        onChange={(e) => setPostEndDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  {postTopic === 'OFFER' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Promo / Coupon Code (optional)
                      </label>
                      <input
                        type="text"
                        value={postCoupon}
                        onChange={(e) => setPostCoupon(e.target.value)}
                        placeholder="SAVE20"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Post Message
                  </label>
                  <span className="text-[10px] text-slate-400 tabular-nums">{postSummary.length}/1500</span>
                </div>
                <textarea
                  rows={4}
                  maxLength={1500}
                  required
                  value={postSummary}
                  onChange={(e) => setPostSummary(e.target.value)}
                  placeholder="Share news, new arrivals, seasonal offers, or customer announcements..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Public Photo URL (optional)
                </label>
                <input
                  type="url"
                  value={postPhotoUrl}
                  onChange={(e) => setPostPhotoUrl(e.target.value)}
                  placeholder="https://yourstore.com/product-photo.jpg"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Action Button
                  </label>
                  <select
                    value={postCtaType}
                    onChange={(e) => setPostCtaType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="NONE">No Button</option>
                    <option value="LEARN_MORE">Learn More</option>
                    <option value="SHOP">Shop</option>
                    <option value="ORDER">Order Online</option>
                    <option value="BOOK">Book</option>
                    <option value="SIGN_UP">Sign Up</option>
                    <option value="CALL">Call Now</option>
                  </select>
                </div>
                {postCtaType !== 'NONE' && postCtaType !== 'CALL' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Button Link URL
                    </label>
                    <input
                      type="url"
                      value={postCtaUrl}
                      onChange={(e) => setPostCtaUrl(e.target.value)}
                      placeholder="https://yourstore.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'create-post' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Publish Post on Google</span>
              </button>
            </form>

            {/* Published Posts List */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Published Google Posts
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Posts currently live on your Google Search &amp; Maps profile.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handleLoadPosts}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {busy === 'posts' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>Load Posts</span>
                </button>
              </div>

              {posts.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg space-y-1">
                  <Package className="w-6 h-6 mx-auto text-slate-400 mb-1" />
                  <div>Click Load Posts to see published updates, or write your first post on the left.</div>
                </div>
              ) : (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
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
        ) : (
          <EmptyLocationNotice onSwitch={() => setActiveTab('accounts')} />
        )
      )}

      {/* TAB 2: FULL PROFILE & BUSINESS HOURS */}
      {activeTab === 'profile' && (
        selectedLoc ? (
          <form onSubmit={handleUpdateLocation} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Core Profile Info */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Business Info, Category &amp; Address
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Business Name on Google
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
                    Open Status
                  </label>
                  <select
                    value={editOpenStatus}
                    onChange={(e) => setEditOpenStatus(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="OPEN">Open</option>
                    <option value="CLOSED_TEMPORARILY">Temporarily Closed</option>
                    <option value="CLOSED_PERMANENTLY">Permanently Closed</option>
                  </select>
                </div>
              </div>

              {/* Category Search & Picker */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Primary Category</span>
                  <span className="font-bold text-sky-700 dark:text-sky-400">
                    {editCategoryLabel || 'Unassigned'}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={catQuery}
                    onChange={(e) => setCatQuery(e.target.value)}
                    placeholder="Search category (e.g. Store, Restaurant)..."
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Primary Phone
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
                    Secondary Phone (optional)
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Website URL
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
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Store Code (optional)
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

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Street Address
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={editAddressLine}
                    onChange={(e) => setEditAddressLine(e.target.value)}
                    placeholder="Plot 12 Kampala Road"
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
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
                    placeholder="Kampala"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    District / State
                  </label>
                  <input
                    type="text"
                    value={editAdminArea}
                    onChange={(e) => setEditAdminArea(e.target.value)}
                    placeholder="Central"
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
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Business Description
                  </label>
                  <span className="text-[10px] text-slate-400 tabular-nums">{editDescription.length}/750</span>
                </div>
                <textarea
                  rows={3}
                  maxLength={750}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Describe your products, services, and what makes your shop unique..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Labels / Tags (comma-separated, optional)
                </label>
                <input
                  type="text"
                  value={editLabelsText}
                  onChange={(e) => setEditLabelsText(e.target.value)}
                  placeholder="retail, flagship, delivery"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Opening Hours & Save */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-sky-600" />
                      <span>Opening Hours</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Keep your Google Search &amp; Maps open times accurate for customers.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={applyWeekdayHoursToSat}
                    className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Copy Monday to Mon–Sat
                  </button>
                </div>

                <div className="space-y-2">
                  {editHours.map((d, idx) => (
                    <div
                      key={d.day}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200 w-28 cursor-pointer">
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
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                          />
                          <span className="text-slate-400">to</span>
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
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                          />
                        </div>
                      ) : (
                        <span className="text-slate-400 text-[11px] font-medium">Closed</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'update' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save All Profile Changes to Google</span>
              </button>
            </div>
          </form>
        ) : (
          <EmptyLocationNotice onSwitch={() => setActiveTab('accounts')} />
        )
      )}

      {/* TAB 3: PHOTOS & MEDIA */}
      {activeTab === 'photos' && (
        selectedLoc ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleAddMedia}
              className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5 h-fit"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Add Photo to Google Profile
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Upload a Cover photo, Logo, Storefront, or Product photo via its public image URL.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Photo Category
                </label>
                <select
                  value={newMediaCategory}
                  onChange={(e) => setNewMediaCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="COVER">Cover Photo</option>
                  <option value="LOGO">Business Logo</option>
                  <option value="PRODUCT">Product</option>
                  <option value="EXTERIOR">Store Exterior</option>
                  <option value="INTERIOR">Store Interior</option>
                  <option value="TEAMS">Team</option>
                  <option value="ADDITIONAL">General Photo</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Public Image URL (https://...)
                </label>
                <input
                  type="url"
                  required
                  value={newMediaUrl}
                  onChange={(e) => setNewMediaUrl(e.target.value)}
                  placeholder="https://yourstore.com/storefront.jpg"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy !== null}
                className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy === 'add-media' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                <span>Publish Photo to Profile</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Profile Photos ({mediaItems.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Photos displayed on Google Maps &amp; Search for {selectedLoc.title}.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handleLoadMedia}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {busy === 'media' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>Load Photos</span>
                </button>
              </div>

              {mediaItems.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  Click Load Photos to view existing photos or add a new one on the left.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {mediaItems.map((m) => (
                    <div
                      key={m.name}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-800/40"
                    >
                      <img
                        src={m.googleUrl}
                        alt={m.category}
                        className="w-full h-28 object-cover"
                      />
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
        ) : (
          <EmptyLocationNotice onSwitch={() => setActiveTab('accounts')} />
        )
      )}

      {/* TAB 4: REVIEWS & PERFORMANCE INSIGHTS */}
      {activeTab === 'reviews' && (
        selectedLoc ? (
          <div className="space-y-4">
            {insights && (
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">30d Total Views</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                    {insights.totalViews.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Search Views</div>
                  <div className="text-lg font-bold text-sky-600 dark:text-sky-400 tabular-nums mt-1">
                    {insights.searchViews.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Maps Views</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                    {insights.mapsViews.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Website Clicks</div>
                  <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                    {insights.websiteClicks.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 col-span-2 lg:col-span-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Calls &amp; Directions</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                    {(insights.callClicks + insights.directionRequests).toLocaleString()}
                  </div>
                </div>
              </div>
            )}

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Customer Reviews &amp; Insights
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {reviewsMeta
                      ? `${reviewsMeta.avg.toFixed(1)} average rating · ${reviewsMeta.total} total reviews`
                      : `Load Google ratings, 30-day profile views, and reply to customers for ${selectedLoc.title}.`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selectedLoc.newReviewUri && (
                    <a
                      href={selectedLoc.newReviewUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span>Review Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleLoadReviewsAndInsights}
                    className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {busy === 'reviews' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageSquare className="w-3.5 h-3.5" />}
                    <span>Load Reviews &amp; Insights</span>
                  </button>
                </div>
              </div>

              {reviews.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  Click Load Reviews &amp; Insights to fetch customer feedback and Search/Maps reach.
                </div>
              ) : (
                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {reviews.map((rev) => {
                    const stars = STAR_MAP[rev.starRating] || 5;
                    return (
                      <div
                        key={rev.name || rev.reviewId}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {rev.reviewerName}
                          </span>
                          <div className="flex items-center gap-1 text-amber-500">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3.5 h-3.5 ${i < stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'}`}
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
                          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 flex items-start justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                            <div>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">Your reply: </span>
                              {rev.replyComment}
                            </div>
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => handleDeleteReviewReply(rev.name)}
                              className="text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                              aria-label="Delete reply"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex gap-2 pt-1">
                            <input
                              type="text"
                              value={replyDrafts[rev.name] || ''}
                              onChange={(e) => setReplyDrafts((p) => ({ ...p, [rev.name]: e.target.value }))}
                              placeholder="Write a public reply to this review..."
                              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={busy !== null || !(replyDrafts[rev.name] || '').trim()}
                              onClick={() => handleReplyReview(rev)}
                              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>Reply</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <EmptyLocationNotice onSwitch={() => setActiveTab('accounts')} />
        )
      )}

      {/* TAB 5: CONNECT EXISTING OR CREATE NEW GOOGLE BUSINESS PROFILE */}
      {activeTab === 'accounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Connect Existing Profile via OAuth */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Connect Existing Business Profile
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Sign in with Google OAuth to load your verified or pending profiles.
                </p>
              </div>
              {isConnected && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => handleLoadLocations(false)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  aria-label="Refresh profiles"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy === 'load' ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>

            {!isConnected ? (
              <div className="p-4 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 space-y-3 text-xs">
                <p className="text-sky-900 dark:text-sky-100">
                  Connect the Google account that manages your Google Business Profile.
                </p>
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={onOAuthConnect}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isConnecting ? 'Connecting...' : 'Connect with Google OAuth'}</span>
                </button>
              </div>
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

            {locations.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Connected Profiles ({locations.length})
                </div>
                {locations.map((loc) => (
                  <button
                    key={loc.name}
                    type="button"
                    onClick={() => {
                      selectLocation(loc);
                      setActiveTab('posts');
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
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Need to claim or verify on Google?</span>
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

          {/* Right: Create New Google Business Profile in Briivu */}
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

            {/* Category Search for New Profile */}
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
                  placeholder="Search Google category (e.g. Boutique, Pharmacy, School)..."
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
                  Country Code (ISO)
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
      )}
    </div>
  );
};

const EmptyLocationNotice: React.FC<{ onSwitch: () => void }> = ({ onSwitch }) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
    <Building2 className="w-8 h-8 text-sky-600 mx-auto" />
    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
      Connect or Create a Google Business Profile First
    </h3>
    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
      Connect your existing profile with Google OAuth or create a brand-new profile right inside Briivu to publish posts, manage hours, and reply to reviews.
    </p>
    <button
      type="button"
      onClick={onSwitch}
      className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
    >
      Go to Connect / Create Profile
    </button>
  </div>
);
