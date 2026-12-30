import { registerPlugin, Capacitor } from '@capacitor/core';
import { StorageService } from './storage';
import { CloudflareService } from './cloudflareService';
import { SubscriptionPlanId, SubscriptionTierId, UserSubscription } from '../types';

/**
 * Google Play Console Product & Base Plan Definitions
 * Configured according to Google Play Billing Library Version 8+ / 9 specs
 */
export interface GooglePlaySubscriptionProduct {
  productId: string;
  basePlanId: string;
  name: string;
  planId: SubscriptionPlanId;
  priceAmountMicros: number;
  priceCurrencyCode: string;
  formattedPrice: string;
  billingPeriod: string; // ISO 8601 (P1M, P6M, P1Y)
  billingPeriodLabel: string;
  description: string;
  monthsCount: number;
  gracePeriodDays: number;
  accountHoldDays: number;
}

export const GOOGLE_PLAY_PRODUCTS: Record<SubscriptionPlanId, GooglePlaySubscriptionProduct> = {
  '1-month': {
    productId: 'brivu_pro_monthly',
    basePlanId: 'brivu-pro-monthly-base',
    name: 'Basic - 1 Month',
    planId: '1-month',
    priceAmountMicros: 5600000,
    priceCurrencyCode: 'USD',
    formattedPrice: '$5.6',
    billingPeriod: 'P1M',
    billingPeriodLabel: '1 Month',
    description: 'Briivu Basic Monthly Plan - Cloud sync, 100% ad-free, online QR hosting & unlimited receipts.',
    monthsCount: 1,
    gracePeriodDays: 7,
    accountHoldDays: 30,
  },
  '6-months': {
    productId: 'brivu_pro_semi_annual_v2',
    basePlanId: 'brivu-pro-6months-base-v2',
    name: 'Basic - 6 Months (Semi-Annual)',
    planId: '6-months',
    priceAmountMicros: 30000000,
    priceCurrencyCode: 'USD',
    formattedPrice: '$30.0',
    billingPeriod: 'P6M',
    billingPeriodLabel: '6 Months',
    description: 'Briivu Basic 6 Months Plan - Cloud sync, 100% ad-free, online QR hosting & unlimited receipts.',
    monthsCount: 6,
    gracePeriodDays: 14,
    accountHoldDays: 30,
  },
  '1-year': {
    productId: 'brivu_pro_yearly',
    basePlanId: 'brivu-pro-yearly-base',
    name: 'Basic - 1 Year',
    planId: '1-year',
    priceAmountMicros: 55900000,
    priceCurrencyCode: 'USD',
    formattedPrice: '$55.9',
    billingPeriod: 'P1Y',
    billingPeriodLabel: '1 Year',
    description: 'Briivu Basic Annual Plan - Best Value. Cloud sync, 100% ad-free, online QR hosting & unlimited receipts.',
    monthsCount: 12,
    gracePeriodDays: 14,
    accountHoldDays: 30,
  },
};

export const GOOGLE_PLAY_TIER_PRODUCTS: Record<
  SubscriptionTierId,
  Record<SubscriptionPlanId, GooglePlaySubscriptionProduct>
