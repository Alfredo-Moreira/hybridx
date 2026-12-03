import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, daysBetween, startOfWeek } from '@hybridx/domain';
import { useState } from 'react';
import { StartDateCalendar } from '../components/calendar.tsx';
import { PlanPhotos } from '../components/photos.tsx';
import { BlockList } from '../components/session.tsx';
import { Button, Card, ErrorNote, PageTitle } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { fmtDay, modalityColor, todayLocal } from '../lib/format.ts';
import type { PlannedBlock, UserSettings, WeekPlan } from '../lib/types.ts';

interface PlanDay {
  day: string;
  sessionType: string;
  title: string;
  blocks: Array<Pick<PlannedBlock, 'title' | 'prescription'>>;
  rules: string[];
}

interface ActivePlan {
  id: string;
  startDate: string;
  weeks: number;
  deloadEvery: number;
  source: 'rules' | 'assistant' | 'manual';
  days: PlanDay[];
}

interface Week {
  key: string;
  heading: string;
  sub: string;
  days: PlanDay[];
}

const BLOCK_WEEKS = 4;
/** How far ahead a block can start. */
const MAX_LEAD_DAYS = 84;

const SOURCE = {
  rules: 'Built from your settings',
  assistant: 'From your assistant',
  manual: 'Manual',
};

function DayRow({
  d,
  today,
  units,
}: {
  d: PlanDay;
  today: string;
  units: UserSettings['unitSystem'];
}) {
  const isToday = d.day === today;
  const past = d.day < today;
  const rest = d.sessionType === 'rest';
  return (
    <li>
      <details
        className={`rounded-2xl bg-surface ${isToday ? 'ring-2 ring-ink' : ''}`}
        open={isToday && !rest}
      >
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
          <span
            aria-hidden
            className="h-10 w-1.5 shrink-0 rounded-full"
            style={{ background: modalityColor(d.sessionType) }}
          />
          <span className="w-24 shrink-0 text-sm text-ink-2">{fmtDay(d.day)}</span>
          <span className={`flex-1 ${past ? 'font-medium text-ink-2' : 'font-semibold'}`}>
            {d.title}
          </span>
          {isToday && (
            <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-semibold text-bg">
              Today
            </span>
          )}
        </summary>
        {!rest && (
          <div className="px-2 pb-3">
            <BlockList blocks={d.blocks} units={units} />
            {d.rules.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-1 px-2">
                {d.rules.map((r) => (
                  <code
                    key={r}
                    className="rounded bg-surface-2 px-1.5 py-0.5 text-xs font-semibold text-ink-2"
                  >
                    {r}
                  </code>
                ))}
              </p>
            )}
          </div>
        )}
      </details>
    </li>
  );
}

export function Plan() {
  const qc = useQueryClient();
  const today = todayLocal();
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<UserSettings>('/api/settings'),
  });
  const plan = useQuery({
    queryKey: ['plan'],
    queryFn: () => api<ActivePlan | null>('/api/plans/active'),
  });
  const template = useQuery({
    queryKey: ['suggestion-week', startOfWeek(today)],
    queryFn: () => api<WeekPlan>('/api/suggestions/week'),
  });
  const nextMonday = addDays(startOfWeek(today), 7);
  const [start, setStart] = useState(nextMonday);
  const create = useMutation({
    mutationFn: () =>
      api('/api/plans/generate', {
        method: 'POST',
        body: { startDate: start, weeks: BLOCK_WEEKS },
      }),
    onSuccess: () => qc.invalidateQueries(),
  });
  const units = settings.data?.unitSystem ?? 'metric';
  const deloadEvery = settings.data?.training.deloadEvery ?? 4;
  const end = addDays(start, BLOCK_WEEKS * 7 - 1);
  const quickPicks = [
    { label: 'Today', day: today },
    { label: 'Tomorrow', day: addDays(today, 1) },
    { label: 'Next Monday', day: nextMonday },
  ];
  const p = plan.data;

  const weeks: Week[] = [];
  const coversToday = p ? p.days.some((d) => d.day === today) : false;
  if (!coversToday && template.data) {
    weeks.push({
      key: 'template',
      heading: 'This week',
      sub: 'From your weekly template',
      days: template.data.days.map((d) => ({
        day: d.date,
        sessionType: d.sessionType,
        title: d.title,
        blocks: d.blocks,
        rules: d.rules.map((r) => r.id),
      })),
    });
  }
  if (p) {
    for (let w = 0; w < p.weeks; w++) {
      const from = addDays(p.startDate, w * 7);
      const days = p.days.filter((d) => {
        const i = daysBetween(from, d.day);
        return i >= 0 && i < 7;
      });
      if (!days.length) continue;
      const deload = (w + 1) % p.deloadEvery === 0;
      weeks.push({
        key: from,
        heading: `Week ${w + 1}${deload ? ' · deload' : ''}`,
        sub: deload ? 'Less volume, same intensity' : `From ${fmtDay(from)}`,
        days,
      });
    }
  }

  return (
    <div>
      <PageTitle
        sub={
          p
            ? `${p.weeks}-week block from ${fmtDay(p.startDate)}. ${SOURCE[p.source]}.`
            : 'No block yet. Today follows your weekly template.'
        }
      >
        Plan
      </PageTitle>
      <ErrorNote error={plan.error ?? template.error} />

      <div className="space-y-6">
        {p && <PlanPhotos planId={p.id} startDate={p.startDate} />}
        {weeks.map((w) => (
          <section key={w.key} aria-labelledby={`wk-${w.key}`}>
            <h2 id={`wk-${w.key}`} className="font-semibold">
              {w.heading}
            </h2>
            <p className="mb-2 text-sm text-ink-2">{w.sub}</p>
            <ol className="space-y-2">
              {w.days.map((d) => (
                <DayRow key={d.day} d={d} today={today} units={units} />
              ))}
            </ol>
          </section>
        ))}

        <Card className="space-y-3">
          <h2 className="font-semibold">{p ? 'Rebuild the block' : 'Build a 4-week block'}</h2>
          <p className="text-sm text-ink-2">
            Pick the first day. Each day gets its weekday's session from your template, so a block
            that starts on a Wednesday opens with Wednesday's session. It uses your current settings
            and replaces the current plan. Your log is never changed.
          </p>
          <div className="flex flex-wrap gap-2">
            {quickPicks.map((q) => (
              <button
                key={q.label}
                type="button"
                aria-pressed={start === q.day}
                onClick={() => setStart(q.day)}
                className={`min-h-10 rounded-full px-3 text-sm font-semibold ${
                  start === q.day ? 'bg-ink text-bg' : 'bg-surface-2 text-ink-2'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
          <StartDateCalendar
            value={start}
            onChange={setStart}
            min={today}
            max={addDays(today, MAX_LEAD_DAYS)}
            today={today}
            weeks={BLOCK_WEEKS}
            deloadEvery={deloadEvery}
          />
          <p className="text-sm" aria-live="polite">
            <span className="font-semibold">
              {fmtDay(start)} to {fmtDay(end)}
            </span>
            <span className="text-ink-2">
              {deloadEvery <= BLOCK_WEEKS
                ? `. Week ${deloadEvery} is a deload.`
                : '. No deload in this block.'}
            </span>
          </p>
          <ErrorNote error={create.error} />
          <Button
            variant={p ? 'secondary' : 'primary'}
            className="w-full"
            onClick={() => create.mutate()}
            disabled={create.isPending}
          >
            {create.isPending ? 'Building…' : p ? 'Rebuild plan' : 'Create 4-week plan'}
          </Button>
        </Card>
      </div>
    </div>
  );
}
