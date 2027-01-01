import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import {
  QRCodeHostedPage,
  QRMenuItem,
  QRBusinessPhoto,
  EventQrItem,
  RoomQrItem,
  WebsiteAppQrItem,
  SocialQrItem,
  BusinessProfile,
  InventoryProduct,
  PublicStockProduct,
  PublicStockProductVariant,
} from '../types';
import { saveJsPdf, SaveFileResult } from './fileSaver';
import { CloudflareService } from './cloudflareService';
import { StorageService } from './storage';
import { getCategoryPathNames } from '../utils/categoryTree';
import {
  buildSubdomainOrigin,
  extractBusinessSubdomainFromHostname,
  sanitizeSubdomainSlug,
} from '../utils/subdomain';

const PUBLIC_QR_BASE_URL = 'https://briivu.com';

export class QRHostingService {
  /**
   * Resolves the public custom QR domain base URL for customer links
   */
  private static getWorkerBaseUrl(): string {
    try {
      const config = CloudflareService.getConfig();
      const customPublic = (config.publicDomainUrl || '').trim();
      if (
        customPublic &&
        /^https?:\/\//i.test(customPublic) &&
        !customPublic.includes('workers.dev') &&
        !customPublic.includes('brivu.shapesmm.com')
      ) {
        return customPublic.endsWith('/') ? customPublic.slice(0, -1) : customPublic;
      }
      let url = (config.workerUrl || '').trim();
      if (
        !url ||
        url.includes('localhost') ||
        url.includes('127.0.0.1') ||
        url.includes('brivu.shapesmm7.workers.dev') ||
        url.includes('brivu.shapesmm.com') ||
        url.includes('briivu.com') ||
        url.includes('.workers.dev')
      ) {
        url = PUBLIC_QR_BASE_URL;
      }
      return url.endsWith('/') ? url.slice(0, -1) : url;
    } catch {
      return PUBLIC_QR_BASE_URL;
    }
  }

  /**
   * Resolves the business's dedicated public storefront origin (`https://<slug>.briivu.com`)
   * for all live customer-facing pages while merchant login remains on `https://briivu.com`.
   */
  static getPublicSubdomainBaseUrl(subdomainOverride?: string): { base: string; usesSubdomain: boolean } {
    try {
      const config = CloudflareService.getConfig();
      const customPublic = (config.publicDomainUrl || '').trim();
      if (
        customPublic &&
        /^https?:\/\//i.test(customPublic) &&
        !customPublic.includes('workers.dev') &&
        !customPublic.includes('brivu.shapesmm.com') &&
        !/^https?:\/\/(?:[^/]+\.)?briivu\.com(?:\/|$)/i.test(customPublic)
      ) {
        return {
          base: customPublic.endsWith('/') ? customPublic.slice(0, -1) : customPublic,
          usesSubdomain: false,
        };
      }
      const rawSubdomain = subdomainOverride || StorageService.getProfile()?.subdomain || '';
      const slug = sanitizeSubdomainSlug(rawSubdomain);
      if (slug) {
        return {
          base: buildSubdomainOrigin(slug),
          usesSubdomain: true,
        };
      }
    } catch {
      // ignore
    }
    return {
      base: this.getWorkerBaseUrl(),
      usesSubdomain: false,
    };
  }

  private static cleanText(txt: string | undefined): string {
    if (!txt) return '';
    let cleaned = txt;
    cleaned = cleaned.replace(/verified online portals/gi, '');
    cleaned = cleaned.replace(/verified official websites/gi, '');
    cleaned = cleaned.replace(/portals & mobile apps/gi, '');
    cleaned = cleaned.replace(/verified official channels/gi, '');
    cleaned = cleaned.replace(/upcoming events hub/gi, '');
    cleaned = cleaned.replace(/official websites & apps/gi, 'our sites');
    cleaned = cleaned.replace(/business events hub/gi, 'our Events');
    cleaned = cleaned.replace(/official social media hub/gi, 'our social media platforms');
    cleaned = cleaned.replace(/\s+/g, ' ').trim();
    cleaned = cleaned.replace(/,\s*,/g, ',').replace(/^,|,$/g, '').trim();
    return cleaned;
  }

  static resolveOwnerEmail(emailOverride?: string, preferOverride = false): string {
    if (preferOverride && emailOverride && emailOverride.includes('@')) {
      return emailOverride.toLowerCase().trim();
    }
    // Signed-in account email is canonical for D1/R2 QR storage so links match saved cloud records
    const user = StorageService.getAuthUser();
    if (user && user.email && user.email.includes('@')) {
      return user.email.toLowerCase().trim();
    }
    const authEmail = StorageService.getAuthenticatedEmail();
    if (authEmail && authEmail.includes('@')) {
      return authEmail.toLowerCase().trim();
    }
    if (emailOverride && emailOverride.includes('@')) {
      return emailOverride.toLowerCase().trim();
    }
    const profile = StorageService.getProfile();
    if (profile && profile.email && profile.email.includes('@')) {
      return profile.email.toLowerCase().trim();
    }
    const brivuId = StorageService.getBrivuUserId();
    if (brivuId && brivuId.includes('@')) {
      return brivuId.toLowerCase().trim();
    }
    return '';
  }

  static formatBusinessPageId(pageId: string): string {
    const id = (pageId || '').trim();
    if (!id || id === 'default' || id === 'latest') {
      return 'business-latest';
    }
    if (id.startsWith('business-')) return id;
    if (id.startsWith('qr-')) return id.replace(/^qr-/, 'business-');
    if (id.includes('socials') || id.includes('websites') || id.includes('events')) {
      return id;
    }
    return `business-${id}`;
  }

  /**
   * Generates direct URL for the unified Business Hub page (subdomain-first)
   */
  static getCustomerBusinessHubUrl(businessName?: string, emailOverride?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      return base;
    }
    const cleanName = (businessName || 'briivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `business-hub-${cleanName}`;
    const email = this.resolveOwnerEmail(emailOverride);
    const emailParam = email ? `?email=${encodeURIComponent(email)}` : '';
    return `${base}/qr/${encodeURIComponent(hubId)}${emailParam}`;
  }

