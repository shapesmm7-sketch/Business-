import { BusinessOrder, OrderNotificationItem } from '../types';
import { CloudflareService } from './cloudflareService';
import { OrderService, playOrderAlertSound } from './orderService';
import { PushNotificationService } from './pushNotificationService';
import { StorageService } from './storage';
import {
  getOrderNotificationTag,
  isImportantOrderStatusEvent,
  isNotificationInCurrentKampalaMonth,
} from '../utils/notificationHelpers';
import { syncHotelOrdersToGuests } from '../utils/hotelGuestSync';

export type OrderSyncConnectionState = 'online_synced' | 'syncing' | 'offline_queued' | 'error';

export interface OrderSyncStatusSnapshot {
  state: OrderSyncConnectionState;
  pendingCount: number;
  lastSyncedAt?: string;
  lastError?: string;
}

type StatusListener = (snapshot: OrderSyncStatusSnapshot) => void;

const listeners = new Set<StatusListener>();
let pollTimer: number | null = null;
let lastServerCursor = '';
let lastCatalogSyncAt = 0;
let isPollingActive = false;
let currentModeFast = false;
let currentSnapshot: OrderSyncStatusSnapshot = {
  state: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline_queued' : 'online_synced',
  pendingCount: 0,
};

function emitStatus(patch?: Partial<OrderSyncStatusSnapshot>): void {
  const pendingCount = StorageService.getOfflineOrderQueue().length;
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  currentSnapshot = {
    ...currentSnapshot,
    ...patch,
    pendingCount,
    state: isOffline ? 'offline_queued' : patch?.state || (pendingCount > 0 ? 'syncing' : 'online_synced'),
  };
  listeners.forEach((fn) => fn(currentSnapshot));
}

function mergeIncomingOrders(incoming: BusinessOrder[]): { ordersChanged: boolean; guestChanged: boolean } {
  const deletedSet = new Set(
    StorageService.getDeletedOrderIds().map((s) => String(s || '').trim().toLowerCase())
  );
  const existing = StorageService.getOrders();
  const filteredExisting = existing.filter(
    (o) => o && o.id && !deletedSet.has(String(o.id).trim().toLowerCase())
  );
  let changed = filteredExisting.length !== existing.length;

  const map = new Map<string, BusinessOrder>();
  filteredExisting.forEach((o) => map.set(o.id, o));

  for (const inc of incoming || []) {
    if (!inc || !inc.id || deletedSet.has(String(inc.id).trim().toLowerCase())) continue;
    const prev = map.get(inc.id);
    const incUpdated = new Date(inc.updatedAt || inc.createdAt || 0).getTime();
    const prevUpdated = prev ? new Date(prev.updatedAt || prev.createdAt || 0).getTime() : -1;
    if (!prev || incUpdated >= prevUpdated || Number(inc.version || 0) >= Number(prev.version || 0)) {
      map.set(inc.id, { ...inc, syncState: 'synced' });
      changed = true;
    }
  }

  if (changed) {
    const sorted = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
    StorageService.saveOrders(sorted);
  }
  let guestChanged = false;
  if (Array.isArray(incoming) && incoming.length > 0) {
    guestChanged = syncHotelOrdersToGuests(incoming).changed;
  }
  return { ordersChanged: changed, guestChanged };
}

