[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/reonakisaragi4-bot/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/reonakisaragi4-bot/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Emberfall Wilds

A complete 2D survival game that plays offline in a desktop browser, built
from plain static files — no build step, no network requests, no libraries.

You are a lone wanderer in a wild valley. Chop pine for wood, crack boulders
for stone, pick berries and cut dry grass for fiber — then raise a campfire
and wooden walls before the sun goes down, because when night falls the
ember wolves come out to hunt. Eat to keep your hunger up, cook wolf meat at
your fire, craft a spear for longer reach, and bandage your wounds with
woven fiber. Rain rolls in, deer wander the meadows, and each dawn you
survive starts a new day.

## How to play

- **WASD / arrow keys** — move
- **Click** — walk to a spot, gather a tree / rock / bush / grass tuft, or attack a wolf
- **Space** — swing your axe at the nearest wolf
- **E** — eat berries
- **C** — open the crafting panel (campfire, wall, spear, bandage, cooked meat)
- **M** — mute sound

## The loop

Gather by day → craft and build before dusk → survive the wolves at night →
wake at dawn and do it again, one day harder than the last.

## Run it

```
node serve.ts
```

Then open http://localhost:8080 — the game is `game/`, served as static
files. `main.ts` (Node 22, standard library only) hands the entry in: it
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

## License

MIT — see `LICENSE`.