  /**
   * Generates a clean URL for customer scanning with optional specific tab targeting
   */
  static getCustomerPageUrl(
    pageId: string,
    targetTab?: string,
    emailOverride?: string,
    context?: { table?: string; room?: string }
  ): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    const email = this.resolveOwnerEmail(emailOverride);
    const queryParts: string[] = [];
    if (targetTab && targetTab !== 'all') {
      queryParts.push(`tab=${encodeURIComponent(targetTab)}`);
    }
    if (context?.table && context.table.trim()) {
      queryParts.push(`table=${encodeURIComponent(context.table.trim())}`);
    }
    if (context?.room && context.room.trim()) {
      queryParts.push(`room=${encodeURIComponent(context.room.trim())}`);
    }
    if (!usesSubdomain && email) {
      queryParts.push(`email=${encodeURIComponent(email)}`);
    }
    const queryString = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
    const cleanId = this.formatBusinessPageId(pageId);
    if (usesSubdomain) {
      const lowerId = cleanId.toLowerCase();
      if (lowerId === 'business-latest' || lowerId === 'business-default' || lowerId.startsWith('business-hub-')) {
        if (targetTab === 'menu-images') {
          const restParts = queryParts.filter((part) => part !== 'tab=menu-images');
          const restQuery = restParts.length > 0 ? `?${restParts.join('&')}` : '';
          return `${base}/menu-images${restQuery}`;
        }
        return `${base}${queryString}`;
      }
      if (lowerId.startsWith('customer-orders')) {
        return `${base}/orders${queryString}`;
      }
      if (lowerId.startsWith('stock-') || lowerId === 'stock') {
        return `${base}/stock${queryString}`;
      }
      if (lowerId.startsWith('events-hub-') || lowerId === 'events') {
        return `${base}/events${queryString}`;
      }
      if (lowerId.startsWith('websites-hub-') || lowerId === 'websites') {
        return `${base}/websites${queryString}`;
      }
      if (lowerId.startsWith('socials-hub-') || lowerId === 'socials') {
        return `${base}/socials${queryString}`;
      }
      if (lowerId.startsWith('rooms-hub-') || lowerId === 'rooms') {
        return `${base}/rooms${queryString}`;
      }
    }
    return `${base}/qr/${encodeURIComponent(cleanId)}${queryString}`;
  }

  /**
   * Generates direct URL for a specific Item
   */
  static getCustomerItemUrl(pageId: string, itemId: string, emailOverride?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    const email = this.resolveOwnerEmail(emailOverride);
    const cleanId = this.formatBusinessPageId(pageId);
    if (usesSubdomain) {
      const lowerId = cleanId.toLowerCase();
      const path =
        lowerId === 'business-latest' || lowerId === 'business-default' || lowerId.startsWith('business-hub-')
          ? ''
          : `/qr/${encodeURIComponent(cleanId)}`;
      return `${base}${path}?tab=menu&itemId=${encodeURIComponent(itemId)}`;
    }
    const emailParam = email ? `&email=${encodeURIComponent(email)}` : '';
    return `${base}/qr/${encodeURIComponent(cleanId)}?tab=menu&itemId=${encodeURIComponent(itemId)}${emailParam}`;
  }

  /**
   * Generates direct URL for a specific Photo
   */
  static getCustomerPhotoUrl(pageId: string, photoId: string, emailOverride?: string, preferOverride = false): string {
    const currentHostSub =
      typeof window !== 'undefined' ? extractBusinessSubdomainFromHostname(window.location.hostname) : null;
    const myEmail = (StorageService.getProfile()?.email || StorageService.getAuthenticatedEmail() || '').toLowerCase().trim();
    const targetEmail = (emailOverride || '').toLowerCase().trim();
    const isForeignOverride = Boolean(preferOverride && targetEmail && myEmail && targetEmail !== myEmail);
    const { base, usesSubdomain } = currentHostSub
      ? { base: buildSubdomainOrigin(currentHostSub), usesSubdomain: true }
      : isForeignOverride
      ? { base: this.getWorkerBaseUrl(), usesSubdomain: false }
      : this.getPublicSubdomainBaseUrl();

    const email = this.resolveOwnerEmail(emailOverride, preferOverride);
    const cleanId = this.formatBusinessPageId(pageId);
    if (usesSubdomain) {
      const lowerId = cleanId.toLowerCase();
      const path =
        lowerId === 'business-latest' || lowerId === 'business-default' || lowerId.startsWith('business-hub-')
          ? ''
          : `/qr/${encodeURIComponent(cleanId)}`;
      return `${base}${path}?tab=photos&photoId=${encodeURIComponent(photoId)}`;
    }
    const emailParam = email ? `&email=${encodeURIComponent(email)}` : '';
    return `${base}/qr/${encodeURIComponent(cleanId)}?tab=photos&photoId=${encodeURIComponent(photoId)}${emailParam}`;
  }

  /**
   * Generates direct URL for an Event's own dedicated page (independent of Business QR)
   */
  static getCustomerEventUrl(eventId: string, emailOverride?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      return `${base}/events/${encodeURIComponent(eventId)}`;
    }
    const email = this.resolveOwnerEmail(emailOverride);
    const emailParam = email ? `?email=${encodeURIComponent(email)}` : '';
    return `${base}/qr/${encodeURIComponent(eventId)}${emailParam}`;
  }

  /**
   * Generates direct URL for the unified Events Hub page
   */
  static getCustomerEventsHubUrl(businessName?: string, emailOverride?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      return `${base}/events`;
    }
    const cleanName = (businessName || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `events-hub-${cleanName}`;
    const email = this.resolveOwnerEmail(emailOverride);
    const emailParam = email ? `?email=${encodeURIComponent(email)}` : '';
    return `${base}/qr/${encodeURIComponent(hubId)}${emailParam}`;
  }

  /**
   * Generates direct URL for the unified Websites & Apps Hub page
   */
  static getCustomerWebsitesHubUrl(businessName?: string, emailOverride?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      return `${base}/websites`;
    }
    const cleanName = (businessName || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `websites-hub-${cleanName}`;
    const email = this.resolveOwnerEmail(emailOverride);
    const emailParam = email ? `?email=${encodeURIComponent(email)}` : '';
    return `${base}/qr/${encodeURIComponent(hubId)}${emailParam}`;
  }

  /**
   * Generates direct URL for the unified Socials Hub page
   */
  static getCustomerSocialsHubUrl(businessName?: string, emailOverride?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      return `${base}/socials`;
    }
    const cleanName = (businessName || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `socials-hub-${cleanName}`;
    const email = this.resolveOwnerEmail(emailOverride);
    const emailParam = email ? `?email=${encodeURIComponent(email)}` : '';
    return `${base}/qr/${encodeURIComponent(hubId)}${emailParam}`;
  }

  /**
   * Generates direct URL for a single Room page
   */
  static getCustomerRoomUrl(roomId: string, emailOverride?: string, roomLabel?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      const q = roomLabel && roomLabel.trim() ? `?room=${encodeURIComponent(roomLabel.trim())}` : '';
      return `${base}/rooms/${encodeURIComponent(roomId)}${q}`;
    }
    const email = this.resolveOwnerEmail(emailOverride);
    const params: string[] = [];
    if (roomLabel && roomLabel.trim()) {
      params.push(`room=${encodeURIComponent(roomLabel.trim())}`);
    }
    if (email) {
      params.push(`email=${encodeURIComponent(email)}`);
    }
    const query = params.length > 0 ? `?${params.join('&')}` : '';
    return `${base}/qr/${encodeURIComponent(roomId)}${query}`;
  }

  /**
   * Generates direct URL for the unified Rooms & Prices Hub page
   */
  static getCustomerRoomsHubUrl(businessName?: string, emailOverride?: string, roomLabel?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      const q = roomLabel && roomLabel.trim() ? `?room=${encodeURIComponent(roomLabel.trim())}` : '';
      return `${base}/rooms${q}`;
    }
    const cleanName = (businessName || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `rooms-hub-${cleanName}`;
    const email = this.resolveOwnerEmail(emailOverride);
    const params: string[] = [];
    if (roomLabel && roomLabel.trim()) {
      params.push(`room=${encodeURIComponent(roomLabel.trim())}`);
    }
    if (email) {
      params.push(`email=${encodeURIComponent(email)}`);
    }
    const query = params.length > 0 ? `?${params.join('&')}` : '';
    return `${base}/qr/${encodeURIComponent(hubId)}${query}`;
  }

  /**
   * Generates direct URL for the standalone Customer Self-Ordering page
   */
  static getCustomerOrdersUrl(businessName?: string, emailOverride?: string, label?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      const q = label && label.trim() ? `?table=${encodeURIComponent(label.trim())}` : '';
      return `${base}/orders${q}`;
    }
    const cleanName = (businessName || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const pageId = `customer-orders-${cleanName}`;
    const email = this.resolveOwnerEmail(emailOverride);
    const params: string[] = [];
    if (label && label.trim()) {
      params.push(`table=${encodeURIComponent(label.trim())}`);
    }
    if (email) {
      params.push(`email=${encodeURIComponent(email)}`);
    }
    const query = params.length > 0 ? `?${params.join('&')}` : '';
    return `${base}/qr/${encodeURIComponent(pageId)}${query}`;
  }

  /**
   * Generates direct URL for the standalone Stock / Products Online Store page
   */
  static getStockQrUrl(businessName?: string, emailOverride?: string, label?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      const q = label && label.trim() ? `?label=${encodeURIComponent(label.trim())}` : '';
      return `${base}/stock${q}`;
    }
    const cleanName = (businessName || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const pageId = `stock-${cleanName}`;
    const email = this.resolveOwnerEmail(emailOverride);
    const params: string[] = [];
    if (label && label.trim()) {
      params.push(`label=${encodeURIComponent(label.trim())}`);
    }
    if (email) {
      params.push(`email=${encodeURIComponent(email)}`);
    }
    const query = params.length > 0 ? `?${params.join('&')}` : '';
    return `${base}/qr/${encodeURIComponent(pageId)}${query}`;
  }

  /**
   * Generates direct URL for the Hotel Menu / Images live QR page
   */
  static getCustomerMenuImagesUrl(businessName?: string, emailOverride?: string): string {
    const { base, usesSubdomain } = this.getPublicSubdomainBaseUrl();
    if (usesSubdomain) {
      return `${base}/menu-images`;
    }
    const cleanName = (businessName || 'briivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `business-hub-${cleanName}`;
    const email = this.resolveOwnerEmail(emailOverride);
    const emailParam = email ? `&email=${encodeURIComponent(email)}` : '';
    return `${base}/qr/${encodeURIComponent(hubId)}?tab=menu-images${emailParam}`;
  }

  /**
   * Converts user cloud backup data into a complete QRCodeHostedPage
   */
  static convertBackupToHostedPage(bData: any): QRCodeHostedPage {
    const pages = Array.isArray(bData?.qrHostedPages) ? bData.qrHostedPages : [];
    const bizPages = pages.filter((p: any) =>
      p &&
      p.pageType !== 'customer_orders' &&
      p.pageType !== 'stock_catalog' &&
      p.pageType !== 'websites_hub' &&
      p.pageType !== 'socials_hub' &&
      p.pageType !== 'events_hub' &&
      p.pageType !== 'event' &&
      p.pageType !== 'rooms_hub' &&
      p.pageType !== 'room' &&
      !String(p.id || '').startsWith('customer-orders') &&
      !String(p.id || '').startsWith('stock-') &&
      !String(p.id || '').startsWith('event-') &&
      !String(p.id || '').startsWith('events-hub') &&
      !String(p.id || '').startsWith('room-') &&
      !String(p.id || '').startsWith('rooms-hub') &&
      !String(p.id || '').startsWith('websites-hub') &&
      !String(p.id || '').startsWith('socials-hub')
    );

    const hasBizContent = (p: any) => Boolean(
      (Array.isArray(p?.menuItems) && p.menuItems.length > 0) ||
      (Array.isArray(p?.photos) && p.photos.length > 0) ||
      (Array.isArray(p?.customPages) && p.customPages.length > 0) ||
      (Array.isArray(p?.staffMembers) && p.staffMembers.length > 0) ||
      (Array.isArray(p?.customSocialLinks) && p.customSocialLinks.length > 0) ||
      p?.phone ||
      p?.whatsapp ||
      p?.address ||
      p?.openingHours ||
      p?.wifiName ||
      p?.logo ||
      p?.coverImage ||
      p?.description ||
      p?.announcement
    );

    const populated = bizPages.find(hasBizContent);
    const profile = bData?.profile || {};
    const fallbackPhotos = Array.isArray(bData?.photos) ? bData.photos : [];
    const cleanWa = (profile.whatsapp || profile.phone || '').replace(/[^0-9]/g, '');

    const stripStockItems = (items: any[]): any[] =>
      Array.isArray(items)
        ? items.filter((item: any) => item && !String(item.id || '').startsWith('prod-'))
        : [];

    if (populated) {
      const photos = Array.isArray(populated.photos) && populated.photos.length > 0
        ? populated.photos
        : fallbackPhotos.map((p: any, idx: number) =>
            typeof p === 'string' ? { id: `photo-${idx}`, url: p, title: 'Photo' } : p
          );
      const rawMenu = Array.isArray(populated.menuItems) ? populated.menuItems : [];
      const menuItems = stripStockItems(rawMenu);
      const hadStockItems = rawMenu.length !== menuItems.length;
      const menuCategories = Array.isArray(populated.menuCategories) && populated.menuCategories.length > 0
        ? populated.menuCategories.filter((c: string) => !(hadStockItems && c === 'Items' && !menuItems.some((m: any) => m.category === 'Items')))
        : ['All'];
      return {
        ...populated,
        photos,
        menuItems,
        menuCategories: menuCategories.length > 0 ? menuCategories : ['All'],
        coverImage: populated.coverImage || photos[0]?.url,
        logo: populated.logo || profile.logo,
      };
    }

    const firstBusinessPage = bizPages[0];
    if (fallbackPhotos.length === 0 && firstBusinessPage) {
      return {
        ...firstBusinessPage,
        menuItems: stripStockItems(firstBusinessPage.menuItems),
      };
    }

    const email = profile.email || bData?.userEmail || bData?.email || '';

    return {
      id: firstBusinessPage?.id || 'default',
      title: profile.name || 'Briivu Business',
      tagline: profile.description || 'Welcome to our official business page',
      description: profile.description || '',
      pageType: 'menu',
      accentColor: profile.themeColor || '#059669',
      theme: 'emerald',
      logo: profile.logo,
      coverImage: fallbackPhotos[0]?.url || (typeof fallbackPhotos[0] === 'string' ? fallbackPhotos[0] : undefined),
      phone: profile.phone || '',
      whatsapp: cleanWa,
      email,
      userEmail: email,
      address: profile.address || '',
      currency: profile.currency || 'UGX',
      openingHours: '',
      allowWhatsAppOrdering: true,
      photos: fallbackPhotos.map((p: any, idx: number) =>
        typeof p === 'string' ? { id: `photo-${idx}`, url: p, title: 'Photo' } : p
      ),
      menuCategories: ['All'],
      menuItems: [],
      qrDarkColor: '#000000',
      qrLightColor: '#ffffff',
      qrEyeColor: '#000000',
      qrBoxBgColor: '#ffffff',
      qrBoxBorderColor: '#cbd5e1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Helper to format 24h time strings (e.g. "14:30") to 12h format with AM/PM (e.g. "2:30 PM")
   */
  static formatTimeToAMPM(timeStr?: string): string {
    if (!timeStr) return '';
    const trimmed = timeStr.trim();
    if (!trimmed) return '';
    if (/am|pm/i.test(trimmed)) return trimmed;
    const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (match) {
      let hours = parseInt(match[1], 10);
      const minutes = match[2];
      const period = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      if (hours === 0) hours = 12;
      return `${hours}:${minutes} ${period}`;
    }
    return trimmed;
  }

  /**
   * Converts an EventQrItem into its own dedicated QRCodeHostedPage for standalone Cloudflare hosting
   */
  static convertEventToHostedPage(event: EventQrItem, business: BusinessProfile): QRCodeHostedPage {
    const cleanPhone = (event.contactPhone || business.phone || business.whatsapp || '').replace(/[^0-9+]/g, '');
    let cleanWa = '';
    if (event.rsvpUrl && event.rsvpUrl.includes('wa.me/')) {
      const match = event.rsvpUrl.match(/wa\.me\/([0-9]+)/);
      if (match && match[1]) {
        cleanWa = match[1];
      }
    }
    if (!cleanWa) {
      cleanWa = cleanPhone.replace(/[^0-9]/g, '');
    }

    const ownerEmail = this.resolveOwnerEmail(business.email);
    const isWaRsvp = Boolean(event.rsvpUrl && /wa\.me\/|whatsapp\.com\//i.test(event.rsvpUrl));
    const rawSite = (event.websiteUrl || (!isWaRsvp ? event.rsvpUrl : '') || '').trim();
    const normalizedWebsiteUrl = rawSite && !/^https?:\/\//i.test(rawSite) && rawSite !== 'https://' && rawSite !== 'http://'
      ? `https://${rawSite}`
      : (rawSite === 'https://' || rawSite === 'http://' ? '' : rawSite);

    const cleanEventAccent = (event.darkColor && /^#[0-9a-f]{3,8}$/i.test(event.darkColor.trim()))
      ? event.darkColor.trim()
      : '#7c3aed';

    const photos: QRBusinessPhoto[] = (event.photos || []).map((url, idx) => ({
      id: `${event.id}-photo-${idx}`,
      url,
      title: event.title,
      description: `Location: ${event.location}`,
      badge: 'Event Photo',
      caption: event.title,
    }));

    const menuItems: QRMenuItem[] = [
      {
        id: `rsvp-${event.id}`,
        name: `${event.title} - Entry & RSVP Pass`,
        category: 'Event Pass & RSVP',
        price: 0,
        description: event.description ? event.description : `${event.location ? `Location: ${event.location}. ` : ''}Click to RSVP!`,
        url: normalizedWebsiteUrl || event.rsvpUrl || undefined,
        websiteUrl: normalizedWebsiteUrl || undefined,
        guestOfHonor: event.guestOfHonor || undefined,
        speakers: event.speakers && event.speakers.length > 0 ? event.speakers : undefined,
        ctaText: event.ctaText || 'RSVP & Join',
        tags: ['RSVP', 'Invitation', 'Entry Pass'],
        isSpecial: true,
        isAvailable: true,
        photoUrl: event.photos?.[0] || undefined,
      },
    ];

    return {
      id: event.id,
      title: this.cleanText(event.title),
      tagline: this.cleanText(event.ctaText || 'Official Event Invitation & RSVP Pass'),
      description: this.cleanText(event.description || ''),
      pageType: 'event',
      accentColor: cleanEventAccent,
      theme: 'indigo',
      coverImage: event.photos?.[0] || undefined,
      logo: event.photos?.[0] || business.logo || undefined,
      phone: event.contactPhone || business.phone || business.whatsapp || '',
      whatsapp: cleanWa,
      email: event.contactEmail || ownerEmail || business.email || '',
      userEmail: ownerEmail || business.email || '',
      address: event.location,
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`,
      socialLinks: normalizedWebsiteUrl ? { website: normalizedWebsiteUrl } : undefined,
      currency: business.currency || 'UGX',
      announcement: undefined,
      allowWhatsAppOrdering: true,
      photos,
      menuCategories: ['Event Pass & RSVP'],
      menuItems,
      eventsQrItems: [event],
      qrDarkColor: event.darkColor || '#7c3aed',
      qrLightColor: event.lightColor || '#ffffff',
      qrEyeColor: event.eyeColor || event.darkColor || '#6d28d9',
      qrBoxBgColor: event.boxBgColor || '#ffffff',
      qrBoxBorderColor: event.boxBorderColor || '#cbd5e1',
      createdAt: event.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Converts all EventQrItems into an Events Hub QRCodeHostedPage
   */
  static convertEventsHubToHostedPage(events: EventQrItem[], business: BusinessProfile): QRCodeHostedPage {
    const cleanName = (business.name || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `events-hub-${cleanName}`;
    const cleanPhone = (business.phone || business.whatsapp || '').replace(/[^0-9+]/g, '');
    const cleanWa = cleanPhone.replace(/[^0-9]/g, '');
    const ownerEmail = this.resolveOwnerEmail(business.email);

    const photos: QRBusinessPhoto[] = events.flatMap((evt) =>
      (evt.photos || []).map((url, idx) => ({
        id: `${evt.id}-photo-${idx}`,
        url,
        title: evt.title,
        description: `Location: ${evt.location}`,
        badge: 'Event Photo',
        caption: evt.title,
      }))
    );

    const menuItems: QRMenuItem[] = events.map((evt) => {
      const isWaRsvp = Boolean(evt.rsvpUrl && /wa\.me\/|whatsapp\.com\//i.test(evt.rsvpUrl));
      const rawSite = (evt.websiteUrl || (!isWaRsvp ? evt.rsvpUrl : '') || '').trim();
      const evtWebsiteUrl = rawSite && !/^https?:\/\//i.test(rawSite) && rawSite !== 'https://' && rawSite !== 'http://'
        ? `https://${rawSite}`
        : (rawSite === 'https://' || rawSite === 'http://' ? '' : rawSite);

      return {
        id: `rsvp-${evt.id}`,
        name: evt.title,
        category: 'Our Events',
        price: 0,
        description: evt.description || '',
        url: evtWebsiteUrl || evt.rsvpUrl || undefined,
        websiteUrl: evtWebsiteUrl || undefined,
        guestOfHonor: evt.guestOfHonor || undefined,
        speakers: evt.speakers && evt.speakers.length > 0 ? evt.speakers : undefined,
        ctaText: evt.ctaText || 'RSVP & Join',
        photoUrl: evt.photos?.[0] || undefined,
        tags: ['RSVP', 'Invitation', 'Entry Pass'],
        isSpecial: true,
        isAvailable: true,
      };
    });

    return {
      id: hubId,
      title: 'Our Events',
      tagline: undefined,
      description: this.cleanText(`Official events, ticket invitations, and RSVP directory for ${business.name || 'our venue'}.`),
      pageType: 'events_hub',
      accentColor: '#7c3aed',
      theme: 'indigo',
      coverImage: photos[0]?.url || undefined,
      logo: business.logo || photos[0]?.url || undefined,
      phone: business.phone || business.whatsapp || '',
      whatsapp: cleanWa,
      email: ownerEmail || business.email || '',
      userEmail: ownerEmail || business.email || '',
      address: business.address || '',
      googleMapsUrl: business.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}` : undefined,
      currency: business.currency || 'UGX',
      announcement: undefined,
      allowWhatsAppOrdering: true,
      photos,
      menuCategories: ['Our Events'],
      menuItems,
      eventsQrItems: events,
      qrDarkColor: '#7c3aed',
      qrLightColor: '#ffffff',
      qrEyeColor: '#6d28d9',
      qrBoxBgColor: '#ffffff',
      qrBoxBorderColor: '#cbd5e1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Converts all WebsiteAppQrItem links into a dedicated unified Websites Hub hosted page
   */
  static convertWebsitesHubToHostedPage(websites: WebsiteAppQrItem[], business: BusinessProfile): QRCodeHostedPage {
    const cleanName = (business.name || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `websites-hub-${cleanName}`;
    const cleanPhone = (business.phone || '').replace(/[^0-9+]/g, '');
    const cleanWa = cleanPhone.replace(/[^0-9]/g, '');

    const menuItems: QRMenuItem[] = websites.map((web) => ({
      id: `web-${web.id}`,
      name: web.title,
      category: 'Our Sites',
      price: 0,
      description: web.description || web.url,
      url: web.url,
      ctaText: web.ctaText || 'Visit Website',
      itemType: web.type,
      phone: web.phone,
      phoneAction: web.phoneAction,
      tags: [web.type, web.ctaText || 'Visit Website'],
      isSpecial: true,
      isAvailable: true,
    }));

    const ownerEmail = this.resolveOwnerEmail(business.email);

    return {
      id: hubId,
      title: 'Our Sites',
      tagline: undefined,
      description: this.cleanText(`Official web links and verified online apps directory for ${business.name || 'our company'}.`),
      pageType: 'websites_hub',
      accentColor: '#2563eb',
      theme: 'indigo',
      coverImage: undefined,
      logo: business.logo || undefined,
      phone: business.phone || '',
      whatsapp: cleanWa,
      email: ownerEmail || business.email || '',
      userEmail: ownerEmail || business.email || '',
      address: business.address || '',
      googleMapsUrl: business.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}` : undefined,
      currency: business.currency || 'USD',
      announcement: `🌐 ${websites.length} Official Link${websites.length === 1 ? '' : 's'} Available`,
      allowWhatsAppOrdering: false,
      photos: [],
      menuCategories: ['Our Sites'],
      menuItems,
      websitesQrItems: websites,
      qrDarkColor: '#2563eb',
      qrLightColor: '#ffffff',
      qrEyeColor: '#1d4ed8',
      qrBoxBgColor: '#ffffff',
      qrBoxBorderColor: '#cbd5e1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Syncs the websites hub page to local storage and Cloudflare
   */
  static async syncAllWebsitesPages(websites: WebsiteAppQrItem[], business: BusinessProfile): Promise<void> {
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email);
      const hubPage = this.convertWebsitesHubToHostedPage(websites, business);
      await CloudflareService.saveSingleQrPage(hubPage, ownerEmail, { immediate: true }).catch(() => {});
      await CloudflareService.syncAllToCloudflare().catch(() => {});
    } catch (err) {
      console.warn('Failed to sync websites hub page to Cloudflare:', err);
    }
  }

  /**
   * Converts all SocialQrItem links into a dedicated unified Socials Hub hosted page
   */
  static convertSocialsHubToHostedPage(socials: SocialQrItem[], business: BusinessProfile): QRCodeHostedPage {
    const cleanName = (business.name || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `socials-hub-${cleanName}`;
    const cleanPhone = (business.phone || '').replace(/[^0-9+]/g, '');
    const cleanWa = cleanPhone.replace(/[^0-9]/g, '');

    const menuItems: QRMenuItem[] = socials.map((soc) => ({
      id: `social-${soc.id}`,
      name: soc.title || soc.customPlatformName || soc.platform,
      category: 'Official Social Media & Messaging',
      price: 0,
      description: soc.prefilledMessage || soc.fullUrl,
      url: soc.fullUrl,
      ctaText: soc.ctaText || 'Connect',
      itemType: soc.platform,
      tags: [soc.platform, soc.ctaText || 'Connect'],
      isSpecial: true,
      isAvailable: true,
    }));

    const ownerEmail = this.resolveOwnerEmail(business.email);

    return {
      id: hubId,
      title: 'our social media platforms',
      tagline: this.cleanText('Connect Across All Official Social Channels & Messaging Apps'),
      description: this.cleanText(`Official verified social media profiles, chat channels, and community links for ${business.name || 'our brand'}.`),
      pageType: 'socials_hub',
      accentColor: '#059669',
      theme: 'emerald',
      coverImage: undefined,
      logo: business.logo || undefined,
      phone: business.phone || '',
      whatsapp: cleanWa,
      email: ownerEmail || business.email || '',
      userEmail: ownerEmail || business.email || '',
      address: business.address || '',
      googleMapsUrl: business.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}` : undefined,
      currency: business.currency || 'USD',
      announcement: `💬 ${socials.length} Official Channel${socials.length === 1 ? '' : 's'} Connected`,
      allowWhatsAppOrdering: false,
      photos: [],
      menuCategories: ['Official Social Media & Messaging'],
      menuItems,
      socialsQrItems: socials,
      qrDarkColor: '#059669',
      qrLightColor: '#ffffff',
      qrEyeColor: '#047857',
      qrBoxBgColor: '#ffffff',
      qrBoxBorderColor: '#cbd5e1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Syncs the socials hub page to local storage and Cloudflare
   */
  static async syncAllSocialsPages(socials: SocialQrItem[], business: BusinessProfile): Promise<void> {
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email);
      const hubPage = this.convertSocialsHubToHostedPage(socials, business);
      await CloudflareService.saveSingleQrPage(hubPage, ownerEmail, { immediate: true }).catch(() => {});
      await CloudflareService.syncAllToCloudflare().catch(() => {});
    } catch (err) {
      console.warn('Failed to sync socials hub page to Cloudflare:', err);
    }
  }

  /**
   * Syncs an individual event page to local storage and Cloudflare D1
   */
  static async syncEventPage(event: EventQrItem, business: BusinessProfile, allEventsOverride?: EventQrItem[]): Promise<void> {
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email);
      const page = this.convertEventToHostedPage(event, business);
      await CloudflareService.saveSingleQrPage(page, ownerEmail, { immediate: true }).catch(() => {});
      // Also update the canonical Events Hub page using full list
      const allEvents = Array.isArray(allEventsOverride) ? allEventsOverride : StorageService.getEventsQrItems();
      const updatedList = [event, ...allEvents.filter((e) => e.id !== event.id)];
      const hubPage = this.convertEventsHubToHostedPage(updatedList, business);
      await CloudflareService.saveSingleQrPage(hubPage, ownerEmail, { immediate: true }).catch(() => {});
      // Trigger Cloudflare D1 full backup sync
      await CloudflareService.syncAllToCloudflare().catch(() => {});
    } catch (err) {
      console.warn('Failed to sync event page to Cloudflare:', err);
    }
  }

  /**
   * Syncs all events and events hub to local storage and Cloudflare D1
   */
  static async syncAllEventsPages(events: EventQrItem[], business: BusinessProfile): Promise<void> {
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email);
      const hubPage = this.convertEventsHubToHostedPage(events, business);
      await CloudflareService.saveSingleQrPage(hubPage, ownerEmail, { immediate: true }).catch(() => {});
      for (const evt of events) {
        const page = this.convertEventToHostedPage(evt, business);
        await CloudflareService.saveSingleQrPage(page, ownerEmail, { immediate: true }).catch(() => {});
      }
      await CloudflareService.syncAllToCloudflare().catch(() => {});
    } catch (err) {
      console.warn('Failed to sync all event pages to Cloudflare:', err);
    }
  }

  /**
   * Removes an event's dedicated page when deleted
   */
  static async removeEventPage(eventId: string, business: BusinessProfile): Promise<void> {
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email);
      const allPages = StorageService.getHostedQRPages();
      const remainingPages = allPages.filter((p) => p.id !== eventId);
      StorageService.saveHostedQRPagesLocalOnly(remainingPages);

      await CloudflareService.deleteHostedQrPage(eventId).catch(() => {});

      const remainingEvents = StorageService.getEventsQrItems().filter((e) => e.id !== eventId);
      if (remainingEvents.length === 0) {
        await CloudflareService.deleteHostedQrPage('events').catch(() => {});
        await CloudflareService.deleteHostedQrPage('events-hub-all').catch(() => {});
      } else {
        const hubPage = this.convertEventsHubToHostedPage(remainingEvents, business);
        await CloudflareService.saveSingleQrPage(hubPage, ownerEmail, { immediate: true }).catch(() => {});
      }

      await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
    } catch (err) {
      console.warn('Failed to remove event page from Cloudflare:', err);
    }
  }

  /**
   * Converts a single RoomQrItem into its dedicated QRCodeHostedPage
   */
  static convertRoomToHostedPage(room: RoomQrItem, business: BusinessProfile): QRCodeHostedPage {
    const cleanPhone = (room.whatsappPhone || business.whatsapp || business.phone || '').replace(/[^0-9+]/g, '');
    const cleanWa = cleanPhone.replace(/[^0-9]/g, '');
    const ownerEmail = this.resolveOwnerEmail(business.email);
    const currency = business.currency || room.currency || 'UGX';

    const cleanAccent =
      room.darkColor && /^#[0-9a-f]{3,8}$/i.test(room.darkColor.trim())
        ? room.darkColor.trim()
        : '#059669';

    const isRemotePhotoUrl = (u?: string): boolean =>
      Boolean(u && !String(u).trim().startsWith('data:'));

    const photos: QRBusinessPhoto[] = (room.photos || [])
      .filter((url) => isRemotePhotoUrl(url))
      .map((url, idx) => ({
        id: `${room.id}-photo-${idx}`,
        url,
        title: room.name,
        description: `${currency} ${Number(room.pricePerNight || 0).toLocaleString()} / night • ${room.occupancy}`,
        badge: room.isAvailable ? 'Available' : 'Booked',
        caption: room.name,
      }));

    const firstRemotePhoto = (room.photos || []).find((u) => isRemotePhotoUrl(u));

    const menuItems: QRMenuItem[] = [
      {
        id: `room-item-${room.id}`,
        name: room.name,
        category: 'Rooms & Suites',
        price: Number(room.pricePerNight || 0),
        size: room.occupancy,
        description: room.description || '',
        photoUrl: firstRemotePhoto || undefined,
        isAvailable: room.isAvailable !== false,
        tags: room.amenities || [],
        ctaText: room.ctaText || 'Book Room',
      },
    ];

    return {
      id: room.id,
      title: this.cleanText(room.name),
      tagline: this.cleanText(`${currency} ${Number(room.pricePerNight || 0).toLocaleString()} / night • ${room.occupancy}`),
      description: this.cleanText(room.description || ''),
      pageType: 'room',
      accentColor: cleanAccent,
      theme: 'emerald',
      coverImage: firstRemotePhoto || undefined,
      logo: business.logo || firstRemotePhoto || undefined,
      phone: room.whatsappPhone || business.phone || business.whatsapp || '',
      whatsapp: cleanWa,
      email: ownerEmail || business.email || '',
      userEmail: ownerEmail || business.email || '',
      address: business.address || '',
      googleMapsUrl: business.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}` : undefined,
      currency,
      announcement: undefined,
      allowWhatsAppOrdering: true,
      photos,
      menuCategories: ['Rooms & Suites'],
      menuItems,
      roomsQrItems: [room],
      qrDarkColor: room.darkColor || '#059669',
      qrLightColor: room.lightColor || '#ffffff',
      qrEyeColor: room.eyeColor || room.darkColor || '#047857',
      qrBoxBgColor: room.boxBgColor || '#ffffff',
      qrBoxBorderColor: room.boxBorderColor || '#cbd5e1',
      createdAt: room.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Converts all RoomQrItems into a unified Rooms Hub QRCodeHostedPage
   */
  static convertRoomsHubToHostedPage(rooms: RoomQrItem[], business: BusinessProfile): QRCodeHostedPage {
    const cleanName = (business.name || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const hubId = `rooms-hub-${cleanName}`;
    const cleanPhone = (business.whatsapp || business.phone || '').replace(/[^0-9+]/g, '');
    const cleanWa = cleanPhone.replace(/[^0-9]/g, '');
    const ownerEmail = this.resolveOwnerEmail(business.email);
    const currency = business.currency || 'UGX';
    const isRemotePhotoUrl = (u?: string): boolean =>
      Boolean(u && !String(u).trim().startsWith('data:'));

    const photos: QRBusinessPhoto[] = rooms.flatMap((room) =>
      (room.photos || [])
        .filter((url) => isRemotePhotoUrl(url))
        .map((url, idx) => ({
          id: `${room.id}-photo-${idx}`,
          url,
          title: room.name,
          description: `${room.currency || currency} ${Number(room.pricePerNight || 0).toLocaleString()} / night • ${room.occupancy}`,
          badge: room.isAvailable ? 'Available' : 'Booked',
          caption: room.name,
        }))
    );

    const menuItems: QRMenuItem[] = rooms.map((room) => {
      const firstRemote = (room.photos || []).find((u) => isRemotePhotoUrl(u));
      return {
        id: `room-item-${room.id}`,
        name: room.name,
        category: 'Rooms',
        price: Number(room.pricePerNight || 0),
        size: room.occupancy,
        description: room.description || '',
        photoUrl: firstRemote || undefined,
        isAvailable: room.isAvailable !== false,
        tags: room.amenities || [],
        ctaText: room.ctaText || 'Book',
      };
    });

    return {
      id: hubId,
      title: business.name ? `${business.name} — Rooms` : 'Rooms',
      tagline: `Browse rooms, photos, nightly rates & book instantly on WhatsApp`,
      description: `Explore all rooms, nightly rates, guest capacity, amenities, and photos for ${business.name || 'our property'}.`,
      pageType: 'rooms_hub',
      accentColor: '#059669',
      theme: 'emerald',
      coverImage: photos[0]?.url || undefined,
      logo: business.logo || photos[0]?.url || undefined,
      phone: business.phone || business.whatsapp || '',
      whatsapp: cleanWa,
      email: ownerEmail || business.email || '',
      userEmail: ownerEmail || business.email || '',
      address: business.address || '',
      googleMapsUrl: business.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}` : undefined,
      currency,
      announcement: undefined,
      allowWhatsAppOrdering: true,
      photos,
      menuCategories: ['Rooms'],
      menuItems,
      roomsQrItems: rooms,
      qrDarkColor: '#059669',
      qrLightColor: '#ffffff',
      qrEyeColor: '#047857',
      qrBoxBgColor: '#ffffff',
      qrBoxBorderColor: '#cbd5e1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Syncs Rooms Hub + individual room page to Cloudflare D1 in parallel (immediate)
   */
  static async syncRoomPage(
    room: RoomQrItem,
    business: BusinessProfile,
    allRoomsOverride?: RoomQrItem[]
  ): Promise<{ success: boolean; message?: string }> {
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email);
      const page = this.convertRoomToHostedPage(room, business);
      const allRooms = Array.isArray(allRoomsOverride) ? allRoomsOverride : StorageService.getRoomsQrItems();
      const updatedList = allRooms.some((r) => r.id === room.id)
        ? allRooms.map((r) => (r.id === room.id ? room : r))
        : [room, ...allRooms];
      const hubPage = this.convertRoomsHubToHostedPage(updatedList, business);

      const [hubRes, singleRes] = await Promise.all([
        CloudflareService.saveSingleQrPage(hubPage, ownerEmail, { immediate: true }).catch((e) => ({
          success: false,
          message: e instanceof Error ? e.message : 'Failed to save rooms directory',
        })),
        CloudflareService.saveSingleQrPage(page, ownerEmail, { immediate: true }).catch((e) => ({
          success: false,
          message: e instanceof Error ? e.message : 'Failed to save room page',
        })),
      ]);

      const syncRes = await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch((e) => ({
        success: false,
        message: e instanceof Error ? e.message : 'Cloud backup sync failed',
      }));

      const ok = Boolean(hubRes?.success || singleRes?.success || syncRes?.success);
      return {
        success: ok,
        message: hubRes?.message || singleRes?.message || syncRes?.message,
      };
    } catch (err) {
      console.warn('Failed to sync room page to Cloudflare:', err);
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Failed to sync room page',
      };
    }
  }

  /**
   * Syncs all rooms & the Rooms Hub page to Cloudflare D1
   */
  static async syncAllRoomsPages(
    rooms: RoomQrItem[],
    business: BusinessProfile
  ): Promise<{ success: boolean; message?: string }> {
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email);
      if (rooms.length === 0) {
        await CloudflareService.deleteHostedQrPage('rooms').catch(() => {});
        await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
        return { success: true };
      }
      const hubPage = this.convertRoomsHubToHostedPage(rooms, business);
      const hubRes = await CloudflareService.saveSingleQrPage(hubPage, ownerEmail, { immediate: true }).catch(() => ({
        success: false,
        message: 'Failed to save rooms directory',
      }));
      await Promise.all(
        rooms.map((rm) => {
          const page = this.convertRoomToHostedPage(rm, business);
          return CloudflareService.saveSingleQrPage(page, ownerEmail, { immediate: true }).catch(() => {});
        })
      );
      const syncRes = await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => ({
        success: false,
        message: 'Failed to sync backup',
      }));
      return {
        success: Boolean(hubRes?.success || syncRes?.success),
        message: hubRes?.message || syncRes?.message,
      };
    } catch (err) {
      console.warn('Failed to sync all room pages to Cloudflare:', err);
      return { success: false, message: err instanceof Error ? err.message : 'Sync failed' };
    }
  }

  /**
   * Builds a standalone Customer Self-Ordering QRCodeHostedPage combining branding, menu items, and rooms
   */
  static convertCustomerOrdersToHostedPage(
    business: BusinessProfile,
    basePage?: QRCodeHostedPage | null,
    roomsOverride?: RoomQrItem[]
  ): QRCodeHostedPage {
    const cleanName = (business.name || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const pageId = `customer-orders-${cleanName}`;
    const ownerEmail = this.resolveOwnerEmail(business.email || basePage?.email);
    const currency = business.currency || basePage?.currency || 'UGX';
    const cleanPhone = (basePage?.whatsapp || business.whatsapp || business.phone || '').replace(/[^0-9+]/g, '');
    const cleanWa = cleanPhone.replace(/[^0-9]/g, '');
    const roomsList = Array.isArray(roomsOverride) ? roomsOverride : StorageService.getRoomsQrItems();

    return {
      ...(basePage || {}),
      id: pageId,
      title: business.name?.trim() || basePage?.title || 'Customer Orders',
      tagline: basePage?.tagline || 'Browse menu, book rooms & request services',
      description:
        !basePage?.description || /^live self-ordering catalog for /i.test(basePage.description.trim())
          ? `Live self-ordering catalog for ${business.name?.trim() || 'our business'}.`
          : basePage.description,
      pageType: 'customer_orders',
      accentColor: basePage?.accentColor || '#059669',
      theme: basePage?.theme || 'emerald',
      logo: basePage?.logo || business.logo,
      coverImage: basePage?.coverImage,
      phone: basePage?.phone || business.phone || '',
      whatsapp: cleanWa,
      email: ownerEmail || business.email || '',
      userEmail: ownerEmail || business.email || '',
      address: basePage?.address || business.address || '',
      currency,
      allowWhatsAppOrdering: basePage?.allowWhatsAppOrdering !== false,
      allowCustomerOrdering: basePage?.allowCustomerOrdering !== false,
      photos: Array.isArray(basePage?.photos) ? basePage.photos : [],
      menuCategories: Array.isArray(basePage?.menuCategories) && basePage.menuCategories.length > 0 ? basePage.menuCategories : ['All'],
      menuItems: Array.isArray(basePage?.menuItems)
        ? basePage.menuItems.filter((i) => i && !String(i.id || '').startsWith('prod-'))
        : [],
      roomsQrItems: roomsList,
      qrDarkColor: basePage?.qrDarkColor || '#059669',
      qrLightColor: basePage?.qrLightColor || '#ffffff',
      qrEyeColor: basePage?.qrEyeColor || '#047857',
      qrBoxBgColor: basePage?.qrBoxBgColor || '#ffffff',
      qrBoxBorderColor: basePage?.qrBoxBorderColor || '#cbd5e1',
      createdAt: basePage?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  private static resolvePublicImageUrl(raw?: string): string | undefined {
    if (!raw || typeof raw !== 'string') return undefined;
    const s = raw.trim();
    if (!s) return undefined;
    if (/^https?:\/\//i.test(s) || /^data:image\//i.test(s)) return s;
    if (s.startsWith('/')) {
      return `${this.getWorkerBaseUrl()}${s}`;
    }
    return undefined;
  }

  private static dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string; ext: string } | null {
    try {
      const match = /^data:([^;,]+);base64,(.+)$/i.exec(dataUrl.trim());
      if (!match) return null;
      const mimeType = match[1].toLowerCase();
      if (!mimeType.startsWith('image/')) return null;
      const binary = atob(match[2]);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const ext = mimeType.includes('png')
        ? 'png'
        : mimeType.includes('webp')
        ? 'webp'
        : mimeType.includes('gif')
        ? 'gif'
        : 'jpg';
      return { blob: new Blob([bytes], { type: mimeType }), mimeType, ext };
    } catch {
      return null;
    }
  }

  private static normalizeOfferPercent(raw: any): number | undefined {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return undefined;
    return Math.min(99, Math.round(n * 100) / 100);
  }

  /**
   * Converts inventory stock products (plus school books marked for sale) into strictly public-safe storefront items
   * (strips cost prices, supplier details, and internal margins).
   */
  static convertInventoryProductsToPublicStock(
    products: InventoryProduct[],
    categoryNameById?: Map<string, string>,
    options?: { includeHidden?: boolean; includeSchoolBooks?: boolean }
  ): PublicStockProduct[] {
    const includeHidden = Boolean(options?.includeHidden);
    const includeSchoolBooks = options?.includeSchoolBooks !== false;
    const list = Array.isArray(products) ? products : [];
    const allProductCats = (() => {
      try {
        return StorageService.getProductCategories();
      } catch {
        return [];
      }
    })();
    const catMap = categoryNameById || (() => {
      const m = new Map<string, string>();
      for (const c of allProductCats) {
        if (c?.id && c?.name) m.set(String(c.id), String(c.name));
      }
      return m;
    })();

    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const hiddenProductIds = new Set<string>();
    const items: PublicStockProduct[] = [];

    for (const p of list) {
      if (!p || typeof p.name !== 'string' || p.name.trim().length === 0) continue;
      if (p.showOnLivePage === false) {
        if (p.id) hiddenProductIds.add(String(p.id));
        if (!includeHidden) continue;
      }
      const resolvedCat =
        (p.category && String(p.category).trim()) ||
        (p.categoryId ? catMap.get(String(p.categoryId)) : '') ||
        'General';
      const treePath = p.categoryId ? getCategoryPathNames(String(p.categoryId), allProductCats) : [];
      const categoryPath =
        treePath.length > 0
          ? treePath
          : resolvedCat.includes(' › ')
          ? resolvedCat.split(' › ').map((s) => s.trim()).filter(Boolean)
          : resolvedCat
          ? [resolvedCat]
          : ['General'];
      const rawImg = typeof p.image === 'string' ? p.image.trim() : '';
      const offerPercent = this.normalizeOfferPercent(p.offerPercent);
      const cleanVariants: PublicStockProductVariant[] | undefined =
        Array.isArray(p.variants) && p.variants.length > 0
          ? p.variants
              .filter((v) => v && v.name)
              .map((v) => ({
                id: String(v.id || `${p.id}-var`),
                name: String(v.name).trim(),
                itemId: v.itemId ? String(v.itemId) : undefined,
                color: v.color ? String(v.color) : undefined,
                description: v.description ? String(v.description).slice(0, 300) : undefined,
                quantity: Number(v.quantity ?? 0),
                unit: v.unit || v.baseUnit || p.unit || p.baseUnit || undefined,
                sellingPrice: Number(v.sellingPrice ?? p.sellingPrice ?? 0),
                offerPercent,
                image: this.resolvePublicImageUrl(typeof v.image === 'string' ? v.image : undefined),
                allowNegativeStock: Boolean(v.allowNegativeStock || p.allowNegativeStock),
              }))
          : undefined;
      const variantTotal = cleanVariants
        ? cleanVariants.reduce((sum, v) => sum + Math.max(0, Number(v.quantity || 0)), 0)
        : null;
      const baseQty = Number(p.quantity ?? p.stockQuantity ?? 0);
      const totalQty = variantTotal !== null ? Math.max(baseQty, variantTotal) : baseQty;
      const pid = String(p.id);
      const nameKey = String(p.name).trim().toLowerCase();
      seenIds.add(pid);
      seenNames.add(nameKey);

      items.push({
        id: pid,
        itemId: p.itemId ? String(p.itemId) : undefined,
        name: String(p.name).trim(),
        category: resolvedCat,
        categoryId: p.categoryId ? String(p.categoryId) : undefined,
        categoryPath,
        description: p.description ? String(p.description).slice(0, 600) : undefined,
        image: this.resolvePublicImageUrl(rawImg),
        sizes: Array.isArray(p.sizes) && p.sizes.length > 0 ? p.sizes.map(String) : undefined,
        color: p.color ? String(p.color) : undefined,
        quantity: totalQty,
        unit: p.baseUnit || p.unit || undefined,
        sellingPrice: Number(p.sellingPrice ?? 0),
        offerPercent,
        showOnLivePage: p.showOnLivePage !== false,
        allowNegativeStock: Boolean(p.allowNegativeStock),
        variants: cleanVariants,
      });
    }

    // Include School Library books marked "For Sale" (deduplicated against linked inventory products)
    if (includeSchoolBooks) {
      try {
        const books = StorageService.getSectorRecords('school', 'school_lib_books');
        for (const b of books) {
          if (!b || !b.title || !b.schoolMeta?.forSale) continue;
          const meta = b.schoolMeta || {};
          const bookShowOnLive = meta.showOnLivePage !== false;
          const linkedId = meta.inventoryProductId ? String(meta.inventoryProductId) : '';
          if (linkedId && hiddenProductIds.has(linkedId) && !includeHidden) continue;
          if (linkedId && seenIds.has(linkedId)) {
            // Enrich existing linked product if it lacks an image, description, or offer
            const existingIdx = items.findIndex((it) => it.id === linkedId);
            if (existingIdx >= 0) {
              const cur = items[existingIdx];
              const bookImg = this.resolvePublicImageUrl(typeof meta.photoUrl === 'string' ? meta.photoUrl : undefined);
              const bookOffer = this.normalizeOfferPercent(meta.offerPercent);
              const mergedOffer = cur.offerPercent ?? bookOffer;
              const mergedVisible = cur.showOnLivePage !== false && bookShowOnLive;
              items[existingIdx] = {
                ...cur,
                image: cur.image || bookImg,
                isSchoolBook: true,
                schoolBookId: String(b.id),
                offerPercent: mergedOffer,
                showOnLivePage: mergedVisible,
                description:
                  cur.description ||
                  (b.subtitle ? `Author: ${b.subtitle}${b.notes ? `\n${b.notes}` : ''}` : b.notes || undefined),
              };
            }
            continue;
          }
          if (!includeHidden && !bookShowOnLive) continue;
          const titleKey = String(b.title).trim().toLowerCase();
          if (seenIds.has(String(b.id)) || seenNames.has(titleKey)) continue;
          const bookOffer = this.normalizeOfferPercent(meta.offerPercent);
          const bookQty = Math.max(0, Number(b.quantity ?? 0));
          const bookPrice = Math.max(0, Number(meta.sellingPrice ?? 0));
          seenIds.add(String(b.id));
          seenNames.add(titleKey);
          items.push({
            id: String(b.id),
            itemId: b.codeOrRef ? String(b.codeOrRef) : undefined,
            name: String(b.title).trim(),
            category: (b.category && String(b.category).trim()) || 'Books',
            description: b.subtitle
              ? `Author: ${b.subtitle}${b.notes ? `\n${b.notes}` : ''}`
              : b.notes
              ? String(b.notes).slice(0, 600)
              : undefined,
            image: this.resolvePublicImageUrl(typeof meta.photoUrl === 'string' ? meta.photoUrl : undefined),
            quantity: bookQty,
            unit: b.unit ? String(b.unit) : 'copy',
            sellingPrice: bookPrice,
            offerPercent: bookOffer,
            showOnLivePage: bookShowOnLive,
            isSchoolBook: true,
            schoolBookId: String(b.id),
            allowNegativeStock: false,
          });
        }
      } catch {}
    }

    return items;
  }

  /**
   * Builds a standalone online Stock Products QRCodeHostedPage (only stock items + school for-sale books, orders via owner WhatsApp)
   */
  static convertStockCatalogToHostedPage(
    business: BusinessProfile,
    basePage?: QRCodeHostedPage | null,
    productsOverride?: InventoryProduct[],
    categoryNameById?: Map<string, string>,
    options?: { includeHidden?: boolean }
  ): QRCodeHostedPage {
    const cleanName = (business.name || 'brivu').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
    const pageId = `stock-${cleanName}`;
    const ownerEmail = this.resolveOwnerEmail(business.email || basePage?.email);
    const currency = business.currency || basePage?.currency || 'UGX';
    // Always prefer the WhatsApp number saved on the business owner's account profile
    const rawWa = (business.whatsapp || basePage?.whatsapp || business.phone || basePage?.phone || '').replace(/[^0-9+]/g, '');
    const cleanWa = rawWa.replace(/[^0-9]/g, '');
    const sourceProducts = Array.isArray(productsOverride)
      ? productsOverride
      : StorageService.getInventoryProducts();
    const stockItems = this.convertInventoryProductsToPublicStock(sourceProducts, categoryNameById, {
      includeHidden: Boolean(options?.includeHidden),
      includeSchoolBooks: true,
    });
    const catSet = new Set<string>(['All']);
    for (const item of stockItems) {
      if (item.category && item.category.trim()) catSet.add(item.category.trim());
    }

    return {
      id: pageId,
      title: business.name || basePage?.title || 'Online Stock Store',
      tagline: basePage?.tagline || 'Browse our products online and order via WhatsApp',
      description: basePage?.description || `Shop stock items directly from ${business.name || 'our store'}. Add items to cart and send your order to WhatsApp.`,
      pageType: 'stock_catalog',
      accentColor: basePage?.accentColor || '#0E6A33',
      theme: basePage?.theme || 'emerald',
      logo: this.resolvePublicImageUrl(business.logo || basePage?.logo),
      coverImage: undefined,
      phone: business.phone || basePage?.phone || '',
      whatsapp: cleanWa,
      email: ownerEmail || business.email || '',
      userEmail: ownerEmail || business.email || '',
      address: business.address || basePage?.address || '',
      currency,
      allowWhatsAppOrdering: true,
      allowCustomerOrdering: true,
      photos: [],
      menuCategories: Array.from(catSet),
      menuItems: [],
      stockItems,
      qrDarkColor: basePage?.qrDarkColor || '#0E6A33',
      qrLightColor: basePage?.qrLightColor || '#ffffff',
      qrEyeColor: basePage?.qrEyeColor || '#0B592B',
      qrBoxBgColor: basePage?.qrBoxBgColor || '#ffffff',
      qrBoxBorderColor: basePage?.qrBoxBorderColor || '#cbd5e1',
      createdAt: basePage?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Syncs the standalone Stock Products QR page to Cloudflare D1.
   * Automatically uploads inline data-URI product and variant photos to R2 so images appear on the live Cloudflare page.
   */
  static async syncStockCatalogPage(
    business: BusinessProfile,
    basePage?: QRCodeHostedPage | null
  ): Promise<{ success: boolean; message: string; page: QRCodeHostedPage }> {
    const stockPage = this.convertStockCatalogToHostedPage(business, basePage);
    const localProducts = StorageService.getInventoryProducts();
    const productById = new Map<string, InventoryProduct>();
    for (const p of localProducts) {
      if (p?.id) productById.set(String(p.id), p);
    }
    const uploadCache = new Map<string, string>();
    const uploadedImageForProduct = new Map<string, string>();
    const uploadedImageForVariant = new Map<string, Map<string, string>>();

    const uploadDataImageIfNeeded = async (
      rawUrl: string | undefined,
      filenamePrefix: string
    ): Promise<string | undefined> => {
      const normalized = this.resolvePublicImageUrl(rawUrl);
      if (!normalized) return undefined;
      if (!normalized.startsWith('data:image/')) return normalized;
      if (uploadCache.has(normalized)) return uploadCache.get(normalized);
      const parsed = this.dataUrlToBlob(normalized);
      if (!parsed) return undefined;
      try {
        const safeName = filenamePrefix.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'stock';
        const upRes = await CloudflareService.uploadFile({
          data: parsed.blob,
          filename: `${safeName}_${Date.now().toString(36)}.${parsed.ext}`,
          mimeType: parsed.mimeType,
          folder: 'photos',
          force: true,
        });
        if (upRes?.success && upRes.url) {
          const absUrl = this.resolvePublicImageUrl(upRes.url) || upRes.url;
          uploadCache.set(normalized, absUrl);
          return absUrl;
        }
      } catch {}
      // Keep reasonably small inline thumbnails as a fallback instead of dropping the photo
      return normalized.length <= 180_000 ? normalized : undefined;
    };

    const syncedItems: PublicStockProduct[] = [];
    for (const item of stockPage.stockItems || []) {
      const uploadedMain = await uploadDataImageIfNeeded(item.image, `prod_${item.id}`);
      if (uploadedMain && uploadedMain !== item.image && /^https?:\/\//i.test(uploadedMain)) {
        uploadedImageForProduct.set(item.id, uploadedMain);
      }

      let syncedVariants = item.variants;
      if (Array.isArray(item.variants) && item.variants.length > 0) {
        const nextVars: PublicStockProductVariant[] = [];
        for (const v of item.variants) {
          const uploadedVar = await uploadDataImageIfNeeded(v.image, `var_${item.id}_${v.id}`);
          if (uploadedVar && uploadedVar !== v.image && /^https?:\/\//i.test(uploadedVar)) {
            const vMap = uploadedImageForVariant.get(item.id) || new Map<string, string>();
            vMap.set(v.id, uploadedVar);
            uploadedImageForVariant.set(item.id, vMap);
          }
          nextVars.push({
            ...v,
            image: uploadedVar,
          });
        }
        syncedVariants = nextVars;
      }

      syncedItems.push({
        ...item,
        image: uploadedMain,
        variants: syncedVariants,
      });
    }

    // Persist uploaded permanent R2 URLs back onto local products so future syncs are instant
    if (uploadedImageForProduct.size > 0 || uploadedImageForVariant.size > 0) {
      try {
        const touchedIds = new Set<string>([
          ...uploadedImageForProduct.keys(),
          ...uploadedImageForVariant.keys(),
        ]);
        for (const pid of touchedIds) {
          const prod = productById.get(pid);
          if (!prod) continue;
          const newImg = uploadedImageForProduct.get(pid);
          const vMap = uploadedImageForVariant.get(pid);
          const nextVariants =
            vMap && Array.isArray(prod.variants)
              ? prod.variants.map((v) => (vMap.has(v.id) ? { ...v, image: vMap.get(v.id) } : v))
              : prod.variants;
          StorageService.saveInventoryProduct({
            ...prod,
            image: newImg || prod.image,
            variants: nextVariants,
            updatedAt: new Date().toISOString(),
          });
        }
      } catch {}
    }

    const cloudSafePage: QRCodeHostedPage = {
      ...stockPage,
      stockItems: syncedItems,
    };
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email || basePage?.email);
      const res = await CloudflareService.saveSingleQrPage(cloudSafePage, ownerEmail, { immediate: true });
      return {
        success: Boolean(res?.success),
        message: res?.message || (res?.success ? 'Stock QR store synced online!' : 'Failed to sync Stock QR store'),
        page: cloudSafePage,
      };
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Failed to sync Stock QR store',
        page: cloudSafePage,
      };
    }
  }

  /**
   * Syncs the standalone Customer Orders QR page to Cloudflare D1
   */
  static async syncCustomerOrdersPage(
    business: BusinessProfile,
    basePage?: QRCodeHostedPage | null
  ): Promise<{ success: boolean; message: string; page: QRCodeHostedPage }> {
    const coPage = this.convertCustomerOrdersToHostedPage(business, basePage);
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email || basePage?.email);
      const res = await CloudflareService.saveSingleQrPage(coPage, ownerEmail, { immediate: true });
      return {
        success: Boolean(res?.success),
        message: res?.message || (res?.success ? 'Customer Orders QR synced online!' : 'Failed to sync Customer Orders QR'),
        page: coPage,
      };
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Failed to sync Customer Orders QR',
        page: coPage,
      };
    }
  }

  /**
   * Removes a room's dedicated page when deleted
   */
  static async removeRoomPage(
    roomId: string,
    business: BusinessProfile,
    remainingRoomsOverride?: RoomQrItem[]
  ): Promise<void> {
    try {
      const ownerEmail = this.resolveOwnerEmail(business.email);
      const remainingRooms = Array.isArray(remainingRoomsOverride)
        ? remainingRoomsOverride
        : StorageService.getRoomsQrItems().filter((r) => r.id !== roomId);
      await CloudflareService.deleteHostedQrPage(roomId).catch(() => {});
      if (remainingRooms.length > 0) {
        const hubPage = this.convertRoomsHubToHostedPage(remainingRooms, business);
        await CloudflareService.saveSingleQrPage(hubPage, ownerEmail, { immediate: true }).catch(() => {});
      } else {
        await CloudflareService.deleteHostedQrPage('rooms').catch(() => {});
      }
      await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
    } catch (err) {
      console.warn('Failed to remove room page from Cloudflare:', err);
    }
  }

  /**
   * Helper to copy general customer page URL to clipboard with owner email
   */
  static async copyCustomerUrl(
    pageId: string,
    targetTab?: string,
    emailOverride?: string,
    context?: { table?: string; room?: string }
  ): Promise<boolean> {
    try {
      const url = this.getCustomerPageUrl(pageId, targetTab, emailOverride, context);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Generates high-res QR Code Data URL (PNG) with support for custom 3 corner finder eye colors
   */
  static async generateQrCodeDataUrl(
    url: string,
    options?: {
      color?: { dark?: string; light?: string; eyeColor?: string };
      width?: number;
      margin?: number;
    }
  ): Promise<string> {
    try {
      const darkColor = options?.color?.dark || '#000000';
      const lightColor = options?.color?.light || '#ffffff';
      const eyeColor = options?.color?.eyeColor || darkColor;
      const targetWidth = options?.width || 600;
      const margin = options?.margin ?? 3; // Ensure compliant quiet zone for phone cameras

      // In browser runtime, render onto canvas to support independent corner finder box colors
      if (typeof document !== 'undefined') {
        const qr = QRCode.create(url, {
          errorCorrectionLevel: 'M', // 'M' (15%) gives optimal module density (41x41 vs 53x53 in H), dramatically improving scan speed
        });
        const moduleCount = qr.modules.size;
        const totalModules = moduleCount + margin * 2;
        const cellSize = targetWidth / totalModules;

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetWidth;
        const ctx = canvas.getContext('2d');

        if (ctx) {
          // Fill background
          ctx.fillStyle = lightColor;
          ctx.fillRect(0, 0, targetWidth, targetWidth);

          // Draw modules
          for (let r = 0; r < moduleCount; r++) {
            for (let c = 0; c < moduleCount; c++) {
              if (qr.modules.get(r, c)) {
                // Check if this module is in the 3 standard corner finder patterns (7x7 squares)
                const isTopLeftEye = r < 7 && c < 7;
                const isTopRightEye = r < 7 && c >= moduleCount - 7;
                const isBottomLeftEye = r >= moduleCount - 7 && c < 7;
                const isEye = isTopLeftEye || isTopRightEye || isBottomLeftEye;

                ctx.fillStyle = isEye ? eyeColor : darkColor;
                const x0 = Math.floor((c + margin) * cellSize);
                const y0 = Math.floor((r + margin) * cellSize);
                const x1 = Math.ceil((c + margin + 1) * cellSize);
                const y1 = Math.ceil((r + margin + 1) * cellSize);
                ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
              }
            }
          }

          return canvas.toDataURL('image/png');
        }
      }

      return await QRCode.toDataURL(url, {
        width: targetWidth,
        margin: margin,
        color: {
          dark: darkColor,
          light: lightColor,
        },
        errorCorrectionLevel: 'M',
      });
    } catch (err) {
      console.error('Failed to generate QR code:', err);
      throw err;
    }
  }

  /**
   * Generates and downloads a printable Table & Wall QR Code Poster PDF (A4)
   */
  static async downloadPrintableTableStand(
    page: QRCodeHostedPage,
    options?: {
      tableNumber?: string;
      targetTab?: 'all' | 'menu' | 'about' | 'photos' | string;
      tabLabel?: string;
    }
  ): Promise<SaveFileResult> {
    const tableNumber = typeof options === 'string' ? options : options?.tableNumber;
    const targetTab = typeof options === 'object' ? options?.targetTab : undefined;
    const _tabLabel = typeof options === 'object' ? options?.tabLabel : undefined;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Background styling
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');

    // Outer decorative border
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(1.5);
    doc.roundedRect(12, 12, pageWidth - 24, pageHeight - 24, 6, 6, 'S');

    // Inner card
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(18, 18, pageWidth - 36, pageHeight - 36, 4, 4, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    doc.roundedRect(18, 18, pageWidth - 36, pageHeight - 36, 4, 4, 'S');

    // Header banner bar (Accent color)
    const accent = page.accentColor || '#059669';
    // Convert hex to rgb
    const r = parseInt(accent.slice(1, 3), 16) || 5;
    const g = parseInt(accent.slice(3, 5), 16) || 150;
    const b = parseInt(accent.slice(5, 7), 16) || 105;

    doc.setFillColor(r, g, b);
    doc.roundedRect(24, 24, pageWidth - 48, 28, 3, 3, 'F');

    // Header text
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);

    const bizProfile = StorageService.getProfile();
    const candidateName = (bizProfile?.name || (page?.title && !['Briivu Business', 'Brivu Business', 'My Business', 'Business Page', 'Business Manager', 'Welcome to our Venue'].includes(page.title) ? page.title : '') || '').trim();
    const titleText = candidateName.toUpperCase();

    let subText = page.tagline || 'Scan to view our items, special offers & business info';
    if (targetTab === 'menu') {
      subText = 'Scan to explore our items & special offers instantly';
    } else if (targetTab === 'about') {
      subText = 'Scan to view our business location, contact details & operating hours';
    } else if (targetTab === 'photos') {
      subText = 'Scan to view our business photos & details';
    }

    if (subText) {
      subText = subText
        .replace(/photos?\s*only/gi, '')
        .replace(/items?\s*only/gi, '')
        .replace(/business\s*info\s*only/gi, '')
        .trim();
    }

    if (titleText && subText) {
      doc.setFontSize(18);
      doc.text(titleText, pageWidth / 2, 36, { align: 'center', maxWidth: pageWidth - 60 });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(240, 253, 244);
      doc.text(subText, pageWidth / 2, 45, { align: 'center', maxWidth: pageWidth - 60 });
    } else if (titleText && !subText) {
      doc.setFontSize(18);
      doc.text(titleText, pageWidth / 2, 41, { align: 'center', maxWidth: pageWidth - 60 });
    } else if (!titleText && subText) {
      doc.setFontSize(13);
      doc.text(subText, pageWidth / 2, 41, { align: 'center', maxWidth: pageWidth - 60 });
    }

    let currentY = 58;

    // High-Visibility QR Code Name Tag
    if (tableNumber && tableNumber.trim()) {
      let badgeText = tableNumber.trim()
        .replace(/photos?\s*only/gi, '')
        .replace(/items?\s*only/gi, '')
        .replace(/business\s*info\s*only/gi, '')
        .trim();

      if (badgeText) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        const textWidth = doc.getTextWidth(badgeText);
        const boxWidth = Math.min(pageWidth - 48, Math.max(70, textWidth + 30));
        const boxHeight = 13.5;
        const boxX = pageWidth / 2 - boxWidth / 2;
        const boxY = currentY;

        // Tag Background (Warm golden amber tag for high visibility)
        doc.setFillColor(254, 243, 199);
        doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3.5, 3.5, 'F');

        // Tag Border
        doc.setDrawColor(217, 119, 6);
        doc.setLineWidth(1.2);
        doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3.5, 3.5, 'S');

        // Tag eyelet / hole circle on left for an authentic physical tag look
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(217, 119, 6);
        doc.setLineWidth(0.8);
        doc.circle(boxX + 6.5, boxY + boxHeight / 2, 2, 'FD');

        // Tag Name Text (Increased size & high-contrast deep amber color)
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.setTextColor(146, 64, 14);
        doc.text(badgeText, boxX + (boxWidth + 6.5) / 2, boxY + 9.2, {
          align: 'center',
          maxWidth: boxWidth - 18,
        });

        currentY += boxHeight + 5;
      } else {
        currentY += 2;
      }
    } else {
      currentY += 2;
    }

    // "Scan to View" Callout
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    const scanCallout = targetTab === 'menu' 
      ? 'SCAN TO VIEW ITEMS'
      : targetTab === 'about'
      ? 'SCAN TO VIEW BUSINESS INFO & CONTACTS'
      : targetTab === 'photos'
      ? 'SCAN TO VIEW DETAILS'
      : 'SCAN WITH YOUR PHONE CAMERA';
    doc.text(scanCallout, pageWidth / 2, currentY, { align: 'center' });

    currentY += 8;

    // QR Code generation for specific target URL with custom colors & optional table/location association
    const tableCtx = tableNumber && tableNumber.trim() ? { table: tableNumber.trim() } : undefined;
    const customerUrl = this.getCustomerPageUrl(page.id, targetTab, page.userEmail || page.email, tableCtx);
    const darkColor = page.qrDarkColor || '#000000';
    const lightColor = page.qrLightColor || '#ffffff';
    const eyeColor = page.qrEyeColor || darkColor;
    const qrDataUrl = await this.generateQrCodeDataUrl(customerUrl, {
      width: 800,
      margin: 1,
      color: { dark: darkColor, light: lightColor, eyeColor },
    });

    // Increased QR Code Frame to 120mm to fill A4 poster vertically and remove blank bottom space
    const qrSize = 120;
    const qrX = (pageWidth - qrSize) / 2;

    // Box background and border color resolution
    const boxBg = page.qrBoxBgColor && page.qrBoxBgColor.startsWith('#') ? page.qrBoxBgColor : '#ffffff';
    const boxBorder = page.qrBoxBorderColor && page.qrBoxBorderColor.startsWith('#') && page.qrBoxBorderColor.length <= 9 ? page.qrBoxBorderColor : '#e2e8f0';

    const parseHex = (hex: string) => {
      const clean = hex.replace('#', '');
      if (clean.length === 3) {
        return [
          parseInt(clean[0] + clean[0], 16),
          parseInt(clean[1] + clean[1], 16),
          parseInt(clean[2] + clean[2], 16),
        ];
      }
      return [
        parseInt(clean.slice(0, 2), 16) || 255,
        parseInt(clean.slice(2, 4), 16) || 255,
        parseInt(clean.slice(4, 6), 16) || 255,
      ];
    };

    const [bgR, bgG, bgB] = parseHex(boxBg);
    const [brR, brG, brB] = parseHex(boxBorder);

    doc.setFillColor(bgR, bgG, bgB);
    doc.setDrawColor(brR, brG, brB);
    doc.setLineWidth(1.2);
    doc.roundedRect(qrX - 5, currentY - 5, qrSize + 10, qrSize + 10, 4, 4, 'FD');
    doc.addImage(qrDataUrl, 'PNG', qrX, currentY, qrSize, qrSize);

    currentY += qrSize + 10;

    // Instruction pill
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(pageWidth / 2 - 42, currentY, 84, 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('POINT CAMERA AT CODE TO SCAN', pageWidth / 2, currentY + 5.5, { align: 'center' });

    currentY += 12;

    // WiFi info box if available
    if (page.wifiName || page.wifiPassword) {
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(187, 247, 208);
      doc.roundedRect(26, currentY, pageWidth - 52, 15, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(22, 101, 52);
      doc.text('FREE GUEST WI-FI AVAILABLE', pageWidth / 2, currentY + 5, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      const wifiText = `Network: ${page.wifiName || 'Guest WiFi'}   |   Password: ${page.wifiPassword || 'None'}`;
      doc.text(wifiText, pageWidth / 2, currentY + 11, { align: 'center' });

      currentY += 18;
    } else {
      currentY += 4;
    }

    // Contact and Ordering Info
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);

    const contactLineParts = [];
    if (page.phone) contactLineParts.push(`Tel: ${page.phone}`);
    if (page.whatsapp) contactLineParts.push(`WhatsApp: ${page.whatsapp}`);
    if (page.openingHours) contactLineParts.push(`Hours: ${page.openingHours}`);

    if (contactLineParts.length > 0) {
      doc.text(contactLineParts.join('   •   '), pageWidth / 2, currentY, {
        align: 'center',
        maxWidth: pageWidth - 60,
      });
      currentY += 5;
    }

    if (page.address) {
      doc.text(page.address, pageWidth / 2, currentY, { align: 'center', maxWidth: pageWidth - 60 });
    }

    // Footer branding
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Powered by Briivu QR Hosting', pageWidth / 2, pageHeight - 20, { align: 'center' });

    const tabSuffix = targetTab && targetTab !== 'all' ? `_${targetTab}` : '';
    const safeTitle = (page.title || 'QR_Poster').replace(/[^a-zA-Z0-9]/g, '_');
    const pdfFilename = `${safeTitle}${tabSuffix}_QR_Poster.pdf`;
    return await saveJsPdf(doc, pdfFilename, 'QR Code Poster');
  }

  /**
   * Universal Table Stand & Wall Poster PDF Generator for all QR Types
   * (Business QR, Websites QR, Socials QR, Events QR)
   */
  static async downloadGenericTableStand(options: {
    businessName: string;
    headline: string;
    subline?: string;
    qrNameOrTableNumber?: string;
    qrDataUrl: string;
    calloutText: string;
    urlOrHandleText?: string;
    description?: string;
    accentColor: string;
    filename: string;
    documentTitle: string;
  }): Promise<SaveFileResult> {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Background styling
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');

    // Outer decorative border
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(1.5);
    doc.roundedRect(12, 12, pageWidth - 24, pageHeight - 24, 6, 6, 'S');

    // Inner card
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(18, 18, pageWidth - 36, pageHeight - 36, 4, 4, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    doc.roundedRect(18, 18, pageWidth - 36, pageHeight - 36, 4, 4, 'S');

    // Header banner bar (Accent color)
    const accent = options.accentColor || '#059669';
    const r = parseInt(accent.slice(1, 3), 16) || 5;
    const g = parseInt(accent.slice(3, 5), 16) || 150;
    const b = parseInt(accent.slice(5, 7), 16) || 105;

    doc.setFillColor(r, g, b);
    doc.roundedRect(24, 24, pageWidth - 48, 28, 3, 3, 'F');

    // Header text
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    const titleText = (options.businessName || '').trim().toUpperCase();
    const subText = (options.headline || options.subline || '').trim();
    if (titleText && subText) {
      doc.setFontSize(18);
      doc.text(titleText, pageWidth / 2, 36, { align: 'center', maxWidth: pageWidth - 60 });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(240, 253, 244);
      doc.text(subText, pageWidth / 2, 45, { align: 'center', maxWidth: pageWidth - 60 });
    } else if (titleText && !subText) {
      doc.setFontSize(18);
      doc.text(titleText, pageWidth / 2, 41, { align: 'center', maxWidth: pageWidth - 60 });
    } else {
      doc.setFontSize(14);
      doc.text(subText, pageWidth / 2, 41, { align: 'center', maxWidth: pageWidth - 60 });
    }

    let currentY = 58;

    // High-Visibility QR Code Name / Table Tag
    if (options.qrNameOrTableNumber && options.qrNameOrTableNumber.trim()) {
      const badgeText = options.qrNameOrTableNumber.trim();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      const textWidth = doc.getTextWidth(badgeText);
      const boxWidth = Math.min(pageWidth - 48, Math.max(70, textWidth + 30));
      const boxHeight = 13.5;
      const boxX = pageWidth / 2 - boxWidth / 2;
      const boxY = currentY;

      // Tag Background (Warm golden amber tag for high visibility)
      doc.setFillColor(254, 243, 199);
      doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3.5, 3.5, 'F');

      // Tag Border
      doc.setDrawColor(217, 119, 6);
      doc.setLineWidth(1.2);
      doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3.5, 3.5, 'S');

      // Tag eyelet / hole circle
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(217, 119, 6);
      doc.setLineWidth(0.8);
      doc.circle(boxX + 6.5, boxY + boxHeight / 2, 2, 'FD');

      // Tag text
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(146, 64, 14);
      doc.text(badgeText, boxX + (boxWidth + 6.5) / 2, boxY + 9.2, {
        align: 'center',
        maxWidth: boxWidth - 18,
      });

      currentY += boxHeight + 5;
    } else {
      currentY += 2;
    }

    // Callout text
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text((options.calloutText || 'SCAN WITH YOUR PHONE CAMERA').toUpperCase(), pageWidth / 2, currentY, { align: 'center' });

    currentY += 8;

    // QR Code Frame Box
    const qrSize = 120;
    const qrX = (pageWidth - qrSize) / 2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(1.2);
    doc.roundedRect(qrX - 5, currentY - 5, qrSize + 10, qrSize + 10, 4, 4, 'FD');
    doc.addImage(options.qrDataUrl, 'PNG', qrX, currentY, qrSize, qrSize);

    currentY += qrSize + 10;

    // Instruction pill
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(pageWidth / 2 - 42, currentY, 84, 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('POINT CAMERA AT CODE TO SCAN', pageWidth / 2, currentY + 5.5, { align: 'center' });

    currentY += 13;

    // URL or Handle text
    if (options.urlOrHandleText) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(options.urlOrHandleText, pageWidth / 2, currentY, { align: 'center', maxWidth: pageWidth - 60 });
      currentY += 6;
    }

    if (options.description) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(options.description, pageWidth / 2, currentY, { align: 'center', maxWidth: pageWidth - 60 });
      currentY += 5;
    }

    // Footer branding
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Powered by Briivu app', pageWidth / 2, pageHeight - 20, { align: 'center' });

    return await saveJsPdf(doc, options.filename, options.documentTitle);
  }

  /**
   * Helper to copy Item URL to clipboard with owner email
   */
  static async copyItemUrl(pageId: string, itemId: string, emailOverride?: string): Promise<boolean> {
    try {
      const url = this.getCustomerItemUrl(pageId, itemId, emailOverride);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Helper to copy Photo URL to clipboard with owner email
   */
  static async copyPhotoUrl(pageId: string, photoId: string, emailOverride?: string): Promise<boolean> {
    try {
      const url = this.getCustomerPhotoUrl(pageId, photoId, emailOverride);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Generates and downloads a printable Item Promo Poster PDF (A4)
   */
  static async downloadPrintableItemStand(
    page: QRCodeHostedPage,
    item: QRMenuItem,
    tableNumber?: string
  ): Promise<SaveFileResult> {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Theme color parsing
    const hex = page.accentColor || '#059669';
    let r = 5, g = 150, b = 105;
    if (hex.startsWith('#') && hex.length === 7) {
      r = parseInt(hex.slice(1, 3), 16);
      g = parseInt(hex.slice(3, 5), 16);
      b = parseInt(hex.slice(5, 7), 16);
    }

    // Outer Decorative Border
    doc.setDrawColor(r, g, b);
    doc.setLineWidth(1.2);
    doc.roundedRect(12, 12, pageWidth - 24, pageHeight - 24, 6, 6, 'D');

    // Header Background Banner
    doc.setFillColor(r, g, b);
    doc.roundedRect(18, 18, pageWidth - 36, 28, 3, 3, 'F');

    // Business Title & Subtitle
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(255, 255, 255);
    doc.text(page.title || 'Special Featured Item', pageWidth / 2, 32, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(240, 253, 244);
    doc.text('Scan below to view item details, pricing & place your order', pageWidth / 2, 41, { align: 'center' });

    let currentY = 52;

    // Item Category Pill
    if (item.category) {
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(pageWidth / 2 - 25, currentY, 50, 7, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(item.category.toUpperCase(), pageWidth / 2, currentY + 4.8, { align: 'center' });
      currentY += 10;
    }

    // Item Name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(15, 23, 42);
    doc.text(item.name, pageWidth / 2, currentY, { align: 'center', maxWidth: pageWidth - 50 });
    currentY += 7;

    // Price / Promo Tag
    const currency = page.currency || '$';
    const hasActivePromo = item.hasPromo && item.promoPrice && item.promoPrice < item.price;
    
    if (hasActivePromo) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(220, 38, 38);
      doc.text(`${currency}${item.promoPrice?.toFixed(2)}`, pageWidth / 2 - 12, currentY, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(148, 163, 184);
      doc.text(`${currency}${item.price.toFixed(2)}`, pageWidth / 2 + 16, currentY, { align: 'center' });

      const promoBadge = item.promoDescription || 'PROMO';
      doc.setFillColor(254, 226, 226);
      doc.roundedRect(pageWidth / 2 + 28, currentY - 5, 26, 6, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(185, 28, 28);
      doc.text(promoBadge.slice(0, 10).toUpperCase(), pageWidth / 2 + 41, currentY - 0.7, { align: 'center' });
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(5, 150, 105);
      doc.text(`${currency}${item.price.toFixed(2)}`, pageWidth / 2, currentY, { align: 'center' });
    }
    currentY += 7;

    // High-Visibility QR Code Name Tag
    if (tableNumber && tableNumber.trim()) {
      const badgeText = tableNumber.trim();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      const textWidth = doc.getTextWidth(badgeText);
      const boxWidth = Math.min(pageWidth - 48, Math.max(65, textWidth + 28));
      const boxHeight = 12.5;
      const boxX = pageWidth / 2 - boxWidth / 2;
      const boxY = currentY;

      // Tag Background (Warm golden amber tag for high visibility)
      doc.setFillColor(254, 243, 199);
      doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3.5, 3.5, 'F');

      // Tag Border
      doc.setDrawColor(217, 119, 6);
      doc.setLineWidth(1.2);
      doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3.5, 3.5, 'S');

      // Tag eyelet / hole circle on left
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(217, 119, 6);
      doc.setLineWidth(0.8);
      doc.circle(boxX + 6.5, boxY + boxHeight / 2, 1.8, 'FD');

      // Tag Name Text
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(146, 64, 14);
      doc.text(badgeText, boxX + (boxWidth + 6.5) / 2, boxY + 8.6, {
        align: 'center',
        maxWidth: boxWidth - 18,
      });

      currentY += boxHeight + 4;
    } else {
      currentY += 2;
    }

    // Callout box
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text('SCAN TO ORDER / VIEW ITEM', pageWidth / 2, currentY, { align: 'center' });

    currentY += 8;

    // QR Code generation for this item
    const itemUrl = this.getCustomerItemUrl(page.id, item.id, page.userEmail || page.email);
    const qrDataUrl = await this.generateQrCodeDataUrl(itemUrl, {
      width: 800,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    });

    // Enlarge QR size to 120mm to match full poster
    const qrSize = 120;
    const qrX = (pageWidth - qrSize) / 2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(qrX - 5, currentY - 5, qrSize + 10, qrSize + 10, 4, 4, 'FD');
    doc.addImage(qrDataUrl, 'PNG', qrX, currentY, qrSize, qrSize);

    currentY += qrSize + 10;

    // Instruction pill
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(pageWidth / 2 - 42, currentY, 84, 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('POINT CAMERA AT CODE TO SCAN', pageWidth / 2, currentY + 5.5, { align: 'center' });

    currentY += 12;

    // Wi-Fi or Contact note
    if (page.wifiName || page.phone) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      const note = page.wifiName ? `Free Wi-Fi: ${page.wifiName} | Pass: ${page.wifiPassword || 'None'}` : `Call: ${page.phone}`;
      doc.text(note, pageWidth / 2, currentY, { align: 'center', maxWidth: pageWidth - 60 });
    }

    // Footer branding
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Powered by Briivu app', pageWidth / 2, pageHeight - 20, { align: 'center' });

    const safeItemName = item.name.replace(/[^a-zA-Z0-9]/g, '_');
    const pdfFilename = `${safeItemName}_Item_QR_Poster.pdf`;
    return await saveJsPdf(doc, pdfFilename, `${item.name} QR Poster`);
  }

  /**
   * Generates and downloads a printable Photo Spotlight Poster PDF (A4)
   */
  static async downloadPrintablePhotoStand(
    page: QRCodeHostedPage,
    photo: QRBusinessPhoto,
    tableNumber?: string
  ): Promise<SaveFileResult> {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Theme color parsing
    const hex = page.accentColor || '#059669';
    let r = 5, g = 150, b = 105;
    if (hex.startsWith('#') && hex.length === 7) {
      r = parseInt(hex.slice(1, 3), 16);
      g = parseInt(hex.slice(3, 5), 16);
      b = parseInt(hex.slice(5, 7), 16);
    }

    // Outer Decorative Border
    doc.setDrawColor(r, g, b);
    doc.setLineWidth(1.2);
    doc.roundedRect(12, 12, pageWidth - 24, pageHeight - 24, 6, 6, 'D');

    // Header Background Banner
    doc.setFillColor(r, g, b);
    doc.roundedRect(18, 18, pageWidth - 36, 28, 3, 3, 'F');

    // Business Title & Subtitle
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(255, 255, 255);
    doc.text(page.title || 'Photo Spotlight', pageWidth / 2, 32, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(240, 253, 244);
    doc.text('Scan below to explore our photos and details', pageWidth / 2, 41, { align: 'center' });

    let currentY = 52;

    // Photo Category Pill
    if (photo.category) {
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(pageWidth / 2 - 25, currentY, 50, 7, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(photo.category.toUpperCase(), pageWidth / 2, currentY + 4.8, { align: 'center' });
      currentY += 10;
    }

    const photoHeadline = photo.title || photo.description;
    if (photoHeadline) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(15, 23, 42);
      doc.text(photoHeadline, pageWidth / 2, currentY, { align: 'center', maxWidth: pageWidth - 50 });
      currentY += 8;
    }

    // High-Visibility QR Code Name Tag
    if (tableNumber && tableNumber.trim()) {
      let badgeText = tableNumber.trim()
        .replace(/photos?\s*only/gi, '')
        .replace(/items?\s*only/gi, '')
        .replace(/business\s*info\s*only/gi, '')
        .trim();

      if (badgeText) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(15);
        const textWidth = doc.getTextWidth(badgeText);
        const boxWidth = Math.min(pageWidth - 48, Math.max(65, textWidth + 28));
        const boxHeight = 12.5;
        const boxX = pageWidth / 2 - boxWidth / 2;
        const boxY = currentY;

        // Tag Background (Warm golden amber tag for high visibility)
        doc.setFillColor(254, 243, 199);
        doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3.5, 3.5, 'F');

        // Tag Border
        doc.setDrawColor(217, 119, 6);
        doc.setLineWidth(1.2);
        doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3.5, 3.5, 'S');

        // Tag eyelet / hole circle on left
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(217, 119, 6);
        doc.setLineWidth(0.8);
        doc.circle(boxX + 6.5, boxY + boxHeight / 2, 1.8, 'FD');

        // Tag Name Text
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(15);
        doc.setTextColor(146, 64, 14);
        doc.text(badgeText, boxX + (boxWidth + 6.5) / 2, boxY + 8.6, {
          align: 'center',
          maxWidth: boxWidth - 18,
        });

        currentY += boxHeight + 4;
      } else {
        currentY += 2;
      }
    } else {
      currentY += 2;
    }

    // Callout box
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text('SCAN TO VIEW DETAILS', pageWidth / 2, currentY, { align: 'center' });

    currentY += 8;

    // QR Code generation for this photo
    const photoUrl = this.getCustomerPhotoUrl(page.id, photo.id, page.userEmail || page.email);
    const qrDataUrl = await this.generateQrCodeDataUrl(photoUrl, {
      width: 800,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    });

    // Enlarge QR size to 120mm to match full poster
    const qrSize = 120;
    const qrX = (pageWidth - qrSize) / 2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(qrX - 5, currentY - 5, qrSize + 10, qrSize + 10, 4, 4, 'FD');
    doc.addImage(qrDataUrl, 'PNG', qrX, currentY, qrSize, qrSize);

    currentY += qrSize + 10;

    // Instruction pill
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(pageWidth / 2 - 42, currentY, 84, 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('POINT CAMERA AT CODE TO SCAN', pageWidth / 2, currentY + 5.5, { align: 'center' });

    currentY += 12;

    // Wi-Fi or Contact note
    if (page.wifiName || page.phone) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      const note = page.wifiName ? `Free Wi-Fi: ${page.wifiName} | Pass: ${page.wifiPassword || 'None'}` : `Call: ${page.phone}`;
      doc.text(note, pageWidth / 2, currentY, { align: 'center', maxWidth: pageWidth - 60 });
    }

    // Footer branding
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Powered by Briivu app', pageWidth / 2, pageHeight - 20, { align: 'center' });

    const safePhotoName = (photo.title || photo.description || 'Photo').replace(/[^a-zA-Z0-9]/g, '_');
    const pdfFilename = `${safePhotoName}_Photo_QR_Poster.pdf`;
    return await saveJsPdf(doc, pdfFilename, 'Photo QR Poster');
  }

  /**
   * Generates a high-resolution PNG image where:
   * - Business Name is rendered OUTSIDE the box on top (if provided/distinct)
   * - ONLY the QR Code Name is rendered INSIDE the box pill badge above the QR code
   */
  static async generateNamedQrPng(options: {
    qrDataUrl: string;
    name?: string;
    businessName?: string;
    subtitle?: string;
    tag?: string;
    urlOrHandle?: string;
    boxBgColor?: string;
    boxBorderColor?: string;
    darkColor?: string;
    lightColor?: string;
    accentColor?: string;
  }): Promise<string> {
    if (typeof document === 'undefined') {
      return options.qrDataUrl;
    }

    try {
      // 1. Load QR image
      const qrImg = new Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = (e) => reject(e);
        qrImg.src = options.qrDataUrl;
      });

      const canvasWidth = 1080;
      const primaryColor = options.darkColor || '#0f172a';
      const lightBg = options.lightColor || '#ffffff';
      const boxBg = options.boxBgColor || lightBg;
      const boxBorder = options.boxBorderColor && options.boxBorderColor !== 'transparent'
        ? options.boxBorderColor
        : null;

      // Only render name/business header when the user explicitly entered a QR code name
      let rawName = (options.name || '').trim();
      let rawBizName = rawName ? (options.businessName || '').trim() : '';

      if (rawName) {
        // If name contains " - ", separate them or strip out business name
        if (rawName.includes(' - ')) {
          const parts = rawName.split(' - ');
          if (!rawBizName && parts.length > 1) {
            rawBizName = parts[0].trim();
          }
          rawName = parts[parts.length - 1].trim(); // strictly the QR Code Name
        } else if (rawBizName && rawName.toLowerCase().startsWith(rawBizName.toLowerCase())) {
          const stripped = rawName.slice(rawBizName.length).replace(/^[\s\-(]+/, '').replace(/\)+$/, '').trim();
          if (stripped) {
            rawName = stripped;
          }
        }
      }

      const topBizTitle = rawName ? rawBizName : '';
      const pillQrCodeName = rawName ? rawName.toUpperCase() : '';

      // Measure top business title
      const testCanvas = document.createElement('canvas');
      testCanvas.width = canvasWidth;
      const testCtx = testCanvas.getContext('2d');

      let topHeaderHeight = 0;
      const topBizY = 60;
      if (topBizTitle && testCtx) {
        testCtx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        topHeaderHeight = 60;
      }

      // Layout coordinates
      const qrSize = 700;
      const boxPaddingX = 46;
      const topBadgeSpace = pillQrCodeName ? 120 : boxPaddingX;
      const boxWidth = qrSize + boxPaddingX * 2; // 792
      const boxHeight = qrSize + topBadgeSpace + boxPaddingX;
      const boxX = (canvasWidth - boxWidth) / 2; // 144
      const boxY = topHeaderHeight > 0 ? topBizY + topHeaderHeight + 20 : 70;

      const canvasHeight = Math.ceil(boxY + boxHeight + 110);

      // 2. Render Main Canvas
      const canvas = document.createElement('canvas');
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return options.qrDataUrl;

      // Canvas background (pure white)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      // Rounded rectangle drawing helper
      const drawRoundRect = (
        c: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        r: number
      ) => {
        c.beginPath();
        c.moveTo(x + r, y);
        c.lineTo(x + w - r, y);
        c.quadraticCurveTo(x + w, y, x + w, y + r);
        c.lineTo(x + w, y + h - r);
        c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        c.lineTo(x + r, y + h);
        c.quadraticCurveTo(x, y + h, x, y + h - r);
        c.lineTo(x, y + r);
        c.quadraticCurveTo(x, y, x + r, y);
        c.closePath();
      };

      // Draw Business Name OUTSIDE the box on top only if both a QR name and distinct business name are provided
      if (topBizTitle) {
        ctx.fillStyle = primaryColor;
        ctx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(topBizTitle, canvasWidth / 2, topBizY);
      }

      // Draw Main White Card Box Outer Container
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
      ctx.shadowBlur = 36;
      ctx.shadowOffsetY = 14;

      ctx.fillStyle = boxBg;
      drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 40);
      ctx.fill();
      ctx.restore();

      // Card Box Border
      if (boxBorder) {
        ctx.strokeStyle = boxBorder;
        ctx.lineWidth = 6;
        drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 40);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.lineWidth = 3;
        drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 40);
        ctx.stroke();
      }

      // Draw Pill Badge INSIDE the Box above the QR Code ONLY if a QR Code Name was entered
      if (pillQrCodeName) {
        ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        const textMetrics = ctx.measureText(pillQrCodeName);
        const pillWidth = Math.max(220, Math.min(boxWidth - 80, textMetrics.width + 64));
        const pillHeight = 56;
        const pillX = (canvasWidth - pillWidth) / 2;
        const pillY = boxY + 30;

        // Pill Background (Dark theme color or black)
        ctx.fillStyle = primaryColor;
        drawRoundRect(ctx, pillX, pillY, pillWidth, pillHeight, 28);
        ctx.fill();

        // Pill Text (White bold centered)
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pillQrCodeName, canvasWidth / 2, pillY + pillHeight / 2 + 1);
      }

      // Draw QR Code Image inside Box (with dedicated white backing and ample margin)
      const qrY = boxY + topBadgeSpace;
      ctx.drawImage(qrImg, boxX + boxPaddingX, qrY, qrSize, qrSize);

      // Draw Bottom Footer Notices on separate lines
      const scanNoticeY = boxY + boxHeight + 24;
      ctx.fillStyle = '#64748b';
      ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('Point camera at code to scan', canvasWidth / 2, scanNoticeY);

      const brandNoticeY = scanNoticeY + 32;
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'italic 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText('Powered by Briivu App', canvasWidth / 2, brandNoticeY);

      return canvas.toDataURL('image/png');
    } catch (err) {
      console.error('Failed to generate named QR PNG:', err);
      return options.qrDataUrl;
    }
  }
}
