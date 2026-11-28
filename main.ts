// Rising Tide hand-in (Node 22, standard library only).
// Copies the static game and its screenshots to /output (or MAKEFUN_OUTPUT_DIR),
// refuses output that breaks the bounty's caps, and writes dossier.json with
// the vendored make.fun library.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const GAME_MAX_FILES = 993;
const GAME_MAX_BYTES = 48 * 1024 * 1024;
const SHOT_MAX_BYTES = 256 * 1024;

mkdirSync(out, { recursive: true });

// A clean rebuild every run, so two runs cannot inherit stale files.
for (const name of ['game', 'screenshots']) {
  rmSync(join(out, name), { recursive: true, force: true });
}

cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) {
  cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Check the caps the scorer checks, so a bad hand-in fails here instead of at
// submission time.
function measure(dir: string): { entries: number; bytes: number } {
  let entries = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    entries++;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const inner = measure(full);
      entries += inner.entries;
      bytes += inner.bytes;
    } else {
      bytes += statSync(full).size;
    }
  }
  return { entries, bytes };
}

const game = measure(join(out, 'game'));
if (game.entries > GAME_MAX_FILES) throw new Error(`game/ has ${game.entries} entries (max ${GAME_MAX_FILES})`);
if (game.bytes > GAME_MAX_BYTES) throw new Error(`game/ has ${game.bytes} bytes (max ${GAME_MAX_BYTES})`);

const shotsDir = join(out, 'screenshots');
const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.'));
if (shots.length < 3 || shots.length > 4) throw new Error(`screenshots/ has ${shots.length} images (need 3 or 4)`);
for (const name of shots) {
  const size = statSync(join(shotsDir, name)).size;
  if (size > SHOT_MAX_BYTES) throw new Error(`${name} is ${size} bytes (max ${SHOT_MAX_BYTES})`);
}

writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: SHOT_MAX_BYTES },
    game_max_files: GAME_MAX_FILES,
    game_max_bytes: GAME_MAX_BYTES,
    game_path_max_bytes: 1000,
  }),
);

console.log(
  `Rising Tide handed in to ${out}: game/ ${game.entries} entries, ${game.bytes} bytes; ` +
  `screenshots/ ${shots.length} images; dossier.json written`,
);
