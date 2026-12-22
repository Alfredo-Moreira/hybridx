// Muscle recovery (docs/product/features/recovery.md): one ring per muscle group.
import { useQuery } from '@tanstack/react-query';
import type { MuscleGroup } from '@hybridx/shared';
import { Link } from 'react-router';
import { Card, ErrorNote, PageTitle, Ring, recoveryColor } from '../components/ui.tsx';
import { api } from '../lib/api.ts';

export interface RecoveryState {
  asOf: string;
  threshold: number;
  muscles: Array<{
    group: MuscleGroup;
    recovery: number;
    hoursSinceTrained: number | null;
    ready: boolean;
  }>;
}

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  core: 'Core',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
};

export function useRecovery() {
  return useQuery({
    queryKey: ['recovery'],
    queryFn: () => api<RecoveryState>('/api/recovery'),
  });
}

export function overallRecovery(r: RecoveryState): number {
  return Math.round(r.muscles.reduce((a, m) => a + m.recovery, 0) / r.muscles.length);
}

function since(h: number | null, recovery: number): string {
  // Under one set-equivalent (e.g. secondary work only) doesn't count as "trained".
  if (h == null) return recovery < 100 ? 'Lightly worked recently' : 'Not trained in 2 weeks';
  if (h < 1) return 'Trained just now';
  if (h < 24) return `Trained ${h} h ago`;
  const d = Math.round(h / 24);
  return `Trained ${d} day${d === 1 ? '' : 's'} ago`;
}

export function Recovery() {
  const q = useRecovery();
  return (
    <div className="space-y-4">
      <Link to="/" className="inline-flex min-h-12 items-center text-ink-2">
        ‹ Today
      </Link>
      <PageTitle overline="Recovery" sub="From your hard sets and effortful cardio.">
        Muscle recovery
      </PageTitle>
      <ErrorNote error={q.error} />
      {q.data && (
        <>
          <Card className="flex flex-col items-center py-8">
            <Ring
              value={overallRecovery(q.data)}
              size={168}
              stroke={12}
              color={recoveryColor(overallRecovery(q.data))}
              label={`${overallRecovery(q.data)}% recovered overall`}
            >
              <span className="flex flex-col items-center leading-none">
                <span className="text-5xl">{overallRecovery(q.data)}%</span>
                <span className="eyebrow mt-2 text-[0.7rem] text-ink-2">Recovered</span>
              </span>
            </Ring>
            <p className="mt-4 text-center text-sm text-ink-2">
              Muscles under {q.data.threshold}% show “Rest recommended”.
            </p>
          </Card>
          <ul className="divide-y divide-line rounded-card bg-surface">
            {[...q.data.muscles]
              .sort((a, b) => a.recovery - b.recovery)
              .map((m) => (
                <li key={m.group} className="flex items-center gap-4 px-5 py-3">
                  <span className="flex-1">
                    <span className="block font-semibold">{MUSCLE_LABEL[m.group]}</span>
                    <span className="block text-sm text-ink-2">
                      {m.ready ? since(m.hoursSinceTrained, m.recovery) : 'Rest recommended'}
                    </span>
                  </span>
                  <Ring
                    value={m.recovery}
                    color={recoveryColor(m.recovery)}
                    label={`${MUSCLE_LABEL[m.group]} ${m.recovery}% recovered`}
                  />
                </li>
              ))}
          </ul>
        </>
      )}
    </div>
  );
}
