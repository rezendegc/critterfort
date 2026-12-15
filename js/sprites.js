// Procedural pixel-art sprites for the (original) creatures.
// Each creature is drawn with simple shapes on a tiny canvas, then snapped to hard pixels,
// given top light / bottom shade and a dark outline, so it reads as hand-made pixel art.
import { TYPE_INFO, ENEMY, BOSSES } from './data.js';

export const PX = 2; // screen pixels per art pixel

function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function shade(c, f) {
  const [r, g, b] = hex(c);
  const m = v => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
  return '#' + [m(r), m(g), m(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}

// Canvas of (W x W) art pixels; design coords are 0..20 with an offset so big stages fit.
function make(W, k, draw) {
  const c = document.createElement('canvas'); c.width = c.height = W;
  const x = c.getContext('2d');
  const off = (W - 20) / 2, ax = 10, ay = 18;
  const X = v => off + ax + (v - ax) * k, Y = v => off + (ay + (W > 24 ? -2 : 0)) + (v - ay) * k;
  const eyes = [];
  const g = {
    e(cx, cy, rx, ry, col, rot = 0) { x.fillStyle = col; x.beginPath(); x.ellipse(X(cx), Y(cy), Math.max(.5, rx * k), Math.max(.5, ry * k), rot, 0, Math.PI * 2); x.fill(); },
    p(pts, col) { x.fillStyle = col; x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(X(a), Y(b)) : x.moveTo(X(a), Y(b))); x.closePath(); x.fill(); },
    r(a, b, w, h, col) { x.fillStyle = col; x.fillRect(X(a), Y(b), w * k, h * k); },
    l(a, b, c2, d, col, w = 1) { x.strokeStyle = col; x.lineWidth = w * k; x.beginPath(); x.moveTo(X(a), Y(b)); x.lineTo(X(c2), Y(d)); x.stroke(); },
    eye(cx, cy, o = {}) { eyes.push({ x: X(cx), y: Y(cy), ...o }); },
  };
  draw(g);
  // snap alpha to hard pixels
  const im = x.getImageData(0, 0, W, W), d = im.data;
  for (let i = 0; i < d.length; i += 4) d[i + 3] = d[i + 3] >= 110 ? 255 : 0;
  // light & shade, then outline
  const op = (px, py) => px >= 0 && py >= 0 && px < W && py < W && d[(py * W + px) * 4 + 3] === 255;
  const out = new Uint8ClampedArray(d);
  for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
    const i = (py * W + px) * 4;
    if (op(px, py)) {
      let f = 1;
      if (!op(px, py - 1) || !op(px - 1, py - 1)) f = 1.18;
      else if (!op(px, py + 1) || !op(px + 1, py + 1)) f = .78;
      if (f !== 1) for (let j = 0; j < 3; j++) out[i + j] = f > 1 ? d[i + j] + (255 - d[i + j]) * (f - 1) : d[i + j] * f;
    } else {
      let n = -1;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) if (op(px + dx, py + dy)) { n = ((py + dy) * W + px + dx) * 4; break; }
      if (n >= 0) { out[i] = d[n] * .28; out[i + 1] = d[n + 1] * .25; out[i + 2] = d[n + 2] * .32 + 8; out[i + 3] = 255; }
    }
  }
  im.data.set(out); x.putImageData(im, 0, 0);
  // crisp eyes on top
  for (const e of eyes) {
    const ex = Math.round(e.x - .5), ey = Math.round(e.y - 1);
    const w = e.w || 1, h = e.h || 2;
    x.fillStyle = e.col || '#1a1020'; x.fillRect(ex, ey, w, h);
    if (e.white !== false && h >= 2) { x.fillStyle = '#ffffff'; x.fillRect(ex + (e.flip ? w - 1 : 0), ey, 1, 1); }
  }
  return c;
}

