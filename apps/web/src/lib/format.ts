const LB = 2.204_622_6;

export type Units = 'metric' | 'imperial';

/** Weight for display (stored in kg). */
export function fmtWeight(kg: number | null | undefined, units: Units = 'metric'): string {
  if (kg == null) return '';
  const v = units === 'imperial' ? kg * LB : kg;
  return `${Math.round(v * 10) / 10}`;
}

export const weightUnit = (units: Units = 'metric') => (units === 'imperial' ? 'lb' : 'kg');

/** Parse a typed weight in display units back to kg. */
export function parseWeight(text: string, units: Units = 'metric'): number | null {
  const n = Number(text.replace(',', '.'));
  if (!text.trim() || !Number.isFinite(n) || n < 0) return null;
  return units === 'imperial' ? Math.round((n / LB) * 100) / 100 : n;
}

export function fmtDuration(s: number | null | undefined): string {
  if (s == null) return '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

/** "m:ss" or "h:mm:ss" or plain minutes → seconds. */
export function parseDuration(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const parts = t.split(':').map(Number);
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) return null;
  if (parts.length === 1) return Math.round(parts[0]! * 60);
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function fmtDistance(m: number | null | undefined, units: Units = 'metric'): string {
  if (m == null) return '';
  if (units === 'imperial') return `${Math.round((m / 1609.344) * 100) / 100} mi`;
  return m >= 1000 ? `${Math.round(m / 10) / 100} km` : `${Math.round(m)} m`;
}

export function fmtDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/** Human label for a PR kind. */
export function prLabel(kind: string): string {
  if (kind === 'e1rm') return 'Estimated 1RM';
  if (kind.startsWith('rep_max_')) return `Best ${kind.slice(8)}-rep weight`;
  if (kind.startsWith('time_')) return `Fastest ${fmtDistance(Number(kind.slice(5)))}`;
  if (kind.startsWith('weight_')) return `Heaviest over ${fmtDistance(Number(kind.slice(7)))}`;
  if (kind === 'max_reps') return 'Most reps';
  if (kind === 'max_time') return 'Longest hold';
  return kind;
}

export function prValue(kind: string, value: number, units: Units = 'metric'): string {
  if (kind.startsWith('time_') || kind === 'max_time') return fmtDuration(value);
  if (kind === 'max_reps') return `${value}`;
  return `${fmtWeight(value, units)} ${weightUnit(units)}`;
}

/** Plate colour per modality (see styles.css). */
export function modalityColor(sessionType: string | null | undefined): string {
  switch (sessionType) {
    case 'lower_heavy':
    case 'upper_strength':
    case 'full_body':
    case 'bb_push':
    case 'bb_pull':
    case 'bb_legs':
    case 'bb_upper':
    case 'bb_lower':
    case 'bb_full':
      return 'var(--red)';
    case 'hyrox':
      return 'var(--yellow)';
    case 'rest':
      return 'var(--line)';
    default:
      return 'var(--blue)';
  }
}

/** Height for display (stored in metres). */
export function fmtHeight(m: number | null | undefined, units: Units = 'metric'): string {
  if (m == null) return '';
  if (units === 'metric') return `${Math.round(m * 100)} cm`;
  const inches = Math.round(m / 0.0254);
  return `${Math.floor(inches / 12)}′${inches % 12}″`;
}

/** Signed weight change, e.g. "−1.2 kg" or "+0.4 lb"; "±0" when flat. */
export function fmtWeightChange(kg: number | null | undefined, units: Units = 'metric'): string {
  if (kg == null) return '';
  const v = Number(fmtWeight(Math.abs(kg), units));
  if (v === 0) return `±0 ${weightUnit(units)}`;
  return `${kg < 0 ? '−' : '+'}${v} ${weightUnit(units)}`;
}

export function todayLocal(): string {
  return new Date().toLocaleDateString('en-CA');
}

/** Monday of the current week, local time (YYYY-MM-DD). */
export function startOfWeekLocal(now = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toLocaleDateString('en-CA');
}
