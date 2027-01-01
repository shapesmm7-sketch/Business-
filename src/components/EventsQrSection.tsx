import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  MapPin,
  Clock,
  Plus,
  Trash2,
  Edit3,
  Download,
  Share2,
  ExternalLink,
  Copy,
  Check,
  Printer,
  Save,
  X,
  Sparkles,
  Ticket,
  Image as ImageIcon,
  Camera,
  Upload,
  Loader2,
  Palette,
  Phone,
  MessageCircle,
  Mail,
  Layers,
  Eye,
  Globe,
  Lock,
  Crown,
} from 'lucide-react';
import { BusinessProfile, EventQrItem, QRCodeHostedPage } from '../types';
import { QRHostingService } from '../services/qrHostingService';
import { saveFile, shareContent, saveJsPdf } from '../services/fileSaver';
import { compressImageFile } from '../utils/imageCompressor';
import { jsPDF } from 'jspdf';
import { QRCodeColorEditorScreen } from './QRCodeColorEditorScreen';
import { PhoneInputField } from './PhoneInputField';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { QrDeleteConfirmModal } from './QrDeleteConfirmModal';
import { FlyerQrPosterModal } from './FlyerQrPosterModal';
import { t } from '../utils/i18n';
import { useSchoolTerms, isDateInSchoolTerm } from './SchoolTermBar';
import { YearFilterBar, getYearFilterOptions, matchesYearFilter } from './YearFilterButton';

export type { EventQrItem };

interface EventsQrSectionProps {
  business: BusinessProfile;
  hostedPageId?: string;
  showToast: (msg: string) => void;
  onOpenCustomerView?: (page: QRCodeHostedPage) => void;
  onNavigateUpgrade?: () => void;
}

