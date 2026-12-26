import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  Edit3,
  Eye,
  FilePlus2,
  LayoutTemplate,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { BusinessProfile } from '../../types';
import {
  BUILT_IN_EMAIL_TEMPLATES,
  GmailEmailTemplate,
  GmailMarketingService,
  GmailSocialLink,
  buildCustomEmailContent,
} from '../../services/gmailMarketingService';
import { ConfirmActionModal } from '../ConfirmActionModal';

interface GmailTemplatesTabProps {
  business: BusinessProfile;
  socialLinks: GmailSocialLink[];
  templates: GmailEmailTemplate[];
  onTemplatesChange: (next: GmailEmailTemplate[]) => void;
  onUseTemplate: (tpl: GmailEmailTemplate) => void;
  onScheduleTemplate: (tpl: GmailEmailTemplate) => void;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-rose-500/40';
const labelCls = 'block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1';
const primaryBtnCls =
  'px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';
const secondaryBtnCls =
  'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';

const CATEGORY_LABELS: Record<GmailEmailTemplate['category'], string> = {
  weekend: 'Weekend Promo',
  offer: 'Special Offer',
  product: 'Product Update',
  reminder: 'Reminder',
  followup: 'Follow-Up',
  custom: 'Custom',
};

export const GmailTemplatesTab: React.FC<GmailTemplatesTabProps> = ({
  business,
  socialLinks,
  templates,
  onTemplatesChange,
  onUseTemplate,
  onScheduleTemplate,
  onBanner,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GmailEmailTemplate['category']>('offer');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [previewTpl, setPreviewTpl] = useState<GmailEmailTemplate | null>(null);
  const [pendingDelete, setPendingDelete] = useState<GmailEmailTemplate | null>(null);

  const previewBuilt = useMemo(() => {
    if (!previewTpl) return null;
    return buildCustomEmailContent({
      business,
      subject: previewTpl.subject,
      body: previewTpl.body,
      imageUrl: previewTpl.imageUrl,
      ctaLabel: previewTpl.ctaLabel,
      ctaUrl: previewTpl.ctaUrl,
      socialLinks,
    });
  }, [previewTpl, business, socialLinks]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('offer');
    setSubject('');
    setBody('');
    setImageUrl('');
    setCtaLabel('');
    setCtaUrl('');
    setFormOpen(false);
  };

  const openNew = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (tpl: GmailEmailTemplate, asDuplicate = false) => {
    setEditingId(asDuplicate || tpl.isBuiltIn ? null : tpl.id);
    setName(asDuplicate || tpl.isBuiltIn ? `${tpl.name} (Copy)` : tpl.name);
    setCategory(tpl.category);
    setSubject(tpl.subject);
    setBody(tpl.body);
    setImageUrl(tpl.imageUrl || '');
    setCtaLabel(tpl.ctaLabel || '');
    setCtaUrl(tpl.ctaUrl || '');
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !subject.trim() || !body.trim()) {
      onBanner('error', 'Template name, subject, and message are required.');
      return;
    }
    const next = GmailMarketingService.upsertTemplate({
      id: editingId || undefined,
      name,
      category,
      subject,
      body,
      imageUrl: imageUrl || undefined,
      ctaLabel: ctaLabel || undefined,
      ctaUrl: ctaUrl || undefined,
    });
    onTemplatesChange(next);
    onBanner('success', editingId ? `Template "${name.trim()}" updated.` : `Template "${name.trim()}" saved.`);
    resetForm();
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    const next = GmailMarketingService.deleteTemplate(pendingDelete.id);
    onTemplatesChange(next);
    if (previewTpl?.id === pendingDelete.id) setPreviewTpl(null);
    onBanner('info', `Deleted template "${pendingDelete.name}".`);
    setPendingDelete(null);
  };

  const renderCard = (tpl: GmailEmailTemplate) => (
    <div
      key={tpl.id}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3"
    >
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">{tpl.name}</h4>
              <span className="text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">
                {CATEGORY_LABELS[tpl.category]}
              </span>
              {tpl.isBuiltIn && (
                <span className="text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Starter
                </span>
              )}
            </div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-1 line-clamp-1">
              {tpl.subject}
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 whitespace-pre-line">
          {tpl.body}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUseTemplate(tpl)}
            className={primaryBtnCls}
          >
            <Send className="w-3 h-3" />
            <span>Use</span>
          </button>
          <button
            type="button"
            onClick={() => onScheduleTemplate(tpl)}
            className={secondaryBtnCls}
          >
            <CalendarClock className="w-3.5 h-3.5 text-sky-600" />
            <span>Auto-Send</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewTpl(previewTpl?.id === tpl.id ? null : tpl)}
            className={secondaryBtnCls}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {tpl.isBuiltIn ? (
            <button
              type="button"
              onClick={() => openEdit(tpl, true)}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Customize a copy"
              aria-label={`Copy ${tpl.name}`}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openEdit(tpl, false)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={`Edit ${tpl.name}`}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPendingDelete(tpl)}
                className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                aria-label={`Delete ${tpl.name}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <LayoutTemplate className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">Email Templates</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Save reusable templates for special offers, discounts, weekend promos, reminders, and announcements.
            </p>
          </div>
        </div>
        <button type="button" onClick={openNew} className={primaryBtnCls}>
          <FilePlus2 className="w-3.5 h-3.5" />
          <span>New Template</span>
        </button>
      </div>

      {/* Create / Edit Template Form */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 border-2 border-rose-500/40 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              {editingId ? 'Edit Email Template' : 'Create Email Template'}
            </h4>
            <button type="button" onClick={resetForm} className="cursor-pointer text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className={labelCls}>Template Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Friday 20% Off Promo"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as GmailEmailTemplate['category'])}
                className={inputCls}
              >
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>Email Subject *</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Weekend Discount: 20% Off All Items!"
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>
              Message Body * <span className="font-normal text-slate-400">(Use {'{name}'} to personalize)</span>
            </label>
            <textarea
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Hello {name},&#10;&#10;Write your reusable email message here..."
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

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={resetForm} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" className={primaryBtnCls}>
              <Check className="w-3.5 h-3.5" />
              <span>{editingId ? 'Save Changes' : 'Save Template'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Preview Drawer */}
      {previewTpl && previewBuilt && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100">
          <div className="px-3 py-2 bg-slate-200 dark:bg-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
            <span>Preview: {previewTpl.name} — {previewBuilt.subject}</span>
            <button type="button" onClick={() => setPreviewTpl(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <iframe
            title="Template email preview"
            sandbox=""
            srcDoc={previewBuilt.html}
            className="w-full h-80 bg-white border-0"
          />
        </div>
      )}

      {/* Saved Custom Templates */}
      <div className="space-y-2.5">
        <div className="text-xs font-black uppercase tracking-wider text-slate-500">
          Your Saved Templates ({templates.length})
        </div>
        {templates.length === 0 ? (
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
            No custom templates saved yet. Click <strong>New Template</strong> or copy one of the starter templates below.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{templates.map(renderCard)}</div>
        )}
      </div>

      {/* Starter Built-in Templates */}
      <div className="space-y-2.5">
        <div className="text-xs font-black uppercase tracking-wider text-slate-500">
          Ready-Made Starter Templates
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {BUILT_IN_EMAIL_TEMPLATES.map(renderCard)}
        </div>
      </div>

      <ConfirmActionModal
        open={Boolean(pendingDelete)}
        title={`Delete template "${pendingDelete?.name}"?`}
        message="This will remove the saved template. Any existing scheduled emails that copied its text will keep working."
        confirmLabel="Delete Template"
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
