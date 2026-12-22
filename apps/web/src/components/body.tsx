// Bodyweight chart and progress-photo timeline for the Progress tab
// (docs/product/features/profile-and-body.md). Charts follow the dataviz rules: one axis, thin
// marks, a legend for 2+ series, a table view; colours are brand tokens (docs/brand/identity.md).
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api.ts';
import { RANGES, dayMs, rangeDays, rangeStart, rangeStats, weightOn } from '../lib/body.ts';
import type { Range } from '../lib/body.ts';
import { fmtDay, fmtWeight, fmtWeightChange, weightUnit } from '../lib/format.ts';
import type {
  BodyweightTrend,
  PhotoPose,
  ProgressPhoto,
  UserSettings,
  WeighIn,
} from '../lib/types.ts';
import { PhotoThumb } from './photos.tsx';
import { Button, Card, Segmented, Sheet } from './ui.tsx';

type Units = UserSettings['unitSystem'];

const AXIS = { stroke: 'var(--ink-3)', fontSize: 12 };
const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Evenly spaced date ticks (4 or fewer) across the range. */
function ticks(from: number, to: number): number[] {
  const n = 4;
  return Array.from({ length: n }, (_, i) => Math.round(from + ((to - from) * i) / (n - 1)));
}

function useWeighIns(days: number) {
  return useQuery({
    queryKey: ['weigh-ins', days],
    queryFn: () => api<BodyweightTrend>(`/api/weigh-ins?days=${days}`),
  });
}

function usePhotos() {
  return useQuery({
    queryKey: ['photos', 'all'],
    queryFn: () => api<ProgressPhoto[]>('/api/photos'),
  });
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <p className="text-xs text-ink-2">{label}</p>
      <p className="num font-display text-xl font-bold">{value}</p>
      {sub && <p className="text-xs text-ink-3">{sub}</p>}
    </div>
  );
}

