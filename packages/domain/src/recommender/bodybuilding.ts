// docs/architecture/recommender.md#bodybuilding-path (ADR-0013)
import type { MuscleGroup, SessionType, TrainingSettings, Weekday } from '@hybridx/shared';
import { WEEKDAYS } from '@hybridx/shared';
import { RECOVERED_THRESHOLD } from '../muscles.ts';
import type { Recovery } from '../muscles.ts';
import type { StrengthSlot } from './sessions.ts';

/** Sentinel: use the athlete's `bbSets` setting. */
export const BB_SETS = 0;

const CHEST_PRESS = [
  'barbell-bench-press-medium-grip',
  'dumbbell-bench-press',
  'machine-bench-press',
  'pushups',
];
const INCLINE_PRESS = [
  'incline-dumbbell-press',
  'barbell-incline-bench-press-medium-grip',
  'dumbbell-bench-press',
];
const SHOULDER_PRESS = [
  'seated-dumbbell-press',
  'standing-military-press',
  'arnold-dumbbell-press',
  'dumbbell-shoulder-press',
];
const LATERAL = ['side-lateral-raise', 'cable-seated-lateral-raise'];
const REAR_DELT = ['reverse-flyes', 'reverse-machine-flyes', 'face-pull'];
const TRICEPS = [
  'triceps-pushdown',
  'cable-rope-overhead-triceps-extension',
  'lying-triceps-press',
  'tricep-dumbbell-kickback',
];
const LAT = ['wide-grip-lat-pulldown', 'pullups', 'close-grip-front-lat-pulldown', 'chin-up'];
const ROW = [
  'seated-cable-rows',
  'one-arm-dumbbell-row',
  'bent-over-barbell-row',
  't-bar-row-with-handle',
];
const BICEPS = ['dumbbell-bicep-curl', 'barbell-curl', 'ez-bar-curl', 'preacher-curl'];
const HAMMER = ['hammer-curls', 'incline-hammer-curls'];
const SQUAT = ['barbell-squat', 'hack-squat', 'leg-press', 'smith-machine-squat', 'goblet-squat'];
const LEG_PRESS = ['leg-press', 'hack-squat', 'dumbbell-lunges', 'goblet-squat'];
const RDL = ['romanian-deadlift', 'stiff-legged-dumbbell-deadlift', 'glute-ham-raise'];
const LEG_EXT = ['leg-extensions'];
const LEG_CURL = ['lying-leg-curls', 'seated-leg-curl'];
const CALVES = ['standing-calf-raises', 'seated-calf-raise', 'smith-machine-calf-raise'];
const ABS = ['cable-crunch', 'hanging-leg-raise', 'crunches', 'plank'];

const main = (
  pattern: StrengthSlot['pattern'],
  prefs: string[],
  muscle: MuscleGroup,
): StrengthSlot => ({
  pattern,
  prefs,
  muscle,
  sets: BB_SETS,
  repsMin: 6,
  repsMax: 10,
  rir: 2,
  restS: 150,
  role: 'main',
});
const secondary = (
  pattern: StrengthSlot['pattern'],
  prefs: string[],
  muscle: MuscleGroup,
): StrengthSlot => ({
  pattern,
  prefs,
  muscle,
  sets: BB_SETS,
  repsMin: 8,
  repsMax: 12,
  rir: 2,
  restS: 120,
  role: 'secondary',
  rotate: true,
});
const iso = (prefs: string[], muscle: MuscleGroup, repsMin = 10, repsMax = 15): StrengthSlot => ({
  pattern: 'isolation',
  prefs,
  muscle,
  sets: BB_SETS,
  repsMin,
  repsMax,
  rir: 1,
  restS: 75,
  role: 'accessory',
  rotate: true,
});

/** Session layouts. Each inner array is one block; two slots make a superset. */
export const BB_SLOTS: Record<string, StrengthSlot[][]> = {
  bb_push: [
    [main('push_horizontal', CHEST_PRESS, 'chest')],
    [secondary('push_vertical', SHOULDER_PRESS, 'shoulders')],
    [secondary('push_horizontal', INCLINE_PRESS, 'chest')],
    [iso(LATERAL, 'shoulders', 12, 15)],
    [iso(TRICEPS, 'triceps')],
  ],
  bb_pull: [
    [main('pull_vertical', LAT, 'back')],
    [secondary('pull_horizontal', ROW, 'back')],
    [iso(REAR_DELT, 'shoulders', 12, 15)],
    [iso(BICEPS, 'biceps')],
    [iso(HAMMER, 'biceps')],
  ],
  bb_legs: [
    [main('squat', SQUAT, 'quads')],
    [secondary('hinge', RDL, 'hamstrings')],
    [iso(LEG_EXT, 'quads')],
    [iso(LEG_CURL, 'hamstrings')],
    [iso(CALVES, 'calves', 10, 15)],
  ],
  bb_upper: [
    [main('push_horizontal', CHEST_PRESS, 'chest')],
    [secondary('pull_horizontal', ROW, 'back')],
    [secondary('push_vertical', SHOULDER_PRESS, 'shoulders')],
    [secondary('pull_vertical', LAT, 'back')],
    [iso(BICEPS, 'biceps'), iso(TRICEPS, 'triceps')],
  ],
  bb_lower: [
    [main('squat', SQUAT, 'quads')],
    [secondary('hinge', RDL, 'hamstrings')],
    [secondary('squat', LEG_PRESS, 'quads')],
    [iso(LEG_CURL, 'hamstrings')],
    [iso(CALVES, 'calves')],
    [iso(ABS, 'core')],
  ],
  bb_full: [
    [main('squat', SQUAT, 'quads')],
    [secondary('push_horizontal', CHEST_PRESS, 'chest')],
    [secondary('pull_horizontal', ROW, 'back')],
    [secondary('hinge', RDL, 'hamstrings')],
    [iso(LATERAL, 'shoulders', 12, 15), iso(BICEPS, 'biceps')],
    [iso(ABS, 'core')],
  ],
};

