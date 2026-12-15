# Balancing Critterfort

## Method

The real engine (`js/sim.js`) runs headless. Bots in `js/bot.js` play the whole 60-stage campaign with saved profiles, the same way players do:
- **Camp:** they buy creatures with diamonds and pick a loadout per stage.
  - Purchases go first to a counter for any enemy type the bot can't hit ×2 yet, then to the best tier on offer.
  - The loadout covers every enemy type ×2 first, then adds training slots for high-tier creatures, then whatever adds the most.
- **In a stage:** they place counters for the very next wave first, level up, buy moves and add Spirit Lenses for ghost waves.
- **Failures:** a failed stage is retried. After every two failures the bots replay the two previous stages to train, as players would.

Strategies:
- `se`: the type-aware team described above.
- `neutral`: ignores types and brings and places its strongest creatures.
- `random`: random picks.

Run it yourself: open `balance.html`, choose a strategy, number of players and seed, and press Run. Each line shows the stage, tries (`t`), grind replays (`g`), lives lost, diamonds, creatures owned and the loadout with levels.

## The numbers that matter

| What | Value |
|---|---|
| Damage by matchup | ×2 and ×4 full; neutral 15%, resisted 7.5%; plain Normal enemies take full neutral; Normal-type creatures 40% |
| Enemy HP per stage | base 16; ×1.06 per stage to 10, ×1.13 per stage to 30, then ×1.045; scaled by route length |
| HP per player | 1 full share per trainer (each brings a full loadout); a 4th trainer counts 0.85 |
| Boss | 0.4 of the hand-tuned boss multipliers; a leaked boss costs 20 lives |
| Level damage | ×1.09 per level, compounding; ×1.25 at each evolution (Lv 6, Lv 14) |
| XP per level | 316 × 1.109^level, from damage dealt, shared equally; catch-up +15% per level below the strongest, max 3× |
| Level caps | Common 15, Uncommon 20, Skilled 26, Elite 32, Champion and Rare 40, Mythic 45 |
| Prices (♦) | 25 / 50 / 110 / 200 / 350, Rare 320, Mythic 600 |
| Diamonds | first clear 25 + 5 × stage index, replay 5 + stage index |
| Coins | start 100 + 100 × slots; 3 per KO; wave bonus 35 + 8 × wave + 6 × slots |
| Loadout slots | 3 + 1 every 6 stages, max 8; at most 1 rare or mythic, 1 sniper and 1 support |

## Results (final values)

**Type-aware team, 2 players** (`se`, seed 1):
- **Stages 1–22:** mostly first-try wins. Lives lost spike to 25–38 on stages that open with a type the team hasn't trained a counter for yet, or whose boss slips through.
- **Stages 23–33:** harder. Several stages cost 8–34 lives, and stage 31 needed 4 tries with grinding.
- **Starters:** gone from the loadout by about stage 30.
- **Stages 34–50:** steady wins. Elite creatures sit at cap 32 and Rares and Champions are levelling toward 40.
- **Stage 51:** the first real wall. It needs more grinding to train high-tier counters than the bot's two-stage replay gives.
- On the previous, gentler mid-game curve, 1 player hit the wall around stage 41 and 3 players around stage 49.

**Type-ignoring team** (`neutral`): fails at stage 6. Before neutral damage dropped from 30% to 15%, it reached stage 27.

**Same-level test** (`neutral` vs ×2, everything at the stage's typical level): on stages 10 and 21, a loadout without ×2 matchups lost by wave 3. A loadout with ×2 matchups won without losing a life.

## Design rules that came out of the runs

- **Neutral damage had to drop to 15%.** At 30%, a team with no ×2 matchup still cleared stage 10 at the same levels.
- **XP has to grow with enemy HP.** A level × 1.1^level formula froze leveling past Lv 20, so Elite, Champion and Mythic caps were out of reach and every team stalled around stage 32.
- **New creatures need catch-up XP.** Without it, a creature bought at stage 30 took 8+ stages to be useful.
- **Starting coins scale with slots.** At 150 + 50 per slot, late teams could only field 4–6 of their 8 creatures.
- **Generated waves only use enemy types the team can counter by that stage.** Stage 1 uses only the starters' triangle plus Normal.
- **Ghost waves are the hardest gate.** Only Ghost hits Ghost ×2, and the enemies are hidden. Bring a Ghost-type, which can see ghosts, or a Spirit Lens.

## Sources

- Game Developer, "Balance in TD games" (Goal Defense postmortem): https://gamedeveloper.com/design/balance-in-td-games
- gamedev.net, "Formula for damage calibration, RTS/tower defence": https://gamedev.net/forums/topic/638057-formula-for-damage-calibration-rts-tower-defence-game/
- "Balancing with help from automated testing": https://www.patreon.com/GreyAlien/posts/balancing-with-31835887
- Wave HP scaling models: https://west-games.com/tower-defense-wave-hp-scaling-calculator/
- Automated playtesting for balance (arXiv 2304.08699): https://arxiv.org/pdf/2304.08699
