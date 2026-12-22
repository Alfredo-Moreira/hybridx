import type { Fatigue, SessionType } from '@hybridx/shared';
import { trainingSettingsSchema } from '@hybridx/shared';
import type { ExerciseInfo, TrainingSnapshot, WorkoutSummary } from '../src/index.ts';

let n = 0;
const id = () => `00000000-0000-7000-8000-${String(++n).padStart(12, '0')}`;

const F = (legs: number, push: number, pull: number, aerobic: number): Fatigue => ({
  legs,
  upper_push: push,
  upper_pull: pull,
  aerobic,
});

function ex(slug: string, partial: Partial<ExerciseInfo>): ExerciseInfo {
  return {
    id: id(),
    slug,
    name: slug.replace(/-/g, ' '),
    modality: 'strength',
    movementPattern: 'other',
    trackingType: 'weight_reps',
    equipment: ['barbell'],
    primaryMuscles: [],
    secondaryMuscles: [],
    mechanic: 'compound',
    fatigue: F(0, 0, 0, 0),
    defaultRestS: 120,
    status: 'active',
    ...partial,
  };
}

/** A small invented catalogue covering every slot the builder asks for. */
export const CATALOG: ExerciseInfo[] = [
  ex('barbell-squat', {
    movementPattern: 'squat',
    primaryMuscles: ['quadriceps'],
    fatigue: F(1, 0, 0, 0.2),
  }),
  ex('goblet-squat', {
    movementPattern: 'squat',
    equipment: ['kettlebell'],
    fatigue: F(0.7, 0, 0, 0.1),
  }),
  ex('romanian-deadlift', {
    movementPattern: 'hinge',
    primaryMuscles: ['hamstrings'],
    fatigue: F(0.9, 0, 0.3, 0.1),
  }),
  ex('trap-bar-deadlift', {
    movementPattern: 'hinge',
    equipment: ['other'],
    fatigue: F(1, 0, 0.3, 0.2),
  }),
  ex('dumbbell-lunges', {
    movementPattern: 'lunge',
    equipment: ['dumbbell'],
    fatigue: F(0.8, 0, 0, 0.2),
  }),
  ex('hanging-leg-raise', {
    movementPattern: 'core',
    trackingType: 'reps',
    equipment: ['bodyweight'],
    mechanic: 'isolation',
  }),
  ex('barbell-bench-press-medium-grip', {
    movementPattern: 'push_horizontal',
    primaryMuscles: ['chest'],
    fatigue: F(0, 1, 0, 0),
  }),
  ex('pushups', {
    movementPattern: 'push_horizontal',
    trackingType: 'reps',
    equipment: ['bodyweight'],
    fatigue: F(0, 0.5, 0, 0),
  }),
  ex('bent-over-barbell-row', {
    movementPattern: 'pull_horizontal',
    primaryMuscles: ['middle back'],
    fatigue: F(0.2, 0, 1, 0),
  }),
  ex('standing-military-press', {
    movementPattern: 'push_vertical',
    primaryMuscles: ['shoulders'],
    fatigue: F(0, 0.8, 0, 0),
  }),
  ex('pullups', {
    movementPattern: 'pull_vertical',
    trackingType: 'reps',
    equipment: ['bodyweight'],
    fatigue: F(0, 0, 0.8, 0),
  }),
  ex('farmers-walk', {
    movementPattern: 'carry',
    trackingType: 'weight_distance',
    equipment: ['dumbbell'],
    modality: 'conditioning',
    fatigue: F(0.4, 0, 0.4, 0.3),
  }),
  ex('sled-push', {
    movementPattern: 'locomotion',
    trackingType: 'weight_distance',
    equipment: ['sled'],
    modality: 'conditioning',
    fatigue: F(0.9, 0.3, 0, 0.5),
  }),
  ex('sled-pull', {
    movementPattern: 'locomotion',
    trackingType: 'weight_distance',
    equipment: ['sled'],
    modality: 'conditioning',
    fatigue: F(0.7, 0, 0.5, 0.5),
  }),
  ex('burpee-broad-jump', {
    movementPattern: 'locomotion',
    trackingType: 'distance_time',
    equipment: ['bodyweight'],
    modality: 'conditioning',
    fatigue: F(0.8, 0.4, 0, 0.8),
  }),
  ex('sandbag-lunges', {
    movementPattern: 'lunge',
    trackingType: 'weight_distance',
    equipment: ['sandbag'],
    modality: 'conditioning',
    fatigue: F(0.9, 0, 0, 0.5),
  }),
  ex('wall-balls', {
    movementPattern: 'squat',
    trackingType: 'reps',
    equipment: ['wall_ball'],
    modality: 'conditioning',
    fatigue: F(0.8, 0.5, 0, 0.7),
  }),
  ex('run', {
    movementPattern: 'locomotion',
    primaryMuscles: ['quadriceps', 'calves'],
    trackingType: 'distance_time',
    equipment: [],
    modality: 'cardio',
    mechanic: null,
    fatigue: F(0.7, 0, 0, 1),
  }),
  ex('row-erg', {
    movementPattern: 'locomotion',
    trackingType: 'distance_time',
    equipment: ['erg'],
    modality: 'cardio',
    mechanic: null,
    fatigue: F(0.3, 0.1, 0.4, 1),
  }),
  ex('skierg', {
    movementPattern: 'locomotion',
    trackingType: 'distance_time',
    equipment: ['erg'],
    modality: 'cardio',
    mechanic: null,
    fatigue: F(0.2, 0.3, 0.5, 1),
  }),
  ex('bike-erg', {
    movementPattern: 'locomotion',
    trackingType: 'distance_time',
    equipment: ['erg'],
    modality: 'cardio',
    mechanic: null,
    fatigue: F(0.4, 0, 0, 1),
  }),
  // Bodybuilding-path exercises (isolation work and machines).
  ex('dumbbell-bench-press', {
    movementPattern: 'push_horizontal',
    equipment: ['dumbbell'],
    primaryMuscles: ['chest'],
    secondaryMuscles: ['triceps', 'shoulders'],
    fatigue: F(0, 0.8, 0, 0),
  }),
  ex('incline-dumbbell-press', {
    movementPattern: 'push_horizontal',
    equipment: ['dumbbell'],
    primaryMuscles: ['chest'],
    fatigue: F(0, 0.8, 0, 0),
  }),
  ex('seated-dumbbell-press', {
    movementPattern: 'push_vertical',
    equipment: ['dumbbell'],
    primaryMuscles: ['shoulders'],
    secondaryMuscles: ['triceps'],
    fatigue: F(0, 0.7, 0, 0),
  }),
  ex('side-lateral-raise', {
    movementPattern: 'isolation',
    equipment: ['dumbbell'],
    primaryMuscles: ['shoulders'],
    mechanic: 'isolation',
  }),
  ex('front-dumbbell-raise', {
    movementPattern: 'isolation',
    equipment: ['dumbbell'],
    primaryMuscles: ['shoulders'],
    mechanic: 'isolation',
  }),
  ex('triceps-pushdown', {
    movementPattern: 'isolation',
    equipment: ['cable'],
    primaryMuscles: ['triceps'],
    mechanic: 'isolation',
  }),
  ex('lying-triceps-press', {
    movementPattern: 'isolation',
    primaryMuscles: ['triceps'],
    mechanic: 'isolation',
  }),
  ex('wide-grip-lat-pulldown', {
    movementPattern: 'pull_vertical',
    equipment: ['cable'],
    primaryMuscles: ['lats'],
    secondaryMuscles: ['biceps'],
    fatigue: F(0, 0, 0.8, 0),
  }),
  ex('seated-cable-rows', {
    movementPattern: 'pull_horizontal',
    equipment: ['cable'],
    primaryMuscles: ['middle back'],
    secondaryMuscles: ['biceps'],
    fatigue: F(0, 0, 0.8, 0),
  }),
  ex('reverse-flyes', {
    movementPattern: 'isolation',
    equipment: ['dumbbell'],
    primaryMuscles: ['shoulders'],
    mechanic: 'isolation',
  }),
  ex('dumbbell-bicep-curl', {
    movementPattern: 'isolation',
    equipment: ['dumbbell'],
    primaryMuscles: ['biceps'],
    mechanic: 'isolation',
  }),
  ex('hammer-curls', {
    movementPattern: 'isolation',
    equipment: ['dumbbell'],
    primaryMuscles: ['biceps'],
    mechanic: 'isolation',
  }),
  ex('leg-extensions', {
    movementPattern: 'isolation',
    equipment: ['machine'],
    primaryMuscles: ['quadriceps'],
    mechanic: 'isolation',
    fatigue: F(0.4, 0, 0, 0),
  }),
  ex('lying-leg-curls', {
    movementPattern: 'isolation',
    equipment: ['machine'],
    primaryMuscles: ['hamstrings'],
    mechanic: 'isolation',
    fatigue: F(0.4, 0, 0, 0),
  }),
  ex('standing-calf-raises', {
    movementPattern: 'isolation',
    equipment: ['machine'],
    primaryMuscles: ['calves'],
    mechanic: 'isolation',
  }),
];

