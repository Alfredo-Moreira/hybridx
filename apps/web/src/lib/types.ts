// Response shapes from the API (the domain/shared packages own the source types).
import type {
  PhotoPhase,
  PhotoPose,
  Profile,
  ReviewCategory,
  SuggestionStatus,
} from '@hybridx/shared';
export type {
  Exercise,
  UserSettings,
  WorkoutDocument,
  WorkoutBlock,
  SetLog,
  PrescriptionItem,
  Profile,
  PhotoPhase,
  PhotoPose,
} from '@hybridx/shared';
export type { DensityBin } from '@hybridx/domain';
import type { DensityBin } from '@hybridx/domain';
export type {
  Suggestion,
  PlannedBlock,
  FiredRule,
  WeekPlan,
  PrRecord,
  Exposure,
} from '@hybridx/domain';

export interface ReadinessEntry {
  day: string;
  sleep: number;
  soreness: number;
  energy: number;
  restingHr: number | null;
  hrvMs: number | null;
  score: number;
  band: 'green' | 'amber' | 'red';
}

export interface ReadinessTrend {
  entries: ReadinessEntry[];
  mean: number | null;
  mean7: number | null;
}

export interface Draft {
  id: string;
  kind: 'plan' | 'workout';
  payload: {
    day?: string;
    startDate?: string;
    title?: string;
    sessionType?: string;
    days?: Array<{ day: string; sessionType: string; title: string }>;
  };
  rationale: string | null;
  warnings: Array<{ id: string; message: string }>;
  createdAt: string;
}

export interface WeekSummary {
  weekStart: string;
  sessions: number;
  strengthMin: number;
  aerobicMin: number;
  load: number;
  hardAerobicMin: number;
  easyAerobicMin: number;
  hardShare: number | null;
  hardSetsByMuscle: Record<string, number>;
  prs: Array<{ exercise: string; kind: string; value: number }>;
}

export interface LoadResponse {
  today: string;
  acute: number;
  chronic: number;
  acwr: number | null;
  monotony: number | null;
  daily: Array<{ day: string; load: number; acute: number; chronic: number; acwr: number | null }>;
}

export interface RecordRow {
  exerciseId: string;
  exerciseName: string;
  kind: string;
  value: number;
  achievedAt: string;
}

export interface WeighIn {
  day: string;
  weightKg: number;
}

export interface BodyweightTrend {
  today: string;
  entries: Array<WeighIn & { avg7: number }>;
  latest: WeighIn | null;
  change30Kg: number | null;
}

export interface ProfileSummary {
  profile: Profile | null;
  bodyweight: { latest: WeighIn | null; change30Kg: number | null };
  totals: { workouts: number; weeksTrained: number; since: string | null; prs: number };
}

export interface ProgressPhoto {
  id: string;
  planId: string | null;
  phase: PhotoPhase;
  pose: PhotoPose;
  takenOn: string;
  width: number;
  height: number;
}

export interface PhotoPlan {
  id: string;
  startDate: string;
  weeks: number;
  status: 'active' | 'archived';
  photos: ProgressPhoto[];
}

export interface ReviewSuggestion {
  id: string;
  position: number;
  category: ReviewCategory;
  title: string;
  detail: string;
  exerciseId: string | null;
  exerciseName: string | null;
  target: { metric: string; from: number | null; to: number; unit: string } | null;
  draftId: string | null;
  draftStatus: 'pending' | 'accepted' | 'rejected' | null;
  status: SuggestionStatus;
  athleteNote: string | null;
  decidedAt: string | null;
}

export interface Review {
  id: string;
  periodStart: string;
  periodEnd: string;
  title: string;
  summary: string;
  highlights: Array<{ kind: 'win' | 'watch'; text: string }>;
  author: string;
  createdAt: string;
  readAt: string | null;
  suggestions: ReviewSuggestion[];
}

export interface ReviewList {
  unread: number;
  reviews: Review[];
}

export interface ComparisonMetric {
  id: 'vo2max' | 'resting_hr';
  label: string;
  unit: string;
  higherIsBetter: boolean;
  source: { citation: string; url: string; licence: string; population: string };
  value: {
    value: number;
    day: string;
    basis: 'watch' | 'lab' | 'other' | 'run' | 'check_ins';
    detail: string | null;
  } | null;
  window: { from: number; to: number; clamped: boolean } | null;
  norms: { percentiles: number[]; values: number[] } | null;
  bins: DensityBin[];
  result: { percentile: number; fitterThan: number; outside: 'below' | 'above' | null } | null;
}

export interface PopulationComparison {
  today: string;
  sex: 'female' | 'male' | null;
  age: number | null;
  missing: Array<'sex' | 'birth_date' | 'vo2max' | 'resting_hr'>;
  metrics: ComparisonMetric[];
}
