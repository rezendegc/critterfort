// Simulation engine. No DOM: runs in the page and in the headless balance runner.
// auth = true on the host (and in solo / balance runs): spawns, damage, kills, money.
// auth = false on clients: enemies just move and towers fire cosmetic shots; host snapshots correct them.
import * as D from './data.js?v=202612151713';

export function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Tiles: 0 grass, 1 path, 2 water, 3 tree, 4 rock, 5 lava
export function buildMap(li) {
  const L = D.LEVELS[li];
  const [cols, rows] = L.size || [D.COLS, D.ROWS];
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(0));
  const routes = [];
  for (const path of L.paths || [L.path]) {
    const pts = path.map(([c, r]) => ({ x: c + .5, y: r + .5 }));
    for (let i = 0; i < path.length - 1; i++) {
      let [c0, r0] = path[i]; const [c1, r1] = path[i + 1];
      const dc = Math.sign(c1 - c0), dr = Math.sign(r1 - r0);
      while (true) {
        if (c0 >= 0 && c0 < cols && r0 >= 0 && r0 < rows) grid[r0][c0] = 1;
        if (c0 === c1 && r0 === r1) break; c0 += dc; r0 += dr;
      }
    }
    const seg = []; let len = 0;
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; const l = Math.hypot(b.x - a.x, b.y - a.y); seg.push({ a, b, l, s: len }); len += l; }
    routes.push({ pts, seg, len });
  }
  const fill = (rects, v) => { for (const [c, r, w, h] of rects || []) for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) if (grid[y] && grid[y][x] === 0) grid[y][x] = v; };
  fill(L.water, 2); fill(L.lava, 5);
  const rnd = mulberry32(li * 7919 + 13);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (grid[y][x] !== 0) continue;
    const v = rnd();
    if (v < (L.trees || 0)) grid[y][x] = 3; else if (v < (L.trees || 0) + (L.rocks || 0)) grid[y][x] = 4;
  }
  return { grid, cols, rows, routes, pts: routes[0].pts, seg: routes[0].seg, len: routes[0].len, li };
}
export function posAt(map, d, ri = 0) {
  const R = map.routes[ri] || map.routes[0];
  if (d <= 0) return { x: R.pts[0].x, y: R.pts[0].y, dx: 1 };
  for (const s of R.seg) if (d <= s.s + s.l) { const f = (d - s.s) / s.l; return { x: s.a.x + (s.b.x - s.a.x) * f, y: s.a.y + (s.b.y - s.a.y) * f, dx: Math.sign(s.b.x - s.a.x) }; }
  const p = R.pts[R.pts.length - 1]; return { x: p.x, y: p.y, dx: 1 };
}
const routeLen = (map, ri) => (map.routes[ri] || map.routes[0]).len;
// Dual-type creatures attack with whichever of their types hits harder.
export function atkType(S, types) {
  if (S.type2 && D.eff(S.type2, types) > D.eff(S.type, types)) return S.type2;
  return S.type;
}

const COLORS = ['#ff5a5a', '#4aa8ff', '#ffd23a', '#5ad16a'];

export class Game {
  constructor({ auth = true, rng = Math.random, fx = true } = {}) {
    this.auth = auth; this.rnd = rng; this.wantFx = fx;
    this.players = {}; this.towers = []; this.enemies = []; this.projs = []; this.fx = []; this.queue = [];
    this.phase = 'lobby'; this.level = 0; this.waveIdx = 0; this.lives = D.START_LIVES; this.time = 0;
    this.nextId = 1; this.speed = 1; this.auto = false; this.map = buildMap(0); this.spawnN = 0; this.xpPool = 0; this.result = null;
    this.events = []; // for host: things to tell clients (sounds etc.)
    this.stats = { leaks: [], kills: 0 };
  }
  // ----- players -----
  // prof: the trainer's saved progress { d: diamonds, own: { sp: { lvl, xp } }, load: [sp], best: stages cleared }
  addPlayer(id, name, prof) {
    const used = new Set(Object.values(this.players).map(p => p.color));
    const color = COLORS.find(c => !used.has(c)) || '#ccc';
    const pr = prof ? JSON.parse(JSON.stringify(prof)) : D.newProfile();
    this.players[id] = { id, name: (name || 'Trainer').slice(0, 14), color, money: 0, focus: [], ready: false, d: pr.d, own: pr.own, load: pr.load || [], best: pr.best || 0 };
    this.fixLoad(this.players[id]);
  }
  profileOf(id) { const p = this.players[id]; return p && { d: p.d, own: p.own, load: p.load, best: p.best }; }
  removePlayer(id) {
    delete this.players[id];
    // their creatures keep fighting for the rest of the stage, but nobody can level or sell them
    this.recalc();
  }
  get nPlayers() { return Math.max(1, Object.keys(this.players).length); }
  // the loadout must fit this stage's slots and limits; extras are dropped from the end
  fixLoad(p) {
    const ok = [];
    for (const sp of p.load) if (D.SPECIES[sp] && p.own[sp] && !ok.includes(sp) && !D.loadoutProblem(ok, sp, this.level)) ok.push(sp);
    p.load = ok;
  }
  onField(pid, sp) { return this.towers.some(t => t.owner === pid && t.sp === sp); }
  // write a creature's level and XP back to its trainer's collection
  keep(t) { const p = this.players[t.owner]; if (p && p.own[t.sp]) p.own[t.sp] = { lvl: t.lvl, xp: Math.floor(t.xp) }; }

