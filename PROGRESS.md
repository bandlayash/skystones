# Skystones (Unofficial) — progress log

Re-theme of the Overprint tile-duel into a fan tribute to **Skystones** from *Skylanders*
(the Giants-era stone-tablet minigame, with nods to Skystones Smash). Gameplay, rules,
block ids/sides, boards and all animations stay as they were; only the skin, lettering,
sound and name change.

## Status: complete (session 1)

### Rename
- [x] Project name → **Skystones (Unofficial)** in `index.html`, `manifest.webmanifest`,
      `sw.js`, `README.md`, `server.py`, `rules.py`, `engine.js`, `net.js`, `link-peer.js`,
      `tools/make_font.py`, `PROGRESS.md`.
- [x] New storage keys (`skystones`, `skystones.seat`, `skystones.room`, `skystones-*` room ids).

### Skystones art (`public/js/art.js`, `public/style.css`)
- [x] Stone tiles redrawn in the Giants Skystone style: chamfered carved stone frame,
      cream parchment portrait panel, painted 3-tone creature portrait, cyan crystal
      "blade" pips along the four sides (gold pips for a crystal-well bonus), element
      medallion, owner-coloured rim (Ember red / Azure blue) and corner gems.
- [x] 20 stones renamed to real Skystones with element medallions and redrawn portraits
      (ids and sides unchanged so rules/tests are unaffected):
      Dragonet (Air), Frigid Chompy (Water), Buzzer Beak (Air), Life Spell Punk (Magic),
      Trog Wanderer (Undead), Boulder Bowler (Earth), Enfuego Chompy (Fire),
      Arkeyan Sniper (Tech), Arkeyan Shield Juggernaut (Tech), Spiderlings (Air),
      Goliath Drow (Life), Trogmander (Magic), Slobbering Mutticus (Water),
      Drow Lance Master (Magic), Chompy Bot 9000 (Tech), Root Runner (Life),
      Gargantula (Undead), Mace Major (Earth), Crystal Golem (Earth), Shadow Duke (Undead).
- [x] Boards renamed to Skylands places and re-worded in Skystones terms (blades,
      crystal wells, rune wards, rubble) while keeping ids, rows and turn allowances:
      Dread-Yacht Deck, Crystal Spring, Shattered Ruins, Rune Ward Vault.
- [x] Home logo uses the new display face and Skystone tablet; demo strip still cycles
      the original flip animation.
- [x] Board restyled as a carved stone slab with gold rim, rune ward squares and glowing
      crystal wells. All original animations kept: register-a/b, roll, shiver, said,
      stamp, drop, fly, roller, block turn, hand lift, meter, shimmer.
- [x] Icons redrawn: stone tablet with crystal pips and portal gem (`icon.svg`, `icon.png`).

### Typeface (`tools/make_font.py` → `public/fonts/skystone.ttf`)
- [x] Replaced Gouge with **Skystone**, a chisel-flared fantasy serif built by the same
      dependency-free Python font builder (A–Z, 0–9, punctuation; outer contours CCW,
      holes CW — that is the winding Chrome renders as cut-outs).

### Audio (`public/js/audio.js`)
- [x] Original 16-bar D Dorian Skystones tavern jig loop: lute plucks, accordion lead,
      bass, bodhrán and shaker; pauses when the tab is hidden.
- [x] SFX re-voiced: crystal chime lift, stone scrape turn, weighty stone clack press,
      whoosh + rising crystal shing roll, dull stone knock, golden chimes, fanfare, fall.

### Verification
- [x] `python3 -m unittest discover -s tests` — 19/19 pass.
- [x] JavaScriptCore checks: all 20 `blockSVG` outputs valid; audio module runs against a
      stubbed AudioContext.
- [x] Headless Chrome screenshots checked: home, builder, help, settings, online lobby,
      game (placed stone, numbers mode), desktop and mobile portrait; font specimen page.

## Session log / notes
- Session 1: full re-theme completed. Local LM Studio model (`qwen4-35b-a3b-uncensored`)
  was tried for subagents but was too slow on long tool loops; note for next time:
  load it with `--context-length 65536 --parallel 1` (parallel 4 splits the context into
  ~16k per request). Music and font were finished directly instead.

## Next sessions / ideas
- Add a small painted "flip" flourish on ownership change (new keyframes, keeping existing ones).
- Per-element board variants for the four sheets.
- Optional: swap hand-drawn SVG portraits for real Skystone images, keeping CSP/offline in mind.

