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
// Damage actually dealt for a matchup. Super effective hits do full damage; everything else is
// heavily reduced, so a stage is only held by creatures that hit its enemies x2.
// Exceptions: plain Normal enemies have no weakness worth the name and take full neutral damage,
// and Normal-type creatures are generalists whose neutral hits land harder.
export const NEUTRAL = .15, NEUTRAL_NORMAL = .4;
export function dmgMult(atk, defTypes) {
  const m = eff(atk, defTypes);
  if (m >= 2 || m === 0) return m;
  if (defTypes.length === 1 && defTypes[0] === 'normal') return m;
  return m * (atk === 'normal' ? NEUTRAL_NORMAL : NEUTRAL);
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

  // ----- second creature per type: different roles -----
  zippip: {
    names: ['Zippip', 'Voltwhirr', 'Thunderhum'], type: 'electric', cost: 110, unlock: 1, role: 'Rapid',
    dmg: 2.6, rate: 4.5, range: 2.2, atk: 'proj', fx: { pspd: 14 },
    blurb: 'Tiny spark bird. Very fast, tiny zaps.',
    a: [U('Static Wings', '+35% damage', s => { s.dmg *= 1.35; }),
      U('Twin Spark', 'Shoots 2 targets', s => { s.multi = Math.max(s.multi, 2); }),
      U('Hummingstorm', 'x2 damage, 3 targets', s => { s.dmg *= 2; s.multi = 3; })],
    b: [U('Overclock', '+35% attack speed', s => { s.rate *= 1.35; }),
      U('Jolt', '10% chance to paralyze', s => { s.root = { c: .1, d: .5 }; }),
      U('Lightspeed', 'x1.8 attack speed, +0.5 range', s => { s.rate *= 1.8; s.range += .5; })],
  },
  spritzel: {
    names: ['Spritzel', 'Jetarcher', 'Torrentine'], type: 'water', cost: 170, unlock: 2, role: 'Sniper', mode: 'strong',
    dmg: 40, rate: .35, range: 5.5, atk: 'snipe', fx: {},
    blurb: 'Archer fish. Huge range, one big hit on the strongest enemy.',
    a: [U('Focused Jet', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Pressure Point', '25% crits x2.5', s => { s.crit = { c: .25, m: 2.5 }; }),
      U('Torrent Lance', 'x2.2 damage, pierces 3', s => { s.dmg *= 2.2; s.pierce = 3; })],
    b: [U('Steady Aim', '+35% attack speed', s => { s.rate *= 1.35; }),
      U('Scope Eyes', 'Sees Ghosts, +1 range', s => { s.detect = true; s.range += 1; }),
      U('Rapid Volley', 'x1.8 attack speed', s => { s.rate *= 1.8; })],
  },
  hivlet: {
    names: ['Hivlet', 'Combster', 'Queenhive'], type: 'bug', cost: 140, unlock: 2, role: 'Multi-target',
    dmg: 5, rate: 1.2, range: 2.6, atk: 'proj', fx: { multi: 3 },
    blurb: 'A little hive. Sends bees at 3 enemies at once.',
    a: [U('Bigger Bees', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Swarm', '5 targets', s => { s.multi = 5; }),
      U('Royal Jelly', '8 targets, +50% damage', s => { s.multi = 8; s.dmg *= 1.5; })],
    b: [U('Busy Bees', '+35% attack speed', s => { s.rate *= 1.35; }),
      U('Sticky Honey', 'Slows 25%', s => { s.slow = { f: .25, d: 1.5 }; }),
      U('Stinger', 'Poison 6/s, stacks 3', s => { s.poison = { dps: 6, max: 3, d: 3 }; })],
  },
  snapvine: {
    names: ['Snapvine', 'Gulpetal', 'Verdantrap'], type: 'grass', cost: 150, unlock: 3, role: 'Control',
    dmg: 16, rate: .5, range: 1.8, atk: 'melee', fx: { root: { c: 1, d: 1.1 } },
    blurb: 'Flytrap. Short range, grabs and holds every enemy it bites.',
    a: [U('Long Stem', '+0.6 range', s => { s.range += .6; }),
      U('Double Bite', 'Bites 2 enemies', s => { s.multi = Math.max(s.multi, 2); }),
      U('Devour', 'x2.5 damage, holds 1.8s', s => { s.dmg *= 2.5; s.root = { c: 1, d: 1.8 }; })],
    b: [U('Quick Snap', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Digestive Acid', 'Cracks 3 armor', s => { s.shred = Math.max(s.shred, 3); }),
      U('Thorn Garden', 'Bites everything in range', s => { s.atk = 'pulse'; })],
  },
  flurrby: {
    names: ['Flurrby', 'Squallow', 'Whiteout'], type: 'ice', cost: 140, unlock: 3, role: 'Area control',
    dmg: 4, rate: .7, range: 2.0, atk: 'pulse', fx: { slow: { f: .4, d: 1.2 } },
    blurb: 'Snow cloud. Chills everything around it.',
    a: [U('Cold Front', '+0.5 range', s => { s.range += .5; }),
      U('Flash Freeze', '10% chance to freeze', s => { s.root = { c: .1, d: 1 }; }),
      U('Whiteout', 'Slows 60%, x2 damage', s => { s.slow = { f: .6, d: 1.5 }; s.dmg *= 2; })],
    b: [U('Sleet', '+60% damage', s => { s.dmg *= 1.6; }),
      U('Gusty', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Frostbite', 'Chilled enemies take +20% from all', s => { s.curse = { f: .2, d: 1.5 }; })],
  },
  hootle: {
    names: ['Hootle', 'Owlbright', 'Nocturnox'], type: 'normal', cost: 180, unlock: 4, role: 'Sniper + seer', mode: 'strong',
    dmg: 26, rate: .45, range: 5.0, atk: 'snipe', fx: { auraDetect: true },
    blurb: 'Night owl sniper. Every creature near it can see Ghosts (but Normal hits can\'t touch them).',
    a: [U('Talon Shot', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Hunter Eyes', '20% crits x3', s => { s.crit = { c: .2, m: 3 }; }),
      U('Moonstrike', 'x2.2 damage, ignores armor', s => { s.dmg *= 2.2; s.shred = 99; })],
    b: [U('Wide Gaze', '+1 range', s => { s.range += 1; }),
      U('Silent Wings', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Owl Council', 'Nearby creatures +15% damage', s => { s.auraDmg = Math.max(s.auraDmg, .15); })],
  },
  haunthat: {
    names: ['Haunthat', 'Hexbrim', 'Grimcrown'], type: 'ghost', cost: 150, unlock: 4, role: 'Debuff',
    dmg: 6, rate: .9, range: 2.8, atk: 'proj', fx: { detect: true, curse: { f: .25, d: 3 } },
    blurb: 'Haunted hat. Cursed enemies take +25% damage from everyone.',
    a: [U('Deep Curse', 'Curse +40%', s => { s.curse = { f: .4, d: 3 }; }),
      U('Curse Spread', 'Curses 3 enemies', s => { s.multi = Math.max(s.multi, 3); }),
      U('Doom Brim', 'Curse +60%, 5 targets', s => { s.curse = { f: .6, d: 4 }; s.multi = 5; })],
    b: [U('Spooky Reach', '+0.8 range', s => { s.range += .8; }),
      U('Dread', 'Slows 25%', s => { s.slow = { f: .25, d: 1.5 }; }),
      U('Grim Harvest', '+80% damage, kills +2 coins', s => { s.dmg *= 1.8; s.reap = 2; })],
  },
  kilnback: {
    names: ['Kilnback', 'Furnashell', 'Magmantle'], type: 'fire', cost: 180, unlock: 5, role: 'Area',
    dmg: 14, rate: .6, range: 2.0, atk: 'pulse', fx: { burn: { dps: 5, d: 2 } },
    blurb: 'Tortoise with a kiln shell. Flame rings burn everything nearby.',
    a: [U('Stoke', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Wide Flames', '+0.6 range', s => { s.range += .6; }),
      U('Eruption', 'x2.2 damage, burn 20/s', s => { s.dmg *= 2.2; s.burn = { dps: 20, d: 2.5 }; })],
    b: [U('Bellows', '+35% attack speed', s => { s.rate *= 1.35; }),
      U('Heat Wave', 'Slows 20%', s => { s.slow = { f: .2, d: 1 }; }),
      U('Forge Heart', 'x1.8 attack speed', s => { s.rate *= 1.8; })],
  },
  sporeball: {
    names: ['Sporeball', 'Fungloom', 'Mycolossus'], type: 'poison', cost: 160, unlock: 5, role: 'Area poison',
    dmg: 3, rate: .6, range: 2.3, atk: 'pulse', fx: { poison: { dps: 4, max: 4, d: 4 } },
    blurb: 'Puffball mushroom. Poison clouds stack on everything nearby.',
    a: [U('Thick Spores', '6 per stack', s => { s.poison.dps = 6; }),
      U('Spore Burst', '+0.6 range', s => { s.range += .6; }),
      U('Rot Bloom', '10 per stack, 6 stacks', s => { s.poison.dps = 10; s.poison.max = 6; })],
    b: [U('Puff Puff', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Choking Cloud', 'Slows 20%', s => { s.slow = { f: .2, d: 1.5 }; }),
      U('Decay', 'Poisoned enemies take +25% from all', s => { s.corrode = .25; })],
  },
  slingcrab: {
    names: ['Slingcrab', 'Boulderclaw', 'Quarrion'], type: 'rock', cost: 200, unlock: 6, role: 'Artillery', mode: 'first',
    dmg: 30, rate: .35, range: 4.5, atk: 'proj', fx: { splash: 1.4, pspd: 5, shred: 1 },
    blurb: 'Crab with a catapult claw. Long range, big slow splashes.',
    a: [U('Bigger Boulders', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Shrapnel', '+0.5 splash', s => { s.splash += .5; }),
      U('Landslide', 'x2.2 damage, stuns', s => { s.dmg *= 2.2; s.stun = .5; })],
    b: [U('Tension Spring', '+35% attack speed', s => { s.rate *= 1.35; }),
      U('Spotter', '+1 range', s => { s.range += 1; }),
      U('Barrage', 'Throws at 3 targets', s => { s.multi = Math.max(s.multi, 3); })],
  },
  rampram: {
    names: ['Rampram', 'Batterhorn', 'Siegehorn'], type: 'fighting', cost: 170, unlock: 6, role: 'Knockback',
    dmg: 20, rate: .6, range: 1.7, atk: 'melee', fx: { knock: { c: 1, d: 1.2 } },
    blurb: 'Ram that headbutts enemies back down the path.',
    a: [U('Hard Head', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Charge', 'Knocks back further', s => { s.knock = { c: 1, d: 2 }; }),
      U('Siege Ram', 'x2 damage, hits all in range', s => { s.dmg *= 2; s.atk = 'pulse'; })],
    b: [U('Stamina', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Daze', 'Stuns 0.6s', s => { s.stun = .6; }),
      U('Iron Horn', '+0.6 range, ignores armor', s => { s.range += .6; s.shred = 99; })],
  },
  spikadillo: {
    names: ['Spikadillo', 'Quillback', 'Terraspike'], type: 'ground', cost: 170, unlock: 6, role: 'Pierce',
    dmg: 18, rate: .7, range: 3.4, atk: 'beam', fx: { shred: 2 },
    blurb: 'Armadillo that fires spikes straight through rows of enemies.',
    a: [U('Sharp Quills', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Spike Spray', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Terra Spear', 'x2.2 damage', s => { s.dmg *= 2.2; })],
    b: [U('Long Quills', '+0.8 range', s => { s.range += .8; }),
      U('Barbed', 'Slows 25%', s => { s.slow = { f: .25, d: 1.2 }; }),
      U('Earth Rend', 'Cracks 6 armor, stuns', s => { s.shred = 6; s.stun = .3; })],
  },
  chronotl: {
    names: ['Chronotl', 'Hourlotl', 'Eternotl'], type: 'psychic', cost: 190, unlock: 7, role: 'Time support',
    dmg: 5, rate: .8, range: 2.6, atk: 'pulse', fx: { slow: { f: .3, d: 1 }, auraRate: .15 },
    blurb: 'Clockwork axolotl. Slows time for enemies, speeds it up for friends.',
    a: [U('Tick Tock', 'Slows 45%', s => { s.slow = { f: .45, d: 1.2 }; }),
      U('Rewind', '15% chance to send enemies back', s => { s.confuse = { c: .15, d: 2 }; }),
      U('Time Stop', '8% chance to freeze 2s', s => { s.root = { c: .08, d: 2 }; s.slow = { f: .55, d: 1.4 }; })],
    b: [U('Haste', 'Nearby creatures +25% speed', s => { s.auraRate = .25; }),
      U('Clairvoyance', 'Nearby creatures see Ghosts', s => { s.auraDetect = true; }),
      U('Golden Hour', 'Nearby: +40% speed, +15% damage', s => { s.auraRate = .4; s.auraDmg = Math.max(s.auraDmg, .15); })],
  },
  roarling: {
    names: ['Roarling', 'Thundroar', 'Calamaw'], type: 'dragon', cost: 230, unlock: 7, role: 'Area',
    dmg: 26, rate: .45, range: 2.3, atk: 'pulse', fx: {},
    blurb: 'Dragon pup whose roar hits everything around it.',
    a: [U('Big Lungs', '+40% damage', s => { s.dmg *= 1.4; }),
      U('Echo', '+0.6 range', s => { s.range += .6; }),
      U('Calamity Roar', 'x2.2 damage, stuns', s => { s.dmg *= 2.2; s.stun = .4; })],
    b: [U('Short Temper', '+40% attack speed', s => { s.rate *= 1.4; }),
      U('Intimidate', 'Roared enemies take +20% from all', s => { s.curse = { f: .2, d: 2 }; }),
      U('Rampage', 'x1.7 attack speed', s => { s.rate *= 1.7; })],
  },

  // ----- rare creatures: dropped by bosses (one per trainer). They use whichever of their two types hits harder. -----
  briarboar: {
    names: ['Briarboar', 'Thornhog', 'Brambleking'], type: 'grass', type2: 'poison', cost: 260, unlock: 99, rare: 'grovemaw', role: 'Rare · Pierce + poison',
    dmg: 16, rate: 1.0, range: 3.0, atk: 'proj', fx: { pierce: 3, poison: { dps: 5, max: 4, d: 3 } },
    blurb: 'Grass/Poison boar. Toxic thorns pierce and stack poison.',
    a: [U('Toxic Thorns', '+40% damage', s => { s.dmg *= 1.4; }), U('Thicket', 'Pierce 6', s => { s.pierce = 6; }), U('Bramble Crown', 'x2 damage, 10 per stack', s => { s.dmg *= 2; s.poison.dps = 10; })],
    b: [U('Charge', '+40% speed', s => { s.rate *= 1.4; }), U('Snare', 'Slows 30%', s => { s.slow = { f: .3, d: 1.5 }; }), U('Wild Hunt', '3 targets', s => { s.multi = 3; })],
  },
  crystalisk: {
    names: ['Crystalisk', 'Gemmaw', 'Diamandrake'], type: 'rock', type2: 'ice', cost: 280, unlock: 99, rare: 'stonejaw', role: 'Rare · Artillery + freeze',
    dmg: 28, rate: .55, range: 4.0, atk: 'proj', fx: { splash: 1.1, slow: { f: .35, d: 1.5 }, pspd: 6 },
    blurb: 'Rock/Ice lizard. Frozen crystal shells that splash and chill.',
    a: [U('Hard Gems', '+40% damage', s => { s.dmg *= 1.4; }), U('Shatter', '+0.5 splash', s => { s.splash += .5; }), U('Diamond Storm', 'x2.2 damage, 15% freeze', s => { s.dmg *= 2.2; s.root = { c: .15, d: 1 }; })],
    b: [U('Quick Cut', '+40% speed', s => { s.rate *= 1.4; }), U('Prism Sight', 'Sees Ghosts, +1 range', s => { s.detect = true; s.range += 1; }), U('Twin Gems', '2 targets', s => { s.multi = 2; })],
  },
  aurorray: {
    names: ['Aurorray', 'Glimmanta', 'Borealis'], type: 'ice', type2: 'flying', cost: 280, unlock: 99, rare: 'glacius', role: 'Rare · Sniper + chill', mode: 'strong',
    dmg: 45, rate: .4, range: 5.5, atk: 'snipe', fx: { slow: { f: .5, d: 2 } },
    blurb: 'Ice/Flying manta of the northern lights. Long-range freezing shots.',
    a: [U('Polar Beam', '+40% damage', s => { s.dmg *= 1.4; }), U('Glint', '25% crits x2.5', s => { s.crit = { c: .25, m: 2.5 }; }), U('Aurora', 'x2.2 damage, pierce 4', s => { s.dmg *= 2.2; s.pierce = 4; })],
    b: [U('Glide', '+40% speed', s => { s.rate *= 1.4; }), U('Sky Sight', 'Sees Ghosts', s => { s.detect = true; }), U('Snowfall', 'x1.8 speed', s => { s.rate *= 1.8; })],
  },
  wraithorn: {
    names: ['Wraithorn', 'Specterlord', 'Eidolance'], type: 'ghost', type2: 'psychic', cost: 300, unlock: 99, rare: 'hollowking', role: 'Rare · Seer support',
    dmg: 18, rate: .9, range: 3.2, atk: 'proj', fx: { detect: true, auraDetect: true, curse: { f: .2, d: 3 }, multi: 2 },
    blurb: 'Ghost/Psychic knight. Gives Ghost-sight to everyone near it and curses foes.',
    a: [U('Soul Lance', '+40% damage', s => { s.dmg *= 1.4; }), U('Phantom Host', '4 targets', s => { s.multi = 4; }), U('Eidolon', 'x2 damage, curse +40%', s => { s.dmg *= 2; s.curse = { f: .4, d: 3 }; })],
    b: [U('Banner', 'Nearby +20% damage', s => { s.auraDmg = .2; }), U('Dread Aura', 'Slows 30%', s => { s.slow = { f: .3, d: 1.5 }; }), U('Spirit Legion', 'Nearby +30% speed', s => { s.auraRate = .3; })],
  },
  prismite: {
    names: ['Prismite', 'Spectrafly', 'Lumidragon'], type: 'dragon', type2: 'electric', cost: 320, unlock: 99, rare: 'prismalith', role: 'Rare · Chain',
    dmg: 24, rate: .8, range: 3.2, atk: 'chain', fx: { chain: 4 },
    blurb: 'Dragon/Electric dragonfly. Prismatic lightning jumps between enemies.',
    a: [U('Refract', '+40% damage', s => { s.dmg *= 1.4; }), U('Spectrum', 'Jumps to 7', s => { s.chain = 7; }), U('White Light', 'x2.2 damage', s => { s.dmg *= 2.2; })],
    b: [U('Shimmer', '+40% speed', s => { s.rate *= 1.4; }), U('Dazzle', '20% paralyze', s => { s.root = { c: .2, d: .7 }; }), U('Overload', 'x1.7 speed, +0.6 range', s => { s.rate *= 1.7; s.range += .6; })],
  },
  cinderhorn: {
    names: ['Cinderhorn', 'Obsidrhino', 'Volcanox'], type: 'fire', type2: 'rock', cost: 320, unlock: 99, rare: 'magmaw', role: 'Rare · Area + knockback',
    dmg: 34, rate: .55, range: 2.2, atk: 'pulse', fx: { burn: { dps: 8, d: 2 }, knock: { c: .4, d: .8 } },
    blurb: 'Fire/Rock rhino. Stomps the ground in burning shockwaves.',
    a: [U('Molten Hide', '+40% damage', s => { s.dmg *= 1.4; }), U('Lava Stomp', 'Stuns', s => { s.stun = .4; }), U('Cataclysm', 'x2.2 damage, burn 24/s', s => { s.dmg *= 2.2; s.burn = { dps: 24, d: 2 }; })],
    b: [U('Rumble', '+40% speed', s => { s.rate *= 1.4; }), U('Wide Quake', '+0.7 range', s => { s.range += .7; }), U('Obsidian', 'Ignores armor', s => { s.shred = 99; })],
  },
  tempestag: {
    names: ['Tempestag', 'Stormbuck', 'Skyhart'], type: 'electric', type2: 'flying', cost: 320, unlock: 99, rare: 'stormcaller', role: 'Rare · Long chain',
    dmg: 22, rate: .9, range: 4.2, atk: 'chain', fx: { chain: 3, antiair: 1.5 },
    blurb: 'Electric/Flying stag. Storm antlers call long chains of lightning.',
    a: [U('Antler Arc', '+40% damage', s => { s.dmg *= 1.4; }), U('Forked Bolt', 'Jumps to 6', s => { s.chain = 6; }), U('Sky Judgement', 'x2.2 damage', s => { s.dmg *= 2.2; })],
    b: [U('Gallop', '+40% speed', s => { s.rate *= 1.4; }), U('Thunderclap', '20% paralyze', s => { s.root = { c: .2, d: .7 }; }), U('Storm Crown', 'x1.7 speed', s => { s.rate *= 1.7; })],
  },

  // ----- mythic creatures: earned by clearing a level without losing a single life (in this order) -----
  luckit: {
    names: ['Luckit', 'Fortunyan', 'Jackpaw'], type: 'normal', cost: 200, unlock: 99, rare: 'flawless', role: 'Mythic · Economy',
    dmg: 10, rate: 1.2, range: 2.8, atk: 'proj', fx: { bounty: 40, auraDmg: .1, reap: 1 },
    blurb: 'Golden lucky cat. +40 coins each wave for its trainer, +1 coin per KO for everyone.',
    a: [U('Lucky Streak', '+60 coins/wave', s => { s.bounty += 60; }), U('Golden Paw', 'KOs +2 more coins', s => { s.reap += 2; }), U('Jackpot', '+150 coins/wave', s => { s.bounty += 150; })],
    b: [U('Charm', 'Nearby +20% damage', s => { s.auraDmg = .2; }), U('Beckon', 'Nearby +25% speed', s => { s.auraRate = .25; }), U('Fortune Aura', 'Nearby +35% dmg & speed', s => { s.auraDmg = .35; s.auraRate = .35; })],
  },
  starmote: {
    names: ['Starmote', 'Nebulynx', 'Cosmeon'], type: 'psychic', type2: 'dragon', cost: 300, unlock: 99, rare: 'flawless', role: 'Mythic · Star sniper', mode: 'strong',
    dmg: 60, rate: .45, range: 6.0, atk: 'snipe', fx: { detect: true, splash: .8 },
    blurb: 'Psychic/Dragon star spirit. Falling-star shots from across the map.',
    a: [U('Stardust', '+40% damage', s => { s.dmg *= 1.4; }), U('Comet', '+0.6 splash', s => { s.splash += .6; }), U('Supernova', 'x2.5 damage', s => { s.dmg *= 2.5; })],
    b: [U('Orbit', '+40% speed', s => { s.rate *= 1.4; }), U('Gravity', 'Slows 35%', s => { s.slow = { f: .35, d: 1.5 }; }), U('Meteor Shower', '3 targets', s => { s.multi = 3; })],
  },
  eclipsa: {
    names: ['Eclipsa', 'Umbrasol', 'Totality'], type: 'ghost', type2: 'fire', cost: 320, unlock: 99, rare: 'flawless', role: 'Mythic · Eclipse area',
    dmg: 30, rate: .6, range: 2.8, atk: 'pulse', fx: { detect: true, burn: { dps: 10, d: 2 }, curse: { f: .2, d: 2 } },
    blurb: 'Ghost/Fire eclipse spirit. Waves of black fire curse and burn everything near it.',
    a: [U('Corona', '+40% damage', s => { s.dmg *= 1.4; }), U('Penumbra', '+0.6 range', s => { s.range += .6; }), U('Totality', 'x2.2 damage, burn 30/s', s => { s.dmg *= 2.2; s.burn = { dps: 30, d: 2 }; })],
    b: [U('Dark Sun', '+40% speed', s => { s.rate *= 1.4; }), U('Umbra', 'Slows 30%', s => { s.slow = { f: .3, d: 1.2 }; }), U('Night Fall', 'Curse +45%', s => { s.curse = { f: .45, d: 3 }; })],
  },
};
// ----- later-band creatures (2 per type), built from attack kits so each band brings fresh counters -----
// kit: base attack + upgrade paths; band 3 creatures hit 1.3x and band 4 1.7x harder than early ones at the same level.
const KIT = {
  bolt: { atk: 'proj', dmg: 11, rate: 1.0, range: 3.0, role: 'Multi-shot',
    a: [U('Sharpen', '+40% damage', s => { s.dmg *= 1.4; }), U('Double Shot', 'Shoots 2 targets', s => { s.multi = Math.max(s.multi, 2); }), U('Barrage', 'Shoots 4 targets, +50% damage', s => { s.multi = 4; s.dmg *= 1.5; })],
    b: [U('Far Sight', '+0.7 range', s => { s.range += .7; }), U('Quick Draw', '+40% attack speed', s => { s.rate *= 1.4; }), U('Deadeye', '25% crits x2.5', s => { s.crit = { c: .25, m: 2.5 }; })] },
  burst: { atk: 'proj', dmg: 15, rate: .7, range: 2.7, role: 'Splash', fx: { splash: .9 },
    a: [U('Heavy Load', '+40% damage', s => { s.dmg *= 1.4; }), U('Wide Blast', '+0.5 splash radius', s => { s.splash += .5; }), U('Cataclysm', 'x2 damage, stuns', s => { s.dmg *= 2; s.stun = .35; })],
    b: [U('Lob', '+0.6 range', s => { s.range += .6; }), U('Reload', '+45% attack speed', s => { s.rate *= 1.45; }), U('Cluster', 'Throws at 3 targets', s => { s.multi = Math.max(s.multi, 3); })] },
  arc: { atk: 'chain', dmg: 10, rate: 1.0, range: 2.8, role: 'Chain', fx: { chain: 3 },
    a: [U('Surge', '+35% damage', s => { s.dmg *= 1.35; }), U('Fork', 'Jumps to 5 enemies', s => { s.chain = 5; }), U('Overload', 'Jumps to 8, +60% damage', s => { s.chain = 8; s.dmg *= 1.6; })],
    b: [U('Reach', '+0.6 range', s => { s.range += .6; }), U('Pulse Rate', '+40% attack speed', s => { s.rate *= 1.4; }), U('Lockdown', '20% chance to stun', s => { s.root = { c: .2, d: .7 }; })] },
  lance: { atk: 'proj', dmg: 13, rate: .9, range: 3.2, role: 'Pierce', fx: { pierce: 3 },
    a: [U('Long Tip', 'Pierce 5, +20% damage', s => { s.pierce = 5; s.dmg *= 1.2; }), U('Twin Lance', 'Shoots 2 targets', s => { s.multi = Math.max(s.multi, 2); }), U('Skewer', 'Pierce 9, x2 damage', s => { s.pierce = 9; s.dmg *= 2; })],
    b: [U('Steady', '+0.7 range', s => { s.range += .7; }), U('Thrust', '+40% attack speed', s => { s.rate *= 1.4; }), U('Armor Break', '+40% damage, ignores armor', s => { s.dmg *= 1.4; s.shred = 99; })] },
  quake: { atk: 'pulse', dmg: 15, rate: .6, range: 2.2, role: 'Area',
    a: [U('Stomp', '+40% damage', s => { s.dmg *= 1.4; }), U('Shockwave', '+0.6 range', s => { s.range += .6; }), U('Upheaval', 'x2.2 damage, stuns', s => { s.dmg *= 2.2; s.stun = .4; })],
    b: [U('Tempo', '+40% attack speed', s => { s.rate *= 1.4; }), U('Daze', 'Slows 25%', s => { s.slow = { f: .25, d: 1.2 }; }), U('Frenzy', 'x1.7 attack speed', s => { s.rate *= 1.7; })] },
  brawl: { atk: 'melee', dmg: 28, rate: .8, range: 1.9, role: 'Melee', fx: { crit: { c: .12, m: 2 } },
    a: [U('Focus', '25% crits', s => { s.crit.c = .25; }), U('Flurry', '+50% attack speed', s => { s.rate *= 1.5; }), U('Finisher', 'x2 damage, stuns', s => { s.dmg *= 2; s.stun = .5; })],
    b: [U('Lunge', '+0.6 range', s => { s.range += .6; }), U('Power Up', '+40% damage, ignores armor', s => { s.dmg *= 1.4; s.shred = 99; }), U('Sweep', 'x1.6 damage, hits 2', s => { s.dmg *= 1.6; s.multi = Math.max(s.multi, 2); })] },
  snipe: { atk: 'snipe', dmg: 44, rate: .45, range: 5.5, role: 'Sniper', mode: 'strong',
    a: [U('Scope', '+40% damage', s => { s.dmg *= 1.4; }), U('Pinpoint', '30% crits x2.5', s => { s.crit = { c: .3, m: 2.5 }; }), U('One Shot', 'x2.5 damage', s => { s.dmg *= 2.5; })],
    b: [U('Bolt Action', '+40% attack speed', s => { s.rate *= 1.4; }), U('Watcher', 'Can see Ghosts', s => { s.detect = true; }), U('Volley', 'Shoots 3 targets', s => { s.multi = 3; })] },
  aura: { atk: 'proj', dmg: 7, rate: 1.1, range: 2.7, role: 'Support', fx: { auraRate: .15, auraDmg: .1 },
    a: [U('Anthem', 'Nearby +25% damage', s => { s.auraDmg = .25; }), U('Insight', 'Nearby creatures see Ghosts', s => { s.auraDetect = true; }), U('Encore', 'Nearby +40% damage', s => { s.auraDmg = .4; })],
    b: [U('Tempo', 'Nearby +25% speed', s => { s.auraRate = .25; }), U('Wide Stage', '+0.8 range', s => { s.range += .8; }), U('Crescendo', 'Nearby +45% speed', s => { s.auraRate = .45; })] },
};
// [key, names, type, kit, band, extra fx, art, blurb]
const ROSTER2 = [
  ['lullabun', ['Lullabun', 'Hymnhare', 'Choirlop'], 'normal', 'aura', 3, {}, { body: 'quad', c: '#d8c8b0', a: '#f0a0c0', f: ['ears'] }, 'Singing rabbit. Lifts the damage and speed of creatures around it.'],
  ['gazelune', ['Gazelune', 'Moonbuck', 'Lunantler'], 'normal', 'snipe', 4, { curse: { f: .2, d: 2 } }, { body: 'quad', c: '#e8e0d0', a: '#c0b8ff', f: ['horns', 'halo'] }, 'Moonlit antelope. Its marked targets take +20% from everyone.'],
  ['cindermole', ['Cindermole', 'Ashburrow', 'Calderon'], 'fire', 'quake', 3, { burn: { dps: 5, d: 2 } }, { body: 'blob', c: '#7a4a3a', a: '#ff8030', f: ['flame', 'claws'] }, 'Mole of hot ash. Eruptions burn everything around it.'],
  ['solaroo', ['Solaroo', 'Blazeroo', 'Helioroo'], 'fire', 'lance', 4, { burn: { dps: 6, d: 2 } }, { body: 'biped', c: '#f09040', a: '#ffe060', f: ['flame', 'tail'] }, 'Sun kangaroo. Piercing solar spears that burn.'],
  ['drizzlet', ['Drizzlet', 'Monsoowl', 'Typhoonix'], 'water', 'burst', 3, {}, { body: 'bird', c: '#5888e0', a: '#c8e0ff', f: ['crest'] }, 'Rain owl. Drops bursting water bombs.'],
  ['narwhelp', ['Narwhelp', 'Tuskwhal', 'Narwharok'], 'water', 'lance', 4, {}, { body: 'fish', c: '#4a70c8', a: '#e8f0ff', f: ['tusk', 'fin'] }, 'Narwhal calf. Its tusk shot pierces a whole line.'],
  ['mossling', ['Mossling', 'Mossquatch', 'Grovewarden'], 'grass', 'brawl', 3, { root: { c: .12, d: .8 } }, { body: 'biped', c: '#5a8a3a', a: '#a8e070', f: ['leaf', 'claws'] }, 'Mossy brute. Heavy blows that root enemies.'],
  ['pollenix', ['Pollenix', 'Bloomfang', 'Floraptor'], 'grass', 'burst', 4, { slow: { f: .2, d: 1 } }, { body: 'biped', c: '#78b848', a: '#ff80b0', f: ['leaf', 'tail'] }, 'Flower raptor. Pollen bombs that slow.'],
  ['sparkhog', ['Sparkhog', 'Voltusk', 'Fulminarch'], 'electric', 'burst', 3, {}, { body: 'quad', c: '#e8c030', a: '#fff6a0', f: ['spikes', 'tusk'] }, 'Static hedgehog. Shoots crackling ball lightning.'],
  ['coilkit', ['Coilkit', 'Dynamew', 'Gigawatt'], 'electric', 'arc', 4, {}, { body: 'quad', c: '#f0d040', a: '#5070ff', f: ['ears', 'tail'] }, 'Coil-tailed cat. Lightning leaps through whole crowds.'],
  ['glacub', ['Glacub', 'Floebear', 'Permafang'], 'ice', 'brawl', 3, { slow: { f: .25, d: 1 } }, { body: 'quad', c: '#d8f0ff', a: '#80c8f0', f: ['ears', 'crystal'] }, 'Ice bear cub. Freezing paws slow what they hit.'],
  ['shardwing', ['Shardwing', 'Icicrane', 'Glaciheron'], 'ice', 'snipe', 4, { slow: { f: .3, d: 1 } }, { body: 'bird', c: '#b8e8f8', a: '#6898e0', f: ['crest', 'crystal'] }, 'Crystal heron. Ice spears from across the map.'],
  ['dojowl', ['Dojowl', 'Karatowl', 'Senseiowl'], 'fighting', 'bolt', 3, {}, { body: 'bird', c: '#c86040', a: '#f8f0e0', f: ['crest'] }, 'Martial owl. Rapid palm strikes at several foes.'],
  ['grapplion', ['Grapplion', 'Suplexion', 'Titanmane'], 'fighting', 'brawl', 4, {}, { body: 'biped', c: '#c07038', a: '#f0c060', f: ['mane', 'claws'] }, 'Wrestling lion. The hardest hitter up close.'],
  ['sludgeling', ['Sludgeling', 'Bogmonger', 'Miasmaw'], 'poison', 'quake', 3, { poison: { dps: 5, max: 4, d: 3 } }, { body: 'blob', c: '#9058b0', a: '#c8f060', f: ['drip'] }, 'Bog slime. Toxic bursts poison everything near it.'],
  ['viperlash', ['Viperlash', 'Venomamba', 'Basilisque'], 'poison', 'lance', 4, { poison: { dps: 6, max: 4, d: 3 } }, { body: 'serpent', c: '#8a48a8', a: '#e0f070', f: ['hood'] }, 'Hooded viper. Venom darts pierce and poison.'],
  ['dunemite', ['Dunemite', 'Sandsphinx', 'Dunelord'], 'ground', 'burst', 3, {}, { body: 'quad', c: '#d8b870', a: '#a07838', f: ['ears', 'tail'] }, 'Sand cat. Hurls bursting sandstones.'],
  ['fissurat', ['Fissurat', 'Riftmole', 'Tectonix'], 'ground', 'quake', 4, {}, { body: 'blob', c: '#a08048', a: '#e0c080', f: ['claws', 'spikes'] }, 'Digger that splits the earth under whole waves.'],
  ['zephawk', ['Zephawk', 'Galecrest', 'Cyclonix'], 'flying', 'bolt', 3, { antiair: 1.5 }, { body: 'bird', c: '#a0b8e8', a: '#ffffff', f: ['crest'] }, 'Wind hawk. Fast feathers at several targets, x1.5 vs flyers.'],
  ['puffloat', ['Puffloat', 'Skywhale', 'Stratowhal'], 'flying', 'burst', 4, {}, { body: 'fish', c: '#b0c8f0', a: '#f0f8ff', f: ['fin', 'wings'] }, 'Cloud whale. Drops storm bursts from above.'],
  ['oraclette', ['Oraclette', 'Augurine', 'Prophetra'], 'psychic', 'arc', 3, { detect: true }, { body: 'blob', c: '#f070b0', a: '#ffd0f0', f: ['halo', 'ears'] }, 'Seer sprite. Mind sparks jump between enemies. Sees Ghosts.'],
  ['dreamoth', ['Dreamoth', 'Somnimoth', 'Reverimoth'], 'psychic', 'quake', 4, { confuse: { c: .1, d: 1.5 } }, { body: 'bug', c: '#d080e0', a: '#ffe0ff', f: ['wings'] }, 'Dream moth. Psychic waves that can send enemies back.'],
  ['mantiddle', ['Mantiddle', 'Scythid', 'Reaperid'], 'bug', 'brawl', 3, {}, { body: 'bug', c: '#98c040', a: '#e0f0a0', f: ['blades'] }, 'Scythe mantis. Lightning-fast slashes up close.'],
  ['silkspin', ['Silkspin', 'Loomweaver', 'Arachnarch'], 'bug', 'burst', 4, { slow: { f: .25, d: 1.2 } }, { body: 'bug', c: '#a8a050', a: '#f8f8f0', f: ['legs'] }, 'Weaver spider. Web bombs that slow a crowd.'],
  ['geodling', ['Geodling', 'Druseback', 'Amethyrex'], 'rock', 'lance', 3, { shred: 2 }, { body: 'quad', c: '#9a8a70', a: '#b080e0', f: ['crystal'] }, 'Geode beast. Crystal shards pierce and crack armor.'],
  ['basaltaur', ['Basaltaur', 'Obelisaur', 'Monolisaur'], 'rock', 'quake', 4, {}, { body: 'biped', c: '#686058', a: '#ff9050', f: ['spikes', 'tail'] }, 'Basalt dinosaur. Each stomp shakes everything nearby.'],
  ['mournling', ['Mournling', 'Dirgeling', 'Requiemaw'], 'ghost', 'arc', 3, { detect: true }, { body: 'ghost', c: '#7060a8', a: '#c0f0ff', f: ['halo'] }, 'Lantern ghost. Soul sparks jump between enemies. Sees Ghosts.'],
  ['shroudle', ['Shroudle', 'Veilwraith', 'Banshroud'], 'ghost', 'burst', 4, { detect: true, curse: { f: .15, d: 2 } }, { body: 'ghost', c: '#5a4a88', a: '#e080ff', f: ['hood'] }, 'Veiled wraith. Hexed blasts; sees Ghosts.'],
  ['drakeling', ['Drakeling', 'Wyvernox', 'Dracoreign'], 'dragon', 'lance', 3, {}, { body: 'biped', c: '#7058d0', a: '#f0c040', f: ['wings', 'horns', 'tail'] }, 'Young wyvern. Dragon spears pierce a line.'],
  ['hydrask', ['Hydrask', 'Tridrake', 'Hydragon'], 'dragon', 'burst', 4, {}, { body: 'serpent', c: '#5a48b8', a: '#80e0c0', f: ['horns', 'heads'] }, 'Many-headed drake. Dragonfire bursts.'],
];
for (const [k, names, type, kitName, band, fx, art, blurb] of ROSTER2) {
  const K = KIT[kitName], m = band === 4 ? 1.7 : 1.3;
  SPECIES[k] = {
    names, type, cost: Math.round((kitName === 'snipe' ? 190 : 160) * (band === 4 ? 1.25 : 1) / 10) * 10, unlock: 99, role: K.role, mode: K.mode,
    dmg: Math.round(K.dmg * m), rate: K.rate, range: K.range, atk: K.atk, fx: { ...(K.fx || {}), ...fx }, blurb, art, band, a: K.a, b: K.b,
  };
}
// role labels for the first fifteen (the rest set role above)
Object.assign(SPECIES.plumpkit, { role: 'Support' }); Object.assign(SPECIES.wickit, { role: 'Burn' });
Object.assign(SPECIES.tidepup, { role: 'Splash' }); Object.assign(SPECIES.thornut, { role: 'Pierce' });
Object.assign(SPECIES.ampule, { role: 'Chain' }); Object.assign(SPECIES.pebblin, { role: 'Splash + armor crack' });
Object.assign(SPECIES.beetlet, { role: 'Rapid' }); Object.assign(SPECIES.kitefin, { role: 'Long range anti-air' });
Object.assign(SPECIES.frostbun, { role: 'Slow' }); Object.assign(SPECIES.knuckub, { role: 'Melee' });
Object.assign(SPECIES.toxitad, { role: 'Poison' }); Object.assign(SPECIES.mindle, { role: 'Seer + confuse' });
Object.assign(SPECIES.moundle, { role: 'Area quake' }); Object.assign(SPECIES.wispurr, { role: 'Seer' });
Object.assign(SPECIES.wyrmlet, { role: 'Beam' });
export const SPECIES_ORDER = Object.keys(SPECIES);
export const MYTHIC_ORDER = ['luckit', 'starmote', 'eclipsa'];
export const rangeClass = r => r < 2.2 ? 'short' : r < 3.1 ? 'medium' : r < 4.6 ? 'long' : 'very long';

// ---------- campaign progression ----------
// Tier sets a creature's level cap and diamond price. req = stages you must have cleared to buy it.
// Low tiers cap early, so starters fall behind later stages and you train newer creatures.
export const TIER = {
  1: { cap: 15, price: 25, name: "Band I" }, 2: { cap: 25, price: 80, name: "Band II" }, 3: { cap: 35, price: 220, name: "Band III" },
  4: { cap: 45, price: 450, name: "Band IV" }, R: { cap: 30, price: 300, name: "Rare" }, M: { cap: 48, price: 600, name: "Mythic" },
};
// Four bands of about 15 stages: each band has a counter for every type, and caps run out about 15 stages after the band opens.
const TIER_OF = {
  plumpkit: [1, 0], wickit: [1, 0], tidepup: [1, 0], thornut: [1, 0], ampule: [1, 0], pebblin: [1, 1],
  beetlet: [1, 2], zippip: [1, 2], moundle: [1, 2], kitefin: [1, 3], knuckub: [1, 3], haunthat: [1, 3], frostbun: [1, 4], toxitad: [1, 5], mindle: [1, 6], wyrmlet: [1, 8],
  spritzel: [2, 8], snapvine: [2, 8], wispurr: [2, 9], flurrby: [2, 9], hootle: [2, 10], kilnback: [2, 10], slingcrab: [2, 9], hivlet: [2, 11],
  rampram: [2, 10], sporeball: [2, 12], spikadillo: [2, 10], chronotl: [2, 13], roarling: [2, 13],
  luckit: ["M", 35], starmote: ["M", 45], eclipsa: ["M", 52],
};
{ let i = 0; for (const [k, S] of Object.entries(SPECIES)) if (S.band) TIER_OF[k] = [S.band, S.band === 3 ? 27 + (i++ % 15) * .5 | 0 : 41 + (i++ % 15) * .5 | 0]; }
export const STARTERS = ['wickit', 'tidepup', 'thornut'];
export const START_DIAMONDS = 40;
export const newProfile = () => ({ d: START_DIAMONDS, own: Object.fromEntries(STARTERS.map(s => [s, { lvl: 1, xp: 0 }])), load: STARTERS.slice(), best: 0 });
for (const [k, S] of Object.entries(SPECIES)) {
  const [tier, req] = TIER_OF[k] || ['R', 0];
  Object.assign(S, { tier, req, cap: TIER[tier].cap, price: TIER[tier].price });
  if (tier === 'R') S.cost = Math.round(S.cost * 1.5 / 10) * 10;   // rares cost more coins in a level
  if (tier === 'M') S.cost = Math.round(S.cost * 2 / 10) * 10;     // mythics even more
}
export const maxLvl = sp => SPECIES[sp].cap;
export const upCost = (sp, tier) => Math.round(SPECIES[sp].cost * [0.8, 1.8, 4.5][tier] / 5) * 5;
export const LENS_COST = 120;
// XP to go from lv to lv+1. It grows at the pace of enemy HP: a few levels per stage early, under one per stage late.
export const XP_K = 316, XP_GROW = 1.109;
export const xpNeed = lv => Math.round(XP_K * Math.pow(XP_GROW, lv));
export const catchUp = gap => Math.min(4, 1 + .25 * Math.max(0, gap));
export const EVO = [6, 14];
export const stageOf = lv => lv >= EVO[1] ? 3 : lv >= EVO[0] ? 2 : 1;
export const LVL_DMG = 1.09; // damage multiplier per level
// Loadout: how many creature kinds each trainer brings into a stage, and the limits on special kinds.
export const slotsFor = li => Math.min(8, 3 + Math.floor(li / 6));
export const isSniper = sp => SPECIES[sp].atk === 'snipe';
export const isSupport = sp => /support/i.test(SPECIES[sp].role || '') || !!SPECIES[sp].fx.auraRate;
export const isSpecial = sp => SPECIES[sp].tier === 'R' || SPECIES[sp].tier === 'M';
export function loadoutProblem(list, sp, li) {
  if (list.length >= slotsFor(li)) return `Only ${slotsFor(li)} creatures on this stage`;
  if (isSpecial(sp) && list.some(isSpecial)) return 'Only 1 rare or mythic per trainer';
  if (isSniper(sp) && list.some(isSniper)) return 'Only 1 sniper per trainer';
  if (isSupport(sp) && list.some(isSupport)) return 'Only 1 support per trainer';
  return '';
}

// Full stat block for a tower (before auras from neighbours).
export function baseStats(t) {
  const sp = SPECIES[t.sp];
  const s = {
    type: sp.type, type2: sp.type2 || null, pspd: 9, curse: null, atk: sp.atk, dmg: sp.dmg, rate: sp.rate, range: sp.range,
    splash: 0, pierce: 1, multi: 1, chain: 0, burn: null, poison: null, slow: null, root: null, stun: 0,
    knock: null, crit: null, shred: 0, detect: false, auraRate: 0, auraDmg: 0, auraDetect: false, bounty: 0,
    antiair: 1, noAir: false, confuse: null, tsunami: 0, future: 0, corrode: 0, hex: 0, reap: 0,
  };
  const fx = JSON.parse(JSON.stringify(sp.fx)); Object.assign(s, fx);
  for (let i = 0; i < t.a; i++) sp.a[i].f(s);
  for (let i = 0; i < t.b; i++) sp.b[i].f(s);
  const L = t.lvl - 1, lf = Math.pow(LVL_DMG, L);
  s.dmg *= lf; s.rate *= 1 + 0.01 * Math.min(L, 30);
  const st = stageOf(t.lvl);
  if (st >= 2) { s.dmg *= 1.25; s.range += .3; }
  if (st >= 3) { s.dmg *= 1.25; s.range += .3; }
  const f = lf * (st >= 2 ? 1.25 : 1) * (st >= 3 ? 1.25 : 1);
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
  grovemaw: { name: 'Grovemaw', types: ['grass'], hp: 9.5, spd: .55, art: 'sprout', regen: .004, lives: 20, reward: 120,
    desc: 'Regrows 0.4% HP per second.' },
  stonejaw: { name: 'Stonejaw', types: ['rock', 'ground'], hp: 20.8, spd: .5, art: 'golem', armor: 6, lives: 20, reward: 150,
    desc: 'Rock/Ground. Heavy armor. Water and Grass hit it x4.' },
  glacius: { name: 'Glacius', types: ['ice', 'flying'], hp: 12.5, spd: .6, art: 'bird', air: true, noSlow: true, freezeTowers: 7, lives: 20, reward: 180,
    desc: 'Ice/Flying. Every 7s it freezes creatures near it. Rock hits it x4.' },
  hollowking: { name: 'Hollow King', types: ['ghost', 'poison'], hp: 8.5, spd: .5, art: 'spirit', hidden: true, summon: 6, lives: 20, reward: 200,
    desc: 'Ghost/Poison. Invisible without Ghost-sight. Summons wisps.' },
  prismalith: { name: 'Prismalith', types: ['dragon'], hp: 12.1, spd: .45, art: 'fish', shift: ['fire', 'water', 'grass', 'electric', 'dragon'], lives: 20, reward: 300,
    desc: 'Changes type every 20% HP: Fire, Water, Grass, Electric, then Dragon.' },
  magmaw: { name: 'Magmaw', types: ['fire', 'ground'], hp: 5.6, spd: .5, art: 'golem', armor: 4, noSlow: true, freezeTowers: 8, lives: 20, reward: 320,
    desc: 'Fire/Ground. Armored. Every 8s it erupts and stuns nearby creatures. Water hits it x4.' },
  stormcaller: { name: 'Stormcaller', types: ['electric', 'flying'], hp: 4.4, spd: .7, art: 'bird', air: true, shield: 8, lives: 20, reward: 340,
    desc: 'Electric/Flying. Every 8s it raises a 2s shield that blocks all damage. Ice and Rock hit it x2.' },
  chimerex: { name: 'Chimerex', types: ['normal', 'dragon'], hp: 6.5, spd: .45, art: 'critter', split: ['chimflare', 'chimtide', 'chimbloom'], lives: 20, reward: 400,
    desc: 'Normal/Dragon. When beaten it splits into three heads: Fire, Water and Grass.' },
  chimflare: { name: 'Flare Head', types: ['fire'], hp: 5, spd: .7, art: 'critter', lives: 20, reward: 100, mini: true, desc: '' },
  chimtide: { name: 'Tide Head', types: ['water'], hp: 5, spd: .7, art: 'fish', lives: 20, reward: 100, mini: true, desc: '' },
  chimbloom: { name: 'Bloom Head', types: ['grass'], hp: 5, spd: .7, art: 'sprout', lives: 20, reward: 100, mini: true, desc: '' },
};
// bosses scale with the stage: hp is a multiple of the stage's enemy HP
export const BOSS_HP = .4;
for (const B of Object.values(BOSSES)) B.hp *= BOSS_HP;

// ---------- levels ----------
// Grid is 22 x 13 tiles. Path = waypoints (axis aligned). Waves: groups of [type|boss, count, gap seconds, delay].
export const COLS = 22, ROWS = 13; // default map size; levels may set size: [cols, rows]
const g = (k, n, gap = .8, at = 0) => ({ k, n, gap, at });
const LAYOUTS = [
  {
    name: 'Sunny Meadow', theme: 'meadow', base: 32, start: 260, unlocks: ['plumpkit', 'wickit', 'tidepup', 'thornut', 'ampule'],
    size: [16, 10], path: [[-1, 1], [13, 1], [13, 5], [2, 5], [2, 8], [16, 8]],
    water: [[5, 2, 2, 2]], trees: .07,
    waves: [
      [g('normal', 8, 1.1)],
      [g('grass', 10, 1.0)],
      [g('water', 10, 1.0)],
      [g('fire', 8, .9), g('normal', 6, .9, 4)],
      [g('grass', 8, .8), g('water', 8, .8, 3)],
      [g('fire', 10, .7)],
      [g('fire', 10, .7), g('water', 8, .8, 4)],
      [g('grovemaw', 1, 1), g('grass', 12, .8, 2)],
    ],
  },
  {
    name: 'Rocky Pass', theme: 'rocky', base: 150, start: 300, unlocks: ['pebblin', 'beetlet', 'kitefin'],
    size: [18, 11], path: [[3, -1], [3, 8], [14, 8], [14, 2], [7, 2], [7, 5], [18, 5]],
    water: [[9, 9, 3, 2]], trees: .05, rocks: .08,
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
    name: 'Frozen Lake', theme: 'snow', base: 146, start: 340, unlocks: ['frostbun', 'knuckub', 'toxitad'],
    size: [20, 12], path: [[-1, 10], [4, 10], [4, 1], [9, 1], [9, 10], [14, 10], [14, 1], [20, 1]],
    water: [[5, 4, 3, 4], [15, 5, 4, 4]], trees: .05,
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
    name: 'Haunted Woods', theme: 'haunted', base: 231, start: 380, unlocks: ['mindle', 'moundle', 'wispurr'],
    size: [22, 13], path: [[-1, 6], [6, 6], [6, 1], [15, 1], [15, 11], [6, 11], [6, 8], [22, 8]],
    water: [[9, 3, 3, 3]], trees: .2,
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
    name: "Dragon's Spire", theme: 'spire', base: 342, start: 420, unlocks: ['wyrmlet'],
    size: [14, 14], path: [[-1, 1], [12, 1], [12, 12], [1, 12], [1, 4], [9, 4], [9, 9], [4, 9], [4, 7], [7, 7]],
    water: [[10, 6, 1, 2]], trees: .06, rocks: .06,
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
  {
    name: 'Volcanic Rift', theme: 'volcano', base: 387, start: 460,
    size: [22, 12], path: [[-1, 9], [4, 9], [4, 2], [10, 2], [10, 10], [16, 10], [16, 3], [22, 3]],
    lava: [[12, 4, 3, 4], [0, 1, 3, 2], [18, 8, 3, 3]], rocks: .1, trees: .02,
    waves: [
      [g('fire', 16, .5)],
      [g('rock', 12, .8), g('ground', 8, .9, 3)],
      [g('dragon', 8, 1.0)],
      [g('fighting', 14, .6), g('fire', 10, .6, 3)],
      [g('ground', 14, .6), g('electric', 14, .4, 2)],
      [g('poison', 14, .6), g('bug', 24, .3, 2)],
      [g('rock', 14, .7), g('dragon', 8, 1.0, 3)],
      [g('fire', 18, .4), g('ghost', 12, .6, 3)],
      [g('ground', 16, .5), g('fighting', 14, .5, 2), g('rock', 10, .7, 5)],
      [g('magmaw', 1, 1), g('fire', 14, .6, 3), g('rock', 8, .9, 6)],
    ],
  },
  {
    name: 'Storm Peaks', theme: 'storm', base: 408, start: 500,
    paths: [
      [[-1, 2], [7, 2], [7, 6], [14, 6], [14, 2], [22, 2]],
      [[-1, 10], [10, 10], [10, 6], [14, 6], [14, 2], [22, 2]],
    ],
    water: [[16, 8, 4, 3], [2, 5, 3, 2]], trees: .05, rocks: .05,
    waves: [
      [g('flying', 16, .5)],
      [g('electric', 18, .35), g('water', 12, .6, 2)],
      [g('ice', 14, .6), g('flying', 12, .6, 2)],
      [g('psychic', 14, .6), g('ghost', 12, .6, 3)],
      [g('water', 18, .4), g('electric', 14, .4, 2)],
      [g('dragon', 10, .9), g('flying', 14, .5, 3)],
      [g('ice', 16, .5), g('rock', 10, .8, 3)],
      [g('normal', 30, .25), g('fighting', 12, .6, 3)],
      [g('flying', 20, .35), g('electric', 20, .3, 2)],
      [g('dragon', 12, .8), g('psychic', 14, .5, 2), g('ghost', 14, .5, 5)],
      [g('stormcaller', 1, 1), g('flying', 16, .5, 3), g('electric', 12, .5, 6)],
    ],
  },
  {
    name: 'The Last Bastion', theme: 'bastion', base: 320, start: 540,
    paths: [
      [[-1, 1], [5, 1], [5, 5], [12, 5], [12, 1], [19, 1], [19, 7], [24, 7]],
      [[-1, 12], [5, 12], [5, 9], [12, 9], [12, 12], [19, 12], [19, 7], [24, 7]],
    ],
    size: [24, 14], water: [[7, 6, 4, 2]], trees: .05, rocks: .05,
    waves: [
      [g('normal', 24, .35), g('bug', 30, .2, 2)],
      [g('fire', 16, .5), g('water', 16, .5, 2), g('grass', 16, .5, 4)],
      [g('ghost', 18, .5), g('psychic', 14, .5, 3)],
      [g('rock', 14, .6), g('ground', 14, .6, 2), g('fighting', 12, .6, 4)],
      [g('flying', 18, .4), g('electric', 18, .35, 2), g('ice', 14, .5, 4)],
      [g('dragon', 14, .7), g('poison', 16, .5, 3)],
      [g('bug', 40, .2), g('grass', 16, .5, 3)],
      [g('fighting', 16, .5), g('normal', 24, .3, 2), g('ghost', 14, .5, 4)],
      [g('water', 18, .4), g('fire', 18, .4, 2), g('electric', 16, .35, 4)],
      [g('dragon', 18, .6), g('ice', 16, .45, 3)],
      [g('ghost', 10, .5), g('rock', 10, .6, 1), g('flying', 10, .5, 2), g('psychic', 10, .5, 3), g('dragon', 10, .7, 4)],
      [g('chimerex', 1, 1), g('dragon', 10, 1.0, 3), g('ghost', 12, .6, 6)],
    ],
  },
];
// ---------- the campaign: stages built from the 8 hand-made maps ----------
// Each map comes back every 8 stages, mirrored, with new generated waves and tougher enemies.
export const N_STAGES = 60;
const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII'];
const pathLen = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.abs(p[i][0] - p[i - 1][0]) + Math.abs(p[i][1] - p[i - 1][1]); return l; };
const layoutLen = L => { const ps = L.paths || [L.path]; return ps.reduce((a, p) => a + pathLen(p), 0) / ps.length; };
const AVG_LEN = LAYOUTS.reduce((a, L) => a + layoutLen(L), 0) / LAYOUTS.length;
function mirror(L, fx, fy) {
  const [cols, rows] = L.size || [COLS, ROWS];
  const P = ([c, r]) => [fx ? cols - 1 - c : c, fy ? rows - 1 - r : r];
  const R = ([c, r, w, h]) => [fx ? cols - c - w : c, fy ? rows - r - h : r, w, h];
  const out = Object.assign({}, L);
  if (L.path) out.path = L.path.map(P);
  if (L.paths) out.paths = L.paths.map(p => p.map(P));
  if (L.water) out.water = L.water.map(R);
  if (L.lava) out.lava = L.lava.map(R);
  return out;
}
function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const ENEMY_TYPES = Object.keys(ENEMY);
// an enemy type a team could counter x2 by this stage (stage 1: only the three starters)
const counterable = (t, li) => t === "normal" || SPECIES_ORDER.some(s => { const S = SPECIES[s]; if (S.tier === "R" || (li === 0 ? !STARTERS.includes(s) : S.req > li)) return false; return Math.max(eff(S.type, [t]), S.type2 ? eff(S.type2, [t]) : 0) >= 2; });
function makeWaves(li, layout) {
  const rnd = seeded(li * 977 + 5), pick = a => a[Math.floor(rnd() * a.length)];
  const nTypes = Math.min(slotsFor(li) + 1, 3 + Math.floor(li / 12));
  const pool = ENEMY_TYPES.filter(t => counterable(t, li)), feat = [];
  while (feat.length < nTypes) { const t = pick(pool); pool.splice(pool.indexOf(t), 1); feat.push(t); }
  const nW = 8 + Math.min(4, Math.floor(li / 12)), per = Math.min(20, 8 + Math.floor(li / 5)), gap = Math.max(.35, .9 - li * .008);
  const cnt = (t, f) => Math.max(1, Math.round(per * f * (t === 'bug' ? 2 : t === 'dragon' ? .6 : 1)));
  const gp = t => t === 'bug' ? gap * .5 : gap;
  const waves = [];
  for (let w = 0; w < nW - 1; w++) {
    const a = feat[w % feat.length], b = w >= 2 && rnd() < .5 ? pick(feat.filter(t => t !== a)) : null;
    const wave = [g(a, cnt(a, b ? .6 : 1), gp(a))];
    if (b) wave.push(g(b, cnt(b, .6), gp(b), 2 + Math.round(rnd() * 20) / 10));
    waves.push(wave);
  }
  const extra = pick(feat);
  waves.push([g(layout.waves.at(-1)[0].k, 1, 1), g(extra, cnt(extra, .8), gp(extra), 2)]);
  return waves;
}
export const STAGE_HP = { base: 16, growth: 1.06, mid: 1.085, from: 10, late: 1.095, to: 35 };
const stageHp = li => STAGE_HP.base * Math.pow(STAGE_HP.growth, Math.min(li, STAGE_HP.from)) * Math.pow(STAGE_HP.mid, Math.max(0, Math.min(li, STAGE_HP.to) - STAGE_HP.from)) * Math.pow(STAGE_HP.late, Math.max(0, li - STAGE_HP.to));
export const LEVELS = Array.from({ length: N_STAGES }, (_, li) => {
  const k = li % 8, cyc = Math.floor(li / 8), src = LAYOUTS[k];
  const L = mirror(src, cyc % 2 === 1, cyc % 4 >= 2);
  L.name = src.name + ROMAN[cyc]; L.layout = k;
  L.waves = li === 0 ? src.waves : makeWaves(li, src);
  L.base = Math.round(stageHp(li) * Math.pow(layoutLen(src) / AVG_LEN, .8));
  L.start = 100 + 100 * slotsFor(li);
  return L;
});
// rare creatures: buyable once you have beaten their boss (cleared the first stage it guards)
export const BOSS_DROP = Object.fromEntries(SPECIES_ORDER.filter(s => SPECIES[s].rare && SPECIES[s].rare !== 'flawless').map(s => [SPECIES[s].rare, s]));
for (const [boss, sp] of Object.entries(BOSS_DROP)) { const S = SPECIES[sp]; S.req = LEVELS.findIndex(L => L.waves.some(w => w.some(x => x.k === boss))) + 1; S.cap = S.req < 15 ? 25 : S.req < 30 ? 35 : 45; } // a rare lasts about one band past the stage it drops on
for (const L of LEVELS) L.unlocks = SPECIES_ORDER.filter(s => SPECIES[s].req === LEVELS.indexOf(L) + 1);
// diamonds for clearing a stage: the first clear pays most
export const diamondsFor = (li, first) => first ? 25 + 5 * li : 5 + li;

export const START_LIVES = 40;
// HP grows with players (every trainer earns every coin, so each one adds a full share of income).
export const HP_SCALE = { base: 0, per: 1, crowd: .15 }; // each trainer brings a full loadout; crowd: a 4th has fewer good tiles left
export const playerHpScale = n => HP_SCALE.base + HP_SCALE.per * n - HP_SCALE.crowd * Math.max(0, n - 3);
// Per-wave enemy HP growth inside a level.
export const waveHp = (lv, w) => LEVELS[lv].base * (1 + 0.14 * w);
export const killReward = (lv) => 3;
export const waveBonus = (lv, w) => 35 + 8 * w + 6 * slotsFor(lv);
export const leakCost = e => e.boss ? Infinity : (e.k === 'dragon' ? 3 : e.k === 'rock' || e.k === 'fighting' ? 2 : 1);
// Leak combo: within one wave, every LEAK_COMBO leaks raise the multiplier by 1 (1,1,1,2,2,2,3,...).
export const LEAK_COMBO = 3;
export const leakMult = n => 1 + Math.floor((n - 1) / LEAK_COMBO);