  // ----- stage flow -----
  // brief = the camp before a stage: shop, loadout, ready up
  brief(li) {
    this.level = Math.max(0, Math.min(D.LEVELS.length - 1, li)); this.phase = 'brief'; this.map = buildMap(this.level);
    this.towers = []; this.enemies = []; this.projs = []; this.queue = []; this.waveIdx = 0;
    this.lives = D.START_LIVES; this.time = 0; this.spawnN = 0; this.result = null; this.bossLeak = null;
    for (const p of Object.values(this.players)) { p.ready = false; this.fixLoad(p); }
  }
  begin() {
    const L = D.LEVELS[this.level];
    this.auto = false; // every stage starts with auto-wave off
    for (const p of Object.values(this.players)) { p.money = L.start; this.fixLoad(p); }
    this.phase = 'play'; this.paid = new Set(); this.xpPool = 0; this.stats = { leaks: [], kills: 0, waveLeaks: [], reach: [] };
  }
  retry() { this.brief(this.level); }
  endStage(won) {
    this.auto = false;
    for (const t of this.towers) this.keep(t);
    // banked XP turns into levels at the end of a stage
    for (const p of Object.values(this.players)) for (const [sp, o] of Object.entries(p.own)) while (o.lvl < D.maxLvl(sp) && o.xp >= D.xpNeed(o.lvl)) { o.xp -= D.xpNeed(o.lvl); o.lvl++; }
    const res = { li: this.level, won, gain: {}, boss: won ? null : this.bossLeak || null }; this.bossLeak = null;
    if (won) for (const p of Object.values(this.players)) {
      const first = this.level >= p.best, d = D.diamondsFor(this.level, first);
      p.d += d; res.gain[p.id] = { d, first };
      if (first) p.best = this.level + 1;
    }
    this.result = res; this.towers = [];
    this.phase = won ? 'won' : 'lost';
  }
  finishLevel() { this.endStage(true); }
  canStartWave() {
    return this.phase === 'play' && this.waveIdx < D.LEVELS[this.level].waves.length && this.queue.length === 0;
  }
  startWave() {
    if (!this.canStartWave()) return false;
    const w = this.waveIdx++;
    for (const gr of D.LEVELS[this.level].waves[w]) for (let i = 0; i < gr.n; i++) this.queue.push({ t: this.time + gr.at + i * gr.gap, k: gr.k, w });
    this.queue.sort((a, b) => a.t - b.t);
    this.stats.waveLeaks[w] = 0;
    this.ev('wave');
    return true;
  }
  ev(e) { this.events.push(e); }

