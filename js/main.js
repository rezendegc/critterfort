// Critterfort: co-op creature tower defense. UI, rendering, and host/client glue.
import * as D from './data.js?v=202612151713';
import { Game, mulberry32, atkType } from './sim.js?v=202612151713';
import { Net, workerTimer } from './net.js?v=202612151713';
import { towerSprite, enemySprite, spriteURL, shade, PX } from './sprites.js?v=202612151713';
import { sfx, setMute, isMuted } from './sound.js?v=202612151713';
import { loadSkin, SKIN } from './skin.js?v=202612151713';
await loadSkin();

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
function ctl(a, v) { Net.send({ t: 'ctl', a, v }); }

// ---------- saves (kept on the host, one profile per trainer name) ----------
const SAVE_KEY = 'cf_saves_v2';
const readSaves = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } };
const saveKey = n => String(n).trim().toLowerCase();
const loadProfile = name => readSaves()[saveKey(name)] || null;
function saveAll() {
  if (!game || !game.auth || params.has('all')) return;
  const s = readSaves();
  for (const p of Object.values(game.players)) s[saveKey(p.name)] = Object.assign(game.profileOf(p.id), { at: Date.now() });
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { console.warn('save failed', e); }
}
// the host's room code never changes, so the same invite link works every session
function roomCode() {
  let c = localStorage.getItem('cf_room');
  if (!c || !/^[A-Z0-9]{5}$/.test(c)) { c = Net.randomCode(); localStorage.setItem('cf_room', c); }
  return c;
}
function uniqueName(name) {
  const taken = new Set(Object.values(game.players).map(p => saveKey(p.name)));
  let n = (name || 'Trainer').trim().slice(0, 14) || 'Trainer', k = 2;
  while (taken.has(saveKey(n))) n = `${(name || 'Trainer').slice(0, 11)} ${k++}`;
  return n;
}

