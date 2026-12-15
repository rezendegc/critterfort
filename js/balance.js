// Headless balance runner: plays whole campaigns with bots, many seeds, and reports
// win rates, lives lost, per-wave leaks and close calls, plus the HP-vs-income budget curve.
import * as D from './data.js?v=202612150040';
import { Game, mulberry32 } from './sim.js?v=202612150040';
import { botTick } from './bot.js?v=202612150040';

export function runLevel(li, strat, n, seed, startBoxes, startRare) {
  const rng = mulberry32(seed);
  const g = new Game({ auth: true, rng, fx: false });
  const strats = Array.isArray(strat) ? strat : new Array(n).fill(strat);
  for (let i = 0; i < n; i++) { g.addPlayer('p' + i, 'bot' + i); g.players['p' + i].box = JSON.parse(JSON.stringify(startBoxes ? startBoxes[i] || [] : [])); }
  g.rare = (startRare || []).slice(); g.brief(li); g.begin();
  const dt = 1 / 30; let tick = 0;
  while (g.phase === 'play' && g.time < 3000) {
    if (tick++ % 15 === 0) for (let i = 0; i < n; i++) botTick(g, 'p' + i, strats[i], rng);
    if (g.canStartWave() && g.enemies.length === 0 && g.queue.length === 0) { for (let i = 0; i < n; i++) botTick(g, 'p' + i, strats[i], rng); g.startWave(); }
    g.step(dt);
  }
  const won = g.phase === 'won' || g.phase === 'victory';
  // creatures to carry on: box (after a win) plus whatever is still on the field (after a loss)
  const boxes = Object.values(g.players).map(p => p.box.concat(g.towers.filter(t => t.owner === p.id).map(t => ({ sp: t.sp, lvl: t.lvl, xp: t.xp, lens: t.lens }))));
  return { won, lost: D.START_LIVES - Math.max(0, g.lives), waveLeaks: g.stats.waveLeaks, reach: g.stats.reach, boxes, rare: g.rare.slice(), time: g.time };
}

// Campaign: carries creature boxes between levels; a failed level is retried (max 2 retries) with the same boxes.
export function campaign(strat, n, seed) {
  let boxes = null, rare = []; const out = [];
  for (let li = 0; li < D.LEVELS.length; li++) {
    let r, tries = 0;
    do { r = runLevel(li, strat, n, seed * 31 + li * 7 + tries * 1013, boxes, rare); tries++; } while (!r.won && tries < 3);
    out.push({ li, won: r.won, tries, lost: r.lost, rare: r.rare.length, waveLeaks: r.waveLeaks, reach: r.reach });
    if (!r.won) break;
    boxes = r.boxes; rare = r.rare;
  }
  return out;
}

// Static budget: total enemy HP per wave vs cumulative coins per player (the "pressure" curve).
export function budget(n = 1) {
  const rows = [];
  for (let li = 0; li < D.LEVELS.length; li++) {
    const L = D.LEVELS[li]; let income = L.start;
    L.waves.forEach((wave, w) => {
      let hp = 0, cnt = 0;
      for (const gr of wave) { const def = D.BOSSES[gr.k] || D.ENEMY[gr.k]; hp += gr.n * D.waveHp(li, w) * D.playerHpScale(n) * def.hp; cnt += gr.n; }
      rows.push({ li, w, hp: Math.round(hp), cnt, income: Math.round(income), ratio: +(hp / income).toFixed(2) });
      income += cnt * D.killReward(li) + D.waveBonus(li, w);
    });
  }
  return rows;
}

export function summarize(strat, n, seeds) {
  const per = D.LEVELS.map(() => ({ reached: 0, won: 0, firstTry: 0, lost: 0, waveLeaks: [], reach: [] }));
  for (let s = 1; s <= seeds; s++) {
    for (const r of campaign(strat, n, s)) {
      const P = per[r.li]; P.reached++; if (r.won) P.won++; if (r.won && r.tries === 1) P.firstTry++; P.lost += r.lost;
      r.waveLeaks.forEach((v, w) => P.waveLeaks[w] = (P.waveLeaks[w] || 0) + (v || 0));
      r.reach.forEach((v, w) => P.reach[w] = Math.max(P.reach[w] || 0, v || 0));
    }
  }
  return per.map((P, li) => ({
    level: li + 1, reached: P.reached, winRate: P.reached ? Math.round(100 * P.won / P.reached) : null,
    firstTry: P.reached ? Math.round(100 * P.firstTry / P.reached) : null,
    avgLivesLost: P.reached ? +(P.lost / P.reached).toFixed(1) : null,
    leaksByWave: P.waveLeaks.map(v => +(v / Math.max(1, P.reached)).toFixed(1)),
    worstReach: P.reach.map(v => Math.round(v * 100)),
  }));
}
