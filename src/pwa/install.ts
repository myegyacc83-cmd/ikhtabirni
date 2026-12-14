import { useEffect, useState } from 'react';

/** The non-standard `beforeinstallprompt` event (Chrome/Edge/Android). */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Starts listening for install events. Call once, before React renders. */
export function initInstallCapture(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // hide the default mini-infobar; we show our own button
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    notify();
  });
}

/** True when the app runs as an installed app. */
export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** True on iPhone/iPad Safari (which has no install prompt API). */
export function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return false;
  // iPadOS reports itself as a Mac, so also accept a touch-capable "Mac".
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const otherBrowser = /crios|fxios|edgios|opios|gsa\//i.test(ua);
  // Real Safari has "Version/x.y ... Safari" in its user agent.
  return ios && !otherBrowser && /version\/[\d.]+.*safari/i.test(ua);
}

/** Install state for the UI. */
export interface InstallState {
  /** A native install prompt is available (Android/desktop Chrome). */
  canPrompt: boolean;
  /** Show the manual iOS steps. */
  showIosSteps: boolean;
  /** Already running installed, or just installed. */
  installed: boolean;
  /** Opens the native prompt. */
  prompt: () => Promise<void>;
}

/** React hook exposing the install prompt state. */
export function useInstall(): InstallState {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  const standalone = installed || isStandalone();
  return {
    canPrompt: !standalone && !!deferred,
    showIosSteps: !standalone && isIosSafari(),
    installed: standalone,
    prompt: async () => {
      if (!deferred) return;
      const e = deferred;
      await e.prompt();
      const choice = await e.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') installed = true;
      deferred = null;
      notify();
    },
  };
}

const DISMISS_KEY = 'ikhtabirni.installHintDismissed';

/** Whether the user dismissed the install hint on Home. */
export function isInstallHintDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/** Remembers that the user dismissed the install hint on Home. */
export function dismissInstallHint(): void {
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    /* storage blocked: the hint will show again next time */
  }
}
