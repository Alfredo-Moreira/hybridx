// First run: pick a training path, then the few settings the recommender needs (ADR-0013).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TrainingPath, TrainingSettings, UserSettings } from '@hybridx/shared';
import { useState } from 'react';
import { Glyph } from '../components/Brand.tsx';
import { PATH_INFO, PathCard } from '../components/path.tsx';
import { Button, ErrorNote, Segmented } from '../components/ui.tsx';
import { api } from '../lib/api.ts';

type Step = 'path' | 'days' | 'length' | 'details';
const STEPS: Step[] = ['path', 'days', 'length', 'details'];

export function Onboarding({ settings }: { settings: UserSettings }) {
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>('path');
  const [path, setPath] = useState<TrainingPath | null>(null);
  const [t, setT] = useState<TrainingSettings>(settings.training);
  const patch = (p: Partial<TrainingSettings>) => setT({ ...t, ...p });
  const idx = STEPS.indexOf(step);

  const finish = useMutation({
    mutationFn: async () => {
      await api<UserSettings>('/api/settings', {
        method: 'PUT',
        body: { ...settings, training: { ...t, path: settings.training.path } },
      });
      return api<UserSettings>('/api/settings/path', { method: 'PUT', body: { path } });
    },
    onSuccess: () => qc.invalidateQueries(),
  });

  const next = () => (idx < STEPS.length - 1 ? setStep(STEPS[idx + 1]!) : finish.mutate());
  const canContinue = step !== 'path' || path != null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-3">
        {idx > 0 ? (
          <Button
            variant="ghost"
            className="-ml-3 min-w-12 px-3"
            aria-label="Back"
            onClick={() => setStep(STEPS[idx - 1]!)}
          >
            ‹
          </Button>
        ) : (
          <Glyph size={28} />
        )}
        <div
          className="flex flex-1 gap-1.5"
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={idx + 1}
        >
          {STEPS.map((s, i) => (
            <span
              key={s}
              className={`h-1.5 flex-1 rounded-full ${i <= idx ? 'bg-yellow' : 'bg-surface-3'}`}
            />
          ))}
        </div>
      </div>

      <main className="mt-8 flex-1">
        {step === 'path' && (
          <>
            <p className="eyebrow text-yellow">Welcome</p>
            <h1 className="mt-1 text-[1.75rem] leading-tight font-bold">Choose your path</h1>
            <p className="mt-2 text-ink-2">
              One is active at a time. You can switch whenever you want in Settings.
            </p>
            <div role="radiogroup" aria-label="Training path" className="mt-6 space-y-3">
              {(['hybrid', 'bodybuilding'] as const).map((p) => (
                <PathCard key={p} path={p} selected={path === p} onSelect={() => setPath(p)} />
              ))}
            </div>
          </>
        )}

        {step === 'days' && (
          <>
            <p className="eyebrow text-yellow">{path && PATH_INFO[path].name}</p>
            <h1 className="mt-1 text-[1.75rem] leading-tight font-bold">
              How many days a week do you train?
            </h1>
            <p className="mt-2 text-ink-2">
              {path === 'bodybuilding'
                ? '3 days: full body. 4: upper/lower. 5–6: push, pull, legs.'
                : 'Lifting and conditioning days together.'}
            </p>
            <div className="mt-6">
              <Segmented
                label="Training days per week"
                value={t.daysPerWeek}
                options={[3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))}
                onChange={(n) => patch({ daysPerWeek: n })}
              />
            </div>
          </>
        )}

        {step === 'length' && (
          <>
            <h1 className="text-[1.75rem] leading-tight font-bold">How long is a session?</h1>
            <p className="mt-2 text-ink-2">Accessories are dropped first when time is short.</p>
            <div className="mt-6">
              <Segmented
                label="Session length (minutes)"
                value={t.sessionMinutes}
                options={[45, 60, 75, 90].map((n) => ({ value: n, label: `${n}` }))}
                onChange={(n) => patch({ sessionMinutes: n })}
              />
            </div>
          </>
        )}

        {step === 'details' && path === 'hybrid' && (
          <>
            <h1 className="text-[1.75rem] leading-tight font-bold">What are you training for?</h1>
            <div className="mt-6 space-y-5">
              <Segmented
                label="Emphasis"
                value={t.emphasis}
                options={[
                  { value: 'strength', label: 'Strength' },
                  { value: 'balanced', label: 'Balanced' },
                  { value: 'endurance', label: 'Endurance' },
                ]}
                onChange={(e) => patch({ emphasis: e })}
              />
              <Segmented
                label="HYROX focus"
                value={t.hyroxFocus ? 'on' : 'off'}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'on', label: 'On' },
                ]}
                onChange={(v) => patch({ hyroxFocus: v === 'on' })}
              />
            </div>
          </>
        )}

        {step === 'details' && path === 'bodybuilding' && (
          <>
            <h1 className="text-[1.75rem] leading-tight font-bold">Volume and cardio</h1>
            <p className="mt-2 text-ink-2">You own the volume; the app owns the loads.</p>
            <div className="mt-6 space-y-5">
              <Segmented
                label="Working sets per exercise"
                value={t.bbSets}
                options={[2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))}
                onChange={(n) => patch({ bbSets: n })}
              />
              <Segmented
                label="Easy cardio sessions a week"
                value={t.bbCardio}
                options={[
                  { value: 0, label: 'None' },
                  { value: 1, label: '1' },
                  { value: 2, label: '2' },
                ]}
                onChange={(n) => patch({ bbCardio: n })}
              />
            </div>
          </>
        )}
      </main>

      <ErrorNote error={finish.error} />
      <Button className="mt-6 w-full" disabled={!canContinue || finish.isPending} onClick={next}>
        {idx === STEPS.length - 1 ? 'Start training' : 'Continue'}
      </Button>
    </div>
  );
}
