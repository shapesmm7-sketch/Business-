import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  Copy,
  Edit3,
  Eye,
  FileText,
  History,
  ImagePlus,
  LayoutGrid,
  LayoutTemplate,
  Link2,
  Loader2,
  Newspaper,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  BusinessProfile,
  Customer,
  SocialAccountConnection,
} from '../../types';
import {
  BUILT_IN_NEWSLETTER_LAYOUTS,
  GmailCampaignLog,
  GmailContact,
  GmailEmailGroup,
  GmailEmailTemplate,
  GmailMarketingService,
  GmailNewsletter,
  GmailSocialLink,
  NEWSLETTER_THEME_COLORS,
  NewsletterBlock,
  NewsletterBlockType,
  NewsletterHeaderStyle,
  NewsletterStarterLayout,
  buildNewsletterEmailContent,
  compressImageFileForEmail,
  isValidEmail,
  normalizeEmailHref,
  parseBulkEmails,
  prepareNewsletterInlineImages,
} from '../../services/gmailMarketingService';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { GmailPreviewModal } from './GmailPreviewModal';
import { GmailSocialFooterEditor } from './GmailSocialFooterEditor';
import { GmailGroupsTab } from './GmailGroupsTab';
import { EmailRichTextEditor } from './EmailRichTextEditor';

type NewsletterPage = 'list' | 'builder' | 'layouts' | 'subscribers' | 'sent';

