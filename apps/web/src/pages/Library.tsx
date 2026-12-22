import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EQUIPMENT, MODALITIES, MOVEMENT_PATTERNS, TRACKING_TYPES } from '@hybridx/shared';
import type { Exercise, ExerciseInput } from '@hybridx/shared';
import { useState } from 'react';
import { Button, Card, ErrorNote, Field, PageTitle, Sheet, inputClass } from '../components/ui.tsx';
import { api } from '../lib/api.ts';

const label = (s: string) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const PATTERN_FILTERS = [
  'squat',
  'hinge',
  'lunge',
  'push_horizontal',
  'push_vertical',
  'pull_horizontal',
  'pull_vertical',
  'carry',
  'core',
  'locomotion',
] as const;

function CreateExercise({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Partial<ExerciseInput>>({
    modality: 'strength',
    movementPattern: 'squat',
    trackingType: 'weight_reps',
    equipment: [],
  });
  const create = useMutation({
    mutationFn: () => api<Exercise>('/api/exercises', { method: 'POST', body: form }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['library'] });
      onClose();
    },
  });
  const select = <K extends keyof ExerciseInput>(key: K, values: readonly string[]) => (
    <select
      className={inputClass}
      value={String(form[key] ?? '')}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
    >
      {values.map((v) => (
        <option key={v} value={v}>
          {label(v)}
        </option>
      ))}
    </select>
  );
  return (
    <Sheet open={open} onClose={onClose} title="New exercise">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <Field label="Name">
          <input
            className={inputClass}
            required
            minLength={2}
            value={form.name ?? ''}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field label="Movement pattern">{select('movementPattern', MOVEMENT_PATTERNS)}</Field>
        <Field label="Type">{select('modality', MODALITIES)}</Field>
        <Field
          label="What you log"
          hint="Weight × reps, reps only, time, distance + time, weight + distance, or calories"
        >
          {select('trackingType', TRACKING_TYPES)}
        </Field>
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-ink-2">Equipment</legend>
          <div className="flex flex-wrap gap-1.5">
            {EQUIPMENT.map((eq) => {
              const on = form.equipment?.includes(eq);
              return (
                <button
                  key={eq}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setForm({
                      ...form,
                      equipment: on
                        ? form.equipment!.filter((x) => x !== eq)
                        : [...(form.equipment ?? []), eq],
                    })
                  }
                  className={`min-h-10 rounded-full px-3 text-sm ${on ? 'bg-yellow text-bg' : 'bg-surface-2'}`}
                >
                  {label(eq)}
                </button>
              );
            })}
          </div>
        </fieldset>
        <ErrorNote error={create.error} />
        <Button type="submit" className="w-full" disabled={create.isPending}>
          Add to library
        </Button>
      </form>
    </Sheet>
  );
}

export function Library() {
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [pattern, setPattern] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<Exercise | null>(null);
  const params = new URLSearchParams({ limit: '60' });
  if (query) params.set('query', query);
  if (pattern) params.set('pattern', pattern);
  const list = useQuery({
    queryKey: ['library', query, pattern],
    queryFn: () => api<Exercise[]>(`/api/exercises?${params}`),
  });
  const review = useQuery({
    queryKey: ['library', 'review'],
    queryFn: () => api<Exercise[]>('/api/exercises?status=review'),
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'archived' }) =>
      api(`/api/exercises/${id}/status`, { method: 'POST', body: { status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['library'] }),
  });

  return (
    <div className="space-y-4">
      <PageTitle>Library</PageTitle>

      {!!review.data?.length && (
        <Card className="border-l-4 border-blue">
          <h2 className="font-semibold">Suggested by your assistant</h2>
          <ul className="mt-2 space-y-3">
            {review.data.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{e.name}</span>
                  <span className="block text-sm text-ink-3">
                    {label(e.movementPattern)}, {label(e.trackingType)}
                  </span>
                </span>
                <span className="flex gap-1">
                  <Button onClick={() => setStatus.mutate({ id: e.id, status: 'active' })}>
                    Add
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setStatus.mutate({ id: e.id, status: 'archived' })}
                  >
                    Dismiss
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <input
        className={inputClass}
        placeholder="Search 890 exercises"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search exercises"
      />
      <div
        className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1"
        role="group"
        aria-label="Filter by movement"
      >
        {PATTERN_FILTERS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={pattern === p}
            onClick={() => setPattern(pattern === p ? null : p)}
            className={`min-h-10 shrink-0 rounded-full px-3 text-sm ${pattern === p ? 'bg-yellow text-bg' : 'bg-surface text-ink'}`}
          >
            {label(p)}
          </button>
        ))}
      </div>

      <ul className="divide-y divide-line rounded-card bg-surface">
        {list.data?.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => setOpen(e)}
              className="flex min-h-14 w-full items-center justify-between gap-2 px-4 py-2 text-left"
            >
              <span className="font-medium">{e.name}</span>
              <span className="shrink-0 text-sm text-ink-3">{label(e.movementPattern)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Button variant="secondary" className="w-full" onClick={() => setCreating(true)}>
        + New exercise
      </Button>

      <CreateExercise open={creating} onClose={() => setCreating(false)} />
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''}>
        {open && (
          <div className="space-y-3 text-sm">
            <p className="text-ink-2">
              {label(open.movementPattern)} · {label(open.modality)} · logs{' '}
              {label(open.trackingType).toLowerCase()}
            </p>
            {open.primaryMuscles.length > 0 && (
              <p>
                Works: {open.primaryMuscles.join(', ')}
                {open.secondaryMuscles.length ? ` (also ${open.secondaryMuscles.join(', ')})` : ''}
              </p>
            )}
            {open.equipment.length > 0 && <p>Equipment: {open.equipment.map(label).join(', ')}</p>}
            {open.instructions.length > 0 && (
              <ol className="list-decimal space-y-1 pl-5">
                {open.instructions.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ol>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