/** The muscles a session type is built around; used by BB-RECOVERY-SPLIT. */
export const BB_TARGETS: Record<string, MuscleGroup[]> = {
  bb_push: ['chest', 'shoulders', 'triceps'],
  bb_pull: ['back', 'biceps'],
  bb_legs: ['quads', 'hamstrings', 'glutes', 'calves'],
  bb_upper: ['chest', 'back', 'shoulders'],
  bb_lower: ['quads', 'hamstrings', 'glutes'],
  bb_full: ['chest', 'back', 'quads', 'hamstrings'],
};

/** Split rotation by training days per week. */
export function bbSplit(daysPerWeek: number): SessionType[] {
  if (daysPerWeek <= 3) return ['bb_full'];
  if (daysPerWeek === 4) return ['bb_upper', 'bb_lower'];
  return ['bb_push', 'bb_pull', 'bb_legs'];
}

type DayKind = 'lift' | 'off' | 'rest';

/** Index 0 is the day after the rest day; index 6 is the rest day. */
const LIFT_DAYS: Record<number, DayKind[]> = {
  3: ['lift', 'off', 'lift', 'off', 'lift', 'off', 'rest'],
  4: ['lift', 'lift', 'off', 'lift', 'lift', 'off', 'rest'],
  5: ['lift', 'lift', 'lift', 'off', 'lift', 'lift', 'rest'],
  6: ['lift', 'lift', 'lift', 'lift', 'lift', 'lift', 'rest'],
};

export interface BbDay {
  kind: DayKind;
  /** An easy cardio session (off day) or a Zone 2 finisher (lifting day). */
  cardio: boolean;
}

/**
 * BB-TEMPLATE: which weekdays lift, which are off, where the `bbCardio` easy sessions go.
 * Cardio goes on off days first; with no off days left, as a finisher on a non-leg lifting day.
 */
export function bbWeek(s: TrainingSettings): Record<Weekday, BbDay> {
  const kinds = LIFT_DAYS[s.daysPerWeek] ?? LIFT_DAYS[5]!;
  const restIdx = WEEKDAYS.indexOf(s.restDay);
  const order: Weekday[] = [];
  for (let i = 0; i < 7; i++) order.push(WEEKDAYS[(restIdx + 1 + i) % 7]!);
  const days = kinds.map((kind) => ({ kind, cardio: false }));
  let left = s.bbCardio;
  for (const d of days) {
    if (left > 0 && d.kind === 'off') {
      d.cardio = true;
      left--;
    }
  }
  // Finishers: spread from the end of the week backwards so they don't cluster.
  for (let i = days.length - 2; i >= 0 && left > 0; i -= 2) {
    if (days[i]!.kind === 'lift' && !days[i]!.cardio) {
      days[i]!.cardio = true;
      left--;
    }
  }
  const out = {} as Record<Weekday, BbDay>;
  order.forEach((d, i) => (out[d] = days[i]!));
  return out;
}

export interface SplitPick {
  type: SessionType | null;
  /** Lowest recovery among the picked type's target muscles. */
  recovery: number;
  reason: string;
}

/**
 * BB-RECOVERY-SPLIT: of the split's session types, pick the one whose target muscles are all
 * recovered (≥ 60%) and were trained longest ago. If none is recovered, return null with the
 * most-recovered option for the message (BB-REST-RECOMMENDED).
 */
export function pickRecoverySplit(
  split: readonly SessionType[],
  recovery: Recovery,
  hoursSince: Record<MuscleGroup, number>,
): SplitPick {
  const scored = split.map((type, i) => {
    const targets = BB_TARGETS[type] ?? [];
    const minRec = Math.min(...targets.map((g) => recovery[g]));
    const since = Math.min(...targets.map((g) => hoursSince[g]));
    return { type, i, minRec, since };
  });
  const ready = scored.filter((s) => s.minRec >= RECOVERED_THRESHOLD);
  if (!ready.length) {
    const best = [...scored].sort((a, b) => b.minRec - a.minRec || a.i - b.i)[0]!;
    return {
      type: null,
      recovery: best.minRec,
      reason: `${best.type} muscles are only ${best.minRec}% recovered (< ${RECOVERED_THRESHOLD}%)`,
    };
  }
  const pick = [...ready].sort((a, b) => b.since - a.since || a.i - b.i)[0]!;
  const targets = BB_TARGETS[pick.type]!;
  const sinceText = Number.isFinite(pick.since)
    ? `trained ${Math.round(pick.since)} h ago`
    : 'not trained recently';
  return {
    type: pick.type,
    recovery: pick.minRec,
    reason: `${targets.join(', ')}: ≥ ${pick.minRec}% recovered, ${sinceText}`,
  };
}
