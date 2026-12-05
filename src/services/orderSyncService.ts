import { BusinessOrder, OrderNotificationItem } from '../types';
import { CloudflareService } from './cloudflareService';
import { playOrderAlertSound } from './orderService';
import { StorageService } from './storage';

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

function mergeIncomingOrders(incoming: BusinessOrder[]): boolean {
  if (!incoming || incoming.length === 0) return false;
  const existing = StorageService.getOrders();
  const map = new Map<string, BusinessOrder>();
  existing.forEach((o) => map.set(o.id, o));
  let changed = false;

  for (const inc of incoming) {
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
  return changed;
}

function mergeIncomingNotifications(incoming: OrderNotificationItem[]): void {
  if (!incoming || incoming.length === 0) return;
  const actor = StorageService.getActiveActorContext();
  const existing = StorageService.getOrderNotifications();
  const existingIds = new Set(existing.map((n) => n.id));
  const brandNew = incoming.filter((n) => !existingIds.has(n.id));

  const map = new Map<string, OrderNotificationItem>();
  existing.forEach((n) => map.set(n.id, n));
  incoming.forEach((n) => map.set(n.id, n));
  const merged = Array.from(map.values())
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, 120);
  StorageService.saveOrderNotifications(merged);

  if (brandNew.length > 0 && typeof window !== 'undefined') {
    const targetedToMe = brandNew.some((n) => {
      if (actor.isOwner && n.targetOwner) return true;
      if ((n.targetWorkerIds || []).includes(actor.actorId)) return true;
      return (n.targetDepartmentIds || []).some((d) => actor.departmentIds.includes(d));
    });
    if (targetedToMe) {
      playOrderAlertSound();
    }
    window.dispatchEvent(new CustomEvent('brivu_order_notification', { detail: brandNew[0] }));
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
      if (res.success) {
        if (res.serverTime) lastServerCursor = res.serverTime;
        if (Array.isArray(res.orders)) {
          mergeIncomingOrders(res.orders);
        }
        if (Array.isArray(res.notifications)) {
          mergeIncomingNotifications(res.notifications);
        }
        emitStatus({
          state: 'online_synced',
          lastSyncedAt: new Date().toISOString(),
          lastError: undefined,
        });
      } else if (res.message) {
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
          if (Array.isArray(menuRes.categories) && menuRes.categories.length > 0) {
            StorageService.saveMenuCategories(menuRes.categories);
            catalogChanged = true;
          }
          if (Array.isArray(menuRes.items)) {
            StorageService.saveMenuItems(menuRes.items);
            catalogChanged = true;
          }
        }
        if (roomsRes.success && Array.isArray(roomsRes.rooms)) {
          StorageService.saveBusinessRooms(roomsRes.rooms);
          catalogChanged = true;
        }
        if (workersRes.success && Array.isArray(workersRes.workers) && workersRes.workers.length > 0) {
          StorageService.saveWorkers(workersRes.workers);
          catalogChanged = true;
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