## Session 2 — full 80-stone set
- [x] Pulled all 80 Skystones from https://www.darkspyro.net/giants/skystones/ (194x194 transparent PNGs)
      into `public/skystones/`. Filenames encode N,S,E,W blades and element letter, so stats were parsed
      straight from them (converted to the game's N,E,S,W side order).
- [x] `public/data.json` now holds all 80 stones with real names, elements, sides and `art` file. The
      original 20 ids stay as aliases for the stones they already named (wasp → Boom Fiend, since Buzzer
      Beak is a Trap Team Skystone and not one of the Giants 80).
- [x] `public/js/art.js` renders the real stone artwork and layers the owner rim/gems, `+1` crystal-well
      seal and upright number medallions on top.
- [x] Tests updated to the real blade values (rules parity still 400 random games); `randomSet`/`deal`
      verified against the full pool.
- [x] `sw.js` cache bumped to `skystones-2` and precaches all 80 images.
- [x] README + screenshots rechecked (home, builder, help, game on a well, numbers mode, mobile).
- Note on asset extraction: darkSpyro's 194px tiles look good at the game's 76–140px sizes; a decomp of
  Giants could supply higher-resolution native textures/boards/fonts/music if wanted later.

## Session 3 — 1:1 with Skylanders: Giants
- [x] Rules rewritten to match the real Giants minigame (`engine.js`, `rules.py`, `ai.js`, 23 tests):
  3x3 boards, hand of five, rival places first unless the board says otherwise (broken-square boards),
  no rotating stones, elemental squares shatter mismatched stones into blocks, no chains, most stones wins.
- [x] Boards replaced with nine Giants-style 3x3 boards: Dread-Yacht Deck (plain), Blazing Forge (Fire),
      Shattered Ruins (blocks, you start), Tidal Vault (Water + Undead), Life Grove, Arcane Archive,
      Tech Foundry, Earth Core, Sky Temple (all eight elements covered).
- [x] New **Change Stones** screen before every match (and reusable **Your Stones** screen): board preview,
      hand tray of five, full 80-stone collection, tap-to-swap, green Begin button.
- [x] Visuals matched to screenshots of the real game: deep-blue nebula backdrop (`nebula.png`),
      4x4 glowing star-lattice board, circular glowing element squares, cracked-stone blocks, cyan (Azure)
      and red (Ember) glowing owner frames, translucent prompt banner, hidden rival hand shown as stone backs,
      arrow over the chosen hand stone, verdict screen with "Stone collected" reward.
- [x] UI font switched to Sniglet (rounded, CCMeanwhile-style; OFL, self-hosted) while the Skystone face stays
      for the logo; fixed the upside-down M/W glyph and corrected every stone's blade order to N,E,S,W as drawn
      in the artwork (all 80 checked pixel-by-pixel against the PNG pips).
- [x] Three AI ranks with themed decks (Spiderlings starter hand, a sound mid hand, the game's best deck:
      CONQUERTRON, Axecutioner, Chompy Bot 9000 6 & 5, Arkeyan Jouster 5).
- [x] References used: darkSpyro Skystones archive, screenshots of Giants Skystones (SuperSoluce walkthrough,
      Skylanders wiki "Skystones Giants" collection screen), wiki/IGN/GameFAQs rule descriptions; GiantsRecomp
      and CoreOfLight were checked (recompilation projects, no game data in repo).

## Session 4 — ranked matches
- [x] **Ranked match** mode modelled on the rated mode of Krillion's Puffer Party: a search near your rating, ratings
      beside both names, the change shown after the match, and "Previous ranked game" when you come back after leaving.
- [x] `public/js/ranked.js`: Elo (start 1200, K 40 for ten games then 24, floor 100) and the record in `localStorage`.
      A match is written down as open when it starts, so closing the tab still counts as a loss.
- [x] Works both ways: `server.py` has a queue; on the static site players meet at `skystones-ranked-0..4` on PeerJS.
- [x] 45-second turn clock and a one-minute absence limit, ranked only. No rematch: each match is a new search.
- [x] Own stones rather than dealt hands: in 270 simulated games each, the best AI beat the middle one 65%-6% with equal
      strong hands, against 45%-24% with random hands.
- Limit: ratings are kept by each player's browser, so they can't be trusted enough for a public leaderboard.

### Phones
- [x] Every screen checked at 320, 360 and 390 px wide and at 568x320, 667x375 and 844x390 on its side, plus rotating.
- [x] Landscape has its own layout: a hand each side of a full-height board (about 190 px before, 260-370 px now).
- [x] "Play the computer" no longer runs off the side; the second player's stones are full size when sharing a screen;
      end-of-match dialogs fit in landscape.
- [x] The middle computer opponent named a stone that doesn't exist (`root-runner`, now `stag`) and never moved. A test
      now checks every computer hand.