function mergeIncomingNotifications(incoming: OrderNotificationItem[]): void {
  if (!incoming || incoming.length === 0) return;
  const actor = StorageService.getActiveActorContext();
  const existing = StorageService.getOrderNotifications();

  const existingById = new Map<string, OrderNotificationItem>();
  const existingByOrderRecip = new Map<string, OrderNotificationItem>();
  for (const n of existing) {
    existingById.set(n.id, n);
    const recipKey = n.recipientId || (n.targetOwner ? 'owner' : 'staff');
    existingByOrderRecip.set(`${n.orderId}::${recipKey}`, n);
  }

  const alertedUpdates: OrderNotificationItem[] = [];
  const mergedMap = new Map<string, OrderNotificationItem>();

  const deletedOrderSet = new Set(
    StorageService.getDeletedOrderIds().map((s) => String(s || '').trim().toLowerCase())
  );

  for (const n of existing) {
    if (!isNotificationInCurrentKampalaMonth(n)) continue;
    if (n.orderId && deletedOrderSet.has(String(n.orderId).trim().toLowerCase())) continue;
    const recipKey = n.recipientId || (n.targetOwner ? 'owner' : 'staff');
    mergedMap.set(`${n.orderId}::${recipKey}`, n);
  }

  for (const inc of incoming) {
    if (!inc || !inc.orderId || !isNotificationInCurrentKampalaMonth(inc)) continue;
    if (deletedOrderSet.has(String(inc.orderId).trim().toLowerCase())) continue;
    const recipKey = inc.recipientId || (inc.targetOwner ? 'owner' : 'staff');
    const compositeKey = `${inc.orderId}::${recipKey}`;
    const prev = existingById.get(inc.id) || existingByOrderRecip.get(compositeKey);

    const prevTs = prev ? String(prev.updatedAt || prev.createdAt || '') : '';
    const incTs = String(inc.updatedAt || inc.createdAt || '');
    const statusAdvanced = Boolean(
      prev &&
        ((inc.lastEventKey && prev.lastEventKey !== inc.lastEventKey) ||
          (inc.orderStatus && prev.orderStatus !== inc.orderStatus) ||
          inc.eventType !== prev.eventType)
    );

    const nextRecord: OrderNotificationItem = prev
      ? {
          ...prev,
          ...inc,
          id: inc.id || prev.id,
          createdAt: prev.createdAt && prev.createdAt < inc.createdAt ? prev.createdAt : inc.createdAt,
          updatedAt: incTs >= prevTs ? inc.updatedAt || inc.createdAt : prev.updatedAt || prev.createdAt,
        }
      : inc;

    mergedMap.set(compositeKey, nextRecord);

    const targetedToMe =
      inc.recipientId === actor.actorId ||
      (actor.isOwner && (inc.recipientId === 'owner' || inc.targetOwner)) ||
      (inc.targetWorkerIds || []).includes(actor.actorId) ||
      (inc.targetDepartmentIds || []).some((d) => actor.departmentIds.includes(d));

    const isUnreadForMe =
      inc.isRead === false ||
      (inc.isRead === undefined && !(inc.readByActorIds || []).includes(actor.actorId));

    const actByOther = !inc.lastActionById || inc.lastActionById !== actor.actorId;
    if (
      targetedToMe &&
      isUnreadForMe &&
      actByOther &&
      (!prev || (statusAdvanced && isImportantOrderStatusEvent(inc.eventType, inc.orderStatus)))
    ) {
      alertedUpdates.push(nextRecord);
    }
  }

  const merged = Array.from(mergedMap.values())
    .sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
    )
    .slice(0, 150);
  StorageService.saveOrderNotifications(merged);

  if (alertedUpdates.length > 0 && typeof window !== 'undefined') {
    playOrderAlertSound();
    const latest = alertedUpdates[0];
    if (PushNotificationService.getSettings().pushEnabled) {
      PushNotificationService.triggerSystemNotification(latest.title, {
        body: latest.message,
        icon: '/icon-192.png',
        tag: latest.notificationTag || getOrderNotificationTag(latest.orderId),
        renotify: true,
        data: {
          type: 'qr_order',
          orderId: latest.orderId,
          orderNumber: latest.orderNumber,
          url: '/orders',
        },
      } as NotificationOptions);
    }
    window.dispatchEvent(new CustomEvent('brivu_order_notification', { detail: latest }));
  }
}

