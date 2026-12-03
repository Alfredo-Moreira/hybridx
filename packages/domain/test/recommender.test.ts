import { describe, expect, it } from 'vitest';
import { trainingSettingsSchema } from '@hybridx/shared';
import {
  addDays,
  planWeek,
  respectsLegSpacing,
  suggestToday,
  validatePlan,
  weekTemplate,
} from '../src/index.ts';
import type { Suggestion, TrainingSnapshot, WorkoutSummary } from '../src/index.ts';
import { snapshot, summary } from './fixtures.ts';

const MON = '2026-12-07';
const ids = (s: Suggestion) => s.rules.map((r) => r.id);
const settings = (p: object) => trainingSettingsSchema.parse(p);

describe('weekly templates', () => {
  for (const daysPerWeek of [3, 4, 5, 6]) {
    for (const emphasis of ['strength', 'balanced', 'endurance'] as const) {
      for (const hyroxFocus of [false, true]) {
        it(`${daysPerWeek} days, ${emphasis}, hyrox=${hyroxFocus}: invariants hold`, () => {
          for (const week of [0, 1]) {
            const t = weekTemplate(settings({ daysPerWeek, emphasis, hyroxFocus }), week);
            const days = Object.values(t);
            expect(respectsLegSpacing(days)).toBe(true);
            expect(days.filter((d) => d === 'rest').length).toBeGreaterThanOrEqual(1);
            expect(7 - days.filter((d) => d === 'rest').length).toBe(daysPerWeek);
            const plan = Object.entries(t).map(([, sessionType], i) => ({
              day: addDays(MON, i),
              sessionType,
            }));
            expect(validatePlan(plan)).toEqual([]);
          }
        });
      }
    }
  }

  it('default week follows the documented layout', () => {
    expect(weekTemplate(settings({}), 0)).toEqual({
      mon: 'lower_heavy',
      tue: 'intervals',
      wed: 'zone2',
      thu: 'upper_strength',
      fri: 'rest',
      sat: 'long_zone2',
      sun: 'rest',
    });
    expect(weekTemplate(settings({ hyroxFocus: true }), 0).sat).toBe('hyrox');
  });

  it('honours a different rest day', () => {
    const t = weekTemplate(settings({ restDay: 'mon', longDay: 'sun' }), 0);
    expect(t.mon).toBe('rest');
    expect(t.tue).toBe('lower_heavy');
    expect(t.sun).toBe('long_zone2');
  });
});

describe('suggestToday: base', () => {
  it('uses the template slot and explains it', () => {
    const s = suggestToday(snapshot(), MON);
    expect(s.sessionType).toBe('lower_heavy');
    expect(ids(s)[0]).toBe('TEMPLATE');
    expect(s.blocks[0]!.prescription.items[0]!.exerciseSlug).toBe('barbell-squat');
    expect(ids(s)).toContain('PROG-FIRST-TIME');
    expect(s.flags.map((f) => f.id)).toContain('READINESS-MISSING');
  });

  it('a planned session wins over the template', () => {
    const s = suggestToday(
      snapshot({
        plan: { startDate: MON, deloadEvery: 4, days: [{ day: MON, sessionType: 'zone2' }] },
      }),
      MON,
    );
    expect(s.sessionType).toBe('zone2');
    expect(ids(s)[0]).toBe('PLAN');
  });

  it('respects the equipment list', () => {
    const snap = snapshot({
      settings: settings({ equipment: ['kettlebell', 'dumbbell', 'bodyweight'] }),
    });
    const s = suggestToday(snap, MON);
    expect(s.blocks[0]!.prescription.items[0]!.exerciseSlug).toBe('goblet-squat');
  });
});

