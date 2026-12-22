// docs/architecture/recommender.md#session-types and #exercise-selection
import type {
  Equipment,
  MovementPattern,
  MuscleGroup,
  PrescriptionItem,
  SessionType,
  TrainingSettings,
} from '@hybridx/shared';
import type { LocalDate } from '../dates.ts';
import { primaryGroups } from '../muscles.ts';
import { progressExercise } from '../progression.ts';
import type { ExerciseInfo, Exposure } from '../types.ts';
import { BB_SETS, BB_SLOTS } from './bodybuilding.ts';
import type { BlockRole, FiredRule, PlannedBlock } from './types.ts';

export interface BuildContext {
  settings: TrainingSettings;
  exercises: readonly ExerciseInfo[];
  history: Readonly<Record<string, Exposure[]>>;
  /** Week index within the plan; rotates HYROX stations. */
  weekIndex: number;
  /** Do aerobic work on an erg/bike instead of running. */
  ergOnly: boolean;
  /** Prefer low-impact modalities (bike, row) for everything aerobic. */
  lowImpact: boolean;
  /** The day being planned; enables DETRAIN-EASE. */
  today?: LocalDate;
}

export interface StrengthSlot {
  pattern: MovementPattern;
  prefs: string[];
  /** Fallback when no preferred exercise fits: any matching exercise for this muscle group. */
  muscle?: MuscleGroup;
  /** Accessory slots may rotate with the variety setting; main lifts never do. */
  rotate?: boolean;
  sets: number;
  repsMin: number;
  repsMax: number;
  rir: number;
  restS: number;
  role: BlockRole;
}

const SQUAT = [
  'barbell-squat',
  'front-barbell-squat',
  'goblet-squat',
  'dumbbell-squat',
  'bodyweight-squat',
];
const HINGE_HEAVY = [
  'trap-bar-deadlift',
  'barbell-deadlift',
  'romanian-deadlift',
  'stiff-legged-dumbbell-deadlift',
  'one-arm-kettlebell-swings',
];
const HINGE = [
  'romanian-deadlift',
  'stiff-legged-dumbbell-deadlift',
  'trap-bar-deadlift',
  'one-arm-kettlebell-swings',
];
const LUNGE = [
  'barbell-walking-lunge',
  'dumbbell-lunges',
  'split-squat-with-dumbbells',
  'bodyweight-walking-lunge',
];
const CORE = ['hanging-leg-raise', 'pallof-press', 'plank'];
const PUSH_H = ['barbell-bench-press-medium-grip', 'dumbbell-bench-press', 'pushups'];
const PULL_H = [
  'bent-over-barbell-row',
  'seated-cable-rows',
  'bent-over-two-dumbbell-row',
  'inverted-row',
];
const PUSH_V = [
  'standing-military-press',
  'dumbbell-shoulder-press',
  'two-arm-kettlebell-military-press',
];
const PULL_V = ['pullups', 'chin-up', 'wide-grip-lat-pulldown', 'band-assisted-pull-up'];

const STRENGTH: Partial<Record<SessionType, StrengthSlot[][]>> = {
  // Each inner array is one block; two slots make a superset.
  lower_heavy: [
    [
      {
        pattern: 'squat',
        prefs: SQUAT,
        sets: 3,
        repsMin: 5,
        repsMax: 8,
        rir: 2,
        restS: 180,
        role: 'main',
      },
    ],
    [
      {
        pattern: 'hinge',
        prefs: HINGE,
        sets: 3,
        repsMin: 6,
        repsMax: 10,
        rir: 2,
        restS: 150,
        role: 'secondary',
      },
    ],
    [
      {
        pattern: 'lunge',
        prefs: LUNGE,
        sets: 2,
        repsMin: 8,
        repsMax: 12,
        rir: 2,
        restS: 90,
        role: 'accessory',
      },
    ],
    [
      {
        pattern: 'core',
        prefs: CORE,
        sets: 2,
        repsMin: 8,
        repsMax: 12,
        rir: 2,
        restS: 60,
        role: 'accessory',
      },
    ],
  ],
  upper_strength: [
    [
      {
        pattern: 'push_horizontal',
        prefs: PUSH_H,
        sets: 3,
        repsMin: 6,
        repsMax: 10,
        rir: 2,
        restS: 150,
        role: 'main',
      },
    ],
    [
      {
        pattern: 'pull_horizontal',
        prefs: PULL_H,
        sets: 3,
        repsMin: 8,
        repsMax: 12,
        rir: 2,
        restS: 120,
        role: 'secondary',
      },
    ],
    [
      {
        pattern: 'push_vertical',
        prefs: PUSH_V,
        sets: 3,
        repsMin: 8,
        repsMax: 12,
        rir: 2,
        restS: 90,
        role: 'accessory',
      },
      {
        pattern: 'pull_vertical',
        prefs: PULL_V,
        sets: 3,
        repsMin: 6,
        repsMax: 10,
        rir: 2,
        restS: 90,
        role: 'accessory',
      },
    ],
  ],
  full_body: [
    [
      {
        pattern: 'hinge',
        prefs: HINGE_HEAVY,
        sets: 3,
        repsMin: 5,
        repsMax: 8,
        rir: 2,
        restS: 180,
        role: 'main',
      },
    ],
    [
      {
        pattern: 'push_horizontal',
        prefs: PUSH_H,
        sets: 3,
        repsMin: 8,
        repsMax: 12,
        rir: 2,
        restS: 120,
        role: 'secondary',
      },
    ],
    [
      {
        pattern: 'pull_horizontal',
        prefs: PULL_H,
        sets: 3,
        repsMin: 8,
        repsMax: 12,
        rir: 2,
        restS: 120,
        role: 'secondary',
      },
    ],
  ],
};

