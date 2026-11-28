// RISING TIDE, a make-minecraft-01 entry (Node 22, standard library only). The game is this
// directory's game/ folder: plain static files a desktop browser loads offline (game/index.html and
// its ES modules plus the vendored three.js, no network request of any kind). This program copies
// game/ and screenshots/ from beside this file to /output and writes /output/dossier.json, the
// summary the judge reads, with the vendored make.fun library.
//
// The game: a first-person voxel archipelago of three islands. Mine and place blocks, walk, jump and
// swim, collect a Tide Crystal on each island, raise a tower to 20 blocks and light the Beacon on
// top. Every 60 seconds the sea rises 2 blocks for five waves, so the low islands flood first and
// only what is built high survives. Four real screenshots, in screenshots/ (the first by name is the
// cover).
//
// Final verified build: two runs write identical bytes, and the caps checked below are the scorer's own.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Finish pass (session 01a220fe): check the hand-in's own caps before copying anything, so a bad
// build fails here instead of in the scorer: an entry point, and 1-4 screenshots under 256 KiB.
if (!existsSync(join(here, 'game', 'index.html'))) throw new Error('game/index.html is missing');
const shotNames = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((name) => /\.(png|jpe?g)$/i.test(name))
  : [];
if (shotNames.length < 1 || shotNames.length > 4) {
  throw new Error(`screenshots: ${shotNames.length}, expected 1 to 4`);
}
for (const name of shotNames) {
  const bytes = statSync(join(here, 'screenshots', name)).size;
  if (bytes > 262144) throw new Error(`${name} is ${bytes} bytes, over the 256 KiB cap`);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

// One line of build evidence for a human running this: the screenshots handed in and the dossier size.
const shotCount = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((name) => /\.(png|jpe?g)$/i.test(name)).length
  : 0;
console.log(
  `Rising Tide: ${shotCount} screenshots, dossier ${statSync(join(out, 'dossier.json')).size} bytes -> ${out}`,
);
