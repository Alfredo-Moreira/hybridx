// docs/architecture/recommender.md: the pipeline and rule tables. Rule IDs are stable.
import type { SessionType } from '@hybridx/shared';
import { addDays, daysBetween, hoursBetween, startOfWeek, weekdayOf } from '../dates.ts';
import type { LocalDate } from '../dates.ts';
import { e1rm } from '../e1rm.ts';
import { intensitySplit, loadSummary } from '../load.ts';
import { readinessBand } from '../readiness.ts';
import type { ReadinessBand } from '../readiness.ts';
import type { WorkoutSummary } from '../types.ts';
import { muscleRecovery, hoursSinceTrained } from '../muscles.ts';
import { bbSplit, bbWeek, pickRecoverySplit } from './bodybuilding.ts';
import { buildBlocks, estimateMinutes } from './sessions.ts';
import type { BuildContext } from './sessions.ts';
import { HARD_AEROBIC, SESSION_INFO, loadsLegsHard, weekTemplate } from './templates.ts';
import type { FiredRule, PlannedBlock, Suggestion, TrainingSnapshot, WeekPlan } from './types.ts';

const POLARIZE_MAX_HARD_SHARE = 0.4;
const DAY_NAME = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
} as const;
const ACWR_HIGH = 1.3;

function weekIndexOf(snap: TrainingSnapshot, date: LocalDate): number {
  if (!snap.plan) return Math.floor(daysBetween('2024-01-01', startOfWeek(date)) / 7);
  return Math.max(0, Math.floor(daysBetween(snap.plan.startDate, date) / 7));
}

function isScheduledDeload(snap: TrainingSnapshot, date: LocalDate): boolean {
  if (!snap.plan) return false;
  const every = snap.plan.deloadEvery;
  return (weekIndexOf(snap, date) + 1) % every === 0;
}

function baseType(
  snap: TrainingSnapshot,
  date: LocalDate,
): { type: SessionType; fromPlan: boolean } {
  const planned = snap.plan?.days.find((d) => d.day === date);
  if (planned) return { type: planned.sessionType, fromPlan: true };
  return {
    type: weekTemplate(snap.settings, weekIndexOf(snap, date))[weekdayOf(date)],
    fromPlan: false,
  };
}

function within(ws: readonly WorkoutSummary[], date: LocalDate, days: number): WorkoutSummary[] {
  const from = addDays(date, -days);
  return ws.filter((w) => w.day >= from && w.day < date);
}

/** Enough history (a workout ≥ 7 days old) for the "missing modality" rules to be meaningful. */
function hasHistory(ws: readonly WorkoutSummary[], date: LocalDate): boolean {
  return ws.some((w) => daysBetween(w.day, date) >= 7);
}

function adjustForReadiness(blocks: PlannedBlock[], band: ReadinessBand): void {
  if (band !== 'amber') return;
  for (const b of blocks) {
    if (b.kind === 'intervals' && b.prescription.rounds)
      b.prescription.rounds = Math.max(3, b.prescription.rounds - 1);
    for (const it of b.prescription.items) {
      if (it.sets && (b.role === 'main' || b.role === 'secondary' || b.role === 'accessory')) {
        it.sets = Math.max(2, it.sets - 1);
      }
      if (it.rir != null) it.rir = Math.max(it.rir, 3);
    }
  }
}

function applyDeload(blocks: PlannedBlock[]): void {
  for (const b of blocks) {
    if (b.kind === 'steady' && b.prescription.minutes && b.prescription.minutes > 45) {
      b.prescription.minutes = Math.round(b.prescription.minutes * 0.7);
      for (const it of b.prescription.items)
        if (it.durationS) it.durationS = b.prescription.minutes * 60;
    }
    for (const it of b.prescription.items) {
      if (it.sets && b.kind !== 'steady') it.sets = Math.max(1, Math.round(it.sets * 0.6));
    }
  }
}

function fitTimeBudget(
  blocks: PlannedBlock[],
  minutes: number,
  rules: FiredRule[],
): PlannedBlock[] {
  let out = blocks;
  const removable = (role: string) => role === 'accessory' || role === 'finisher';
  while (estimateMinutes(out) > minutes) {
    const idx = out.map((b) => removable(b.role)).lastIndexOf(true);
    if (idx < 0) break;
    const [removed] = out.splice(idx, 1);
    out = [...out];
    rules.push({
      id: 'FIT-TIME-BUDGET',
      message: `Dropped "${removed!.title}" to fit ${minutes} min.`,
    });
  }
  return out;
}

