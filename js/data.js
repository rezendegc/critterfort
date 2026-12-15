// Game data: types, type chart (Gen-1 style matchups), creature towers, enemies, levels.
// Pure data + small helpers. No DOM here, so the balance simulator can run it headless.

export const TYPES = ['normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon'];

export const TYPE_INFO = {
  normal: { name: 'Normal', abbr: 'NOR', color: '#a8a878' },
  fire: { name: 'Fire', abbr: 'FIR', color: '#f08030' },
  water: { name: 'Water', abbr: 'WAT', color: '#6890f0' },
  electric: { name: 'Electric', abbr: 'ELE', color: '#f8d030' },
  grass: { name: 'Grass', abbr: 'GRS', color: '#78c850' },
  ice: { name: 'Ice', abbr: 'ICE', color: '#98d8d8' },
  fighting: { name: 'Fighting', abbr: 'FGT', color: '#c03028' },
  poison: { name: 'Poison', abbr: 'PSN', color: '#a040a0' },
  ground: { name: 'Ground', abbr: 'GRD', color: '#e0c068' },
  flying: { name: 'Flying', abbr: 'FLY', color: '#a890f0' },
  psychic: { name: 'Psychic', abbr: 'PSY', color: '#f85888' },
  bug: { name: 'Bug', abbr: 'BUG', color: '#a8b820' },
  rock: { name: 'Rock', abbr: 'RCK', color: '#b8a038' },
  ghost: { name: 'Ghost', abbr: 'GHO', color: '#705898' },
  dragon: { name: 'Dragon', abbr: 'DRG', color: '#7038f8' },
};

// Attacker -> defender multipliers that are not 1x. First-generation chart, quirks included
// (Ghost does nothing to Psychic, Ice is neutral on Fire, Bug and Poison hit each other hard).
const C = {
  normal: { rock: .5, ghost: 0 },
  fire: { fire: .5, water: .5, grass: 2, ice: 2, bug: 2, rock: .5, dragon: .5 },
  water: { fire: 2, water: .5, grass: .5, ground: 2, rock: 2, dragon: .5 },
  electric: { water: 2, electric: .5, grass: .5, ground: 0, flying: 2, dragon: .5 },
  grass: { fire: .5, water: 2, grass: .5, poison: .5, ground: 2, flying: .5, bug: .5, rock: 2, dragon: .5 },
  ice: { water: .5, grass: 2, ice: .5, ground: 2, flying: 2, dragon: 2 },
  fighting: { normal: 2, ice: 2, poison: .5, flying: .5, psychic: .5, bug: .5, rock: 2, ghost: 0 },
  poison: { grass: 2, poison: .5, ground: .5, bug: 2, rock: .5, ghost: .5 },
  ground: { fire: 2, electric: 2, grass: .5, poison: 2, flying: 0, bug: .5, rock: 2 },
  flying: { electric: .5, grass: 2, fighting: 2, bug: 2, rock: .5 },
  psychic: { fighting: 2, poison: 2, psychic: .5 },
  bug: { fire: .5, grass: 2, fighting: .5, poison: 2, flying: .5, psychic: 2, ghost: .5 },
  rock: { fire: 2, ice: 2, fighting: .5, ground: .5, flying: 2, bug: 2 },
  ghost: { normal: 0, psychic: 0, ghost: 2 },
  dragon: { dragon: 2 },
};
export function eff(atk, defTypes) {
  let m = 1; for (const d of defTypes) { const v = C[atk][d]; if (v !== undefined) m *= v; } return m;
}
export function weaknesses(defTypes) { return TYPES.filter(a => eff(a, defTypes) > 1); }
export function resists(defTypes) { return TYPES.filter(a => eff(a, defTypes) < 1); }

