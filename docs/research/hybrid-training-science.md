# Hybrid training science

**Purpose:** the evidence behind the recommender's rules. Each rule in [recommender](../architecture/recommender.md) points back to a section here.
**Status:** Complete (2026-12-02). Not medical advice; the rules are conservative defaults that the user can override.

## 1. The interference effect

Concurrent training means doing strength and endurance work in the same program. It can blunt strength and power gains, mostly in the lower body. In trained people the effect shows up mainly when **both are done in the same session** (PMC8053170).

| Finding                                                                                    | Source                               | Rule                                       |
| ------------------------------------------------------------------------------------------ | ------------------------------------ | ------------------------------------------ |
| Gap between sessions: 0 h worst, 6 h better, 24 h best for VO2peak and strength            | Robineau 2016                        | `SEP-6H`                                   |
| Same session: strength first is better for lower-body strength                             | Meta-analysis (Eddens 2018)          | `ORDER-STRENGTH-FIRST`                     |
| Running interfered more than cycling (Wilson 2012); not replicated in a 2021 meta-analysis | pubmed 23752040 / s40279-021-01587-7 | `PREFER-ERG-ON-LEG-DAY` (tie-breaker only) |
| Interference grows with endurance frequency and duration                                   | Wilson 2012                          | `RUN-VOLUME-CAP`                           |

## 2. Intensity distribution

- Aim for about **80% low intensity / 20% moderate-to-high by time**, measured over the week. A 2024 meta-analysis found polarized training best for VO2peak.
- When time is short (a 35-year-old training for metabolic health), **1–2 true hard sessions a week** give the most return. A 2025 review ("Much Ado About Zone 2") finds higher intensities matter for cardiometabolic gains when total volume is low.
- **Count HYROX simulations and metcons as hard sessions.**

## 3. Weekly structure for a hybrid athlete

Based on the Nick Bare 16-week, Rogue and Viada templates:

| Day | Default session                                              | Notes                                   |
| --- | ------------------------------------------------------------ | --------------------------------------- |
| Mon | Lower strength (heavy)                                       | Optional easy Zone 2 at least 6 h later |
| Tue | Intervals (run or erg, VO2max/threshold) + upper accessories | Hard aerobic day                        |
| Wed | Zone 2, 45–60 min, or rest                                   | Easy                                    |
| Thu | Upper strength + short sled/carry finisher                   |                                         |
| Fri | Easy run or mobility                                         | Easy                                    |
| Sat | HYROX-style (compromised running) or long Zone 2             | Hard if HYROX-style                     |
| Sun | Rest or walk                                                 |                                         |

Invariants:

- At most 2 hard leg days a week, never back to back, 48–72 h apart.
- At least 1 full rest day.
- Both strength and aerobic work every week.

## 4. Strength progression

- **Double progression** in a rep range (e.g. 6–10). Add load when every working set reaches the top of the range at **RIR ≥ 2** (RPE ≤ 8). Increments: +2.5 kg upper body, +5 kg lower body, +1–2 kg dumbbells.
- RIR-based autoregulation gives strength gains similar to percentage-based and velocity-based methods (2024 meta-analysis).
- Main lifts at **RPE 7–8**; accessories up to RPE 9.
- Volume counts **hard sets** (RIR ≤ 4). About **10 hard sets per muscle per week** maintains muscle during endurance-heavy blocks.
- **e1RM** uses the Epley formula with RIR: `e1RM = w × (1 + (reps + RIR) / 30)`. It's only valid up to 12 reps; above that the value is flagged as low-confidence.

## 5. Endurance progression

- Increase weekly endurance time or distance by **no more than ~10%**.
- Increase **either** volume **or** intensity in a given week, not both. Runna's steep ramps are the anti-pattern.
- Base paces on benchmarks (5 km time trial, 1 km repeats, threshold HR) and re-test every 4–6 weeks.

## 6. Training load