/** Main lifts (barbell compounds) with no e1RM gain over their last 3 exposures. */
function stalledLifts(snap: TrainingSnapshot): string[] {
  const byId = new Map(snap.exercises.map((e) => [e.id, e]));
  const stalled: string[] = [];
  for (const [id, exposures] of Object.entries(snap.history)) {
    const ex = byId.get(id);
    if (
      !ex ||
      !ex.equipment.includes('barbell') ||
      ex.mechanic !== 'compound' ||
      exposures.length < 3
    )
      continue;
    const best = exposures.slice(0, 3).map((e) =>
      Math.max(
        0,
        ...e.sets
          .filter((s) => s.setType !== 'warmup')
          .map((s) => {
            // E1RM-REP-CAP: high-rep sets are too rough to call a stall on.
            const est = e1rm(s.weightKg, s.reps, s.rir);
            return est?.confident ? est.value : 0;
          }),
      ),
    );
    // newest first: stalled when the newest is not above the oldest of the three
    if (best[0]! <= best[2]!) stalled.push(ex.name);
  }
  return stalled;
}

/** The suggestion for one day, with every rule that shaped it. Dispatches on the training path. */
export function suggestToday(snap: TrainingSnapshot, date: LocalDate): Suggestion {
  if (snap.settings.path === 'bodybuilding') return suggestBodybuilding(snap, date);
  return suggestHybrid(snap, date);
}

