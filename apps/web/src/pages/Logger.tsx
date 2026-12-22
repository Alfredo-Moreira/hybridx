import { platesFor, warmupSets } from '@hybridx/domain';
import type { Exposure } from '@hybridx/domain';
import type {
  Exercise,
  SetLog,
  UserSettings,
  WorkoutBlock,
  WorkoutDocument,
} from '@hybridx/shared';
import { EFFORT_RATINGS } from '@hybridx/shared';
import type { EffortRating } from '@hybridx/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { SET_TYPES_UI, SetRow } from '../components/SetRow.tsx';
import { BlockClock, RestTimer, readRestEnd, writeRestEnd } from '../components/timers.tsx';
import { WeighInCard } from '../components/WeighIn.tsx';
import { Button, Card, Field, PageTitle, Segmented, Sheet, inputClass } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { fmtWeight, weightUnit } from '../lib/format.ts';
import type { Units } from '../lib/format.ts';
import { getLocal, saveLocal } from '../lib/outbox.ts';
import * as W from '../lib/workout.ts';

const TIMED_KINDS = new Set(['emom', 'amrap', 'for_time', 'intervals']);

function useExercises(ids: string[]) {
  const key = [...new Set(ids)].sort().join(',');
  return useQuery({
    queryKey: ['exercises-by-id', key],
    queryFn: () => api<Exercise[]>(`/api/exercises?ids=${key}`),
    enabled: key.length > 0,
    staleTime: Infinity,
  });
}

function Previous({
  exerciseId,
  workoutId,
  children,
}: {
  exerciseId: string;
  workoutId: string;
  children: (prev: Exposure | null) => ReactNode;
}) {
  const q = useQuery({
    queryKey: ['previous', exerciseId, workoutId],
    queryFn: () =>
      api<Exposure | null>(`/api/exercises/${exerciseId}/previous?exclude=${workoutId}`),
    staleTime: Infinity,
  });
  return <>{children(q.data ?? null)}</>;
}

