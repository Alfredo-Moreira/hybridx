// Percentiles against published norms (ADR-0012). Pure functions, no I/O.
import type { NormTable, Sex } from './data.ts';

export const AGE_WINDOW_YEARS = 3;

export interface WindowNorms {
  /** First and last age of the window actually covered by data. */
  from: number;
  to: number;
  /** True when part of the window fell outside the data and was clamped to the nearest band. */
  clamped: boolean;
  percentiles: number[];
  values: number[];
}

/**
 * Thresholds for ages `age − 3 … age + 3`: each whole year takes the band that contains it, and
 * each percentile threshold is the mean over those years (bands mix in proportion).
 */
export function windowNorms(table: NormTable, sex: Sex, age: number): WindowNorms {
  const bands = table.bands[sex];
  const minAge = bands[0]!.lo;
  const maxAge = bands.at(-1)!.hi;
  let clamped = false;
  const sums = table.percentiles.map(() => 0);
  const years = 2 * AGE_WINDOW_YEARS + 1;
  for (let a = age - AGE_WINDOW_YEARS; a <= age + AGE_WINDOW_YEARS; a++) {
    const y = Math.min(Math.max(a, minAge), maxAge);
    if (y !== a) clamped = true;
    const band = bands.find((b) => y >= b.lo && y <= b.hi)!;
    band.values.forEach((v, i) => (sums[i]! += v));
  }
  return {
    from: Math.max(age - AGE_WINDOW_YEARS, minAge),
    to: Math.min(age + AGE_WINDOW_YEARS, maxAge),
    clamped,
    percentiles: table.percentiles,
    values: sums.map((s) => Math.round((s / years) * 100) / 100),
  };
}

export interface PercentileResult {
  /** Population percentile of the value (0–100), interpolated; clamped to the table's range. */
  percentile: number;
  /** Share of the population the athlete is fitter than (accounts for lower-is-better metrics). */
  fitterThan: number;
  /** 'below' or 'above' when the value is outside the published percentile range. */
  outside: 'below' | 'above' | null;
}

/** Linear interpolation between published percentile points. */
export function percentileOf(
  norms: WindowNorms,
  value: number,
  higherIsBetter: boolean,
): PercentileResult {
  const { percentiles: p, values: v } = norms;
  let percentile: number;
  let outside: PercentileResult['outside'] = null;
  if (value <= v[0]!) {
    percentile = p[0]!;
    if (value < v[0]!) outside = 'below';
  } else if (value >= v.at(-1)!) {
    percentile = p.at(-1)!;
    if (value > v.at(-1)!) outside = 'above';
  } else {
    const i = v.findIndex((x) => x > value);
    const [x0, x1, p0, p1] = [v[i - 1]!, v[i]!, p[i - 1]!, p[i]!];
    percentile = x1 === x0 ? p1 : p0 + ((value - x0) / (x1 - x0)) * (p1 - p0);
  }
  percentile = Math.round(percentile * 10) / 10;
  const fitterThan = Math.round((higherIsBetter ? percentile : 100 - percentile) * 10) / 10;
  return { percentile, fitterThan, outside };
}

export interface DensityBin {
  from: number;
  to: number;
  /** Share of the population (0–1) between the two thresholds. */
  share: number;
  /** Share per unit of the metric, for drawing bar heights. */
  density: number;
}

/** Bars of the population distribution between consecutive published percentile points. */
export function densityBins(norms: WindowNorms): DensityBin[] {
  const out: DensityBin[] = [];
  for (let i = 1; i < norms.values.length; i++) {
    const from = norms.values[i - 1]!;
    const to = norms.values[i]!;
    const share = (norms.percentiles[i]! - norms.percentiles[i - 1]!) / 100;
    out.push({ from, to, share, density: to > from ? share / (to - from) : 0 });
  }
  return out;
}
