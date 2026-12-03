# Brand identity

**Status:** Accepted (2026-12-02). Source of truth for tokens is `apps/web/src/styles.css`; keep this page in sync.

Made with the `brand-ideation` and `brand-identity` skills. The name **hybridx** is the owner's and stays.

## Positioning

| Item            | Decision                                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| Territory       | **Worldview:** strength and endurance are one training week, not two apps.                                        |
| Statement       | The training log that plans and remembers both engines.                                                           |
| Proof           | One recommender balances legs, intensity and recovery across lifting and conditioning; every suggestion says why. |
| What it rejects | Hype and streak-shaming, influencer aesthetics, bodybuilding-only framing, black-box "AI coach" claims.           |
| Narrative       | Frustration story: lifting apps forget the run, running apps forget the barbell. hybridx keeps both in one week.  |
| Audience        | One adult athlete (35+) training for health, strength and HYROX-style fitness.                                    |

### Territories considered

| Territory                            | Why not chosen                                       |
| ------------------------------------ | ---------------------------------------------------- |
| Functional: "the fastest logger"     | Easy to copy, and speed is a baseline, not a stance. |
| Identity: "for HYROX racers"         | Too narrow; most weeks are not race prep.            |
| Antagonist: "not another streak app" | Defines the brand by others.                         |

## Voice

Plain, short, coach-like. Numbers first, then the reason.

| Do                                    | Don't                                |
| ------------------------------------- | ------------------------------------ |
| "Hard legs 26 h ago, so upper today." | "Let's crush it today!"              |
| "Recovery day. Easy 30 min or rest."  | "You missed your streak 😢"          |
| Sentence case, no exclamation marks.  | ALL CAPS shouting, emoji in UI copy. |

## Mood: "Night session"

An empty gym after hours: dark rubber floor, chalk dust, one hot light on the bar, a cold light on the rower.

- **Adjectives:** focused, quiet, warm-and-cold, precise, earned.
- **Colour territory:** near-black neutrals; two engine colours (warm ember, cold glacier); one electric accent (volt) for conditioning.
- **Type territory:** condensed athletic display, humanist sans body.
- **References:** WHOOP app (dark, data-first), Linear (restraint), HYROX race signage (condensed caps, high contrast), Strong (fast logging).
- **Rejects:** neon cyberpunk, gradients on every card, stock fitness photos, light pastel wellness.

## Logo system

The glyph is an **x made of two strokes**: a heavy ember bar with flat ends (strength, a loaded barbell) crossing a lighter glacier line with round ends (endurance, a continuous effort). A pitch gap where they cross keeps them separate: two engines, one week.

| Asset            | File                                                                                | Use                             |
| ---------------- | ----------------------------------------------------------------------------------- | ------------------------------- |
| Glyph (app icon) | `apps/web/public/icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Favicon, PWA icon, avatar       |
| Glyph (inline)   | `apps/web/src/components/Brand.tsx` (`Glyph`)                                       | In-app header and sign-in       |
| Wordmark         | `Brand.tsx` (`Wordmark`)                                                            | Sign-in page; glyph + "hybridx" |

Rules: legible at 16 px (checked); works in one colour (chalk on pitch); never recolour the strokes, rotate, or add effects.

## Colour

Dark is the brand; there is no light theme. Neutrals carry about 80% of the surface.

### UI tokens

| Token              | Hex       | Role                                   | Contrast (on `surface`) |
| ------------------ | --------- | -------------------------------------- | ----------------------- |
| `--bg` (pitch)     | `#0A0B0D` | Page background                        | –                       |
| `--surface`        | `#14161A` | Cards                                  | –                       |
| `--surface-2`      | `#1D2026` | Inputs, chips, pressed states          | –                       |
| `--line`           | `#2B2F37` | Dividers, grid lines (decorative only) | 1.35:1                  |
| `--ink` (chalk)    | `#F1EFE9` | Primary text, primary button           | 15.75:1                 |
| `--ink-2`          | `#A9AEB8` | Secondary text                         | 8.14:1                  |
| `--ink-3`          | `#8B919C` | Muted text, axes                       | 5.72:1                  |
| `--red` (ember)    | `#FF5A2E` | Strength                               | 5.83:1                  |
| `--blue` (glacier) | `#45B9F5` | Endurance                              | 8.20:1                  |
| `--yellow` (volt)  | `#D6F542` | Conditioning / HYROX                   | 14.66:1                 |
| `--green` (mint)   | `#3DD68C` | Success, PRs, completed sets (status)  | 9.66:1                  |
| `--danger`         | `#FF5468` | Destructive actions, errors (status)   | 5.80:1                  |

Text on a filled accent is always pitch `#0A0B0D` (6.3:1 on ember and danger, 10.5:1 on mint, 15.9:1 on volt). Status colours always come with a label or icon.

### Chart steps

Accent tokens are too bright for chart marks. Charts use these steps, checked with the dataviz validator (dark, surface `#14161A`, all pairs): lightness band, chroma, CVD ΔE ≥ 10.8, normal-vision ΔE ≥ 21.7, contrast ≥ 3:1, all pass.

| Token             | Hex       | Series                           |
| ----------------- | --------- | -------------------------------- |
| `--chart-ember`   | `#C43B15` | Strength, acute load             |
| `--chart-glacier` | `#3890D2` | Endurance, chronic load          |
| `--chart-volt`    | `#A29700` | Conditioning                     |
| `--chart-ink`     | `#F1EFE9` | Single-series lines (bodyweight) |

## Typography

| Role    | Face                       | Weights  | Notes                                   |
| ------- | -------------------------- | -------- | --------------------------------------- |
| Display | Barlow Condensed           | 600, 700 | Page titles, session title, big numbers |
| Body    | Barlow                     | 400–600  | Everything else                         |
| Numbers | Barlow with `tabular-nums` | –        | Set tables, timers                      |

Both are SIL Open Font License, self-hosted with `@fontsource` (no third-party font requests). Fallback: `system-ui`.

## Iconography

Text glyphs in the nav, kept as simple geometric shapes with one stroke weight. Icons are decorative (`aria-hidden`) and always sit next to a text label.

## Motion

| Duration | Use                    |
| -------- | ---------------------- |
| 120 ms   | Press states, toggles  |
| 200 ms   | Sheets, expanding rows |

Easing `cubic-bezier(0.2, 0, 0, 1)`. No decorative motion. `prefers-reduced-motion` turns transitions off.
