import { describe, expect, it } from 'vitest';
import {
  RESTING_HR_NORMS,
  VO2MAX_NORMS,
  densityBins,
  percentileOf,
  vdot,
  windowNorms,
} from '../src/index.ts';

describe('population norms (ADR-0012)', () => {
  it('tables are well-formed: ascending thresholds, contiguous bands, one value per percentile', () => {
    for (const t of [VO2MAX_NORMS, RESTING_HR_NORMS]) {
      for (const bands of Object.values(t.bands)) {
        bands.forEach((b, i) => {
          expect(b.values).toHaveLength(t.percentiles.length);
          expect([...b.values].sort((x, y) => x - y)).toEqual(b.values);
          if (i > 0) expect(b.lo).toBe(bands[i - 1]!.hi + 1);
        });
      }
    }
  });

  it('age ±3 mixes 5-year bands in proportion (men, 35 → 32–38)', () => {
    const w = windowNorms(VO2MAX_NORMS, 'male', 35);
    expect([w.from, w.to, w.clamped]).toEqual([32, 38, false]);
    // 3 years in 30–34 (37.86) and 4 in 35–39 (37.23)
    expect(w.values[5]).toBeCloseTo((3 * 37.86 + 4 * 37.23) / 7, 2);
    expect(percentileOf(w, w.values[5]!, true).percentile).toBe(50);
  });

  it('flags and clamps windows outside the data', () => {
    const w = windowNorms(VO2MAX_NORMS, 'female', 63);
    expect([w.from, w.to, w.clamped]).toEqual([60, 64, true]);
  });

  it('lower resting HR is fitter; values beyond the table are reported as outside', () => {
    const w = windowNorms(RESTING_HR_NORMS, 'male', 35);
    expect(percentileOf(w, 61, false)).toEqual({ percentile: 25, fitterThan: 75, outside: null });
    expect(percentileOf(w, 44, false)).toEqual({ percentile: 1, fitterThan: 99, outside: 'below' });
    expect(percentileOf(w, 65, false).percentile).toBeCloseTo(37.5, 1);
  });

  it('density bins cover the published range and sum to its share', () => {
    const bins = densityBins(windowNorms(VO2MAX_NORMS, 'female', 40));
    expect(bins).toHaveLength(10);
    expect(bins.reduce((a, b) => a + b.share, 0)).toBeCloseTo(0.94, 5);
  });

  it('VDOT matches the Daniels tables (VDOT 50 ≈ 5 km 19:57, 10 km 41:21)', () => {
    expect(vdot(5000, 19 * 60 + 57)).toBeCloseTo(50, 0);
    expect(vdot(10000, 41 * 60 + 21)).toBeCloseTo(50, 0);
    expect(vdot(5000, 30 * 60)).toBeLessThan(vdot(5000, 25 * 60));
  });
});
