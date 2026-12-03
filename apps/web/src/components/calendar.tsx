// Month calendar for picking a plan's first day (docs/product/features/recommender.md#plan-tab).
// Monday-first, like the weekly template. One tab stop: arrow keys move the focus, Page Up/Down
// change the month, Enter or Space picks. The block the pick would create is shaded, with its
// deload week in glacier, so the athlete sees what they are choosing.
import { addDays, daysBetween, startOfWeek } from '@hybridx/domain';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

const WEEKDAY_HEADERS = [
  ['Mo', 'Monday'],
  ['Tu', 'Tuesday'],
  ['We', 'Wednesday'],
  ['Th', 'Thursday'],
  ['Fr', 'Friday'],
  ['Sa', 'Saturday'],
  ['Su', 'Sunday'],
] as const;

const monthOf = (day: string) => day.slice(0, 7);

function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

const monthLabel = (month: string) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

const longDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });

const clamp = (day: string, min: string, max: string) => (day < min ? min : day > max ? max : day);

/** The weeks (Monday-first) that cover a month. */
function monthGrid(month: string): string[][] {
  const first = `${month}-01`;
  const rows: string[][] = [];
  for (let start = startOfWeek(first); monthOf(start) <= month; start = addDays(start, 7)) {
    rows.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
    if (monthOf(addDays(start, 7)) > month) break;
  }
  return rows;
}

export function StartDateCalendar({
  value,
  onChange,
  min,
  max,
  today,
  weeks,
  deloadEvery,
}: {
  value: string;
  onChange: (day: string) => void;
  min: string;
  max: string;
  today: string;
  /** Length of the block the pick creates, to shade it. */
  weeks: number;
  deloadEvery: number;
}) {
  const [month, setMonth] = useState(monthOf(value));
  const [focus, setFocus] = useState(value);
  const grid = useRef<HTMLTableElement>(null);
  const moved = useRef(false);

  // A pick from outside (the quick-pick chips) brings its month into view. Adjusted during
  // render, not in an effect (react.dev/learn/you-might-not-need-an-effect).
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setMonth(monthOf(value));
    setFocus(value);
  }

  // After a keyboard move, put the browser focus on the new day (it may be in another month).
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus, month]);

  const moveTo = (day: string) => {
    const next = clamp(day, min, max);
    moved.current = true;
    setFocus(next);
    setMonth(monthOf(next));
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (e.key in step) moveTo(addDays(focus, step[e.key]!));
    else if (e.key === 'Home') moveTo(startOfWeek(focus));
    else if (e.key === 'End') moveTo(addDays(startOfWeek(focus), 6));
    else if (e.key === 'PageUp') moveTo(`${shiftMonth(monthOf(focus), -1)}${focus.slice(7)}`);
    else if (e.key === 'PageDown') moveTo(`${shiftMonth(monthOf(focus), 1)}${focus.slice(7)}`);
    else return;
    e.preventDefault();
  };

  const canPrev = shiftMonth(month, -1) >= monthOf(min);
  const canNext = shiftMonth(month, 1) <= monthOf(max);
  // The focused day must be in view, or the grid has no tab stop.
  const tabStop = monthOf(focus) === month ? focus : clamp(`${month}-01`, min, max);

  return (
    <div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          className="min-h-11 min-w-11 rounded-xl text-xl text-ink-2 disabled:opacity-30"
          aria-label="Previous month"
          disabled={!canPrev}
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          ‹
        </button>
        <p id="cal-month" className="font-semibold" aria-live="polite">
          {monthLabel(month)}
        </p>
        <button
          type="button"
          className="min-h-11 min-w-11 rounded-xl text-xl text-ink-2 disabled:opacity-30"
          aria-label="Next month"
          disabled={!canNext}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          ›
        </button>
      </div>
      <table
        ref={grid}
        className="num mt-1 w-full table-fixed text-center"
        aria-labelledby="cal-month"
      >
        <thead>
          <tr>
            {WEEKDAY_HEADERS.map(([short, full]) => (
              <th
                key={full}
                scope="col"
                abbr={full}
                className="pb-1 text-xs font-medium text-ink-3"
              >
                {short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month).map((row) => (
            <tr key={row[0]}>
              {row.map((day) => {
                if (monthOf(day) !== month) return <td key={day} />;
                const offset = daysBetween(value, day);
                const inBlock = offset >= 0 && offset < weeks * 7;
                const deload = inBlock && Math.floor(offset / 7) + 1 === deloadEvery;
                const selected = day === value;
                const disabled = day < min || day > max;
                return (
                  <td key={day} className="p-0.5">
                    <button
                      type="button"
                      data-day={day}
                      tabIndex={day === tabStop ? 0 : -1}
                      disabled={disabled}
                      aria-pressed={selected}
                      aria-label={`${longDay(day)}${day === today ? ', today' : ''}${deload && !selected ? ', deload week' : ''}`}
                      onClick={() => {
                        setFocus(day);
                        onChange(day);
                      }}
                      onKeyDown={onKey}
                      className={[
                        'flex min-h-10 w-full items-center justify-center rounded-lg text-sm',
                        selected
                          ? 'bg-ink font-bold text-bg'
                          : deload
                            ? 'bg-surface-2 font-semibold text-blue'
                            : inBlock
                              ? 'bg-surface-2 text-ink'
                              : 'text-ink-2',
                        day === today && !selected ? 'ring-1 ring-ink-3 ring-inset' : '',
                        disabled ? 'opacity-30' : '',
                      ].join(' ')}
                    >
                      {Number(day.slice(8))}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
