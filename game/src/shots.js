// Four staged scenes for the entry's screenshots. Each one is the real game: the same world, the
// same renderer and the same HUD, set to a chosen moment.
// Final verified build: these are the four scenes shots.json names, and the approved screenshots came from them.
import { AIR, BEACON, CORAL_SAND, HOTBAR, ISLANDS, PALMWOOD, SHELLSTONE, TIDE, TOWER_HEIGHT } from './config.js';
import { MODE_PLAY, MODE_WON } from './game.js';

function lookFrom(position, target) {
  const dx = target.x - position.x;
  const dy = target.y - position.y;
  const dz = target.z - position.z;
  return {
    x: position.x,
    y: position.y,
    z: position.z,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    override: true,
  };
}

// Stack blocks straight up from whatever surface is there, and return the new top surface height.
function stack(world, x, z, blocks) {
  let y = world.topY(x, z) + 1;
  for (const id of blocks) {
    if (!world.place(x, y, z, id)) break;
    y += 1;
  }
  return y;
}

export function stageShot(name, game) {
  game.reset();
  const run = game.run;
  const world = game.world;
  const body = game.body;
  run.mode = MODE_PLAY;
  run.time = 0;

  if (name === 'hero') {
    const top = stack(world, 21, 20, [PALMWOOD, PALMWOOD, PALMWOOD, CORAL_SAND, SHELLSTONE, SHELLSTONE, CORAL_SAND]);
    run.blocksPlaced = 7;
    run.heightReached = top;
    run.crystals = 1;
    run.wave = 3;
    run.waterLevel = TIDE.start + TIDE.rise * 2;
    run.waveTimer = 34;
    run.selectedBlock = BEACON;
    run.time = 38;
    body.x = 21.5;
    body.y = top;
    body.z = 20.5;
    run.cameraOverride = lookFrom({ x: 1.2, y: 15.2, z: 26.5 }, { x: 21.2, y: 11.2, z: 20.2 });
  } else if (name === 'wave') {
    const top = stack(world, 25, 19, [PALMWOOD, PALMWOOD, CORAL_SAND, CORAL_SAND]);
    run.blocksPlaced = 4;
    run.heightReached = top;
    run.crystals = 1;
    run.wave = 2;
    run.waterLevel = TIDE.start + TIDE.rise;
    run.waveTimer = 47;
    run.selectedBlock = CORAL_SAND;
    run.time = 74;
    run.message = 'WAVE 2 — the sea rises 2 blocks';
    run.messageTimer = 3;
    body.x = 25.5;
    body.y = top;
    body.z = 19.5;
    run.cameraOverride = lookFrom(
      { x: 20.5, y: 12.6, z: 24.5 },
      { x: 43.5, y: 6.0, z: 13.5 },
    );
  } else if (name === 'crystal') {
    // The two nearer crystals are already taken; this is the last one, on the high island's summit.
    for (const crystal of world.crystals) {
      if (crystal.island === ISLANDS[2].name) continue;
      crystal.collected = true;
      world.set(crystal.x, crystal.y, crystal.z, AIR);
    }
    run.crystals = 2;
    run.blocksPlaced = 2;
    run.heightReached = 0;
    run.wave = 3;
    run.waterLevel = TIDE.start + TIDE.rise * 2;
    run.waveTimer = 31;
    run.time = 122;
    body.x = 35.5;
    body.y = world.topY(35, 42) + 1;
    body.z = 42.5;
    run.cameraOverride = lookFrom(
      { x: 35.5, y: body.y + 1.6, z: 42.5 },
      { x: 33.5, y: 11.6, z: 42.5 },
    );
  } else if (name === 'beacon') {
    const top = stack(world, 21, 20, [
      PALMWOOD, PALMWOOD, PALMWOOD, CORAL_SAND, SHELLSTONE, SHELLSTONE,
      PALMWOOD, SHELLSTONE, CORAL_SAND, SHELLSTONE, PALMWOOD, SHELLSTONE,
      PALMWOOD,
    ]);
    const beaconY = top;
    if (world.place(21, beaconY, 20, BEACON)) {
      run.beacon = { x: 21, y: beaconY, z: 20 };
      run.beaconLit = true;
    }
    for (const crystal of world.crystals) {
      crystal.collected = true;
      world.set(crystal.x, crystal.y, crystal.z, AIR);
    }
    run.blocksPlaced = 14;
    run.heightReached = Math.max(top, TOWER_HEIGHT);
    run.crystals = 3;
    run.wave = TIDE.waves;
    run.waterLevel = TIDE.start + TIDE.rise * (TIDE.waves - 1);
    run.waveTimer = 32;
    run.selectedBlock = BEACON;
    run.time = 246;
    run.mode = MODE_WON;
    run.cause = 'The Beacon held above the tide';
    body.x = 21.5;
    body.y = top + 1;
    body.z = 20.5;
    run.cameraOverride = lookFrom({ x: 27.0, y: 12.75, z: 39.0 }, { x: 28.9, y: 12.75, z: 19.1 });
  } else {
    // Any other name falls back to the opening view of the world, never an empty frame.
    run.waveTimer = TIDE.interval;
    body.yaw = body.yaw;
    run.cameraOverride = lookFrom(
      { x: 17.5, y: body.y + 1.6, z: 20.5 },
      { x: 33.5, y: 6.5, z: 42.5 },
    );
  }
  return { seed: 20261128 };
}