> = {
  basic: GOOGLE_PLAY_PRODUCTS,
  growth: {
    '1-month': {
      productId: 'brivu_growth_monthly',
      basePlanId: 'brivu-growth-monthly-base',
      name: 'Growth - 1 Month',
      planId: '1-month',
      priceAmountMicros: 15990000,
      priceCurrencyCode: 'USD',
      formattedPrice: '$15.99',
      billingPeriod: 'P1M',
      billingPeriodLabel: '1 Month',
      description: 'Briivu Growth Monthly Plan - Expanded business tools, cloud sync, ad-free & live QR hosting.',
      monthsCount: 1,
      gracePeriodDays: 7,
      accountHoldDays: 30,
    },
    '6-months': {
      productId: 'brivu_growth_semi_annual',
      basePlanId: 'brivu-growth-6months-base',
      name: 'Growth - 6 Months',
      planId: '6-months',
      priceAmountMicros: 91140000,
      priceCurrencyCode: 'USD',
      formattedPrice: '$91.14',
      billingPeriod: 'P6M',
      billingPeriodLabel: '6 Months',
      description: 'Briivu Growth 6 Months Plan - Expanded business tools, cloud sync, ad-free & live QR hosting.',
      monthsCount: 6,
      gracePeriodDays: 14,
      accountHoldDays: 30,
    },
    '1-year': {
      productId: 'brivu_growth_yearly',
      basePlanId: 'brivu-growth-yearly-base',
      name: 'Growth - 1 Year',
      planId: '1-year',
      priceAmountMicros: 172690000,
      priceCurrencyCode: 'USD',
      formattedPrice: '$172.69',
      billingPeriod: 'P1Y',
      billingPeriodLabel: '1 Year',
      description: 'Briivu Growth Annual Plan - Best Value. Expanded business tools, cloud sync & live QR hosting.',
      monthsCount: 12,
      gracePeriodDays: 14,
      accountHoldDays: 30,
    },
  },
  enterprise: {
    '1-month': {
      productId: 'brivu_enterprise_monthly',
      basePlanId: 'brivu-enterprise-monthly-base',
      name: 'Enterprise - 1 Month',
      planId: '1-month',
      priceAmountMicros: 120000000,
      priceCurrencyCode: 'USD',
      formattedPrice: '$120',
      billingPeriod: 'P1M',
      billingPeriodLabel: '1 Month',
      description: 'Briivu Enterprise Monthly Plan - Full-scale business capabilities, cloud sync & live QR hosting.',
      monthsCount: 1,
      gracePeriodDays: 7,
      accountHoldDays: 30,
    },
    '6-months': {
      productId: 'brivu_enterprise_semi_annual',
      basePlanId: 'brivu-enterprise-6months-base',
      name: 'Enterprise - 6 Months',
      planId: '6-months',
      priceAmountMicros: 684000000,
      priceCurrencyCode: 'USD',
      formattedPrice: '$684',
      billingPeriod: 'P6M',
      billingPeriodLabel: '6 Months',
      description: 'Briivu Enterprise 6 Months Plan - Full-scale business capabilities, cloud sync & live QR hosting.',
      monthsCount: 6,
      gracePeriodDays: 14,
      accountHoldDays: 30,
    },
    '1-year': {
      productId: 'brivu_enterprise_yearly',
      basePlanId: 'brivu-enterprise-yearly-base',
      name: 'Enterprise - 1 Year',
      planId: '1-year',
      priceAmountMicros: 1296000000,
      priceCurrencyCode: 'USD',
      formattedPrice: '$1,296',
      billingPeriod: 'P1Y',
      billingPeriodLabel: '1 Year',
      description: 'Briivu Enterprise Annual Plan - Best Value. Full-scale business capabilities & live QR hosting.',
      monthsCount: 12,
      gracePeriodDays: 14,
      accountHoldDays: 30,
    },
  },
};

export interface NativePlayBillingProduct {
  productId: string;
  title?: string;
  description?: string;
  basePlanId?: string;
  offerToken?: string;
  formattedPrice?: string;
  priceAmountMicros?: number;
  priceCurrencyCode?: string;
  billingPeriod?: string;
}

export interface NativeBillingFlowResult {
  success: boolean;
  userCancelled?: boolean;
  orderId?: string;
  purchaseToken?: string;
  purchaseTime?: number;
  products?: string[];
  packageName?: string;
  error?: string;
  pending?: boolean;
}

export interface NativePlayBillingPlugin {
  initialize(): Promise<{ connected: boolean }>;
  getProducts(): Promise<{ success: boolean; products?: NativePlayBillingProduct[]; error?: string }>;
  launchBillingFlow(options: { productId: string; basePlanId?: string }): Promise<NativeBillingFlowResult>;
  queryPurchases(): Promise<{ success: boolean; purchases?: any[]; error?: string }>;
  openManageSubscriptions(options?: { sku?: string }): Promise<{ success: boolean }>;
}

const PlayBillingNative = registerPlugin<NativePlayBillingPlugin>('PlayBillingPlugin');

function addSubscriptionMonthsSafe(baseDate: Date, monthsCount: number): Date {
  const result = new Date(baseDate.getTime());
  if (Number.isNaN(result.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + Math.max(1, monthsCount) * 30);
    return fallback;
  }
  const origDay = result.getUTCDate();
  result.setUTCMonth(result.getUTCMonth() + monthsCount);
  if (result.getUTCDate() !== origDay) {
    result.setUTCDate(0);
  }
  return result;
}

export class PlayBillingService {
  private static isInitialized = false;
  private static lastSilentSyncAt = 0;
  private static silentSyncPromise: Promise<boolean> | null = null;

  /**
   * Check if running on Android native Capacitor
   */
  public static isAndroid(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  }

