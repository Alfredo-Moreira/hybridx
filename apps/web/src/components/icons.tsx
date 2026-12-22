// Filled 24 px icons for the tab bar and actions. Simple geometric shapes, one style; always
// decorative (aria-hidden) and next to a text label (docs/brand/identity.md#iconography).
import type { ReactNode } from 'react';

function Svg({ children, size = 24 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** A loaded bar: Today / Train. */
export function IconTrain({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="2" y="8" width="3" height="8" rx="1" />
      <rect x="5.5" y="6" width="3" height="12" rx="1" />
      <rect x="15.5" y="6" width="3" height="12" rx="1" />
      <rect x="19" y="8" width="3" height="8" rx="1" />
      <rect x="8.5" y="10.75" width="7" height="2.5" rx="1" />
    </Svg>
  );
}

export function IconPlan({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M7 2.5a1 1 0 0 1 1 1V5h8V3.5a1 1 0 1 1 2 0V5h1a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h1V3.5a1 1 0 0 1 1-1ZM4 10v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9H4Zm3 2.5h3v3H7v-3Z" />
    </Svg>
  );
}

export function IconPlus({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 5a1.25 1.25 0 0 0-1.25 1.25v2.5h-2.5a1.25 1.25 0 0 0 0 2.5h2.5v2.5a1.25 1.25 0 0 0 2.5 0v-2.5h2.5a1.25 1.25 0 0 0 0-2.5h-2.5v-2.5A1.25 1.25 0 0 0 12 7Z" />
    </Svg>
  );
}

export function IconHistory({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 4a1.25 1.25 0 0 0-1.25 1.25V12c0 .4.2.78.52 1.01l3.5 2.5a1.25 1.25 0 1 0 1.46-2.03l-2.98-2.13V7.25A1.25 1.25 0 0 0 12 6Z" />
    </Svg>
  );
}

export function IconProgress({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="3" y="13" width="4.5" height="8" rx="1.5" />
      <rect x="9.75" y="8" width="4.5" height="13" rx="1.5" />
      <rect x="16.5" y="3" width="4.5" height="18" rx="1.5" />
    </Svg>
  );
}

export function IconLibrary({ size }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="3" y="3" width="8" height="8" rx="2.5" />
      <rect x="13" y="3" width="8" height="8" rx="2.5" />
      <rect x="3" y="13" width="8" height="8" rx="2.5" />
      <rect x="13" y="13" width="8" height="8" rx="2.5" />
    </Svg>
  );
}

/** Two crossing strokes: the hybrid path (strength and endurance). */
export function IconHybrid({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <path d="M7 25 25 7" stroke="var(--blue)" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M8 8l16 16" stroke="var(--red)" strokeWidth="6" fill="none" />
    </svg>
  );
}

/** A heavy plate stack: the bodybuilding path. */
export function IconBodybuilding({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <rect x="3" y="11" width="4" height="10" rx="1.5" fill="var(--red)" />
      <rect x="7.5" y="8" width="4" height="16" rx="1.5" fill="var(--red)" />
      <rect x="20.5" y="8" width="4" height="16" rx="1.5" fill="var(--red)" />
      <rect x="25" y="11" width="4" height="10" rx="1.5" fill="var(--red)" />
      <rect x="11.5" y="14.5" width="9" height="3" rx="1" fill="var(--ink)" />
    </svg>
  );
}
