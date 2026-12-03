import { fmtDistance, fmtDuration, fmtWeight, weightUnit } from '../lib/format.ts';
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

/** The blocks of a suggested or planned session, as cards. */
export function BlockList({
  blocks,
  units,
  className = '',
}: {
  blocks: Array<Pick<PlannedBlock, 'title' | 'prescription'>>;
  units: UserSettings['unitSystem'];
  className?: string;
}) {
  return (
    <ol className={`space-y-2 ${className}`}>
      {blocks.map((b, i) => (
        <li key={i} className="rounded-2xl bg-surface p-4">
          <p className="font-semibold">{b.title}</p>
          <ul className="mt-1 space-y-0.5 text-sm text-ink-2">
            {b.prescription.items.map((it, j) => (
              <li key={j} className="num">
                {b.prescription.items.length > 1 && (
                  <span className="text-ink">{it.exerciseName}: </span>
                )}
                {target(it, units)}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