  /**
   * Initialize Billing Client
   */
  public static async initialize(): Promise<boolean> {
    if (this.isInitialized) return true;
    try {
      if (this.isAndroid()) {
        const res = await PlayBillingNative.initialize();
        this.isInitialized = res.connected;
      } else {
        this.isInitialized = true;
      }
      return this.isInitialized;
    } catch (err) {
      console.warn('Google Play Billing initialization error:', err);
      return false;
    }
  }

  /**
   * Launch native Google Play Billing bottom sheet (Google Pay / card)
   */
  public static async purchaseSubscription(
    planId: SubscriptionPlanId,
    _paymentMethod: 'google_play' | 'card' | 'gpay' | 'momo' = 'google_play',
    tierId: SubscriptionTierId = 'basic'
  ): Promise<{ success: boolean; userCancelled?: boolean; subscription?: UserSubscription; error?: string }> {
    try {
      const tierProducts = GOOGLE_PLAY_TIER_PRODUCTS[tierId] || GOOGLE_PLAY_PRODUCTS;
      const product = tierProducts[planId];
      if (!product) {
        return { success: false, error: `Unknown product plan: ${planId}` };
      }

      if (!this.isAndroid()) {
        return {
          success: false,
          error: 'Google Play Billing is available directly within the Android mobile app installed from Google Play.',
        };
      }

      await this.initialize();

      // Launch the native Google Play Billing bottom sheet
      const result = await PlayBillingNative.launchBillingFlow({
        productId: product.productId,
        basePlanId: product.basePlanId,
      });

      if (result.userCancelled) {
        return {
          success: false,
          userCancelled: true,
          error: 'Purchase was cancelled in Google Play.',
        };
      }

      if (!result.success) {
        return {
          success: false,
          userCancelled: false,
          error: result.error || 'Failed to complete subscription purchase in Google Play.',
        };
      }

      // ONLY when user actually completed purchase through Google Play bottom sheet:
      const now = new Date();
      const expiresAt = addSubscriptionMonthsSafe(now, product.monthsCount);

      const subscription: UserSubscription = {
        tierId,
        planId: product.planId,
        planName: product.name,
        status: 'active',
        price: product.priceAmountMicros / 1000000,
        formattedPrice: product.formattedPrice,
        startDate: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
        paymentMethod: 'google_play',
        productId: product.productId,
        orderId: result.orderId || `GPA.${Date.now()}`,
        purchaseToken: result.purchaseToken,
        isGooglePlay: true,
        autoRenewing: true,
        acknowledged: true,
      };

      StorageService.saveSubscription(subscription);
      CloudflareService.syncSubscriptionStatusToCloud().catch(() => {});
      if (tierId === 'growth' || tierId === 'enterprise') {
        CloudflareService.syncAllToCloudflare().catch(() => {});
      }

      return {
        success: true,
        subscription,
      };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Purchase failed. Please try again.';
      return { success: false, error: msg };
    }
  }

