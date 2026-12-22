import { useState } from 'react';
import { fmtDistance, fmtDuration, fmtWeight, weightUnit } from '../lib/format.ts';
import { Sheet } from './ui.tsx';
import type { PlannedBlock, PrescriptionItem, UserSettings } from '../lib/types.ts';

/** One prescription item as a short target line, e.g. "3 × 6–8 @ 80 kg RIR 2". */
export function target(it: PrescriptionItem, units: UserSettings['unitSystem']): string {
  const parts: string[] = [];
  if (it.sets) parts.push(`${it.sets} ×`);
  if (it.repsMin)
    parts.push(
      it.repsMax && it.repsMax !== it.repsMin ? `${it.repsMin}–${it.repsMax}` : `${it.repsMin}`,
    );
  if (it.weightKg) parts.push(`@ ${fmtWeight(it.weightKg, units)} ${weightUnit(units)}`);
  if (it.distanceM) parts.push(fmtDistance(it.distanceM, units));
  if (it.durationS && !it.distanceM) {
    parts.push(
      it.durationS >= 600 && it.durationS % 60 === 0
        ? `${it.durationS / 60} min`
        : fmtDuration(it.durationS),
    );
  }
  if (it.zone) parts.push(`in zone ${it.zone}`);
  if (it.rir != null) parts.push(`RIR ${it.rir}`);
  return parts.join(' ');
}

/** "Why 80 kg today?": the inputs and guards behind one load target. */
function WhySheet({
  item,
  units,
  onClose,
}: {
  item: PrescriptionItem | null;
  units: UserSettings['unitSystem'];
  onClose: () => void;
}) {
  const title = item?.weightKg
    ? `Why ${fmtWeight(item.weightKg, units)} ${weightUnit(units)} today?`
    : 'Why this target?';
  return (
    <Sheet open={item != null} onClose={onClose} title={title}>
      {item && (
        <>
          <p className="font-semibold">{item.exerciseName}</p>
          <p className="text-sm text-ink-2 num">{target(item, units)}</p>
          <ul className="mt-4 space-y-3">
            {(item.why ?? []).map((line, i) => {
              const m = /^([A-Z0-9-]+): (.*)$/.exec(line);
              return (
                <li key={i} className="text-sm">
                  {m ? (
                    <>
                      <code className="mr-2 rounded-md bg-surface-3 px-1.5 py-0.5 text-xs font-semibold">
                        {m[1]}
                      </code>
                      <span className="text-ink-2">{m[2]}</span>
                    </>
                  ) : (
                    <span className="text-ink">{line}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Sheet>
  );
}

/** The blocks of a suggested or planned session, as cards with one row per exercise. */
export function BlockList({
  blocks,
  units,
  className = '',
}: {
  blocks: Array<Pick<PlannedBlock, 'title' | 'prescription'>>;
  units: UserSettings['unitSystem'];
  className?: string;
}) {
  const [why, setWhy] = useState<PrescriptionItem | null>(null);
  return (
    <>
      <ol className={`space-y-2 ${className}`}>
        {blocks.map((b, i) => (
          <li key={i} className="rounded-card bg-surface p-4">
            {b.prescription.items.length > 1 && <p className="eyebrow mb-2 text-ink-3">Superset</p>}
            {b.prescription.items.length === 0 && <p className="font-semibold">{b.title}</p>}
            <ul className="space-y-3">
              {b.prescription.items.map((it, j) => (
                <li key={j} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {b.prescription.items.length > 1 || !b.title ? it.exerciseName : b.title}
                    </span>
                    <span className="block text-sm text-ink-2 num">{target(it, units)}</span>
                  </span>
                  {it.why && it.why.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setWhy(it)}
                      className="min-h-10 shrink-0 rounded-full bg-surface-3 px-3 text-sm font-semibold"
                      aria-label={`Why this target for ${it.exerciseName}`}
                    >
                      Why?
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <WhySheet item={why} units={units} onClose={() => setWhy(null)} />
    </>
  );
}
