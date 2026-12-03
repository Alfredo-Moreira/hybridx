import { describe, expect, it } from 'vitest';
import { rangeStart, rangeStats, weightOn } from '../src/lib/body.ts';

const E = [
  { day: '2026-01-01', weightKg: 84 },
  { day: '2026-01-10', weightKg: 85.2 },
  { day: '2026-02-01', weightKg: 82.5 },
  { day: '2026-02-20', weightKg: 81.9 },
];

describe('bodyweight helpers', () => {
  it('rangeStart counts back from today; All starts at the first weigh-in', () => {
    expect(rangeStart('2026-03-01', '1m', E)).toBe('2026-01-31');
    expect(rangeStart('2026-03-01', 'all', E)).toBe('2026-01-01');
    expect(rangeStart('2026-03-01', 'all', [])).toBe('2024-03-02');
  });

  it('rangeStats gives latest, change, low and high', () => {
    expect(rangeStats([])).toBeNull();
    const s = rangeStats(E)!;
    expect(s.latest.weightKg).toBe(81.9);
    expect(s.changeKg).toBe(-2.1);
    expect(s.low.day).toBe('2026-02-20');
    expect(s.high.day).toBe('2026-01-10');
  });

  it('weightOn uses the same day, else the nearest earlier weigh-in within 7 days', () => {
    expect(weightOn(E, '2026-02-01')?.weightKg).toBe(82.5);
    expect(weightOn(E, '2026-02-05')?.weightKg).toBe(82.5);
    expect(weightOn(E, '2026-02-09')).toBeNull();
    expect(weightOn(E, '2025-12-31')).toBeNull();
  });
});
