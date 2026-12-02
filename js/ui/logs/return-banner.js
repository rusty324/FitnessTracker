// On Today: after a layoff, one card that says how far the plan is scaled
// back and for how long (js/detraining.js). The per-exercise detail is on the
// exercises' own chips; this is the plan-level view. Derived each render and
// never stored; ✕ hides it for the rest of the day.
import { DETRAINING } from '../../config.js';
import { readiness } from '../../detraining.js';
import * as store from '../../storage/store.js';
import { el } from '../components.js';
import { render } from '../logs-tab.js';

const SEEN_KEY = 'ft.returnSeen';
const pct = (f) => `${Math.round(f * 100)}%`;

// The banner's lines for a readiness() result (pure, so the tests can read them).
export function returnLines({ aerobic, strength }) {
  const full = DETRAINING.rampSessions + 1; // the session on which the plan is back to 100%
  const lines = [];
  if (aerobic?.phase === 'return') {
    lines.push(`Cardio: ${aerobic.gapDays} days since your last session. Targets start at ${pct(aerobic.factor)} of the plan and are back to full by session ${full}.`);
  } else if (aerobic?.phase === 'ramp') {
    lines.push(`Cardio: session ${aerobic.step + 1} since you came back. Targets are at ${pct(aerobic.factor)} of the plan, back to full by session ${full}.`);
  }
  // Strength has no scaled phase to describe after the first session back: its
  // loads climb by the usual add-weight rule, and bodyweight work has its own chips.
  if (strength?.phase === 'return') {
    lines.push(`Strength: ${strength.gapDays} days since you last lifted. Start at about ${pct(strength.factor)} of your last weights; they come back as the reps do.`);
  }
  return lines;
}

export function returnBanner(today) {
  let seen = null;
  try { seen = localStorage.getItem(SEEN_KEY); } catch { /* blocked */ }
  if (seen === today) return null;
  const lines = returnLines(readiness({
    logs: store.get('logs'), activities: store.getActivityEntries(),
    exercises: store.get('exercises'), matches: store.get('matches'), today,
  }));
  if (!lines.length) return null;
  return el('div', { class: 'card review-banner', dataset: { banner: 'return' } },
    el('div', { class: 'row-main' },
      el('div', { class: 'row-title' }, 'Easing back in'),
      lines.map((l) => el('div', { class: 'row-sub' }, l))),
    el('button', {
      class: 'sug-x', type: 'button', 'aria-label': 'Dismiss',
      onclick: () => { try { localStorage.setItem(SEEN_KEY, today); } catch { /* blocked */ } render(); },
    }, '✕'));
}
