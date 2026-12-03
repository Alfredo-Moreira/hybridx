import type { BlockKind, Prescription, SessionType, TrainingSettings } from '@hybridx/shared';
import type { LocalDate } from '../dates.ts';
import type {
  ExerciseInfo,
  Exposure,
  Intensity,
  ReadinessPoint,
  WorkoutSummary,
} from '../types.ts';

export interface PlannedDay {
  day: LocalDate;
  sessionType: SessionType;
}

/** Everything the recommender looks at. Built by packages/core; no I/O here. */
export interface TrainingSnapshot {
  settings: TrainingSettings;
  /** Current instant (ISO); used for hour-level separation rules. */
  now: string;
  /** Workouts from at least the last 28 days, any order. */
  workouts: WorkoutSummary[];
  /** Readiness entries from the last 7+ days. */
  readiness: ReadinessPoint[];
  /** Active catalogue. */
  exercises: ExerciseInfo[];
  /** Recent exposures per exercise id, newest first. */
  history: Record<string, Exposure[]>;
  /** Active plan, when one exists. */
  plan?: {
    startDate: LocalDate;
    deloadEvery: number;
    days: PlannedDay[];
  } | null;
}

export interface FiredRule {
  id: string;
  message: string;
}

export type BlockRole =
  'warmup' | 'main' | 'secondary' | 'accessory' | 'finisher' | 'conditioning' | 'cooldown';

export interface PlannedBlock {
  kind: BlockKind;
  title: string;
  role: BlockRole;
  prescription: Prescription;
}

export interface Suggestion {
  date: LocalDate;
  sessionType: SessionType;
  title: string;
  intensity: Intensity | 'rest';
  blocks: PlannedBlock[];
  estimatedMinutes: number;
  rules: FiredRule[];
  /** Informational warnings that didn't change the session (e.g. DELOAD-STALL). */
  flags: FiredRule[];
}

export interface WeekPlan {
  weekStart: LocalDate;
  deload: boolean;
  days: Suggestion[];
}
