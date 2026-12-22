import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Suggestion } from '@hybridx/domain';
import { workoutDocumentSchema } from '@hybridx/shared';
import { fmtDuration, parseDuration, parseWeight, fmtWeight } from '../src/lib/format.ts';
import { flush, getLocal, saveLocal } from '../src/lib/outbox.ts';
import * as W from '../src/lib/workout.ts';

const SQUAT = '00000000-0000-7000-8000-000000000001';
const ROW = '00000000-0000-7000-8000-000000000002';

const suggestion: Suggestion = {
  date: '2026-12-07',
  sessionType: 'lower_heavy',
  title: 'Lower body: heavy',
  intensity: 'hard',
  estimatedMinutes: 55,
  rules: [],
  flags: [],
  blocks: [
    {
      kind: 'straight',
      title: 'Squat',
      role: 'main',
      prescription: {
        items: [{ exerciseId: SQUAT, sets: 3, repsMin: 5, repsMax: 8, weightKg: 100 }],
      },
    },
    {
      kind: 'intervals',
      title: '4 × 4',
      role: 'conditioning',
      prescription: {
        rounds: 4,
        workS: 240,
        restS: 180,
        items: [{ exerciseId: ROW, durationS: 240 }],
      },
    },
  ],
};

describe('workout document helpers', () => {
  it('prefills one unticked row per prescribed set and round', () => {
    const doc = W.workoutFromSuggestion(suggestion);
    expect(doc.blocks[0]!.sets).toHaveLength(3);
    expect(doc.blocks[0]!.sets[0]).toMatchObject({ weightKg: 100, reps: 5, completed: false });
    expect(doc.blocks[1]!.sets.map((s) => s.round)).toEqual([1, 2, 3, 4]);
    expect(workoutDocumentSchema.safeParse(doc).success).toBe(true);
  });

  it('adds sets copying the previous numbers and lets you log more than planned', () => {
    let doc = W.workoutFromSuggestion(suggestion);
    const b = doc.blocks[0]!;
    doc = W.updateSet(doc, b.id, b.sets[2]!.id, { weightKg: 102.5, reps: 7 });
    doc = W.addSet(doc, b.id, SQUAT);
    expect(doc.blocks[0]!.sets).toHaveLength(4);
    expect(doc.blocks[0]!.sets[3]).toMatchObject({ weightKg: 102.5, reps: 7, completed: false });
  });

  it('finishing keeps only ticked sets and stamps RPE and duration', () => {
    let doc = W.workoutFromSuggestion(suggestion, new Date('2026-12-07T07:00:00Z'));
    const b = doc.blocks[0]!;
    doc = W.toggleComplete(doc, b.id, b.sets[0]!.id);
    const done = W.finishWorkout(doc, 7, new Date('2026-12-07T08:00:00Z'));
    expect(done.blocks).toHaveLength(1);
    expect(done.blocks[0]!.sets).toHaveLength(1);
    expect(done).toMatchObject({
      sessionRpe: 7,
      durationS: 3600,
      endedAt: '2026-12-07T08:00:00.000Z',
    });
    expect(workoutDocumentSchema.safeParse(done).success).toBe(true);
  });
});

describe('format', () => {
  it('round-trips durations and weights', () => {
    expect(parseDuration('4:30')).toBe(270);
    expect(parseDuration('1:02:03')).toBe(3723);
    expect(parseDuration('45')).toBe(2700);
    expect(fmtDuration(270)).toBe('4:30');
    expect(parseWeight('225', 'imperial')).toBeCloseTo(102.06, 1);
    expect(fmtWeight(100, 'imperial')).toBe('220.5');
    expect(parseWeight('abc')).toBeNull();
  });
});

describe('outbox', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps workouts in progress on the device only', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await saveLocal(W.emptyWorkout('In progress'));
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps a finished workout locally while offline and syncs it once online, adopting the server version', async () => {
    const doc = W.finishWorkout(W.emptyWorkout('Offline test'), 5);
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetchMock);
    await saveLocal(doc);
    await flush();
    let rec = await getLocal(doc.id);
    expect(rec!.rev).toBeGreaterThan(rec!.syncedRev);

    fetchMock.mockReset().mockResolvedValue(
      new Response(JSON.stringify({ workout: { ...doc, version: 1 }, records: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await flush();
    rec = await getLocal(doc.id);
    expect(rec!.syncedRev).toBe(rec!.rev);
    expect(rec!.doc.version).toBe(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`/api/workouts/${doc.id}`);
    expect(init.method).toBe('PUT');
    expect(init.headers['x-requested-with']).toBe('hybridx');
  });

  it('on a 409 it replaces the local copy with the server one and flags the conflict', async () => {
    const doc = W.finishWorkout(W.emptyWorkout('Conflict test'), 5);
    const server = { ...doc, title: 'Edited elsewhere', version: 5 };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ title: 'conflict' }), {
          status: 409,
          headers: { 'content-type': 'application/problem+json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(server), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    await saveLocal(doc);
    await flush();
    const rec = await getLocal(doc.id);
    expect(rec!.conflict).toBe(true);
    expect(rec!.doc.title).toBe('Edited elsewhere');
  });
});

describe('effort rating ("Could you do more?")', () => {
  const start = () => {
    let doc = W.workoutFromSuggestion(suggestion);
    const block = doc.blocks[0]!;
    for (const s of block.sets) doc = W.toggleComplete(doc, block.id, s.id);
    return { doc, blockId: block.id };
  };

  it('Ideal sets RIR 2 on every completed working set', () => {
    const { doc, blockId } = start();
    const next = W.rateEffort(doc, blockId, SQUAT, 'ideal');
    const b = next.blocks[0]!;
    expect(b.sets.filter((s) => s.setType !== 'warmup').map((s) => s.rir)).toEqual([2, 2, 2]);
    expect(W.currentEffort(b, SQUAT)).toBe('ideal');
  });

  it('Hard marks only the last set as failure; re-rating replaces it', () => {
    const { doc, blockId } = start();
    const hard = W.rateEffort(doc, blockId, SQUAT, 'hard');
    expect(hard.blocks[0]!.sets.map((s) => s.rir)).toEqual([1, 1, 0]);
    expect(W.currentEffort(hard.blocks[0]!, SQUAT)).toBe('hard');
    const easy = W.rateEffort(hard, blockId, SQUAT, 'easy');
    expect(easy.blocks[0]!.sets.map((s) => s.rir)).toEqual([3, 3, 3]);
  });

  it('leaves sets with a logged RPE and unfinished sets alone', () => {
    const started = start();
    const blockId = started.blockId;
    let doc = started.doc;
    const [first, , third] = doc.blocks[0]!.sets;
    doc = W.updateSet(doc, blockId, first!.id, { rpe: 8 });
    doc = W.toggleComplete(doc, blockId, third!.id);
    const next = W.rateEffort(doc, blockId, SQUAT, 'ideal');
    expect(next.blocks[0]!.sets.map((s) => s.rir)).toEqual([null, 2, null]);
  });
});
