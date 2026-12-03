import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Glyph } from '../components/Brand.tsx';
import { InstallBanner } from '../components/install.tsx';
import { NewReviewCard } from '../components/reviews.tsx';
import { BlockList } from '../components/session.tsx';
import { Button, Card, ErrorNote, Field, Segmented, inputClass } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { fmtDay, modalityColor, todayLocal } from '../lib/format.ts';
import { getLocal, saveLocal } from '../lib/outbox.ts';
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
          <p className="font-display text-3xl font-bold num">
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
    <Card className="border-l-4 border-blue">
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
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pt-1">
        <p className="flex items-center gap-2 text-ink-2">
          <Glyph size={22} />
          {fmtDay(day)}
        </p>
        <Link
          to="/profile"
          className="inline-flex min-h-12 min-w-12 items-center justify-center"
          aria-label="Profile"
        >
          <span
            aria-hidden
            className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-2 font-display text-lg font-bold"
          >
            {profile.data?.profile?.displayName.slice(0, 1).toUpperCase() ?? '·'}
          </span>
        </Link>
      </div>
      {profile.data && !profile.data.profile && (
        <Card className="flex items-center justify-between gap-3 border-l-4 border-yellow">
          <p>
            <span className="block font-semibold">Create your profile</span>
            <span className="text-sm text-ink-2">Name, height, goal and a first weigh-in.</span>
          </p>
          <Link
            to="/profile/edit?setup=1"
            className="inline-flex min-h-12 shrink-0 items-center rounded-xl bg-ink px-4 font-semibold text-bg"
          >
            Start
          </Link>
        </Card>
      )}

      {activeTitle && (
        <Card className="flex items-center justify-between border-l-4 border-green">
          <p>
            <span className="font-semibold">{activeTitle}</span> is in progress
          </p>
          <Button onClick={() => navigate('/log')}>Resume</Button>
        </Card>
      )}

      <InstallBanner />
      <ReadinessCheck day={day} />
      <NewReviewCard />
      <Drafts />

      <ErrorNote error={suggestion.error} />
      {s && (
        <section aria-labelledby="today-session">
          <div
            className="h-2 rounded-full"
            style={{ background: modalityColor(s.sessionType) }}
            aria-hidden
          />
          <h1
            id="today-session"
            className="mt-3 font-display text-5xl leading-[0.95] font-bold tracking-tight"
          >
            {s.title}
          </h1>
          {s.sessionType !== 'rest' && (
            <p className="mt-2 text-ink-2 num">About {s.estimatedMinutes} min</p>
          )}

          {s.blocks.length > 0 && <BlockList blocks={s.blocks} units={units} className="mt-4" />}

          <details className="mt-4 rounded-2xl bg-surface p-4">
            <summary className="min-h-8 cursor-pointer font-semibold">Why this session</summary>
            <ul className="mt-3 space-y-2">
              {[...s.rules, ...s.flags].map((r, i) => (
                <li key={i} className="text-sm">
                  <code className="mr-2 rounded bg-surface-2 px-1.5 py-0.5 text-xs font-semibold">
                    {r.id}
                  </code>
                  <span className="text-ink-2">{r.message}</span>
                </li>
              ))}
            </ul>
          </details>

          <div className="mt-4 flex gap-2">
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
        </section>
      )}
    </div>
  );
}
