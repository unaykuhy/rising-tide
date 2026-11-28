// The rules of the run: five waves, one stepped flood, three crystals, one
// beacon and a tower twenty blocks above the sea.

import { SEA, PLAYER, HOTBAR, TOWER_TARGET } from './config.js';
import { World } from './world.js';
import { Player } from './player.js';

export class Game {
  constructor({ renderer, hud, audio, input, seed }) {
    this.renderer = renderer;
    this.hud = hud;
    this.audio = audio;
    this.input = input;
    this.seed = seed;
    this.state = 'title';
    this.frameDt = 0;
    this.newRun();
  }

  newRun() {
    this.world = new World(this.seed);
    const spawnX = 87.5;
    const spawnZ = 67.5;
    this.player = new Player(this.world, [
      spawnX,
      this.world.surfaceY(spawnX, spawnZ) + 0.02,
      spawnZ,
      -2.2,
      -0.08,
    ]);
    this.renderer.setWorld(this.world);
    this.waterLevel = SEA.start;
    this.wave = 1;
    this.waveClock = SEA.waveSeconds;
    this.runTime = 0;
    this.crystals = 0;
    this.blocksPlaced = 0;
    this.maxHeight = this.player.pos[1];
    this.beacon = null;
    this.beaconLit = false;
    this.drownTimer = 0;
    this.placeCooldown = 0;
    this.selected = 0;
    this.lastWaterLevel = this.waterLevel;
    this.prompt = null;
    this.underwater = false;
    this.swimSound = 0;
    this.hud.setSelected(this.selected);
  }

  start() {
    this.newRun();
    this.state = 'playing';
    this.hud.showScreen(null);
    this.hud.showBanner('WAVE 1', 'The sea is calm. For now.', 3);
    this.audio.ensure();
    this.input.requestLock();
  }

  restart() {
    this.audio.ensure();
    this.hud.showScreen(null);
    this.start();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.hud.showScreen('pause');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.hud.showScreen(null);
    this.input.requestLock();
  }

  score() {
    return Math.floor(this.maxHeight) + this.blocksPlaced + this.crystals;
  }

  targetBlock() {
    const dir = this.player.lookDir();
    const eye = this.player.eyePosition();
    return this.world.raycast(eye, dir, PLAYER.reach);
  }

  selectSlot(index) {
    const wrapped = (index + HOTBAR.length) % HOTBAR.length;
    this.selected = wrapped;
    this.hud.setSelected(wrapped);
  }

  mine() {
    const hit = this.targetBlock();
    if (!hit) return;
    const crystal = this.world.crystalAt(hit.x, hit.y, hit.z);
    if (crystal) {
      this.world.takeCrystal(crystal);
      this.crystals++;
      this.audio.crystal();
      this.hud.toast(`Tide Crystal collected — ${this.crystals}/3`);
      if (this.crystals === 3) {
        this.hud.toast('All three crystals! Build to height 20 and press E.');
      }
      return;
    }
    this.world.set(hit.x, hit.y, hit.z, 0);
    this.audio.dig();
  }

  canPlaceAt(x, y, z) {
    const p = this.player.pos;
    const w = PLAYER.width / 2;
    const h = PLAYER.height;
    const overlap =
      x + 1 > p[0] - w && x < p[0] + w &&
      z + 1 > p[2] - w && z < p[2] + w &&
      y + 1 > p[1] && y < p[1] + h;
    return !overlap && !this.world.isSolid(x, y, z);
  }

  place() {
    if (this.placeCooldown > 0) return;
    const hit = this.targetBlock();
    if (!hit) return;
    const x = hit.x + hit.normal[0];
    const y = hit.y + hit.normal[1];
    const z = hit.z + hit.normal[2];
    if (y < 1 || y >= this.world.height) return;
    if (!this.canPlaceAt(x, y, z)) return;
    const id = HOTBAR[this.selected];
    if (!this.world.set(x, y, z, id)) return;
    this.blocksPlaced++;
    this.placeCooldown = PLAYER.placeCooldown;
    this.audio.place();
  }

