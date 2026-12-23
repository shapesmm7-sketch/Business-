import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  MessageSquareText,
  ShieldCheck,
  Lock,
  CheckCircle2,
  Circle,
  Send,
  Users,
  FileText,
  CalendarClock,
  Settings2,
  Plus,
  Trash2,
  Play,
  Pause,
  Square,
  RotateCcw,
  ExternalLink,
  X,
  Search,
  Copy,
  Edit3,
  Loader2,
  Smartphone,
  AlertTriangle,
  Inbox,
  Check,
  Clock,
  Upload,
  Download,
  Bell,
  SkipForward,
  UserPlus,
  Globe,
  ChevronRight,
} from 'lucide-react';
import { BusinessProfile } from '../types';
import { StorageService } from '../services/storage';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  SmsService,
  SmsStatus,
  SmsSubscription,
  SmsDeviceContact,
  SmsRecipient,
  SmsRecipientGroup,
  SmsTemplate,
  SmsCampaign,
  SmsCampaignResult,
  BriivuSmsLocalStore,
  createDefaultSmsStore,
  calculateSmsSegments,
  deduplicateRecipients,
  makeSmsId,
  normalizeSmsPhone,
  parseRecipientsInput,
  parseRecipientsFileContent,
  renderSmsTemplate,
  smsPhoneKey,
  openDeviceSmsApp,
  copyTextToClipboard,
  downloadLocalFile,
  escapeCsvCell,
  requestWebNotificationPermission,
  notifyWebScheduledCampaignDue,
} from '../services/smsService';
import {
  DetectedCarrier,
  detectPhoneCarrier,
  inferDefaultCountryCode,
  getCarrierBadgeClasses,
  getCarrierActiveTabClasses,
  getCarrierDotClasses,
} from '../services/carrierLookup';
import { BriivuSmsInboxScreen } from './BriivuSmsInboxScreen';

interface BulkSmsScreenProps {
  business: BusinessProfile;
  onBack: () => void;
}

type BulkTab = 'campaigns' | 'recipients' | 'templates' | 'scheduled' | 'setup';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TEMPLATE_CATEGORIES: Array<{ id: NonNullable<SmsTemplate['category']>; label: string }> = [
  { id: 'promo', label: 'Promo' },
  { id: 'reminder', label: 'Reminder' },
  { id: 'notice', label: 'Notice' },
  { id: 'greeting', label: 'Greeting' },
  { id: 'other', label: 'Other' },
];

