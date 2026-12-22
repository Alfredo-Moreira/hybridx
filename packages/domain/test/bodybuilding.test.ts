// Fixture tests for the bodybuilding path, the muscle recovery model and the Gravl-inspired
// progression guards (docs/architecture/recommender.md). Every rule fires at least once and
// stays quiet at least once.
import { describe, expect, it } from 'vitest';
import { trainingSettingsSchema } from '@hybridx/shared';
import type { WorkoutDocument } from '@hybridx/shared';
import {
  bbWeek,
  bestConfidentE1rm,
  muscleRecovery,
  pickRecoverySplit,
  planWeek,
  progressExercise,
  suggestToday,
  summarizeWorkout,
  validatePlan,
  varietyIndex,
  weekTemplate,
} from '../src/index.ts';
import type { Exposure, Suggestion, TrainingSnapshot } from '../src/index.ts';
import { CATALOG, bySlug, snapshot, summary } from './fixtures.ts';

const MON = '2026-12-07';
const ids = (s: Suggestion) => s.rules.map((r) => r.id);
const bb = (p: object = {}) => trainingSettingsSchema.parse({ path: 'bodybuilding', ...p });
const bbSnap = (p: Partial<TrainingSnapshot> = {}, settings: object = {}) =>
  snapshot({ settings: bb(settings), ...p });

const fresh = {
  chest: 100,
  back: 100,
  shoulders: 100,
  biceps: 100,
  triceps: 100,
  core: 100,
  quads: 100,
  hamstrings: 100,
  glutes: 100,
  calves: 100,
};
const never = Object.fromEntries(Object.keys(fresh).map((k) => [k, Infinity])) as Record<
  keyof typeof fresh,
  number
>;

describe('muscle recovery', () => {
  const benchId = bySlug('barbell-bench-press-medium-grip').id;
  const runId = bySlug('run').id;
  const exMap = new Map(CATALOG.map((e) => [e.id, e]));
  const set = (exerciseId: string, extra: object = {}) => ({
    id: crypto.randomUUID(),
    exerciseId,
    position: 0,
    round: null,
    setType: 'working' as const,
    weightKg: 80,
    reps: 8,
    distanceM: null,
    durationS: null,
    calories: null,
    rpe: null,
    rir: 2,
    avgHr: null,
    completed: true,
    completedAt: null,
    ...extra,
  });
  const doc = (sets: ReturnType<typeof set>[], sessionRpe: number | null = 7): WorkoutDocument => ({
    id: crypto.randomUUID(),
    title: 'x',
    startedAt: '2026-12-07T07:00:00Z',
    endedAt: '2026-12-07T08:00:00Z',
    sessionRpe,
    durationS: null,
    notes: null,
    sessionType: null,
    plannedSessionId: null,
    version: 0,
    blocks: [
      {
        id: crypto.randomUUID(),
        position: 0,
        kind: 'straight',
        title: null,
        prescription: null,
        result: null,
        notes: null,
        sets,
      },
    ],
  });

  it('counts working sets per muscle group (primary 1, secondary 0.5)', () => {
    const w = summarizeWorkout(
      doc([set(benchId), set(benchId), set(benchId, { setType: 'warmup' })]),
      exMap,
      'UTC',
    );
    expect(w.muscleLoad).toEqual({ chest: 2 });
  });

  it('charges hard running to the legs and easy running nothing', () => {
    const hard = summarizeWorkout(
      doc([set(runId, { durationS: 1800, weightKg: null, reps: null })], 8),
      exMap,
      'UTC',
    );
    expect(hard.muscleLoad?.quads).toBe(3);
    const easy = summarizeWorkout(
      doc([set(runId, { durationS: 1800, weightKg: null, reps: null })], 3),
      exMap,
      'UTC',
    );
    expect(easy.muscleLoad).toEqual({});
  });

  it('decays with a 36 h half-life for large muscles', () => {
    const w = summary('2026-12-07', 'bb_push', {
      endedAt: '2026-12-07T08:00:00Z',
      muscleLoad: { chest: 8, triceps: 4 },
    });
    expect(muscleRecovery([w], '2026-12-07T08:00:00Z').chest).toBe(20);
    expect(muscleRecovery([w], '2026-12-08T20:00:00Z').chest).toBe(60);
    // small muscles: 24 h half-life
    expect(muscleRecovery([w], '2026-12-08T08:00:00Z').triceps).toBe(80);
    expect(muscleRecovery([w], '2026-12-08T08:00:00Z').quads).toBe(100);
  });
});

