import React, { useState, useEffect, useCallback } from 'react';
import {
  Crown,
  Sparkles,
  Check,
  ShieldCheck,
  Zap,
  Lock,
  ArrowRight,
  CheckCircle2,
  Calendar,
  Layers,
  RefreshCw,
  ArrowLeft,
  Star,
  QrCode,
  Globe2,
  Clock,
  AlertCircle,
  Cloud,
  CloudOff,
  AlertTriangle,
  HardDrive,
  ShieldAlert,
  RotateCcw,
  Camera,
  CalendarDays,
  Database,
} from 'lucide-react';
import { SubscriptionPlanId, SubscriptionTierId, UserSubscription } from '../types';
import { StorageService } from '../services/storage';
import { PlayBillingService } from '../services/playBillingService';
import { CloudflareService } from '../services/cloudflareService';
import { ExchangeRateService, UsdExchangeRatesSnapshot } from '../services/exchangeRateService';
import { SetDefaultPageButton } from './SetDefaultPageButton';

const PENDING_PESAPAL_STORAGE_KEY = 'brivu_pending_pesapal_tx';

interface UpgradeScreenProps {
  onBack: () => void;
  onSubscriptionChange?: (subscription: UserSubscription | null) => void;
}

export interface SubscriptionTierOption {
  id: SubscriptionTierId;
  name: string;
  tagline: string;
  isAvailable: boolean;
}

export const SUBSCRIPTION_TIERS: SubscriptionTierOption[] = [
  {
    id: 'basic',
    name: 'Basic',
    tagline: 'Current Plan & Limits',
    isAvailable: true,
  },
  {
    id: 'growth',
    name: 'Growth',
    tagline: 'For Growing Teams',
    isAvailable: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'For Large Operations',
    isAvailable: true,
  },
];

export interface PlanOption {
  id: SubscriptionPlanId;
  name: string;
  durationLabel: string;
  price: number;
  formattedPrice: string;
  periodLabel: string;
  monthlyEquivalent: string;
  badge?: string;
  badgeColor?: string;
  description: string;
  monthsCount: number;
  popular?: boolean;
}

export const SUBSCRIPTION_PLANS: PlanOption[] = [
  {
    id: '1-month',
    name: '1 Month',
    durationLabel: 'Monthly Billing',
    price: 5.6,
    formattedPrice: '$5.6',
    periodLabel: '/ month',
    monthlyEquivalent: '$5.60/mo',
    description: 'Cloud sync & live QR hosting for 1 month. Flexible with zero lock-in.',
    monthsCount: 1,
  },
  {
    id: '6-months',
    name: '6 Months',
    durationLabel: '6-Month Plan',
    price: 30.0,
    formattedPrice: '$30.0',
    periodLabel: '/ 6 months',
    monthlyEquivalent: '$5.00/mo',
    badge: 'SAVE 11%',
    badgeColor: 'bg-emerald-500 text-white',
    description: 'Billed $30.00 every 6 months. Continuous cloud sync & QR link hosting.',
    monthsCount: 6,
  },
  {
    id: '1-year',
    name: '1 Year',
    durationLabel: 'Annual Billing',
    price: 55.9,
    formattedPrice: '$55.9',
    periodLabel: '/ year',
    monthlyEquivalent: '$4.66/mo',
    badge: 'BEST VALUE • SAVE 17%',
    badgeColor: 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black shadow-xs',
    description: 'Billed $55.90 annually. 365 days of guaranteed cloud sync, backup & live QR hosting.',
    monthsCount: 12,
    popular: true,
  },
];

