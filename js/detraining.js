// Detraining: how much of a capacity is left after time off, and how to climb
// back. Advisory and derived at read time from what was done and when —
// nothing here is ever stored, and the plan is never edited. Pure.
//
// retention(days, domain)       share of the old level kept after `days` off (0–1]
// layoffState({ dates, today }) where you are: ready | return | ramp, and the factor
//                               to apply to the plan's targets today
// returnTarget(target, factor)  a cardio target scaled by that factor
// cardioReturn(...)             the cardio suggestion (same shape as progression.js)
// readiness(...)                per-domain state for the Today banner
//
// Two curves because the two systems fade at different speeds (config.js
// DETRAINING): strength is kept for weeks, aerobic fitness starts falling in
// the first one or two. The factor is applied to what the plan asks for — a
// load for strength (progression.js), a duration / distance / rounds for
// cardio — and the ramp climbs back over DETRAINING.rampSessions sessions so
// the second run back isn't a jump from 75% to 100%.

import { CARDIO_SPORTS, DETRAINING, PROGRESSION } from './config.js';
import { diffDays } from './dates.js';
import { cardioItems, isCardioExercise } from './cardio.js';

export const domainOf = (exercise) => (isCardioExercise(exercise) ? 'aerobic' : 'strength');

export function retention(days, domain = 'strength') {
  const p = DETRAINING[domain] ?? DETRAINING.strength;
  if (!Number.isFinite(days) || days <= p.graceDays) return 1;
  return p.floor + (1 - p.floor) * Math.exp(-(days - p.graceDays) / p.tauDays);
}

/**
 * Where the person is relative to the plan, from the dates they did the
 * thing (any order, repeats fine). Dates on or after `today` are ignored.
 *
 * -> null                      nothing done yet: nothing to adjust
 *  | { phase: 'ready',  factor: 1, gapDays }
 *  | { phase: 'return', factor, gapDays }                 off ≥ layoffDays
 *  | { phase: 'ramp',   factor, gapDays, step, of, from } climbing back; step =
 *                                sessions done since the return, from = the
 *                                retention it started at
 */
export function layoffState({ dates = [], today, domain = 'strength' }) {
  const ds = [...new Set(dates.filter((d) => d && d < today))].sort().reverse();
  if (!ds.length) return null;
  const gapDays = diffDays(ds[0], today);
  const layoff = PROGRESSION.layoffDays;
  const ready = { phase: 'ready', factor: 1, gapDays };
  const material = (f) => 1 - f >= DETRAINING.minEffect;
  if (gapDays >= layoff) {
    const factor = retention(gapDays, domain);
    return material(factor) ? { phase: 'return', factor, gapDays } : ready;
  }

  // Most recent return: the newest session that came after a layoff-sized gap.
  // (The loop stops short of the last rung: by then the factor is back to 1.)
  const of = DETRAINING.rampSessions;
  for (let i = 0; i < Math.min(of - 1, ds.length - 1); i++) {
    if (diffDays(ds[i + 1], ds[i]) < layoff) continue;
    const from = retention(diffDays(ds[i + 1], ds[i]), domain);
    const step = i + 1; // sessions since (and including) the return one
    const factor = from + (1 - from) * (step / of);
    return material(factor) ? { phase: 'ramp', factor, gapDays, step, of, from } : ready;
  }
  return ready;
}

// ---------- cardio ----------

const roundTo = (v, unit) => Math.round(v / unit) * unit;

