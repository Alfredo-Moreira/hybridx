// Published population norms (ADR-0012). Numbers are copied from the sources; do not edit by hand.
// Each band covers ages [lo, hi] inclusive (the study age range bounds the open-ended bands); `values[i]` is the threshold at `percentiles[i]`.

export type Sex = 'female' | 'male';

export interface NormBand {
  lo: number;
  hi: number;
  n: number;
  values: number[];
}

export interface NormTable {
  id: 'vo2max' | 'resting_hr';
  label: string;
  unit: string;
  /** Whether a higher value means fitter. */
  higherIsBetter: boolean;
  percentiles: number[];
  bands: Record<Sex, NormBand[]>;
  source: { citation: string; url: string; licence: string; population: string };
}

/**
 * Ingle L, Rigby A, Brodie D, Sandercock G. Normative reference values for estimated
 * cardiorespiratory fitness in apparently healthy British men and women. PLoS One 2020;15(10):
 * e0240099. S1 Data (CC BY 4.0). Estimated VO2peak, mL/kg/min, submaximal Bruce treadmill test.
 */
export const VO2MAX_NORMS: NormTable = {
  id: 'vo2max',
  label: 'VO2max',
  unit: 'mL/kg/min',
  higherIsBetter: true,
  percentiles: [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95],
  bands: {
    male: [
      {
        lo: 18,
        hi: 24,
        n: 22,
        values: [23.22, 27.5, 29.81, 31.72, 33.56, 35.48, 37.64, 40.25, 43.79, 49.87, 56.31],
      },
      {
        lo: 25,
        hi: 29,
        n: 113,
        values: [19.17, 26.7, 30.45, 33.38, 36.05, 38.68, 41.45, 44.58, 48.46, 54.24, 59.38],
      },
      {
        lo: 30,
        hi: 34,
        n: 253,
        values: [19.2, 26.23, 29.81, 32.65, 35.26, 37.86, 40.63, 43.79, 47.76, 53.78, 59.25],
      },
      {
        lo: 35,
        hi: 39,
        n: 670,
        values: [19.57, 26.23, 29.62, 32.3, 34.77, 37.23, 39.85, 42.84, 46.59, 52.31, 57.5],
      },
      {
        lo: 40,
        hi: 44,
        n: 1590,
        values: [19.73, 26.28, 29.59, 32.21, 34.62, 37.02, 39.57, 42.47, 46.12, 51.65, 56.67],
      },
      {
        lo: 45,
        hi: 49,
        n: 2894,
        values: [19.93, 26.32, 29.58, 32.19, 34.59, 37, 39.57, 42.52, 46.26, 51.98, 57.23],
      },
      {
        lo: 50,
        hi: 54,
        n: 1671,
        values: [19.71, 26.43, 29.82, 32.5, 34.95, 37.39, 39.98, 42.93, 46.63, 52.22, 57.28],
      },
      {
        lo: 55,
        hi: 59,
        n: 1157,
        values: [19.59, 26.22, 29.58, 32.24, 34.69, 37.13, 39.72, 42.68, 46.39, 52.04, 57.16],
      },
      {
        lo: 60,
        hi: 64,
        n: 626,
        values: [19.69, 25.85, 29.03, 31.57, 33.93, 36.3, 38.85, 41.79, 45.52, 51.29, 56.64],
      },
      {
        lo: 65,
        hi: 69,
        n: 146,
        values: [21.54, 26.84, 29.66, 31.98, 34.19, 36.46, 38.97, 41.94, 45.88, 52.32, 58.7],
      },
      {
        lo: 70,
        hi: 80,
        n: 62,
        values: [17.95, 26.04, 29.96, 32.99, 35.7, 38.35, 41.11, 44.18, 47.94, 53.44, 58.23],
      },
    ],
    female: [
      {
        lo: 18,
        hi: 24,
        n: 19,
        values: [22.56, 28.404, 31.213, 33.38, 35.33, 37.23, 39.22, 41.44, 44.17, 48.21, 51.77],
      },
      {
        lo: 25,
        hi: 29,
        n: 71,
        values: [18.096, 23.523, 26.447, 28.86, 31.15, 33.52, 36.12, 39.21, 43.28, 49.9, 56.39],
      },
      {
        lo: 30,
        hi: 34,
        n: 164,
        values: [20.143, 26.569, 29.841, 32.44, 34.84, 37.24, 39.79, 42.72, 46.42, 52.06, 57.23],
      },
      {
        lo: 35,
        hi: 39,
        n: 254,
        values: [17.964, 25.851, 29.74, 32.77, 35.5, 38.19, 41, 44.15, 48.04, 53.78, 58.83],
      },
      {
        lo: 40,
        hi: 44,
        n: 476,
        values: [18.862, 25.52, 28.927, 31.64, 34.14, 36.65, 39.32, 42.38, 46.24, 52.13, 57.52],
      },
      {
        lo: 45,
        hi: 49,
        n: 862,
        values: [19.792, 25.893, 29.073, 31.64, 34.03, 36.45, 39.07, 42.11, 46, 52.09, 57.8],
      },
      {
        lo: 50,
        hi: 54,
        n: 439,
        values: [20.293, 26.637, 29.852, 32.4, 34.75, 37.09, 39.58, 42.43, 46.01, 51.48, 56.46],
      },
      {
        lo: 55,
        hi: 59,
        n: 241,
        values: [20.784, 26.261, 29.151, 31.51, 33.72, 35.99, 38.47, 41.37, 45.17, 51.24, 57.11],
      },
      {
        lo: 60,
        hi: 64,
        n: 129,
        values: [19.577, 24.804, 27.655, 30.03, 32.31, 34.68, 37.33, 40.51, 44.78, 51.93, 59.2],
      },
    ],
  },
  source: {
    citation: 'Ingle L, Rigby A, Brodie D, Sandercock G. PLoS One 2020;15(10):e0240099 (S1 Data)',
    url: 'https://doi.org/10.1371/journal.pone.0240099',
    licence: 'CC BY 4.0',
    population:
      'apparently healthy UK adults at workplace health checks; VO2 estimated from a submaximal treadmill test',
  },
};