  tryLightBeacon() {
    if (this.state !== 'playing' || this.beaconLit || this.crystals < 3) return false;
    const p = this.player.pos;
    if (!this.player.onGround || p[1] < TOWER_TARGET) {
      this.hud.toast(`The Beacon needs a tower: stand at height ${TOWER_TARGET}.`);
      this.audio.warn();
      return false;
    }
    const bx = Math.floor(p[0]);
    const by = Math.floor(p[1]) - 1;
    const bz = Math.floor(p[2]);
    this.world.set(bx, by, bz, 7);
    this.beacon = { x: bx, y: by, z: bz, lit: true };
    this.beaconLit = true;
    this.audio.beacon();
    this.hud.toast('The Beacon is lit. Survive the last waves.');
    return true;
  }

  onKey(code) {
    if (code === 'Digit1') this.selectSlot(0);
    if (code === 'Digit2') this.selectSlot(1);
    if (code === 'Digit3') this.selectSlot(2);
    if (code === 'Digit4') this.selectSlot(3);
    if (code === 'KeyE') this.tryLightBeacon();
    if (code === 'KeyM') {
      const muted = this.audio.toggle();
      this.hud.toast(muted ? 'Sound off' : 'Sound on');
    }
    if (code === 'Escape' && this.state === 'playing') this.pause();
  }

