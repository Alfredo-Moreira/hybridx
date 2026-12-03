/** The hybridx glyph: a heavy ember bar (strength) crossing a glacier line (endurance). */
export function Glyph({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="96 96 320 320" aria-hidden focusable="false">
      <line
        x1="150"
        y1="362"
        x2="362"
        y2="150"
        stroke="var(--blue)"
        strokeWidth="46"
        strokeLinecap="round"
      />
      <line x1="160" y1="160" x2="352" y2="352" stroke="var(--bg)" strokeWidth="120" />
      <line x1="160" y1="160" x2="352" y2="352" stroke="var(--red)" strokeWidth="80" />
    </svg>
  );
}

/** Glyph + name. The name is real text so screen readers and search read it. */
export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Glyph size={size} />
      <span
        className="font-display font-bold tracking-tight"
        style={{ fontSize: size * 1.05, lineHeight: 1 }}
      >
        hybridx
      </span>
    </span>
  );
}
