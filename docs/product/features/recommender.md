# Feature: workout suggestions

**Status:** Accepted (2026-12-02) · Stories 6, 7 in [MVP](../mvp.md). How it works: [architecture/recommender.md](../../architecture/recommender.md).

## What you see

- **Today:** one suggested session (title, blocks with targets, estimated duration), with a **Why** panel listing each rule that fired in plain language, e.g. _"Heavy legs 26 h ago → today is upper + erg intervals (SEP-HARD-LEGS)"_.
- **Actions:** _Start_ (begin a workout from the suggestion), _Swap_ (show the next-best session type), _Skip day_.
- **Week plan:** a 7-day view made from your settings (training days, preferred long day, HYROX focus on or off). Regenerate it or edit it by hand.
- **Progression hints:** each prescribed strength exercise shows its target load and reps, with a reason ("All sets hit 10 @RIR2 → +2.5 kg"). **Why?** opens "Why 80 kg today?": last session, estimated 1RM, the rule and any guard (capped jump, time off, heaviest dumbbell).

## Settings that drive it

| Setting                | Default                                                                           |
| ---------------------- | --------------------------------------------------------------------------------- |
| Training days per week | 5                                                                                 |
| Rest day               | Sunday                                                                            |
| Long or HYROX day      | Saturday                                                                          |
| Goal emphasis          | balanced (strength-biased / balanced / endurance-biased)                          |
| HYROX focus            | off                                                                               |
| Available equipment    | full gym                                                                          |
| Session time budget    | 60 min                                                                            |
| Bodyweight             | used for bodyweight-exercise load and Open weights                                |
| Training path          | chosen at first run: hybrid or bodybuilding ([training paths](training-paths.md)) |
| Sets per exercise      | 3 (bodybuilding only)                                                             |
| Easy cardio a week     | 2 (bodybuilding only)                                                             |
| Exercise variety       | balanced (bodybuilding only)                                                      |
| Heaviest dumbbell      | none (no limit)                                                                   |

## Guarantees

- Same inputs, same output: it's deterministic and unit-tested with fixtures.
- It never blocks logging, and it never rewrites the week because of a single readiness entry.
- Drafts from the LLM (over MCP) appear next to the rule-based suggestion, labelled _Draft from assistant_, and only take effect when you accept them.
