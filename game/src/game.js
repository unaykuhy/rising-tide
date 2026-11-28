// The rules of Rising Tide: the tide clock, mining, building, crystals, the tall tower, the Beacon,
// score, and the two ways a run ends.
// Final verified build: step() is the only place a run advances, and finish() the only place it ends.
import {
  AIR, BEACON, BLOCKS, CRYSTALS_NEEDED, HOTBAR, PLAYER, TIDE, TIDE_CRYSTAL, TOWER_HEIGHT,
} from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { sfx } from './audio.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

export function createGame(random) {
  const world = createWorld(random);
  const body = createPlayer(world);
  const player = body.player;

  const run = {
    mode: MODE_TITLE,
    time: 0,
    wave: 1,
    waveTimer: TIDE.interval,
    waterLevel: TIDE.start,
    crystals: 0,
    blocksPlaced: 0,
    heightReached: 0,
    selectedBlock: HOTBAR[0],
    beacon: null,
    beaconLit: false,
    message: '',
    messageTimer: 0,
    breath: 0,
    headUnder: false,
    cameraOverride: null,
    cause: '',
  };

  let previousInWater = false;

  function say(text, seconds = 2.8) {
    run.message = text;
    run.messageTimer = seconds;
  }

  function reset() {
    world.generate();
    body.spawn(world.spawnPoint());
    Object.assign(run, {
      mode: MODE_TITLE,
      time: 0,
      wave: 1,
      waveTimer: TIDE.interval,
      waterLevel: TIDE.start,
      crystals: 0,
      blocksPlaced: 0,
      heightReached: 0,
      selectedBlock: HOTBAR[0],
      beacon: null,
      beaconLit: false,
      message: '',
      messageTimer: 0,
      breath: 0,
      headUnder: false,
      cameraOverride: null,
      cause: '',
    });
    api.target = null;
    previousInWater = false;
  }

  function start() {
    reset();
    run.mode = MODE_PLAY;
    say('Collect 3 Tide Crystals · build to 20 · light the Beacon', 5);
  }

  function wrapAngle(a) {
    let v = a;
    while (v > Math.PI) v -= Math.PI * 2;
    while (v < -Math.PI) v += Math.PI * 2;
    return v;
  }

  function eye() {
    return { x: body.body.x, y: body.body.y + PLAYER.eye, z: body.body.z };
  }

  function aim() {
    const yaw = body.body.yaw, pitch = body.body.pitch;
    return {
      x: -Math.sin(yaw) * Math.cos(pitch),
      y: Math.sin(pitch),
      z: -Math.cos(yaw) * Math.cos(pitch),
    };
  }

  function aimAt(target) {
    const from = body.body;
    const dx = target.x - from.x;
    const dy = target.y - (from.y + PLAYER.eye);
    const dz = target.z - from.z;
    from.yaw = Math.atan2(-dx, -dz);
    from.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  function viewPoint() {
    if (run.cameraOverride) return run.cameraOverride;
    return {
      x: body.body.x,
      y: body.body.y + PLAYER.eye,
      z: body.body.z,
      yaw: body.body.yaw,
      pitch: body.body.pitch,
      override: false,
    };
  }

  function score() {
    return run.heightReached + run.blocksPlaced + run.crystals;
  }

  function finish(mode, cause) {
    run.mode = mode;
    run.cause = cause;
    run.breath = 0;
    if (mode === MODE_WON) sfx.win();
    else sfx.lose();
  }

  function collectCrystal(crystal) {
    if (crystal.collected) return;
    crystal.collected = true;
    world.set(crystal.x, crystal.y, crystal.z, AIR);
    run.crystals = Math.min(CRYSTALS_NEEDED, run.crystals + 1);
    say(`Tide Crystal ${run.crystals}/${CRYSTALS_NEEDED}`);
    sfx.crystal();
  }

  function nearCrystals() {
    for (const crystal of world.crystals) {
      if (crystal.collected) continue;
      const dx = crystal.x + 0.5 - body.body.x;
      const dy = crystal.y + 0.5 - (body.body.y + 0.9);
      const dz = crystal.z + 0.5 - body.body.z;
      if (Math.hypot(dx, dy, dz) < 1.9) collectCrystal(crystal);
    }
  }

  function crystalAt(x, y, z) {
    return world.crystals.find((c) => c.x === x && c.y === y && c.z === z) ?? null;
  }

  function dig(hit) {
    const id = world.dig(hit.x, hit.y, hit.z);
    if (id === AIR) return;
    if (id === TIDE_CRYSTAL) {
      const crystal = crystalAt(hit.x, hit.y, hit.z);
      if (crystal) collectCrystal(crystal);
    } else if (id === BEACON) {
      run.beacon = null;
      run.beaconLit = false;
      say('The Beacon is dark again');
      sfx.mine();
    } else {
      sfx.mine();
    }
  }

  function place(hit) {
    const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    if (world.get(x, y, z) !== AIR || body.overlaps(x, y, z)) return;
    const id = run.selectedBlock;

    if (id === BEACON) {
      if (run.beacon || run.beaconLit) {
        say('The Beacon is already lit');
        return;
      }
      if (run.crystals < CRYSTALS_NEEDED) {
        say(`The Beacon needs all 3 Tide Crystals (${run.crystals}/3)`);
        return;
      }
      if (run.heightReached < TOWER_HEIGHT) {
        say(`Build to ${TOWER_HEIGHT} first (${run.heightReached}/${TOWER_HEIGHT})`);
        return;
      }
      if (!world.place(x, y, z, BEACON)) return;
      run.blocksPlaced += 1;
      run.beacon = { x, y, z };
      run.beaconLit = true;
      run.heightReached = Math.max(run.heightReached, Math.min(TOWER_HEIGHT, y + 1));
      say('THE BEACON IS LIT', 4);
      sfx.beacon();
      return;
    }

    if (!world.place(x, y, z, id)) return;
    run.blocksPlaced += 1;
    run.heightReached = Math.min(TOWER_HEIGHT, Math.max(run.heightReached, y + 1));
    sfx.place();
  }

  function tickTide(dt) {
    run.waveTimer -= dt;
    if (run.waveTimer > 0) return;
    if (run.wave < TIDE.waves) {
      run.wave += 1;
      run.waterLevel = TIDE.start + TIDE.rise * (run.wave - 1);
      run.waveTimer += TIDE.interval;
      say(`WAVE ${run.wave} — the sea rises ${TIDE.rise} blocks`, 4);
      sfx.wave();
      return;
    }
    run.waveTimer = 0;
    if (run.beaconLit) finish(MODE_WON, 'The Beacon held above the tide');
    else finish(MODE_LOST, 'The tide covered the islands before the Beacon was lit');
  }

  function step(dt, controls) {
    if (run.mode !== MODE_PLAY) return;
    run.time += dt;

    if (run.messageTimer > 0) run.messageTimer -= dt;

    body.update(dt, controls, run.waterLevel);
    if (player.inWater && !previousInWater) sfx.splash();
    previousInWater = player.inWater;

    run.headUnder = run.waterLevel > body.body.y + PLAYER.eye;
    if (run.headUnder) {
      run.breath += dt;
      if (run.breath > PLAYER.breath) {
        finish(MODE_LOST, 'You drowned in the rising tide');
        return;
      }
    } else {
      run.breath = 0;
    }

    const e = eye();
    const a = aim();
    const hit = world.raycast(e.x, e.y, e.z, a.x, a.y, a.z, PLAYER.reach);
    api.target = hit;

    if (controls.dig && hit) dig(hit);
    if (controls.place && hit) place(hit);

    nearCrystals();
    tickTide(dt);

    if (run.mode === MODE_PLAY && run.wave >= TIDE.waves && run.beaconLit) {
      finish(MODE_WON, 'The Beacon held above the tide');
    }
  }

  const api = {
    world,
    player,
    body: body.body,
    run,
    target: null,
    reset,
    start,
    step,
    score,
    viewPoint,
    eye,
    aim,
    aimAt,
    say,
    finish,
    blockName(id) {
      return BLOCKS[id]?.name ?? 'Air';
    },
    wrapAngle,
  };
  reset();
  return api;
}