function suggestHybrid(snap: TrainingSnapshot, date: LocalDate): Suggestion {
  const rules: FiredRule[] = [];
  const flags: FiredRule[] = [];
  const ws = snap.workouts;
  const { type: planned, fromPlan } = baseType(snap, date);
  let type: SessionType = planned;
  let ergOnly = false;
  let lowImpact = false;
  let addAerobicFinisher = false;
  rules.push({
    id: fromPlan ? 'PLAN' : 'TEMPLATE',
    message: `${fromPlan ? 'Your plan' : `The ${snap.settings.daysPerWeek}-day template`} has ${SESSION_INFO[planned].title.toLowerCase()} on ${DAY_NAME[weekdayOf(date)]}.`,
  });

  const today = ws.filter((w) => w.day === date);
  const last7 = within(ws, date, 7);
  const last6 = within(ws, date, 6);
  const legsHard = [...ws]
    .filter((w) => w.hardLegs && w.day <= date)
    .sort((a, b) => b.endedAt.localeCompare(a.endedAt))[0];
  const hoursSinceLegs = legsHard ? hoursBetween(legsHard.endedAt, snap.now) : Infinity;
  const wantsHardLegs = loadsLegsHard(type, false);

  // --- interference ---------------------------------------------------------
  const legsToday = today.find((w) => w.hardLegs);
  if (legsToday && wantsHardLegs) {
    const h = hoursBetween(legsToday.endedAt, snap.now);
    type = h < 6 ? 'rest' : 'zone2';
    rules.push({
      id: 'SEP-6H',
      message:
        h < 6
          ? `Hard leg work ${h.toFixed(1)} h ago: rest until 6 h have passed.`
          : 'Hard leg work earlier today: only easy Zone 2 now.',
    });
  } else if (type !== 'intervals' && wantsHardLegs && hoursSinceLegs < 48) {
    const upperRecently = ws.some(
      (w) => w.sessionType === 'upper_strength' && hoursBetween(w.endedAt, snap.now) < 48,
    );
    type = upperRecently ? 'zone2' : 'upper_strength';
    if (type === 'zone2') ergOnly = true;
    rules.push({
      id: 'SEP-HARD-LEGS',
      message: `Hard legs ${Math.round(hoursSinceLegs)} h ago (< 48 h) → ${SESSION_INFO[type].title.toLowerCase()} instead.`,
    });
  }
  if (type === 'intervals') {
    const legs72 = Math.max(0, ...within(ws, addDays(date, 1), 3).map((w) => w.fatigue.legs));
    if (legs72 > 0.6) {
      ergOnly = true;
      rules.push({
        id: 'PREFER-ERG-ON-LEG-DAY',
        message: 'Legs still loaded from the last 72 h → intervals on an erg, not running.',
      });
    }
  }

  // --- distribution ---------------------------------------------------------
  if (HARD_AEROBIC.has(type)) {
    const hardAerobic = last7.filter((w) => w.intensity === 'hard' && w.aerobicMin >= 10).length;
    if (hardAerobic >= 2) {
      type = 'zone2';
      rules.push({
        id: 'HARD-CAP-WEEK',
        message: `Already ${hardAerobic} hard aerobic sessions in 7 days → Zone 2 today.`,
      });
    } else {
      const split = intensitySplit(ws, addDays(date, -1), 7);
      if (split.hardShare != null && split.hardShare > POLARIZE_MAX_HARD_SHARE) {
        type = 'zone2';
        rules.push({
          id: 'POLARIZE-80-20',
          message: `${Math.round(split.hardShare * 100)}% of this week's aerobic time was hard → keep today easy.`,
        });
      }
    }
  }

  const load = loadSummary(ws, addDays(date, -1));
  if (
    load.acwr != null &&
    load.acwr > ACWR_HIGH &&
    ws.some((w) => daysBetween(w.day, date) >= 21)
  ) {
    const before = type;
    if (HARD_AEROBIC.has(type)) type = 'zone2';
    else if (type === 'lower_heavy') type = 'full_body';
    rules.push({
      id: 'ACWR-HIGH',
      message: `Last 7 days' load is ${load.acwr}× your 4-week average${before !== type ? ` → ${SESSION_INFO[type].title.toLowerCase()}` : ''}.`,
    });
  }

  // --- readiness (today only) -------------------------------------------------
  const readinessToday = snap.readiness.find((r) => r.day === date);
  const band = readinessToday ? readinessBand(readinessToday.score) : null;

  // --- balance -----------------------------------------------------------------
  if (hasHistory(ws, date)) {
    const strength = last6.some((w) => w.strengthMin >= 15);
    if (!strength && !SESSION_INFO[type].strength && band !== 'red' && type !== 'rest') {
      type = 'full_body';
      rules.push({
        id: 'MISSING-STRENGTH',
        message: 'No strength session in 6 days → full-body strength today.',
      });
    }
    const aerobic = last6.some((w) => w.aerobicMin >= 20);
    if (!aerobic && !SESSION_INFO[type].aerobic) {
      if (type === 'rest') type = 'zone2';
      else addAerobicFinisher = true;
      rules.push({
        id: 'MISSING-AEROBIC',
        message: 'No aerobic session ≥ 20 min in 6 days → adding Zone 2.',
      });
    }
  }

  // --- deload --------------------------------------------------------------------
  let deload = isScheduledDeload(snap, date);
  if (deload)
    rules.push({
      id: 'DELOAD-SCHEDULED',
      message: 'Deload week: same loads, ~40% fewer sets, no hard intervals.',
    });
  const recent = [...snap.readiness]
    .filter((r) => r.day <= date)
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(0, 5);
  if (!deload && recent.filter((r) => r.score <= 66).length >= 3) {
    deload = true;
    rules.push({
      id: 'DELOAD-READINESS',
      message:
        '3 of your last 5 check-ins were amber or red → deload today; consider a deload week.',
    });
  }
  if (deload && HARD_AEROBIC.has(type)) type = 'zone2';
  const stalled = stalledLifts(snap);
  if (stalled.length >= 2) {
    flags.push({
      id: 'DELOAD-STALL',
      message: `${stalled.join(', ')} haven't improved in 3 sessions; consider a deload.`,
    });
  }

  if (band === 'red' && type !== 'rest') {
    const before = type;
    type = SESSION_INFO[type].intensity === 'easy' ? type : 'zone2';
    lowImpact = true;
    rules.push({
      id: 'READINESS-RED',
      message: `Readiness ${readinessToday!.score}/100 → ${before === type ? 'keep it easy and low impact' : 'easy low-impact Zone 2 instead'}.`,
    });
  } else if (band === 'amber' && type !== 'rest') {
    rules.push({
      id: 'READINESS-AMBER',
      message: `Readiness ${readinessToday!.score}/100 → one set fewer, RPE capped at 7.`,
    });
  } else if (!band) {
    flags.push({
      id: 'READINESS-MISSING',
      message: 'No check-in today. Check in for a session tuned to how you feel.',
    });
  }

  // --- build ----------------------------------------------------------------------
  const ctx: BuildContext = {
    settings: snap.settings,
    exercises: snap.exercises,
    history: snap.history,
    weekIndex: weekIndexOf(snap, date),
    ergOnly,
    lowImpact,
    today: date,
  };
  const progression: FiredRule[] = [];
  let blocks = buildBlocks(type, ctx, progression);
  if (band === 'red' && type === 'zone2') {
    for (const b of blocks) {
      b.prescription.minutes = 30;
      for (const it of b.prescription.items) it.durationS = 1800;
    }
  }
  if (addAerobicFinisher) {
    const z2 = buildBlocks('easy', { ...ctx, lowImpact: true }, []);
    for (const b of z2) {
      b.title = 'Zone 2 finisher';
      b.role = 'finisher';
      b.prescription.minutes = 20;
      for (const it of b.prescription.items) it.durationS = 1200;
    }
    blocks.push(...z2);
  }
  if (deload) applyDeload(blocks);
  if (band) adjustForReadiness(blocks, band);

  // Endurance ramp: cap steady work so this week's aerobic time rises ≤ 10 %.
  const aerobicLast7 = last7.reduce((a, w) => a + w.aerobicMin, 0);
  const aerobicWeekly28 = within(ws, date, 28).reduce((a, w) => a + w.aerobicMin, 0) / 4;
  if (aerobicWeekly28 > 0 && ws.some((w) => daysBetween(w.day, date) >= 21)) {
    const allowed = Math.round(aerobicWeekly28 * 1.1 - aerobicLast7);
    for (const b of blocks) {
      if (
        b.kind === 'steady' &&
        b.role === 'conditioning' &&
        (b.prescription.minutes ?? 0) > Math.max(20, allowed)
      ) {
        b.prescription.minutes = Math.max(20, allowed);
        for (const it of b.prescription.items) it.durationS = b.prescription.minutes * 60;
        rules.push({
          id: 'ENDURANCE-RAMP-10',
          message: `Capped at ${b.prescription.minutes} min so weekly aerobic time rises ≤ 10 %.`,
        });
      }
    }
  }

  const hasStrength = blocks.some((b) => b.role === 'main' || b.role === 'secondary');
  const hasConditioning = blocks.some(
    (b) => b.role === 'conditioning' || (b.role === 'finisher' && b.kind === 'steady'),
  );
  if (hasStrength && hasConditioning) {
    const rank = (b: PlannedBlock) =>
      b.role === 'warmup'
        ? 0
        : b.role === 'main' || b.role === 'secondary' || b.role === 'accessory'
          ? 1
          : 2;
    blocks = [...blocks].sort((a, b) => rank(a) - rank(b));
    rules.push({
      id: 'ORDER-STRENGTH-FIRST',
      message: 'Strength before conditioning to protect strength gains.',
    });
  }

  blocks = fitTimeBudget(blocks, snap.settings.sessionMinutes, rules);
  rules.push(...progression);

  return {
    date,
    sessionType: type,
    title: SESSION_INFO[type].title,
    intensity: SESSION_INFO[type].intensity,
    blocks,
    estimatedMinutes: estimateMinutes(blocks),
    rules,
    flags,
  };
}

