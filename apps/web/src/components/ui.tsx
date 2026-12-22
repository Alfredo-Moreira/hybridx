import { useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-yellow text-bg active:opacity-80',
  secondary: 'bg-surface-3 text-ink active:bg-line',
  ghost: 'text-ink-2 active:bg-surface-2',
  danger: 'bg-danger text-bg active:opacity-80',
};

export function Button({
  variant = 'primary',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 font-semibold transition-[opacity,background-color] duration-[120ms] ease-(--ease) disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...rest}
    />
  );
}

/** Page header: big bold title, optional volt overline. The one loud element per screen. */
export function PageTitle({
  children,
  sub,
  overline,
}: {
  children: ReactNode;
  sub?: ReactNode;
  overline?: ReactNode;
}) {
  return (
    <header className="mb-5 pt-2">
      {overline && <p className="eyebrow mb-1 text-yellow">{overline}</p>}
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">{children}</h1>
      {sub && <p className="mt-1 text-ink-2">{sub}</p>}
    </header>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-card bg-surface p-5 ${className}`}>{children}</section>;
}

/** A small rounded tag, e.g. the active path or "Recommended". */
export function Pill({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent';
  className?: string;
}) {
  return (
    <span
      className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${tone === 'accent' ? 'bg-yellow text-bg' : 'bg-surface-3 text-ink'} ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * A progress ring (recovery %, readiness). The number sits inside; the ring is decorative and
 * `label` carries the meaning for screen readers.
 */
export function Ring({
  value,
  size = 44,
  stroke = 4,
  color = 'var(--green)',
  label,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  label: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <span
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} aria-hidden className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-3)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
        />
      </svg>
      <span aria-hidden className="absolute font-bold num" style={{ fontSize: size * 0.28 }}>
        {children ?? Math.round(v)}
      </span>
    </span>
  );
}

/** Recovery colour: mint when ready, amber when middling, danger when low. Always shown with a number. */
export function recoveryColor(pct: number): string {
  if (pct >= 60) return 'var(--green)';
  if (pct >= 34) return 'var(--amber)';
  return 'var(--danger)';
}

/** Bottom sheet built on <dialog> for focus trapping and Escape handling. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close?.();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className="mx-auto mt-auto mb-0 w-full max-w-lg rounded-t-sheet bg-surface-2 p-0 text-ink backdrop:bg-black/60"
    >
      {open && (
        <div className="max-h-[85dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold">{title}</h2>
            <Button variant="ghost" onClick={onClose} aria-label="Close" className="min-w-12">
              ✕
            </Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** 1–N segmented choice with large targets. */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-ink-2">{label}</legend>
      <div className="flex gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`min-h-12 flex-1 rounded-full text-sm font-semibold transition-colors duration-[120ms] ${value === o.value ? 'bg-yellow text-bg' : 'bg-surface-3 text-ink'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-3">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'min-h-12 w-full rounded-cell border border-line bg-surface-2 px-3 text-ink placeholder:text-ink-3';

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line p-6 text-center text-ink-2">
      <p>{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-cell border-l-4 border-danger bg-danger/15 p-3 text-sm text-ink"
    >
      {error instanceof Error ? error.message : 'Something went wrong.'}
    </p>
  );
}