// ---------- creature towers (all original designs) ----------
// Each upgrade: n = name, d = description, f = function mutating the stat block.
const U = (n, d, f) => ({ n, d, f });
export const SPECIES = {
  plumpkit: {
    names: ['Plumpkit', 'Loafkat', 'Majestabby'], type: 'normal', cost: 90, unlock: 1,
    dmg: 6, rate: 1.2, range: 2.6, atk: 'proj', fx: { auraRate: .10 },
    blurb: 'Support. Speeds up nearby creatures. Can earn coins.',
    a: [U('Lucky Charm', '+15 coins each wave', s => { s.bounty += 15; }),
      U('Coin Toss', '+35 coins each wave', s => { s.bounty += 20; }),
      U('Fortune Fur', '+90 coins each wave', s => { s.bounty += 55; })],
    b: [U('Cheer', 'Nearby creatures +20% attack speed', s => { s.auraRate = .20; }),
      U('Foresight Aura', 'Nearby creatures can see Ghosts', s => { s.auraDetect = true; }),
      U('Rally Song', 'Nearby: +35% speed, +15% damage', s => { s.auraRate = .35; s.auraDmg = .15; })],
  },
  wickit: {
    names: ['Wickit', 'Lanternox', 'Pyrelume'], type: 'fire', cost: 120, unlock: 1,
    dmg: 9, rate: 1.0, range: 2.8, atk: 'proj', fx: { burn: { dps: 4, d: 3 } },
    blurb: 'Fireballs that burn over time.',
    a: [U('Hotter Wick', '+35% damage', s => { s.dmg *= 1.35; }),
      U('Fire Spin', 'Fireballs splash', s => { s.splash = Math.max(s.splash, .9); }),
      U('Inferno', 'x1.8 damage, burn 15/s', s => { s.dmg *= 1.8; s.burn = { dps: 15, d: 3 }; })],
    b: [U('Long Wick', '+0.6 range', s => { s.range += .6; }),
      U('Quick Flicker', '+35% attack speed', s => { s.rate *= 1.35; }),
      U('Flame Wheel', 'Hits 3 targets', s => { s.multi = Math.max(s.multi, 3); })],
  },
  tidepup: {
    names: ['Tidepup', 'Surfseal', 'Tsunarch'], type: 'water', cost: 120, unlock: 1,
    dmg: 8, rate: .9, range: 2.6, atk: 'proj', fx: { splash: .8 },
    blurb: 'Splashing water bursts.',
    a: [U('Bubble Burst', '+0.4 splash radius', s => { s.splash += .4; }),
      U('Rip Tide', '30% chance to push enemies back', s => { s.knock = { c: .3, d: .5 }; }),
      U('Tsunami', 'Every 6s a wave hits all in range x3', s => { s.tsunami = 6; })],
    b: [U('Pressure', '+30% damage', s => { s.dmg *= 1.3; }),
      U('Rapid Spray', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Hydro Cannon', 'x2 damage, +0.8 range', s => { s.dmg *= 2; s.range += .8; })],
  },
  thornut: {
    names: ['Thornut', 'Briarok', 'Elderoak'], type: 'grass', cost: 110, unlock: 1,
    dmg: 7, rate: 1.1, range: 2.7, atk: 'proj', fx: { pierce: 2 },
    blurb: 'Thorns pierce through enemies.',
    a: [U('Sharp Thorns', 'Pierce 4, +20% damage', s => { s.pierce = 4; s.dmg *= 1.2; }),
      U('Razor Leaf', 'Shoots 2 targets', s => { s.multi = Math.max(s.multi, 2); }),
      U('Leaf Storm', 'Shoots 5 targets, +40% damage', s => { s.multi = 5; s.dmg *= 1.4; })],
    b: [U('Tangle Roots', '15% chance to root 1s', s => { s.root = { c: .15, d: 1 }; }),
      U('Bramble Field', 'Slows 25%', s => { s.slow = { f: .25, d: 1.5 }; }),
      U('Ancient Grove', '30% root 1.5s, +50% damage', s => { s.root = { c: .3, d: 1.5 }; s.dmg *= 1.5; })],
  },
  ampule: {
    names: ['Ampule', 'Filamoth', 'Tesloom'], type: 'electric', cost: 130, unlock: 1,
    dmg: 8, rate: 1.0, range: 2.6, atk: 'chain', fx: { chain: 2 },
    blurb: 'Lightning that jumps between enemies.',
    a: [U('Overcharge', '+30% damage', s => { s.dmg *= 1.3; }),
      U('Arc Flash', 'Jumps to 4 enemies', s => { s.chain = 4; }),
      U('Thunderstorm', 'Jumps to 7, +60% damage', s => { s.chain = 7; s.dmg *= 1.6; })],
    b: [U('Static', '15% chance to paralyze', s => { s.root = { c: .15, d: .6 }; }),
      U('Capacitor', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Tesla Field', '+1 range, 25% paralyze', s => { s.range += 1; s.root = { c: .25, d: .7 }; })],
  },
  pebblin: {
    names: ['Pebblin', 'Bouldron', 'Monolord'], type: 'rock', cost: 150, unlock: 2,
    dmg: 18, rate: .55, range: 2.5, atk: 'proj', fx: { splash: .9, shred: 2 },
    blurb: 'Heavy rocks that splash and crack armor.',
    a: [U('Heavier Rocks', '+35% damage', s => { s.dmg *= 1.35; }),
      U('Rockslide', '+0.4 splash radius', s => { s.splash += .4; }),
      U('Meteor', 'x2 damage, bigger splash, stuns', s => { s.dmg *= 2; s.splash += .3; s.stun = .4; })],
    b: [U('Sling', '+0.7 range', s => { s.range += .7; }),
      U('Gravel Barrage', '+50% attack speed', s => { s.rate *= 1.5; }),
      U('Avalanche', 'Throws at 3 targets', s => { s.multi = Math.max(s.multi, 3); })],
  },
  beetlet: {
    names: ['Beetlet', 'Carapix', 'Scarabyss'], type: 'bug', cost: 100, unlock: 2,
    dmg: 4, rate: 3.0, range: 2.4, atk: 'proj', fx: {},
    blurb: 'Very fast needle shots. Weak against armor.',
    a: [U('Pin Missile', '+35% damage', s => { s.dmg *= 1.35; }),
      U('Twin Needle', 'Shoots 2 targets', s => { s.multi = Math.max(s.multi, 2); }),
      U('Megahorn', 'x2.2 damage, 15% crits x3', s => { s.dmg *= 2.2; s.crit = { c: .15, m: 3 }; })],
    b: [U('Quick Legs', '+30% attack speed', s => { s.rate *= 1.3; }),
      U('String Shot', 'Slows 20%', s => { s.slow = { f: .2, d: 1.2 }; }),
      U('Swarm Call', 'x1.8 attack speed', s => { s.rate *= 1.8; })],
  },
  kitefin: {
    names: ['Kitefin', 'Galewing', 'Stormaw'], type: 'flying', cost: 130, unlock: 2,
    dmg: 10, rate: .9, range: 3.6, atk: 'proj', fx: { antiair: 1.5 },
    blurb: 'Long range. x1.5 damage to flyers.',
    a: [U('Keen Eye', 'Can see Ghosts', s => { s.detect = true; }),
      U('Gust', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Hurricane', 'Hits 3 targets, +50% damage', s => { s.multi = Math.max(s.multi, 3); s.dmg *= 1.5; })],
    b: [U('Tailwind', '+0.8 range', s => { s.range += .8; }),
      U('Aerial Ace', '20% crits x2.5', s => { s.crit = { c: .2, m: 2.5 }; }),
      U('Sky Lord', '+60% speed, x2 vs flyers', s => { s.rate *= 1.6; s.antiair = 2; })],
  },
  frostbun: {
    names: ['Frostbun', 'Rimehare', 'Blizzhorn'], type: 'ice', cost: 130, unlock: 3,
    dmg: 5, rate: .9, range: 2.5, atk: 'proj', fx: { slow: { f: .35, d: 1.5 }, splash: .6 },
    blurb: 'Chills enemies, slowing them down.',
    a: [U('Deep Chill', 'Slows 45%', s => { s.slow = { f: .45, d: 1.8 }; }),
      U('Freeze', '12% chance to freeze 1s', s => { s.root = { c: .12, d: 1 }; }),
      U('Absolute Zero', '25% freeze, x2.5 damage', s => { s.root = { c: .25, d: 1.2 }; s.dmg *= 2.5; s.splash += .6; })],
    b: [U('Ice Shard', '+60% damage', s => { s.dmg *= 1.6; }),
      U('Hail', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Blizzard', 'Hits everything in range', s => { s.atk = 'pulse'; s.dmg *= 1.2; })],
  },
  knuckub: {
    names: ['Knuckub', 'Brawlbear', 'Ursurge'], type: 'fighting', cost: 140, unlock: 3,
    dmg: 22, rate: .8, range: 1.8, atk: 'melee', fx: { crit: { c: .1, m: 2 } },
    blurb: 'Short range, huge punches.',
    a: [U('Focus', '25% crits', s => { s.crit.c = .25; }),
      U('Mach Punch', '+50% attack speed', s => { s.rate *= 1.5; }),
      U('Dynamic Fist', 'x2 damage, crits stun', s => { s.dmg *= 2; s.stun = .5; })],
    b: [U('Long Jab', '+0.6 range', s => { s.range += .6; }),
      U('Cross Chop', '+40% damage, ignores armor', s => { s.dmg *= 1.4; s.shred = 99; }),
      U('Champion', 'x1.6 damage, hits 2', s => { s.dmg *= 1.6; s.multi = Math.max(s.multi, 2); })],
  },
  toxitad: {
    names: ['Toxitad', 'Blightoad', 'Plaguemaw'], type: 'poison', cost: 120, unlock: 3,
    dmg: 4, rate: 1.0, range: 2.6, atk: 'proj', fx: { poison: { dps: 3, max: 5, d: 4 } },
    blurb: 'Poison that stacks up to 5 times.',
    a: [U('Toxic', 'Up to 8 stacks', s => { s.poison.max = 8; }),
      U('Venom', '5 per stack per second', s => { s.poison.dps = 5; }),
      U('Plague Cloud', 'Splash, 8 per stack', s => { s.splash = Math.max(s.splash, 1.2); s.poison.dps = 8; })],
    b: [U('Acid', 'Cracks 2 armor', s => { s.shred = Math.max(s.shred, 2); }),
      U('Sludge', 'Slows 20%', s => { s.slow = { f: .2, d: 1.5 }; }),
      U('Corrosion', 'Poisoned enemies take +25% from all', s => { s.corrode = .25; })],
  },
  mindle: {
    names: ['Mindle', 'Cerebrisk', 'Omnisage'], type: 'psychic', cost: 160, unlock: 4,
    dmg: 12, rate: .8, range: 2.8, atk: 'proj', fx: { detect: true, confuse: { c: .08, d: 1.5 } },
    blurb: 'Sees Ghosts. Can confuse enemies back.',
    a: [U('Psybeam', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Mind Bend', '18% confuse, sends back further', s => { s.confuse = { c: .18, d: 2.5 }; }),
      U('Psystorm', 'Hits 4 targets', s => { s.multi = Math.max(s.multi, 4); })],
    b: [U('Clairvoyance', 'Nearby creatures see Ghosts', s => { s.auraDetect = true; }),
      U('Calm Mind', 'Nearby creatures +15% damage', s => { s.auraDmg = Math.max(s.auraDmg, .15); }),
      U('Future Sight', 'Every 8s a x6 blast on the strongest', s => { s.future = 8; })],
  },
  moundle: {
    names: ['Moundle', 'Tremolo', 'Terravore'], type: 'ground', cost: 150, unlock: 4,
    dmg: 14, rate: .6, range: 1.9, atk: 'pulse', fx: { noAir: true },
    blurb: 'Quakes hit every ground enemy around it.',
    a: [U('Magnitude', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Fissure', 'Quakes stun briefly', s => { s.stun = .3; }),
      U('Earthquake', 'x2 damage, +0.6 range', s => { s.dmg *= 2; s.range += .6; })],
    b: [U('Dig', '+0.5 range', s => { s.range += .5; }),
      U('Bulldoze', 'Slows 25%', s => { s.slow = { f: .25, d: 1.2 }; }),
      U('Drill Run', '+60% speed, cracks 3 armor', s => { s.rate *= 1.6; s.shred = Math.max(s.shred, 3); })],
  },
  wispurr: {
    names: ['Wispurr', 'Shadecat', 'Phantomaw'], type: 'ghost', cost: 150, unlock: 4,
    dmg: 11, rate: 1.0, range: 2.7, atk: 'proj', fx: { detect: true },
    blurb: 'Sees Ghosts. Spooky homing wisps.',
    a: [U('Hex', '+50% damage to slowed/burned/poisoned', s => { s.hex = .5; }),
      U('Shadow Ball', '+50% damage', s => { s.dmg *= 1.5; }),
      U('Phantom Force', 'Hits 3 targets, +40% damage', s => { s.multi = Math.max(s.multi, 3); s.dmg *= 1.4; })],
    b: [U('Haunt', 'Nearby creatures see Ghosts', s => { s.auraDetect = true; }),
      U('Spite', 'Slows 20%', s => { s.slow = { f: .2, d: 1.2 }; }),
      U('Soul Reap', '+30% damage, kills give everyone +2', s => { s.dmg *= 1.3; s.reap = 2; })],
  },
  wyrmlet: {
    names: ['Wyrmlet', 'Serpentide', 'Draconyx'], type: 'dragon', cost: 220, unlock: 5,
    dmg: 30, rate: .45, range: 3.2, atk: 'beam', fx: {},
    blurb: 'Breath beam pierces everything in a line.',
    a: [U('Dragon Rage', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Outrage', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Draco Meteor', 'x2.2 damage', s => { s.dmg *= 2.2; })],
    b: [U('Wingspan', '+0.8 range', s => { s.range += .8; }),
      U('Dragon Dance', '+30% speed, +20% damage', s => { s.rate *= 1.3; s.dmg *= 1.2; }),
      U('Twister', 'Beam slows 30%', s => { s.slow = { f: .3, d: 1.5 }; })],
  },
};
export const SPECIES_ORDER = Object.keys(SPECIES);
export const upCost = (sp, tier) => Math.round(SPECIES[sp].cost * [0.6, 1.3, 3.2][tier] / 5) * 5;
export const LENS_COST = 100;
export const MAX_LVL = 15;
export const xpNeed = lv => Math.round(60 * Math.pow(lv, 1.6));
export const stageOf = lv => lv >= 12 ? 3 : lv >= 6 ? 2 : 1;

// Full stat block for a tower (before auras from neighbours).
export function baseStats(t) {
  const sp = SPECIES[t.sp];
  const s = {
    type: sp.type, atk: sp.atk, dmg: sp.dmg, rate: sp.rate, range: sp.range,
    splash: 0, pierce: 1, multi: 1, chain: 0, burn: null, poison: null, slow: null, root: null, stun: 0,
    knock: null, crit: null, shred: 0, detect: false, auraRate: 0, auraDmg: 0, auraDetect: false, bounty: 0,
    antiair: 1, noAir: false, confuse: null, tsunami: 0, future: 0, corrode: 0, hex: 0, reap: 0,
  };
  const fx = JSON.parse(JSON.stringify(sp.fx)); Object.assign(s, fx);
  for (let i = 0; i < t.a; i++) sp.a[i].f(s);
  for (let i = 0; i < t.b; i++) sp.b[i].f(s);
  const L = t.lvl - 1;
  s.dmg *= 1 + 0.08 * L; s.rate *= 1 + 0.03 * L;
  const st = stageOf(t.lvl);
  if (st >= 2) { s.dmg *= 1.25; s.range += .3; }
  if (st >= 3) { s.dmg *= 1.25; s.range += .3; }
  const f = (1 + 0.08 * L) * (st >= 2 ? 1.25 : 1) * (st >= 3 ? 1.25 : 1);
  if (s.burn) s.burn.dps *= f;
  if (s.poison) s.poison.dps *= f;
  if (t.lens) s.detect = true;
  s.stage = st;
  return s;
}

// ---------- enemies ----------
// Per-type wild enemy traits. hp/spd are multipliers on the wave's base numbers.
export const ENEMY = {
  normal: { hp: 1.0, spd: 1.0, art: 'blob', name: 'Wild Puffball' },
  fire: { hp: .9, spd: 1.15, art: 'critter', name: 'Wild Cinderpup', noBurn: true },
  water: { hp: 1.1, spd: .95, art: 'fish', name: 'Wild Gillsplash' },
  electric: { hp: .75, spd: 1.5, art: 'bug', name: 'Wild Sparkmite' },
  grass: { hp: 1.1, spd: .9, art: 'sprout', name: 'Wild Budling', regen: .01 },
  ice: { hp: 1.0, spd: .95, art: 'critter', name: 'Wild Snowpaw', noSlow: true },
  fighting: { hp: 1.3, spd: 1.0, art: 'critter', name: 'Wild Scrapper' },
  poison: { hp: 1.0, spd: 1.0, art: 'blob', name: 'Wild Ooze', noPoison: true },
  ground: { hp: 1.25, spd: .85, art: 'critter', name: 'Wild Dirtback' },
  flying: { hp: .8, spd: 1.25, art: 'bird', name: 'Wild Flitter', air: true },
  psychic: { hp: .9, spd: 1.05, art: 'blob', name: 'Wild Psyblot', blink: 4 },
  bug: { hp: .5, spd: 1.2, art: 'bug', name: 'Wild Skitter', swarm: true },
  rock: { hp: 1.4, spd: .75, art: 'golem', name: 'Wild Rubbler', armor: 3 },
  ghost: { hp: .7, spd: 1.0, art: 'spirit', name: 'Wild Wisp', hidden: true },
  dragon: { hp: 2.2, spd: .8, art: 'fish', name: 'Wild Drakeling' },
};
export const BOSSES = {
  grovemaw: { name: 'Grovemaw', types: ['grass'], hp: 12, spd: .55, art: 'sprout', regen: .004, lives: 99, reward: 120,
    desc: 'Regrows 0.4% HP per second.' },
  stonejaw: { name: 'Stonejaw', types: ['rock', 'ground'], hp: 14, spd: .5, art: 'golem', armor: 6, lives: 99, reward: 150,
    desc: 'Rock/Ground. Heavy armor. Water and Grass hit it x4.' },
  glacius: { name: 'Glacius', types: ['ice', 'flying'], hp: 12, spd: .6, art: 'bird', air: true, noSlow: true, freezeTowers: 7, lives: 99, reward: 180,
    desc: 'Ice/Flying. Every 7s it freezes creatures near it. Rock hits it x4.' },
  hollowking: { name: 'Hollow King', types: ['ghost', 'poison'], hp: 8, spd: .5, art: 'spirit', hidden: true, summon: 6, lives: 99, reward: 200,
    desc: 'Ghost/Poison. Invisible without Ghost-sight. Summons wisps.' },
  prismalith: { name: 'Prismalith', types: ['dragon'], hp: 13, spd: .45, art: 'fish', shift: ['fire', 'water', 'grass', 'electric', 'dragon'], lives: 99, reward: 300,
    desc: 'Changes type every 20% HP: Fire, Water, Grass, Electric, then Dragon.' },
};

// ---------- levels ----------
// Grid is 22 x 13 tiles. Path = waypoints (axis aligned). Waves: groups of [type|boss, count, gap seconds, delay].
export const COLS = 22, ROWS = 13;
const g = (k, n, gap = .8, at = 0) => ({ k, n, gap, at });
export const LEVELS = [
  {
    name: 'Sunny Meadow', theme: 'meadow', base: 24, start: 260, unlocks: ['plumpkit', 'wickit', 'tidepup', 'thornut', 'ampule'],
    path: [[-1, 2], [5, 2], [5, 9], [11, 9], [11, 3], [17, 3], [17, 10], [22, 10]],
    water: [[0, 5, 3, 3], [13, 6, 3, 2]], trees: .07,
    waves: [
      [g('normal', 8, 1.1)],
      [g('grass', 10, 1.0)],
      [g('water', 10, 1.0)],
      [g('fire', 8, .9), g('normal', 6, .9, 4)],
      [g('grass', 8, .8), g('water', 8, .8, 3)],
      [g('electric', 10, .7)],
      [g('fire', 10, .7), g('water', 8, .8, 4)],
      [g('grovemaw', 1, 1), g('grass', 12, .8, 2)],
    ],
  },
  {
    name: 'Rocky Pass', theme: 'rocky', base: 64, start: 300, unlocks: ['pebblin', 'beetlet', 'kitefin'],
    path: [[-1, 6], [3, 6], [3, 1], [9, 1], [9, 11], [14, 11], [14, 4], [19, 4], [19, 8], [22, 8]],
    water: [[5, 8, 2, 3]], trees: .05, rocks: .08,
    waves: [
      [g('rock', 8, 1.2)],
      [g('bug', 20, .4)],
      [g('flying', 12, .8)],
      [g('ground', 8, 1.0), g('rock', 6, 1.1, 3)],
      [g('grass', 10, .7), g('bug', 14, .4, 2)],
      [g('flying', 10, .6), g('fire', 8, .8, 3)],
      [g('electric', 12, .5), g('water', 10, .7, 3)],
      [g('rock', 10, .8), g('ground', 10, .8, 2)],
      [g('bug', 24, .3), g('flying', 12, .6, 3)],
      [g('stonejaw', 1, 1), g('rock', 10, 1.0, 3)],
    ],
  },
  {
    name: 'Frozen Lake', theme: 'snow', base: 130, start: 340, unlocks: ['frostbun', 'knuckub', 'toxitad'],
    path: [[-1, 1], [6, 1], [6, 10], [15, 10], [15, 2], [19, 2], [19, 11], [22, 11]],
    water: [[8, 3, 6, 6]], trees: .05,
    waves: [
      [g('ice', 12, .8)],
      [g('normal', 20, .45)],
      [g('water', 12, .7), g('ice', 8, .8, 3)],
      [g('fighting', 10, .9)],
      [g('flying', 14, .55), g('ice', 8, .8, 3)],
      [g('grass', 12, .6), g('bug', 16, .35, 3)],
      [g('rock', 10, .9), g('fighting', 8, .9, 3)],
      [g('dragon', 4, 2.0), g('normal', 14, .5, 2)],
      [g('ice', 14, .5), g('water', 14, .5, 2)],
      [g('glacius', 1, 1), g('ice', 12, .7, 3), g('flying', 10, .7, 6)],
    ],
  },
  {
    name: 'Haunted Woods', theme: 'haunted', base: 140, start: 380, unlocks: ['mindle', 'moundle', 'wispurr'],
    path: [[-1, 11], [4, 11], [4, 2], [8, 2], [8, 8], [12, 8], [12, 1], [17, 1], [17, 11], [20, 11], [20, 4], [22, 4]],
    water: [[14, 4, 2, 3]], trees: .2,
    waves: [
      [g('ghost', 10, 1.0)],
      [g('poison', 12, .7)],
      [g('psychic', 10, .8)],
      [g('ghost', 10, .8), g('poison', 10, .7, 3)],
      [g('fighting', 12, .7), g('normal', 14, .5, 3)],
      [g('electric', 14, .45), g('flying', 10, .6, 2)],
      [g('psychic', 12, .6), g('ghost', 10, .7, 3)],
      [g('grass', 14, .5), g('poison', 14, .5, 2)],
      [g('rock', 10, .8), g('ground', 12, .7, 3)],
      [g('ghost', 18, .45), g('psychic', 10, .6, 4)],
      [g('fighting', 14, .5), g('fire', 14, .5, 2)],
      [g('hollowking', 1, 1), g('ghost', 14, .7, 3)],
    ],
  },
  {
    name: "Dragon's Spire", theme: 'spire', base: 260, start: 420, unlocks: ['wyrmlet'],
    path: [[-1, 3], [8, 3], [8, 9], [3, 9], [3, 11], [13, 11], [13, 1], [18, 1], [18, 8], [22, 8]],
    water: [[15, 10, 4, 2]], trees: .06, rocks: .06,
    waves: [
      [g('dragon', 6, 1.6)],
      [g('fire', 14, .5), g('electric', 12, .45, 3)],
      [g('ice', 12, .6), g('flying', 12, .6, 2)],
      [g('dragon', 8, 1.2), g('water', 12, .6, 3)],
      [g('ghost', 14, .6), g('psychic', 12, .6, 3)],
      [g('rock', 12, .7), g('fighting', 12, .7, 2)],
      [g('bug', 30, .25), g('poison', 14, .5, 3)],
      [g('ground', 14, .6), g('grass', 14, .6, 2)],
      [g('dragon', 12, .9), g('flying', 14, .5, 3)],
      [g('normal', 20, .35), g('electric', 16, .35, 2), g('water', 14, .4, 4)],
      [g('ghost', 14, .5), g('dragon', 10, 1.0, 3), g('ice', 14, .5, 5)],
      [g('prismalith', 1, 1), g('dragon', 10, 1.2, 4)],
    ],
  },
];

export const START_LIVES = 40;
export const playerHpScale = n => 0.15 + 0.85 * n; // HP grows with players (each brings their own coins)
// Per-wave enemy HP growth inside a level.
export const waveHp = (lv, w) => LEVELS[lv].base * (1 + 0.14 * w);
export const killReward = (lv) => 3 + lv;
export const waveBonus = (lv, w) => 50 + 12 * w + 10 * lv;
export const leakCost = e => e.boss ? e.lives : (e.k === 'dragon' ? 3 : e.k === 'rock' || e.k === 'fighting' ? 2 : 1);