/** Seven days of the template from `weekStart`, with progression from history but no runtime guards. */
export function planWeek(snap: TrainingSnapshot, weekStart: LocalDate, weekIndex = 0): WeekPlan {
  if (snap.settings.path === 'bodybuilding')
    return planWeekBodybuilding(snap, weekStart, weekIndex);
  const deload = (weekIndex + 1) % snap.settings.deloadEvery === 0;
  const template = weekTemplate(snap.settings, weekIndex);
  const days: Suggestion[] = [];
  let prevHardLegs = false;
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    let type = template[weekdayOf(date)];
    if (deload && HARD_AEROBIC.has(type)) type = 'zone2';
    const ctx: BuildContext = {
      settings: snap.settings,
      exercises: snap.exercises,
      history: snap.history,
      weekIndex,
      ergOnly: type === 'intervals' && prevHardLegs,
      lowImpact: false,
      today: date,
    };
    const rules: FiredRule[] = [];
    if (ctx.ergOnly)
      rules.push({
        id: 'PREFER-ERG-ON-LEG-DAY',
        message: 'Day after heavy legs → intervals on an erg.',
      });
    if (deload)
      rules.push({ id: 'DELOAD-SCHEDULED', message: `Week ${weekIndex + 1} is a deload week.` });
    let blocks = buildBlocks(type, ctx, []);
    if (deload) applyDeload(blocks);
    blocks = fitTimeBudget(blocks, snap.settings.sessionMinutes, rules);
    days.push({
      date,
      sessionType: type,
      title: SESSION_INFO[type].title,
      intensity: SESSION_INFO[type].intensity,
      blocks,
      estimatedMinutes: estimateMinutes(blocks),
      rules,
      flags: [],
    });
    prevHardLegs = loadsLegsHard(type, prevHardLegs);
  }
  return { weekStart, deload, days };
}

