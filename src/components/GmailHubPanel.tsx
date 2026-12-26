import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderPlus,
  History,
  ImagePlus,
  LayoutTemplate,
  Link2,
  Loader2,
  Mail,
  Package,
  Plug,
  Plus,
  Search,
  Send,
  Settings2,
  Share2,
  ShieldCheck,
  Trash2,
  Unlink,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { BusinessProfile, GoogleIntegrationConnection, Receipt } from '../types';
import { StorageService } from '../services/storage';
import { IntegrationsService } from '../services/integrationsService';
import {
  BUILT_IN_EMAIL_TEMPLATES,
  GMAIL_SOCIAL_PLATFORMS,
  GmailAttachmentPayload,
  GmailCampaignLog,
  GmailContact,
  GmailEmailGroup,
  GmailEmailTemplate,
  GmailMarketingService,
  GmailScheduledCampaign,
  GmailSocialLink,
  GmailSocialPlatform,
  buildCustomEmailContent,
  buildDocumentEmailContent,
  buildProductEmailContent,
  buildSocialLinkFromConnection,
  compressImageFileForEmail,
  downloadTextFile,
  exportContactsCsv,
  isValidEmail,
  normalizeSocialUrl,
  parseBulkEmails,
  parseContactsCsv,
} from '../services/gmailMarketingService';
import { ConfirmActionModal } from './ConfirmActionModal';
import { GmailGroupsTab } from './gmail/GmailGroupsTab';
import { GmailTemplatesTab } from './gmail/GmailTemplatesTab';
import { GmailSchedulesTab } from './gmail/GmailSchedulesTab';

type GmailSection = 'account' | 'email';
type GmailTab =
  | 'compose'
  | 'groups'
  | 'templates'
  | 'schedules'
  | 'contacts'
  | 'products'
  | 'documents'
  | 'history';

interface GmailHubPanelProps {
  business: BusinessProfile;
  connection?: GoogleIntegrationConnection;
  onBack: () => void;
  onRefreshStatus: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-rose-500/40';
const labelCls = 'block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1';
const primaryBtnCls =
  'px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';
const secondaryBtnCls =
  'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';

export const GmailHubPanel: React.FC<GmailHubPanelProps> = ({
  business,
  connection,
  onBack,
  onRefreshStatus,
  onBanner,
}) => {
  const currency = business.currency || 'UGX';
  const isConnected = Boolean(connection?.connected);

  const [section, setSection] = useState<GmailSection>('account');
  const [tab, setTab] = useState<GmailTab>('compose');
  const [isConnecting, setIsConnecting] = useState(false);
  const [pendingDisconnect, setPendingDisconnect] = useState(false);

  // Saved contacts, outbound history & footer social links
  const [contacts, setContacts] = useState<GmailContact[]>(() =>
    GmailMarketingService.loadContacts()
  );
  const [groupsMeta, setGroupsMeta] = useState<GmailEmailGroup[]>(() =>
    GmailMarketingService.loadGroups()
  );
  const [templates, setTemplates] = useState<GmailEmailTemplate[]>(() =>
    GmailMarketingService.loadTemplates()
  );
  const [schedules, setSchedules] = useState<GmailScheduledCampaign[]>(() =>
    GmailMarketingService.loadSchedules()
  );
  const [scheduleInitialTemplate, setScheduleInitialTemplate] = useState<GmailEmailTemplate | null>(null);
  const autoRunInFlightRef = useRef(false);
  const [sentLog, setSentLog] = useState<GmailCampaignLog[]>(() =>
    GmailMarketingService.loadSentLog()
  );
  const [socialLinks, setSocialLinks] = useState<GmailSocialLink[]>(() =>
    GmailMarketingService.loadSocialLinks()
  );
  const [socialAddMode, setSocialAddMode] = useState<'connected' | 'custom'>('connected');
  const [connectedSocialDrafts, setConnectedSocialDrafts] = useState<Record<string, string>>({});
  const [newSocialPlatform, setNewSocialPlatform] = useState<GmailSocialPlatform>('facebook');
  const [newSocialUrl, setNewSocialUrl] = useState('');
  const [newSocialLabel, setNewSocialLabel] = useState('');

  // Auto-run due scheduled emails while Gmail is connected and app is open
  useEffect(() => {
    if (!isConnected) return;
    let cancelled = false;
    const checkDue = async () => {
      if (autoRunInFlightRef.current || cancelled) return;
      autoRunInFlightRef.current = true;
      try {
        const res = await GmailMarketingService.runDueSchedules(
          business,
          business.email || connection?.accountEmail
        );
        if (!cancelled && res.ranCount > 0) {
          setSchedules(res.schedules);
          setSentLog(GmailMarketingService.loadSentLog());
          onBanner(
            'success',
            `Automatic schedule sent ${res.sentEmailsCount} email${res.sentEmailsCount === 1 ? '' : 's'} across ${res.ranCount} campaign${res.ranCount === 1 ? '' : 's'}.`
          );
          await onRefreshStatus();
        }
      } finally {
        autoRunInFlightRef.current = false;
      }
    };
    void checkDue();
    const timer = window.setInterval(() => void checkDue(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isConnected, business, connection?.accountEmail]);

  // Real Briivu business data
  const products = useMemo(() => StorageService.getInventoryProducts(), []);
  const customers = useMemo(() => StorageService.getCustomers(), []);
  const connectedSocialAccounts = useMemo(
    () => StorageService.getSocialConnections().filter((c) => c.connected),
    [section]
  );
  const receipts = useMemo(
    () =>
      [...StorageService.getReceipts()].sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      ),
    []
  );

  const groups = useMemo(() => {
    const set = new Set<string>(['General']);
    for (const g of groupsMeta) {
      if (g.name?.trim()) set.add(g.name.trim());
    }
    for (const c of contacts) {
      if (c.group?.trim()) set.add(c.group.trim());
    }
    return Array.from(set).sort((a, b) =>
      a === 'General' ? -1 : b === 'General' ? 1 : a.localeCompare(b)
    );
  }, [contacts, groupsMeta]);

  // Contacts tab state
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [contactSearch, setContactSearch] = useState('');
  const [contactGroupFilter, setContactGroupFilter] = useState('ALL');
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [singleEmail, setSingleEmail] = useState('');
  const [singleName, setSingleName] = useState('');
  const [singleGroup, setSingleGroup] = useState('General');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteRaw, setPasteRaw] = useState('');
  const [pasteGroup, setPasteGroup] = useState('General');
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editGroup, setEditGroup] = useState('');

  // Shared recipient selector helper (used by Bulk Email & Products)
  const [recipientMode, setRecipientMode] = useState<'all' | 'group' | 'selected' | 'custom'>('all');
  const [targetGroup, setTargetGroup] = useState('General');
  const [extraEmailsRaw, setExtraEmailsRaw] = useState('');

  // Bulk Email composer state
  const bulkImageInputRef = useRef<HTMLInputElement | null>(null);
  const [bulkSubject, setBulkSubject] = useState('');
  const [bulkBody, setBulkBody] = useState('');
  const [bulkImageMode, setBulkImageMode] = useState<'upload' | 'url'>('upload');
  const [bulkImageUrl, setBulkImageUrl] = useState('');
  const [bulkUploadedImage, setBulkUploadedImage] = useState<{
    filename: string;
    mimeType: string;
    contentBase64: string;
    dataUrl: string;
  } | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [bulkCtaLabel, setBulkCtaLabel] = useState('');
  const [bulkCtaUrl, setBulkCtaUrl] = useState('');
  const [showBulkPreview, setShowBulkPreview] = useState(false);

