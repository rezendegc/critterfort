// Visual packs ("skins"): swap creature names and pictures without touching stats, types or balance.
// A pack is a folder skins/<name>/ with a skin.json, served next to index.html:
//   { "creatures": { "wickit": { "names": ["Name 1", "Name 2", "Name 3"], "images": ["a.png", "b.png", "c.png"] } } }
// One image (or one name) is used for every evolution. Creatures left out keep the built-in look.
// Pick a pack with ?skin=<name> (remembered in this browser); ?skin= with no name goes back to the built-in look.
import { SPECIES } from './data.js?v=202612151713';

export const SKIN = { name: '', img: {}, error: '' };

const loadImg = src => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('cannot load ' + src)); i.src = src; });

export async function loadSkin() {
  const q = new URLSearchParams(location.search);
  if (q.has('skin')) { const v = q.get('skin').trim(); v ? localStorage.setItem('cf_skin', v) : localStorage.removeItem('cf_skin'); }
  const name = localStorage.getItem('cf_skin') || '';
  if (!name) return SKIN;
  if (!/^[\w-]+$/.test(name)) { SKIN.error = 'Bad pack name'; return SKIN; }
  const base = `skins/${name}/`;
  try {
    const res = await fetch(base + 'skin.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`skins/${name}/skin.json not found`);
    const pack = await res.json();
    for (const [k, c] of Object.entries(pack.creatures || {})) {
      const S = SPECIES[k]; if (!S) { console.warn('skin: unknown creature', k); continue; }
      if (c.names) { const n = [].concat(c.names); S.names = [0, 1, 2].map(i => String(n[Math.min(i, n.length - 1)])); }
      if (c.blurb) S.blurb = String(c.blurb);
      if (c.images) {
        const list = [].concat(c.images);
        const imgs = await Promise.all(list.map(f => loadImg(new URL(f, new URL(base, location.href)).href)));
        SKIN.img[k] = [0, 1, 2].map(i => imgs[Math.min(i, imgs.length - 1)]);
      }
    }
    SKIN.name = name;
  } catch (e) { SKIN.error = e.message; console.warn('skin:', e.message); }
  return SKIN;
}
