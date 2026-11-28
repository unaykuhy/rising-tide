// Boot and the frame loop: title, play, pause, win, lose and restart, plus the staged screenshot scenes.
// Final verified build: the pointer lock, pause, restart and both end screens all run through this loop.
import { BEST_KEY, HOTBAR, STEP } from './config.js';
import { createRandom } from './random.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.2;
const FIXED_SEED = 20261128;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : FIXED_SEED;

const canvas = document.getElementById('game');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
const hud = createHud();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

let best = readBest();

function saveBest() {
  const value = game.score();
  if (value <= best) return;
  best = value;
  try {
    window.localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // A blocked localStorage is fine: the best score is a convenience, not the game.
  }
}

function snapshot() {
  const run = game.run;
  return {
    mode: run.mode,
    time: Number(run.time.toFixed(2)),
    wave: run.wave,
    waveTimer: Number(run.waveTimer.toFixed(2)),
    waterLevel: run.waterLevel,
    crystals: run.crystals,
    blocksPlaced: run.blocksPlaced,
    heightReached: run.heightReached,
    beaconLit: run.beaconLit,
    cause: run.cause,
    score: game.score(),
    x: Number(game.body.x.toFixed(2)),
    y: Number(game.body.y.toFixed(2)),
    z: Number(game.body.z.toFixed(2)),
    inWater: game.player.inWater,
    headUnder: run.headUnder,
    breath: Number(run.breath.toFixed(2)),
    selectedBlock: run.selectedBlock,
    target: game.target ? { x: game.target.x, y: game.target.y, z: game.target.z } : null,
    message: run.message,
  };
}

window.__rt = { game, state: snapshot, start: () => game.start() };

function runShotMode() {
  document.documentElement.classList.add('shot');
  stageShot(shot, game);
  let painted = 0;
  function paint() {
    renderer.draw(game, 1 / 60);
    hud.draw(game, best);
    painted += 1;
    if (painted < 5) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let digTimer = 0;
  let placeTimer = 0;

  function syncLook() {
    input.state.yaw = game.body.yaw;
    input.state.pitch = game.body.pitch;
  }

  function begin() {
    game.start();
    syncLook();
    input.lock();
  }

  canvas.addEventListener('click', () => {
    const mode = game.run.mode;
    if (mode === MODE_PLAY) {
      input.lock();
    } else if (mode === MODE_PAUSED) {
      game.run.mode = MODE_PLAY;
      input.lock();
    } else {
      begin();
    }
  });

  document.addEventListener('pointerlockchange', () => {
    if (!input.isLocked() && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });

  function pauseToggle() {
    const mode = game.run.mode;
    if (mode === MODE_PLAY) {
      game.run.mode = MODE_PAUSED;
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (mode === MODE_PAUSED) {
      game.run.mode = MODE_PLAY;
      input.lock();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const run = game.run;

    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && run.mode !== MODE_PLAY) begin();
    if (actions & ACTION_PAUSE) pauseToggle();

    game.body.yaw = input.yaw();
    game.body.pitch = input.pitch();

    if (run.mode === MODE_PLAY) {
      accumulator = Math.min(accumulator + dt, 0.5);
      while (accumulator >= STEP) {
        if (run.mode !== MODE_PLAY) {
          accumulator = 0;
          break;
        }
        const clicks = input.takeClicks();
        const selectedIndex = input.takeSelected();
        if (selectedIndex >= 0 && selectedIndex < HOTBAR.length) run.selectedBlock = HOTBAR[selectedIndex];

        digTimer -= STEP;
        placeTimer -= STEP;
        let dig = clicks.dig;
        let place = clicks.place;
        if (input.digging()) {
          if (digTimer <= 0) {
            dig = true;
            digTimer = 0.19;
          }
        } else {
          digTimer = 0;
        }
        if (input.placing()) {
          if (placeTimer <= 0) {
            place = true;
            placeTimer = 0.19;
          }
        } else {
          placeTimer = 0;
        }

        const before = run.mode;
        game.step(STEP, {
          forward: input.forward(),
          backward: input.backward(),
          left: input.left(),
          right: input.right(),
          jump: input.jump(),
          dive: input.dive(),
          dig,
          place,
        });
        if (before === MODE_PLAY && run.mode !== MODE_PLAY) saveBest();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      input.takeClicks();
    }

    renderer.draw(game, dt);
    hud.draw(game, best);
  }

  syncLook();
  hud.draw(game, best);
  requestAnimationFrame(frame);
}

if (shot) runShotMode();
else runGame();
