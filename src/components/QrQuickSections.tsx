import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Utensils,
  Wifi,
  Mail,
  MapPin,
  Upload,
  Trash2,
  Download,
  Share2,
  Copy,
  Check,
  Palette,
  Loader2,
  Navigation,
  ExternalLink,
  Maximize2,
  Save,
  QrCode,
  X,
  Phone,
  MessageCircle,
  Lock,
  RefreshCw,
  Printer,
  Layers,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon,
} from 'lucide-react';
import { BusinessProfile, QRBusinessPhoto, QRCodeHostedPage } from '../types';
import { QRHostingService } from '../services/qrHostingService';
import { CloudflareService } from '../services/cloudflareService';
import {
  compressImageFile,
  compressImageToWebP,
  splitStitchedMenuImage,
  stitchMenuImagesToSingleWebP,
} from '../utils/imageCompressor';
import {
  getMenuImagePhotoCount,
  countMenuImagePhotos,
} from '../utils/menuPhotoUtils';
import { saveFile, shareContent } from '../services/fileSaver';
import { StorageService } from '../services/storage';
import { QRCodeColorEditorScreen } from './QRCodeColorEditorScreen';
import { PhoneInputField } from './PhoneInputField';
import { TouchZoomLightbox } from './TouchZoomLightbox';
import { QrDeleteConfirmModal } from './QrDeleteConfirmModal';
import { FlyerQrPosterModal } from './FlyerQrPosterModal';
import { getBusinessTypeConfig } from '../utils/businessTypeConfig';
import { t } from '../utils/i18n';

export type QuickSectionMode = 'menu' | 'wifi' | 'contacts' | 'location';

interface QrQuickSectionsProps {
  mode: QuickSectionMode;
  activePage: QRCodeHostedPage;
  business: BusinessProfile;
  ownerEmail: string;
  onUpdatePage: (updates: Partial<QRCodeHostedPage>, immediateSync?: boolean, localOnly?: boolean) => void;
  showToast: (msg: string) => void;
}

