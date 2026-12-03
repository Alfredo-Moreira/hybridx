# Feature: workout suggestions

**Status:** Accepted (2026-12-02) · Stories 6, 7 in [MVP](../mvp.md). How it works: [architecture/recommender.md](../../architecture/recommender.md).

## What you see

- **Today:** one suggested session (title, blocks with targets, estimated duration), with a **Why** panel listing each rule that fired in plain language, e.g. _"Heavy legs 26 h ago → today is upper + erg intervals (SEP-HARD-LEGS)"_.
- **Actions:** _Start_ (begin a workout from the suggestion), _Swap_ (show the next-best session type), _Skip day_.
- **Week plan:** a 7-day view made from your settings (training days, preferred long day, HYROX focus on or off). Regenerate it or edit it by hand.
- **Plan tab:** this week, plus the active 4-week block (deload week marked), with each day's blocks and rule IDs. See [Plan tab](#plan-tab).
- **Progression hints:** each prescribed strength exercise shows its target load and reps, with a reason ("All sets hit 10 @RIR2 → +2.5 kg").

## Plan tab

To build or rebuild the 4-week block, you pick its **first day from a calendar**:

- Quick picks: _Today_, _Tomorrow_, _Next Monday_ (the default).
- The month calendar is Monday-first and covers today to 12 weeks ahead. Picking a day shades the 4 weeks the block will cover, with the deload week in glacier blue, and shows the first and last day.
- Each day takes **its weekday's session from the template**. A block that starts on a Wednesday opens with Wednesday's session, and its weeks run Wednesday to Tuesday. Deloads count from the start day (week 4 by default).
- Building replaces the active plan; the log is never changed.
- Keyboard: one tab stop; arrow keys move by day or week, Home/End to the week's start or end, Page Up/Down by month, Enter or Space picks.

The API (`POST /api/plans/generate`) accepts any start date. The calendar's today-to-12-weeks range is a UI limit, so imports and tests can still build blocks in the past.

## Settings that drive it

| Setting                | Default                                                  |
| ---------------------- | -------------------------------------------------------- |
| Training days per week | 5                                                        |
| Rest day               | Sunday                                                   |
| Long or HYROX day      | Saturday                                                 |
| Goal emphasis          | balanced (strength-biased / balanced / endurance-biased) |
| HYROX focus            | off                                                      |
| Available equipment    | full gym                                                 |
| Session time budget    | 60 min                                                   |
| Bodyweight             | used for bodyweight-exercise load and Open weights       |

## Guarantees

- Same inputs, same output: it's deterministic and unit-tested with fixtures.
- It never blocks logging, and it never rewrites the week because of a single readiness entry.
- Drafts from the LLM (over MCP) appear next to the rule-based suggestion, labelled _Draft from assistant_, and only take effect when you accept them.
