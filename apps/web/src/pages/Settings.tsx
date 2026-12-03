import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EQUIPMENT, WEEKDAYS } from '@hybridx/shared';
import type { TrainingSettings, UserSettings } from '@hybridx/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { InstallCard } from '../components/install.tsx';
import {
  Button,
  Card,
  ErrorNote,
  Field,
  PageTitle,
  Segmented,
  inputClass,
} from '../components/ui.tsx';
import { api } from '../lib/api.ts';

const DAY_LABEL: Record<string, string> = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
};

export function Settings() {
  const q = useQuery({ queryKey: ['settings'], queryFn: () => api<UserSettings>('/api/settings') });
  if (!q.data) return <p className="p-4 text-ink-2">Loading…</p>;
  return <SettingsForm initial={q.data} />;
}

function SettingsForm({ initial }: { initial: UserSettings }) {
  const qc = useQueryClient();
  const [s, setS] = useState<UserSettings>(initial);
  const save = useMutation({
    mutationFn: (next: UserSettings) =>
      api<UserSettings>('/api/settings', { method: 'PUT', body: next }),
    onSuccess: () => qc.invalidateQueries(),
  });
  const logout = useMutation({
    mutationFn: () => api('/api/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      qc.clear();
      window.location.assign('/');
    },
  });
  const t = s.training;
  const setT = (patch: Partial<TrainingSettings>) => setS({ ...s, training: { ...t, ...patch } });
  const days = WEEKDAYS.map((d) => ({ value: d, label: DAY_LABEL[d]! }));

  return (
    <div className="space-y-4">
      <Link to="/" className="inline-flex min-h-12 items-center text-ink-2">
        ‹ Today
      </Link>
      <PageTitle>Settings</PageTitle>

      <Card className="space-y-4">
        <h2 className="font-semibold">Training week</h2>
        <Segmented
          label="Training days per week"
          value={t.daysPerWeek}
          options={[3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))}
          onChange={(n) => setT({ daysPerWeek: n })}
        />
        <Segmented
          label="Rest day"
          value={t.restDay}
          options={days}
          onChange={(d) => setT({ restDay: d })}
        />
        <Segmented
          label="Long or HYROX day"
          value={t.longDay}
          options={days}
          onChange={(d) => setT({ longDay: d })}
        />
        <Segmented
          label="Emphasis"
          value={t.emphasis}
          options={[
            { value: 'strength', label: 'Strength' },
            { value: 'balanced', label: 'Balanced' },
            { value: 'endurance', label: 'Endurance' },
          ]}
          onChange={(e) => setT({ emphasis: e })}
        />
        <Segmented
          label="HYROX focus"
          value={t.hyroxFocus ? 'on' : 'off'}
          options={[
            { value: 'off', label: 'Off' },
            { value: 'on', label: 'On' },
          ]}
          onChange={(v) => setT({ hyroxFocus: v === 'on' })}
        />
        <Field label="Session length (minutes)">
          <input
            className={inputClass}
            inputMode="numeric"
            value={t.sessionMinutes}
            onChange={(e) => setT({ sessionMinutes: Number(e.target.value) || 60 })}
          />
        </Field>
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-ink-2">Equipment you have</legend>
          <div className="flex flex-wrap gap-1.5">
            {EQUIPMENT.map((eq) => {
              const on = t.equipment.includes(eq);
              return (
                <button
                  key={eq}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setT({
                      equipment: on ? t.equipment.filter((x) => x !== eq) : [...t.equipment, eq],
                    })
                  }
                  className={`min-h-10 rounded-full px-3 text-sm capitalize ${on ? 'bg-ink text-bg' : 'bg-surface-2'}`}
                >
                  {eq.replace('_', ' ')}
                </button>
              );
            })}
          </div>
        </fieldset>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Units and time</h2>
        <Segmented
          label="Units"
          value={s.unitSystem}
          options={[
            { value: 'metric', label: 'kg, km' },
            { value: 'imperial', label: 'lb, mi' },
          ]}
          onChange={(u) => setS({ ...s, unitSystem: u })}
        />
        <Field label="Timezone" hint="Days are counted in this timezone.">
          <div className="flex gap-2">
            <input
              className={inputClass}
              value={s.timezone}
              onChange={(e) => setS({ ...s, timezone: e.target.value })}
            />
            <Button
              variant="secondary"
              onClick={() =>
                setS({ ...s, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
              }
            >
              Detect
            </Button>
          </div>
        </Field>
      </Card>

      <ErrorNote error={save.error} />
      <Button className="w-full" onClick={() => save.mutate(s)} disabled={save.isPending}>
        {save.isSuccess && !save.isPending ? 'Saved' : 'Save settings'}
      </Button>

      <Card className="space-y-2">
        <h2 className="font-semibold">Plan</h2>
        <p className="text-sm text-ink-2">
          Save your settings, then build or rebuild your 4-week block on the{' '}
          <Link to="/plan" className="font-semibold text-blue">
            Plan
          </Link>{' '}
          tab.
        </p>
      </Card>

      <InstallCard />

      <Card className="space-y-2">
        <h2 className="font-semibold">Your data</h2>
        <a className="flex min-h-12 items-center font-semibold text-blue" href="/api/export.json">
          Download everything (JSON)
        </a>
        <a
          className="flex min-h-12 items-center font-semibold text-blue"
          href="/api/export/sets.csv"
        >
          Download sets (CSV)
        </a>
      </Card>

      <Button variant="ghost" className="w-full" onClick={() => logout.mutate()}>
        Sign out
      </Button>
    </div>
  );
}
