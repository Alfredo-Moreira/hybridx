import { describe, expect, it } from 'vitest';
import {
  addDays,
  bestRecords,
  daysBetween,
  e1rm,
  hardSetsByMuscle,
  intensitySplit,
  loadSummary,
  newRecords,
  platesFor,
  readinessBand,
  readinessScore,
  startOfWeek,
  toLocalDate,
  warmupSets,
  weekdayOf,
} from '../src/index.ts';
import type { PrSet } from '../src/index.ts';
import { summary } from './fixtures.ts';

describe('dates', () => {
  it('does calendar maths without timezones leaking in', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-01', '2026-12-08')).toBe(7);
    expect(weekdayOf('2026-12-07')).toBe('mon');
    expect(startOfWeek('2026-12-10')).toBe('2026-12-07');
  });
  it('maps an instant to the local day of a timezone', () => {
    expect(toLocalDate('2026-12-07T03:00:00Z', 'America/Denver')).toBe('2026-12-06');
    expect(toLocalDate('2026-12-07T03:00:00Z', 'Europe/Lisbon')).toBe('2026-12-07');
  });
});

describe('e1rm', () => {
  it('uses Epley with RIR', () => {
    expect(e1rm(100, 5, 2)).toEqual({ value: 123.3, confident: true });
    expect(e1rm(100, 1, 0)).toEqual({ value: 100, confident: true });
  });
  it('flags long sets as low confidence and ignores empty sets', () => {
    expect(e1rm(50, 15, 0)?.confident).toBe(false);
    expect(e1rm(null, 5)).toBeNull();
    expect(e1rm(100, 0)).toBeNull();
  });
});

describe('readiness', () => {
  it('maps 1–5 answers onto 0–100 and bands', () => {
    expect(readinessScore({ sleep: 5, soreness: 5, energy: 5 })).toBe(100);
    expect(readinessScore({ sleep: 1, soreness: 1, energy: 1 })).toBe(0);
    expect(readinessScore({ sleep: 3, soreness: 3, energy: 3 })).toBe(50);
    expect(readinessBand(67)).toBe('green');
    expect(readinessBand(50)).toBe('amber');
    expect(readinessBand(33)).toBe('red');
  });
  it('penalises elevated resting HR and suppressed HRV against a baseline', () => {
    const f = { sleep: 4, soreness: 4, energy: 4, restingHr: 60, hrvMs: 40 };
    expect(readinessScore(f, { restingHr: 52, hrvMs: 60 })).toBe(55);
    expect(readinessScore(f, {})).toBe(75);
  });
});

describe('load', () => {
  it('computes acute, chronic, ACWR and monotony', () => {
    const ws = [
      summary('2026-12-01', 'lower_heavy', { load: 480 }),
      summary('2026-12-03', 'zone2', { load: 180 }),
      summary('2026-11-20', 'lower_heavy', { load: 480 }),
    ];
    const s = loadSummary(ws, '2026-12-06');
    expect(s.acute).toBe(660);
    expect(s.chronic).toBe(285);
    expect(s.acwr).toBe(2.32);
    expect(s.monotony).toBeGreaterThan(0);
  });
  it('splits aerobic minutes into easy and hard', () => {
    const ws = [
      summary('2026-12-01', 'intervals', { aerobicMin: 40, hardAerobicMin: 18 }),
      summary('2026-12-02', 'zone2', { aerobicMin: 45 }),
    ];
    expect(intensitySplit(ws, '2026-12-06')).toEqual({ easyMin: 67, hardMin: 18, hardShare: 0.21 });
  });
  it('counts hard sets per muscle, skipping warm-ups and easy sets', () => {
    const base = { primaryMuscles: ['quadriceps'], secondaryMuscles: ['glutes'] };
    const res = hardSetsByMuscle([
      { ...base, setType: 'working', rir: 2, rpe: null },
      { ...base, setType: 'working', rir: 6, rpe: null },
      { ...base, setType: 'warmup', rir: null, rpe: null },
      { ...base, setType: 'working', rir: null, rpe: null },
    ]);
    expect(res).toEqual({ quadriceps: 2, glutes: 1 });
  });
});

describe('plates and warm-ups', () => {
  it('loads a bar per side', () => {
    expect(platesFor(100)).toEqual({ perSide: [25, 15], totalKg: 100 });
    expect(platesFor(62.5).perSide).toEqual([20, 1.25]);
    expect(platesFor(61.25)).toEqual({ perSide: [20], totalKg: 60 });
    expect(platesFor(15).totalKg).toBe(20);
  });
  it('ramps 40/60/80 % and never below the bar', () => {
    expect(warmupSets(100)).toEqual([
      { weightKg: 40, reps: 5 },
      { weightKg: 60, reps: 3 },
      { weightKg: 80, reps: 1 },
    ]);
    expect(warmupSets(30).map((s) => s.weightKg)).toEqual([20, 25]);
  });
});

describe('personal records', () => {
  const set = (p: Partial<PrSet>): PrSet => ({
    setId: crypto.randomUUID(),
    exerciseId: 'squat',
    trackingType: 'weight_reps',
    setType: 'working',
    weightKg: 100,
    reps: 5,
    distanceM: null,
    durationS: null,
    rir: 2,
    at: '2026-12-01T08:00:00Z',
    ...p,
  });
  it('finds new e1RM and rep maxes, ignoring warm-ups', () => {
    const before = bestRecords([set({})]);
    const recs = newRecords(before, [
      set({ weightKg: 105 }),
      set({ weightKg: 140, reps: 1, setType: 'warmup' }),
    ]);
    expect(recs.map((r) => r.kind).sort()).toEqual(['e1rm', 'rep_max_1', 'rep_max_3', 'rep_max_5']);
  });
  it('treats faster times as better for standard distances', () => {
    const run = (s: number) =>
      set({
        exerciseId: 'run',
        trackingType: 'distance_time',
        distanceM: 5000,
        durationS: s,
        weightKg: null,
        reps: null,
      });
    const before = bestRecords([run(1500)]);
    expect(newRecords(before, [run(1490)])).toHaveLength(1);
    expect(newRecords(before, [run(1510)])).toHaveLength(0);
  });
});