// ------------------------------------------------------------------ bodybuilding path (ADR-0013)

function zone2Finisher(ctx: BuildContext, minutes: number): PlannedBlock[] {
  const z2 = buildBlocks('easy', { ...ctx, lowImpact: true }, []);
  for (const b of z2) {
    b.title = 'Zone 2 finisher';
    b.role = 'finisher';
    b.prescription.minutes = minutes;
    for (const it of b.prescription.items) it.durationS = minutes * 60;
  }
  return z2;
}

function bbResult(
  date: LocalDate,
  type: SessionType,
  blocks: PlannedBlock[],
  rules: FiredRule[],
  flags: FiredRule[],
): Suggestion {
  return {
    date,
    sessionType: type,
    title: SESSION_INFO[type].title,
    intensity: SESSION_INFO[type].intensity,
    blocks,
    estimatedMinutes: estimateMinutes(blocks),
    rules,
    flags,
  };
}

/**
 * Bodybuilding path: a recovery-driven split (BB-RECOVERY-SPLIT) on the lifting days of the
 * week layout (BB-TEMPLATE), easy cardio from `bbCardio`, then the shared deload, readiness,
 * progression and time-budget rules. The endurance interference guards don't apply.
 */
function suggestBodybuilding(snap: TrainingSnapshot, date: LocalDate): Suggestion {
  const rules: FiredRule[] = [];
  const flags: FiredRule[] = [];
  const s = snap.settings;
  const week = bbWeek(s);
  const day = week[weekdayOf(date)];
  const planned = snap.plan?.days.find((d) => d.day === date);
  let type: SessionType;
  let cardio = day.cardio;

  if (planned) {
    type = planned.sessionType;
    rules.push({
      id: 'PLAN',
      message: `Your plan has ${SESSION_INFO[type].title.toLowerCase()} on ${DAY_NAME[weekdayOf(date)]}.`,
    });
  } else if (day.kind === 'lift') {
    const pastOnly = snap.workouts.filter((w) => w.endedAt <= snap.now);
    const pick = pickRecoverySplit(
      bbSplit(s.daysPerWeek),
      muscleRecovery(pastOnly, snap.now),
      hoursSinceTrained(pastOnly, snap.now),
    );
    rules.push({
      id: 'BB-TEMPLATE',
      message: `${s.daysPerWeek} lifting days a week: ${DAY_NAME[weekdayOf(date)]} is a lifting day.`,
    });
    if (pick.type) {
      type = pick.type;
      rules.push({
        id: 'BB-RECOVERY-SPLIT',
        message: `${SESSION_INFO[type].title}: ${pick.reason}.`,
      });
    } else {
      type = 'rest';
      cardio = s.bbCardio > 0;
      rules.push({
        id: 'BB-REST-RECOMMENDED',
        message: `Rest recommended: ${pick.reason}.${cardio ? ' Easy cardio is fine.' : ''}`,
      });
    }
  } else {
    type = cardio ? 'easy' : 'rest';
    rules.push({
      id: 'BB-TEMPLATE',
      message: cardio
        ? `${DAY_NAME[weekdayOf(date)]} is an off day with easy cardio (${s.bbCardio} a week for heart health).`
        : `${DAY_NAME[weekdayOf(date)]} is a rest day.`,
    });
  }

  // Readiness and deload, as on the hybrid path.
  const readinessToday = snap.readiness.find((r) => r.day === date);
  const band = readinessToday ? readinessBand(readinessToday.score) : null;
  let deload = isScheduledDeload(snap, date);
  if (deload)
    rules.push({ id: 'DELOAD-SCHEDULED', message: 'Deload week: same loads, ~40% fewer sets.' });
  const recent = [...snap.readiness]
    .filter((r) => r.day <= date)
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(0, 5);
  if (!deload && recent.filter((r) => r.score <= 66).length >= 3) {
    deload = true;
    rules.push({
      id: 'DELOAD-READINESS',
      message:
        '3 of your last 5 check-ins were amber or red → deload today; consider a deload week.',
    });
  }
  const stalled = stalledLifts(snap);
  if (stalled.length >= 2)
    flags.push({
      id: 'DELOAD-STALL',
      message: `${stalled.join(', ')} haven't improved in 3 sessions; consider a deload.`,
    });

  let lowImpact = false;
  if (band === 'red' && type !== 'rest') {
    const before = type;
    type = SESSION_INFO[type].intensity === 'easy' ? type : 'easy';
    lowImpact = true;
    rules.push({
      id: 'READINESS-RED',
      message: `Readiness ${readinessToday!.score}/100 → ${before === type ? 'keep it easy and low impact' : 'easy low-impact cardio instead of lifting'}.`,
    });
  } else if (band === 'amber' && type !== 'rest') {
    rules.push({
      id: 'READINESS-AMBER',
      message: `Readiness ${readinessToday!.score}/100 → one set fewer, RPE capped at 7.`,
    });
  } else if (!band) {
    flags.push({
      id: 'READINESS-MISSING',
      message: 'No check-in today. Check in for a session tuned to how you feel.',
    });
  }

  const ctx: BuildContext = {
    settings: s,
    exercises: snap.exercises,
    history: snap.history,
    weekIndex: weekIndexOf(snap, date),
    ergOnly: false,
    lowImpact: true,
    today: date,
  };
  const progression: FiredRule[] = [];
  let blocks = buildBlocks(type, { ...ctx, lowImpact: lowImpact || ctx.lowImpact }, progression);
  if (type === 'easy') {
    for (const b of blocks) b.title = 'Easy cardio: conversational pace';
  }
  if (cardio && SESSION_INFO[type].strength) {
    blocks.push(...zone2Finisher(ctx, 20));
    rules.push({ id: 'BB-CARDIO', message: '20 min easy Zone 2 after lifting, for heart health.' });
  }
  if (deload) applyDeload(blocks);
  if (band) adjustForReadiness(blocks, band);
  blocks = fitTimeBudget(blocks, s.sessionMinutes, rules);
  rules.push(...progression);
  return bbResult(date, type, blocks, rules, flags);
}

