// Population comparison on Progress (docs/product/features/analytics.md#population-comparison,
// ADR-0012). The distribution is drawn from published percentile points: each bar is the share of
// people between two points. Neutral bars = everyone; glacier = people the athlete is fitter than.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../lib/api.ts';
import { fmtDay, todayLocal } from '../lib/format.ts';
import type { ComparisonMetric, PopulationComparison } from '../lib/types.ts';
import { Button, Card, ErrorNote, inputClass } from './ui.tsx';

const W = 320;
const H = 96;
const PAD_X = 8;
const AXIS_Y = H - 18;

/** 1st, 2nd, 3rd, 2.5th, 50th … (published percentiles include 2.5 and 97.5). */
const ordinal = (n: number) => {
  const v = Math.round(n * 10) / 10;
  if (!Number.isInteger(v)) return `${v}th`;
  const teen = v % 100 >= 11 && v % 100 <= 13;
  const suffix = teen
    ? 'th'
    : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[v % 10] ?? 'th');
  return `${v}${suffix}`;
};

function basisText(v: NonNullable<ComparisonMetric['value']>) {
  switch (v.basis) {
    case 'run':
      return `Estimated from your ${v.detail} run on ${fmtDay(v.day)}`;
    case 'check_ins':
      return `Median of your check-ins (${v.detail?.replace('median of ', '')})`;
    default:
      return `From your ${v.basis} on ${fmtDay(v.day)}`;
  }
}

function Distribution({ m }: { m: ComparisonMetric }) {
  const own = m.value?.value ?? null;
  const lo = Math.min(m.bins[0]!.from, own ?? Infinity);
  const hi = Math.max(m.bins.at(-1)!.to, own ?? -Infinity);
  const span = hi - lo || 1;
  const x = (v: number) => PAD_X + ((v - lo) / span) * (W - 2 * PAD_X);
  const maxD = Math.max(...m.bins.map((b) => b.density));
  const barH = (d: number) => (d / maxD) * (AXIS_Y - 14);
  // Fitter-than side: below the athlete's value for lower-is-better, above it otherwise.
  const beaten = (from: number, to: number) =>
    own == null ? null : m.higherIsBetter ? [from, Math.min(to, own)] : [Math.max(from, own), to];
  const median = m.norms!.values[m.norms!.percentiles.indexOf(50)]!;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" aria-hidden>
      {m.bins.map((b, i) => {
        const h = barH(b.density);
        const part = beaten(b.from, b.to);
        return (
          <g key={i}>
            <rect
              x={x(b.from) + 0.5}
              y={AXIS_Y - h}
              width={Math.max(0, x(b.to) - x(b.from) - 1)}
              height={h}
              rx={2}
              fill="var(--ink-3)"
              opacity={0.55}
            />
            {part && part[1]! > part[0]! && (
              <rect
                x={x(part[0]!) + 0.5}
                y={AXIS_Y - h}
                width={Math.max(0, x(part[1]!) - x(part[0]!) - 1)}
                height={h}
                rx={2}
                fill="var(--chart-glacier)"
              />
            )}
          </g>
        );
      })}
      <line x1={PAD_X} x2={W - PAD_X} y1={AXIS_Y} y2={AXIS_Y} stroke="var(--line)" />
      <line x1={x(median)} x2={x(median)} y1={AXIS_Y} y2={AXIS_Y + 4} stroke="var(--ink-3)" />
      <text x={x(median)} y={H - 2} textAnchor="middle" fontSize="11" fill="var(--ink-3)">
        median {Math.round(median * 10) / 10}
      </text>
      <text x={PAD_X} y={H - 2} fontSize="11" fill="var(--ink-3)">
        {Math.round(lo)}
      </text>
      <text x={W - PAD_X} y={H - 2} textAnchor="end" fontSize="11" fill="var(--ink-3)">
        {Math.round(hi)}
      </text>
      {own != null && (
        <g>
          <line x1={x(own)} x2={x(own)} y1={8} y2={AXIS_Y} stroke="var(--ink)" strokeWidth={2} />
          <text
            x={Math.min(Math.max(x(own), 16), W - 16)}
            y={7}
            textAnchor="middle"
            fontSize="11"
            fontWeight="600"
            fill="var(--ink)"
          >
            You
          </text>
        </g>
      )}
    </svg>
  );
}

function Vo2Entry() {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const value = Number(text.replace(',', '.'));
  const valid = text.trim() !== '' && value >= 10 && value <= 95;
  const save = useMutation({
    mutationFn: () =>
      api('/api/fitness-tests', {
        method: 'PUT',
        body: { day: todayLocal(), kind: 'vo2max', value, source: 'watch' },
      }),
    onSuccess: () => {
      setText('');
      void qc.invalidateQueries({ queryKey: ['comparison'] });
    },
  });
  return (
    <form
      className="mt-2 flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) save.mutate();
      }}
    >
      <label className="flex-1">
        <span className="mb-1 block text-xs text-ink-2">VO2max from your watch (mL/kg/min)</span>
        <input
          className={`${inputClass} num`}
          inputMode="decimal"
          placeholder="e.g. 45"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <Button type="submit" variant="secondary" disabled={!valid || save.isPending}>
        Save
      </Button>
      <ErrorNote error={save.error} />
    </form>
  );
}

