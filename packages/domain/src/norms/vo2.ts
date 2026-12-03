// VO2max from a race-pace effort: Daniels & Gilbert (1979) "VDOT". Pure, no I/O.

/**
 * VDOT for a continuous run of `distanceM` metres in `durationS` seconds. Valid for efforts of
 * roughly 5 minutes to a few hours; callers pass only runs ≥ 1.5 km and ≥ 5 min.
 */
export function vdot(distanceM: number, durationS: number): number {
  const t = durationS / 60;
  const v = distanceM / t; // metres per minute
  const vo2 = -4.6 + 0.182258 * v + 0.000104 * v * v;
  const pctMax = 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
  return Math.round((vo2 / pctMax) * 10) / 10;
}

export const VDOT_MIN_DISTANCE_M = 1500;
export const VDOT_MIN_DURATION_S = 300;