export const bySlug = (slug: string) => CATALOG.find((e) => e.slug === slug)!;

export function summary(
  day: string,
  sessionType: SessionType,
  partial: Partial<WorkoutSummary> = {},
): WorkoutSummary {
  const hard = ['lower_heavy', 'intervals', 'hyrox'].includes(sessionType);
  const aerobic = ['intervals', 'hyrox', 'zone2', 'long_zone2', 'easy'].includes(sessionType);
  const durationMin = partial.durationMin ?? 60;
  const legs = ['lower_heavy', 'hyrox'].includes(sessionType)
    ? 1
    : sessionType === 'intervals'
      ? 0.7
      : 0.2;
  return {
    id: id(),
    day,
    startedAt: `${day}T07:00:00Z`,
    endedAt: `${day}T08:00:00Z`,
    sessionType,
    durationMin,
    sessionRpe: hard ? 8 : aerobic ? 3 : 6,
    load: (hard ? 8 : aerobic ? 3 : 6) * durationMin,
    intensity: hard ? 'hard' : aerobic ? 'easy' : 'moderate',
    strengthMin: aerobic ? 0 : durationMin,
    aerobicMin: aerobic ? durationMin : 0,
    hardAerobicMin: hard && aerobic ? Math.round(durationMin * 0.5) : 0,
    hardLegs: hard && legs >= 0.6,
    fatigue: F(legs, 0.3, 0.3, aerobic ? 1 : 0.2),
    ...partial,
  };
}

export function snapshot(partial: Partial<TrainingSnapshot> = {}): TrainingSnapshot {
  return {
    settings: trainingSettingsSchema.parse({}),
    now: '2026-12-07T06:00:00Z', // a Monday morning
    workouts: [],
    readiness: [],
    exercises: CATALOG,
    history: {},
    plan: null,
    ...partial,
  };
}
