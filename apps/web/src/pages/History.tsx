import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button, Card, Empty, ErrorNote, PageTitle, Sheet } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import {
  fmtDate,
  fmtDistance,
  fmtDuration,
  fmtWeight,
  modalityColor,
  prLabel,
  prValue,
  weightUnit,
} from '../lib/format.ts';
import { flush, getLocal, onOutboxChange, removeLocal } from '../lib/outbox.ts';
import type { Exercise, RecordRow, UserSettings, WorkoutDocument } from '../lib/types.ts';

export function History() {
  const q = useQuery({
    queryKey: ['workouts'],
    queryFn: () => api<WorkoutDocument[]>('/api/workouts?limit=100'),
  });
  return (
    <div>
      <PageTitle>History</PageTitle>
      <ErrorNote error={q.error} />
      {q.data?.length === 0 && (
        <Empty
          action={
            <Link to="/" className="font-semibold text-blue">
              Go to today's session
            </Link>
          }
        >
          Nothing logged yet. Your first workout will show up here.
        </Empty>
      )}
      <ul className="space-y-2">
        {q.data?.map((w) => (
          <li key={w.id}>
            <Link
              to={`/history/${w.id}`}
              className="flex min-h-16 items-center gap-3 rounded-card bg-surface p-3"
            >
              <span
                className="h-10 w-1.5 shrink-0 rounded-full"
                style={{ background: modalityColor(w.sessionType) }}
                aria-hidden
              />
              <span className="flex-1">
                <span className="block font-semibold">{w.title}</span>
                <span className="text-sm text-ink-2 num">
                  {fmtDate(w.startedAt)}
                  {w.durationS ? `, ${Math.round(w.durationS / 60)} min` : ''}
                  {w.sessionRpe != null ? `, RPE ${w.sessionRpe}` : ''}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WorkoutDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [local, setLocal] = useState<WorkoutDocument | null>(null);
  const [confirm, setConfirm] = useState(false);
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<UserSettings>('/api/settings'),
  });
  const units = settings.data?.unitSystem ?? 'metric';
  const remote = useQuery({
    queryKey: ['workout', id],
    queryFn: () => api<WorkoutDocument>(`/api/workouts/${id}`),
    retry: false,
  });
  const records = useQuery({
    queryKey: ['records'],
    queryFn: () => api<Array<RecordRow & { workoutId: string }>>('/api/records'),
  });

  // A just-finished workout may still be on its way to the server.
  useEffect(() => {
    const load = () => void getLocal(id).then((r) => setLocal(r?.doc ?? null));
    load();
    void flush().then(() => {
      void qc.invalidateQueries({ queryKey: ['workout', id] });
      void qc.invalidateQueries({ queryKey: ['records'] });
      void qc.invalidateQueries({ queryKey: ['workouts'] });
    });
    return onOutboxChange(() => {
      load();
      void qc.invalidateQueries({ queryKey: ['workout', id] });
      void qc.invalidateQueries({ queryKey: ['records'] });
    });
  }, [id, qc]);

  const doc = remote.data ?? local;
  const exIds = [
    ...new Set(doc?.blocks.flatMap((b) => b.sets.map((s) => s.exerciseId)) ?? []),
  ].join(',');
  const exercises = useQuery({
    queryKey: ['exercises-by-id', exIds],
    queryFn: () => api<Exercise[]>(`/api/exercises?ids=${exIds}`),
    enabled: !!exIds,
  });
  const byId = new Map((exercises.data ?? []).map((e) => [e.id, e]));
  const prs = (records.data ?? []).filter((r) => r.workoutId === id);

  const del = useMutation({
    mutationFn: () => api(`/api/workouts/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await removeLocal(id);
      await qc.invalidateQueries();
      navigate('/history');
    },
  });

  if (!doc)
    return remote.isPending ? (
      <p className="p-4 text-ink-2">Loading…</p>
    ) : (
      <Empty>Workout not found.</Empty>
    );

  return (
    <div className="space-y-4">
      <Link to="/history" className="inline-flex min-h-12 items-center text-ink-2">
        ‹ History
      </Link>
      <PageTitle
        sub={`${fmtDate(doc.startedAt)}${doc.durationS ? `, ${Math.round(doc.durationS / 60)} min` : ''}${doc.sessionRpe != null ? `, session RPE ${doc.sessionRpe}` : ''}`}
      >
        {doc.title}
      </PageTitle>
      {!remote.data && (
        <p className="rounded-cell bg-yellow/20 p-3 text-sm">
          Saved on this phone. It will sync when you're online.
        </p>
      )}

      {prs.length > 0 && (
        <Card className="border-l-4 border-green">
          <h2 className="font-display text-2xl font-bold">New records</h2>
          <ul className="mt-2 space-y-1">
            {prs.map((p, i) => (
              <li key={i}>
                <span className="font-semibold">{p.exerciseName}</span>: {prLabel(p.kind)}{' '}
                <span className="num">{prValue(p.kind, p.value, units)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {doc.blocks.map((b) => (
        <Card key={b.id}>
          <h2 className="font-semibold">
            {b.title ?? byId.get(b.sets[0]?.exerciseId ?? '')?.name ?? b.kind}
          </h2>
          {b.result && (
            <p className="text-sm text-ink-2 num">
              {b.result.timeS != null && `Time ${fmtDuration(b.result.timeS)}`}
              {b.result.rounds != null && `${b.result.rounds} rounds + ${b.result.reps ?? 0} reps`}
            </p>
          )}
          <ul className="mt-2 space-y-1 text-sm num">
            {b.sets.map((s, i) => (
              <li key={s.id} className="flex gap-2">
                <span className="w-40 truncate text-ink-2">{byId.get(s.exerciseId)?.name}</span>
                <span>
                  {s.setType === 'warmup' ? 'W ' : `${i + 1}. `}
                  {[
                    s.weightKg != null && `${fmtWeight(s.weightKg, units)} ${weightUnit(units)}`,
                    s.reps != null && `× ${s.reps}`,
                    s.distanceM != null && fmtDistance(s.distanceM, units),
                    s.durationS != null && fmtDuration(s.durationS),
                    s.calories != null && `${s.calories} cal`,
                    s.rir != null && `RIR ${s.rir}`,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {doc.notes && <Card>{doc.notes}</Card>}

      {remote.data && (
        <Button variant="secondary" className="w-full" onClick={() => setConfirm(true)}>
          Delete workout
        </Button>
      )}
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Delete this workout?">
        <p className="text-ink-2">Its sets and records are removed. This can't be undone.</p>
        <ErrorNote error={del.error} />
        <div className="mt-4 flex gap-2">
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => del.mutate()}
            disabled={del.isPending}
          >
            Delete
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => setConfirm(false)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