describe('suggestToday: interference', () => {
  it('SEP-HARD-LEGS: heavy legs < 48 h ago swaps lower → upper', () => {
    const snap = snapshot({ workouts: [summary('2026-12-06', 'hyrox')] });
    const s = suggestToday(snap, MON);
    expect(s.sessionType).toBe('upper_strength');
    expect(ids(s)).toContain('SEP-HARD-LEGS');
  });

  it('SEP-HARD-LEGS does not fire after 48 h', () => {
    const snap = snapshot({ workouts: [summary('2026-12-04', 'hyrox')] });
    expect(ids(suggestToday(snap, MON))).not.toContain('SEP-HARD-LEGS');
  });

  it('SEP-HARD-LEGS → erg Zone 2 when upper was also done recently', () => {
    const snap = snapshot({
      workouts: [summary('2026-12-06', 'hyrox'), summary('2026-12-05', 'upper_strength')],
    });
    const s = suggestToday(snap, MON);
    expect(s.sessionType).toBe('zone2');
    expect(s.blocks[0]!.prescription.items[0]!.exerciseSlug).not.toBe('run');
  });

  it('SEP-6H: hard legs earlier today', () => {
    const snap = snapshot({
      now: '2026-12-07T10:00:00Z',
      workouts: [summary(MON, 'lower_heavy', { endedAt: '2026-12-07T08:00:00Z' })],
    });
    const s = suggestToday(snap, MON);
    expect(s.sessionType).toBe('rest');
    expect(ids(s)).toContain('SEP-6H');
  });

  it('PREFER-ERG-ON-LEG-DAY: Tuesday intervals after Monday legs run on an erg', () => {
    const snap = snapshot({ now: '2026-12-08T06:00:00Z', workouts: [summary(MON, 'lower_heavy')] });
    const s = suggestToday(snap, '2026-12-08');
    expect(s.sessionType).toBe('intervals');
    expect(ids(s)).toContain('PREFER-ERG-ON-LEG-DAY');
    const main = s.blocks.find((b) => b.kind === 'intervals')!;
    expect(main.prescription.items[0]!.exerciseSlug).not.toBe('run');
  });

  it('intervals run outdoors when legs are fresh', () => {
    const snap = snapshot({ now: '2026-12-08T06:00:00Z' });
    const s = suggestToday(snap, '2026-12-08');
    expect(s.blocks.find((b) => b.kind === 'intervals')!.prescription.items[0]!.exerciseSlug).toBe(
      'run',
    );
  });
});

describe('suggestToday: distribution and load', () => {
  it('HARD-CAP-WEEK: a third hard aerobic session becomes Zone 2', () => {
    const snap = snapshot({
      now: '2026-12-08T06:00:00Z',
      workouts: [
        summary('2026-12-03', 'intervals', { aerobicMin: 40 }),
        summary('2026-12-05', 'hyrox', { aerobicMin: 60 }),
      ],
    });
    const s = suggestToday(snap, '2026-12-08');
    expect(s.sessionType).toBe('zone2');
    expect(ids(s)).toContain('HARD-CAP-WEEK');
  });

  it('POLARIZE-80-20: too much hard time this week', () => {
    const snap = snapshot({
      now: '2026-12-08T06:00:00Z',
      workouts: [summary('2026-12-05', 'hyrox', { aerobicMin: 60, hardAerobicMin: 50 })],
    });
    const s = suggestToday(snap, '2026-12-08');
    expect(ids(s)).toContain('POLARIZE-80-20');
    expect(s.sessionType).toBe('zone2');
  });

  it('ACWR-HIGH downgrades heavy legs to full body when the last week spiked', () => {
    const old: WorkoutSummary[] = [summary('2026-11-12', 'zone2', { load: 100 })];
    const spike = [1, 2, 3, 4, 5].map((d) =>
      summary(addDays(MON, -d - 2), 'upper_strength', { load: 600 }),
    );
    const s = suggestToday(snapshot({ workouts: [...old, ...spike] }), MON);
    expect(ids(s)).toContain('ACWR-HIGH');
    expect(s.sessionType).toBe('full_body');
  });
});

