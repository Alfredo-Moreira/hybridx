import { useEffect, useState } from 'react';
import type { WorkoutBlock } from '@hybridx/shared';
import { fmtDuration } from '../lib/format.ts';
import { Button } from './ui.tsx';

/** Re-render every `ms` while `active`. Timers derive from wall-clock timestamps, so they survive a locked phone. */
export function useTick(active: boolean, ms = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), ms);
    const vis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [active, ms]);
  return now;
}

const REST_KEY = 'hx.restEndsAt';

export function readRestEnd(): number | null {
  try {
    const v = Number(localStorage.getItem(REST_KEY));
    return v > Date.now() ? v : null;
  } catch {
    return null;
  }
}

export function writeRestEnd(at: number | null): void {
  try {
    if (at) localStorage.setItem(REST_KEY, String(at));
    else localStorage.removeItem(REST_KEY);
  } catch {
    // ignore: the in-memory timer still runs
  }
}

/** Fixed bar above the bottom edge while resting. */
export function RestTimer({
  endsAt,
  onChange,
}: {
  endsAt: number | null;
  onChange: (at: number | null) => void;
}) {
  const now = useTick(endsAt != null);
  const left = endsAt ? Math.max(0, Math.round((endsAt - now) / 1000)) : 0;
  useEffect(() => {
    if (endsAt && left === 0) {
      navigator.vibrate?.([200, 100, 200]);
      onChange(null);
    }
  }, [endsAt, left, onChange]);
  if (!endsAt) return null;
  return (
    <div
      role="timer"
      aria-live="off"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-ink pb-[env(safe-area-inset-bottom)] text-bg"
    >
      <div className="mx-auto flex max-w-lg items-center justify-between gap-2 px-4 py-2">
        <p>
          <span className="block text-xs opacity-70">Rest</span>
          <span className="font-display text-4xl font-bold num">{fmtDuration(left)}</span>
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => onChange((endsAt ?? Date.now()) + 30_000)}>
            +30 s
          </Button>
          <Button variant="secondary" onClick={() => onChange(null)}>
            Skip
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Clock for EMOM / AMRAP / For Time / intervals. Counts down a cap, up for For Time, and shows
 * the work/rest phase and round for intervals.
 */
export function BlockClock({
  block,
  onResult,
}: {
  block: WorkoutBlock;
  onResult: (r: NonNullable<WorkoutBlock['result']>) => void;
}) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const now = useTick(startedAt != null && stoppedAt == null);
  const p = block.prescription;
  const elapsed = startedAt ? Math.floor(((stoppedAt ?? now) - startedAt) / 1000) : 0;

  let main = fmtDuration(elapsed);
  let caption = 'Elapsed';
  if (block.kind === 'intervals' && p?.workS) {
    const cycle = p.workS + (p.restS ?? 0);
    const rounds = p.rounds ?? 1;
    const round = Math.min(rounds, Math.floor(elapsed / cycle) + 1);
    const inCycle = elapsed % cycle;
    const working = inCycle < p.workS;
    const done = elapsed >= rounds * cycle;
    main = done ? 'Done' : fmtDuration(working ? p.workS - inCycle : cycle - inCycle);
    caption = done
      ? `${rounds} rounds`
      : `${working ? 'Work' : 'Easy'}: round ${round} of ${rounds}`;
  } else if ((block.kind === 'amrap' || block.kind === 'emom') && (p?.timeCapS || p?.minutes)) {
    const cap = p.timeCapS ?? (p.minutes ?? 0) * 60;
    main = fmtDuration(Math.max(0, cap - elapsed));
    caption =
      block.kind === 'emom'
        ? `Minute ${Math.min(Math.floor(elapsed / 60) + 1, cap / 60)}`
        : 'Remaining';
  }

  const [rounds, setRounds] = useState('');
  const [reps, setReps] = useState('');

  return (
    <div className="mt-3 rounded-cell bg-surface-2 p-3">
      <div className="flex items-center justify-between">
        <p>
          <span className="block text-xs text-ink-2">{caption}</span>
          <span className="font-display text-4xl font-bold num">{main}</span>
        </p>
        {startedAt == null ? (
          <Button onClick={() => setStartedAt(Date.now())}>Start clock</Button>
        ) : stoppedAt == null ? (
          <Button
            variant="secondary"
            onClick={() => {
              const at = Date.now();
              setStoppedAt(at);
              if (
                block.kind === 'for_time' ||
                block.kind === 'intervals' ||
                block.kind === 'steady'
              )
                onResult({ timeS: Math.floor((at - startedAt) / 1000) });
            }}
          >
            Stop
          </Button>
        ) : (
          <Button
            variant="ghost"
            onClick={() => {
              setStartedAt(null);
              setStoppedAt(null);
            }}
          >
            Reset
          </Button>
        )}
      </div>
      {block.kind === 'amrap' && (
        <div className="mt-3 flex items-end gap-2">
          <label className="flex-1 text-sm text-ink-2">
            Rounds
            <input
              inputMode="numeric"
              className="mt-1 min-h-12 w-full rounded-cell border border-line bg-surface px-3 text-ink num"
              value={rounds}
              onChange={(e) => setRounds(e.target.value)}
            />
          </label>
          <label className="flex-1 text-sm text-ink-2">
            + reps
            <input
              inputMode="numeric"
              className="mt-1 min-h-12 w-full rounded-cell border border-line bg-surface px-3 text-ink num"
              value={reps}
              onChange={(e) => setReps(e.target.value)}
            />
          </label>
          <Button
            variant="secondary"
            onClick={() => onResult({ rounds: Number(rounds) || 0, reps: Number(reps) || 0 })}
          >
            Save
          </Button>
        </div>
      )}
      {block.result?.timeS != null && (
        <p className="mt-2 text-sm text-ink-2 num">Result: {fmtDuration(block.result.timeS)}</p>
      )}
      {block.result?.rounds != null && (
        <p className="mt-2 text-sm text-ink-2 num">
          Result: {block.result.rounds} rounds + {block.result.reps ?? 0} reps
        </p>
      )}
    </div>
  );
}
