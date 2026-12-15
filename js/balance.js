// Headless balance runner: bots play the whole campaign with saved profiles (diamonds, collection,
// levels), retrying failed stages like players would, and we report how far and how hard it goes.
import * as D from './data.js?v=202612151713';
import { Game, mulberry32 } from './sim.js?v=202612151713';
import { botTick, botCamp } from './bot.js?v=202612151713';

export function runLevel(li, strat, n, seed, profiles) {
  const rng = mulberry32(seed);
  const g = new Game({ auth: true, rng, fx: false });
  const strats = Array.isArray(strat) ? strat : new Array(n).fill(strat);
  for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'bot' + i, profiles && profiles[i]);
  g.brief(li);
  for (let i = 0; i < n; i++) botCamp(g, 'p' + i, strats[i], rng);
  g.begin();
  const dt = 1 / 30; let tick = 0;
  while (g.phase === 'play' && g.time < 3000) {
    if (tick++ % 15 === 0) for (let i = 0; i < n; i++) botTick(g, 'p' + i, strats[i], rng);
    if (g.canStartWave() && g.enemies.length === 0 && g.queue.length === 0) { for (let i = 0; i < n; i++) botTick(g, 'p' + i, strats[i], rng); g.startWave(); }
    g.step(dt);
  }
  const won = g.phase === 'won';
  const profs = Object.keys(g.players).map(id => g.profileOf(id));
  const p0 = profs[0];
  return { won, lost: D.START_LIVES - Math.max(0, g.lives), profiles: profs, waveLeaks: g.stats.waveLeaks, time: g.time,
    load: p0.load.map(s => `${s}${p0.own[s].lvl}`).join(' '), d: p0.d, owned: Object.keys(p0.own).length };
}

// A campaign state you can advance a few stages per call (browser calls time out on long runs).
export function newCampaign(strat, n, seed) { return { strat, n, seed, li: 0, profiles: null, out: [], dead: false }; }
export function advance(C, stages = 10, maxTries = 8) {
  for (let k = 0; k < stages && !C.dead && C.li < D.LEVELS.length; k++) {
    let r, tries = 0, grind = 0;
    for (;;) {
      r = runLevel(C.li, C.strat, C.n, C.seed * 31 + C.li * 7 + tries * 1013, C.profiles); C.profiles = r.profiles; tries++;
      if (r.won || tries >= maxTries) break;
      // like players: after two failures, replay the two previous stages to train, then try again
      if (tries % 2 === 0) for (const back of [2, 1]) if (C.li - back >= 0) { const g = runLevel(C.li - back, C.strat, C.n, C.seed + tries * 77 + back, C.profiles); C.profiles = g.profiles; grind++; }
    }
    C.out.push({ li: C.li, won: r.won, tries, grind, lost: r.lost, load: r.load, d: r.d, owned: r.owned });
    if (!r.won) C.dead = true; else C.li++;
  }
  return C;
}
export const fmtRun = C => C.out.map(r => `S${r.li + 1}${r.won ? '' : ' FAIL'} t${r.tries}${r.grind ? ' g' + r.grind : ''} -${r.lost} ♦${r.d} #${r.owned} [${r.load}]`).join('\n');

// Static budget: total enemy HP per wave vs cumulative coins per player (the "pressure" curve).
export function budget(n = 1) {
  const rows = [];
  for (let li = 0; li < D.LEVELS.length; li++) {
    const L = D.LEVELS[li]; let income = L.start, hp = 0;
    L.waves.forEach((wave, w) => {
      for (const gr of wave) { const def = D.BOSSES[gr.k] || D.ENEMY[gr.k]; hp += gr.n * D.waveHp(li, w) * D.playerHpScale(n) * def.hp; income += gr.n * D.killReward(li); }
      income += D.waveBonus(li, w);
    });
    rows.push({ li, hp: Math.round(hp), income: Math.round(income), base: L.base });
  }
  return rows;
}
