import type {
  Equipment,
  ExerciseSource,
  Fatigue,
  Impact,
  Modality,
  MovementPattern,
  TrackingType,
} from '@hybridx/shared';
import { uuidv7 } from 'uuidv7';
import seed from '../seed/exercises.json' with { type: 'json' };
import type { Db } from './client.ts';
import { exercises } from './schema.ts';

export interface SeedExercise {
  slug: string;
  name: string;
  modality: Modality;
  movementPattern: MovementPattern;
  trackingType: TrackingType;
  equipment: Equipment[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  level: 'beginner' | 'intermediate' | 'expert';
  mechanic: 'compound' | 'isolation' | null;
  impact: Impact;
  fatigue: Fatigue;
  defaultRestS: number;
  instructions: string[];
  source: ExerciseSource;
}

export const SEED_EXERCISES = seed as SeedExercise[];

/**
 * Insert seed exercises that don't exist yet (by slug). Existing rows are left alone, so edits
 * made in the app survive restarts. Returns the number inserted.
 */
export async function seedExercises(
  db: Db,
  items: readonly SeedExercise[] = SEED_EXERCISES,
): Promise<number> {
  let inserted = 0;
  for (let i = 0; i < items.length; i += 200) {
    const rows = items.slice(i, i + 200).map((e) => ({ ...e, id: uuidv7(), status: 'active' }));
    const res = await db
      .insert(exercises)
      .values(rows)
      .onConflictDoNothing({ target: exercises.slug })
      .returning({ id: exercises.id });
    inserted += res.length;
  }
  return inserted;
}