describe('suggestToday: balance', () => {
  const history = [summary('2026-11-25', 'zone2')];
  it('MISSING-STRENGTH: aerobic-only week turns a Zone 2 day into full body', () => {
    const snap = snapshot({
      now: '2026-12-09T06:00:00Z',
      workouts: [...history, summary('2026-12-07', 'zone2'), summary('2026-12-08', 'zone2')],
    });
    const s = suggestToday(snap, '2026-12-09');
    expect(ids(s)).toContain('MISSING-STRENGTH');
    expect(s.sessionType).toBe('full_body');
  });

  it('MISSING-AEROBIC: rest day becomes Zone 2 when there was no aerobic work', () => {
    const snap = snapshot({
      now: '2026-12-11T06:00:00Z',
      workouts: [
        ...history,
        summary('2026-12-07', 'upper_strength'),
        summary('2026-12-10', 'upper_strength'),
      ],
    });
    const s = suggestToday(snap, '2026-12-11');
    expect(ids(s)).toContain('MISSING-AEROBIC');
    expect(s.sessionType).toBe('zone2');
  });

  it('missing-modality rules stay quiet for a brand-new user', () => {
    const s = suggestToday(snapshot({ now: '2026-12-11T06:00:00Z' }), '2026-12-11');
    expect(ids(s)).not.toContain('MISSING-AEROBIC');
    expect(s.sessionType).toBe('rest');
  });
});

describe('suggestToday: readiness and deload', () => {
  const withReadiness = (score: number, extra: Partial<TrainingSnapshot> = {}) =>
    snapshot({ readiness: [{ day: MON, score }], ...extra });

  it('READINESS-AMBER trims a set and caps effort', () => {
    const green = suggestToday(withReadiness(80), MON);
    const amber = suggestToday(withReadiness(50), MON);
    expect(ids(amber)).toContain('READINESS-AMBER');
    expect(amber.blocks[0]!.prescription.items[0]!.sets).toBe(
      green.blocks[0]!.prescription.items[0]!.sets! - 1,
    );
    expect(amber.blocks[0]!.prescription.items[0]!.rir).toBe(3);
  });

  it('READINESS-RED swaps hard work for low-impact Zone 2', () => {
    const s = suggestToday(withReadiness(20), MON);
    expect(s.sessionType).toBe('zone2');
    expect(ids(s)).toContain('READINESS-RED');
    expect(s.blocks[0]!.prescription.items[0]!.exerciseSlug).toBe('bike-erg');
    expect(s.blocks[0]!.prescription.minutes).toBe(30);
  });

  it('readiness changes today only: tomorrow is back to the template', () => {
    const snap = withReadiness(20, { now: '2026-12-08T06:00:00Z' });
    expect(suggestToday(snap, '2026-12-08').sessionType).toBe('intervals');
  });

  it('DELOAD-READINESS after 3 low check-ins in 5 days', () => {
    const readiness = [0, 1, 2, 3, 4].map((d) => ({
      day: addDays(MON, -d),
      score: d < 3 ? 50 : 90,
    }));
    const s = suggestToday(snapshot({ readiness }), MON);
    expect(ids(s)).toContain('DELOAD-READINESS');
  });

  it('DELOAD-SCHEDULED cuts sets ~40 % and removes hard intervals', () => {
    const plan = { startDate: addDays(MON, -21), deloadEvery: 4, days: [] };
    const normal = suggestToday(snapshot({ plan: { ...plan, startDate: MON } }), MON);
    const deload = suggestToday(snapshot({ plan }), MON);
    expect(ids(deload)).toContain('DELOAD-SCHEDULED');
    expect(deload.blocks[0]!.prescription.items[0]!.sets).toBe(2);
    expect(normal.blocks[0]!.prescription.items[0]!.sets).toBe(3);
    const tue = suggestToday(snapshot({ plan, now: '2026-12-08T06:00:00Z' }), '2026-12-08');
    expect(tue.sessionType).toBe('zone2');
  });
});

describe('suggestToday: shape', () => {
  it('FIT-TIME-BUDGET drops accessories first, never the main lift', () => {
    const s = suggestToday(snapshot({ settings: settings({ sessionMinutes: 30 }) }), MON);
    expect(ids(s)).toContain('FIT-TIME-BUDGET');
    expect(s.blocks[0]!.role).toBe('main');
    expect(s.blocks.some((b) => b.role === 'accessory')).toBe(false);
  });

  it('ORDER-STRENGTH-FIRST when a session mixes strength and conditioning', () => {
    const snap = snapshot({
      settings: settings({ emphasis: 'endurance', sessionMinutes: 120 }),
      now: '2026-12-10T06:00:00Z',
    });
    const s = suggestToday(snap, '2026-12-10');
    expect(s.sessionType).toBe('upper_strength');
    expect(ids(s)).toContain('ORDER-STRENGTH-FIRST');
    expect(s.blocks.at(-1)!.kind).toBe('steady');
  });

  it('is deterministic', () => {
    const snap = snapshot({ workouts: [summary('2026-12-03', 'zone2')] });
    expect(suggestToday(snap, MON)).toEqual(suggestToday(snap, MON));
  });
});