  // ----- towers -----
  tileFree(c, r, sp) {
    if (c < 0 || r < 0 || c >= this.map.cols || r >= this.map.rows) return false;
    const t = this.map.grid[r][c];
    const ty = D.SPECIES[sp].type;
    if (t === 2) { if (ty !== 'water' && ty !== 'ice') return false; } else if (t !== 0) return false;
    return !this.towers.some(o => o.c === c && o.r === r);
  }
  act(pid, m) {
    const p = this.players[pid]; if (!p) return false;
    const tw = m.id != null ? this.towers.find(t => t.id === m.id) : null;
    const mine = tw && tw.owner === pid;
    switch (m.a) {
      case 'place': {
        if (this.phase !== 'play') return false;
        const sp = m.sp, S = D.SPECIES[sp];
        // you own one of each creature: it must be in your loadout and not already on the field
        if (!S || !p.load.includes(sp) || !p.own[sp] || this.onField(pid, sp)) return false;
        if (!this.tileFree(m.c, m.r, sp) || p.money < S.cost) return false;
        p.money -= S.cost;
        const o = p.own[sp];
        const t = { id: this.nextId++, sp, owner: pid, c: m.c, r: m.r, x: m.c + .5, y: m.r + .5, lvl: o.lvl, xp: o.xp, a: 0, b: 0, lens: false, mode: S.mode || 'smart', spent: S.cost, kills: 0, dmg: 0, cd: 0 };
        this.towers.push(t); this.recalc(); this.ev('place');
        return true;
      }
      case 'up': {
        if (!mine) return false;
        const path = m.path === 'a' ? 'a' : 'b', other = path === 'a' ? 'b' : 'a';
        const tier = tw[path];
        if (tier >= 3) return false;
        if (tier >= 2 && tw[other] >= 3) return false;
        if (tier === 2 && D.stageOf(tw.lvl) < 2) return false;
        const cost = D.upCost(tw.sp, tier);
        if (p.money < cost) return false;
        p.money -= cost; tw.spent += cost; tw[path]++; this.recalc(); this.ev('up');
        return true;
      }
      case 'lvl': {
        if (!mine || tw.lvl >= D.maxLvl(tw.sp)) return false;
        const need = D.xpNeed(tw.lvl); if (tw.xp < need) return false;
        const st = D.stageOf(tw.lvl);
        tw.xp -= need; tw.lvl++; this.recalc(); this.keep(tw);
        this.ev(D.stageOf(tw.lvl) > st ? 'evolve:' + tw.id : 'lvl:' + tw.id);
        return true;
      }
      case 'lens': {
        if (!mine || tw.lens || p.money < D.LENS_COST) return false;
        p.money -= D.LENS_COST; tw.spent += D.LENS_COST; tw.lens = true; this.recalc(); return true;
      }
      case 'sell': {
        if (!mine) return false;
        p.money += Math.floor(tw.spent * .7); this.keep(tw);
        this.towers = this.towers.filter(t => t !== tw); this.recalc(); this.ev('sell');
        return true;
      }
      case 'mode': { if (!mine) return false; tw.mode = m.mode; return true; }
      case 'gift': {
        const q = this.players[m.to]; const amt = Math.floor(m.amt);
        if (!q || q === p || !(amt > 0) || p.money < amt) return false;
        p.money -= amt; q.money += amt; return true;
      }
      case 'focus': {
        if (!D.TYPE_INFO[m.type]) return false;
        const i = p.focus.indexOf(m.type); if (i >= 0) p.focus.splice(i, 1); else if (p.focus.length < 4) p.focus.push(m.type);
        return true;
      }
      // camp: buy a creature with diamonds (one of each, for good)
      case 'buysp': {
        const S = D.SPECIES[m.sp];
        if (this.phase === 'play' || !S || p.own[m.sp] || p.best < S.req || p.d < S.price) return false;
        p.d -= S.price; p.own[m.sp] = { lvl: 1, xp: 0 };
        if (!D.loadoutProblem(p.load, m.sp, this.level)) p.load.push(m.sp);
        this.ev('bought:' + m.sp); return true;
      }
      // camp: toggle a creature in or out of the loadout
      case 'load': {
        if (this.phase === 'play' || !p.own[m.sp]) return false;
        const i = p.load.indexOf(m.sp);
        if (i >= 0) { p.load.splice(i, 1); return true; }
        if (D.loadoutProblem(p.load, m.sp, this.level)) return false;
        p.load.push(m.sp); return true;
      }
      case 'ready': p.ready = !!m.v; return true;
      case 'wave': return this.startWave();
      case 'auto': this.auto = !!m.v; return true;
      case 'speed': this.speed = m.v === 2 ? 2 : m.v === 3 ? 3 : 1; return true;
    }
    return false;
  }
  // Recompute stats, then apply neighbour auras.
  recalc() {
    for (const t of this.towers) { t.S = D.baseStats(t); t.bR = 0; t.bD = 0; t.bDet = false; }
    for (const s of this.towers) {
      const S = s.S; if (!(S.auraRate || S.auraDmg || S.auraDetect)) continue;
      for (const t of this.towers) {
        if (t === s) continue;
        if (Math.hypot(t.x - s.x, t.y - s.y) > S.range + .01) continue;
        t.bR = Math.max(t.bR, S.auraRate); t.bD = Math.max(t.bD, S.auraDmg); t.bDet = t.bDet || S.auraDetect;
      }
    }
    for (const t of this.towers) { t.S.rate *= 1 + t.bR; t.S.dmg *= 1 + t.bD; if (t.bDet) t.S.detect = true; }
  }

