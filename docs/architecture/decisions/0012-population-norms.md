# 0012. Population comparison from published norms, by age ±3 years

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Owner, Claude

## Context and problem statement

The athlete wants to see how fit they are compared with people of their age (±3 years). That needs population reference data, the athlete's own value for each metric, and the athlete's sex, because fitness norms are sex-specific. Which metrics, which data, and how is the age window handled?

## Decision drivers

- Only published, citable data with a licence that allows reuse. No invented or blended numbers.
- The metric must be something the athlete can produce from the log or a watch.
- Honest about what the comparison is: estimated values against estimated norms, from specific populations.
- Works offline-free: norms ship with the app, so no external calls at runtime.

## Considered options

1. VO2max (Ingle et al. 2020, 5-year bands, CC BY 4.0) and resting heart rate (NHANES 1999–2008, 20-year bands, public domain).
2. FRIEND registry VO2max tables (Kaminsky 2015/2022).
3. Push-up, grip strength or 1RM norms.

## Decision outcome

Chosen option: **1**.

- **Cardiorespiratory fitness (VO2max, mL/kg/min):** Ingle L, Rigby A, Brodie D, Sandercock G. _Normative reference values for estimated cardiorespiratory fitness in apparently healthy British men and women._ PLoS One 2020;15(10):e0240099, [doi:10.1371/journal.pone.0240099](https://doi.org/10.1371/journal.pone.0240099), S1 Data. 9,204 men and 2,687 women, 5-year age bands, 1st–95th percentiles, CC BY 4.0. VO2peak was estimated from a submaximal Bruce treadmill test.
- **Resting heart rate (bpm):** Ostchega Y et al. _Resting pulse rate reference data for children, adolescents, and adults: United States, 1999–2008._ National Health Statistics Reports No. 41, 2011, Tables 2 and 3. 20-year age bands, 1st–99th percentiles, US public domain. Seated radial pulse after about 4 minutes of rest; people with conditions or medicines that affect pulse were excluded.
- **The athlete's values:** VO2max is either the latest watch or lab value entered by the athlete, or an estimate from the best timed run of 1.5 km or more in the last 90 days (Daniels–Gilbert "VDOT"). Whichever is newer wins, and the app says which it used. Resting HR is the median of the check-ins from the last 14 days (at least 3).
- **Age ±3 years:** for each whole year from age−3 to age+3, take the band that contains it. Each percentile threshold is the average over those 7 years, so a window that spans two bands mixes them in proportion. Ages outside the data clamp to the nearest band and are flagged.
- **The athlete's percentile:** linear interpolation between the published percentile points. Outside the range it shows "below the 1st" or "above the 95th" (99th for heart rate). For resting HR, lower is fitter, so "fitter than" is 100 minus the population percentile.
- **Sex:** a new optional profile field, `sexForNorms` (female or male), used only for this comparison. Without it, the card asks for it and shows nothing.

### Consequences

- **Good:** every number on the screen traces to a table in a cited source, and the code stores the source with the data.
- **Bad:** the populations differ from the athlete's (UK corporate wellness clients; US adults 1999–2008). The VO2max norms are flat with age because of that sample. The UI says this in one line, and the doc in full.
- **Bad:** a run-based VDOT, a watch VO2max and the source's submaximal estimate are three different estimates. Watch resting HR (overnight) usually reads lower than a seated clinic pulse, which flatters the athlete. Both caveats are shown next to the chart.

## Pros and cons of the options

### Ingle 2020 + NHANES

- Good, because both are open, citable and age- and sex-specific. Ingle's 5-year bands fit a ±3-year window.
- Bad, because neither population matches the athlete exactly.

### FRIEND registry

- Good, because it is directly measured (CPET) and widely used.
- Bad, because the full tables are behind the publisher (fetches were refused), and secondary copies disagree. We could not verify them.

### Push-up, grip or 1RM norms

- Bad, because push-up norms are rating bands rather than percentiles, use different protocols for women, and disagree between sources. Grip needs a dynamometer the athlete doesn't log. 1RM "norms" come from lifters, not the population.

## More information

- Feature: [population comparison](../../product/features/analytics.md#population-comparison). Data: `packages/domain/src/norms/`.
- Revisit if an open, directly measured VO2max dataset with 5-year bands becomes available, or when grip strength gets logged.