const escapeWifiField = (val: string): string =>
  val.replace(/([\\;,:"])/g, '\\$1');

const escapeVCardField = (val: string): string =>
  val.replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');

export const QrQuickSections: React.FC<QrQuickSectionsProps> = ({
  mode,
  activePage,
  business,
  ownerEmail: _ownerEmail,
  onUpdatePage,
  showToast,
}) => {
  const isHotelMenuMode = getBusinessTypeConfig(business?.businessType).showHotelMenu;
  const menuFileInputRef = useRef<HTMLInputElement | null>(null);
  const stitchFileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const replacingTargetRef = useRef<QRBusinessPhoto | null>(null);
  const replacePageFileInputRef = useRef<HTMLInputElement | null>(null);
  const replacingPageTargetRef = useRef<{ photo: QRBusinessPhoto; pageIndex: number } | null>(null);
  const recoveredLegacyIdsRef = useRef<Set<string>>(new Set());

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrLabel, setQrLabel] = useState<string>('');
  const [selectedMenuImgId, setSelectedMenuImgId] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [isUploadingMenu, setIsUploadingMenu] = useState<boolean>(false);
  const [menuUploadMode, setMenuUploadMode] = useState<'single' | 'stitch'>('single');
  const [stagedStitchPages, setStagedStitchPages] = useState<
    Array<{ id: string; file: File; previewUrl: string; name: string }>
  >([]);
  const [stitchMenuTitle, setStitchMenuTitle] = useState<string>('');
  const [reuploadingId, setReuploadingId] = useState<string | null>(null);
  const [reuploadingPageKey, setReuploadingPageKey] = useState<string | null>(null);
  const [previewCacheBust, setPreviewCacheBust] = useState<Record<string, number>>({});
  const [pageCacheBust, setPageCacheBust] = useState<Record<string, number>>({});
  const [isEditingColors, setIsEditingColors] = useState<boolean>(false);
  const [isGettingGps, setIsGettingGps] = useState<boolean>(false);
  const [lightboxImg, setLightboxImg] = useState<{ url: string; title: string } | null>(null);
  const [menuImageToDelete, setMenuImageToDelete] = useState<QRBusinessPhoto | null>(null);
  const [tableNumberForPrint, setTableNumberForPrint] = useState<string>('');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [showFlyerPosterModal, setShowFlyerPosterModal] = useState<boolean>(false);

  // Local editable drafts synced cleanly with activePage
  const [wifiName, setWifiName] = useState<string>(activePage.wifiName || '');
  const [wifiPassword, setWifiPassword] = useState<string>(activePage.wifiPassword || '');
  const [wifiSecurity, setWifiSecurity] = useState<'WPA' | 'WEP' | 'nopass'>(
    activePage.wifiSecurity || 'WPA'
  );

  const [contactName, setContactName] = useState<string>(activePage.title || business.name || '');
  const [contactEmail, setContactEmail] = useState<string>(activePage.email || business.email || '');
  const [contactPhone, setContactPhone] = useState<string>(activePage.phone || business.phone || '');
  const [contactWhatsapp, setContactWhatsapp] = useState<string>(
    activePage.whatsapp || business.whatsapp || ''
  );

  const [address, setAddress] = useState<string>(activePage.address || business.address || '');
  const [googleMapsUrl, setGoogleMapsUrl] = useState<string>(activePage.googleMapsUrl || '');

  // Keep drafts updated if user switches mode or activePage updates externally
  useEffect(() => {
    setWifiName(activePage.wifiName || '');
    setWifiPassword(activePage.wifiPassword || '');
    setWifiSecurity(activePage.wifiSecurity || 'WPA');
    setContactName(activePage.title || business.name || '');
    setContactEmail(activePage.email || business.email || '');
    setContactPhone(activePage.phone || business.phone || '');
    setContactWhatsapp(activePage.whatsapp || business.whatsapp || '');
    setAddress(activePage.address || business.address || '');
    setGoogleMapsUrl(activePage.googleMapsUrl || '');
  }, [
    mode,
    activePage.id,
    activePage.wifiName,
    activePage.wifiPassword,
    activePage.wifiSecurity,
    activePage.title,
    activePage.email,
    activePage.phone,
    activePage.whatsapp,
    activePage.address,
    activePage.googleMapsUrl,
    business.name,
    business.email,
    business.phone,
    business.whatsapp,
    business.address,
  ]);

  const stagedStitchPagesRef = useRef(stagedStitchPages);
  stagedStitchPagesRef.current = stagedStitchPages;
  useEffect(() => {
    return () => {
      stagedStitchPagesRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  const menuImages: QRBusinessPhoto[] = useMemo(
    () => (Array.isArray(activePage.menuImages) ? activePage.menuImages : []),
    [activePage.menuImages]
  );

  const [entitlements, setEntitlements] = useState(() => StorageService.getEntitlements());
  const [qrPerms, setQrPerms] = useState(() => ({
    upload: StorageService.hasCurrentActorQrPermission('uploadQrPhotosAndItems'),
    edit: StorageService.hasCurrentActorQrPermission('editQrPhotosAndItems'),
    del: StorageService.hasCurrentActorQrPermission('deleteQrPhotosAndItems'),
  }));
  useEffect(() => {
    const refreshPlanAndPerms = () => {
      setEntitlements(StorageService.getEntitlements());
      setQrPerms({
        upload: StorageService.hasCurrentActorQrPermission('uploadQrPhotosAndItems'),
        edit: StorageService.hasCurrentActorQrPermission('editQrPhotosAndItems'),
        del: StorageService.hasCurrentActorQrPermission('deleteQrPhotosAndItems'),
      });
    };
    window.addEventListener('brivu_subscription_changed', refreshPlanAndPerms);
    window.addEventListener('brivu_auth_changed', refreshPlanAndPerms);
    window.addEventListener('brivu_data_refreshed', refreshPlanAndPerms);
    window.addEventListener('storage', refreshPlanAndPerms);
    return () => {
      window.removeEventListener('brivu_subscription_changed', refreshPlanAndPerms);
      window.removeEventListener('brivu_auth_changed', refreshPlanAndPerms);
      window.removeEventListener('brivu_data_refreshed', refreshPlanAndPerms);
      window.removeEventListener('storage', refreshPlanAndPerms);
    };
  }, []);
  const canUploadQr = qrPerms.upload;
  const canEditQr = qrPerms.edit;
  const canDeleteQr = qrPerms.del;
  const maxMenuImages = entitlements.maxMenuImages;

  const totalMenuPhotoCount = useMemo(
    () => countMenuImagePhotos(menuImages),
    [menuImages]
  );
  const remainingMenuSlots = Math.max(0, maxMenuImages - totalMenuPhotoCount);
  const maxStitchBatch = Math.min(5, remainingMenuSlots);

  useEffect(() => {
    if (stagedStitchPages.length > maxStitchBatch) {
      setStagedStitchPages((prev) => {
        if (prev.length <= maxStitchBatch) return prev;
        prev.slice(maxStitchBatch).forEach((p) => URL.revokeObjectURL(p.previewUrl));
        return prev.slice(0, maxStitchBatch);
      });
    }
  }, [maxStitchBatch, stagedStitchPages.length]);

  const activeMenuImage: QRBusinessPhoto | undefined = useMemo(() => {
    if (menuImages.length === 0) return undefined;
    if (selectedMenuImgId) {
      const found = menuImages.find((img) => img.id === selectedMenuImgId);
      if (found) return found;
    }
    return (
      menuImages.find((img) => img.badge === 'active') ||
      menuImages.find((img) => /^https?:\/\//i.test(img.url)) ||
      menuImages[0]
    );
  }, [menuImages, selectedMenuImgId]);

  const PUBLIC_QR_BASE_URL = 'https://briivu.com';

  const resolvePublicImageUrl = (rawUrl?: string): string => {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed
        .replace(/^https?:\/\/brivu\.shapesmm7\.workers\.dev(?=\/|$)/i, PUBLIC_QR_BASE_URL)
        .replace(/^https?:\/\/brivu\.shapesmm\.com(?=\/|$)/i, PUBLIC_QR_BASE_URL);
    }
    if (trimmed.startsWith('/api/files/')) {
      return `${PUBLIC_QR_BASE_URL}${trimmed}`;
    }
    return '';
  };

  const configuredWorkerUrl = (CloudflareService.getConfig().workerUrl || '').trim();
  const workerBaseUrl = (
    !configuredWorkerUrl ||
    configuredWorkerUrl.includes('localhost') ||
    configuredWorkerUrl.includes('127.0.0.1') ||
    configuredWorkerUrl.includes('brivu.shapesmm7.workers.dev') ||
    configuredWorkerUrl.includes('brivu.shapesmm.com') ||
    configuredWorkerUrl.includes('briivu.com') ||
    configuredWorkerUrl.includes('.workers.dev')
      ? PUBLIC_QR_BASE_URL
      : configuredWorkerUrl
  ).replace(/\/+$/, '');
  const resolvedAuthEmail = (CloudflareService.getUserEmail() || _ownerEmail || '')
    .toLowerCase()
    .trim();
  const hasAuthenticatedEmail = Boolean(
    resolvedAuthEmail && resolvedAuthEmail.includes('@') && !resolvedAuthEmail.startsWith('brivu-usr-')
  );
  const cleanMenuOwnerKey =
    String(activePage.id || 'page')
      .replace(/[^a-zA-Z0-9_.-]/g, '')
      .slice(0, 64) || 'page';

  const defaultMenuImageUrl = useMemo(() => {
    const expectedKey = hasAuthenticatedEmail
      ? `users/${encodeURIComponent(resolvedAuthEmail)}/menu/menu_main.webp`
      : `menu-public/${cleanMenuOwnerKey}/menu_main.webp`;
    return `${workerBaseUrl}/api/files/${expectedKey}`;
  }, [workerBaseUrl, hasAuthenticatedEmail, resolvedAuthEmail, cleanMenuOwnerKey]);

  const hostedMenuImageUrl = resolvePublicImageUrl(activeMenuImage?.url);
  const hasHostedMenuImage = Boolean(hostedMenuImageUrl);

  const effectiveWifiSsid = useMemo(
    () => (wifiName || '').trim() || (activePage.title || business.name || 'Hotel_Guest_WiFi').trim(),
    [wifiName, activePage.title, business.name]
  );

  // Compute the QR payload based on active mode (never opening Cloudflare hosted HTML pages)
  const qrPayload = useMemo(() => {
    if (mode === 'menu') {
      const baseMenuUrl = hostedMenuImageUrl || defaultMenuImageUrl;
      const ver = activeMenuImage?.version;
      if (ver && hostedMenuImageUrl) {
        return `${baseMenuUrl}${baseMenuUrl.includes('?') ? '&' : '?'}v=${ver}`;
      }
      return baseMenuUrl;
    }

    if (mode === 'wifi') {
      const pass = wifiSecurity === 'nopass' ? '' : (wifiPassword || '').trim();
      const sec = wifiSecurity === 'nopass' ? 'nopass' : wifiSecurity;
      return `WIFI:T:${sec};S:${escapeWifiField(effectiveWifiSsid)};P:${escapeWifiField(pass)};;`;
    }

    if (mode === 'contacts') {
      const fn = (contactName || business.name || activePage.title || 'Contact').trim();
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${escapeVCardField(fn)}`,
        `ORG:${escapeVCardField(fn)}`,
      ];
      if (contactPhone.trim()) lines.push(`TEL;TYPE=CELL,VOICE:${contactPhone.trim()}`);
      if (contactWhatsapp.trim() && contactWhatsapp.trim() !== contactPhone.trim()) {
        lines.push(`TEL;TYPE=WORK,MSG:${contactWhatsapp.trim()}`);
      }
      if (contactEmail.trim()) lines.push(`EMAIL;TYPE=INTERNET:${contactEmail.trim()}`);
      if (address.trim()) lines.push(`ADR;TYPE=WORK:;;${escapeVCardField(address.trim())};;;;`);
      if (business.website?.trim()) lines.push(`URL:${business.website.trim()}`);
      lines.push('END:VCARD');
      return lines.join('\n');
    }

    // Location
    const rawMaps = (googleMapsUrl || '').trim();
    if (rawMaps) {
      return /^https?:\/\//i.test(rawMaps) ? rawMaps : `https://${rawMaps}`;
    }
    const queryLoc = (address || activePage.title || business.name || '').trim();
    if (!queryLoc) return '';
    return `https://maps.google.com/?q=${encodeURIComponent(queryLoc)}`;
  }, [
    mode,
    hostedMenuImageUrl,
    defaultMenuImageUrl,
    activeMenuImage?.version,
    effectiveWifiSsid,
    activePage.title,
    wifiPassword,
    wifiSecurity,
    contactName,
    contactEmail,
    contactPhone,
    contactWhatsapp,
    address,
    googleMapsUrl,
    business.name,
    business.website,
  ]);

  const activeDarkColor = activePage.qrDarkColor || '#0f172a';
  const activeLightColor = activePage.qrLightColor || '#ffffff';
  const activeEyeColor = activePage.qrEyeColor || activeDarkColor;
  const activeBoxBgColor = activePage.qrBoxBgColor || '#ffffff';
  const activeBoxBorderColor = activePage.qrBoxBorderColor || '#e2e8f0';

  // Generate QR image whenever payload or colors change
  useEffect(() => {
    if (!qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRHostingService.generateQrCodeDataUrl(qrPayload, {
      width: 600,
      margin: 1.5,
      color: {
        dark: activeDarkColor,
        light: activeLightColor,
        eyeColor: activeEyeColor,
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('[QrQuickSections] QR generation error:', err));
  }, [qrPayload, activeDarkColor, activeLightColor, activeEyeColor]);

  const extractR2KeyFromUrl = (rawUrl?: string): string | undefined => {
    if (!rawUrl || !rawUrl.includes('/api/files/')) return undefined;
    const rawPart = rawUrl.split('/api/files/')[1]?.split('?')[0]?.split('#')[0];
    if (!rawPart) return undefined;
    try {
      return decodeURIComponent(rawPart);
    } catch {
      return rawPart;
    }
  };

  const normalizeR2KeyForCompare = (raw?: string): string => {
    if (!raw) return '';
    let decoded = raw.trim();
    try {
      decoded = decodeURIComponent(decoded);
    } catch {}
    return decoded.replace(/%40/gi, '@').toLowerCase().trim();
  };

  const extractMenuSlotIdFromKey = (key?: string): string | undefined => {
    if (!key) return undefined;
    if (!key.includes('/menu/') && !key.startsWith('menu-public/')) return undefined;
    const lastPart = key.split('/').pop() || '';
    const cleanSlot = lastPart.replace(/\.(webp|png|jpe?g|gif)$/i, '').trim();
    return cleanSlot || undefined;
  };

  const getMenuPreviewSrc = (img: QRBusinessPhoto): string => {
    const bust = previewCacheBust[img.id] || img.version;
    if (!bust || !/^https?:\/\//i.test(img.url)) return img.url;
    return `${img.url}${img.url.includes('?') ? '&' : '?'}v=${bust}`;
  };

  const getMenuPageThumbSrc = (img: QRBusinessPhoto, pageUrl: string, pageIndex: number): string => {
    const bust = pageCacheBust[`${img.id}:${pageIndex}`] || previewCacheBust[img.id] || img.version;
    if (!bust || !/^https?:\/\//i.test(pageUrl)) return pageUrl;
    return `${pageUrl}${pageUrl.includes('?') ? '&' : '?'}v=${bust}`;
  };

  // Lazily recover individual pages from already-uploaded legacy combined ("N-in-1 Page") entries
  useEffect(() => {
    if (mode !== 'menu' || menuImages.length === 0) return;
    let cancelled = false;

    const recoverLegacyPages = async () => {
      for (const img of menuImages) {
        const expectedCount = getMenuImagePhotoCount(img);
        if (
          expectedCount >= 2 &&
          (!Array.isArray(img.pageUrls) || img.pageUrls.length === 0) &&
          !recoveredLegacyIdsRef.current.has(img.id)
        ) {
          recoveredLegacyIdsRef.current.add(img.id);
          const srcUrl = img.version && /^https?:\/\//i.test(img.url)
            ? `${img.url}${img.url.includes('?') ? '&' : '?'}v=${img.version}`
            : img.url;
          const pages = await splitStitchedMenuImage(srcUrl, expectedCount);
          if (cancelled) return;
          if (pages && pages.length === expectedCount) {
            const currentList = Array.isArray(activePage.menuImages) ? activePage.menuImages : menuImages;
            const nextList = currentList.map((m) =>
              m.id === img.id ? { ...m, pageCount: expectedCount, pageUrls: pages } : m
            );
            onUpdatePage({ menuImages: nextList }, false, true);
          }
        }
      }
    };

    recoverLegacyPages();
    return () => {
      cancelled = true;
    };
  }, [mode, menuImages, activePage.menuImages, onUpdatePage]);

  const handleSelectActiveMenuImage = (imgId: string) => {
    setSelectedMenuImgId(imgId);
    if (menuImages.length > 1 && canEditQr) {
      const updated = menuImages.map((m) => ({
        ...m,
        badge: m.id === imgId ? 'active' : undefined,
      }));
      onUpdatePage({ menuImages: updated }, true);
    }
  };

  // Upload one or more Hotel Menu Images directly to online image hosting so QR encodes the image URL itself
  const handleMenuImagesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canUploadQr) {
      showToast('You do not have permission to upload QR photos or items.');
      e.target.value = '';
      return;
    }
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0) return;

    const remainingSlots = maxMenuImages - totalMenuPhotoCount;
    if (remainingSlots <= 0) {
      showToast(
        isHotelMenuMode
          ? `Limit reached: Maximum ${maxMenuImages} menu photos allowed on your plan. Delete or replace an existing menu photo.`
          : `Limit reached: Maximum ${maxMenuImages} images allowed on your plan. Delete or replace an existing image.`
      );
      e.target.value = '';
      return;
    }

    const filesToProcess = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      showToast(
        isHotelMenuMode
          ? `Only ${remainingSlots} more menu photo${remainingSlots === 1 ? '' : 's'} allowed (Max ${maxMenuImages}).`
          : `Only ${remainingSlots} more image${remainingSlots === 1 ? '' : 's'} allowed (Max ${maxMenuImages}).`
      );
    }

    setIsUploadingMenu(true);
    const newlyUploaded: QRBusinessPhoto[] = [];
    let lastUploadError = '';
    const uploadTs = Date.now();

    try {
      for (let i = 0; i < filesToProcess.length; i++) {
        const file = filesToProcess[i];
        let imageUrl = '';
        const slotId =
          menuImages.length === 0 && i === 0
            ? 'menu_main'
            : `menu_${uploadTs}_${i}`;

        try {
          const uploadRes = await CloudflareService.uploadFile({
            data: file,
            filename: `${slotId}.webp`,
            mimeType: file.type || 'image/jpeg',
            folder: 'menu',
            force: true,
            slotId,
            ownerKey: activePage.id,
          });
          if (uploadRes.success && uploadRes.url) {
            imageUrl = resolvePublicImageUrl(uploadRes.url) || uploadRes.url;
          } else if (uploadRes.requiresSubscription) {
            lastUploadError =
              uploadRes.message ||
              (isHotelMenuMode
                ? 'Subscribe to Basic to upload menu photos.'
                : 'Subscribe to Basic to upload images.');
            showToast(lastUploadError);
            break;
          } else if (uploadRes.message) {
            lastUploadError = uploadRes.message;
          }
        } catch (err: any) {
          lastUploadError = err?.message || 'Upload failed';
        }

        if (!imageUrl) {
          imageUrl = await compressImageFile(file, {
            maxDimension: 1400,
            mimeType: 'image/webp',
            maxBytes: 320 * 1024,
          });
        }

        if (imageUrl) {
          const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
          newlyUploaded.push({
            id: `menu-img-${uploadTs}-${i}`,
            url: imageUrl,
            title:
              cleanName ||
              `${isHotelMenuMode ? 'Menu Page' : 'Image'} ${menuImages.length + newlyUploaded.length + 1}`,
            version: uploadTs,
          });
        }
      }

      if (newlyUploaded.length > 0) {
        newlyUploaded.forEach((img) => img.url && StorageService.unmarkQrAssetDeleted(img.url));
        const lastUploadedId = newlyUploaded[newlyUploaded.length - 1].id;
        const updatedList = [...menuImages, ...newlyUploaded].map((m) => ({
          ...m,
          badge: m.id === lastUploadedId ? 'active' : undefined,
        }));
        const updatedPage: QRCodeHostedPage = {
          ...activePage,
          menuImages: updatedList,
          email: resolvedAuthEmail || activePage.email,
          userEmail: resolvedAuthEmail || activePage.userEmail,
          updatedAt: new Date().toISOString(),
        };
        onUpdatePage({ menuImages: updatedList }, false, true);
        setSelectedMenuImgId(lastUploadedId);
        setPreviewCacheBust((prev) => ({
          ...prev,
          ...Object.fromEntries(newlyUploaded.map((img) => [img.id, uploadTs])),
        }));
        const hasPublicLink = newlyUploaded.some((img) => /^https?:\/\//i.test(img.url));
        if (hasPublicLink) {
          await Promise.allSettled([
            CloudflareService.saveSingleQrPage(updatedPage, resolvedAuthEmail || undefined, { immediate: true }),
            CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
          ]);
          showToast(
            newlyUploaded.length === 1
              ? (isHotelMenuMode ? 'Menu photo hosted & direct image QR ready!' : 'Image hosted & direct image QR ready!')
              : (isHotelMenuMode ? `${newlyUploaded.length} menu photos hosted!` : `${newlyUploaded.length} images hosted!`)
          );
        } else {
          const isAuthErr = /auth|sign in|logged/i.test(lastUploadError);
          showToast(
            isAuthErr
              ? `Sign in with Google at the top bar to host & get your ${isHotelMenuMode ? 'menu ' : ''}image QR link.`
              : lastUploadError || 'Saved locally. Connect to internet & tap Host Online to get QR link.'
          );
        }
      }
    } catch (err) {
      console.error('Menu image upload failed:', err);
      showToast('Could not process the selected image. Please try again.');
    } finally {
      setIsUploadingMenu(false);
      e.target.value = '';
    }
  };

  // Stage 2–5 menu photos locally before stitching into ONE scrollable WebP page
  const handleSelectStitchPages = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canUploadQr) {
      showToast('You do not have permission to upload QR photos or items.');
      e.target.value = '';
      return;
    }
    const files = Array.from(e.target.files || []) as File[];
    e.target.value = '';
    if (files.length === 0) return;

    if (remainingMenuSlots <= 0) {
      showToast(
        isHotelMenuMode
          ? `Limit reached: Maximum ${maxMenuImages} menu photos allowed on your plan. Delete or replace an existing menu photo below.`
          : `Limit reached: Maximum ${maxMenuImages} images allowed on your plan. Delete or replace an existing image below.`
      );
      return;
    }

    const remaining = Math.max(0, maxStitchBatch - stagedStitchPages.length);
    if (remaining <= 0) {
      showToast(
        `Up to ${maxStitchBatch} photos can be combined on 1 page (${totalMenuPhotoCount}/${maxMenuImages} used).`
      );
      return;
    }

    const accepted = files.slice(0, remaining);
    if (files.length > remaining) {
      showToast(`Only ${remaining} more photo${remaining === 1 ? '' : 's'} can be added to this stitched page.`);
    }

    const baseTs = Date.now();
    const added = accepted.map((file, idx) => ({
      id: `stitch-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || `Page ${stagedStitchPages.length + idx + 1}`,
    }));
    setStagedStitchPages((prev) => [...prev, ...added].slice(0, maxStitchBatch));
  };

  const handleMoveStagedPage = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= stagedStitchPages.length) return;
    setStagedStitchPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, item);
      return copy;
    });
  };

  const handleRemoveStagedPage = (id: string) => {
    setStagedStitchPages((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleClearStagedPages = () => {
    stagedStitchPages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setStagedStitchPages([]);
    setStitchMenuTitle('');
  };

  const fetchImageAsBlob = async (src: string): Promise<Blob> => {
    if (!src) throw new Error('Missing page image');
    if (src.startsWith('data:')) {
      const res = await fetch(src);
      return res.blob();
    }
    const sep = src.includes('?') ? '&' : '?';
    const bustedUrl = `${src}${sep}v=${Date.now()}`;
    try {
      const res = await fetch(bustedUrl, { mode: 'cors', cache: 'no-store' });
      if (res.ok) {
        return await res.blob();
      }
    } catch {
      // Fallback to canvas load below
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('Failed to encode image'))),
          'image/webp',
          0.9
        );
      };
      img.onerror = () => reject(new Error('Could not load existing page image'));
      img.src = bustedUrl;
    });
  };

  const handleStitchAndUploadMenu = async () => {
    if (!canUploadQr) {
      showToast('You do not have permission to upload QR photos or items.');
      return;
    }
    if (stagedStitchPages.length === 0) {
      showToast(`Select 2 to ${maxStitchBatch} ${isHotelMenuMode ? 'menu ' : ''}photos first.`);
      return;
    }
    const pageCount = stagedStitchPages.length;
    if (totalMenuPhotoCount >= maxMenuImages || pageCount > remainingMenuSlots) {
      showToast(
        totalMenuPhotoCount >= maxMenuImages
          ? (isHotelMenuMode
              ? `Limit reached: Maximum ${maxMenuImages} menu photos allowed. Delete or replace an existing menu photo below.`
              : `Limit reached: Maximum ${maxMenuImages} images allowed. Delete or replace an existing image below.`)
          : `Only ${remainingMenuSlots} photo slot${remainingMenuSlots === 1 ? '' : 's'} remaining (Max ${maxMenuImages} total).`
      );
      return;
    }

    setIsUploadingMenu(true);
    const uploadTs = Date.now();
    const isCombined = pageCount >= 2;

    try {
      const slotId =
        menuImages.length === 0
          ? 'menu_main'
          : `${isCombined ? 'menu_stitched' : 'menu'}_${uploadTs}`;

      let uploadData: Blob | File | string = stagedStitchPages[0].file;
      let uploadMime = stagedStitchPages[0].file.type || 'image/jpeg';
      let fallbackDataUri = '';
      let sizeKb = 0;
      let compressedPages: Array<{ dataUri: string; blob: Blob; mimeType: string }> = [];

      if (isCombined) {
        compressedPages = await Promise.all(
          stagedStitchPages.map((p) =>
            compressImageToWebP(p.file, {
              maxDimension: 1100,
              quality: 0.84,
              mimeType: 'image/webp',
              maxBytes: 220 * 1024,
            })
          )
        );
        const stitched = await stitchMenuImagesToSingleWebP(
          compressedPages.map((p) => p.blob)
        );
        uploadData = stitched.blob;
        uploadMime = stitched.mimeType;
        fallbackDataUri = stitched.dataUri;
        sizeKb = Math.round(stitched.sizeBytes / 1024);
      }

      let imageUrl = '';
      let lastUploadError = '';

      try {
        const uploadRes = await CloudflareService.uploadFile({
          data: uploadData,
          filename: `${slotId}.webp`,
          mimeType: uploadMime,
          folder: 'menu',
          force: true,
          slotId,
          ownerKey: activePage.id,
          skipOptimization: isCombined,
        });
        if (uploadRes.success && uploadRes.url) {
          imageUrl = resolvePublicImageUrl(uploadRes.url) || uploadRes.url;
        } else if (uploadRes.requiresSubscription) {
          lastUploadError =
            uploadRes.message ||
            (isHotelMenuMode
              ? 'Subscribe to Basic to upload menu photos.'
              : 'Subscribe to Basic to upload images.');
          showToast(lastUploadError);
          setIsUploadingMenu(false);
          return;
        } else if (uploadRes.message) {
          lastUploadError = uploadRes.message;
        }
      } catch (err: any) {
        lastUploadError = err?.message || 'Upload failed';
      }

      let pageUrls: string[] | undefined;
      if (isCombined && compressedPages.length === pageCount) {
        if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
          const uploadedPages = await Promise.all(
            compressedPages.map(async (cp, idx) => {
              try {
                const pageSlotId = `${slotId}_p${idx}`;
                const pRes = await CloudflareService.uploadFile({
                  data: cp.blob,
                  filename: `${pageSlotId}.webp`,
                  mimeType: cp.mimeType || 'image/webp',
                  folder: 'menu',
                  force: true,
                  slotId: pageSlotId,
                  ownerKey: activePage.id,
                  skipOptimization: true,
                });
                if (pRes.success && pRes.url) {
                  const resolvedPageUrl = resolvePublicImageUrl(pRes.url) || pRes.url;
                  StorageService.unmarkQrAssetDeleted(resolvedPageUrl);
                  return resolvedPageUrl;
                }
              } catch {
                // Keep compressed dataUri fallback so per-page replace still works offline
              }
              return cp.dataUri;
            })
          );
          pageUrls = uploadedPages;
        } else {
          pageUrls = compressedPages.map((cp) => cp.dataUri);
        }
      }

      if (!imageUrl) {
        if (fallbackDataUri) {
          imageUrl = fallbackDataUri;
        } else {
          imageUrl = await compressImageFile(stagedStitchPages[0].file, {
            maxDimension: 1400,
            mimeType: 'image/webp',
            maxBytes: 320 * 1024,
          });
        }
      }

      if (imageUrl) {
        StorageService.unmarkQrAssetDeleted(imageUrl);
        const newId = `menu-img-${uploadTs}`;
        const defaultTitle = isCombined
          ? `${isHotelMenuMode ? 'Full Menu' : 'Combined Images'} (${pageCount} Pages)`
          : stagedStitchPages[0].name || `${isHotelMenuMode ? 'Menu Page' : 'Image'} ${menuImages.length + 1}`;
        const newEntry: QRBusinessPhoto = {
          id: newId,
          url: imageUrl,
          title: stitchMenuTitle.trim() || defaultTitle,
          category: isCombined ? `${pageCount}-in-1 Page` : undefined,
          pageCount: isCombined ? pageCount : undefined,
          pageUrls,
          version: uploadTs,
          badge: 'active',
        };
        const updatedList = [
          ...menuImages.map((m) => ({ ...m, badge: undefined })),
          newEntry,
        ];

        const updatedPage: QRCodeHostedPage = {
          ...activePage,
          menuImages: updatedList,
          email: resolvedAuthEmail || activePage.email,
          userEmail: resolvedAuthEmail || activePage.userEmail,
          updatedAt: new Date().toISOString(),
        };

        onUpdatePage({ menuImages: updatedList }, false, true);
        setSelectedMenuImgId(newId);
        setPreviewCacheBust((prev) => ({ ...prev, [newId]: uploadTs }));
        handleClearStagedPages();

        const hasPublicLink = /^https?:\/\//i.test(imageUrl);
        if (hasPublicLink) {
          await Promise.allSettled([
            CloudflareService.saveSingleQrPage(updatedPage, resolvedAuthEmail || undefined, { immediate: true }),
            CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
          ]);
          showToast(
            isCombined
              ? `${pageCount} pages stitched (${sizeKb} KB) & hosted on 1 QR link!`
              : (isHotelMenuMode ? 'Menu photo hosted & direct image QR ready!' : 'Image hosted & direct image QR ready!')
          );
        } else {
          const isAuthErr = /auth|sign in|logged/i.test(lastUploadError);
          showToast(
            isAuthErr
              ? 'Stitched locally! Sign in with Google at top bar to host & get your QR link.'
              : lastUploadError || 'Stitched locally. Connect to internet & tap Host Photo Online.'
          );
        }
      }
    } catch (err) {
      console.error('Stitch & upload failed:', err);
      showToast('Could not combine selected photos. Please try smaller images or fewer pages.');
    } finally {
      setIsUploadingMenu(false);
    }
  };

  // Replace ONE individual page inside a combined multi-page card, re-stitch, and keep the exact same QR link
  const handleReplaceStitchedPageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditQr) {
      showToast('You do not have permission to edit or replace QR photos.');
      e.target.value = '';
      replacingPageTargetRef.current = null;
      return;
    }
    const file = e.target.files?.[0];
    const targetInfo = replacingPageTargetRef.current;
    e.target.value = '';
    if (!file || !targetInfo) return;

    const { photo: targetImg, pageIndex } = targetInfo;
    const currentPages = Array.isArray(targetImg.pageUrls) ? targetImg.pageUrls : [];
    if (pageIndex < 0 || pageIndex >= currentPages.length) {
      replacingPageTargetRef.current = null;
      return;
    }

    const pageOpKey = `${targetImg.id}:${pageIndex}`;
    setReuploadingPageKey(pageOpKey);
    setReuploadingId(targetImg.id);

    try {
      const compressedNew = await compressImageToWebP(file, {
        maxDimension: 1100,
        quality: 0.84,
        mimeType: 'image/webp',
        maxBytes: 220 * 1024,
      });

      const pageBlobs = await Promise.all(
        currentPages.map((pUrl, idx) =>
          idx === pageIndex ? Promise.resolve(compressedNew.blob) : fetchImageAsBlob(pUrl)
        )
      );

      const reStitched = await stitchMenuImagesToSingleWebP(pageBlobs);
      const replaceTs = Date.now();
      const isHostedMain =
        Boolean(targetImg.url) &&
        (/^https?:\/\//i.test(targetImg.url) || targetImg.url.includes('/api/files/'));

      let nextMainUrl = reStitched.dataUri;
      const nextPageUrls = [...currentPages];
      nextPageUrls[pageIndex] = compressedNew.dataUri;
      let sameKey = true;

      if (isHostedMain) {
        const existingMainKey = extractR2KeyFromUrl(targetImg.url);
        const mainSlotId = extractMenuSlotIdFromKey(existingMainKey) || targetImg.id || 'menu_main';
        const existingPageUrl = currentPages[pageIndex] || '';
        const existingPageKey = extractR2KeyFromUrl(existingPageUrl);
        const pageSlotId = extractMenuSlotIdFromKey(existingPageKey) || `${mainSlotId}_p${pageIndex}`;

        const [mainRes, pageRes] = await Promise.all([
          CloudflareService.uploadFile({
            data: reStitched.blob,
            filename: `${mainSlotId}.webp`,
            mimeType: reStitched.mimeType || 'image/webp',
            folder: 'menu',
            force: true,
            customKey: existingMainKey,
            slotId: mainSlotId,
            ownerKey: activePage.id,
            skipOptimization: true,
          }),
          CloudflareService.uploadFile({
            data: compressedNew.blob,
            filename: `${pageSlotId}.webp`,
            mimeType: compressedNew.mimeType || 'image/webp',
            folder: 'menu',
            force: true,
            customKey: existingPageKey,
            slotId: pageSlotId,
            ownerKey: activePage.id,
            skipOptimization: true,
          }),
        ]);

        if (!mainRes.success || !mainRes.url) {
          const isAuthErr = /auth|sign in|logged/i.test(mainRes.message || '');
          showToast(
            isAuthErr
              ? `Sign in with Google at the top bar to replace Page ${pageIndex + 1} on your live QR.`
              : mainRes.message || `Could not replace Page ${pageIndex + 1}. Check internet connection.`
          );
          return;
        }

        const returnedUrl = resolvePublicImageUrl(mainRes.url) || mainRes.url;
        const returnedKey = mainRes.key || extractR2KeyFromUrl(returnedUrl);
        sameKey =
          Boolean(existingMainKey && returnedKey) &&
          normalizeR2KeyForCompare(existingMainKey) === normalizeR2KeyForCompare(returnedKey);

        if (!sameKey && targetImg.url && (/^https?:\/\//i.test(targetImg.url) || targetImg.url.includes('/api/files/'))) {
          StorageService.markQrAssetDeleted(targetImg.url);
          await CloudflareService.deleteFile(targetImg.url).catch(() => {});
        }

        nextMainUrl = sameKey ? targetImg.url : returnedUrl;
        StorageService.unmarkQrAssetDeleted(nextMainUrl);

        if (pageRes.success && pageRes.url) {
          const resolvedPageUrl = resolvePublicImageUrl(pageRes.url) || pageRes.url;
          const returnedPageKey = pageRes.key || extractR2KeyFromUrl(resolvedPageUrl);
          const samePageKey =
            Boolean(existingPageKey && returnedPageKey) &&
            normalizeR2KeyForCompare(existingPageKey) === normalizeR2KeyForCompare(returnedPageKey);
          nextPageUrls[pageIndex] = samePageKey && existingPageUrl ? existingPageUrl : resolvedPageUrl;
          StorageService.unmarkQrAssetDeleted(nextPageUrls[pageIndex]);
        }
      }

      const updated = menuImages.map((m) =>
        m.id === targetImg.id
          ? {
              ...m,
              url: nextMainUrl,
              pageCount: nextPageUrls.length,
              pageUrls: nextPageUrls,
              version: replaceTs,
              badge: 'active',
            }
          : {
              ...m,
              badge: undefined,
            }
      );

      const updatedPage: QRCodeHostedPage = {
        ...activePage,
        menuImages: updated,
        email: resolvedAuthEmail || activePage.email,
        userEmail: resolvedAuthEmail || activePage.userEmail,
        updatedAt: new Date().toISOString(),
      };

      onUpdatePage({ menuImages: updated }, false, true);
      setSelectedMenuImgId(targetImg.id);
      setPreviewCacheBust((prev) => ({ ...prev, [targetImg.id]: replaceTs }));
      setPageCacheBust((prev) => ({ ...prev, [pageOpKey]: replaceTs }));

      if (isHostedMain) {
        await Promise.allSettled([
          CloudflareService.saveSingleQrPage(updatedPage, resolvedAuthEmail || undefined, { immediate: true }),
          CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
        ]);
        showToast(
          sameKey
            ? `Page ${pageIndex + 1} replaced! Your QR code & link stayed the same.`
            : `Page ${pageIndex + 1} replaced & menu updated!`
        );
      } else {
        showToast(`Page ${pageIndex + 1} replaced locally!`);
      }
    } catch (err) {
      console.error('Replace individual page failed:', err);
      showToast(`Could not replace Page ${pageIndex + 1}. Please check internet connection and try again.`);
    } finally {
      setReuploadingPageKey(null);
      setReuploadingId(null);
      replacingPageTargetRef.current = null;
    }
  };

  // Replace an existing menu photo: deletes old photo (or overwrites exact slot) & shows new photo immediately
  const handleReplaceMenuImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditQr) {
      showToast('You do not have permission to edit or replace QR photos.');
      e.target.value = '';
      replacingTargetRef.current = null;
      return;
    }
    const file = e.target.files?.[0];
    const targetImg = replacingTargetRef.current;
    e.target.value = '';
    if (!file || !targetImg) return;

    setReuploadingId(targetImg.id);
    try {
      const existingKey = extractR2KeyFromUrl(targetImg.url);
      const slotId = extractMenuSlotIdFromKey(existingKey) || 'menu_main';

      const uploadRes = await CloudflareService.uploadFile({
        data: file,
        filename: `${slotId}.webp`,
        mimeType: file.type || 'image/jpeg',
        folder: 'menu',
        force: true,
        customKey: existingKey,
        slotId,
        ownerKey: activePage.id,
      });

      if (uploadRes.success && uploadRes.url) {
        const returnedUrl = resolvePublicImageUrl(uploadRes.url) || uploadRes.url;
        const returnedKey = uploadRes.key || extractR2KeyFromUrl(returnedUrl);
        const sameKey =
          Boolean(existingKey && returnedKey) &&
          normalizeR2KeyForCompare(existingKey) === normalizeR2KeyForCompare(returnedKey);

        // If the replacement landed on a different R2 key (or legacy path), delete the old photo from R2/D1 immediately
        if (!sameKey && targetImg.url && (/^https?:\/\//i.test(targetImg.url) || targetImg.url.includes('/api/files/'))) {
          StorageService.markQrAssetDeleted(targetImg.url);
          await CloudflareService.deleteFile(targetImg.url).catch(() => {});
        }

        // Clean up any individual sub-pages if a combined multi-page entry was replaced with a single photo
        if (Array.isArray(targetImg.pageUrls)) {
          await Promise.allSettled(
            targetImg.pageUrls.map(async (pUrl) => {
              if (pUrl && (/^https?:\/\//i.test(pUrl) || pUrl.includes('/api/files/'))) {
                StorageService.markQrAssetDeleted(pUrl);
                await CloudflareService.deleteFile(pUrl).catch(() => {});
              }
            })
          );
        }

        const newPublicUrl = sameKey ? targetImg.url : returnedUrl;
        StorageService.unmarkQrAssetDeleted(newPublicUrl);
        const replaceTs = Date.now();
        const updated = menuImages.map((m) =>
          m.id === targetImg.id
            ? {
                ...m,
                url: newPublicUrl,
                category: undefined,
                pageCount: undefined,
                pageUrls: undefined,
                version: replaceTs,
                badge: 'active',
              }
            : {
                ...m,
                badge: undefined,
              }
        );
        const updatedPage: QRCodeHostedPage = {
          ...activePage,
          menuImages: updated,
          email: resolvedAuthEmail || activePage.email,
          userEmail: resolvedAuthEmail || activePage.userEmail,
          updatedAt: new Date().toISOString(),
        };

        onUpdatePage({ menuImages: updated }, false, true);
        setSelectedMenuImgId(targetImg.id);
        setPreviewCacheBust((prev) => ({ ...prev, [targetImg.id]: replaceTs }));
        await Promise.allSettled([
          CloudflareService.saveSingleQrPage(updatedPage, resolvedAuthEmail || undefined, { immediate: true }),
          CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
        ]);
        showToast(
          sameKey
            ? `${isHotelMenuMode ? 'Menu photo' : 'Image'} replaced! Your QR code & link stayed the same.`
            : `${isHotelMenuMode ? 'Menu photo' : 'Image'} replaced & old photo deleted!`
        );
      } else {
        const isAuthErr = /auth|sign in|logged/i.test(uploadRes.message || '');
        showToast(
          isAuthErr
            ? `Sign in with Google at the top bar to replace the hosted ${isHotelMenuMode ? 'menu photo' : 'image'}.`
            : uploadRes.message || `Could not replace ${isHotelMenuMode ? 'menu photo' : 'image'}. Check internet connection.`
        );
      }
    } catch {
      showToast(`Could not replace ${isHotelMenuMode ? 'menu photo' : 'image'}. Please try again.`);
    } finally {
      setReuploadingId(null);
      replacingTargetRef.current = null;
    }
  };

  const handleHostLocalMenuImageOnline = async (img: QRBusinessPhoto) => {
    if (!canUploadQr && !canEditQr) {
      showToast('You do not have permission to upload QR photos.');
      return;
    }
    if (!img.url || /^https?:\/\//i.test(img.url)) return;
    setReuploadingId(img.id);
    try {
      const isStitchedLocal = getMenuImagePhotoCount(img) >= 2 || Boolean(img.category && img.category.includes('in-1'));
      const slotId = img.id || 'menu_main';
      const uploadRes = await CloudflareService.uploadFile({
        data: img.url,
        filename: `${(img.title || 'menu').replace(/[^a-zA-Z0-9]/g, '_')}.webp`,
        mimeType: 'image/webp',
        folder: 'menu',
        force: true,
        slotId,
        ownerKey: activePage.id,
        skipOptimization: isStitchedLocal,
      });
      if (uploadRes.success && uploadRes.url) {
        const publicUrl = resolvePublicImageUrl(uploadRes.url) || uploadRes.url;
        StorageService.unmarkQrAssetDeleted(publicUrl);

        let hostedPageUrls = img.pageUrls;
        if (Array.isArray(img.pageUrls) && img.pageUrls.length > 0) {
          hostedPageUrls = await Promise.all(
            img.pageUrls.map(async (pUrl, idx) => {
              if (/^https?:\/\//i.test(pUrl)) return pUrl;
              try {
                const pageSlotId = `${slotId}_p${idx}`;
                const pRes = await CloudflareService.uploadFile({
                  data: pUrl,
                  filename: `${pageSlotId}.webp`,
                  mimeType: 'image/webp',
                  folder: 'menu',
                  force: true,
                  slotId: pageSlotId,
                  ownerKey: activePage.id,
                  skipOptimization: true,
                });
                if (pRes.success && pRes.url) {
                  const resolved = resolvePublicImageUrl(pRes.url) || pRes.url;
                  StorageService.unmarkQrAssetDeleted(resolved);
                  return resolved;
                }
              } catch {
                // Keep local URI fallback
              }
              return pUrl;
            })
          );
        }

        const hostTs = Date.now();
        const updated = menuImages.map((m) =>
          m.id === img.id
            ? { ...m, url: publicUrl, pageUrls: hostedPageUrls, version: hostTs, badge: 'active' }
            : { ...m, badge: undefined }
        );
        const updatedPage: QRCodeHostedPage = {
          ...activePage,
          menuImages: updated,
          email: resolvedAuthEmail || activePage.email,
          userEmail: resolvedAuthEmail || activePage.userEmail,
          updatedAt: new Date().toISOString(),
        };
        onUpdatePage({ menuImages: updated }, false, true);
        setSelectedMenuImgId(img.id);
        setPreviewCacheBust((prev) => ({ ...prev, [img.id]: hostTs }));
        await Promise.allSettled([
          CloudflareService.saveSingleQrPage(updatedPage, resolvedAuthEmail || undefined, { immediate: true }),
          CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
        ]);
        showToast(
          isHotelMenuMode
            ? 'Menu photo hosted online! Direct image QR is ready.'
            : 'Image hosted online! Direct image QR is ready.'
        );
      } else {
        const isAuthErr = /auth|sign in|logged/i.test(uploadRes.message || '');
        showToast(
          isAuthErr
            ? `Sign in with Google at the top bar to host & get your ${isHotelMenuMode ? 'menu ' : ''}image QR link.`
            : uploadRes.message || 'Connect to internet to host photo online.'
        );
      }
    } catch {
      showToast('Could not upload image. Please check internet connection.');
    } finally {
      setReuploadingId(null);
    }
  };

  const handleRenameMenuImage = (id: string, title: string) => {
    if (!canEditQr) return;
    const updated = menuImages.map((img) => (img.id === id ? { ...img, title } : img));
    onUpdatePage({ menuImages: updated }, false);
  };

  const handleSaveMenuImageTitle = () => {
    if (!canEditQr) {
      showToast('You do not have permission to edit QR details.');
      return;
    }
    onUpdatePage({ menuImages }, true);
    showToast(isHotelMenuMode ? 'Menu saved!' : 'Image saved!');
  };

  const handleDeleteMenuImage = (id: string) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR photos or items.');
      return;
    }
    const target = menuImages.find((img) => img.id === id);
    if (!target) return;
    setMenuImageToDelete(target);
  };

  const handleConfirmDeleteMenuImage = async () => {
    if (!canDeleteQr) {
      setMenuImageToDelete(null);
      showToast('You do not have permission to delete QR photos or items.');
      return;
    }
    if (!menuImageToDelete) return;
    const target = menuImageToDelete;
    const id = target.id;
    const targetUrl = target.url || '';
    const urlsToClean = [
      ...(targetUrl ? [targetUrl] : []),
      ...(Array.isArray(target.pageUrls) ? target.pageUrls : []),
    ].filter(Boolean);

    const remaining = menuImages.filter((img) => img.id !== id);
    urlsToClean.forEach((u) => {
      const stillUsedElsewhere = remaining.some(
        (img) => img.url === u || (Array.isArray(img.pageUrls) && img.pageUrls.includes(u))
      );
      if (!stillUsedElsewhere) {
        StorageService.markQrAssetDeleted(u);
      }
    });

    const updated = remaining.map((m, idx) => ({
      ...m,
      badge: idx === 0 ? 'active' : m.badge === 'active' ? undefined : m.badge,
    }));
    const updatedPage: QRCodeHostedPage = {
      ...activePage,
      menuImages: updated,
      email: resolvedAuthEmail || activePage.email,
      userEmail: resolvedAuthEmail || activePage.userEmail,
      updatedAt: new Date().toISOString(),
    };
    onUpdatePage({ menuImages: updated }, false, true);
    if (selectedMenuImgId === id) {
      setSelectedMenuImgId(updated[0]?.id || null);
    }
    setMenuImageToDelete(null);
    showToast(isHotelMenuMode ? 'Menu image deleted' : 'Image deleted');

    await Promise.allSettled(
      urlsToClean.map(async (u) => {
        if (/^https?:\/\//i.test(u) || u.includes('/api/files/')) {
          const stillUsedElsewhere = remaining.some(
            (img) => img.url === u || (Array.isArray(img.pageUrls) && img.pageUrls.includes(u))
          );
          if (!stillUsedElsewhere) {
            await CloudflareService.deleteFile(u).catch(() => {});
          }
        }
      })
    );
    await Promise.allSettled([
      CloudflareService.saveSingleQrPage(updatedPage, resolvedAuthEmail || undefined, { immediate: true }),
      CloudflareService.syncAllToCloudflare(undefined, { immediate: true }),
    ]);
  };

  const handleSaveWifi = () => {
    if (!canEditQr) {
      showToast('You do not have permission to edit QR details.');
      return;
    }
    onUpdatePage(
      {
        wifiName: wifiName.trim(),
        wifiPassword: wifiSecurity === 'nopass' ? '' : wifiPassword.trim(),
        wifiSecurity,
      },
      false
    );
    showToast('WiFi details saved!');
  };

  const handleSaveContacts = () => {
    if (!canEditQr) {
      showToast('You do not have permission to edit QR details.');
      return;
    }
    onUpdatePage(
      {
        title: contactName.trim() || activePage.title,
        email: contactEmail.trim(),
        phone: contactPhone.trim(),
        whatsapp: contactWhatsapp.trim(),
      },
      false
    );
    showToast('Email & contact details saved!');
  };

  const handleSaveLocation = () => {
    if (!canEditQr) {
      showToast('You do not have permission to edit QR details.');
      return;
    }
    onUpdatePage(
      {
        address: address.trim(),
        googleMapsUrl: googleMapsUrl.trim() || undefined,
      },
      false
    );
    showToast('Location saved!');
  };

  const handleUseCurrentGps = () => {
    if (!canEditQr) {
      showToast('You do not have permission to edit QR details.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('GPS location is not available on this device.');
      return;
    }
    setIsGettingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
        setGoogleMapsUrl(mapsUrl);
        onUpdatePage({ googleMapsUrl: mapsUrl, address: address.trim() }, false);
        setIsGettingGps(false);
        showToast('GPS location captured & saved!');
      },
      (err) => {
        setIsGettingGps(false);
        showToast(err?.message || 'Could not get GPS location. Please allow permission or paste link.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleDownloadQrPng = async () => {
    if (!qrDataUrl) {
      showToast('Generating QR code, please try again in a moment.');
      return;
    }
    const customQrName = qrLabel.trim();
    const bizName = (business.name || '').trim();
    const finalPngUrl = await QRHostingService.generateNamedQrPng({
      qrDataUrl,
      name: customQrName,
      businessName: customQrName && bizName && bizName !== customQrName ? bizName : undefined,
      boxBgColor: activeBoxBgColor,
      boxBorderColor: activeBoxBorderColor,
      darkColor: activeDarkColor,
      lightColor: activeLightColor,
      accentColor: activePage.accentColor || '#059669',
    });

    const defaultModeSlug = mode === 'menu' && !isHotelMenuMode ? 'image' : mode;
    const filename = `${(customQrName || defaultModeSlug).replace(/[^a-zA-Z0-9]/g, '_')}_QRCode.png`;
    const res = await saveFile({
      data: finalPngUrl,
      filename,
      mimeType: 'image/png',
      title: customQrName ? `${customQrName} QR Code` : 'QR Code',
      destination: 'photos',
    });
    if (res.success) {
      if (mode === 'menu' && !hasHostedMenuImage) {
        showToast(
          isHotelMenuMode
            ? 'QR downloaded! Upload your menu photo above so scanning opens your photo.'
            : 'QR downloaded! Upload your image above so scanning opens your photo.'
        );
      } else {
        showToast(res.message);
      }
    }
  };

  const handleCopyPayload = async () => {
    if (!qrPayload) return;
    try {
      await navigator.clipboard.writeText(qrPayload);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
      showToast('Copied to clipboard');
    } catch {
      showToast('Could not copy to clipboard');
    }
  };

  const handleShare = async () => {
    if (!qrPayload) return;
    const isUrl = /^https?:\/\//i.test(qrPayload);
    const shareTitle = qrLabel.trim() || `${activePage.title || business.name || 'Business'} ${mode.toUpperCase()}`;
    const res = await shareContent({
      title: shareTitle,
      text: isUrl ? `${shareTitle}:` : `${shareTitle}\n${qrPayload}`,
      url: isUrl ? qrPayload : undefined,
      dialogTitle: `Share ${shareTitle}`,
    });
    if (res.method === 'clipboard_copy') {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleDownloadTableStandPdf = async () => {
    if (!qrDataUrl) {
      showToast('Generating QR code, please try again in a moment.');
      return;
    }
    setIsGeneratingPdf(true);
    try {
      const bizName = business.name || StorageService.getProfile().name || '';
      const customName = tableNumberForPrint.trim() || qrLabel.trim() || undefined;

      let headline = 'Scan QR Code';
      let calloutText = 'SCAN WITH YOUR PHONE CAMERA';
      let urlOrHandleText: string | undefined = '';
      let description: string | undefined = '';

      if (mode === 'menu') {
        headline = '';
        calloutText = isHotelMenuMode ? 'SCAN TO VIEW OUR MENU' : 'SCAN TO VIEW IMAGE';
        urlOrHandleText = undefined;
        description = undefined;
      } else if (mode === 'wifi') {
        headline = '';
        calloutText = 'SCAN TO CONNECT TO WI-FI';
        urlOrHandleText = undefined;
        description = undefined;
      } else if (mode === 'contacts') {
        headline = '';
        calloutText = 'SCAN TO SAVE CONTACT DETAILS';
        urlOrHandleText = undefined;
        description = undefined;
      } else {
        headline = '';
        calloutText = 'SCAN FOR DIRECTIONS';
        urlOrHandleText = undefined;
        description = undefined;
      }

      const modeSlug = mode === 'menu' && !isHotelMenuMode ? 'image' : mode;
      const safeFilePrefix = (customName || `${bizName || 'Business'}_${modeSlug}`).replace(/[^a-zA-Z0-9]/g, '_');
      const res = await QRHostingService.downloadGenericTableStand({
        businessName: bizName,
        headline,
        qrNameOrTableNumber: customName,
        qrDataUrl,
        calloutText,
        urlOrHandleText,
        description,
        accentColor: activePage.accentColor || activeDarkColor || '#059669',
        filename: `${safeFilePrefix}_Table_Wall_Poster.pdf`,
        documentTitle:
          mode === 'menu'
            ? (isHotelMenuMode ? 'Menu Table & Wall Poster' : 'Image Table & Wall Poster')
            : mode === 'wifi'
            ? 'WiFi Table & Wall Poster'
            : mode === 'contacts'
            ? 'Contact Table & Wall Poster'
            : 'Location Table & Wall Poster',
      });

      if (res.success) {
        if (mode === 'menu' && !hasHostedMenuImage) {
          showToast(
            isHotelMenuMode
              ? 'Poster PDF downloaded! Upload your menu photo above so scanning opens your photo.'
              : 'Poster PDF downloaded! Upload your image above so scanning opens your photo.'
          );
        } else {
          showToast('Table & Wall QR Code Poster (PDF) downloaded!');
        }
      } else {
        showToast('Saved Table & Wall QR Code Poster.');
      }
    } catch (err) {
      console.error('Failed to generate poster PDF:', err);
      showToast('Failed to generate poster PDF.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (isEditingColors) {
    return (
      <QRCodeColorEditorScreen
        page={activePage}
        title={qrLabel}
        url={qrPayload}
        initialDarkColor={activeDarkColor}
        initialEyeColor={activeEyeColor}
        initialLightColor={activeLightColor}
        initialBoxBgColor={activeBoxBgColor}
        initialBoxBorderColor={activeBoxBorderColor}
        language={business?.language}
        onSave={(updates) => {
          onUpdatePage(updates, true);
          setIsEditingColors(false);
          showToast('QR colors updated!');
        }}
        onBack={() => setIsEditingColors(false)}
      />
    );
  }

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Hidden file inputs for Menu Images (upload, stitch multi-page & single-link replacement) */}
      <input
        ref={menuFileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleMenuImagesSelected}
      />
      <input
        ref={stitchFileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleSelectStitchPages}
      />
      <input
        ref={replaceFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleReplaceMenuImageSelected}
      />
      <input
        ref={replacePageFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleReplaceStitchedPageSelected}
      />

      {/* MENU / IMAGE SECTION: Upload Hosted Photo */}
      {mode === 'menu' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              {isHotelMenuMode ? <Utensils className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  {isHotelMenuMode ? 'Menu' : 'Image'}
                </h2>
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  {totalMenuPhotoCount}/{maxMenuImages} Max
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isHotelMenuMode
                  ? `Upload up to ${maxMenuImages} menu photos total (one by one, or combined onto scrollable QR pages)`
                  : `Upload up to ${maxMenuImages} images total (one by one, or combined onto scrollable QR pages)`}
              </p>
            </div>
          </div>

          {canUploadQr ? (
          <>
          {/* Mode Toggle: Upload One by One vs Combine 2-5 Photos on 1 Page */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setMenuUploadMode('single')}
              className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                menuUploadMode === 'single'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">One by One</span>
            </button>
            <button
              type="button"
              onClick={() => setMenuUploadMode('stitch')}
              className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                menuUploadMode === 'stitch'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">All on 1 Page (2–5)</span>
            </button>
          </div>

          {menuUploadMode === 'single' ? (
            <button
              type="button"
              onClick={() => {
                if (totalMenuPhotoCount >= maxMenuImages) {
                  showToast(
                    isHotelMenuMode
                      ? `Limit reached: Maximum ${maxMenuImages} menu photos allowed. Delete or replace a menu photo below.`
                      : `Limit reached: Maximum ${maxMenuImages} images allowed. Delete or replace an image below.`
                  );
                  return;
                }
                menuFileInputRef.current?.click();
              }}
              disabled={isUploadingMenu || totalMenuPhotoCount >= maxMenuImages}
              className={`w-full p-6 rounded-2xl border-2 border-dashed transition flex flex-col items-center justify-center gap-2 text-center ${
                totalMenuPhotoCount >= maxMenuImages
                  ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 opacity-70 cursor-not-allowed'
                  : 'border-amber-300 dark:border-amber-800/80 bg-amber-50/50 dark:bg-amber-950/20 hover:bg-amber-50 dark:hover:bg-amber-950/35 hover:border-amber-500 cursor-pointer disabled:opacity-60'
              }`}
            >
              <div className={`w-12 h-12 rounded-2xl text-white flex items-center justify-center shadow-md ${
                totalMenuPhotoCount >= maxMenuImages
                  ? 'bg-slate-400 dark:bg-slate-700 shadow-none'
                  : 'bg-amber-500 shadow-amber-500/20'
              }`}>
                {isUploadingMenu ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Upload className="w-6 h-6" />
                )}
              </div>
              <span className="text-sm font-black text-slate-900 dark:text-white">
                {isUploadingMenu
                  ? (isHotelMenuMode ? 'Uploading menu image...' : 'Uploading image...')
                  : totalMenuPhotoCount >= maxMenuImages
                    ? `${isHotelMenuMode ? 'Menu' : 'Image'} Limit Reached (${maxMenuImages}/${maxMenuImages})`
                    : totalMenuPhotoCount > 0
                      ? `Upload Another ${isHotelMenuMode ? 'Menu ' : ''}Image (${remainingMenuSlots} left)`
                      : (isHotelMenuMode ? 'Click to Upload Hotel Menu Image' : 'Click to Upload Image')}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {totalMenuPhotoCount >= maxMenuImages
                  ? (isHotelMenuMode
                      ? `Maximum ${maxMenuImages} menu photos reached. Delete or replace an existing menu photo below.`
                      : `Maximum ${maxMenuImages} images reached. Delete or replace an existing image below.`)
                  : (isHotelMenuMode
                      ? `Supports PNG, JPG or WEBP · Upload up to ${maxMenuImages} menu photos`
                      : `Supports PNG, JPG or WEBP · Upload up to ${maxMenuImages} images`)}
              </span>
            </button>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-amber-300 dark:border-amber-800/80 bg-amber-50/40 dark:bg-amber-950/15 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-slate-900 dark:text-white">
                    {isHotelMenuMode
                      ? 'Combine 2–5 Menu Pages into 1 Scrollable Page'
                      : 'Combine 2–5 Images into 1 Scrollable Page'}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Stitched on your device into 1 compact image &amp; 1 QR link — and you can replace any individual page anytime.
                  </p>
                </div>
                <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                  {remainingMenuSlots === 0
                    ? `${totalMenuPhotoCount}/${maxMenuImages} Max`
                    : `${stagedStitchPages.length}/${maxStitchBatch}`}
                </span>
              </div>

              {remainingMenuSlots <= 0 ? (
                <div className="w-full py-4 px-4 rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center space-y-1">
                  <p className="text-xs font-black text-slate-700 dark:text-slate-200">
                    {isHotelMenuMode
                      ? `Menu Limit Reached (${totalMenuPhotoCount}/${maxMenuImages})`
                      : `Image Limit Reached (${totalMenuPhotoCount}/${maxMenuImages})`}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Delete a photo card or replace individual pages below to update prices or photos.
                  </p>
                </div>
              ) : stagedStitchPages.length < maxStitchBatch && (
                <button
                  type="button"
                  onClick={() => stitchFileInputRef.current?.click()}
                  disabled={isUploadingMenu || remainingMenuSlots <= 0}
                  className="w-full py-4 px-4 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-slate-900 dark:text-white font-bold text-xs flex flex-col items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
                    <Layers className="w-4 h-4" />
                  </div>
                  <span>
                    {stagedStitchPages.length === 0
                      ? maxStitchBatch === 1
                        ? `Select 1 ${isHotelMenuMode ? 'Menu ' : ''}Photo (1 slot left)`
                        : `Select 2–${maxStitchBatch} ${isHotelMenuMode ? 'Menu ' : ''}Photos at Once (or Add Page by Page)`
                      : `Add More Pages (${maxStitchBatch - stagedStitchPages.length} left on this sheet · ${remainingMenuSlots - stagedStitchPages.length} total)`}
                  </span>
                </button>
              )}

              {stagedStitchPages.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                      {isHotelMenuMode ? 'Menu Title (Optional)' : 'Image Title (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={stitchMenuTitle}
                      onChange={(e) => setStitchMenuTitle(e.target.value)}
                      placeholder={`${isHotelMenuMode ? 'Full Menu' : 'Combined Images'} (${stagedStitchPages.length} Pages)`}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                    {stagedStitchPages.map((pg, idx) => (
                      <div
                        key={pg.id}
                        className="flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <img
                          src={pg.previewUrl}
                          alt={pg.name}
                          className="w-11 h-14 rounded-lg object-contain bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200 dark:border-slate-700"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-black text-amber-700 dark:text-amber-300">
                            Page {idx + 1}
                          </p>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                            {pg.name}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveStagedPage(idx, -1)}
                            disabled={idx === 0 || isUploadingMenu}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-35 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveStagedPage(idx, 1)}
                            disabled={idx === stagedStitchPages.length - 1 || isUploadingMenu}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-35 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveStagedPage(pg.id)}
                            disabled={isUploadingMenu}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 cursor-pointer"
                            title="Remove page"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleClearStagedPages}
                      disabled={isUploadingMenu}
                      className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-50"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={handleStitchAndUploadMenu}
                      disabled={isUploadingMenu || stagedStitchPages.length === 0}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-60"
                    >
                      {isUploadingMenu ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Combining &amp; Uploading...</span>
                        </>
                      ) : (
                        <>
                          <Layers className="w-4 h-4" />
                          <span>
                            {stagedStitchPages.length >= 2
                              ? `Combine ${stagedStitchPages.length} Pages into 1 QR Link`
                              : (isHotelMenuMode ? 'Upload 1 Menu Photo' : 'Upload 1 Photo')}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          </>
          ) : (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
              <span>View-only upload mode: you do not have permission to upload new {isHotelMenuMode ? 'menu photos' : 'images'}.</span>
            </div>
          )}

          {/* Uploaded Menu / Image List */}
          {menuImages.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                  {isHotelMenuMode ? 'Uploaded Menu' : 'Uploaded Images'} ({totalMenuPhotoCount}/{maxMenuImages})
                </span>
                {canEditQr && (
                  <button
                    type="button"
                    onClick={handleSaveMenuImageTitle}
                    className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Changes</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {menuImages.map((img, idx) => {
                  const isSelectedForQr = activeMenuImage?.id === img.id;
                  const isHostedLink = /^https?:\/\//i.test(img.url || '');
                  const photoCount = getMenuImagePhotoCount(img);
                  const isCombinedEntry = photoCount >= 2;
                  const hasIndividualPages = Array.isArray(img.pageUrls) && img.pageUrls.length >= 2;
                  return (
                    <div
                      key={img.id}
                      onClick={() => handleSelectActiveMenuImage(img.id)}
                      className={`p-2.5 rounded-2xl border space-y-2 transition cursor-pointer ${
                        isCombinedEntry ? 'sm:col-span-2' : ''
                      } ${
                        isSelectedForQr
                          ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-400 dark:border-amber-600 ring-2 ring-amber-400/30'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 group">
                        <img
                          src={getMenuPreviewSrc(img)}
                          alt={img.title || `${isHotelMenuMode ? 'Menu' : 'Image'} ${idx + 1}`}
                          className="w-full h-full object-contain  group-hover:scale-105 transition-transform duration-300"
                        />
                        {isSelectedForQr && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black shadow-xs">
                            Active QR
                          </span>
                        )}
                        {(img.category || isCombinedEntry) && (
                          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold backdrop-blur-xs">
                            {img.category || `${photoCount}-in-1 Page`} · {photoCount} photos
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setLightboxImg({
                              url: getMenuPreviewSrc(img),
                              title: img.title || `${isHotelMenuMode ? 'Menu Page' : 'Image'} ${idx + 1}`,
                            });
                          }}
                          className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white backdrop-blur-xs cursor-pointer"
                          title="Zoom image"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5" onClick={(ev) => ev.stopPropagation()}>
                        <input
                          type="text"
                          value={img.title || ''}
                          placeholder={`${isHotelMenuMode ? 'Menu Page' : 'Image'} ${idx + 1}`}
                          readOnly={!canEditQr}
                          onChange={(e) => handleRenameMenuImage(img.id, e.target.value)}
                          onBlur={() => {
                            if (canEditQr) handleSaveMenuImageTitle();
                          }}
                          className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                            !canEditQr ? 'opacity-75 cursor-default' : ''
                          }`}
                        />
                        {canDeleteQr && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMenuImage(img.id)}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                            title={isHotelMenuMode ? 'Delete menu image' : 'Delete image'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Replace individual pages inside a combined multi-page upload one by one */}
                      {isCombinedEntry && hasIndividualPages && (
                        <div
                          className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-amber-200/80 dark:border-amber-800/60 space-y-2"
                          onClick={(ev) => ev.stopPropagation()}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black text-amber-800 dark:text-amber-300">
                              {canEditQr ? `Replace Individual Pages (${img.pageUrls!.length} Pages)` : `Individual Pages (${img.pageUrls!.length} Pages)`}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              Keeps same QR link
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                            {img.pageUrls!.map((pUrl, pIdx) => {
                              const pKey = `${img.id}:${pIdx}`;
                              const isReplacingThisPage = reuploadingPageKey === pKey;
                              const thumbSrc = getMenuPageThumbSrc(img, pUrl, pIdx);
                              return (
                                <div
                                  key={pKey}
                                  className="p-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5"
                                >
                                  <div className="relative aspect-[3/4] rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-900">
                                    <img
                                      src={thumbSrc}
                                      alt={`Page ${pIdx + 1}`}
                                      className="w-full h-full object-contain "
                                    />
                                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-black">
                                      P{pIdx + 1}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setLightboxImg({
                                          url: thumbSrc,
                                          title: `${img.title || 'Menu'} - Page ${pIdx + 1}`,
                                        })
                                      }
                                      className="absolute top-1 right-1 p-1 rounded bg-black/60 text-white cursor-pointer"
                                      title={`Zoom Page ${pIdx + 1}`}
                                    >
                                      <Maximize2 className="w-2.5 h-2.5" />
                                    </button>
                                  </div>
                                  {canEditQr && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        replacingPageTargetRef.current = { photo: img, pageIndex: pIdx };
                                        replacePageFileInputRef.current?.click();
                                      }}
                                      disabled={reuploadingId === img.id || Boolean(reuploadingPageKey)}
                                      className="w-full py-1 px-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-50"
                                    >
                                      {isReplacingThisPage ? (
                                        <Loader2 className="w-3 h-3 animate-spin text-amber-600" />
                                      ) : (
                                        <RefreshCw className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                      )}
                                      <span>Replace P{pIdx + 1}</span>
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Replace photo while keeping the same single QR link */}
                      {(canUploadQr || canEditQr) && (
                        <div className="flex flex-col gap-1.5" onClick={(ev) => ev.stopPropagation()}>
                          {!isHostedLink && (canUploadQr || canEditQr) && (
                            <button
                              type="button"
                              onClick={() => handleHostLocalMenuImageOnline(img)}
                              disabled={reuploadingId === img.id}
                              className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                            >
                              {reuploadingId === img.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              <span>Host Photo Online for Image Link QR</span>
                            </button>
                          )}
                          {canEditQr && (
                            <button
                              type="button"
                              onClick={() => {
                                replacingTargetRef.current = img;
                                replaceFileInputRef.current?.click();
                              }}
                              disabled={reuploadingId === img.id}
                              className="w-full py-1.5 px-2.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                            >
                              {reuploadingId === img.id && !reuploadingPageKey ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              )}
                              <span>
                                {isCombinedEntry
                                  ? (isHostedLink ? 'Replace All with 1 Photo (Keep Same Link)' : 'Replace All with 1 Photo')
                                  : (isHostedLink ? 'Replace Photo (Keep Same Link)' : 'Replace Photo')}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* WIFI SECTION */}
      {mode === 'wifi' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Wifi className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                WiFi
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Guests scan the QR code to join your hotel or business Wi-Fi automatically
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            {!canEditQr && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>View-only mode: editing Wi-Fi details is disabled for your role.</span>
              </div>
            )}
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                {t('wifi_ssid', business?.language) || 'Wi-Fi Name (SSID)'}
              </label>
              <input
                type="text"
                placeholder="e.g. Hotel_Guest_WiFi"
                value={wifiName}
                disabled={!canEditQr}
                onChange={(e) => setWifiName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-70"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  {t('wifi_pass', business?.language) || 'Wi-Fi Password'}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    disabled={!canEditQr || wifiSecurity === 'nopass'}
                    placeholder={wifiSecurity === 'nopass' ? 'Open network (no password)' : 'Password123'}
                    value={wifiSecurity === 'nopass' ? '' : wifiPassword}
                    onChange={(e) => setWifiPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-semibold text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-50"
                  />
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  Security Type
                </label>
                <select
                  value={wifiSecurity}
                  disabled={!canEditQr}
                  onChange={(e) => setWifiSecurity(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-70"
                >
                  <option value="WPA">WPA / WPA2 (Recommended)</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">None (Open Wi-Fi)</option>
                </select>
              </div>
            </div>

            {canEditQr && (
              <button
                type="button"
                onClick={handleSaveWifi}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-98 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Wi-Fi Details</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* EMAIL AND CONTACTS SECTION */}
      {mode === 'contacts' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Email and Contacts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Share your official email, phone number &amp; WhatsApp via QR code
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            {!canEditQr && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>View-only mode: editing contact details is disabled for your role.</span>
              </div>
            )}
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                Business / Contact Name
              </label>
              <input
                type="text"
                placeholder="e.g. Grand Horizon Hotel"
                value={contactName}
                disabled={!canEditQr}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:opacity-70"
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                Email Address
              </label>
              <input
                type="email"
                placeholder="reservations@hotel.com"
                value={contactEmail}
                disabled={!canEditQr}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:opacity-70"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <PhoneInputField
                id="quick-contact-phone"
                label={t('phone_number', business?.language) || 'Phone Number'}
                icon={Phone}
                value={contactPhone}
                disabled={!canEditQr}
                onChange={setContactPhone}
                placeholder="700 123 456"
              />

              <PhoneInputField
                id="quick-contact-whatsapp"
                label={t('whatsapp_number', business?.language) || 'WhatsApp Number'}
                icon={MessageCircle}
                value={contactWhatsapp}
                disabled={!canEditQr}
                onChange={setContactWhatsapp}
                placeholder="700 123 456"
              />
            </div>

            {canEditQr && (
              <button
                type="button"
                onClick={handleSaveContacts}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-98 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Email &amp; Contacts</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* LOCATION SECTION */}
      {mode === 'location' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Location
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Let guests scan to open your exact address or Google Maps pin
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            {!canEditQr && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>View-only mode: editing location details is disabled for your role.</span>
              </div>
            )}
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-400 block mb-1">
                {t('physical_address', business?.language) || 'Physical Address / Street'}
              </label>
              <input
                type="text"
                placeholder="e.g. Plot 22 Kampala Road, Kampala"
                value={address}
                disabled={!canEditQr}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none disabled:opacity-70"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-600 dark:text-slate-400">
                  Google Maps Link (Optional)
                </label>
                {canEditQr && (
                  <button
                    type="button"
                    onClick={handleUseCurrentGps}
                    disabled={isGettingGps}
                    className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    {isGettingGps ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Navigation className="w-3 h-3" />
                    )}
                    <span>{isGettingGps ? 'Locating...' : 'Use Current GPS'}</span>
                  </button>
                )}
              </div>
              <input
                type="url"
                placeholder="https://maps.google.com/?q=..."
                value={googleMapsUrl}
                disabled={!canEditQr}
                onChange={(e) => setGoogleMapsUrl(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none disabled:opacity-70"
              />
            </div>

            <div className="flex items-center gap-2">
              {canEditQr && (
                <button
                  type="button"
                  onClick={handleSaveLocation}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-98 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Location</span>
                </button>
              )}

              {qrPayload && (
                <a
                  href={qrPayload}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Maps</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* QR CODE PREVIEW CARD FOR ALL 4 QUICK SECTIONS */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs text-center space-y-3.5">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold">
          <QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>
            {mode === 'menu'
              ? (isHotelMenuMode ? 'Hotel Menu Image Link QR' : 'Hosted Image Link QR')
              : mode === 'wifi'
                ? 'Instant Guest WiFi QR Code'
                : mode === 'contacts'
                  ? 'Instant Contact Card QR Code'
                  : 'Google Maps Location QR Code'}
          </span>
        </div>

        {/* QR Code Label Input */}
        <div className="max-w-xs mx-auto text-left">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            QR Code Name (Optional)
          </label>
          <div className="relative flex items-center">
            <input
              type="text"
              placeholder="e.g. Reception, Table 1, Lobby"
              value={qrLabel}
              onChange={(e) => setQrLabel(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-slate-400"
            />
            {qrLabel && (
              <button
                type="button"
                onClick={() => setQrLabel('')}
                className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Rendered QR Box (always visible for download & editing) */}
        <div
          className="inline-block p-4 rounded-3xl shadow-xl transition-all"
          style={{
            backgroundColor: activeBoxBgColor,
            borderColor: activeBoxBorderColor === 'transparent' ? 'transparent' : activeBoxBorderColor,
            borderWidth: activeBoxBorderColor === 'transparent' ? '0px' : '4px',
            borderStyle: 'solid',
          }}
        >
          {qrLabel && (
            <div className="mb-2 text-center">
              <span className="inline-block px-3 py-0.5 rounded-full bg-slate-900/90 text-white text-[11px] font-black uppercase tracking-wider">
                {qrLabel}
              </span>
            </div>
          )}

          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={qrLabel || 'QR Code'}
              className="w-44 h-44 sm:w-52 sm:h-52 mx-auto object-contain rounded-2xl p-2"
              style={{ backgroundColor: activeLightColor }}
            />
          ) : (
            <div
              className="w-44 h-44 sm:w-52 sm:h-52 mx-auto rounded-2xl flex flex-col items-center justify-center gap-2 px-3 text-center"
              style={{ backgroundColor: activeLightColor }}
            >
              <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
              <span className="text-[11px] font-semibold text-slate-400">
                Generating QR...
              </span>
            </div>
          )}
        </div>

        {/* Helpful status / direct image link preview below the real QR box */}
        {mode === 'menu' && (() => {
          const menuImagesPageUrl = QRHostingService.getCustomerMenuImagesUrl(business.name, _ownerEmail);
          return (
            <div className="max-w-sm mx-auto space-y-2 px-2">
              {hasHostedMenuImage && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Opens directly:{' '}
                  <a
                    href={qrPayload}
                    target="_blank"
                    rel="noreferrer"
                    className="text-amber-600 dark:text-amber-400 font-semibold underline"
                  >
                    {qrPayload}
                  </a>
                </div>
              )}
              <div className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-left">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    {isHotelMenuMode ? 'Hotel Menu / Images Live Page' : 'Menu / Images Live Page'}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {menuImagesPageUrl}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(menuImagesPageUrl).then(() => {
                      showToast('Menu / Images page link copied');
                    }).catch(() => {});
                  }}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-[10px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </button>
              </div>
            </div>
          );
        })()}

        {mode === 'menu' && !hasHostedMenuImage && (
          <div className="max-w-xs mx-auto flex flex-col items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 px-2">
            <span>
              {activeMenuImage
                ? (isHotelMenuMode
                    ? 'Tap Host Online so this QR opens your uploaded menu photo.'
                    : 'Tap Host Online so this QR opens your uploaded image.')
                : (isHotelMenuMode
                    ? 'Upload your menu photo above to link it to this QR code.'
                    : 'Upload your image above to link it to this QR code.')}
            </span>
            {activeMenuImage && (canUploadQr || canEditQr) && (
              <button
                type="button"
                onClick={() => handleHostLocalMenuImageOnline(activeMenuImage)}
                disabled={reuploadingId === activeMenuImage.id}
                className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {reuploadingId === activeMenuImage.id ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Upload className="w-3 h-3" />
                )}
                <span>Host Online</span>
              </button>
            )}
          </div>
        )}

        {mode === 'wifi' && !wifiName.trim() && (
          <div className="max-w-xs mx-auto text-[11px] text-slate-500 dark:text-slate-400 px-2">
            Showing preview for <span className="font-bold">{effectiveWifiSsid}</span> — enter your Wi-Fi Name above to update.
          </div>
        )}

        {/* Color Editor trigger */}
        {canEditQr && (
          <div>
            <button
              type="button"
              onClick={() => setIsEditingColors(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold transition cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>QR Code &amp; Box Editor</span>
            </button>
          </div>
        )}

        {/* Actions (Download, Copy, Share + optional Open Image / Maps) */}
        <div
          className={`grid gap-2 max-w-md mx-auto pt-1 ${
            (mode === 'menu' && hasHostedMenuImage) || mode === 'location'
              ? 'grid-cols-2 sm:grid-cols-4'
              : 'grid-cols-3'
          }`}
        >
          <button
            type="button"
            onClick={handleDownloadQrPng}
            className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>

          <button
            type="button"
            onClick={handleCopyPayload}
            disabled={!qrPayload}
            className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-45"
          >
            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{isCopied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            disabled={!qrPayload}
            className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-45"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>

          {mode === 'menu' && hasHostedMenuImage && (
            <a
              href={qrPayload}
              target="_blank"
              rel="noreferrer"
              className="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Image</span>
            </a>
          )}

          {mode === 'location' && (
            qrPayload ? (
              <a
                href={qrPayload}
                target="_blank"
                rel="noreferrer"
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Maps</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="py-2.5 px-3 rounded-xl bg-emerald-600/45 text-white font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Maps</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Printable Table Stand / Wall Poster Generator Card (for Menu, WiFi, Contacts & Location) */}
      <div className="bg-emerald-50/70 dark:bg-emerald-950/30 rounded-3xl p-5 border border-emerald-200 dark:border-emerald-800/80 space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Printer className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
              {t('print_poster_title', business?.language) || 'Print Table & Wall QR Code Poster (PDF)'}
            </h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-400">
              {t('print_poster_desc', business?.language) || 'Download a high-resolution A4 poster with your business name & QR code.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase">
              {t('qr_code_name', business?.language) || 'QR Code Name'}
            </label>
            <input
              type="text"
              placeholder={t('qr_name_placeholder', business?.language) || 'e.g. Reception, Table 1, Lobby, Entrance'}
              value={tableNumberForPrint}
              onChange={(e) => setTableNumberForPrint(e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
            <button
              type="button"
              onClick={handleDownloadTableStandPdf}
              disabled={isGeneratingPdf || !qrDataUrl}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>
                {isGeneratingPdf
                  ? t('generating_pdf', business?.language) || 'Generating PDF...'
                  : t('download_poster_pdf', business?.language) || 'Download Table & Wall Poster (PDF)'}
              </span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowFlyerPosterModal(true)}
          disabled={!qrDataUrl}
          className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition active:scale-98 disabled:opacity-50 cursor-pointer"
        >
          <Upload className="w-4 h-4 shrink-0" />
          <span>Upload Business Flyer & Place QR (A4 / A3 / Table Sizes)</span>
        </button>
      </div>

      {/* Fullscreen Lightbox for Menu Image preview */}
      {lightboxImg && (
        <TouchZoomLightbox
          image={{
            url: lightboxImg.url,
            title: lightboxImg.title,
          }}
          onClose={() => setLightboxImg(null)}
        />
      )}

      {/* Delete Menu / Hosted Image Warning Modal */}
      <QrDeleteConfirmModal
        isOpen={Boolean(menuImageToDelete)}
        title={isHotelMenuMode ? 'Delete Menu Photo?' : 'Delete Image?'}
        description={`Are you sure you want to delete "${menuImageToDelete?.title || (isHotelMenuMode ? 'this menu photo' : 'this image')}"?`}
        warningText={
          isHotelMenuMode
            ? 'Warning: Deleting this menu photo will stop your live QR code from working. Customers scanning your printed or shared Menu QR code will no longer be able to view this menu.'
            : 'Warning: Deleting this image will stop your live QR code from working. Customers scanning your printed or shared Image QR code will no longer be able to view this image.'
        }
        confirmLabel={isHotelMenuMode ? 'Delete Menu Photo' : 'Delete Image'}
        onConfirm={handleConfirmDeleteMenuImage}
        onCancel={() => setMenuImageToDelete(null)}
      />

      {/* Custom Flyer & Poster Builder (Local Only, Zero Cloud Upload) */}
      <FlyerQrPosterModal
        isOpen={showFlyerPosterModal}
        onClose={() => setShowFlyerPosterModal(false)}
        qrValue={qrPayload}
        qrDataUrl={qrDataUrl}
        title={business.name || activePage.title || mode}
        defaultLabel={tableNumberForPrint || qrLabel}
        accentColor="#059669"
        qrColor={{
          dark: activeDarkColor,
          light: activeLightColor,
          eyeColor: activeEyeColor,
        }}
        onToast={showToast}
      />
    </div>
  );
};