  update(dt) {
    this.frameDt = dt;
    if (this.state !== 'playing') {
      this.hud.update(this);
      return;
    }

    this.runTime += dt;
    const look = this.input.takeLook();
    this.player.yaw += look.dx * this.input.sensitivity;
    this.player.pitch -= look.dy * this.input.sensitivity;
    this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch));

    const wheel = this.input.takeWheel();
    if (wheel !== 0) this.selectSlot(this.selected + (wheel > 0 ? 1 : -1));

    const before = this.waterLevel;
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    this.player.update(dt, this.input.movement(), this.waterLevel);
    this.maxHeight = Math.max(this.maxHeight, this.player.pos[1]);

    const buttons = this.input.takeButtons();
    if (buttons.left) this.mine();
    if (buttons.right) this.place();

    const eye = this.player.eyePosition();
    this.underwater = eye[1] < this.waterLevel + 0.04;
    if (this.underwater) {
      this.drownTimer += dt;
      if (this.drownTimer > 0.25 && this.drownTimer - dt <= 0.25) this.audio.warn();
      if (this.drownTimer >= SEA.drownSeconds) {
        this.finish(false, 'The tide closed over your head. Build higher, swim sooner.');
        return;
      }
    } else {
      this.drownTimer = 0;
    }

    if (this.player.inWater) {
      this.swimSound += dt;
      if (this.swimSound > 0.7) {
        this.swimSound = 0;
        if (Math.hypot(this.player.vel[0], this.player.vel[2]) > 0.7) this.audio.swim();
      }
    }

    this.waveClock -= dt;
    if (this.waveClock <= 0) this.advanceTide();
    if (this.waterLevel !== before && this.player.inWater) this.audio.splash();

    this.hud.update(this);
  }

  advanceTide() {
    this.waterLevel += SEA.rise;
    this.waveClock += SEA.waveSeconds;
    if (this.wave < SEA.waves) {
      this.wave++;
      this.audio.wave();
      this.hud.showBanner(`WAVE ${this.wave}`, `The sea climbs ${SEA.rise} blocks`, 3);
      if (this.crystals < 3) {
        this.hud.toast(`Wave ${this.wave}: low ground is going under.`);
      }
    } else {
      this.audio.wave();
      if (this.beaconLit) {
        this.finish(true, 'The Beacon burns above the fifth wave.');
      } else {
        this.finish(false, 'The fifth wave has passed, and the Beacon is still dark.');
      }
    }
  }

  promptText() {
    if (this.state !== 'playing') return null;
    if (this.underwater) return 'SWIM UP — the sea is over your head!';
    if (this.crystals >= 3 && !this.beaconLit) {
      if (this.player.onGround && this.player.pos[1] >= TOWER_TARGET) {
        return 'Press E to light the Beacon';
      }
      return `Beacon waits: stand on your tower at height ${TOWER_TARGET}`;
    }
    if (this.crystals < 3) {
      return `Tide Crystals ${this.crystals}/3 — one on each island`;
    }
    return null;
  }

  finish(win, reason) {
    this.state = win ? 'won' : 'lost';
    this.reason = reason;
    this.input.releaseLock();
    if (win) {
      this.hud.updateWin(this);
      this.hud.showScreen('win');
      this.audio.win();
    } else {
      this.hud.updateLose(this, reason);
      this.hud.showScreen('lose');
      this.audio.lose();
    }
    this.hud.setPrompt(null);
  }

  frame() {
    const camPos = this.player.eyePosition();
    return {
      camera: {
        pos: camPos,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        fov: 1.32,
      },
      waterLevel: this.waterLevel,
      time: this.renderClock || 0,
      crystals: this.world.crystals,
      beacon: this.beacon,
      underwater: this.underwater,
      target: this.state === 'playing' ? this.targetBlock() : null,
    };
  }

  // Fast, deterministic checks for the headless playtest tool. They drive the
  // same rules the player does, only without waiting five real minutes.
  runTest(mode) {
    const result = { mode, steps: [] };
    this.start();
    const midTop = this.world.islandTops ? this.world.islandTops.reefback : 0;
    result.midIslandTop = midTop;

    if (mode === 'win') {
      this.crystals = 3;
      for (const c of this.world.crystals) { c.taken = true; this.world.set(c.x, c.y, c.z, 0); }
      const tx = 59, tz = 26;
      const base = this.world.surfaceY(tx, tz);
      for (let y = base; y < 20; y++) {
        if (this.world.set(tx, y, tz, 4)) this.blocksPlaced++;
      }
      this.player.pos = [tx + 0.5, 20, tz + 0.5];
      this.player.vel = [0, 0, 0];
      this.player.maxY = 20;
      this.player.onGround = true;
      const lit = this.tryLightBeacon();
      result.steps.push({ lit, height: this.player.pos[1] });
      let guard = 0;
      while (this.state === 'playing' && guard++ < 400) this.advanceTide();
      result.state = this.state;
      result.reason = this.reason;
      result.wave = this.wave;
      result.waterLevel = this.waterLevel;
      result.beaconLit = this.beaconLit;
    } else if (mode === 'drown') {
      this.waterLevel = 10;
      this.player.pos = [32.5, 6, 82.5];
      this.player.vel = [0, 0, 0];
      this.player.onGround = true;
      for (let i = 0; i < 12 && this.state === 'playing'; i++) this.update(0.25);
      result.state = this.state;
      result.reason = this.reason;
      result.underwater = this.underwater;
      result.waterLevel = this.waterLevel;
    } else if (mode === 'nobeacon') {
      this.crystals = 3;
      this.wave = SEA.waves;
      this.waterLevel = SEA.start + SEA.rise * (SEA.waves - 1);
      this.waveClock = 0.01;
      this.update(0.02);
      result.state = this.state;
      result.reason = this.reason;
      result.beaconLit = this.beaconLit;
    } else if (mode === 'tide') {
      for (let i = 0; i < 2; i++) this.advanceTide();
      result.waterAt8 = this.waterLevel;
      result.midTop = this.world.islandTops.reefback;
      result.midAboveWaterAt8 = this.world.islandTops.reefback > this.waterLevel;
      for (let i = 0; i < 2; i++) this.advanceTide();
      result.state = this.state;
      result.wave = this.wave;
      result.waterLevel = this.waterLevel;
      result.midIslandTop = this.world.islandTops.reefback;
      result.midIslandAboveWater = this.world.islandTops.reefback > this.waterLevel;
    }
    result.score = this.score();
    result.crystals = this.crystals;
    result.maxHeight = this.player.maxY;
    window.__testResult = result;
    return result;
  }
}