  // ----- enemies -----
  spawn(k, w, dist = 0, route = null) {
    const boss = D.BOSSES[k], def = boss || D.ENEMY[k];
    const hp = D.waveHp(this.level, w) * D.playerHpScale(this.nPlayers) * def.hp;
    const e = {
      id: this.nextId++, k, w, boss: !!boss, types: boss ? boss.types.slice() : [k], hp, max: hp, dist,
      spd: 1.6 * def.spd, armor: def.armor || 0, shred: 0, air: !!def.air, hidden: !!def.hidden,
      regen: def.regen || 0, noSlow: !!def.noSlow, noBurn: !!def.noBurn, noPoison: !!def.noPoison,
      blink: def.blink || 0, bt: def.blink || 0, lives: boss ? boss.lives : 0, reward: boss ? boss.reward : 0,
      slowF: 0, slowT: 0, rootT: 0, burn: null, psn: null, corrode: 0, x: 0, y: 0, dx: 1,
      ft: boss && boss.freezeTowers || 0, st: boss && boss.summon || 0, sh: boss && boss.shield || 0, shOn: 0, curseF: 0, curseT: 0,
      route: route != null ? route : boss ? 0 : (this.spawnN++ % this.map.routes.length),
    };
    const p = posAt(this.map, dist, e.route); e.x = p.x; e.y = p.y;
    this.enemies.push(e); return e;
  }

