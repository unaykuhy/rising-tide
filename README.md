# RISING TIDE

[![Make Minecraft (with a twist!)](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/c/make-minecraft-01)
[![Rank](https://make.fun/badge/make-minecraft-01/unaykuhy/rising-tide/rank.svg)](https://make.fun/c/make-minecraft-01)
[![Reward](https://make.fun/badge/make-minecraft-01/unaykuhy/rising-tide/reward.svg)](https://make.fun/c/make-minecraft-01)

A first-person voxel sandbox on a small tropical archipelago, built for make.fun's
Make Minecraft (with a twist!) bounty. Nothing here is taken from Minecraft: the world,
blocks, art and sounds are this game's own.

## The twist

The sea rises. Every 60 seconds a new wave arrives and the water climbs 2 blocks, for
five waves. The low islands flood first; only what you build high survives.

Collect a Tide Crystal on each of the three islands, raise a tower 20 blocks high, and
light the Beacon on top. Survive all five waves with the Beacon lit to win. Drown, or
reach the end of wave 5 without a lit Beacon, and the tide wins.

## Play

```sh
node serve.ts
```

Then open <http://localhost:8080>. The game is plain static files in `game/` (index.html
and ES modules plus a vendored three.js), needs no build step, and loads nothing from the
network.

- **WASD** walk, **Space** jump / swim up, **Shift** dive
- **Left click** mine, **right click** place, **1-5** choose a block, **P** pause
- **Enter** or click to start and restart

## Hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` and writes `dossier.json`; two runs write
identical bytes.

## Verify

`node tools/playtest.mjs probe` (walk, look, mine, place, swim, a wave, pause),
`node tools/playtest.mjs win` (three crystals, a 20 block tower, the Beacon, all five waves,
restart) and `node tools/playtest.mjs lose` (drowning, and wave 5 ending without a Beacon) drive
the real game in headless Chrome against `node serve.ts`. `node tools/shot.mjs` takes one staged
frame from the scene queries in `shots.json`.

## License

MIT. See [LICENSE](LICENSE).
