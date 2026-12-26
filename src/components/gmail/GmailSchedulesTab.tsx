import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Edit3,
  Eye,
  Info,
  Loader2,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { BusinessProfile } from '../../types';
import {
  BUILT_IN_EMAIL_TEMPLATES,
  GmailContact,
  GmailEmailTemplate,
  GmailMarketingService,
  GmailScheduleFrequency,
  GmailScheduledCampaign,
  GmailSocialLink,
  buildCustomEmailContent,
  describeSchedule,
  isScheduleDue,
  resolveScheduleRecipients,
} from '../../services/gmailMarketingService';
import { ConfirmActionModal } from '../ConfirmActionModal';

interface GmailSchedulesTabProps {
  business: BusinessProfile;
  isConnected: boolean;
  contacts: GmailContact[];
  groups: string[];
  templates: GmailEmailTemplate[];
  socialLinks: GmailSocialLink[];
  schedules: GmailScheduledCampaign[];
  initialTemplate?: GmailEmailTemplate | null;
  onClearInitialTemplate?: () => void;
  onSchedulesChange: (next: GmailScheduledCampaign[]) => void;
  onSentLogRefresh: () => void;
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

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const GmailSchedulesTab: React.FC<GmailSchedulesTabProps> = ({
  business,
  isConnected,
  contacts,
  groups,
  templates,
  socialLinks,
  schedules,
  initialTemplate,
  onClearInitialTemplate,
  onSchedulesChange,
  onSentLogRefresh,
  onRefreshStatus,
  onBanner,
}) => {
  const allTemplates = useMemo(
    () => [...templates, ...BUILT_IN_EMAIL_TEMPLATES],
    [templates]
  );

  const [formOpen, setFormOpen] = useState(Boolean(initialTemplate));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState(initialTemplate ? `${initialTemplate.name} (Auto)` : '');
  const [frequency, setFrequency] = useState<GmailScheduleFrequency>(
    initialTemplate?.category === 'weekend' ? 'weekend' : 'weekly'
  );
  const [timeOfDay, setTimeOfDay] = useState('09:00');
  const [runDate, setRunDate] = useState(todayIsoDate());
  const [dayOfWeek, setDayOfWeek] = useState(5); // Friday
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [weekendDays, setWeekendDays] = useState<number[]>([6, 0]);
  const [recipientMode, setRecipientMode] = useState<'all' | 'group' | 'custom'>('all');
  const [targetGroup, setTargetGroup] = useState(groups[0] || 'General');
  const [customEmails, setCustomEmails] = useState('');
  const [templateId, setTemplateId] = useState(initialTemplate?.id || '');
  const [subject, setSubject] = useState(initialTemplate?.subject || '');
  const [body, setBody] = useState(initialTemplate?.body || '');
  const [imageUrl, setImageUrl] = useState(initialTemplate?.imageUrl || '');
  const [ctaLabel, setCtaLabel] = useState(initialTemplate?.ctaLabel || '');
  const [ctaUrl, setCtaUrl] = useState(initialTemplate?.ctaUrl || '');
  const [enabled, setEnabled] = useState(true);

  const [previewSchedule, setPreviewSchedule] = useState<GmailScheduledCampaign | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [pendingSendNow, setPendingSendNow] = useState<GmailScheduledCampaign | null>(null);
  const [pendingDelete, setPendingDelete] = useState<GmailScheduledCampaign | null>(null);

  const previewBuilt = useMemo(() => {
    if (!previewSchedule) return null;
    return buildCustomEmailContent({
      business,
      subject: previewSchedule.subject,
      body: previewSchedule.body,
      imageUrl: previewSchedule.imageUrl,
      ctaLabel: previewSchedule.ctaLabel,
      ctaUrl: previewSchedule.ctaUrl,
      socialLinks,
    });
  }, [previewSchedule, business, socialLinks]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setFrequency('weekend');
    setTimeOfDay('09:00');
    setRunDate(todayIsoDate());
    setDayOfWeek(5);
    setDayOfMonth(1);
    setWeekendDays([6, 0]);
    setRecipientMode('all');
    setTargetGroup(groups[0] || 'General');
    setCustomEmails('');
    setTemplateId('');
    setSubject('');
    setBody('');
    setImageUrl('');
    setCtaLabel('');
    setCtaUrl('');
    setEnabled(true);
    setFormOpen(false);
    onClearInitialTemplate?.();
  };

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const tpl = allTemplates.find((t) => t.id === id);
    if (!tpl) return;
    if (!name.trim()) setName(`${tpl.name} (Auto)`);
    setSubject(tpl.subject);
    setBody(tpl.body);
    setImageUrl(tpl.imageUrl || '');
    setCtaLabel(tpl.ctaLabel || '');
    setCtaUrl(tpl.ctaUrl || '');
    if (tpl.category === 'weekend') setFrequency('weekend');
  };

