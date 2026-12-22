// Pure helpers for the workout document being logged (docs/product/features/logging.md).
import type { Suggestion } from '@hybridx/domain';
import { EFFORT_RIR } from '@hybridx/shared';
import type {
  BlockKind,
  EffortRating,
  SetLog,
  WorkoutBlock,
  WorkoutDocument,
} from '@hybridx/shared';
import { uuidv7 } from 'uuidv7';

function blankSet(exerciseId: string, position: number, extra: Partial<SetLog> = {}): SetLog {
  return {
    id: uuidv7(),
    exerciseId,
    position,
    round: null,
    setType: 'working',
    weightKg: null,
    reps: null,
    distanceM: null,
    durationS: null,
    calories: null,
    rpe: null,
    rir: null,
    avgHr: null,
    completed: false,
    completedAt: null,
    ...extra,
  };
}

export function emptyWorkout(title = 'Workout', now = new Date()): WorkoutDocument {
  return {
    id: uuidv7(),
    title,
    startedAt: now.toISOString(),
    endedAt: null,
    sessionRpe: null,
    durationS: null,
    notes: null,
    sessionType: null,
    plannedSessionId: null,
    version: 0,
    blocks: [],
  };
}

/** A workout pre-filled from a suggestion: one row per prescribed set, targets filled in, nothing ticked. */
export function workoutFromSuggestion(s: Suggestion, now = new Date()): WorkoutDocument {
  const doc = emptyWorkout(s.title, now);
  doc.sessionType = s.sessionType;
  doc.blocks = s.blocks.map((b, bi) => {
    const p = b.prescription;
    const sets: SetLog[] = [];
    for (const it of p.items) {
      if (!it.exerciseId) continue;
      const base: Partial<SetLog> = {
        weightKg: it.weightKg ?? null,
        reps: it.repsMin ?? null,
        distanceM: it.distanceM ?? null,
        durationS: it.durationS ?? null,
        calories: it.calories ?? null,
      };
      const count = b.kind === 'intervals' ? (p.rounds ?? 1) : (it.sets ?? 1);
      for (let i = 0; i < count; i++) {
        sets.push(
          blankSet(it.exerciseId, sets.length, {
            ...base,
            round: b.kind === 'intervals' ? i + 1 : null,
          }),
        );
      }
    }
    return {
      id: uuidv7(),
      position: bi,
      kind: b.kind,
      title: b.title,
      prescription: p,
      result: null,
      notes: null,
      sets,
    };
  });
  return doc;
}

export function addExerciseBlock(
  doc: WorkoutDocument,
  exerciseId: string,
  title: string,
  kind: BlockKind = 'straight',
): WorkoutDocument {
  const block: WorkoutBlock = {
    id: uuidv7(),
    position: doc.blocks.length,
    kind,
    title,
    prescription: null,
    result: null,
    notes: null,
    sets: [blankSet(exerciseId, 0)],
  };
  return { ...doc, blocks: [...doc.blocks, block] };
}

function mapBlock(
  doc: WorkoutDocument,
  blockId: string,
  fn: (b: WorkoutBlock) => WorkoutBlock,
): WorkoutDocument {
  return { ...doc, blocks: doc.blocks.map((b) => (b.id === blockId ? fn(b) : b)) };
}

/** Another set of the same exercise, copying the last set's numbers. */
export function addSet(doc: WorkoutDocument, blockId: string, exerciseId: string): WorkoutDocument {
  return mapBlock(doc, blockId, (b) => {
    const last = [...b.sets].reverse().find((s) => s.exerciseId === exerciseId);
    const next = blankSet(
      exerciseId,
      b.sets.length,
      last
        ? {
            weightKg: last.weightKg,
            reps: last.reps,
            distanceM: last.distanceM,
            durationS: last.durationS,
            setType: last.setType === 'warmup' ? 'working' : last.setType,
          }
        : {},
    );
    return { ...b, sets: [...b.sets, next] };
  });
}

