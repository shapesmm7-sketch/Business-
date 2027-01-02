import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarClock,
  Check,
  Cloud,
  Copy,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Landmark,
  Link2,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Plug,
  Plus,
  Quote,
  Receipt as ReceiptIcon,
  RefreshCw,
  Repeat2,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Store,
  Trash2,
  Unplug,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  BlueskyFeedPost,
  BusinessProfile,
  EfrisAccountConfig,
  EfrisTaxCategory,
  GoogleIntegrationConnection,
  IntegrationsSectionKey,
  SocialAccountAnalytics,
  SocialAccountConnection,
  SocialAnalyticsRangePreset,
  SocialConfiguredProviders,
  SocialPlatformId,
  SocialScheduledPost,
  TikTokCreatorInfo,
  TikTokPrivacyLevel,
  VatSettings,
} from '../types';
import { StorageService } from '../services/storage';
import {
  IntegrationsService,
  getGoogleConnectionsCacheKey,
  saveOAuthReturnContext,
  peekOAuthReturnContext,
  clearOAuthReturnContext,
  consumeOAuthFlashNotice,
} from '../services/integrationsService';
import { SetDefaultPageButton } from './SetDefaultPageButton';
import { GoogleIntegrationsSection } from './GoogleIntegrationsSection';
import {
  GmailMarketingService,
  buildSocialPostEmailContent,
  parseBulkEmails,
} from '../services/gmailMarketingService';
import { SocialPlatformIcon } from './SocialPlatformIcon';
import { EfrisWorkspace } from './EfrisWorkspace';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ActionResultOverlay } from './ActionResultOverlay';
import { QRHostingService } from '../services/qrHostingService';

function formatBytesShort(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const ANALYTICS_DATE_PRESETS: Array<{ id: SocialAnalyticsRangePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this_week', label: 'This Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'this_year', label: 'This Year' },
  { id: 'custom', label: 'Date' },
];

function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalYmd(ymd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function formatShortDateLabel(d: Date): string {
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function getAnalyticsDateWindow(
  preset: SocialAnalyticsRangePreset,
  customStart: string,
  customEnd: string
): { startDate: string; endDate: string; startMs: number; endMs: number; label: string } {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  let startDt = todayStart;
  let endDt = todayStart;

  if (preset === 'yesterday') {
    startDt = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - 1);
    endDt = new Date(startDt.getTime());
  } else if (preset === 'this_week') {
    const dow = todayStart.getDay(); // 0 = Sun
    const mondayOffset = dow === 0 ? 6 : dow - 1;
    startDt = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - mondayOffset);
    endDt = todayStart;
  } else if (preset === 'this_month') {
    startDt = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);
    endDt = todayStart;
  } else if (preset === 'this_year') {
    startDt = new Date(todayStart.getFullYear(), 0, 1);
    endDt = todayStart;
  } else if (preset === 'custom') {
    const parsedStart = parseLocalYmd(customStart) || todayStart;
    const parsedEnd = parseLocalYmd(customEnd) || parsedStart;
    startDt = parsedStart.getTime() <= parsedEnd.getTime() ? parsedStart : parsedEnd;
    endDt = parsedStart.getTime() <= parsedEnd.getTime() ? parsedEnd : parsedStart;
  }

  const endExclusiveMs = new Date(
    endDt.getFullYear(),
    endDt.getMonth(),
    endDt.getDate(),
    23,
    59,
    59,
    999
  ).getTime();
  const startDate = formatLocalYmd(startDt);
  const endDate = formatLocalYmd(endDt);
  const label =
    startDate === endDate
      ? formatShortDateLabel(startDt)
      : `${startDt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${formatShortDateLabel(endDt)}`;

  return {
    startDate,
    endDate,
    startMs: startDt.getTime(),
    endMs: endExclusiveMs,
    label,
  };
}

async function prepareImageForSocialUpload(file: File): Promise<File> {
  const mime = String(file.type || '').toLowerCase();
  if (!mime.startsWith('image/') || mime === 'image/gif' || mime.includes('svg')) {
    return file;
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = objectUrl;
    });
    const maxDim = 1920;
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) return file;

    const scale = Math.min(1, maxDim / Math.max(width, height));
    const needsResize = scale < 1;
    const needsJpegConversion = mime !== 'image/jpeg' && (file.size > 350 * 1024 || mime === 'image/webp' || mime === 'image/heic' || mime === 'image/heif');
    if (!needsResize && !needsJpegConversion && file.size <= 1.5 * 1024 * 1024) {
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
    );
    if (!blob || blob.size <= 0) return file;
    if (mime === 'image/jpeg' && blob.size >= file.size && !needsResize) {
      return file;
    }
    const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function convertSocialImageToGbpDataUrl(src: string): Promise<string | null> {
  const cleanSrc = String(src || '').trim();
  if (!cleanSrc || typeof window === 'undefined' || typeof document === 'undefined') return null;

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
        const minDim = 320;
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

        let du = canvas.toDataURL('image/jpeg', 0.9);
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

interface IntegrationsScreenProps {
  business: BusinessProfile;
  initialSection?: IntegrationsSectionKey;
  onBack: () => void;
  onOpenGoogleDriveSync: () => void;
  onOpenInventoryStock: () => void;
}

interface SocialPlatformMeta {
  id: SocialPlatformId;
  name: string;
  subtitle: string;
  supportsOAuth: boolean;
  tokenHelp: string;
  accentBg: string;
}

const SOCIAL_PLATFORMS: SocialPlatformMeta[] = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    subtitle: 'Send product updates and messages to customers on WhatsApp Business',
    supportsOAuth: true,
    tokenHelp: 'Paste your WhatsApp Business Phone Number ID, your permanent connection code from Meta Business, and a default phone number to send to.',
    accentBg: 'bg-emerald-600 text-white',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    subtitle: 'Share product photos, offers, and updates on your Facebook Page',
    supportsOAuth: true,
    tokenHelp: 'Sign in with Facebook and choose the Page you manage.',
    accentBg: 'bg-blue-600 text-white',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    subtitle: 'Post photos and Reels straight to your Instagram Business or Creator account',
    supportsOAuth: true,
    tokenHelp: 'Sign in with your Instagram Business or Creator account — no Facebook Page needed.',
    accentBg: 'bg-pink-600 text-white',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    subtitle: 'View your TikTok stats and post videos or photos straight to your account',
    supportsOAuth: true,
    tokenHelp: 'Sign in with your TikTok account to connect and share videos directly.',
    accentBg: 'bg-slate-900 dark:bg-slate-700 text-white',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    subtitle: 'See your YouTube channel subscribers, views, and video totals',
    supportsOAuth: true,
    tokenHelp: 'Sign in with the Google account that owns your YouTube channel.',
    accentBg: 'bg-red-600 text-white',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    subtitle: 'Post products and updates right away or on a schedule to your Telegram channel',
    supportsOAuth: false,
    tokenHelp: 'Paste the bot code from Telegram and your channel name (like @myshop) or channel number.',
    accentBg: 'bg-sky-600 text-white',
  },
  {
    id: 'threads',
    name: 'Threads',
    subtitle: 'Share news, promotions, and product updates on Threads',
    supportsOAuth: true,
    tokenHelp: 'Sign in with your Threads or Instagram account to connect and start posting.',
    accentBg: 'bg-zinc-900 dark:bg-zinc-700 text-white',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    subtitle: 'Share business news and product links on your LinkedIn account',
    supportsOAuth: true,
    tokenHelp: 'Sign in with your LinkedIn account to connect and post updates.',
    accentBg: 'bg-blue-700 text-white',
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    subtitle: 'Post product photos directly as Pins on your Pinterest Boards',
    supportsOAuth: true,
    tokenHelp: 'Sign in with your Pinterest Business account to share product Pins to your boards.',
    accentBg: 'bg-rose-600 text-white',
  },
  {
    id: 'tumblr',
    name: 'Tumblr',
    subtitle: 'Share product stories and photo posts on your Tumblr blog',
    supportsOAuth: true,
    tokenHelp: 'Sign in with your Tumblr account to connect and post to your blog.',
    accentBg: 'bg-indigo-800 text-white',
  },
  {
    id: 'bluesky',
    name: 'Bluesky',
    subtitle: 'Share updates, photos, and videos and check engagement on Bluesky',
    supportsOAuth: true,
    tokenHelp: 'Type your Bluesky username (for example, yourshop.bsky.social) and sign in on Bluesky. No password is saved in Briivu.',
    accentBg: 'bg-sky-500 text-white',
  },
  {
    id: 'mastodon',
    name: 'Mastodon',
    subtitle: 'Share updates and photos to your Mastodon account',
    supportsOAuth: true,
    tokenHelp: 'Type the website address of your Mastodon community (for example, https://mastodon.social) and sign in securely.',
    accentBg: 'bg-violet-600 text-white',
  },
];

