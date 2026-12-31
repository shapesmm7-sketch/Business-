import React, { useState, useEffect, useCallback } from 'react';
import {
  Crown,
  Sparkles,
  Check,
  CheckCircle2,
  ShieldCheck,
  Zap,
  X,
  ShieldAlert,
  CreditCard,
  RefreshCw,
  ArrowRight,
  Cloud,
  QrCode,
  Infinity as InfinityIcon,
  Layers,
  Lock,
  RotateCcw,
  Smartphone,
  ExternalLink,
} from 'lucide-react';
import { StorageService } from '../services/storage';
import { PlayBillingService } from '../services/playBillingService';
import { CloudflareService } from '../services/cloudflareService';
import { ExchangeRateService, UsdExchangeRatesSnapshot } from '../services/exchangeRateService';
import { SubscriptionPlanId, SubscriptionTierId, UserSubscription } from '../types';
import { SUBSCRIPTION_TIERS, SUBSCRIPTION_PLANS_BY_TIER } from './UpgradeScreen';

const PENDING_PESAPAL_STORAGE_KEY = 'brivu_pending_pesapal_tx';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSubscription: UserSubscription | null;
  onSubscriptionChange: (subscription: UserSubscription | null) => void;
}

interface PlanOption {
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
  googlePlayProductId: string;
}