const RUN = 'run';
const ERGS = [
  'row-erg',
  'skierg',
  'bike-erg',
  'assault-bike',
  'rowing-stationary',
  'bicycling-stationary',
];
const LOW_IMPACT = [
  'bike-erg',
  'assault-bike',
  'row-erg',
  'bicycling-stationary',
  'rowing-stationary',
];

/** Half-distance HYROX stations, rotated in two groups of four. */
const STATIONS: Array<{ slug: string; item: Partial<PrescriptionItem> }> = [
  { slug: 'skierg', item: { distanceM: 500 } },
  { slug: 'sled-push', item: { distanceM: 25, weightKg: 152 } },
  { slug: 'sled-pull', item: { distanceM: 25, weightKg: 103 } },
  { slug: 'burpee-broad-jump', item: { distanceM: 40 } },
  { slug: 'row-erg', item: { distanceM: 500 } },
  { slug: 'farmers-walk', item: { distanceM: 100, weightKg: 24, note: '2 × 24 kg' } },
  { slug: 'sandbag-lunges', item: { distanceM: 50, weightKg: 20 } },
  { slug: 'wall-balls', item: { repsMin: 50, repsMax: 50, weightKg: 6 } },
];

function available(ex: ExerciseInfo, equipment: readonly Equipment[]): boolean {
  return (
    ex.status === 'active' && ex.equipment.every((e) => e === 'bodyweight' || equipment.includes(e))
  );
}

/** First preferred exercise that exists and fits the equipment; then any matching compound lift. */
export function pickExercise(
  exercises: readonly ExerciseInfo[],
  prefs: readonly string[],
  equipment: readonly Equipment[],
  pattern?: MovementPattern,
): ExerciseInfo | null {
  const bySlug = new Map(exercises.map((e) => [e.slug, e]));
  for (const slug of prefs) {
    const ex = bySlug.get(slug);
    if (ex && available(ex, equipment)) return ex;
  }
  if (!pattern) return null;
  return (
    exercises
      .filter(
        (e) =>
          e.movementPattern === pattern &&
          e.modality === 'strength' &&
          e.mechanic === 'compound' &&
          available(e, equipment),
      )
      .sort((a, b) => a.name.localeCompare(b.name))[0] ?? null
  );
}

function aerobicExercise(ctx: BuildContext): ExerciseInfo | null {
  const prefs = ctx.lowImpact ? LOW_IMPACT : ctx.ergOnly ? ERGS : [RUN, ...ERGS];
  return pickExercise(ctx.exercises, prefs, ctx.settings.equipment);
}

function item(ex: ExerciseInfo, extra: Partial<PrescriptionItem>): PrescriptionItem {
  return { exerciseId: ex.id, exerciseSlug: ex.slug, exerciseName: ex.name, ...extra };
}

function steady(
  ctx: BuildContext,
  minutes: number,
  zone: number,
  title: string,
  role: BlockRole,
): PlannedBlock | null {
  const ex = aerobicExercise(ctx);
  if (!ex) return null;
  return {
    kind: 'steady',
    title,
    role,
    prescription: { minutes, items: [item(ex, { durationS: minutes * 60, zone })] },
  };
}