  const openEdit = (s: GmailScheduledCampaign) => {
    setEditingId(s.id);
    setName(s.name);
    setFrequency(s.frequency);
    setTimeOfDay(s.timeOfDay || '09:00');
    setRunDate(s.runDate || todayIsoDate());
    setDayOfWeek(typeof s.dayOfWeek === 'number' ? s.dayOfWeek : 5);
    setDayOfMonth(s.dayOfMonth || 1);
    setWeekendDays(s.weekendDays?.length ? s.weekendDays : [6, 0]);
    setRecipientMode(s.recipientMode);
    setTargetGroup(s.targetGroup || groups[0] || 'General');
    setCustomEmails(s.customEmails || '');
    setTemplateId(s.templateId || '');
    setSubject(s.subject);
    setBody(s.body);
    setImageUrl(s.imageUrl || '');
    setCtaLabel(s.ctaLabel || '');
    setCtaUrl(s.ctaUrl || '');
    setEnabled(s.enabled);
    setFormOpen(true);
  };

  const toggleWeekendDay = (d: number) => {
    setWeekendDays((prev) => {
      if (prev.includes(d)) {
        const next = prev.filter((x) => x !== d);
        return next.length > 0 ? next : prev;
      }
      return [...prev, d];
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !subject.trim() || !body.trim()) {
      onBanner('error', 'Enter a schedule name, email subject, and message.');
      return;
    }
    if (frequency === 'once' && !runDate) {
      onBanner('error', 'Pick the date for this scheduled email.');
      return;
    }
    if (recipientMode === 'custom' && !customEmails.trim()) {
      onBanner('error', 'Paste at least one recipient email address.');
      return;
    }

    const next = GmailMarketingService.upsertSchedule({
      id: editingId || undefined,
      name: name.trim(),
      enabled,
      frequency,
      timeOfDay,
      runDate: frequency === 'once' ? runDate : undefined,
      dayOfWeek: frequency === 'weekly' ? dayOfWeek : undefined,
      dayOfMonth: frequency === 'monthly' ? dayOfMonth : undefined,
      weekendDays: frequency === 'weekend' ? weekendDays : undefined,
      recipientMode,
      targetGroup: recipientMode === 'group' ? targetGroup : undefined,
      customEmails: recipientMode === 'custom' ? customEmails : undefined,
      templateId: templateId || undefined,
      subject: subject.trim(),
      body,
      imageUrl: imageUrl.trim() || undefined,
      ctaLabel: ctaLabel.trim() || undefined,
      ctaUrl: ctaUrl.trim() || undefined,
    });
    onSchedulesChange(next);
    onBanner('success', editingId ? `Schedule "${name.trim()}" updated.` : `Auto-email "${name.trim()}" scheduled.`);
    resetForm();
  };

  const handleToggleEnabled = (s: GmailScheduledCampaign) => {
    const next = GmailMarketingService.upsertSchedule({
      id: s.id,
      name: s.name,
      enabled: !s.enabled,
      frequency: s.frequency,
      timeOfDay: s.timeOfDay,
      runDate: s.runDate,
      dayOfWeek: s.dayOfWeek,
      dayOfMonth: s.dayOfMonth,
      weekendDays: s.weekendDays,
      recipientMode: s.recipientMode,
      targetGroup: s.targetGroup,
      customEmails: s.customEmails,
      templateId: s.templateId,
      subject: s.subject,
      body: s.body,
      imageUrl: s.imageUrl,
      ctaLabel: s.ctaLabel,
      ctaUrl: s.ctaUrl,
    });
    onSchedulesChange(next);
    onBanner('info', !s.enabled ? `"${s.name}" is now active.` : `"${s.name}" paused.`);
  };

  const handleRunNow = async (s: GmailScheduledCampaign) => {
    if (!isConnected) {
      onBanner('error', 'Connect your Gmail account under Account first.');
      return;
    }
    setRunningId(s.id);
    try {
      const res = await GmailMarketingService.runSingleSchedule(s, business);
      onSchedulesChange(GmailMarketingService.loadSchedules());
      onSentLogRefresh();
      await onRefreshStatus();
      if (res.ok) {
        onBanner('success', `"${s.name}" sent to ${res.sentCount} email${res.sentCount === 1 ? '' : 's'}.`);
      } else {
        onBanner('error', res.error || 'Could not send scheduled email.');
      }
    } finally {
      setRunningId(null);
    }
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    const next = GmailMarketingService.deleteSchedule(pendingDelete.id);
    onSchedulesChange(next);
    if (previewSchedule?.id === pendingDelete.id) setPreviewSchedule(null);
    onBanner('info', `Deleted schedule "${pendingDelete.name}".`);
    setPendingDelete(null);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Scheduled &amp; Automatic Emails
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Set recurring weekend offers, discounts, weekly specials, monthly reminders, or one-time scheduled campaigns.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (formOpen) resetForm();
              else setFormOpen(true);
            }}
            className={primaryBtnCls}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{formOpen ? 'Close Form' : 'New Auto-Email'}</span>
          </button>
        </div>

