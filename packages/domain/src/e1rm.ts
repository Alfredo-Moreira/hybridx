export interface E1rm {
  value: number;
  /** Epley is reasonable up to ~12 reps-to-failure; above that it's a rough guess. */
  confident: boolean;
}

/**
 * Estimated one-rep max (Epley, counting reps in reserve as reps you could have done):
 * `w × (1 + (reps + RIR) / 30)`. A true single at RIR 0 is its own 1RM.
 */
export function e1rm(
  weightKg: number | null,
  reps: number | null,
  rir: number | null = null,
): E1rm | null {
  if (!weightKg || !reps || weightKg <= 0 || reps <= 0) return null;
  const toFailure = reps + (rir ?? 0);
  const value = toFailure === 1 ? weightKg : weightKg * (1 + toFailure / 30);
  return { value: Math.round(value * 10) / 10, confident: toFailure <= 12 };
}

/** RIR from RPE where only RPE was logged (RPE 10 = RIR 0). */
export function rirFromRpe(rpe: number | null): number | null {
  if (rpe == null) return null;
  return Math.max(0, Math.round(10 - rpe));
}