// ---------- creature designs (all original) ----------
const ART = {
  plumpkit(g, s) { // round loaf cat
    const B = '#e9d9b0', L = '#fff4d8', P = '#f4a0a8';
    if (s >= 3) { g.p([[8, 3], [10, .5], [12, 3]], '#ffd23a'); }
    g.e(16.5, 13.5, 1.3, 3, B, .4);
    g.p([[4, 10], [5, 4], [8.5, 7.5]], B); g.p([[16, 10], [15, 4], [11.5, 7.5]], B);
    g.p([[5, 8.5], [5.4, 5.6], [7.4, 7.6]], P); g.p([[15, 8.5], [14.6, 5.6], [12.6, 7.6]], P);
    g.e(10, 12, 7, 6, B); g.e(10, 14.3, 4.3, 3, L);
    if (s >= 2) { g.r(4, 13.2, 12, 1.4, '#d84a4a'); g.e(13, 15, 1.2, 1.2, '#ffd23a'); }
    g.e(10, 12, .7, .5, P);
    g.eye(7.6, 10.6); g.eye(12.4, 10.6, { flip: true });
  },
  wickit(g, s) { // living candle
    const W = '#f4ead0', O = '#f08030', Y = '#ffe070';
    const fh = s === 1 ? 0 : s === 2 ? 1 : 2.2;
    g.p([[10, 1 - fh], [14, 6.5], [13, 9.5], [7, 9.5], [6, 6.5]], O);
    g.p([[10, 3.5 - fh * .6], [12, 7.5], [8, 7.5]], Y);
    if (s >= 3) { g.p([[4, 9], [3, 5], [6, 8]], O); g.p([[16, 9], [17, 5], [14, 8]], O); }
    g.r(5.8, 8.5, 8.4, 9, W); g.e(10, 17.5, 4.6, 1.2, W);
    g.e(6.2, 11, .9, 1.8, W); g.e(13.6, 13, .9, 2.2, W);
    if (s >= 2) { g.r(5, 9, 10, 1, '#6a4a3a'); g.r(5, 15.5, 10, 1, '#6a4a3a'); }
    g.r(3.6, 12, 2.3, 1.3, W); g.r(14.1, 12, 2.3, 1.3, W);
    g.eye(8.3, 12.2); g.eye(11.7, 12.2, { flip: true });
    g.e(10, 14.3, .9, .5, '#e07060');
  },
  tidepup(g, s) { // seal pup
    const B = '#6890f0', L = '#c0d4fa', D = '#4a68c8';
    if (s >= 3) { g.p([[7, 7], [8, 1.5], [9.5, 6]], '#e8f4ff'); g.p([[10, 6], [11.5, .5], [13, 6.5]], '#e8f4ff'); }
    g.e(3.5, 16.5, 2.6, 1.2, D, .3); g.e(16.5, 16.5, 2.6, 1.2, D, -.3);
    g.e(10, 14, 6.6, 4.6, B); g.e(10, 15.4, 4.4, 3, L);
    g.e(10, 9, 5, 4.4, B);
    if (s >= 2) g.p([[5.5, 6.5], [9, 3.5], [12, 5.2], [9.5, 5.5]], '#e8f4ff');
    g.e(10, 10.6, 2.2, 1.4, L); g.e(10, 10, .8, .6, '#1a1a30');
    g.eye(7.8, 8.4, { h: 2 }); g.eye(12.2, 8.4, { flip: true });
  },
  thornut(g, s) { // acorn sprout
    const N = '#b07840', C = '#5c9a3a', L = '#9ad860';
    if (s >= 3) { g.e(10, 4, 8, 4, '#4f8a34'); g.e(6, 3, 3.5, 2.5, '#6cb848'); g.e(14, 3.5, 3.5, 2.5, '#6cb848'); }
    g.p([[10, 2.5], [12.5, .8], [11, 4]], L);
    g.l(10, 4.5, 10, 2.5, '#6a4a2a', 1);
    g.e(10, 13, 5.6, 5.2, N); g.e(7, 18, 1.4, .8, N); g.e(13, 18, 1.4, .8, N);
    g.e(10, 8.3, 6.6, 3.4, C);
    for (let i = 0; i < 4; i++) g.r(5.2 + i * 2.6, 7.4, 1, 1, '#3f6e28');
    if (s >= 2) { g.p([[3, 12], [1.2, 11], [3.6, 10.4]], C); g.p([[17, 12], [18.8, 11], [16.4, 10.4]], C); g.p([[4.6, 16], [3, 17.4], [5.6, 17]], C); g.p([[15.4, 16], [17, 17.4], [14.4, 17]], C); }
    g.eye(8, 12.5); g.eye(12, 12.5, { flip: true });
    g.e(10, 15, 1, .4, '#6a3a1a');
  },
  ampule(g, s) { // living light bulb with moth wings later
    const G = '#fff6a8', Y = '#f8d030', M = '#9a9aa8';
    if (s >= 2) { g.e(4, 9, 4, 3.4, Y, -.5); g.e(16, 9, 4, 3.4, Y, .5); g.e(4.6, 14, 2.6, 2, '#e8b820', .4); g.e(15.4, 14, 2.6, 2, '#e8b820', -.4); }
    if (s >= 3) { g.p([[3, 6], [5, 8], [3.5, 9], [6, 12]], '#ffffff'); g.p([[17, 6], [15, 8], [16.5, 9], [14, 12]], '#ffffff'); }
    g.l(8, 4, 6.2, .8, '#5a5a68', 1); g.l(12, 4, 13.8, .8, '#5a5a68', 1);
    g.e(6, 1, .9, .9, Y); g.e(14, 1, .9, .9, Y);
    g.e(10, 8.5, 5, 5, G);
    g.l(8, 9, 9, 7, '#f08030', .7); g.l(9, 7, 10, 9, '#f08030', .7); g.l(10, 9, 11, 7, '#f08030', .7); g.l(11, 7, 12, 9, '#f08030', .7);
    g.r(7, 12.5, 6, 4, M); g.r(7, 13.6, 6, .8, '#6a6a78'); g.r(7, 15.2, 6, .8, '#6a6a78');
    g.r(7.5, 16.5, 1.2, 2, '#5a5a68'); g.r(11.3, 16.5, 1.2, 2, '#5a5a68');
    g.eye(8.2, 10.2); g.eye(11.8, 10.2, { flip: true });
  },
  pebblin(g, s) { // little stone imp with a crystal
    const R = '#a89a70', D = '#857652', X = '#7ad0e8';
    if (s >= 2) { g.e(3.5, 13.5, 2.6, 2.4, D); g.e(16.5, 13.5, 2.6, 2.4, D); }
    g.p([[4, 17], [3.5, 10], [6, 6], [10, 4.5], [14, 6], [16.5, 10], [16, 17]], R);
    g.p([[6, 9], [8, 7.5], [9, 9.5]], D); g.p([[12, 14], [14, 13], [14.5, 15.5]], D);
    g.p([[9, 5.5], [10, 1.5], [11, 5.5]], X);
    if (s >= 3) { g.p([[6, 7], [5.5, 2.5], [7.5, 6]], X); g.p([[14, 7], [14.5, 2.5], [12.5, 6]], X); g.r(4, 16, 12, 2, D); }
    g.eye(8, 10.5); g.eye(12, 10.5, { flip: true });
    g.r(8.5, 13, 3, .8, '#4a3e2a');
  },
  beetlet(g, s) { // round beetle
    const S = '#a8b820', D = '#7a8a10', H = '#3a3a2a';
    for (const y of [11, 13.5, 16]) { g.l(5, y, 2, y + 1.2, H, .9); g.l(15, y, 18, y + 1.2, H, .9); }
    if (s >= 3) { g.e(4, 9, 3.4, 5, '#d8f0a0', -.4); g.e(16, 9, 3.4, 5, '#d8f0a0', .4); }
    g.e(10, 13, 6, 5.2, S);
    g.l(10, 8.5, 10, 18, D, .8);
    if (s >= 2) { g.e(7.5, 14, 1.2, 1.2, D); g.e(12.5, 12, 1.2, 1.2, D); g.e(12.5, 15.5, .9, .9, D); }
    g.e(10, 7.5, 3.2, 2.4, H);
    const hl = s === 1 ? 2 : s === 2 ? 4 : 5.5;
    g.p([[9.2, 6], [10, 6 - hl], [10.8, 6]], s >= 3 ? '#ffd23a' : '#d8d8c0');
    g.eye(8.8, 7.6, { col: '#ffe060', white: false, h: 1 }); g.eye(11.2, 7.6, { col: '#ffe060', white: false, h: 1 });
  },
  kitefin(g, s) { // kite-shaped bird
    const B = '#a890f0', L = '#d8ccff', R = '#f05878';
    g.l(10, 15, 8, 17, R, 1); g.l(8, 17, 12, 18.5, R, 1); g.l(12, 18.5, 10, 20, R, 1);
    if (s >= 2) { g.p([[6, 8], [0, 5.5], [2, 9.5], [6, 11]], L); g.p([[14, 8], [20, 5.5], [18, 9.5], [14, 11]], L); }
    if (s >= 3) { g.e(1.5, 6, 2.2, 1.4, '#8a8aa0'); g.e(18.5, 6, 2.2, 1.4, '#8a8aa0'); g.p([[9, 3.4], [10, -.5], [11, 3.4]], R); }
    g.p([[10, 3], [16, 9.5], [10, 16], [4, 9.5]], B);
    g.p([[10, 9.5], [13, 9.5], [10, 14]], L);
    g.p([[9.2, 10.4], [10.8, 10.4], [10, 12]], '#ffd23a');
    g.eye(8.3, 8.6); g.eye(11.7, 8.6, { flip: true });
  },
  frostbun(g, s) { // snow bunny
    const B = '#e6f6fa', I = '#98d8d8', D = '#b8e4ea';
    g.e(7.4, 4.5 - (s - 1) * .5, 1.4, 4, B, -.15); g.e(12.6, 4.5 - (s - 1) * .5, 1.4, 4, B, .15);
    g.e(7.4, 4.8, .6, 2.6, I, -.15); g.e(12.6, 4.8, .6, 2.6, I, .15);
    if (s >= 3) g.p([[9, 6], [10, .5], [11, 6]], '#a8f0ff');
    g.e(10, 14.4, 5.6, 4.4, B); g.e(10, 9.8, 4.6, 3.8, B);
    if (s >= 2) { g.p([[5, 12], [3, 10], [5.8, 10.6]], I); g.p([[15, 12], [17, 10], [14.2, 10.6]], I); g.p([[6, 15], [3.8, 14.6], [6, 13.5]], I); g.p([[14, 15], [16.2, 14.6], [14, 13.5]], I); }
    g.e(10, 15, 2.6, 2.2, D);
    g.e(6.6, 18, 1.6, .8, B); g.e(13.4, 18, 1.6, .8, B);
    g.eye(8.2, 9.4); g.eye(11.8, 9.4, { flip: true });
    g.e(10, 11, .6, .4, '#f4a0b0');
  },
  knuckub(g, s) { // boxing bear cub
    const B = '#a86040', L = '#e0b088', R = '#d83030';
    g.e(6, 5.5, 1.8, 1.8, B); g.e(14, 5.5, 1.8, 1.8, B);
    g.e(10, 14, 5.2, 4.6, B); g.e(10, 15, 3, 2.8, L);
    g.e(10, 8.8, 4.6, 4, B); g.e(10, 10.3, 2.2, 1.5, L);
    g.r(5.5, 6.6, 9, 1.2, s >= 3 ? '#ffd23a' : '#ffffff');
    if (s >= 2) g.r(5, 15.6, 10, 1.4, s >= 3 ? '#ffd23a' : '#3a3a48');
    g.e(3.8, 13, 2.4 + (s - 1) * .3, 2.4 + (s - 1) * .3, R); g.e(16.2, 13, 2.4 + (s - 1) * .3, 2.4 + (s - 1) * .3, R);
    g.e(7.4, 18.2, 1.6, .8, B); g.e(12.6, 18.2, 1.6, .8, B);
    g.eye(8.2, 8.6); g.eye(11.8, 8.6, { flip: true });
    g.e(10, 9.8, .7, .5, '#2a1a1a');
  },
  toxitad(g, s) { // poison toad
    const B = '#a040a0', L = '#d890d8', G = '#a8e040';
    if (s >= 3) { g.e(5, 4, 2.4, 1.8, '#c070c8'); g.e(10, 2.6, 2.6, 2, '#c070c8'); g.e(15, 4, 2.4, 1.8, '#c070c8'); }
    g.e(3.6, 17, 2.4, 1.2, B); g.e(16.4, 17, 2.4, 1.2, B);
    g.e(10, 14, 7, 4.6, B); g.e(10, 15.5, 4.6, 2.6, L);
    g.e(6.6, 9.6, 2.4, 2.4, B); g.e(13.4, 9.6, 2.4, 2.4, B);
    g.e(6.6, 9.6, 1.5, 1.5, '#fff8d0'); g.e(13.4, 9.6, 1.5, 1.5, '#fff8d0');
    const dots = s >= 2 ? [[5, 13], [8, 12], [12, 12.5], [15, 13], [10, 12]] : [[6, 13], [14, 13]];
    for (const [a, b] of dots) g.e(a, b, .7, .7, G);
    g.l(7, 15.5, 13, 15.5, '#5a205a', .7);
    g.eye(6.6, 10.1, { h: 2, white: false }); g.eye(13.4, 10.1, { h: 2, white: false });
  },
  mindle(g, s) { // floating eye-orb
    const B = '#f85888', L = '#ffb0c8';
    if (s >= 2) { g.e(10, 9, 9, 2.2, '#c890ff'); g.e(10, 9, 7.6, 1.2, 'rgba(0,0,0,0)'); }
    for (const [a, l] of [[6.5, 0], [10, 1], [13.5, 0]]) g.p([[a - 1, 13], [a, 17 + l], [a + 1, 13]], B);
    g.e(10, 9, 5.6, 5.6, B);
    if (s >= 2) { g.r(1, 8.4, 2.5, 1.2, '#c890ff'); g.r(16.5, 8.4, 2.5, 1.2, '#c890ff'); }
    if (s >= 3) { g.e(4, 3, 2, 2, B); g.e(16, 3, 2, 2, B); g.e(4, 3, 1, 1, '#ffffff'); g.e(16, 3, 1, 1, '#ffffff'); g.p([[8, 3.6], [10, .6], [12, 3.6]], '#ffd23a'); }
    g.e(10, 9.3, 3.2, 2.6, '#ffffff'); g.e(10, 9.3, 1.6, 1.8, '#7038f8');
    g.e(8.4, 5.6, 1.4, .9, L);
    g.eye(10, 9.6, { w: 1, h: 2, white: false });
  },
  moundle(g, s) { // digging mole with hard hat
    const B = '#8a6a4a', L = '#e0c068', C = '#f0f0e0';
    g.e(10, 15, 7, 4, B);
    g.e(10, 10.5, 5, 4.2, B);
    g.e(10, 7.2, 4.6, 2.2, '#ffd23a'); g.r(4.8, 7.6, 10.4, 1, '#d8a820');
    if (s >= 2) { g.p([[8.4, 12.2], [11.6, 12.2], [10, 15.5]], '#9aa0b0'); } else g.e(10, 12.2, 1.4, 1, '#f4a0a8');
    if (s >= 2) g.e(10, 6, 1, 1, '#ffffff');
    const cl = s >= 3 ? 1.4 : 1;
    g.p([[2, 15], [5, 13], [4.6, 17]], C); g.p([[18, 15], [15, 13], [15.4, 17]], C);
    if (s >= 3) { g.p([[0.6, 13], [3.2, 12], [2.6, 15]], C); g.p([[19.4, 13], [16.8, 12], [17.4, 15]], C); g.r(4, 17.5, 12, 1.5, '#8a8070'); }
    g.e(10, 16, 3.6 * cl * .8, 2, L);
    g.eye(8, 10.2, { h: 1 }); g.eye(12, 10.2, { h: 1 });
  },
  wispurr(g, s) { // ghost cat wisp
    const B = '#705898', L = '#a890d0';
    if (s >= 2) g.p([[13, 14], [19, 10], [17, 16]], B);
    if (s >= 3) { g.p([[7, 14], [1, 10], [3, 16]], B); g.e(10, 15, 6, 1.4, '#58e0ff'); }
    g.p([[4.5, 8], [5.5, 2.5], [8.4, 5.6]], B); g.p([[15.5, 8], [14.5, 2.5], [11.6, 5.6]], B);
    g.e(10, 9.5, 5.6, 5, B);
    g.p([[4.4, 10], [15.6, 10], [15, 17], [13, 15.6], [11.2, 18], [10, 16], [8.8, 18], [7, 15.6], [5, 17]], B);
    g.e(10, 12, 3, 2.6, L);
    g.eye(7.8, 9, { col: '#58e0ff', white: false, w: 2, h: 2 }); g.eye(12.2, 9, { col: '#58e0ff', white: false, w: 2, h: 2 });
  },
  wyrmlet(g, s) { // little dragon
    const B = '#7038f8', L = '#f0e0b0', H = '#ffd23a';
    if (s >= 2) { g.p([[6, 10], [0.5, 4], [2, 10.5], [5.5, 13]], '#9a70ff'); g.p([[14, 10], [19.5, 4], [18, 10.5], [14.5, 13]], '#9a70ff'); }
    if (s >= 3) { g.l(0.5, 4, 3, 12, '#5020c0', .8); g.l(19.5, 4, 17, 12, '#5020c0', .8); }
    g.p([[14, 15], [19, 17], [17.5, 13.5]], B);
    g.e(10, 14.2, 5, 4.4, B); g.e(10, 15.4, 3, 2.8, L);
    g.e(10, 8, 4.4, 3.8, B);
    const hl = s >= 3 ? 3.5 : s >= 2 ? 2.6 : 1.6;
    g.p([[6.6, 6], [5.6, 6 - hl], [8, 5.2]], H); g.p([[13.4, 6], [14.4, 6 - hl], [12, 5.2]], H);
    g.e(10, 10, 2.4, 1.4, '#8a5aff');
    g.eye(8.2, 7.6); g.eye(11.8, 7.6, { flip: true });
    g.e(7.4, 18.3, 1.4, .8, B); g.e(12.6, 18.3, 1.4, .8, B);
  },
};

