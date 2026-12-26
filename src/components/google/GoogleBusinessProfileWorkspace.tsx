import React, { useState } from 'react';
import {
  Building2,
  ExternalLink,
  Globe,
  Loader2,
  MessageSquare,
  Phone,
  RefreshCw,
  Save,
  Send,
  Star,
} from 'lucide-react';
import { IntegrationsService } from '../../services/integrationsService';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';

interface BusinessLocationItem {
  accountName: string;
  accountDisplayName?: string;
  name: string;
  title: string;
  storeCode?: string;
  websiteUri?: string;
  primaryPhone?: string;
  address?: string;
  primaryCategory?: string;
  description?: string;
  mapsUri?: string;
  newReviewUri?: string;
}

interface ReviewItem {
  reviewId: string;
  name: string;
  reviewerName: string;
  starRating: string;
  comment: string;
  createTime: string;
  replyComment?: string;
  replyUpdateTime?: string;
}

const STAR_MAP: Record<string, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

export const GoogleBusinessProfileWorkspace: React.FC<GoogleWorkspaceProps> = ({
  connection,
  onBack,
  onRefreshStatus,
  onBanner,
  onOAuthConnect,
  onDisconnect,
  isConnecting,
}) => {
  const initialLocations: BusinessLocationItem[] = Array.isArray(connection?.lastSummary?.locations)
    ? connection.lastSummary.locations
    : [];
  const [locations, setLocations] = useState<BusinessLocationItem[]>(initialLocations);
  const [selectedLocName, setSelectedLocName] = useState<string>(initialLocations[0]?.name || '');
  const selectedLoc = locations.find((l) => l.name === selectedLocName) || locations[0];

  const [editPhone, setEditPhone] = useState<string>(selectedLoc?.primaryPhone || '');
  const [editWebsite, setEditWebsite] = useState<string>(selectedLoc?.websiteUri || '');
  const [editDescription, setEditDescription] = useState<string>(selectedLoc?.description || '');

  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [reviewsMeta, setReviewsMeta] = useState<{ avg: number; total: number } | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const selectLocation = (loc: BusinessLocationItem) => {
    setSelectedLocName(loc.name);
    setEditPhone(loc.primaryPhone || '');
    setEditWebsite(loc.websiteUri || '');
    setEditDescription(loc.description || '');
    setReviews([]);
    setReviewsMeta(null);
  };

  const handleLoadLocations = async () => {
    setBusy('load');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'fetch');
    setBusy(null);
    if (res.ok && res.result) {
      const locs: BusinessLocationItem[] = Array.isArray(res.result.locations)
        ? res.result.locations
        : [];
      setLocations(locs);
      if (locs[0]) selectLocation(locs[0]);
      await onRefreshStatus();
      onBanner('success', `Loaded ${locs.length} Google Business Profile location(s).`);
    } else {
      setErrorMsg(res.error || 'Could not load Business Profile locations.');
    }
  };

  const handleUpdateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoc) return;
    setBusy('update');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'update_location', {
      locationName: selectedLoc.name,
      primaryPhone: editPhone.trim() || undefined,
      websiteUri: editWebsite.trim() || undefined,
      description: editDescription,
    });
    setBusy(null);
    if (res.ok) {
      setLocations((prev) =>
        prev.map((l) =>
          l.name === selectedLoc.name
            ? {
                ...l,
                primaryPhone: editPhone.trim() || l.primaryPhone,
                websiteUri: editWebsite.trim() || l.websiteUri,
                description: editDescription,
              }
            : l
        )
      );
      onBanner('success', 'Business Profile details updated on Google.');
    } else {
      setErrorMsg(res.error || 'Could not update Google Business Profile.');
    }
  };

  const handleLoadReviews = async () => {
    if (!selectedLoc?.accountName || !selectedLoc?.name) return;
    setBusy('reviews');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'reviews', {
      accountName: selectedLoc.accountName,
      locationName: selectedLoc.name,
    });
    setBusy(null);
    if (res.ok && res.result) {
      setReviews(Array.isArray(res.result.reviews) ? res.result.reviews : []);
      setReviewsMeta({
        avg: Number(res.result.averageRating || 0),
        total: Number(res.result.totalReviewCount || 0),
      });
    } else {
      setErrorMsg(res.error || 'Could not load customer reviews.');
    }
  };

  const handleReplyReview = async (review: ReviewItem) => {
    const comment = (replyDrafts[review.name] || '').trim();
    if (!comment) return;
    setBusy(`reply:${review.name}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-business-profile', 'reply_review', {
      reviewName: review.name,
      comment,
    });
    setBusy(null);
    if (res.ok) {
      setReviews((prev) =>
        prev.map((r) => (r.name === review.name ? { ...r, replyComment: comment } : r))
      );
      setReplyDrafts((prev) => ({ ...prev, [review.name]: '' }));
      onBanner('success', 'Reply published to Google review.');
    } else {
      setErrorMsg(res.error || 'Could not send reply.');
    }
  };

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Business Profile"
        subtitle="Manage your Google Search & Maps listing, contact details, and customer reviews"
        icon={Building2}
        accentBg="bg-sky-600 text-white"
        connection={connection}
        isConnecting={isConnecting}
        onBack={onBack}
        onOAuthConnect={onOAuthConnect}
        onDisconnect={onDisconnect}
      />

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Location Switcher & Sync Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {locations.length === 0 ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Load your verified locations from Google Business Profile to edit details or view reviews.
            </span>
          ) : (
            locations.map((loc) => (
              <button
                key={loc.name}
                type="button"
                onClick={() => selectLocation(loc)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  selectedLoc?.name === loc.name
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {loc.title}
              </button>
            ))
          )}
        </div>
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleLoadLocations}
          className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {busy === 'load' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span>Load Business Locations</span>
        </button>
      </div>

      {selectedLoc ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Edit Listing Details */}
          <form
            onSubmit={handleUpdateLocation}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{selectedLoc.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedLoc.primaryCategory || 'Google Listing'}
                  {selectedLoc.address ? ` · ${selectedLoc.address}` : ''}
                </p>
              </div>
              {selectedLoc.mapsUri && (
                <a
                  href={selectedLoc.mapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:underline"
                >
                  <span>View Listing</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Primary Phone
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="+256 700 000000"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Website URL
              </label>
              <div className="relative">
                <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="url"
                  value={editWebsite}
                  onChange={(e) => setEditWebsite(e.target.value)}
                  placeholder="https://yourbusiness.com"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Business Description
              </label>
              <textarea
                rows={4}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Describe your shop, services, and hours for Google Search visitors..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy !== null}
              className="w-full py-2 px-4 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {busy === 'update' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Update on Google</span>
            </button>
          </form>

          {/* Customer Reviews & Replies */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Customer Reviews
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {reviewsMeta
                    ? `${reviewsMeta.avg.toFixed(1)} average rating · ${reviewsMeta.total} total reviews`
                    : 'Fetch customer ratings and reply directly from Briivu.'}
                </p>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleLoadReviews}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {busy === 'reviews' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageSquare className="w-3.5 h-3.5" />}
                <span>Load Reviews</span>
              </button>
            </div>

            {reviews.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                Click Load Reviews to view feedback left for {selectedLoc.title} on Google.
              </div>
            ) : (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {reviews.map((rev) => {
                  const stars = STAR_MAP[rev.starRating] || 5;
                  return (
                    <div
                      key={rev.name || rev.reviewId}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {rev.reviewerName}
                        </span>
                        <div className="flex items-center gap-1 text-amber-500">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`w-3.5 h-3.5 ${i < stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'}`}
                            />
                          ))}
                        </div>
                      </div>
                      {rev.comment && (
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {rev.comment}
                        </p>
                      )}
                      {rev.replyComment ? (
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">Your reply: </span>
                          {rev.replyComment}
                        </div>
                      ) : (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={replyDrafts[rev.name] || ''}
                            onChange={(e) => setReplyDrafts((p) => ({ ...p, [rev.name]: e.target.value }))}
                            placeholder="Write a public reply to this review..."
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={busy !== null || !(replyDrafts[rev.name] || '').trim()}
                            onClick={() => handleReplyReview(rev)}
                            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Reply</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <Building2 className="w-8 h-8 text-sky-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">No Locations Loaded Yet</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Connect your Google account above and click Load Business Locations to inspect and update your store info and reply to customer reviews.
          </p>
        </div>
      )}
    </div>
  );
};