export function BodyweightChartCard({ units }: { units: Units }) {
  const [range, setRange] = useState<Range>('3m');
  const q = useWeighIns(rangeDays(range));
  const photos = usePhotos();
  const u = weightUnit(units);
  const d = q.data;

  if (!d) return null;
  const start = rangeStart(d.today, range, d.entries);
  const entries = d.entries.filter((e) => e.day >= start);
  const stats = rangeStats(entries);
  const from = dayMs(start);
  const to = dayMs(d.today);
  const rows = entries.map((e) => ({
    t: dayMs(e.day),
    day: e.day,
    weight: Number(fmtWeight(e.weightKg, units)),
    avg: Number(fmtWeight(e.avg7, units)),
  }));
  const photoDays = [
    ...new Set((photos.data ?? []).map((p) => p.takenOn).filter((day) => day >= start)),
  ];

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Bodyweight</h2>
        {stats && (
          <p className="num">
            <span className="font-display text-3xl font-bold">
              {fmtWeight(stats.latest.weightKg, units)}
            </span>
            <span className="ml-1 text-ink-2">{u}</span>
          </p>
        )}
      </div>

      {!d.latest ? (
        <p className="mt-1 text-sm text-ink-2">
          No weigh-ins yet. Add one on the{' '}
          <Link to="/log" className="font-semibold text-blue">
            Log
          </Link>{' '}
          tab.
        </p>
      ) : (
        <>
          <div className="mt-3">
            <Segmented
              label="Range"
              value={range}
              options={RANGES.map((r) => ({ value: r.value, label: r.label }))}
              onChange={setRange}
            />
          </div>

          {stats ? (
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Stat label="Change" value={fmtWeightChange(stats.changeKg, units)} />
              <Stat
                label="Low"
                value={`${fmtWeight(stats.low.weightKg, units)}`}
                sub={fmtDay(stats.low.day)}
              />
              <Stat
                label="High"
                value={`${fmtWeight(stats.high.weightKg, units)}`}
                sub={fmtDay(stats.high.day)}
              />
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-2">No weigh-ins in this range.</p>
          )}

          {rows.length > 1 && (
            <>
              <div
                className="mt-3 h-52"
                role="img"
                aria-label={`Bodyweight from ${fmtDay(start)} to ${fmtDay(d.today)}, ${rows.length} weigh-ins. Values in the table below.`}
              >
                <ResponsiveContainer>
                  <ComposedChart
                    data={rows}
                    margin={{ left: -16, right: 8, top: 8 }}
                    accessibilityLayer={false}
                  >
                    <defs>
                      <linearGradient id="bw-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--chart-ink)" stopOpacity={0.18} />
                        <stop offset="100%" stopColor="var(--chart-ink)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--line)" />
                    <XAxis
                      dataKey="t"
                      type="number"
                      scale="time"
                      domain={[from, to]}
                      ticks={ticks(from, to)}
                      tickFormatter={shortDate}
                      {...AXIS}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      {...AXIS}
                      tickLine={false}
                      axisLine={false}
                      // Even 2-unit steps with a unit of headroom (e.g. 80, 82 … 88).
                      domain={[
                        (min: number) => Math.floor((min - 1) / 2) * 2,
                        (max: number) => Math.ceil((max + 1) / 2) * 2,
                      ]}
                      tickCount={5}
                      allowDecimals={false}
                      width={44}
                    />
                    {photoDays.map((day) => (
                      <ReferenceLine
                        key={day}
                        x={dayMs(day)}
                        stroke="var(--ink-3)"
                        strokeDasharray="2 4"
                      />
                    ))}
                    <Tooltip
                      cursor={{ stroke: 'var(--ink-3)' }}
                      content={({ active, payload }) => {
                        const r = active ? (payload?.[0]?.payload as (typeof rows)[number]) : null;
                        if (!r) return null;
                        return (
                          <div className="rounded-cell border border-line bg-surface px-3 py-2 text-sm">
                            <p className="text-ink-2">{fmtDay(r.day)}</p>
                            <p className="num font-semibold">
                              {r.weight} {u}
                            </p>
                            <p className="num text-ink-2">
                              7-day average {r.avg} {u}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="avg"
                      stroke="none"
                      fill="url(#bw-fill)"
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="avg"
                      name="7-day average"
                      stroke="var(--chart-ink)"
                      strokeWidth={2}
                      dot={false}
                      activeDot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      dataKey="weight"
                      name="Weigh-in"
                      stroke="transparent"
                      dot={{ r: 4, fill: 'var(--ink-3)', stroke: 'var(--surface)', strokeWidth: 2 }}
                      activeDot={{
                        r: 6,
                        fill: 'var(--ink)',
                        stroke: 'var(--surface)',
                        strokeWidth: 2,
                      }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
                <li className="flex items-center gap-1.5">
                  <span aria-hidden className="inline-block h-2 w-2 rounded-full bg-ink-3" />
                  Weigh-in
                </li>
                <li className="flex items-center gap-1.5">
                  <span aria-hidden className="inline-block h-0.5 w-5 bg-ink" />
                  7-day average
                </li>
                {photoDays.length > 0 && (
                  <li className="flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className="inline-block h-3 w-0 border-l-2 border-dotted border-ink-3"
                    />
                    Photo day
                  </li>
                )}
              </ul>
              <details className="mt-2 text-sm">
                <summary className="min-h-10 cursor-pointer text-ink-2">Show as table</summary>
                <table className="num mt-2 w-full">
                  <thead>
                    <tr className="text-left text-ink-3">
                      <th className="font-medium">Day</th>
                      <th className="font-medium">Weight ({u})</th>
                      <th className="font-medium">7-day avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...rows].reverse().map((r) => (
                      <tr key={r.day}>
                        <td>{fmtDay(r.day)}</td>
                        <td>{r.weight}</td>
                        <td>{r.avg}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </>
          )}
        </>
      )}
    </Card>
  );
}

const POSES: Array<{ value: PhotoPose; label: string }> = [
  { value: 'front', label: 'Front' },
  { value: 'side', label: 'Side' },
  { value: 'back', label: 'Back' },
];

/** Every progress photo of one pose, oldest to newest, as a swipeable carousel. */
export function PhotoTimeline({ units }: { units: Units }) {
  const photos = usePhotos();
  const weights = useWeighIns(730);
  const [pose, setPose] = useState<PhotoPose>('front');
  // null = showing the newest photo (where each pose opens); a number once the athlete scrolls.
  const [index, setIndex] = useState<number | null>(null);
  const [open, setOpen] = useState<ProgressPhoto | null>(null);
  const track = useRef<HTMLUListElement>(null);

  const all = photos.data ?? [];
  const list = all
    .filter((p) => p.pose === pose)
    .sort((a, b) => a.takenOn.localeCompare(b.takenOn) || a.phase.localeCompare(b.phase));
  const entries: WeighIn[] = weights.data?.entries ?? [];

  // Open each pose at its newest photo.
  useEffect(() => {
    const el = track.current;
    if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'instant' });
  }, [pose, list.length]);

  const go = (dir: -1 | 1) => {
    const el = track.current;
    const item = el?.querySelector('li');
    if (el && item) el.scrollBy({ left: dir * (item.clientWidth + 12), behavior: 'smooth' });
  };
  const onScroll = () => {
    const el = track.current;
    const item = el?.querySelector('li');
    if (!el || !item) return;
    const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
    setIndex(atEnd ? null : Math.round(el.scrollLeft / (item.clientWidth + 12)));
  };

  if (photos.isPending) return null;
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Photos</h2>
        {list.length > 0 && (
          <p className="num text-sm text-ink-2" aria-live="polite">
            {(index ?? list.length - 1) + 1} of {list.length}
          </p>
        )}
      </div>
      {all.length === 0 ? (
        <p className="mt-1 text-sm text-ink-2">
          No photos yet. Take before photos for your block on the{' '}
          <Link to="/plan" className="font-semibold text-blue">
            Plan
          </Link>{' '}
          tab.
        </p>
      ) : (
        <>
          <div className="mt-3">
            <Segmented
              label="Pose"
              value={pose}
              options={POSES.map((p) => ({
                value: p.value,
                label: `${p.label} ${all.filter((x) => x.pose === p.value).length}`,
              }))}
              onChange={(p) => {
                setPose(p);
                setIndex(null);
              }}
            />
          </div>
          {list.length === 0 ? (
            <p className="mt-3 text-sm text-ink-2">No {pose} photos yet.</p>
          ) : (
            <div className="relative mt-3">
              <ul
                ref={track}
                onScroll={onScroll}
                aria-label={`${pose} photos, oldest to newest`}
                className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-[14%] pb-1 [scrollbar-width:none]"
              >
                {list.map((p) => {
                  const w = weightOn(entries, p.takenOn);
                  return (
                    <li key={p.id} className="w-[72%] shrink-0 snap-center">
                      <button
                        type="button"
                        className="block w-full text-left"
                        onClick={() => setOpen(p)}
                        aria-label={`Open ${p.phase} ${p.pose} photo from ${fmtDay(p.takenOn)}`}
                      >
                        <PhotoThumb photo={p} />
                        <span className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-sm">
                            <span className="block font-semibold">{fmtDay(p.takenOn)}</span>
                            <span className="text-ink-2 capitalize">{p.phase}</span>
                          </span>
                          {w && (
                            <span className="num rounded-full bg-surface-2 px-2.5 py-1 text-sm font-semibold">
                              {fmtWeight(w.weightKg, units)} {weightUnit(units)}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {list.length > 1 && (
                <div className="mt-2 flex justify-between">
                  <Button variant="secondary" onClick={() => go(-1)} aria-label="Older photo">
                    ‹ Older
                  </Button>
                  <Button variant="secondary" onClick={() => go(1)} aria-label="Newer photo">
                    Newer ›
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
      <Sheet
        open={!!open}
        onClose={() => setOpen(null)}
        title={open ? `${fmtDay(open.takenOn)} · ${open.pose}` : ''}
      >
        {open && (
          <div className="space-y-2">
            <PhotoThumb photo={open} className="aspect-auto max-h-[70dvh] object-contain" />
            <p className="text-sm text-ink-2 capitalize">
              {open.phase}
              {weightOn(entries, open.takenOn) &&
                ` · ${fmtWeight(weightOn(entries, open.takenOn)!.weightKg, units)} ${weightUnit(units)}`}
            </p>
          </div>
        )}
      </Sheet>
    </Card>
  );
}
