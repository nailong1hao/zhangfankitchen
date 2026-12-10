import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';
import { prewarmHandGestureAssets } from './services/handGestureEngine';

function scheduleMediaPipePrewarm(): void {
  if (typeof window === 'undefined') return;

  const triggerPrewarm = () => {
    if (typeof navigator !== 'undefined') {
      if (navigator.onLine === false) return;
      const conn = (
        navigator as Navigator & { connection?: { saveData?: boolean } }
      ).connection;
      if (conn?.saveData) return;
    }

    const idle = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      }
    ).requestIdleCallback;

    if (typeof idle === 'function') {
      idle(() => {
        void prewarmHandGestureAssets();
      }, { timeout: 4000 });
    } else {
      void prewarmHandGestureAssets();
    }
  };

  window.setTimeout(triggerPrewarm, 2500);
}

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' || window.location.protocol === 'http:')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        window.dispatchEvent(new CustomEvent('zf-sw-ready', { detail: { state: 'active' } }));

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              window.dispatchEvent(
                new CustomEvent('zf-sw-update', { detail: { hasWaiting: true } })
              );
            }
          });
        });
      })
      .catch(() => {
        window.dispatchEvent(new CustomEvent('zf-sw-ready', { detail: { state: 'unsupported' } }));
      });

    scheduleMediaPipePrewarm();
  });
} else if (typeof window !== 'undefined') {
  window.addEventListener('load', scheduleMediaPipePrewarm);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
