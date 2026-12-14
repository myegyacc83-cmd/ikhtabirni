import { useEffect, useState } from 'react';
import { BASE_PATH } from '../config';

let updateReady = false;
const listeners = new Set<() => void>();

/**
 * Registers the service worker (production only). The worker updates itself
 * (autoUpdate); when a new version takes over we show a toast instead of
 * reloading under the user's feet.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // first install, nothing to update
    updateReady = true;
    listeners.forEach((l) => l());
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${BASE_PATH}sw.js`, { scope: BASE_PATH })
      .then((reg) => {
        // Check for updates when the app comes back to the foreground.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {});
        });
      })
      .catch(() => {
        /* offline support unavailable; the app still works online */
      });
  });
}

/** React hook: true once a new version is active and a reload would show it. */
export function useUpdateReady(): boolean {
  const [ready, setReady] = useState(updateReady);
  useEffect(() => {
    const l = () => setReady(true);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return ready;
}