/** A bodybuilding week: lifting days rotate through the split, starting where recovery points. */
function planWeekBodybuilding(
  snap: TrainingSnapshot,
  weekStart: LocalDate,
  weekIndex: number,
): WeekPlan {
  const s = snap.settings;
  const deload = (weekIndex + 1) % s.deloadEvery === 0;
  const week = bbWeek(s);
  const split = bbSplit(s.daysPerWeek);
  const past = snap.workouts.filter((w) => w.endedAt <= snap.now);
  const first = pickRecoverySplit(
    split,
    muscleRecovery(past, snap.now),
    hoursSinceTrained(past, snap.now),
  );
  // Continue the rotation across weeks so a plan doesn't restart on the same session.
  const liftsPerWeek = Object.values(week).filter((d) => d.kind === 'lift').length;
  let next =
    (Math.max(0, split.indexOf(first.type ?? split[0]!)) + weekIndex * liftsPerWeek) % split.length;
  const days: Suggestion[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    const day = week[weekdayOf(date)];
    const type: SessionType =
      day.kind === 'lift' ? split[next++ % split.length]! : day.cardio ? 'easy' : 'rest';
    const rules: FiredRule[] = [
      {
        id: day.kind === 'lift' ? 'BB-RECOVERY-SPLIT' : 'BB-TEMPLATE',
        message: SESSION_INFO[type].title,
      },
    ];
    if (deload)
      rules.push({ id: 'DELOAD-SCHEDULED', message: `Week ${weekIndex + 1} is a deload week.` });
    const ctx: BuildContext = {
      settings: s,
      exercises: snap.exercises,
      history: snap.history,
      weekIndex,
      ergOnly: false,
      lowImpact: true,
      today: date,
    };
    let blocks = buildBlocks(type, ctx, []);
    if (type === 'easy') for (const b of blocks) b.title = 'Easy cardio: conversational pace';
    if (day.cardio && SESSION_INFO[type].strength) {
      blocks.push(...zone2Finisher(ctx, 20));
      rules.push({ id: 'BB-CARDIO', message: '20 min easy Zone 2 finisher.' });
    }
    if (deload) applyDeload(blocks);
    blocks = fitTimeBudget(blocks, s.sessionMinutes, rules);
    days.push(bbResult(date, type, blocks, rules, []));
  }
  return { weekStart, deload, days };
}