export const SUBSCRIPTION_PLANS_BY_TIER: Record<SubscriptionTierId, PlanOption[]> = {
  basic: SUBSCRIPTION_PLANS,
  growth: [
    {
      id: '1-month',
      name: '1 Month',
      durationLabel: 'Monthly Billing',
      price: 15.99,
      formattedPrice: '$15.99',
      periodLabel: '/ month',
      monthlyEquivalent: '$15.99/mo',
      description: 'Briivu Growth monthly billing with expanded team capacity & live QR hosting.',
      monthsCount: 1,
    },
    {
      id: '6-months',
      name: '6 Months',
      durationLabel: '6-Month Plan',
      price: 91.14,
      formattedPrice: '$91.14',
      periodLabel: '/ 6 months',
      monthlyEquivalent: '$15.19/mo',
      badge: 'SAVE 5%',
      badgeColor: 'bg-emerald-500 text-white',
      description: 'Billed $91.14 every 6 months. Continuous cloud sync & live QR hosting.',
      monthsCount: 6,
    },
    {
      id: '1-year',
      name: '1 Year',
      durationLabel: 'Annual Billing',
      price: 172.69,
      formattedPrice: '$172.69',
      periodLabel: '/ year',
      monthlyEquivalent: '$14.39/mo',
      badge: 'BEST VALUE • SAVE 10%',
      badgeColor: 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black shadow-xs',
      description: 'Billed $172.69 annually. Full-year Growth access & live QR hosting.',
      monthsCount: 12,
      popular: true,
    },
  ],
  enterprise: [
    {
      id: '1-month',
      name: '1 Month',
      durationLabel: 'Monthly Billing',
      price: 120,
      formattedPrice: '$120',
      periodLabel: '/ month',
      monthlyEquivalent: '$120/mo',
      description: 'Briivu Enterprise monthly billing for large-scale business operations.',
      monthsCount: 1,
    },
    {
      id: '6-months',
      name: '6 Months',
      durationLabel: '6-Month Plan',
      price: 684,
      formattedPrice: '$684',
      periodLabel: '/ 6 months',
      monthlyEquivalent: '$114/mo',
      badge: 'SAVE 5%',
      badgeColor: 'bg-emerald-500 text-white',
      description: 'Billed $684 every 6 months. Enterprise cloud sync & live QR hosting.',
      monthsCount: 6,
    },
    {
      id: '1-year',
      name: '1 Year',
      durationLabel: 'Annual Billing',
      price: 1296,
      formattedPrice: '$1,296',
      periodLabel: '/ year',
      monthlyEquivalent: '$108/mo',
      badge: 'BEST VALUE • SAVE 10%',
      badgeColor: 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black shadow-xs',
      description: 'Billed $1,296 annually. Full-year Enterprise access & live QR hosting.',
      monthsCount: 12,
      popular: true,
    },
  ],
};

