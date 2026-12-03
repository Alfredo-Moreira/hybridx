import { describe, expect, it } from 'vitest';
import type { WorkoutDocument } from '@hybridx/shared';
import { summarizeWorkout } from '../src/index.ts';
import { CATALOG, bySlug } from './fixtures.ts';

const exercises = new Map(CATALOG.map((e) => [e.id, e]));
const set = (exerciseId: string, completed: boolean, extra = {}) => ({
  id: crypto.randomUUID(),
  exerciseId,
  position: 0,
  round: null,
  setType: 'working' as const,
  weightKg: null,
  reps: null,
  distanceM: null,
  durationS: null,
  calories: null,
  rpe: null,
  rir: null,
  avgHr: null,
  completed,
  completedAt: null,
  ...extra,
});

function doc(blocks: WorkoutDocument['blocks'], rpe = 6): WorkoutDocument {
  return {
    id: crypto.randomUUID(),
    title: 't',
    startedAt: '2026-12-07T07:00:00Z',
    endedAt: '2026-12-07T08:00:00Z',
    sessionRpe: rpe,
    durationS: 3600,
    notes: null,
    sessionType: null,
    plannedSessionId: null,
    version: 0,
    blocks,
  };
}

describe('summarizeWorkout', () => {
  it('counts a steady block only when something in it was logged', () => {
    const run = bySlug('run').id;
    const block = (completed: boolean) => ({
      id: crypto.randomUUID(),
      position: 0,
      kind: 'steady' as const,
      title: null,
      prescription: { items: [], minutes: 45 },
      result: null,
      notes: null,
      sets: [set(run, completed, { durationS: 2700 })],
    });
    expect(summarizeWorkout(doc([block(false)]), exercises, 'UTC').aerobicMin).toBe(0);
    expect(summarizeWorkout(doc([block(true)]), exercises, 'UTC').aerobicMin).toBe(45);
  });

  it('splits strength and aerobic minutes and flags hard leg work', () => {
    const squat = bySlug('barbell-squat').id;
    const s = summarizeWorkout(
      doc(
        [
          {
            id: crypto.randomUUID(),
            position: 0,
            kind: 'straight',
            title: null,
            prescription: null,
            result: null,
            notes: null,
            sets: [set(squat, true, { weightKg: 100, reps: 5 })],
          },
        ],
        8,
      ),
      exercises,
      'UTC',
    );
    expect(s).toMatchObject({
      strengthMin: 60,
      aerobicMin: 0,
      load: 480,
      intensity: 'hard',
      hardLegs: true,
    });
  });
});