/**
 * Ostchega Y, Porter KS, Hughes J, Dillon CF, Nwankwo T. Resting pulse rate reference data for
 * children, adolescents, and adults: United States, 1999–2008. National Health Statistics Reports
 * No. 41, 2011, Tables 2 (males) and 3 (females). Seated 30-s radial pulse ×2. US public domain.
 */
export const RESTING_HR_NORMS: NormTable = {
  id: 'resting_hr',
  label: 'Resting heart rate',
  unit: 'bpm',
  higherIsBetter: false,
  percentiles: [1, 2.5, 5, 10, 25, 50, 75, 90, 95, 97.5, 99],
  bands: {
    male: [
      { lo: 20, hi: 39, n: 3445, values: [47, 50, 52, 55, 61, 69, 76, 84, 89, 95, 101] },
      { lo: 40, hi: 59, n: 2559, values: [46, 49, 52, 55, 61, 68, 77, 85, 90, 95, 104] },
      { lo: 60, hi: 79, n: 1147, values: [45, 48, 50, 54, 60, 67, 75, 84, 91, 98, 102] },
    ],
    female: [
      { lo: 20, hi: 39, n: 3061, values: [52, 55, 57, 60, 66, 74, 82, 89, 95, 99, 104] },
      { lo: 40, hi: 59, n: 2409, values: [51, 53, 56, 59, 64, 71, 79, 86, 92, 97, 101] },
      { lo: 60, hi: 79, n: 1163, values: [52, 54, 56, 59, 64, 70, 78, 86, 92, 96, 102] },
    ],
  },
  source: {
    citation:
      'Ostchega Y et al. National Health Statistics Reports No. 41, 2011 (NHANES 1999–2008)',
    url: 'https://www.cdc.gov/nchs/data/nhsr/nhsr041.pdf',
    licence: 'US public domain',
    population: 'US adults without conditions or medicines affecting pulse; seated clinic pulse',
  },
};

export const NORM_TABLES = [VO2MAX_NORMS, RESTING_HR_NORMS] as const;
