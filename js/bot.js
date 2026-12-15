// Automated players for balance testing.
// Strategies:
//   se      - brings and places creatures that hit the stage's enemies super effectively
//   neutral - ignores types: brings its strongest creatures, places whatever
//   random  - random creatures
import * as D from './data.js?v=202612151632';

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
// enemy types of some waves, weighted by their HP share
function typesOf(L, from, to) {
  const out = []; let hidden = false;
  for (let w = from; w < Math.min(L.waves.length, to); w++) for (const gr of L.waves[w]) {
    const B = D.BOSSES[gr.k], ts = B ? (B.shift || B.types) : [gr.k];
    const weight = (B ? B.hp * 1.5 : gr.n * D.ENEMY[gr.k].hp) * (1 + .14 * w);
    if (B ? B.hidden : D.ENEMY[gr.k].hidden) hidden = true;
    for (const t of ts) out.push({ t: B && !B.shift ? B.types : [t], w: weight / ts.length });
  }
  return { list: out, hidden };
}
const upcomingTypes = (g, ahead = 2) => typesOf(D.LEVELS[g.level], g.waveIdx, g.waveIdx + ahead);
const spMult = (sp, ts) => { const S = D.SPECIES[sp]; return Math.max(D.dmgMult(S.type, ts), S.type2 ? D.dmgMult(S.type2, ts) : 0); };
const spEff = (sp, ts) => { const S = D.SPECIES[sp]; return Math.max(D.eff(S.type, ts), S.type2 ? D.eff(S.type2, ts) : 0); };
// rough single-target strength of a creature at a level
const power = (sp, lvl) => { const S = D.SPECIES[sp], st = D.stageOf(lvl); return S.dmg * S.rate * Math.pow(D.LVL_DMG, lvl - 1) * (st >= 2 ? 1.25 : 1) * (st >= 3 ? 1.25 : 1); };
function score(sp, up) { let s = 0, W = 0; for (const u of up.list) { s += spMult(sp, u.t) * u.w; W += u.w; } return W ? s / W : 1; }
const placeable = (g, pid, s) => { const p = g.players[pid]; return p.load.includes(s) && !g.onField(pid, s); };

// ---- camp: spend diamonds and pick the loadout for the stage ----
const tierRank = t => t === 'R' ? 2.5 : t === 'M' ? 4.5 : t;
export function botCamp(g, pid, strat, rng) {
  const p = g.players[pid], L = D.LEVELS[g.level], need = typesOf(L, 0, L.waves.length);
  // buy: first a counter for any enemy type here that nothing owned hits x2 (cheapest first)
  for (const u of need.list) {
    if (Object.keys(p.own).some(s => spEff(s, u.t) >= 2)) continue;
    const c = D.SPECIES_ORDER.filter(s => !p.own[s] && p.best >= D.SPECIES[s].req && p.d >= D.SPECIES[s].price && spEff(s, u.t) >= 2).sort((a, b) => D.SPECIES[a].price - D.SPECIES[b].price);
    if (c.length) g.act(pid, { a: 'buysp', sp: c[0] });
  }
  // then the best tier on offer; save up rather than buy far below it
  for (let guard = 0; guard < 10; guard++) {
    const open = D.SPECIES_ORDER.filter(s => !p.own[s] && p.best >= D.SPECIES[s].req);
    if (!open.length) break;
    const reg = open.filter(s => !D.isSpecial(s)), top = reg.length ? Math.max(...reg.map(s => tierRank(D.SPECIES[s].tier))) : 0;
    let c = reg.filter(s => p.d >= D.SPECIES[s].price && tierRank(D.SPECIES[s].tier) >= top - 1);
    if (!c.length && Object.keys(p.own).length >= 10) c = open.filter(s => D.isSpecial(s) && p.d >= D.SPECIES[s].price);
    if (!c.length) c = open.filter(s => p.d >= D.SPECIES[s].price && D.SPECIES[s].tier === 1 && Object.keys(p.own).length < 6);
    if (!c.length) break;
    if (strat === 'random') c = [c[Math.floor(rng() * c.length)]];
    else c.sort((a, b) => score(b, need) * tierRank(D.SPECIES[b].tier) - score(a, need) * tierRank(D.SPECIES[a].tier));
    if (!g.act(pid, { a: 'buysp', sp: c[0] })) break;
  }
  // loadout: greedy by how much each creature adds against this stage's enemies
  for (const sp of p.load.slice()) g.act(pid, { a: 'load', sp });
  const own = Object.keys(p.own);
  const val = set => need.list.reduce((a, u) => a + u.w * Math.log(1 + set.reduce((b, s) => b + (strat === 'neutral' ? D.NEUTRAL : spMult(s, u.t)) * power(s, p.own[s].lvl), 0)), 0);
  if (strat === 'random') { for (const s of own.sort(() => rng() - .5)) if (!p.load.includes(s)) g.act(pid, { a: 'load', sp: s }); return; }
  // coverage first: one x2 counter for every enemy type here (heaviest types first)
  for (const u of need.list.slice().sort((a, b) => b.w - a.w)) {
    if (p.load.some(s => spEff(s, u.t) >= 2)) continue;
    const c = own.filter(s => !p.load.includes(s) && spEff(s, u.t) >= 2 && !D.loadoutProblem(p.load, s, g.level)).sort((a, b) => power(b, p.own[b].lvl) - power(a, p.own[a].lvl));
    if (c.length) g.act(pid, { a: 'load', sp: c[0] });
  }
  // training slots: bring the best-tier creatures that still have levels to gain, so new ones catch up
  const room = s => D.SPECIES[s].cap - p.own[s].lvl, train = slotsFor => slotsFor >= 6 ? 2 : slotsFor >= 4 ? 1 : 0;
  const trainees = own.filter(s => room(s) > 2 && D.SPECIES[s].cap > 15).sort((a, b) => D.SPECIES[b].cap - D.SPECIES[a].cap || score(b, need) - score(a, need));
  for (const s of trainees.slice(0, train(D.slotsFor(g.level)))) g.act(pid, { a: 'load', sp: s });
  for (;;) {
    const base = val(p.load); let best = null, bv = 0;
    for (const s of own) { if (p.load.includes(s) || D.loadoutProblem(p.load, s, g.level)) continue; const v = val(p.load.concat(s)) - base; if (v > bv) { bv = v; best = s; } }
    if (!best || !g.act(pid, { a: 'load', sp: best })) break;
  }
  // fill leftover slots with the strongest remaining creatures (they still earn XP)
  for (const s of own.sort((a, b) => power(b, p.own[b].lvl) - power(a, p.own[a].lvl))) if (!p.load.includes(s)) g.act(pid, { a: 'load', sp: s });
}