export const EventsQrSection: React.FC<EventsQrSectionProps> = ({
  business,
  hostedPageId,
  showToast,
  onOpenCustomerView,
  onNavigateUpgrade,
}) => {
  const [entitlements, setEntitlements] = useState(() => StorageService.getEntitlements());
  const [qrPerms, setQrPerms] = useState(() => ({
    upload: StorageService.hasCurrentActorQrPermission('uploadQrPhotosAndItems'),
    edit: StorageService.hasCurrentActorQrPermission('editQrPhotosAndItems'),
    del: StorageService.hasCurrentActorQrPermission('deleteQrPhotosAndItems'),
  }));
  const canUploadQr = qrPerms.upload;
  const canEditQr = qrPerms.edit;
  const canDeleteQr = qrPerms.del;
  useEffect(() => {
    const syncEntitlements = () => {
      setEntitlements(StorageService.getEntitlements());
      setQrPerms({
        upload: StorageService.hasCurrentActorQrPermission('uploadQrPhotosAndItems'),
        edit: StorageService.hasCurrentActorQrPermission('editQrPhotosAndItems'),
        del: StorageService.hasCurrentActorQrPermission('deleteQrPhotosAndItems'),
      });
    };
    window.addEventListener('brivu_subscription_changed', syncEntitlements);
    window.addEventListener('brivu_auth_changed', syncEntitlements);
    window.addEventListener('brivu_data_refreshed', syncEntitlements);
    window.addEventListener('storage', syncEntitlements);
    return () => {
      window.removeEventListener('brivu_subscription_changed', syncEntitlements);
      window.removeEventListener('brivu_auth_changed', syncEntitlements);
      window.removeEventListener('brivu_data_refreshed', syncEntitlements);
      window.removeEventListener('storage', syncEntitlements);
    };
  }, []);

  const isSchoolMode = business?.businessType === 'school';
  const { terms: schoolTerms, activeTerm: activeSchoolTerm } = useSchoolTerms();
  const [items, setItems] = useState<EventQrItem[]>(() => {
    return StorageService.getEventsQrItems();
  });

  const [yearFilter, setYearFilter] = useState<string>(() => localStorage.getItem('brivu_global_year') || 'all');

  const handleYearChange = (yr: string) => {
    setYearFilter(yr);
    localStorage.setItem('brivu_global_year', yr);
    window.dispatchEvent(new CustomEvent('brivu_global_year_changed', { detail: { year: yr } }));
  };

  useEffect(() => {
    const handleGlobalYear = (e: any) => {
      const yr = e?.detail?.year || localStorage.getItem('brivu_global_year') || 'all';
      setYearFilter(yr);
    };
    window.addEventListener('brivu_global_year_changed', handleGlobalYear);
    return () => window.removeEventListener('brivu_global_year_changed', handleGlobalYear);
  }, []);
  const availableYears = useMemo(
    () => getYearFilterOptions(items.map((it) => it.startDate || it.createdAt)),
    [items]
  );

  const visibleItems = useMemo(() => {
    return items.filter((it) => {
      if (isSchoolMode && activeSchoolTerm !== 'all') {
        if (!isDateInSchoolTerm(it.startDate || it.createdAt?.slice(0, 10), activeSchoolTerm, schoolTerms)) {
          return false;
        }
      }
      if (yearFilter !== 'all') {
        if (!matchesYearFilter(yearFilter, it.startDate, it.createdAt)) return false;
      }
      return true;
    });
  }, [items, isSchoolMode, activeSchoolTerm, schoolTerms, yearFilter]);

  const [activeQrDataUrl, setActiveQrDataUrl] = useState<string>('');
  const [showModal, setShowModal] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<EventQrItem | null>(null);

  // Form State
  const [formTitle, setFormTitle] = useState<string>('');
  const [formStartDate, setFormStartDate] = useState<string>('');
  const [formEndDate, setFormEndDate] = useState<string>('');
  const [formStartTime, setFormStartTime] = useState<string>('');
  const [formEndTime, setFormEndTime] = useState<string>('');
  const [formLocation, setFormLocation] = useState<string>('');
  const [rsvpMode, setRsvpMode] = useState<'phone' | 'url'>('phone');
  const [formRsvpPhone, setFormRsvpPhone] = useState<string>('');
  const [formRsvpUrl, setFormRsvpUrl] = useState<string>('https://');
  const [formWebsiteUrl, setFormWebsiteUrl] = useState<string>('');
  const [formContactPhone, setFormContactPhone] = useState<string>('');
  const [formContactEmail, setFormContactEmail] = useState<string>('');
  const [formCta, setFormCta] = useState<string>('Scan to RSVP & Join Event');
  const [formDesc, setFormDesc] = useState<string>('');
  const [formGuestOfHonor, setFormGuestOfHonor] = useState<string>('');
  const [formSpeakers, setFormSpeakers] = useState<string>('');
  const [formPhotos, setFormPhotos] = useState<string[]>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [tableNumberForPrint, setTableNumberForPrint] = useState<string>('');
  const [isEditingQrColors, setIsEditingQrColors] = useState<boolean>(false);
  const [showFlyerPosterModal, setShowFlyerPosterModal] = useState<boolean>(false);
  const [pendingDelete, setPendingDelete] = useState<
    | { type: 'event'; item: EventQrItem }
    | { type: 'photo'; index: number }
    | null
  >(null);

  const [selectedItemId, setSelectedItemId] = useState<string>(() => {
    const stored = StorageService.getEventsQrItems();
    return stored.length > 0 ? stored[0].id : '';
  });
  const [allQrColors, setAllQrColors] = useState<{
    darkColor: string;
    eyeColor: string;
    lightColor: string;
    boxBgColor: string;
    boxBorderColor: string;
  }>({
    darkColor: '#7c3aed',
    eyeColor: '#6d28d9',
    lightColor: '#ffffff',
    boxBgColor: '#ffffff',
    boxBorderColor: '#cbd5e1',
  });

  const isAllSelected = selectedItemId === 'all';
  const activeItem = visibleItems.find((i) => i.id === selectedItemId) || null;

  useEffect(() => {
    if (selectedItemId !== 'all' && !visibleItems.some((i) => i.id === selectedItemId)) {
      setSelectedItemId(visibleItems.length > 0 ? visibleItems[0].id : '');
    }
  }, [visibleItems, selectedItemId]);

  const eventsHubUrl = useMemo(() => {
    return QRHostingService.getCustomerEventsHubUrl(business.name, business.email);
  }, [business.name, business.email, business.subdomain]);

  const activeUrl = isAllSelected
    ? eventsHubUrl
    : (activeItem ? QRHostingService.getCustomerEventUrl(activeItem.id, business.email) : '');
  const activeDarkColor = isAllSelected ? allQrColors.darkColor : (activeItem?.darkColor || '#7c3aed');
  const activeLightColor = isAllSelected ? allQrColors.lightColor : (activeItem?.lightColor || '#ffffff');
  const activeEyeColor = isAllSelected ? allQrColors.eyeColor : (activeItem?.eyeColor || activeDarkColor);
  const activeBoxBgColor = isAllSelected ? allQrColors.boxBgColor : (activeItem?.boxBgColor || '#ffffff');
  const activeBoxBorderColor = isAllSelected ? allQrColors.boxBorderColor : (activeItem?.boxBorderColor || '#cbd5e1');

  const shouldPersistRef = React.useRef(false);

  const handleUpdateItemColors = (
    itemId: string,
    updates: {
      qrDarkColor: string;
      qrEyeColor: string;
      qrLightColor: string;
      qrBoxBgColor: string;
      qrBoxBorderColor: string;
    }
  ) => {
    if (!canEditQr) {
      showToast('You do not have permission to edit QR styling.');
      return;
    }
    if (itemId === 'all') {
      setAllQrColors({
        darkColor: updates.qrDarkColor,
        eyeColor: updates.qrEyeColor,
        lightColor: updates.qrLightColor,
        boxBgColor: updates.qrBoxBgColor,
        boxBorderColor: updates.qrBoxBorderColor,
      });
      return;
    }
    shouldPersistRef.current = true;
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? {
              ...it,
              darkColor: updates.qrDarkColor,
              eyeColor: updates.qrEyeColor,
              lightColor: updates.qrLightColor,
              boxBgColor: updates.qrBoxBgColor,
              boxBorderColor: updates.qrBoxBorderColor,
            }
          : it
      )
    );
  };

  // Refresh events list when cloud pull or login completes (and hydrate from cloud if empty)
  useEffect(() => {
    const syncFromStorage = () => {
      const fresh = StorageService.getEventsQrItems();
      setItems(fresh);
      setSelectedItemId((prev) => {
        if (prev === 'all') return 'all';
        if (prev && fresh.some((ev) => ev.id === prev)) return prev;
        return fresh.length > 0 ? fresh[0].id : '';
      });
    };
    window.addEventListener('brivu_data_refreshed', syncFromStorage);
    window.addEventListener('brivu_auth_changed', syncFromStorage);
    window.addEventListener('brivu_branch_changed', syncFromStorage);
    window.addEventListener('storage', syncFromStorage);

    const authEmail = StorageService.getAuthenticatedEmail();
    const activeBr = StorageService.getActiveBranchId();
    if (authEmail && (activeBr === 'main' || activeBr === 'all') && StorageService.getEventsQrItems().length === 0) {
      CloudflareService.pullFromCloudflare(authEmail)
        .then((res) => {
          if (res?.success) syncFromStorage();
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('brivu_data_refreshed', syncFromStorage);
      window.removeEventListener('brivu_auth_changed', syncFromStorage);
      window.removeEventListener('brivu_branch_changed', syncFromStorage);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, []);

  // Persistence & Cloudflare Sync ONLY on user mutations (never on mount or business prop change)
  useEffect(() => {
    if (!shouldPersistRef.current) return;
    shouldPersistRef.current = false;
    StorageService.saveEventsQrItems(items);
  }, [items]);

  // Generate QR
  useEffect(() => {
    if (!activeUrl) return;
    QRHostingService.generateQrCodeDataUrl(activeUrl, {
      width: 600,
      margin: 1.5,
      color: {
        dark: activeDarkColor,
        light: activeLightColor,
        eyeColor: activeEyeColor,
      },
    })
      .then((data) => setActiveQrDataUrl(data))
      .catch((err) => console.error(err));
  }, [activeUrl, activeDarkColor, activeLightColor, activeEyeColor]);

  const handleOpenCreateModal = () => {
    if (!canUploadQr) {
      showToast('You do not have permission to add events or upload QR photos.');
      return;
    }
    setEditingItem(null);
    setFormTitle(`${business.name || 'Business'} Event`);
    setFormStartDate('');
    setFormEndDate('');
    setFormStartTime('');
    setFormEndTime('');
    setFormLocation(business.address || '');
    const defaultPhone = (business.whatsapp || business.phone || '').trim();
    setFormRsvpPhone(defaultPhone);
    setFormRsvpUrl(business.website || 'https://');
    setFormWebsiteUrl(business.website || '');
    setRsvpMode(defaultPhone ? 'phone' : 'url');
    setFormContactPhone(defaultPhone);
    setFormContactEmail(business.email || '');
    setFormCta('Scan to RSVP & Join Event');
    setFormDesc('');
    setFormGuestOfHonor('');
    setFormSpeakers('');
    setFormPhotos([]);
    setShowModal(true);
  };

  const handleOpenEditModal = (item: EventQrItem) => {
    if (!canEditQr) {
      showToast('You do not have permission to edit events or QR details.');
      return;
    }
    setEditingItem(item);
    setFormTitle(item.title);
    setFormStartDate(item.startDate || (item.eventDate ? item.eventDate.split('T')[0] : ''));
    setFormEndDate(item.endDate || '');
    setFormStartTime(item.startTime || (item.eventDate && item.eventDate.includes('T') ? item.eventDate.split('T')[1] : ''));
    setFormEndTime(item.endTime || '');
    setFormLocation(item.location);
    if (item.rsvpUrl && (item.rsvpUrl.includes('wa.me') || /^\+?[0-9\s-]+$/.test(item.rsvpUrl))) {
      setRsvpMode('phone');
      let phoneMatch = item.rsvpUrl;
      const waMatch = item.rsvpUrl.match(/wa\.me\/([0-9]+)/);
      if (waMatch) {
        phoneMatch = waMatch[1];
      }
      setFormRsvpPhone(phoneMatch);
      setFormRsvpUrl('https://');
    } else {
      setRsvpMode('url');
      setFormRsvpUrl(item.rsvpUrl || 'https://');
      setFormRsvpPhone(item.contactPhone || '');
    }
    setFormWebsiteUrl(item.websiteUrl || '');
    setFormContactPhone(item.contactPhone || '');
    setFormContactEmail(item.contactEmail || '');
    setFormCta(item.ctaText);
    setFormDesc(item.description || '');
    setFormGuestOfHonor(item.guestOfHonor || '');
    setFormSpeakers(item.speakers && item.speakers.length > 0 ? item.speakers.join(', ') : '');
    setFormPhotos(item.photos || []);
    setShowModal(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canUploadQr) {
      showToast('You do not have permission to upload QR photos.');
      if (e.target) e.target.value = '';
      return;
    }
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const availableSlots = 3 - formPhotos.length;
    if (availableSlots <= 0) {
      showToast('Maximum of 3 photos allowed.');
      return;
    }

    setIsUploadingPhoto(true);
    try {
      const filesToProcess = Array.from(files).slice(0, availableSlots);
      const newPhotoUrls: string[] = [];
      for (const file of filesToProcess) {
        const compressed = await compressImageFile(file, {
          maxDimension: 1200,
          quality: 0.85,
        });
        if (compressed) {
          let photoUrl = compressed;
          try {
            const uploadRes = await CloudflareService.uploadFile({
              data: compressed,
              filename: `event_photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.jpg`,
              mimeType: 'image/jpeg',
              folder: 'photos',
            });
            if (uploadRes.success && uploadRes.url) {
              photoUrl = uploadRes.url;
            } else if (uploadRes.requiresSubscription) {
              showToast(uploadRes.message || 'Subscribe to Basic to upload event photos.');
              break;
            }
          } catch (cfErr) {
            console.warn('Cloudflare event photo upload note:', cfErr);
          }
          newPhotoUrls.push(photoUrl);
        }
      }
      if (newPhotoUrls.length > 0) {
        setFormPhotos((prev) => [...prev, ...newPhotoUrls].slice(0, 3));
        showToast(`${newPhotoUrls.length} photo(s) saved to Cloud!`);
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to process image.');
    } finally {
      setIsUploadingPhoto(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemovePhoto = (index: number) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR photos.');
      return;
    }
    setPendingDelete({ type: 'photo', index });
  };

  const confirmPendingPhotoRemove = (index: number) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete QR photos.');
      return;
    }
    const photoToRemove = formPhotos[index];
    if (photoToRemove) {
      CloudflareService.deleteFile(photoToRemove).catch(() => {});
    }
    setFormPhotos((prev) => prev.filter((_, i) => i !== index));
    showToast('Event photo removed.');
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingItem && !canEditQr) {
      showToast('You do not have permission to edit events or QR items.');
      return;
    }
    if (!editingItem && !canUploadQr) {
      showToast('You do not have permission to add events or upload QR photos.');
      return;
    }
    if (!formTitle.trim()) {
      showToast('Please enter an Event Title');
      return;
    }

    let cleanRsvp = '';
    if (rsvpMode === 'phone') {
      if (!formRsvpPhone.trim()) {
        showToast('Please enter an RSVP phone number');
        return;
      }
      const cleanPhone = formRsvpPhone.replace(/[^0-9]/g, '');
      cleanRsvp = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hello, I would like to RSVP for ${formTitle.trim()}!`)}`;
    } else {
      if (!formRsvpUrl.trim()) {
        showToast('Please enter an RSVP or registration URL');
        return;
      }
      cleanRsvp = formRsvpUrl.trim();
      if (!/^https?:\/\//i.test(cleanRsvp)) {
        cleanRsvp = `https://${cleanRsvp}`;
      }
    }

    const rawWebsite = formWebsiteUrl.trim();
    let cleanWebsiteUrl = '';
    if (rawWebsite && rawWebsite !== 'https://' && rawWebsite !== 'http://') {
      cleanWebsiteUrl = /^https?:\/\//i.test(rawWebsite) ? rawWebsite : `https://${rawWebsite}`;
    }

    const parsedSpeakers = formSpeakers
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingItem) {
      const updatedItem: EventQrItem = {
        ...editingItem,
        title: formTitle.trim(),
        startDate: formStartDate,
        endDate: formEndDate,
        startTime: formStartTime,
        endTime: formEndTime,
        eventDate: formStartDate || editingItem.eventDate || '',
        location: formLocation.trim() || 'Venue Location',
        rsvpUrl: cleanRsvp,
        websiteUrl: cleanWebsiteUrl || undefined,
        contactPhone: formContactPhone.trim() || undefined,
        contactEmail: formContactEmail.trim() || undefined,
        ctaText: formCta.trim() || 'Scan to RSVP',
        description: formDesc.trim(),
        guestOfHonor: formGuestOfHonor.trim() || undefined,
        speakers: parsedSpeakers.length > 0 ? parsedSpeakers : undefined,
        photos: formPhotos,
      };
      const nextItems = items.map((i) => (i.id === editingItem.id ? updatedItem : i));
      shouldPersistRef.current = true;
      setItems(nextItems);
      QRHostingService.syncEventPage(updatedItem, business, nextItems);
      showToast('Event QR updated & hosted on Cloud!');
    } else {
      const newItem: EventQrItem = {
        id: `event-qr-${Date.now()}`,
        title: formTitle.trim(),
        startDate: formStartDate,
        endDate: formEndDate,
        startTime: formStartTime,
        endTime: formEndTime,
        eventDate: formStartDate || '',
        location: formLocation.trim() || 'Venue Location',
        rsvpUrl: cleanRsvp,
        websiteUrl: cleanWebsiteUrl || undefined,
        contactPhone: formContactPhone.trim() || undefined,
        contactEmail: formContactEmail.trim() || undefined,
        ctaText: formCta.trim() || 'Scan to RSVP',
        description: formDesc.trim(),
        guestOfHonor: formGuestOfHonor.trim() || undefined,
        speakers: parsedSpeakers.length > 0 ? parsedSpeakers : undefined,
        photos: formPhotos,
        darkColor: '#7c3aed',
        lightColor: '#ffffff',
        eyeColor: '#6d28d9',
        createdAt: new Date().toISOString(),
      };
      const nextItems = [newItem, ...items];
      shouldPersistRef.current = true;
      setItems(nextItems);
      setSelectedItemId(newItem.id);
      QRHostingService.syncEventPage(newItem, business, nextItems);
      showToast('New Event QR created & hosted on Cloud!');
    }
    setShowModal(false);
  };

  const handleDeleteItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canDeleteQr) {
      showToast('You do not have permission to delete events or QR items.');
      return;
    }
    const itemToDelete = items.find((i) => i.id === id);
    if (!itemToDelete) return;
    setPendingDelete({ type: 'event', item: itemToDelete });
  };

  const confirmPendingEventDelete = async (itemToDelete: EventQrItem) => {
    if (!canDeleteQr) {
      showToast('You do not have permission to delete events or QR items.');
      return;
    }
    const id = itemToDelete.id;
    StorageService.addDeletedEventId(id);
    const remaining = items.filter((i) => i.id !== id);
    shouldPersistRef.current = false;
    StorageService.saveEventsQrItemsLocalOnly(remaining);
    setItems(remaining);
    if (selectedItemId === id) {
      if (remaining[0]) {
        setSelectedItemId(remaining[0].id);
      } else {
        setSelectedItemId('');
      }
    }
    showToast('Event QR deleted.');

    if (itemToDelete.photos && Array.isArray(itemToDelete.photos)) {
      await Promise.all(
        itemToDelete.photos
          .filter(Boolean)
          .map((ph) => CloudflareService.deleteFile(ph).catch(() => {}))
      );
    }
    await QRHostingService.removeEventPage(id, business);
  };

  const handleCopyLink = async () => {
    if (!activeUrl) return;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(activeUrl);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
        showToast(isAllSelected ? 'Our Events link copied!' : 'Event page link copied to clipboard!');
      }
    } catch {
      showToast('Failed to copy link.');
    }
  };

  const handleShare = async () => {
    if (!activeUrl) return;
    const title = isAllSelected ? 'Our Events' : (activeItem?.title || 'Event Page');
    await shareContent({
      title,
      text: `${title}: ${activeUrl}`,
      url: activeUrl,
      dialogTitle: `Share ${title}`,
    });
  };

  const formatEventDateTime = (item: EventQrItem) => {
    const parts: string[] = [];
    const formattedStartTime = QRHostingService.formatTimeToAMPM(item.startTime);
    const formattedEndTime = QRHostingService.formatTimeToAMPM(item.endTime);

    if (item.startDate) {
      parts.push(`Start Date: ${item.startDate}`);
    } else if (item.eventDate) {
      parts.push(`Start Date: ${item.eventDate}`);
    }

    if (item.endDate && item.endDate !== item.startDate) {
      parts.push(`End Date: ${item.endDate}`);
    }

    if (formattedStartTime && formattedEndTime && formattedStartTime !== formattedEndTime) {
      parts.push(`Time: ${formattedStartTime} - ${formattedEndTime}`);
    } else if (formattedStartTime) {
      parts.push(`Start Time: ${formattedStartTime}`);
    } else if (formattedEndTime) {
      parts.push(`End Time: ${formattedEndTime}`);
    }

    return parts.length > 0 ? parts.join(' • ') : null;
  };

  const handleDownloadPng = async () => {
    if (!activeQrDataUrl) return;
    const defaultTitle = isAllSelected ? 'Our Events' : (activeItem?.title || 'Event QR');
    const customQrName = tableNumberForPrint.trim();
    const bizName = (business.name || '').trim();

    const finalPngUrl = await QRHostingService.generateNamedQrPng({
      qrDataUrl: activeQrDataUrl,
      name: customQrName,
      businessName: customQrName && bizName && bizName !== customQrName ? bizName : undefined,
      boxBgColor: activeBoxBgColor,
      boxBorderColor: activeBoxBorderColor,
      darkColor: activeDarkColor,
      lightColor: activeLightColor,
      accentColor: activeDarkColor,
    });

    const fileLabel = customQrName || defaultTitle;
    const safeName = fileLabel.replace(/[^a-zA-Z0-9]/g, '_');
    await saveFile({
      data: finalPngUrl,
      filename: `${safeName}_Event_QRCode.png`,
      mimeType: 'image/png',
      title: customQrName ? `${customQrName} QR Code` : 'Event QR Code',
      destination: 'photos',
    });
    showToast(customQrName ? 'Event QR code image with name saved!' : 'Event QR code image saved!');
  };

  const handleDownloadTableStandPdf = async () => {
    if (!activeQrDataUrl) return;
    setIsGeneratingPdf(true);
    try {
      const headline = isAllSelected ? '' : (activeItem?.title || 'Event Pass');
      const safeName = isAllSelected ? 'Events' : (activeItem?.title || 'Event').replace(/[^a-zA-Z0-9]/g, '_');
      const dtFormatted = activeItem ? formatEventDateTime(activeItem) : null;
      const sublineParts: string[] = [];
      if (!isAllSelected) {
        if (dtFormatted) sublineParts.push(dtFormatted);
        if (activeItem?.location) sublineParts.push(`📍 ${activeItem.location}`);
      }
      const subline = sublineParts.length > 0 ? sublineParts.join(' • ') : '';
      const calloutText = isAllSelected
        ? 'SCAN TO SEE OUR EVENT'
        : (activeItem?.ctaText || 'SCAN FOR EVENT PASS & RSVP');

      const res = await QRHostingService.downloadGenericTableStand({
        businessName: business.name || StorageService.getProfile().name || '',
        headline,
        subline,
        qrNameOrTableNumber: tableNumberForPrint || undefined,
        qrDataUrl: activeQrDataUrl,
        calloutText,
        urlOrHandleText: isAllSelected ? undefined : activeUrl,
        description: isAllSelected
          ? undefined
          : (activeItem?.description || (activeItem?.location ? `Venue: ${activeItem.location}` : undefined)),
        accentColor: activeDarkColor,
        filename: `${safeName}_Table_Wall_Poster.pdf`,
        documentTitle: isAllSelected ? 'Events Table & Wall Poster' : `${headline} Table & Wall Poster`,
      });
      if (res.success) {
        showToast('Table & Wall QR Code Poster (PDF) downloaded!');
      } else {
        showToast('Saved Table & Wall QR Code Poster.');
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to generate poster PDF.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (isEditingQrColors) {
    const editorTitle = isAllSelected ? 'Our Events' : (activeItem?.title || 'Event QR');
    return (
      <QRCodeColorEditorScreen
        title={editorTitle}
        url={activeUrl}
        initialDarkColor={activeDarkColor}
        initialEyeColor={activeEyeColor}
        initialLightColor={activeLightColor}
        initialBoxBgColor={activeBoxBgColor}
        initialBoxBorderColor={activeBoxBorderColor}
        accentColor={activeDarkColor}
        language={business?.language}
        onSave={(updates) => {
          handleUpdateItemColors(isAllSelected ? 'all' : (activeItem?.id || ''), updates);
          showToast('QR Code & Box colors saved!');
        }}
        onBack={() => setIsEditingQrColors(false)}
      />
    );
  }

  if (!entitlements.canUseEvents) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-amber-200 dark:border-amber-800/70 shadow-sm text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-black uppercase tracking-wider">
            Growth &amp; Enterprise Feature
          </span>
          <h2 className="text-lg font-black text-slate-900 dark:text-white">
            Events Requires Growth or Enterprise
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Free and Basic plans do not include creating Events QR codes. Upgrade to Growth or Enterprise to unlock Events, automatic cloud &amp; Google Drive sync, 1 GB–30 GB storage, and higher Menu/Image and Rooms photo limits.
          </p>
        </div>
        {onNavigateUpgrade && (
          <button
            type="button"
            onClick={onNavigateUpgrade}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black shadow-md shadow-amber-500/20 active:scale-95 transition cursor-pointer"
          >
            <Crown className="w-4 h-4" />
            <span>Upgrade to Growth</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-purple-700 via-indigo-800 to-slate-900 p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 border border-white/30 shadow-md">
              <Calendar className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded-full bg-purple-400/30 border border-purple-300/40 text-purple-100">
                  {t('events_hub_title', business?.language) || 'Host Events & Invitations'}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">{t('events_hub_title', business?.language) || 'Host Events QR'}</h1>
              <p className="text-xs sm:text-sm text-purple-100/90 font-medium mt-1 leading-snug">
                {t('events_hub_desc_sub', business?.language) || 'Host conferences, sales events, parties & meetups. Generate scannable QR codes for invitations & flyers.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Year Filter Bar */}
      <YearFilterBar
        id="events-qr-year-filter"
        selectedYear={yearFilter}
        years={availableYears}
        onChange={handleYearChange}
      />

      {/* QR Generation Mode Selector (ALL vs SINGLE) */}
      <div className="p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-2xl flex items-center gap-1.5 border border-slate-200/80 dark:border-slate-700/80">
        <button
          type="button"
          onClick={() => setSelectedItemId('all')}
          className={`flex-1 py-2.5 px-3 rounded-xl font-black text-xs transition flex items-center justify-center gap-2 cursor-pointer ${
            isAllSelected
              ? 'bg-purple-700 text-white shadow-sm ring-2 ring-purple-500/20'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700/60'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>{t('all_events_and_invitations', business?.language)}</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${isAllSelected ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'}`}>
            {visibleItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isAllSelected) {
              setSelectedItemId(visibleItems.length > 0 ? visibleItems[0].id : '');
            }
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl font-black text-xs transition flex items-center justify-center gap-2 cursor-pointer ${
            !isAllSelected
              ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-400 shadow-sm border border-slate-200 dark:border-slate-700'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700/60'
          }`}
        >
          <Ticket className="w-4 h-4" />
          <span>{t('single_event_qr_code', business?.language)}</span>
        </button>
      </div>

      {/* Single Event Selector Bar when Single mode is active */}
      {!isAllSelected && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('select_active_event_lbl', business?.language)} ({visibleItems.length})
            </span>
            {canUploadQr && (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="text-xs font-extrabold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('add_new_event', business?.language)}</span>
              </button>
            )}
          </div>

          {visibleItems.length > 0 ? (
            <div className="flex items-center gap-2 min-w-0 w-full">
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                className="flex-1 min-w-0 w-full truncate px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
              >
                {visibleItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.title} ({it.startDate || 'Upcoming'})
                  </option>
                ))}
              </select>

              {activeItem && (canEditQr || canDeleteQr) && (
                <div className="flex items-center gap-1 shrink-0">
                  {canEditQr && (
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(activeItem)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-200 transition cursor-pointer"
                      title={t('edit_event', business?.language)}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  )}
                  {canDeleteQr && (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteItem(activeItem.id, e)}
                      className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
              {t('no_events_yet', business?.language)}
            </p>
          )}
        </div>
      )}

      {/* Active Event Showcase Card */}
      {(activeItem || isAllSelected) ? (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-800/90 rounded-2xl sm:rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row items-center gap-6 justify-between">
            {/* Live QR Image Box */}
            <div className="flex flex-col items-center gap-2.5 shrink-0 w-full sm:w-auto">
              {/* QR Code Name Input on Top */}
              <div className="w-full max-w-[240px] sm:max-w-[260px] text-left mb-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1 flex items-center justify-between">
                  <span>{t('qr_code_name', business?.language) || 'QR Code Name'}</span>
                  {tableNumberForPrint && (
                    <span className="text-[9px] text-purple-600 dark:text-purple-400 font-medium">{t('included_on_downloads', business?.language)}</span>
                  )}
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    placeholder={t('qr_name_placeholder', business?.language)}
                    value={tableNumberForPrint}
                    onChange={(e) => setTableNumberForPrint(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                  />
                  {tableNumberForPrint && (
                    <button
                      type="button"
                      onClick={() => setTableNumberForPrint('')}
                      className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      title="Clear"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div
                className="p-3.5 rounded-2xl shadow-xl transition-all flex flex-col items-center justify-center"
                style={{
                  backgroundColor: activeBoxBgColor,
                  borderColor:
                    activeBoxBorderColor && activeBoxBorderColor !== 'transparent'
                      ? activeBoxBorderColor
                      : `${activeDarkColor}40`,
                  borderWidth: activeBoxBorderColor === 'transparent' ? '0px' : '4px',
                  borderStyle: 'solid',
                }}
              >
                {tableNumberForPrint && (
                  <span className="mb-2 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-600 text-white shadow-2xs">
                    {tableNumberForPrint}
                  </span>
                )}
                {activeQrDataUrl ? (
                  <img
                    src={activeQrDataUrl}
                    alt={isAllSelected ? 'ALL Events QR Code' : (activeItem?.title || 'Event QR')}
                    className="w-48 h-48 sm:w-56 sm:h-56 object-contain rounded-lg"
                    style={{
                      backgroundColor: activeLightColor,
                      padding: '4px',
                      borderRadius: '12px',
                    }}
                  />
                ) : (
                  <div className="w-48 h-48 sm:w-56 sm:h-56 flex items-center justify-center text-slate-400">
                    {t('generating_qr', business?.language)}
                  </div>
                )}
              </div>

              {/* Dedicated QR Code & Box Editor Button Near QR Code */}
              {canEditQr && (
                <div className="mt-1 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setIsEditingQrColors(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-800 text-xs font-bold transition active:scale-95 shadow-xs cursor-pointer"
                  >
                    <Palette className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span>{t('qr_box_editor', business?.language)}</span>
                  </button>
                </div>
              )}

              {!isAllSelected && activeItem?.ctaText && (
                <span className="text-[11px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-3 py-1 rounded-full border border-purple-200 dark:border-purple-800/60">
                  {activeItem.ctaText}
                </span>
              )}
            </div>

            {/* Info & Action Controls */}
            <div className="flex-1 min-w-0 space-y-4 w-full text-left">
              {isAllSelected ? (
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 mb-1.5">
                    <Layers className="w-3 h-3" />
                    {t('our_events_hub', business?.language)} {visibleItems.length > 0 ? `(${visibleItems.length})` : ''}
                  </span>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                    {t('our_events', business?.language)}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {t('events_hub_desc', business?.language)}
                  </p>

                  {visibleItems.length > 0 && (
                    <div className="mt-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        {t('upcoming_events', business?.language)} ({visibleItems.length})
                      </span>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {visibleItems.map((it) => (
                          <div key={it.id} className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-xs">
                            <span className="font-bold truncate text-slate-800 dark:text-slate-200">{it.title}</span>
                            <span className="text-[10px] text-purple-600 dark:text-purple-400 font-semibold shrink-0">{it.startDate || 'Upcoming'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : activeItem ? (
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 mb-1.5">
                    <Calendar className="w-3 h-3" />
                    {t('event_invitation', business?.language)}
                  </span>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                    {activeItem.title}
                  </h2>
                </div>
              ) : null}

              {!isAllSelected && (
                <>
                  {/* Event Photos Showcase Gallery */}
                    {activeItem?.photos && activeItem.photos.length > 0 && (
                      <div className="grid grid-cols-3 gap-2 my-3">
                        {activeItem.photos.map((photo, pIdx) => (
                          <div key={pIdx} className="aspect-video sm:aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-xs bg-slate-100 dark:bg-slate-900">
                            <img src={photo} alt={`Event Photo ${pIdx + 1}`} className="w-full h-full object-cover" />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 space-y-1.5">
                      {activeItem && formatEventDateTime(activeItem) && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                          <Clock className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                          <span>{formatEventDateTime(activeItem)}</span>
                        </div>
                      )}

                      {activeItem?.location && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                          <MapPin className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                          <span>Location: {activeItem.location}</span>
                        </div>
                      )}

                      {activeItem?.contactPhone && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                          <Phone className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                          <span>Phone: {activeItem.contactPhone}</span>
                        </div>
                      )}

                      {activeItem?.contactEmail && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                          <Mail className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                          <a href={`mailto:${activeItem.contactEmail}`} className="hover:underline text-purple-600 dark:text-purple-400">
                            {t('email_label', business?.language)}: {activeItem.contactEmail}
                          </a>
                        </div>
                      )}

                      {(() => {
                        const siteUrl = activeItem?.websiteUrl || (activeItem?.rsvpUrl && !/wa\.me\/|whatsapp\.com\//i.test(activeItem.rsvpUrl) ? activeItem.rsvpUrl : '');
                        if (!siteUrl) return null;
                        return (
                          <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                            <Globe className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                            <a href={siteUrl} target="_blank" rel="noopener noreferrer" className="hover:underline text-purple-600 dark:text-purple-400 break-all">
                              Website: {siteUrl}
                            </a>
                          </div>
                        );
                      })()}
                    </div>

                    <a
                      href={activeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 font-medium mt-2 break-all"
                    >
                      <span>{t('event_page_link', business?.language)}: {activeUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>

                    {activeItem?.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                        {activeItem.description}
                      </p>
                    )}

                    {activeItem?.guestOfHonor && (
                      <div className="mt-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/40 text-xs">
                        <span className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 block">Guest of Honor</span>
                        <span className="font-bold text-amber-900 dark:text-amber-200">{activeItem.guestOfHonor}</span>
                      </div>
                    )}

                    {activeItem?.speakers && activeItem.speakers.length > 0 && (
                      <div className="mt-2 p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/40 text-xs">
                        <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 block mb-1">Key Speakers</span>
                        <div className="flex flex-wrap gap-1">
                          {activeItem.speakers.map((sp, idx) => (
                            <span key={idx} className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 font-semibold text-[11px] text-indigo-900 dark:text-indigo-200">
                              {sp}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Action Buttons Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="col-span-2 sm:col-span-1 p-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('download_png', business?.language)}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isCopied ? t('copied_badge', business?.language) : t('copy_link', business?.language)}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{t('share_link', business?.language)}</span>
                </button>

                {onOpenCustomerView && (
                  <button
                    type="button"
                    onClick={() => {
                      const page = isAllSelected || !activeItem
                        ? QRHostingService.convertEventsHubToHostedPage(items, business)
                        : QRHostingService.convertEventToHostedPage(activeItem, business);
                      onOpenCustomerView(page);
                    }}
                    className="p-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/60 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 font-bold text-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t('customer_preview_btn', business?.language)}</span>
                  </button>
                )}

                {!isAllSelected && activeUrl && (
                  <a
                    href={activeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer text-center"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{t('open_event_page', business?.language)}</span>
                  </a>
                )}

                {!isAllSelected && activeItem && canEditQr && (
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(activeItem)}
                    className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{t('edit_event', business?.language)}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Printable Table Stand / Wall Poster Generator Card */}
          <div className="bg-purple-50/70 dark:bg-purple-950/30 rounded-3xl p-5 border border-purple-200 dark:border-purple-800/80 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Printer className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-purple-950 dark:text-purple-200">
                  {t('print_poster_title', business?.language)}
                </h3>
                <p className="text-xs text-purple-700 dark:text-purple-400">
                  {t('print_poster_desc', business?.language)}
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
                  placeholder={t('qr_name_placeholder', business?.language)}
                  value={tableNumberForPrint}
                  onChange={(e) => setTableNumberForPrint(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-800 text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-none"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleDownloadTableStandPdf}
                  disabled={isGeneratingPdf}
                  className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-98 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isGeneratingPdf ? t('generating_pdf', business?.language) : t('download_poster_pdf', business?.language)}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowFlyerPosterModal(true)}
              disabled={!activeQrDataUrl}
              className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 hover:bg-purple-100/70 dark:hover:bg-purple-950/60 text-purple-800 dark:text-purple-300 font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Upload Business Flyer & Place QR (A4 / A3 / Table Sizes)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800/90 rounded-2xl sm:rounded-3xl p-8 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto">
            <Calendar className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
              {t('no_events_created_title', business?.language)}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {t('no_events_created_desc', business?.language)}
            </p>
          </div>
          {canUploadQr && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white font-bold text-xs shadow-md shadow-purple-700/20 active:scale-95 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('add_new_event', business?.language)}</span>
            </button>
          )}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {showModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[88dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden text-slate-900 dark:text-white my-auto">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black">
                    {editingItem ? (t('edit_event_modal_title', business?.language) || 'Edit Event QR') : (t('add_event_modal_title', business?.language) || 'Create Event QR')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('events_hub_desc_sub', business?.language) || 'Configure event title, dates, photos & RSVP details'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form id="event-qr-form" onSubmit={handleSaveForm} className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 min-h-0">
              {/* Event Title */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                  {t('event_title_name', business?.language)} *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Annual Tech Summit, Grand Opening, Wedding"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              {/* Event Dates (Optional) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  {t('event_dates_optional', business?.language)}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-1 font-medium">{t('start_date', business?.language)}</span>
                    <input
                      type="date"
                      value={formStartDate}
                      onChange={(e) => setFormStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-1 font-medium">{t('end_date', business?.language)}</span>
                    <input
                      type="date"
                      value={formEndDate}
                      onChange={(e) => setFormEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Event Times (Optional) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  {t('event_times_optional', business?.language)}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-1 font-medium">{t('start_time', business?.language)}</span>
                    <input
                      type="time"
                      value={formStartTime}
                      onChange={(e) => setFormStartTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-1 font-medium">{t('end_time', business?.language)}</span>
                    <input
                      type="time"
                      value={formEndTime}
                      onChange={(e) => setFormEndTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Event Photos Upload (Up to 3 Photos, Optional) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('event_photos_up_to_3', business?.language)}
                  </label>
                  <span className="text-[11px] text-slate-400 font-medium">
                    {formPhotos.length}/3 photos
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {formPhotos.map((photo, index) => (
                    <div key={index} className="relative aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 group bg-slate-100 dark:bg-slate-800">
                      <img src={photo} alt={`Event Photo ${index + 1}`} className="w-full h-full object-cover" />
                      {canDeleteQr && (
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(index)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-rose-600 text-white shadow-md hover:bg-rose-700 transition cursor-pointer"
                          title="Remove photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}

                  {canUploadQr && formPhotos.length < 3 && (
                    <label className={`aspect-square rounded-2xl border-2 border-dashed border-purple-300 dark:border-purple-800/60 hover:border-purple-500 bg-purple-50/50 dark:bg-purple-950/20 flex flex-col items-center justify-center gap-1 cursor-pointer transition text-purple-600 dark:text-purple-400 ${isUploadingPhoto ? 'opacity-50 pointer-events-none' : ''}`}>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={handlePhotoUpload}
                        disabled={isUploadingPhoto}
                      />
                      {isUploadingPhoto ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <>
                          <Camera className="w-5 h-5" />
                          <span className="text-[10px] font-bold">{t('add_photo', business?.language)}</span>
                        </>
                      )}
                    </label>
                  )}
                </div>
              </div>

              {/* Venue / Location */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                  {t('event_location_venue', business?.language)}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Main Auditorium, City Center, Kampala"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              {/* RSVP Mode Selector */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  {t('rsvp_ticket_reg', business?.language)} *
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setRsvpMode('phone')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      rsvpMode === 'phone'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{t('whatsapp_phone_rsvp', business?.language)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRsvpMode('url')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      rsvpMode === 'url'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{t('online_link_tickets', business?.language)}</span>
                  </button>
                </div>

                {rsvpMode === 'phone' ? (
                  <PhoneInputField
                    id="event-rsvp-phone"
                    label={`${t('whatsapp_phone_rsvp', business?.language)} *`}
                    icon={MessageCircle}
                    value={formRsvpPhone}
                    onChange={(val) => setFormRsvpPhone(val)}
                    placeholder="700 123 456"
                    required
                    defaultCountryCode="+256"
                    helpText={t('whatsapp_phone_help', business?.language)}
                  />
                ) : (
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      {t('event_website_tickets_url', business?.language)} *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="https://event.com/rsvp or https://forms.gle/..."
                      value={formRsvpUrl}
                      onChange={(e) => setFormRsvpUrl(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-mono focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                    />
                  </div>
                )}
              </div>

              {/* Event Inquiries / Organizer Contact Phone */}
              <PhoneInputField
                id="event-contact-phone"
                label={t('organizer_inquiries_phone', business?.language)}
                icon={Phone}
                value={formContactPhone}
                onChange={(val) => setFormContactPhone(val)}
                placeholder="700 123 456"
                defaultCountryCode="+256"
                helpText="Direct phone with country flag for attendees to call or message with event inquiries"
              />

              {/* Event Inquiries / Organizer Contact Email */}
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>{t('organizer_contact_email', business?.language)}</span>
                </label>
                <input
                  type="email"
                  placeholder="e.g. events@yourbrand.com or info@domain.com"
                  value={formContactEmail}
                  onChange={(e) => setFormContactEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {t('organizer_email_help', business?.language)}
                </p>
              </div>

              {/* Event Website URL (Optional) */}
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>Event Website URL (Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="https://yourevent.com"
                  value={formWebsiteUrl}
                  onChange={(e) => setFormWebsiteUrl(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-mono focus:ring-2 focus:ring-purple-500 focus:outline-hidden text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                />
              </div>

              {/* Call-To-Action Text */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                  {t('call_to_action_text', business?.language)}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Scan to RSVP & Join Event"
                  value={formCta}
                  onChange={(e) => setFormCta(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              {/* Guest of Honor */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                  Guest of Honor (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Honorable Minister Jane Doe, CEO John Smith"
                  value={formGuestOfHonor}
                  onChange={(e) => setFormGuestOfHonor(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              {/* Key Speakers */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                  Key Speakers (Comma Separated, Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Alex Musisi, Sarah Connor, Mark Cuban"
                  value={formSpeakers}
                  onChange={(e) => setFormSpeakers(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              {/* Description / Agenda */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                  {t('optional_desc_agenda', business?.language)}
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Join us for guest speakers, live demos, and networking."
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>
            </form>

            {/* Sticky Footer */}
            <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex gap-2.5 shrink-0 z-10">
              <button
                type="submit"
                form="event-qr-form"
                className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{editingItem ? t('save_changes', business?.language) : (t('create_event_qr_btn', business?.language) || t('save_event_qr', business?.language))}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition cursor-pointer"
              >
                {t('cancel', business?.language)}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Event / Event Photo Confirmation Modal */}
      <QrDeleteConfirmModal
        isOpen={Boolean(pendingDelete)}
        title={pendingDelete?.type === 'photo' ? 'Delete Event Photo?' : 'Delete Event QR Code?'}
        description={
          pendingDelete?.type === 'photo'
            ? 'Are you sure you want to delete this event photo from cloud storage?'
            : `Are you sure you want to permanently delete "${pendingDelete?.type === 'event' ? pendingDelete.item.title : ''}"?`
        }
        warningText={
          pendingDelete?.type === 'photo'
            ? 'Warning: Deleting this photo will remove it from your live Event QR code page and may affect guests scanning your Event QR.'
            : 'Warning: Deleting this Event QR will stop your live QR code from working. Guests scanning printed invitations, posters, or shared links will no longer be able to open it.'
        }
        confirmLabel={pendingDelete?.type === 'photo' ? 'Delete Photo' : 'Delete Event QR'}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.type === 'event') {
            confirmPendingEventDelete(pendingDelete.item);
          } else {
            confirmPendingPhotoRemove(pendingDelete.index);
          }
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
      <FlyerQrPosterModal
        isOpen={showFlyerPosterModal}
        onClose={() => setShowFlyerPosterModal(false)}
        qrValue={activeUrl}
        qrDataUrl={activeQrDataUrl}
        title={isAllSelected ? (business.name || 'Events') : (activeItem?.title || business.name || 'Event')}
        defaultLabel={tableNumberForPrint}
        accentColor={activeDarkColor}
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
