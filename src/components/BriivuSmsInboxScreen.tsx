import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  Search,
  MessageSquarePlus,
  Send,
  Trash2,
  Check,
  CheckCheck,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Phone,
  Users,
  X,
  Lock,
  ExternalLink,
  Moon,
  Sun,
  MessageSquareText,
  MailOpen,
  Loader2,
  Smartphone,
  Copy,
  Plus,
} from 'lucide-react';
import { StorageService } from '../services/storage';
import {
  SmsService,
  SmsStatus,
  SmsConversation,
  SmsMessage,
  SmsDeviceContact,
  SmsSubscription,
  calculateSmsSegments,
  normalizeSmsPhone,
  openDeviceSmsApp,
  openDeviceSmsAppMulti,
  copyTextToClipboard,
  smsPhoneKey,
} from '../services/smsService';
import { ConfirmActionModal } from './ConfirmActionModal';

interface BriivuSmsInboxScreenProps {
  standalone?: boolean;
  initialRecipient?: string;
  initialBody?: string;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onBackToBulkSms?: () => void;
}

type InboxView = 'list' | 'thread' | 'compose';

function formatSmsTime(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (24 * 3600 * 1000));
  if (diffDays < 7 && diffDays >= 0) {
    return d.toLocaleDateString([], { weekday: 'short' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatFullTime(ts: number): string {
  if (!ts) return '';
  return new Date(ts).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitials(label: string): string {
  const clean = (label || '').trim();
  if (!clean) return '#';
  const digitsOnly = clean.replace(/[^\d]/g, '');
  if (digitsOnly && clean.replace(/[\d\s+\-()]/g, '').length === 0) {
    return '#';
  }
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function getContactAvatarLetter(label: string): string {
  const clean = (label || '').trim();
  if (!clean) return '#';
  const firstAlpha = clean.match(/[A-Za-z]/);
  if (firstAlpha) return firstAlpha[0].toUpperCase();
  return '#';
}

const CONTACT_AVATAR_COLORS = [
  'bg-violet-500 text-white',
  'bg-emerald-500 text-white',
  'bg-amber-400 text-white',
  'bg-sky-500 text-white',
  'bg-pink-500 text-white',
  'bg-teal-500 text-white',
  'bg-indigo-500 text-white',
  'bg-orange-400 text-white',
];

function getContactAvatarColor(seed: string): string {
  const s = seed || '';
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) | 0;
  }
  return CONTACT_AVATAR_COLORS[Math.abs(hash) % CONTACT_AVATAR_COLORS.length];
}

function extractPhonesFromInput(raw: string): string[] {
  const parts = String(raw || '')
    .split(/[\r\n,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const clean = normalizeSmsPhone(part);
    const digits = clean.replace(/[^\d]/g, '');
    if (digits.length < 6) continue;
    const key = smsPhoneKey(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function parseInitialRecipients(raw: string): SmsDeviceContact[] {
  return extractPhonesFromInput(raw).map((phone) => ({
    id: `init_${smsPhoneKey(phone) || phone}`,
    name: phone,
    phone,
  }));
}

function looksLikePhoneInput(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  if (!/^[\d+\s\-()]+$/.test(trimmed)) return false;
  return trimmed.replace(/[^\d]/g, '').length >= 6;
}

export const BriivuSmsInboxScreen: React.FC<BriivuSmsInboxScreenProps> = ({
  standalone = false,
  initialRecipient = '',
  initialBody = '',
  darkMode = false,
  onToggleDarkMode,
  onBackToBulkSms,
}) => {
  const [view, setView] = useState<InboxView>(initialRecipient ? 'compose' : 'list');
  const [status, setStatus] = useState<SmsStatus | null>(null);
  const [conversations, setConversations] = useState<SmsConversation[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  const [activeThread, setActiveThread] = useState<SmsConversation | null>(null);
  const [messages, setMessages] = useState<SmsMessage[]>([]);
  const [loadingThread, setLoadingThread] = useState<boolean>(false);
  const [replyText, setReplyText] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);

  const [composeRecipients, setComposeRecipients] = useState<SmsDeviceContact[]>(() =>
    parseInitialRecipients(initialRecipient)
  );
  const [composeToInput, setComposeToInput] = useState<string>('');
  const [composeBody, setComposeBody] = useState<string>(initialBody);
  const [contacts, setContacts] = useState<SmsDeviceContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState<boolean>(false);
  const [contactsLoadedOnce, setContactsLoadedOnce] = useState<boolean>(false);
  const [visibleContactCount, setVisibleContactCount] = useState<number>(250);
  const [sendProgress, setSendProgress] = useState<{ done: number; total: number } | null>(null);

  const [subscriptions, setSubscriptions] = useState<SmsSubscription[]>([]);
  const [selectedSubId, setSelectedSubId] = useState<number>(-1);

  const [banner, setBanner] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [deleteConfirmThread, setDeleteConfirmThread] = useState<SmsConversation | null>(null);
  const [deleteConfirmMessage, setDeleteConfirmMessage] = useState<SmsMessage | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const searchTimerRef = useRef<number | null>(null);
  const composeInputRef = useRef<HTMLInputElement | null>(null);
  const composeBodyRef = useRef<HTMLTextAreaElement | null>(null);
  const pushedSmsHistoryRef = useRef<boolean>(false);
  const backStateRef = useRef({
    view,
    searchOpen,
    deleteConfirmThread,
    deleteConfirmMessage,
    standalone,
    onBackToBulkSms,
  });
  backStateRef.current = {
    view,
    searchOpen,
    deleteConfirmThread,
    deleteConfirmMessage,
    standalone,
    onBackToBulkSms,
  };

  const handleBackToList = useCallback(() => {
    setView('list');
    setActiveThread(null);
    setReplyText('');
    if (pushedSmsHistoryRef.current && typeof window !== 'undefined') {
      pushedSmsHistoryRef.current = false;
      window.history.back();
    }
  }, []);

  // Push a lightweight history entry whenever leaving the all-messages list
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (view !== 'list' && !pushedSmsHistoryRef.current) {
      window.history.pushState({ briivuSmsSubView: view }, '');
      pushedSmsHistoryRef.current = true;
    }
  }, [view]);

  // Intercept Android hardware back button (from App.tsx) and browser/gesture popstate
  useEffect(() => {
    const handleHardwareBack = (evt: Event) => {
      const s = backStateRef.current;
      if (s.deleteConfirmMessage) {
        evt.preventDefault();
        setDeleteConfirmMessage(null);
        return;
      }
      if (s.deleteConfirmThread) {
        evt.preventDefault();
        setDeleteConfirmThread(null);
        return;
      }
      if (s.view !== 'list') {
        evt.preventDefault();
        handleBackToList();
        return;
      }
      if (s.searchOpen) {
        evt.preventDefault();
        setSearchOpen(false);
        setSearchQuery('');
        return;
      }
      if (!s.standalone && s.onBackToBulkSms) {
        evt.preventDefault();
        s.onBackToBulkSms();
      }
    };

    const handlePopState = () => {
      const s = backStateRef.current;
      if (pushedSmsHistoryRef.current) {
        pushedSmsHistoryRef.current = false;
      }
      if (s.deleteConfirmMessage) {
        setDeleteConfirmMessage(null);
        return;
      }
      if (s.deleteConfirmThread) {
        setDeleteConfirmThread(null);
        return;
      }
      if (s.view !== 'list') {
        setView('list');
        setActiveThread(null);
        setReplyText('');
        return;
      }
      if (s.searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
      }
    };

    window.addEventListener('briivu-sms-back', handleHardwareBack);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('briivu-sms-back', handleHardwareBack);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [handleBackToList]);

  const showBanner = useCallback((type: 'error' | 'info' | 'success', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  }, []);

  const refreshStatusAndList = useCallback(async (query?: string) => {
    setLoadingList(true);
    try {
      const [st, store, subs] = await Promise.all([
        SmsService.getStatus(),
        SmsService.loadStore(),
        SmsService.getSubscriptions(),
      ]);
      setStatus(st);
      setSubscriptions(subs);
      if (store.settings.preferredSubscriptionId >= 0) {
        setSelectedSubId(store.settings.preferredSubscriptionId);
      }
      const list = await SmsService.getConversations(query ?? searchQuery);
      setConversations(list);
    } finally {
      setLoadingList(false);
    }
  }, [searchQuery]);

  const loadThread = useCallback(async (conv: SmsConversation, markRead = true) => {
    setLoadingThread(true);
    try {
      const msgs = await SmsService.getThreadMessages(conv.threadId, conv.address);
      setMessages(msgs);
      if (markRead && conv.unreadCount > 0) {
        await SmsService.markThreadRead(conv.threadId, conv.address);
        setConversations((prev) =>
          prev.map((c) => (c.threadId === conv.threadId ? { ...c, unreadCount: 0 } : c))
        );
      }
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatusAndList('');
  }, []);

  useEffect(() => {
    if (initialRecipient) {
      setComposeRecipients(parseInitialRecipients(initialRecipient));
      setComposeToInput('');
      if (initialBody) setComposeBody(initialBody);
      setView('compose');
    }
  }, [initialRecipient, initialBody]);

  // Listen to live incoming SMS events from SmsDeliverReceiver & new smsto: intents
  useEffect(() => {
    let unsubRecv: (() => void) | null = null;
    let unsubIntent: (() => void) | null = null;
    let unsubStore: (() => void) | null = null;

    void SmsService.onSmsReceived((evt) => {
      void refreshStatusAndList();
      if (activeThread && evt.address && normalizeSmsPhone(evt.address) === normalizeSmsPhone(activeThread.address)) {
        void loadThread(activeThread, true);
      }
    }).then((fn) => {
      unsubRecv = fn;
    });

    void SmsService.onSmsIntentUpdated((evt) => {
      if (evt.recipient) {
        setComposeRecipients(parseInitialRecipients(evt.recipient));
        setComposeToInput('');
        setComposeBody(evt.body || '');
        setView('compose');
      }
    }).then((fn) => {
      unsubIntent = fn;
    });

    unsubStore = SmsService.subscribe(() => {
      if (!SmsService.isNativeAndroid()) {
        void refreshStatusAndList();
        if (activeThread) {
          void loadThread(activeThread, false);
        }
      }
    });

    return () => {
      unsubRecv?.();
      unsubIntent?.();
      unsubStore?.();
    };
  }, [activeThread, loadThread, refreshStatusAndList]);

  useEffect(() => {
    if (view === 'thread') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, view]);

  useEffect(() => {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    searchTimerRef.current = window.setTimeout(() => {
      void refreshStatusAndList(searchQuery);
    }, 220);
    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, [searchQuery]);

  const handleOpenConversation = (conv: SmsConversation) => {
    setActiveThread(conv);
    setView('thread');
    setReplyText('');
    void loadThread(conv, true);
  };

  const handleGrantPermissions = async () => {
    const next = await SmsService.requestPermissions();
    setStatus(next);
    if (next.permissions.readSms) {
      await refreshStatusAndList(searchQuery);
      showBanner('success', 'SMS permissions granted locally on your device.');
    } else {
      showBanner('error', 'SMS permissions were not granted. You can enable them in Android App Settings.');
    }
  };

  const handleRequestDefaultRole = async () => {
    const res = await SmsService.requestDefaultSmsRole();
    setStatus(res);
    if (res.isDefaultSms) {
      showBanner('success', 'Briivu SMS is now your default SMS handler.');
    } else if (res.error) {
      showBanner('error', res.error);
    } else {
      showBanner('info', 'Briivu was not set as default SMS app. You can enable it anytime.');
    }
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeThread || !replyText.trim() || sending) return;
    setSending(true);
    const body = replyText.trim();
    try {
      const res = await SmsService.sendSms(activeThread.address, body, selectedSubId);
      if (res.ok) {
        setReplyText('');
        const newMsg: SmsMessage = {
          id: res.id || `tmp_${Date.now()}`,
          threadId: activeThread.threadId,
          address: activeThread.address,
          body,
          timestamp: res.timestamp || Date.now(),
          read: true,
          direction: 'out',
          status: 'sent',
        };
        setMessages((prev) => [...prev, newMsg]);
        setConversations((prev) =>
          prev
            .map((c) =>
              c.threadId === activeThread.threadId
                ? { ...c, snippet: body, timestamp: newMsg.timestamp, messageCount: c.messageCount + 1 }
                : c
            )
            .sort((a, b) => b.timestamp - a.timestamp)
        );
        if (!SmsService.isNativeAndroid() && res.smsUri) {
          openDeviceSmsApp(activeThread.address, body);
          showBanner('info', 'Saved locally and handed off to your device SMS app.');
        }
      } else {
        showBanner('error', res.error || 'Could not send message.');
      }
    } finally {
      setSending(false);
    }
  };

  const selectedRecipientKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const r of composeRecipients) {
      const k = smsPhoneKey(r.phone);
      if (k) keys.add(k);
    }
    return keys;
  }, [composeRecipients]);

  const addRecipientContacts = useCallback((toAdd: SmsDeviceContact[]) => {
    if (toAdd.length === 0) return;
    setComposeRecipients((prev) => {
      const seen = new Set(prev.map((r) => smsPhoneKey(r.phone)).filter(Boolean));
      const next = [...prev];
      for (const item of toAdd) {
        const clean = normalizeSmsPhone(item.phone);
        const key = smsPhoneKey(clean);
        if (!clean || !key || seen.has(key)) continue;
        seen.add(key);
        next.push({ id: item.id || `manual_${key}`, name: item.name || clean, phone: clean });
      }
      return next;
    });
  }, []);

  const toggleRecipientContact = useCallback((contact: SmsDeviceContact) => {
    const clean = normalizeSmsPhone(contact.phone);
    const key = smsPhoneKey(clean);
    if (!clean || !key) return;
    setComposeRecipients((prev) => {
      const exists = prev.some((r) => smsPhoneKey(r.phone) === key);
      if (exists) {
        return prev.filter((r) => smsPhoneKey(r.phone) !== key);
      }
      return [...prev, { id: contact.id, name: contact.name || clean, phone: clean }];
    });
  }, []);

  const removeRecipientByKey = useCallback((phoneKey: string) => {
    setComposeRecipients((prev) => prev.filter((r) => smsPhoneKey(r.phone) !== phoneKey));
  }, []);

  const commitTypedRecipients = useCallback(
    (rawText: string): boolean => {
      const phones = extractPhonesFromInput(rawText);
      if (phones.length === 0) return false;
      addRecipientContacts(
        phones.map((phone) => ({
          id: `manual_${smsPhoneKey(phone)}`,
          name: phone,
          phone,
        }))
      );
      setComposeToInput('');
      return true;
    },
    [addRecipientContacts]
  );

  const handleLoadContacts = useCallback(async () => {
    setLoadingContacts(true);
    try {
      if (SmsService.isNativeAndroid()) {
        const list = await SmsService.getDeviceContacts('');
        setContacts(list);
      } else {
        // Web: merge local Briivu Customers + saved Bulk SMS group recipients (100% local)
        const store = await SmsService.loadStore();
        const seen = new Set<string>();
        const merged: SmsDeviceContact[] = [];
        for (const c of StorageService.getCustomers()) {
          const ph = normalizeSmsPhone(c.contact || '');
          const key = smsPhoneKey(ph);
          if (!ph || !key || seen.has(key)) continue;
          seen.add(key);
          merged.push({ id: `cust_${c.id}`, name: c.name || ph, phone: ph });
        }
        for (const g of store.groups) {
          for (const r of g.recipients) {
            const ph = normalizeSmsPhone(r.phone || '');
            const key = smsPhoneKey(ph);
            if (!ph || !key || seen.has(key)) continue;
            seen.add(key);
            merged.push({ id: `grp_${r.id}`, name: r.name || ph, phone: ph });
          }
        }
        merged.sort((a, b) => a.name.localeCompare(b.name));
        setContacts(merged);
      }
      setContactsLoadedOnce(true);
    } finally {
      setLoadingContacts(false);
    }
  }, []);

  // Automatically load the full local contact list when opening New SMS
  useEffect(() => {
    if (view === 'compose') {
      setVisibleContactCount(250);
      if (!contactsLoadedOnce || !SmsService.isNativeAndroid()) {
        void handleLoadContacts();
      }
    }
  }, [view, contactsLoadedOnce, handleLoadContacts]);

  const handleSendNewMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const typedPhones = extractPhonesFromInput(composeToInput);
    const seen = new Set<string>();
    const targets: SmsDeviceContact[] = [];
    for (const r of composeRecipients) {
      const clean = normalizeSmsPhone(r.phone);
      const key = smsPhoneKey(clean);
      if (!clean || !key || seen.has(key)) continue;
      seen.add(key);
      targets.push({ ...r, phone: clean });
    }
    for (const ph of typedPhones) {
      const key = smsPhoneKey(ph);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      targets.push({ id: `manual_${key}`, name: ph, phone: ph });
    }

    const body = composeBody.trim();
    if (targets.length === 0) {
      showBanner('error', 'Add at least one recipient phone number or tap contacts from the list.');
      composeInputRef.current?.focus();
      return;
    }
    if (!body) {
      showBanner('error', 'Write a message before sending.');
      composeBodyRef.current?.focus();
      return;
    }

    setSending(true);
    setSendProgress({ done: 0, total: targets.length });
    let sentCount = 0;
    let failCount = 0;
    let lastError = '';
    const sentPhones: string[] = [];

    try {
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const res = await SmsService.sendSms(target.phone, body, selectedSubId);
        if (res.ok) {
          sentCount += 1;
          sentPhones.push(target.phone);
        } else {
          failCount += 1;
          lastError = res.error || 'Could not send SMS.';
        }
        setSendProgress({ done: i + 1, total: targets.length });
        if (SmsService.isNativeAndroid() && i < targets.length - 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 250));
        }
      }

      if (sentCount > 0) {
        setComposeBody('');
        setComposeRecipients([]);
        setComposeToInput('');
        await refreshStatusAndList(searchQuery);

        if (!SmsService.isNativeAndroid()) {
          if (sentPhones.length === 1) {
            openDeviceSmsApp(sentPhones[0], body);
          } else {
            openDeviceSmsAppMulti(sentPhones, body);
          }
        }

        if (targets.length === 1 && sentCount === 1) {
          const existing = (await SmsService.getConversations('')).find(
            (c) => smsPhoneKey(c.address) === smsPhoneKey(targets[0].phone)
          );
          if (existing) {
            setActiveThread(existing);
            setView('thread');
            await loadThread(existing, false);
          } else {
            setView('list');
          }
          showBanner(
            'success',
            SmsService.isNativeAndroid()
              ? 'SMS sent directly from your device.'
              : 'Saved locally and opening your device SMS app to send.'
          );
        } else {
          setView('list');
          if (failCount === 0) {
            showBanner(
              'success',
              SmsService.isNativeAndroid()
                ? `SMS sent to ${sentCount} recipients directly from your device.`
                : `Saved for ${sentCount} recipients and opening your device SMS app.`
            );
          } else {
            showBanner(
              'info',
              `Sent to ${sentCount} of ${targets.length} recipients (${failCount} failed).`
            );
          }
        }
      } else {
        showBanner('error', lastError || 'Could not send SMS.');
      }
    } finally {
      setSending(false);
      setSendProgress(null);
    }
  };

  const handlePickWebContact = async () => {
    const picked = await SmsService.pickWebContacts();
    if (picked.length > 0) {
      addRecipientContacts(picked);
      showBanner(
        'success',
        picked.length === 1 ? `Added ${picked[0].name}.` : `Added ${picked.length} contacts.`
      );
    }
  };

  const filteredContacts = useMemo(() => {
    const q = composeToInput.trim().toLowerCase();
    if (!q) return contacts;
    const qDigits = q.replace(/[^\d]/g, '');
    return contacts.filter((c) => {
      if (c.name.toLowerCase().includes(q)) return true;
      if (c.phone.toLowerCase().includes(q)) return true;
      if (qDigits.length >= 2 && c.phone.replace(/[^\d]/g, '').includes(qDigits)) return true;
      return false;
    });
  }, [contacts, composeToInput]);

  const displayedContacts = useMemo(
    () => filteredContacts.slice(0, visibleContactCount),
    [filteredContacts, visibleContactCount]
  );

  const totalPendingRecipients = useMemo(() => {
    const keys = new Set(selectedRecipientKeys);
    for (const ph of extractPhonesFromInput(composeToInput)) {
      const k = smsPhoneKey(ph);
      if (k) keys.add(k);
    }
    return keys.size;
  }, [selectedRecipientKeys, composeToInput]);

  const handleConfirmDeleteThread = async () => {
    if (!deleteConfirmThread) return;
    const target = deleteConfirmThread;
    setDeleteConfirmThread(null);
    const res = await SmsService.deleteThread(target.threadId);
    if (res.ok) {
      setConversations((prev) => prev.filter((c) => c.threadId !== target.threadId));
      if (activeThread?.threadId === target.threadId) {
        setActiveThread(null);
        setMessages([]);
        setView('list');
      }
      showBanner('info', 'Conversation deleted locally.');
    } else {
      showBanner('error', res.error || 'Could not delete conversation.');
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    const res = await SmsService.deleteMessage(msgId);
    if (res.ok) {
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
    } else {
      showBanner('error', res.error || 'Could not delete message.');
    }
  };

  const replyStats = useMemo(() => calculateSmsSegments(replyText), [replyText]);
  const composeStats = useMemo(() => calculateSmsSegments(composeBody), [composeBody]);

  const needsPermissions =
    status && status.isAndroidNative && (!status.permissions.readSms || !status.permissions.sendSms);
  const needsDefaultRole = status && status.isAndroidNative && !status.isDefaultSms;
  const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  return (
    <div
      className={`${
        view === 'compose'
          ? standalone
            ? 'h-[100dvh] overflow-hidden'
            : 'h-[calc(100dvh-4.5rem)] overflow-hidden'
          : 'min-h-screen'
      } bg-[#F7F9F7] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col`}
    >
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 h-14 flex items-center gap-2.5">
          {view !== 'list' ? (
            <button
              type="button"
              onClick={handleBackToList}
              aria-label="Back to messages"
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : onBackToBulkSms ? (
            <button
              type="button"
              onClick={onBackToBulkSms}
              aria-label="Back to Bulk SMS"
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : (
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <MessageSquareText className="w-5 h-5" />
            </div>
          )}

          {view === 'list' && !searchOpen && (
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight truncate">Briivu SMS</h1>
                {totalUnread > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-teal-600 text-white text-[10px] font-bold">
                    {totalUnread}
                  </span>
                )}
              </div>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                <Lock className="w-2.5 h-2.5 text-teal-600 shrink-0" />
                On-device only · Never synced to cloud
              </p>
            </div>
          )}

          {view === 'list' && searchOpen && (
            <div className="flex-1 flex items-center gap-2 bg-slate-100 dark:bg-slate-800 rounded-xl px-3 py-1.5">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search contacts, numbers, messages..."
                className="flex-1 bg-transparent text-sm focus:outline-hidden"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {view === 'thread' && activeThread && (
            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-extrabold truncate">{activeThread.displayName}</h2>
              {activeThread.displayName !== activeThread.address && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {activeThread.address}
                </p>
              )}
            </div>
          )}

          {view === 'compose' && (
            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-extrabold">New SMS</h2>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                {composeRecipients.length > 0
                  ? `${composeRecipients.length} recipient${composeRecipients.length === 1 ? '' : 's'} selected · Local only`
                  : SmsService.isNativeAndroid()
                  ? 'Select contacts or enter numbers'
                  : 'Saved locally & opened in your device SMS app'}
              </p>
            </div>
          )}

          {/* Right toolbar actions */}
          <div className="flex items-center gap-1 shrink-0">
            {view === 'list' && !searchOpen && (
              <>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search SMS"
                  className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Search className="w-4.5 h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void refreshStatusAndList(searchQuery)}
                  aria-label="Refresh messages"
                  className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className={`w-4.5 h-4.5 ${loadingList ? 'animate-spin' : ''}`} />
                </button>
                {standalone && onToggleDarkMode && (
                  <button
                    type="button"
                    onClick={onToggleDarkMode}
                    aria-label="Toggle theme"
                    className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {darkMode ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
                  </button>
                )}
                {standalone && (
                  SmsService.isNativeAndroid() ? (
                    <button
                      type="button"
                      onClick={() => void SmsService.openMainBriivuActivity()}
                      title="Open Briivu App"
                      className="p-2 rounded-xl text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                    >
                      <ExternalLink className="w-4.5 h-4.5" />
                    </button>
                  ) : (
                    <a
                      href="/"
                      title="Open Briivu App"
                      className="p-2 rounded-xl text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50"
                    >
                      <ExternalLink className="w-4.5 h-4.5" />
                    </a>
                  )
                )}
              </>
            )}

            {view === 'thread' && activeThread && (
              <>
                <a
                  href={`tel:${encodeURIComponent(activeThread.address)}`}
                  aria-label="Call sender"
                  className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Phone className="w-4.5 h-4.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setDeleteConfirmThread(activeThread)}
                  aria-label="Delete conversation"
                  className="p-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <Trash2 className="w-4.5 h-4.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Notification Banner */}
      {banner && (
        <div className="max-w-3xl w-full mx-auto px-3 sm:px-4 pt-2">
          <div
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 border ${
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
        </div>
      )}

      {/* Main Content */}
      <main className={`flex-1 max-w-3xl w-full mx-auto flex flex-col ${view === 'compose' ? 'min-h-0' : ''}`}>
        {/* LIST VIEW */}
        {view === 'list' && (
          <div className={`flex-1 p-3 sm:p-4 space-y-3 ${standalone ? 'pb-24' : 'pb-36'}`}>
            {/* Permissions / Default SMS notices */}
            {(needsPermissions || needsDefaultRole) && (
              <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-teal-900 dark:text-teal-100 space-y-1">
                    <p className="font-bold">
                      {needsPermissions ? 'Grant SMS permissions to load your inbox' : 'Set Briivu as Default SMS App'}
                    </p>
                    <p className="text-[11px] text-teal-800/80 dark:text-teal-200/80">
                      {needsPermissions
                        ? 'Allow SMS and Contacts access locally on this phone. Nothing is ever uploaded.'
                        : 'Required by Android to receive new texts, mark conversations read, and delete threads.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {needsPermissions && (
                    <button
                      type="button"
                      onClick={() => void handleGrantPermissions()}
                      className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Grant Permissions
                    </button>
                  )}
                  {needsDefaultRole && (
                    <button
                      type="button"
                      onClick={() => void handleRequestDefaultRole()}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300 text-xs font-bold cursor-pointer"
                    >
                      Make Default SMS App
                    </button>
                  )}
                </div>
              </div>
            )}

            {!SmsService.isNativeAndroid() && (
              <div className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60 text-[11px] text-sky-900 dark:text-sky-200 flex items-center gap-2">
                <Smartphone className="w-4 h-4 shrink-0 text-sky-600" />
                <span>
                  <strong>Web SMS Mode:</strong> Threads stay saved locally in this browser. Sending hands messages directly to your device&apos;s SMS app (<code>sms:</code>) with zero cloud uploads.
                </span>
              </div>
            )}

            {loadingList && conversations.length === 0 ? (
              <div className="py-16 flex flex-col items-center gap-2 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                <span className="text-xs font-semibold">Loading local SMS conversations...</span>
              </div>
            ) : conversations.length === 0 ? (
              <div className="py-16 px-4 text-center space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-100 dark:bg-teal-950 text-teal-600 flex items-center justify-center">
                  <MessageSquareText className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {searchQuery ? 'No matching SMS conversations' : 'No SMS conversations yet'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    {searchQuery
                      ? 'Try searching a different name, phone number, or message keyword.'
                      : 'Tap New SMS to start a conversation. All messages stay strictly on your device.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setComposeRecipients([]);
                    setComposeToInput('');
                    setComposeBody('');
                    setView('compose');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-md shadow-teal-600/20 cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>Compose SMS</span>
                </button>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-xs">
                {conversations.map((conv) => (
                  <div
                    key={conv.threadId}
                    className="flex items-center gap-3 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenConversation(conv)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 text-sm font-black ${
                          conv.unreadCount > 0
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {getInitials(conv.displayName)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm truncate ${
                              conv.unreadCount > 0
                                ? 'font-extrabold text-slate-900 dark:text-white'
                                : 'font-bold text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {conv.displayName}
                          </span>
                          <span className="text-[10.5px] text-slate-400 shrink-0">
                            {formatSmsTime(conv.timestamp)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p
                            className={`text-xs truncate ${
                              conv.unreadCount > 0
                                ? 'font-semibold text-slate-700 dark:text-slate-200'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {conv.snippet || '(No text)'}
                          </p>
                          {conv.unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-teal-600 text-white text-[10px] font-bold shrink-0">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {conv.unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await SmsService.markThreadRead(conv.threadId, conv.address);
                            setConversations((prev) =>
                              prev.map((c) => (c.threadId === conv.threadId ? { ...c, unreadCount: 0 } : c))
                            );
                          }}
                          title="Mark as read"
                          className="p-2 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <MailOpen className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmThread(conv)}
                        title="Delete conversation"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* THREAD VIEW */}
        {view === 'thread' && activeThread && (
          <div className="flex-1 flex flex-col min-h-[calc(100vh-3.5rem)]">
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
              {loadingThread && messages.length === 0 ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
                </div>
              ) : messages.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-10">No messages in this thread yet.</p>
              ) : (
                messages.map((msg) => {
                  const isOut = msg.direction === 'out';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`group max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm whitespace-pre-wrap break-words shadow-xs ${
                          isOut
                            ? 'bg-teal-600 text-white rounded-br-md'
                            : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 rounded-bl-md'
                        }`}
                      >
                        {msg.body}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 px-1 text-[10px] text-slate-400">
                        <span>{formatFullTime(msg.timestamp)}</span>
                        {isOut && (
                          msg.status === 'failed' ? (
                            <AlertCircle className="w-3 h-3 text-rose-500" />
                          ) : msg.status === 'sending' ? (
                            <Check className="w-3 h-3 text-slate-400" />
                          ) : (
                            <CheckCheck className="w-3 h-3 text-teal-600" />
                          )
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyTextToClipboard(msg.body);
                            showBanner(ok ? 'success' : 'error', ok ? 'Message copied.' : 'Could not copy.');
                          }}
                          title="Copy message"
                          className="ml-1 opacity-60 hover:opacity-100 hover:text-teal-600 cursor-pointer"
                        >
                          <Copy className="w-2.5 h-2.5" />
                        </button>
                        {!SmsService.isNativeAndroid() && isOut && (
                          <button
                            type="button"
                            onClick={() => openDeviceSmsApp(msg.address, msg.body)}
                            title="Open in device SMS app"
                            className="opacity-60 hover:opacity-100 hover:text-teal-600 cursor-pointer"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmMessage(msg)}
                          title="Delete message"
                          aria-label="Delete message"
                          className="opacity-60 hover:opacity-100 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Reply Composer */}
            <form
              onSubmit={handleSendReply}
              className="sticky bottom-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-2.5 sm:p-3 space-y-1.5"
            >
              {subscriptions.length > 1 && (
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-slate-500 font-semibold">SIM:</span>
                  {subscriptions.map((sub) => (
                    <button
                      key={sub.subscriptionId}
                      type="button"
                      onClick={() => setSelectedSubId(sub.subscriptionId)}
                      className={`px-2 py-0.5 rounded-lg border font-semibold cursor-pointer ${
                        selectedSubId === sub.subscriptionId
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sub.displayName || `SIM ${sub.slotIndex + 1}`}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-end gap-2">
                <textarea
                  rows={1}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendReply();
                    }
                  }}
                  placeholder="Write an SMS reply..."
                  className="flex-1 resize-none max-h-28 px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500/40"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sending}
                  aria-label="Send SMS"
                  className="w-11 h-11 rounded-full bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0 shadow-md cursor-pointer"
                >
                  {sending ? <Loader2 className="w-4.5 h-4.5 animate-spin" /> : <Send className="w-4.5 h-4.5" />}
                </button>
              </div>
              {replyText.length > 0 && (
                <div className="text-[10px] text-slate-400 px-1">
                  {replyStats.chars} chars · {replyStats.segments} SMS ({replyStats.encoding})
                </div>
              )}
            </form>
          </div>
        )}

        {/* COMPOSE VIEW — Full-height contact picker + single multi-recipient To: box + docked composer */}
        {view === 'compose' && (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Sticky Single Multi-Recipient "To:" Box */}
            <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-3 pt-2.5 pb-2 space-y-1.5">
              <div
                onClick={() => composeInputRef.current?.focus()}
                className="flex items-start gap-2 px-3 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 focus-within:ring-2 focus-within:ring-teal-500/40 cursor-text"
              >
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300 pt-1 shrink-0">
                  To:
                </span>
                <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1.5 max-h-24 overflow-y-auto">
                  {composeRecipients.map((r) => {
                    const key = smsPhoneKey(r.phone);
                    const chipLabel = r.name && r.name !== r.phone ? r.name : r.phone;
                    return (
                      <span
                        key={key || r.id}
                        className="inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full bg-teal-600 text-white text-xs font-semibold shadow-2xs"
                      >
                        <span className="truncate max-w-[140px]">{chipLabel}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeRecipientByKey(key);
                          }}
                          aria-label={`Remove ${chipLabel}`}
                          className="p-0.5 rounded-full hover:bg-teal-700 cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                  <input
                    ref={composeInputRef}
                    type="text"
                    inputMode="text"
                    value={composeToInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      // If user typed a comma or semicolon after a phone number, convert immediately to a chip
                      if (/[,;\n]/.test(val)) {
                        const parts = val.split(/[,;\n]+/);
                        const tail = parts.pop() || '';
                        const head = parts.join(',');
                        const added = extractPhonesFromInput(head);
                        if (added.length > 0) {
                          addRecipientContacts(
                            added.map((phone) => ({
                              id: `manual_${smsPhoneKey(phone)}`,
                              name: phone,
                              phone,
                            }))
                          );
                          setComposeToInput(tail.trimStart());
                          return;
                        }
                      }
                      setComposeToInput(val);
                      setVisibleContactCount(250);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
                        if (composeToInput.trim()) {
                          const committed = commitTypedRecipients(composeToInput);
                          if (committed) {
                            e.preventDefault();
                          } else if (e.key === 'Enter' && filteredContacts.length === 1) {
                            e.preventDefault();
                            toggleRecipientContact(filteredContacts[0]);
                            setComposeToInput('');
                          }
                        }
                      } else if (
                        e.key === 'Backspace' &&
                        !composeToInput &&
                        composeRecipients.length > 0
                      ) {
                        const last = composeRecipients[composeRecipients.length - 1];
                        removeRecipientByKey(smsPhoneKey(last.phone));
                      }
                    }}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData('text');
                      if (pasted && /[,;\r\n]/.test(pasted)) {
                        const phones = extractPhonesFromInput(pasted);
                        if (phones.length > 0) {
                          e.preventDefault();
                          addRecipientContacts(
                            phones.map((phone) => ({
                              id: `manual_${smsPhoneKey(phone)}`,
                              name: phone,
                              phone,
                            }))
                          );
                          setComposeToInput('');
                        }
                      }
                    }}
                    placeholder={
                      composeRecipients.length === 0
                        ? 'Name, phone number, or paste many'
                        : 'Add another contact...'
                    }
                    className="flex-1 min-w-[140px] bg-transparent py-0.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden"
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0 pt-0.5">
                  {looksLikePhoneInput(composeToInput) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        commitTypedRecipients(composeToInput);
                      }}
                      title="Add number"
                      className="px-2 py-1 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add</span>
                    </button>
                  )}
                  {!SmsService.isNativeAndroid() && status?.webContactPickerSupported && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handlePickWebContact();
                      }}
                      title="Pick from device contacts"
                      className="p-1.5 rounded-full text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                    >
                      <Users className="w-4 h-4" />
                    </button>
                  )}
                  {composeToInput && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setComposeToInput('');
                      }}
                      aria-label="Clear search"
                      className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {(composeRecipients.length > 0 || (filteredContacts.length > 0 && composeToInput.trim())) && (
                <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {composeRecipients.length > 0
                      ? `${composeRecipients.length} added · Tap contacts below to add or remove`
                      : `${filteredContacts.length} matching contact${filteredContacts.length === 1 ? '' : 's'}`}
                  </span>
                  <div className="flex items-center gap-3">
                    {filteredContacts.length > 0 &&
                      composeToInput.trim() &&
                      filteredContacts.length <= 200 && (
                        <button
                          type="button"
                          onClick={() => {
                            addRecipientContacts(filteredContacts);
                            setComposeToInput('');
                          }}
                          className="font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Select all ({filteredContacts.length})
                        </button>
                      )}
                    {composeRecipients.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setComposeRecipients([])}
                        className="font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Full-Height Scrollable Contact List */}
            <div
              className="flex-1 min-h-0 overflow-y-auto bg-white dark:bg-slate-900"
              onScroll={(e) => {
                const el = e.currentTarget;
                if (
                  el.scrollHeight - el.scrollTop - el.clientHeight < 240 &&
                  visibleContactCount < filteredContacts.length
                ) {
                  setVisibleContactCount((c) => Math.min(filteredContacts.length, c + 250));
                }
              }}
            >
              {/* Quick row to add raw typed phone number */}
              {looksLikePhoneInput(composeToInput) && (
                <button
                  type="button"
                  onClick={() => commitTypedRecipients(composeToInput)}
                  className="w-full px-4 py-3 flex items-center gap-3.5 text-left bg-teal-50/70 dark:bg-teal-950/30 border-b border-slate-100 dark:border-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-teal-600 text-white flex items-center justify-center shrink-0">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      Add {normalizeSmsPhone(composeToInput)}
                    </p>
                    <p className="text-xs text-teal-700 dark:text-teal-300">
                      Add this number to recipients
                    </p>
                  </div>
                </button>
              )}

              {SmsService.isNativeAndroid() && status && !status.permissions.readContacts && (
                <div className="m-3 p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 flex items-center justify-between gap-3">
                  <div className="text-xs text-teal-900 dark:text-teal-100">
                    <p className="font-bold">Allow Contacts to browse your phonebook</p>
                    <p className="text-[11px] opacity-80">Contacts stay strictly on your phone.</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = await SmsService.requestPermissions();
                      setStatus(next);
                      if (next.permissions.readContacts) {
                        void handleLoadContacts();
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Allow
                  </button>
                </div>
              )}

              {loadingContacts && contacts.length === 0 ? (
                <div className="py-16 flex flex-col items-center gap-2 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                  <span className="text-xs font-semibold">Loading local contacts...</span>
                </div>
              ) : filteredContacts.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-1.5">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    {composeToInput.trim()
                      ? 'No matching contacts'
                      : SmsService.isNativeAndroid()
                      ? 'No phone contacts found yet'
                      : 'No local Briivu customers or saved contacts yet'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    {composeToInput.trim()
                      ? 'Enter a full phone number above and tap Add or press Enter.'
                      : SmsService.isNativeAndroid()
                      ? 'Type any phone numbers in the To: box above to send.'
                      : 'Add customers in Briivu, save SMS groups, or type numbers in the To: box above.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100/90 dark:divide-slate-800/80">
                  {displayedContacts.map((c) => {
                    const key = smsPhoneKey(c.phone);
                    const isSelected = Boolean(key && selectedRecipientKeys.has(key));
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleRecipientContact(c)}
                        className={`w-full px-4 py-2.5 flex items-center gap-3.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-teal-50/80 dark:bg-teal-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-base font-bold transition-colors ${
                            isSelected
                              ? 'bg-teal-600 text-white'
                              : getContactAvatarColor(c.name || c.phone)
                          }`}
                        >
                          {isSelected ? (
                            <Check className="w-5 h-5" />
                          ) : (
                            getContactAvatarLetter(c.name || c.phone)
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[14.5px] font-semibold text-slate-900 dark:text-slate-100 truncate leading-snug">
                            {c.name}
                          </p>
                          <p className="text-[12.5px] text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
                            {c.phone}
                          </p>
                        </div>
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full bg-teal-600/10 text-teal-700 dark:text-teal-300 text-[10.5px] font-bold shrink-0">
                            Added
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {visibleContactCount < filteredContacts.length && (
                    <div className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleContactCount((c) => Math.min(filteredContacts.length, c + 250))
                        }
                        className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-teal-700 dark:text-teal-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Show more ({filteredContacts.length - visibleContactCount} remaining)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Compact Docked Bottom Message Composer */}
            <form
              onSubmit={handleSendNewMessage}
              className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-2.5 sm:p-3 space-y-1.5 shadow-[0_-4px_16px_rgba(15,23,42,0.05)]"
            >
              {subscriptions.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] px-0.5">
                  <span className="text-slate-500 font-semibold">SIM:</span>
                  {subscriptions.map((sub) => (
                    <button
                      key={sub.subscriptionId}
                      type="button"
                      onClick={() => setSelectedSubId(sub.subscriptionId)}
                      className={`px-2 py-0.5 rounded-lg border font-semibold cursor-pointer ${
                        selectedSubId === sub.subscriptionId
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sub.displayName || `SIM ${sub.slotIndex + 1}`}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-end gap-2">
                <textarea
                  ref={composeBodyRef}
                  rows={1}
                  value={composeBody}
                  onChange={(e) => {
                    setComposeBody(e.target.value);
                    const el = e.currentTarget;
                    el.style.height = 'auto';
                    el.style.height = `${Math.min(128, el.scrollHeight)}px`;
                  }}
                  placeholder={
                    totalPendingRecipients > 1
                      ? `Type SMS for ${totalPendingRecipients} recipients...`
                      : 'Type your SMS message...'
                  }
                  className="flex-1 resize-none max-h-32 min-h-[42px] px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500/40"
                />
                <button
                  type="submit"
                  disabled={sending || totalPendingRecipients === 0 || !composeBody.trim()}
                  aria-label="Send SMS"
                  className="relative w-11 h-11 rounded-full bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0 shadow-md shadow-teal-600/20 cursor-pointer"
                >
                  {sending ? (
                    <Loader2 className="w-4.5 h-4.5 animate-spin" />
                  ) : (
                    <Send className="w-4.5 h-4.5" />
                  )}
                  {!sending && totalPendingRecipients > 1 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                      {totalPendingRecipients}
                    </span>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between text-[10.5px] text-slate-400 px-1">
                <span>
                  {sendProgress
                    ? `Sending ${sendProgress.done} / ${sendProgress.total}...`
                    : composeBody.length > 0
                    ? `${composeStats.chars} chars · ${composeStats.segments} SMS part(s) (${composeStats.encoding})`
                    : totalPendingRecipients > 0
                    ? `Ready to send to ${totalPendingRecipients} recipient${totalPendingRecipients === 1 ? '' : 's'}`
                    : 'Tap contacts or type numbers above'}
                </span>
                <span className="flex items-center gap-1 text-teal-600 dark:text-teal-400 font-semibold">
                  <Lock className="w-2.5 h-2.5" /> Local only
                </span>
              </div>
            </form>
          </div>
        )}
      </main>

      {/* Floating New SMS Button on List View */}
      {view === 'list' && (
        <button
          type="button"
          onClick={() => {
            setComposeRecipients([]);
            setComposeToInput('');
            setComposeBody('');
            setView('compose');
          }}
          aria-label="New SMS"
          className={`fixed right-4 sm:right-6 h-12 px-4 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white shadow-xl shadow-teal-600/30 flex items-center gap-2 text-xs font-extrabold active:scale-95 transition-transform cursor-pointer ${
            standalone ? 'bottom-6 z-30' : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-50'
          }`}
        >
          <MessageSquarePlus className="w-5 h-5" />
          <span>New SMS</span>
        </button>
      )}

      {/* Delete Conversation Modal */}
      <ConfirmActionModal
        open={Boolean(deleteConfirmThread)}
        title="Delete conversation?"
        message={
          deleteConfirmThread
            ? `This removes all messages with ${deleteConfirmThread.displayName} from this ${
                SmsService.isNativeAndroid() ? 'phone' : 'browser'
              }. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        onCancel={() => setDeleteConfirmThread(null)}
        onConfirm={() => void handleConfirmDeleteThread()}
      />

      {/* Delete Single Message Modal */}
      <ConfirmActionModal
        open={Boolean(deleteConfirmMessage)}
        title="Delete message?"
        message={`This removes this message from your ${
          SmsService.isNativeAndroid() ? 'phone' : 'browser'
        }. This cannot be undone.`}
        confirmLabel="Delete"
        onCancel={() => setDeleteConfirmMessage(null)}
        onConfirm={() => {
          if (!deleteConfirmMessage) return;
          const id = deleteConfirmMessage.id;
          setDeleteConfirmMessage(null);
          void handleDeleteMessage(id);
        }}
      />
    </div>
  );
};
