import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Glyph } from '../components/Brand.tsx';
import { NewReviewCard } from '../components/reviews.tsx';
import { BlockList } from '../components/session.tsx';
import { PATH_INFO } from '../components/path.tsx';
import {
  Button,
  Card,
  ErrorNote,
  Field,
  Ring,
  Segmented,
  inputClass,
  recoveryColor,
} from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { fmtDay, modalityColor, startOfWeekLocal, todayLocal } from '../lib/format.ts';
import { getLocal, saveLocal } from '../lib/outbox.ts';
import type { WorkoutDocument } from '@hybridx/shared';
import { MUSCLE_LABEL, overallRecovery, useRecovery } from './Recovery.tsx';
import type {
  Draft,
  ProfileSummary,
  ReadinessTrend,
  Suggestion,
  UserSettings,
} from '../lib/types.ts';
import { getActiveId, setActiveId, workoutFromSuggestion } from '../lib/workout.ts';

const BAND_TEXT = {
  green: 'Ready to train',
  amber: 'Take it a bit easier',
  red: 'Recovery day',
} as const;

function ReadinessCheck({ day }: { day: string }) {
  const qc = useQueryClient();
  const trend = useQuery({
    queryKey: ['readiness'],
    queryFn: () => api<ReadinessTrend>('/api/readiness?days=7'),
  });
  const todayEntry = trend.data?.entries.find((e) => e.day === day);
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState({ sleep: 0, soreness: 0, energy: 0 });
  const [hr, setHr] = useState('');
  const restingHr = hr.trim() ? Number(hr) : null;
  const hrValid =
    restingHr === null || (Number.isInteger(restingHr) && restingHr >= 25 && restingHr <= 150);
  const save = useMutation({
    mutationFn: () => api('/api/readiness', { method: 'PUT', body: { day, ...v, restingHr } }),
    onSuccess: () => {
      setEditing(false);
      void qc.invalidateQueries({ queryKey: ['readiness'] });
      void qc.invalidateQueries({ queryKey: ['suggestion'] });
    },
  });
  if (trend.isPending) return null;
  if (todayEntry && !editing) {
    return (
      <Card className="flex items-center justify-between">
        <div>
          <p className="text-sm text-ink-2">Readiness</p>
          <p className="text-3xl font-bold num">
            {todayEntry.score}
            <span className="ml-2 font-sans text-base font-medium text-ink-2">
              {BAND_TEXT[todayEntry.band]}
            </span>
          </p>
        </div>
        <Button
          variant="ghost"
          onClick={() => {
            setV({
              sleep: todayEntry.sleep,
              soreness: todayEntry.soreness,
              energy: todayEntry.energy,
            });
            setHr(todayEntry.restingHr ? String(todayEntry.restingHr) : '');
            setEditing(true);
          }}
        >
          Edit
        </Button>
      </Card>
    );
  }
  const scale = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));
  return (
    <Card>
      <h2 className="mb-1 font-semibold">How are you today?</h2>
      <p className="mb-3 text-sm text-ink-2">
        1 is bad, 5 is great. This changes today's session only.
      </p>
      <div className="space-y-3">
        <Segmented
          label="Sleep"
          value={v.sleep || null}
          options={scale}
          onChange={(n) => setV({ ...v, sleep: n })}
        />
        <Segmented
          label="Soreness (5 = fresh)"
          value={v.soreness || null}
          options={scale}
          onChange={(n) => setV({ ...v, soreness: n })}
        />
        <Segmented
          label="Energy"
          value={v.energy || null}
          options={scale}
          onChange={(n) => setV({ ...v, energy: n })}
        />
        <Field
          label="Resting heart rate (optional)"
          hint="From your watch or a 60-second count on waking."
        >
          <input
            className={`${inputClass} num`}
            inputMode="numeric"
            placeholder="bpm"
            value={hr}
            onChange={(e) => setHr(e.target.value)}
          />
        </Field>
      </div>
      <ErrorNote error={save.error} />
      <Button
        className="mt-4 w-full"
        disabled={!v.sleep || !v.soreness || !v.energy || !hrValid || save.isPending}
        onClick={() => save.mutate()}
      >
        Save check-in
      </Button>
    </Card>
  );
}

