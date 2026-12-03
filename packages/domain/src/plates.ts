export const DEFAULT_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export interface PlateLoad {
  /** Plates for ONE side of the bar, heaviest first. */
  perSide: number[];
  /** Load actually achieved (may be below the target when it can't be made exactly). */
  totalKg: number;
}

export function platesFor(
  targetKg: number,
  barKg = 20,
  plates: readonly number[] = DEFAULT_PLATES_KG,
): PlateLoad {
  let remaining = Math.max(0, (targetKg - barKg) / 2);
  const perSide: number[] = [];
  for (const p of [...plates].sort((a, b) => b - a)) {
    while (remaining + 1e-9 >= p) {
      perSide.push(p);
      remaining -= p;
    }
  }
  const side = perSide.reduce((a, b) => a + b, 0);
  return { perSide, totalKg: Math.max(barKg, barKg + side * 2) };
}

/** Warm-up ramp for the first heavy lift: 40/60/80 % × 5/3/1, rounded to 2.5 kg, at least the bar. */
export function warmupSets(
  workingKg: number,
  barKg = 20,
): Array<{ weightKg: number; reps: number }> {
  const steps: Array<[number, number]> = [
    [0.4, 5],
    [0.6, 3],
    [0.8, 1],
  ];
  const out: Array<{ weightKg: number; reps: number }> = [];
  for (const [pct, reps] of steps) {
    const w = Math.max(barKg, Math.round((workingKg * pct) / 2.5) * 2.5);
    if (w >= workingKg) continue;
    if (out.length && out[out.length - 1]!.weightKg === w) continue;
    out.push({ weightKg: w, reps });
  }
  return out;
}