describe('BB-RECOVERY-SPLIT', () => {
  it('picks the recovered session trained longest ago', () => {
    const pick = pickRecoverySplit(['bb_push', 'bb_pull', 'bb_legs'], fresh, {
      ...never,
      chest: 20,
      back: 44,
      biceps: 44,
      quads: 70,
    });
    expect(pick.type).toBe('bb_legs');
  });

  it('skips a session whose muscles are under 60% recovered', () => {
    const pick = pickRecoverySplit(['bb_push', 'bb_pull'], { ...fresh, chest: 40 }, never);
    expect(pick.type).toBe('bb_pull');
  });

  it('returns no session when nothing is recovered (BB-REST-RECOMMENDED)', () => {
    const tired = Object.fromEntries(Object.keys(fresh).map((k) => [k, 30])) as typeof fresh;
    expect(pickRecoverySplit(['bb_upper', 'bb_lower'], tired, never).type).toBeNull();
  });
});

describe('BB-TEMPLATE', () => {
  for (const daysPerWeek of [3, 4, 5, 6]) {
    for (const bbCardio of [0, 1, 2]) {
      it(`${daysPerWeek} days, ${bbCardio} cardio: lifting days, rest day and cardio count`, () => {
        const w = bbWeek(bb({ daysPerWeek, bbCardio }));
        const days = Object.values(w);
        expect(days.filter((d) => d.kind === 'lift').length).toBe(daysPerWeek);
        expect(w.sun.kind).toBe('rest');
        expect(w.sun.cardio).toBe(false);
        expect(days.filter((d) => d.cardio).length).toBe(bbCardio);
      });
    }
  }
});

