// Detraining: what's left after time off, and the climb back (js/detraining.js).
// The pure maths first — the curve, the ramp, the cardio targets, and how
// progression.js uses them for weights and ladders — then the real Today page
// at phone width: the banner, the cardio chip, the log form's prefill.
import { BASE, chromium, reporter, sessionsStartOpen } from './lib.mjs';

const { step, done } = reporter();
const browser = await (await chromium()).launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await sessionsStartOpen(page);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(BASE);
await page.waitForSelector('.tabbar button');

const g = await page.evaluate(async () => {
  const D = await import('/js/detraining.js');
  const P = await import('/js/progression.js');
  const B = await import('/js/ui/logs/return-banner.js');
  const today = '2026-12-01';
  const day = (back) => { const d = new Date(2026, 11, 1 - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const st = (dates, domain = 'aerobic') => D.layoffState({ dates, today, domain });

  const bar = { name: 'Bench', modality: 'barbell', measurementType: 'reps' };
  const fixed = { kind: 'reps', sets: 4, reps: 8 };
  const S = (date, kg, reps = [8, 8, 8, 8]) => ({ date, variantLevel: null, mode: 'full', sets: reps.map((r) => ({ reps: r, weightKg: kg })) });
  const bench = (back, o = {}) => P.suggestNext({ exercise: bar, plannedTarget: fixed, history: [S(day(back), 135 / 2.20462262)], today, units: 'imperial', ...o });

  const ladder = { name: 'Push-Up', modality: 'bodyweight', measurementType: 'reps',
    variants: [{ level: 1, name: 'Wall' }, { level: 2, name: 'Incline' }, { level: 3, name: 'Floor' }] };
  const V = (date, lvl, reps) => ({ date, variantLevel: lvl, mode: 'full', sets: reps.map((r) => ({ reps: r, weightKg: 0 })) });
  const tgt = { kind: 'reps', sets: 3, reps: 10, variantLevel: 2 };
  const vs = (history) => P.suggestNext({ exercise: ladder, plannedTarget: tgt, history, today });

  const ex = (id, modality, category = 'cardio') => ({ id, name: id, modality, category, measurementType: 'duration' });
  const exercises = [ex('run', 'run'), ex('bike', 'bike'), { id: 'bench', name: 'Bench', modality: 'barbell', category: 'strength', measurementType: 'reps' }];
  const logs = [
    { id: 'l1', date: day(40), exerciseId: 'run', actual: { movingSec: 1500 } },
    { id: 'l2', date: day(3), exerciseId: 'bike', actual: { movingSec: 1800 } },
    { id: 'l3', date: day(36), exerciseId: 'bench', actual: { sets: 3, reps: 8, weight: 60 } },
  ];
  // A run recorded only on the watch, two days ago.
  const activities = [{ id: 'a1', date: day(2), type: 'RUNNING', name: 'Easy run', movingSec: 1500, distanceM: 4000 }];
  const runEx = exercises[0];

  return {
    ret: [7, 14, 21, 28, 30, 60, 180].map((d) => [D.retention(d, 'strength'), D.retention(d, 'aerobic')]),
    retBad: [D.retention(NaN), D.retention(-5), D.retention(undefined)],
    none: st([]), future: st(['2026-12-05']), ready: st([day(10)]),
    ret34: st([day(34)]), ret34s: st([day(34)], 'strength'),
    unsorted: st([day(40), day(34), day(34), day(50)]).gapDays,
    tiny: st([day(21)], 'strength'), // 21 days: strength has lost ~3%
    ramp1: st([day(2), day(40)]), ramp2: st([day(1), day(3), day(40)]), ramp3: st([day(1), day(3), day(5), day(40)]),
    steady: st([day(2), day(4), day(6)]),
    t: {
      dur: D.returnTarget({ kind: 'duration', durationSec: 1800 }, 0.7033),
      dist: D.returnTarget({ kind: 'distance', distanceM: 5000 }, 0.7033),
      intervals: D.returnTarget({ kind: 'intervals', rounds: 8, workSec: 60, recoverySec: 120, totalSec: 1440 }, 0.7033),
      reps: D.returnTarget({ kind: 'reps', sets: 3, reps: 10 }, 0.7),
      timedSets: D.returnTarget({ kind: 'duration', sets: 3, durationSec: 30 }, 0.7),
      floor: D.returnTarget({ kind: 'duration', durationSec: 90 }, 0.5),
      same: D.returnTarget({ kind: 'duration', durationSec: 1800 }, 1),
    },
    cardio: D.cardioReturn({ plannedTarget: { kind: 'duration', durationSec: 1800 }, dates: [day(34)], today, sportLabel: 'run' }),
    cardioReady: D.cardioReturn({ plannedTarget: { kind: 'duration', durationSec: 1800 }, dates: [day(5)], today }),
    cardioNoTarget: D.cardioReturn({ plannedTarget: null, dates: [day(34)], today }),
    cardioRamp: D.cardioReturn({ plannedTarget: { kind: 'duration', durationSec: 1800 }, dates: [day(2), day(40)], today }),
    cardioUnscalable: D.cardioReturn({ plannedTarget: { kind: 'reps', sets: 3, reps: 10 }, dates: [day(34)], today }),

    // Strength: the user's own example — 135 lb for 4 × 8.
    bench14: bench(14).kind, bench30: bench(30), bench60: bench(60), bench90: bench(90),
    benchOneStep: P.suggestNext({ exercise: { ...bar, modality: 'dumbbell' }, plannedTarget: fixed, history: [S(day(25), 20 / 2.20462262)], today, units: 'imperial' }),
    benchMetric: P.suggestNext({ exercise: bar, plannedTarget: fixed, history: [S(day(34), 60)], today, units: 'metric' }),
    benchAfterReturn: P.suggestNext({ exercise: bar, plannedTarget: fixed, today, units: 'imperial',
      history: [S(day(2), 125 / 2.20462262), S(day(32), 135 / 2.20462262)] }),

    // Bodyweight ladder: keep the rung, scale the reps.
    vRet: vs([V(day(34), 2, [10, 10, 10])]),
    vRamp: vs([V(day(2), 2, [9, 9, 9]), V(day(36), 2, [10, 10, 10])]),
    // Two sessions short of the plan's 10 right after a return must not regress…
    vNoRegress: vs([V(day(1), 2, [9, 9, 9]), V(day(3), 2, [9, 9, 9]), V(day(40), 2, [10, 10, 10])]),
    // …but the same shortfall in steady training still does.
    vRegress: vs([V(day(1), 2, [7, 8, 8]), V(day(3), 2, [6, 8, 8])]).kind,
    // A 3-rep plan × 0.93 rounds back to 3: no change, so the normal rules apply.
    vShort: P.suggestNext({ exercise: ladder, plannedTarget: { ...tgt, reps: 3 }, history: [V(day(25), 2, [3, 3, 3])], today }).kind,

    // What's been done, as the banner sees it: the watch run counts for run, not for bike.
    runDates: D.cardioDatesFor({ exercise: runEx, logs, activities, exercises, today }),
    bikeDates: D.cardioDatesFor({ exercise: exercises[1], logs, activities, exercises, today }),
    ready2: D.readiness({ logs, activities, exercises, today }),
    readyNoWatch: D.readiness({ logs: [logs[0], logs[2]], activities: [], exercises, today }),
    lines: B.returnLines(D.readiness({ logs: [logs[0], logs[2]], activities: [], exercises, today })),
    linesRamp: B.returnLines({ aerobic: st([day(2), day(40)]), strength: st([day(2), day(40)], 'strength') }),
    linesNone: B.returnLines({ aerobic: null, strength: null }),
  };
});
const near = (a, b, e = 0.005) => Math.abs(a - b) < e;
const lb = (kg) => Math.round(kg * 2.20462262 * 10) / 10;

// ---------- the curve ----------
step('retention: nothing lost inside the grace period (strength 14 d, aerobic 7 d)', g.ret[0][0] === 1 && g.ret[1][0] === 1 && g.ret[0][1] === 1);
step('strength keeps ~94% at 4 weeks, ~84% at 2 months', near(g.ret[3][0], 0.938) && near(g.ret[5][0], 0.839), JSON.stringify(g.ret));
step('aerobic keeps ~75% at 4 weeks (1.5 of 2 miles), and fades faster than strength at every gap',
  near(g.ret[3][1], 0.748) && g.ret.slice(1).every(([s, a]) => a <= s), JSON.stringify(g.ret));
step('both settle at their floors, never below', near(g.ret[6][0], 0.72, 0.01) && near(g.ret[6][1], 0.5, 0.01) && g.ret[6][0] > 0.7 && g.ret[6][1] > 0.5);
step('retention is monotone non-increasing in days',
  [0, 1, 2, 3, 4, 5].every((i) => g.ret[i][0] >= g.ret[i + 1][0] && g.ret[i][1] >= g.ret[i + 1][1]));
step('garbage in (NaN, negative, undefined) is "no loss"', g.retBad.every((v) => v === 1));

// ---------- the state ----------
step('no history: nothing to say; dates on or after today are ignored', g.none === null && g.future === null);
step('10 days off: ready, factor 1', g.ready.phase === 'ready' && g.ready.factor === 1 && g.ready.gapDays === 10);
step('34 days off: a return at the aerobic factor (70%)', g.ret34.phase === 'return' && near(g.ret34.factor, 0.703) && g.ret34.gapDays === 34);
step('…and the strength factor (92%)', g.ret34s.phase === 'return' && near(g.ret34s.factor, 0.915));
step('dates may arrive unsorted with repeats', g.unsorted === 34);
step('3% or less is not worth a flag: 21 days of strength is a return only because it is just over 3%', g.tiny.phase === 'return' && near(g.tiny.factor, 0.967));
step('ramp: 2 days after coming back from 38 off → session 2 at ~79%',
  g.ramp1.phase === 'ramp' && g.ramp1.step === 1 && g.ramp1.of === 3 && near(g.ramp1.factor, 0.785), JSON.stringify(g.ramp1));
step('ramp: the next one is higher (~89%)', g.ramp2.phase === 'ramp' && g.ramp2.step === 2 && g.ramp2.factor > g.ramp1.factor && near(g.ramp2.factor, 0.895), JSON.stringify(g.ramp2));
step('ramp: after three sessions back it is the plan again', g.ramp3.phase === 'ready' && g.ramp3.factor === 1);
step('steady training: ready', g.steady.phase === 'ready');

// ---------- cardio targets ----------
step('duration: 30 min × 70% → 21 min (rounded to 30 s)', g.t.dur.durationSec === 1260);
step('distance: 5 km × 70% → 3.5 km (rounded to 100 m)', g.t.dist.distanceM === 3500);
step('intervals: 8 rounds → 6, work and recovery as planned, total recomputed',
  g.t.intervals.rounds === 6 && g.t.intervals.workSec === 60 && g.t.intervals.recoverySec === 120 && g.t.intervals.totalSec === 1080, JSON.stringify(g.t.intervals));
step('reps targets and multi-set timed holds are untouched (strength is handled by load)',
  g.t.reps.reps === 10 && g.t.timedSets.durationSec === 30 && g.t.timedSets.sets === 3);
step('never below a token amount (90 s × 50% → 60 s) and never above the plan', g.t.floor.durationSec === 60 && g.t.same.durationSec === 1800);
step('cardioReturn: scaled target, the reason says the gap, the sport and the share',
  g.cardio.kind === 'return' && g.cardio.target.durationSec === 1260 && /34 days since your last run/.test(g.cardio.reason) && /70% of the plan/.test(g.cardio.reason), g.cardio.reason);
step('…nothing while ready, with no target, or with nothing scalable', g.cardioReady === null && g.cardioNoTarget === null && g.cardioUnscalable === null);
step('…and while ramping it says which session it is', g.cardioRamp.phase === 'ramp' && /session 2 since you came back/.test(g.cardioRamp.reason) && /session 4/.test(g.cardioRamp.reason), g.cardioRamp.reason);

// ---------- strength loads ----------
step('bench 135 lb: 14 days off → normal progression (add), no trim', g.bench14 === 'add');
step('bench 135 lb, 4 × 8, a month off → 125 lb (not the flat 0.9 → 120)', g.bench30.kind === 'return' && lb(g.bench30.weightKg) === 125 && near(g.bench30.factor, 0.93), JSON.stringify(g.bench30));
step('…two months → 115 lb, three → 105 lb', lb(g.bench60.weightKg) === 115 && lb(g.bench90.weightKg) === 105);
step('…the reason names the gap and how the weight climbs back', /30 days since/.test(g.bench30.reason) && /add back as the reps come/.test(g.bench30.reason), g.bench30.reason);
step('a trim smaller than one plate step is no change: 20 lb dumbbells after 25 days fall through to normal rules', g.benchOneStep.kind !== 'return', g.benchOneStep.kind);
step('metric: 60 kg after 34 days → 55 kg (×0.915, 2.5 kg steps)', g.benchMetric.kind === 'return' && g.benchMetric.weightKg === 55);
step('the session after a return uses the normal rule: 8/8/8/8 at 125 → add to 130', g.benchAfterReturn.kind === 'add' && lb(g.benchAfterReturn.weightKg) === 130, JSON.stringify(g.benchAfterReturn));

// ---------- bodyweight ladders ----------
step('ladder: a month off keeps level 2 and trims reps 10 → 9', g.vRet.kind === 'return' && g.vRet.variantLevel === 2 && g.vRet.repsMin === 9 && g.vRet.repsMax === 9, JSON.stringify(g.vRet));
step('ladder: ramping, the reps are still below the plan (9 of 10 at ~92%)', g.vRamp.kind === 'return' && /Rebuilding: session 2 since you came back/.test(g.vRamp.reason), JSON.stringify(g.vRamp));
step('ladder: falling short of the plan while rebuilding does not regress', g.vNoRegress.kind !== 'regress', g.vNoRegress.kind);
step('ladder: the same shortfall in steady training still regresses', g.vRegress === 'regress');
step('ladder: when rounding leaves the reps as planned there is no return chip', g.vShort !== 'return', g.vShort);

// ---------- what counts as "done" ----------
step('run dates include the watch-recorded run; bike dates do not include it',
  g.runDates.length === 2 && g.runDates.includes('2026-11-29') && g.bikeDates.length === 1 && !g.bikeDates.includes('2026-11-29'), JSON.stringify([g.runDates, g.bikeDates]));
step('readiness: cardio resumed 3 days ago after 37 off, so it is ramping (the watch run counts: 2 days since, not 40); strength (36 days) is a return',
  g.ready2.aerobic.phase === 'ramp' && g.ready2.aerobic.gapDays === 2 && g.ready2.strength.phase === 'return' && g.ready2.strength.gapDays === 36, JSON.stringify(g.ready2));
step('without the watch run, aerobic is a return too (40 days)', g.readyNoWatch.aerobic.phase === 'return' && g.readyNoWatch.aerobic.gapDays === 40);
step('banner text: cardio and strength lines with the gap, the share and when it is back to full',
  g.lines.length === 2 && /Cardio: 40 days/.test(g.lines[0]) && /back to full by session 4/.test(g.lines[0]) && /Strength: 36 days/.test(g.lines[1]), JSON.stringify(g.lines));
step('banner text while ramping: cardio only (loads climb by the add-weight rule)', g.linesRamp.length === 1 && /session 2 since you came back/.test(g.linesRamp[0]), JSON.stringify(g.linesRamp));
step('banner text with no state: nothing', g.linesNone.length === 0);

// ---------- Today ----------
await page.evaluate(async () => {
  const m = await import('/js/models.js');
  const p = (n) => String(n).padStart(2, '0');
  const d = (back) => { const x = new Date(); x.setDate(x.getDate() - back); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; };
  const run = { ...m.makeExercise({ name: 'Easy Run', category: 'cardio', modality: 'run', measurementType: 'duration' }), id: 'ex-run' };
  const walk = { ...m.makeExercise({ name: 'Brisk Walk', category: 'cardio', modality: 'walk', measurementType: 'duration' }), id: 'ex-walk' };
  const bench = { ...m.makeExercise({ name: 'Barbell Bench Press', modality: 'barbell' }), id: 'ex-bench' };
  const plan = m.makePlan({ name: 'Base', startDate: d(0) });
  const week = m.makeWeek(1);
  const session = { ...m.makeSession({ label: 'Run day', dayOffset: 0 }), id: 's1' };
  const warm = m.makeBlock({ type: 'warmup' });
  warm.items.push({ ...m.makeBlockItem({ exerciseId: walk.id, target: { kind: 'duration', durationSec: 600 } }), id: 'pi-walk' });
  const main = m.makeBlock({ type: 'cardio' });
  main.items.push({ ...m.makeBlockItem({ exerciseId: run.id, target: { kind: 'duration', durationSec: 1800 } }), id: 'pi-run' });
  main.items.push({ ...m.makeBlockItem({ exerciseId: bench.id, target: { kind: 'reps', sets: 4, reps: 8 } }), id: 'pi-bench' });
  session.blocks.push(warm, main);
  week.sessions.push(session);
  plan.weeks.push(week);
  localStorage.clear();
  localStorage.setItem('ft.welcomed', '1');
  localStorage.setItem('ft.units', JSON.stringify({ weight: 'lb', distance: 'mi', length: 'in' }));
  localStorage.setItem('ft.data.data/exercises.json', JSON.stringify([run, walk, bench]));
  localStorage.setItem('ft.data.data/plans.json', JSON.stringify([plan]));
  localStorage.setItem('ft.data.data/logs.json', JSON.stringify([
    { ...m.makeLogEntry({ date: d(34), exerciseId: run.id, actual: { movingSec: 1800 } }), id: 'r1' },
    { ...m.makeLogEntry({ date: d(34), exerciseId: bench.id, actual: { sets: 4, reps: 8, weight: 135 / 2.20462262 } }), id: 'b1' },
  ]));
});
await page.reload();
await page.waitForSelector('.session-toggle, .ex-card');
const banner = page.locator('[data-banner="return"]');
step('Today: the banner "Easing back in" shows both lines',
  (await banner.count()) === 1 && /Easing back in/.test(await banner.textContent()) && /Cardio: 34 days/.test(await banner.textContent()) && /Strength: 34 days/.test(await banner.textContent()),
  await banner.textContent().catch(() => 'none'));
const runCard = page.locator('.ex-card[data-item="pi-run"]');
const chip = runCard.locator('.sug-chip');
step('the run card: a chip "Ease back in" with the scaled target (21 min)', /Ease back in: 21m|Ease back in: 21 min/.test(await chip.locator('.sug-title').textContent()), await chip.locator('.sug-title').textContent());
step('…the plan beside it', /Plan: 30m.*Suggested: 21m|Plan: 30 min.*Suggested: 21 min/.test(await chip.locator('.sug-plan').textContent()), await chip.locator('.sug-plan').textContent());
step('…and the reason names the gap', /34 days since your last run/.test(await chip.locator('.sug-reason').textContent()));
step('the warm-up walk is never scaled: no chip on it', (await page.locator('.ex-card[data-item="pi-walk"] .sug-chip').count()) === 0);
step('the bench card previews its return weight (↓ Ease back in: 125 lb)', /↓\s*Ease back in: 125 lb/.test(await page.textContent('.ex-card[data-item="pi-bench"]')), await page.textContent('.ex-card[data-item="pi-bench"]'));

await runCard.locator('.ex-head').click();
await page.waitForSelector('[data-name="duration"]');
step('tapping the run opens the log form already at the suggested 21:00, not the planned 30:00', (await page.inputValue('[data-name="duration"]')) === '21:00', await page.inputValue('[data-name="duration"]'));
await page.keyboard.press('Escape');
await page.evaluate(() => document.querySelector('.modal-backdrop, .modal')?.remove());

step('nothing about this is stored: no suggestion, factor or banner state in the data files',
  await page.evaluate(() => !Object.keys(localStorage).filter((k) => k.startsWith('ft.data.')).some((k) => /factor|ease back|rebuilding/i.test(localStorage.getItem(k)))));

await page.reload();
await page.waitForSelector('.ex-card');
await page.locator('.ex-card[data-item="pi-run"] .sug-x').click();
step('✕ on the chip hides it, and the form goes back to the plan target',
  (await page.locator('.ex-card[data-item="pi-run"] .sug-chip').count()) === 0);
await page.locator('.ex-card[data-item="pi-run"] .ex-head').click();
await page.waitForSelector('[data-name="duration"]');
step('…(30:00)', (await page.inputValue('[data-name="duration"]')) === '30:00', await page.inputValue('[data-name="duration"]'));
await page.evaluate(() => document.querySelector('.modal-backdrop, .modal')?.remove());

await page.locator('[data-banner="return"] .sug-x').click();
step('✕ on the banner hides it for today only (remembered as today’s date)',
  (await page.locator('[data-banner="return"]').count()) === 0
  && (await page.evaluate(() => localStorage.getItem('ft.returnSeen'))) === await page.evaluate(() => { const x = new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }));

// One run 3 days ago (the return session): the next is session 2, still scaled.
const addRuns = (backs) => page.evaluate(async (backs) => {
  const m = await import('/js/models.js');
  const k = 'ft.data.data/logs.json';
  const logs = JSON.parse(localStorage.getItem(k));
  for (const back of backs) {
    const x = new Date(); x.setDate(x.getDate() - back);
    const ds = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    logs.push({ ...m.makeLogEntry({ date: ds, exerciseId: 'ex-run', actual: { movingSec: 1800 } }), id: `run-${back}` });
  }
  localStorage.setItem(k, JSON.stringify(logs));
  localStorage.removeItem('ft.returnSeen');
}, backs);
await addRuns([3]);
await page.reload();
await page.waitForSelector('.ex-card');
const rampChip = page.locator('.ex-card[data-item="pi-run"] .sug-chip');
step('one run back after a 31-day break (72% then, 82% now): "Rebuilding", 24m 30s of the 30 min plan',
  /Rebuilding: session 2 since you came back/.test(await rampChip.locator('.sug-reason').textContent())
  && /Ease back in: 24m 30s/.test(await rampChip.locator('.sug-title').textContent()), await rampChip.locator('.sug-title').textContent());
step('…and the banner says so', /Cardio: session 2 since you came back/.test(await page.locator('[data-banner="return"]').textContent()));

// Three runs back: the plan is the plan again, and only strength is left in the banner.
await addRuns([5, 7]);
await page.reload();
await page.waitForSelector('.ex-card');
step('three runs back: no cardio chip and no cardio line (strength, untouched for 34 days, still has its)',
  (await page.locator('.ex-card[data-item="pi-run"] .sug-chip').count()) === 0
  && !/Cardio:/.test(await page.locator('[data-banner="return"]').textContent())
  && /Strength: 34 days/.test(await page.locator('[data-banner="return"]').textContent()));

// Phone width: nothing overflows sideways.
await page.evaluate(() => localStorage.removeItem('ft.returnSeen'));
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
step('390 px: no horizontal overflow', !overflow);
step('no page errors', errors.length === 0, errors.join(' | '));
await done(browser);
