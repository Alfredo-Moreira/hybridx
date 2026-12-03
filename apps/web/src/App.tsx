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
import { Settings } from './pages/Settings.tsx';
import { Today } from './pages/Today.tsx';

// Charts are heavy; load them only when Progress opens.
const Progress = lazy(() => import('./pages/Progress.tsx').then((m) => ({ default: m.Progress })));

const TABS = [
  { to: '/', label: 'Today', icon: '◐' },
  { to: '/plan', label: 'Plan', icon: '▦' },
  { to: '/log', label: 'Log', icon: '＋' },
  { to: '/history', label: 'History', icon: '☰' },
  { to: '/progress', label: 'Progress', icon: '↗' },
  { to: '/library', label: 'Library', icon: '◎' },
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
  const loc = useLocation();
  if (me.isPending) return <div className="p-6 text-ink-2">Loading…</div>;
  if (me.error instanceof ApiError && me.error.status === 401) return <Login />;
  const logging = loc.pathname.startsWith('/log');
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <SyncBadge />
      <main
        className={`flex-1 px-4 pt-[max(1rem,env(safe-area-inset-top))] ${logging ? 'pb-8' : 'pb-28'}`}
      >
        <Outlet />
      </main>
      {!logging && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
        >
          <ul className="mx-auto flex max-w-lg">
            {TABS.map((t) => (
              <li key={t.to} className="flex-1">
                <NavLink
                  to={t.to}
                  end={t.to === '/'}
                  className={({ isActive }) =>
                    `flex min-h-14 flex-col items-center justify-center text-xs font-semibold ${isActive ? 'text-ink' : 'text-ink-3'}`
                  }
                >
                  <span aria-hidden className="text-lg leading-none">
                    {t.icon}
                  </span>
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
      { path: 'profile', element: <Profile /> },
      { path: 'profile/edit', element: <ProfileEdit /> },
      { path: 'reviews', element: <Reviews /> },
      { path: 'reviews/:id', element: <ReviewPage /> },
    ],
  },
]);
