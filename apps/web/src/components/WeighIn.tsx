import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api.ts';
import { fmtDay, fmtWeight, parseWeight, todayLocal, weightUnit } from '../lib/format.ts';
import type { BodyweightTrend, UserSettings } from '../lib/types.ts';
import { Button, Card, ErrorNote, inputClass } from './ui.tsx';

/** Today's weigh-in: one per day, saving again replaces it (docs/product/features/profile-and-body.md). */
export function WeighInCard() {
  const qc = useQueryClient();
  const day = todayLocal();
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<UserSettings>('/api/settings'),
  });
  const trend = useQuery({
    queryKey: ['weigh-ins'],
    queryFn: () => api<BodyweightTrend>('/api/weigh-ins?days=90'),
  });
  const units = settings.data?.unitSystem ?? 'metric';
  const latest = trend.data?.latest ?? null;
  const [text, setText] = useState<string | null>(null);
  const value = text ?? (latest ? fmtWeight(latest.weightKg, units) : '');
  const kg = parseWeight(value, units);
  const save = useMutation({
    mutationFn: () => api('/api/weigh-ins', { method: 'PUT', body: { day, weightKg: kg } }),
    onSuccess: () => {
      setText(null);
      void qc.invalidateQueries({ queryKey: ['weigh-ins'] });
      void qc.invalidateQueries({ queryKey: ['profile'] });
    },
  });
  const doneToday = latest?.day === day && text === null;
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Weigh-in</h2>
        {latest && (
          <p className="text-sm text-ink-2">
            {latest.day === day ? 'Today' : `Last: ${fmtDay(latest.day)}`}
          </p>
        )}
      </div>
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (kg != null) save.mutate();
        }}
      >
        <label className="flex-1">
          <span className="sr-only">Bodyweight in {weightUnit(units)}</span>
          <span className="relative block">
            <input
              className={`${inputClass} num pr-12 font-display text-2xl font-bold`}
              inputMode="decimal"
              enterKeyHint="done"
              placeholder="0.0"
              value={value}
              onChange={(e) => setText(e.target.value)}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-2"
            >
              {weightUnit(units)}
            </span>
          </span>
        </label>
        <Button type="submit" disabled={kg == null || kg < 30 || kg > 300 || save.isPending}>
          {doneToday ? 'Update' : 'Save'}
        </Button>
      </form>
      <ErrorNote error={save.error} />
      {save.isSuccess && text === null && (
        <p role="status" className="mt-2 text-sm text-green">
          Saved for today.
        </p>
      )}
    </Card>
  );
}
