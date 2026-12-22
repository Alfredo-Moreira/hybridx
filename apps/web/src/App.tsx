import { useQuery } from '@tanstack/react-query';
import { Suspense, lazy, useEffect, useState } from 'react';
import { NavLink, Outlet, createBrowserRouter, useLocation } from 'react-router';
import { api, ApiError } from './lib/api.ts';
import { onOutboxChange, pendingCount } from './lib/outbox.ts';
import { History, WorkoutDetail } from './pages/History.tsx';
import { Library } from './pages/Library.tsx';
import { Logger } from './pages/Logger.tsx';
import { Plan } from './pages/Plan.tsx';
import { Profile, ProfileEdit } from './pages/Profile.tsx';
import { ReviewPage, Reviews } from './pages/Reviews.tsx';
import { Login } from './pages/Login.tsx';
import { Onboarding } from './pages/Onboarding.tsx';
import { Recovery } from './pages/Recovery.tsx';
import type { UserSettings } from './lib/types.ts';
import {
  IconHistory,
  IconLibrary,
  IconPlan,
  IconPlus,
  IconProgress,
  IconTrain,
} from './components/icons.tsx';
import { Settings } from './pages/Settings.tsx';
import { Today } from './pages/Today.tsx';

// Charts are heavy; load them only when Progress opens.
const Progress = lazy(() => import('./pages/Progress.tsx').then((m) => ({ default: m.Progress })));

const TABS = [
  { to: '/', label: 'Today', Icon: IconTrain },
  { to: '/plan', label: 'Plan', Icon: IconPlan },
  { to: '/log', label: 'Log', Icon: IconPlus },
  { to: '/history', label: 'History', Icon: IconHistory },
  { to: '/progress', label: 'Progress', Icon: IconProgress },
  { to: '/library', label: 'Library', Icon: IconLibrary },
];

function SyncBadge() {
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  useEffect(() => {
    const refresh = () => void pendingCount().then(setPending);
    refresh();
    const off = onOutboxChange(refresh);
    const on = () => setOnline(navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => {
      off();
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
    };
  }, []);
  if (online && pending === 0) return null;
  return (
    <p role="status" className="bg-yellow px-4 py-1.5 text-center text-sm font-semibold text-bg">
      {online
        ? `Syncing ${pending} workout${pending === 1 ? '' : 's'}…`
        : `Offline. ${pending ? `${pending} workout${pending === 1 ? '' : 's'} saved on this phone.` : 'Logging still works.'}`}
    </p>
  );
}

function Shell() {
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api<{ userId: string }>('/api/auth/me'),
    retry: false,
  });
  const signedIn = me.isSuccess;
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<UserSettings>('/api/settings'),
    enabled: signedIn,
  });
  const loc = useLocation();
  if (me.isPending) return <div className="p-6 text-ink-2">Loading…</div>;
  if (me.error instanceof ApiError && me.error.status === 401) return <Login />;
  // Wait for settings, so the main screens never flash before onboarding.
  if (settings.isPending) return <div className="p-6 text-ink-2">Loading…</div>;
  // First run: choose a training path before anything else (ADR-0013).
  if (settings.data && settings.data.training.path == null)
    return <Onboarding settings={settings.data} />;
  const logging = loc.pathname.startsWith('/log');
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <SyncBadge />
      <main
        className={`flex-1 px-5 pt-[max(1rem,env(safe-area-inset-top))] ${logging ? 'pb-8' : 'pb-32'}`}
      >
        <Outlet />
      </main>
      {!logging && (
        <nav
          aria-label="Main"
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 mx-auto max-w-md rounded-full border border-line/60 bg-surface-2/90 p-1.5 backdrop-blur-xl"
        >
          <ul className="flex">
            {TABS.map((t) => (
              <li key={t.to} className="flex-1">
                <NavLink
                  to={t.to}
                  end={t.to === '/'}
                  className={({ isActive }) =>
                    `flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-full text-[0.7rem] font-semibold transition-colors duration-[120ms] ${isActive ? 'bg-surface-3 text-ink' : 'text-ink-3'}`
                  }
                >
                  <t.Icon size={22} />
                  {t.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Shell />,
    children: [
      { index: true, element: <Today /> },
      { path: 'plan', element: <Plan /> },
      { path: 'log', element: <Logger /> },
      { path: 'history', element: <History /> },
      { path: 'history/:id', element: <WorkoutDetail /> },
      {
        path: 'progress',
        element: (
          <Suspense fallback={<p className="p-4 text-ink-2">Loading…</p>}>
            <Progress />
          </Suspense>
        ),
      },
      { path: 'library', element: <Library /> },
      { path: 'settings', element: <Settings /> },
      { path: 'recovery', element: <Recovery /> },
      { path: 'profile', element: <Profile /> },
      { path: 'profile/edit', element: <ProfileEdit /> },
      { path: 'reviews', element: <Reviews /> },
      { path: 'reviews/:id', element: <ReviewPage /> },
    ],
  },
]);