export const BulkSmsScreen: React.FC<BulkSmsScreenProps> = ({ business, onBack }) => {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<SmsStatus | null>(null);
  const [subscriptions, setSubscriptions] = useState<SmsSubscription[]>([]);
  const [store, setStore] = useState<BriivuSmsLocalStore>(createDefaultSmsStore);
  const [activeTab, setActiveTab] = useState<BulkTab>('setup');
  const [showEmbeddedInbox, setShowEmbeddedInbox] = useState(false);

  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const showBanner = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  // Campaign runner refs for pause/cancel
  const activeRunIdRef = useRef<string | null>(null);
  const pausedRunRef = useRef<boolean>(false);
  const cancelledRunRef = useRef<boolean>(false);
  const storeRef = useRef<BriivuSmsLocalStore>(store);
  const saveQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));
  storeRef.current = store;

  // Campaign composer state
  const [showComposer, setShowComposer] = useState(false);
  const [campName, setCampName] = useState('');
  const [campBody, setCampBody] = useState('');
  const [campTemplateId, setCampTemplateId] = useState<string>('');
  const [campGroupIds, setCampGroupIds] = useState<string[]>([]);
  const [campExtraNumbers, setCampExtraNumbers] = useState('');
  const [campScheduleMode, setCampScheduleMode] = useState<'now' | 'later'>('now');
  const [campScheduleAt, setCampScheduleAt] = useState('');
  const [campDelaySec, setCampDelaySec] = useState(2);
  const [campSubId, setCampSubId] = useState(-1);

  // Expanded campaign details
  const [expandedCampId, setExpandedCampId] = useState<string | null>(null);

  // Recipients / Group state
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [pasteInput, setPasteInput] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [showAddRecipientPanel, setShowAddRecipientPanel] = useState(false);

  // Device contacts picker modal
  const [showContactsModal, setShowContactsModal] = useState(false);
  const [deviceContacts, setDeviceContacts] = useState<SmsDeviceContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [contactCarrierFilter, setContactCarrierFilter] = useState<string>('all');
  const [visibleContactsLimit, setVisibleContactsLimit] = useState(200);
  const [selectedContactIds, setSelectedContactIds] = useState<Set<string>>(new Set());

  // Templates state
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplCategory, setTplCategory] = useState<NonNullable<SmsTemplate['category']>>('promo');
  const [showTemplateForm, setShowTemplateForm] = useState(false);

  // Wipe & delete confirmation modals
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  // Web interactive dispatch queue state (real sms: hand-off with zero cloud servers)
  const [webQueueCampId, setWebQueueCampId] = useState<string | null>(null);
  const [webQueueIdx, setWebQueueIdx] = useState<number>(0);

  // Hidden local file inputs (CSV/vCard import & JSON local backup restore)
  const recipientFileInputRef = useRef<HTMLInputElement | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  // Briivu local Customers import modal
  const [showCustomersModal, setShowCustomersModal] = useState(false);
  const [briivuCustomers, setBriivuCustomers] = useState<SmsDeviceContact[]>([]);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(new Set());
  const [customerSearch, setCustomerSearch] = useState('');

  const isAndroidNative = SmsService.isNativeAndroid();

  const selectGroup = useCallback((groupId: string | null) => {
    setSelectedGroupId(groupId);
    setShowAddRecipientPanel(false);
    setShowPasteBox(false);
    SmsService.setLastSelectedGroupId(groupId);
  }, []);

  const persistStore = useCallback(
    async (next: BriivuSmsLocalStore): Promise<boolean> => {
      storeRef.current = next;
      setStore(next);
      const pending = saveQueueRef.current
        .catch(() => true)
        .then(() => SmsService.saveStore(next));
      saveQueueRef.current = pending;
      const ok = await pending;
      if (!ok) {
        const reason = SmsService.getLastSaveError();
        showBanner(
          'error',
          reason
            ? `Could not save locally on this device: ${reason}`
            : 'Could not save locally on this device. Free up storage space and try again.'
        );
      }
      return ok;
    },
    [showBanner]
  );

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [st, loaded, subs] = await Promise.all([
        SmsService.getStatus(),
        SmsService.loadStore(),
        SmsService.getSubscriptions(),
      ]);
      setStatus(st);
      setStore(loaded);
      storeRef.current = loaded;
      setSubscriptions(subs);
      setCampDelaySec(loaded.settings.defaultDelaySeconds || 2);
      setCampSubId(loaded.settings.preferredSubscriptionId ?? -1);
      if (loaded.groups.length > 0) {
        const savedGroupId = SmsService.getLastSelectedGroupId();
        setSelectedGroupId((prev) => {
          if (prev && loaded.groups.some((g) => g.id === prev)) return prev;
          if (savedGroupId && loaded.groups.some((g) => g.id === savedGroupId)) return savedGroupId;
          return null;
        });
      } else {
        setSelectedGroupId(null);
      }
      setActiveTab((curr) => {
        if (!loaded.settings.enabled) return 'setup';
        return curr === 'setup' ? 'campaigns' : curr;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, []);

  // Run an on-device bulk SMS campaign
  const executeCampaign = useCallback(
    async (campaignId: string, onlyFailed = false) => {
      if (activeRunIdRef.current) {
        showBanner('info', 'Another SMS campaign is already sending on this device.');
        return;
      }
      const st = await SmsService.getStatus();
      setStatus(st);
      if (st.isAndroidNative && !st.permissions.sendSms) {
        showBanner('error', 'Grant SMS permission in Setup before sending campaigns.');
        setActiveTab('setup');
        return;
      }

      const currentStore = storeRef.current;
      const target = currentStore.campaigns.find((c) => c.id === campaignId);
      if (!target) return;

      // On Web app: launch the interactive real SMS dispatch queue using sms: hand-off
      if (!st.isAndroidNative) {
        const updatedRecipients: SmsCampaignResult[] = target.recipients.map((r) =>
          onlyFailed && r.status === 'failed'
            ? { ...r, status: 'pending', error: undefined }
            : { ...r }
        );
        const firstPending = updatedRecipients.findIndex((r) => r.status === 'pending');
        if (firstPending === -1) {
          showBanner('info', 'All recipients in this campaign have already been processed.');
          return;
        }
        await persistStore({
          ...currentStore,
          campaigns: currentStore.campaigns.map((c) =>
            c.id === campaignId
              ? {
                  ...c,
                  status: 'sending',
                  recipients: updatedRecipients,
                  updatedAt: new Date().toISOString(),
                }
              : c
          ),
        });
        setWebQueueCampId(campaignId);
        setWebQueueIdx(firstPending);
        setActiveTab('campaigns');
        showBanner('info', 'Web SMS Queue ready — tap "Open in SMS App" to send each message directly.');
        return;
      }

      activeRunIdRef.current = campaignId;
      pausedRunRef.current = false;
      cancelledRunRef.current = false;

      const updatedRecipients: SmsCampaignResult[] = target.recipients.map((r) =>
        onlyFailed && r.status === 'failed'
          ? { ...r, status: 'pending', error: undefined }
          : { ...r }
      );

      let working: BriivuSmsLocalStore = {
        ...currentStore,
        campaigns: currentStore.campaigns.map((c) =>
          c.id === campaignId
            ? {
                ...c,
                status: 'sending',
                recipients: updatedRecipients,
                updatedAt: new Date().toISOString(),
              }
            : c
        ),
      };
      await persistStore(working);

      for (let i = 0; i < updatedRecipients.length; i++) {
        if (cancelledRunRef.current) break;

        while (pausedRunRef.current && !cancelledRunRef.current) {
          await sleep(400);
        }
        if (cancelledRunRef.current) break;

        const r = updatedRecipients[i];
        if (r.status !== 'pending') continue;

        const rendered = renderSmsTemplate(target.messageBody, {
          name: r.name,
          phone: r.phone,
          business: business.name,
        });
        const res = await SmsService.sendSms(
          r.phone,
          rendered,
          target.subscriptionId ?? currentStore.settings.preferredSubscriptionId ?? -1
        );

        updatedRecipients[i] = {
          ...r,
          status: res.ok ? 'sent' : 'failed',
          error: res.ok ? undefined : res.error || 'Send failed',
          sentAt: res.ok ? new Date().toISOString() : undefined,
        };

        const latest = storeRef.current;
        working = {
          ...latest,
          campaigns: latest.campaigns.map((c) =>
            c.id === campaignId
              ? {
                  ...c,
                  recipients: [...updatedRecipients],
                  updatedAt: new Date().toISOString(),
                }
              : c
          ),
        };
        await persistStore(working);

        if (i < updatedRecipients.length - 1 && (target.delaySeconds || 0) > 0 && !cancelledRunRef.current) {
          await sleep(Math.min(15, Math.max(0, target.delaySeconds)) * 1000);
        }
      }

      const sentCount = updatedRecipients.filter((r) => r.status === 'sent').length;
      const failedCount = updatedRecipients.filter((r) => r.status === 'failed').length;
      const finalStatus: SmsCampaign['status'] = cancelledRunRef.current
        ? 'cancelled'
        : failedCount === 0 && sentCount > 0
        ? 'completed'
        : sentCount > 0 && failedCount > 0
        ? 'partial'
        : 'partial';

      const latest = storeRef.current;
      await persistStore({
        ...latest,
        campaigns: latest.campaigns.map((c) =>
          c.id === campaignId
            ? {
                ...c,
                status: finalStatus,
                recipients: [...updatedRecipients],
                updatedAt: new Date().toISOString(),
                completedAt: new Date().toISOString(),
              }
            : c
        ),
      });

      activeRunIdRef.current = null;
      pausedRunRef.current = false;
      cancelledRunRef.current = false;

      if (finalStatus === 'completed') {
        showBanner('success', `Campaign finished: ${sentCount} SMS sent locally.`);
      } else if (finalStatus === 'cancelled') {
        showBanner('info', `Campaign stopped (${sentCount} sent, ${failedCount} failed).`);
      } else {
        showBanner('info', `Campaign done: ${sentCount} sent, ${failedCount} failed.`);
      }
    },
    [business.name, persistStore, showBanner]
  );

  // On-device scheduler sweep (runs strictly on the user's device while Bulk SMS is open)
  useEffect(() => {
    const checkDue = () => {
      if (activeRunIdRef.current || webQueueCampId) return;
      const s = storeRef.current;
      if (!s.settings.enabled) return;
      const now = Date.now();
      const due = s.campaigns.find(
        (c) => c.status === 'scheduled' && c.scheduledFor && new Date(c.scheduledFor).getTime() <= now
      );
      if (due) {
        if (!SmsService.isNativeAndroid()) {
          notifyWebScheduledCampaignDue(due.name, due.recipients.length);
          showBanner('info', `Scheduled campaign "${due.name}" is due! Opening your Web SMS Queue.`);
        } else {
          showBanner('info', `Starting scheduled campaign "${due.name}" on your device.`);
        }
        void executeCampaign(due.id, false);
      }
    };
    const timer = window.setInterval(checkDue, 15000);
    checkDue();
    return () => window.clearInterval(timer);
  }, [executeCampaign, showBanner, webQueueCampId]);

  const handleToggleEnabled = async (enable: boolean) => {
    const next: BriivuSmsLocalStore = {
      ...store,
      settings: {
        ...store.settings,
        enabled: enable,
        activatedAt: enable ? store.settings.activatedAt || new Date().toISOString() : store.settings.activatedAt,
      },
    };
    await persistStore(next);
    if (enable) {
      showBanner('success', 'Local SMS functionality enabled on this device.');
    } else {
      showBanner('info', 'SMS functionality paused. Your local data remains saved on-device.');
    }
  };

  const handleGrantPermissions = async () => {
    const next = await SmsService.requestPermissions();
    setStatus(next);
    if (next.permissions.sendSms && next.permissions.readSms) {
      showBanner('success', 'Android SMS permissions granted.');
    } else {
      showBanner('error', 'Some SMS permissions were denied. Tap Open App Settings if needed.');
    }
  };

  const handleRequestDefaultRole = async () => {
    const res = await SmsService.requestDefaultSmsRole();
    setStatus(res);
    if (res.isDefaultSms) {
      showBanner('success', 'Briivu is now your default SMS handler.');
    } else if (res.error) {
      showBanner('error', res.error);
    } else {
      showBanner('info', 'Default SMS app was not changed.');
    }
  };

  const handleOpenInbox = async () => {
    if (SmsService.isNativeAndroid()) {
      const opened = await SmsService.openSmsInboxActivity();
      if (!opened) {
        setShowEmbeddedInbox(true);
      }
    } else {
      setShowEmbeddedInbox(true);
    }
  };

  const handleOpenStandaloneWebInbox = () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/?mode=briivu-sms`;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleEnableWebNotifications = async () => {
    const perm = await requestWebNotificationPermission();
    setStatus((prev) => (prev ? { ...prev, webNotificationsPermission: perm } : prev));
    if (perm === 'granted') {
      showBanner('success', 'Browser notifications enabled for due scheduled campaigns.');
    } else if (perm === 'denied') {
      showBanner('error', 'Notifications blocked by browser settings. You can allow them in site permissions.');
    } else if (perm === 'unsupported') {
      showBanner('info', 'This browser does not support desktop notifications.');
    }
  };

  // Interactive Web SMS Queue helpers
  const webQueueCampaign = useMemo(
    () => (webQueueCampId ? store.campaigns.find((c) => c.id === webQueueCampId) || null : null),
    [webQueueCampId, store.campaigns]
  );

  const webQueueCurrent = webQueueCampaign?.recipients[webQueueIdx] || null;
  const webQueueRenderedBody = useMemo(() => {
    if (!webQueueCampaign || !webQueueCurrent) return '';
    return renderSmsTemplate(webQueueCampaign.messageBody, {
      name: webQueueCurrent.name,
      phone: webQueueCurrent.phone,
      business: business.name,
    });
  }, [webQueueCampaign, webQueueCurrent, business.name]);

  const handleAdvanceWebQueue = async (outcome: 'sent' | 'failed') => {
    if (!webQueueCampaign || !webQueueCurrent) return;
    const nowIso = new Date().toISOString();
    const updatedRecipients = webQueueCampaign.recipients.map((r, idx) =>
      idx === webQueueIdx
        ? {
            ...r,
            status: outcome,
            sentAt: outcome === 'sent' ? nowIso : undefined,
            error: outcome === 'failed' ? 'Skipped on web' : undefined,
          }
        : r
    );

    if (outcome === 'sent') {
      // Also record locally in Briivu SMS web inbox history (strictly local, zero cloud)
      await SmsService.sendSms(webQueueCurrent.phone, webQueueRenderedBody, -1);
    }

    const nextPending = updatedRecipients.findIndex(
      (r, idx) => idx > webQueueIdx && r.status === 'pending'
    );
    const anyPending =
      nextPending !== -1 ? nextPending : updatedRecipients.findIndex((r) => r.status === 'pending');

    const sentCount = updatedRecipients.filter((r) => r.status === 'sent').length;
    const failedCount = updatedRecipients.filter((r) => r.status === 'failed').length;

    const latestStore = storeRef.current;
    const isDone = anyPending === -1;
    const nextStatus: SmsCampaign['status'] = isDone
      ? failedCount === 0 && sentCount > 0
        ? 'completed'
        : 'partial'
      : 'sending';

    await persistStore({
      ...latestStore,
      campaigns: latestStore.campaigns.map((c) =>
        c.id === webQueueCampaign.id
          ? {
              ...c,
              status: nextStatus,
              recipients: updatedRecipients,
              updatedAt: nowIso,
              completedAt: isDone ? nowIso : null,
            }
          : c
      ),
    });

    if (isDone) {
      setWebQueueCampId(null);
      setWebQueueIdx(0);
      showBanner('success', `Web campaign finished: ${sentCount} sent, ${failedCount} skipped.`);
    } else {
      setWebQueueIdx(anyPending);
    }
  };

  const handleCloseWebQueue = async () => {
    if (webQueueCampaign) {
      const hasSent = webQueueCampaign.recipients.some((r) => r.status === 'sent');
      const hasPending = webQueueCampaign.recipients.some((r) => r.status === 'pending');
      if (hasPending) {
        const nextStatus: SmsCampaign['status'] = hasSent ? 'partial' : 'paused';
        await persistStore({
          ...storeRef.current,
          campaigns: storeRef.current.campaigns.map((c) =>
            c.id === webQueueCampaign.id
              ? { ...c, status: nextStatus, updatedAt: new Date().toISOString() }
              : c
          ),
        });
      }
    }
    setWebQueueCampId(null);
    setWebQueueIdx(0);
  };

  const handleExportCampaignCsv = (camp: SmsCampaign) => {
    const header = ['Name', 'Phone', 'Status', 'Message', 'Sent At', 'Note'].join(',');
    const rows = camp.recipients.map((r) => {
      const msg = renderSmsTemplate(camp.messageBody, {
        name: r.name,
        phone: r.phone,
        business: business.name,
      });
      return [
        escapeCsvCell(r.name),
        escapeCsvCell(r.phone),
        escapeCsvCell(r.status),
        escapeCsvCell(msg),
        escapeCsvCell(r.sentAt || ''),
        escapeCsvCell(r.error || ''),
      ].join(',');
    });
    const safeSlug = camp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'campaign';
    downloadLocalFile(`briivu-sms-${safeSlug}.csv`, [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
    showBanner('success', `Exported "${camp.name}" to local CSV file.`);
  };

  const handleExportGroupCsv = (group: SmsRecipientGroup) => {
    const header = 'Name,Phone';
    const rows = group.recipients.map((r) => `${escapeCsvCell(r.name)},${escapeCsvCell(r.phone)}`);
    const safeSlug = group.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'recipients';
    downloadLocalFile(`briivu-sms-${safeSlug}.csv`, [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
    showBanner('success', `Exported ${group.recipients.length} recipient(s) to CSV.`);
  };

  const handleRecipientFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeGroup) return;
    try {
      const text = await file.text();
      const parsed = parseRecipientsFileContent(text, file.name);
      if (parsed.length === 0) {
        showBanner('error', 'No valid phone numbers found in that file.');
        return;
      }
      const mapped: SmsDeviceContact[] = parsed.map((r) => ({
        id: r.id || makeSmsId('fc'),
        name: r.name,
        phone: normalizeSmsPhone(r.phone),
      }));
      setDeviceContacts(mapped);
      setSelectedContactIds(new Set(mapped.map((c) => c.id)));
      setContactSearch('');
      setContactCarrierFilter('all');
      setVisibleContactsLimit(200);
      setLoadingContacts(false);
      setShowContactsModal(true);
    } catch {
      showBanner('error', 'Could not read that file. Use a .csv, .vcf, or .txt contact list.');
    }
  };

  const handlePickWebDeviceContacts = async () => {
    if (!activeGroup) {
      showBanner('error', 'Create or select a recipient group first.');
      return;
    }
    const picked = await SmsService.pickWebContacts();
    if (picked.length === 0) {
      showBanner('info', 'No contacts selected.');
      return;
    }
    setDeviceContacts(picked);
    setSelectedContactIds(new Set(picked.map((c) => c.id)));
    setContactSearch('');
    setContactCarrierFilter('all');
    setVisibleContactsLimit(200);
    setLoadingContacts(false);
    setShowContactsModal(true);
  };

  const handleOpenBriivuCustomersModal = () => {
    if (!activeGroup) {
      showBanner('error', 'Create or select a recipient group first.');
      return;
    }
    const customers = StorageService.getCustomers()
      .filter((c) => (c.contact || '').replace(/[^\d]/g, '').length >= 6)
      .map((c) => ({
        id: c.id,
        name: c.name || c.contact,
        phone: normalizeSmsPhone(c.contact),
      }));
    setBriivuCustomers(customers);
    setSelectedCustomerIds(new Set());
    setCustomerSearch('');
    setShowCustomersModal(true);
  };

  const handleImportSelectedCustomers = async () => {
    if (!activeGroup || selectedCustomerIds.size === 0) {
      setShowCustomersModal(false);
      return;
    }
    const nowIso = new Date().toISOString();
    const chosen: SmsRecipient[] = briivuCustomers
      .filter((c) => selectedCustomerIds.has(c.id))
      .map((c) => ({
        id: makeSmsId('rcp'),
        name: c.name,
        phone: normalizeSmsPhone(c.phone),
        source: 'contacts',
        addedAt: nowIso,
      }));
    const latest = storeRef.current;
    const latestGroup = latest.groups.find((g) => g.id === activeGroup.id);
    if (!latestGroup) {
      setShowCustomersModal(false);
      return;
    }
    const merged = deduplicateRecipients([...latestGroup.recipients, ...chosen]);
    const added = merged.length - latestGroup.recipients.length;
    const saved = await persistStore({
      ...latest,
      groups: latest.groups.map((g) =>
        g.id === latestGroup.id ? { ...g, recipients: merged, updatedAt: nowIso } : g
      ),
    });
    setShowCustomersModal(false);
    if (saved) {
      setShowAddRecipientPanel(false);
      setShowPasteBox(false);
      showBanner('success', `Added ${added} Briivu customer(s) locally into "${latestGroup.name}".`);
    }
  };

  const handleExportLocalBackup = () => {
    const json = SmsService.exportStoreBackupJson(store);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadLocalFile(`briivu-sms-backup-${stamp}.json`, json, 'application/json');
    showBanner('success', 'Local SMS backup downloaded to your device (nothing uploaded).');
  };

  const handleImportLocalBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const restored = SmsService.parseStoreBackupJson(text);
      if (!restored) {
        showBanner('error', 'Invalid Briivu SMS backup JSON file.');
        return;
      }
      await persistStore(restored);
      if (restored.groups.length > 0) setSelectedGroupId(restored.groups[0].id);
      showBanner('success', 'Local SMS backup restored on this device.');
    } catch {
      showBanner('error', 'Could not import backup file.');
    }
  };

  // Recipients helpers
  const activeGroup = useMemo(
    () => store.groups.find((g) => g.id === selectedGroupId) || null,
    [store.groups, selectedGroupId]
  );

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newGroupName.trim();
    if (!name) return;
    const nowIso = new Date().toISOString();
    const g: SmsRecipientGroup = {
      id: makeSmsId('grp'),
      name,
      description: newGroupDesc.trim() || undefined,
      recipients: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const latest = storeRef.current;
    const saved = await persistStore({ ...latest, groups: [g, ...latest.groups] });
    setNewGroupName('');
    setNewGroupDesc('');
    setShowNewGroupForm(false);
    if (saved) {
      showBanner('success', `Group "${g.name}" created locally.`);
    }
  };

  const handleStartEditGroup = (group: SmsRecipientGroup) => {
    setEditingGroupId(group.id);
    setEditGroupName(group.name);
    setEditGroupDesc(group.description || '');
  };

  const handleSaveEditGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroupId) return;
    const cleanName = editGroupName.trim();
    if (!cleanName) return;
    const latest = storeRef.current;
    const nowIso = new Date().toISOString();
    const saved = await persistStore({
      ...latest,
      groups: latest.groups.map((g) =>
        g.id === editingGroupId
          ? {
              ...g,
              name: cleanName,
              description: editGroupDesc.trim() || undefined,
              updatedAt: nowIso,
            }
          : g
      ),
    });
    setEditingGroupId(null);
    setEditGroupName('');
    setEditGroupDesc('');
    if (saved) {
      showBanner('success', `Group updated to "${cleanName}".`);
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    const latest = storeRef.current;
    const remaining = latest.groups.filter((g) => g.id !== groupId);
    await persistStore({ ...latest, groups: remaining });
    if (editingGroupId === groupId) {
      setEditingGroupId(null);
      setEditGroupName('');
      setEditGroupDesc('');
    }
    if (selectedGroupId === groupId) {
      selectGroup(null);
    }
    showBanner('info', 'Recipient group removed.');
  };

  const handleAddManualRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const phone = normalizeSmsPhone(manualPhone);
    if (!phone || phone.replace(/[^\d]/g, '').length < 6) {
      showBanner('error', 'Enter a valid phone number.');
      return;
    }
    const nextRec: SmsRecipient = {
      id: makeSmsId('rcp'),
      name: manualName.trim() || phone,
      phone,
      source: 'manual',
      addedAt: new Date().toISOString(),
    };
    const latest = storeRef.current;
    const latestGroup = latest.groups.find((g) => g.id === activeGroup.id);
    if (!latestGroup) return;
    const merged = deduplicateRecipients([...latestGroup.recipients, nextRec]);
    const nextGroups = latest.groups.map((g) =>
      g.id === latestGroup.id ? { ...g, recipients: merged, updatedAt: new Date().toISOString() } : g
    );
    const saved = await persistStore({ ...latest, groups: nextGroups });
    setManualName('');
    setManualPhone('');
    if (saved) {
      setShowAddRecipientPanel(false);
      setShowPasteBox(false);
      showBanner('success', 'Recipient saved locally.');
    }
  };

  const handleImportPasted = async () => {
    if (!activeGroup) return;
    const parsed = parseRecipientsInput(pasteInput);
    if (parsed.length === 0) {
      showBanner('error', 'No valid phone numbers found. Use one per line (or Name, Phone).');
      return;
    }
    const latest = storeRef.current;
    const latestGroup = latest.groups.find((g) => g.id === activeGroup.id);
    if (!latestGroup) return;
    const merged = deduplicateRecipients([...latestGroup.recipients, ...parsed]);
    const added = merged.length - latestGroup.recipients.length;
    const nextGroups = latest.groups.map((g) =>
      g.id === latestGroup.id ? { ...g, recipients: merged, updatedAt: new Date().toISOString() } : g
    );
    const saved = await persistStore({ ...latest, groups: nextGroups });
    setPasteInput('');
    setShowPasteBox(false);
    if (saved) {
      setShowAddRecipientPanel(false);
      showBanner('success', `Added ${added} new recipient(s) (${parsed.length - added} duplicates skipped).`);
    }
  };

  const handleOpenContactsPicker = async () => {
    if (!activeGroup) {
      showBanner('error', 'Create or select a recipient group first.');
      return;
    }
    setShowContactsModal(true);
    setSelectedContactIds(new Set());
    setContactSearch('');
    setContactCarrierFilter('all');
    setVisibleContactsLimit(200);
    setLoadingContacts(true);
    try {
      const list = await SmsService.getDeviceContacts('');
      setDeviceContacts(list);
    } finally {
      setLoadingContacts(false);
    }
  };

  const handleImportSelectedContacts = async () => {
    if (!activeGroup || contactsToImport.length === 0) {
      if (!activeGroup) setShowContactsModal(false);
      return;
    }
    const nowIso = new Date().toISOString();
    const chosen: SmsRecipient[] = contactsToImport.map(({ contact: c }) => ({
      id: makeSmsId('rcp'),
      name: c.name,
      phone: normalizeSmsPhone(c.phone),
      source: 'contacts',
      addedAt: nowIso,
    }));
    const latest = storeRef.current;
    const latestGroup = latest.groups.find((g) => g.id === activeGroup.id);
    if (!latestGroup) {
      setShowContactsModal(false);
      return;
    }
    const merged = deduplicateRecipients([...latestGroup.recipients, ...chosen]);
    const added = merged.length - latestGroup.recipients.length;
    const nextGroups = latest.groups.map((g) =>
      g.id === latestGroup.id ? { ...g, recipients: merged, updatedAt: new Date().toISOString() } : g
    );
    const saved = await persistStore({ ...latest, groups: nextGroups });
    setShowContactsModal(false);
    if (saved) {
      setShowAddRecipientPanel(false);
      setShowPasteBox(false);
      const scopeSuffix = isCarrierScoped ? `${activeCarrierLabel} ` : '';
      showBanner('success', `Imported ${added} ${scopeSuffix}contact(s) locally into "${latestGroup.name}".`);
    }
  };

  const handleRemoveRecipient = async (groupId: string, recId: string) => {
    const latest = storeRef.current;
    const nextGroups = latest.groups.map((g) =>
      g.id === groupId
        ? { ...g, recipients: g.recipients.filter((r) => r.id !== recId), updatedAt: new Date().toISOString() }
        : g
    );
    await persistStore({ ...latest, groups: nextGroups });
    showBanner('info', 'Recipient removed.');
  };

  // Templates helpers
  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = tplName.trim();
    const body = tplBody.trim();
    if (!name || !body) {
      showBanner('error', 'Template name and message body are required.');
      return;
    }
    const nowIso = new Date().toISOString();
    let nextTemplates: SmsTemplate[];
    if (editingTemplateId) {
      nextTemplates = store.templates.map((t) =>
        t.id === editingTemplateId ? { ...t, name, body, category: tplCategory, updatedAt: nowIso } : t
      );
      showBanner('success', 'Template updated locally.');
    } else {
      nextTemplates = [
        { id: makeSmsId('tpl'), name, body, category: tplCategory, createdAt: nowIso, updatedAt: nowIso },
        ...store.templates,
      ];
      showBanner('success', 'Template saved locally.');
    }
    await persistStore({ ...store, templates: nextTemplates });
    setEditingTemplateId(null);
    setTplName('');
    setTplBody('');
    setTplCategory('promo');
    setShowTemplateForm(false);
  };

  const handleDeleteTemplate = async (tplId: string) => {
    const latest = storeRef.current;
    await persistStore({ ...latest, templates: latest.templates.filter((t) => t.id !== tplId) });
    showBanner('info', 'Template deleted.');
  };

  // Campaign composer submit
  const resolvedCampaignRecipients = useMemo(() => {
    const combined: SmsRecipient[] = [];
    for (const gid of campGroupIds) {
      const grp = store.groups.find((g) => g.id === gid);
      if (grp) combined.push(...grp.recipients);
    }
    if (campExtraNumbers.trim()) {
      combined.push(...parseRecipientsInput(campExtraNumbers));
    }
    return deduplicateRecipients(combined);
  }, [campGroupIds, campExtraNumbers, store.groups]);

  const campStats = useMemo(() => calculateSmsSegments(campBody), [campBody]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = campName.trim() || `Campaign ${new Date().toLocaleDateString()}`;
    const body = campBody.trim();
    if (!body) {
      showBanner('error', 'Write a campaign message first.');
      return;
    }
    if (resolvedCampaignRecipients.length === 0) {
      showBanner('error', 'Select at least one recipient group or paste phone numbers.');
      return;
    }
    if (campScheduleMode === 'later') {
      if (!campScheduleAt || new Date(campScheduleAt).getTime() <= Date.now()) {
        showBanner('error', 'Choose a future date and time to schedule this campaign.');
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const results: SmsCampaignResult[] = resolvedCampaignRecipients.map((r) => ({
      recipientId: r.id,
      name: r.name,
      phone: r.phone,
      status: 'pending',
    }));
    const newCamp: SmsCampaign = {
      id: makeSmsId('cmp'),
      name,
      messageBody: body,
      templateId: campTemplateId || undefined,
      groupIds: [...campGroupIds],
      recipients: results,
      status: campScheduleMode === 'later' ? 'scheduled' : 'draft',
      scheduledFor: campScheduleMode === 'later' ? new Date(campScheduleAt).toISOString() : null,
      delaySeconds: campDelaySec,
      subscriptionId: campSubId,
      createdAt: nowIso,
      updatedAt: nowIso,
      completedAt: null,
    };

    const nextStore = { ...store, campaigns: [newCamp, ...store.campaigns] };
    await persistStore(nextStore);
    setShowComposer(false);
    setCampName('');
    setCampBody('');
    setCampTemplateId('');
    setCampGroupIds([]);
    setCampExtraNumbers('');
    setCampScheduleAt('');

    if (campScheduleMode === 'later') {
      setActiveTab('scheduled');
      showBanner('success', `Scheduled "${newCamp.name}" locally on your device.`);
    } else {
      setActiveTab('campaigns');
      void executeCampaign(newCamp.id, false);
    }
  };

  const handleDeleteCampaign = async (campId: string) => {
    if (activeRunIdRef.current === campId) {
      cancelledRunRef.current = true;
    }
    const latest = storeRef.current;
    await persistStore({ ...latest, campaigns: latest.campaigns.filter((c) => c.id !== campId) });
    showBanner('info', 'Campaign removed from local history.');
  };

  const handleWipeAllData = async () => {
    setConfirmWipeOpen(false);
    cancelledRunRef.current = true;
    await SmsService.clearAllLocalData();
    const fresh = createDefaultSmsStore();
    setStore(fresh);
    storeRef.current = fresh;
    setSelectedGroupId(null);
    setActiveTab('setup');
    showBanner('info', 'All local SMS data cleared from this device.');
  };

  const inferredCountryCode = useMemo(
    () =>
      inferDefaultCountryCode(
        deviceContacts.map((c) => c.phone),
        business?.phone || ''
      ),
    [deviceContacts, business?.phone]
  );

  const enrichedDeviceContacts = useMemo(
    () =>
      deviceContacts.map((contact) => ({
        contact,
        carrier: detectPhoneCarrier(contact.phone, inferredCountryCode),
      })),
    [deviceContacts, inferredCountryCode]
  );

  const searchedDeviceContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return enrichedDeviceContacts;
    const qDigits = q.replace(/[^\d]/g, '');
    return enrichedDeviceContacts.filter(({ contact, carrier }) => {
      if (contact.name.toLowerCase().includes(q) || contact.phone.toLowerCase().includes(q)) return true;
      if (carrier.label.toLowerCase().includes(q) || carrier.countryName.toLowerCase().includes(q)) return true;
      if (qDigits.length >= 2 && contact.phone.replace(/[^\d]/g, '').includes(qDigits)) return true;
      return false;
    });
  }, [enrichedDeviceContacts, contactSearch]);

  const carrierFilterTabs = useMemo(() => {
    const buckets = new Map<string, { carrier: DetectedCarrier; count: number }>();
    for (const item of searchedDeviceContacts) {
      const existing = buckets.get(item.carrier.key);
      if (existing) {
        existing.count += 1;
      } else {
        buckets.set(item.carrier.key, { carrier: item.carrier, count: 1 });
      }
    }
    const sorted = Array.from(buckets.values()).sort((a, b) => {
      if (a.carrier.key === 'other') return 1;
      if (b.carrier.key === 'other') return -1;
      if (b.count !== a.count) return b.count - a.count;
      return a.carrier.label.localeCompare(b.carrier.label);
    });
    return [
      {
        key: 'all',
        label: 'All',
        count: searchedDeviceContacts.length,
        style: 'intl' as const,
      },
      ...sorted.map((b) => ({
        key: b.carrier.key,
        label: b.carrier.label,
        count: b.count,
        style: b.carrier.style,
      })),
    ];
  }, [searchedDeviceContacts]);

  const activeCarrierLabel = useMemo(() => {
    if (contactCarrierFilter === 'all') return '';
    return carrierFilterTabs.find((t) => t.key === contactCarrierFilter)?.label || '';
  }, [carrierFilterTabs, contactCarrierFilter]);

  const filteredDeviceContacts = useMemo(() => {
    if (contactCarrierFilter === 'all') return searchedDeviceContacts;
    return searchedDeviceContacts.filter(({ carrier }) => carrier.key === contactCarrierFilter);
  }, [searchedDeviceContacts, contactCarrierFilter]);

  const visibleDeviceContacts = useMemo(
    () => filteredDeviceContacts.slice(0, visibleContactsLimit),
    [filteredDeviceContacts, visibleContactsLimit]
  );

  const allFilteredContactsSelected = useMemo(() => {
    if (filteredDeviceContacts.length === 0) return false;
    return filteredDeviceContacts.every(({ contact }) => selectedContactIds.has(contact.id));
  }, [filteredDeviceContacts, selectedContactIds]);

  const isCarrierScoped = contactCarrierFilter !== 'all' && Boolean(activeCarrierLabel);

  const contactsToImport = useMemo(() => {
    if (contactCarrierFilter === 'all') {
      return enrichedDeviceContacts.filter(({ contact }) => selectedContactIds.has(contact.id));
    }
    return enrichedDeviceContacts.filter(
      ({ contact, carrier }) =>
        carrier.key === contactCarrierFilter && selectedContactIds.has(contact.id)
    );
  }, [enrichedDeviceContacts, contactCarrierFilter, selectedContactIds]);

  const scheduledCampaigns = useMemo(
    () => store.campaigns.filter((c) => c.status === 'scheduled'),
    [store.campaigns]
  );

  const perms = status?.permissions || {
    sendSms: false,
    readSms: false,
    receiveSms: false,
    readContacts: false,
  };
  const allCorePermsGranted = perms.sendSms && perms.readSms && perms.receiveSms;
  const totalRecipientsCount = useMemo(() => {
    const keys = new Set<string>();
    store.groups.forEach((g) => g.recipients.forEach((r) => keys.add(smsPhoneKey(r.phone))));
    return keys.size;
  }, [store.groups]);

  if (showEmbeddedInbox) {
    return (
      <BriivuSmsInboxScreen
        onBackToBulkSms={() => setShowEmbeddedInbox(false)}
      />
    );
  }

  return (
    <div className="space-y-4 pb-24">
      {/* Page Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Home"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-teal-600/20">
              <MessageSquareText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                Bulk SMS
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                <Lock className="w-3 h-3 text-teal-600 shrink-0" />
                100% local on-device · Never uploaded to cloud
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleOpenInbox()}
            className="px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center gap-1.5 shrink-0 hover:bg-teal-100 dark:hover:bg-teal-900/60 cursor-pointer"
          >
            <Inbox className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Briivu SMS</span>
            <span className="sm:hidden">Inbox</span>
          </button>
        </div>

        {/* Navigation Tabs (shown once enabled) */}
        {store.settings.enabled && (
          <div className="mt-4 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {[
              { id: 'campaigns' as BulkTab, label: 'Campaigns', icon: Send },
              { id: 'recipients' as BulkTab, label: 'Recipients', icon: Users },
              { id: 'templates' as BulkTab, label: 'Templates', icon: FileText },
              { id: 'scheduled' as BulkTab, label: `Scheduled${scheduledCampaigns.length ? ` (${scheduledCampaigns.length})` : ''}`, icon: CalendarClock },
              { id: 'setup' as BulkTab, label: 'Setup', icon: Settings2 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'recipients') {
                      setEditingGroupId(null);
                      setShowPasteBox(false);
                      selectGroup(null);
                    }
                    setActiveTab(tab.id);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                    active
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/25'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border ${
            banner.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
              : banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
              : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900 text-sky-700 dark:text-sky-300'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-16 flex flex-col items-center gap-2 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
          <span className="text-xs font-semibold">Loading local SMS workspace...</span>
        </div>
      ) : (
        <>
          {/* ================================================================= */}
          {/* SETUP & ACTIVATION VIEW                                           */}
          {/* ================================================================= */}
          {(!store.settings.enabled || activeTab === 'setup') && (
            <div className="space-y-4">
              {/* Privacy Guarantee Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 dark:from-teal-950/40 dark:to-emerald-950/30 border border-teal-200/80 dark:border-teal-800/70 space-y-2">
                <div className="flex items-center gap-2 text-teal-800 dark:text-teal-200">
                  <ShieldCheck className="w-5 h-5 text-teal-600 shrink-0" />
                  <h2 className="text-sm font-extrabold">Strict On-Device Privacy</h2>
                </div>
                <p className="text-xs text-teal-900/85 dark:text-teal-100/85 leading-relaxed">
                  All contacts, recipient lists, message templates, bulk campaigns, and SMS conversations stay <strong>stored locally on this {isAndroidNative ? 'Android device' : 'browser'}</strong>. Briivu never uploads, syncs, or backs up your SMS data to cloud servers or third parties.
                </p>
              </div>

              {!isAndroidNative && (
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60 text-xs text-sky-900 dark:text-sky-200 flex items-start gap-2.5">
                  <Globe className="w-4 h-4 shrink-0 mt-0.5 text-sky-600" />
                  <span>
                    <strong>Web App Mode Active:</strong> Create groups, import CSV/vCard or Briivu Customers, save templates, schedule campaigns, and send real SMS directly via your device&apos;s SMS app (<code>sms:</code> hand-off queue) — zero cloud servers. On the <strong>Briivu Android APK</strong>, campaigns also send automatically through your SIM card with a separate <strong>Briivu SMS</strong> app drawer icon.
                  </span>
                </div>
              )}

              {/* Step 1: Enable SMS Functionality */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {store.settings.enabled ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-bold">1. Enable Local SMS Functionality</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Unlocks Bulk SMS campaigns, recipient lists, templates, scheduling, and the SMS inbox on this {isAndroidNative ? 'phone' : 'browser'}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleEnabled(!store.settings.enabled)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                    store.settings.enabled
                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
                  }`}
                >
                  {store.settings.enabled ? 'Enabled' : 'Enable'}
                </button>
              </div>

              {isAndroidNative ? (
                <>
                  {/* Step 2 (Android): Grant Android Permissions */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {allCorePermsGranted ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-0.5">
                          <h3 className="text-sm font-bold">2. Grant Required Android Permissions</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Only the permissions needed to send, read, receive SMS and pick local contacts are requested.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleGrantPermissions()}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                          allCorePermsGranted && perms.readContacts
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
                        }`}
                      >
                        {allCorePermsGranted && perms.readContacts ? 'Granted' : 'Grant'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pl-8">
                      {[
                        { label: 'Send SMS', ok: perms.sendSms },
                        { label: 'Read SMS', ok: perms.readSms },
                        { label: 'Receive SMS', ok: perms.receiveSms },
                        { label: 'Read Contacts', ok: perms.readContacts },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 ${
                            item.ok
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500'
                          }`}
                        >
                          {item.ok ? <Check className="w-3 h-3 shrink-0" /> : <Circle className="w-2.5 h-2.5 shrink-0" />}
                          <span className="truncate">{item.label}</span>
                        </div>
                      ))}
                    </div>

                    {!allCorePermsGranted && (
                      <div className="pl-8">
                        <button
                          type="button"
                          onClick={() => void SmsService.openAppSettings()}
                          className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Denied previously? Open Android App Settings
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Step 3 (Android): Make Briivu Default SMS Handler */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {status?.isDefaultSms ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-0.5">
                        <h3 className="text-sm font-bold">3. Make Briivu Default SMS App</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Android requires your explicit permission before Briivu can receive incoming texts, save sent messages, and manage ordinary inbox conversations.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRequestDefaultRole()}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                        status?.isDefaultSms
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
                      }`}
                    >
                      {status?.isDefaultSms ? 'Default' : 'Set Default'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Step 2 (Web): Optional Browser Notifications for Scheduled Campaigns */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {status?.webNotificationsPermission === 'granted' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Bell className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-0.5">
                        <h3 className="text-sm font-bold">2. Browser Alerts (Optional)</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Get a local notification when a scheduled campaign is due while Briivu Web is open.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleEnableWebNotifications()}
                      disabled={status?.webNotificationsPermission === 'unsupported'}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50 ${
                        status?.webNotificationsPermission === 'granted'
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {status?.webNotificationsPermission === 'granted'
                        ? 'Allowed'
                        : status?.webNotificationsPermission === 'unsupported'
                        ? 'N/A'
                        : 'Allow Alerts'}
                    </button>
                  </div>

                  {/* Step 3 (Web): Device SMS App Hand-off Ready */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
                    <Smartphone className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold">3. Direct Device SMS Hand-off Ready</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Browsers cannot access cellular SIM radios silently, so running a Bulk SMS campaign on the web opens an interactive <strong>Web Send Queue</strong> that hands each personalized message directly to your device&apos;s SMS app (Android Messages, iOS Messages, Windows Phone Link, or macOS Messages) — keeping all contacts and messages 100% private.
                      </p>
                    </div>
                  </div>
                </>
              )}

              {/* Two Experiences Quick Launch Cards */}
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!store.settings.enabled}
                  onClick={() => setActiveTab('campaigns')}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-400 disabled:opacity-50 text-left space-y-1.5 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <Send className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[10.5px] font-bold text-teal-600 dark:text-teal-400">
                      {totalRecipientsCount} contacts
                    </span>
                  </div>
                  <h4 className="text-sm font-extrabold">Bulk SMS Campaigns</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Manage recipient groups, reusable templates, scheduled blasts, and local send history.
                  </p>
                </button>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 flex flex-col justify-between">
                  <button
                    type="button"
                    onClick={() => void handleOpenInbox()}
                    className="text-left space-y-1.5 cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                        <Inbox className="w-4.5 h-4.5" />
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-teal-600" />
                    </div>
                    <h4 className="text-sm font-extrabold">Briivu SMS Inbox</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isAndroidNative
                        ? 'Standalone launcher icon in your Android app drawer for ordinary SMS conversations without opening Briivu.'
                        : 'Lightweight SMS inbox in this browser or a dedicated standalone tab without opening the main dashboard.'}
                    </p>
                  </button>
                  {!isAndroidNative && (
                    <button
                      type="button"
                      onClick={handleOpenStandaloneWebInbox}
                      className="self-start text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open Standalone Tab
                    </button>
                  )}
                </div>
              </div>

              {/* Sending Preferences, Local Backup & Data Wipe */}
              {store.settings.enabled && (
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Local Preferences &amp; Device Backup
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {isAndroidNative && (
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Delay between bulk SMS messages
                        </label>
                        <select
                          value={store.settings.defaultDelaySeconds}
                          onChange={(e) => {
                            const sec = Number(e.target.value);
                            setCampDelaySec(sec);
                            void persistStore({
                              ...store,
                              settings: { ...store.settings, defaultDelaySeconds: sec },
                            });
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        >
                          <option value={1}>1 second (Fast)</option>
                          <option value={2}>2 seconds (Recommended)</option>
                          <option value={3}>3 seconds (Safe)</option>
                          <option value={5}>5 seconds (Gentle)</option>
                          <option value={10}>10 seconds (Carrier-friendly)</option>
                        </select>
                      </div>
                    )}
                    {subscriptions.length > 1 && (
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Preferred SIM Card
                        </label>
                        <select
                          value={store.settings.preferredSubscriptionId}
                          onChange={(e) => {
                            const id = Number(e.target.value);
                            setCampSubId(id);
                            void persistStore({
                              ...store,
                              settings: { ...store.settings, preferredSubscriptionId: id },
                            });
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        >
                          <option value={-1}>System Default SIM</option>
                          {subscriptions.map((s) => (
                            <option key={s.subscriptionId} value={s.subscriptionId}>
                              {s.displayName || `SIM ${s.slotIndex + 1}`} {s.carrierName ? `(${s.carrierName})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Local JSON export/import so users can transfer lists between Web and Android offline */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500">
                      Move groups, templates &amp; history between Web and Android offline:
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleExportLocalBackup}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-teal-600" />
                        Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => backupFileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-teal-600" />
                        Import JSON
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      Clear all stored groups, templates, and campaign history from this {isAndroidNative ? 'phone' : 'browser'}.
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmWipeOpen(true)}
                      className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 cursor-pointer"
                    >
                      Clear Local Data
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* CAMPAIGNS TAB                                                     */}
          {/* ================================================================= */}
          {store.settings.enabled && activeTab === 'campaigns' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold">Bulk SMS Campaigns</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAndroidNative
                      ? 'Processed directly on your phone using your SIM card'
                      : 'Dispatched directly via your device SMS app queue (zero cloud)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowComposer((v) => !v)}
                  className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  {showComposer ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{showComposer ? 'Close' : 'New Campaign'}</span>
                </button>
              </div>

              {/* Interactive Web Send Queue */}
              {webQueueCampaign && webQueueCurrent && (
                <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white space-y-3 shadow-lg shadow-teal-600/20">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-100">
                        Web Send Queue · {webQueueCampaign.name}
                      </span>
                      <h3 className="text-base font-extrabold">
                        Recipient {webQueueIdx + 1} of {webQueueCampaign.recipients.length}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCloseWebQueue()}
                      className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                    >
                      Pause Queue
                    </button>
                  </div>

                  <div className="p-3 rounded-xl bg-white/12 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold truncate">{webQueueCurrent.name}</span>
                      <span className="text-xs font-mono text-teal-100 shrink-0">{webQueueCurrent.phone}</span>
                    </div>
                    <p className="text-xs text-white/95 whitespace-pre-wrap break-words leading-relaxed">
                      {webQueueRenderedBody}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        openDeviceSmsApp(webQueueCurrent.phone, webQueueRenderedBody);
                        showBanner('info', `Opening SMS app for ${webQueueCurrent.name}. Tap "Mark Sent" once dispatched.`);
                      }}
                      className="col-span-2 sm:col-span-1 py-2.5 px-3 rounded-xl bg-white text-teal-700 hover:bg-teal-50 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open SMS App
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextToClipboard(webQueueRenderedBody);
                        showBanner(ok ? 'success' : 'error', ok ? 'Personalized message copied.' : 'Could not copy.');
                      }}
                      className="py-2.5 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Text
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAdvanceWebQueue('sent')}
                      className="py-2.5 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-emerald-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark Sent
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAdvanceWebQueue('failed')}
                      className="py-2.5 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Skip
                    </button>
                  </div>
                </div>
              )}

              {showComposer && (
                <form
                  onSubmit={handleCreateCampaign}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800/80 space-y-3.5 shadow-sm"
                >
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Campaign Name
                    </label>
                    <input
                      type="text"
                      value={campName}
                      onChange={(e) => setCampName(e.target.value)}
                      placeholder="e.g. Weekend Discount Offer"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500/40"
                    />
                  </div>

                  {/* Recipient Groups */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      Recipient Groups
                    </label>
                    {store.groups.length === 0 ? (
                      <p className="text-[11px] text-slate-400">
                        No groups yet. Paste numbers below or create a group in the Recipients tab.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {store.groups.map((g) => {
                          const selected = campGroupIds.includes(g.id);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() =>
                                setCampGroupIds((prev) =>
                                  selected ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                                )
                              }
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-teal-600 border-teal-600 text-white'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {g.name} ({g.recipients.length})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Extra Numbers (optional — one per line or Name, Phone)
                    </label>
                    <textarea
                      rows={2}
                      value={campExtraNumbers}
                      onChange={(e) => setCampExtraNumbers(e.target.value)}
                      placeholder="+256700000000&#10;Jane, +256770000000"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-hidden resize-none"
                    />
                    <p className="text-[11px] text-teal-700 dark:text-teal-300 font-semibold">
                      Total unique recipients: {resolvedCampaignRecipients.length}
                    </p>
                  </div>

                  {/* Message Body + Template + Merge Tags */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Message
                      </label>
                      <div className="flex items-center gap-1">
                        {['{name}', '{business}', '{phone}'].map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setCampBody((p) => `${p}${p && !p.endsWith(' ') ? ' ' : ''}${tag}`)}
                            className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px] font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    </div>
                    <select
                      value={campTemplateId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setCampTemplateId(id);
                        if (!id) {
                          setCampBody('');
                          return;
                        }
                        const tpl = store.templates.find((t) => t.id === id);
                        if (tpl) setCampBody(tpl.body);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-teal-500/40"
                    >
                      <option value="">Choose a template (optional)...</option>
                      {store.templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={4}
                      value={campBody}
                      onChange={(e) => setCampBody(e.target.value)}
                      placeholder="Write a message (e.g. Hi {name}, enjoy 15% off today at {business}!) or pick a template above"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500/40 resize-none"
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {campStats.chars} chars · {campStats.segments} SMS/recipient ({campStats.encoding})
                      </span>
                      <span>
                        Est. total: {campStats.segments * resolvedCampaignRecipients.length} SMS
                      </span>
                    </div>
                    {campBody.trim() && (
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-[11.5px] text-slate-700 dark:text-slate-300">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                          Preview
                        </span>
                        {renderSmsTemplate(campBody, {
                          name: resolvedCampaignRecipients[0]?.name || 'Alice',
                          phone: resolvedCampaignRecipients[0]?.phone || '+256700000000',
                          business: business.name,
                        })}
                      </div>
                    )}
                  </div>

                  {/* Send Timing & Delay */}
                  <div className="grid sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Delivery Timing
                      </label>
                      <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 gap-1">
                        <button
                          type="button"
                          onClick={() => setCampScheduleMode('now')}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            campScheduleMode === 'now'
                              ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs ring-1 ring-teal-500/25'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                          }`}
                        >
                          Now
                        </button>
                        <button
                          type="button"
                          onClick={() => setCampScheduleMode('later')}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            campScheduleMode === 'later'
                              ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs ring-1 ring-teal-500/25'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                          }`}
                        >
                          Schedule
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Delay Between Messages
                      </label>
                      <select
                        value={campDelaySec}
                        onChange={(e) => setCampDelaySec(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        <option value={1}>1s between SMS</option>
                        <option value={2}>2s between SMS</option>
                        <option value={3}>3s between SMS</option>
                        <option value={5}>5s between SMS</option>
                        <option value={10}>10s between SMS</option>
                      </select>
                    </div>
                  </div>

                  {campScheduleMode === 'later' && (
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Schedule Date &amp; Time (local device time)
                      </label>
                      <input
                        type="datetime-local"
                        value={campScheduleAt}
                        onChange={(e) => setCampScheduleAt(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-hidden"
                      />
                    </div>
                  )}

                  {subscriptions.length > 1 && (
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        SIM Card
                      </label>
                      <select
                        value={campSubId}
                        onChange={(e) => setCampSubId(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        <option value={-1}>Default SIM</option>
                        {subscriptions.map((s) => (
                          <option key={s.subscriptionId} value={s.subscriptionId}>
                            {s.displayName || `SIM ${s.slotIndex + 1}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-teal-600/20 cursor-pointer"
                  >
                    {campScheduleMode === 'later' ? <CalendarClock className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                    <span>
                      {campScheduleMode === 'later'
                        ? `Schedule Campaign (${resolvedCampaignRecipients.length})`
                        : `Send Campaign Now (${resolvedCampaignRecipients.length})`}
                    </span>
                  </button>
                </form>
              )}

              {/* Campaign History List */}
              {store.campaigns.length === 0 ? (
                <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <Send className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold">No campaigns yet</p>
                  <p className="text-xs text-slate-500">
                    Tap New Campaign to send or schedule a bulk SMS directly from your phone.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {store.campaigns.map((camp) => {
                    const sent = camp.recipients.filter((r) => r.status === 'sent').length;
                    const failed = camp.recipients.filter((r) => r.status === 'failed').length;
                    const total = camp.recipients.length;
                    const pct = total > 0 ? Math.round(((sent + failed) / total) * 100) : 0;
                    const isRunning = activeRunIdRef.current === camp.id;
                    const expanded = expandedCampId === camp.id;

                    return (
                      <div
                        key={camp.id}
                        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-extrabold truncate">{camp.name}</h3>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  camp.status === 'completed'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                    : camp.status === 'sending'
                                    ? 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300'
                                    : camp.status === 'scheduled'
                                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                                    : camp.status === 'partial'
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {camp.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                              {camp.messageBody}
                            </p>
                            <p className="text-[10.5px] text-slate-400 mt-1">
                              {camp.status === 'scheduled' && camp.scheduledFor
                                ? `Scheduled for ${new Date(camp.scheduledFor).toLocaleString()}`
                                : new Date(camp.createdAt).toLocaleString()}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                title: 'Delete campaign?',
                                message: `This permanently removes "${camp.name}" from your local campaign history. This cannot be undone.`,
                                confirmLabel: 'Delete Campaign',
                                onConfirm: () => handleDeleteCampaign(camp.id),
                              })
                            }
                            aria-label={`Delete ${camp.name}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Progress Bar */}
                        <div className="space-y-1">
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                failed > 0 && sent === 0 ? 'bg-rose-500' : 'bg-teal-600'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              {sent} sent · {failed} failed · {total - sent - failed} pending
                            </span>
                            <span className="font-bold">{pct}%</span>
                          </div>
                        </div>

                        {/* Controls */}
                        <div className="flex flex-wrap gap-2">
                          {isRunning && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  pausedRunRef.current = !pausedRunRef.current;
                                  setStore({ ...storeRef.current });
                                }}
                                className="px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                {pausedRunRef.current ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                                <span>{pausedRunRef.current ? 'Resume' : 'Pause'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  cancelledRunRef.current = true;
                                }}
                                className="px-3 py-1.5 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Square className="w-3.5 h-3.5" />
                                <span>Stop</span>
                              </button>
                            </>
                          )}
                          {!isRunning && failed > 0 && (
                            <button
                              type="button"
                              onClick={() => void executeCampaign(camp.id, true)}
                              className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Retry Failed ({failed})</span>
                            </button>
                          )}
                          {!isRunning && (camp.status === 'scheduled' || camp.status === 'paused' || camp.recipients.some((r) => r.status === 'pending')) && webQueueCampId !== camp.id && (
                            <button
                              type="button"
                              onClick={() => void executeCampaign(camp.id, false)}
                              className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>{isAndroidNative ? 'Send Now' : 'Launch Queue'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleExportCampaignCsv(camp)}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>CSV</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedCampId(expanded ? null : camp.id)}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            {expanded ? 'Hide Recipients' : 'View Recipients'}
                          </button>
                        </div>

                        {expanded && (
                          <div className="max-h-56 overflow-y-auto border-t border-slate-100 dark:border-slate-800 pt-2 divide-y divide-slate-100 dark:divide-slate-800">
                            {camp.recipients.map((r) => (
                              <div key={r.recipientId} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                  <span className="font-bold truncate block">{r.name}</span>
                                  <span className="text-[10.5px] text-slate-500">{r.phone}</span>
                                  {r.error && <span className="text-[10.5px] text-rose-500 block">{r.error}</span>}
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                                    r.status === 'sent'
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                      : r.status === 'failed'
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                                  }`}
                                >
                                  {r.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* RECIPIENTS TAB                                                    */}
          {/* ================================================================= */}
          {store.settings.enabled && activeTab === 'recipients' && (
            <div className="space-y-4">
              {!activeGroup ? (
                <>
                  {/* Groups List View — only group names, Edit, and Delete */}
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-extrabold">Recipient Lists</h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {totalRecipientsCount} unique contact(s) stored strictly on this {isAndroidNative ? 'phone' : 'device'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowNewGroupForm((v) => !v)}
                      className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Group</span>
                    </button>
                  </div>

                  {showNewGroupForm && (
                    <form
                      onSubmit={handleCreateGroup}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 space-y-2.5"
                    >
                      <input
                        type="text"
                        required
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        placeholder="Group name (e.g. VIP Customers)"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-hidden"
                      />
                      <input
                        type="text"
                        value={newGroupDesc}
                        onChange={(e) => setNewGroupDesc(e.target.value)}
                        placeholder="Short note (optional)"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-hidden"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setShowNewGroupForm(false)}
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Create Group
                        </button>
                      </div>
                    </form>
                  )}

                  {store.groups.length === 0 ? (
                    <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                      <p className="text-sm font-bold">Create your first recipient group</p>
                      <p className="text-xs text-slate-500">
                        Organize customers into local lists to reuse across bulk SMS campaigns.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-xs">
                      {store.groups.map((g) =>
                        editingGroupId === g.id ? (
                          <form
                            key={g.id}
                            onSubmit={handleSaveEditGroup}
                            className="p-3.5 space-y-2.5 bg-teal-50/40 dark:bg-teal-950/20"
                          >
                            <input
                              type="text"
                              required
                              autoFocus
                              value={editGroupName}
                              onChange={(e) => setEditGroupName(e.target.value)}
                              placeholder="Group name"
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-hidden"
                            />
                            <input
                              type="text"
                              value={editGroupDesc}
                              onChange={(e) => setEditGroupDesc(e.target.value)}
                              placeholder="Short note (optional)"
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-hidden"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingGroupId(null)}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="flex-1 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                              >
                                Save Changes
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div
                            key={g.id}
                            className="flex items-center gap-2 px-3.5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => selectGroup(g.id)}
                              className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                            >
                              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-300 flex items-center justify-center shrink-0">
                                <Users className="w-5 h-5" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                                  {g.name}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {g.recipients.length} contact{g.recipients.length === 1 ? '' : 's'}
                                  {g.description ? ` · ${g.description}` : ''}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => selectGroup(g.id)}
                              aria-label={`Open ${g.name}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
                  {editingGroupId === activeGroup.id ? (
                    <form onSubmit={handleSaveEditGroup} className="space-y-2.5">
                      <input
                        type="text"
                        required
                        autoFocus
                        value={editGroupName}
                        onChange={(e) => setEditGroupName(e.target.value)}
                        placeholder="Group name"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-hidden"
                      />
                      <input
                        type="text"
                        value={editGroupDesc}
                        onChange={(e) => setEditGroupDesc(e.target.value)}
                        placeholder="Short note (optional)"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-hidden"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingGroupId(null)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="flex-1 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Save Changes
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGroupId(null);
                            setShowPasteBox(false);
                            selectGroup(null);
                          }}
                          title="Back to groups"
                          aria-label="Back to groups"
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold truncate">{activeGroup.name}</h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {activeGroup.recipients.length} contact{activeGroup.recipients.length === 1 ? '' : 's'}
                            {activeGroup.description ? ` · ${activeGroup.description}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditGroup(activeGroup)}
                          className="p-2 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                          title="Edit group"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              title: 'Delete recipient group?',
                              message: `This removes "${activeGroup.name}" and its ${activeGroup.recipients.length} saved contact${
                                activeGroup.recipients.length === 1 ? '' : 's'
                              } from your local list. This cannot be undone.`,
                              confirmLabel: 'Delete Group',
                              onConfirm: () => handleDeleteGroup(activeGroup.id),
                            })
                          }
                          className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title="Delete group"
                          aria-label={`Delete ${activeGroup.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {showAddRecipientPanel ? (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddRecipientPanel(false);
                            setShowPasteBox(false);
                          }}
                          title="Back to recipients"
                          aria-label="Back to recipients"
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="min-w-0">
                          <h4 className="text-sm font-extrabold truncate">Add Recipients</h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            Saving into {activeGroup.name}
                          </p>
                        </div>
                      </div>

                      {/* Import Options */}
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Import Contacts
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {isAndroidNative ? (
                            <button
                              type="button"
                              onClick={() => void handleOpenContactsPicker()}
                              className="px-3.5 py-3 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center gap-2 cursor-pointer"
                            >
                              <Users className="w-4 h-4 shrink-0" />
                              <span>Import Phone Contacts</span>
                            </button>
                          ) : status?.webContactPickerSupported ? (
                            <button
                              type="button"
                              onClick={() => void handlePickWebDeviceContacts()}
                              className="px-3.5 py-3 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center gap-2 cursor-pointer"
                            >
                              <Users className="w-4 h-4 shrink-0" />
                              <span>Import Device Contacts</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={handleOpenBriivuCustomersModal}
                            className="px-3.5 py-3 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center gap-2 cursor-pointer"
                          >
                            <UserPlus className="w-4 h-4 shrink-0" />
                            <span>Briivu Customers</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => recipientFileInputRef.current?.click()}
                            className="px-3.5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-2 cursor-pointer"
                          >
                            <Upload className="w-4 h-4 shrink-0" />
                            <span>Upload CSV / vCard</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowPasteBox((v) => !v)}
                            className={`px-3.5 py-3 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                              showPasteBox
                                ? 'border-teal-400 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <Copy className="w-4 h-4 shrink-0" />
                            <span>Paste Numbers</span>
                          </button>
                        </div>
                      </div>

                      {showPasteBox && (
                        <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                          <textarea
                            rows={4}
                            value={pasteInput}
                            onChange={(e) => setPasteInput(e.target.value)}
                            placeholder="Paste one per line:&#10;Alice, +256701234567&#10;+256771234567"
                            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() => void handleImportPasted()}
                            className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Save Pasted Numbers
                          </button>
                        </div>
                      )}

                      {/* Add Manually Form */}
                      <form
                        onSubmit={handleAddManualRecipient}
                        className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800"
                      >
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Add Manually
                        </p>
                        <div className="grid sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={manualName}
                            onChange={(e) => setManualName(e.target.value)}
                            placeholder="Name (optional)"
                            className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-hidden"
                          />
                          <input
                            type="tel"
                            value={manualPhone}
                            onChange={(e) => setManualPhone(e.target.value)}
                            placeholder="+256700000000"
                            className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-hidden"
                          />
                        </div>
                        <button
                          type="submit"
                          className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Save Recipient
                        </button>
                      </form>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowPasteBox(false);
                            setShowAddRecipientPanel(true);
                          }}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Recipient</span>
                        </button>
                        {activeGroup.recipients.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleExportGroupCsv(activeGroup)}
                            title="Export CSV"
                            className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Export</span>
                          </button>
                        )}
                      </div>

                      {activeGroup.recipients.length === 0 ? (
                        <p className="text-xs text-slate-400 text-center py-8">
                          No recipients in this group yet. Tap Add Recipient to add or import contacts.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                          {activeGroup.recipients.map((r) => (
                            <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-bold truncate">{r.name}</p>
                                <p className="text-[11px] text-slate-500">{r.phone}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDelete({
                                    title: 'Remove recipient?',
                                    message: `Remove ${r.name} (${r.phone}) from "${activeGroup.name}"?`,
                                    confirmLabel: 'Remove',
                                    onConfirm: () => handleRemoveRecipient(activeGroup.id, r.id),
                                  })
                                }
                                aria-label={`Remove ${r.name}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TEMPLATES TAB                                                     */}
          {/* ================================================================= */}
          {store.settings.enabled && activeTab === 'templates' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold">SMS Message Templates</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Reusable messages saved locally with {'{name}'} &amp; {'{business}'} tags
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTemplateId(null);
                    setTplName('');
                    setTplBody('');
                    setTplCategory('promo');
                    setShowTemplateForm((v) => !v);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Template</span>
                </button>
              </div>

              {showTemplateForm && (
                <form
                  onSubmit={handleSaveTemplate}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 space-y-3"
                >
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      placeholder="Template name (e.g. Monthly Promo)"
                      className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-hidden"
                    />
                    <select
                      value={tplCategory}
                      onChange={(e) => setTplCategory(e.target.value as any)}
                      className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-hidden"
                    >
                      {TEMPLATE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-1">
                    {['{name}', '{business}', '{phone}'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setTplBody((p) => `${p}${p && !p.endsWith(' ') ? ' ' : ''}${tag}`)}
                        className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px] font-bold text-teal-700 dark:text-teal-300 cursor-pointer"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={4}
                    required
                    value={tplBody}
                    onChange={(e) => setTplBody(e.target.value)}
                    placeholder="Hello {name}, thank you for choosing {business}!"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-hidden resize-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTemplateForm(false)}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {editingTemplateId ? 'Update Template' : 'Save Template'}
                    </button>
                  </div>
                </form>
              )}

              {store.templates.length === 0 ? (
                <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold">No templates saved yet</p>
                  <p className="text-xs text-slate-500">
                    Save frequent offers, payment reminders, and notices for one-tap campaigns.
                  </p>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {store.templates.map((tpl) => {
                    const stats = calculateSmsSegments(tpl.body);
                    return (
                      <div
                        key={tpl.id}
                        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 flex flex-col justify-between"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-extrabold truncate">{tpl.name}</h3>
                            <span className="px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 text-[10px] font-bold uppercase shrink-0">
                              {tpl.category || 'other'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap break-words">
                            {tpl.body}
                          </p>
                          <p className="text-[10.5px] text-slate-400">
                            {stats.chars} chars · {stats.segments} SMS ({stats.encoding})
                          </p>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setCampTemplateId(tpl.id);
                              setCampBody(tpl.body);
                              setCampName(tpl.name);
                              setShowComposer(true);
                              setActiveTab('campaigns');
                            }}
                            className="flex-1 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Use in Campaign
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTemplateId(tpl.id);
                              setTplName(tpl.name);
                              setTplBody(tpl.body);
                              setTplCategory(tpl.category || 'other');
                              setShowTemplateForm(true);
                            }}
                            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                title: 'Delete template?',
                                message: `This permanently deletes the "${tpl.name}" message template. This cannot be undone.`,
                                confirmLabel: 'Delete Template',
                                onConfirm: () => handleDeleteTemplate(tpl.id),
                              })
                            }
                            aria-label={`Delete ${tpl.name}`}
                            className="p-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 cursor-pointer"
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
          )}

          {/* ================================================================= */}
          {/* SCHEDULED TAB                                                     */}
          {/* ================================================================= */}
          {store.settings.enabled && activeTab === 'scheduled' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60 text-xs text-sky-800 dark:text-sky-200 flex items-start gap-2">
                <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Scheduled campaigns run strictly on your device when their time arrives (or right when you reopen Bulk SMS). Nothing is sent to any cloud scheduler.
                </span>
              </div>

              {scheduledCampaigns.length === 0 ? (
                <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <CalendarClock className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold">No scheduled campaigns</p>
                  <button
                    type="button"
                    onClick={() => {
                      setCampScheduleMode('later');
                      setShowComposer(true);
                      setActiveTab('campaigns');
                    }}
                    className="mt-1 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Schedule a Campaign
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {scheduledCampaigns.map((camp) => (
                    <div
                      key={camp.id}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold">{camp.name}</h3>
                          <p className="text-xs text-sky-700 dark:text-sky-300 font-semibold mt-0.5">
                            {camp.scheduledFor ? new Date(camp.scheduledFor).toLocaleString() : 'Scheduled'} ·{' '}
                            {camp.recipients.length} recipient(s)
                          </p>
                          <p className="text-xs text-slate-500 mt-1">{camp.messageBody}</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void executeCampaign(camp.id, false)}
                          className="px-3.5 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Send Now
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              title: 'Cancel and delete campaign?',
                              message: `This cancels the scheduled campaign "${camp.name}" and removes it permanently. This cannot be undone.`,
                              confirmLabel: 'Cancel & Delete',
                              onConfirm: () => handleDeleteCampaign(camp.id),
                            })
                          }
                          className="px-3.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 text-xs font-bold cursor-pointer"
                        >
                          Cancel &amp; Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Device Contacts Multi-Select Modal */}
      {showContactsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold">Import Phone Contacts</h3>
                <p className="text-[10.5px] text-slate-500">Read locally · Never uploaded</p>
              </div>
              <button
                type="button"
                onClick={() => setShowContactsModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Dynamic Worldwide Network/Country Filter + Search + Select All */}
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {carrierFilterTabs.map((tab) => {
                  const isActive = contactCarrierFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setContactCarrierFilter(tab.key);
                        setVisibleContactsLimit(200);
                      }}
                      className={`shrink-0 py-1.5 px-2.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isActive
                          ? tab.key === 'all'
                            ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                            : getCarrierActiveTabClasses(tab.style)
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70'
                      }`}
                    >
                      {!isActive && (
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            tab.key === 'all' ? 'bg-teal-500' : getCarrierDotClasses(tab.style)
                          }`}
                        />
                      )}
                      <span>{tab.label}</span>
                      <span
                        className={`text-[10.5px] font-bold ${
                          isActive ? 'opacity-90' : 'text-slate-400'
                        }`}
                      >
                        ({tab.count})
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={contactSearch}
                    onChange={(e) => {
                      setContactSearch(e.target.value);
                      setVisibleContactsLimit(200);
                    }}
                    placeholder="Search name, number, or carrier..."
                    className="flex-1 min-w-0 bg-transparent text-xs focus:outline-hidden"
                  />
                  {contactSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setContactSearch('');
                        setVisibleContactsLimit(200);
                      }}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={filteredDeviceContacts.length === 0 || loadingContacts}
                  onClick={() => {
                    setSelectedContactIds((prev) => {
                      const next = new Set(prev);
                      if (allFilteredContactsSelected) {
                        for (const { contact } of filteredDeviceContacts) next.delete(contact.id);
                      } else {
                        for (const { contact } of filteredDeviceContacts) next.add(contact.id);
                      }
                      return next;
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  <div
                    className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                      allFilteredContactsSelected && filteredDeviceContacts.length > 0
                        ? 'bg-teal-600 border-teal-600 text-white'
                        : 'border-teal-400 dark:border-teal-600 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {allFilteredContactsSelected && filteredDeviceContacts.length > 0 && (
                      <Check className="w-3 h-3" />
                    )}
                  </div>
                  <span>
                    {allFilteredContactsSelected && filteredDeviceContacts.length > 0
                      ? `Deselect ${activeCarrierLabel || 'all'}`
                      : `Select all ${activeCarrierLabel ? `${activeCarrierLabel} ` : ''}(${filteredDeviceContacts.length})`}
                  </span>
                </button>

                {selectedContactIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedContactIds(new Set())}
                    className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Clear ({selectedContactIds.size})
                  </button>
                )}
              </div>
            </div>

            <div
              className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 px-3"
              onScroll={(e) => {
                const el = e.currentTarget;
                if (
                  el.scrollHeight - el.scrollTop - el.clientHeight < 220 &&
                  visibleContactsLimit < filteredDeviceContacts.length
                ) {
                  setVisibleContactsLimit((prev) => Math.min(filteredDeviceContacts.length, prev + 200));
                }
              }}
            >
              {loadingContacts ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
                </div>
              ) : filteredDeviceContacts.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  {deviceContacts.length === 0
                    ? 'No contacts found. Check that Contacts permission is granted.'
                    : `No ${activeCarrierLabel || 'matching'} contacts found.`}
                </p>
              ) : (
                <>
                  {visibleDeviceContacts.map(({ contact: c, carrier }) => {
                    const checked = selectedContactIds.has(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedContactIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(c.id)) next.delete(c.id);
                            else next.add(c.id);
                            return next;
                          });
                        }}
                        className="w-full py-2.5 flex items-center gap-3 text-left cursor-pointer"
                      >
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-teal-600 border-teal-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold truncate">{c.name}</p>
                          <p className="text-[11px] text-slate-500">{c.phone}</p>
                        </div>
                        {carrier.label && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold shrink-0 ${getCarrierBadgeClasses(
                              carrier.style
                            )}`}
                          >
                            {carrier.label}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {visibleContactsLimit < filteredDeviceContacts.length && (
                    <div className="py-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleContactsLimit((prev) =>
                            Math.min(filteredDeviceContacts.length, prev + 200)
                          )
                        }
                        className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-teal-700 dark:text-teal-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Show more ({filteredDeviceContacts.length - visibleContactsLimit} remaining)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex gap-2">
              <button
                type="button"
                onClick={() => setShowContactsModal(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={contactsToImport.length === 0}
                onClick={() => void handleImportSelectedContacts()}
                className="flex-1 py-2.5 px-3 rounded-xl bg-teal-600 disabled:opacity-40 text-white text-xs font-bold cursor-pointer truncate"
              >
                {isCarrierScoped
                  ? `Import ${activeCarrierLabel} Only (${contactsToImport.length})`
                  : `Import All (${contactsToImport.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden local file inputs (strictly client-side File.text() — never uploaded) */}
      <input
        ref={recipientFileInputRef}
        type="file"
        accept=".csv,.vcf,.txt,text/csv,text/vcard,text/plain"
        onChange={(e) => void handleRecipientFileSelected(e)}
        className="hidden"
      />
      <input
        ref={backupFileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => void handleImportLocalBackup(e)}
        className="hidden"
      />

      {/* Briivu Local Customers Picker Modal */}
      {showCustomersModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold">Import Briivu Customers</h3>
                <p className="text-[10.5px] text-slate-500">Read locally from this device · Never uploaded</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomersModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex gap-2">
              <div className="flex-1 flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search customers..."
                  className="flex-1 bg-transparent text-xs focus:outline-hidden"
                />
              </div>
              {briivuCustomers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedCustomerIds.size === briivuCustomers.length) {
                      setSelectedCustomerIds(new Set());
                    } else {
                      setSelectedCustomerIds(new Set(briivuCustomers.map((c) => c.id)));
                    }
                  }}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  {selectedCustomerIds.size === briivuCustomers.length ? 'Clear' : 'All'}
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 px-3">
              {briivuCustomers.filter((c) => {
                const q = customerSearch.trim().toLowerCase();
                return !q || c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
              }).length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  No local Briivu customers with phone numbers found.
                </p>
              ) : (
                briivuCustomers
                  .filter((c) => {
                    const q = customerSearch.trim().toLowerCase();
                    return !q || c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
                  })
                  .map((c) => {
                    const checked = selectedCustomerIds.has(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomerIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(c.id)) next.delete(c.id);
                            else next.add(c.id);
                            return next;
                          });
                        }}
                        className="w-full py-2.5 flex items-center gap-3 text-left cursor-pointer"
                      >
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-teal-600 border-teal-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{c.name}</p>
                          <p className="text-[11px] text-slate-500">{c.phone}</p>
                        </div>
                      </button>
                    );
                  })
              )}
            </div>
            <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex gap-2">
              <button
                type="button"
                onClick={() => setShowCustomersModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedCustomerIds.size === 0}
                onClick={() => void handleImportSelectedCustomers()}
                className="flex-1 py-2.5 rounded-xl bg-teal-600 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                Import ({selectedCustomerIds.size})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Wipe Local Data Modal */}
      <ConfirmActionModal
        open={confirmWipeOpen}
        title="Delete all local SMS data?"
        message={`This permanently removes your recipient groups, message templates, and campaign history stored on this ${
          isAndroidNative ? 'device' : 'browser'
        }. ${
          isAndroidNative
            ? "Your phone's ordinary Android SMS inbox messages will not be deleted."
            : 'Export a local JSON backup first if you want to keep a copy.'
        }`}
        confirmLabel="Delete Data"
        onCancel={() => setConfirmWipeOpen(false)}
        onConfirm={() => void handleWipeAllData()}
      />

      {/* Confirm Delete Item Modal */}
      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        title={pendingDelete?.title || 'Confirm delete'}
        message={pendingDelete?.message || ''}
        confirmLabel={pendingDelete?.confirmLabel || 'Delete'}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          const action = pendingDelete.onConfirm;
          setPendingDelete(null);
          void action();
        }}
      />
    </div>
  );
};