  /**
   * Restore purchases directly from Google Play Store
   */
  public static async restorePurchases(): Promise<{
    restored: boolean;
    verifiedFromPlay: boolean;
    subscription: UserSubscription | null;
    message: string;
  }> {
    try {
      if (!this.isAndroid()) {
        return {
          restored: false,
          verifiedFromPlay: false,
          subscription: null,
          message: 'Purchases can only be restored on Android devices signed into Google Play.',
        };
      }

      await this.initialize();
      const res = await PlayBillingNative.queryPurchases();

      if (res.success && res.purchases && res.purchases.length > 0) {
        const purchase = res.purchases[0];
        const purchasedProductIds: string[] = purchase.products || [];

        // Match against known tier & product definitions
        let matchedTierId: SubscriptionTierId = 'basic';
        if (purchasedProductIds.some((id: string) => id.includes('enterprise'))) {
          matchedTierId = 'enterprise';
        } else if (purchasedProductIds.some((id: string) => id.includes('growth'))) {
          matchedTierId = 'growth';
        }

        let matchedPlanKey: SubscriptionPlanId = '1-month';
        if (purchasedProductIds.some((id: string) => id.includes('year') || id.includes('annual'))) {
          matchedPlanKey = '1-year';
        } else if (purchasedProductIds.some((id: string) => id.includes('6month') || id.includes('semi'))) {
          matchedPlanKey = '6-months';
        }

        const product = (GOOGLE_PLAY_TIER_PRODUCTS[matchedTierId] || GOOGLE_PLAY_PRODUCTS)[matchedPlanKey];
        const now = new Date();
        const purchaseDate = purchase.purchaseTime ? new Date(purchase.purchaseTime) : now;
        let expiresAt = purchaseDate;
        // Google Play queryPurchases returns currently active (including auto-renewed) entitlements
        // while keeping original purchaseTime. Advance billing periods from original purchaseDate until expiresAt is in the future.
        let periodSteps = 0;
        do {
          periodSteps++;
          expiresAt = addSubscriptionMonthsSafe(purchaseDate, product.monthsCount * periodSteps);
        } while (expiresAt.getTime() <= now.getTime() && periodSteps < 240);
        if (expiresAt.getTime() <= now.getTime()) {
          expiresAt = addSubscriptionMonthsSafe(now, product.monthsCount);
        }

        const restoredSubscription: UserSubscription = {
          tierId: matchedTierId,
          planId: product.planId,
          planName: product.name,
          status: 'active',
          price: product.priceAmountMicros / 1000000,
          formattedPrice: product.formattedPrice,
          startDate: purchaseDate.toISOString(),
          expiresAt: expiresAt.toISOString(),
          paymentMethod: 'google_play',
          productId: product.productId,
          orderId: purchase.orderId,
          purchaseToken: purchase.purchaseToken,
          isGooglePlay: true,
          autoRenewing: true,
          acknowledged: true,
        };

        StorageService.saveSubscription(restoredSubscription);
        CloudflareService.syncSubscriptionStatusToCloud().catch(() => {});
        if (matchedTierId === 'growth' || matchedTierId === 'enterprise') {
          CloudflareService.syncAllToCloudflare().catch(() => {});
        }

        return {
          restored: true,
          verifiedFromPlay: true,
          subscription: restoredSubscription,
          message: `Active subscription restored from Google Play: ${product.name}!`,
        };
      }

      return {
        restored: false,
        verifiedFromPlay: Boolean(res.success),
        subscription: null,
        message: 'No active Google Play subscription found for this Google account.',
      };
    } catch (err: any) {
      console.warn('Error restoring purchases:', err);
      return {
        restored: false,
        verifiedFromPlay: false,
        subscription: null,
        message: 'Could not connect to Google Play to verify purchases.',
      };
    }
  }

  /**
   * Silently syncs active Google Play purchases on Android without showing UI prompts.
   * Ensures auto-renewed or reinstalled subscribers are recognized immediately across ads, login, Drive, and QR cloud sync.
   */
  public static async verifyAndSyncSubscriptionSilently(
    force = false
  ): Promise<{ active: boolean; verifiedFromPlay: boolean }> {
    if (!this.isAndroid()) {
      return {
        active: StorageService.isSubscribed(),
        verifiedFromPlay: false,
      };
    }
    const now = Date.now();
    if (!force && StorageService.isSubscribed() && now - this.lastSilentSyncAt < 60_000) {
      return { active: true, verifiedFromPlay: true };
    }
    try {
      this.lastSilentSyncAt = Date.now();
      const res = await this.restorePurchases();
      return {
        active: Boolean(res.restored || StorageService.isSubscribed()),
        verifiedFromPlay: Boolean(res.verifiedFromPlay),
      };
    } catch {
      return {
        active: StorageService.isSubscribed(),
        verifiedFromPlay: false,
      };
    }
  }

  public static async syncActiveSubscriptionSilently(force = false): Promise<boolean> {
    if (StorageService.isSubscribed() && !force) {
      return true;
    }
    if (!this.isAndroid()) {
      return StorageService.isSubscribed();
    }
    const now = Date.now();
    if (!force && now - this.lastSilentSyncAt < 60_000) {
      return StorageService.isSubscribed();
    }
    if (this.silentSyncPromise) {
      return this.silentSyncPromise;
    }

    this.silentSyncPromise = (async () => {
      try {
        this.lastSilentSyncAt = Date.now();
        const res = await this.restorePurchases();
        return Boolean(res.restored || StorageService.isSubscribed());
      } catch {
        return StorageService.isSubscribed();
      } finally {
        this.silentSyncPromise = null;
      }
    })();

    return this.silentSyncPromise;
  }

  /**
   * Open Google Play Subscriptions management deep link
   */
  public static async openManageSubscriptions(): Promise<void> {
    try {
      if (this.isAndroid()) {
        await PlayBillingNative.openManageSubscriptions({ sku: 'brivu_pro_monthly' });
      } else {
        const pkg = 'com.brivu.myapp';
        window.open(`https://play.google.com/store/account/subscriptions?package=${pkg}`, '_blank');
      }
    } catch (_) {
      const pkg = 'com.brivu.myapp';
      window.open(`https://play.google.com/store/account/subscriptions?package=${pkg}`, '_blank');
    }
  }
}
