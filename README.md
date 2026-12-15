# Critterfort

A co-op creature tower defense game for 1–4 friends in the browser. All creatures and art are original.

- Place creatures beside the path. There are 15 element types with classic first-generation matchups: ×2, ×½ and ×0.
- Creatures earn XP from the damage they deal. Level them up by hand; they evolve at Lv 6 and Lv 12.
- Each creature can learn moves on two upgrade paths. Only one path can reach tier 3, and tier 3 needs an evolved creature.
- Ghosts are invisible unless a creature has Ghost-sight: a Psychic or Ghost type, a Spirit Lens, or a reveal aura.
- There are 8 levels and 8 bosses. Every map has its own size (14×14 up to 24×14) and route shape: snakes, a self-crossing pass, zigzags, a loop, a spiral into a central fort, lava fields and two-path maps. A briefing before each level shows every wave and what it is weak to, so each player can claim element types to focus on.
- Coins are shared: every trainer gets the full reward for every KO and wave, so nobody snowballs ahead and the team can plan together.
- Leaks combo inside a wave: the 1st–3rd leaks cost their normal lives, the 4th–6th double, the 7th–9th triple, and so on. A boss that escapes still ends the level.
- The **Waves** button (or W) shows the stage's waves, their types and what they are weak to at any time. Clicking a creature opens its upgrade panel beside the sidebar; close it with the X or Esc.
- Creatures go back into your box between levels and keep their levels. The run resets when you start a new game.
- 39 creatures. Each level unlocks new ones, and each has a role: rapid, sniper (long range, instant hit), splash, area pulse, slow, root, knockback, curse, chain, beam, aura or economy. Range runs from short (melee) to very long (snipers).
- 7 rare dual-type creatures drop from bosses. 3 mythics unlock when a team clears level 3 or later without losing a life. Each trainer can field one of each.

## Playing together

One player clicks **Host a game** and shares the code or invite link. The others click **Join game**. The connection is peer to peer: PeerJS for setup, then Metered TURN as a relay when a direct connection fails. The host's browser runs the game.

## Dev

- `index.html?solo=3&rich`: jump straight into level 3 with plenty of coins.
- `balance.html`: the headless bot simulation used for balancing. See [BALANCE.md](BALANCE.md).
- `sprites.html`: a sheet showing every sprite.

There is no build step. Serve the folder with any static web server.