function PlateSheet({
  open,
  onClose,
  weightKg,
  barKg,
  units,
}: {
  open: boolean;
  onClose: () => void;
  weightKg: number | null;
  barKg: number;
  units: Units;
}) {
  const load = weightKg ? platesFor(weightKg, barKg) : null;
  const warm = weightKg ? warmupSets(weightKg, barKg) : [];
  return (
    <Sheet open={open} onClose={onClose} title="Plates and warm-up">
      {!load ? (
        <p className="text-ink-2">Enter a working weight first.</p>
      ) : (
        <div className="space-y-4">
          <p className="num">
            <span className="font-display text-3xl font-bold">
              {fmtWeight(load.totalKg, units)}
            </span>{' '}
            {weightUnit(units)} on a {barKg} kg bar
          </p>
          <p className="text-ink-2">Each side:</p>
          <ul className="flex flex-wrap gap-2" aria-label="Plates per side">
            {load.perSide.length ? (
              load.perSide.map((p, i) => (
                <li key={i} className="rounded-lg bg-surface-2 px-3 py-2 font-semibold num">
                  {p} kg
                </li>
              ))
            ) : (
              <li className="text-ink-2">Empty bar</li>
            )}
          </ul>
          {warm.length > 0 && (
            <>
              <p className="text-ink-2">Warm-up ramp</p>
              <ul className="space-y-1 num">
                {warm.map((w, i) => (
                  <li key={i}>
                    {fmtWeight(w.weightKg, units)} {weightUnit(units)} × {w.reps}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

function AddExerciseSheet({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (e: Exercise) => void;
}) {
  const [q, setQ] = useState('');
  const results = useQuery({
    queryKey: ['exercise-search', q],
    queryFn: () =>
      api<Exercise[]>(`/api/exercises?limit=30${q ? `&query=${encodeURIComponent(q)}` : ''}`),
    enabled: open,
  });
  return (
    <Sheet open={open} onClose={onClose} title="Add exercise">
      <input
        className={inputClass}
        placeholder="Search: squat, row, sled…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search exercises"
        autoFocus
      />
      <ul className="mt-3 divide-y divide-line">
        {results.data?.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between py-2 text-left"
              onClick={() => onPick(e)}
            >
              <span className="font-medium">{e.name}</span>
              <span className="text-sm text-ink-3">{e.equipment.join(', ')}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function FinishSheet({
  open,
  onClose,
  onFinish,
}: {
  open: boolean;
  onClose: () => void;
  onFinish: (rpe: number, notes: string) => void;
}) {
  const [rpe, setRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const scale = Array.from({ length: 11 }, (_, i) => ({ value: i, label: String(i) }));
  return (
    <Sheet open={open} onClose={onClose} title="Finish workout">
      <p className="mb-3 text-ink-2">How hard was the whole session? 0 is rest, 10 is maximal.</p>
      <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Session RPE">
        {scale.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={rpe === o.value}
            onClick={() => setRpe(o.value)}
            className={`min-h-12 rounded-cell font-display text-xl font-bold num ${rpe === o.value ? 'bg-yellow text-bg' : 'bg-surface-2'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-ink-3">
        {rpe == null
          ? ''
          : rpe <= 2
            ? 'Easy'
            : rpe <= 4
              ? 'Moderate'
              : rpe <= 6
                ? 'Hard'
                : rpe <= 8
                  ? 'Very hard'
                  : 'Maximal'}
      </p>
      <div className="mt-4">
        <Field label="Notes (optional)">
          <textarea
            className={`${inputClass} min-h-20 py-2`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </div>
      <Button
        className="mt-4 w-full"
        disabled={rpe == null}
        onClick={() => rpe != null && onFinish(rpe, notes)}
      >
        Save workout
      </Button>
    </Sheet>
  );
}

const EFFORT_LABEL = { easy: 'Easy', ideal: 'Ideal', hard: 'Hard' } as const;

/** "Could you do more?": a one-tap alternative to typing RIR for every set. */
function EffortPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: EffortRating | null;
  onChange: (r: EffortRating) => void;
}) {
  return (
    <div className="mt-3">
      <p className="text-sm text-ink-2" aria-hidden>
        Could you do more?
      </p>
      <div role="radiogroup" aria-label={label} className="mt-1 flex gap-1.5">
        {EFFORT_RATINGS.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={value === r}
            onClick={() => onChange(r)}
            className={`min-h-10 flex-1 rounded-full text-sm font-semibold ${value === r ? 'bg-yellow text-bg' : 'bg-surface-3'}`}
          >
            {EFFORT_LABEL[r]}
          </button>
        ))}
      </div>
    </div>
  );
}

function ExerciseGroup({
  doc,
  block,
  exercise,
  units,
  onDoc,
  onRest,
  onPlates,
  onOptions,
  showName,
}: {
  showName: boolean;
  doc: WorkoutDocument;
  block: WorkoutBlock;
  exercise: Exercise | undefined;
  units: Units;
  onDoc: (d: WorkoutDocument) => void;
  onRest: (seconds: number) => void;
  onPlates: (weightKg: number | null) => void;
  onOptions: (setId: string) => void;
}) {
  const exId = exercise?.id;
  const sets = block.sets.filter((s) => s.exerciseId === exId);
  if (!exercise) return null;
  const item = block.prescription?.items.find((i) => i.exerciseId === exercise.id);
  return (
    <div className="mt-3">
      <div className="flex items-baseline justify-between gap-2">
        {showName ? <h3 className="font-semibold">{exercise.name}</h3> : <span />}
        {exercise.equipment.includes('barbell') && (
          <button
            type="button"
            className="min-h-10 text-sm font-semibold text-blue"
            onClick={() => onPlates(sets.find((s) => s.setType !== 'warmup')?.weightKg ?? null)}
          >
            Plates
          </button>
        )}
      </div>
      {item?.note && <p className="text-sm text-ink-3">{item.note}</p>}
      <Previous exerciseId={exercise.id} workoutId={doc.id}>
        {(prev) => (
          <ul className="mt-1 space-y-1">
            {sets.map((s, i) => (
              <SetRow
                key={s.id}
                set={s}
                index={i}
                tracking={exercise.trackingType}
                units={units}
                prev={
                  prev?.sets.filter((p) => p.setType !== 'warmup')[
                    sets.filter((x) => x.setType !== 'warmup').indexOf(s)
                  ] ?? prev?.sets[i]
                }
                onChange={(patch: Partial<SetLog>) =>
                  onDoc(W.updateSet(doc, block.id, s.id, patch))
                }
                onToggle={() => {
                  const next = W.toggleComplete(doc, block.id, s.id);
                  onDoc(next);
                  // Rest after working sets only: not after warm-ups or drop sets, and not inside timed blocks.
                  if (
                    !s.completed &&
                    s.setType !== 'warmup' &&
                    s.setType !== 'drop' &&
                    !TIMED_KINDS.has(block.kind) &&
                    block.kind !== 'steady'
                  ) {
                    const isLastOfSuperset =
                      block.kind !== 'superset' ||
                      block.sets[block.sets.length - 1]?.exerciseId === s.exerciseId;
                    if (isLastOfSuperset) onRest(item?.restS ?? exercise.defaultRestS);
                  }
                }}
                onOptions={() => onOptions(s.id)}
              />
            ))}
          </ul>
        )}
      </Previous>
      {(exercise.trackingType === 'weight_reps' || exercise.trackingType === 'reps') &&
        !TIMED_KINDS.has(block.kind) &&
        sets.some((x) => x.completed && x.setType !== 'warmup') && (
          <EffortPicker
            label={`Could you do more? ${exercise.name}`}
            value={W.currentEffort(block, exercise.id)}
            onChange={(r) => onDoc(W.rateEffort(doc, block.id, exercise.id, r))}
          />
        )}
      <Button
        variant="ghost"
        className="mt-1 w-full"
        onClick={() => onDoc(W.addSet(doc, block.id, exercise.id))}
      >
        + Add set
      </Button>
    </div>
  );
}

export function Logger() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [doc, setDoc] = useState<WorkoutDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [restEnd, setRestEndState] = useState<number | null>(() => readRestEnd());
  const [sheet, setSheet] = useState<
    | null
    | { kind: 'add' }
    | { kind: 'finish' }
    | { kind: 'plates'; weightKg: number | null }
    | { kind: 'set'; blockId: string; setId: string }
  >(null);
  const [undo, setUndo] = useState<{ doc: WorkoutDocument; label: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<UserSettings>('/api/settings'),
  });
  const units = settings.data?.unitSystem ?? 'metric';
  const barKg = settings.data?.training.barKg ?? 20;

  useEffect(() => {
    void (async () => {
      const id = W.getActiveId();
      const rec = id ? await getLocal(id) : undefined;
      if (rec && !rec.doc.endedAt) setDoc(rec.doc);
      else if (params.get('empty')) {
        const fresh = W.emptyWorkout('Workout');
        await saveLocal(fresh);
        W.setActiveId(fresh.id);
        setDoc(fresh);
      }
      setLoading(false);
    })();
  }, [params]);

  const update = useCallback((next: WorkoutDocument) => {
    setDoc(next);
    void saveLocal(next);
  }, []);

  const withUndo = (next: WorkoutDocument, label: string) => {
    if (!doc) return;
    setUndo({ doc, label });
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 5000);
    update(next);
  };

  const setRest = useCallback((at: number | null) => {
    writeRestEnd(at);
    setRestEndState(at);
  }, []);

  const exIds = useMemo(
    () => doc?.blocks.flatMap((b) => b.sets.map((s) => s.exerciseId)) ?? [],
    [doc],
  );
  const exercises = useExercises(exIds);
  const byId = useMemo(
    () => new Map((exercises.data ?? []).map((e) => [e.id, e])),
    [exercises.data],
  );

  if (loading) return <p className="p-4 text-ink-2">Loading…</p>;
  if (!doc) {
    return (
      <div className="space-y-4">
        <PageTitle>Log</PageTitle>
        <WeighInCard />
        <Card className="space-y-2">
          <h2 className="font-semibold">Workout</h2>
          <p className="text-sm text-ink-2">No workout in progress.</p>
          <div className="flex flex-col gap-2 pt-1">
            <Button onClick={() => navigate('/')}>See today's session</Button>
            <Button variant="secondary" onClick={() => navigate('/log?empty=1')}>
              Start an empty workout
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const selectedSet =
    sheet?.kind === 'set'
      ? doc.blocks.find((b) => b.id === sheet.blockId)?.sets.find((s) => s.id === sheet.setId)
      : undefined;

  return (
    <div className={restEnd ? 'pb-24' : ''}>
      <header className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-2 bg-bg/95 px-4 py-2 backdrop-blur">
        <Button variant="ghost" onClick={() => navigate('/')} aria-label="Back to Today">
          ‹ Today
        </Button>
        <p className="num text-sm text-ink-2">
          {W.completedSets(doc)} {W.completedSets(doc) === 1 ? 'set' : 'sets'} done
        </p>
        <Button onClick={() => setSheet({ kind: 'finish' })}>Finish</Button>
      </header>

      <input
        aria-label="Workout title"
        className="mt-2 w-full truncate bg-transparent text-2xl leading-tight font-bold"
        value={doc.title}
        onChange={(e) => update({ ...doc, title: e.target.value || 'Workout' })}
      />

      <ol className="mt-2 space-y-3">
        {doc.blocks.map((b) => {
          const groupIds = [...new Set(b.sets.map((s) => s.exerciseId))];
          return (
            <li key={b.id} className="rounded-card bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-lg font-bold">{b.title ?? byId.get(groupIds[0] ?? '')?.name}</p>
                <button
                  type="button"
                  className="min-h-10 px-2 text-sm text-ink-3"
                  onClick={() => withUndo(W.removeBlock(doc, b.id), 'Block removed')}
                  aria-label={`Remove ${b.title ?? 'block'}`}
                >
                  Remove
                </button>
              </div>
              {(TIMED_KINDS.has(b.kind) || b.kind === 'steady') && (
                <BlockClock block={b} onResult={(r) => update(W.setBlockResult(doc, b.id, r))} />
              )}
              {groupIds.map((id) => (
                <ExerciseGroup
                  key={id}
                  showName={groupIds.length > 1 || (b.title ?? '') !== byId.get(id)?.name}
                  doc={doc}
                  block={b}
                  exercise={byId.get(id)}
                  units={units}
                  onDoc={update}
                  onRest={(s) => s > 0 && setRest(Date.now() + s * 1000)}
                  onPlates={(w) => setSheet({ kind: 'plates', weightKg: w })}
                  onOptions={(setId) => setSheet({ kind: 'set', blockId: b.id, setId })}
                />
              ))}
            </li>
          );
        })}
      </ol>

      <Button variant="secondary" className="mt-3 w-full" onClick={() => setSheet({ kind: 'add' })}>
        + Add exercise
      </Button>

      {/* Weigh-in stays reachable mid-session (docs/product/features/profile-and-body.md). */}
      <div className="mt-6">
        <WeighInCard />
      </div>

      {undo && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-24 z-20 mx-auto flex max-w-md items-center justify-between rounded-cell bg-ink px-4 py-2 text-bg"
        >
          <span>{undo.label}</span>
          <Button
            variant="ghost"
            className="text-bg"
            onClick={() => {
              update(undo.doc);
              setUndo(null);
            }}
          >
            Undo
          </Button>
        </div>
      )}

      <RestTimer endsAt={restEnd} onChange={setRest} />

      <AddExerciseSheet
        open={sheet?.kind === 'add'}
        onClose={() => setSheet(null)}
        onPick={(e) => {
          update(
            W.addExerciseBlock(
              doc,
              e.id,
              e.name,
              e.trackingType === 'distance_time' || e.trackingType === 'calories'
                ? 'steady'
                : 'straight',
            ),
          );
          setSheet(null);
        }}
      />
      <PlateSheet
        open={sheet?.kind === 'plates'}
        onClose={() => setSheet(null)}
        weightKg={sheet?.kind === 'plates' ? sheet.weightKg : null}
        barKg={barKg}
        units={units}
      />
      <Sheet open={sheet?.kind === 'set'} onClose={() => setSheet(null)} title="Set options">
        {selectedSet && sheet?.kind === 'set' && (
          <div className="space-y-4">
            <Segmented
              label="Set type"
              value={selectedSet.setType}
              options={SET_TYPES_UI}
              onChange={(t) => update(W.updateSet(doc, sheet.blockId, sheet.setId, { setType: t }))}
            />
            <Button
              variant="danger"
              className="w-full"
              onClick={() => {
                withUndo(W.removeSet(doc, sheet.blockId, sheet.setId), 'Set deleted');
                setSheet(null);
              }}
            >
              Delete set
            </Button>
          </div>
        )}
      </Sheet>
      <FinishSheet
        open={sheet?.kind === 'finish'}
        onClose={() => setSheet(null)}
        onFinish={(rpe, notes) => {
          const done = W.finishWorkout({ ...doc, notes: notes || null }, rpe);
          void saveLocal(done).then(() => {
            W.setActiveId(null);
            setRest(null);
            navigate(`/history/${done.id}`);
          });
        }}
      />
    </div>
  );
}