  step(dt) {
    if (this.phase !== 'play') { this.tickFx(dt); return; }
    this.time += dt;
    if (this.auth) {
      while (this.queue.length && this.queue[0].t <= this.time) { const q = this.queue.shift(); this.spawn(q.k, q.w); }
    }
    // enemies
    for (const e of this.enemies) {
      if (e.dead) continue;
      let v = e.spd;
      if (e.revealT > 0) e.revealT -= dt;
      if (e.curseT > 0) e.curseT -= dt;
      if (e.shOn > 0) e.shOn -= dt;
      if (e.rootT > 0) { e.rootT -= dt; v = 0; }
      else if (e.slowT > 0) { e.slowT -= dt; v *= 1 - (e.boss ? e.slowF * .5 : e.slowF); }
      e.dist += v * dt;
      if (e.blink && this.auth) { e.bt -= dt; if (e.bt <= 0) { e.bt = e.blink; e.dist += 1.3; this.addFx('blink', e.x, e.y); } }
      const p = posAt(this.map, e.dist, e.route); e.x = p.x; e.y = p.y; if (p.dx) e.dx = p.dx;
      if (!this.auth) continue;
      if (e.sh && e.shOn <= 0) { e.shT = (e.shT ?? e.sh) - dt; if (e.shT <= 0) { e.shT = e.sh; e.shOn = 2; this.ev('shield'); } }
      if (e.regen) e.hp = Math.min(e.max, e.hp + e.max * e.regen * dt);
      if (e.burn) { e.burn.t -= dt; this.dot(e, e.burn.dps * dt, e.burn.src, 'fire'); if (e.burn && e.burn.t <= 0) e.burn = null; }
      if (e.psn && !e.dead) { e.psn.t -= dt; this.dot(e, e.psn.dps * e.psn.n * dt, e.psn.src, 'poison'); if (e.psn && e.psn.t <= 0) { e.psn = null; e.corrode = 0; } }
      const B = D.BOSSES[e.k];
      if (B && B.shift) { const i = Math.min(B.shift.length - 1, Math.floor((1 - e.hp / e.max) * B.shift.length)); if (e.types[0] !== B.shift[i]) { e.types = [B.shift[i]]; this.addFx('shift', e.x, e.y); this.ev('shift'); } }
      if (e.ft) { e.ft -= dt; if (e.ft <= 0) { e.ft = B.freezeTowers; for (const t of this.towers) if (Math.hypot(t.x - e.x, t.y - e.y) < 2.6) { t.frozen = 2.5; } this.addFx('freeze', e.x, e.y); this.ev('freeze'); } }
      if (e.st) { e.st -= dt; if (e.st <= 0) { e.st = B.summon; for (let i = 0; i < 2; i++) this.spawn('ghost', e.w, Math.max(0, e.dist - .3 - i * .4)); } }
      if (e.dist >= routeLen(this.map, e.route) && !e.dead) {
        e.dead = true;
        // combo: in each wave, leaks 1-3 cost 1x, 4-6 cost 2x, 7-9 cost 3x ...
        const ln = this.stats.leakN || (this.stats.leakN = []); ln[e.w] = (ln[e.w] || 0) + 1;
        const mult = D.leakMult(ln[e.w]), c = e.boss ? this.lives : D.leakCost(e) * mult; this.lives -= c; // a boss (or boss head) that escapes loses the stage
        if (e.boss) this.bossLeak = (D.BOSSES[e.k] && D.BOSSES[e.k].name) || "The boss";
        this.stats.leaks.push(c); if (this.stats.waveLeaks) this.stats.waveLeaks[e.w] = (this.stats.waveLeaks[e.w] || 0) + c;
        if (mult > 1) this.addFx('txt', e.x - .6, e.y - .5, 0, '#ff5a5a', 0, 0, `-${c} ×${mult}`);
        this.ev(mult > 1 && (ln[e.w] - 1) % D.LEAK_COMBO === 0 ? 'leak:' + mult : 'leak');
      }
    }
    // towers
    for (const t of this.towers) {
      if (!t.S) continue;
      if (t.frozen > 0) { t.frozen -= dt; continue; }
      t.cd -= dt;
      if (t.S.tsunami) { t.tsT = (t.tsT ?? t.S.tsunami) - dt; if (t.tsT <= 0) { const hit = this.inRange(t); if (hit.length) { t.tsT = t.S.tsunami; for (const e of hit) this.hit(e, t, t.S.dmg * 3, { knock: .6 }); this.addFx('ring', t.x, t.y, t.S.range, '#6890f0'); } } }
      if (t.S.future) { t.fsT = (t.fsT ?? t.S.future) - dt; if (t.fsT <= 0) { const hit = this.inRange(t).sort((a, b) => b.hp - a.hp); if (hit.length) { t.fsT = t.S.future; this.hit(hit[0], t, t.S.dmg * 6); this.addFx('boom', hit[0].x, hit[0].y, 1, '#f85888'); } } }
      if (t.cd > 0) continue;
      const tg = this.targets(t); if (!tg.length) continue;
      t.cd = Math.max(t.cd, -dt) + 1 / t.S.rate; /* keep the leftover so fast attackers hit their real rate */ t.face = Math.sign(tg[0].x - t.x) || t.face || 1; t.shot = .15;
      this.attack(t, tg);
    }
    // projectiles
    for (const p of this.projs) {
      const e = this.enemies.find(x => x.id === p.tid && !x.dead);
      if (e) { p.tx = e.x; p.ty = e.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), mv = (p.spd || 9) * dt;
      if (d <= mv) {
        p.done = true;
        if (e && this.auth) this.impact(p, e);
      } else { p.x += dx / d * mv; p.y += dy / d * mv; }
    }
    this.projs = this.projs.filter(p => !p.done);
    this.enemies = this.enemies.filter(e => !e.dead);
    this.tickFx(dt);
    if (this.auth) this.checkWaveBonus();
    if (this.auth) this.shareXp();
    if (this.auth && this.lives <= 0) { this.lives = 0; this.endStage(false); }
    else if (this.auth && this.waveIdx >= D.LEVELS[this.level].waves.length && !this.queue.length && !this.enemies.length) this.finishLevel();
    else if (this.auth && this.auto && this.canStartWave() && !this.enemies.length) this.startWave();
  }
  tickFx(dt) { for (const f of this.fx) f.t -= dt; this.fx = this.fx.filter(f => f.t > 0); for (const t of this.towers) if (t.shot > 0) t.shot -= dt; }
  addFx(kind, x, y, r, col, x2, y2, txt) { if (this.wantFx) this.fx.push({ kind, x, y, r, col, x2, y2, txt, t: kind === 'txt' ? .9 : .35, T: kind === 'txt' ? .9 : .35 }); }