export function updateSet(
  doc: WorkoutDocument,
  blockId: string,
  setId: string,
  patch: Partial<SetLog>,
): WorkoutDocument {
  return mapBlock(doc, blockId, (b) => ({
    ...b,
    sets: b.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
  }));
}

export function removeSet(doc: WorkoutDocument, blockId: string, setId: string): WorkoutDocument {
  return mapBlock(doc, blockId, (b) => ({
    ...b,
    sets: b.sets.filter((s) => s.id !== setId).map((s, i) => ({ ...s, position: i })),
  }));
}

export function removeBlock(doc: WorkoutDocument, blockId: string): WorkoutDocument {
  return {
    ...doc,
    blocks: doc.blocks.filter((b) => b.id !== blockId).map((b, i) => ({ ...b, position: i })),
  };
}

export function setBlockResult(
  doc: WorkoutDocument,
  blockId: string,
  result: WorkoutBlock['result'],
): WorkoutDocument {
  return mapBlock(doc, blockId, (b) => ({ ...b, result }));
}

export function toggleComplete(
  doc: WorkoutDocument,
  blockId: string,
  setId: string,
  now = new Date(),
): WorkoutDocument {
  return mapBlock(doc, blockId, (b) => ({
    ...b,
    sets: b.sets.map((s) =>
      s.id === setId
        ? { ...s, completed: !s.completed, completedAt: s.completed ? null : now.toISOString() }
        : s,
    ),
  }));
}

/** Close the workout: drop untouched sets and empty blocks, stamp the end, store session RPE. */
export function finishWorkout(
  doc: WorkoutDocument,
  sessionRpe: number,
  now = new Date(),
): WorkoutDocument {
  const blocks = doc.blocks
    .map((b) => ({
      ...b,
      sets: b.sets.filter((s) => s.completed).map((s, i) => ({ ...s, position: i })),
    }))
    .filter((b) => b.sets.length > 0 || b.result)
    .map((b, i) => ({ ...b, position: i }));
  const durationS = Math.max(60, Math.round((now.getTime() - Date.parse(doc.startedAt)) / 1000));
  return { ...doc, blocks, endedAt: now.toISOString(), durationS, sessionRpe };
}

export function completedSets(doc: WorkoutDocument): number {
  return doc.blocks.reduce((n, b) => n + b.sets.filter((s) => s.completed).length, 0);
}

const ACTIVE_KEY = 'hx.activeWorkout';

export function getActiveId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // private mode: the workout still lives in IndexedDB
  }
}

/**
 * One-tap effort ("Could you do more?") for an exercise, instead of typing RIR per set.
 * Easy = RIR 3, Ideal = RIR 2 on every completed working set; Hard = RIR 0 on the last
 * completed working set (it went to failure) and RIR 1 on the rest. Tapping again replaces the
 * rating; sets with an RPE keep it. See docs/product/features/logging.md.
 */
export function rateEffort(
  doc: WorkoutDocument,
  blockId: string,
  exerciseId: string,
  rating: EffortRating,
): WorkoutDocument {
  return mapBlock(doc, blockId, (b) => {
    const working = b.sets.filter(
      (s) => s.exerciseId === exerciseId && s.completed && s.setType !== 'warmup',
    );
    const last = working.at(-1)?.id;
    const rated = new Set(working.filter((s) => s.rpe == null).map((s) => s.id));
    return {
      ...b,
      sets: b.sets.map((s) => {
        if (!rated.has(s.id)) return s;
        const rir = rating === 'hard' ? (s.id === last ? 0 : 1) : EFFORT_RIR[rating];
        return { ...s, rir };
      }),
    };
  });
}

/** The effort rating that matches the last completed working set, if any. */
export function currentEffort(block: WorkoutBlock, exerciseId: string): EffortRating | null {
  const last = block.sets
    .filter((s) => s.exerciseId === exerciseId && s.completed && s.setType !== 'warmup')
    .at(-1);
  if (last?.rir == null) return null;
  if (last.rir === 0) return 'hard';
  if (last.rir === 2) return 'ideal';
  if (last.rir >= 3) return 'easy';
  return null;
}
