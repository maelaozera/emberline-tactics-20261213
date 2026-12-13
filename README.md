# Emberline Tactics

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/maelaozera/emberline-tactics-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/maelaozera/emberline-tactics-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A turn-based tactics game in the browser. Five Emberwardens — knight, lancer,
archer, mage and cleric — hold the Emberline against the Ashen host across three
battles on a 12×9 grid. Units act one at a time in initiative order; forests grant
cover, hills extend an archer's reach, and every attack shows a damage forecast
(including the counterattack) before you commit.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Or serve the `game/` folder with any static HTTP server. The game runs fully
offline: no network requests, no external assets, procedural canvas art and
WebAudio sound.

## Controls

- **Mouse:** click a blue tile to move, click a red-ringed enemy to strike,
  hover for the combat forecast.
- **Keyboard:** WASD/arrows move the cursor, Enter/Space confirm, Tab jumps to
  the next warden, E waits, Esc cancels/undoes, H help, M mute.

## Features

- Individual initiative turn order with a live turn-order strip
- Dijkstra movement ranges over terrain costs; path preview on hover
- Five classes with cooldown abilities: Shield Wall, Piercing Lance, Deadeye
  Shot, Ember Nova (splash), Mend
- Enemy AI that weighs expected damage, kills, soft targets and counterattacks
- Three battles with different maps, between-battle recovery, final score and
  S/A/B/C grade
- Procedural sprites, particles, floating damage numbers, battle log

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/*.js` modules)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — renders of the game itself (`?shot=title|move|nova|victory`)

MIT licensed; see `LICENSE`.
