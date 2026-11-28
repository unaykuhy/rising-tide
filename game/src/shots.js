// Four staged views of the real game, used by tools/shot.mjs for the hand-in
// screenshots. They move the camera and paint a few blocks, nothing more:
// every pixel still comes from the game's own renderer.

import { SEA, TOWER_TARGET } from './config.js';

const SAND = 1;
const PALM = 2;
const REEF = 3;
const SHELL = 4;
const BEACON = 7;
const FROND = 6;

function aim(player, target) {
  const eye = player.eyePosition();
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  player.yaw = Math.atan2(dx, -dz);
  player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

function buildColumn(world, x, z, fromY, toY, id) {
  for (let y = fromY; y <= toY; y++) world.set(x, y, z, id);
}

function takeCrystals(world, count) {
  for (let i = 0; i < Math.min(count, world.crystals.length); i++) {
    const crystal = world.crystals[i];
    crystal.taken = true;
    world.set(crystal.x, crystal.y, crystal.z, 0);
  }
}

function removePalms(world, cx, cz, radius) {
  for (const palm of world.palms) {
    if (Math.abs(palm.x - cx) > radius || Math.abs(palm.z - cz) > radius) continue;
    for (let y = 0; y < world.height; y++) {
      if (world.get(palm.x, y, palm.z) === PALM) world.set(palm.x, y, palm.z, 0);
    }
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = -1; dy <= 3; dy++) {
          if (world.get(palm.x + dx, palm.y + dy, palm.z + dz) === FROND) {
            world.set(palm.x + dx, palm.y + dy, palm.z + dz, 0);
          }
        }
      }
    }
  }
}

function standOn(player, x, y, z) {
  player.pos = [x, y, z];
  player.vel = [0, 0, 0];
  player.onGround = true;
}

export function stageShot(name, game) {
  const world = game.world;
  const player = game.player;
  game.state = 'playing';
  game.underwater = false;
  game.beacon = null;
  game.beaconLit = false;
  game.hud.showScreen(null);

  if (name === 'hero') {
    // The whole game in one look: the low island already drowned, a player
    // tower rising out of the sea, the unlit Beacon on top, a crystal still
    // glowing on the high island, and the full HUD.
    game.waterLevel = 10;
    game.wave = 4;
    game.waveClock = 23;
    game.crystals = 2;
    takeCrystals(world, 2);
    removePalms(world, 20, 92, 6);

    const base = world.surfaceY(32, 84);
    for (const [tx, tz] of [[32, 84], [33, 84], [32, 85], [33, 85]]) {
      for (let y = base; y <= 18; y++) world.set(tx, y, tz, y % 3 === 0 ? SAND : SHELL);
    }
    world.set(32, 19, 84, SHELL);
    world.set(33, 19, 84, SHELL);
    world.set(32, 20, 84, BEACON);
    world.set(33, 20, 84, BEACON);
    game.beacon = { x: 32, y: 20, z: 84, lit: false };
    game.blocksPlaced = 32;
    game.maxHeight = 20;

    // A reef stack for the camera to stand on, above the flooded island.
    for (let x = 19; x <= 22; x++) {
      for (let z = 90; z <= 93; z++) {
        const h = 12 + ((x + z) % 2);
        for (let y = 0; y <= h; y++) world.set(x, y, z, REEF);
      }
    }
    standOn(player, 20.5, 14, 91.5);
    player.maxY = 20;
    aim(player, [32.5, 16, 84.5]);
    game.shotFov = 1.42;
    game.hud.banner.classList.remove('show');
    game.hud.bannerTimer = 0;
  }

  if (name === 'wave') {
    // The third wave arrives: the low island goes under while the player
    // stacks a fresh pillar out of the water beside it.
    game.waterLevel = 8;
    game.wave = 3;
    game.waveClock = 58;
    game.crystals = 1;
    takeCrystals(world, 1);
    removePalms(world, 24, 90, 5);
    for (let x = 23; x <= 25; x++) {
      for (let z = 89; z <= 91; z++) {
        for (let y = 0; y <= 9 + ((x + z) % 2); y++) world.set(x, y, z, REEF);
      }
    }
    const buildBase = world.surfaceY(28, 84);
    for (let y = buildBase; y <= 12; y++) {
      world.set(28, y, 84, y % 2 ? PALM : SHELL);
      world.set(29, y, 84, y % 2 ? SHELL : PALM);
    }
    game.blocksPlaced = 14;
    standOn(player, 24.5, 11, 90.5);
    player.maxY = 15;
    aim(player, [34, 10, 70]);
    game.shotFov = 1.36;
    game.hud.showBanner('WAVE 3', 'The sea climbs 2 blocks', 30);
  }

  if (name === 'crystal') {
    // Face to face with the Tide Crystal on Crown, crosshair ready.
    game.waterLevel = 8;
    game.wave = 2;
    game.waveClock = 44;
    game.crystals = 1;
    takeCrystals(world, 1);
    removePalms(world, 62, 30, 7);
    buildColumn(world, 62, 30, world.surfaceY(62, 30), 17, SHELL);
    buildColumn(world, 61, 30, world.surfaceY(61, 30), 17, SHELL);
    game.blocksPlaced = 8;
    standOn(player, 61.5, 18, 30.5);
    player.maxY = 18;
    aim(player, [56.5, 18.2, 24.5]);
    game.shotFov = 1.16;
    game.hud.showBanner('WAVE 2', 'The sea climbs 2 blocks', 0.01);
    game.hud.bannerTimer = 30;
  }

  if (name === 'beacon') {
    // The win screen over the real scene: a twenty-block tower, the lit
    // Beacon and its beam, the sea at its highest, and the run's numbers.
    game.waterLevel = SEA.start + SEA.rise * SEA.waves;
    game.wave = SEA.waves;
    game.waveClock = 0;
    game.crystals = 3;
    takeCrystals(world, 3);
    const base = world.surfaceY(52, 24);
    for (let y = base; y <= 19; y++) {
      world.set(52, y, 24, SHELL);
      world.set(53, y, 24, SHELL);
    }
    world.set(52, 20, 24, BEACON);
    game.beacon = { x: 52, y: 20, z: 24, lit: true };
    game.beaconLit = true;
    game.blocksPlaced = 30;
    game.maxHeight = 20;
    game.player.maxY = 20;
    // Cinematic camera: south of the tower, looking north past it, so the
    // tower and its beam stand clear to the right of the win card.
    player.pos = [40, 17, 44];
    player.yaw = Math.atan2(4, 14);
    player.pitch = 0.02;
    game.shotFov = 1.3;
    game.state = 'won';
    game.reason = 'The Beacon burns above the fifth wave.';
    game.runTime = 306;
    game.hud.updateWin(game);
    game.hud.showScreen('win');
  }

  game.lastWaterLevel = game.waterLevel;
  game.maxHeight = Math.max(game.maxHeight, player.maxY);
  game.hud.update(game);
  game.hud.setPrompt(null);
  if (name === 'hero' || name === 'wave' || name === 'crystal') {
    game.hud.bannerTimer = 30;
  }
  game.shotName = name;
}

export function shotFrame(game, time) {
  const player = game.player;
  return {
    camera: {
      pos: player.eyePosition(),
      yaw: player.yaw,
      pitch: player.pitch,
      fov: game.shotFov || 1.32,
    },
    waterLevel: game.waterLevel,
    time,
    crystals: game.world.crystals,
    beacon: game.beacon,
    underwater: game.underwater,
    target: null,
  };
}