export const OrderSyncService = {
  getStatus(): OrderSyncStatusSnapshot {
    return {
      ...currentSnapshot,
      pendingCount: StorageService.getOfflineOrderQueue().length,
    };
  },

  subscribeStatus(listener: StatusListener): () => void {
    listeners.add(listener);
    listener(this.getStatus());
    return () => listeners.delete(listener);
  },

  async flushOfflineQueue(): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      emitStatus({ state: 'offline_queued' });
      return;
    }
    const queue = StorageService.getOfflineOrderQueue();
    if (queue.length === 0 || !StorageService.getAuthSession()?.sessionToken) {
      emitStatus({ state: 'online_synced' });
      return;
    }

    emitStatus({ state: 'syncing' });
    const remaining = [...queue];

    for (const mut of queue) {
      if (mut.type === 'create_order' && mut.payload?.order) {
        const res = await CloudflareService.syncOrderToD1(mut.payload.order);
        if (res.success) {
          if (res.order) {
            StorageService.saveOrder({ ...res.order, syncState: 'synced' });
          } else {
            const loc = StorageService.getOrders().find((o) => o.id === mut.orderId);
            if (loc) StorageService.saveOrder({ ...loc, syncState: 'synced' });
          }
          const idx = remaining.findIndex((q) => q.id === mut.id);
          if (idx >= 0) remaining.splice(idx, 1);
        } else if (res.conflict || (res.status && res.status >= 400 && res.status < 500)) {
          // Drop non-retryable rejected mutations cleanly and mark order failed
          const idx = remaining.findIndex((q) => q.id === mut.id);
          if (idx >= 0) remaining.splice(idx, 1);
        }
      } else {
        const idx = remaining.findIndex((q) => q.id === mut.id);
        if (idx >= 0) remaining.splice(idx, 1);
      }
    }

    StorageService.updateOfflineOrderQueue(remaining);
    emitStatus({
      state: remaining.length > 0 ? 'error' : 'online_synced',
      lastSyncedAt: new Date().toISOString(),
    });
  },

  async syncOnce(): Promise<void> {
    if (!StorageService.getAuthSession()?.sessionToken) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      emitStatus({ state: 'offline_queued' });
      return;
    }
    if (isPollingActive) return;
    isPollingActive = true;
    try {
      await this.flushOfflineQueue();
      const res = await CloudflareService.fetchLiveOrdersDelta(lastServerCursor || undefined);
      const activeBranchId = StorageService.getActiveBranchId();
      const isSecondaryBranch = Boolean(activeBranchId && activeBranchId !== 'main' && activeBranchId !== 'all');

      if (res.success) {
        if (res.serverTime) lastServerCursor = res.serverTime;
        if (Array.isArray(res.orders)) {
          const branchOrders = isSecondaryBranch
            ? res.orders.filter((o: any) => o && o.branchId === activeBranchId)
            : res.orders;
          const { ordersChanged, guestChanged } = mergeIncomingOrders(branchOrders);
          if (guestChanged && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_guests_changed'));
          }
          if (ordersChanged && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
          }
          if (guestChanged) {
            CloudflareService.syncAllToCloudflare().catch(() => {});
          }
        }
        if (Array.isArray(res.notifications)) {
          const branchOrderIds = isSecondaryBranch
            ? new Set(StorageService.getOrders().map((o) => o.id))
            : null;
          const branchNotifications = isSecondaryBranch
            ? res.notifications.filter((n: any) => n && (!n.orderId || branchOrderIds!.has(n.orderId)))
            : res.notifications;
          if (branchNotifications.length > 0) {
            mergeIncomingNotifications(branchNotifications);
          }
        }
        await OrderService.processExpiredRoomCheckouts().catch(() => {});
        emitStatus({
          state: 'online_synced',
          lastSyncedAt: new Date().toISOString(),
          lastError: undefined,
        });
      } else if (res.message) {
        await OrderService.processExpiredRoomCheckouts().catch(() => {});
        emitStatus({ state: 'error', lastError: res.message });
      }

      if (Date.now() - lastCatalogSyncAt > 25000) {
        lastCatalogSyncAt = Date.now();
        const [menuRes, roomsRes, workersRes] = await Promise.all([
          CloudflareService.fetchMenu().catch(() => ({ success: false as const })),
          CloudflareService.fetchRooms().catch(() => ({ success: false as const })),
          CloudflareService.fetchWorkers().catch(() => ({ success: false as const })),
        ]);
        let catalogChanged = false;
        if (menuRes.success) {
          const deletedCatSet = new Set(
            StorageService.getDeletedMenuCategoryIds().map((x) => String(x || '').trim().toLowerCase())
          );
          const deletedItemSet = new Set(
            StorageService.getDeletedMenuItemIds().map((x) => String(x || '').trim().toLowerCase())
          );
          if (Array.isArray(menuRes.categories) && menuRes.categories.length > 0) {
            const safeCats = menuRes.categories.filter(
              (c: any) =>
                c &&
                c.id &&
                !deletedCatSet.has(String(c.id).trim().toLowerCase()) &&
                (!isSecondaryBranch || c.branchId === activeBranchId)
            );
            if (!isSecondaryBranch || safeCats.length > 0) {
              StorageService.saveMenuCategories(safeCats);
              catalogChanged = true;
            }
          }
          if (Array.isArray(menuRes.items)) {
            const safeItems = menuRes.items.filter(
              (m: any) =>
                m &&
                m.id &&
                !deletedItemSet.has(String(m.id).trim().toLowerCase()) &&
                (!isSecondaryBranch || m.branchId === activeBranchId)
            );
            StorageService.saveMenuItems(safeItems);
            catalogChanged = true;
          }
        }
        if (roomsRes.success && Array.isArray(roomsRes.rooms)) {
          const branchRooms = isSecondaryBranch
            ? roomsRes.rooms.filter((r: any) => r && r.branchId === activeBranchId)
            : roomsRes.rooms;
          if (!isSecondaryBranch || branchRooms.length > 0) {
            StorageService.mergeIncomingBusinessRoomsFromD1(branchRooms);
            StorageService.reconcileRoomsBidirectional();
            catalogChanged = true;
          }
        }
        if (workersRes.success && Array.isArray(workersRes.workers) && workersRes.workers.length > 0) {
          StorageService.saveWorkers(workersRes.workers);
          const currentAuth = StorageService.getAuthUser();
          const hasKeys = (obj: any): boolean =>
            Boolean(obj && typeof obj === 'object' && Object.keys(obj).length > 0);
          if (currentAuth?.isWorkerSession && currentAuth.workerId) {
            const selfWorker = workersRes.workers.find((w) => w.id === currentAuth.workerId);
            if (selfWorker) {
              const nextWorkerUser = {
                ...currentAuth,
                workerRole: selfWorker.role || currentAuth.workerRole,
                branchId: selfWorker.branchId,
                branchName: selfWorker.branchName,
                departmentIds: selfWorker.departmentIds || [],
                defaultAttendantId: selfWorker.defaultAttendantId,
                defaultAttendantName: selfWorker.defaultAttendantName,
                workerPermissions: hasKeys(selfWorker.orderPermissions)
                  ? selfWorker.orderPermissions
                  : currentAuth.workerPermissions,
                guestPermissions: hasKeys(selfWorker.guestPermissions)
                  ? selfWorker.guestPermissions
                  : currentAuth.guestPermissions,
                allowedPages: hasKeys(selfWorker.allowedPages)
                  ? selfWorker.allowedPages
                  : currentAuth.allowedPages,
                qrPermissions: hasKeys(selfWorker.qrPermissions)
                  ? selfWorker.qrPermissions
                  : currentAuth.qrPermissions,
              };
              const workerProfileChanged =
                nextWorkerUser.workerRole !== currentAuth.workerRole ||
                nextWorkerUser.branchId !== currentAuth.branchId ||
                nextWorkerUser.branchName !== currentAuth.branchName ||
                JSON.stringify(nextWorkerUser.departmentIds || []) !== JSON.stringify(currentAuth.departmentIds || []) ||
                JSON.stringify(nextWorkerUser.workerPermissions || {}) !== JSON.stringify(currentAuth.workerPermissions || {}) ||
                JSON.stringify(nextWorkerUser.guestPermissions || {}) !== JSON.stringify(currentAuth.guestPermissions || {}) ||
                JSON.stringify(nextWorkerUser.allowedPages || {}) !== JSON.stringify(currentAuth.allowedPages || {}) ||
                JSON.stringify(nextWorkerUser.qrPermissions || {}) !== JSON.stringify(currentAuth.qrPermissions || {});
              if (workerProfileChanged) {
                StorageService.saveAuthUser(nextWorkerUser);
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('brivu_auth_changed', { detail: StorageService.getAuthUser() || nextWorkerUser }));
                }
              }
            }
          }
          catalogChanged = true;
        }
        const isHotelBiz =
          StorageService.getProfile()?.businessType === 'hotels-restaurant' ||
          StorageService.getHotelFacilities().length > 0;
        if (isHotelBiz) {
          const [facRes, facUsageRes] = await Promise.all([
            CloudflareService.fetchFacilitiesFromD1().catch(() => ({ success: false as const })),
            CloudflareService.fetchFacilityUsagesFromD1().catch(() => ({ success: false as const })),
          ]);
          let facChanged = false;
          const deletedFacSet = new Set(
            StorageService.getDeletedFacilityIds().map((x) => String(x || '').trim().toLowerCase())
          );
          const deletedFacUsageSet = new Set(
            StorageService.getDeletedFacilityUsageIds().map((x) => String(x || '').trim().toLowerCase())
          );
          if (facRes.success && Array.isArray(facRes.facilities)) {
            const localMap = new Map(
              StorageService.getHotelFacilities()
                .filter((f) => f && f.id && !deletedFacSet.has(String(f.id).trim().toLowerCase()))
                .map((f) => [f.id, f])
            );
            for (const inc of facRes.facilities) {
              if (!inc || !inc.id || deletedFacSet.has(String(inc.id).trim().toLowerCase())) continue;
              const prev = localMap.get(inc.id);
              const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : -1;
              const incTs = inc?.updatedAt ? new Date(inc.updatedAt).getTime() : 0;
              if (!prev || incTs >= prevTs) {
                localMap.set(inc.id, inc);
                facChanged = true;
              }
            }
            if (facChanged) {
              StorageService.saveHotelFacilities(Array.from(localMap.values()));
            }
          }
          if (facUsageRes.success && Array.isArray(facUsageRes.usages)) {
            const localUsageMap = new Map(
              StorageService.getFacilityUsages()
                .filter((u) => u && u.id && !deletedFacUsageSet.has(String(u.id).trim().toLowerCase()))
                .map((u) => [u.id, u])
            );
            let usageChanged = false;
            for (const inc of facUsageRes.usages) {
              if (!inc || !inc.id || deletedFacUsageSet.has(String(inc.id).trim().toLowerCase())) continue;
              const prev = localUsageMap.get(inc.id);
              const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : -1;
              const incTs = inc?.updatedAt ? new Date(inc.updatedAt).getTime() : 0;
              if (!prev || incTs >= prevTs) {
                localUsageMap.set(inc.id, inc);
                usageChanged = true;
              }
            }
            if (usageChanged) {
              StorageService.saveFacilityUsages(Array.from(localUsageMap.values()));
              facChanged = true;
            }
          }
          if (facChanged && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_facilities_changed'));
          }
        }
        if (catalogChanged && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
        }
      }
    } finally {
      isPollingActive = false;
    }
  },

  setFastMode(fast: boolean): void {
    if (currentModeFast === fast) return;
    currentModeFast = fast;
    if (pollTimer !== null) {
      this.restartPollingLoop();
    }
  },

  restartPollingLoop(): void {
    if (typeof window === 'undefined') return;
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
    const intervalMs = currentModeFast ? 4500 : 15000;
    pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void this.syncOnce().catch(() => {});
      }
    }, intervalMs);
  },

  start(): () => void {
    if (typeof window === 'undefined') return () => {};

    const onOnline = () => {
      void this.syncOnce().catch(() => {});
    };
    const onOffline = () => {
      emitStatus({ state: 'offline_queued' });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void this.syncOnce().catch(() => {});
      }
    };
    const onQueueChanged = () => emitStatus();

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('brivu_orders_sync');
        channel.onmessage = () => {
          window.dispatchEvent(new CustomEvent('brivu_orders_changed'));
        };
      }
    } catch {}

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('brivu_offline_queue_changed', onQueueChanged);

    this.restartPollingLoop();
    void this.syncOnce().catch(() => {});

    return () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('brivu_offline_queue_changed', onQueueChanged);
      channel?.close();
    };
  },
};
