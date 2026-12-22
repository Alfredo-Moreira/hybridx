import type { Exposure } from '@hybridx/domain';
import type { SetLog, SetType, TrackingType } from '@hybridx/shared';
import { useState } from 'react';
import {
  fmtDistance,
  fmtDuration,
  fmtWeight,
  parseDuration,
  parseWeight,
  weightUnit,
} from '../lib/format.ts';
import type { Units } from '../lib/format.ts';

export const SET_TYPES_UI: Array<{ value: SetType; label: string }> = [
  { value: 'working', label: 'Working' },
  { value: 'warmup', label: 'Warm-up' },
  { value: 'drop', label: 'Drop' },
  { value: 'failure', label: 'To failure' },
];
const TYPE_LABEL: Record<SetType, string> = { working: '', warmup: 'W', drop: 'D', failure: 'F' };

/** A numeric cell that keeps the raw text while typing and commits on blur. */
function Cell({
  label,
  value,
  onCommit,
  inputMode = 'decimal',
  placeholder,
  width = 'w-[3.75rem]',
}: {
  label: string;
  value: string;
  onCommit: (text: string) => void;
  inputMode?: 'decimal' | 'numeric' | 'text';
  placeholder?: string;
  width?: string;
}) {
  // While focused, show what's being typed; otherwise show the stored value.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      inputMode={inputMode}
      className={`${width} min-h-12 rounded-lg border border-line bg-surface px-2 text-center text-lg font-semibold text-ink num placeholder:font-normal placeholder:text-ink-3`}
      value={draft ?? value}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== value) onCommit(draft);
        setDraft(null);
      }}
      onFocus={(e) => {
        setDraft(value);
        e.target.select();
      }}
    />
  );
}

export function previousText(
  prev: Exposure['sets'][number] | undefined,
  tracking: TrackingType,
  units: Units,
): string {
  if (!prev) return '–';
  switch (tracking) {
    case 'weight_reps':
      return prev.weightKg != null
        ? `${fmtWeight(prev.weightKg, units)} × ${prev.reps ?? '–'}`
        : `${prev.reps ?? '–'}`;
    case 'reps':
      return `${prev.reps ?? '–'}`;
    case 'time':
      return fmtDuration(prev.durationS);
    case 'distance_time':
      return (
        [fmtDistance(prev.distanceM, units), fmtDuration(prev.durationS)]
          .filter(Boolean)
          .join(' ') || '–'
      );
    case 'weight_distance':
      return `${fmtWeight(prev.weightKg, units)} · ${fmtDistance(prev.distanceM, units)}`;
    default:
      return '–';
  }
}

export function SetRow({
  set,
  index,
  tracking,
  units,
  prev,
  onChange,
  onToggle,
  onOptions,
}: {
  set: SetLog;
  index: number;
  tracking: TrackingType;
  units: Units;
  prev?: Exposure['sets'][number];
  onChange: (patch: Partial<SetLog>) => void;
  onToggle: () => void;
  /** Opens set options (type, delete). */
  onOptions: () => void;
}) {
  const label = TYPE_LABEL[set.setType] || String(index + 1);
  const copyPrev = () =>
    prev &&
    onChange({
      weightKg: prev.weightKg,
      reps: prev.reps,
      distanceM: prev.distanceM ?? null,
      durationS: prev.durationS ?? null,
    });
  const wu = weightUnit(units);

  return (
    <li
      className={`flex items-center gap-1.5 rounded-cell py-1 ${set.completed ? 'bg-green/10' : ''}`}
    >
      <button
        type="button"
        onClick={onOptions}
        className="min-h-12 w-9 rounded-lg font-display text-lg font-bold text-ink-2"
        aria-label={`Set ${index + 1} (${set.setType}). Options`}
      >
        {label}
      </button>
      <button
        type="button"
        onClick={copyPrev}
        disabled={!prev}
        className="min-h-12 flex-1 truncate rounded-lg px-1 text-left text-sm text-ink-2 num"
        aria-label={
          prev
            ? `Previous: ${previousText(prev, tracking, units)}. Tap to copy.`
            : 'No previous set'
        }
      >
        {previousText(prev, tracking, units)}
      </button>

      {(tracking === 'weight_reps' || tracking === 'weight_distance') && (
        <Cell
          label={`Weight (${wu})`}
          placeholder={wu}
          value={fmtWeight(set.weightKg, units)}
          onCommit={(t) => onChange({ weightKg: parseWeight(t, units) })}
        />
      )}
      {(tracking === 'weight_reps' || tracking === 'reps') && (
        <Cell
          label="Reps"
          placeholder="reps"
          inputMode="numeric"
          width="w-14"
          value={set.reps?.toString() ?? ''}
          onCommit={(t) => onChange({ reps: t ? Math.max(0, Math.round(Number(t))) || 0 : null })}
        />
      )}
      {(tracking === 'distance_time' || tracking === 'weight_distance') && (
        <Cell
          label="Distance (m)"
          placeholder="m"
          inputMode="numeric"
          value={set.distanceM?.toString() ?? ''}
          onCommit={(t) => onChange({ distanceM: t ? Number(t) || null : null })}
        />
      )}
      {(tracking === 'distance_time' || tracking === 'time' || tracking === 'calories') && (
        <Cell
          label="Time (m:ss)"
          placeholder="m:ss"
          inputMode="text"
          width="w-20"
          value={set.durationS != null ? fmtDuration(set.durationS) : ''}
          onCommit={(t) => onChange({ durationS: parseDuration(t) })}
        />
      )}
      {tracking === 'calories' && (
        <Cell
          label="Calories"
          placeholder="cal"
          inputMode="numeric"
          width="w-14"
          value={set.calories?.toString() ?? ''}
          onCommit={(t) => onChange({ calories: t ? Math.round(Number(t)) || null : null })}
        />
      )}
      {tracking === 'weight_reps' && (
        <Cell
          label="Reps in reserve"
          placeholder="RIR"
          inputMode="numeric"
          width="w-11"
          value={set.rir?.toString() ?? ''}
          onCommit={(t) =>
            onChange({ rir: t ? Math.min(10, Math.max(0, Math.round(Number(t)))) : null })
          }
        />
      )}

      <button
        type="button"
        onClick={onToggle}
        aria-pressed={set.completed}
        aria-label={set.completed ? 'Completed. Tap to undo.' : 'Mark set done'}
        className={`min-h-12 w-12 rounded-lg text-xl font-bold ${set.completed ? 'bg-green text-bg' : 'bg-surface-2 text-ink-3'}`}
      >
        ✓
      </button>
    </li>
  );
}
