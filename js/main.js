// Critterfort: co-op creature tower defense. UI, rendering, and host/client glue.
import * as D from './data.js?v=202612150040';
import { Game, mulberry32, atkType } from './sim.js?v=202612150040';
import { Net, workerTimer } from './net.js?v=202612150040';
import { towerSprite, enemySprite, spriteURL, shade, PX } from './sprites.js?v=202612150040';
import { sfx, setMute, isMuted } from './sound.js?v=202612150040';

const $ = s => document.querySelector(s);
const TS = 40, STEP = 1 / 60;
const cv = $('#cv'), ctx = cv.getContext('2d');
cv.width = D.COLS * TS; cv.height = D.ROWS * TS;
ctx.imageSmoothingEnabled = false;

let game = null, me = null, myName = localStorage.getItem('cf_name') || '';
const ui = { sel: null, tower: null, hover: null, sellArm: 0 };
let dirty = false, snapT = 0, pendingEv = [], lastPhase = null, bg = null, bgKey = '';
const params = new URLSearchParams(location.search);

// ---------- helpers ----------
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const chip = (t, extra = '', cls = '') => `<span class="chip ${cls}" style="background:${D.TYPE_INFO[t].color}">${D.TYPE_INFO[t].abbr}${extra}</span>`;
const imgCache = new Map();
const img = (canvas, scale = 2) => { const k = canvas; if (!imgCache.has(k)) imgCache.set(k, spriteURL(canvas, scale)); return imgCache.get(k); };
const spName = (sp, lvl) => D.SPECIES[sp].names[D.stageOf(lvl) - 1];
const fmt = v => v >= 100 ? Math.round(v) : Math.round(v * 10) / 10;
function toast(msg, secs = 2.6) { const d = document.createElement('div'); d.textContent = msg; $('#toast').appendChild(d); setTimeout(() => d.remove(), secs * 1000); }
const P = () => game && game.players[me];
const level = () => D.LEVELS[game.level];
const waveTypes = w => { const out = []; for (const g of level().waves[w] || []) { const B = D.BOSSES[g.k]; out.push(...(B ? (B.shift || B.types) : [g.k])); } return [...new Set(out)]; };

// ---------- networking ----------
function send(m) { Net.send(Object.assign({ t: 'act' }, m)); }
function ctl(a) { Net.send({ t: 'ctl', a }); }

function setupHost() {
  game = new Game({ auth: true });
  me = 'h'; game.addPlayer('h', myName);
  Net.onJoin = (id, hello) => { game.addPlayer(id, hello.name); dirty = true; toast(`${game.players[id].name} joined`); sfx('place'); };
  Net.onLeave = id => { const p = game.players[id]; if (p) toast(`${p.name} left`); game.removePlayer(id); dirty = true; };
  Net.onMessage = (from, m) => {
    if (m.t === 'act') { if (game.act(from, m)) dirty = true; }
    else if (m.t === 'ctl' && from === 'h') hostCtl(m.a);
  };
  dirty = true;
}
function hostCtl(a) {
  if (a === 'start' && game.phase === 'lobby') game.brief(0);
  else if (a === 'begin' && game.phase === 'brief') game.begin();
  else if (a === 'next' && game.phase === 'won') game.brief(game.level + 1);
  else if (a === 'retry' && game.phase === 'lost') game.retry();
  else if (a === 'newrun' && game.phase === 'victory') game.newRun();
  dirty = true;
}
function setupClient() {
  game = new Game({ auth: false });
  Net.onMessage = (_, m) => {
    if (m.t === 'st') { game.loadDiscrete(m.d); refreshAll(); }
    else if (m.t === 'sn') { game.loadSnapshot(m.s); if (m.ev) handleEvents(m.ev); }
  };
  Net.onDisconnect = () => showModal(`<h2>Disconnected</h2><p>Lost the connection to the host.</p><button class="btn" onclick="location.reload()">Back to title</button>`, 'dc');
}
function hostAfter(dt) {
  const ev = game.events.splice(0);
  if (ev.length) { handleEvents(ev); pendingEv.push(...ev); if (ev.some(e => e === 'wave' || /^(lvl|evolve|rare|mythic)/.test(e))) dirty = true; }
  if (game.phase !== lastPhase) dirty = true;
  if (dirty) { Net.broadcast({ t: 'st', d: game.discrete() }); dirty = false; refreshAll(); }
  snapT -= dt;
  if (snapT <= 0 && game.phase === 'play') {
    Net.broadcast({ t: 'sn', s: game.snapshot(), ev: pendingEv.length ? pendingEv.splice(0) : undefined });
    snapT = game.enemies.length || game.queue.length ? .2 : 1;
  }
}
function handleEvents(list) {
  for (const e of list) {
    const [k, a] = e.split(':');
    if (k === 'wave') sfx('wave');
    else if (k === 'leak') { sfx('leak'); if (+a > 1) toast(`Leak combo ×${a}! Each leak this wave now costs ${a}× lives.`); }
    else if (k === 'place') sfx('place');
    else if (k === 'up') sfx('up');
    else if (k === 'sell') sfx('sell');
    else if (k === 'freeze') { const b = game.enemies.find(x => x.boss); sfx('freeze'); toast(`${b ? D.BOSSES[b.k].name : 'The boss'} ${b && b.k === 'magmaw' ? 'scorched' : 'froze'} nearby creatures!`); }
    else if (k === 'shield') { if (Math.random() < .5) toast('Stormcaller raised a storm shield! (2s)'); }
    else if (k === 'rare' || k === 'mythic') { const S = D.SPECIES[a]; toast(`${k === 'rare' ? 'Rare' : 'Mythic'} creature unlocked: ${S.names[0]}! Find it in the shop.`, 5); sfx('evolve'); }
    else if (k === 'shift') { const b = game.enemies.find(x => x.boss); if (b) toast(`Prismalith shifted to ${D.TYPE_INFO[b.types[0]].name}!`); sfx('boss'); }
    else if (k === 'bossdown') { toast('Boss defeated!'); sfx('win'); }
    else if (k === 'waveclear') { if (+a === level().waves.length - 1) continue; toast(`Wave ${+a + 1} cleared! +${D.waveBonus(game.level, +a)} coins each`); }
    else if (k === 'lvl' || k === 'evolve') {
      const t = game.towers.find(x => x.id === +a); if (!t) continue;
      if (k === 'evolve') { toast(`${D.SPECIES[t.sp].names[D.stageOf(t.lvl) - 2]} evolved into ${spName(t.sp, t.lvl)}!`); sfx('evolve'); game.addFx('evo', t.x, t.y, 1.2, '#ffffff'); }
      else { sfx('lvl'); game.addFx('txt', t.x, t.y - .6, 0, '#9fe0ff', 0, 0, 'Lv ' + t.lvl); }
    }
  }
}