  // Products tab state
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productUpdateType, setProductUpdateType] = useState<'new' | 'discount' | 'restock' | 'update'>('new');
  const [productNote, setProductNote] = useState('');
  const [productStoreUrl, setProductStoreUrl] = useState(business.website || '');
  const [showProductPreview, setShowProductPreview] = useState(false);

  // Documents (Receipts / Invoices / Quotations) tab state
  const [docTypeFilter, setDocTypeFilter] = useState<'all' | 'receipt' | 'invoice' | 'quotation'>('all');
  const [docSearch, setDocSearch] = useState('');
  const [activeDoc, setActiveDoc] = useState<Receipt | null>(null);
  const [docRecipient, setDocRecipient] = useState('');
  const [docNote, setDocNote] = useState('');
  const [showDocPreview, setShowDocPreview] = useState(false);

  // Sending & confirm dialog state
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState<{ sent: number; total: number } | null>(null);
  const [lastSendNotice, setLastSendNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmSend, setConfirmSend] = useState<{
    title: string;
    message: string;
    run: () => Promise<void>;
  } | null>(null);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      if (contactGroupFilter !== 'ALL' && (c.group || 'General') !== contactGroupFilter) return false;
      if (!q) return true;
      return `${c.email} ${c.name || ''} ${c.group || ''}`.toLowerCase().includes(q);
    });
  }, [contacts, contactSearch, contactGroupFilter]);

  const parsedExtraEmails = useMemo(() => parseBulkEmails(extraEmailsRaw), [extraEmailsRaw]);
  const parsedPastePreview = useMemo(
    () => parseBulkEmails(pasteRaw, new Set(contacts.map((c) => c.email))),
    [pasteRaw, contacts]
  );

  const resolveRecipients = (): Array<{ email: string; name?: string }> => {
    const map = new Map<string, { email: string; name?: string }>();
    const add = (email: string, name?: string) => {
      const clean = email.trim().toLowerCase();
      if (!isValidEmail(clean) || map.has(clean)) return;
      map.set(clean, { email: clean, name });
    };
    if (recipientMode === 'all') {
      contacts.forEach((c) => add(c.email, c.name));
    } else if (recipientMode === 'group') {
      contacts
        .filter((c) => (c.group || 'General') === targetGroup)
        .forEach((c) => add(c.email, c.name));
    } else if (recipientMode === 'selected') {
      const idSet = new Set(selectedContactIds);
      contacts.filter((c) => idSet.has(c.id)).forEach((c) => add(c.email, c.name));
    }
    parsedExtraEmails.valid.forEach((p) => add(p.email, p.name));
    return Array.from(map.values());
  };

  const resolvedRecipients = useMemo(resolveRecipients, [
    recipientMode,
    contacts,
    targetGroup,
    selectedContactIds,
    parsedExtraEmails,
  ]);

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedProductIds.includes(p.id)),
    [products, selectedProductIds]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => `${p.name} ${p.category || ''} ${p.description || ''}`.toLowerCase().includes(q));
  }, [products, productSearch]);

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return receipts.filter((r) => {
      const dt = r.documentType || 'receipt';
      if (docTypeFilter !== 'all' && dt !== docTypeFilter) return false;
      if (!q) return true;
      return `${r.receiptNumber} ${r.customerName || ''} ${r.customerEmail || ''} ${dt}`
        .toLowerCase()
        .includes(q);
    });
  }, [receipts, docTypeFilter, docSearch]);

  const handleConnect = async () => {
    setIsConnecting(true);
    const res = await IntegrationsService.startGoogleOAuthPopup('gmail-api');
    setIsConnecting(false);
    if (res.ok) {
      await onRefreshStatus();
      onBanner('success', 'Gmail connected and ready to send emails.');
    } else if (!res.cancelled) {
      onBanner('error', res.error || 'Could not connect Gmail.');
    }
  };

  const handleDisconnect = async () => {
    const ok = await IntegrationsService.disconnectGoogleService('gmail-api');
    if (ok) {
      await onRefreshStatus();
      onBanner('info', 'Gmail disconnected.');
    } else {
      onBanner('error', 'Could not disconnect Gmail.');
    }
  };

  // Contact actions
  const handleAddSingleContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(singleEmail)) {
      onBanner('error', 'Enter a valid email address.');
      return;
    }
    const { contacts: next, added, duplicates } = GmailMarketingService.addContacts([
      { email: singleEmail, name: singleName, group: singleGroup || 'General', source: 'manual' },
    ]);
    setContacts(next);
    setSingleEmail('');
    setSingleName('');
    onBanner(
      added > 0 ? 'success' : 'info',
      added > 0 ? `Added ${singleEmail.trim().toLowerCase()}.` : `Already saved (${duplicates} duplicate).`
    );
  };

  const handleImportPasted = () => {
    if (parsedPastePreview.valid.length === 0) {
      onBanner('error', 'No new valid email addresses found in the pasted text.');
      return;
    }
    const { contacts: next, added } = GmailMarketingService.addContacts(
      parsedPastePreview.valid.map((p) => ({
        email: p.email,
        name: p.name,
        group: pasteGroup.trim() || 'General',
        source: 'paste',
      }))
    );
    setContacts(next);
    setPasteRaw('');
    setPasteOpen(false);
    onBanner(
      'success',
      `Added ${added} email${added === 1 ? '' : 's'}${
        parsedPastePreview.duplicates > 0 ? ` (${parsedPastePreview.duplicates} duplicate skipped)` : ''
      }${parsedPastePreview.invalid.length > 0 ? ` · ${parsedPastePreview.invalid.length} invalid skipped` : ''}.`
    );
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parseContactsCsv(
      text,
      pasteGroup.trim() || 'General',
      new Set(contacts.map((c) => c.email))
    );
    if (parsed.valid.length === 0) {
      onBanner(
        'error',
        parsed.duplicates > 0
          ? `All ${parsed.duplicates} email(s) in this CSV are already saved.`
          : 'No valid email addresses found in the CSV file.'
      );
      return;
    }
    const { contacts: next, added } = GmailMarketingService.addContacts(
      parsed.valid.map((p) => ({ ...p, source: 'csv' }))
    );
    setContacts(next);
    onBanner(
      'success',
      `Imported ${added} email${added === 1 ? '' : 's'} from CSV${
        parsed.duplicates > 0 ? ` (${parsed.duplicates} duplicate skipped)` : ''
      }${parsed.invalid.length > 0 ? ` · ${parsed.invalid.length} invalid skipped` : ''}.`
    );
  };

  const handleDownloadCsv = (onlyFiltered: boolean) => {
    const list = onlyFiltered ? filteredContacts : contacts;
    if (list.length === 0) {
      onBanner('error', 'No saved email contacts to download yet.');
      return;
    }
    const csv = exportContactsCsv(list);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`briivu-email-contacts-${stamp}.csv`, csv);
    onBanner('success', `Downloaded ${list.length} email contact${list.length === 1 ? '' : 's'} as CSV.`);
  };

  const handleImportCustomers = () => {
    const { contacts: next, added, duplicates } = GmailMarketingService.importFromCustomers(customers);
    setContacts(next);
    onBanner(
      added > 0 ? 'success' : 'info',
      added > 0
        ? `Imported ${added} customer email${added === 1 ? '' : 's'}${duplicates > 0 ? ` (${duplicates} already saved)` : ''}.`
        : duplicates > 0
        ? 'All customer emails are already saved.'
        : 'No customers have an email address saved yet.'
    );
  };

  const handleSaveEditContact = (id: string) => {
    if (!isValidEmail(editEmail)) {
      onBanner('error', 'Enter a valid email address.');
      return;
    }
    const next = GmailMarketingService.updateContact(id, {
      email: editEmail,
      name: editName,
      group: editGroup || 'General',
    });
    setContacts(next);
    setEditingContactId(null);
    onBanner('success', 'Contact updated.');
  };

  // Sending handlers (always confirm first!)
  const requireConnected = (): boolean => {
    if (!isConnected) {
      onBanner('error', 'Connect your Gmail account first to send emails.');
      return false;
    }
    return true;
  };

  // Email footer social links handlers
  const handleAddSocialLink = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeSocialUrl(newSocialPlatform, newSocialUrl);
    if (!normalized) {
      onBanner('error', 'Enter a valid social media profile link or handle.');
      return;
    }
    const meta = GMAIL_SOCIAL_PLATFORMS.find((p) => p.id === newSocialPlatform);
    const next: GmailSocialLink[] = [
      ...socialLinks,
      {
        id: `gsl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        platform: newSocialPlatform,
        label: newSocialLabel.trim() || meta?.label || newSocialPlatform,
        url: normalized,
        enabled: true,
        source: 'custom',
      },
    ];
    setSocialLinks(next);
    GmailMarketingService.saveSocialLinks(next);
    setNewSocialUrl('');
    setNewSocialLabel('');
    onBanner('success', `${meta?.label || 'Social'} link added to all email footers.`);
  };

  const handleAddConnectedAccount = (connPlatform: string) => {
    const conn = connectedSocialAccounts.find((c) => c.platform === connPlatform);
    if (!conn) return;
    const derived = buildSocialLinkFromConnection(conn);
    const draft = (connectedSocialDrafts[conn.platform] || '').trim();
    const finalUrl = derived.url || normalizeSocialUrl(derived.platform, draft);
    if (!finalUrl) {
      onBanner(
        'error',
        `Enter your public ${derived.label} link or handle before adding it.`
      );
      return;
    }
    const alreadyExists = socialLinks.some(
      (l) => l.platform === derived.platform && l.url.toLowerCase() === finalUrl.toLowerCase()
    );
    if (alreadyExists) {
      onBanner('info', `${derived.label} is already added to your email footer.`);
      return;
    }
    const next: GmailSocialLink[] = [
      ...socialLinks,
      {
        id: `gsl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        platform: derived.platform,
        label: derived.label,
        url: finalUrl,
        enabled: true,
        source: 'connected',
      },
    ];
    setSocialLinks(next);
    GmailMarketingService.saveSocialLinks(next);
    setConnectedSocialDrafts((prev) => {
      const copy = { ...prev };
      delete copy[conn.platform];
      return copy;
    });
    onBanner('success', `${derived.label} added from your connected accounts.`);
  };

  const handleAddAllConnectedAccounts = () => {
    const additions: GmailSocialLink[] = [];
    const existingKeys = new Set(
      socialLinks.map((l) => `${l.platform}:${l.url.toLowerCase()}`)
    );
    let skipped = 0;

    for (const conn of connectedSocialAccounts) {
      const derived = buildSocialLinkFromConnection(conn);
      const draft = (connectedSocialDrafts[conn.platform] || '').trim();
      const finalUrl = derived.url || normalizeSocialUrl(derived.platform, draft);
      if (!finalUrl) {
        skipped += 1;
        continue;
      }
      const key = `${derived.platform}:${finalUrl.toLowerCase()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      additions.push({
        id: `gsl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${additions.length}`,
        platform: derived.platform,
        label: derived.label,
        url: finalUrl,
        enabled: true,
        source: 'connected',
      });
    }

    if (additions.length === 0) {
      onBanner(
        'info',
        skipped > 0
          ? 'No new links could be auto-detected. Enter the missing profile links below and tap Add.'
          : 'All connected social accounts are already added to your email footer.'
      );
      return;
    }

    const next = [...socialLinks, ...additions];
    setSocialLinks(next);
    GmailMarketingService.saveSocialLinks(next);
    onBanner(
      'success',
      `Added ${additions.length} connected social account${additions.length === 1 ? '' : 's'} to your email footer${
        skipped > 0 ? ` (${skipped} need a public link)` : ''
      }.`
    );
  };

  const handleToggleSocialLink = (id: string) => {
    const next = socialLinks.map((l) => (l.id === id ? { ...l, enabled: !l.enabled } : l));
    setSocialLinks(next);
    GmailMarketingService.saveSocialLinks(next);
  };

  const handleDeleteSocialLink = (id: string) => {
    const next = socialLinks.filter((l) => l.id !== id);
    setSocialLinks(next);
    GmailMarketingService.saveSocialLinks(next);
    onBanner('info', 'Social link removed from email footer.');
  };

  const handleBulkImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProcessingImage(true);
    try {
      const processed = await compressImageFileForEmail(file);
      setBulkUploadedImage(processed);
      setBulkImageMode('upload');
      onBanner('success', `Image "${processed.filename}" ready to embed in your email.`);
    } catch (err: any) {
      onBanner('error', String(err?.message || 'Could not load image from device.'));
    } finally {
      setIsProcessingImage(false);
    }
  };

  const executeBulkSend = async (params: {
    type: 'bulk' | 'product';
    recipients: Array<{ email: string; name?: string }>;
    subject: string;
    text: string;
    html: string;
    attachments?: GmailAttachmentPayload[];
    onSuccess?: () => void;
  }) => {
    setIsSending(true);
    setSendProgress({ sent: 0, total: params.recipients.length });
    setLastSendNotice(null);
    try {
      const res = await GmailMarketingService.sendBulkWithProgress({
        type: params.type,
        recipients: params.recipients,
        subject: params.subject,
        body: params.text,
        htmlBody: params.html,
        attachments: params.attachments,
        replyTo: business.email || connection?.accountEmail,
        onProgress: (sent, total) => setSendProgress({ sent, total }),
      });
      setSentLog(GmailMarketingService.loadSentLog());
      if (res.ok) {
        const msg = `Sent ${res.sentCount} of ${params.recipients.length} email${
          params.recipients.length === 1 ? '' : 's'
        }${res.failedCount > 0 ? ` (${res.failedCount} failed)` : ''} via Gmail.`;
        setLastSendNotice({ ok: true, text: msg });
        onBanner('success', msg);
        params.onSuccess?.();
        await onRefreshStatus();
      } else {
        const msg = res.error || 'Could not send emails via Gmail.';
        setLastSendNotice({ ok: false, text: msg });
        onBanner('error', msg);
      }
    } finally {
      setIsSending(false);
      setSendProgress(null);
    }
  };

  const handleRequestSendBulk = () => {
    if (!requireConnected()) return;
    if (resolvedRecipients.length === 0) {
      onBanner('error', 'Choose saved contacts or paste at least one recipient email.');
      return;
    }
    if (!bulkSubject.trim()) {
      onBanner('error', 'Enter an email subject.');
      return;
    }
    if (!bulkBody.trim()) {
      onBanner('error', 'Write your email message.');
      return;
    }
    const hasUploadedImage = bulkImageMode === 'upload' && Boolean(bulkUploadedImage);
    const inlineCid = hasUploadedImage ? `briivu-header-${Date.now()}@briivu.com` : undefined;
    const effectiveImageUrl = hasUploadedImage
      ? `cid:${inlineCid}`
      : bulkImageMode === 'url'
      ? bulkImageUrl || undefined
      : undefined;
    const attachments: GmailAttachmentPayload[] | undefined =
      hasUploadedImage && bulkUploadedImage && inlineCid
        ? [
            {
              filename: bulkUploadedImage.filename,
              mimeType: bulkUploadedImage.mimeType,
              contentBase64: bulkUploadedImage.contentBase64,
              contentId: inlineCid,
            },
          ]
        : undefined;

    const built = buildCustomEmailContent({
      business,
      subject: bulkSubject,
      body: bulkBody,
      imageUrl: effectiveImageUrl,
      ctaUrl: bulkCtaUrl || undefined,
      ctaLabel: bulkCtaLabel || undefined,
      socialLinks,
    });
    setConfirmSend({
      title: `Send to ${resolvedRecipients.length} email${resolvedRecipients.length === 1 ? '' : 's'}?`,
      message: `Subject: "${built.subject}". Each recipient receives an individual email from your connected Gmail account (${connection?.accountEmail || 'Gmail'}) without seeing other recipients' addresses.`,
      run: () =>
        executeBulkSend({
          type: 'bulk',
          recipients: resolvedRecipients,
          subject: built.subject,
          text: built.text,
          html: built.html,
          attachments,
          onSuccess: () => {
            setBulkSubject('');
            setBulkBody('');
            setBulkImageUrl('');
            setBulkUploadedImage(null);
            setBulkCtaUrl('');
            setBulkCtaLabel('');
          },
        }),
    });
  };

  const handleRequestSendProducts = () => {
    if (!requireConnected()) return;
    if (selectedProducts.length === 0) {
      onBanner('error', 'Select at least one product to email.');
      return;
    }
    if (resolvedRecipients.length === 0) {
      onBanner('error', 'Choose saved contacts or paste at least one recipient email.');
      return;
    }
    const built = buildProductEmailContent({
      business,
      currency,
      products: selectedProducts,
      updateType: productUpdateType,
      customNote: productNote,
      storeUrl: productStoreUrl || undefined,
    });
    setConfirmSend({
      title: `Send ${selectedProducts.length} product${selectedProducts.length === 1 ? '' : 's'} to ${resolvedRecipients.length} email${resolvedRecipients.length === 1 ? '' : 's'}?`,
      message: `Subject: "${built.subject}". Sent individually from your connected Gmail account.`,
      run: () =>
        executeBulkSend({
          type: 'product',
          recipients: resolvedRecipients,
          subject: built.subject,
          text: built.text,
          html: built.html,
        }),
    });
  };

  const handleRequestSendDocument = () => {
    if (!requireConnected() || !activeDoc) return;
    const parsed = parseBulkEmails(docRecipient);
    if (parsed.valid.length === 0) {
      onBanner('error', 'Enter at least one valid customer email address.');
      return;
    }
    const built = buildDocumentEmailContent({
      business,
      receipt: activeDoc,
      customNote: docNote,
    });
    const docType = activeDoc.documentType || 'receipt';
    setConfirmSend({
      title: `Send ${built.docLabel} #${activeDoc.receiptNumber}?`,
      message: `Send this ${built.docLabel.toLowerCase()} to ${parsed.valid.map((r) => r.email).join(', ')} from your connected Gmail account?`,
      run: async () => {
        setIsSending(true);
        setSendProgress({ sent: 0, total: parsed.valid.length });
        setLastSendNotice(null);
        try {
          const res = await GmailMarketingService.sendBulkWithProgress({
            type: docType,
            recipients: parsed.valid,
            subject: built.subject,
            body: built.text,
            htmlBody: built.html,
            replyTo: business.email || connection?.accountEmail,
            onProgress: (sent, total) => setSendProgress({ sent, total }),
          });
          setSentLog(GmailMarketingService.loadSentLog());
          if (res.ok) {
            const msg = `${built.docLabel} #${activeDoc.receiptNumber} sent to ${res.sentCount} recipient${res.sentCount === 1 ? '' : 's'}.`;
            setLastSendNotice({ ok: true, text: msg });
            onBanner('success', msg);
            setActiveDoc(null);
            await onRefreshStatus();
          } else {
            const msg = res.error || `Could not send ${built.docLabel.toLowerCase()}.`;
            setLastSendNotice({ ok: false, text: msg });
            onBanner('error', msg);
          }
        } finally {
          setIsSending(false);
          setSendProgress(null);
        }
      },
    });
  };

  const renderRecipientPicker = () => (
    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-rose-600" />
          <span>Recipients</span>
        </span>
        <span className="text-[11px] font-black text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 rounded-md tabular-nums">
          {resolvedRecipients.length} recipient{resolvedRecipients.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'all', label: `All Saved (${contacts.length})` },
            { id: 'group', label: 'By Group' },
            { id: 'selected', label: `Selected (${selectedContactIds.length})` },
            { id: 'custom', label: 'Paste Only' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setRecipientMode(m.id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
              recipientMode === m.id
                ? 'bg-rose-600 border-rose-600 text-white'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {recipientMode === 'group' && (
        <select
          value={targetGroup}
          onChange={(e) => setTargetGroup(e.target.value)}
          className={inputCls}
        >
          {groups.map((g) => {
            const count = contacts.filter((c) => (c.group || 'General') === g).length;
            return (
              <option key={g} value={g}>
                {g} ({count})
              </option>
            );
          })}
        </select>
      )}

      <div>
        <label className={labelCls}>
          {recipientMode === 'custom'
            ? 'Paste recipient email addresses (comma, space, or one per line)'
            : 'Add extra one-time email addresses (optional)'}
        </label>
        <textarea
          rows={2}
          value={extraEmailsRaw}
          onChange={(e) => setExtraEmailsRaw(e.target.value)}
          placeholder="jane@example.com, john@example.com"
          className={inputCls}
        />
        {parsedExtraEmails.invalid.length > 0 && (
          <p className="text-[10.5px] text-amber-600 dark:text-amber-400 mt-1">
            Skipping {parsedExtraEmails.invalid.length} invalid entr{parsedExtraEmails.invalid.length === 1 ? 'y' : 'ies'}.
          </p>
        )}
      </div>
    </div>
  );

  const previewImageSrc =
    bulkImageMode === 'upload' && bulkUploadedImage
      ? bulkUploadedImage.dataUrl
      : bulkImageMode === 'url'
      ? bulkImageUrl || undefined
      : undefined;

  const bulkPreviewBuilt = useMemo(
    () =>
      buildCustomEmailContent({
        business,
        subject: bulkSubject || 'Your Email Subject',
        body: bulkBody || 'Your message preview appears here...',
        imageUrl: previewImageSrc,
        ctaUrl: bulkCtaUrl || undefined,
        ctaLabel: bulkCtaLabel || undefined,
        socialLinks,
      }),
    [business, bulkSubject, bulkBody, previewImageSrc, bulkCtaUrl, bulkCtaLabel, socialLinks]
  );

  const productPreviewBuilt = useMemo(
    () =>
      buildProductEmailContent({
        business,
        currency,
        products: selectedProducts,
        updateType: productUpdateType,
        customNote: productNote,
        storeUrl: productStoreUrl || undefined,
      }),
    [business, currency, selectedProducts, productUpdateType, productNote, productStoreUrl, socialLinks]
  );

  const totalSentCount = useMemo(
    () => sentLog.reduce((sum, entry) => sum + Number(entry.sentCount || 0), 0),
    [sentLog]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
              aria-label="Back to Google Services"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black text-slate-900 dark:text-white">Gmail Email Hub</h2>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                    isConnected
                      ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {isConnected ? 'Connected' : 'Not Connected'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {connection?.accountEmail
                  ? `Sending from ${connection.accountEmail} · Send-only (never reads your inbox)`
                  : 'Connect Gmail to send bulk emails, products, receipts, invoices, quotations & posts'}
              </p>
            </div>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
            <div className="text-[10px] font-bold uppercase text-slate-400">Saved Emails</div>
            <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{contacts.length}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
            <div className="text-[10px] font-bold uppercase text-slate-400">Email Groups</div>
            <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{groups.length}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
            <div className="text-[10px] font-bold uppercase text-slate-400">Emails Sent</div>
            <div className="text-base font-black text-rose-600 dark:text-rose-400 tabular-nums">{totalSentCount}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
            <div className="text-[10px] font-bold uppercase text-slate-400">Docs Ready</div>
            <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{receipts.length}</div>
          </div>
        </div>
      </div>

      {/* Progress / Status Notice */}
      {isSending && sendProgress && (
        <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
            <span className="flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Sending emails via Gmail...
            </span>
            <span className="tabular-nums">
              {sendProgress.sent} / {sendProgress.total}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-sky-200/70 dark:bg-sky-900 overflow-hidden">
            <div
              className="h-full bg-sky-600 transition-all"
              style={{ width: `${Math.round((sendProgress.sent / Math.max(1, sendProgress.total)) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {lastSendNotice && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            lastSendNotice.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {lastSendNotice.text}
          </span>
          <button type="button" onClick={() => setLastSendNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Prominent Two-Option Switcher: Account vs Email */}
      <div className="grid grid-cols-2 gap-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2">
        <button
          type="button"
          id="btn-gmail-section-account"
          onClick={() => setSection('account')}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition cursor-pointer ${
            section === 'account'
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
              : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Settings2 className="w-4 h-4 shrink-0" />
          <div className="text-left leading-tight">
            <div>Account</div>
            <div
              className={`text-[10px] font-semibold hidden sm:block ${
                section === 'account' ? 'opacity-80' : 'text-slate-400'
              }`}
            >
              Connect, Reconnect, Disconnect &amp; Social Footer
            </div>
          </div>
        </button>

        <button
          type="button"
          id="btn-gmail-section-email"
          onClick={() => setSection('email')}
          className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition cursor-pointer ${
            section === 'email'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Mail className="w-4 h-4 shrink-0" />
          <div className="text-left leading-tight">
            <div>Email</div>
            <div
              className={`text-[10px] font-semibold hidden sm:block ${
                section === 'email' ? 'opacity-85' : 'text-slate-400'
              }`}
            >
              Compose, Bulk Send, Groups, CSV &amp; Docs
            </div>
          </div>
        </button>
      </div>

      {/* SECTION 1: ACCOUNT (Connect / Disconnect / Reconnect + Footer Social Media Accounts) */}
      {section === 'account' && (
        <div className="space-y-4">
          {/* Sender Account Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 dark:border-slate-700 shadow-xs flex items-center justify-center shrink-0">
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
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">Gmail Sender Account</h3>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                        isConnected
                          ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {isConnected ? 'Connected' : 'Not Connected'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    {isConnected
                      ? `Currently sending emails from ${connection?.accountEmail || 'your connected Google account'}.`
                      : 'Connect the Gmail account your business will use to send bulk emails, products, receipts, invoices, and quotations.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <div>
                <span className="font-bold">Send-only permission:</span> Briivu only requests permission to send emails on your behalf (<code className="font-semibold">gmail.send</code>). It never reads your inbox, messages, or email analytics.
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                {isConnected ? (
                  <>
                    <button
                      type="button"
                      disabled={isConnecting}
                      onClick={handleConnect}
                      className={secondaryBtnCls}
                    >
                      {isConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plug className="w-3.5 h-3.5" />}
                      <span>Reconnect Gmail</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDisconnect(true)}
                      className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>Disconnect Gmail</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isConnecting}
                    onClick={handleConnect}
                    className={primaryBtnCls}
                  >
                    {isConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plug className="w-3.5 h-3.5" />}
                    <span>Connect Gmail Account</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSection('email')}
                className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition"
              >
                <span>Open Email Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Social Media Accounts in Email Footer */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Share2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Social Media Accounts on Email Footer
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Add your business social media links below. Every email you send (bulk emails, products, receipts, invoices, quotations, and social posts) automatically includes them at the bottom.
                </p>
              </div>
            </div>

            {/* Two-option switcher: Choose from Connected Accounts vs Add Other Link */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                id="btn-gmail-social-connected"
                onClick={() => setSocialAddMode('connected')}
                className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  socialAddMode === 'connected'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Share2 className="w-3.5 h-3.5 text-sky-600" />
                <span>Connected Accounts ({connectedSocialAccounts.length})</span>
              </button>
              <button
                type="button"
                id="btn-gmail-social-custom"
                onClick={() => setSocialAddMode('custom')}
                className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  socialAddMode === 'custom'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5 text-rose-600" />
                <span>Add Other Link</span>
              </button>
            </div>

            {socialAddMode === 'connected' ? (
              <div className="space-y-2.5">
                {connectedSocialAccounts.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                    <p className="text-xs text-slate-500">
                      No social media accounts are connected in Briivu yet. Connect them under Integrations &rarr; Social Media, or add a link manually.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSocialAddMode('custom')}
                      className={secondaryBtnCls}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Add Other Link Instead</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pick from your connected Briivu social accounts to add them automatically to all outgoing emails.
                      </p>
                      <button
                        type="button"
                        onClick={handleAddAllConnectedAccounts}
                        className={primaryBtnCls}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add All Connected</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {connectedSocialAccounts.map((conn) => {
                        const derived = buildSocialLinkFromConnection(conn);
                        const meta = GMAIL_SOCIAL_PLATFORMS.find((p) => p.id === derived.platform);
                        const draftVal = connectedSocialDrafts[conn.platform] || '';
                        const effectiveUrl =
                          derived.url || normalizeSocialUrl(derived.platform, draftVal);
                        const isAlreadyAdded = socialLinks.some(
                          (l) =>
                            l.platform === derived.platform &&
                            (effectiveUrl
                              ? l.url.toLowerCase() === effectiveUrl.toLowerCase()
                              : l.source === 'connected')
                        );
                        return (
                          <div
                            key={conn.platform}
                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: meta?.color || '#334155' }}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                    {derived.label}
                                  </span>
                                  <span className="text-[10px] text-slate-500 truncate">
                                    {derived.displayHandle}
                                  </span>
                                </div>
                                {derived.url ? (
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {derived.url}
                                  </div>
                                ) : (
                                  <input
                                    type="text"
                                    value={draftVal}
                                    onChange={(e) =>
                                      setConnectedSocialDrafts((prev) => ({
                                        ...prev,
                                        [conn.platform]: e.target.value,
                                      }))
                                    }
                                    placeholder={
                                      meta?.placeholder || `Enter ${derived.label} link or handle`
                                    }
                                    className={`${inputCls} mt-1 py-1.5 text-[11px]`}
                                  />
                                )}
                              </div>
                            </div>

                            {isAlreadyAdded ? (
                              <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0">
                                <Check className="w-3 h-3" />
                                <span>Added</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAddConnectedAccount(conn.platform)}
                                className={`${secondaryBtnCls} shrink-0`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <form onSubmit={handleAddSocialLink} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-3">
                  <label className={labelCls}>Platform</label>
                  <select
                    value={newSocialPlatform}
                    onChange={(e) => setNewSocialPlatform(e.target.value as GmailSocialPlatform)}
                    className={inputCls}
                  >
                    {GMAIL_SOCIAL_PLATFORMS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-5">
                  <label className={labelCls}>Link, Handle, or WhatsApp Number *</label>
                  <input
                    type="text"
                    value={newSocialUrl}
                    onChange={(e) => setNewSocialUrl(e.target.value)}
                    placeholder={
                      GMAIL_SOCIAL_PLATFORMS.find((p) => p.id === newSocialPlatform)?.placeholder ||
                      'https://...'
                    }
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Label (Optional)</label>
                  <input
                    type="text"
                    value={newSocialLabel}
                    onChange={(e) => setNewSocialLabel(e.target.value)}
                    placeholder="Default"
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2 flex items-end">
                  <button type="submit" className={`${primaryBtnCls} w-full`}>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </form>
            )}

            {socialLinks.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                No social media accounts added yet. Choose from your connected accounts or add other links above.
              </div>
            ) : (
              <div className="space-y-2">
                {socialLinks.map((link) => {
                  const meta = GMAIL_SOCIAL_PLATFORMS.find((p) => p.id === link.platform);
                  return (
                    <div
                      key={link.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta?.color || '#334155' }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                              {link.label}
                            </span>
                            {link.source === 'connected' && (
                              <span className="text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                                Connected
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[260px] sm:max-w-[380px]">
                            {link.url}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleSocialLink(link.id)}
                          className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer border transition ${
                            link.enabled
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                          }`}
                        >
                          {link.enabled ? 'Shown in Footer' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSocialLink(link.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          aria-label={`Remove ${link.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Live Email Footer Preview */}
                {socialLinks.some((l) => l.enabled) && (
                  <div className="mt-3 p-4 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                      Live Email Footer Preview
                    </div>
                    <div className="bg-white rounded-xl border border-slate-200 p-3 max-w-md mx-auto">
                      <div className="text-xs font-bold text-slate-700">{business.name || 'Your Business'}</div>
                      <div className="mt-2 pt-2 border-t border-slate-200">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">
                          Connect with us
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          {socialLinks
                            .filter((l) => l.enabled)
                            .map((l) => {
                              const meta = GMAIL_SOCIAL_PLATFORMS.find((p) => p.id === l.platform);
                              return (
                                <span
                                  key={l.id}
                                  className="inline-block px-2.5 py-1 rounded-full text-[10.5px] font-bold text-white"
                                  style={{ backgroundColor: meta?.color || '#334155' }}
                                >
                                  {l.label}
                                </span>
                              );
                            })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: EMAIL STUDIO */}
      {section === 'email' && (
        <div className="space-y-4">
      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {(
          [
            { id: 'compose', label: 'Bulk Email', icon: Send },
            { id: 'groups', label: `Groups (${groups.length})`, icon: FolderPlus },
            { id: 'templates', label: `Templates (${templates.length + BUILT_IN_EMAIL_TEMPLATES.length})`, icon: LayoutTemplate },
            { id: 'schedules', label: `Auto & Schedule (${schedules.filter((s) => s.enabled).length})`, icon: CalendarClock },
            { id: 'contacts', label: `Contacts & CSV (${contacts.length})`, icon: Users },
            { id: 'products', label: 'Products', icon: Package },
            { id: 'documents', label: 'Receipts & Invoices', icon: FileText },
            { id: 'history', label: `Sent Log (${sentLog.length})`, icon: History },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 border cursor-pointer transition shrink-0 ${
                active
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {!isConnected && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <span>You can prepare emails, lists, and groups now. Connect Gmail under <strong>Account</strong> before sending.</span>
          <button
            type="button"
            onClick={() => setSection('account')}
            className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
          >
            Go to Account
          </button>
        </div>
      )}

      {/* TAB 1: BULK EMAIL COMPOSER */}
      {tab === 'compose' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Send Bulk Email</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Send one message privately to many recipients. Use <code className="font-bold text-rose-600">{'{name}'}</code> to personalize.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value=""
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) return;
                  const tpl = [...templates, ...BUILT_IN_EMAIL_TEMPLATES].find((t) => t.id === id);
                  if (!tpl) return;
                  setBulkSubject(tpl.subject);
                  setBulkBody(tpl.body);
                  if (tpl.imageUrl) {
                    setBulkImageMode('url');
                    setBulkImageUrl(tpl.imageUrl);
                  }
                  if (tpl.ctaLabel) setBulkCtaLabel(tpl.ctaLabel);
                  if (tpl.ctaUrl) setBulkCtaUrl(tpl.ctaUrl);
                  onBanner('info', `Loaded template "${tpl.name}".`);
                }}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                aria-label="Load Email Template"
              >
                <option value="">Use Template...</option>
                {[...templates, ...BUILT_IN_EMAIL_TEMPLATES].map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.isBuiltIn ? `[Starter] ${t.name}` : t.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!bulkSubject.trim() || !bulkBody.trim()) {
                    onBanner('error', 'Write a subject and message first to save it as a template.');
                    return;
                  }
                  const next = GmailMarketingService.upsertTemplate({
                    name: bulkSubject.trim().slice(0, 40),
                    category: 'custom',
                    subject: bulkSubject.trim(),
                    body: bulkBody,
                    imageUrl: bulkImageMode === 'url' ? bulkImageUrl || undefined : undefined,
                    ctaLabel: bulkCtaLabel || undefined,
                    ctaUrl: bulkCtaUrl || undefined,
                  });
                  setTemplates(next);
                  onBanner('success', 'Saved as a reusable email template!');
                }}
                className={secondaryBtnCls}
              >
                <LayoutTemplate className="w-3.5 h-3.5 text-amber-600" />
                <span>Save Template</span>
              </button>
              <button
                type="button"
                onClick={() => setShowBulkPreview((v) => !v)}
                className={secondaryBtnCls}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{showBulkPreview ? 'Hide Preview' : 'Preview Email'}</span>
              </button>
            </div>
          </div>

          {renderRecipientPicker()}

          <div className="space-y-3">
            <div>
              <label className={labelCls}>Subject *</label>
              <input
                type="text"
                value={bulkSubject}
                onChange={(e) => setBulkSubject(e.target.value)}
                placeholder="e.g. Weekend Offer: 20% Off Everything!"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Message *</label>
              <textarea
                rows={5}
                value={bulkBody}
                onChange={(e) => setBulkBody(e.target.value)}
                placeholder="Hello {name},&#10;&#10;We have exciting news from our store..."
                className={inputCls}
              />
            </div>

            {/* Header Image: Upload from Device OR Image URL */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Header Image (Optional)
                </label>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
                  <button
                    type="button"
                    onClick={() => setBulkImageMode('upload')}
                    className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                      bulkImageMode === 'upload'
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ImagePlus className="w-3 h-3" />
                    <span>Upload from Device</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkImageMode('url')}
                    className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                      bulkImageMode === 'url'
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Image URL</span>
                  </button>
                </div>
              </div>

              {bulkImageMode === 'upload' ? (
                <div className="space-y-2">
                  <input
                    ref={bulkImageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleBulkImageFileChange}
                    className="hidden"
                  />
                  {bulkUploadedImage ? (
                    <div className="flex flex-wrap items-center gap-3 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <img
                        src={bulkUploadedImage.dataUrl}
                        alt="Uploaded email header"
                        className="w-20 h-14 object-cover rounded-md border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {bulkUploadedImage.filename}
                        </div>
                        <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          Ready — embedded directly inside the email
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => bulkImageInputRef.current?.click()}
                          className={secondaryBtnCls}
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkUploadedImage(null)}
                          className="p-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          aria-label="Remove uploaded image"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isProcessingImage}
                      onClick={() => bulkImageInputRef.current?.click()}
                      className="w-full py-3.5 px-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-rose-400 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer transition"
                    >
                      {isProcessingImage ? (
                        <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                      ) : (
                        <ImagePlus className="w-4 h-4 text-rose-600" />
                      )}
                      <span>
                        {isProcessingImage ? 'Preparing image...' : 'Choose image from phone or computer'}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <input
                  type="url"
                  value={bulkImageUrl}
                  onChange={(e) => setBulkImageUrl(e.target.value)}
                  placeholder="https://example.com/banner.jpg"
                  className={inputCls}
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className={labelCls}>Button Text (Optional)</label>
                <input
                  type="text"
                  value={bulkCtaLabel}
                  onChange={(e) => setBulkCtaLabel(e.target.value)}
                  placeholder="Shop Now"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Button Link (Optional)</label>
                <input
                  type="url"
                  value={bulkCtaUrl}
                  onChange={(e) => setBulkCtaUrl(e.target.value)}
                  placeholder="https://..."
                  className={inputCls}
                />
              </div>
            </div>

            {/* Footer social status strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 text-[11px]">
              <span className="text-slate-600 dark:text-slate-300">
                <strong className="text-slate-800 dark:text-white">Email footer socials:</strong>{' '}
                {socialLinks.filter((l) => l.enabled).length > 0
                  ? `${socialLinks.filter((l) => l.enabled).length} account${
                      socialLinks.filter((l) => l.enabled).length === 1 ? '' : 's'
                    } attached automatically`
                  : 'None added yet'}
              </span>
              <button
                type="button"
                onClick={() => setSection('account')}
                className="text-rose-600 dark:text-rose-400 font-bold hover:underline cursor-pointer"
              >
                {socialLinks.filter((l) => l.enabled).length > 0 ? 'Manage socials' : 'Add social links'}
              </button>
            </div>
          </div>

          {showBulkPreview && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100">
              <div className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
                Email Preview — Subject: {bulkPreviewBuilt.subject}
              </div>
              <iframe
                title="Bulk email preview"
                sandbox=""
                srcDoc={bulkPreviewBuilt.html}
                className="w-full h-80 bg-white border-0"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] text-slate-500">
              {resolvedRecipients.length === 0
                ? 'No recipients selected yet.'
                : `Ready to send individually to ${resolvedRecipients.length} recipient${resolvedRecipients.length === 1 ? '' : 's'}.`}
            </span>
            <button
              type="button"
              disabled={isSending || !isConnected}
              onClick={handleRequestSendBulk}
              className={primaryBtnCls}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send to {resolvedRecipients.length || 0} Email{resolvedRecipients.length === 1 ? '' : 's'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: CONTACTS & CSV */}
      {tab === 'contacts' && (
        <div className="space-y-3">
          {/* Quick Action Row */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Manage Email Addresses</h3>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setPasteOpen((v) => !v)}
                  className={secondaryBtnCls}
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-rose-600" />
                  <span>Paste Many Emails</span>
                </button>
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className={secondaryBtnCls}
                >
                  <Upload className="w-3.5 h-3.5 text-sky-600" />
                  <span>Upload CSV</span>
                </button>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  onChange={handleCsvFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => handleDownloadCsv(false)}
                  className={secondaryBtnCls}
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Download CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleImportCustomers}
                  className={secondaryBtnCls}
                >
                  <Users className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Pull from Customers</span>
                </button>
              </div>
            </div>

            {/* Add One by One */}
            <form onSubmit={handleAddSingleContact} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="sm:col-span-4">
                <label className={labelCls}>Email Address *</label>
                <input
                  type="email"
                  required
                  value={singleEmail}
                  onChange={(e) => setSingleEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-3">
                <label className={labelCls}>Name (Optional)</label>
                <input
                  type="text"
                  value={singleName}
                  onChange={(e) => setSingleName(e.target.value)}
                  placeholder="Jane Doe"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-3">
                <label className={labelCls}>Group / Tag</label>
                <input
                  type="text"
                  list="gmail-contact-groups"
                  value={singleGroup}
                  onChange={(e) => setSingleGroup(e.target.value)}
                  placeholder="General"
                  className={inputCls}
                />
                <datalist id="gmail-contact-groups">
                  {groups.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className={`${primaryBtnCls} w-full`}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Email</span>
                </button>
              </div>
            </form>

            {/* Paste Many Panel */}
            {pasteOpen && (
              <div className="p-3.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-rose-900 dark:text-rose-200">
                    Paste Many Email Addresses
                  </span>
                  <button type="button" onClick={() => setPasteOpen(false)} className="cursor-pointer">
                    <X className="w-4 h-4 text-rose-700 dark:text-rose-300" />
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={pasteRaw}
                  onChange={(e) => setPasteRaw(e.target.value)}
                  placeholder={'Paste one per line, comma-separated, or "Name <email@domain.com>"...\nalice@example.com\nBob Smith <bob@example.com>'}
                  className={inputCls}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                  <div>
                    <label className={labelCls}>Save into Group / Tag</label>
                    <input
                      type="text"
                      list="gmail-contact-groups"
                      value={pasteGroup}
                      onChange={(e) => setPasteGroup(e.target.value)}
                      placeholder="General"
                      className={inputCls}
                    />
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                      {parsedPastePreview.valid.length} new · {parsedPastePreview.duplicates} dup · {parsedPastePreview.invalid.length} invalid
                    </span>
                    <button type="button" onClick={handleImportPasted} className={primaryBtnCls}>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Emails</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Search, Filter & Saved List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  placeholder="Search saved emails, names, or groups..."
                  className={`${inputCls} pl-8`}
                />
              </div>
              <select
                value={contactGroupFilter}
                onChange={(e) => setContactGroupFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="ALL">All Groups ({contacts.length})</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g} ({contacts.filter((c) => (c.group || 'General') === g).length})
                  </option>
                ))}
              </select>
              {selectedContactIds.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRecipientMode('selected');
                      setTab('compose');
                    }}
                    className={primaryBtnCls}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Email Selected ({selectedContactIds.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = GmailMarketingService.deleteContacts(selectedContactIds);
                      setContacts(next);
                      setSelectedContactIds([]);
                      onBanner('info', 'Removed selected contacts.');
                    }}
                    className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 text-xs font-bold cursor-pointer"
                  >
                    Delete Selected
                  </button>
                </>
              )}
            </div>

            {filteredContacts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
                No email contacts yet. Add emails one by one, paste a list, upload a CSV, or pull from your Briivu customers above.
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-2 text-[11px] font-bold text-slate-500">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        filteredContacts.length > 0 &&
                        filteredContacts.every((c) => selectedContactIds.includes(c.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedContactIds(
                            Array.from(new Set([...selectedContactIds, ...filteredContacts.map((c) => c.id)]))
                          );
                        } else {
                          const removeSet = new Set(filteredContacts.map((c) => c.id));
                          setSelectedContactIds(selectedContactIds.filter((id) => !removeSet.has(id)));
                        }
                      }}
                    />
                    <span>Select All Shown ({filteredContacts.length})</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv(true)}
                    className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Export Shown CSV
                  </button>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-[50vh] overflow-y-auto">
                  {filteredContacts.map((c) => {
                    const isEditing = editingContactId === c.id;
                    const checked = selectedContactIds.includes(c.id);
                    return (
                      <div key={c.id} className="p-2.5 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        {isEditing ? (
                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <input
                              type="email"
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              className={`${inputCls} sm:col-span-4`}
                            />
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Name"
                              className={`${inputCls} sm:col-span-3`}
                            />
                            <input
                              type="text"
                              value={editGroup}
                              onChange={(e) => setEditGroup(e.target.value)}
                              placeholder="Group"
                              className={`${inputCls} sm:col-span-3`}
                            />
                            <div className="sm:col-span-2 flex gap-1">
                              <button
                                type="button"
                                onClick={() => handleSaveEditContact(c.id)}
                                className={`${primaryBtnCls} flex-1`}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingContactId(null)}
                                className={secondaryBtnCls}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setSelectedContactIds((prev) =>
                                    e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                                  )
                                }
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {c.name ? `${c.name} · ` : ''}
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">{c.email}</span>
                                </div>
                                <div className="text-[10.5px] text-slate-400">
                                  {c.group || 'General'} · Added via {c.source || 'manual'}
                                </div>
                              </div>
                            </label>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingContactId(c.id);
                                  setEditEmail(c.email);
                                  setEditName(c.name || '');
                                  setEditGroup(c.group || 'General');
                                }}
                                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                                aria-label="Edit contact"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setContacts(GmailMarketingService.deleteContacts([c.id]));
                                  setSelectedContactIds((prev) => prev.filter((id) => id !== c.id));
                                }}
                                className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                                aria-label="Delete contact"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SEND PRODUCTS & PRODUCT UPDATES */}
      {tab === 'products' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Email Products &amp; Product Updates</h3>
              <p className="text-[11px] text-slate-500">Select one or more stock products to send directly to customer emails.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowProductPreview((v) => !v)}
              className={secondaryBtnCls}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showProductPreview ? 'Hide Preview' : 'Preview Email'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={labelCls}>Update Type</label>
              <select
                value={productUpdateType}
                onChange={(e) => setProductUpdateType(e.target.value as any)}
                className={inputCls}
              >
                <option value="new">New Arrival / New Product</option>
                <option value="discount">Special Offer / Price Drop</option>
                <option value="restock">Back in Stock Alert</option>
                <option value="update">General Product Update</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Store / Order Link (Optional)</label>
              <input
                type="url"
                value={productStoreUrl}
                onChange={(e) => setProductStoreUrl(e.target.value)}
                placeholder="https://briivu.com/..."
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Custom Note (Optional)</label>
            <textarea
              rows={2}
              value={productNote}
              onChange={(e) => setProductNote(e.target.value)}
              placeholder="Hello {name}, check out these fresh items in our store today!"
              className={inputCls}
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                Select Products ({selectedProductIds.length} selected)
              </span>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products..."
                  className={`${inputCls} pl-8`}
                />
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-5 text-center text-xs text-slate-500">
                No products found in your Briivu inventory yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-0.5">
                {filteredProducts.map((p) => {
                  const selected = selectedProductIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setSelectedProductIds((prev) =>
                          prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                        )
                      }
                      className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                        selected
                          ? 'bg-emerald-50 dark:bg-emerald-950/35 border-[#0E6A33] ring-1 ring-emerald-500/30'
                          : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {currency} {Number(p.sellingPrice || 0).toLocaleString()} · Qty {p.quantity}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#0E6A33] border-[#0E6A33] text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {renderRecipientPicker()}

          {showProductPreview && selectedProducts.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100">
              <div className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
                Product Email Preview — Subject: {productPreviewBuilt.subject}
              </div>
              <iframe
                title="Product email preview"
                sandbox=""
                srcDoc={productPreviewBuilt.html}
                className="w-full h-80 bg-white border-0"
              />
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={isSending || !isConnected}
              onClick={handleRequestSendProducts}
              className={primaryBtnCls}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                Send {selectedProducts.length} Product{selectedProducts.length === 1 ? '' : 's'} to{' '}
                {resolvedRecipients.length} Email{resolvedRecipients.length === 1 ? '' : 's'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: RECEIPTS, INVOICES & QUOTATIONS */}
      {tab === 'documents' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Send Receipts, Invoices &amp; Quotations
            </h3>
            <p className="text-[11px] text-slate-500">
              Pick any document saved in Briivu and send it cleanly straight from your Gmail address.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Search receipt #, invoice #, or customer..."
                className={`${inputCls} pl-8`}
              />
            </div>
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'receipt', label: 'Receipts' },
                { id: 'invoice', label: 'Invoices' },
                { id: 'quotation', label: 'Quotations' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDocTypeFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  docTypeFilter === f.id
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
              No saved receipts, invoices, or quotations match your filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-80 overflow-y-auto">
              {filteredDocs.map((doc) => {
                const dt = doc.documentType || 'receipt';
                const badgeCls =
                  dt === 'invoice'
                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : dt === 'quotation'
                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
                return (
                  <div
                    key={doc.id}
                    className="p-3 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${badgeCls}`}>
                          {dt}
                        </span>
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          #{doc.receiptNumber}
                        </span>
                        <span className="text-xs text-slate-500 truncate">
                          {doc.customerName || 'Walk-in Customer'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {doc.currency || currency} {Number(doc.total || 0).toLocaleString()} · {doc.paymentStatus} ·{' '}
                        {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : ''}
                        {doc.customerEmail ? ` · ${doc.customerEmail}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDoc(doc);
                        setDocRecipient(doc.customerEmail || '');
                        setDocNote('');
                        setShowDocPreview(false);
                      }}
                      className={primaryBtnCls}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Send via Gmail</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Selected Document Send Panel */}
          {activeDoc && (() => {
            const built = buildDocumentEmailContent({
              business,
              receipt: activeDoc,
              customNote: docNote,
            });
            return (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-black text-slate-900 dark:text-white">
                    Sending {built.docLabel} #{activeDoc.receiptNumber}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDocPreview((v) => !v)}
                      className={secondaryBtnCls}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{showDocPreview ? 'Hide Preview' : 'Preview'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveDoc(null)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className={labelCls}>Recipient Email(s) *</label>
                    <input
                      type="text"
                      value={docRecipient}
                      onChange={(e) => setDocRecipient(e.target.value)}
                      placeholder="customer@example.com (comma-separate for multiple)"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Cover Note (Optional)</label>
                    <input
                      type="text"
                      value={docNote}
                      onChange={(e) => setDocNote(e.target.value)}
                      placeholder="Thank you for your business!"
                      className={inputCls}
                    />
                  </div>
                </div>

                {showDocPreview && (
                  <iframe
                    title="Document email preview"
                    sandbox=""
                    srcDoc={built.html}
                    className="w-full h-80 rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
                  />
                )}

                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setActiveDoc(null)} className={secondaryBtnCls}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSending || !isConnected}
                    onClick={handleRequestSendDocument}
                    className={primaryBtnCls}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send {built.docLabel}</span>
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 5: OUTBOUND SENT LOG */}
      {tab === 'history' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">Outbound Sent History</h3>
            <p className="text-[11px] text-slate-500">
              Local log of emails sent from Briivu only. Briivu never reads your Gmail inbox.
            </p>
          </div>
          {sentLog.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
              No emails sent from Briivu yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {sentLog.map((entry) => (
                <div key={entry.id} className="p-3 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                        {entry.type}
                      </span>
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {entry.subject}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      To: {entry.previewRecipients.join(', ')}
                      {entry.recipientCount > entry.previewRecipients.length
                        ? ` +${entry.recipientCount - entry.previewRecipients.length} more`
                        : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {entry.sentCount}/{entry.recipientCount} sent
                    </div>
                    {entry.failedCount > 0 && (
                      <div className="text-[10px] font-bold text-rose-600">{entry.failedCount} failed</div>
                    )}
                    <div className="text-[10px] text-slate-400">
                      {new Date(entry.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: EMAIL GROUPS */}
      {tab === 'groups' && (
        <GmailGroupsTab
          groupsMeta={groupsMeta}
          contacts={contacts}
          onGroupsChange={setGroupsMeta}
          onContactsChange={setContacts}
          onEmailGroup={(groupName) => {
            setRecipientMode('group');
            setTargetGroup(groupName);
            setTab('compose');
            onBanner('info', `Ready to email group "${groupName}".`);
          }}
          onBanner={onBanner}
        />
      )}

      {/* TAB: EMAIL TEMPLATES */}
      {tab === 'templates' && (
        <GmailTemplatesTab
          business={business}
          socialLinks={socialLinks}
          templates={templates}
          onTemplatesChange={setTemplates}
          onUseTemplate={(tpl) => {
            setBulkSubject(tpl.subject);
            setBulkBody(tpl.body);
            if (tpl.imageUrl) {
              setBulkImageMode('url');
              setBulkImageUrl(tpl.imageUrl);
            }
            setBulkCtaLabel(tpl.ctaLabel || '');
            setBulkCtaUrl(tpl.ctaUrl || '');
            setTab('compose');
            onBanner('info', `Loaded template "${tpl.name}" into Bulk Email.`);
          }}
          onScheduleTemplate={(tpl) => {
            setScheduleInitialTemplate(tpl);
            setTab('schedules');
          }}
          onBanner={onBanner}
        />
      )}

      {/* TAB: SCHEDULED & AUTOMATIC EMAILS */}
      {tab === 'schedules' && (
        <GmailSchedulesTab
          business={business}
          isConnected={isConnected}
          contacts={contacts}
          groups={groups}
          templates={templates}
          socialLinks={socialLinks}
          schedules={schedules}
          initialTemplate={scheduleInitialTemplate}
          onClearInitialTemplate={() => setScheduleInitialTemplate(null)}
          onSchedulesChange={setSchedules}
          onSentLogRefresh={() => setSentLog(GmailMarketingService.loadSentLog())}
          onRefreshStatus={onRefreshStatus}
          onBanner={onBanner}
        />
      )}
        </div>
      )}

      {/* Confirmation Modals */}
      <ConfirmActionModal
        open={Boolean(confirmSend)}
        title={confirmSend?.title || 'Send emails via Gmail?'}
        message={confirmSend?.message || ''}
        confirmLabel="Confirm & Send"
        onCancel={() => setConfirmSend(null)}
        onConfirm={() => {
          if (!confirmSend) return;
          const run = confirmSend.run;
          setConfirmSend(null);
          void run();
        }}
      />
      <ConfirmActionModal
        open={pendingDisconnect}
        title="Disconnect Gmail?"
        message="This will unlink Gmail so Briivu can no longer send emails on your behalf until you reconnect. Your saved email contacts remain on this device."
        confirmLabel="Disconnect"
        onCancel={() => setPendingDisconnect(false)}
        onConfirm={() => {
          setPendingDisconnect(false);
          void handleDisconnect();
        }}
      />
    </div>
  );
};