describe('bodybuilding suggestions', () => {
  it('default path (not chosen yet) stays hybrid', () => {
    const s = suggestToday(snapshot(), MON);
    expect(s.sessionType).toBe('lower_heavy');
    expect(ids(s)).not.toContain('BB-RECOVERY-SPLIT');
  });

  it('a lifting day with no history starts the split', () => {
    const s = suggestToday(bbSnap(), MON);
    expect(s.sessionType).toBe('bb_push');
    expect(ids(s)).toEqual(expect.arrayContaining(['BB-TEMPLATE', 'BB-RECOVERY-SPLIT']));
    expect(s.blocks[0]!.prescription.items[0]!.sets).toBe(3);
    expect(s.blocks.some((b) => b.role === 'accessory')).toBe(true);
  });

  it('the day after push, picks pull', () => {
    const yesterday = summary('2026-12-06', 'bb_push', {
      endedAt: '2026-12-06T18:00:00Z',
      muscleLoad: { chest: 6, shoulders: 6, triceps: 4 },
    });
    const s = suggestToday(
      bbSnap({ workouts: [yesterday], now: '2026-12-08T06:00:00Z' }),
      '2026-12-08',
    );
    expect(s.sessionType).toBe('bb_pull');
  });

  it('recommends rest when every split option is fatigued', () => {
    const smashed = summary('2026-12-06', 'bb_full', {
      endedAt: '2026-12-07T05:00:00Z',
      muscleLoad: { chest: 9, back: 9, quads: 9, hamstrings: 9 },
    });
    const s = suggestToday(bbSnap({ workouts: [smashed] }, { daysPerWeek: 3 }), MON);
    expect(ids(s)).toContain('BB-REST-RECOMMENDED');
    expect(s.sessionType).toBe('rest');
  });

  it('an off day with cardio is easy cardio; with bbCardio 0 it is rest', () => {
    // 5 days: Mon–Wed lift, Thu off (cardio), Fri–Sat lift, Sun rest.
    expect(suggestToday(bbSnap(), '2026-12-10').sessionType).toBe('easy');
    expect(suggestToday(bbSnap({}, { bbCardio: 0 }), '2026-12-10').sessionType).toBe('rest');
  });

  it('BB-CARDIO adds a Zone 2 finisher on a 6-day week', () => {
    const week = planWeek(bbSnap({}, { daysPerWeek: 6, bbCardio: 1, sessionMinutes: 120 }), MON);
    const finishers = week.days.filter((d) => d.rules.some((r) => r.id === 'BB-CARDIO'));
    expect(finishers.length).toBe(1);
    expect(finishers[0]!.blocks.at(-1)!.title).toBe('Zone 2 finisher');
  });

  it('readiness red turns lifting into easy low-impact cardio', () => {
    const s = suggestToday(bbSnap({ readiness: [{ day: MON, score: 20 }] }), MON);
    expect(ids(s)).toContain('READINESS-RED');
    expect(s.sessionType).toBe('easy');
  });

  it('a week plan rotates the split and passes bodybuilding validation', () => {
    const week = planWeek(bbSnap({}, { daysPerWeek: 4 }), MON);
    const types = week.days.map((d) => d.sessionType);
    expect(types.filter((t) => t === 'bb_upper').length).toBe(2);
    expect(types.filter((t) => t === 'bb_lower').length).toBe(2);
    const plan = week.days.map((d) => ({ day: d.date, sessionType: d.sessionType }));
    expect(validatePlan(plan, 'bodybuilding')).toEqual([]);
    // The hybrid check would ask for aerobic work; with bbCardio 0 there is none.
    const none = planWeek(bbSnap({}, { daysPerWeek: 4, bbCardio: 0 }), MON);
    const nonePlan = none.days.map((d) => ({ day: d.date, sessionType: d.sessionType }));
    expect(validatePlan(nonePlan, 'hybrid').map((w) => w.id)).toContain('WEEK-BOTH-MODALITIES');
    expect(validatePlan(nonePlan, 'bodybuilding')).toEqual([]);
  });

  it('switching path does not change the hybrid template', () => {
    expect(weekTemplate(bb()).mon).toBe('lower_heavy');
  });
});

describe('VARIETY', () => {
  it('consistent never rotates; balanced every two weeks; varied weekly', () => {
    expect([0, 1, 2, 3].map((w) => varietyIndex('consistent', w, 3))).toEqual([0, 0, 0, 0]);
    expect([0, 1, 2, 3].map((w) => varietyIndex('balanced', w, 3))).toEqual([0, 0, 1, 1]);
    expect([0, 1, 2, 3].map((w) => varietyIndex('varied', w, 3))).toEqual([0, 1, 2, 0]);
  });

  it('rotates accessories but never the main lift', () => {
    const names = (w: number) =>
      planWeek(bbSnap({}, { variety: 'varied', daysPerWeek: 3 }), MON, w).days[0]!.blocks.map(
        (b) => b.prescription.items[0]!.exerciseSlug,
      );
    const a = names(0);
    const b = names(1);
    expect(a[0]).toBe(b[0]);
    expect(a).not.toEqual(b);
  });
});

// ------------------------------------------------------------------ progression guards

const exposure = (
  day: string,
  weightKg: number,
  reps: number[],
  rir: number | null = 2,
): Exposure => ({
  day,
  sets: reps.map((r) => ({ setType: 'working' as const, weightKg, reps: r, rir, rpe: null })),
});
const squat = bySlug('barbell-squat');
const db = bySlug('dumbbell-bench-press');