// ---------- background ----------
const THEMES = {
  meadow: { g: ['#5fae4a', '#68b850', '#57a244'], p: ['#e2c888', '#d4b678'], w: '#4a8ae0', tree: '#2f7a34', rock: '#9a9a8a' },
  rocky: { g: ['#8aa45a', '#94ad62', '#7f9852'], p: ['#cdb48a', '#bfa47a'], w: '#4a80c8', tree: '#4a7a3a', rock: '#8a8274' },
  snow: { g: ['#e4eef4', '#eef5f8', '#d8e6ee'], p: ['#b8c8d6', '#a8bac8'], w: '#6ab0e0', tree: '#2f6a52', rock: '#8a96a4' },
  haunted: { g: ['#3a4a3a', '#425442', '#344234'], p: ['#7a6a5a', '#6e5e4e'], w: '#3a4a7a', tree: '#1f2a24', rock: '#5a5a66' },
  spire: { g: ['#6a5a5a', '#746262', '#605050'], p: ['#c8a070', '#b89060'], w: '#3a70a0', tree: '#4a3a3a', rock: '#7a6a6a' },
  volcano: { g: ['#4a3a34', '#54423a', '#40322c'], p: ['#9a7a5a', '#8a6a4a'], w: '#3a60a0', tree: '#3a2a22', rock: '#2e2626', lava: '#ff6a20' },
  storm: { g: ['#5a6a7a', '#627484', '#52606e'], p: ['#a8a090', '#989080'], w: '#3a5a8a', tree: '#2a4a4a', rock: '#7a8290' },
  bastion: { g: ['#4a5a4a', '#526452', '#425242'], p: ['#9a9aa8', '#8a8a98'], w: '#3a5a90', tree: '#2a3a2a', rock: '#6a6a78' },
};
function buildBg() {
  const map = game.map, th = THEMES[level().theme];
  const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
  const x = c.getContext('2d'); const rnd = mulberry32(game.level * 31 + 5);
  const px = (a, b, col, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(a * PX, b * PX, w * PX, h * PX); };
  const A = TS / PX; // art pixels per tile
  const COLS = map.cols, ROWS = map.rows;
  const tile = (cx, cy) => (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) ? -1 : map.grid[cy][cx];
  for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
    const t = map.grid[r][q], ox = q * A, oy = r * A;
    x.fillStyle = th.g[(q + r) % 2 ? 0 : 1]; x.fillRect(q * TS, r * TS, TS, TS);
    for (let i = 0; i < 7; i++) px(ox + Math.floor(rnd() * A), oy + Math.floor(rnd() * A), th.g[2], 1, 1 + (rnd() < .5 ? 1 : 0));
    if (t === 1) {
      x.fillStyle = th.p[0]; x.fillRect(q * TS, r * TS, TS, TS);
      for (let i = 0; i < 6; i++) px(ox + Math.floor(rnd() * A), oy + Math.floor(rnd() * A), th.p[1], 2, 1);
      const ed = shade(th.p[0], .75);
      if (tile(q, r - 1) !== 1) px(ox, oy, ed, A, 1); if (tile(q, r + 1) !== 1) px(ox, oy + A - 1, ed, A, 1);
      if (tile(q - 1, r) !== 1 && q > 0) px(ox, oy, ed, 1, A); if (tile(q + 1, r) !== 1 && q < COLS - 1) px(ox + A - 1, oy, ed, 1, A);
    } else if (t === 2) {
      x.fillStyle = th.w; x.fillRect(q * TS, r * TS, TS, TS);
      for (let i = 0; i < 3; i++) px(ox + 2 + Math.floor(rnd() * (A - 6)), oy + 2 + Math.floor(rnd() * (A - 3)), shade(th.w, 1.4), 3, 1);
      const fo = shade(th.w, 1.7);
      if (tile(q, r - 1) !== 2) px(ox, oy, fo, A, 1); if (tile(q, r + 1) !== 2) px(ox, oy + A - 1, shade(th.w, .7), A, 1);
      if (tile(q - 1, r) !== 2) px(ox, oy, fo, 1, A); if (tile(q + 1, r) !== 2) px(ox + A - 1, oy, fo, 1, A);
    } else if (t === 3) {
      px(ox + 9, oy + 12, '#6a4a2a', 3, 6);
      x.fillStyle = shade(th.tree, .6); x.beginPath(); x.arc(q * TS + 21, r * TS + 17, 15, 0, 7); x.fill();
      x.fillStyle = th.tree; x.beginPath(); x.arc(q * TS + 20, r * TS + 15, 13, 0, 7); x.fill();
      x.fillStyle = shade(th.tree, 1.35); x.beginPath(); x.arc(q * TS + 15, r * TS + 10, 5, 0, 7); x.fill();
    } else if (t === 4) {
      x.fillStyle = shade(th.rock, .6); x.beginPath(); x.ellipse(q * TS + 21, r * TS + 25, 14, 10, 0, 0, 7); x.fill();
      x.fillStyle = th.rock; x.beginPath(); x.ellipse(q * TS + 20, r * TS + 23, 13, 9, 0, 0, 7); x.fill();
      px(ox + 6, oy + 8, shade(th.rock, 1.35), 4, 1);
    } else if (t === 5) {
      const lv = th.lava || '#ff6a20';
      x.fillStyle = shade(lv, .55); x.fillRect(q * TS, r * TS, TS, TS);
      for (let i = 0; i < 4; i++) px(ox + 1 + Math.floor(rnd() * (A - 5)), oy + 1 + Math.floor(rnd() * (A - 3)), i % 2 ? lv : '#ffd060', 3 + Math.floor(rnd() * 3), 2);
    }
  }
  // spawn caves (one per route) and the fort at the exit
  const e = map.pts[map.pts.length - 1];
  for (const R of map.routes) { const s = R.pts[0]; x.fillStyle = '#1a1420'; x.beginPath(); x.arc((s.x < 0 ? s.x + .5 : s.x) * TS, (s.y < 0 ? s.y + .5 : s.y) * TS, 18, 0, 7); x.fill(); }
  const fx = Math.min(COLS - 1, Math.floor(e.x - .5)) * TS, fy = Math.min(ROWS - 1, Math.floor(e.y)) * TS - 8;
  x.fillStyle = '#7a4a2a'; x.fillRect(fx + 4, fy, 32, 44); x.fillStyle = '#5a321a';
  for (let i = 0; i < 4; i++) x.fillRect(fx + 4 + i * 8, fy - 6, 6, 8);
  x.fillStyle = '#2a1a10'; x.fillRect(fx + 13, fy + 22, 14, 22);
  x.fillStyle = '#ff5a5a'; x.fillRect(fx + 19, fy - 18, 2, 14); x.fillRect(fx + 21, fy - 18, 9, 6);
  return c;
}