export const SUBSCRIPTION_PLANS: PlanOption[] = [
  {
    id: '1-month',
    name: '1 Month',
    durationLabel: 'Monthly',
    price: 5.6,
    formattedPrice: '$5.6',
    periodLabel: '/ month',
    monthlyEquivalent: '$5.60/mo',
    description: 'Flexible monthly billing with zero lock-in. Cancel anytime.',
    monthsCount: 1,
    googlePlayProductId: 'brivu_pro_monthly',
  },
  {
    id: '6-months',
    name: '6 Months',
    durationLabel: '6 Months',
    price: 30.0,
    formattedPrice: '$30.0',
    periodLabel: '/ 6 months',
    monthlyEquivalent: '$5.00/mo',
    badge: 'SAVE 11%',
    badgeColor: 'bg-emerald-500 text-white',
    description: 'Billed $30.00 every 6 months. Great balance of savings & flexibility.',
    monthsCount: 6,
    googlePlayProductId: 'brivu_pro_6months',
  },
  {
    id: '1-year',
    name: '1 Year',
    durationLabel: '1 Year',
    price: 55.9,
    formattedPrice: '$55.9',
    periodLabel: '/ year',
    monthlyEquivalent: '$4.66/mo',
    badge: 'BEST VALUE • SAVE 17%',
    badgeColor: 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black',
    description: 'Billed $55.90 annually. Maximum savings and full Basic access.',
    monthsCount: 12,
    googlePlayProductId: 'brivu_pro_yearly',
  },
];

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  isOpen,
  onClose,
  currentSubscription,
  onSubscriptionChange,
}) => {
  const [selectedTierId, setSelectedTierId] = useState<SubscriptionTierId>('basic');
  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>('1-year');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const [paymentStep, setPaymentStep] = useState<'select' | 'confirm' | 'success'>('select');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'google_play' | 'card' | 'gpay' | 'momo'>('google_play');
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string>('');
  const [restoreFeedback, setRestoreFeedback] = useState<{ msg: string; success: boolean } | null>(null);
  const [businessCurrency, setBusinessCurrency] = useState<string>(
    () => StorageService.getProfile().currency || 'UGX'
  );
  const [ratesSnapshot, setRatesSnapshot] = useState<UsdExchangeRatesSnapshot>(() =>
    ExchangeRateService.getCachedOrFallbackRates()
  );
  const [isRefreshingRates, setIsRefreshingRates] = useState<boolean>(false);
  const isAndroidApp = PlayBillingService.isAndroid();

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
    if (isOpen) {
      setBusinessCurrency(StorageService.getProfile().currency || 'UGX');
      refreshLiveRates(true);
    }
    const syncCurrency = () => {
      setBusinessCurrency(StorageService.getProfile().currency || 'UGX');
    };
    const handleAuthOrSubUpdate = () => {
      if (StorageService.getAuthSession()?.sessionToken) {
        setRestoreFeedback((prev) =>
          prev && !prev.success && prev.msg.toLowerCase().includes('sign in')
            ? { msg: 'Signed in! Tap Subscribe below to continue to Pesapal checkout.', success: true }
            : prev
        );
      }
      const latestSub = StorageService.getSubscription();
      if (latestSub && latestSub.status === 'active') {
        onSubscriptionChange(latestSub);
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
  }, [isOpen, refreshLiveRates, onSubscriptionChange]);

  if (!isOpen) return null;

  const formatPlanAmount = (usdAmount: number) =>
    ExchangeRateService.convertFromUsd(usdAmount, businessCurrency, ratesSnapshot.rates);

  const liveRateLabel = ExchangeRateService.formatUsdRateLabel(businessCurrency, ratesSnapshot.rates);

  const selectedTier = SUBSCRIPTION_TIERS.find((t) => t.id === selectedTierId) || SUBSCRIPTION_TIERS[0];
  const activeTierPlans = SUBSCRIPTION_PLANS_BY_TIER[selectedTierId] || SUBSCRIPTION_PLANS;
  const selectedPlan = activeTierPlans.find((p) => p.id === selectedPlanId) || activeTierPlans[2];
  const selectedPlanLocal = formatPlanAmount(selectedPlan.price);
  const isCurrentlyActive = currentSubscription && currentSubscription.status === 'active';
  const activeTierName =
    currentSubscription?.tierId === 'growth'
      ? 'Growth'
      : currentSubscription?.tierId === 'enterprise'
      ? 'Enterprise'
      : 'Basic';

  const handleSubscribe = async () => {
    setIsProcessing(true);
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

    const result = await PlayBillingService.purchaseSubscription(
      selectedPlan.id,
      selectedPaymentMethod,
      selectedTierId
    );

    setIsProcessing(false);
    if (result.success && result.subscription) {
      onSubscriptionChange(result.subscription);
      setActionSuccessMessage(`Successfully subscribed to Briivu ${selectedTier.name} (${selectedPlan.name}) for ${selectedPlanLocal.formatted} via Google Play Billing!`);
      setPaymentStep('success');
    } else if (!result.userCancelled) {
      setRestoreFeedback({
        msg: result.error || 'Subscription checkout could not be completed.',
        success: false,
      });
    }
  };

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
        onSubscriptionChange(verifyRes.subscription);
        void CloudflareService.syncAllToCloudflare().catch(() => {});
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
        onSubscriptionChange(updatedSub);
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
      onSubscriptionChange(res.subscription);
      setRestoreFeedback({ msg: res.message, success: true });
    } else {
      setRestoreFeedback({ msg: res.message, success: false });
    }
  };

  const [showCancelConfirm, setShowCancelConfirm] = useState<boolean>(false);

  const handleCancelSub = () => {
    StorageService.clearSubscription();
    onSubscriptionChange(null);
    setShowCancelConfirm(false);
    setActionSuccessMessage('Subscription has been canceled.');
  };

  const features = [
    {
      title: 'Cloud Sync & Data Loss Protection',
      desc: 'Save and synchronize all your receipts and records to the cloud so you never lose them if the app is uninstalled.',
      icon: Cloud,
    },
    {
      title: 'Live QR Code & Business Link Hosting',
      desc: 'Host your live business menu and online receipts so customers can scan and view them anytime.',
      icon: QrCode,
    },
    {
      title: 'Unlimited Digital Receipts & Invoices',
      desc: 'Generate, print, and share unlimited PDF receipts with customizable prefixes and auto-incrementing numbers.',
      icon: InfinityIcon,
    },
    {
      title: 'Custom Brand Identity & Colors',
      desc: 'Upload high-resolution logos, authorized digital signatures, and custom palette presets on every receipt.',
      icon: Sparkles,
    },
    {
      title: 'Multi-Worker & Commission Ledger',
      desc: 'Track employee attendance, sales commissions, salaries, and incident loss deductions automatically.',
      icon: Layers,
    },
    {
      title: 'Inventory Tracking & Barcode Scanner',
      desc: 'Real-time stock deduction, barcode camera scanning, profit margins, and automated low-stock warnings.',
      icon: Zap,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden text-slate-900 dark:text-white">
        
        {/* Header with Visual Banner */}
        <div className="relative bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 dark:from-black dark:via-indigo-950 dark:to-slate-950 text-white p-5 sm:p-6 shrink-0 overflow-hidden">
          {/* Subtle Ambient Glow */}
          <div className="absolute top-0 right-0 w-44 h-44 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />

          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition active:scale-95"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/30">
              <Crown className="w-5 h-5 fill-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black tracking-tight text-white">Briivu Plans</h2>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 tracking-wider">
                  Basic • Growth • Enterprise
                </span>
              </div>
              <p className="text-xs text-indigo-200/90 font-medium">
                Unlock full business potential without limitations
              </p>
            </div>
          </div>

          {/* Active status banner if already subscribed */}
          {(isCurrentlyActive || StorageService.isCurrentUserAdmin()) && (() => {
            const subExpMs = currentSubscription?.expiresAt ? Date.parse(currentSubscription.expiresAt) : NaN;
            const hasRealExpiry =
              currentSubscription?.status === 'active' &&
              Number.isFinite(subExpMs) &&
              subExpMs < Date.UTC(2050, 0, 1);
            const modalDaysRemaining = hasRealExpiry
              ? Math.max(0, Math.ceil((subExpMs - Date.now()) / (1000 * 60 * 60 * 24)))
              : null;

            return (
              <div className="mt-3 p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    <strong>Active Plan:</strong>{' '}
                    {hasRealExpiry
                      ? `${currentSubscription?.planName} (${modalDaysRemaining} ${modalDaysRemaining === 1 ? 'day' : 'days'} left • Expires: ${new Date(currentSubscription!.expiresAt).toLocaleDateString()})`
                      : StorageService.isCurrentUserAdmin()
                      ? 'Enterprise (Lifetime Admin)'
                      : `${currentSubscription?.planName} (Expires: ${
                          currentSubscription?.expiresAt
                            ? new Date(currentSubscription.expiresAt).toLocaleDateString()
                            : 'Active'
                        })`}
                  </span>
                </div>
                <span className="text-[10px] uppercase font-extrabold bg-emerald-500 text-slate-950 px-1.5 py-0.5 rounded">
                  {activeTierName.toUpperCase()}
                </span>
              </div>
            );
          })()}
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1">
          {paymentStep === 'success' ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-xl">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Welcome to Briivu {selectedTier.name}!
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                  {actionSuccessMessage || `Your ${selectedTier.name} subscription is now active. All cloud sync, QR hosting, and ad-free features are unlocked.`}
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-left max-w-xs mx-auto space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Selected Tier:</span>
                  <strong className="text-slate-900 dark:text-white">{selectedPlan.name}</strong>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Amount:</span>
                  <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{selectedPlanLocal.formatted}</strong>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Status:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">Active</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition active:scale-98"
              >
                Continue to App
              </button>
            </div>
          ) : (
            <>
              {/* Plan Tier Switcher: Basic, Growth, Enterprise */}
              <div className="grid grid-cols-3 gap-2">
                {SUBSCRIPTION_TIERS.map((tier) => {
                  const isTierSelected = selectedTierId === tier.id;
                  const tierMonthlyPlan = (SUBSCRIPTION_PLANS_BY_TIER[tier.id] || SUBSCRIPTION_PLANS)[0];
                  const tierStartingLocal = formatPlanAmount(tierMonthlyPlan.price);
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => {
                        setSelectedTierId(tier.id);
                        setRestoreFeedback(null);
                      }}
                      className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                        isTierSelected
                          ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {tier.name}
                      </span>
                      <span className="text-[10px] font-bold leading-tight text-emerald-700 dark:text-emerald-400 truncate">
                        {tierStartingLocal.formatted}/mo
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Tier Benefits & Cloud Sync Notice */}
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/80 space-y-2 text-xs">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-black">
                  <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{selectedTier.name} Plan Benefits &amp; Limits</span>
                </div>
                {selectedTierId === 'basic' && (
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300 text-[11px] list-disc pl-4">
                    <li>Remove all ads &amp; unlock Google Drive sync</li>
                    <li>Unlock cloud sync for QR hosting &amp; <strong>200 MB</strong> cloud storage</li>
                    <li>Menu / Images (up to 5 photos), Rooms (up to 10 photos), Contacts, Socials, Location &amp; WiFi QR codes</li>
                    <li className="text-slate-500 dark:text-slate-400">Website &amp; Events sections require Growth / Enterprise</li>
                  </ul>
                )}
                {selectedTierId === 'growth' && (
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300 text-[11px] list-disc pl-4">
                    <li>Remove ads &amp; unlock Google Drive sync</li>
                    <li>Unlock cloud sync for all — all files saved to cloud automatically</li>
                    <li><strong>1 GB</strong> cloud storage</li>
                    <li>Upload up to <strong>15 Menu / Images</strong> &amp; <strong>25 Rooms</strong> photos</li>
                    <li><strong>Create Events</strong> + Menu, Rooms, Contacts, Socials, Location &amp; WiFi QR codes</li>
                  </ul>
                )}
                {selectedTierId === 'enterprise' && (
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300 text-[11px] list-disc pl-4">
                    <li>Remove ads, unlock cloud sync (auto-save for all files) &amp; Google Drive sync</li>
                    <li><strong>30 GB</strong> cloud storage</li>
                    <li><strong>Free Business Website</strong>: upload up to <strong>30 website photos</strong> &amp; <strong>50 item photos</strong></li>
                    <li>Upload up to <strong>50 Menu / Images</strong> &amp; <strong>100 Rooms</strong> photos</li>
                    <li><strong>Create Events</strong> + Menu, Rooms, Contacts, Socials, Location &amp; WiFi QR codes</li>
                  </ul>
                )}
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-[11px] pt-1 border-t border-amber-200/70 dark:border-amber-800/50">
                  Without an active subscription, records stay local on your phone and Website &amp; Events sections remain locked.
                </p>
              </div>

              {/* Subscription Plans Selection */}
              <div>
                <div className="flex items-center justify-between mb-2.5 gap-2 flex-wrap">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Select Your {selectedTier.name} Plan
                  </span>
                  <div className="flex items-center gap-2">
                    {liveRateLabel && (
                      <button
                        type="button"
                        onClick={() => refreshLiveRates(true)}
                        disabled={isRefreshingRates}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-lg cursor-pointer"
                      >
                        <RefreshCw className={`w-2.5 h-2.5 ${isRefreshingRates ? 'animate-spin' : ''}`} />
                        <span>{liveRateLabel}</span>
                      </button>
                    )}
                    <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold">
                      Cancel Anytime
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {activeTierPlans.map((plan) => {
                    const isSelected = selectedPlanId === plan.id;
                    const localPlanPrice = formatPlanAmount(plan.price);
                    return (
                      <button
                        key={`${selectedTierId}-${plan.id}`}
                        type="button"
                        onClick={() => setSelectedPlanId(plan.id)}
                        className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all relative flex items-center justify-between gap-3 cursor-pointer ${
                          isSelected
                            ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/30 shadow-md shadow-amber-500/10'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800/40'
                        }`}
                      >
                        {/* Radio Check Indicator */}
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
                              <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                                {plan.name}
                              </span>
                              {plan.badge && (
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded-full ${
                                    plan.badgeColor || 'bg-amber-500 text-white'
                                  }`}
                                >
                                  {plan.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                              {plan.id === '6-months'
                                ? `Billed ${localPlanPrice.formatted} every 6 months.`
                                : plan.id === '1-year'
                                ? `Billed ${localPlanPrice.formatted} annually. Full ${selectedTier.name} access.`
                                : plan.description}
                            </p>
                          </div>
                        </div>

                        {/* Price Display */}
                        <div className="text-right shrink-0">
                          <div className="flex items-baseline justify-end gap-0.5">
                            <span className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                              {localPlanPrice.formatted}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium">
                              {plan.periodLabel}
                            </span>
                          </div>
                          {businessCurrency !== 'USD' && (
                            <span className="text-[10px] text-slate-400 font-semibold block">
                              {plan.formattedPrice} USD
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* What is Included Checklist */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-2.5">
                  Everything Included in {selectedTier.name}
                </span>
                <div className="space-y-2">
                  {features.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 flex items-start gap-2.5"
                      >
                        <div className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                            {item.desc}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Payment Methods Selection */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isAndroidApp ? 'Payment System (Play Billing & Web)' : 'Payment System (Pesapal Web Checkout)'}
                  </span>
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                    {isAndroidApp ? 'Google Play v9 Ready' : 'Cards & Mobile Money'}
                  </span>
                </div>
                {isAndroidApp ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPaymentMethod('google_play')}
                      className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 text-[11px] font-bold cursor-pointer ${
                        selectedPaymentMethod === 'google_play'
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-300 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <Smartphone className="w-4 h-4 text-indigo-500" />
                      <span>Play Billing</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedPaymentMethod('gpay')}
                      className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 text-[11px] font-bold cursor-pointer ${
                        selectedPaymentMethod === 'gpay'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <Zap className="w-4 h-4 text-amber-500" />
                      <span>Google Pay</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedPaymentMethod('card')}
                      className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 text-[11px] font-bold cursor-pointer ${
                        selectedPaymentMethod === 'card'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 text-blue-500" />
                      <span>Card</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedPaymentMethod('momo')}
                      className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 text-[11px] font-bold cursor-pointer ${
                        selectedPaymentMethod === 'momo'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4 text-teal-500" />
                      <span>Mobile Money</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="text-xs">
                        <div className="font-bold text-slate-900 dark:text-white">Pesapal Checkout</div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">
                          Pay with Visa, Mastercard, Airtel Money, or MTN MoMo
                        </div>
                      </div>
                    </div>
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  </div>
                )}
              </div>

              {/* Restore Purchases / Error Feedback */}
              {restoreFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    restoreFeedback.success
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 text-emerald-800 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/50 border border-amber-300 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{restoreFeedback.msg}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-2 space-y-2">
                <button
                  id="btn-confirm-subscription"
                  type="button"
                  disabled={isProcessing}
                  onClick={handleSubscribe}
                  className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-extrabold text-sm shadow-lg shadow-amber-500/25 active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{isAndroidApp ? 'Processing Google Play Billing...' : 'Opening Pesapal Checkout...'}</span>
                    </>
                  ) : (
                    <>
                      <Crown className="w-4 h-4 fill-white" />
                      <span>
                        {isAndroidApp
                          ? isCurrentlyActive
                            ? 'Switch Plan'
                            : 'Subscribe with Google Play'
                          : isCurrentlyActive
                          ? 'Switch Plan via Pesapal'
                          : 'Subscribe with Pesapal'}{' '}
                        — {selectedPlanLocal.formatted}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleRestorePurchases}
                    disabled={isRestoring}
                    className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold flex items-center gap-1.5 py-1 px-2 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition cursor-pointer"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isRestoring ? 'animate-spin' : ''}`} />
                    <span>
                      {isRestoring
                        ? isAndroidApp
                          ? 'Checking Play Store...'
                          : 'Verifying Payment...'
                        : isAndroidApp
                        ? 'Restore Google Play Purchases'
                        : 'Verify Web Subscription'}
                    </span>
                  </button>

                  {isAndroidApp && (
                    <button
                      type="button"
                      onClick={() => PlayBillingService.openManageSubscriptions()}
                      className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 font-medium flex items-center gap-1 py-1 px-2 hover:underline transition cursor-pointer"
                    >
                      <span>Manage Subscriptions</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {isCurrentlyActive && (
                  <button
                    type="button"
                    onClick={() => setShowCancelConfirm(true)}
                    className="w-full mt-2 text-center text-xs text-rose-500 hover:text-rose-600 font-semibold underline py-1 transition cursor-pointer"
                  >
                    Cancel Subscription
                  </button>
                )}

                {showCancelConfirm && (
                  <div className="mt-3 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-center space-y-2">
                    <p className="text-xs text-rose-800 dark:text-rose-300 font-medium">
                      Confirm cancellation? Your data will remain on your local device.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleCancelSub}
                        className="flex-1 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
                      >
                        Yes, Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCancelConfirm(false)}
                        className="flex-1 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs"
                      >
                        Keep Plan
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 mt-3 text-[11px] text-slate-400 font-medium">
                  <Lock className="w-3 h-3 text-emerald-500" />
                  <span>256-Bit SSL Encrypted • Cancel Anytime • Instant Activation</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};