function setupHost() {
  game = new Game({ auth: true });
  me = 'h'; game.addPlayer('h', myName, loadProfile(myName));
  Net.onJoin = (id, hello) => { const nm = uniqueName(hello.name); game.addPlayer(id, nm, loadProfile(nm)); dirty = true; toast(`${nm} joined${loadProfile(nm) ? ' (save loaded)' : ''}`); sfx('place'); saveAll(); };
  Net.onLeave = id => {
    const p = game.players[id]; if (!p) return;
    for (const t of game.towers) if (t.owner === id) game.keep(t);
    saveAll(); toast(`${p.name} left (progress saved)`); game.removePlayer(id); dirty = true;
  };
  Net.onMessage = (from, m) => {
    if (m.t === 'act') { if (game.act(from, m)) dirty = true; }
    else if (m.t === 'ctl' && from === 'h') hostCtl(m.a, m.v);
  };
  dirty = true;
}
const hostBest = () => Math.min(D.LEVELS.length - 1, game.players.h ? game.players.h.best : 0);
function hostCtl(a, v) {
  if (a === 'start' && game.phase === 'lobby') game.brief(hostBest());
  else if (a === 'begin' && game.phase === 'brief') game.begin();
  else if (a === 'stage' && game.phase === 'brief') game.brief(Math.max(0, Math.min(hostBest(), +v || 0)));
  else if (a === 'camp' && (game.phase === 'won' || game.phase === 'lost')) game.brief(game.phase === 'won' ? Math.min(hostBest(), game.level + 1) : game.level);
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
  if (ev.length) { handleEvents(ev); pendingEv.push(...ev); if (ev.some(e => e === 'wave' || /^(lvl|evolve|bought)/.test(e))) dirty = true; }
  if (game.phase !== lastPhase) dirty = true;
  if (dirty) { Net.broadcast({ t: 'st', d: game.discrete() }); dirty = false; saveAll(); refreshAll(); }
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
    else if (k === 'bought') sfx('evolve');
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
  const edge = (v, n) => v < 0 ? v + .5 : v > n ? v - .5 : v, clampI = (v, n) => Math.max(0, Math.min(n - 1, v));
  for (const R of map.routes) { const s = R.pts[0]; x.fillStyle = '#1a1420'; x.beginPath(); x.arc(edge(s.x, map.cols) * TS, edge(s.y, map.rows) * TS, 18, 0, 7); x.fill(); }
  const fx = clampI(Math.floor(e.x - .5), map.cols) * TS, fy = clampI(Math.floor(e.y), map.rows) * TS - 8;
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
    { const z = PX * (sp.k || 1); ctx.drawImage(sp, -sp.width * z / 2, -sp.height * z + sq + 6, sp.width * z, sp.height * z - sq); }
    ctx.restore();
    if (t.frozen > 0) { ctx.fillStyle = '#a8e8ff88'; ctx.fillRect(X - 18, Y - 22, 36, 38); }
    if (t.owner === me && t.lvl < D.maxLvl(t.sp) && t.xp >= D.xpNeed(t.lvl)) {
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
    const sp = ui.sel.sp, o = P() && P().own[sp];
    if (sp && o) {
      const { c, r } = ui.hover, ok = game.tileFree(c, r, sp), X = (c + .5) * TS, Y = (r + .5) * TS, st = D.stageOf(o.lvl);
      ring(X / TS, Y / TS, D.SPECIES[sp].range + .3 * (st - 1), ok ? '#ffffffaa' : '#ff5a5aaa', ok ? '#ffffff14' : '#ff5a5a22');
      ctx.globalAlpha = .7; const s = towerSprite(sp, st);
      { const z = PX * (s.k || 1); ctx.drawImage(s, X - s.width * z / 2, Y + 22 - s.height * z, s.width * z, s.height * z); } ctx.globalAlpha = 1;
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
    const p = P(); const sp = ui.sel.sp;
    if (!sp || !p.own[sp] || game.onField(me, sp)) { ui.sel = null; return; }
    if (!game.tileFree(c, r, sp)) { if (t) { ui.sel = null; ui.tower = t.id; renderPanel(true); } else toast("Can't place there"); return; }
    if (p.money < D.SPECIES[sp].cost) { toast('Not enough coins'); return; }
    send({ a: 'place', sp, c, r });
    ui.sel = null;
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
  if (/^[1-9]$/.test(ev.key)) { const sp = P().load[+ev.key - 1]; if (sp && !game.onField(me, sp)) { ui.sel = { sp }; ui.tower = null; renderPanel(true); } }
});
document.addEventListener('pointerdown', ev => {
  if (ev.button !== 0) return;
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, id = el.dataset.id != null ? +el.dataset.id : null;
  sfx('click');
  if (a === 'buy') { ui.sel = { sp: el.dataset.sp }; ui.tower = null; }
  else if (a === 'buysp') { if (ui.buyArm === el.dataset.sp) { send({ a: 'buysp', sp: el.dataset.sp }); ui.buyArm = null; } else ui.buyArm = el.dataset.sp; setTimeout(syncModal, 0); }
  else if (a === 'load') send({ a: 'load', sp: el.dataset.sp });
  else if (a === 'stage') ctl('stage', +el.dataset.v);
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
  if (ev.target.id === 'selStage') ctl('stage', +ev.target.value);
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
  $('#lvlname').textContent = `S${game.level + 1} · ${L.name}`;
  $('#wavebox').textContent = `Wave ${Math.min(game.waveIdx, L.waves.length)}/${L.waves.length}`;
  $('#lives').textContent = '♥ ' + game.lives;
  $('#coins').textContent = '● ' + (P() ? Math.floor(P().money) : 0);
  $('#diamonds').textContent = '♦ ' + (P() ? P().d : 0);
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
  if (game.phase !== 'play') return `<h3>Creatures</h3><p class="muted">Pick your loadout in camp.</p>`;
  const card = (sp, i) => {
    const S = D.SPECIES[sp], o = p.own[sp], on = game.onField(me, sp), hint = on ? '' : effHint(S.type);
    return `<div class="card ${on ? 'locked' : ''} ${D.isSpecial(sp) ? 'rare' : ''} ${!on && p.money < S.cost ? 'poor' : ''} ${ui.sel && ui.sel.sp === sp ? 'sel' : ''}" ${on ? '' : `data-act="buy" data-sp="${sp}"`} data-tip="${esc(spTip(sp))}">${hint ? `<span class="star">${hint}</span>` : ''}<span class="lv">${o.lvl}</span><span class="role">${i + 1} · ${esc(S.role || '')}</span><img src="${img(towerSprite(sp, D.stageOf(o.lvl)))}"><div>${esc(spName(sp, o.lvl))}</div>${chip(S.type)}${S.type2 ? chip(S.type2) : ''} <span class="cost">${on ? 'placed' : S.cost}</span></div>`;
  };
  return `<h3>Your loadout</h3><div class="grid">${p.load.map(card).join('')}</div>
    <p class="muted">You own one of each creature: place it once (coins), level it with XP. Every creature on the field gets an equal share of the team's XP. ★ = super effective vs the next wave. Keys <span class="kbd">1</span>–<span class="kbd">8</span> pick, <span class="kbd">Space</span> starts a wave.</p>`;
}
const RANGE_NAME = { short: 'Short', medium: 'Medium', long: 'Long', 'very long': 'Very long' };
const ATK_NAME = { proj: 'shots', snipe: 'instant snipe', melee: 'melee', chain: 'chain lightning', pulse: 'area pulse', beam: 'piercing beam' };
function spTip(sp, extra) {
  const S = D.SPECIES[sp], p = P(), o = p && p.own[sp];
  const strong = [...new Set([S.type, S.type2].filter(Boolean).flatMap(a => D.TYPES.filter(d => D.eff(a, [d]) > 1)))];
  const lim = [D.isSpecial(sp) && 'Max 1 rare or mythic per loadout.', D.isSniper(sp) && 'Max 1 sniper per loadout.', D.isSupport(sp) && 'Max 1 support per loadout.'].filter(Boolean);
  return `<b>${S.names[0]}</b> ${chip(S.type)}${S.type2 ? chip(S.type2) : ''} <i>${esc(S.role || '')}</i><br><b>${D.TIER[S.tier].name}</b> · level cap ${S.cap}${o ? ` · yours: <b>Lv ${o.lvl}</b>` : ` · ♦${S.price}`}<br>${esc(S.blurb)}<br>Range: ${RANGE_NAME[D.rangeClass(S.range)]} (${S.range}) · ${ATK_NAME[S.atk] || S.atk} · ${S.cost} coins to place<br>Evolves: ${S.names.join(' → ')} (Lv ${D.EVO[0]}, Lv ${D.EVO[1]})<br>Strong vs: ${strong.map(d => chip(d)).join(' ') || 'nothing (Normal hits everything for ${Math.round(D.NEUTRAL_NORMAL * 100)}%)'}${S.type2 ? '<br>Dual type: uses whichever type hits harder.' : ''}${S.type === 'water' || S.type === 'ice' ? '<br>Can stand on water.' : ''}${lim.length ? '<br><i>' + lim.join(' ') + '</i>' : ''}${extra ? '<br><b style="color:#ff9a7a">' + esc(extra) + '</b>' : ''}`;
}
function towerPanel(t) {
  const S = t.S, sp = D.SPECIES[t.sp], owner = game.players[t.owner], mine = t.owner === me, p = P();
  const cap = D.maxLvl(t.sp), need = D.xpNeed(t.lvl), can = t.lvl < cap && t.xp >= need;
  let h = `<div class="tw-head"><img src="${img(towerSprite(t.sp, D.stageOf(t.lvl)), 3)}"><div><div class="tw-name">${esc(spName(t.sp, t.lvl))}</div>${chip(sp.type)}${sp.type2 ? chip(sp.type2) : ''} <span class="muted">${esc(sp.role || '')}</span> <b>Lv ${t.lvl}</b>${S.detect ? ' <span class="chip" style="background:#2a8aa0">GHOST-SIGHT</span>' : ''}<div class="muted">Trainer: <span style="color:${owner ? owner.color : '#aaa'}">${esc(owner ? owner.name : '?')}</span> · ${t.kills} KOs</div></div></div>`;
  h += `<div class="xpbar"><div style="width:${t.lvl >= cap ? 100 : Math.min(100, t.xp / need * 100)}%"></div></div><div class="row muted">XP ${Math.floor(t.xp)}/${t.lvl >= cap ? 'MAX' : need} · cap Lv ${cap}${t.lvl < D.EVO[0] ? ` · evolves at Lv ${D.EVO[0]}` : t.lvl < D.EVO[1] ? ` · evolves at Lv ${D.EVO[1]}` : ''}`;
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
        if (next) { if (i >= 2 && t[other] >= 3) why = 'Other path is maxed'; else if (i === 2 && D.stageOf(t.lvl) < 2) why = `Needs evolution (Lv ${D.EVO[0]})`; else if (p.money < cost) why = 'Not enough coins'; }
        else if (i === 2 && t[other] >= 3) why = 'Other path is maxed';
        const cls = owned ? 'own' : next && !why ? 'can' : 'no';
        h += `<div class="up ${cls}" ${cls === 'can' ? `data-act="up" data-id="${t.id}" data-path="${path}"` : ''}><b>${esc(u.n)}</b>${esc(u.d)}<br>${owned ? '✔ learned' : `<span class="c">● ${cost}</span>${why ? ' · ' + why : ''}`}</div>`;
      });
      h += '</div>';
    }
    h += '</div><div class="muted">Only one path can reach tier 3.</div><div class="row">';
    if (!S.detect) h += `<button class="btn blue small" data-act="lens" data-id="${t.id}" ${p.money >= D.LENS_COST ? '' : 'disabled'} data-tip="Lets this creature see and hit hidden Ghosts. Its hits also reveal them to everyone for 2s.">Spirit Lens ● ${D.LENS_COST}</button>`;
    h += `<button class="btn warn small" data-act="sell" data-id="${t.id}" data-tip="Back to your loadout with its level and XP. Refunds 70% of the coins spent.">${ui.sellArm === t.id ? 'Confirm recall' : 'Recall'} +● ${Math.floor(t.spent * .7)}</button></div>`;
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
  showModal(`<button class="x" data-act="close" title="Close (Esc)">✕</button><h1>Stage ${game.level + 1}: ${esc(L.name)}</h1>
    <p class="muted">Wave ${Math.min(game.waveIdx, L.waves.length)}/${L.waves.length} done. ◀ marks the next wave. Only ×2 hits do full damage (neutral ${Math.round(D.NEUTRAL * 100)}%, plain Normal enemies take full neutral damage). Leaks combo: in each wave the 1st–3rd leaks cost 1×, the 4th–6th 2×, the 7th–9th 3×…</p>
    ${wavesTable(L, game.phase === 'play' ? game.waveIdx : -1)}
    <p><button class="btn" data-act="close">Close</button></p>`, 'chart');
}
let modalKey = '';
// keep: re-render without losing the scroll position (camp screen updates while you browse it)
function showModal(html, key, keep) {
  const box = $('#modalbox'), top = box.scrollTop;
  box.innerHTML = html; box.classList.toggle('wide', key && key.startsWith('brief'));
  $('#modal').classList.remove('hidden'); modalKey = key || 'x';
  if (keep) box.scrollTop = top;
}
function hideModal() { $('#modal').classList.add('hidden'); modalKey = ''; }
const counters = (sp, L) => { const S = D.SPECIES[sp]; const ts = new Set(L.waves.flat().flatMap(g => { const B = D.BOSSES[g.k]; return B ? (B.shift || [B.types.join('/')]) : [g.k]; })); let n = 0; for (const t of ts) { const d = t.split('/'); if (Math.max(D.eff(S.type, d), S.type2 ? D.eff(S.type2, d) : 0) >= 2) n++; } return n; };
function campHTML() {
  const L = level(), p = P(), host = game.auth, li = game.level, slots = D.slotsFor(li), ps = Object.values(game.players);
  const hb = Math.min(D.LEVELS.length - 1, game.players.h ? game.players.h.best : 0);
  const card = (sp, kind) => {
    const S = D.SPECIES[sp], o = p.own[sp], k = counters(sp, L);
    let act = '', cls = '', foot = '', why = '';
    if (kind === 'in') { act = `data-act="load" data-sp="${sp}"`; foot = `Lv ${o.lvl}<small>/${S.cap}</small>`; }
    else if (kind === 'own') { why = D.loadoutProblem(p.load, sp, li); act = why ? '' : `data-act="load" data-sp="${sp}"`; cls = why ? 'poor' : ''; foot = `Lv ${o.lvl}<small>/${S.cap}</small>`; }
    else {
      const lock = p.best < S.req, poor = p.d < S.price;
      why = lock ? `Clear stage ${S.req} to buy` : poor ? 'Not enough diamonds' : ui.buyArm === sp ? 'Click again to buy' : '';
      act = lock || poor ? '' : `data-act="buysp" data-sp="${sp}"`; cls = lock ? 'locked' : poor ? 'poor' : ui.buyArm === sp ? 'sel' : '';
      foot = lock ? `🔒 ${S.req}` : `♦${S.price}`;
    }
    const stg = o ? D.stageOf(o.lvl) : 1;
    return `<div class="card ${cls} ${D.isSpecial(sp) ? 'rare' : ''}" ${act} data-tip="${esc(spTip(sp, why))}">${k ? `<span class="star" title="counters ${k} enemy types here">★${k > 1 ? k : ''}</span>` : ''}<span class="role">${D.TIER[S.tier].name}</span><img src="${img(towerSprite(sp, stg))}"><div>${esc(o ? spName(sp, o.lvl) : S.names[0])}</div>${chip(S.type)}${S.type2 ? chip(S.type2) : ''} <span class="cost">${foot}</span></div>`;
  };
  const owned = D.SPECIES_ORDER.filter(s => p.own[s] && !p.load.includes(s));
  const shop = D.SPECIES_ORDER.filter(s => !p.own[s]).sort((a, b) => D.SPECIES[a].req - D.SPECIES[b].req || D.SPECIES[a].price - D.SPECIES[b].price);
  const picker = host ? `<div class="row"><button class="btn small" data-act="stage" data-v="${li - 1}" ${li <= 0 ? 'disabled' : ''}>◀</button>
    <select id="selStage">${D.LEVELS.slice(0, hb + 1).map((S, i) => `<option value="${i}" ${i === li ? 'selected' : ''}>Stage ${i + 1}: ${esc(S.name)}${i === hb && hb === (game.players.h.best) ? ' (new)' : ''}</option>`).join('')}</select>
    <button class="btn small" data-act="stage" data-v="${li + 1}" ${li >= hb ? 'disabled' : ''}>▶</button><span class="muted">You can replay any cleared stage to train creatures.</span></div>` : '';
  const plist = ps.map(q => `<div class="player"><span class="dot" style="background:${q.color}"></span><b>${esc(q.name)}</b>${q.id === me ? ' (you)' : ''} <span class="muted">♦${q.d} · ${q.best} cleared</span> ${q.ready ? '<span style="color:#5ad16a">ready ✔</span>' : '<span class="muted">choosing…</span>'}<span class="m">${q.load.map(s => `<img class="mini" src="${img(towerSprite(s, D.stageOf(q.own[s].lvl)))}" data-tip="${esc(spName(s, q.own[s].lvl))} Lv ${q.own[s].lvl}">`).join('')}</span></div>`).join('');
  return `<h1>Stage ${li + 1}/${D.LEVELS.length}: ${esc(L.name)}</h1><div class="wallet">Your diamonds: <b class="dia">♦ ${p.d}</b> <span class="muted">· spend them in the Shop below</span></div>${picker}
    <p class="muted">Bring up to <b>${slots}</b> creatures (more slots on later stages). Max 1 rare or mythic, 1 sniper and 1 support each. Only <b>super effective (×2)</b> hits do full damage; neutral hits do ${Math.round(D.NEUTRAL * 100)}%. Starting coins: ${L.start}. Clear it for ♦${D.diamondsFor(li, li >= p.best)} each${li >= p.best ? ' (first clear)' : ' (replay)'}.</p>
    <div class="campcols"><div><h3>Waves</h3>${wavesTable(L, -1)}</div><div>
      <h3>Your loadout (${p.load.length}/${slots})</h3><div class="grid">${p.load.map(s => card(s, 'in')).join('') || '<span class="muted">Click your creatures below to bring them.</span>'}</div>
      <h3>Your creatures</h3><div class="grid">${owned.map(s => card(s, 'own')).join('') || '<span class="muted">All of them are in your loadout.</span>'}</div>
      <h3>Shop <span class="dia">♦ ${p.d}</span></h3><div class="grid">${shop.map(s => card(s, 'shop')).join('') || '<span class="muted">You own every creature!</span>'}</div>
      <p class="muted">★ = hits enemy types in this stage ×2. Diamonds come from clearing stages; creatures are yours for good.</p></div></div>
    <h3>Trainers</h3>${plist}
    <div class="row"><button class="btn ${p.ready ? '' : 'go'}" data-act="ready">${p.ready ? 'Not ready' : "I'm ready"}</button>
    ${host ? `<button class="btn gold" data-act="ctl" data-v="begin" ${p.load.length ? '' : 'disabled'}>Start stage (${ps.filter(x => x.ready).length}/${ps.length} ready) ▶</button>` : '<span class="muted">The host starts the stage.</span>'}
    <button class="btn small" id="bChart2">Type chart</button></div>`;
}
function syncModal() {
  if (!game) return;
  if (modalKey === 'chart' || modalKey === 'dc') return;
  const ph = game.phase;
  if (ph === 'play') { if (modalKey) hideModal(); lastPhase = ph; return; }
  const key = ph + game.level + JSON.stringify(Object.values(game.players).map(p => [p.name, p.ready, p.d, p.load, p.best, Object.entries(p.own).map(([k, o]) => k + o.lvl)])) + Net.code + (ui.buyArm || '');
  if (key === modalKey) return;
  const same = modalKey.slice(0, 5) === key.slice(0, 5);
  if (ph !== lastPhase) { if (ph === 'won') sfx('win'); if (ph === 'lost') sfx('lose'); }
  lastPhase = ph;
  const host = game.auth, ps = Object.values(game.players), p = P();
  const plist = ps.map(q => `<div class="player"><span class="dot" style="background:${q.color}"></span><b>${esc(q.name)}</b>${q.id === me ? ' (you)' : ''}<span class="m muted">♦${q.d} · ${Object.keys(q.own).length} creatures · ${q.best} stages cleared</span></div>`).join('');
  let h = '';
  if (ph === 'lobby') {
    const link = Net.code ? `${location.origin}${location.pathname}?join=${Net.code}${SKIN.name ? "&skin=" + SKIN.name : ""}` : '';
    h = `<h1>CRITTERFORT</h1>${Net.code ? `<h2>Game code: <span style="letter-spacing:4px">${Net.code}</span></h2><div class="row"><input type="text" readonly value="${link}" style="width:360px" onclick="this.select()"><button class="btn small" onclick="navigator.clipboard.writeText('${link}')">Copy invite link</button></div><p class="muted">This code stays the same every time you host, so friends can reuse the link.</p>` : '<h2>Solo</h2>'}
      <h3>Trainers (${ps.length}/4)</h3>${plist}
      <p class="muted">Progress is saved on the host's computer under each trainer's name: join with the same name to pick up where you left off. Enemy HP grows with the number of trainers; everyone earns the same coins.</p>
      ${host ? `<button class="btn go" data-act="ctl" data-v="start">To camp ▶</button>` : '<p>Waiting for the host…</p>'}`;
  } else if (ph === 'brief') {
    h = campHTML();
  } else if (ph === 'won' || ph === 'lost') {
    const r = game.result || {}, g = r.gain && r.gain[me];
    const mine = p ? p.load.map(s => `<div class="card" style="width:92px"><span class="lv">${p.own[s].lvl}</span><img src="${img(towerSprite(s, D.stageOf(p.own[s].lvl)))}"><div>${esc(spName(s, p.own[s].lvl))}</div><small class="muted">${Math.floor(p.own[s].xp)}/${D.xpNeed(p.own[s].lvl)} XP</small></div>`).join('') : '';
    h = ph === 'won'
      ? `<h1>Stage ${game.level + 1} clear!</h1><p>${g ? `<b class="dia">+♦${g.d}</b> diamonds${g.first ? ' (first clear)' : ' (replay)'}. ` : ''}${esc(level().name)} is safe.${game.level + 1 >= D.LEVELS.length ? ' That was the final stage. Legendary trainers!' : ''}</p>`
      : `<h1>${r.boss ? esc(r.boss) + ' escaped!' : 'The fort fell…'}</h1><p>${r.boss ? 'A boss that reaches the fort ends the stage, however many lives you have left. ' : ''}Your creatures keep the XP they earned. Level them up, change your loadout or buy counters, or replay an easier stage to train.</p>`;
    h += `<h3>Your creatures</h3><div class="row">${mine}</div>${plist}${host ? `<button class="btn go" data-act="ctl" data-v="camp">Back to camp ▶</button>` : '<p>Waiting for the host…</p>'}`;
  }
  showModal(h, key, same);
  const c2 = $('#bChart2'); if (c2) c2.onclick = () => { showModal(chartHTML() + '<p><button class="btn" id="bBack">Back</button></p>', 'chart'); $('#bBack').onclick = () => { modalKey = ''; syncModal(); }; };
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
    <p style="text-align:center" class="muted">Co-op creature tower defense for 1–4 trainers.</p>${SKIN.name ? `<p style="text-align:center" class="muted">Visual pack: <b>${esc(SKIN.name)}</b> · <a href="?skin=">use built-in look</a></p>` : ''}${SKIN.error ? `<p style="text-align:center;color:#ff8a8a">Visual pack not loaded: ${esc(SKIN.error)}</p>` : ''}
    <div class="row"><b>Your name</b> <input type="text" id="inName" maxlength="14" value="${esc(myName)}" placeholder="Trainer"></div>
    <div class="row"><button class="btn go" id="bHost">Host a game</button><button class="btn" id="bSolo">Play solo</button></div>
    <div class="row"><input type="text" id="inCode" maxlength="5" placeholder="CODE" value="${esc(code)}" style="width:90px;text-transform:uppercase;letter-spacing:3px"><button class="btn blue" id="bJoin">Join game</button></div>
    <p id="err" style="color:#ff7a7a">${err ? esc(err) : ''}</p>
    <h3>How to play</h3><ul class="muted" style="margin:0;padding-left:18px">
      <li>Buy creatures with diamonds in camp. They are yours for good, one of each, and keep their levels.</li>
      <li>Pick a loadout for each stage, then place your creatures with coins. Only super effective (×2) hits do full damage.</li>
      <li>All creatures on the field share XP equally. Creatures come in four bands, each with a counter for every type and a higher level cap. About every 15 stages the next band opens in the shop, and your old team hits its cap, so buy and train the new band.</li>
      <li>60 stages. Progress is saved on the host under your name, and the host keeps the same room code.</li></ul>`, 'title');
  const nm = () => { myName = ($('#inName').value || 'Trainer').trim().slice(0, 14); localStorage.setItem('cf_name', myName); };
  $('#bSolo').onclick = () => { nm(); Net.offline(); setupHost(); };
  $('#bHost').onclick = async () => { nm(); $('#err').textContent = 'Opening a room…'; try { await Net.host(roomCode()); setupHost(); } catch (e) { $('#err').textContent = 'Could not host: ' + (e.message || e.type || e); } };
  $('#bJoin').onclick = async () => {
    nm(); const c = $('#inCode').value.trim().toUpperCase(); if (c.length < 4) { $('#err').textContent = 'Enter the 5-letter code.'; return; }
    $('#err').textContent = 'Connecting…';
    try { setupClient(); await Net.join(c, { t: 'hello', name: myName }); me = Net.myId; } catch (e) { game = null; $('#err').textContent = e.message || String(e); }
  };
}

fitCanvas();
// dev shortcuts: ?solo=3 opens camp on stage 3; &all owns every creature at Lv 10 (not saved); &play starts it; &rich gives coins
if (params.get('solo')) {
  myName = myName || 'Dev'; Net.offline(); setupHost();
  const li = Math.max(0, Math.min(D.LEVELS.length - 1, +params.get('solo') - 1)), p = game.players.h;
  if (params.has('all')) { for (const s of D.SPECIES_ORDER) p.own[s] = { lvl: 10, xp: 0 }; p.best = Math.max(p.best, li); p.d = 9999; }
  game.brief(li); if (params.has('play')) game.begin();
  if (params.has('rich')) p.money = 99999;
  dirty = true; window.__G = game;
} else title();
window.__G = () => game;