export const IntegrationsScreen: React.FC<IntegrationsScreenProps> = ({
  business,
  initialSection = 'hub',
  onBack,
  onOpenGoogleDriveSync,
  onOpenInventoryStock,
}) => {
  const [activeSection, setActiveSection] = useState<IntegrationsSectionKey>(initialSection);
  const [taxTab, setTaxTab] = useState<'vat' | 'efris'>('efris');
  const [socialTab, setSocialTab] = useState<'accounts' | 'composer' | 'queue' | 'analytics'>(() => {
    const ctx = peekOAuthReturnContext();
    return ctx?.socialTab || 'accounts';
  });

  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const showBanner = (type: 'success' | 'error' | 'info', text: string) => {
    setBanner({ type, text });
  };

  // Tax - VAT
  const [vatSettings, setVatSettings] = useState<VatSettings>(() => StorageService.getVatSettings());
  const [vatPeriod, setVatPeriod] = useState<'month' | 'quarter'>('month');
  const [confirmBulkVat, setConfirmBulkVat] = useState<boolean>(false);

  // Tax - URA EFRIS (summary status for hub card)
  const [efrisConfig, setEfrisConfig] = useState<EfrisAccountConfig>(() => StorageService.getEfrisConfig());

  // Social Media
  const [socialConnections, setSocialConnections] = useState<SocialAccountConnection[]>(() =>
    StorageService.getSocialConnections()
  );
  const [socialPosts, setSocialPosts] = useState<SocialScheduledPost[]>(() => StorageService.getSocialPosts());
  const [googleConnections, setGoogleConnections] = useState<GoogleIntegrationConnection[]>(() => {
    try {
      const raw = window.localStorage.getItem(getGoogleConnectionsCacheKey());
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [configuredProviders, setConfiguredProviders] = useState<SocialConfiguredProviders>({});
  const [connectModalPlatform, setConnectModalPlatform] = useState<SocialPlatformMeta | null>(null);
  const [connectModalError, setConnectModalError] = useState<string>('');
  const [manageConnectedPlatform, setManageConnectedPlatform] = useState<SocialPlatformMeta | null>(null);
  const [guidelinesModalPlatform, setGuidelinesModalPlatform] = useState<SocialPlatformMeta | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [tokenForm, setTokenForm] = useState({
    accessToken: '',
    appPassword: '',
    accountId: '',
    handle: '',
    displayName: '',
    chatId: '',
    phoneNumberId: '',
    defaultRecipient: '',
    instanceUrl: '',
    boardId: '',
    blogName: '',
  });
  const [connectingPlatform, setConnectingPlatform] = useState<SocialPlatformId | null>(null);
  const oauthAbortRef = useRef<AbortController | null>(null);
  const [isRefreshingAnalytics, setIsRefreshingAnalytics] = useState<boolean>(false);
  const [analyticsRange, setAnalyticsRange] = useState<SocialAnalyticsRangePreset>('this_month');
  const [analyticsCustomStart, setAnalyticsCustomStart] = useState<string>(() => formatLocalYmd(new Date()));
  const [analyticsCustomEnd, setAnalyticsCustomEnd] = useState<string>(() => formatLocalYmd(new Date()));
  const [filteredAnalyticsByPlatform, setFilteredAnalyticsByPlatform] = useState<
    Partial<Record<SocialPlatformId, SocialAccountAnalytics>>
  >({});
  const [blueskyIdentifier, setBlueskyIdentifier] = useState<string>('');
  const [blueskyPosts, setBlueskyPosts] = useState<BlueskyFeedPost[]>([]);
  const [isLoadingBlueskyPosts, setIsLoadingBlueskyPosts] = useState<boolean>(false);
  const [blueskyPostsError, setBlueskyPostsError] = useState<string>('');

  // Post Composer
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatformId[]>([]);
  const [postContent, setPostContent] = useState<string>('');
  const [postMediaUrl, setPostMediaUrl] = useState<string>('');
  const [showMediaUrlInput, setShowMediaUrlInput] = useState<boolean>(false);
  const [postMediaFile, setPostMediaFile] = useState<File | null>(null);
  const [postMediaPreviewUrl, setPostMediaPreviewUrl] = useState<string>('');
  const [postMediaMimeType, setPostMediaMimeType] = useState<string>('');
  const [postMediaName, setPostMediaName] = useState<string>('');
  const [postMediaSizeBytes, setPostMediaSizeBytes] = useState<number>(0);
  const [postMediaAlt, setPostMediaAlt] = useState<string>('');
  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaPreviewUrlRef = useRef<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [postMode, setPostMode] = useState<'publish' | 'schedule' | 'draft'>('publish');
  const [scheduledDateTime, setScheduledDateTime] = useState<string>('');
  const [isPublishingPost, setIsPublishingPost] = useState<boolean>(false);
  const [publishProgressText, setPublishProgressText] = useState<string>('');
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [whatsappRecipient, setWhatsappRecipient] = useState<string | null>(null);
  const [sendPostToGmail, setSendPostToGmail] = useState<boolean>(false);
  const [gmailPostMode, setGmailPostMode] = useState<'all' | 'group' | 'custom'>('all');
  const [gmailPostGroup, setGmailPostGroup] = useState<string>('General');
  const [gmailPostCustomEmails, setGmailPostCustomEmails] = useState<string>('');
  const [gmailPostSubject, setGmailPostSubject] = useState<string>('');
  const [sendPostToGbp, setSendPostToGbp] = useState<boolean>(false);
  const [gbpSelectedLocationName, setGbpSelectedLocationName] = useState<string>('');
  const [gbpCtaType, setGbpCtaType] = useState<'NONE' | 'LEARN_MORE' | 'ORDER' | 'SHOP' | 'BOOK' | 'CALL'>('NONE');
  const [gbpCtaUrl, setGbpCtaUrl] = useState<string>('');
  const [gbpFetchedLocations, setGbpFetchedLocations] = useState<
    Array<{ accountName: string; name: string; title: string }>
  >([]);
  const [isLoadingGbpLocations, setIsLoadingGbpLocations] = useState<boolean>(false);

  // TikTok Content Sharing Guidelines state (UX compliance for Direct Post audit)
  const [ttCreatorInfo, setTtCreatorInfo] = useState<TikTokCreatorInfo | null>(null);
  const [ttLoadingCreatorInfo, setTtLoadingCreatorInfo] = useState<boolean>(false);
  const [ttCreatorInfoError, setTtCreatorInfoError] = useState<string>('');
  const [ttTitle, setTtTitle] = useState<string>('');
  const [ttPrivacy, setTtPrivacy] = useState<TikTokPrivacyLevel | ''>('');
  const [ttAllowComment, setTtAllowComment] = useState<boolean>(false);
  const [ttAllowDuet, setTtAllowDuet] = useState<boolean>(false);
  const [ttAllowStitch, setTtAllowStitch] = useState<boolean>(false);
  const [ttCommercialOn, setTtCommercialOn] = useState<boolean>(false);
  const [ttBrandOrganic, setTtBrandOrganic] = useState<boolean>(false);
  const [ttBrandContent, setTtBrandContent] = useState<boolean>(false);
  const [ttConsentChecked, setTtConsentChecked] = useState<boolean>(false);
  const [postVideoDurationSec, setPostVideoDurationSec] = useState<number | null>(null);
  const [ttLiveStatus, setTtLiveStatus] = useState<{
    publishId: string;
    status: string;
    message: string;
    isError?: boolean;
    done?: boolean;
  } | null>(null);
  const ttPollTimerRef = useRef<number | null>(null);
  const waPollTimerRef = useRef<number | null>(null);
  const [isRefreshingQueueStatus, setIsRefreshingQueueStatus] = useState<boolean>(false);
  const [copiedWaWebhook, setCopiedWaWebhook] = useState<boolean>(false);

  const isTikTokSelected = selectedPlatforms.includes('tiktok');
  const isSelectedMediaVideo = useMemo(() => {
    if (postMediaMimeType.startsWith('video/')) return true;
    const cleanUrl = (postMediaUrl || '').trim().toLowerCase();
    return /\.(mp4|mov|webm|m4v)(\?|#|$)/.test(cleanUrl);
  }, [postMediaMimeType, postMediaUrl]);
  const isSelectedMediaPhoto = useMemo(() => {
    if (postMediaMimeType.startsWith('image/')) return true;
    if (isSelectedMediaVideo) return false;
    const cleanUrl = (postMediaUrl || '').trim().toLowerCase();
    return Boolean(cleanUrl);
  }, [postMediaMimeType, postMediaUrl, isSelectedMediaVideo]);
  const ttMediaWord = isSelectedMediaPhoto && !isSelectedMediaVideo ? 'photo' : 'video';

  const loadTikTokCreatorInfo = async () => {
    if (!connectionByPlatform.has('tiktok')) {
      setTtCreatorInfo(null);
      setTtCreatorInfoError('Connect your TikTok account under Connected Accounts first.');
      return;
    }
    setTtLoadingCreatorInfo(true);
    setTtCreatorInfoError('');
    const res = await IntegrationsService.getTikTokCreatorInfo();
    setTtLoadingCreatorInfo(false);
    if (res.ok && res.creatorInfo) {
      setTtCreatorInfo(res.creatorInfo);
      // Clear privacy selection if the previously selected option is no longer permitted
      setTtPrivacy((prev) =>
        prev && res.creatorInfo!.privacyLevelOptions.includes(prev) ? prev : ''
      );
      if (res.creatorInfo.commentDisabled) setTtAllowComment(false);
      if (res.creatorInfo.duetDisabled) setTtAllowDuet(false);
      if (res.creatorInfo.stitchDisabled) setTtAllowStitch(false);
    } else {
      setTtCreatorInfo(null);
      setTtCreatorInfoError(res.error || 'Could not load TikTok account settings.');
    }
  };

  useEffect(() => {
    if (isTikTokSelected && socialTab === 'composer') {
      void loadTikTokCreatorInfo();
    }
  }, [isTikTokSelected, socialTab]);

  useEffect(() => {
    return () => {
      if (ttPollTimerRef.current) {
        window.clearTimeout(ttPollTimerRef.current);
      }
      if (waPollTimerRef.current) {
        window.clearTimeout(waPollTimerRef.current);
      }
    };
  }, []);

  const startWhatsAppStatusPolling = () => {
    if (waPollTimerRef.current) {
      window.clearTimeout(waPollTimerRef.current);
      waPollTimerRef.current = null;
    }
    const delays = [3000, 8000, 18000, 35000];
    const scheduleStep = (idx: number) => {
      if (idx >= delays.length) return;
      waPollTimerRef.current = window.setTimeout(async () => {
        try {
          await refreshIntegrationsFromServer();
        } catch {
          // ignore transient poll errors
        }
        scheduleStep(idx + 1);
      }, delays[idx]);
    };
    scheduleStep(0);
  };

  const startTikTokStatusPolling = (publishId: string, attempt = 0) => {
    if (!publishId) return;
    if (ttPollTimerRef.current) {
      window.clearTimeout(ttPollTimerRef.current);
      ttPollTimerRef.current = null;
    }
    setTtLiveStatus({
      publishId,
      status: 'PROCESSING_UPLOAD',
      message: 'TikTok is processing your post. It may take a few minutes to appear on your profile.',
    });
    const poll = async (n: number) => {
      const res = await IntegrationsService.getTikTokPublishStatus(publishId);
      if (res.ok && res.publishStatus) {
        const st = res.publishStatus.status;
        if (st === 'PUBLISH_COMPLETE') {
          setTtLiveStatus({
            publishId,
            status: st,
            message: 'Published directly to your TikTok profile!',
            done: true,
          });
          return;
        }
        if (st === 'FAILED') {
          setTtLiveStatus({
            publishId,
            status: st,
            message: `TikTok failed to publish: ${res.publishStatus.failReason || 'Unknown reason.'}`,
            isError: true,
            done: true,
          });
          return;
        }
        setTtLiveStatus({
          publishId,
          status: st,
          message:
            st === 'PROCESSING_DOWNLOAD'
              ? 'TikTok is downloading and processing your media...'
              : 'TikTok is processing your post. It may take a few minutes to appear on your profile.',
        });
      }
      if (n < 10) {
        ttPollTimerRef.current = window.setTimeout(() => void poll(n + 1), 3500);
      }
    };
    ttPollTimerRef.current = window.setTimeout(() => void poll(attempt), 2500);
  };

  const ttDurationExceeded = Boolean(
    isTikTokSelected &&
      isSelectedMediaVideo &&
      postVideoDurationSec !== null &&
      ttCreatorInfo?.maxVideoPostDurationSec &&
      postVideoDurationSec > ttCreatorInfo.maxVideoPostDurationSec
  );
  const ttCommercialMissingChoice = Boolean(
    isTikTokSelected && ttCommercialOn && !ttBrandOrganic && !ttBrandContent
  );
  const ttBrandedPrivateConflict = Boolean(
    isTikTokSelected && ttCommercialOn && ttBrandContent && ttPrivacy === 'SELF_ONLY'
  );

  const gmailConn = useMemo(
    () => googleConnections.find((c) => c.serviceId === 'gmail-api' && c.connected),
    [googleConnections]
  );
  const gbpConn = useMemo(
    () => googleConnections.find((c) => c.serviceId === 'google-business-profile' && c.connected),
    [googleConnections]
  );
  const gbpLocations = useMemo(() => {
    const raw = Array.isArray(gbpConn?.lastSummary?.locations)
      ? gbpConn.lastSummary.locations
      : [];
    const source = raw.length > 0 ? raw : gbpFetchedLocations;
    return source
      .filter((loc: any) => loc?.accountName && loc?.name)
      .map((loc: any) => ({
        accountName: String(loc.accountName),
        name: String(loc.name),
        title: String(loc.title || loc.name || 'Google Business Location'),
      }));
  }, [gbpConn, gbpFetchedLocations]);
  const selectedGbpLocation = useMemo(
    () =>
      gbpLocations.find((l) => l.name === gbpSelectedLocationName) ||
      gbpLocations[0] ||
      null,
    [gbpLocations, gbpSelectedLocationName]
  );

  const loadGbpComposerLocations = async (): Promise<
    Array<{ accountName: string; name: string; title: string }>
  > => {
    if (!gbpConn) return [];
    setIsLoadingGbpLocations(true);
    try {
      const res = await IntegrationsService.runGoogleAction(
        'google-business-profile',
        'locations'
      );
      const locs = Array.isArray(res.result?.locations)
        ? res.result.locations
            .filter((loc: any) => loc?.accountName && loc?.name)
            .map((loc: any) => ({
              accountName: String(loc.accountName),
              name: String(loc.name),
              title: String(loc.title || loc.name || 'Google Business Location'),
            }))
        : [];
      if (locs.length > 0) {
        setGbpFetchedLocations(locs);
        setGbpSelectedLocationName((prev) =>
          prev && locs.some((l) => l.name === prev) ? prev : locs[0].name
        );
      }
      return locs;
    } catch {
      return [];
    } finally {
      setIsLoadingGbpLocations(false);
    }
  };
  const gmailContacts = useMemo(
    () => (sendPostToGmail ? GmailMarketingService.loadContacts() : []),
    [sendPostToGmail, activeSection, socialTab]
  );
  const gmailGroups = useMemo(() => {
    const set = new Set<string>(['General']);
    for (const c of gmailContacts) {
      if (c.group?.trim()) set.add(c.group.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [gmailContacts]);
  const resolvedPostEmailRecipients = useMemo(() => {
    if (!sendPostToGmail) return [];
    const map = new Map<string, { email: string; name?: string }>();
    const add = (email: string, name?: string) => {
      const clean = email.trim().toLowerCase();
      if (clean && !map.has(clean)) map.set(clean, { email: clean, name });
    };
    if (gmailPostMode === 'all') {
      gmailContacts.forEach((c) => add(c.email, c.name));
    } else if (gmailPostMode === 'group') {
      gmailContacts
        .filter((c) => (c.group || 'General') === gmailPostGroup)
        .forEach((c) => add(c.email, c.name));
    }
    parseBulkEmails(gmailPostCustomEmails).valid.forEach((p) => add(p.email, p.name));
    return Array.from(map.values());
  }, [sendPostToGmail, gmailPostMode, gmailContacts, gmailPostGroup, gmailPostCustomEmails]);

  const inventoryProducts = useMemo(() => StorageService.getInventoryProducts(), [activeSection]);

  const reloadLocalIntegrations = () => {
    setVatSettings(StorageService.getVatSettings());
    setEfrisConfig(StorageService.getEfrisConfig());
    setSocialConnections(StorageService.getSocialConnections());
    setSocialPosts(StorageService.getSocialPosts());
    try {
      const raw = window.localStorage.getItem(getGoogleConnectionsCacheKey());
      const parsed = raw ? JSON.parse(raw) : [];
      setGoogleConnections(Array.isArray(parsed) ? parsed : []);
    } catch {
      setGoogleConnections([]);
    }
  };

  useEffect(() => {
    setActiveSection(initialSection || 'hub');
  }, [initialSection]);

  const refreshIntegrationsFromServer = async () => {
    const res = await IntegrationsService.fetchIntegrationsStatus();
    if (res.configuredProviders) {
      setConfiguredProviders(res.configuredProviders);
    }
    if (Array.isArray(res.googleConnections)) {
      setGoogleConnections(res.googleConnections);
    }
    reloadLocalIntegrations();
  };

  const handleRefreshQueueStatus = async () => {
    setIsRefreshingQueueStatus(true);
    try {
      await refreshIntegrationsFromServer();
    } finally {
      setIsRefreshingQueueStatus(false);
    }
  };

  useEffect(() => {
    const notice = consumeOAuthFlashNotice();
    if (notice) {
      showBanner(notice.type, notice.text);
    }
    const ctx = peekOAuthReturnContext();
    if (ctx?.socialTab) {
      setSocialTab(ctx.socialTab);
    }
    if (ctx?.redirected) {
      clearOAuthReturnContext();
    }
    void refreshIntegrationsFromServer();
    const onChange = () => reloadLocalIntegrations();
    const onGoogleChange = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail?.googleConnections)) {
        setGoogleConnections(detail.googleConnections);
      }
      if (detail?.configuredProviders) {
        setConfiguredProviders(detail.configuredProviders);
      }
    };
    const onOAuthFlash = (ev: Event) => {
      const stored = consumeOAuthFlashNotice();
      const detail = (ev as CustomEvent<{ type?: 'success' | 'error' | 'info'; text?: string }>)?.detail;
      const flash = stored || (detail?.type && detail?.text ? { type: detail.type, text: detail.text } : null);
      if (flash) {
        showBanner(flash.type, flash.text);
      }
    };
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshIntegrationsFromServer();
      }
    };
    const onBranchChange = () => {
      reloadLocalIntegrations();
      void refreshIntegrationsFromServer();
    };
    window.addEventListener('brivu_integrations_changed', onChange);
    window.addEventListener('brivu_google_connections_changed', onGoogleChange);
    window.addEventListener('briivu_oauth_flash_notice', onOAuthFlash);
    window.addEventListener('brivu_branch_changed', onBranchChange);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('brivu_integrations_changed', onChange);
      window.removeEventListener('brivu_google_connections_changed', onGoogleChange);
      window.removeEventListener('briivu_oauth_flash_notice', onOAuthFlash);
      window.removeEventListener('brivu_branch_changed', onBranchChange);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (mediaPreviewUrlRef.current) {
        URL.revokeObjectURL(mediaPreviewUrlRef.current);
        mediaPreviewUrlRef.current = '';
      }
    };
  }, []);

  const vatLedger = useMemo(
    () => IntegrationsService.computeUgandaVatLedger(vatPeriod),
    [vatPeriod, vatSettings]
  );

  const connectionByPlatform = useMemo(() => {
    const map = new Map<SocialPlatformId, SocialAccountConnection>();
    for (const c of socialConnections) {
      if (c.connected) map.set(c.platform, c);
    }
    return map;
  }, [socialConnections]);

  const ttCannotSubmitReason = useMemo(() => {
    if (!isTikTokSelected || postMode !== 'publish') return '';
    if (ttLoadingCreatorInfo) return 'Loading your TikTok account settings...';
    if (!connectionByPlatform.has('tiktok')) return 'Connect your TikTok account first.';
    if (ttCreatorInfo && !ttCreatorInfo.canPost) {
      return ttCreatorInfo.cannotPostReason || 'TikTok limit reached — please try again later.';
    }
    if (ttDurationExceeded && ttCreatorInfo) {
      return `Video exceeds TikTok's maximum duration of ${ttCreatorInfo.maxVideoPostDurationSec} seconds.`;
    }
    if (!ttPrivacy) return 'Please select who can view this TikTok post (Privacy Status).';
    if (ttCommercialMissingChoice) {
      return 'You need to indicate if your content promotes yourself, a third party, or both.';
    }
    if (ttBrandedPrivateConflict) {
      return 'Branded content visibility cannot be set to private.';
    }
    if (!ttConsentChecked) {
      return ttCommercialOn && ttBrandContent
        ? "Please confirm TikTok's Branded Content Policy and Music Usage Confirmation."
        : "Please confirm TikTok's Music Usage Confirmation.";
    }
    return '';
  }, [
    isTikTokSelected,
    postMode,
    ttLoadingCreatorInfo,
    connectionByPlatform,
    ttCreatorInfo,
    ttDurationExceeded,
    ttPrivacy,
    ttCommercialMissingChoice,
    ttBrandedPrivateConflict,
    ttConsentChecked,
    ttCommercialOn,
    ttBrandContent,
  ]);

  const analyticsWindow = useMemo(
    () => getAnalyticsDateWindow(analyticsRange, analyticsCustomStart, analyticsCustomEnd),
    [analyticsRange, analyticsCustomStart, analyticsCustomEnd]
  );

  const publishedPostsInWindowByPlatform = useMemo(() => {
    const counts: Record<string, number> = {};
    let total = 0;
    for (const post of socialPosts) {
      if (post.status !== 'published') continue;
      const rawTs = post.publishedAt || post.createdAt;
      const ms = rawTs ? Date.parse(rawTs) : NaN;
      if (!Number.isFinite(ms) || ms < analyticsWindow.startMs || ms > analyticsWindow.endMs) continue;
      total += 1;
      for (const plat of post.platforms || []) {
        counts[plat] = (counts[plat] || 0) + 1;
      }
    }
    return { counts, total };
  }, [socialPosts, analyticsWindow]);

  const getEffectiveAnalytics = (platform: SocialPlatformId, conn?: SocialAccountConnection): SocialAccountAnalytics | undefined => {
    if (!conn) return undefined;
    const base = filteredAnalyticsByPlatform[platform] || conn.analytics;
    if (!base) return undefined;
    return base;
  };

  const analyticsTotals = useMemo(() => {
    let followers = 0;
    let views = 0;
    let likes = 0;
    let hasLikes = false;
    let engagements = 0;
    let postsPublished = publishedPostsInWindowByPlatform.total;
    for (const c of socialConnections) {
      if (!c.connected) continue;
      const a = filteredAnalyticsByPlatform[c.platform] || c.analytics;
      if (!a) continue;
      followers += Number(a.followers || 0);
      views += Number(a.reach || 0);
      if (typeof a.likes === 'number') {
        likes += a.likes;
        hasLikes = true;
      }
      engagements += Number(a.engagements || 0);
      postsPublished = Math.max(postsPublished, Number(a.postsPublished || 0));
    }
    return {
      connectedCount: socialConnections.filter((c) => c.connected).length,
      followers,
      views,
      likes,
      hasLikes,
      engagements,
      postsPublished,
    };
  }, [socialConnections, filteredAnalyticsByPlatform, publishedPostsInWindowByPlatform]);

  const connectedPlatformsKey = useMemo(
    () =>
      socialConnections
        .filter((c) => c.connected)
        .map((c) => c.platform)
        .sort()
        .join(','),
    [socialConnections]
  );

  useEffect(() => {
    if (socialTab !== 'analytics') return;
    if (!connectedPlatformsKey) return;
    let cancelled = false;
    const run = async () => {
      setIsRefreshingAnalytics(true);
      const res = await IntegrationsService.refreshSocialAnalytics({
        range: analyticsRange,
        startDate: analyticsWindow.startDate,
        endDate: analyticsWindow.endDate,
      });
      if (cancelled) return;
      setIsRefreshingAnalytics(false);
      if (res.ok && Array.isArray(res.rows)) {
        const next: Partial<Record<SocialPlatformId, SocialAccountAnalytics>> = {};
        for (const r of res.rows) {
          next[r.platform] = r.analytics;
        }
        setFilteredAnalyticsByPlatform(next);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [socialTab, analyticsRange, analyticsWindow.startDate, analyticsWindow.endDate, connectedPlatformsKey]);

  // Handlers: VAT
  const handleSaveVat = (e: React.FormEvent) => {
    e.preventDefault();
    StorageService.saveVatSettings(vatSettings);
    setVatSettings(StorageService.getVatSettings());
    showBanner('success', 'Uganda VAT settings saved and synced with your business profile.');
  };

  const handleBulkApplyVat = () => {
    const count = IntegrationsService.bulkApplyVatRateToProducts(vatSettings.defaultVatRate);
    setConfirmBulkVat(false);
    showBanner('success', `Applied ${vatSettings.defaultVatRate}% VAT rate across ${count} stock product(s).`);
  };

  const cancelPendingOAuth = () => {
    if (oauthAbortRef.current) {
      oauthAbortRef.current.abort();
      oauthAbortRef.current = null;
    }
    setConnectingPlatform(null);
  };

  const closeSocialConnectModal = () => {
    cancelPendingOAuth();
    setConnectModalPlatform(null);
  };

  // Handlers: Social Media
  const openSocialConnectModal = (meta: SocialPlatformMeta) => {
    if (connectingPlatform && connectingPlatform !== meta.id) {
      cancelPendingOAuth();
    }
    const existing = connectionByPlatform.get(meta.id);
    setTokenForm({
      accessToken: '',
      appPassword: '',
      accountId: existing?.externalAccountId || '',
      handle: existing?.handle || '',
      displayName: existing?.accountName || '',
      chatId: existing?.pageOrChannelId || '',
      phoneNumberId: meta.id === 'whatsapp' ? existing?.pageOrChannelId || existing?.externalAccountId || '' : existing?.pageOrChannelId || '',
      defaultRecipient: existing?.defaultRecipient || '',
      instanceUrl:
        existing?.instanceUrl ||
        (meta.id === 'mastodon' ? 'https://mastodon.social' : ''),
      boardId: meta.id === 'pinterest' ? existing?.pageOrChannelId || '' : '',
      blogName: meta.id === 'tumblr' ? existing?.pageOrChannelId || existing?.externalAccountId || '' : '',
    });
    if (meta.id === 'bluesky') {
      const prefillHandle = existing?.handle ? existing.handle.replace(/^@/, '') : '';
      setBlueskyIdentifier(prefillHandle);
    }
    setConnectModalError('');
    setConnectModalPlatform(meta);
  };

  const handleStartOAuth = async (meta: SocialPlatformMeta) => {
    let idArg: string | undefined;
    if (meta.id === 'bluesky') {
      idArg = blueskyIdentifier.trim();
      if (!idArg) {
        const msg = 'Enter your Bluesky / AT Protocol handle (e.g. alice.bsky.social), DID, or PDS URL.';
        setConnectModalError(msg);
        showBanner('error', msg);
        return;
      }
    } else if (meta.id === 'mastodon') {
      idArg = tokenForm.instanceUrl.trim() || 'https://mastodon.social';
    }
    setConnectModalError('');
    cancelPendingOAuth();
    const controller = new AbortController();
    oauthAbortRef.current = controller;
    saveOAuthReturnContext({
      section: activeSection,
      socialTab,
      provider: meta.id,
    });
    setConnectingPlatform(meta.id);
    const res = await IntegrationsService.startSocialOAuthPopup(meta.id, idArg, controller.signal);
    if (oauthAbortRef.current === controller) {
      oauthAbortRef.current = null;
      setConnectingPlatform(null);
    }
    if (res.ok) {
      setConnectModalError('');
      setConnectModalPlatform(null);
      reloadLocalIntegrations();
      showBanner('success', `${meta.name} connected to Briivu.`);
      if (meta.id === 'bluesky') {
        void handleLoadBlueskyPosts();
      }
    } else if (!res.cancelled) {
      const msg = res.error || `Could not complete ${meta.name} OAuth.`;
      setConnectModalError(msg);
      showBanner('error', msg);
    }
  };

  const handleSaveTokenConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectModalPlatform) return;
    const targetPlatform = connectModalPlatform.id;
    setConnectingPlatform(targetPlatform);
    const res = await IntegrationsService.connectSocialAccount({
      platform: targetPlatform,
      accessToken: targetPlatform === 'bluesky' ? '' : tokenForm.accessToken,
      appPassword: targetPlatform === 'bluesky' ? tokenForm.appPassword : undefined,
      accountId: tokenForm.accountId || undefined,
      handle: tokenForm.handle || undefined,
      displayName: tokenForm.displayName || undefined,
      chatId: tokenForm.chatId || undefined,
      phoneNumberId: tokenForm.phoneNumberId || undefined,
      defaultRecipient: tokenForm.defaultRecipient || undefined,
      instanceUrl: tokenForm.instanceUrl || undefined,
      boardId: tokenForm.boardId || undefined,
      blogName: tokenForm.blogName || undefined,
    });
    setConnectingPlatform((curr) => (curr === targetPlatform ? null : curr));
    if (res.ok) {
      const name = connectModalPlatform.name;
      setConnectModalPlatform(null);
      reloadLocalIntegrations();
      showBanner('success', `${name} verified and connected securely.`);
    } else {
      showBanner('error', res.error || 'Could not verify credentials.');
    }
  };

  const handleDisconnectSocial = async (platform: SocialPlatformId) => {
    await IntegrationsService.disconnectSocialAccount(platform);
    setSelectedPlatforms((prev) => prev.filter((p) => p !== platform));
    reloadLocalIntegrations();
    showBanner('info', `Disconnected ${platform}.`);
  };

  const handleToggleComposerPlatform = (platform: SocialPlatformId) => {
    setSelectedPlatforms((prev) =>
      prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]
    );
  };

  const handleAttachProduct = (productId: string) => {
    setSelectedProductId(productId);
    const prod = inventoryProducts.find((p) => p.id === productId);
    if (!prod) return;
    const currency = business.currency || 'UGX';
    const ownerEmail = (business.email || '').trim();
    const shopUrl = ownerEmail || business.subdomain
      ? QRHostingService.getStockQrUrl(business.name, ownerEmail)
      : 'https://briivu.com';
    const snippet = `${prod.name} — Now available at ${business.name || 'our store'} for ${currency} ${Number(
      prod.sellingPrice || 0
    ).toLocaleString()}! Order directly: ${shopUrl}`;
    setPostContent(snippet);
    if (prod.image && /^https:\/\//i.test(prod.image)) {
      setPostMediaUrl(prod.image);
    }
    if (gbpCtaType !== 'NONE' && gbpCtaType !== 'CALL' && !gbpCtaUrl.trim()) {
      setGbpCtaUrl(shopUrl);
    }
  };

  const handleSelectPostMediaFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const mime = String(file.type || '').toLowerCase();
    const isAllowed =
      (mime.startsWith('image/') && !mime.includes('svg')) || mime.startsWith('video/');
    if (!isAllowed) {
      showBanner('error', 'Choose a photo (JPG, PNG, WebP, GIF) or video (MP4, MOV, WebM) file.');
      if (mediaFileInputRef.current) mediaFileInputRef.current.value = '';
      return;
    }
    if (file.size > 40 * 1024 * 1024) {
      showBanner('error', 'Please choose a file smaller than 40 MB.');
      if (mediaFileInputRef.current) mediaFileInputRef.current.value = '';
      return;
    }
    if (mediaPreviewUrlRef.current) {
      URL.revokeObjectURL(mediaPreviewUrlRef.current);
      mediaPreviewUrlRef.current = '';
    }
    const previewUrl = URL.createObjectURL(file);
    mediaPreviewUrlRef.current = previewUrl;
    setPostMediaFile(file);
    setPostMediaPreviewUrl(previewUrl);
    setPostMediaMimeType(mime);
    setPostMediaName(file.name);
    setPostMediaSizeBytes(file.size);
    setPostVideoDurationSec(null);
    if (mime.startsWith('video/')) {
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.src = previewUrl;
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          setPostVideoDurationSec(probe.duration);
        }
      };
    }
  };

  const handleClearPostMediaFile = () => {
    if (mediaPreviewUrlRef.current) {
      URL.revokeObjectURL(mediaPreviewUrlRef.current);
      mediaPreviewUrlRef.current = '';
    }
    setPostMediaFile(null);
    setPostMediaPreviewUrl('');
    setPostMediaMimeType('');
    setPostMediaName('');
    setPostMediaSizeBytes(0);
    setPostMediaAlt('');
    setPostVideoDurationSec(null);
    if (mediaFileInputRef.current) {
      mediaFileInputRef.current.value = '';
    }
  };

  const executePublishSocialPost = async (alsoSendGmail: boolean) => {
    const prod = inventoryProducts.find((p) => p.id === selectedProductId);
    setIsPublishingPost(true);
    try {
      let resolvedMediaUrl = postMediaUrl.trim() || undefined;
      let resolvedMimeType = postMediaMimeType || undefined;

      if (postMediaFile) {
        const isVideoFile = String(postMediaFile.type || '').toLowerCase().startsWith('video/');
        setPublishProgressText(isVideoFile ? 'Uploading video...' : 'Preparing & uploading photo...');
        const fileToUpload = isVideoFile ? postMediaFile : await prepareImageForSocialUpload(postMediaFile);
        const uploadRes = await IntegrationsService.uploadSocialMedia(fileToUpload);
        if (!uploadRes.ok || !uploadRes.mediaUrl) {
          showBanner('error', uploadRes.error || 'Could not upload selected photo or video.');
          return;
        }
        resolvedMediaUrl = uploadRes.mediaUrl;
        resolvedMimeType = uploadRes.mimeType || fileToUpload.type;
      }

      let socialOk = true;
      let socialErr = '';

      if (selectedPlatforms.length > 0) {
        setPublishProgressText(
          postMode === 'schedule'
            ? 'Scheduling post...'
            : postMode === 'draft'
            ? 'Saving draft...'
            : 'Publishing to selected channels...'
        );

        const res = await IntegrationsService.publishOrScheduleSocialPost({
          platforms: selectedPlatforms,
          content: postContent,
          mediaUrl: resolvedMediaUrl,
          mediaMimeType: resolvedMimeType,
          mediaAlt: postMediaAlt.trim() ? postMediaAlt.trim() : undefined,
          whatsappRecipient:
            selectedPlatforms.includes('whatsapp')
              ? (whatsappRecipient ?? connectionByPlatform.get('whatsapp')?.defaultRecipient ?? '').trim() || undefined
              : undefined,
          linkedProductId: prod?.id,
          linkedProductName: prod?.name,
          tiktokOptions:
            selectedPlatforms.includes('tiktok') && ttPrivacy
              ? {
                  title: ttTitle.trim() || postContent.trim(),
                  privacyLevel: ttPrivacy,
                  allowComment: ttAllowComment,
                  allowDuet: isSelectedMediaPhoto && !isSelectedMediaVideo ? false : ttAllowDuet,
                  allowStitch: isSelectedMediaPhoto && !isSelectedMediaVideo ? false : ttAllowStitch,
                  commercialDisclosure: ttCommercialOn,
                  brandOrganicToggle: ttCommercialOn && ttBrandOrganic,
                  brandContentToggle: ttCommercialOn && ttBrandContent,
                  consentConfirmed: ttConsentChecked,
                  videoDurationSec: postVideoDurationSec ?? undefined,
                }
              : undefined,
          mode: postMode,
          scheduledFor:
            postMode === 'schedule' && scheduledDateTime
              ? new Date(scheduledDateTime).toISOString()
              : undefined,
        });
        socialOk = res.ok;
        socialErr = res.error || '';
        const ttPublishId = res.post?.deliveryResults?.tiktok?.externalPostId;
        if (postMode === 'publish' && selectedPlatforms.includes('tiktok') && res.post?.deliveryResults?.tiktok?.ok && ttPublishId) {
          startTikTokStatusPolling(ttPublishId);
        }
        reloadLocalIntegrations();
      }

      let gbpOk = true;
      let gbpErr = '';
      let gbpSummary = '';
      if (sendPostToGbp && postMode === 'publish') {
        setPublishProgressText('Publishing to Google Business Profile...');
        let targetGbpLoc = selectedGbpLocation;
        if (!targetGbpLoc) {
          const loaded = await loadGbpComposerLocations();
          targetGbpLoc = loaded[0] || null;
        }
        if (!targetGbpLoc) {
          gbpOk = false;
          gbpErr =
            'No Google Business Profile location found. Open Google Services → Google Business Profile to link or create a location first.';
          gbpSummary = ` Google Business Profile failed: ${gbpErr}`;
        } else {
          let gbpImageDataUrl: string | undefined;
          let gbpMediaUrl: string | undefined;
          if (!isSelectedMediaVideo) {
            const imgSrc = postMediaPreviewUrl || resolvedMediaUrl || '';
            if (imgSrc) {
              const converted = await convertSocialImageToGbpDataUrl(imgSrc);
              if (converted) {
                gbpImageDataUrl = converted;
              } else if (resolvedMediaUrl && !/\.webp(?:[?#]|$)/i.test(resolvedMediaUrl)) {
                gbpMediaUrl = resolvedMediaUrl;
              }
            }
          }
          const gbpRes = await IntegrationsService.runGoogleAction(
            'google-business-profile',
            'create_post',
            {
              accountName: targetGbpLoc.accountName,
              locationName: targetGbpLoc.name,
              topicType: 'STANDARD',
              summary: postContent.trim().slice(0, 1500),
              ...(gbpImageDataUrl
                ? { imageDataUrl: gbpImageDataUrl }
                : gbpMediaUrl
                ? { mediaUrl: gbpMediaUrl }
                : {}),
              ...(gbpCtaType !== 'NONE'
                ? {
                    ctaType: gbpCtaType,
                    ...(gbpCtaType !== 'CALL' && gbpCtaUrl.trim()
                      ? { ctaUrl: gbpCtaUrl.trim() }
                      : {}),
                  }
                : {}),
            }
          );
          if (gbpRes.ok) {
            gbpOk = true;
            gbpSummary = ` Published to Google Business Profile (${targetGbpLoc.title}).`;
          } else {
            gbpOk = false;
            gbpErr = gbpRes.error || 'Could not publish to Google Business Profile.';
            gbpSummary = ` Google Business Profile failed: ${gbpErr}`;
          }
        }
      }

      let gmailOk = true;
      let gmailErr = '';
      let gmailSummary = '';
      if (alsoSendGmail && postMode === 'publish' && resolvedPostEmailRecipients.length > 0) {
        setPublishProgressText(`Sending post via Gmail (0/${resolvedPostEmailRecipients.length})...`);
        const built = buildSocialPostEmailContent({
          business,
          subject: gmailPostSubject || undefined,
          caption: postContent,
          mediaUrl: resolvedMediaUrl,
          mediaMimeType: resolvedMimeType,
          productName: prod?.name,
          senderEmail: gmailConn?.accountEmail || undefined,
        });
        const gRes = await GmailMarketingService.sendBulkWithProgress({
          type: 'post',
          recipients: resolvedPostEmailRecipients,
          subject: built.subject,
          body: built.text,
          htmlBody: built.html,
          replyTo: gmailConn?.accountEmail || undefined,
          onProgress: (sent, total) =>
            setPublishProgressText(`Sending post via Gmail (${sent}/${total})...`),
        });
        gmailOk = gRes.ok;
        gmailErr = gRes.error || 'Could not email post via Gmail.';
        gmailSummary = gRes.ok
          ? ` Sent email to ${gRes.sentCount}/${resolvedPostEmailRecipients.length} recipient${resolvedPostEmailRecipients.length === 1 ? '' : 's'}.`
          : ` Gmail failed: ${gRes.error || 'unknown error'}.`;
      }

      const noSocialOnlyGbpOrGmail = selectedPlatforms.length === 0;
      const onlyNonSocialFailed =
        noSocialOnlyGbpOrGmail &&
        !(sendPostToGbp && postMode === 'publish' && gbpOk) &&
        !(alsoSendGmail && postMode === 'publish' && gmailOk);

      if (onlyNonSocialFailed) {
        showBanner(
          'error',
          (sendPostToGbp && !gbpOk ? gbpErr : gmailErr || 'Could not publish post.') +
            (sendPostToGbp && alsoSendGmail && !gbpOk && !gmailOk ? gmailSummary : '')
        );
        return;
      }

      if (socialOk) {
        setPostContent('');
        setPostMediaUrl('');
        setShowMediaUrlInput(false);
        handleClearPostMediaFile();
        setSelectedProductId('');
        setGmailPostSubject('');
        setGbpCtaType('NONE');
        setGbpCtaUrl('');
        setTtTitle('');
        setTtPrivacy('');
        setTtAllowComment(false);
        setTtAllowDuet(false);
        setTtAllowStitch(false);
        setTtCommercialOn(false);
        setTtBrandOrganic(false);
        setTtBrandContent(false);
        setTtConsentChecked(false);
        const ttProcessingNote =
          postMode === 'publish' && selectedPlatforms.includes('tiktok')
            ? ' It may take a few minutes for your TikTok post to process and appear on your profile.'
            : '';
        const includesWaPublish = postMode === 'publish' && selectedPlatforms.includes('whatsapp');
        const waOnlyPublish = includesWaPublish && selectedPlatforms.length === 1;
        const waNote = waOnlyPublish
          ? 'Accepted by WhatsApp — waiting for delivery confirmation in Queue.'
          : includesWaPublish
          ? 'Post published to selected channels. WhatsApp is accepted and waiting for delivery confirmation in Queue.'
          : 'Post published to selected channels.';
        const nonSocialHeadline =
          sendPostToGbp && postMode === 'publish' && gbpOk && !(alsoSendGmail && gmailOk)
            ? gbpSummary.trim()
            : alsoSendGmail && gmailOk && !(sendPostToGbp && gbpOk)
            ? `Post sent via Gmail!${gbpSummary}`
            : `Post published!${gbpSummary}`;
        showBanner(
          'success',
          (selectedPlatforms.length > 0
            ? (postMode === 'schedule'
                ? 'Post scheduled! Briivu will auto-publish at the selected time.'
                : postMode === 'draft'
                ? 'Post saved to drafts.'
                : waNote + ttProcessingNote + gbpSummary)
            : nonSocialHeadline) + gmailSummary
        );
        if (includesWaPublish) {
          startWhatsAppStatusPolling();
        }
        if (selectedPlatforms.length > 0 && !(postMode === 'publish' && selectedPlatforms.includes('tiktok'))) {
          setSocialTab('queue');
        }
        if (postMode === 'publish' && selectedPlatforms.includes('bluesky')) {
          void handleLoadBlueskyPosts();
        }
      } else {
        showBanner('error', (socialErr || 'Could not publish or schedule post.') + gbpSummary + gmailSummary);
      }
    } catch (err: any) {
      showBanner('error', String(err?.message || 'Unexpected error while publishing post.'));
    } finally {
      setIsPublishingPost(false);
      setPublishProgressText('');
    }
  };

  const handleSubmitSocialPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPlatforms.length === 0 && !sendPostToGmail && !sendPostToGbp) {
      showBanner('error', 'Select at least one social media channel, Google Business Profile, or Gmail to post to.');
      return;
    }
    if (sendPostToGbp && postMode !== 'publish' && selectedPlatforms.length === 0 && !sendPostToGmail) {
      showBanner(
        'info',
        'Google Business Profile posts publish immediately. Switch to "Publish Now" to post to Google Business Profile.'
      );
      return;
    }
    if (sendPostToGbp && postMode === 'publish') {
      if (!gbpConn) {
        showBanner('error', 'Connect Google Business Profile under Google Services before posting.');
        return;
      }
      if (gbpCtaType !== 'NONE' && gbpCtaType !== 'CALL' && !gbpCtaUrl.trim()) {
        showBanner('error', 'Enter a button URL for your Google Business Profile action button (or set Button to None).');
        return;
      }
    }
    if (isTikTokSelected && postMode === 'publish' && ttCannotSubmitReason) {
      showBanner('error', ttCannotSubmitReason);
      return;
    }
    if (sendPostToGmail && postMode === 'publish') {
      if (!gmailConn) {
        showBanner('error', 'Connect Gmail under Google Services before emailing posts.');
        return;
      }
      if (resolvedPostEmailRecipients.length === 0) {
        showBanner('error', 'Add or select at least one email recipient for Gmail.');
        return;
      }
      const targetNames = [
        ...selectedPlatforms,
        ...(sendPostToGbp ? ['Google Business Profile'] : []),
      ];
      setPendingConfirm({
        title: `Email post to ${resolvedPostEmailRecipients.length} recipient${resolvedPostEmailRecipients.length === 1 ? '' : 's'}?`,
        message:
          targetNames.length > 0
            ? `This will publish to ${targetNames.join(', ')} AND send this post to ${resolvedPostEmailRecipients.length} email address(es) via Gmail (${gmailConn.accountEmail || 'Gmail'}).`
            : `This will send this post to ${resolvedPostEmailRecipients.length} email address(es) via Gmail (${gmailConn.accountEmail || 'Gmail'}).`,
        confirmLabel: 'Confirm & Publish',
        onConfirm: () => executePublishSocialPost(true),
      });
      return;
    }
    await executePublishSocialPost(false);
  };

  const handlePublishQueuedNow = async (post: SocialScheduledPost) => {
    setIsPublishingPost(true);
    try {
      const res = await IntegrationsService.publishOrScheduleSocialPost({
        id: post.id,
        platforms: post.platforms,
        content: post.content,
        mediaUrl: post.mediaUrl,
        whatsappRecipient:
          post.platforms.includes('whatsapp')
            ? (whatsappRecipient ?? connectionByPlatform.get('whatsapp')?.defaultRecipient ?? '').trim() || undefined
            : undefined,
        linkedProductId: post.linkedProductId,
        linkedProductName: post.linkedProductName,
        mode: 'publish',
      });
      reloadLocalIntegrations();
      if (res.ok && post.platforms.includes('whatsapp')) {
        startWhatsAppStatusPolling();
      }
      showBanner(
        res.ok ? 'success' : 'error',
        res.ok
          ? post.platforms.length === 1 && post.platforms[0] === 'whatsapp'
            ? 'Accepted by WhatsApp — waiting for delivery confirmation.'
            : 'Queued post published!'
          : res.error || 'Failed to publish.'
      );
    } catch (err: any) {
      showBanner('error', String(err?.message || 'Failed to publish post.'));
    } finally {
      setIsPublishingPost(false);
    }
  };

  const handleLoadBlueskyPosts = async () => {
    setIsLoadingBlueskyPosts(true);
    setBlueskyPostsError('');
    const res = await IntegrationsService.fetchBlueskyPosts(20);
    setIsLoadingBlueskyPosts(false);
    if (res.ok) {
      setBlueskyPosts(res.posts);
      reloadLocalIntegrations();
    } else {
      setBlueskyPostsError(res.error || 'Could not load Bluesky posts.');
    }
  };

  const handleRefreshAnalytics = async () => {
    setIsRefreshingAnalytics(true);
    const res = await IntegrationsService.refreshSocialAnalytics({
      range: analyticsRange,
      startDate: analyticsWindow.startDate,
      endDate: analyticsWindow.endDate,
    });
    setIsRefreshingAnalytics(false);
    if (res.ok && Array.isArray(res.rows)) {
      const next: Partial<Record<SocialPlatformId, SocialAccountAnalytics>> = {};
      for (const r of res.rows) {
        next[r.platform] = r.analytics;
      }
      setFilteredAnalyticsByPlatform(next);
    }
    reloadLocalIntegrations();
    if (connectionByPlatform.has('bluesky')) {
      void handleLoadBlueskyPosts();
    }
    showBanner(
      res.ok ? 'success' : 'error',
      res.ok
        ? `Live analytics updated for ${analyticsWindow.label}.`
        : res.error || 'Could not refresh analytics.'
    );
  };

  const currency = business.currency || 'UGX';
  const defaultPageLabel =
    activeSection === 'tax'
      ? 'Integrations — Tax (VAT & URA EFRIS)'
      : activeSection === 'google'
      ? 'Integrations — Google'
      : activeSection === 'social'
      ? 'Integrations — Social Media'
      : 'Integrations Hub';

  return (
    <div className="space-y-5 pb-20">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={activeSection === 'hub' ? onBack : () => setActiveSection('hub')}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            title={activeSection === 'hub' ? 'Back to Home' : 'Back to Integrations Hub'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Integrations
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Uganda Tax (VAT &amp; URA EFRIS), Google APIs, and Social Media Publishing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <SetDefaultPageButton
            config={{
              screen: 'integrations',
              label: defaultPageLabel,
              integrationsTab: activeSection,
            }}
            compact
          />
        </div>
      </div>

      {/* Full-Screen Notification Popup */}
      <ActionResultOverlay notice={banner} onClose={() => setBanner(null)} />

      {/* =================================================================== */}
      {/* HUB VIEW: 3 PRIMARY BUTTONS (Tax, Google, Social Media)             */}
      {/* =================================================================== */}
      {activeSection === 'hub' && (
        <div className="space-y-4 max-w-2xl mx-auto">
          <div className="space-y-3">
            {/* TAX CARD */}
            <button
              type="button"
              id="btn-integration-tax"
              onClick={() => {
                setActiveSection('tax');
                setTaxTab('efris');
              }}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                    <Landmark className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-md ${
                      efrisConfig.connected
                        ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {efrisConfig.connected ? `URA TIN ${efrisConfig.tin}` : 'Setup Tax'}
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                    Tax
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Connect URA EFRIS to auto-sync Briivu products to URA, and manage Uganda VAT ledger returns.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveSection('tax');
                    setTaxTab('vat');
                  }}
                  className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                >
                  VAT
                </span>
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveSection('tax');
                    setTaxTab('efris');
                  }}
                  className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                >
                  EFRIS
                </span>
              </div>
            </button>

            {/* GOOGLE CARD */}
            <button
              type="button"
              id="btn-integration-google"
              onClick={() => setActiveSection('google')}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#4285F4] dark:hover:border-[#4285F4] rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-white dark:bg-white border border-slate-200 dark:border-slate-700 shadow-xs flex items-center justify-center">
                    <svg viewBox="0 0 48 48" className="w-6 h-6" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </div>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[#1a73e8] dark:text-blue-300">
                    Drive + APIs
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-[#1a73e8] dark:group-hover:text-blue-400">
                    Google
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Google Drive, YouTube, Ads, AdSense, Analytics (GA4), Maps, Hotels, Business Profile, Merchant, Sheets, Gmail &amp; Classroom.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold text-[#1a73e8] dark:text-blue-400">
                <span>Open Google Hub</span>
              </div>
            </button>

            {/* SOCIAL MEDIA CARD */}
            <button
              type="button"
              id="btn-integration-social"
              onClick={() => {
                setActiveSection('social');
                setSocialTab('accounts');
              }}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-500 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-sky-600 text-white flex items-center justify-center">
                    <Share2 className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 tabular-nums">
                    {analyticsTotals.connectedCount}/{SOCIAL_PLATFORMS.length} Linked
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400">
                    Social Media
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Connect accounts, publish posts, schedule campaigns, and inspect analytics across all {SOCIAL_PLATFORMS.length} networks.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                {SOCIAL_PLATFORMS.map((p) => (
                  <span
                    key={p.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                      connectionByPlatform.has(p.id)
                        ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <SocialPlatformIcon platform={p.id} size="xs" />
                    <span>{p.name}</span>
                  </span>
                ))}
              </div>
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAX SECTION: VAT & EFRIS                                            */}
      {/* =================================================================== */}
      {activeSection === 'tax' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
            <button
              type="button"
              id="btn-tax-vat"
              onClick={() => setTaxTab('vat')}
              className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                taxTab === 'vat'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ReceiptIcon className="w-4 h-4" />
              <span>VAT</span>
            </button>
            <button
              type="button"
              id="btn-tax-efris"
              onClick={() => setTaxTab('efris')}
              className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                taxTab === 'efris'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>EFRIS (URA Uganda)</span>
            </button>
          </div>

          {taxTab === 'vat' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <form
                onSubmit={handleSaveVat}
                className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Uganda VAT Profile &amp; Calculation Rules
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Configure URA VAT rate (18% standard, 0% zero-rated, or exempt) for receipts &amp; invoices.
                  </p>
                </div>

                <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      VAT Registered Business
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Enable output/input VAT return tracking for URA monthly returns
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={vatSettings.vatRegistered}
                    onChange={(e) =>
                      setVatSettings((prev) => ({ ...prev, vatRegistered: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      URA TIN (10 digits)
                    </label>
                    <input
                      type="text"
                      value={vatSettings.tin || ''}
                      onChange={(e) =>
                        setVatSettings((prev) => ({
                          ...prev,
                          tin: e.target.value.replace(/\D/g, '').slice(0, 10),
                        }))
                      }
                      placeholder="1000123456"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      VAT Registration Number
                    </label>
                    <input
                      type="text"
                      value={vatSettings.vatNumber || ''}
                      onChange={(e) =>
                        setVatSettings((prev) => ({ ...prev, vatNumber: e.target.value }))
                      }
                      placeholder="Optional VAT certificate ref"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Default VAT Rate (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={vatSettings.defaultVatRate}
                      onChange={(e) =>
                        setVatSettings((prev) => ({
                          ...prev,
                          defaultVatRate: Number(e.target.value || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Pricing Mode
                    </label>
                    <select
                      value={vatSettings.pricingMode}
                      onChange={(e) =>
                        setVatSettings((prev) => ({
                          ...prev,
                          pricingMode: e.target.value === 'exclusive' ? 'exclusive' : 'inclusive',
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="inclusive">VAT Inclusive</option>
                      <option value="exclusive">VAT Exclusive (+18%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tax Category
                    </label>
                    <select
                      value={vatSettings.defaultTaxCategory}
                      onChange={(e) =>
                        setVatSettings((prev) => ({
                          ...prev,
                          defaultTaxCategory: e.target.value as EfrisTaxCategory,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="STANDARD">Standard (18%)</option>
                      <option value="ZERO_RATED">Zero Rated (0%)</option>
                      <option value="EXEMPT">VAT Exempt</option>
                      <option value="DEEMED">Deemed VAT</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Auto-assign this VAT rate to newly created stock products
                  </span>
                  <input
                    type="checkbox"
                    checked={vatSettings.autoApplyToNewProducts}
                    onChange={(e) =>
                      setVatSettings((prev) => ({
                        ...prev,
                        autoApplyToNewProducts: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors"
                  >
                    Save VAT Settings
                  </button>
                  {!confirmBulkVat ? (
                    <button
                      type="button"
                      onClick={() => setConfirmBulkVat(true)}
                      className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Apply {vatSettings.defaultVatRate}% to All Products
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-1.5 rounded-lg">
                      <span className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                        Update all stock tax rates?
                      </span>
                      <button
                        type="button"
                        onClick={handleBulkApplyVat}
                        className="text-xs font-bold text-emerald-700 dark:text-emerald-300 underline"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBulkVat(false)}
                        className="text-xs font-semibold text-slate-500"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </form>

              <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      VAT Return Ledger ({vatLedger.periodLabel})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Computed from your Briivu receipts, invoices, POS sales &amp; restocks
                    </p>
                  </div>
                  <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setVatPeriod('month')}
                      className={`px-3 py-1.5 ${
                        vatPeriod === 'month'
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Month
                    </button>
                    <button
                      type="button"
                      onClick={() => setVatPeriod('quarter')}
                      className={`px-3 py-1.5 ${
                        vatPeriod === 'quarter'
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Quarter
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                      Output VAT (Sales)
                    </div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                      {currency} {vatLedger.outputVatAmount.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                      Input VAT (Purchases)
                    </div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                      {currency} {vatLedger.inputVatAmount.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      Net VAT {vatLedger.netVatPayable >= 0 ? 'Payable to URA' : 'Credit Carried Forward'}
                    </div>
                    <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 tabular-nums mt-0.5">
                      {vatLedger.receiptCount} receipts · {vatLedger.salesCount} direct sales ·{' '}
                      {vatLedger.purchaseCount} stock purchases
                    </div>
                  </div>
                  <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {currency} {Math.abs(vatLedger.netVatPayable).toLocaleString()}
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-xs">
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      <tr>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">Taxable Sales (Ex-VAT)</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                          {currency} {vatLedger.taxableSalesAmount.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">Zero-Rated Supplies</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                          {currency} {vatLedger.zeroRatedSalesAmount.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">Exempt Supplies</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                          {currency} {vatLedger.exemptSalesAmount.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">Taxable Stock Purchases</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                          {currency} {vatLedger.taxablePurchasesAmount.toLocaleString()}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {taxTab === 'efris' && (
            <EfrisWorkspace
              business={business}
              currency={currency}
              onOpenInventoryStock={onOpenInventoryStock}
              onBanner={showBanner}
            />
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* GOOGLE SECTION                                                      */}
      {/* =================================================================== */}
      {activeSection === 'google' && (
        <GoogleIntegrationsSection
          business={business}
          googleConnections={googleConnections}
          configuredProviders={configuredProviders}
          onOpenGoogleDriveSync={onOpenGoogleDriveSync}
          onRefreshStatus={refreshIntegrationsFromServer}
          onBanner={showBanner}
        />
      )}

      {/* =================================================================== */}
      {/* SOCIAL MEDIA SECTION: PLATFORMS, COMPOSER, QUEUE & ANALYTICS         */}
      {/* =================================================================== */}
      {activeSection === 'social' && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5">
            {(
              [
                { id: 'accounts', label: `Accounts (${SOCIAL_PLATFORMS.length})`, icon: Plug },
                { id: 'composer', label: 'Publish & Schedule', icon: Send },
                { id: 'queue', label: `Post Queue (${socialPosts.length})`, icon: CalendarClock },
                { id: 'analytics', label: 'Analytics', icon: BarChart3 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = socialTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSocialTab(t.id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {socialTab === 'accounts' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {SOCIAL_PLATFORMS.map((meta) => {
                const conn = connectionByPlatform.get(meta.id);
                return (
                  <div
                    key={meta.id}
                    id={`social-card-${meta.id}`}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <SocialPlatformIcon platform={meta.id} size="lg" />
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              {meta.name}
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {conn ? conn.handle || conn.accountName || 'Connected' : 'Not connected'}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                            conn
                              ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {conn ? 'Connected' : 'Offline'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400">{meta.subtitle}</p>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        {conn ? (
                          <button
                            type="button"
                            onClick={() => setManageConnectedPlatform(meta)}
                            className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Connected</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openSocialConnectModal(meta)}
                            className="flex-1 py-2 px-3 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            Connect {meta.name}
                          </button>
                        )}
                        {conn && meta.id === 'bluesky' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSocialTab('analytics');
                              void handleLoadBlueskyPosts();
                            }}
                            className="px-2.5 py-2 rounded-lg border border-sky-200 dark:border-sky-800 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-bold cursor-pointer"
                            title="View Bluesky Posts & Engagement"
                          >
                            Posts
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setGuidelinesModalPlatform(meta)}
                        className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>View Guidelines</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {socialTab === 'composer' && (
            <form
              onSubmit={handleSubmitSocialPost}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Create, Publish &amp; Schedule Post
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Publish immediately or schedule posts across your connected channels. Attach any Briivu product to auto-fill price &amp; store link.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Select Target Channels
                </label>
                <div className="flex flex-wrap gap-2">
                  {SOCIAL_PLATFORMS.map((meta) => {
                    const isSelected = selectedPlatforms.includes(meta.id);
                    const isConnected = connectionByPlatform.has(meta.id);
                    return (
                      <button
                        key={meta.id}
                        type="button"
                        onClick={() => handleToggleComposerPlatform(meta.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                          isSelected
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {isSelected ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <SocialPlatformIcon platform={meta.id} size="xs" />
                        )}
                        <span>{meta.name}</span>
                        {!isConnected && <span className="text-[10px] opacity-75">(not linked)</span>}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      if (!gmailConn) {
                        setActiveSection('google');
                        showBanner('info', 'Connect Gmail under Google Services to email posts.');
                        return;
                      }
                      setSendPostToGmail((prev) => !prev);
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      sendPostToGmail
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {sendPostToGmail ? <Check className="w-3.5 h-3.5" /> : <Mail className="w-3.5 h-3.5 text-rose-600" />}
                    <span>Gmail (Email)</span>
                    {!gmailConn && <span className="text-[10px] opacity-75">(not linked)</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!gbpConn) {
                        setActiveSection('google');
                        showBanner(
                          'info',
                          'Connect Google Business Profile under Google Services to publish posts.'
                        );
                        return;
                      }
                      setSendPostToGbp((prev) => {
                        const next = !prev;
                        if (next && gbpLocations.length === 0) {
                          void loadGbpComposerLocations();
                        }
                        return next;
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      sendPostToGbp
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {sendPostToGbp ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Store className="w-3.5 h-3.5 text-emerald-600" />
                    )}
                    <span>Google Business Profile</span>
                    {!gbpConn && <span className="text-[10px] opacity-75">(not linked)</span>}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Promote a Briivu Stock Product (Optional)
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => handleAttachProduct(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="">-- Write a custom post --</option>
                  {inventoryProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({currency} {Number(p.sellingPrice || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Upload className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>Photo or Video from Device (Optional, up to 40 MB)</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {!postMediaFile && (
                      <button
                        type="button"
                        onClick={() => setShowMediaUrlInput((prev) => !prev)}
                        className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>{showMediaUrlInput || postMediaUrl ? 'Hide media link' : 'Or paste media link'}</span>
                      </button>
                    )}
                    {postMediaName && (
                      <button
                        type="button"
                        onClick={handleClearPostMediaFile}
                        className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1 hover:underline"
                      >
                        <X className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="cursor-pointer flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-sky-400 dark:border-sky-600 bg-white dark:bg-slate-900 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-slate-800 transition-colors">
                    {postMediaMimeType.startsWith('video/') ? (
                      <Video className="w-4 h-4 shrink-0" />
                    ) : (
                      <ImageIcon className="w-4 h-4 shrink-0" />
                    )}
                    <span className="truncate">
                      {postMediaName
                        ? `${postMediaName} (${formatBytesShort(postMediaSizeBytes)})`
                        : 'Choose Photo or Video from Device'}
                    </span>
                    <input
                      ref={mediaFileInputRef}
                      type="file"
                      accept="image/*,video/*"
                      onChange={handleSelectPostMediaFile}
                      className="hidden"
                    />
                  </label>

                  <input
                    type="text"
                    value={postMediaAlt}
                    onChange={(e) => setPostMediaAlt(e.target.value)}
                    placeholder="Media description / alt text (optional)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                {postMediaPreviewUrl && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 flex items-center gap-3">
                    {postMediaMimeType.startsWith('video/') ? (
                      <video
                        src={postMediaPreviewUrl}
                        controls
                        playsInline
                        muted
                        className="h-24 w-36 rounded object-contain bg-black shrink-0"
                      />
                    ) : (
                      <img
                        src={postMediaPreviewUrl}
                        alt={postMediaAlt || postMediaName || 'Selected media'}
                        className="h-20 w-20 rounded object-contain shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {postMediaName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {postMediaMimeType.startsWith('video/') ? 'Video' : 'Photo'} •{' '}
                        {formatBytesShort(postMediaSizeBytes)} — ready to publish across selected channels
                      </div>
                    </div>
                  </div>
                )}

                {!postMediaPreviewUrl && /^https:\/\/[^\s]+$/i.test(postMediaUrl.trim()) && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 flex items-center gap-3">
                    {isSelectedMediaVideo ? (
                      <video
                        src={postMediaUrl.trim()}
                        controls
                        playsInline
                        muted
                        onLoadedMetadata={(e) => {
                          const dur = e.currentTarget.duration;
                          if (Number.isFinite(dur) && dur > 0) setPostVideoDurationSec(dur);
                        }}
                        className="h-24 w-36 rounded object-contain bg-black shrink-0"
                      />
                    ) : (
                      <img
                        src={postMediaUrl.trim()}
                        alt={postMediaAlt || 'Selected media preview'}
                        className="h-20 w-20 rounded object-contain shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {isSelectedMediaVideo ? 'Video Preview' : 'Photo Preview'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {postMediaUrl.trim()}
                      </div>
                    </div>
                  </div>
                )}

                {(showMediaUrlInput || Boolean(postMediaUrl)) && !postMediaFile && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Or existing Photo / Video HTTPS Link (Optional)
                    </label>
                    <input
                      type="url"
                      value={postMediaUrl}
                      onChange={(e) => {
                        setPostMediaUrl(e.target.value);
                        setPostVideoDurationSec(null);
                      }}
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>

              {selectedPlatforms.includes('whatsapp') && (
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900 space-y-1.5">
                  <label className="block text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    WhatsApp Recipient Phone Number (with country code)
                  </label>
                  <input
                    type="tel"
                    value={whatsappRecipient ?? connectionByPlatform.get('whatsapp')?.defaultRecipient ?? ''}
                    onChange={(e) => setWhatsappRecipient(e.target.value)}
                    placeholder="e.g. +256700000000"
                    className="w-full px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {isTikTokSelected && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-300 dark:border-slate-700 space-y-4">
                  {/* 1a. Creator nickname & live status header */}
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {ttCreatorInfo?.creatorAvatarUrl ? (
                        <img
                          src={ttCreatorInfo.creatorAvatarUrl}
                          alt={ttCreatorInfo.creatorNickname}
                          className="w-8 h-8 rounded-full object-contain border border-slate-200 dark:border-slate-600 shrink-0"
                        />
                      ) : (
                        <SocialPlatformIcon platform="tiktok" size="sm" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          Posting to TikTok: {ttCreatorInfo?.creatorNickname || connectionByPlatform.get('tiktok')?.accountName || 'TikTok Account'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {ttLoadingCreatorInfo
                            ? 'Loading latest creator settings...'
                            : ttCreatorInfo?.creatorUsername
                            ? `@${ttCreatorInfo.creatorUsername}${ttCreatorInfo.maxVideoPostDurationSec ? ` · Max video: ${ttCreatorInfo.maxVideoPostDurationSec}s` : ''}`
                            : ttCreatorInfoError || 'TikTok Direct Post settings'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadTikTokCreatorInfo()}
                      disabled={ttLoadingCreatorInfo}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${ttLoadingCreatorInfo ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {/* 1b. Creator cannot post warning */}
                  {ttCreatorInfo && !ttCreatorInfo.canPost && (
                    <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                      {ttCreatorInfo.cannotPostReason || 'TikTok says you cannot publish more posts right now. Please try again later.'}
                    </div>
                  )}

                  {ttCreatorInfoError && !ttCreatorInfo && (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                      {ttCreatorInfoError}
                    </div>
                  )}

                  {/* 1c. Video duration check */}
                  {isSelectedMediaVideo && postVideoDurationSec !== null && ttCreatorInfo?.maxVideoPostDurationSec ? (
                    <div
                      className={`p-2 rounded-lg text-[11px] font-medium border ${
                        ttDurationExceeded
                          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                          : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      Video duration: {Math.round(postVideoDurationSec)}s / max {ttCreatorInfo.maxVideoPostDurationSec}s
                      {ttDurationExceeded ? ' — trim this video to meet your TikTok account limit.' : ' (OK)'}
                    </div>
                  ) : null}

                  {/* 2a. Editable TikTok Title */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        TikTok Post Title (editable)
                      </label>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {ttTitle.length}/{isSelectedMediaVideo ? 150 : 90}
                      </span>
                    </div>
                    <input
                      type="text"
                      maxLength={isSelectedMediaVideo ? 150 : 90}
                      value={ttTitle}
                      onChange={(e) => setTtTitle(e.target.value)}
                      placeholder="Optional custom title (otherwise uses your editable caption below)"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  {/* 2b. Privacy Status (NO default value!) */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Who can view this post (Privacy Status) *
                    </label>
                    <select
                      value={ttPrivacy}
                      onChange={(e) => setTtPrivacy(e.target.value as TikTokPrivacyLevel | '')}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">-- Select privacy status --</option>
                      {(ttCreatorInfo?.privacyLevelOptions || []).map((opt) => {
                        const isSelfOnlyBlocked =
                          opt === 'SELF_ONLY' && ttCommercialOn && ttBrandContent;
                        const label =
                          opt === 'PUBLIC_TO_EVERYONE'
                            ? 'Everyone'
                            : opt === 'MUTUAL_FOLLOW_FRIENDS'
                            ? 'Friends'
                            : opt === 'FOLLOWER_OF_CREATOR'
                            ? 'Followers'
                            : 'Only me (Private)';
                        return (
                          <option
                            key={opt}
                            value={opt}
                            disabled={isSelfOnlyBlocked}
                            title={
                              isSelfOnlyBlocked
                                ? 'Branded content visibility cannot be set to private.'
                                : undefined
                            }
                          >
                            {label}
                            {isSelfOnlyBlocked ? ' — Branded content cannot be private' : ''}
                          </option>
                        );
                      })}
                    </select>
                    {ttBrandedPrivateConflict && (
                      <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                        Branded content visibility cannot be set to private.
                      </p>
                    )}
                  </div>

                  {/* 2c. Interaction Ability (UNCHECKED by default; hide Duet & Stitch for photos) */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Allow users to
                    </div>
                    <div className="flex flex-wrap gap-4">
                      <label
                        title={ttCreatorInfo?.commentDisabled ? 'Comments are disabled in your TikTok app settings.' : undefined}
                        className={`inline-flex items-center gap-2 text-xs ${
                          ttCreatorInfo?.commentDisabled
                            ? 'text-slate-400 cursor-not-allowed'
                            : 'text-slate-800 dark:text-slate-200 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={Boolean(ttCreatorInfo?.commentDisabled)}
                          checked={!ttCreatorInfo?.commentDisabled && ttAllowComment}
                          onChange={(e) => setTtAllowComment(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>Comment</span>
                      </label>

                      {!(isSelectedMediaPhoto && !isSelectedMediaVideo) && (
                        <>
                          <label
                            title={ttCreatorInfo?.duetDisabled ? 'Duet is disabled in your TikTok app settings.' : undefined}
                            className={`inline-flex items-center gap-2 text-xs ${
                              ttCreatorInfo?.duetDisabled
                                ? 'text-slate-400 cursor-not-allowed'
                                : 'text-slate-800 dark:text-slate-200 cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={Boolean(ttCreatorInfo?.duetDisabled)}
                              checked={!ttCreatorInfo?.duetDisabled && ttAllowDuet}
                              onChange={(e) => setTtAllowDuet(e.target.checked)}
                              className="rounded border-slate-300"
                            />
                            <span>Duet</span>
                          </label>

                          <label
                            title={ttCreatorInfo?.stitchDisabled ? 'Stitch is disabled in your TikTok app settings.' : undefined}
                            className={`inline-flex items-center gap-2 text-xs ${
                              ttCreatorInfo?.stitchDisabled
                                ? 'text-slate-400 cursor-not-allowed'
                                : 'text-slate-800 dark:text-slate-200 cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={Boolean(ttCreatorInfo?.stitchDisabled)}
                              checked={!ttCreatorInfo?.stitchDisabled && ttAllowStitch}
                              onChange={(e) => setTtAllowStitch(e.target.checked)}
                              className="rounded border-slate-300"
                            />
                            <span>Stitch</span>
                          </label>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 3. Commercial Content Disclosure (OFF by default) */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Disclose post content
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Turn on if this content promotes yourself, a brand, product, or service.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={ttCommercialOn}
                        onClick={() => {
                          setTtCommercialOn((prev) => {
                            const next = !prev;
                            if (!next) {
                              setTtBrandOrganic(false);
                              setTtBrandContent(false);
                            }
                            return next;
                          });
                        }}
                        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                          ttCommercialOn ? 'bg-sky-600' : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                            ttCommercialOn ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {ttCommercialOn && (
                      <div className="space-y-2 pl-1">
                        <label className="flex items-start gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ttBrandOrganic}
                            onChange={(e) => setTtBrandOrganic(e.target.checked)}
                            className="mt-0.5 rounded border-slate-300"
                          />
                          <span>
                            <span className="font-semibold">Your brand</span>
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                              You are promoting yourself or your own business.
                            </span>
                          </span>
                        </label>

                        <label
                          title={
                            ttPrivacy === 'SELF_ONLY'
                              ? 'Branded content visibility cannot be set to private.'
                              : undefined
                          }
                          className={`flex items-start gap-2 text-xs ${
                            ttPrivacy === 'SELF_ONLY'
                              ? 'text-slate-400 cursor-not-allowed'
                              : 'text-slate-800 dark:text-slate-200 cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={ttPrivacy === 'SELF_ONLY'}
                            checked={ttPrivacy !== 'SELF_ONLY' && ttBrandContent}
                            onChange={(e) => setTtBrandContent(e.target.checked)}
                            className="mt-0.5 rounded border-slate-300"
                          />
                          <span>
                            <span className="font-semibold">Branded content</span>
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                              {ttPrivacy === 'SELF_ONLY'
                                ? 'Branded content visibility cannot be set to private.'
                                : 'You are promoting another brand or a third party.'}
                            </span>
                          </span>
                        </label>

                        {ttBrandContent ? (
                          <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-[11px] font-medium text-sky-800 dark:text-sky-200">
                            Your {ttMediaWord} will be labeled as &apos;Paid partnership&apos;
                          </div>
                        ) : ttBrandOrganic ? (
                          <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-[11px] font-medium text-sky-800 dark:text-sky-200">
                            Your {ttMediaWord} will be labeled as &apos;Promotional content&apos;
                          </div>
                        ) : (
                          <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                            You need to indicate if your content promotes yourself, a third party, or both.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {ttLiveStatus && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                    ttLiveStatus.isError
                      ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                      : ttLiveStatus.done
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                      : 'bg-sky-50 dark:bg-sky-950/35 border-sky-200 dark:border-sky-900 text-sky-800 dark:text-sky-200'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {!ttLiveStatus.done && <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5" />}
                    {ttLiveStatus.done && !ttLiveStatus.isError && <Check className="w-4 h-4 shrink-0 mt-0.5" />}
                    <div className="min-w-0">
                      <div className="font-bold">TikTok Status: {ttLiveStatus.status}</div>
                      <p className="text-[11px] mt-0.5">{ttLiveStatus.message}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTtLiveStatus(null)}
                    className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                    aria-label="Dismiss TikTok status"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {sendPostToGmail && (
                <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-900 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" />
                      <span>Send Post to Email Subscribers (Gmail)</span>
                    </span>
                    <span className="text-[10.5px] font-black text-rose-700 dark:text-rose-300 tabular-nums">
                      {resolvedPostEmailRecipients.length} recipient{resolvedPostEmailRecipients.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: `All Saved (${gmailContacts.length})` },
                        { id: 'group', label: 'By Group' },
                        { id: 'custom', label: 'Paste Emails' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setGmailPostMode(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          gmailPostMode === m.id
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-white dark:bg-slate-900 border-rose-200 dark:border-rose-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  {gmailPostMode === 'group' && (
                    <select
                      value={gmailPostGroup}
                      onChange={(e) => setGmailPostGroup(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    >
                      {gmailGroups.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={gmailPostSubject}
                    onChange={(e) => setGmailPostSubject(e.target.value)}
                    placeholder={`Email subject (default: New Update from ${business.name || 'Briivu'})`}
                    className="w-full px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                  <textarea
                    rows={2}
                    value={gmailPostCustomEmails}
                    onChange={(e) => setGmailPostCustomEmails(e.target.value)}
                    placeholder={
                      gmailPostMode === 'custom'
                        ? 'Paste recipient emails (comma, space, or one per line)...'
                        : 'Optional extra email addresses...'
                    }
                    className="w-full px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {sendPostToGbp && (
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5" />
                      <span>Google Business Profile Post</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {selectedGbpLocation && (
                        <span className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                          {selectedGbpLocation.title}
                        </span>
                      )}
                      {gbpLocations.length === 0 && (
                        <button
                          type="button"
                          onClick={() => void loadGbpComposerLocations()}
                          disabled={isLoadingGbpLocations}
                          className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 underline flex items-center gap-1"
                        >
                          {isLoadingGbpLocations ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Loading locations...</span>
                            </>
                          ) : (
                            <span>Refresh Locations</span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {gbpLocations.length > 1 && (
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 mb-1">
                        Business Location
                      </label>
                      <select
                        value={selectedGbpLocation?.name || ''}
                        onChange={(e) => setGbpSelectedLocationName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                      >
                        {gbpLocations.map((loc) => (
                          <option key={loc.name} value={loc.name}>
                            {loc.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {!isLoadingGbpLocations && gbpLocations.length === 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      No Google Business location loaded yet. Click Refresh Locations or open Google Services → Google Business Profile to check your linked location.
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 mb-1">
                        Action Button (Optional)
                      </label>
                      <select
                        value={gbpCtaType}
                        onChange={(e) =>
                          setGbpCtaType(
                            e.target.value as 'NONE' | 'LEARN_MORE' | 'ORDER' | 'SHOP' | 'BOOK' | 'CALL'
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="NONE">No button</option>
                        <option value="CALL">Call now</option>
                        <option value="ORDER">Order online</option>
                        <option value="SHOP">Buy / Shop</option>
                        <option value="LEARN_MORE">Learn more</option>
                        <option value="BOOK">Book</option>
                      </select>
                    </div>
                    {gbpCtaType !== 'NONE' && gbpCtaType !== 'CALL' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 mb-1">
                          Button Link URL
                        </label>
                        <input
                          type="url"
                          value={gbpCtaUrl}
                          onChange={(e) => setGbpCtaUrl(e.target.value)}
                          placeholder="https://briivu.com"
                          className="w-full px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  {isSelectedMediaVideo && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      Google Business Profile updates only support text and JPG/PNG photos — your text update will publish without the video.
                    </p>
                  )}
                  {postMode !== 'publish' && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      Google Business Profile publishes immediately on Publish Now and is skipped for scheduled or draft posts.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Post Caption / Message *
                </label>
                <textarea
                  rows={4}
                  required
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  placeholder="Write your announcement, new product drop, or promotion..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1 tabular-nums">
                  <span>{postContent.length} characters</span>
                  {selectedPlatforms.includes('bluesky') && (
                    <span className={postContent.length > 300 ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
                      Bluesky limit: {postContent.length}/300
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-bold">
                  {(
                    [
                      { id: 'publish', label: 'Publish Now' },
                      { id: 'schedule', label: 'Schedule' },
                      { id: 'draft', label: 'Save Draft' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPostMode(m.id)}
                      className={`flex-1 py-2 px-2 rounded-md transition-colors ${
                        postMode === m.id
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {postMode === 'schedule' && (
                  <input
                    type="datetime-local"
                    required
                    value={scheduledDateTime}
                    onChange={(e) => setScheduledDateTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                )}
              </div>

              {/* 4 & 5c/5d. Mandatory TikTok Compliance Declaration & Express Consent before Publish */}
              {isTikTokSelected && postMode === 'publish' && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <label className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ttConsentChecked}
                      onChange={(e) => setTtConsentChecked(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span>
                      {ttCommercialOn && ttBrandContent ? (
                        <>
                          By posting, you agree to TikTok&apos;s{' '}
                          <a
                            href="https://www.tiktok.com/legal/page/global/bc-policy/en"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sky-600 dark:text-sky-400 underline font-semibold"
                          >
                            Branded Content Policy
                          </a>{' '}
                          and{' '}
                          <a
                            href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sky-600 dark:text-sky-400 underline font-semibold"
                          >
                            Music Usage Confirmation
                          </a>
                          .
                        </>
                      ) : (
                        <>
                          By posting, you agree to TikTok&apos;s{' '}
                          <a
                            href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sky-600 dark:text-sky-400 underline font-semibold"
                          >
                            Music Usage Confirmation
                          </a>
                          .
                        </>
                      )}
                    </span>
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-6">
                    After publishing, it may take a few minutes for your content to process and appear on your TikTok profile.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3">
                {ttCannotSubmitReason && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium mr-auto">
                    {ttCannotSubmitReason}
                  </p>
                )}
                <button
                  type="submit"
                  title={ttCannotSubmitReason || undefined}
                  disabled={isPublishingPost || Boolean(ttCannotSubmitReason)}
                  className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
                >
                  {isPublishingPost ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : postMode === 'schedule' ? (
                    <CalendarClock className="w-4 h-4" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>
                    {isPublishingPost
                      ? publishProgressText || 'Working...'
                      : postMode === 'schedule'
                      ? 'Schedule Post'
                      : postMode === 'draft'
                      ? 'Save Draft'
                      : 'Publish Now'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {socialTab === 'queue' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Scheduled, Draft &amp; Published Posts
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRefreshQueueStatus}
                    disabled={isRefreshingQueueStatus}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingQueueStatus ? 'animate-spin' : ''}`} />
                    <span>Refresh Status</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSocialTab('composer')}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Post</span>
                  </button>
                </div>
              </div>

              {socialPosts.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-500 dark:text-slate-400">
                  No scheduled or published social posts yet. Switch to Publish &amp; Schedule to create one.
                </div>
              ) : (
                <div className="space-y-3">
                  {socialPosts.map((post) => {
                    const waRes = post.deliveryResults?.whatsapp;
                    const waStatus = waRes?.deliveryStatus || (waRes ? (waRes.ok ? 'accepted' : 'failed') : undefined);
                    const waFailed = waStatus === 'failed';
                    const failedEntries = post.deliveryResults
                      ? Object.entries(post.deliveryResults).filter(([plat, r]) => {
                          if (!r || !r.error || r.ok) return false;
                          // WhatsApp gets its own richer delivery card below
                          if (plat === 'whatsapp') return false;
                          return true;
                        })
                      : [];
                    const formatPlatformFailure = (plat: string, rawErr?: string) => {
                      const err = String(rawErr || '').trim();
                      if (/media id is not available/i.test(err)) {
                        return `${plat.toUpperCase()}: Still processing video on Instagram. Wait a few seconds and retry if it did not appear.`;
                      }
                      return `${plat.toUpperCase()}: ${err}`;
                    };
                    const waStatusMeta: Record<string, { label: string; className: string }> = {
                      accepted: {
                        label: 'WA: Accepted',
                        className: 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300',
                      },
                      sent: {
                        label: 'WA: Sent',
                        className: 'bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-300',
                      },
                      delivered: {
                        label: 'WA: Delivered',
                        className: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300',
                      },
                      read: {
                        label: 'WA: Read',
                        className: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300',
                      },
                      failed: {
                        label: 'WA: Failed',
                        className: 'bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-300',
                      },
                    };
                    const waHint =
                      waRes?.deliveryErrorCode === 131047
                        ? 'Hint: The recipient has not messaged your WhatsApp number in the last 24 hours. Send a message from that phone first or use an approved template.'
                        : waRes?.deliveryErrorCode === 131030
                        ? 'Hint: Add this recipient phone number to your allowed test recipients list in Meta App Dashboard → WhatsApp → API Setup.'
                        : '';
                    return (
                      <div
                        key={post.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {post.platforms.map((pl) => {
                              const res = post.deliveryResults?.[pl];
                              return (
                                <span
                                  key={pl}
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    res && !res.ok
                                      ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                                      : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                                  }`}
                                >
                                  {pl}
                                </span>
                              );
                            })}
                            {waStatus && waStatusMeta[waStatus] ? (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${waStatusMeta[waStatus].className}`}
                              >
                                {waStatusMeta[waStatus].label}
                              </span>
                            ) : (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  post.status === 'published'
                                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                    : post.status === 'scheduled'
                                    ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300'
                                    : post.status === 'failed'
                                    ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                                    : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {post.status}
                              </span>
                            )}
                            {waStatus && post.platforms.length > 1 && (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  post.status === 'published'
                                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                    : post.status === 'scheduled'
                                    ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300'
                                    : post.status === 'failed'
                                    ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                                    : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {post.status}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {post.status === 'scheduled' && post.scheduledFor
                              ? `Scheduled: ${new Date(post.scheduledFor).toLocaleString()}`
                              : post.publishedAt
                              ? `Published: ${new Date(post.publishedAt).toLocaleString()}`
                              : `Created: ${new Date(post.createdAt).toLocaleString()}`}
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                          {post.content}
                        </p>

                        {waRes && (waRes.recipientPhone || waRes.externalPostId || waFailed) && (
                          <div
                            className={`rounded-lg border px-3 py-2 text-[11px] space-y-1 ${
                              waFailed
                                ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
                                : waStatus === 'delivered' || waStatus === 'read'
                                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                                : 'border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-semibold">
                              <span>
                                WhatsApp:{' '}
                                {waStatus === 'accepted'
                                  ? 'Accepted by Meta — waiting for delivery confirmation'
                                  : waStatus === 'sent'
                                  ? 'Sent to WhatsApp network'
                                  : waStatus === 'delivered'
                                  ? 'Delivered to recipient phone'
                                  : waStatus === 'read'
                                  ? 'Read by recipient'
                                  : 'Delivery failed'}
                              </span>
                              {waRes.recipientPhone && (
                                <span className="font-normal opacity-90 tabular-nums">
                                  To: +{waRes.recipientPhone.replace(/^\+/, '')}
                                </span>
                              )}
                              {waRes.externalPostId && (
                                <span className="font-normal opacity-75 font-mono">
                                  ID: ...{waRes.externalPostId.slice(-8)}
                                </span>
                              )}
                            </div>
                            {waFailed && (
                              <div className="space-y-0.5">
                                <p className="font-medium break-words">
                                  {waRes.deliveryErrorCode !== undefined
                                    ? `Error ${waRes.deliveryErrorCode}${waRes.deliveryErrorTitle ? ` — ${waRes.deliveryErrorTitle}` : ''}: ${waRes.deliveryError || waRes.error || 'Delivery failed.'}`
                                    : waRes.deliveryError || waRes.error || 'WhatsApp failed to deliver message.'}
                                </p>
                                {waHint && <p className="text-[11px] opacity-90">{waHint}</p>}
                              </div>
                            )}
                          </div>
                        )}

                        {failedEntries.length > 0 && (
                          <div className="space-y-1">
                            {failedEntries.map(([plat, res]) => (
                              <div key={plat} className="text-[11px] text-red-600 dark:text-red-400">
                                {formatPlatformFailure(plat, res?.error)}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          {(post.status === 'scheduled' ||
                            post.status === 'draft' ||
                            post.status === 'failed' ||
                            waFailed) && (
                            <button
                              type="button"
                              disabled={isPublishingPost}
                              onClick={() => handlePublishQueuedNow(post)}
                              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                            >
                              {waFailed && post.status === 'published' ? 'Retry WhatsApp' : 'Publish Now'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={deletingPostId === post.id}
                            onClick={() => {
                              const snippet = String(post.content || '').trim();
                              const preview = snippet.length > 70 ? `${snippet.slice(0, 70)}...` : snippet;
                              setPendingConfirm({
                                title: 'Delete social post?',
                                message: preview
                                  ? `This removes "${preview}" from your queue/history. This cannot be undone.`
                                  : 'This permanently removes this post from your queue/history. This cannot be undone.',
                                confirmLabel: 'Delete Post',
                                onConfirm: async () => {
                                  setDeletingPostId(post.id);
                                  try {
                                    const res = await IntegrationsService.deleteSocialPost(post.id);
                                    reloadLocalIntegrations();
                                    if (res.ok) {
                                      showBanner('success', 'Post deleted.');
                                    } else {
                                      showBanner('info', res.error || 'Removed from queue.');
                                    }
                                  } finally {
                                    setDeletingPostId((curr) => (curr === post.id ? null : curr));
                                  }
                                },
                              });
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-red-600 hover:border-red-300 dark:hover:border-red-800 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            title="Delete post"
                          >
                            {deletingPostId === post.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>{deletingPostId === post.id ? 'Deleting...' : 'Delete'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {socialTab === 'analytics' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Social Media Performance Analytics
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Followers, subscribers, views, likes, watch hours, and published posts from connected channels
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRefreshAnalytics}
                  disabled={isRefreshingAnalytics}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingAnalytics ? 'animate-spin' : ''}`} />
                  <span>Refresh Live Metrics</span>
                </button>
              </div>

              {/* Date Range Filter Bar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Date Filter</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {analyticsWindow.label}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ANALYTICS_DATE_PRESETS.map((preset) => {
                    const active = analyticsRange === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setAnalyticsRange(preset.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                {analyticsRange === 'custom' && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="space-y-1">
                      <label className="text-[10.5px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                        From
                      </label>
                      <input
                        type="date"
                        value={analyticsCustomStart}
                        max={formatLocalYmd(new Date())}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAnalyticsCustomStart(val);
                          if (val && analyticsCustomEnd && val > analyticsCustomEnd) {
                            setAnalyticsCustomEnd(val);
                          }
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10.5px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                        To
                      </label>
                      <input
                        type="date"
                        value={analyticsCustomEnd}
                        min={analyticsCustomStart}
                        max={formatLocalYmd(new Date())}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAnalyticsCustomEnd(val);
                          if (val && analyticsCustomStart && val < analyticsCustomStart) {
                            setAnalyticsCustomStart(val);
                          }
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500/40"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Connected Channels
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {analyticsTotals.connectedCount} / {SOCIAL_PLATFORMS.length}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Followers / Subscribers
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {analyticsTotals.followers.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Views
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {analyticsTotals.views.toLocaleString()}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Likes
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {analyticsTotals.hasLikes ? analyticsTotals.likes.toLocaleString() : '—'}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 col-span-2 sm:col-span-1">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Posts Published
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {analyticsTotals.postsPublished.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {SOCIAL_PLATFORMS.map((meta) => {
                  const conn = connectionByPlatform.get(meta.id);
                  const a = getEffectiveAnalytics(meta.id, conn);
                  const isYouTube = meta.id === 'youtube';
                  return (
                    <div
                      key={meta.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <SocialPlatformIcon platform={meta.id} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                              {meta.name}
                            </div>
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate block max-w-[140px]">
                              {conn?.handle || conn?.accountName || 'Not linked'}
                            </span>
                          </div>
                        </div>
                        {!conn && (
                          <button
                            type="button"
                            onClick={() => openSocialConnectModal(meta)}
                            className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                          >
                            Connect
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                        <div>
                          <div className="text-[10px] font-semibold text-slate-500 uppercase">
                            {isYouTube ? 'Subscribers' : 'Followers'}
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                            {a ? a.followers.toLocaleString() : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold text-slate-500 uppercase">Views</div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                            {a ? a.reach.toLocaleString() : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold text-slate-500 uppercase">Likes</div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                            {a && typeof a.likes === 'number' ? a.likes.toLocaleString() : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold text-slate-500 uppercase">Posts</div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                            {a
                              ? Math.max(
                                  Number(a.postsPublished || 0),
                                  publishedPostsInWindowByPlatform.counts[meta.id] || 0
                                ).toLocaleString()
                              : '—'}
                          </div>
                        </div>
                      </div>

                      {meta.id === 'bluesky' && conn && a && (
                        <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] pt-1">
                          <div className="bg-slate-50 dark:bg-slate-800/40 rounded px-1.5 py-1">
                            <div className="text-[9.5px] text-slate-500">Reposts</div>
                            <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                              {Number(a.reposts || 0).toLocaleString()}
                            </div>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-800/40 rounded px-1.5 py-1">
                            <div className="text-[9.5px] text-slate-500">Replies</div>
                            <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                              {Number(a.replies || 0).toLocaleString()}
                            </div>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-800/40 rounded px-1.5 py-1">
                            <div className="text-[9.5px] text-slate-500">Quotes</div>
                            <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                              {Number(a.quotes || 0).toLocaleString()}
                            </div>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-800/40 rounded px-1.5 py-1">
                            <div className="text-[9.5px] text-slate-500">Engage</div>
                            <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                              {Number(a.engagements || 0).toLocaleString()}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {connectionByPlatform.has('bluesky') && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Bluesky Recent Posts &amp; Engagement
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Retrieved directly from your connected AT Protocol account
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleLoadBlueskyPosts}
                      disabled={isLoadingBlueskyPosts}
                      className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBlueskyPosts ? 'animate-spin' : ''}`} />
                      <span>{blueskyPosts.length > 0 ? 'Refresh Posts' : 'Load Bluesky Posts'}</span>
                    </button>
                  </div>

                  {blueskyPostsError && (
                    <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                      {blueskyPostsError}
                    </div>
                  )}

                  {!isLoadingBlueskyPosts && blueskyPosts.length === 0 && !blueskyPostsError && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                      Click &ldquo;Load Bluesky Posts&rdquo; to fetch your recent posts and live engagement counts.
                    </div>
                  )}

                  {blueskyPosts.length > 0 && (
                    <div className="space-y-2.5">
                      {blueskyPosts.map((bp) => (
                        <div
                          key={bp.uri}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex gap-3"
                        >
                          {bp.thumbnailUrl && (
                            <img
                              src={bp.thumbnailUrl}
                              alt="Post media"
                              className="w-16 h-16 rounded-lg object-contain shrink-0 border border-slate-200 dark:border-slate-700"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
                                {bp.text || '(Media post)'}
                              </p>
                              <a
                                href={bp.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sky-600 dark:text-sky-400 hover:underline shrink-0"
                                title="Open on Bluesky"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Heart className="w-3 h-3 text-rose-500" />
                                {bp.likeCount.toLocaleString()}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Repeat2 className="w-3 h-3 text-emerald-600" />
                                {bp.repostCount.toLocaleString()}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MessageSquare className="w-3 h-3 text-sky-600" />
                                {bp.replyCount.toLocaleString()}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Quote className="w-3 h-3 text-indigo-500" />
                                {bp.quoteCount.toLocaleString()}
                              </span>
                              {bp.mediaType && bp.mediaType !== 'none' && (
                                <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                                  {bp.mediaType}
                                </span>
                              )}
                              {bp.createdAt && (
                                <span className="ml-auto text-[10px] text-slate-400">
                                  {new Date(bp.createdAt).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* PLATFORM CONNECTION GUIDELINES MODAL                                */}
      {/* =================================================================== */}
      {guidelinesModalPlatform && (() => {
        const GUIDE_MAP: Record<SocialPlatformId, { steps: string[]; troubleshooting: string[] }> = {
          threads: {
            steps: [
              'Tap Connect Threads and sign in with your Threads or Instagram account.',
              'Tap Allow so Briivu can post updates and show your post performance.',
              'Wait a moment until you return to Briivu and see the green Connected label.',
            ],
            troubleshooting: [
              'If your phone opens the Threads app instead of the browser, go to Phone Settings → Apps → Threads → Open by default and turn OFF "Open supported links".',
              'Want to link a different account? Log out of threads.net in your browser first, then tap Connect Threads again.',
              'Still not showing up? Make sure your Instagram account is already linked to Threads.',
            ],
          },
          instagram: {
            steps: [
              'First make sure your Instagram account is set to a Business or Creator account inside the Instagram app (Settings → Account type and tools).',
              'Tap Connect Instagram and sign in using the Instagram login screen.',
              'Pick your Instagram account, tap Allow to let Briivu post photos and Reels, and wait to return to Briivu.',
            ],
            troubleshooting: [
              'Your Instagram account does not appear? Confirm it is switched to a Business or Creator account and not a Personal account.',
              'Make sure you tick the checkbox next to your Instagram page when asked which account to connect.',
              'If your phone opens the Instagram app instead of the browser, turn OFF "Open supported links" in Phone Settings → Apps → Instagram → Open by default.',
            ],
          },
          facebook: {
            steps: [
              'Make sure you sign in with a Facebook account that manages your business Facebook Page.',
              'Tap Connect Facebook, pick the Page you want to post to, and tap Allow on every screen.',
              'Wait until you return to Briivu and the status changes to Connected.',
            ],
            troubleshooting: [
              'If your phone opens the Facebook app instead of the browser, go to Phone Settings → Apps → Facebook → Open by default and turn OFF "Open supported links".',
              'Cannot see your Page? Ask the Page owner to give your Facebook account full admin access.',
            ],
          },
          tiktok: {
            steps: [
              'Open tiktok.com in your browser and make sure you are signed into the TikTok account you want to use.',
              'Tap Connect TikTok and allow Briivu to view your profile stats and post videos for you.',
              'Once connected, pick any MP4 or MOV video (up to 64 MB) to post straight to TikTok.',
            ],
            troubleshooting: [
              'If the wrong TikTok account appears, log out on tiktok.com in your browser, sign into the right account, and connect again.',
              'If your phone opens the TikTok app instead of the browser, turn OFF "Open supported links" in Phone Settings → Apps → TikTok → Open by default.',
              'Video will not post publicly yet? Try posting it as private/draft first or make sure your account is in good standing on TikTok.',
            ],
          },
          youtube: {
            steps: [
              'Tap Connect YouTube and pick the Google account that owns your YouTube channel.',
              'If you have more than one channel, select the exact channel you want to track.',
              'Tap Allow so Briivu can display your subscribers, views, and video count.',
            ],
            troubleshooting: [
              'Stats show 0? Make sure the Google account you picked actually has a YouTube channel set up.',
              'If Google shows a confirmation prompt before continuing, follow the link to proceed safely back to Briivu.',
            ],
          },
          whatsapp: {
            steps: [
              'Log in to your WhatsApp Business account in Meta Business Manager and copy your Business Phone Number ID and your permanent connection code.',
              'Tap Connect WhatsApp in Briivu, paste those two details, and add a default customer or test phone number if you want one.',
              'Tap Verify & Connect to save and test your connection.',
            ],
            troubleshooting: [
              'Connection stops working after one day? Make sure you used a permanent code from Meta Business settings instead of a temporary 24-hour test code.',
              'Type phone numbers with the country code and no + sign or spaces (for example, 256700123456).',
              'Check for accidental extra spaces at the start or end of anything you paste.',
            ],
          },
          telegram: {
            steps: [
              'Open Telegram, search for BotFather, tap Start, send /newbot, follow the short prompts, and copy the secret bot code it gives you.',
              'Open your Telegram channel or group, go to Administrators, and add your new bot with permission to post messages.',
              'Tap Connect Telegram in Briivu, paste the bot code and your channel username (like @myshop), then tap Verify.',
            ],
            troubleshooting: [
              'Posts are not going through? Double-check that your bot is added as an Admin inside the channel and allowed to post messages.',
              'For a private channel without an @username, paste the channel number instead.',
            ],
          },
          linkedin: {
            steps: [
              'Tap Connect LinkedIn and sign in with your LinkedIn email and password.',
              'Tap Allow so Briivu can share business updates for you.',
              'Wait until you return to Briivu and see Connected.',
            ],
            troubleshooting: [
              'If your phone opens the LinkedIn app instead of the browser, turn OFF "Open supported links" in Phone Settings → Apps → LinkedIn → Open by default.',
              'Make sure you tap Allow on the permission screen without unchecking any box.',
            ],
          },
          pinterest: {
            steps: [
              'Tap Connect Pinterest and sign in with your Pinterest Business account.',
              'Tap Allow so Briivu can view your boards and post product Pins for you.',
              'Wait to be taken back to Briivu until Connected appears.',
            ],
            troubleshooting: [
              'Boards do not show up? Switch your Pinterest account to a free Business account inside Pinterest settings.',
              'If your phone opens the Pinterest app instead of the browser, turn OFF "Open supported links" in Phone Settings → Apps → Pinterest → Open by default.',
            ],
          },
          tumblr: {
            steps: [
              'Tap Connect Tumblr and sign in to the Tumblr account for your blog.',
              'Tap Allow so Briivu can post updates and view your blog stats.',
              'Return to Briivu and confirm the card says Connected.',
            ],
            troubleshooting: [
              'If you run more than one blog, choose the right blog before publishing a post.',
            ],
          },
          bluesky: {
            steps: [
              'Tap Connect Bluesky and type your Bluesky username (for example, yourshop.bsky.social).',
              'Tap Continue with Bluesky to open the official Bluesky sign-in page.',
              'Sign in and tap Allow — you will be taken back to Briivu automatically.',
            ],
            troubleshooting: [
              'Type your full username including the ending (such as .bsky.social).',
              'If your phone opens the Bluesky app instead of the browser, turn OFF "Open supported links" in Phone Settings → Apps → Bluesky → Open by default.',
              'If the sign-in window does not open, allow pop-ups for Briivu in your browser settings.',
            ],
          },
          mastodon: {
            steps: [
              'Tap Connect Mastodon and enter the website address of your Mastodon community (for example, https://mastodon.social).',
              'Tap Sign in with Mastodon and log into your account.',
              'Tap Authorize to return to Briivu — your card will update to Connected.',
            ],
            troubleshooting: [
              'Make sure the website address starts with https:// (for example, https://mastodon.social).',
              'If your phone opens the Mastodon app instead of the browser, turn OFF "Open supported links" in Phone Settings → Apps → Mastodon → Open by default.',
            ],
          },
        };
        const guide = GUIDE_MAP[guidelinesModalPlatform.id];
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SocialPlatformIcon platform={guidelinesModalPlatform.id} size="md" />
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                      {guidelinesModalPlatform.name} Guidelines
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      How to connect &amp; fix common issues
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuidelinesModalPlatform(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  How to Connect
                </h4>
                <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-decimal pl-4">
                  {guide.steps.map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Common Problems &amp; Fixes
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {guide.troubleshooting.map((tip, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center justify-end gap-2">
                {!connectionByPlatform.get(guidelinesModalPlatform.id) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = guidelinesModalPlatform;
                      setGuidelinesModalPlatform(null);
                      openSocialConnectModal(target);
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Connect {guidelinesModalPlatform.name}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGuidelinesModalPlatform(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* CONNECTED ACCOUNT MANAGE / DISCONNECT MODAL                         */}
      {/* =================================================================== */}
      {manageConnectedPlatform && (() => {
        const activeConn = connectionByPlatform.get(manageConnectedPlatform.id);
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SocialPlatformIcon platform={manageConnectedPlatform.id} size="md" />
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                      {manageConnectedPlatform.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {activeConn?.handle || activeConn?.accountName || 'Connected account'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setManageConnectedPlatform(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <Check className="w-4 h-4 shrink-0" />
                <span>{manageConnectedPlatform.name} is connected and ready.</span>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = manageConnectedPlatform;
                    setPendingConfirm({
                      title: `Disconnect ${target.name}?`,
                      message: `This will unlink your ${target.name} account and revoke publishing/analytics access until you reconnect it. Are you sure?`,
                      confirmLabel: 'Disconnect',
                      onConfirm: async () => {
                        setManageConnectedPlatform(null);
                        await handleDisconnectSocial(target.id);
                      },
                    });
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Unplug className="w-4 h-4" />
                  <span>Disconnect {manageConnectedPlatform.name}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = manageConnectedPlatform;
                      setManageConnectedPlatform(null);
                      openSocialConnectModal(target);
                    }}
                    className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Reconnect / Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setManageConnectedPlatform(null)}
                    className="flex-1 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* SOCIAL ACCOUNT CONNECT MODAL                                        */}
      {/* =================================================================== */}
      {connectModalPlatform && (() => {
        const isThisConnecting = connectingPlatform === connectModalPlatform.id;
        const showManualTokenForm =
          !connectModalPlatform.supportsOAuth || connectModalPlatform.id === 'whatsapp';

        return (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <SocialPlatformIcon platform={connectModalPlatform.id} size="md" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Connect {connectModalPlatform.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {connectModalPlatform.supportsOAuth
                      ? 'Sign in with your account to connect'
                      : 'Connect your account to start posting'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeSocialConnectModal}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Close
              </button>
            </div>

            {connectModalError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {connectModalError}
              </div>
            )}

            {connectModalPlatform.id === 'bluesky' ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {connectModalPlatform.tokenHelp}
                </p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    AT Protocol Handle, DID, or PDS Server URL *
                  </label>
                  <input
                    type="text"
                    value={blueskyIdentifier}
                    onChange={(e) => {
                      setBlueskyIdentifier(e.target.value);
                      if (connectModalError) setConnectModalError('');
                    }}
                    placeholder="alice.bsky.social, you.domain.com, did:plc:..., or https://pds.example.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <button
                  type="button"
                  disabled={isThisConnecting || !blueskyIdentifier.trim()}
                  onClick={() => handleStartOAuth(connectModalPlatform)}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-500 hover:bg-sky-600 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isThisConnecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  <span>Continue with Bluesky (AT Protocol OAuth)</span>
                </button>

                {isThisConnecting && (
                  <button
                    type="button"
                    onClick={cancelPendingOAuth}
                    className="w-full py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Cancel Waiting
                  </button>
                )}

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1 text-[10.5px] text-slate-600 dark:text-slate-400">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Official AT Protocol OAuth 2.0</span>
                  </div>
                  <p className="pt-0.5 text-slate-500 dark:text-slate-400">
                    No API keys or app passwords are requested or stored. Disconnecting revokes your tokens automatically.
                  </p>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={closeSocialConnectModal}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : connectModalPlatform.id === 'mastodon' ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {connectModalPlatform.tokenHelp}
                </p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Mastodon Server URL *
                  </label>
                  <input
                    type="url"
                    value={tokenForm.instanceUrl}
                    onChange={(e) => {
                      setTokenForm((p) => ({ ...p, instanceUrl: e.target.value }));
                      if (connectModalError) setConnectModalError('');
                    }}
                    placeholder="https://mastodon.social"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <button
                  type="button"
                  disabled={isThisConnecting}
                  onClick={() => handleStartOAuth(connectModalPlatform)}
                  className="w-full py-2.5 px-4 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isThisConnecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <SocialPlatformIcon platform="mastodon" size="xs" />
                  )}
                  <span>
                    {isThisConnecting ? 'Waiting for Mastodon...' : 'Sign in with Mastodon'}
                  </span>
                </button>

                {isThisConnecting && (
                  <button
                    type="button"
                    onClick={cancelPendingOAuth}
                    className="w-full py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Cancel Waiting
                  </button>
                )}

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[10.5px] text-slate-500 dark:text-slate-400">
                  Authorized securely via Mastodon OAuth 2.0. No manual access token is required.
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={closeSocialConnectModal}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <>
                {connectModalPlatform.supportsOAuth && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <button
                      type="button"
                      disabled={isThisConnecting}
                      onClick={() => handleStartOAuth(connectModalPlatform)}
                      className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isThisConnecting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <SocialPlatformIcon platform={connectModalPlatform.id} size="xs" />
                      )}
                      <span>
                        {isThisConnecting
                          ? `Waiting for ${connectModalPlatform.name}...`
                          : `Sign in with ${connectModalPlatform.name}`}
                      </span>
                    </button>

                    {isThisConnecting && (
                      <button
                        type="button"
                        onClick={cancelPendingOAuth}
                        className="w-full py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Cancel Waiting
                      </button>
                    )}

                    {connectModalPlatform.id === 'instagram' && (
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                        <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          Instagram Unified Login is active (no Facebook Page required).
                        </p>
                        <p>
                          Sign in using a Business or Creator Instagram account, select your Business Portfolio and Instagram account, and approve publishing permissions.
                        </p>
                      </div>
                    )}

                    {connectModalPlatform.id === 'tiktok' && (
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Direct video posting
                        </p>
                        <p>
                          Videos (MP4/MOV, up to 64 MB) publish directly to your TikTok account using <strong>video.publish</strong>. Public accounts require TikTok&apos;s Content Posting API Direct Post Audit to be approved.
                        </p>
                      </div>
                    )}

                    {connectModalPlatform.id === 'pinterest' && (
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Before you connect
                        </p>
                        <p>
                          Sign in with your Pinterest Business account and make sure you have at least one Board created so you can publish image Pins.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {showManualTokenForm ? (
                <form onSubmit={handleSaveTokenConnection} className="space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {connectModalPlatform.tokenHelp}
                  </p>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {connectModalPlatform.id === 'telegram' &&
                      connectionByPlatform.get('telegram')?.connected
                        ? 'Telegram Bot Token (Optional — keep current)'
                        : connectModalPlatform.id === 'telegram'
                        ? 'Telegram Bot Token *'
                        : connectModalPlatform.id === 'whatsapp' &&
                          connectionByPlatform.get('whatsapp')?.connected
                        ? 'Access Token (Optional — keep current)'
                        : 'Access Token *'}
                    </label>
                    <input
                      type="password"
                      required={
                        !(
                          (connectModalPlatform.id === 'whatsapp' &&
                            connectionByPlatform.get('whatsapp')?.connected) ||
                          (connectModalPlatform.id === 'telegram' &&
                            connectionByPlatform.get('telegram')?.connected)
                        )
                      }
                      value={tokenForm.accessToken}
                      onChange={(e) => setTokenForm((p) => ({ ...p, accessToken: e.target.value }))}
                      placeholder={
                        connectModalPlatform.id === 'telegram' &&
                        connectionByPlatform.get('telegram')?.connected
                          ? 'Leave blank to keep existing Bot Token'
                          : connectModalPlatform.id === 'telegram'
                          ? '123456789:AAH...'
                          : connectModalPlatform.id === 'whatsapp' &&
                            connectionByPlatform.get('whatsapp')?.connected
                          ? 'Leave blank to keep existing connected Meta token'
                          : 'Paste permanent or user/page access token'
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  {connectModalPlatform.id === 'telegram' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Channel Username or Chat ID *
                      </label>
                      <input
                        type="text"
                        required
                        value={tokenForm.chatId}
                        onChange={(e) => setTokenForm((p) => ({ ...p, chatId: e.target.value }))}
                        placeholder="@yourchannel or -1001234567890"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Enter your channel&apos;s <strong>@username</strong> (not the bot&apos;s username or invite link). For a private channel, enter its numeric ID starting with <strong>-100</strong>.
                      </p>
                    </div>
                  )}

                  {connectModalPlatform.id === 'whatsapp' && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Phone Number ID
                          </label>
                          <input
                            type="text"
                            value={tokenForm.phoneNumberId}
                            onChange={(e) => setTokenForm((p) => ({ ...p, phoneNumberId: e.target.value }))}
                            placeholder="Auto-detected or paste Phone Number ID"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Broadcast Recipient (+Code)
                          </label>
                          <input
                            type="text"
                            value={tokenForm.defaultRecipient}
                            onChange={(e) =>
                              setTokenForm((p) => ({ ...p, defaultRecipient: e.target.value }))
                            }
                            placeholder="+256700000000"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-2.5 space-y-1">
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Delivery Status Webhook Callback URL
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            readOnly
                            value="https://briivu.com/api/integrations/whatsapp/webhook"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard
                                ?.writeText('https://briivu.com/api/integrations/whatsapp/webhook')
                                .then(() => {
                                  setCopiedWaWebhook(true);
                                  window.setTimeout(() => setCopiedWaWebhook(false), 1800);
                                })
                                .catch(() => {});
                            }}
                            className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0"
                          >
                            {copiedWaWebhook ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          In Meta App Dashboard → WhatsApp → Configuration, set this Callback URL with your server verify token and subscribe to the <strong>messages</strong> field. (The legacy <strong>/callback</strong> URL is also supported.)
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={closeSocialConnectModal}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isThisConnecting}
                      className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      {isThisConnecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Verify &amp; Connect</span>
                    </button>
                  </div>
                </form>
                ) : (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={closeSocialConnectModal}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Close
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        );
      })()}
      <ConfirmActionModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || 'Confirm action'}
        message={pendingConfirm?.message || ''}
        confirmLabel={pendingConfirm?.confirmLabel || 'Delete'}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          if (!pendingConfirm) return;
          const action = pendingConfirm.onConfirm;
          setPendingConfirm(null);
          void action();
        }}
      />
    </div>
  );
};
