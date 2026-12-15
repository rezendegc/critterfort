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

## Results (final values)

Campaigns are 8 seeds per row (4 for the 4-player rows). Each cell shows win rate and average lives lost (of 40).

| Strategy | Players | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|---|
| se | 1 | 100%, 0 | 100%, 1 | 100%, 5 | 100%, 0 | 100%, 11 |
| se | 2 | 100%, 0 | 100%, 0 | 100%, 3 | 100%, 0 | 100%, 8 |
| se | 4 | 100%, 0 | 100%, 0 | 100%, 1 | 100%, 0 | 100%, 20 |
| random | 1 | 63% | 60% | 100% | 100% | 100%, 29 |
| random | 2 | 75% | 100% | 83% | 100% | 80%, 21 |
| neutral | 1–4 | 0% (Level 1 boss) | – | – | – | – |

Bots are worse than people at placing creatures and spreading upgrades, so real teams should find these levels a bit easier than the bots did.

## Design rules that came out of the runs

- **A boss that escapes ends the level.** Before this rule, bots "won" levels while the boss walked through. Boss HP is now tuned so a team using super-effective types kills it reliably.
- **Ghost-sight is the real gate on Level 4.** A hit from a creature that can see ghosts now reveals that ghost to every creature for 2 seconds. Before that change, Ghost waves were all-or-nothing.
- **Enemy HP grows with player count** (`0.15 + 0.85 × players`), and every player earns the full coin rewards. Each extra trainer roughly adds their own share of DPS.

## Sources

- Game Developer, "Balance in TD games" (Goal Defense postmortem): https://gamedeveloper.com/design/balance-in-td-games
- gamedev.net, "Formula for damage calibration, RTS/tower defence": https://gamedev.net/forums/topic/638057-formula-for-damage-calibration-rts-tower-defence-game/
- "Balancing with help from automated testing": https://www.patreon.com/GreyAlien/posts/balancing-with-31835887
- Wave HP scaling models: https://west-games.com/tower-defense-wave-hp-scaling-calculator/
- Automated playtesting for balance (arXiv 2304.08699): https://arxiv.org/pdf/2304.08699
