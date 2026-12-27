import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  Paperclip,
  RotateCcw,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { BusinessProfile } from '../../types';
import {
  GMAIL_MAX_TOTAL_ATTACHMENT_BYTES,
  GmailAttachmentPayload,
  GmailContact,
  GmailMarketingService,
  buildSimpleMessageEmailContent,
  estimateAttachmentBytes,
  formatAttachmentSize,
  parseBulkEmails,
  readFileAsEmailAttachment,
} from '../../services/gmailMarketingService';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { GmailPreviewModal } from './GmailPreviewModal';

interface GmailMessageComposerProps {
  business: BusinessProfile;
  isConnected: boolean;
  senderEmail?: string;
  contacts: GmailContact[];
  onSentComplete: (ok: boolean, title: string, message: string) => void;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-rose-500/40';
const labelCls = 'block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1';
const primaryBtnCls =
  'px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';
const secondaryBtnCls =
  'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';

export const GmailMessageComposer: React.FC<GmailMessageComposerProps> = ({
  business,
  isConnected,
  senderEmail,
  contacts,
  onSentComplete,
  onBanner,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [toRaw, setToRaw] = useState('');
  const [ccRaw, setCcRaw] = useState('');
  const [bccRaw, setBccRaw] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [includeSignature, setIncludeSignature] = useState(true);
  const [attachments, setAttachments] = useState<GmailAttachmentPayload[]>([]);
  const [pickFor, setPickFor] = useState<'to' | 'cc' | 'bcc' | null>(null);
  const [contactSearch, setContactSearch] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const parsedTo = useMemo(() => parseBulkEmails(toRaw), [toRaw]);
  const parsedCc = useMemo(() => parseBulkEmails(ccRaw), [ccRaw]);
  const parsedBcc = useMemo(() => parseBulkEmails(bccRaw), [bccRaw]);

  const builtPreview = useMemo(
    () =>
      buildSimpleMessageEmailContent({
        business,
        subject,
        body,
        includeSignature,
        senderEmail,
      }),
    [business, subject, body, includeSignature, senderEmail]
  );

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => `${c.email} ${c.name || ''}`.toLowerCase().includes(q));
  }, [contacts, contactSearch]);

  const appendEmailToField = (field: 'to' | 'cc' | 'bcc', email: string) => {
    const setter = field === 'to' ? setToRaw : field === 'cc' ? setCcRaw : setBccRaw;
    setter((prev) => {
      const existing = parseBulkEmails(prev).valid.map((v) => v.email.toLowerCase());
      if (existing.includes(email.toLowerCase())) return prev;
      const trimmed = prev.trim();
      return trimmed ? `${trimmed}, ${email}` : email;
    });
  };

  const totalAttachmentBytes = useMemo(
    () => attachments.reduce((sum, att) => sum + estimateAttachmentBytes(att), 0),
    [attachments]
  );
  const isAttachmentLimitReached = totalAttachmentBytes >= GMAIL_MAX_TOTAL_ATTACHMENT_BYTES;

  const handleAttachmentButtonClick = () => {
    if (isAttachmentLimitReached) {
      onBanner(
        'error',
        "You can't add more files — Gmail's 25 MB total attachment limit has been reached. Remove a file to add another."
      );
      return;
    }
    fileInputRef.current?.click();
  };

  const handleAttachmentPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;

    let runningBytes = totalAttachmentBytes;
    if (runningBytes >= GMAIL_MAX_TOTAL_ATTACHMENT_BYTES) {
      onBanner(
        'error',
        "You can't add more files — Gmail's 25 MB total attachment limit has been reached. Remove a file to add another."
      );
      return;
    }

    const next: GmailAttachmentPayload[] = [];
    const skipped: string[] = [];

    for (const f of files) {
      if (runningBytes + f.size > GMAIL_MAX_TOTAL_ATTACHMENT_BYTES) {
        skipped.push(f.name);
        continue;
      }
      try {
        const payload = await readFileAsEmailAttachment(f, GMAIL_MAX_TOTAL_ATTACHMENT_BYTES);
        next.push(payload);
        runningBytes += f.size;
      } catch (err: any) {
        onBanner('error', err?.message || `Could not attach "${f.name}".`);
        return;
      }
    }

    if (next.length > 0) {
      setAttachments((prev) => [...prev, ...next]);
    }
    if (skipped.length > 0) {
      onBanner(
        'error',
        `Cannot add ${skipped.length === 1 ? `"${skipped[0]}"` : `${skipped.length} files (${skipped.join(', ')})`}: total attachments would exceed Gmail's 25 MB limit.`
      );
    }
  };

  const totalRecipients =
    parsedTo.valid.length + parsedCc.valid.length + parsedBcc.valid.length;

  const handleRequestSend = () => {
    if (!isConnected) {
      onBanner('error', 'Connect your Gmail account under Account first.');
      return;
    }
    if (totalRecipients === 0) {
      onBanner('error', 'Enter at least one valid email address in To, CC, or BCC.');
      return;
    }
    if (!subject.trim()) {
      onBanner('error', 'Enter a subject line.');
      return;
    }
    if (!body.trim()) {
      onBanner('error', 'Write your message before sending.');
      return;
    }
    if (totalAttachmentBytes > GMAIL_MAX_TOTAL_ATTACHMENT_BYTES) {
      onBanner(
        'error',
        `Attachments total ${formatAttachmentSize(totalAttachmentBytes)}, which exceeds Gmail's 25 MB limit. Remove some files to send.`
      );
      return;
    }
    setConfirmOpen(true);
  };

  const handleSendNow = async () => {
    setConfirmOpen(false);
    setIsSending(true);
    try {
      const res = await GmailMarketingService.sendDirectMessage({
        to: parsedTo.valid.map((r) => r.email),
        cc: parsedCc.valid.map((r) => r.email),
        bcc: parsedBcc.valid.map((r) => r.email),
        subject: builtPreview.subject,
        body: builtPreview.text,
        htmlBody: builtPreview.html,
        attachments: attachments.length > 0 ? attachments : undefined,
        replyTo: senderEmail || undefined,
        rawBody: body,
      });

      if (res.ok) {
        const msg = `Message sent to ${res.sentCount} recipient${res.sentCount === 1 ? '' : 's'} via Gmail.`;
        setToRaw('');
        setCcRaw('');
        setBccRaw('');
        setSubject('');
        setBody('');
        setAttachments([]);
        onSentComplete(true, 'Message Sent Successfully!', msg);
      } else {
        onSentComplete(false, 'Could Not Send Message', res.error || 'Failed to send email via Gmail.');
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3.5">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleAttachmentPick}
        className="hidden"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">New Email Message</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            From: <span className="font-bold text-slate-700 dark:text-slate-200">{senderEmail || 'Not connected'}</span>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className={secondaryBtnCls}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setToRaw('');
              setCcRaw('');
              setBccRaw('');
              setSubject('');
              setBody('');
              setAttachments([]);
            }}
            className={secondaryBtnCls}
            title="Clear message"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* To */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
            To * {parsedTo.valid.length > 0 && <span className="text-rose-600">({parsedTo.valid.length})</span>}
          </label>
          {contacts.length > 0 && (
            <button
              type="button"
              onClick={() => setPickFor(pickFor === 'to' ? null : 'to')}
              className="text-[11px] font-bold text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <UserPlus className="w-3 h-3" />
              <span>Pick Contact</span>
            </button>
          )}
        </div>
        <input
          type="text"
          value={toRaw}
          onChange={(e) => setToRaw(e.target.value)}
          placeholder="recipient@example.com, another@example.com"
          className={inputCls}
        />
      </div>

      {/* CC & BCC */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
              CC {parsedCc.valid.length > 0 && <span className="text-rose-600">({parsedCc.valid.length})</span>}
            </label>
            {contacts.length > 0 && (
              <button
                type="button"
                onClick={() => setPickFor(pickFor === 'cc' ? null : 'cc')}
                className="text-[10.5px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                + Pick
              </button>
            )}
          </div>
          <input
            type="text"
            value={ccRaw}
            onChange={(e) => setCcRaw(e.target.value)}
            placeholder="Optional CC emails (comma separated)"
            className={inputCls}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
              BCC {parsedBcc.valid.length > 0 && <span className="text-rose-600">({parsedBcc.valid.length})</span>}
            </label>
            {contacts.length > 0 && (
              <button
                type="button"
                onClick={() => setPickFor(pickFor === 'bcc' ? null : 'bcc')}
                className="text-[10.5px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                + Pick
              </button>
            )}
          </div>
          <input
            type="text"
            value={bccRaw}
            onChange={(e) => setBccRaw(e.target.value)}
            placeholder="Optional hidden BCC emails"
            className={inputCls}
          />
        </div>
      </div>

      {/* Quick Contact Picker Drawer */}
      {pickFor && (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black text-slate-800 dark:text-white uppercase">
              Add saved contact to {pickFor.toUpperCase()}
            </span>
            <button
              type="button"
              onClick={() => setPickFor(null)}
              className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="text"
            value={contactSearch}
            onChange={(e) => setContactSearch(e.target.value)}
            placeholder="Search saved emails..."
            className={inputCls}
          />
          <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
            {filteredContacts.length === 0 ? (
              <p className="text-[11px] text-slate-500 text-center py-3">No matching saved contacts.</p>
            ) : (
              filteredContacts.slice(0, 40).map((c) => {
                const targetParsed =
                  pickFor === 'to' ? parsedTo : pickFor === 'cc' ? parsedCc : parsedBcc;
                const added = targetParsed.valid.some(
                  (v) => v.email.toLowerCase() === c.email.toLowerCase()
                );
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => appendEmailToField(pickFor, c.email)}
                    className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-xs"
                  >
                    <span className="truncate">
                      <span className="font-bold text-slate-900 dark:text-white">{c.email}</span>
                      {c.name && <span className="text-slate-500 ml-1.5">({c.name})</span>}
                    </span>
                    {added && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Subject */}
      <div>
        <label className={labelCls}>Subject *</label>
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject line"
          className={inputCls}
        />
      </div>

      {/* Message Body */}
      <div>
        <label className={labelCls}>Message *</label>
        <textarea
          rows={8}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write your email message..."
          className={inputCls}
        />
      </div>

      {/* Signature & Attachments */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={includeSignature}
            onChange={(e) => setIncludeSignature(e.target.checked)}
            className="w-4 h-4 accent-rose-600 rounded"
          />
          <span>Include simple business signature ({business.name || 'Briivu'})</span>
        </label>

        <button
          type="button"
          onClick={handleAttachmentButtonClick}
          className={`${secondaryBtnCls} ${
            isAttachmentLimitReached
              ? 'border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30'
              : ''
          }`}
        >
          <Paperclip className="w-3.5 h-3.5" />
          <span>
            {attachments.length > 0
              ? `Attach Files (${attachments.length} · ${formatAttachmentSize(totalAttachmentBytes)} / 25 MB)`
              : 'Attach Files (Max 25 MB)'}
          </span>
        </button>
      </div>

      {isAttachmentLimitReached && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
          Gmail&apos;s 25 MB attachment limit reached. You can&apos;t add more files unless you remove one above.
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((att, idx) => (
            <span
              key={`${att.filename}-${idx}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200"
            >
              <Paperclip className="w-3 h-3 text-slate-500" />
              <span className="truncate max-w-[160px]">{att.filename}</span>
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                ({formatAttachmentSize(estimateAttachmentBytes(att))})
              </span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                className="text-red-500 hover:text-red-700 cursor-pointer"
                aria-label={`Remove ${att.filename}`}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
        <span className="text-[11px] text-slate-500">
          {totalRecipients === 0
            ? 'Add recipients in To, CC, or BCC.'
            : `Ready to send to ${totalRecipients} recipient${totalRecipients === 1 ? '' : 's'}.`}
        </span>
        <button
          type="button"
          disabled={isSending || !isConnected}
          onClick={handleRequestSend}
          className={primaryBtnCls}
        >
          <Send className="w-3.5 h-3.5" />
          <span>{isSending ? 'Sending...' : 'Send Message'}</span>
        </button>
      </div>

      <GmailPreviewModal
        open={showPreview}
        title="Message Preview"
        subject={builtPreview.subject}
        html={builtPreview.html}
        onClose={() => setShowPreview(false)}
      />

      <ConfirmActionModal
        open={confirmOpen}
        title={`Send "${builtPreview.subject}"?`}
        message={`Send this message via Gmail (${senderEmail || 'Gmail'}) to ${
          parsedTo.valid.length
        } To${parsedCc.valid.length > 0 ? `, ${parsedCc.valid.length} CC` : ''}${
          parsedBcc.valid.length > 0 ? `, ${parsedBcc.valid.length} BCC` : ''
        }?`}
        confirmLabel="Send Message"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleSendNow()}
      />
    </div>
  );
};
