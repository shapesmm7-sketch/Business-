import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import {ErrorBoundary} from './components/ErrorBoundary';
import './index.css';

import { Capacitor } from '@capacitor/core';

// Safely register PWA / Firebase service worker only in browser environments (never inside Capacitor native WebView)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const isNativeShell =
    Capacitor.isNativePlatform() ||
    window.location.protocol.startsWith('capacitor') ||
    window.location.protocol === 'file:' ||
    window.location.protocol === 'ionic:';

  if (isNativeShell) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => regs.forEach((reg) => reg.unregister().catch(() => {})))
      .catch(() => {});
  } else {
    window.addEventListener('load', () => {
      try {
        navigator.serviceWorker.register('/sw.js', { scope: '/' })
          .then((reg) => {
            console.log('PWA ServiceWorker registered with scope:', reg.scope);
          })
          .catch((err) => {
            console.warn('PWA ServiceWorker registration note:', err);
          });
        navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' })
          .then((reg) => {
            console.log('Background ServiceWorker registered with scope:', reg.scope);
          })
          .catch((err) => {
            console.warn('Background ServiceWorker registration note:', err);
          });
      } catch (e) {
        console.warn('ServiceWorker init note:', e);
      }
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