describe('progression guards', () => {
  it('PROG-FROM-E1RM translates a different rep range; PROG-CAP-JUMP caps it', () => {
    // 11 reps at 100 kg, RIR 1 (hypertrophy; e1RM 140) → a 5–8 strength target: 113.5 kg by
    // e1RM, capped one step above the 100 kg actually lifted.
    const h = progressExercise(squat, [exposure('2026-12-01', 100, [11, 11, 11], 1)], {
      sets: 3,
      repsMin: 5,
      repsMax: 8,
    });
    expect(h.rule).toBe('PROG-FROM-E1RM');
    expect(h.adjustments.map((a) => a.id)).toContain('PROG-CAP-JUMP');
    expect(h.weightKg).toBe(105);
    // Too many reps to estimate from (E1RM-REP-CAP): plain double progression instead.
    const rough = progressExercise(squat, [exposure('2026-12-01', 60, [14, 14, 14], 2)], {
      sets: 3,
      repsMin: 5,
      repsMax: 8,
    });
    expect(rough.rule).toBe('PROG-DOUBLE-UP');
  });

  it('PROG-FROM-E1RM going down in load (strength → hypertrophy) needs no cap', () => {
    const h = progressExercise(squat, [exposure('2026-12-01', 100, [5, 5, 5], 2)], {
      sets: 3,
      repsMin: 10,
      repsMax: 15,
    });
    expect(h.rule).toBe('PROG-FROM-E1RM');
    expect(h.adjustments).toEqual([]);
    expect(h.weightKg).toBeLessThan(100);
  });

  it('PROG-POSITION-DISCOUNT only for a later exercise on the same muscle', () => {
    const hist = [exposure('2026-12-01', 30, [5, 5, 5], 2)];
    const target = { sets: 3, repsMin: 10, repsMax: 15 };
    const first = progressExercise(db, hist, target, { position: 0 });
    const second = progressExercise(db, hist, target, { position: 1 });
    expect(first.adjustments.map((a) => a.id)).not.toContain('PROG-POSITION-DISCOUNT');
    expect(second.adjustments.map((a) => a.id)).toContain('PROG-POSITION-DISCOUNT');
    expect(second.weightKg!).toBeLessThan(first.weightKg!);
  });

  it('DETRAIN-EASE after more than two weeks off, not before', () => {
    const hist = [exposure('2026-11-01', 100, [8, 7, 7])];
    const target = { sets: 3, repsMin: 6, repsMax: 10 };
    const soon = progressExercise(squat, hist, target, { today: '2026-11-10' });
    expect(soon.weightKg).toBe(100);
    const later = progressExercise(squat, hist, target, { today: '2026-11-29' });
    expect(later.adjustments.map((a) => a.id)).toEqual(['DETRAIN-EASE']);
    expect(later.weightKg).toBe(90); // 28 days: 3 weeks past the window → 7.5%, rounded down
  });

  it('LOAD-EQUIPMENT-CAP adds reps instead of load at the heaviest dumbbell', () => {
    const hist = [exposure('2026-12-01', 30, [12, 12, 12])];
    const target = { sets: 3, repsMin: 8, repsMax: 12 };
    const capped = progressExercise(db, hist, target, { dumbbellMaxKg: 30 });
    expect(capped).toMatchObject({ rule: 'PROG-DOUBLE-UP', weightKg: 30, reps: 14 });
    expect(capped.adjustments.map((a) => a.id)).toEqual(['LOAD-EQUIPMENT-CAP']);
    expect(progressExercise(db, hist, target, { dumbbellMaxKg: 40 }).weightKg).toBe(32);
  });

  it('E1RM-REP-CAP: high-rep sets do not set the estimated max', () => {
    expect(bestConfidentE1rm([exposure('2026-12-01', 50, [20], 0)])).toBeNull();
    expect(bestConfidentE1rm([exposure('2026-12-01', 100, [5], 0)])).toBeCloseTo(116.7, 1);
  });

  it('explains every load ("Why this weight?")', () => {
    const h = progressExercise(squat, [exposure('2026-12-01', 100, [8, 7, 7])], {
      sets: 3,
      repsMin: 6,
      repsMax: 10,
    });
    expect(h.why[0]).toBe('Last time (2026-12-01): 100 kg × 8, 7, 7.');
    expect(h.why.some((w) => w.startsWith('Estimated 1RM'))).toBe(true);
    expect(h.why.some((w) => w.startsWith('PROG-DOUBLE-REPS'))).toBe(true);
  });
});