// ---- in a stage: one decision round. Call every ~0.5 s of game time. ----
export function botTick(g, pid, strat, rng) {
  const p = g.players[pid]; if (!p || g.phase !== 'play') return;
  const mine = () => g.towers.filter(t => t.owner === pid);
  for (const t of mine()) while (g.act(pid, { a: 'lvl', id: t.id }));
  const up = upcomingTypes(g);
  if (up.hidden) {
    const seers = mine().filter(t => t.S.detect).length;
    const cands = mine().filter(t => !t.S.detect && spEff(t.sp, ['ghost']) > 0).sort((a, b) => b.dmg - a.dmg);
    for (let i = 0; i < Math.min(cands.length, 3 - seers); i++) if (!g.act(pid, { a: 'lens', id: cands[i].id })) break;
  }
  for (let guard = 0; guard < 20; guard++) {
    const avail = D.SPECIES_ORDER.filter(s => placeable(g, pid, s));
    let sp = null;
    if (avail.length) {
      if (strat === 'random') sp = avail[Math.floor(rng() * avail.length)];
      else {
        // se: counters for the very next wave first, then the best match for the next two
        const nx = upcomingTypes(g, 1), key = s => strat === 'se' ? (score(s, nx) >= 1.5 ? 1e9 : 0) + score(s, up) * power(s, p.own[s].lvl) : power(s, p.own[s].lvl);
        avail.sort((a, b) => key(b) - key(a)); sp = avail[0];
      }
    }
    if (sp && p.money >= D.SPECIES[sp].cost) { const spot = bestSpot(g, sp); if (spot && g.act(pid, { a: 'place', sp, c: spot.c, r: spot.r })) continue; }
    if (sp && strat === 'se' && score(sp, up) >= 1.5 && mine().length < 2) break; // save for a counter
    const order = mine().sort((a, b) => (strat === 'se' ? score(b.sp, up) - score(a.sp, up) : 0) || b.dmg - a.dmg);
    let did = false;
    for (const t of order) {
      const path = t.a <= t.b ? 'a' : 'b';
      if (g.act(pid, { a: 'up', id: t.id, path }) || g.act(pid, { a: 'up', id: t.id, path: path === 'a' ? 'b' : 'a' })) { did = true; break; }
    }
    if (!did) break;
  }
}
