// Automated players for balance testing (and a "bot teammate" if ever wanted).
// Strategies:
//   se      - picks the species that hits upcoming waves super-effectively (a team that coordinates types)
//   neutral - only ever buys species that hit upcoming waves at 1x or worse (a team ignoring types)
//   random  - random unlocked species
import * as D from './data.js?v=202612150040';

const samplesCache = new Map();
function pathSamples(map) {
  if (samplesCache.has(map)) return samplesCache.get(map);
  const out = [];
  for (const R of map.routes) for (const s of R.seg) for (let d = 0; d < s.l; d += .25) { const f = d / s.l; out.push({ x: s.a.x + (s.b.x - s.a.x) * f, y: s.a.y + (s.b.y - s.a.y) * f }); }
  samplesCache.set(map, out); return out;
}
export function bestSpot(g, sp) {
  const S = D.SPECIES[sp], r = S.range + .3, samples = pathSamples(g.map);
  let best = null, bs = -1;
  for (let y = 0; y < g.map.rows; y++) for (let x = 0; x < g.map.cols; x++) {
    if (!g.tileFree(x, y, sp)) continue;
    let n = 0; for (const p of samples) if ((p.x - x - .5) ** 2 + (p.y - y - .5) ** 2 <= r * r) n++;
    if (n > bs) { bs = n; best = { c: x, r: y }; }
  }
  return best;
}
function upcomingTypes(g, ahead = 2) {
  const L = D.LEVELS[g.level], out = [];
  let hidden = false;
  for (let w = g.waveIdx; w < Math.min(L.waves.length, g.waveIdx + ahead); w++) for (const gr of L.waves[w]) {
    const B = D.BOSSES[gr.k];
    const ts = B ? (B.shift || B.types) : [gr.k];
    const weight = B ? 20 : gr.n * D.ENEMY[gr.k].hp;
    if (B ? B.hidden : D.ENEMY[gr.k].hidden) hidden = true;
    for (const t of ts) out.push({ t: B && !B.shift ? B.types : [t], w: weight / ts.length });
  }
  return { list: out, hidden };
}
// dual-type creatures count with whichever type hits harder
const spEff = (sp, ts) => { const S = D.SPECIES[sp]; return Math.max(D.eff(S.type, ts), S.type2 ? D.eff(S.type2, ts) : 0); };
const buyable = (g, pid, s) => g.unlocked(s) && !(D.SPECIES[s].rare && g.ownsRare(pid, s));
function score(sp, up) {
  let s = 0, W = 0; for (const u of up.list) { s += spEff(sp, u.t) * u.w; W += u.w; } return W ? s / W : 1;
}
function maxEff(sp, up) { let m = 0; for (const u of up.list) m = Math.max(m, spEff(sp, u.t)); return m; }

export function chooseSpecies(g, strat, rng, pid) {
  const up = upcomingTypes(g);
  const avail = D.SPECIES_ORDER.filter(s => buyable(g, pid, s));
  if (strat === 'random') return avail[Math.floor(rng() * avail.length)];
  if (strat === 'neutral') {
    const ok = avail.filter(s => maxEff(s, up) <= 1 && score(s, up) > .6);
    const pool = ok.length ? ok : avail;
    pool.sort((a, b) => Math.abs(1 - score(a, up)) - Math.abs(1 - score(b, up)) || D.SPECIES[a].cost - D.SPECIES[b].cost);
    return pool[Math.floor(rng() * Math.min(2, pool.length))];
  }
  // se
  avail.sort((a, b) => score(b, up) - score(a, up) || D.SPECIES[a].cost - D.SPECIES[b].cost);
  return avail[0];
}

// One decision round for player pid. Call every ~0.5 s of game time.
export function botTick(g, pid, strat, rng, cap = 9) {
  const p = g.players[pid]; if (!p || g.phase !== 'play') return;
  const mine = () => g.towers.filter(t => t.owner === pid);
  for (const t of mine()) while (g.act(pid, { a: 'lvl', id: t.id }));
  for (let i = 0; i < p.box.length;) {
    const spot = bestSpot(g, p.box[i].sp);
    if (!spot || !g.act(pid, { a: 'place', box: i, c: spot.c, r: spot.r })) i++;
  }
  const up = upcomingTypes(g);
  if (up.hidden) {
    // a sensible team gives Ghost-sight to its hardest hitters (aim: 4 seers each)
    const seers = mine().filter(t => t.S.detect).length;
    const cands = mine().filter(t => !t.S.detect && spEff(t.sp, ['ghost']) > 0).sort((a, b) => b.dmg - a.dmg);
    for (let i = 0; i < Math.min(cands.length, 4 - seers); i++) if (!g.act(pid, { a: 'lens', id: cands[i].id })) break;
  }
  // Coverage: every upcoming enemy type should have a creature that hits it well
  // (2x for 'se', at least 1x for 'neutral'). If one is missing, buy it or save for it.
  if (strat !== 'random') {
    const want = strat === 'se' ? 2 : 1;
    const team = g.towers; // co-op: teammates' creatures count too
    const avail = D.SPECIES_ORDER.filter(s => buyable(g, pid, s) && (strat === 'se' || maxEff(s, up) <= 1));
    const sorted = up.list.slice().sort((a, b) => b.w - a.w);
    for (const u of sorted) {
      const have = team.filter(t => spEff(t.sp, u.t) >= want).length;
      if (have >= 1 + Math.floor(u.w / 12)) continue;
      const cands = avail.filter(s => spEff(s, u.t) >= want);
      if (!cands.length) continue;
      cands.sort((a, b) => score(b, up) - score(a, up) || D.SPECIES[a].cost - D.SPECIES[b].cost);
      const sp = cands[0];
      if (p.money < D.SPECIES[sp].cost) return; // save up
      const spot = bestSpot(g, sp); if (spot) g.act(pid, { a: 'place', sp, c: spot.c, r: spot.r });
    }
  }
  for (let guard = 0; guard < 20; guard++) {
    const sp = chooseSpecies(g, strat, rng, pid);
    const towers = mine();
    if (towers.length < cap && p.money >= D.SPECIES[sp].cost) {
      const spot = bestSpot(g, sp); if (spot && g.act(pid, { a: 'place', sp, c: spot.c, r: spot.r })) continue;
    }
    // upgrade: the tower that best matches upcoming types (se) or the most used one
    const order = towers.sort((a, b) => (strat === 'se' ? score(b.sp, up) - score(a.sp, up) : 0) || b.dmg - a.dmg);
    let did = false;
    for (const t of order) {
      const path = t.a <= t.b ? 'a' : 'b';
      if (g.act(pid, { a: 'up', id: t.id, path }) || g.act(pid, { a: 'up', id: t.id, path: path === 'a' ? 'b' : 'a' })) { did = true; break; }
    }
    if (!did) break;
  }
}