// ---------- wild enemy templates (recoloured by type) ----------
const EART = {
  blob(g, c) { g.e(10, 13, 7, 6, c.m); g.e(7, 10, 2, 1.4, c.l); g.eye(7.8, 12.6); g.eye(12.2, 12.6, { flip: true }); g.r(9, 15, 2, .8, c.d); },
  critter(g, c) {
    g.e(4, 7, 1.6, 2.4, c.m, -.3); g.e(12, 7, 1.6, 2.4, c.m, .3);
    g.e(10, 13, 7, 4, c.m); g.e(7, 10, 4, 3.4, c.m);
    for (const x of [4.6, 8, 12, 15.4]) g.r(x - .8, 15.5, 1.6, 3, c.d);
    g.e(17, 11, 2, 1.1, c.l, -.5); g.e(5, 11.5, 1.2, .8, c.l);
    g.eye(5.8, 9.4); g.eye(8.8, 9.4);
  },
  fish(g, c) {
    g.p([[15, 13], [20, 9], [20, 17]], c.d);
    g.e(10, 13, 7, 4.6, c.m); g.e(9, 15, 4.6, 2, c.l);
    g.p([[8, 9], [11, 5.5], [13, 9]], c.d);
    g.eye(5.4, 12); g.r(3, 14, 2, .8, c.d);
  },
  bug(g, c) {
    for (const y of [12, 15]) { g.l(6, y, 3, y + 2, c.d, .9); g.l(14, y, 17, y + 2, c.d, .9); }
    g.e(10, 14, 5.6, 4.2, c.m); g.e(10, 9, 3.4, 3, c.d);
    g.l(8.6, 6.6, 6.6, 3.6, c.d, .8); g.l(11.4, 6.6, 13.4, 3.6, c.d, .8);
    g.e(10, 13.5, 3, 1.2, c.l);
    g.eye(8.8, 9.2, { col: '#ffffff', white: false, h: 1 }); g.eye(11.2, 9.2, { col: '#ffffff', white: false, h: 1 });
  },
  sprout(g, c) {
    g.p([[10, 7], [5, 2], [8.5, 7.8]], '#78c850'); g.p([[10, 7], [15, 2.6], [11.5, 7.8]], '#5aa83a');
    g.e(10, 13, 6.4, 5.6, c.m); g.e(10, 15.5, 4, 2.2, c.l);
    g.e(6, 18, 1.6, .8, c.d); g.e(14, 18, 1.6, .8, c.d);
    g.eye(8, 12.4); g.eye(12, 12.4, { flip: true });
  },
  golem(g, c) {
    g.p([[3, 18], [2.6, 10], [5, 6], [10, 4.4], [15, 6], [17.4, 10], [17, 18]], c.m);
    g.p([[5, 9], [7, 7.5], [8, 9.5]], c.l); g.p([[12, 14], [15, 13], [15, 16]], c.d);
    g.r(6.5, 10.5, 7, 1.6, c.d);
    g.eye(8, 11.4, { col: '#ffd040', white: false, h: 1 }); g.eye(12, 11.4, { col: '#ffd040', white: false, h: 1 });
  },
  bird(g, c) {
    g.p([[6, 11], [0, 6], [2, 12], [6, 14]], c.d); g.p([[14, 11], [20, 6], [18, 12], [14, 14]], c.d);
    g.e(10, 12, 5, 4.6, c.m); g.e(10, 14, 3, 2.2, c.l);
    g.p([[9, 12], [11, 12], [10, 14]], '#ffc040');
    g.eye(8.2, 10.6); g.eye(11.8, 10.6, { flip: true });
  },
  spirit(g, c) {
    g.p([[3.5, 11], [16.5, 11], [16, 18], [13.5, 16.4], [11.5, 18.4], [10, 16.6], [8.5, 18.4], [6.5, 16.4], [4, 18]], c.m);
    g.e(10, 10, 6.5, 6.5, c.m); g.e(7.6, 7.4, 2, 1.5, c.l);
    g.eye(7.8, 10.6, { col: '#ffffff', white: false, w: 2, h: 2 }); g.eye(12.2, 10.6, { col: '#ffffff', white: false, w: 2, h: 2 });
  },
};

