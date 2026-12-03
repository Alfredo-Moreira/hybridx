// Charts follow the dataviz rules: one axis per chart, thin marks, recessive grid, a legend
// whenever there are 2+ series, and a table view for each. Chart steps (--chart-*) are validated
// for CVD separation on the dark surface (docs/brand/identity.md#chart-steps).
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BodyweightChartCard, PhotoTimeline } from '../components/body.tsx';
import { ComparisonCard } from '../components/comparison.tsx';
import { ReviewsCard } from '../components/reviews.tsx';
import { Card, Empty, PageTitle, inputClass } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { fmtDay, fmtWeight, prLabel, prValue, weightUnit } from '../lib/format.ts';
import type { Exercise, LoadResponse, RecordRow, UserSettings, WeekSummary } from '../lib/types.ts';

const AXIS = { stroke: 'var(--ink-3)', fontSize: 12 };
const tooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--line)',
  borderRadius: 12,
  color: 'var(--ink)',
};

function Legend({ items }: { items: Array<{ color: string; label: string; dashed?: boolean }> }) {
  return (
    <ul className="mt-2 flex gap-4 text-sm text-ink-2">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block h-0.5 w-5"
            style={{
              background: i.dashed ? 'transparent' : i.color,
              borderTop: i.dashed ? `2px dashed ${i.color}` : undefined,
            }}
          />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function LoadCard() {
  const q = useQuery({
    queryKey: ['load'],
    queryFn: () => api<LoadResponse>('/api/analytics/load?days=42'),
  });
  if (!q.data) return null;
  const d = q.data;
  const weekly = d.daily.map((x) => ({
    ...x,
    label: fmtDay(x.day),
    chronicDaily: Math.round(x.chronic / 7),
    acuteDaily: Math.round(x.acute / 7),
  }));
  return (
    <Card>
      <h2 className="font-semibold">Training load</h2>
      <p className="text-sm text-ink-2 num">
        Last 7 days: {d.acute} · 4-week weekly average: {d.chronic}
        {d.acwr != null && ` · ratio ${d.acwr}`}
      </p>
      <p className="mt-1 text-xs text-ink-3">
        Session RPE × minutes. The ratio is a trend to watch, not an injury predictor.
      </p>
      <div
        className="mt-3 h-40"
        role="img"
        aria-label="Daily training load, last 6 weeks. Values in the table below."
      >
        <ResponsiveContainer>
          <BarChart data={weekly} margin={{ left: -20, right: 4 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tick={false} axisLine={false} />
            <YAxis {...AXIS} tickLine={false} axisLine={false} />
            <Tooltip
              contentStyle={tooltipStyle}
              cursor={{ fill: 'var(--surface-2)' }}
              formatter={(v) => [v, 'Load']}
            />
            <Bar dataKey="load" fill="var(--chart-glacier)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-3 text-sm font-medium">7-day vs 28-day average (per day)</p>
      <div
        className="mt-1 h-32"
        role="img"
        aria-label="Last 7 days compared with the 28-day average"
      >
        <ResponsiveContainer>
          <LineChart data={weekly} margin={{ left: -20, right: 4 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tick={false} axisLine={false} />
            <YAxis {...AXIS} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Line
              type="monotone"
              dataKey="acuteDaily"
              name="Last 7 days"
              stroke="var(--chart-ember)"
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="chronicDaily"
              name="28-day"
              stroke="var(--chart-glacier)"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <Legend
        items={[
          { color: 'var(--chart-ember)', label: 'Last 7 days' },
          { color: 'var(--chart-glacier)', label: '28-day', dashed: true },
        ]}
      />
      <details className="mt-2 text-sm">
        <summary className="min-h-10 cursor-pointer text-ink-2">Show as table</summary>
        <table className="mt-2 w-full num">
          <thead>
            <tr className="text-left text-ink-3">
              <th className="font-medium">Day</th>
              <th className="font-medium">Load</th>
              <th className="font-medium">7-day</th>
            </tr>
          </thead>
          <tbody>
            {d.daily
              .filter((x) => x.load > 0)
              .map((x) => (
                <tr key={x.day}>
                  <td>{fmtDay(x.day)}</td>
                  <td>{x.load}</td>
                  <td>{x.acute}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </Card>
  );
}

function BalanceCard() {
  const q = useQuery({
    queryKey: ['summary'],
    queryFn: () => api<WeekSummary[]>('/api/analytics/summary?weeks=4'),
  });
  if (!q.data) return null;
  const week = q.data[q.data.length - 1]!;
  const aerobic = week.easyAerobicMin + week.hardAerobicMin;
  const hardPct = aerobic ? Math.round((week.hardAerobicMin / aerobic) * 100) : 0;
  const muscles = Object.entries(week.hardSetsByMuscle)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  const max = Math.max(10, ...muscles.map((m) => m[1]));
  return (
    <Card>
      <h2 className="font-semibold">This week</h2>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className="text-xs text-ink-2">Sessions</dt>
          <dd className="font-display text-3xl font-bold num">{week.sessions}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-2">Strength min</dt>
          <dd className="font-display text-3xl font-bold num">{week.strengthMin}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-2">Aerobic min</dt>
          <dd className="font-display text-3xl font-bold num">{week.aerobicMin}</dd>
        </div>
      </dl>
      {(week.strengthMin === 0 || week.aerobicMin === 0) && week.sessions > 0 && (
        <p className="mt-2 text-sm">
          ⚠ Hybrid weeks need both:{' '}
          {week.strengthMin === 0 ? 'no strength yet' : 'no aerobic work yet'}.
        </p>
      )}

      <p className="mt-4 text-sm font-medium">Easy vs hard aerobic time (last 7 days)</p>
      {aerobic > 0 ? (
        <>
          <div
            className="mt-1 flex h-4 gap-0.5 overflow-hidden rounded-full"
            role="img"
            aria-label={`${100 - hardPct}% easy, ${hardPct}% hard`}
          >
            <div className="bg-blue" style={{ width: `${100 - hardPct}%` }} />
            <div className="bg-red" style={{ width: `${hardPct}%` }} />
          </div>
          <p className="mt-1 text-sm text-ink-2 num">
            {week.easyAerobicMin} min easy, {week.hardAerobicMin} min hard ({hardPct}%). Target:
            mostly easy, with 1–2 hard sessions.
          </p>
        </>
      ) : (
        <p className="text-sm text-ink-3">No aerobic sessions logged.</p>
      )}

      <p className="mt-4 text-sm font-medium">Hard sets per muscle (aim for about 10)</p>
      {muscles.length ? (
        <ul className="mt-2 space-y-1.5">
          {muscles.map(([m, n]) => (
            <li key={m} className="flex items-center gap-2 text-sm">
              <span className="w-28 shrink-0 capitalize text-ink-2">{m}</span>
              <span className="relative h-3 flex-1 rounded-full bg-surface-2">
                <span
                  className="absolute inset-y-0 left-0 rounded-full bg-red"
                  style={{ width: `${(n / max) * 100}%` }}
                />
                <span
                  className="absolute inset-y-[-2px] w-0.5 bg-ink-3"
                  style={{ left: `${(10 / max) * 100}%` }}
                  aria-hidden
                />
              </span>
              <span className="w-8 text-right num">{n}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-3">No strength sets logged this week.</p>
      )}
    </Card>
  );
}

function LiftCard({ units }: { units: UserSettings['unitSystem'] }) {
  const [lift, setLift] = useState('');
  const lifts = useQuery({
    queryKey: ['records'],
    queryFn: () => api<RecordRow[]>('/api/records'),
  });
  const options = [
    ...new Map(
      (lifts.data ?? [])
        .filter((r) => r.kind === 'e1rm')
        .map((r) => [r.exerciseId, r.exerciseName]),
    ).entries(),
  ];
  const current = options.some(([id]) => id === lift) ? lift : (options[0]?.[0] ?? '');
  const hist = useQuery({
    queryKey: ['history', current],
    queryFn: () =>
      api<{ exercise: Exercise; exposures: Array<{ day: string; bestE1rm: number | null }> }>(
        `/api/exercises/${current}/history`,
      ),
    enabled: current !== '',
  });
  if (!options.length) return null;
  const data = (hist.data?.exposures ?? [])
    .filter((e) => e.bestE1rm != null)
    .map((e) => ({ label: fmtDay(e.day), e1rm: Number(fmtWeight(e.bestE1rm, units)) }));
  return (
    <Card>
      <h2 className="font-semibold">Estimated 1RM</h2>
      <select
        aria-label="Lift"
        className={`${inputClass} mt-2`}
        value={current}
        onChange={(e) => setLift(e.target.value)}
      >
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <div
        className="mt-3 h-40"
        role="img"
        aria-label={`Estimated 1RM over time${data.length ? `, latest ${data[data.length - 1]!.e1rm} ${weightUnit(units)}` : ''}`}
      >
        <ResponsiveContainer>
          <LineChart data={data} margin={{ left: -16, right: 8 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" {...AXIS} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis
              {...AXIS}
              tickLine={false}
              axisLine={false}
              domain={['auto', 'auto']}
              unit={` ${weightUnit(units)}`}
              width={64}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(v) => [`${v} ${weightUnit(units)}`, 'e1RM']}
            />
            <Line
              type="monotone"
              dataKey="e1rm"
              stroke="var(--chart-ember)"
              strokeWidth={2}
              dot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function RecordsCard({ units }: { units: UserSettings['unitSystem'] }) {
  const q = useQuery({ queryKey: ['records'], queryFn: () => api<RecordRow[]>('/api/records') });
  if (!q.data?.length) return null;
  const shown = q.data
    .filter(
      (r) =>
        r.kind === 'e1rm' ||
        r.kind.startsWith('time_') ||
        r.kind.startsWith('weight_') ||
        r.kind === 'max_time',
    )
    .slice(0, 20);
  return (
    <Card>
      <h2 className="font-semibold">Records</h2>
      <ul className="mt-2 divide-y divide-line">
        {shown.map((r, i) => (
          <li key={i} className="flex justify-between gap-2 py-2 text-sm">
            <span>
              <span className="font-medium">{r.exerciseName}</span>
              <span className="block text-ink-3">{prLabel(r.kind)}</span>
            </span>
            <span className="font-display text-xl font-bold num">
              {prValue(r.kind, r.value, units)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Progress() {
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<UserSettings>('/api/settings'),
  });
  const workouts = useQuery({
    queryKey: ['workouts'],
    queryFn: () => api<unknown[]>('/api/workouts?limit=1'),
  });
  const units = settings.data?.unitSystem ?? 'metric';
  return (
    <div className="space-y-4">
      <PageTitle>Progress</PageTitle>
      <ReviewsCard />
      <ComparisonCard />
      <BodyweightChartCard units={units} />
      <PhotoTimeline units={units} />
      {workouts.data?.length === 0 ? (
        <Empty>Log a few sessions and your load, balance and records will show here.</Empty>
      ) : (
        <>
          <BalanceCard />
          <LoadCard />
          <LiftCard units={units} />
          <RecordsCard units={units} />
        </>
      )}
    </div>
  );
}