  sees(t, e) { return !e.hidden || t.S.detect || e.revealT > 0; }
  inRange(t, r = t.S.range) {
    const out = [];
    for (const e of this.enemies) {
      if (e.dead || e.dist < 0) continue;
      if (!this.sees(t, e)) continue;
      if (t.S.noAir && e.air) continue;
      if ((e.x - t.x) ** 2 + (e.y - t.y) ** 2 <= r * r) out.push(e);
    }
    return out;
  }
  targets(t) {
    const c = this.inRange(t); if (!c.length) return c;
    const S = t.S, m = t.mode, ef = e => D.eff(atkType(S, e.types), e.types);
    const key = m === 'last' ? e => -e.dist : m === 'strong' ? e => e.hp : m === 'close' ? e => -Math.hypot(e.x - t.x, e.y - t.y)
      : m === 'first' ? e => e.dist : e => ef(e) * 1000 + e.dist;
    c.sort((a, b) => key(b) - key(a));
    if (m === 'smart' && ef(c[0]) === 0) return []; // don't waste shots on immune enemies
    return c.slice(0, Math.max(1, t.S.multi));
  }
  attack(t, tg) {
    const S = t.S;
    if (S.atk === 'proj') {
      for (const e of tg) this.projs.push({ x: t.x, y: t.y - .2, tx: e.x, ty: e.y, tid: e.id, src: t.id, type: S.type, spd: S.pspd });
    } else if (S.atk === 'snipe') {
      for (const e of tg) { if (this.auth) this.impactAt(e, t); this.addFx('snipe', t.x, t.y - .2, 0, D.TYPE_INFO[S.type].color, e.x, e.y); }
    } else if (S.atk === 'melee') {
      for (const e of tg) { if (this.auth) this.hit(e, t, S.dmg); this.addFx('punch', e.x, e.y, .5, D.TYPE_INFO[S.type].color); }
    } else if (S.atk === 'chain') {
      let cur = tg[0], hit = new Set(), mul = 1, px = t.x, py = t.y;
      for (let i = 0; i <= S.chain && cur; i++) {
        hit.add(cur); this.addFx('zap', px, py, 0, '#ffe060', cur.x, cur.y);
        if (this.auth) this.hit(cur, t, S.dmg * mul);
        px = cur.x; py = cur.y; mul *= .75;
        let best = null, bd = 1.9;
        for (const e of this.enemies) { if (e.dead || hit.has(e) || !this.sees(t, e)) continue; const d = Math.hypot(e.x - px, e.y - py); if (d < bd) { bd = d; best = e; } }
        cur = best;
      }
    } else if (S.atk === 'pulse') {
      const all = this.inRange(t);
      if (this.auth) for (const e of all) this.hit(e, t, S.dmg);
      this.addFx('ring', t.x, t.y, S.range, D.TYPE_INFO[S.type].color);
    } else if (S.atk === 'beam') {
      const e0 = tg[0]; const dx = e0.x - t.x, dy = e0.y - t.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const R = S.range + .5;
      if (this.auth) for (const e of this.enemies) {
        if (e.dead || !this.sees(t, e)) continue;
        const rx = e.x - t.x, ry = e.y - t.y, along = rx * ux + ry * uy;
        if (along < 0 || along > R) continue;
        if (Math.abs(rx * uy - ry * ux) < .5) this.hit(e, t, S.dmg);
      }
      this.addFx('beam', t.x, t.y, 0, '#a070ff', t.x + ux * R, t.y + uy * R);
    }
  }
  impact(p, e) {
    const t = this.towers.find(x => x.id === p.src); if (t) this.impactAt(e, t);
  }
  impactAt(e, t) {
    const S = t.S;
    this.hit(e, t, S.dmg);
    if (S.splash) {
      for (const o of this.enemies) if (o !== e && !o.dead && this.sees(t, o) && Math.hypot(o.x - e.x, o.y - e.y) < S.splash) this.hit(o, t, S.dmg * .6);
      this.addFx('boom', e.x, e.y, S.splash, D.TYPE_INFO[S.type].color);
    }
    if (S.pierce > 1) {
      const near = this.enemies.filter(o => o !== e && !o.dead && this.sees(t, o) && Math.hypot(o.x - e.x, o.y - e.y) < 1.2).slice(0, S.pierce - 1);
      for (const o of near) this.hit(o, t, S.dmg * .8);
    }
  }
  hit(e, t, base, extra) {
    if (e.dead) return;
    const S = t.S;
    if (e.hidden && S.detect) e.revealT = 2; // a seer's hit reveals the ghost to everyone for 2 s
    if (e.shOn > 0) { if (this.rnd() < .1) this.addFx('txt', e.x, e.y - .5, 0, '#9fe0ff', 0, 0, 'shield'); return; }
    let m = D.dmgMult(atkType(S, e.types), e.types);
    if (m === 0) { this.addFx('txt', e.x, e.y - .4, 0, '#bbb', 0, 0, 'immune'); return; }
    if (e.air && S.antiair > 1) m *= S.antiair;
    let dmg = base * m;
    if (S.crit && this.rnd() < S.crit.c) { dmg *= S.crit.m; if (S.stun && !e.boss) e.rootT = Math.max(e.rootT, S.stun); }
    if (S.hex && (e.slowT > 0 || e.burn || e.psn)) dmg *= 1 + S.hex;
    if (e.psn && e.corrode) dmg *= 1 + e.corrode;
    if (e.curseT > 0) dmg *= 1 + e.curseF;
    const armor = Math.max(0, e.armor - Math.max(S.shred, e.shred));
    if (armor > 0) dmg = Math.max(dmg * .25, dmg - armor);
    this.apply(e, dmg, t);
    if (e.dead) return;
    if (S.shred) e.shred = Math.max(e.shred, Math.min(S.shred, 99));
    if (S.burn && !e.noBurn) e.burn = { dps: S.burn.dps, t: S.burn.d, src: t.id };
    if (S.poison && !e.noPoison) {
      if (!e.psn) e.psn = { n: 0, dps: S.poison.dps, t: 0, src: t.id };
      e.psn.n = Math.min(S.poison.max, e.psn.n + 1); e.psn.dps = Math.max(e.psn.dps, S.poison.dps); e.psn.t = S.poison.d; e.psn.src = t.id;
      if (S.corrode) e.corrode = Math.max(e.corrode, S.corrode);
    }
    if (S.curse) { e.curseF = Math.max(e.curseT > 0 ? e.curseF : 0, S.curse.f); e.curseT = Math.max(e.curseT, S.curse.d); }
    if (S.slow && !e.noSlow) { e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, S.slow.f); e.slowT = Math.max(e.slowT, S.slow.d); }
    if (!e.boss) {
      if (S.root && this.rnd() < S.root.c) e.rootT = Math.max(e.rootT, S.root.d);
      if (S.stun && S.atk !== 'melee') e.rootT = Math.max(e.rootT, S.stun);
      const kn = (extra && extra.knock) || (S.knock && this.rnd() < S.knock.c ? S.knock.d : 0);
      if (kn) e.dist = Math.max(0, e.dist - kn);
      if (S.confuse && this.rnd() < S.confuse.c) { e.dist = Math.max(0, e.dist - S.confuse.d); this.addFx('txt', e.x, e.y - .4, 0, '#f85888', 0, 0, '?!'); }
    }
  }
  dot(e, dmg, srcId, type) {
    if (e.dead || e.shOn > 0) return;
    const t = this.towers.find(x => x.id === srcId);
    let m = D.dmgMult(type, e.types); if (!m) return;
    const v = dmg * m;
    if (t) this.apply(e, v, t); else { e.hp -= v; if (e.hp <= 0) this.kill(e, null); }
  }
  apply(e, dmg, t) {
    const real = Math.min(dmg, e.hp);
    e.hp -= dmg; t.dmg += real;
    this.xpPool += real; // XP is shared equally by every creature on the field (see shareXp)
    if (e.hp <= 0) this.kill(e, t);
  }
  kill(e, t) {
    e.dead = true; this.stats.kills++;
    if (this.stats.reach) this.stats.reach[e.w] = Math.max(this.stats.reach[e.w] || 0, e.dist / routeLen(this.map, e.route));
    let r = e.boss ? e.reward : D.killReward(this.level);
    if (t) { t.kills++; if (t.S.reap) r += t.S.reap; }
    // coins are shared: every trainer gets the full reward, so nobody snowballs ahead
    for (const p of Object.values(this.players)) p.money += r;
    this.addFx('poof', e.x, e.y, e.boss ? 1.5 : .6, D.TYPE_INFO[e.types[0]].color);
    this.addFx('txt', e.x, e.y - .3, 0, '#ffd84a', 0, 0, '+' + r);
    if (e.boss && this.auth) {
      const B = D.BOSSES[e.k];
      if (B.split) B.split.forEach((k, i) => this.spawn(k, e.w, Math.max(0, e.dist - i * .5), e.route));
      else this.ev('bossdown');
    }
  }
  // Every creature on the field gets an equal share of the XP from all damage dealt,
  // so creatures placed late or far down the path still grow. Capped creatures waste their share.
  // Catch-up: a creature below the strongest one on the field earns +15% per level of gap (up to 3x).
  shareXp() {
    if (!this.xpPool || !this.towers.length) return;
    const each = this.xpPool / this.towers.length; this.xpPool = 0;
    let top = 0; for (const t of this.towers) top = Math.max(top, t.lvl);
    for (const t of this.towers) if (t.lvl < D.maxLvl(t.sp)) t.xp += each * D.catchUp(top - t.lvl);
  }
  // money paid when a wave's last enemy is gone (called by host each frame)
  checkWaveBonus() {
    if (!this.auth || this.phase !== 'play') return;
    this.paid = this.paid || new Set();
    for (let w = 0; w < this.waveIdx; w++) {
      if (this.paid.has(this.level * 100 + w)) continue;
      if (this.queue.some(q => q.w === w) || this.enemies.some(e => e.w === w)) continue;
      this.paid.add(this.level * 100 + w);
      let bounty = 0; for (const t of this.towers) bounty += t.S ? t.S.bounty : 0;
      for (const p of Object.values(this.players)) {
        let own = 0; for (const t of this.towers) if (t.owner === p.id && t.S) own += t.S.bounty;
        p.money += D.waveBonus(this.level, w) + own;
      }
      this.ev('waveclear:' + w);
    }
  }

  // ----- network serialisation -----
  towerWire(t) { return { id: t.id, sp: t.sp, owner: t.owner, c: t.c, r: t.r, lvl: t.lvl, xp: Math.floor(t.xp), a: t.a, b: t.b, lens: t.lens, mode: t.mode, spent: t.spent, kills: t.kills, dmg: Math.floor(t.dmg) }; }
  discrete() {
    return { phase: this.phase, level: this.level, waveIdx: this.waveIdx, lives: this.lives, speed: this.speed, auto: this.auto, nextId: this.nextId, qn: this.queue.length,
      players: this.players, result: this.result, towers: this.towers.map(t => this.towerWire(t)) };
  }
  loadDiscrete(d) {
    const lvChanged = d.level !== this.level || !this.map || this.map.li !== d.level;
    Object.assign(this, { phase: d.phase, level: d.level, waveIdx: d.waveIdx, lives: d.lives, speed: d.speed, auto: d.auto, nextId: d.nextId, players: d.players, qn: d.qn, result: d.result || null });
    if (lvChanged) this.map = buildMap(d.level);
    const old = new Map(this.towers.map(t => [t.id, t]));
    this.towers = d.towers.map(w => { const o = old.get(w.id) || { cd: 0 }; return Object.assign(o, w, { x: w.c + .5, y: w.r + .5 }); });
    this.recalc();
    if (d.phase !== 'play') { this.enemies = []; this.projs = []; }
  }
  snapshot() {
    return {
      e: this.enemies.map(e => [e.id, e.k, Math.round(e.dist * 100), Math.ceil(e.hp), Math.ceil(e.max), (e.slowT > 0 ? 1 : 0) | (e.rootT > 0 ? 2 : 0) | (e.burn ? 4 : 0) | (e.psn ? 8 : 0) | (e.revealT > 0 ? 16 : 0) | (e.curseT > 0 ? 32 : 0) | (e.shOn > 0 ? 64 : 0), e.boss ? e.types.join('/') : 0, e.route]),
      l: this.lives, w: this.waveIdx, q: this.queue.length,
      m: Object.values(this.players).map(p => [p.id, Math.floor(p.money)]),
      x: this.towers.map(t => [t.id, Math.floor(t.xp), t.kills, t.frozen > 0 ? 1 : 0]),
    };
  }
  loadSnapshot(s) {
    this.lives = s.l; this.waveIdx = s.w; this.qn = s.q;
    for (const [id, money] of s.m) if (this.players[id]) this.players[id].money = money;
    const tm = new Map(this.towers.map(t => [t.id, t]));
    for (const [id, xp, kills, fr] of s.x) { const t = tm.get(id); if (t) { t.xp = xp; t.kills = kills; t.frozen = fr ? .3 : 0; } }
    const em = new Map(this.enemies.map(e => [e.id, e]));
    const next = [];
    for (const [id, k, dist, hp, max, fl, ty, route] of s.e) {
      let e = em.get(id);
      if (!e) {
        const def = D.BOSSES[k] || D.ENEMY[k];
        e = { id, k, boss: !!D.BOSSES[k], types: D.BOSSES[k] ? D.BOSSES[k].types.slice() : [k], spd: 1.6 * def.spd, air: !!def.air, hidden: !!def.hidden, x: 0, y: 0, dx: 1, slowF: .35 };
      }
      em.delete(id);
      e.dist = dist / 100; e.hp = hp; e.max = max; e.slowT = fl & 1 ? .25 : 0; e.rootT = fl & 2 ? .25 : 0; e.burn = fl & 4 ? 1 : null; e.psn = fl & 8 ? 1 : null; e.revealT = fl & 16 ? .25 : 0; e.curseT = fl & 32 ? .25 : 0; e.shOn = fl & 64 ? .25 : 0; e.route = route || 0;
      if (ty) e.types = ty.split('/');
      const p = posAt(this.map, e.dist, e.route); e.x = p.x; e.y = p.y; if (p.dx) e.dx = p.dx;
      next.push(e);
    }
    // enemies that vanished: killed (or leaked)
    for (const e of em.values()) if (e.dist < routeLen(this.map, e.route) - .3) this.addFx('poof', e.x, e.y, e.boss ? 1.5 : .6, D.TYPE_INFO[e.types[0]].color);
    this.enemies = next;
  }
}