/** Every exercise that can fill a slot, best first: preferred slugs, then pattern/muscle matches. */
function candidates(slot: StrengthSlot, ctx: BuildContext): ExerciseInfo[] {
  const eq = ctx.settings.equipment;
  const bySlug = new Map(ctx.exercises.map((e) => [e.slug, e]));
  const out: ExerciseInfo[] = [];
  for (const slug of slot.prefs) {
    const ex = bySlug.get(slug);
    if (ex && available(ex, eq)) out.push(ex);
  }
  if (out.length) return out;
  const fallback = slot.muscle
    ? ctx.exercises
        .filter(
          (e) =>
            e.modality === 'strength' &&
            primaryGroups(e).includes(slot.muscle!) &&
            (slot.pattern === 'isolation'
              ? e.mechanic === 'isolation'
              : e.mechanic === 'compound') &&
            available(e, eq),
        )
        .sort((a, b) => a.name.localeCompare(b.name))
    : [];
  if (fallback.length) return fallback;
  const byPattern = pickExercise(ctx.exercises, [], eq, slot.pattern);
  return byPattern ? [byPattern] : [];
}

/**
 * VARIETY: which candidate a rotating slot uses this week. Consistent never rotates; balanced
 * alternates between the first two every two weeks; varied cycles through the first three weekly.
 */
export function varietyIndex(
  variety: TrainingSettings['variety'],
  weekIndex: number,
  n: number,
): number {
  if (n <= 1 || variety === 'consistent') return 0;
  if (variety === 'balanced') return Math.floor(weekIndex / 2) % Math.min(2, n);
  return weekIndex % Math.min(3, n);
}

function strengthBlocks(
  type: SessionType,
  ctx: BuildContext,
  progression: FiredRule[],
): PlannedBlock[] {
  const out: PlannedBlock[] = [];
  const bb = type in BB_SLOTS;
  const groups = STRENGTH[type] ?? BB_SLOTS[type] ?? [];
  const used = new Set<string>();
  const worked = new Map<MuscleGroup, number>();
  for (const group of groups) {
    const items: PrescriptionItem[] = [];
    for (const slot of group) {
      const options = candidates(slot, ctx).filter((e) => !used.has(e.id));
      if (!options.length) continue;
      const idx =
        bb && slot.rotate ? varietyIndex(ctx.settings.variety, ctx.weekIndex, options.length) : 0;
      const ex = options[idx]!;
      used.add(ex.id);
      const sets = slot.sets === BB_SETS ? ctx.settings.bbSets : slot.sets;
      const base: Partial<PrescriptionItem> = {
        sets,
        repsMin: slot.repsMin,
        repsMax: slot.repsMax,
        rir: slot.rir,
        restS: slot.restS,
      };
      const prim = primaryGroups(ex);
      const position = Math.max(0, ...prim.map((g) => worked.get(g) ?? 0));
      if (ex.trackingType === 'weight_reps') {
        const hint = progressExercise(
          ex,
          ctx.history[ex.id] ?? [],
          { sets, repsMin: slot.repsMin, repsMax: slot.repsMax, rir: slot.rir },
          {
            today: ctx.today,
            position,
            dumbbellMaxKg: ctx.settings.dumbbellMaxKg,
            kettlebellMaxKg: ctx.settings.kettlebellMaxKg,
          },
        );
        if (hint.weightKg != null) base.weightKg = hint.weightKg;
        if (hint.reps > slot.repsMax) base.repsMax = hint.reps;
        base.note = hint.message.slice(0, 300);
        base.rule = hint.rule;
        base.why = hint.why.map((w) => w.slice(0, 200)).slice(0, 8);
        if (slot.role === 'main') progression.push({ id: hint.rule, message: hint.message });
        for (const a of hint.adjustments)
          progression.push({ id: a.id, message: `${ex.name}: ${a.message}` });
      }
      if (ex.trackingType === 'time') {
        delete base.repsMin;
        delete base.repsMax;
        base.durationS = 45;
      }
      for (const g of prim) worked.set(g, (worked.get(g) ?? 0) + 1);
      items.push(item(ex, base));
    }
    if (!items.length) continue;
    const role = group[0]!.role;
    out.push({
      kind: items.length > 1 ? 'superset' : 'straight',
      title: items.map((i) => i.exerciseName).join(' + '),
      role,
      prescription: { items },
    });
  }
  return out;
}

