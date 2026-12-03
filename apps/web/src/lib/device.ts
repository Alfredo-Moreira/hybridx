// Android-first device features (ADR-0013): keep the screen on during a workout, the browser's
// install prompt (Chrome and Samsung Internet fire `beforeinstallprompt`), and HEIC detection.
import { useEffect, useSyncExternalStore } from 'react';

// ------------------------------------------------------------------ screen wake lock

/**
 * Keep the screen on while `active`. Android pauses timers and vibration when the screen goes off,
 * so a workout holds a wake lock; the browser drops it when the app is hidden, and it is taken
 * again when the app comes back. Silently does nothing where the API is missing or refused.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || lock) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (cancelled) void next.release();
        else {
          lock = next;
          next.addEventListener('release', () => {
            if (lock === next) lock = null;
          });
        }
      } catch {
        // Battery saver or a denied permission: the workout works without it.
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
      lock = null;
    };
  }, [active]);
}

// ------------------------------------------------------------------ install prompt

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // show our own button instead of the mini-infobar
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

/** True when running as the installed app (home-screen icon), not in a browser tab. */
export function isStandalone(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches;
}

/** Whether the browser offered to install the app; `install()` shows its dialog. */
export function useInstallPrompt(): { canInstall: boolean; install: () => Promise<boolean> } {
  const canInstall = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => deferred != null,
    () => false,
  );
  return {
    canInstall,
    install: async () => {
      const e = deferred;
      if (!e) return false;
      deferred = null;
      notify();
      await e.prompt();
      return (await e.userChoice).outcome === 'accepted';
    },
  };
}

// ------------------------------------------------------------------ photos

/**
 * HEIC/HEIF by content (Samsung's "High efficiency pictures"); the MIME type is often empty or
 * wrong. Android browsers can't decode it, so the upload explains how to switch to JPEG.
 */
export async function isHeic(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (String.fromCharCode(...head.slice(4, 8)) !== 'ftyp') return false;
  return ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis'].includes(
    String.fromCharCode(...head.slice(8, 12)),
  );
}
