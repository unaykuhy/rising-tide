# RISING TIDE

[![Make Minecraft bounty](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![RISING TIDE rank](https://make.fun/badge/make-minecraft-01/unaykuhy/rising-tide/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![RISING TIDE reward](https://make.fun/badge/make-minecraft-01/unaykuhy/rising-tide/reward.svg)](https://make.fun/bounty/make-minecraft-01)

A first-person voxel sandbox on a tropical archipelago — with one rule bent
against you: **the sea rises**.

Every 60 seconds a new wave arrives and the water climbs 2 blocks. Five waves,
one five-minute run. Low beaches flood first, then the mid island, then
everything but what you built. Gather the three **Tide Crystals** (one on each
island), raise a tower to height **20**, light the **Beacon** on top, and keep
it above the water until the fifth wave passes. If the tide closes over your
head, or the fifth wave ends with the Beacon dark, the run is lost.

This is an entry for [make.fun](https://make.fun)'s **Make Minecraft (with a
twist!)** bounty: [make.fun/bounty/make-minecraft-01](https://make.fun/bounty/make-minecraft-01).

## Play

```bash
node serve.ts            # serves game/ at http://localhost:8080
```

Then open http://localhost:8080 in desktop Chrome. Everything is static and
offline: no network requests, no external assets, no audio files (all sound is
synthesized with WebAudio), and every texture is drawn in code.

### Controls

| Input | Action |
| --- | --- |
| `W A S D` | walk |
| `Space` | jump / swim up |
| `Shift` | dive |
| Left click | mine the targeted block |
| Right click | place the selected block |
| `1`–`4` | choose Coral Sand, Palmwood, Reef Rock or Shellstone |
| Mouse wheel | cycle the hotbar |
| `E` | light the Beacon (3 crystals, standing at height 20) |
| `Esc` | pause · `R` restart · `M` sound |

## The world

Three procedurally generated islands — **Shallows** (low, top 5), **Reefback**
(mid, top 11) and **Crown** (high, top 16) — with palm trees, reefs and a Tide
Crystal on each summit. Blocks, art and sounds are original to this game:
Coral Sand, Palmwood, Reef Rock, Shellstone, Palm Frond, Tide Crystal and the
Beacon. There is no Minecraft name, texture or asset anywhere in the project.

Water starts at level 4 and steps to 6, 8, 10, 12 and 14. The mid island's
summit (11) stays dry when the water is at 8, and the high island stays dry
until the last wave — the tower is the answer.

## Hand-in

`main.ts` (Node 22+) copies `game/` and `screenshots/` to `/output` (or
`MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the kit's
`vendor/makefun-game.ts`. Two runs write byte-identical output.

```bash
mkdir -p out && node main.ts
```

Screenshots live in `screenshots/` and come from `shots.json` via
`node tools/shot.mjs`; `node tools/playtest.mjs` drives the win path and both
loss paths headlessly against the served game.

MIT licensed.
