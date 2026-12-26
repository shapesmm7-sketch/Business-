import React, { useState } from 'react';
import { Check, Link2, Plus, Share2, Trash2, X } from 'lucide-react';
import { BusinessProfile, SocialAccountConnection } from '../../types';
import {
  GMAIL_SOCIAL_PLATFORMS,
  GmailMarketingService,
  GmailSocialLink,
  GmailSocialPlatform,
  buildSocialLinkFromConnection,
  normalizeSocialUrl,
} from '../../services/gmailMarketingService';

interface GmailSocialFooterEditorProps {
  business: BusinessProfile;
  socialLinks: GmailSocialLink[];
  connectedSocialAccounts: SocialAccountConnection[];
  onSocialLinksChange: (next: GmailSocialLink[]) => void;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-rose-500/40';
const labelCls = 'block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1';
const primaryBtnCls =
  'px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';
const secondaryBtnCls =
  'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';

export const GmailSocialFooterEditor: React.FC<GmailSocialFooterEditorProps> = ({
  business,
  socialLinks,
  connectedSocialAccounts,
  onSocialLinksChange,
  onBanner,
}) => {
  const [showSocialPicker, setShowSocialPicker] = useState(false);
  const [socialAddMode, setSocialAddMode] = useState<'connected' | 'custom' | null>(null);
  const [connectedSocialDrafts, setConnectedSocialDrafts] = useState<Record<string, string>>({});
  const [newSocialPlatform, setNewSocialPlatform] = useState<GmailSocialPlatform>('facebook');
  const [newSocialUrl, setNewSocialUrl] = useState('');
  const [newSocialLabel, setNewSocialLabel] = useState('');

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
    onSocialLinksChange(next);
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
      onBanner('error', `Enter your public ${derived.label} link or handle before adding it.`);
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
    onSocialLinksChange(next);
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
    const existingKeys = new Set(socialLinks.map((l) => `${l.platform}:${l.url.toLowerCase()}`));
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
    onSocialLinksChange(next);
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
    onSocialLinksChange(next);
    GmailMarketingService.saveSocialLinks(next);
  };

  const handleDeleteSocialLink = (id: string) => {
    const next = socialLinks.filter((l) => l.id !== id);
    onSocialLinksChange(next);
    GmailMarketingService.saveSocialLinks(next);
    onBanner('info', 'Social link removed from email footer.');
  };

  const enabledCount = socialLinks.filter((l) => l.enabled).length;

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Share2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black text-slate-900 dark:text-white">
              Social Media Links on Email Footer
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {enabledCount > 0
                ? `${enabledCount} link${enabledCount === 1 ? '' : 's'} will appear at the bottom of your outgoing emails.`
                : 'Optionally attach your social media accounts at the bottom of every email you send.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          id="btn-gmail-toggle-social-picker"
          onClick={() => {
            setShowSocialPicker((prev) => {
              const next = !prev;
              if (!next) setSocialAddMode(null);
              return next;
            });
          }}
          className={showSocialPicker ? secondaryBtnCls : primaryBtnCls}
        >
          {showSocialPicker ? (
            <>
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>{socialLinks.length > 0 ? 'Manage Social Links' : 'Add Social Links'}</span>
            </>
          )}
        </button>
      </div>

      {showSocialPicker && (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              id="btn-gmail-social-connected"
              onClick={() =>
                setSocialAddMode((prev) => (prev === 'connected' ? null : 'connected'))
              }
              className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                socialAddMode === 'connected'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span>Connected Accounts ({connectedSocialAccounts.length})</span>
            </button>
            <button
              type="button"
              id="btn-gmail-social-custom"
              onClick={() => setSocialAddMode((prev) => (prev === 'custom' ? null : 'custom'))}
              className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                socialAddMode === 'custom'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span>Add Other Link</span>
            </button>
          </div>

          {socialAddMode === 'connected' && (
            <div className="space-y-2.5">
              {connectedSocialAccounts.length === 0 ? (
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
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
                      Pick from your connected Briivu social accounts to add them to your email footer.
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

                  <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                    {connectedSocialAccounts.map((conn) => {
                      const derived = buildSocialLinkFromConnection(conn);
                      const meta = GMAIL_SOCIAL_PLATFORMS.find((p) => p.id === derived.platform);
                      const draftVal = connectedSocialDrafts[conn.platform] || '';
                      const effectiveUrl =
                        derived.url || normalizeSocialUrl(derived.platform, draftVal);
                      const addedLink = socialLinks.find(
                        (l) =>
                          l.platform === derived.platform &&
                          (effectiveUrl
                            ? l.url.toLowerCase() === effectiveUrl.toLowerCase()
                            : l.source === 'connected')
                      );
                      return (
                        <div
                          key={conn.platform}
                          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2"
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

                          {addedLink ? (
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleSocialLink(addedLink.id)}
                                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer border inline-flex items-center gap-1 transition ${
                                  addedLink.enabled
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                                }`}
                              >
                                {addedLink.enabled && <Check className="w-3 h-3" />}
                                <span>{addedLink.enabled ? 'Shown' : 'Hidden'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSocialLink(addedLink.id)}
                                className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                                aria-label={`Remove ${derived.label}`}
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                            </div>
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
          )}

          {socialAddMode === 'custom' && (
            <div className="space-y-3">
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

              {socialLinks.some((l) => l.source !== 'connected') && (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                  {socialLinks
                    .filter((l) => l.source !== 'connected')
                    .map((link) => {
                      const meta = GMAIL_SOCIAL_PLATFORMS.find((p) => p.id === link.platform);
                      return (
                        <div
                          key={link.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: meta?.color || '#334155' }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {link.label}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate max-w-[220px] sm:max-w-[320px]">
                                {link.url}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleSocialLink(link.id)}
                              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer border transition ${
                                link.enabled
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                              }`}
                            >
                              {link.enabled ? 'Shown' : 'Hidden'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSocialLink(link.id)}
                              className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                              aria-label={`Remove ${link.label}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {enabledCount > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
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
                    className="inline-block px-2.5 py-0.5 rounded-full text-[10.5px] font-bold text-white"
                    style={{ backgroundColor: meta?.color || '#334155' }}
                  >
                    {l.label}
                  </span>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
};