        <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-900/50 flex items-start gap-2 text-[11px] text-sky-900 dark:text-sky-200">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
          <span>
            Automatic emails send via your connected Gmail account whenever Briivu is open and the scheduled time arrives (each occurrence is sent once — no duplicates). If your device was closed at that time, the schedule waits safely as <strong>Due Now</strong> so you can trigger it automatically on next open or with <strong>Send Now</strong>.
          </span>
        </div>
      </div>

      {/* Create / Edit Schedule Form */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 border-2 border-rose-500/40 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              {editingId ? 'Edit Scheduled Email' : 'Schedule Automatic Email'}
            </h4>
            <button type="button" onClick={resetForm} className="cursor-pointer text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={labelCls}>Campaign Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekend Discount Campaign"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Start From Template (Optional)</label>
              <select
                value={templateId}
                onChange={(e) => applyTemplate(e.target.value)}
                className={inputCls}
              >
                <option value="">Write custom message</option>
                {allTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.isBuiltIn ? `[Starter] ${t.name}` : t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Timing & Frequency */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div>
              <label className={labelCls}>How Often?</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as GmailScheduleFrequency)}
                className={inputCls}
              >
                <option value="weekend">Every Weekend (Auto)</option>
                <option value="weekly">Weekly (Pick Day)</option>
                <option value="daily">Every Day</option>
                <option value="monthly">Monthly (Pick Date)</option>
                <option value="once">One-Time Date &amp; Time</option>
              </select>
            </div>

            {frequency === 'once' && (
              <div>
                <label className={labelCls}>Send Date</label>
                <input
                  type="date"
                  value={runDate}
                  onChange={(e) => setRunDate(e.target.value)}
                  className={inputCls}
                />
              </div>
            )}

