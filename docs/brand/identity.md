# Brand identity

**Status:** Accepted (2026-12-02); visual refresh "Lights on" (2026-12-22). Source of truth for tokens is `apps/web/src/styles.css`; keep this page in sync.

Made with the `brand-ideation` and `brand-identity` skills. The name **hybridx** is the owner's and stays. The 2026-12-22 refresh takes its visual language (blue-black surfaces, one neon accent on pill buttons, a floating tab bar, recovery rings) from studying Gravl and other workout apps ([Gravl research](../research/gravl.md)). No Gravl name, logo, imagery or exact colours are used.

## Positioning

| Item            | Decision                                                                                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Territory       | **Worldview:** your training week, planned and explained, whichever path you're on.                                                                        |
| Statement       | The training log that plans and remembers your week: hybrid or bodybuilding.                                                                               |
| Proof           | One recommender balances legs, intensity and muscle recovery; every suggestion and every load says why.                                                    |
| What it rejects | Hype and streak-shaming, influencer aesthetics, black-box "AI coach" claims.                                                                               |
| Narrative       | Frustration story: lifting apps forget the run, running apps forget the barbell. hybridx keeps both in one week, or goes all in on muscle when you choose. |
| Audience        | One adult athlete (35+) training for health, strength, muscle and HYROX-style fitness.                                                                     |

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

## Mood: "Lights on"

The same gym after hours, but the lights are on: a blue-black floor, and one volt switch that tells you what to press next.

- **Adjectives:** focused, confident, precise, earned, calm.
- **Colour territory:** blue-black neutrals; one volt accent for every action and selection; the two engine colours (ember, glacier) only for data.
- **Type territory:** one humanist sans (Barlow) at bold weights for titles and big numbers; small uppercase eyebrows in volt.
- **Shape:** pills for buttons, chips and the tab bar; 24 px cards; 14 px cells; no shadows, layers separated by lighter fills.
- **References:** Gravl (dark blue-black, neon accent on pill buttons, recovery rings, floating tab bar), WHOOP (data-first rings), Hevy (set rows, rest timer), Ladder (choosing a path as an identity).
- **Rejects:** neon cyberpunk, gradients on every card (one soft glow on the hero card only), stock fitness photos, light pastel wellness.

### Patterns

| Pattern          | Where                | Spec                                                                                                                      |
| ---------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Floating tab bar | All main screens     | Frosted `surface-2` pill, 12 px from the bottom edge, filled icons + labels; the active tab sits on a `surface-3` lozenge |
| Hero card        | Today                | Volt "Today" tag + session kind eyebrow, 32 px bold title, "About 55 min • 5 exercises", Start pill                       |
| Week bar         | Today                | One segment per training day: done volt, next ink, rest `surface-3`                                                       |
| Choice card      | Onboarding, Settings | Large card, 2 px volt border and volt check when selected                                                                 |
| Ring             | Recovery, Today      | Mint ≥ 60%, amber ≥ 34%, danger below, always with the number                                                             |
| Why sheet        | Today exercise rows  | "Why 80 kg today?": last session, e1RM, rule IDs as chips                                                                 |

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

| Token              | Hex       | Role                                                                                  | Contrast (on `surface`) |
| ------------------ | --------- | ------------------------------------------------------------------------------------- | ----------------------- |
| `--bg` (pitch)     | `#0A1016` | Page background (blue-black)                                                          | –                       |
| `--surface`        | `#111A22` | Cards                                                                                 | –                       |
| `--surface-2`      | `#18232D` | Inputs, sheets, tab bar                                                               | –                       |
| `--surface-3`      | `#1F2C38` | Chips, secondary buttons, active tab, ring track                                      | –                       |
| `--line`           | `#2A3946` | Dividers, borders (decorative only)                                                   | 1.48:1                  |
| `--ink` (chalk)    | `#F3F4F6` | Primary text                                                                          | 15.97:1                 |
| `--ink-2`          | `#9AA7B3` | Secondary text                                                                        | 7.16:1                  |
| `--ink-3`          | `#8C99A5` | Muted text, axes, inactive tabs (≥ 4.89:1 on `surface-3`)                             | 6.04:1                  |
| `--yellow` (volt)  | `#D6F542` | The accent: primary buttons, selection, progress, eyebrows, focus ring; HYROX in data | 14.23:1                 |
| `--red` (ember)    | `#FF5A2E` | Strength (data)                                                                       | 5.65:1                  |
| `--blue` (glacier) | `#45B9F5` | Endurance (data), links                                                               | 7.96:1                  |
| `--green` (mint)   | `#3DD68C` | Ready, PRs, completed sets (status)                                                   | 9.37:1                  |
| `--amber`          | `#F0A928` | Workout in progress, middling recovery (status)                                       | 8.71:1                  |
| `--danger`         | `#FF5468` | Destructive actions, errors, low recovery (status)                                    | 5.62:1                  |

Text on a filled accent is always pitch `#0A1016` (15.5:1 on volt, 10.2:1 on mint, 9.5:1 on amber, 6.1:1 on ember and danger). Status colours always come with a label, number or icon.

### Chart steps

Accent tokens are too bright for chart marks. Charts use these steps, checked with the dataviz validator (dark, surface `#14161A`, all pairs): lightness band, chroma, CVD ΔE ≥ 10.8, normal-vision ΔE ≥ 21.7, contrast ≥ 3:1, all pass. The hues are unchanged by the 2026-12-22 refresh; contrast on the new surface `#111A22` was re-checked: 3.33:1 (ember), 5.10:1 (glacier), 5.83:1 (volt), 15.29:1 (ink).

| Token             | Hex       | Series                           |
| ----------------- | --------- | -------------------------------- |
| `--chart-ember`   | `#C43B15` | Strength, acute load             |
| `--chart-glacier` | `#3890D2` | Endurance, chronic load          |
| `--chart-volt`    | `#A29700` | Conditioning                     |
| `--chart-ink`     | `#F1EFE9` | Single-series lines (bodyweight) |

## Typography

| Role    | Face                       | Weights  | Notes                                                            |
| ------- | -------------------------- | -------- | ---------------------------------------------------------------- |
| Titles  | Barlow                     | 700      | Page titles 28 px, session title 32 px, big numbers (ring 48 px) |
| Eyebrow | Barlow                     | 700      | 12 px uppercase, 0.08 em tracking, volt (`.eyebrow`)             |
| Body    | Barlow                     | 400–600  | Everything else                                                  |
| Display | Barlow Condensed           | 600, 700 | Legacy; charts and a few numerals only                           |
| Numbers | Barlow with `tabular-nums` | –        | Set tables, timers                                               |

Both are SIL Open Font License, self-hosted with `@fontsource` (no third-party font requests). Fallback: `system-ui`.

## Iconography

Filled 24 px SVG icons drawn for hybridx (`apps/web/src/components/icons.tsx`): simple geometric shapes, rounded corners, one style. The two path icons reuse the engine colours. Icons are decorative (`aria-hidden`) and always sit next to a text label.

## Motion

| Duration | Use                    |
| -------- | ---------------------- |
| 120 ms   | Press states, toggles  |
| 200 ms   | Sheets, expanding rows |

Easing `cubic-bezier(0.2, 0, 0, 1)`. No decorative motion. `prefers-reduced-motion` turns transitions off.