interface GmailNewslettersWorkspaceProps {
  business: BusinessProfile;
  isConnected: boolean;
  senderEmail?: string;
  contacts: GmailContact[];
  groupsMeta: GmailEmailGroup[];
  groups: string[];
  customers: Customer[];
  socialLinks: GmailSocialLink[];
  connectedSocialAccounts: SocialAccountConnection[];
  sentLog: GmailCampaignLog[];
  onContactsChange: (contacts: GmailContact[]) => void;
  onGroupsChange: (groups: GmailEmailGroup[]) => void;
  onSocialLinksChange: (links: GmailSocialLink[]) => void;
  onSentLogRefresh: () => void;
  onRefreshStatus: () => Promise<void>;
  onSentComplete: (ok: boolean, title: string, message: string) => void;
  onScheduleNewsletter: (template: GmailEmailTemplate) => void;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-rose-500/40';
const labelCls = 'block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1';
const primaryBtnCls =
  'px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';
const secondaryBtnCls =
  'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';

function makeBlockId(prefix = 'blk'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function cloneBlocks(blocks: NewsletterBlock[]): NewsletterBlock[] {
  return blocks.map((b) => ({
    ...b,
    id: makeBlockId(b.type),
    items: b.items ? b.items.map((it) => ({ ...it, id: makeBlockId('item') })) : undefined,
  }));
}

function createDraftFromLayout(layout: NewsletterStarterLayout): GmailNewsletter {
  return {
    id: '',
    name: layout.name === 'Blank Newsletter' ? 'Untitled Newsletter' : `${layout.name}`,
    subject: layout.subject,
    preheader: layout.preheader,
    themeColor: layout.themeColor,
    headerStyle: layout.headerStyle,
    headline: layout.headline,
    intro: layout.intro,
    heroImageUrl: undefined,
    blocks: cloneBlocks(layout.blocks),
    status: 'draft',
    updatedAt: new Date().toISOString(),
  };
}

export const GmailNewslettersWorkspace: React.FC<GmailNewslettersWorkspaceProps> = ({
  business,
  isConnected,
  senderEmail,
  contacts,
  groupsMeta,
  groups,
  customers,
  socialLinks,
  connectedSocialAccounts,
  sentLog,
  onContactsChange,
  onGroupsChange,
  onSocialLinksChange,
  onSentLogRefresh,
  onRefreshStatus,
  onSentComplete,
  onScheduleNewsletter,
  onBanner,
}) => {
  const [page, setPage] = useState<NewsletterPage>('list');
  const [newsletters, setNewsletters] = useState<GmailNewsletter[]>(() =>
    GmailMarketingService.loadNewsletters()
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Builder state
  const [draft, setDraft] = useState<GmailNewsletter>(() =>
    createDraftFromLayout(BUILT_IN_NEWSLETTER_LAYOUTS[0])
  );
  const [recipientMode, setRecipientMode] = useState<'all' | 'group' | 'custom'>('all');
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [extraEmailsRaw, setExtraEmailsRaw] = useState('');

  // Image upload refs (hero or specific section block)
  const heroFileRef = useRef<HTMLInputElement | null>(null);
  const sectionFileRef = useRef<HTMLInputElement | null>(null);
  const [uploadingSectionId, setUploadingSectionId] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  // Modals & send state
  const [previewModal, setPreviewModal] = useState<{ title: string; subject: string; html: string } | null>(
    null
  );
  const [pendingDelete, setPendingDelete] = useState<GmailNewsletter | null>(null);
  const [pendingDeleteSent, setPendingDeleteSent] = useState<GmailCampaignLog | null>(null);
  const [confirmClearAllSent, setConfirmClearAllSent] = useState(false);
  const [pendingSend, setPendingSend] = useState<{
    title: string;
    message: string;
    run: () => Promise<void>;
  } | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState<{ sent: number; total: number } | null>(null);

  const newsletterSentLog = useMemo(
    () => sentLog.filter((e) => e.type === 'newsletter'),
    [sentLog]
  );

  const filteredNewsletters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return newsletters;
    return newsletters.filter((n) =>
      `${n.name} ${n.subject} ${n.headline}`.toLowerCase().includes(q)
    );
  }, [newsletters, searchQuery]);

  const parsedExtraEmails = useMemo(() => parseBulkEmails(extraEmailsRaw), [extraEmailsRaw]);

  const resolvedRecipients = useMemo(() => {
    const customerNameByEmail = new Map<string, string>();
    for (const c of customers) {
      const em = String(c.email || '').trim().toLowerCase();
      if (em && c.name?.trim()) customerNameByEmail.set(em, c.name.trim());
    }
    const map = new Map<string, { email: string; name?: string }>();
    const add = (email: string, name?: string) => {
      const clean = email.trim().toLowerCase();
      if (!isValidEmail(clean) || map.has(clean)) return;
      map.set(clean, { email: clean, name: name?.trim() || customerNameByEmail.get(clean) || undefined });
    };
    if (recipientMode === 'all') {
      contacts.forEach((c) => add(c.email, c.name));
    } else if (recipientMode === 'group') {
      const groupSet = new Set(selectedGroups.map((g) => g.toLowerCase()));
      if (groupSet.size > 0) {
        contacts
          .filter((c) => groupSet.has((c.group || 'General').trim().toLowerCase()))
          .forEach((c) => add(c.email, c.name));
      }
    }
    parsedExtraEmails.valid.forEach((p) => add(p.email, p.name));
    return Array.from(map.values());
  }, [recipientMode, selectedGroups, contacts, customers, parsedExtraEmails]);

  useEffect(() => {
    if (!isConnected || page !== 'subscribers') return;
    let cancelled = false;
    void GmailMarketingService.syncUnsubscribes().then(({ contacts: nextContacts, removedEmails }) => {
      if (!cancelled && removedEmails.length > 0) {
        onContactsChange(nextContacts);
        onBanner(
          'info',
          `Removed ${removedEmails.length} unsubscribed email${removedEmails.length === 1 ? '' : 's'} from your group list.`
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isConnected, page]);

  const builderPreview = useMemo(
    () =>
      buildNewsletterEmailContent({
        business,
        newsletter: draft,
        socialLinks,
        senderEmail,
      }),
    [business, draft, socialLinks, senderEmail]
  );

  // Draft block helpers
  const updateBlock = (blockId: string, patch: Partial<NewsletterBlock>) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
    }));
  };

  const addBlock = (type: NewsletterBlockType) => {
    const secCount = draft.blocks.filter((b) => b.type === 'section').length + 1;
    let newBlock: NewsletterBlock;
    if (type === 'highlight') {
      newBlock = {
        id: makeBlockId('hl'),
        type: 'highlight',
        badge: 'HIGHLIGHT',
        heading: 'Key Takeaway or Special Note',
        body: 'Write an important announcement, tip, or promo code here.',
      };
    } else if (type === 'grid') {
      newBlock = {
        id: makeBlockId('grid'),
        type: 'grid',
        heading: 'Featured Highlights & Links',
        items: [
          {
            id: makeBlockId('item'),
            title: 'Highlight #1',
            description: 'Short summary for your readers.',
            linkLabel: 'Learn More',
            linkUrl: 'https://',
          },
          {
            id: makeBlockId('item'),
            title: 'Highlight #2',
            description: 'Another quick update or featured offer.',
            linkLabel: 'See Details',
            linkUrl: 'https://',
          },
        ],
      };
    } else if (type === 'cta') {
      newBlock = {
        id: makeBlockId('cta'),
        type: 'cta',
        buttonLabel: 'Visit Store',
        buttonUrl: business.website || 'https://',
      };
    } else if (type === 'divider') {
      newBlock = { id: makeBlockId('div'), type: 'divider' };
    } else {
      newBlock = {
        id: makeBlockId('sec'),
        type: 'section',
        heading: `Section ${secCount}`,
        body: 'Write your section content here...',
      };
    }
    setDraft((prev) => ({ ...prev, blocks: [...prev.blocks, newBlock] }));
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.blocks.length) return;
    setDraft((prev) => {
      const next = [...prev.blocks];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, blocks: next };
    });
  };

  const duplicateBlock = (idx: number) => {
    const src = draft.blocks[idx];
    if (!src) return;
    const copy = cloneBlocks([src])[0];
    setDraft((prev) => {
      const next = [...prev.blocks];
      next.splice(idx + 1, 0, copy);
      return { ...prev, blocks: next };
    });
  };

  const removeBlock = (blockId: string) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== blockId),
    }));
  };

  const handleSaveDraft = (silent = false): GmailNewsletter => {
    const updatedList = GmailMarketingService.upsertNewsletter({
      id: draft.id || undefined,
      name: draft.name.trim() || draft.headline.trim() || 'Untitled Newsletter',
      subject: draft.subject.trim(),
      preheader: draft.preheader?.trim() || undefined,
      themeColor: draft.themeColor,
      headerStyle: draft.headerStyle,
      headline: draft.headline,
      intro: draft.intro,
      introBackgroundColor: draft.introBackgroundColor,
      heroImageUrl: draft.heroImageUrl,
      blocks: draft.blocks,
      status: draft.status || 'draft',
      lastSentAt: draft.lastSentAt,
    });
    setNewsletters(updatedList);
    const saved = draft.id
      ? updatedList.find((n) => n.id === draft.id) || updatedList[0]
      : updatedList[0];
    if (saved) setDraft(saved);
    if (!silent) {
      onBanner('success', `Saved newsletter "${saved?.name || draft.name}".`);
    }
    return saved || draft;
  };

  const handleStartFromLayout = (layout: NewsletterStarterLayout) => {
    setDraft(createDraftFromLayout(layout));
    setPage('builder');
    onBanner('info', `Started newsletter from "${layout.name}".`);
  };

  const handleHeroImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProcessingImage(true);
    try {
      const processed = await compressImageFileForEmail(file);
      setDraft((prev) => ({ ...prev, heroImageUrl: processed.dataUrl }));
      onBanner('success', `Hero image "${processed.filename}" added.`);
    } catch (err: any) {
      onBanner('error', err?.message || 'Could not process selected image.');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleSectionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = uploadingSectionId;
    e.target.value = '';
    setUploadingSectionId(null);
    if (!file || !targetId) return;
    setIsProcessingImage(true);
    try {
      const processed = await compressImageFileForEmail(file);
      updateBlock(targetId, { imageUrl: processed.dataUrl });
      onBanner('success', `Section image "${processed.filename}" added.`);
    } catch (err: any) {
      onBanner('error', err?.message || 'Could not process selected image.');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleRequestSendNewsletter = () => {
    if (!isConnected) {
      onBanner('error', 'Connect your Gmail account under Account first.');
      return;
    }
    if (resolvedRecipients.length === 0) {
      onBanner('error', 'Select subscribers/groups or paste at least one email address.');
      return;
    }
    if (!draft.subject.trim() && !draft.headline.trim()) {
      onBanner('error', 'Enter a subject line or headline before sending.');
      return;
    }

    for (const block of draft.blocks) {
      if (block.buttonUrl?.trim() && !normalizeEmailHref(block.buttonUrl)) {
        onBanner('error', 'Please enter a valid button link URL (for example: https://briivu.com).');
        return;
      }
      for (const item of block.items || []) {
        if (item.linkUrl?.trim() && !normalizeEmailHref(item.linkUrl)) {
          onBanner('error', 'Please enter a valid card link URL (for example: https://briivu.com).');
          return;
        }
      }
    }

    const savedDraft = handleSaveDraft(true);
    const prepared = prepareNewsletterInlineImages({
      heroImageUrl: savedDraft.heroImageUrl,
      blocks: savedDraft.blocks,
    });
    const built = buildNewsletterEmailContent({
      business,
      newsletter: {
        ...savedDraft,
        heroImageUrl: prepared.heroImageUrl,
        blocks: prepared.blocks,
      },
      socialLinks,
      senderEmail,
      unsubscribeUrl: '{{UNSUBSCRIBE_URL}}',
    });

    setPendingSend({
      title: `Send Newsletter to ${resolvedRecipients.length} subscriber${
        resolvedRecipients.length === 1 ? '' : 's'
      }?`,
      message: `Subject: "${built.subject}". Each subscriber receives an individual copy from your connected Gmail (${senderEmail || 'Gmail'}) with a working Unsubscribe button at the bottom.`,
      run: async () => {
        setIsSending(true);
        setSendProgress({ sent: 0, total: resolvedRecipients.length });
        try {
          const res = await GmailMarketingService.sendBulkWithProgress({
            type: 'newsletter',
            recipients: resolvedRecipients,
            subject: built.subject,
            body: built.text,
            htmlBody: built.html,
            attachments: prepared.attachments.length > 0 ? prepared.attachments : undefined,
            replyTo: senderEmail || undefined,
            meta: {
              newsletterId: savedDraft.id || undefined,
              newsletterName:
                savedDraft.name?.trim() || savedDraft.headline?.trim() || business.name || 'Newsletter',
            },
            onProgress: (sent, total) => setSendProgress({ sent, total }),
          });
          onSentLogRefresh();
          if (res.skippedUnsubscribed && res.skippedUnsubscribed.length > 0) {
            onContactsChange(GmailMarketingService.loadContacts());
          }
          if (res.ok) {
            const updated = GmailMarketingService.upsertNewsletter({
              ...savedDraft,
              id: savedDraft.id || undefined,
              status: 'sent',
              lastSentAt: new Date().toISOString(),
            });
            setNewsletters(updated);
            const refreshed = updated.find((n) => n.id === savedDraft.id) || updated[0];
            if (refreshed) setDraft(refreshed);
            void onRefreshStatus();
            const skippedNote =
              res.skippedUnsubscribed && res.skippedUnsubscribed.length > 0
                ? ` (${res.skippedUnsubscribed.length} unsubscribed address${
                    res.skippedUnsubscribed.length === 1 ? '' : 'es'
                  } skipped and removed from groups.)`
                : '';
            onSentComplete(
              true,
              'Newsletter Sent Successfully!',
              `Sent "${built.subject}" to ${res.sentCount} of ${resolvedRecipients.length} subscriber${
                resolvedRecipients.length === 1 ? '' : 's'
              } via Gmail.${skippedNote}`
            );
          } else {
            onSentComplete(
              false,
              'Could Not Send Newsletter',
              res.error || 'Failed to send newsletter via Gmail.'
            );
          }
        } catch (err: any) {
          onSentComplete(
            false,
            'Could Not Send Newsletter',
            String(err?.message || 'Failed to send newsletter via Gmail.')
          );
        } finally {
          setIsSending(false);
          setSendProgress(null);
        }
      },
    });
  };

  const handleScheduleCurrent = () => {
    const built = builderPreview;
    onScheduleNewsletter({
      id: `nl-${draft.id || Date.now()}`,
      name: draft.name || draft.headline || 'Newsletter',
      category: 'custom',
      subject: built.subject,
      body: built.text,
      imageUrl:
        draft.heroImageUrl && /^https?:\/\//i.test(draft.heroImageUrl)
          ? draft.heroImageUrl
          : undefined,
      updatedAt: new Date().toISOString(),
    });
  };

  const navItems: Array<{ id: NewsletterPage; label: string; icon: React.ComponentType<any> }> = [
    { id: 'list', label: `Campaigns (${newsletters.length})`, icon: Newspaper },
    { id: 'builder', label: 'Builder', icon: Edit3 },
    { id: 'layouts', label: `Layouts (${BUILT_IN_NEWSLETTER_LAYOUTS.length})`, icon: LayoutGrid },
    { id: 'subscribers', label: `Subscribers (${contacts.length})`, icon: Users },
    { id: 'sent', label: `Sent (${newsletterSentLog.length})`, icon: History },
  ];

  return (
    <div className="space-y-4">
      <input
        ref={heroFileRef}
        type="file"
        accept="image/*"
        onChange={handleHeroImageUpload}
        className="hidden"
      />
      <input
        ref={sectionFileRef}
        type="file"
        accept="image/*"
        onChange={handleSectionImageUpload}
        className="hidden"
      />

      {/* Newsletter Studio Sub-Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPage(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 border cursor-pointer transition shrink-0 ${
                active
                  ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {isSending && sendProgress && (
        <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
            <span className="flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Sending newsletter...
            </span>
            <span className="tabular-nums">
              {sendProgress.sent} / {sendProgress.total}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-sky-200/70 dark:bg-sky-900 overflow-hidden">
            <div
              className="h-full bg-sky-600 transition-all"
              style={{
                width: `${Math.round((sendProgress.sent / Math.max(1, sendProgress.total)) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* PAGE 1: CAMPAIGNS LIST */}
      {page === 'list' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Newsletter Campaigns
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Create multi-section newsletters with headlines, stories, highlights, images &amp; action buttons.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage('layouts')}
                  className={secondaryBtnCls}
                >
                  <LayoutTemplate className="w-3.5 h-3.5" />
                  <span>Browse Layouts</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStartFromLayout(BUILT_IN_NEWSLETTER_LAYOUTS[0])}
                  className={primaryBtnCls}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Newsletter</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-[10px] font-bold uppercase text-slate-400">Saved</div>
                <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">
                  {newsletters.length}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-[10px] font-bold uppercase text-slate-400">Drafts</div>
                <div className="text-base font-black text-amber-600 dark:text-amber-400 tabular-nums">
                  {newsletters.filter((n) => n.status !== 'sent').length}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div className="text-[10px] font-bold uppercase text-slate-400">Subscribers</div>
                <div className="text-base font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {contacts.length}
                </div>
              </div>
            </div>

            {newsletters.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search newsletters by title or subject..."
                  className={`${inputCls} pl-8`}
                />
              </div>
            )}
          </div>

          {newsletters.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="text-center py-2">
                <Newspaper className="w-8 h-8 text-rose-500 mx-auto mb-1.5" />
                <h4 className="text-xs font-black text-slate-900 dark:text-white">
                  Pick a Starter Newsletter Layout to Begin
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Every layout supports Headline + Section 1 + Section 2 + unlimited extra sections.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {BUILT_IN_NEWSLETTER_LAYOUTS.slice(0, 4).map((layout) => (
                  <div
                    key={layout.layoutId}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: layout.themeColor }}
                        />
                        <span className="text-xs font-black text-slate-900 dark:text-white">
                          {layout.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">{layout.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartFromLayout(layout)}
                      className={`${primaryBtnCls} w-full`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Use This Layout</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredNewsletters.map((nl) => {
                const built = buildNewsletterEmailContent({
                  business,
                  newsletter: nl,
                  socialLinks,
                  senderEmail,
                });
                return (
                  <div
                    key={nl.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span
                          className="w-3 h-3 rounded-full mt-1 shrink-0"
                          style={{ backgroundColor: nl.themeColor || '#0E6A33' }}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {nl.name}
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                nl.status === 'sent'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                              }`}
                            >
                              {nl.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                            Subject: {nl.subject || nl.headline || 'Untitled'}
                          </div>
                          <div className="text-[10.5px] text-slate-400 mt-0.5">
                            {nl.blocks.length} section{nl.blocks.length === 1 ? '' : 's'} · Updated{' '}
                            {new Date(nl.updatedAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(nl);
                          setPage('builder');
                        }}
                        className={primaryBtnCls}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Open Builder</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewModal({
                            title: `Newsletter Preview — ${nl.name}`,
                            subject: built.subject,
                            html: built.html,
                          })
                        }
                        className={secondaryBtnCls}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft({
                            ...nl,
                            id: '',
                            name: `${nl.name} (Copy)`,
                            status: 'draft',
                            lastSentAt: undefined,
                            blocks: cloneBlocks(nl.blocks),
                          });
                          setPage('builder');
                          onBanner('info', `Duplicated "${nl.name}" into Builder.`);
                        }}
                        className={secondaryBtnCls}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(nl)}
                        className="px-2.5 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* PAGE 2: MULTI-SECTION NEWSLETTER BUILDER */}
      {page === 'builder' && (
        <div className="space-y-4">
          {/* Top Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Newsletter Builder
                </h3>
                <p className="text-[11px] text-slate-500">
                  Design multi-section newsletters with Headline, Section 1, Section 2, highlights, grids &amp; buttons.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage('layouts')}
                  className={secondaryBtnCls}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Change Layout</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveDraft(false)}
                  className={secondaryBtnCls}
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Save Draft</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPreviewModal({
                      title: 'Newsletter Live Preview',
                      subject: builderPreview.subject,
                      html: builderPreview.html,
                    })
                  }
                  className={secondaryBtnCls}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview</span>
                </button>
              </div>
            </div>

            {/* Campaign Setup */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className={labelCls}>Newsletter Name</label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. December Digest"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Email Subject *</label>
                <input
                  type="text"
                  value={draft.subject}
                  onChange={(e) => setDraft((p) => ({ ...p, subject: e.target.value }))}
                  placeholder="Monthly News & Offers"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Preheader Text (Optional)</label>
                <input
                  type="text"
                  value={draft.preheader || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, preheader: e.target.value }))}
                  placeholder="Short inbox preview snippet"
                  className={inputCls}
                />
              </div>
            </div>

            {/* Header Style & Theme Color */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className={labelCls}>Header Style</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'banner', label: 'Color Banner' },
                      { id: 'minimal', label: 'Minimal Light' },
                      { id: 'dark', label: 'Dark Header' },
                    ] as Array<{ id: NewsletterHeaderStyle; label: string }>
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, headerStyle: st.id }))}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                        draft.headerStyle === st.id
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelCls}>Brand Accent Color</label>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {NEWSLETTER_THEME_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      onClick={() => setDraft((p) => ({ ...p, themeColor: c.hex }))}
                      className={`w-7 h-7 rounded-full cursor-pointer transition flex items-center justify-center ${
                        draft.themeColor === c.hex
                          ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      aria-label={c.label}
                    >
                      {draft.themeColor === c.hex && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Hero / Headline Section */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-rose-600">
                Headline &amp; Opening Intro
              </span>
            </div>

            <div>
              <label className={labelCls}>Main Headline *</label>
              <input
                type="text"
                value={draft.headline}
                onChange={(e) => setDraft((p) => ({ ...p, headline: e.target.value }))}
                placeholder="Newsletter Headline"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>
                Opening Intro (Optional · greeting added automatically)
              </label>
              <EmailRichTextEditor
                value={draft.intro}
                onChange={(html) => setDraft((p) => ({ ...p, intro: html }))}
                greetingPrefix="Hello {name},"
                backgroundColor={draft.introBackgroundColor || ''}
                onBackgroundColorChange={(color) =>
                  setDraft((p) => ({ ...p, introBackgroundColor: color || undefined }))
                }
                minHeight="96px"
                placeholder="Welcome to this edition of our newsletter..."
              />
            </div>

            {/* Hero Image */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Hero Banner Image (Optional)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isProcessingImage}
                    onClick={() => heroFileRef.current?.click()}
                    className={secondaryBtnCls}
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-rose-600" />
                    <span>Upload Image</span>
                  </button>
                  {draft.heroImageUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, heroImageUrl: undefined }))}
                      className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-[11px] font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              {draft.heroImageUrl && draft.heroImageUrl.startsWith('data:image/') ? (
                <img
                  src={draft.heroImageUrl}
                  alt="Hero banner preview"
                  className="max-h-40 rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                />
              ) : (
                <input
                  type="url"
                  value={draft.heroImageUrl || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, heroImageUrl: e.target.value }))}
                  placeholder="Or paste image URL (https://...)"
                  className={inputCls}
                />
              )}
            </div>
          </div>

          {/* Multi-Section Content Blocks */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Newsletter Sections ({draft.blocks.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Add Section 1, Section 2, highlight boxes, link grids &amp; buttons.
              </span>
            </div>

            {draft.blocks.map((block, idx) => {
              const sectionNum =
                block.type === 'section'
                  ? draft.blocks.slice(0, idx + 1).filter((b) => b.type === 'section').length
                  : null;
              const blockTitle =
                block.type === 'section'
                  ? `Section ${sectionNum}`
                  : block.type === 'highlight'
                  ? 'Highlight Callout Box'
                  : block.type === 'grid'
                  ? 'Highlights / Links Grid'
                  : block.type === 'cta'
                  ? 'Action Button'
                  : 'Section Divider';

              return (
                <div
                  key={block.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-black text-slate-900 dark:text-white">
                      {blockTitle}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveBlock(idx, -1)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.blocks.length - 1}
                        onClick={() => moveBlock(idx, 1)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateBlock(idx)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Duplicate section"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBlock(block.id)}
                        className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 cursor-pointer"
                        title="Remove section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {block.type === 'section' && (
                    <div className="space-y-2.5">
                      <div>
                        <label className={labelCls}>Section Heading</label>
                        <input
                          type="text"
                          value={block.heading || ''}
                          onChange={(e) => updateBlock(block.id, { heading: e.target.value })}
                          placeholder={`Section ${sectionNum} Heading`}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Section Content</label>
                        <EmailRichTextEditor
                          value={block.body || ''}
                          onChange={(html) => updateBlock(block.id, { body: html })}
                          backgroundColor={block.backgroundColor || ''}
                          onBackgroundColorChange={(color) =>
                            updateBlock(block.id, { backgroundColor: color || undefined })
                          }
                          minHeight="110px"
                          placeholder="Write your section story or update..."
                        />
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            Section Image (Optional)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isProcessingImage}
                              onClick={() => {
                                setUploadingSectionId(block.id);
                                sectionFileRef.current?.click();
                              }}
                              className={`${secondaryBtnCls} py-1 px-2.5 text-[11px]`}
                            >
                              <ImagePlus className="w-3 h-3 text-rose-600" />
                              <span>Upload</span>
                            </button>
                            {block.imageUrl && (
                              <button
                                type="button"
                                onClick={() => updateBlock(block.id, { imageUrl: undefined })}
                                className="text-[11px] font-bold text-red-600 cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                        {block.imageUrl && block.imageUrl.startsWith('data:image/') ? (
                          <img
                            src={block.imageUrl}
                            alt="Section preview"
                            className="max-h-32 rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                          />
                        ) : (
                          <input
                            type="url"
                            value={block.imageUrl || ''}
                            onChange={(e) => updateBlock(block.id, { imageUrl: e.target.value })}
                            placeholder="Or paste image URL (https://...)"
                            className={inputCls}
                          />
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelCls}>Button Label (Optional)</label>
                          <input
                            type="text"
                            value={block.buttonLabel || ''}
                            onChange={(e) => updateBlock(block.id, { buttonLabel: e.target.value })}
                            placeholder="Read More"
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Button Link (Optional)</label>
                          <input
                            type="url"
                            value={block.buttonUrl || ''}
                            onChange={(e) => updateBlock(block.id, { buttonUrl: e.target.value })}
                            placeholder="https://..."
                            className={inputCls}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {block.type === 'highlight' && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelCls}>Badge Label (Optional)</label>
                          <input
                            type="text"
                            value={block.badge || ''}
                            onChange={(e) => updateBlock(block.id, { badge: e.target.value })}
                            placeholder="PRO TIP / LIMITED OFFER"
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Highlight Heading</label>
                          <input
                            type="text"
                            value={block.heading || ''}
                            onChange={(e) => updateBlock(block.id, { heading: e.target.value })}
                            placeholder="Important Callout"
                            className={inputCls}
                          />
                        </div>
                      </div>
                      <div>
                        <label className={labelCls}>Highlight Text</label>
                        <EmailRichTextEditor
                          value={block.body || ''}
                          onChange={(html) => updateBlock(block.id, { body: html })}
                          backgroundColor={block.backgroundColor || ''}
                          onBackgroundColorChange={(color) =>
                            updateBlock(block.id, { backgroundColor: color || undefined })
                          }
                          minHeight="90px"
                          placeholder="Key details..."
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelCls}>Button Label (Optional)</label>
                          <input
                            type="text"
                            value={block.buttonLabel || ''}
                            onChange={(e) => updateBlock(block.id, { buttonLabel: e.target.value })}
                            placeholder="Claim Now"
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Button Link (Optional)</label>
                          <input
                            type="url"
                            value={block.buttonUrl || ''}
                            onChange={(e) => updateBlock(block.id, { buttonUrl: e.target.value })}
                            placeholder="https://..."
                            className={inputCls}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {block.type === 'grid' && (
                    <div className="space-y-2.5">
                      <div>
                        <label className={labelCls}>Grid Heading</label>
                        <input
                          type="text"
                          value={block.heading || ''}
                          onChange={(e) => updateBlock(block.id, { heading: e.target.value })}
                          placeholder="This Week's Highlights"
                          className={inputCls}
                        />
                      </div>
                      <div className="space-y-2">
                        {(block.items || []).map((item, itemIdx) => (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                Card #{itemIdx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, {
                                    items: (block.items || []).filter((it) => it.id !== item.id),
                                  })
                                }
                                className="text-[11px] font-bold text-red-600 cursor-pointer"
                              >
                                Remove Card
                              </button>
                            </div>
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  items: (block.items || []).map((it) =>
                                    it.id === item.id ? { ...it, title: e.target.value } : it
                                  ),
                                })
                              }
                              placeholder="Card Title"
                              className={inputCls}
                            />
                            <textarea
                              rows={2}
                              value={item.description}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  items: (block.items || []).map((it) =>
                                    it.id === item.id ? { ...it, description: e.target.value } : it
                                  ),
                                })
                              }
                              placeholder="Short description..."
                              className={inputCls}
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={item.linkLabel || ''}
                                onChange={(e) =>
                                  updateBlock(block.id, {
                                    items: (block.items || []).map((it) =>
                                      it.id === item.id ? { ...it, linkLabel: e.target.value } : it
                                    ),
                                  })
                                }
                                placeholder="Link Text"
                                className={inputCls}
                              />
                              <input
                                type="url"
                                value={item.linkUrl || ''}
                                onChange={(e) =>
                                  updateBlock(block.id, {
                                    items: (block.items || []).map((it) =>
                                      it.id === item.id ? { ...it, linkUrl: e.target.value } : it
                                    ),
                                  })
                                }
                                placeholder="https://..."
                                className={inputCls}
                              />
                            </div>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(block.id, {
                              items: [
                                ...(block.items || []),
                                {
                                  id: makeBlockId('item'),
                                  title: 'New Highlight',
                                  description: 'Short summary...',
                                  linkLabel: 'Open Link',
                                  linkUrl: 'https://',
                                },
                              ],
                            })
                          }
                          className={secondaryBtnCls}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Card</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {block.type === 'cta' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className={labelCls}>Button Text</label>
                        <input
                          type="text"
                          value={block.buttonLabel || ''}
                          onChange={(e) => updateBlock(block.id, { buttonLabel: e.target.value })}
                          placeholder="Visit Our Store"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Button Link</label>
                        <input
                          type="url"
                          value={block.buttonUrl || ''}
                          onChange={(e) => updateBlock(block.id, { buttonUrl: e.target.value })}
                          placeholder="https://..."
                          className={inputCls}
                        />
                      </div>
                    </div>
                  )}

                  {block.type === 'divider' && (
                    <div className="py-2 text-center text-[11px] font-semibold text-slate-400">
                      — Horizontal Section Divider Line —
                    </div>
                  )}
                </div>
              );
            })}

            {/* Add Block Toolbar */}
            <div className="p-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/50 flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => addBlock('section')} className={primaryBtnCls}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Section</span>
              </button>
              <button type="button" onClick={() => addBlock('highlight')} className={secondaryBtnCls}>
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>+ Highlight Box</span>
              </button>
              <button type="button" onClick={() => addBlock('grid')} className={secondaryBtnCls}>
                <LayoutGrid className="w-3.5 h-3.5 text-sky-600" />
                <span>+ Links Grid</span>
              </button>
              <button type="button" onClick={() => addBlock('cta')} className={secondaryBtnCls}>
                <Link2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>+ Action Button</span>
              </button>
              <button type="button" onClick={() => addBlock('divider')} className={secondaryBtnCls}>
                <span>+ Divider</span>
              </button>
            </div>
          </div>

          {/* Subscribers / Recipients Selector */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-rose-600" />
                <span>Newsletter Subscribers</span>
              </span>
              <span className="text-[11px] font-black text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 rounded-md tabular-nums">
                {resolvedRecipients.length} subscriber{resolvedRecipients.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setRecipientMode('all');
                  setSelectedGroups([]);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                  recipientMode === 'all'
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                All Saved ({contacts.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecipientMode('custom');
                  setSelectedGroups([]);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                  recipientMode === 'custom'
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                Paste Only
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                Or select Email Groups (tap as many as you want)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {groups.map((g) => {
                  const count = contacts.filter(
                    (c) => (c.group || 'General').trim().toLowerCase() === g.toLowerCase()
                  ).length;
                  const isSelected =
                    recipientMode === 'group' &&
                    selectedGroups.some((sg) => sg.toLowerCase() === g.toLowerCase());
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        setRecipientMode('group');
                        setSelectedGroups((prev) =>
                          prev.some((sg) => sg.toLowerCase() === g.toLowerCase())
                            ? prev.filter((sg) => sg.toLowerCase() !== g.toLowerCase())
                            : [...prev, g]
                        );
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer transition ${
                        isSelected
                          ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                      <span>{g}</span>
                      <span className="text-[10px] opacity-75 tabular-nums">({count})</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className={labelCls}>
                {recipientMode === 'custom'
                  ? 'Paste subscriber emails (comma or line separated)'
                  : 'Add extra one-time emails (optional)'}
              </label>
              <textarea
                rows={2}
                value={extraEmailsRaw}
                onChange={(e) => setExtraEmailsRaw(e.target.value)}
                placeholder="subscriber@example.com, vip@example.com"
                className={inputCls}
              />
            </div>

            {/* Social Footer inside Newsletter */}
            <GmailSocialFooterEditor
              business={business}
              socialLinks={socialLinks}
              connectedSocialAccounts={connectedSocialAccounts}
              onSocialLinksChange={onSocialLinksChange}
              onBanner={onBanner}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSaveDraft(false)}
                  className={secondaryBtnCls}
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Save Draft</span>
                </button>
                <button
                  type="button"
                  onClick={handleScheduleCurrent}
                  className={secondaryBtnCls}
                >
                  <CalendarClock className="w-3.5 h-3.5 text-sky-600" />
                  <span>Schedule</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPreviewModal({
                      title: 'Newsletter Live Preview',
                      subject: builderPreview.subject,
                      html: builderPreview.html,
                    })
                  }
                  className={secondaryBtnCls}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview</span>
                </button>
              </div>
              <button
                type="button"
                disabled={isSending || !isConnected}
                onClick={handleRequestSendNewsletter}
                className={primaryBtnCls}
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  Send Newsletter ({resolvedRecipients.length})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAGE 3: NEWSLETTER STARTER LAYOUTS */}
      {page === 'layouts' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Newsletter Starter Layouts
            </h3>
            <p className="text-[11px] text-slate-500">
              Choose a multi-section newsletter template, preview how it looks, and customize every section.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BUILT_IN_NEWSLETTER_LAYOUTS.map((layout) => {
              const preview = buildNewsletterEmailContent({
                business,
                newsletter: layout,
                socialLinks,
                senderEmail,
              });
              return (
                <div
                  key={layout.layoutId}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: layout.themeColor }}
                        />
                        <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {layout.name}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0">
                        {layout.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {layout.description}
                    </p>
                    <div className="text-[10.5px] text-slate-400">
                      {layout.blocks.length} section{layout.blocks.length === 1 ? '' : 's'} included
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewModal({
                          title: `Layout Preview — ${layout.name}`,
                          subject: preview.subject,
                          html: preview.html,
                        })
                      }
                      className={secondaryBtnCls}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartFromLayout(layout)}
                      className={`${primaryBtnCls} flex-1`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Use Layout</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PAGE 4: SUBSCRIBERS & LISTS */}
      {page === 'subscribers' && (
        <div className="space-y-3">
          <GmailGroupsTab
            groupsMeta={groupsMeta}
            contacts={contacts}
            customers={customers}
            onGroupsChange={onGroupsChange}
            onContactsChange={onContactsChange}
            onEmailGroup={(groupName) => {
              setRecipientMode('group');
              setSelectedGroups([groupName]);
              setPage('builder');
              onBanner('info', `Newsletter audience set to "${groupName}".`);
            }}
            onBanner={onBanner}
          />
        </div>
      )}

      {/* PAGE 5: SENT NEWSLETTERS */}
      {page === 'sent' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Sent Newsletters
              </h3>
              <p className="text-[11px] text-slate-500">
                View sent newsletter history, preview past editions, duplicate to edit, resend, or delete.
              </p>
            </div>
            {newsletterSentLog.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearAllSent(true)}
                className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
          {newsletterSentLog.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
              No newsletters sent yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {newsletterSentLog.map((entry) => {
                const entryRecipients =
                  entry.recipients && entry.recipients.length > 0
                    ? entry.recipients
                    : entry.previewRecipients.map((email) => ({ email }));
                const handleDuplicateSent = () => {
                  const matched = newsletters.find(
                    (n) =>
                      n.subject.trim().toLowerCase() === entry.subject.trim().toLowerCase() ||
                      n.name.trim().toLowerCase() === entry.subject.trim().toLowerCase()
                  );
                  if (matched) {
                    setDraft({
                      ...matched,
                      id: '',
                      name: `${matched.name} (Copy)`,
                      status: 'draft',
                      lastSentAt: undefined,
                      updatedAt: new Date().toISOString(),
                      blocks: cloneBlocks(matched.blocks),
                    });
                  } else {
                    const fallbackBody = entry.rawBody || entry.bodyText || '';
                    const blocks: NewsletterBlock[] = [];
                    if (entry.ctaLabel || entry.ctaUrl) {
                      blocks.push({
                        id: makeBlockId('cta'),
                        type: 'cta',
                        heading: entry.subject,
                        body: fallbackBody || undefined,
                        buttonLabel: entry.ctaLabel || 'Learn More',
                        buttonUrl: entry.ctaUrl || undefined,
                      });
                    } else if (fallbackBody) {
                      blocks.push({
                        id: makeBlockId('section'),
                        type: 'section',
                        heading: 'Featured Update',
                        body: fallbackBody,
                      });
                    }
                    setDraft({
                      id: '',
                      name: `${entry.subject} (Copy)`,
                      subject: entry.subject,
                      preheader: '',
                      themeColor: NEWSLETTER_THEME_COLORS[0].hex,
                      headerStyle: 'banner',
                      headline: entry.subject,
                      intro: fallbackBody,
                      heroImageUrl: entry.imageUrl || undefined,
                      blocks,
                      status: 'draft',
                      updatedAt: new Date().toISOString(),
                    });
                  }
                  if (entryRecipients.length > 0) {
                    setRecipientMode('custom');
                    setSelectedGroups([]);
                    setExtraEmailsRaw(entryRecipients.map((r) => r.email).join(', '));
                  }
                  setPage('builder');
                  onBanner('info', `Duplicated "${entry.subject}" into Builder.`);
                };
                return (
                  <div
                    key={entry.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white break-words">
                          {entry.subject}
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
                        <div className="text-[10px] text-slate-400">
                          {new Date(entry.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                      {entry.htmlBody && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewModal({
                              title: 'Sent Newsletter Preview',
                              subject: entry.subject,
                              html: entry.htmlBody!,
                            })
                          }
                          className={secondaryBtnCls}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleDuplicateSent}
                        className={secondaryBtnCls}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Duplicate</span>
                      </button>
                      {entryRecipients.length > 0 && entry.htmlBody && (
                        <button
                          type="button"
                          disabled={isSending || !isConnected}
                          onClick={() =>
                            setPendingSend({
                              title: `Resend "${entry.subject}"?`,
                              message: `Resend this newsletter to ${entryRecipients.length} subscriber${
                                entryRecipients.length === 1 ? '' : 's'
                              }?`,
                              run: async () => {
                                setIsSending(true);
                                setSendProgress({ sent: 0, total: entryRecipients.length });
                                try {
                                  const res = await GmailMarketingService.sendBulkWithProgress({
                                    type: 'newsletter',
                                    recipients: entryRecipients,
                                    subject: entry.subject,
                                    body: entry.bodyText || '',
                                    htmlBody: entry.htmlBody,
                                    replyTo: senderEmail || undefined,
                                    onProgress: (sent, total) => setSendProgress({ sent, total }),
                                  });
                                  onSentLogRefresh();
                                  await onRefreshStatus();
                                  onSentComplete(
                                    res.ok,
                                    res.ok ? 'Newsletter Resent!' : 'Could Not Resend Newsletter',
                                    res.ok
                                      ? `Resent "${entry.subject}" to ${res.sentCount} subscribers.`
                                      : res.error || 'Resend failed.'
                                  );
                                } finally {
                                  setIsSending(false);
                                  setSendProgress(null);
                                }
                              },
                            })
                          }
                          className={primaryBtnCls}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Resend</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPendingDeleteSent(entry)}
                        className="px-2.5 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <GmailPreviewModal
        open={Boolean(previewModal)}
        title={previewModal?.title || 'Newsletter Preview'}
        subject={previewModal?.subject}
        html={previewModal?.html || ''}
        onClose={() => setPreviewModal(null)}
      />

      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        title={`Delete newsletter "${pendingDelete?.name}"?`}
        message="This removes the saved newsletter draft from this device."
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          const next = GmailMarketingService.deleteNewsletter(pendingDelete.id);
          setNewsletters(next);
          if (draft.id === pendingDelete.id) {
            setDraft(createDraftFromLayout(BUILT_IN_NEWSLETTER_LAYOUTS[0]));
          }
          setPendingDelete(null);
          onBanner('info', 'Newsletter deleted.');
        }}
      />

      <ConfirmActionModal
        open={Boolean(pendingDeleteSent)}
        title={`Delete sent newsletter "${pendingDeleteSent?.subject || ''}"?`}
        message="This removes this sent newsletter from your Briivu history on this device. Emails already delivered in Gmail are not affected."
        confirmLabel="Delete"
        onCancel={() => setPendingDeleteSent(null)}
        onConfirm={() => {
          if (!pendingDeleteSent) return;
          GmailMarketingService.deleteSentLogEntry(pendingDeleteSent.id);
          onSentLogRefresh();
          setPendingDeleteSent(null);
          onBanner('info', 'Sent newsletter deleted.');
        }}
      />

      <ConfirmActionModal
        open={confirmClearAllSent}
        title={`Clear all ${newsletterSentLog.length} sent newsletter${newsletterSentLog.length === 1 ? '' : 's'}?`}
        message="This clears all sent newsletter history from this device. Your other sent emails and delivered Gmail messages are not affected."
        confirmLabel="Clear All"
        onCancel={() => setConfirmClearAllSent(false)}
        onConfirm={() => {
          GmailMarketingService.clearSentLog('newsletter');
          onSentLogRefresh();
          setConfirmClearAllSent(false);
          onBanner('info', 'All sent newsletters cleared.');
        }}
      />

      <ConfirmActionModal
        open={Boolean(pendingSend)}
        title={pendingSend?.title || 'Send newsletter?'}
        message={pendingSend?.message || ''}
        confirmLabel="Confirm & Send"
        onCancel={() => setPendingSend(null)}
        onConfirm={() => {
          if (!pendingSend) return;
          const run = pendingSend.run;
          setPendingSend(null);
          void run();
        }}
      />
    </div>
  );
};
