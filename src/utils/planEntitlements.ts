import { SubscriptionTierId, UserSubscription } from '../types';

export type EffectivePlanTier = 'free' | 'basic' | 'growth' | 'enterprise';

export interface PlanEntitlements {
  tier: EffectivePlanTier;
  label: string;
  storageLimitBytes: number;
  storageLimitMB: number;
  storageLabel: string;
  maxMenuImages: number;
  maxRoomPhotos: number;
  maxRooms: number;
  maxPhotosPerRoom: number;
  maxWebsitePhotos: number;
  maxWebsiteItems: number;
  canUseWebsite: boolean;
  canUseEvents: boolean;
  canUseHotelOrders: boolean;
  canUseCustomerOrders: boolean;
  autoCloudSync: boolean;
  autoInventoryCloudSync: boolean;
  canUseGoogleDrive: boolean;
  removeAds: boolean;
  allowCoreQrSections: boolean;
  isUnlimitedStorage: boolean;
}

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const PLAN_ENTITLEMENTS: Record<EffectivePlanTier, PlanEntitlements> = {
  free: {
    tier: 'free',
    label: 'Free',
    storageLimitBytes: 200 * MB,
    storageLimitMB: 200,
    storageLabel: '200 MB',
    maxMenuImages: 5,
    maxRoomPhotos: 10,
    maxRooms: 10,
    maxPhotosPerRoom: 3,
    maxWebsitePhotos: 0,
    maxWebsiteItems: 0,
    canUseWebsite: false,
    canUseEvents: false,
    canUseHotelOrders: false,
    canUseCustomerOrders: false,
    autoCloudSync: false,
    autoInventoryCloudSync: false,
    canUseGoogleDrive: false,
    removeAds: false,
    allowCoreQrSections: false,
    isUnlimitedStorage: false,
  },
  basic: {
    tier: 'basic',
    label: 'Basic',
    storageLimitBytes: 200 * MB,
    storageLimitMB: 200,
    storageLabel: '200 MB',
    maxMenuImages: 5,
    maxRoomPhotos: 10,
    maxRooms: 10,
    maxPhotosPerRoom: 3,
    maxWebsitePhotos: 0,
    maxWebsiteItems: 0,
    canUseWebsite: false,
    canUseEvents: false,
    canUseHotelOrders: false,
    canUseCustomerOrders: false,
    autoCloudSync: false,
    autoInventoryCloudSync: true,
    canUseGoogleDrive: true,
    removeAds: true,
    allowCoreQrSections: true,
    isUnlimitedStorage: false,
  },
  growth: {
    tier: 'growth',
    label: 'Growth',
    storageLimitBytes: 1 * GB,
    storageLimitMB: 1024,
    storageLabel: '1 GB',
    maxMenuImages: 15,
    maxRoomPhotos: 25,
    maxRooms: 25,
    maxPhotosPerRoom: 10,
    maxWebsitePhotos: 0,
    maxWebsiteItems: 0,
    canUseWebsite: false,
    canUseEvents: true,
    canUseHotelOrders: false,
    canUseCustomerOrders: false,
    autoCloudSync: true,
    autoInventoryCloudSync: true,
    canUseGoogleDrive: true,
    removeAds: true,
    allowCoreQrSections: true,
    isUnlimitedStorage: false,
  },
  enterprise: {
    tier: 'enterprise',
    label: 'Enterprise',
    storageLimitBytes: 30 * GB,
    storageLimitMB: 30 * 1024,
    storageLabel: '30 GB',
    maxMenuImages: 50,
    maxRoomPhotos: 100,
    maxRooms: 100,
    maxPhotosPerRoom: 20,
    maxWebsitePhotos: 30,
    maxWebsiteItems: 50,
    canUseWebsite: true,
    canUseEvents: true,
    canUseHotelOrders: true,
    canUseCustomerOrders: true,
    autoCloudSync: true,
    autoInventoryCloudSync: true,
    canUseGoogleDrive: true,
    removeAds: true,
    allowCoreQrSections: true,
    isUnlimitedStorage: false,
  },
};

export function normalizeSubscriptionTier(rawTier?: string | null): SubscriptionTierId {
  const clean = String(rawTier || '').toLowerCase().trim();
  if (clean === 'enterprise' || clean.includes('enterprise')) return 'enterprise';
  if (clean === 'growth' || clean.includes('growth')) return 'growth';
  return 'basic';
}

export function resolveEffectivePlanTier(
  subscription: UserSubscription | null | undefined,
  isAdmin = false
): EffectivePlanTier {
  if (isAdmin) return 'enterprise';
  if (!subscription || subscription.status !== 'active') return 'free';
  return normalizeSubscriptionTier(subscription.tierId || subscription.planName);
}

export function getPlanEntitlements(
  tier: EffectivePlanTier,
  isAdmin = false
): PlanEntitlements {
  const base = PLAN_ENTITLEMENTS[tier] || PLAN_ENTITLEMENTS.free;
  if (isAdmin) {
    return {
      ...PLAN_ENTITLEMENTS.enterprise,
      isUnlimitedStorage: true,
      storageLabel: 'Unlimited',
    };
  }
  return base;
}

export function formatStorageUsageLabel(usedMB: number, entitlements: PlanEntitlements): string {
  const usedStr = usedMB >= 1024 ? `${(usedMB / 1024).toFixed(2)} GB` : `${usedMB} MB`;
  if (entitlements.isUnlimitedStorage) {
    return `${usedStr} / Unlimited`;
  }
  return `${usedStr} / ${entitlements.storageLabel}`;
}