// ---------- drawing ----------
let tNow = 0;
function draw() {
  if (!game) { ctx.fillStyle = '#0c0a12'; ctx.fillRect(0, 0, cv.width, cv.height); return; }
  const key = game.level + ':' + game.map.li;
  if (key !== bgKey) { cv.width = game.map.cols * TS; cv.height = game.map.rows * TS; fitCanvas(); bg = buildBg(); bgKey = key; }
  ctx.drawImage(bg, 0, 0);
  const selT = ui.tower && game.towers.find(t => t.id === ui.tower);
  const hovT = ui.hover && game.towers.find(t => t.c === ui.hover.c && t.r === ui.hover.r);
  for (const t of [selT, !ui.sel && hovT !== selT ? hovT : null]) if (t && t.S) ring(t.x, t.y, t.S.range, t === selT ? '#ffffffcc' : '#ffffff66', t === selT ? '#ffffff18' : null);
  // towers
  const tw = game.towers.slice().sort((a, b) => a.y - b.y);
  for (const t of tw) {
    const p = game.players[t.owner], X = t.x * TS, Y = t.y * TS;
    ctx.fillStyle = '#0005'; ctx.beginPath(); ctx.ellipse(X, Y + 13, 14, 5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = p ? p.color : '#888'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(X, Y + 13, 15, 6, 0, 0, 7); ctx.stroke();
    const sp = towerSprite(t.sp, D.stageOf(t.lvl));
    const bob = Math.sin(tNow * 3 + t.id) > .6 ? -PX : 0, sq = t.shot > 0 ? PX : 0;
    ctx.save();
    ctx.translate(X, Y + 16 + bob);
    if ((t.face || 1) < 0) ctx.scale(-1, 1);
    ctx.drawImage(sp, -sp.width * PX / 2, -sp.height * PX + sq + 6, sp.width * PX, sp.height * PX - sq);
    ctx.restore();
    if (t.frozen > 0) { ctx.fillStyle = '#a8e8ff88'; ctx.fillRect(X - 18, Y - 22, 36, 38); }
    if (t.owner === me && t.lvl < D.MAX_LVL && t.xp >= D.xpNeed(t.lvl)) {
      const yy = Y - 30 + Math.sin(tNow * 6) * 2;
      ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(X + 10, yy - 6); ctx.lineTo(X + 16, yy + 2); ctx.lineTo(X + 4, yy + 2); ctx.fill();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (t.S && t.S.detect) { ctx.fillStyle = '#58e0ff'; ctx.fillRect(X - 17, Y + 9, 4, 4); }
  }
  // enemies
  const es = game.enemies.slice().sort((a, b) => a.y - b.y);
  for (const e of es) {
    const X = e.x * TS, Y = e.y * TS;
    const sp = enemySprite(e.k, e.types[0]);
    const air = e.air ? 10 + Math.sin(tNow * 5 + e.id) * 2 : 0;
    ctx.fillStyle = '#0004'; ctx.beginPath(); ctx.ellipse(X, Y + 10, e.boss ? 20 : 11, e.boss ? 6 : 4, 0, 0, 7); ctx.fill();
    const seen = !e.hidden || e.revealT > 0;
    ctx.save(); ctx.globalAlpha = seen ? 1 : .35 + .1 * Math.sin(tNow * 4);
    ctx.translate(X, Y + 12 - air);
    if (e.dx < 0) ctx.scale(-1, 1);
    const w = sp.width * PX, h = sp.height * PX;
    const hop = e.rootT > 0 ? 0 : Math.abs(Math.sin(tNow * 8 + e.id)) * 2;
    ctx.drawImage(sp, -w / 2, -h + 4 - hop, w, h);
    ctx.restore();
    if (e.slowT > 0) { ctx.fillStyle = '#9fe0ff55'; ctx.fillRect(X - 12, Y - 10 - air, 24, 20); }
    if (e.shOn > 0) { ctx.strokeStyle = '#9fe0ffcc'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y - 10 - air, e.boss ? 34 : 16, 0, 7); ctx.stroke(); ctx.fillStyle = '#9fe0ff22'; ctx.fill(); }
    const top = Y - (e.boss ? 52 : 26) - air;
    if (e.hp < e.max) {
      const bw = e.boss ? 50 : 24;
      ctx.fillStyle = '#000'; ctx.fillRect(X - bw / 2 - 1, top - 1, bw + 2, 5);
      const f = Math.max(0, e.hp / e.max);
      ctx.fillStyle = f > .5 ? '#5ad16a' : f > .25 ? '#ffd23a' : '#ff5a5a'; ctx.fillRect(X - bw / 2, top, bw * f, 3);
    }
    let dx = -10; for (const [on, col] of [[e.burn, '#ff8030'], [e.psn, '#c050d0'], [e.rootT > 0, '#78c850'], [e.curseT > 0, '#7a4ac0']]) if (on) { ctx.fillStyle = col; ctx.fillRect(X + dx, top - 6, 4, 4); dx += 6; }
    if (e.boss) { ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(D.BOSSES[e.k].name, X, top - 8); }
  }
  // projectiles
  for (const p of game.projs) {
    const col = D.TYPE_INFO[p.type].color;
    ctx.fillStyle = '#000'; ctx.fillRect(p.x * TS - 4, p.y * TS - 4, 8, 8);
    ctx.fillStyle = col; ctx.fillRect(p.x * TS - 3, p.y * TS - 3, 6, 6);
    ctx.fillStyle = '#fff8'; ctx.fillRect(p.x * TS - 3, p.y * TS - 3, 2, 2);
  }
  // effects
  for (const f of game.fx) {
    const a = f.t / f.T, X = f.x * TS, Y = f.y * TS;
    ctx.globalAlpha = Math.min(1, a * 1.5);
    if (f.kind === 'poof') { ctx.fillStyle = f.col; for (let i = 0; i < 6; i++) { const an = i * 1.047, d = (1 - a) * f.r * TS; ctx.fillRect(X + Math.cos(an) * d - 3, Y + Math.sin(an) * d - 3, 6, 6); } }
    else if (f.kind === 'boom') { ctx.strokeStyle = f.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y, f.r * TS * (1 - a * .5), 0, 7); ctx.stroke(); }
    else if (f.kind === 'ring' || f.kind === 'freeze') { ctx.strokeStyle = f.kind === 'freeze' ? '#a8e8ff' : f.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y, (f.r || 2.6) * TS * (1 - a * .6), 0, 7); ctx.stroke(); }
    else if (f.kind === 'zap') { ctx.strokeStyle = '#fff6a0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X, Y); const mx = (X + f.x2 * TS) / 2 + (Math.random() - .5) * 14, my = (Y + f.y2 * TS) / 2 + (Math.random() - .5) * 14; ctx.lineTo(mx, my); ctx.lineTo(f.x2 * TS, f.y2 * TS); ctx.stroke(); }
    else if (f.kind === 'snipe') { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3 * a + .5; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(f.x2 * TS, f.y2 * TS); ctx.stroke(); ctx.strokeStyle = f.col; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = f.col; ctx.fillRect(f.x2 * TS - 4, f.y2 * TS - 4, 8, 8); }
    else if (f.kind === 'beam') { ctx.strokeStyle = '#b090ff'; ctx.lineWidth = 8 * a + 2; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(f.x2 * TS, f.y2 * TS); ctx.stroke(); }
    else if (f.kind === 'punch') { ctx.fillStyle = '#fff'; ctx.fillRect(X - 7, Y - 2, 14, 4); ctx.fillRect(X - 2, Y - 7, 4, 14); }
    else if (f.kind === 'txt') { ctx.fillStyle = '#000'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.txt, X + 1, Y - (1 - a) * 20 + 1); ctx.fillStyle = f.col; ctx.fillText(f.txt, X, Y - (1 - a) * 20); }
    else if (f.kind === 'evo') { ctx.fillStyle = '#fff'; ctx.globalAlpha = a * .8; ctx.beginPath(); ctx.arc(X, Y, 30 * (1.4 - a), 0, 7); ctx.fill(); }
    else if (f.kind === 'blink' || f.kind === 'shift') { ctx.strokeStyle = '#f85888'; ctx.lineWidth = 2; ctx.strokeRect(X - 12 * (2 - a), Y - 12 * (2 - a), 24 * (2 - a), 24 * (2 - a)); }
    ctx.globalAlpha = 1;
  }
  // placement ghost
  if (ui.sel && ui.hover && game.phase === 'play') {
    const sp = ui.sel.box != null ? (P().box[ui.sel.box] || {}).sp : ui.sel.sp;
    if (sp) {
      const { c, r } = ui.hover, ok = game.tileFree(c, r, sp), X = (c + .5) * TS, Y = (r + .5) * TS;
      ring(X / TS, Y / TS, D.SPECIES[sp].range + (ui.sel.box != null && D.stageOf(P().box[ui.sel.box].lvl) > 1 ? .3 * (D.stageOf(P().box[ui.sel.box].lvl) - 1) : 0), ok ? '#ffffffaa' : '#ff5a5aaa', ok ? '#ffffff14' : '#ff5a5a22');
      ctx.globalAlpha = .7; const s = towerSprite(sp, ui.sel.box != null ? D.stageOf(P().box[ui.sel.box].lvl) : 1);
      ctx.drawImage(s, X - s.width * PX / 2, Y + 22 - s.height * PX, s.width * PX, s.height * PX); ctx.globalAlpha = 1;
      if (!ok) { ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 3; ctx.strokeRect(c * TS + 2, r * TS + 2, TS - 4, TS - 4); }
    }
  }
}
function ring(x, y, r, stroke, fill) {
  ctx.beginPath(); ctx.arc(x * TS, y * TS, r * TS, 0, 7);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.setLineDash([6, 4]); ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
}
function fitCanvas() {
  const st = $('#stage'); const s = Math.min((st.clientWidth - 12) / cv.width, (st.clientHeight - 12) / cv.height);
  cv.style.width = Math.floor(cv.width * s) + 'px'; cv.style.height = Math.floor(cv.height * s) + 'px';
}
addEventListener('resize', fitCanvas);

