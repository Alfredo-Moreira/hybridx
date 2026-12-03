// Install the app on an Android home screen (ADR-0013). Chrome and Samsung Internet offer an
// install prompt; without it (already dismissed, or another browser) we explain the menu path.
import { useState } from 'react';
import { isStandalone, useInstallPrompt } from '../lib/device.ts';
import { Button, Card } from './ui.tsx';

const DISMISS_KEY = 'hx.installDismissed';

const isSamsungInternet = () =>
  typeof navigator !== 'undefined' && /SamsungBrowser/i.test(navigator.userAgent);

function manualSteps(): string {
  return isSamsungInternet()
    ? 'In Samsung Internet: menu (☰) → Add page to → Home screen.'
    : 'In Chrome: menu (⋮) → Add to home screen → Install.';
}

/** Settings card: always explains how to install, with a one-tap button when the browser allows. */
export function InstallCard() {
  const { canInstall, install } = useInstallPrompt();
  if (isStandalone()) return null;
  return (
    <Card className="space-y-2">
      <h2 className="font-semibold">Install the app</h2>
      <p className="text-sm text-ink-2">
        Opens full screen from your home screen, works offline at the gym, and keeps the screen on
        during workouts.
      </p>
      {canInstall ? (
        <Button className="w-full" onClick={() => void install()}>
          Install hybridx
        </Button>
      ) : (
        <p className="text-sm">{manualSteps()}</p>
      )}
    </Card>
  );
}

/** Today: a dismissible nudge, shown only when the browser has offered to install. */
export function InstallBanner() {
  const { canInstall, install } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  if (!canInstall || dismissed || isStandalone()) return null;
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // per-session only
    }
  };
  return (
    <Card className="flex items-center gap-3">
      <p className="flex-1 text-sm">
        <span className="font-semibold">Install hybridx</span>
        <span className="block text-ink-2">Home-screen app, full screen, offline.</span>
      </p>
      <Button variant="ghost" onClick={dismiss}>
        Not now
      </Button>
      <Button onClick={() => void install()}>Install</Button>
    </Card>
  );
}