describe('planWeek and validatePlan', () => {
  it('plans seven days that pass validation, with an erg day after heavy legs', () => {
    const plan = planWeek(snapshot(), MON, 0);
    expect(plan.days).toHaveLength(7);
    expect(
      validatePlan(plan.days.map((d) => ({ day: d.date, sessionType: d.sessionType }))),
    ).toEqual([]);
    expect(plan.days[1]!.rules.map((r) => r.id)).toContain('PREFER-ERG-ON-LEG-DAY');
  });

  it('a week that starts mid-template still sees the heavy-legs day before it', () => {
    // Tuesday start: Monday (lower heavy) is in the previous block week, not this one.
    const plan = planWeek(snapshot(), addDays(MON, 1), 1);
    expect(plan.days[0]!.sessionType).toBe('intervals');
    expect(plan.days[0]!.rules.map((r) => r.id)).toContain('PREFER-ERG-ON-LEG-DAY');
  });

  it('week 4 is a deload', () => {
    const plan = planWeek(snapshot(), MON, 3);
    expect(plan.deload).toBe(true);
    expect(plan.days.some((d) => d.sessionType === 'intervals' || d.sessionType === 'hyrox')).toBe(
      false,
    );
  });

  it('flags plans that break the invariants', () => {
    const bad = [
      'lower_heavy',
      'hyrox',
      'lower_heavy',
      'intervals',
      'hyrox',
      'intervals',
      'lower_heavy',
    ] as const;
    const warnings = validatePlan(
      bad.map((sessionType, i) => ({ day: addDays(MON, i), sessionType })),
    );
    const wIds = new Set(warnings.map((w) => w.id));
    expect(wIds).toEqual(
      new Set(['WEEK-NO-B2B-HARD-LEGS', 'WEEK-HARD-LEGS-MAX2', 'WEEK-REST-DAY', 'HARD-CAP-WEEK']),
    );
  });
});

describe('golden: four simulated weeks following the suggestions', () => {
  it('never schedules hard legs on consecutive days and keeps hard aerobic ≤ 40 %', () => {
    let snap = snapshot({ now: `${MON}T06:00:00Z` });
    const done: WorkoutSummary[] = [];
    for (let d = 0; d < 28; d++) {
      const day = addDays(MON, d);
      snap = { ...snap, now: `${day}T06:00:00Z`, workouts: [...done] };
      const s = suggestToday(snap, day);
      if (s.sessionType === 'rest') continue;
      const aerobic = ['zone2', 'long_zone2', 'easy', 'intervals', 'hyrox'].includes(s.sessionType);
      const ranIntervals = s.blocks.some(
        (b) => b.kind === 'intervals' && b.prescription.items[0]?.exerciseSlug === 'run',
      );
      done.push(
        summary(day, s.sessionType, {
          durationMin: s.estimatedMinutes,
          aerobicMin: aerobic ? s.estimatedMinutes : 0,
          hardLegs: ['lower_heavy', 'hyrox'].includes(s.sessionType) || ranIntervals,
        }),
      );
    }
    const legs = done.filter((w) => w.hardLegs).map((w) => w.day);
    for (let i = 1; i < legs.length; i++) expect(addDays(legs[i - 1]!, 1)).not.toBe(legs[i]);
    const aerobic = done.reduce((a, w) => a + w.aerobicMin, 0);
    const hard = done.reduce((a, w) => a + w.hardAerobicMin, 0);
    expect(hard / aerobic).toBeLessThanOrEqual(0.4);
    expect(done.filter((w) => w.strengthMin > 0).length).toBeGreaterThanOrEqual(8);
  });
});
