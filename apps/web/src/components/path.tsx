// Training path choice (ADR-0013): onboarding and Settings share these pieces.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TrainingPath, UserSettings } from '@hybridx/shared';
import { useState } from 'react';
import { api } from '../lib/api.ts';
import { IconBodybuilding, IconHybrid } from './icons.tsx';
import { Button, ErrorNote, Pill, Sheet } from './ui.tsx';

export const PATH_INFO: Record<
  TrainingPath,
  { name: string; tagline: string; points: string[]; Icon: typeof IconHybrid }
> = {
  hybrid: {
    name: 'Hybrid',
    tagline: 'Strength and endurance in one week.',
    points: [
      'Heavy lifting, intervals, Zone 2 and HYROX-style sessions',
      'Keeps hard leg days apart from hard runs',
      'For fitness, health and race prep',
    ],
    Icon: IconHybrid,
  },
  bodybuilding: {
    name: 'Bodybuilding',
    tagline: 'Build muscle with a recovery-driven split.',
    points: [
      'Push, pull, legs or upper/lower, picked by muscle recovery',
      'Hypertrophy rep ranges, you choose the sets',
      'Optional easy cardio for heart health',
    ],
    Icon: IconBodybuilding,
  },
};

/** A large selectable card for one path. Use inside a `role="radiogroup"`. */
export function PathCard({
  path,
  selected,
  current = false,
  onSelect,
}: {
  path: TrainingPath;
  selected: boolean;
  current?: boolean;
  onSelect: () => void;
}) {
  const info = PATH_INFO[path];
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`w-full rounded-card border-2 p-5 text-left transition-colors duration-[120ms] ${selected ? 'border-yellow bg-surface-2' : 'border-transparent bg-surface'}`}
    >
      <span className="flex items-start justify-between gap-3">
        <info.Icon size={40} />
        <span className="flex items-center gap-2">
          {current && <Pill>Active</Pill>}
          <span
            aria-hidden
            className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${selected ? 'bg-yellow text-bg' : 'border-2 border-line'}`}
          >
            {selected ? '✓' : ''}
          </span>
        </span>
      </span>
      <span className="mt-4 block text-2xl font-bold">{info.name}</span>
      <span className="mt-1 block text-ink-2">{info.tagline}</span>
      <ul className="mt-3 space-y-1 text-sm text-ink-2">
        {info.points.map((p) => (
          <li key={p} className="flex gap-2">
            <span aria-hidden className="text-yellow">
              •
            </span>
            {p}
          </li>
        ))}
      </ul>
    </button>
  );
}

/** Settings section: shows the active path and switches it after a confirmation. */
export function PathSwitcher({ settings }: { settings: UserSettings }) {
  const qc = useQueryClient();
  const current = settings.training.path ?? 'hybrid';
  const [pending, setPending] = useState<TrainingPath | null>(null);
  const change = useMutation({
    mutationFn: (path: TrainingPath) =>
      api<UserSettings>('/api/settings/path', { method: 'PUT', body: { path } }),
    onSuccess: () => {
      setPending(null);
      void qc.invalidateQueries();
    },
  });
  return (
    <section aria-labelledby="path-title" className="space-y-3">
      <div>
        <h2 id="path-title" className="text-xl font-bold">
          Training path
        </h2>
        <p className="text-sm text-ink-2">
          One path is active at a time. Switch whenever you like; your history stays.
          {settings.training.pathSince && ` Active since ${settings.training.pathSince}.`}
        </p>
      </div>
      <div role="radiogroup" aria-label="Training path" className="space-y-3">
        {(['hybrid', 'bodybuilding'] as const).map((p) => (
          <PathCard
            key={p}
            path={p}
            selected={p === current}
            current={p === current}
            onSelect={() => p !== current && setPending(p)}
          />
        ))}
      </div>
      <Sheet
        open={pending != null}
        onClose={() => setPending(null)}
        title={pending ? `Switch to ${PATH_INFO[pending].name}?` : 'Switch path'}
      >
        <p className="text-ink-2">
          Suggestions follow the {pending ? PATH_INFO[pending].name.toLowerCase() : ''} path from
          today. Your current plan stops being active; every logged workout, PR and estimated max
          stays, and loads carry over through your e1RMs.
        </p>
        <ErrorNote error={change.error} />
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setPending(null)}>
            Cancel
          </Button>
          <Button
            className="flex-1"
            disabled={change.isPending}
            onClick={() => pending && change.mutate(pending)}
          >
            Switch
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