            {frequency === 'weekly' && (
              <div>
                <label className={labelCls}>Day of Week</label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className={inputCls}
                >
                  {DAY_NAMES.map((dn, idx) => (
                    <option key={dn} value={idx}>
                      {dn}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {frequency === 'monthly' && (
              <div>
                <label className={labelCls}>Day of Month (1–28)</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(Math.min(28, Math.max(1, Number(e.target.value) || 1)))}
                  className={inputCls}
                />
              </div>
            )}

            {frequency === 'weekend' && (
              <div>
                <label className={labelCls}>Weekend Days</label>
                <div className="flex items-center gap-1.5 h-[34px]">
                  {[
                    { d: 6, label: 'Sat' },
                    { d: 0, label: 'Sun' },
                  ].map((item) => {
                    const active = weekendDays.includes(item.d);
                    return (
                      <button
                        key={item.d}
                        type="button"
                        onClick={() => toggleWeekendDay(item.d)}
                        className={`flex-1 h-full rounded-lg text-xs font-bold border cursor-pointer transition ${
                          active
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className={labelCls}>Time of Day</label>
              <input
                type="time"
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          {/* Target Audience */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={labelCls}>Send To</label>
              <select
                value={recipientMode}
                onChange={(e) => setRecipientMode(e.target.value as 'all' | 'group' | 'custom')}
                className={inputCls}
              >
                <option value="all">All Saved Emails ({contacts.length})</option>
                <option value="group">Specific Email Group</option>
                <option value="custom">Pasted Email Addresses</option>
              </select>
            </div>
            {recipientMode === 'group' && (
              <div>
                <label className={labelCls}>Select Group</label>
                <select
                  value={targetGroup}
                  onChange={(e) => setTargetGroup(e.target.value)}
                  className={inputCls}
                >
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {recipientMode === 'custom' && (
            <div>
              <label className={labelCls}>Recipient Emails</label>
              <textarea
                rows={2}
                value={customEmails}
                onChange={(e) => setCustomEmails(e.target.value)}
                placeholder="alice@example.com, bob@example.com"
                className={inputCls}
              />
            </div>
          )}

          {/* Message Content */}
          <div>
            <label className={labelCls}>Email Subject *</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Weekend Special! 15% Off Everything"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              Message * <span className="font-normal text-slate-400">(Use {'{name}'} to personalize)</span>
            </label>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Hello {name},&#10;&#10;Don't miss our weekend special offer..."
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className={labelCls}>Header Image URL (Optional)</label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Button Text (Optional)</label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Shop Now"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Button Link (Optional)</label>
              <input
                type="url"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="https://..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-rose-600 rounded"
              />
              <span>Active (send automatically when due)</span>
            </label>
            <div className="flex items-center gap-2">
              <button type="button" onClick={resetForm} className={secondaryBtnCls}>
                Cancel
              </button>
              <button type="submit" className={primaryBtnCls}>
                <Check className="w-3.5 h-3.5" />
                <span>{editingId ? 'Save Schedule' : 'Save Auto-Email'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Preview Drawer */}
      {previewSchedule && previewBuilt && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100">
          <div className="px-3 py-2 bg-slate-200 dark:bg-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
            <span>Preview: {previewSchedule.name} — {previewBuilt.subject}</span>
            <button type="button" onClick={() => setPreviewSchedule(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <iframe
            title="Scheduled email preview"
            sandbox=""
            srcDoc={previewBuilt.html}
            className="w-full h-80 bg-white border-0"
          />
        </div>
      )}

      {/* Schedules List */}
      {schedules.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center space-y-2">
          <CalendarClock className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-black text-slate-700 dark:text-slate-200">
            No scheduled or automatic emails yet
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Create your first weekend promo, special offer, discount alert, or payment reminder and let Briivu send it automatically on schedule.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {schedules.map((s) => {
            const count = resolveScheduleRecipients(s, contacts).length;
            const due = isScheduleDue(s);
            return (
              <div
                key={s.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white">{s.name}</h4>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                          !s.enabled
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                            : due
                            ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {!s.enabled ? 'Paused' : due ? 'Due Now' : 'Active'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {s.subject}
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>{describeSchedule(s)}</span>
                      <span>
                        Audience:{' '}
                        {s.recipientMode === 'all'
                          ? `All Saved (${count})`
                          : s.recipientMode === 'group'
                          ? `Group: ${s.targetGroup} (${count})`
                          : `Custom List (${count})`}
                      </span>
                    </div>
                    {(s.nextRunAt || s.lastRunAt) && (
                      <div className="text-[10.5px] text-slate-400 flex flex-wrap gap-x-3">
                        {s.enabled && s.nextRunAt && (
                          <span>Next: {new Date(s.nextRunAt).toLocaleString()}</span>
                        )}
                        {s.lastRunAt && (
                          <span>
                            Last sent: {new Date(s.lastRunAt).toLocaleString()}
                            {s.lastRunSummary ? ` (${s.lastRunSummary})` : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleEnabled(s)}
                      className={secondaryBtnCls}
                    >
                      {s.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-emerald-600" />}
                      <span>{s.enabled ? 'Pause' : 'Resume'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={runningId === s.id || !isConnected}
                      onClick={() => setPendingSendNow(s)}
                      className={primaryBtnCls}
                    >
                      {runningId === s.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Send Now</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewSchedule(previewSchedule?.id === s.id ? null : s)}
                      className={secondaryBtnCls}
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(s)}
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label={`Edit ${s.name}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(s)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      aria-label={`Delete ${s.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(pendingSendNow)}
        title={`Send "${pendingSendNow?.name}" now?`}
        message={`This will send "${pendingSendNow?.subject}" immediately to ${
          pendingSendNow ? resolveScheduleRecipients(pendingSendNow, contacts).length : 0
        } recipient(s) via your connected Gmail account.`}
        confirmLabel="Confirm & Send"
        onCancel={() => setPendingSendNow(null)}
        onConfirm={() => {
          if (!pendingSendNow) return;
          const target = pendingSendNow;
          setPendingSendNow(null);
          void handleRunNow(target);
        }}
      />

      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        title={`Delete auto-email "${pendingDelete?.name}"?`}
        message="This stops any future automatic sends for this schedule."
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
