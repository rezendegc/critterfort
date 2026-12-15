// Grid-search helper used while balancing (run from the browser console on balance.html):
//   const T = await import('./js/tune.js'); T.tune(3, [150, 190], [10, 13])
// Each strategy carries its own creatures between levels, like a real team would.
import * as D from './data.js?v=202612150040';
import { runLevel } from './balance.js?v=202612150040';

export const bossOf = li => D.LEVELS[li].waves.at(-1)[0].k;
const boxCache = {};
export function resetCache() { for (const k in boxCache) delete boxCache[k]; }
export function boxesAt(li, n, s, strat) {
  const key = strat + n + ':' + s; const c = boxCache[key] || (boxCache[key] = [{ boxes: null, rare: [] }]);
  for (let l = c.length - 1; l < li; l++) {
    let r; for (let t = 0; t < 3; t++) { r = runLevel(l, strat, n, 1000 + s * 17 + l * 101 + t * 7, c[l].boxes, c[l].rare); if (r.won) break; }
    c[l + 1] = { boxes: r.boxes, rare: r.rare };
  }
  return c[li];
}
export function tune(li, bases, bossHps, seeds = 6, strats = ['se', 'neutral', 'random'], ns = [1, 3]) {
  const out = []; const keep = { base: D.LEVELS[li].base, bh: D.BOSSES[bossOf(li)].hp };
  for (const base of bases) for (const bh of bossHps) {
    D.LEVELS[li].base = base; D.BOSSES[bossOf(li)].hp = bh; let line = `b${base} boss${bh}`;
    for (const strat of strats) for (const n of ns) {
      const sd = n > 1 ? Math.ceil(seeds / 2) : seeds; let won = 0, lost = 0;
      for (let s = 1; s <= sd; s++) { const st = boxesAt(li, n, s, strat); const r = runLevel(li, strat, n, 5000 + s * 31, st.boxes, st.rare); if (r.won) won++; lost += r.lost; }
      line += ` | ${strat.slice(0, 3)}${n} ${(won / sd).toFixed(2)},${(lost / sd).toFixed(0)}`;
    }
    out.push(line);
  }
  D.LEVELS[li].base = keep.base; D.BOSSES[bossOf(li)].hp = keep.bh; return out.join('\n');
}
