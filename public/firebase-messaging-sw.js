/* eslint-disable no-undef */
/**
 * Firebase Cloud Messaging & Background Notification Service Worker for Brivu.
 * Uses consistent order tags (`brivu_order_<orderId>`) so OS / Android replaces
 * prior alerts for the same order when status updates arrive in the background.
 */

const FIREBASE_PUBLIC_CONFIG = {
  apiKey: 'AIzaSyDDYdSAo4Z-XetpjL6w0faD_jnDyhACw_4',
  authDomain: 'gen-lang-client-0852412381.firebaseapp.com',
  projectId: 'gen-lang-client-0852412381',
  storageBucket: 'gen-lang-client-0852412381.firebasestorage.app',
  messagingSenderId: '678983214298',
  appId: '1:678983214298:web:ea52a83dfb7bb148f5f1e3',
};

let fcmCompatInitialized = false;

try {
  importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

  if (typeof firebase !== 'undefined' && firebase.initializeApp) {
    if (!firebase.apps || firebase.apps.length === 0) {
      firebase.initializeApp(FIREBASE_PUBLIC_CONFIG);
    }
    const messaging = firebase.messaging();
    fcmCompatInitialized = true;

    messaging.onBackgroundMessage((payload) => {
      const data = payload?.data || {};
      const notif = payload?.notification || {};
      const title = notif.title || data.title || 'Briivu Order Update';
      const body = notif.body || data.body || 'An order status was updated.';
      const tag =
        data.tag ||
        (data.orderId ? `brivu_order_${String(data.orderId).replace(/[^a-zA-Z0-9_-]/g, '_')}` : 'brivu_order_alert');

      return self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag,
        renotify: true,
        requireInteraction: true,
        vibrate: [200, 100, 200],
        data: {
          ...data,
          url: data.actionUrl || data.url || '/orders',
        },
      });
    });
  }
} catch {
  // Fallback handled by standard push listener below
}

if (!fcmCompatInitialized) {
  self.addEventListener('push', (event) => {
    if (!event.data) return;
    let payload = {};
    try {
      payload = event.data.json();
    } catch {
      payload = { notification: { title: 'Briivu Order Update', body: event.data.text() } };
    }
    const data = payload.data || {};
    const notif = payload.notification || {};
    const title = notif.title || data.title || 'Briivu Order Update';
    const body = notif.body || data.body || 'An order status was updated.';
    const tag =
      data.tag ||
      (data.orderId ? `brivu_order_${String(data.orderId).replace(/[^a-zA-Z0-9_-]/g, '_')}` : 'brivu_order_alert');

    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag,
        renotify: true,
        requireInteraction: true,
        vibrate: [200, 100, 200],
        data: {
          ...data,
          url: data.actionUrl || data.url || '/orders',
        },
      })
    );
  });
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const title = event.data.title || 'Briivu Order Update';
    const opts = event.data.options || {};
    const tag =
      opts.tag ||
      (opts.data?.orderId ? `brivu_order_${String(opts.data.orderId).replace(/[^a-zA-Z0-9_-]/g, '_')}` : 'brivu_order_alert');

    event.waitUntil(
      self.registration.showNotification(title, {
        body: event.data.body || opts.body || '',
        icon: opts.icon || '/icon-192.png',
        badge: opts.badge || '/icon-192.png',
        tag,
        renotify: true,
        requireInteraction: opts.requireInteraction !== false,
        vibrate: opts.vibrate || [200, 100, 200],
        data: opts.data || { url: '/orders' },
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'BRIVU_NOTIFICATION_CLICK', url: targetUrl, data: event.notification.data });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