- **Session load = session RPE (CR-10) × minutes** (Foster's method). Example: 60 min at RPE 6 = 360 AU. This is the one number that works for every modality.
- **Acute load:** 7-day sum. **Chronic load:** 28-day average weekly load.
- **Monotony** = mean of the week's daily loads ÷ their standard deviation. **Strain** = weekly load × monotony. Monotony above 2.0 suggests the days are too alike.
- **ACWR** (acute ÷ chronic) is shown as a trend. The app flags it, without blocking, above about 1.3. Its injury-prediction claims are contested (acute is part of chronic, which inflates correlations, and results depend on window choice).

## 7. Deloads

- Default rhythm: **3 build weeks + 1 deload**. Deload earlier when readiness is low on 3 or more of the last 5 days, or when the main lifts stall for 2 weeks running.
- A deload cuts volume by about 40–50%, keeps intensity, and keeps Zone 2.
- Definition from the 2023 Delphi consensus. The 4–6 week rhythm is coaching convention, not something that paper prescribes. A 2024 trial found a mid-program deload slightly reduced strength gains, so don't deload too often.

## 8. Age 35+ and metabolic health

- **Combining strength and aerobic training** is linked to about 40% lower all-cause mortality. The biggest risk reduction from muscle-strengthening comes at **30–60 min/week** (Momma 2022).
- Cardiorespiratory fitness tracks mortality with no upper limit observed (Mandsager 2018).
- Grip strength: each 5 kg lower is linked to about 16% higher mortality. Track it (dead-hang or farmers-carry time).
- Practical rules:
  - More warm-up sets.
  - 48–72 h between hard leg days.
  - Prefer low-impact conditioning (erg, sled) when readiness is low.
  - Track VO2max proxies: 5 km time, and HR drift at a fixed Zone-2 pace.

## 9. HYROX specifics

- Format: 8 × (1 km run + 1 station). Order: SkiErg 1000 m, sled push 50 m, sled pull 50 m, burpee broad jumps 80 m, row 1000 m, farmers carry 200 m, sandbag lunges 100 m, wall balls 100 reps.
- Men's Open weights: sled push 152 kg (with sled), sled pull 103 kg, farmers carry 2 × 24 kg, sandbag 20 kg, wall ball 6 kg.
- Train **compromised running** (running straight after a station) about once a week in a race block. Treat the Roxzone transition as race pace, not rest.
- Stations count toward the **legs** fatigue bucket.

## Sources

- [PMC8053170](https://pmc.ncbi.nlm.nih.gov/articles/PMC8053170)
- [s40279-023-01943-9](https://link.springer.com/10.1007/s40279-023-01943-9)
- [28917030](https://pubmed.ncbi.nlm.nih.gov/28917030/)
- [25546450](https://pubmed.ncbi.nlm.nih.gov/25546450/)
- [s40279-021-01587-7](https://link.springer.com/article/10.1007/s40279-021-01587-7)
- [PMC11688070](https://pmc.ncbi.nlm.nih.gov/articles/PMC11688070/)
- [PMC11329428](https://pmc.ncbi.nlm.nih.gov/articles/PMC11329428)
- [23752040](https://pubmed.ncbi.nlm.nih.gov/23752040/)
- [40560504](https://pubmed.ncbi.nlm.nih.gov/40560504/)
- [fnins.2017.00612](https://www.frontiersin.org/articles/10.3389/fnins.2017.00612/full)
- [PMC9012875](https://pmc.ncbi.nlm.nih.gov/articles/PMC9012875)
- [fpubh.2024.1409198](https://www.frontiersin.org/journals/public-health/articles/10.3389/fpubh.2024.1409198/epub)
- [s40798-021-00404-9](https://link.springer.com/article/10.1186/s40798-021-00404-9)
- [PMC7575491](https://pmc.ncbi.nlm.nih.gov/articles/PMC7575491/)
- [PMC10511399](https://pmc.ncbi.nlm.nih.gov/articles/PMC10511399/)
- [PeerJ 16777](https://peerj.com/articles/16777)
- [PMC6324439](https://pmc.ncbi.nlm.nih.gov/articles/PMC6324439)
- [35228201](https://pubmed.ncbi.nlm.nih.gov/35228201/)
- [BMJ: 30–60 min of weekly muscle strengthening](https://www.bmj.com/company/newsroom/30-60-mins-of-weekly-muscle-strengthening-activity-linked-to-10-20-lower-death-risk/)
- [29425700](https://pubmed.ncbi.nlm.nih.gov/29425700/)
- [Nick Bare hybrid program](https://liftvault.com/programs/running/nick-bare-16-week-hybrid-training-program-spreadsheet/)
- [Rogue hybrid plan](https://www.roguefitness.com/gb/theindex/movement-library/how-to-train-as-a-hybrid-athlete-strength-and-endurance-plan)
- [Art of Manliness: hybrid athlete](https://www.artofmanliness.com/health-fitness/fitness/podcast-1099-strong-conditioned-and-ready-for-anything-how-to-become-a-hybrid-athlete/)
- [HYROX weights](https://www.redbull.com/gb-en/hyrox-weights-overview)
- [Compromised running](https://www.redbull.com/us-en/how-to-master-compromised-running-for-hyrox)
- [HYROX beginners guide](https://www.redbull.com/us-en/hyrox-beginners-tips-guide)