function MetricBlock({ m, who }: { m: ComparisonMetric; who: string }) {
  const r = m.result;
  return (
    <section
      aria-labelledby={`cmp-${m.id}`}
      className="border-t border-line pt-3 first:border-0 first:pt-0"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={`cmp-${m.id}`} className="font-semibold">
          {m.label}
        </h3>
        {m.value && (
          <p className="num">
            <span className="font-display text-2xl font-bold">
              {Math.round(m.value.value * 10) / 10}
            </span>
            <span className="ml-1 text-sm text-ink-2">{m.unit}</span>
          </p>
        )}
      </div>
      {r && (
        <p className="mt-1">
          <span className="font-display text-3xl font-bold text-blue">
            {r.outside === (m.higherIsBetter ? 'above' : 'below') ? '>' : ''}
            {Math.round(r.fitterThan)}%
          </span>{' '}
          <span className="text-ink-2">
            of {who} have a {m.higherIsBetter ? 'lower' : 'higher'}{' '}
            {m.id === 'vo2max' ? m.label : m.label.toLowerCase()} than you
          </span>
        </p>
      )}
      {m.bins.length > 0 && <Distribution m={m} />}
      {r && (
        <p className="sr-only">
          You are at the {ordinal(r.percentile)} percentile for {m.label} among {who}.
        </p>
      )}
      {m.value ? (
        <p className="mt-1 text-xs text-ink-3">{basisText(m.value)}</p>
      ) : m.id === 'vo2max' ? (
        <>
          <p className="mt-1 text-sm text-ink-2">
            Log a timed run of 1.5 km or more, or enter the VO2max your watch shows.
          </p>
          <Vo2Entry />
        </>
      ) : (
        <p className="mt-1 text-sm text-ink-2">
          Add your resting heart rate to at least 3 daily check-ins on Today.
        </p>
      )}
      {m.id === 'vo2max' && m.value && (
        <details className="mt-1 text-sm">
          <summary className="min-h-10 cursor-pointer text-ink-2">Update from your watch</summary>
          <Vo2Entry />
        </details>
      )}
      {m.norms && (
        <details className="mt-1 text-sm">
          <summary className="min-h-10 cursor-pointer text-ink-2">Show as table</summary>
          <table className="num mt-1 w-full">
            <thead>
              <tr className="text-left text-ink-3">
                <th className="font-medium">Percentile</th>
                <th className="font-medium">
                  {m.label} ({m.unit})
                </th>
              </tr>
            </thead>
            <tbody>
              {m.norms.percentiles.map((p, i) => (
                <tr key={p}>
                  <td>{ordinal(p)}</td>
                  <td>{m.norms!.values[i]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}

export function ComparisonCard() {
  const q = useQuery({
    queryKey: ['comparison'],
    queryFn: () => api<PopulationComparison>('/api/comparison'),
  });
  const c = q.data;
  if (!c) return <ErrorNote error={q.error} />;
  const needsProfile = c.missing.includes('sex') || c.missing.includes('birth_date');
  const win = c.metrics.find((m) => m.window)?.window;
  const people = c.sex === 'female' ? 'women' : 'men';
  const who = win ? `${people} aged ${win.from}–${win.to}` : people;

  return (
    <Card>
      <h2 className="font-semibold">You vs people your age</h2>
      {needsProfile ? (
        <p className="mt-1 text-sm text-ink-2">
          Add your birth date and sex in your{' '}
          <Link to="/profile/edit" className="font-semibold text-blue">
            profile
          </Link>{' '}
          to compare with people of your age (±3 years). Sex is used only for this.
        </p>
      ) : (
        <>
          <p className="text-sm text-ink-2">
            {who[0]!.toUpperCase() + who.slice(1)}
            {win?.clamped && ' (nearest ages in the data)'}
          </p>
          <div className="mt-3 space-y-4">
            {c.metrics.map((m) => (
              <MetricBlock key={m.id} m={m} who={who} />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
            <li className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block h-2.5 w-3 rounded-sm bg-[var(--chart-glacier)]"
              />
              People you're fitter than
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="inline-block h-2.5 w-3 rounded-sm bg-ink-3 opacity-55" />
              Everyone else
            </li>
          </ul>
          <details className="mt-2 text-xs text-ink-3">
            <summary className="min-h-10 cursor-pointer text-sm text-ink-2">
              Sources and caveats
            </summary>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                Estimates against estimates: your VO2max comes from a run or your watch; the
                reference values were estimated from a submaximal treadmill test.
              </li>
              <li>
                Watch resting heart rate is usually lower than the seated clinic pulse in the
                reference data, which flatters you.
              </li>
              {c.metrics.map((m) => (
                <li key={m.id}>
                  {m.label}:{' '}
                  <a
                    href={m.source.url}
                    className="text-blue underline"
                    rel="noreferrer noopener"
                    target="_blank"
                  >
                    {m.source.citation}
                  </a>{' '}
                  ({m.source.licence}). {m.source.population}.
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </Card>
  );
}