export const UpgradeScreen: React.FC<UpgradeScreenProps> = ({
  onBack,
  onSubscriptionChange,
}) => {
  const [subscription, setSubscription] = useState<UserSubscription | null>(() =>
    StorageService.getSubscription()
  );
  const [selectedTierId, setSelectedTierId] = useState<SubscriptionTierId>(() => {
    const sub = StorageService.getSubscription();
    if (sub?.status === 'active' && sub.tierId) return sub.tierId;
    return 'basic';
  });
  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>('1-year');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [showCancelConfirmModal, setShowCancelConfirmModal] = useState<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const [restoreFeedback, setRestoreFeedback] = useState<{ msg: string; success: boolean } | null>(null);
  const [businessCurrency, setBusinessCurrency] = useState<string>(
    () => StorageService.getProfile().currency || 'UGX'
  );
  const [ratesSnapshot, setRatesSnapshot] = useState<UsdExchangeRatesSnapshot>(() =>
    ExchangeRateService.getCachedOrFallbackRates()
  );
  const isAndroidApp = PlayBillingService.isAndroid();
  const [isRefreshingRates, setIsRefreshingRates] = useState<boolean>(false);

  const refreshLiveRates = useCallback(async (force = false) => {
    setIsRefreshingRates(true);
    try {
      const snap = await ExchangeRateService.fetchLiveUsdRates(force);
      setRatesSnapshot(snap);
    } finally {
      setIsRefreshingRates(false);
    }
  }, []);

  useEffect(() => {
    refreshLiveRates(true);
    const syncCurrency = () => {
      setBusinessCurrency(StorageService.getProfile().currency || 'UGX');
    };
    const handleAuthOrSubUpdate = () => {
      const latestSub = StorageService.getSubscription();
      setSubscription(latestSub);
      if (StorageService.getAuthSession()?.sessionToken) {
        setRestoreFeedback((prev) =>
          prev && !prev.success && prev.msg.toLowerCase().includes('sign in')
            ? { msg: 'Signed in! Tap Subscribe below to continue to Pesapal checkout.', success: true }
            : prev
        );
      }
    };
    window.addEventListener('brivu_data_refreshed', syncCurrency);
    window.addEventListener('storage', syncCurrency);
    window.addEventListener('brivu_auth_changed', handleAuthOrSubUpdate);
    window.addEventListener('brivu_subscription_changed', handleAuthOrSubUpdate);
    return () => {
      window.removeEventListener('brivu_data_refreshed', syncCurrency);
      window.removeEventListener('storage', syncCurrency);
      window.removeEventListener('brivu_auth_changed', handleAuthOrSubUpdate);
      window.removeEventListener('brivu_subscription_changed', handleAuthOrSubUpdate);
    };
  }, [refreshLiveRates]);

  useEffect(() => {
    if (isAndroidApp || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const orderTrackingId =
      url.searchParams.get('OrderTrackingId') ||
      url.searchParams.get('orderTrackingId') ||
      url.searchParams.get('order_tracking_id') ||
      '';
    const merchantReference =
      url.searchParams.get('OrderMerchantReference') ||
      url.searchParams.get('orderMerchantReference') ||
      url.searchParams.get('order_merchant_reference') ||
      '';
    const pesapalReturn = url.searchParams.get('pesapal_return') === '1';
    const pesapalCancelled = url.searchParams.get('pesapal_cancelled') === '1';

    let pendingSaved: { orderTrackingId?: string; merchantReference?: string } | null = null;
    try {
      const raw = sessionStorage.getItem(PENDING_PESAPAL_STORAGE_KEY);
      if (raw) pendingSaved = JSON.parse(raw);
    } catch {}

    if (!pesapalReturn && !pesapalCancelled && !orderTrackingId) {
      return;
    }

    url.searchParams.delete('OrderTrackingId');
    url.searchParams.delete('OrderMerchantReference');
    url.searchParams.delete('OrderNotificationType');
    url.searchParams.delete('pesapal_return');
    url.searchParams.delete('pesapal_cancelled');
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);

    if (pesapalCancelled) {
      try {
        sessionStorage.removeItem(PENDING_PESAPAL_STORAGE_KEY);
      } catch {}
      setRestoreFeedback({
        msg: 'Pesapal checkout was cancelled. No payment was charged.',
        success: false,
      });
      return;
    }

    const trackingToVerify = orderTrackingId || pendingSaved?.orderTrackingId || '';
    const refToVerify = merchantReference || pendingSaved?.merchantReference || '';
    let cancelled = false;

    setIsRestoring(true);
    setRestoreFeedback({
      msg: 'Verifying your Pesapal payment...',
      success: true,
    });

    CloudflareService.verifyPesapalSubscriptionOrder({
      orderTrackingId: trackingToVerify || undefined,
      merchantReference: refToVerify || undefined,
    }).then((res) => {
      if (cancelled) return;
      setIsRestoring(false);
      if (res.ok && res.verified && res.subscription) {
        try {
          sessionStorage.removeItem(PENDING_PESAPAL_STORAGE_KEY);
        } catch {}
        StorageService.saveSubscription(res.subscription);
        setSubscription(res.subscription);
        if (res.subscription.tierId) {
          setSelectedTierId(res.subscription.tierId);
        }
        if (res.subscription.planId) {
          setSelectedPlanId(res.subscription.planId);
        }
        if (onSubscriptionChange) {
          onSubscriptionChange(res.subscription);
        }
        void CloudflareService.syncAllToCloudflare().catch(() => {});
        setIsSuccess(true);
        setRestoreFeedback(null);
        setSuccessToast(`Subscribed to Briivu ${res.subscription.planName} via Pesapal!`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setRestoreFeedback({
          msg: res.error || res.message || 'Your Pesapal payment is being processed. Tap "Verify Web Subscription" in a moment.',
          success: false,
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isAndroidApp, onSubscriptionChange]);

  const formatPlanAmount = (usdAmount: number) =>
    ExchangeRateService.convertFromUsd(usdAmount, businessCurrency, ratesSnapshot.rates);

  const liveRateLabel = ExchangeRateService.formatUsdRateLabel(businessCurrency, ratesSnapshot.rates);

  const handleRestorePurchases = async () => {
    setIsRestoring(true);
    setRestoreFeedback(null);

    if (!isAndroidApp) {
      let pendingSaved: { orderTrackingId?: string; merchantReference?: string } | null = null;
      try {
        const raw = sessionStorage.getItem(PENDING_PESAPAL_STORAGE_KEY);
        if (raw) pendingSaved = JSON.parse(raw);
      } catch {}

      const verifyRes = await CloudflareService.verifyPesapalSubscriptionOrder({
        orderTrackingId: pendingSaved?.orderTrackingId,
        merchantReference: pendingSaved?.merchantReference,
      });

      if (verifyRes.ok && verifyRes.verified && verifyRes.subscription) {
        try {
          sessionStorage.removeItem(PENDING_PESAPAL_STORAGE_KEY);
        } catch {}
        StorageService.saveSubscription(verifyRes.subscription);
        setSubscription(verifyRes.subscription);
        if (onSubscriptionChange) {
          onSubscriptionChange(verifyRes.subscription);
        }
        setIsRestoring(false);
        setRestoreFeedback({
          msg: verifyRes.message || `Verified active ${verifyRes.subscription.planName} via Pesapal.`,
          success: true,
        });
        return;
      }

      const syncRes = await CloudflareService.syncSubscriptionStatusToCloud();
      setIsRestoring(false);
      const updatedSub = StorageService.getSubscription();
      if (syncRes.success && syncRes.isSubscribed && updatedSub?.status === 'active') {
        setSubscription(updatedSub);
        if (onSubscriptionChange) {
          onSubscriptionChange(updatedSub);
        }
        setRestoreFeedback({
          msg: `Active ${updatedSub.planName} restored to your browser session.`,
          success: true,
        });
      } else {
        setRestoreFeedback({
          msg: verifyRes.error || verifyRes.message || syncRes.message || 'No completed Pesapal subscription was found for this account.',
          success: false,
        });
      }
      return;
    }

    const res = await PlayBillingService.restorePurchases();
    setIsRestoring(false);

    if (res.restored && res.subscription) {
      if (onSubscriptionChange) {
        onSubscriptionChange(res.subscription);
      }
      setSubscription(res.subscription);
      setRestoreFeedback({ msg: res.message, success: true });
    } else {
      setRestoreFeedback({ msg: res.message, success: false });
    }
  };

  const activeTierPlans = SUBSCRIPTION_PLANS_BY_TIER[selectedTierId] || SUBSCRIPTION_PLANS;
  const selectedPlan = activeTierPlans.find((p) => p.id === selectedPlanId) || activeTierPlans[2];
  const selectedPlanLocal = formatPlanAmount(selectedPlan.price);
  const monthlyStartingLocal = formatPlanAmount(activeTierPlans[0].price);
  const isAdmin = StorageService.isCurrentUserAdmin();
  const isCurrentlyActive = (subscription && subscription.status === 'active') || isAdmin;

  // Distinguish real timed subscriptions (Pesapal / Google Play) from synthetic 2099 lifetime admin fallback
  const subExpiryMs = subscription?.expiresAt ? Date.parse(subscription.expiresAt) : NaN;
  const hasRealTimedExpiry =
    subscription?.status === 'active' &&
    Number.isFinite(subExpiryMs) &&
    subExpiryMs < Date.UTC(2050, 0, 1);

  const daysRemaining = hasRealTimedExpiry
    ? Math.max(0, Math.ceil((subExpiryMs - Date.now()) / (1000 * 60 * 60 * 24)))
    : isAdmin
    ? null
    : subscription && subscription.expiresAt
    ? Math.max(0, Math.ceil((new Date(subscription.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : 0;

  const selectedTier = SUBSCRIPTION_TIERS.find((t) => t.id === selectedTierId) || SUBSCRIPTION_TIERS[0];
  const activeTierName =
    subscription?.tierId === 'growth'
      ? 'Growth'
      : subscription?.tierId === 'enterprise'
      ? 'Enterprise'
      : 'Basic';

  const handleSubscribe = async () => {
    setIsProcessing(true);
    setSuccessToast(null);
    setRestoreFeedback(null);

    if (!isAndroidApp) {
      const session = StorageService.getAuthSession();
      if (!session?.sessionToken) {
        setIsProcessing(false);
        setRestoreFeedback({
          msg: 'Please sign in to your Briivu account first to continue to Pesapal checkout.',
          success: false,
        });
        window.dispatchEvent(
          new CustomEvent('brivu_open_auth_modal', {
            detail: {
              openSignInDirectly: true,
              notice: 'Sign in or create a Briivu account to activate your Pesapal subscription.',
            },
          })
        );
        return;
      }

      const checkout = await CloudflareService.createPesapalSubscriptionCheckout({
        tierId: selectedTierId,
        planId: selectedPlan.id,
        currency: businessCurrency,
      });

      if (!checkout.ok || !checkout.redirectUrl) {
        setIsProcessing(false);
        if (checkout.authRequired) {
          window.dispatchEvent(
            new CustomEvent('brivu_open_auth_modal', {
              detail: {
                openSignInDirectly: true,
                notice: 'Sign in or create a Briivu account to activate your Pesapal subscription.',
              },
            })
          );
        }
        setRestoreFeedback({
          msg: checkout.error || 'Could not launch Pesapal checkout. Please try again.',
          success: false,
        });
        return;
      }

      try {
        sessionStorage.setItem(
          PENDING_PESAPAL_STORAGE_KEY,
          JSON.stringify({
            orderTrackingId: checkout.orderTrackingId || '',
            merchantReference: checkout.merchantReference || '',
            tierId: selectedTierId,
            planId: selectedPlan.id,
          })
        );
      } catch {}

      window.location.href = checkout.redirectUrl;
      return;
    }

    try {
      const result = await PlayBillingService.purchaseSubscription(
        selectedPlan.id,
        'google_play',
        selectedTierId
      );
      setIsProcessing(false);

      if (result.success && result.subscription) {
        StorageService.saveSubscription(result.subscription);
        setSubscription(result.subscription);
        if (onSubscriptionChange) {
          onSubscriptionChange(result.subscription);
        }
        setIsSuccess(true);
        setSuccessToast(`Subscribed to Briivu ${selectedTier.name} (${selectedPlan.name} — ${selectedPlanLocal.formatted}) via Google Play Billing!`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (!result.userCancelled) {
        setRestoreFeedback({
          msg: result.error || 'Google Play Store connection required. Subscriptions are processed via Google Play Billing.',
          success: false,
        });
      }
    } catch (err: any) {
      setIsProcessing(false);
      setRestoreFeedback({
        msg: err?.message || 'Google Play Billing product not available. App bundle and subscription products must be configured in Google Play Console.',
        success: false,
      });
    }
  };

  const handleConfirmCancel = () => {
    StorageService.clearSubscription();
    setSubscription(null);
    if (onSubscriptionChange) {
      onSubscriptionChange(null);
    }
    setShowCancelConfirmModal(false);
    setSuccessToast('Subscription has been canceled.');
    setTimeout(() => setSuccessToast(null), 3500);
  };

  return (
    <div className="space-y-5 pb-28 animate-fadeIn max-w-2xl mx-auto px-1 sm:px-0">
      {/* Toast Notification */}
      {successToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold shadow-2xl flex items-center gap-2 border border-slate-700/50 dark:border-slate-300/50 animate-bounce">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Top Navigation Bar with Back Button */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          id="btn-upgrade-back"
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 active:scale-95 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
            Subscription Plans
          </h1>
          {isCurrentlyActive && (
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500 text-white leading-none shadow-xs">
              ACTIVE {activeTierName.toUpperCase()}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <SetDefaultPageButton
            compact
            config={{
              screen: 'upgrade',
              label: 'Upgrade',
            }}
          />
          <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Crown className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Success Celebration Card */}
      {isSuccess && (
        <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/30 border-2 border-emerald-500/50 shadow-xl space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/30">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-black text-emerald-950 dark:text-emerald-200">
                Briivu {activeTierName} Active
              </h2>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                {subscription?.planName || selectedPlan.name} ({subscription?.formattedPrice || selectedPlanLocal.formatted}) activated via {isAndroidApp ? 'Google Play' : 'Pesapal'}.
              </p>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Valid Until:</span>
              <strong className="text-slate-800 dark:text-slate-200">
                {hasRealTimedExpiry && subscription?.expiresAt
                  ? new Date(subscription.expiresAt).toLocaleDateString()
                  : isAdmin
                  ? 'Lifetime Unlimited'
                  : subscription?.expiresAt
                  ? new Date(subscription.expiresAt).toLocaleDateString()
                  : 'Active'}
              </strong>
            </div>
            {daysRemaining !== null && (
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Days Remaining:</span>
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {daysRemaining} {daysRemaining === 1 ? 'day' : 'days'}
                </strong>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onBack}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition active:scale-98 cursor-pointer"
          >
            Return to App
          </button>
        </div>
      )}

      {/* Hero Header Card */}
      <div className="relative rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white shadow-2xl border border-amber-500/30 overflow-hidden">
        <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-36 h-36 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center shadow-md shadow-amber-500/30">
                <Crown className="w-4 h-4 fill-slate-950" />
              </div>
              <span className="text-xs font-black tracking-wider uppercase text-amber-400">
                Briivu Plans
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Basic • Growth • Enterprise
            </h2>
          </div>

          <div className="shrink-0 p-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 text-center sm:text-right w-full sm:w-auto">
            <span className="text-[10px] text-indigo-200 font-bold block uppercase tracking-wider">
              {selectedTier.name} Starting From
            </span>
            <div className="flex items-baseline justify-center sm:justify-end gap-1">
              <span className="text-2xl font-black text-amber-400">{monthlyStartingLocal.formatted}</span>
              <span className="text-xs text-indigo-200">/ mo</span>
            </div>
            {businessCurrency !== 'USD' && (
              <span className="text-[10px] text-indigo-200/80 font-semibold block">
                ≈ {activeTierPlans[0].formattedPrice} USD
              </span>
            )}
            <span className="text-[10px] text-emerald-400 font-bold block mt-0.5">
              Cancel Anytime
            </span>
          </div>
        </div>

        {/* If user already has an active subscription, display current status badge */}
        {isCurrentlyActive && (
          <div className="relative z-10 mt-4 pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                <strong>Active Plan:</strong>{' '}
                {hasRealTimedExpiry
                  ? `${subscription?.planName}${subscription?.formattedPrice ? ` (${subscription.formattedPrice})` : ''}`
                  : isAdmin
                  ? 'Enterprise (Lifetime Admin)'
                  : `${subscription?.planName}${subscription?.formattedPrice ? ` (${subscription.formattedPrice})` : ''}`}
              </span>
            </div>
            <div className="flex items-center gap-3 text-indigo-200 text-[11px]">
              {isAdmin && !hasRealTimedExpiry ? (
                <span className="flex items-center gap-1 text-emerald-300 font-bold">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Lifetime Unlimited Access</span>
                </span>
              ) : (
                <>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>{daysRemaining} {daysRemaining === 1 ? 'day' : 'days'} remaining</span>
                  </span>
                  {subscription?.expiresAt && (
                    <span>Expires: {new Date(subscription.expiresAt).toLocaleDateString()}</span>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Subscription Plan Tiers (Basic, Growth, Enterprise) */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider px-1">
          Select Plan Tier
        </h3>
        <div className="grid grid-cols-3 gap-2">
          {SUBSCRIPTION_TIERS.map((tier) => {
            const isTierSelected = selectedTierId === tier.id;
            const tierMonthlyPlan = (SUBSCRIPTION_PLANS_BY_TIER[tier.id] || SUBSCRIPTION_PLANS)[0];
            const tierStartingLocal = formatPlanAmount(tierMonthlyPlan.price);
            return (
              <button
                key={tier.id}
                id={`tier-tab-${tier.id}`}
                type="button"
                onClick={() => {
                  setSelectedTierId(tier.id);
                  setRestoreFeedback(null);
                }}
                className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                  isTierSelected
                    ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 shadow-md ring-2 ring-amber-500/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {tier.name}
                  </span>
                  {isTierSelected && (
                    <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 leading-tight truncate">
                  {tierStartingLocal.formatted}/mo
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Subscription Benefits */}
      <div className="rounded-3xl p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
          {selectedTier.name} Plan — What's Included
        </h3>
        <ul className="space-y-2.5">
          {selectedTierId === 'basic' && (
            <>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <span>Remove ads</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4" />
                </div>
                <span>Unlock cloud sync for QR code info and business info</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <span>200 MB cloud storage for QR code and business info hosting</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <HardDrive className="w-4 h-4" />
                </div>
                <span>Unlock Google Drive sync for receipts, invoices and inventory</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
                <span>QR Codes: Menu / Images (up to 5 photos), Rooms (up to 10 photos), Contacts, Socials, Location &amp; WiFi</span>
              </li>
            </>
          )}

          {selectedTierId === 'growth' && (
            <>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <span>Remove ads</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4" />
                </div>
                <span>Unlock cloud sync for all — all files saved to cloud automatically</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <span>1 GB cloud storage</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <HardDrive className="w-4 h-4" />
                </div>
                <span>Unlock Google Drive sync</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
                <span>Upload 15 images for Menu / Images and 25 images for Rooms</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <span>Create events &amp; unlock Events QR codes</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <span>Includes Menu, Rooms, Contacts, Socials, Location &amp; WiFi QR codes</span>
              </li>
            </>
          )}

          {selectedTierId === 'enterprise' && (
            <>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <span>Remove ads</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4" />
                </div>
                <span>Unlock cloud sync — all files saved to cloud automatically</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <HardDrive className="w-4 h-4" />
                </div>
                <span>Unlock Google Drive sync</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <span>30 GB cloud storage</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Globe2 className="w-4 h-4" />
                </div>
                <span>Get free business website (upload 30 website photos &amp; 50 item photos)</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
                <span>Upload up to 50 Menu / Images photos and 100 Rooms photos</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <span>Unlock Hotel Orders &amp; Customer Self-Ordering QR (Menu, Rooms &amp; Services)</span>
              </li>
              <li className="flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <div className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <span>Create events + Menu, Rooms, Contacts, Socials, Location &amp; WiFi QR codes</span>
              </li>
            </>
          )}
        </ul>
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            For free users, all data stays on your device, and Website &amp; Events sections require upgrading (Growth unlocks Events; Enterprise unlocks Business Website, Hotel Orders &amp; Customer Orders QR). Menu, Rooms, Contacts, Socials, Location &amp; WiFi QR codes are allowed across Basic, Growth &amp; Enterprise.
          </p>
        </div>
      </div>

      {/* Subscription Plans Selection Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1 gap-2 flex-wrap">
          <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
            Choose a {selectedTier.name} Plan
          </h3>
          <div className="flex items-center gap-2">
            {liveRateLabel && (
              <button
                type="button"
                onClick={() => refreshLiveRates(true)}
                disabled={isRefreshingRates}
                title="Refresh live dollar exchange rate"
                className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-lg cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition"
              >
                <RefreshCw className={`w-2.5 h-2.5 ${isRefreshingRates ? 'animate-spin' : ''}`} />
                <span>{liveRateLabel}</span>
              </button>
            )}
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-lg">
              Instant Activation
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {activeTierPlans.map((plan) => {
            const isSelected = selectedPlanId === plan.id;
            const localPlanPrice = formatPlanAmount(plan.price);
            return (
              <button
                key={`${selectedTierId}-${plan.id}`}
                id={`plan-card-${plan.id}`}
                type="button"
                onClick={() => setSelectedPlanId(plan.id)}
                className={`w-full text-left p-4 rounded-2xl border-2 transition-all relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/25 shadow-lg shadow-amber-500/10 ring-2 ring-amber-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                {/* Left: Radio and Plan Info */}
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'border-amber-500 bg-amber-500 text-slate-950'
                        : 'border-slate-300 dark:border-slate-600 bg-transparent'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-base text-slate-900 dark:text-white">
                        {plan.name}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        ({plan.durationLabel})
                      </span>
                      {plan.badge && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                            plan.badgeColor || 'bg-amber-500 text-white'
                          }`}
                        >
                          {plan.badge}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Price Display */}
                <div className="sm:text-right shrink-0 pl-8 sm:pl-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                  <div className="flex items-baseline sm:justify-end gap-1">
                    <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                      {localPlanPrice.formatted}
                    </span>
                    <span className="text-xs text-slate-400 font-semibold">
                      {plan.periodLabel}
                    </span>
                  </div>
                  {businessCurrency !== 'USD' && (
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                      {plan.formattedPrice} USD
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Subscription Action Button */}
      <div className="space-y-2.5 pt-1">
        <button
          id="btn-page-subscribe"
          type="button"
          disabled={isProcessing}
          onClick={handleSubscribe}
          className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-sm sm:text-base shadow-xl shadow-amber-500/25 active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
        >
          {isProcessing ? (
            <>
              <RefreshCw className="w-5 h-5 animate-spin" />
              <span>{isAndroidApp ? 'Processing...' : 'Opening Pesapal Checkout...'}</span>
            </>
          ) : (
            <>
              <Crown className="w-5 h-5 fill-white" />
              <span>
                {isAndroidApp
                  ? isCurrentlyActive
                    ? `Switch ${selectedTier.name} Plan`
                    : `Subscribe to ${selectedTier.name}`
                  : isCurrentlyActive
                  ? `Switch ${selectedTier.name} Plan via Pesapal`
                  : `Subscribe with Pesapal (${selectedTier.name})`}{' '}
                — {selectedPlanLocal.formatted} ({selectedPlan.periodLabel.replace('/ ', '')})
              </span>
              <ArrowRight className="w-5 h-5" />
            </>
          )}
        </button>

        {isCurrentlyActive && !isAdmin && (
          <div className="text-center">
            <button
              id="btn-cancel-subscription"
              type="button"
              onClick={() => setShowCancelConfirmModal(true)}
              className="text-xs text-rose-500 hover:text-rose-600 font-semibold underline py-1 transition cursor-pointer"
            >
              Cancel Subscription
            </button>
          </div>
        )}

        <div className="flex items-center justify-center gap-2 text-xs text-slate-400 font-medium pt-1 text-center">
          <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>{isAndroidApp ? 'Secured by Google Play Billing' : 'Secured by Pesapal (Card & Mobile Money)'}</span>
        </div>

        {/* Restore Purchases Button */}
        <div className="text-center pt-2">
          <button
            id="btn-restore-purchases"
            type="button"
            disabled={isRestoring}
            onClick={handleRestorePurchases}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 py-2 px-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 transition active:scale-95 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isRestoring ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{isAndroidApp ? 'Restoring Purchases...' : 'Verifying Payment...'}</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAndroidApp ? 'Restore Previous Subscription' : 'Verify Web Subscription'}</span>
              </>
            )}
          </button>
        </div>

        {restoreFeedback && (
          <div className={`p-3 rounded-2xl text-xs font-medium text-center border animate-fadeIn ${restoreFeedback.success ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200' : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'}`}>
            {restoreFeedback.msg}
          </div>
        )}
      </div>

      {/* In-App Cancel Subscription Confirmation Modal */}
      {showCancelConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4 animate-scaleUp">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Cancel Subscription?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Are you sure you want to cancel your subscription? Your data will remain stored on your local device and live QR code hosting will be paused.
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <button
                id="btn-confirm-cancel-subscription"
                type="button"
                onClick={handleConfirmCancel}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md transition active:scale-98 cursor-pointer"
              >
                Yes, Cancel Subscription
              </button>
              <button
                id="btn-keep-subscription"
                type="button"
                onClick={() => setShowCancelConfirmModal(false)}
                className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition active:scale-98 cursor-pointer"
              >
                Keep Subscription
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
