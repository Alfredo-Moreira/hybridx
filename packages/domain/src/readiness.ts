// docs/product/features/readiness.md

export type ReadinessBand = 'green' | 'amber' | 'red';

export interface ReadinessFactors {
  sleep: number;
  soreness: number;
  energy: number;
  restingHr?: number | null;
  hrvMs?: number | null;
}

export interface ReadinessBaseline {
  /** Mean resting HR over the previous 14 days, when there are enough entries. */
  restingHr?: number | null;
  hrvMs?: number | null;
}

export function readinessScore(f: ReadinessFactors, baseline: ReadinessBaseline = {}): number {
  const base = (f.sleep + f.soreness + f.energy) / 3;
  let score = Math.round(((base - 1) / 4) * 100);
  if (f.restingHr != null && baseline.restingHr != null && f.restingHr > baseline.restingHr + 5) {
    score -= 10;
  }
  if (f.hrvMs != null && baseline.hrvMs != null && f.hrvMs < baseline.hrvMs * 0.85) {
    score -= 10;
  }
  return Math.min(100, Math.max(0, score));
}

export function readinessBand(score: number): ReadinessBand {
  if (score >= 67) return 'green';
  if (score >= 34) return 'amber';
  return 'red';
}

/** Mean of a metric over prior entries; null with fewer than 5 data points. */
export function baselineOf(values: Array<number | null | undefined>): number | null {
  const xs = values.filter((v): v is number => v != null);
  if (xs.length < 5) return null;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}