function hyroxBlock(ctx: BuildContext): PlannedBlock | null {
  const run = pickExercise(
    ctx.exercises,
    ctx.lowImpact || ctx.ergOnly ? ERGS : [RUN, ...ERGS],
    ctx.settings.equipment,
  );
  const group = ctx.weekIndex % 2 === 0 ? STATIONS.slice(0, 4) : STATIONS.slice(4);
  const items: PrescriptionItem[] = [];
  for (const st of group) {
    if (run) items.push(item(run, { distanceM: 1000, note: 'Race pace' }));
    const ex = pickExercise(ctx.exercises, [st.slug], ctx.settings.equipment);
    if (ex) items.push(item(ex, st.item));
  }
  if (!items.length) return null;
  return {
    kind: 'for_time',
    title: 'HYROX half-simulation: 4 × (1 km run + station)',
    role: 'conditioning',
    prescription: { rounds: 1, timeCapS: 60 * 60, items },
  };
}

/** Blocks for a session type, before readiness/deload adjustments. */
export function buildBlocks(
  type: SessionType,
  ctx: BuildContext,
  progression: FiredRule[],
): PlannedBlock[] {
  const blocks: PlannedBlock[] = [];
  const push = (b: PlannedBlock | null) => b && blocks.push(b);
  switch (type) {
    case 'lower_heavy':
    case 'full_body':
    case 'bb_push':
    case 'bb_pull':
    case 'bb_legs':
    case 'bb_upper':
    case 'bb_lower':
    case 'bb_full':
      blocks.push(...strengthBlocks(type, ctx, progression));
      break;
    case 'upper_strength': {
      blocks.push(...strengthBlocks(type, ctx, progression));
      const sled = pickExercise(
        ctx.exercises,
        ['sled-push', 'farmers-walk'],
        ctx.settings.equipment,
      );
      if (sled) {
        blocks.push({
          kind: 'straight',
          title: `Finisher: ${sled.name}`,
          role: 'finisher',
          prescription: {
            items: [
              item(
                sled,
                sled.slug === 'sled-push'
                  ? { sets: 4, distanceM: 20, restS: 90 }
                  : { sets: 3, distanceM: 40, restS: 90 },
              ),
            ],
          },
        });
      }
      if (ctx.settings.emphasis === 'endurance')
        push(steady(ctx, 20, 2, 'Zone 2 finisher', 'finisher'));
      break;
    }
    case 'intervals': {
      const ex = aerobicExercise(ctx);
      push(steady(ctx, 10, 2, 'Warm-up', 'warmup'));
      if (ex) {
        blocks.push({
          kind: 'intervals',
          title: '4 × 4 min at zone 4, 3 min easy',
          role: 'conditioning',
          prescription: {
            rounds: 4,
            workS: 240,
            restS: 180,
            items: [item(ex, { durationS: 240, zone: 4 })],
          },
        });
      }
      push(steady(ctx, 5, 1, 'Cool-down', 'cooldown'));
      break;
    }
    case 'hyrox':
      push(steady(ctx, 10, 2, 'Warm-up', 'warmup'));
      push(hyroxBlock(ctx));
      push(steady(ctx, 5, 1, 'Cool-down', 'cooldown'));
      break;
    case 'zone2':
      push(steady(ctx, 45, 2, 'Zone 2: conversational pace', 'conditioning'));
      break;
    case 'long_zone2':
      push(steady(ctx, 75, 2, 'Long Zone 2', 'conditioning'));
      break;
    case 'easy':
      push(steady(ctx, 30, 2, 'Easy aerobic', 'conditioning'));
      break;
    case 'rest':
      break;
  }
  return blocks;
}

/** Rough duration in minutes: strength sets (reps × 4 s + rest) + 2 min per exercise; timed blocks as prescribed. */
export function estimateMinutes(blocks: readonly PlannedBlock[]): number {
  let s = 0;
  let heavyCompound = false;
  for (const b of blocks) {
    const p = b.prescription;
    if (b.kind === 'steady') s += (p.minutes ?? 0) * 60;
    else if (b.kind === 'intervals') s += (p.rounds ?? 1) * ((p.workS ?? 0) + (p.restS ?? 0));
    else if (b.kind === 'for_time' || b.kind === 'amrap')
      s += p.timeCapS ? Math.min(p.timeCapS, 45 * 60) : 20 * 60;
    else if (b.kind === 'emom') s += (p.minutes ?? 10) * 60;
    else {
      for (const it of p.items) {
        const sets = it.sets ?? 1;
        const work = it.durationS ?? (it.repsMax ?? 8) * 4;
        s += sets * (work + (it.restS ?? 90)) + 120;
      }
      if (b.role === 'main') heavyCompound = true;
    }
  }
  if (heavyCompound) s += 8 * 60;
  return Math.round(s / 60);
}
