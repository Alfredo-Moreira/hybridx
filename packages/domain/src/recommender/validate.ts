// Week invariants, used to check plans proposed over MCP (docs/architecture/mcp.md, propose_plan).
import { HARD_AEROBIC, SESSION_INFO, loadsLegsHard } from './templates.ts';
import type { FiredRule, PlannedDay } from './types.ts';
import type { TrainingPath } from '@hybridx/shared';

/** Warnings for a run of planned days (sorted by date). Empty means the plan respects the rules. */
export function validatePlan(
  days: readonly PlannedDay[],
  path: TrainingPath = 'hybrid',
): FiredRule[] {
  const sorted = [...days].sort((a, b) => a.day.localeCompare(b.day));
  const warnings: FiredRule[] = [];
  const hard: boolean[] = [];
  sorted.forEach((d, i) => hard.push(loadsLegsHard(d.sessionType, i > 0 && hard[i - 1]!)));

  for (let i = 1; i < sorted.length; i++) {
    if (hard[i] && hard[i - 1]) {
      warnings.push({
        id: 'WEEK-NO-B2B-HARD-LEGS',
        message: `${sorted[i - 1]!.day} and ${sorted[i]!.day} are both hard on the legs.`,
      });
    }
  }

  for (let start = 0; start < sorted.length; start += 7) {
    const week = sorted.slice(start, start + 7);
    const wHard = hard.slice(start, start + 7);
    const label = `Week starting ${week[0]!.day}`;
    if (wHard.filter(Boolean).length > 2) {
      warnings.push({
        id: 'WEEK-HARD-LEGS-MAX2',
        message: `${label}: more than 2 hard-legs days.`,
      });
    }
    if (week.length === 7 && !week.some((d) => d.sessionType === 'rest')) {
      warnings.push({ id: 'WEEK-REST-DAY', message: `${label}: no full rest day.` });
    }
    if (!week.some((d) => SESSION_INFO[d.sessionType].strength)) {
      warnings.push({ id: 'WEEK-BOTH-MODALITIES', message: `${label}: no strength session.` });
    }
    // The bodybuilding path makes cardio optional (bbCardio can be 0).
    if (path === 'hybrid' && !week.some((d) => SESSION_INFO[d.sessionType].aerobic)) {
      warnings.push({ id: 'WEEK-BOTH-MODALITIES', message: `${label}: no aerobic session.` });
    }
    if (week.filter((d) => HARD_AEROBIC.has(d.sessionType)).length > 2) {
      warnings.push({
        id: 'HARD-CAP-WEEK',
        message: `${label}: more than 2 hard aerobic sessions.`,
      });
    }
  }
  return warnings;
}
