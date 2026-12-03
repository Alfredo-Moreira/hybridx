/**
 * Build packages/db/seed/exercises.json from yuhonas/free-exercise-db (Unlicense) plus the
 * hand-made HYROX/hybrid items. Deterministic: same input, same output. See ADR-0009.
 *
 *   pnpm --filter @hybridx/db seed:build [path-or-url-to-exercises.json]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type {
  Equipment,
  Fatigue,
  Impact,
  Modality,
  MovementPattern,
  TrackingType,
} from '@hybridx/shared';
import { HYBRID_EXERCISES, OVERRIDES } from './hybrid-exercises.ts';
import type { SeedExercise } from '../src/seed.ts';

const SOURCE =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';

interface FreeExercise {
  id: string;
  name: string;
  force: 'push' | 'pull' | 'static' | null;
  level: 'beginner' | 'intermediate' | 'expert';
  mechanic: 'compound' | 'isolation' | null;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  category: string;
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const EQUIPMENT: Record<string, Equipment> = {
  barbell: 'barbell',
  'e-z curl bar': 'barbell',
  dumbbell: 'dumbbell',
  kettlebells: 'kettlebell',
  machine: 'machine',
  cable: 'cable',
  'body only': 'bodyweight',
  bands: 'band',
  'medicine ball': 'other',
  'exercise ball': 'other',
  'foam roll': 'other',
  other: 'other',
};

const LEG_MUSCLES = new Set([
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'adductors',
  'abductors',
]);

function modalityOf(e: FreeExercise): Modality {
  switch (e.category) {
    case 'stretching':
      return 'mobility';
    case 'cardio':
      return 'cardio';
    case 'plyometrics':
      return 'conditioning';
    default:
      return 'strength';
  }
}

const has = (n: string, ...words: string[]) => words.some((w) => n.includes(w));

function patternOf(e: FreeExercise): MovementPattern {
  const n = e.name.toLowerCase();
  const primary = e.primaryMuscles;
  if (e.category === 'stretching') return 'other';
  if (e.category === 'cardio') return 'locomotion';
  if (has(n, 'lunge', 'split squat', 'step up', 'step-up', 'step ups')) return 'lunge';
  if (has(n, 'squat', 'leg press')) return 'squat';
  if (
    has(
      n,
      'deadlift',
      'good morning',
      'swing',
      'hip thrust',
      'glute bridge',
      'hyperextension',
      'pull through',
      'clean',
      'snatch',
      'rack pull',
    )
  )
    return 'hinge';
  if (has(n, 'farmer', 'carry', 'yoke', 'walk') && e.category === 'strongman') return 'carry';
  if (has(n, 'pullup', 'pull-up', 'chin-up', 'chin up', 'pulldown')) return 'pull_vertical';
  if (has(n, ' row', 'row ', 'rows') || n.startsWith('row')) return 'pull_horizontal';
  if (
    has(
      n,
      'bench press',
      'push-up',
      'pushup',
      'push up',
      'chest press',
      'dips',
      ' dip',
      'floor press',
    )
  )
    return 'push_horizontal';
  if (has(n, 'military', 'shoulder press', 'overhead press', 'push press', 'jerk', 'arnold'))
    return 'push_vertical';
  if (
    has(
      n,
      'plank',
      'crunch',
      'sit-up',
      'situp',
      'leg raise',
      'pallof',
      'rollout',
      'ab ',
      'v-up',
      'dead bug',
    )
  )
    return 'core';
  if (has(n, 'twist', 'woodchop', 'russian')) return 'rotation';
  if (primary.includes('abdominals')) return 'core';
  if (e.mechanic === 'isolation') return 'isolation';
  if (e.force === 'push' && primary.includes('chest')) return 'push_horizontal';
  if (e.force === 'push' && (primary.includes('shoulders') || primary.includes('triceps')))
    return 'push_vertical';
  if (e.force === 'pull' && primary.includes('lats')) return 'pull_vertical';
  if (e.force === 'pull' && (primary.includes('middle back') || primary.includes('traps')))
    return 'pull_horizontal';
  if (primary.includes('quadriceps')) return 'squat';
  if (
    primary.includes('hamstrings') ||
    primary.includes('glutes') ||
    primary.includes('lower back')
  )
    return 'hinge';
  return 'other';
}

function trackingOf(
  e: FreeExercise,
  equipment: Equipment[],
  pattern: MovementPattern,
): TrackingType {
  const n = e.name.toLowerCase();
  if (e.category === 'cardio') return 'distance_time';
  if (e.category === 'stretching') return 'time';
  if (has(n, 'plank', 'hold', 'hang') && e.force === 'static') return 'time';
  if (pattern === 'carry') return 'weight_distance';
  if (equipment.length === 0 || equipment.every((x) => x === 'bodyweight')) return 'reps';
  return 'weight_reps';
}

function fatigueOf(e: FreeExercise, modality: Modality, pattern: MovementPattern): Fatigue {
  const compound = e.mechanic !== 'isolation';
  const f: Fatigue = { legs: 0, upper_push: 0, upper_pull: 0, aerobic: 0.1 };
  if (modality === 'mobility') return { legs: 0, upper_push: 0, upper_pull: 0, aerobic: 0 };
  if (modality === 'cardio') return { legs: 0.6, upper_push: 0, upper_pull: 0, aerobic: 1 };
  if (['squat', 'hinge', 'lunge'].includes(pattern)) f.legs = compound ? 0.9 : 0.4;
  else if (e.primaryMuscles.some((m) => LEG_MUSCLES.has(m))) f.legs = compound ? 0.6 : 0.3;
  if (pattern === 'push_horizontal' || pattern === 'push_vertical')
    f.upper_push = compound ? 0.9 : 0.4;
  else if (e.primaryMuscles.some((m) => m === 'chest' || m === 'shoulders' || m === 'triceps'))
    f.upper_push = 0.3;
  if (pattern === 'pull_horizontal' || pattern === 'pull_vertical')
    f.upper_pull = compound ? 0.9 : 0.4;
  else if (e.primaryMuscles.some((m) => m === 'lats' || m === 'middle back' || m === 'biceps'))
    f.upper_pull = 0.3;
  if (pattern === 'carry') Object.assign(f, { legs: 0.5, upper_pull: 0.4, aerobic: 0.4 });
  if (modality === 'conditioning') f.aerobic = 0.6;
  return f;
}

function impactOf(e: FreeExercise, modality: Modality): Impact {
  const n = e.name.toLowerCase();
  if (modality === 'conditioning') return 'high';
  if (has(n, 'running', 'jog', 'rope jumping', 'trail', 'jump')) return 'high';
  if (has(n, 'lunge', 'step')) return 'moderate';
  return 'low';
}

function restOf(
  e: FreeExercise,
  modality: Modality,
  pattern: MovementPattern,
  equipment: Equipment[],
): number {
  if (modality === 'mobility' || modality === 'cardio') return 0;
  if (modality === 'conditioning') return 60;
  if (e.mechanic === 'isolation' || pattern === 'isolation' || pattern === 'core') return 75;
  if (equipment.includes('barbell') && ['squat', 'hinge'].includes(pattern)) return 180;
  return 150;
}

export function mapExercise(e: FreeExercise): SeedExercise {
  const modality = modalityOf(e);
  const equipment: Equipment[] = e.equipment ? [EQUIPMENT[e.equipment] ?? 'other'] : ['bodyweight'];
  const pattern = patternOf(e);
  const base: SeedExercise = {
    slug: slugify(e.name),
    name: e.name,
    modality,
    movementPattern: pattern,
    trackingType: trackingOf(e, equipment, pattern),
    equipment,
    primaryMuscles: e.primaryMuscles,
    secondaryMuscles: e.secondaryMuscles,
    level: e.level,
    mechanic: e.mechanic,
    impact: impactOf(e, modality),
    fatigue: fatigueOf(e, modality, pattern),
    defaultRestS: restOf(e, modality, pattern, equipment),
    instructions: e.instructions,
    source: 'free-exercise-db',
  };
  const o = OVERRIDES[base.slug];
  return o ? { ...base, ...o, fatigue: { ...base.fatigue, ...o.fatigue } } : base;
}

async function load(src: string): Promise<FreeExercise[]> {
  if (/^https?:/.test(src)) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`download failed: ${res.status}`);
    return (await res.json()) as FreeExercise[];
  }
  return JSON.parse(await readFile(src, 'utf8')) as FreeExercise[];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const raw = await load(process.argv[2] ?? SOURCE);
  const mapped = raw.map(mapExercise);
  const slugs = new Set<string>();
  const out: SeedExercise[] = [];
  for (const e of [...mapped, ...HYBRID_EXERCISES]) {
    if (slugs.has(e.slug)) continue;
    slugs.add(e.slug);
    out.push(e);
  }
  out.sort((a, b) => a.slug.localeCompare(b.slug));
  const file = fileURLToPath(new URL('../seed/exercises.json', import.meta.url));
  await writeFile(file, JSON.stringify(out, null, 1) + '\n');
  console.log(`wrote ${out.length} exercises to ${file}`);
}