// ---------- main loop ----------
let last = performance.now(), acc = 0;
function tick(dt) {
  if (!game) return;
  const sp = game.phase === 'play' ? game.speed : 1;
  acc += dt * sp; let n = 0;
  while (acc >= STEP && n < 20) { game.step(STEP); acc -= STEP; n++; }
  if (n >= 20) acc = 0;
  if (game.auth) hostAfter(dt);
}
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now; tNow = now / 1000;
  tick(dt); draw(); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// keep the host simulating while its tab is in the background
let wlast = performance.now();
workerTimer(50, () => { const now = performance.now(); if (document.hidden && game && game.auth) { tick(Math.min(.25, (now - wlast) / 1000)); } wlast = now; });
setInterval(() => { if (game) { renderPanel(); renderTop(); renderTeam(); syncModal(); } }, 200);
function refreshAll() { renderPanel(); renderTop(); renderTeam(); syncModal(); }

// ---------- input ----------
function tileAt(ev) {
  const r = cv.getBoundingClientRect();
  return { c: Math.floor((ev.clientX - r.left) / r.width * game.map.cols), r: Math.floor((ev.clientY - r.top) / r.height * game.map.rows) };
}
cv.addEventListener('mousemove', ev => { ui.hover = tileAt(ev); });
cv.addEventListener('mouseleave', () => { ui.hover = null; });
cv.addEventListener('contextmenu', ev => { ev.preventDefault(); ui.sel = null; ui.tower = null; renderPanel(true); });
cv.addEventListener('click', ev => {
  if (!game || game.phase !== 'play') return;
  const { c, r } = tileAt(ev);
  const t = game.towers.find(x => x.c === c && x.r === r);
  if (ui.sel) {
    const p = P(); const sp = ui.sel.box != null ? (p.box[ui.sel.box] || {}).sp : ui.sel.sp;
    if (!sp) { ui.sel = null; return; }
    if (!game.tileFree(c, r, sp)) { if (t) { ui.sel = null; ui.tower = t.id; renderPanel(true); } else toast("Can't place there"); return; }
    if (ui.sel.box == null && p.money < D.SPECIES[sp].cost) { toast('Not enough coins'); return; }
    send({ a: 'place', sp: ui.sel.sp, box: ui.sel.box, c, r });
    if (!(ev.shiftKey && ui.sel.box == null)) ui.sel = null;
    renderPanel(true); return;
  }
  ui.tower = t ? t.id : null; ui.sellArm = 0; renderPanel(true);
});
addEventListener('keydown', ev => {
  if (ev.target.tagName === 'INPUT') return;
  if (ev.key === 'Escape') { if (modalKey === 'chart') { hideModal(); syncModal(); } ui.sel = null; ui.tower = null; renderPanel(true); }
  if (ev.key === 'w' || ev.key === 'W') { if (modalKey === 'chart') { hideModal(); syncModal(); } else showWaves(); }
  if (!game || game.phase !== 'play') return;
  if (ev.key === ' ') { ev.preventDefault(); send({ a: 'wave' }); }
  if (ev.key === 'l' || ev.key === 'L') { const t = game.towers.find(x => x.id === ui.tower); if (t) send({ a: 'lvl', id: t.id }); }
  if (/^[1-9]$/.test(ev.key)) { const av = D.SPECIES_ORDER.filter(s => game.unlocked(s)); const sp = av[+ev.key - 1]; if (sp) { ui.sel = { sp }; ui.tower = null; renderPanel(true); } }
});
document.addEventListener('pointerdown', ev => {
  if (ev.button !== 0) return;
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, id = el.dataset.id != null ? +el.dataset.id : null;
  sfx('click');
  if (a === 'buy') { ui.sel = { sp: el.dataset.sp }; ui.tower = null; }
  else if (a === 'box') { ui.sel = { box: +el.dataset.i }; ui.tower = null; }
  else if (a === 'up') send({ a: 'up', id, path: el.dataset.path });
  else if (a === 'lvl') send({ a: 'lvl', id });
  else if (a === 'lens') send({ a: 'lens', id });
  else if (a === 'sell') { if (ui.sellArm === id) { send({ a: 'sell', id }); ui.tower = null; ui.sellArm = 0; } else ui.sellArm = id; }
  else if (a === 'gift') send({ a: 'gift', to: el.dataset.to, amt: 50 });
  else if (a === 'focus') send({ a: 'focus', type: el.dataset.type });
  else if (a === 'ready') send({ a: 'ready', v: !P().ready });
  else if (a === 'ctl') ctl(el.dataset.v);
  else if (a === 'close') hideModal();
  else if (a === 'closeup') { ui.tower = null; ui.sellArm = 0; }
  renderPanel(true);
});
document.addEventListener('change', ev => {
  if (ev.target.id === 'selMode') send({ a: 'mode', id: ui.tower, mode: ev.target.value });
});
$('#btnWave').onclick = () => send({ a: 'wave' });
$('#chkAuto').onchange = ev => send({ a: 'auto', v: ev.target.checked });
$('#btnSpeed').onclick = () => { if (game && game.auth) send({ a: 'speed', v: game.speed === 1 ? 2 : game.speed === 2 ? 3 : 1 }); };
$('#btnMute').onclick = () => { setMute(!isMuted()); renderTop(); };
$('#btnWaves').onclick = showWaves;
$('#btnChart').onclick = () => showModal(chartHTML() + '<p><button class="btn" data-act="close">Close</button></p>', 'chart');

