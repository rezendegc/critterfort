# Critterfort

A co-op creature tower defense game for 1–4 friends in the browser. All creatures and art are original.

## How it plays

- **Campaign:** 60 stages. The 8 hand-made maps come back every 8 stages, mirrored, with generated waves and tougher enemies. A boss guards the end of every stage.
- **Camp (before each stage):** buy creatures with **diamonds**, pick your **loadout** and look over the waves. The host picks the stage and can replay any cleared stage to train.
  - You own **one of each** creature. Once bought it's yours for good and keeps its level and XP.
  - Loadout slots grow from 3 to 8 over the campaign. Each trainer can bring at most 1 rare or mythic, 1 sniper and 1 support.
  - Diamonds come from clearing stages. The first clear pays most, replays pay a little.
- **In a stage:** place your loadout creatures with **coins**, which are earned in the stage and shared by everyone. Each creature can be placed once. Recalling one refunds 70% of its coins and keeps its XP.
- **Types matter:** only super-effective (×2) hits do full damage. Neutral hits do 15% and resisted hits even less, so a stage is only held by creatures that hit its enemies ×2. Plain Normal enemies take full neutral damage, and Normal-type creatures hit everything for 40%.
- **XP is shared:** every creature on the field gets an equal share of the XP from all damage dealt, so late or back-line placements still grow. A creature below the strongest one on the field gets a catch-up bonus (+15% per level of gap, up to 3×), so new creatures can be trained. Level up by hand on the field; banked XP turns into levels when a stage ends.
- **Bands and caps:** 71 creatures in four bands. Band I (from stage 1) caps at Lv 15, Band II (stage ~9) at 25, Band III (stage ~27) at 35, Band IV (stage ~41) at 45; every band has a counter for every type. Rares cap one band past the stage they drop on; mythics cap at 48. Expect to retrain your team about every 15 stages. Each level adds +9% damage, compounding. Creatures evolve at Lv 6 and Lv 14. Starters fall behind around the middle of the campaign, and the late stages need high-tier creatures you've trained.
- **Moves:** two upgrade paths per creature. Only one path can reach tier 3, and tier 3 needs an evolved creature.
- **Ghosts** are invisible unless a creature has Ghost-sight: a Psychic or Ghost type, a Spirit Lens, or a reveal aura.
- **Leaks combo** inside a wave: the 1st–3rd leaks cost their normal lives, the 4th–6th double, and so on. If a boss escapes, the stage is lost, however many lives are left.
- **Waves** (or W) shows the stage's waves and what they're weak to at any time.

## Playing together

One player clicks **Host a game** and shares the code or invite link. The others click **Join game**.
- **Same room every time:** the host's room code is saved in their browser, so the same invite link works every session.
- **Saves live on the host:** each trainer's diamonds, creatures and levels are saved in the host's browser under the trainer's name. Join with the same name to continue.
- **Connection:** peer to peer, using PeerJS for setup and Metered TURN as a relay when a direct connection fails. The host's browser runs the game.

## Dev

- `index.html?solo=12`: opens solo camp on stage 12. Add `&all` to own every creature at Lv 10 (not saved), `&play` to start the stage, and `&rich` for coins.
- `balance.html`: bots play the whole campaign with saved profiles. See [BALANCE.md](BALANCE.md).
- `sprites.html`: a sheet showing every sprite.
- `sh tools/bump-version.sh`: stamps every script with a new version. Run it before each deploy.

There is no build step. Serve the folder with any static web server.

## Visual packs (skins)

A visual pack changes the names and pictures of creatures. Stats, types, evolutions and balance stay the same.

1. **Make the folder:** copy `skins/example/` to `skins/<your-pack>/`. Use letters, digits, `-` or `_` in the name.
2. **List your creatures** in `skin.json`, using the game's own creature IDs (`wickit`, `tidepup`, …; `sprites.html` lists them all):
   ```json
   { "creatures": {
       "wickit": { "names": ["Stage 1", "Stage 2", "Stage 3"], "images": ["w1.png", "w2.png", "w3.png"] }
   } }
   ```
   - Give one name or image to use it for every evolution, or three for one per evolution.
   - `blurb` (optional) replaces the description.
   - Creatures you leave out keep the built-in look.
3. **Add the pictures:** use PNGs with transparent backgrounds, square if possible. Any size works; each picture is fitted to the creature's spot.
4. **Turn it on:** open the game with `?skin=<your-pack>`. The browser remembers the pack. `?skin=` with nothing after it goes back to the built-in look.

**Playing with friends:** the invite link carries the pack's name. Each player's browser loads the pack from the same site, so the pack folder must be on the server you play from.

**Keeping it private:** `.gitignore` keeps everything in `skins/` except the example out of git. A pack you add won't be pushed to the public GitHub Pages site by accident. To play with friends on your own pack, host the game somewhere you control and only use images you have the rights to.
