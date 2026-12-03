import { describe, expect, it } from 'vitest';
import { loadIncrement, progressExercise } from '../src/index.ts';
import type { Exposure } from '../src/index.ts';
import { bySlug } from './fixtures.ts';

const squat = bySlug('barbell-squat');
const bench = bySlug('barbell-bench-press-medium-grip');
const target = { sets: 3, repsMin: 6, repsMax: 10 };

const exposure = (weightKg: number, reps: number[], rir: number | null = 2): Exposure => ({
  day: '2026-12-01',
  sets: [
    { setType: 'warmup', weightKg: 40, reps: 5, rir: null, rpe: null },
    ...reps.map((r) => ({ setType: 'working' as const, weightKg, reps: r, rir, rpe: null })),
  ],
});

describe('progressExercise', () => {
  it('PROG-FIRST-TIME without history', () => {
    const h = progressExercise(squat, [], target);
    expect(h.rule).toBe('PROG-FIRST-TIME');
    expect(h.weightKg).toBeNull();
  });

  it('PROG-DOUBLE-UP when every set hits the top at RIR ≥ 2 (+5 kg lower barbell)', () => {
    const h = progressExercise(squat, [exposure(100, [10, 10, 10])], target);
    expect(h).toMatchObject({ rule: 'PROG-DOUBLE-UP', weightKg: 105, reps: 6 });
  });

  it('+2.5 kg for an upper-body barbell lift', () => {
    expect(loadIncrement(bench)).toBe(2.5);
    expect(progressExercise(bench, [exposure(80, [10, 10, 10])], target).weightKg).toBe(82.5);
  });

  it('does not add load when the top sets were a grind (RIR < 2)', () => {
    const h = progressExercise(squat, [exposure(100, [10, 10, 10], 1)], target);
    expect(h.rule).toBe('PROG-DOUBLE-REPS');
    expect(h.weightKg).toBe(100);
  });

  it('PROG-DOUBLE-REPS inside the range', () => {
    const h = progressExercise(squat, [exposure(100, [8, 7, 7])], target);
    expect(h).toMatchObject({ rule: 'PROG-DOUBLE-REPS', weightKg: 100, reps: 8 });
  });

  it('PROG-HOLD-HARD after a failed grind below the range', () => {
    const h = progressExercise(squat, [exposure(100, [6, 5, 4], 0)], target);
    expect(h).toMatchObject({ rule: 'PROG-HOLD-HARD', weightKg: 100 });
  });

  it('PROG-BACKOFF after two exposures below the range', () => {
    const h = progressExercise(squat, [exposure(100, [5, 5, 4]), exposure(100, [5, 4, 4])], target);
    expect(h).toMatchObject({ rule: 'PROG-BACKOFF', weightKg: 90 });
  });

  it('reads RIR from RPE when only RPE was logged', () => {
    const e: Exposure = {
      day: '2026-12-01',
      sets: [1, 2, 3].map(() => ({
        setType: 'working' as const,
        weightKg: 100,
        reps: 10,
        rir: null,
        rpe: 8,
      })),
    };
    expect(progressExercise(squat, [e], target).rule).toBe('PROG-DOUBLE-UP');
  });
});