const cache = new Map();
export function towerSprite(sp, stage) {
  const key = sp + stage; if (cache.has(key)) return cache.get(key);
  const k = [.82, .95, 1.08][stage - 1];
  const c = make(24, k, g => ART[sp](g, stage)); cache.set(key, c); return c;
}
export function enemySprite(kind, typeKey) {
  const key = 'e' + kind + typeKey; if (cache.has(key)) return cache.get(key);
  const B = BOSSES[kind];
  const art = B ? B.art : ENEMY[kind].art;
  const base = TYPE_INFO[typeKey].color;
  const col = { m: base, l: shade(base, 1.45), d: shade(base, .62) };
  const c = make(B ? 32 : 24, B ? 1.25 : .72, g => {
    EART[art](g, col);
    if (B) { g.p([[6.5, 5], [7.5, 1.5], [9, 4], [10, .8], [11, 4], [12.5, 1.5], [13.5, 5]], '#ffd23a'); g.e(10, 3.6, .6, .6, '#e83050'); }
  });
  cache.set(key, c); return c;
}
// small round type badge icon (for HUD chips)
export function typeIcon(type, size = 14) {
  const key = 'ti' + type + size; if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); x.fillStyle = TYPE_INFO[type].color; x.beginPath(); x.arc(size / 2, size / 2, size / 2 - 1, 0, 7); x.fill();
  cache.set(key, c); return c;
}
export function spriteURL(canvas, scale = 2) {
  const c = document.createElement('canvas'); c.width = canvas.width * scale; c.height = canvas.height * scale;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL();
}