// tooltips
const tip = $('#tip');
document.addEventListener('mousemove', ev => {
  const el = ev.target.closest('[data-tip]');
  if (!el) { tip.classList.add('hidden'); return; }
  tip.innerHTML = el.dataset.tip; tip.classList.remove('hidden');
  tip.style.left = Math.min(innerWidth - 250, ev.clientX + 14) + 'px'; tip.style.top = Math.min(innerHeight - tip.offsetHeight - 8, ev.clientY + 14) + 'px';
});

// ---------- HUD ----------
function canStart() { return game.phase === 'play' && game.waveIdx < level().waves.length && (game.auth ? game.queue.length : game.qn || 0) === 0; }
function renderTop() {
  if (!game) return;
  const L = level();
  $('#lvlname').textContent = `L${game.level + 1} · ${L.name}`;
  $('#wavebox').textContent = `Wave ${Math.min(game.waveIdx, L.waves.length)}/${L.waves.length}`;
  $('#lives').textContent = '♥ ' + game.lives;
  $('#coins').textContent = '● ' + (P() ? Math.floor(P().money) : 0);
  const nw = game.waveIdx < L.waves.length ? L.waves[game.waveIdx] : null;
  $('#nextwave').innerHTML = nw ? 'Next: ' + nw.map(g => { const B = D.BOSSES[g.k]; return B ? `<span class="chip" style="background:#b8402a">BOSS ${esc(B.name)}</span>` : chip(g.k, '×' + g.n); }).join(' ') : '';
  const b = $('#btnWave'); b.disabled = !canStart(); b.textContent = game.waveIdx === 0 ? 'Start wave ▶' : 'Next wave ▶';
  $('#chkAuto').checked = !!game.auto;
  $('#btnSpeed').textContent = game.speed + 'x'; $('#btnSpeed').disabled = !game.auth;
  $('#btnMute').textContent = isMuted() ? '✕♪' : '♪';
  $('#net').textContent = Net.online ? (Net.isHost ? `Hosting · code ${Net.code} · ${Object.keys(game.players).length}/4` : `Online · ${Object.keys(game.players).length} players`) : 'Solo';
}
function renderTeam() {
  if (!game) return;
  const ps = Object.values(game.players);
  const h = '<h3>Team</h3>' + ps.map(p => `<div class="player"><span class="dot" style="background:${p.color}"></span><b>${esc(p.name)}</b>${p.id === me ? ' <span class="muted">(you)</span>' : ''} ${p.focus.map(t => chip(t)).join('')}<span class="m">● ${Math.floor(p.money)}</span>${p.id !== me && game.phase === 'play' ? `<button class="btn small" data-act="gift" data-to="${p.id}" data-tip="Give 50 coins">+50</button>` : ''}</div>`).join('');
  if ($('#team')._h !== h) { $('#team').innerHTML = h; $('#team')._h = h; }
}
let panelHTML = '', upgHTML = '';
function renderPanel(force) {
  if (!game) return;
  let h = '';
  const t = ui.tower != null && game.towers.find(x => x.id === ui.tower);
  if (ui.tower && !t) ui.tower = null;
  h = shopPanel();
  if (force || h !== panelHTML) { $('#panel').innerHTML = h; panelHTML = h; }
  const u = game.phase === 'play' && t ? `<button class="x" data-act="closeup" title="Close (Esc)">✕</button>` + towerPanel(t) : '';
  if (force || u !== upgHTML) { const el = $('#upg'); el.innerHTML = u; el.classList.toggle('hidden', !u); upgHTML = u; }
}
function effHint(type) {
  const L = level(); if (game.waveIdx >= L.waves.length) return '';
  const ts = waveTypes(game.waveIdx); let best = 1, worst = 1;
  for (const d of ts) { const m = D.eff(type, [d]); best = Math.max(best, m); worst = Math.min(worst, m); }
  return best > 1 ? '★' : worst === 0 ? '∅' : '';
}
function shopPanel() {
  const p = P(); if (!p) return '';
  let h = '';
  if (p.box.length) {
    h += `<h3>Your box (free to place)</h3><div class="grid">` + p.box.map((b, i) => `<div class="card ${ui.sel && ui.sel.box === i ? 'sel' : ''}" data-act="box" data-i="${i}" data-tip="<b>${esc(spName(b.sp, b.lvl))}</b> Lv ${b.lvl}<br>Back from the last level. Place it for free.${b.lens ? '<br>Has Spirit Lens' : ''}"><span class="lv">${b.lvl}</span><img src="${img(towerSprite(b.sp, D.stageOf(b.lvl)))}"><div>${esc(spName(b.sp, b.lvl))}</div></div>`).join('') + '</div>';
  }
  const card = sp => {
    const S = D.SPECIES[sp], owned = S.rare && game.ownsRare(me, sp), un = game.unlocked(sp) && !owned, hint = un ? effHint(S.type) : '';
    return `<div class="card ${un ? '' : 'locked'} ${S.rare ? 'rare' : ''} ${p.money < S.cost ? 'poor' : ''} ${ui.sel && ui.sel.sp === sp ? 'sel' : ''}" ${un ? `data-act="buy" data-sp="${sp}"` : ''} data-tip="${esc(spTip(sp, owned))}">${hint ? `<span class="star">${hint}</span>` : ''}<span class="role">${esc(S.role || '')}</span><img src="${img(towerSprite(sp, 1))}"><div>${S.names[0]}</div>${chip(S.type)}${S.type2 ? chip(S.type2) : ''} <span class="cost">${S.cost}</span></div>`;
  };
  const normal = D.SPECIES_ORDER.filter(s => !D.SPECIES[s].rare), rares = D.SPECIES_ORDER.filter(s => D.SPECIES[s].rare);
  h += `<h3>Creatures</h3><div class="grid">` + normal.map(card).join('') + '</div>';
  h += `<h3>Rare &amp; mythic (${game.rare.length}/${rares.length})</h3><div class="grid">` + rares.map(sp => game.rare.includes(sp) ? card(sp) : `<div class="card locked" data-tip="${esc(rareHint(sp))}"><span class="q">?</span><div>???</div></div>`).join('') + '</div>';
  h += '<p class="muted">Click a creature, then a grass tile. Hold <span class="kbd">Shift</span> to place more. ★ = super effective vs the next wave. ∅ = something in it is immune. <span class="kbd">Space</span> starts a wave, <span class="kbd">Esc</span> cancels.</p>';
  return h;
}
const RANGE_NAME = { short: 'Short', medium: 'Medium', long: 'Long', 'very long': 'Very long' };
function rareHint(sp) {
  const S = D.SPECIES[sp];
  if (S.rare === 'flawless') return `<b>Mythic</b><br>Clear level 3 or later without losing a single life to unlock the next mythic creature.`;
  const B = D.BOSSES[S.rare], li = D.LEVELS.findIndex(L => L.waves.some(w => w.some(g => g.k === S.rare)));
  return `<b>Rare</b><br>Defeat <b>${esc(B.name)}</b> (level ${li + 1}) to unlock this creature for the rest of the run.`;
}
function spTip(sp, owned) {
  const S = D.SPECIES[sp], un = game.unlocked(sp);
  const strong = [...new Set([S.type, S.type2].filter(Boolean).flatMap(a => D.TYPES.filter(d => D.eff(a, [d]) > 1)))];
  return `<b>${S.names[0]}</b> ${chip(S.type)}${S.type2 ? chip(S.type2) : ''} <i>${esc(S.role || '')}</i><br>${esc(S.blurb)}<br>Range: ${RANGE_NAME[D.rangeClass(S.range)]} (${S.range}) · ${S.atk === 'proj' ? 'shots' : S.atk === 'snipe' ? 'instant snipe' : S.atk === 'melee' ? 'melee' : S.atk === 'chain' ? 'chain lightning' : S.atk === 'pulse' ? 'area pulse' : 'piercing beam'}<br>Evolves: ${S.names.join(' → ')}<br>Strong vs: ${strong.map(d => chip(d)).join(' ') || 'nothing'}${S.type2 ? '<br>Dual type: uses whichever type hits harder.' : ''}${S.type === 'water' || S.type === 'ice' ? '<br>Can stand on water.' : ''}${S.rare ? '<br><i>One per trainer.</i>' : ''}${owned ? '<br><i>You already have this one.</i>' : ''}${un || S.rare ? '' : `<br><i>Unlocks on level ${S.unlock}</i>`}`;
}
function towerPanel(t) {
  const S = t.S, sp = D.SPECIES[t.sp], owner = game.players[t.owner], mine = t.owner === me, p = P();
  const need = D.xpNeed(t.lvl), can = t.lvl < D.MAX_LVL && t.xp >= need;
  let h = `<div class="tw-head"><img src="${img(towerSprite(t.sp, D.stageOf(t.lvl)), 3)}"><div><div class="tw-name">${esc(spName(t.sp, t.lvl))}</div>${chip(sp.type)}${sp.type2 ? chip(sp.type2) : ''} <span class="muted">${esc(sp.role || '')}</span> <b>Lv ${t.lvl}</b>${S.detect ? ' <span class="chip" style="background:#2a8aa0">GHOST-SIGHT</span>' : ''}<div class="muted">Trainer: <span style="color:${owner ? owner.color : '#aaa'}">${esc(owner ? owner.name : '?')}</span> · ${t.kills} KOs</div></div></div>`;
  h += `<div class="xpbar"><div style="width:${t.lvl >= D.MAX_LVL ? 100 : Math.min(100, t.xp / need * 100)}%"></div></div><div class="row muted">XP ${Math.floor(t.xp)}/${t.lvl >= D.MAX_LVL ? 'MAX' : need}${t.lvl < 6 ? ' · evolves at Lv 6' : t.lvl < 12 ? ' · evolves at Lv 12' : ''}`;
  if (mine) h += ` <button class="btn ${can ? 'gold' : ''} small" data-act="lvl" data-id="${t.id}" ${can ? '' : 'disabled'}>Level up ▲</button>`;
  h += '</div>';
  const dps = S.dmg * S.rate * (S.atk === 'proj' ? S.multi : S.atk === 'melee' ? S.multi : 1);
  const fx = [];
  if (S.splash) fx.push(`splash ${fmt(S.splash)}`); if (S.pierce > 1) fx.push(`pierce ${S.pierce}`); if (S.multi > 1) fx.push(`${S.multi} targets`);
  if (S.chain) fx.push(`chains ${S.chain}`); if (S.burn) fx.push(`burn ${fmt(S.burn.dps)}/s`); if (S.poison) fx.push(`poison ${fmt(S.poison.dps)}/s ×${S.poison.max}`);
  if (S.slow) fx.push(`slow ${Math.round(S.slow.f * 100)}%`); if (S.root) fx.push(`${Math.round(S.root.c * 100)}% hold`); if (S.stun) fx.push('stuns');
  if (S.crit) fx.push(`${Math.round(S.crit.c * 100)}% crit ×${S.crit.m}`); if (S.shred) fx.push(S.shred > 50 ? 'ignores armor' : `-${S.shred} armor`);
  if (S.auraRate) fx.push(`aura +${Math.round(S.auraRate * 100)}% speed`); if (S.auraDmg) fx.push(`aura +${Math.round(S.auraDmg * 100)}% dmg`); if (S.auraDetect) fx.push('aura ghost-sight');
  if (S.bounty) fx.push(`+${S.bounty} coins/wave`); if (S.antiair > 1) fx.push(`×${S.antiair} vs flyers`); if (S.noAir) fx.push("can't hit flyers");
  if (S.curse) fx.push(`curse +${Math.round(S.curse.f * 100)}% dmg taken`); if (S.atk === 'snipe') fx.push('instant hit'); if (S.tsunami) fx.push('tsunami'); if (S.future) fx.push('future sight'); if (S.confuse) fx.push(`${Math.round(S.confuse.c * 100)}% confuse`); if (S.corrode) fx.push('corrosion'); if (S.hex) fx.push('hex'); if (S.reap) fx.push('soul reap');
  if (t.bR || t.bD || t.bDet) fx.push(`<span style="color:#9fe0ff">buffed by an ally</span>`);
  h += `<div class="stats"><div><span>Damage</span> ${fmt(S.dmg)}</div><div><span>Speed</span> ${fmt(S.rate)}/s</div><div><span>Range</span> ${fmt(S.range)} <small class="muted">${RANGE_NAME[D.rangeClass(S.range)]}</small></div><div><span>DPS</span> ~${fmt(dps)}</div></div><div class="muted">${fx.join(' · ') || ''}</div>`;
  if (game.waveIdx < level().waves.length) {
    const ts = waveTypes(game.waveIdx);
    h += `<div class="row muted">Next wave: ${ts.map(d => { const m = D.eff(atkType(S, [d]), [d]); return chip(d, ' ×' + m, m < 1 ? 'dim' : ''); }).join(' ')}</div>`;
  }
  if (mine) {
    h += `<div class="row">Target: <select id="selMode">${[['smart', 'Best type match'], ['first', 'First'], ['last', 'Last'], ['strong', 'Strongest'], ['close', 'Closest']].map(([v, n]) => `<option value="${v}" ${t.mode === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
    h += '<h3>Moves</h3><div class="paths">';
    for (const path of ['a', 'b']) {
      const other = path === 'a' ? 'b' : 'a';
      h += '<div>';
      sp[path].forEach((u, i) => {
        const owned = t[path] > i, next = t[path] === i, cost = D.upCost(t.sp, i);
        let why = '';
        if (next) { if (i >= 2 && t[other] >= 3) why = 'Other path is maxed'; else if (i === 2 && D.stageOf(t.lvl) < 2) why = 'Needs evolution (Lv 6)'; else if (p.money < cost) why = 'Not enough coins'; }
        else if (i === 2 && t[other] >= 3) why = 'Other path is maxed';
        const cls = owned ? 'own' : next && !why ? 'can' : 'no';
        h += `<div class="up ${cls}" ${cls === 'can' ? `data-act="up" data-id="${t.id}" data-path="${path}"` : ''}><b>${esc(u.n)}</b>${esc(u.d)}<br>${owned ? '✔ learned' : `<span class="c">● ${cost}</span>${why ? ' · ' + why : ''}`}</div>`;
      });
      h += '</div>';
    }
    h += '</div><div class="muted">Only one path can reach tier 3.</div><div class="row">';
    if (!S.detect) h += `<button class="btn blue small" data-act="lens" data-id="${t.id}" ${p.money >= D.LENS_COST ? '' : 'disabled'} data-tip="Lets this creature see and hit hidden Ghosts. Its hits also reveal them to everyone for 2s.">Spirit Lens ● ${D.LENS_COST}</button>`;
    h += `<button class="btn warn small" data-act="sell" data-id="${t.id}">${ui.sellArm === t.id ? 'Confirm sell' : 'Release'} ● ${Math.floor(t.spent * .7)}</button></div>`;
    if (t.spent === 0) h += '<div class="muted">Released box creatures are gone for the rest of the run.</div>';
  }
  return h;
}

// ---------- modals ----------
function wavesTable(L, cur) {
  const rows = L.waves.map((wv, i) => {
    const isBoss = wv.some(g => D.BOSSES[g.k]);
    const groups = wv.map(g => {
      const B = D.BOSSES[g.k];
      if (B) return `<b style="color:#ff9a7a">BOSS ${esc(B.name)}</b> ${(B.shift || B.types).map(t => chip(t)).join('')} <span class="muted">${esc(B.desc)}</span>`;
      const E = D.ENEMY[g.k]; const tags = [E.air && 'flying', E.hidden && 'hidden', E.armor && 'armored', E.regen && 'regrows', E.blink && 'teleports', E.noSlow && "can't be slowed"].filter(Boolean);
      return `${chip(g.k, ' ×' + g.n)} <span class="muted">${tags.join(', ')}</span>`;
    }).join('<br>');
    const weak = [...new Set(wv.flatMap(g => { const B = D.BOSSES[g.k]; return B ? (B.shift ? [] : D.weaknesses(B.types)) : D.weaknesses([g.k]); }))];
    const imm = [...new Set(wv.flatMap(g => { const B = D.BOSSES[g.k]; const ts = B ? B.types : [g.k]; return D.TYPES.filter(a => D.eff(a, ts) === 0); }))];
    const cls = [isBoss ? 'boss' : '', cur >= 0 && i < cur ? 'done' : '', i === cur ? 'cur' : ''].join(' ');
    return `<tr class="${cls}"><td><b>${i + 1}</b>${i === cur ? ' ◀' : ''}</td><td>${groups}</td><td>${weak.map(t => chip(t)).join(' ')}</td><td>${imm.map(t => chip(t, '', 'dim')).join(' ')}</td></tr>`;
  }).join('');
  return `<table class="waves"><tr class="muted"><td>#</td><td>Enemies</td><td>Weak to (×2)</td><td>Immune to</td></tr>${rows}</table>`;
}
function showWaves() {
  if (!game) return;
  const L = level();
  showModal(`<button class="x" data-act="close" title="Close (Esc)">✕</button><h1>Level ${game.level + 1}: ${esc(L.name)}</h1>
    <p class="muted">Wave ${Math.min(game.waveIdx, L.waves.length)}/${L.waves.length} done. ◀ marks the next wave. Leaks combo: in each wave the 1st–3rd leaks cost 1×, the 4th–6th 2×, the 7th–9th 3×…</p>
    ${wavesTable(L, game.phase === 'play' ? game.waveIdx : -1)}
    <p><button class="btn" data-act="close">Close</button></p>`, 'chart');
}
function rareLine(L) {
  const bits = [];
  for (const w of L.waves) for (const g of w) { const sp = D.BOSS_DROP[g.k]; if (sp && !game.rare.includes(sp)) bits.push(`Defeat <b>${esc(D.BOSSES[g.k].name)}</b> to unlock a rare ${chip(D.SPECIES[sp].type)}${chip(D.SPECIES[sp].type2)} creature.`); }
  if (game.level >= 2 && D.MYTHIC_ORDER.some(s => !game.rare.includes(s))) bits.push('Clear this level without losing a life to unlock a <b>mythic</b> creature.');
  return bits.length ? `<p class="rare-line">★ ${bits.join(' ')}</p>` : '';
}
let modalKey = '';
function showModal(html, key) { $('#modalbox').innerHTML = html; $('#modal').classList.remove('hidden'); modalKey = key || 'x'; }
function hideModal() { $('#modal').classList.add('hidden'); modalKey = ''; }
function syncModal() {
  if (!game) return;
  if (modalKey === 'chart' || modalKey === 'dc') return;
  const ph = game.phase;
  if (ph === 'play') { if (modalKey) hideModal(); lastPhase = ph; return; }
  const key = ph + game.level + JSON.stringify(Object.values(game.players).map(p => [p.name, p.ready, p.focus])) + Net.code;
  if (key === modalKey) return;
  if (ph !== lastPhase) { if (ph === 'won') sfx('win'); if (ph === 'lost') sfx('lose'); if (ph === 'victory') sfx('win'); }
  lastPhase = ph;
  const host = game.auth;
  const ps = Object.values(game.players);
  const plist = ps.map(p => `<div class="player"><span class="dot" style="background:${p.color}"></span><b>${esc(p.name)}</b>${p.id === me ? ' (you)' : ''}${ph === 'brief' ? (p.ready ? ' <span style="color:#5ad16a">ready ✔</span>' : ' <span class="muted">getting ready…</span>') : ''}<span class="m">${p.focus.map(t => chip(t)).join('')}</span></div>`).join('');
  let h = '';
  if (ph === 'lobby') {
    const link = Net.code ? `${location.origin}${location.pathname}?join=${Net.code}` : '';
    h = `<h1>CRITTERFORT</h1>${Net.code ? `<h2>Game code: <span style="letter-spacing:4px">${Net.code}</span></h2><div class="row"><input type="text" readonly value="${link}" style="width:360px" onclick="this.select()"><button class="btn small" onclick="navigator.clipboard.writeText('${link}')">Copy invite link</button></div>` : '<h2>Solo run</h2>'}
      <h3>Trainers (${ps.length}/4)</h3>${plist}
      <p class="muted">Enemy HP grows with the number of trainers. Everyone earns the same coins from every KO and wave, so plan purchases together.</p>
      ${host ? `<button class="btn go" data-act="ctl" data-v="start">Start the run ▶</button>` : '<p>Waiting for the host to start…</p>'}`;
  } else if (ph === 'brief') {
    const L = level();
    const newSp = L.unlocks.map(sp => `<div class="card" style="width:96px" data-tip="${esc(D.SPECIES[sp].blurb)}"><img src="${img(towerSprite(sp, 1))}"><div>${D.SPECIES[sp].names[0]}</div>${chip(D.SPECIES[sp].type)}</div>`).join('');
    const p = P();
    h = `<h1>Level ${game.level + 1}: ${esc(L.name)}</h1>
      ${L.unlocks.length ? `<h3>New creatures</h3><div class="row">${newSp}</div>` : ''}
      ${rareLine(L)}
      <h3>Waves: clear all ${L.waves.length} to move on</h3>
      ${wavesTable(L, -1)}
      <h3>Claim your focus types</h3><div class="row focus">${D.TYPES.map(t => chip(t, '', p.focus.includes(t) ? '' : 'dim').replace('<span', `<span data-act="focus" data-type="${t}"`)).join(' ')}</div>
      <p class="muted">Split the elements between you so every wave has a counter. Starting coins: ${L.start} each.${ps.some(x => x.box.length) ? ' Creatures from earlier levels wait in your boxes.' : ''}</p>
      <h3>Trainers</h3>${plist}
      <div class="row"><button class="btn ${p.ready ? '' : 'go'}" data-act="ready">${p.ready ? 'Not ready' : "I'm ready"}</button>
      ${host ? `<button class="btn gold" data-act="ctl" data-v="begin">Start level (${ps.filter(x => x.ready).length}/${ps.length} ready) ▶</button>` : '<span class="muted">The host starts the level.</span>'}
      <button class="btn small" id="bChart2">Type chart</button></div>`;
  } else if (ph === 'won') {
    const got = game.rare.filter(s => !game.rareStart.includes(s));
    h = `<h1>Level clear!</h1>${got.map(s => `<div class="row"><img src="${img(towerSprite(s, 1), 3)}"><b>${D.SPECIES[s].rare === 'flawless' ? 'Flawless! Mythic' : 'Rare'} creature unlocked: ${esc(D.SPECIES[s].names[0])}</b></div>`).join('')}<p>${esc(level().name)} is safe. Your creatures go back to your box and keep their levels and XP. Learned moves are reset.</p>${plist}
      ${host ? '<button class="btn go" data-act="ctl" data-v="next">Next level ▶</button>' : '<p>Waiting for the host…</p>'}`;
  } else if (ph === 'lost') {
    h = `<h1>The fort fell…</h1><p>${game.lives <= 0 ? 'Too many critters got through.' : ''} Retry the level with the creatures you started it with.</p>
      ${host ? '<button class="btn gold" data-act="ctl" data-v="retry">Retry level ↻</button>' : '<p>Waiting for the host…</p>'}`;
  } else if (ph === 'victory') {
    h = `<h1>Critterfort stands!</h1><p>You cleared all ${D.LEVELS.length} levels. Legendary trainers!</p>${plist}
      ${host ? '<button class="btn go" data-act="ctl" data-v="newrun">New run ▶</button>' : ''}`;
  }
  showModal(h, key);
  const c2 = $('#bChart2'); if (c2) c2.onclick = () => { const back = modalKey; showModal(chartHTML() + '<p><button class="btn" id="bBack">Back</button></p>', 'chart'); $('#bBack').onclick = () => { modalKey = ''; syncModal(); }; };
}
function chartHTML() {
  let h = '<h2>Type chart</h2><p class="muted">Rows attack, columns defend. Green ×2, red ×½, black ×0.</p><table class="chart"><tr><th></th>' + D.TYPES.map(t => `<th style="background:${D.TYPE_INFO[t].color}">${D.TYPE_INFO[t].abbr}</th>`).join('') + '</tr>';
  for (const a of D.TYPES) {
    h += `<tr><th style="background:${D.TYPE_INFO[a].color}">${D.TYPE_INFO[a].abbr}</th>`;
    for (const d of D.TYPES) { const m = D.eff(a, [d]); h += `<td class="${m === 2 ? 'x2' : m === .5 ? 'x5' : m === 0 ? 'x0' : ''}">${m === 1 ? '' : m === .5 ? '½' : m}</td>`; }
    h += '</tr>';
  }
  return h + '</table>';
}

// ---------- title ----------
function title(err) {
  const art = ['wickit', 'tidepup', 'thornut', 'ampule', 'wyrmlet'].map(s => `<img src="${img(towerSprite(s, 1))}">`).join('');
  const code = params.get('join') || '';
  showModal(`<h1 style="text-align:center">CRITTERFORT</h1><div class="title-art">${art}</div>
    <p style="text-align:center" class="muted">Co-op creature tower defense for 1–4 trainers.</p>
    <div class="row"><b>Your name</b> <input type="text" id="inName" maxlength="14" value="${esc(myName)}" placeholder="Trainer"></div>
    <div class="row"><button class="btn go" id="bHost">Host a game</button><button class="btn" id="bSolo">Play solo</button></div>
    <div class="row"><input type="text" id="inCode" maxlength="5" placeholder="CODE" value="${esc(code)}" style="width:90px;text-transform:uppercase;letter-spacing:3px"><button class="btn blue" id="bJoin">Join game</button></div>
    <p id="err" style="color:#ff7a7a">${err ? esc(err) : ''}</p>
    <h3>How to play</h3><ul class="muted" style="margin:0;padding-left:18px">
      <li>Place creatures beside the path. Each one has an element type.</li>
      <li>Types use the classic matchups: ×2 super effective, ×½ resisted, ×0 immune. Neutral damage alone won't hold the later waves.</li>
      <li>Creatures earn XP from damage. Level them up, and they evolve at Lv 6 and Lv 12.</li>
      <li>Buy moves on two paths. Ghosts are invisible unless a creature has Ghost-sight.</li>
      <li>Clear every wave to reach the next level. Your creatures come with you for the rest of the run.</li></ul>`, 'title');
  const nm = () => { myName = ($('#inName').value || 'Trainer').trim().slice(0, 14); localStorage.setItem('cf_name', myName); };
  $('#bSolo').onclick = () => { nm(); Net.offline(); setupHost(); };
  $('#bHost').onclick = async () => { nm(); $('#err').textContent = 'Opening a room…'; try { await Net.host(); setupHost(); } catch (e) { $('#err').textContent = 'Could not host: ' + (e.message || e.type || e); } };
  $('#bJoin').onclick = async () => {
    nm(); const c = $('#inCode').value.trim().toUpperCase(); if (c.length < 4) { $('#err').textContent = 'Enter the 5-letter code.'; return; }
    $('#err').textContent = 'Connecting…';
    try { setupClient(); await Net.join(c, { t: 'hello', name: myName }); me = Net.myId; } catch (e) { game = null; $('#err').textContent = e.message || String(e); }
  };
}

fitCanvas();
// dev shortcut: ?solo=3 jumps into level 3 solo, ?rich gives coins
if (params.get('solo')) {
  myName = myName || 'Dev'; Net.offline(); setupHost();
  game.brief(Math.max(0, Math.min(D.LEVELS.length - 1, +params.get('solo') - 1))); game.begin();
  if (params.has('rich')) game.players.h.money = 99999;
  dirty = true; window.__G = game;
} else title();
window.__G = () => game;