// A cardio target scaled by `factor`: one continuous effort's time or
// distance, or an interval workout's rounds (work/recovery stay as planned).
// Anything else comes back unchanged. Rounded to friendly numbers — 22:30
// and 4.6 km, not 22:09 and 4.57 km — and never below a token amount.
export function returnTarget(t = {}, factor = 1) {
  const out = { ...t };
  if (t.kind === 'intervals') {
    out.rounds = Math.max(1, Math.round((t.rounds ?? 1) * factor));
    out.totalSec = out.rounds * ((t.workSec ?? 0) + (t.recoverySec ?? 0));
  } else if (t.kind === 'duration' && (t.sets ?? 1) <= 1 && t.durationSec != null) {
    out.durationSec = Math.min(t.durationSec, Math.max(roundTo(t.durationSec * factor, 30), 60));
  } else if (t.kind === 'distance' && t.distanceM != null) {
    out.distanceM = Math.min(t.distanceM, Math.max(roundTo(t.distanceM * factor, 100), 200));
  }
  return out;
}

const SAME = (a, b) => ['rounds', 'durationSec', 'distanceM'].every((k) => a[k] === b[k]);
const pct = (f) => `${Math.round(f * 100)}%`;
const fmtDate = (ds) => {
  const [y, m, d] = ds.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/**
 * The cardio suggestion for a planned item: the plan's target scaled by the
 * aerobic factor while returning or ramping back, else null. Same shape as
 * progression.js's suggestions (kind 'return'), plus the scaled `target`.
 *
 * @param {object} o
 * @param {object} o.plannedTarget  the plan item's target
 * @param {string[]} o.dates        when this sport was last done (logs + synced activities)
 * @param {string} o.today
 * @param {string} [o.sportLabel]   "run" — for the reason text
 */
export function cardioReturn({ plannedTarget, dates, today, sportLabel = 'cardio' }) {
  if (!plannedTarget) return null;
  const st = layoffState({ dates, today, domain: 'aerobic' });
  if (!st || st.phase === 'ready') return null;
  const target = returnTarget(plannedTarget, st.factor);
  if (SAME(target, plannedTarget)) return null; // nothing scalable, or rounding left it as planned
  const last = [...new Set(dates.filter((d) => d < today))].sort().pop();
  const reason = st.phase === 'return'
    ? `${st.gapDays} days since your last ${sportLabel} (${fmtDate(last)}). Aerobic fitness fades faster than strength, so this is ${pct(st.factor)} of the plan.`
    : `Rebuilding: session ${st.step + 1} since you came back. This is ${pct(st.factor)} of the plan; the full plan returns at session ${st.of + 1}.`;
  return { kind: 'return', target, factor: st.factor, phase: st.phase, gapDays: st.gapDays, reason, basis: { date: last, sets: [] } };
}

// When this exercise's sport was last done, before `today`: manual logs and
// synced/imported activities alike, so a run recorded only on the watch isn't
// mistaken for a layoff. Impact and shin tolerance are sport-specific, so a
// bike ride doesn't count toward a run; an exercise whose modality isn't a
// listed sport (a custom cardio one) counts any cardio.
export function cardioDatesFor({ exercise, logs = [], activities = [], exercises = [], matches = [], today }) {
  const sport = CARDIO_SPORTS.some((s) => s.id === exercise?.modality) ? exercise.modality : null;
  return cardioItems({ logs, activities, exercises, matches })
    .filter((i) => i.date < today && (!sport || i.sport === sport))
    .map((i) => i.date);
}

// ---------- the whole picture, for the Today banner ----------

/**
 * Per-domain state from everything done: strength = any logged non-cardio
 * work; aerobic = every cardio entry, manual or synced, deduplicated the way
 * gear mileage is. -> { strength, aerobic } each a layoffState() or null.
 */
export function readiness({ logs = [], activities = [], exercises = [], matches = [], today }) {
  const lib = new Map(exercises.map((e) => [e.id, e]));
  const strengthDates = logs
    .filter((l) => {
      const ex = lib.get(l.exerciseId);
      return ex && !isCardioExercise(ex) && ex.category !== 'mobility';
    })
    .map((l) => l.date);
  const aerobicDates = cardioItems({ logs, activities, exercises, matches }).map((i) => i.date);
  return {
    strength: layoffState({ dates: strengthDates, today, domain: 'strength' }),
    aerobic: layoffState({ dates: aerobicDates, today, domain: 'aerobic' }),
  };
}
