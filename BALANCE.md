# Balancing Critterfort

## Method

This follows common tower-defense practice:

1. **Budget each wave.** Total enemy HP per wave is compared with the coins earned so far, which stand in for buyable DPS. `budget()` in `js/balance.js` prints the curve.
2. **Simulate the economy forward.** Coins, kill rewards, wave bonuses, upgrades, XP and level-ups all run in the real engine (`js/sim.js`), with no rendering.
3. **Run many automated fights.** Bots play whole campaigns over many seeds. Creatures carry over between levels, and a failed level is retried up to 2 times. There are three bot strategies:
   - `se`: the team picks super-effective types for the next waves and saves coins for counters it lacks.
   - `neutral`: the team only ever buys types that hit the next waves at 1x or worse.
   - `random`: random picks.

The target was the one asked for. Super-effective play should win with some pressure, and teams that ignore types should suffer. `js/tune.js` grid-searches each level's base HP and boss HP in order, using each strategy's own carried-over creatures.

Run it yourself: open `balance.html` and press Run. In the console you can also run `(await import('./js/tune.js')).tune(4, [220, 260], [12, 14])`.

## Results (final values, 8 levels)

The latest tuning pass came after two changes: every level got its own map size and route shape, and we briefly tried personal coins (KO reward to the killer's trainer) and went back to shared coins: every trainer gets every reward, so an early lead can't snowball. Enemy HP scales as `0.15 + 0.85 × players`, minus 0.15 for a fourth player (they have fewer good tiles left). Each level was then grid-searched in order with creatures and rares carried over.

Campaigns are 6 seeds per solo row and 4 per multiplayer row. Each cell shows win rate and average lives lost (of 40).

| Strategy | Players | L1 | L2 | L3 | L4 | L5 | L6 | L7 | L8 |
|---|---|---|---|---|---|---|---|---|---|
| se | 1 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 7 | 100%, 2 |
| se | 2 | 100%, 2 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 7 | 100%, 0 |
| se | 3 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 3 | 100%, 0 |
| se | 4 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 1 | 100%, 0 | 100%, 0 | 100%, 0 | 100%, 0 |
| random | 1 | 100%, 7 | 67%, 16 | 100%, 7 | 100%, 1 | 25%, 35 | 0% | – | – |
| random | 3 | 75%, 10 | 100%, 1 | 100%, 0 | 100%, 0 | 100%, 10 | 33%, 36 | 100%, 33 (1 run) | 0% |
| neutral | 1 | 67%, 27 | 50%, 26 | 0% | – | – | – | – | – |
| neutral | 3 | 100%, 7 | 75%, 10 | 0% | – | – | – | – | – |

Final values: bases 32 / 150 / 146 / 231 / 342 / 387 / 408 / 320; boss HP multipliers 9.5 / 20.8 / 12.5 / 8.5 / 12.1 / 5.6 / 4.4 / 6.5.

Bosses are the cliff: most levels flip from "every smart team wins" to "every team loses" within one step of boss HP, because a boss that escapes ends the level. Values were picked a step below that edge.

Bots are worse than people at placing creatures and spreading upgrades, so real teams should find these levels a bit easier than the bots did.

## Design rules that came out of the runs

- **A boss that escapes ends the level.** Before this rule, bots "won" levels while the boss walked through. Boss HP is now tuned so a team using super-effective types kills it reliably.
- **Ghost-sight is the real gate on Level 4.** A hit from a creature that can see ghosts now reveals that ghost to every creature for 2 seconds. Before that change, Ghost waves were all-or-nothing.
- **Mythics need a flawless clear on level 3 or later.** Without that limit, bots unlocked all three mythics on the first three levels.
- **Boss mechanics in the expansion:** Magmaw erupts and stuns nearby creatures, Stormcaller raises a 2-second shield every 8 seconds (damage and DoT both blocked), and Chimerex splits into Fire, Water and Grass heads, so a single-type team can't finish it.
- **Leak combo** (1×, 1×, 1×, 2×, 2×, 2×, 3× … per wave). Re-checked with 4 seeds each: smart teams were unchanged (they rarely leak), and leaky random/neutral teams lost a few more lives per level.
- **Enemy HP grows with player count** (`0.15 + 0.85 × players`, minus 0.15 for a fourth player). Every trainer earns every coin, so each one adds a full share of income.

## Sources

- Game Developer, "Balance in TD games" (Goal Defense postmortem): https://gamedeveloper.com/design/balance-in-td-games
- gamedev.net, "Formula for damage calibration, RTS/tower defence": https://gamedev.net/forums/topic/638057-formula-for-damage-calibration-rts-tower-defence-game/
- "Balancing with help from automated testing": https://www.patreon.com/GreyAlien/posts/balancing-with-31835887
- Wave HP scaling models: https://west-games.com/tower-defense-wave-hp-scaling-calculator/
- Automated playtesting for balance (arXiv 2304.08699): https://arxiv.org/pdf/2304.08699