function Drafts() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['drafts'],
    queryFn: () =>
      api<{ drafts: Draft[]; exercises: Array<{ id: string; name: string }> }>('/api/drafts'),
  });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'accept' | 'reject' }) =>
      api(`/api/drafts/${id}/${action}`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries(),
  });
  if (!q.data?.drafts.length) return null;
  return (
    <Card className="border-2 border-blue/60">
      <h2 className="font-semibold">From your assistant</h2>
      <ul className="mt-2 space-y-4">
        {q.data.drafts.map((d) => (
          <li key={d.id}>
            <p className="font-medium">
              {d.kind === 'plan'
                ? `Plan from ${fmtDay(d.payload.startDate ?? '')}, ${d.payload.days?.length ?? 0} days`
                : `${d.payload.title} on ${fmtDay(d.payload.day ?? '')}`}
            </p>
            {d.rationale && (
              <p className="mt-1 text-sm whitespace-pre-line text-ink-2">{d.rationale}</p>
            )}
            {d.warnings.length > 0 && (
              <ul className="mt-2 space-y-1 text-sm">
                {d.warnings.map((w, i) => (
                  <li key={i}>
                    <span className="font-semibold">⚠ {w.id}</span> {w.message}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex gap-2">
              <Button
                onClick={() => act.mutate({ id: d.id, action: 'accept' })}
                disabled={act.isPending}
              >
                Accept
              </Button>
              <Button
                variant="secondary"
                onClick={() => act.mutate({ id: d.id, action: 'reject' })}
                disabled={act.isPending}
              >
                Dismiss
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** This week's training days as segments: done in volt, the rest dim (Gravl-style progress). */
function WeekBar({ target }: { target: number }) {
  const monday = startOfWeekLocal();
  const q = useQuery({
    queryKey: ['workouts', 'week', monday],
    queryFn: () => api<WorkoutDocument[]>(`/api/workouts?from=${monday}T00:00:00Z&limit=50`),
  });
  const done = new Set((q.data ?? []).map((w) => w.startedAt.slice(0, 10))).size;
  return (
    <div>
      <p className="flex justify-between text-sm">
        <span className="font-semibold">This week</span>
        <span className="text-ink-2 num">
          {Math.min(done, target)} of {target} workouts
        </span>
      </p>
      <div className="mt-2 flex gap-1.5" aria-hidden>
        {Array.from({ length: target }, (_, i) => (
          <span
            key={i}
            className={`h-2 flex-1 rounded-full ${i < done ? 'bg-yellow' : i === done ? 'bg-ink' : 'bg-surface-3'}`}
          />
        ))}
      </div>
    </div>
  );
}

const SESSION_KIND: Record<string, string> = {
  lower_heavy: 'Strength',
  upper_strength: 'Strength',
  full_body: 'Strength',
  intervals: 'Intervals',
  hyrox: 'HYROX',
  zone2: 'Zone 2',
  long_zone2: 'Zone 2',
  easy: 'Easy cardio',
  rest: 'Recovery',
  bb_push: 'Push day',
  bb_pull: 'Pull day',
  bb_legs: 'Leg day',
  bb_upper: 'Upper body',
  bb_lower: 'Lower body',
  bb_full: 'Full body',
};

function RecoveryStrip() {
  const q = useRecovery();
  if (!q.data) return null;
  const overall = overallRecovery(q.data);
  const low = [...q.data.muscles].sort((a, b) => a.recovery - b.recovery).slice(0, 3);
  return (
    <Link
      to="/recovery"
      className="flex items-center gap-4 rounded-card bg-surface p-4"
      aria-label={`Muscle recovery: ${overall}% overall. Open details`}
    >
      <Ring value={overall} size={52} color={recoveryColor(overall)} label="" />
      <span className="flex-1">
        <span className="block font-semibold">Muscle recovery</span>
        <span className="block text-sm text-ink-2">
          Lowest: {low.map((m) => `${MUSCLE_LABEL[m.group]} ${m.recovery}%`).join(' · ')}
        </span>
      </span>
      <span aria-hidden className="text-xl text-ink-3">
        ›
      </span>
    </Link>
  );
}

export function Today() {
  const day = todayLocal();
  const navigate = useNavigate();
  const [activeTitle, setActiveTitle] = useState<string | null>(null);
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<UserSettings>('/api/settings'),
  });
  const profile = useQuery({
    queryKey: ['profile'],
    queryFn: () => api<ProfileSummary>('/api/profile'),
  });
  const suggestion = useQuery({
    queryKey: ['suggestion', day],
    queryFn: () => api<Suggestion>(`/api/suggestions/today?date=${day}`),
  });
  const units = settings.data?.unitSystem ?? 'metric';
  const path = settings.data?.training.path ?? 'hybrid';

  useEffect(() => {
    const id = getActiveId();
    if (id) void getLocal(id).then((r) => setActiveTitle(r && !r.doc.endedAt ? r.doc.title : null));
  }, []);

  const start = async () => {
    if (!suggestion.data) return;
    const doc = workoutFromSuggestion(suggestion.data);
    await saveLocal(doc);
    setActiveId(doc.id);
    navigate('/log');
  };

  const s = suggestion.data;
  const exercises = s ? s.blocks.reduce((n, b) => n + b.prescription.items.length, 0) : 0;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <Link
            to="/settings"
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-surface-3 pr-4 pl-3 text-sm font-semibold"
            aria-label={`Training path: ${PATH_INFO[path].name}. Change in Settings`}
          >
            <Glyph size={18} />
            {PATH_INFO[path].name}
          </Link>
          <span className="text-sm text-ink-2">{fmtDay(day)}</span>
        </div>
        <Link
          to="/profile"
          className="inline-flex min-h-12 min-w-12 items-center justify-center"
          aria-label="Profile"
        >
          <span
            aria-hidden
            className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-3 text-lg font-bold"
          >
            {profile.data?.profile?.displayName.slice(0, 1).toUpperCase() ?? '·'}
          </span>
        </Link>
      </div>
      {settings.data && <WeekBar target={settings.data.training.daysPerWeek} />}

      {profile.data && !profile.data.profile && (
        <Card className="flex items-center justify-between gap-3">
          <p>
            <span className="block font-semibold">Create your profile</span>
            <span className="text-sm text-ink-2">Name, height, goal and a first weigh-in.</span>
          </p>
          <Link
            to="/profile/edit?setup=1"
            className="inline-flex min-h-12 shrink-0 items-center rounded-full bg-yellow px-5 font-semibold text-bg"
          >
            Start
          </Link>
        </Card>
      )}

      {activeTitle && (
        <Card className="flex items-center justify-between border-2 border-amber">
          <p>
            <span className="font-semibold">{activeTitle}</span> is in progress
          </p>
          <Button onClick={() => navigate('/log')}>Resume</Button>
        </Card>
      )}

      <ErrorNote error={suggestion.error} />
      {s && (
        <section aria-labelledby="today-session" className="space-y-3">
          <div className="relative overflow-hidden rounded-card bg-surface p-5">
            <span
              aria-hidden
              className="absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-25 blur-3xl"
              style={{ background: modalityColor(s.sessionType) }}
            />
            <p className="eyebrow relative flex items-center gap-2 text-yellow">
              <span className="rounded-full bg-yellow px-2 py-0.5 text-bg">Today</span>
              {SESSION_KIND[s.sessionType] ?? s.sessionType}
            </p>
            <h1
              id="today-session"
              className="relative mt-3 text-[2rem] leading-[1.05] font-bold tracking-tight"
            >
              {s.title}
            </h1>
            {s.sessionType !== 'rest' && (
              <p className="relative mt-2 text-ink-2 num">
                About {s.estimatedMinutes} min
                {exercises > 0 && ` • ${exercises} exercise${exercises === 1 ? '' : 's'}`}
              </p>
            )}
            <div className="relative mt-5 flex gap-2">
              {s.sessionType !== 'rest' && (
                <Button className="flex-1" onClick={() => void start()}>
                  Start session
                </Button>
              )}
              <Button
                variant="secondary"
                className={s.sessionType === 'rest' ? 'flex-1' : ''}
                onClick={() => navigate('/log?empty=1')}
              >
                Log something else
              </Button>
            </div>
          </div>

          {s.blocks.length > 0 && <BlockList blocks={s.blocks} units={units} />}

          <details className="rounded-card bg-surface p-5">
            <summary className="min-h-8 cursor-pointer font-semibold">Why this session</summary>
            <ul className="mt-3 space-y-2">
              {[...s.rules, ...s.flags].map((r, i) => (
                <li key={i} className="text-sm">
                  <code className="mr-2 rounded-md bg-surface-3 px-1.5 py-0.5 text-xs font-semibold">
                    {r.id}
                  </code>
                  <span className="text-ink-2">{r.message}</span>
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}

      <RecoveryStrip />
      <ReadinessCheck day={day} />
      <NewReviewCard />
      <Drafts />
    </div>
  );
}
