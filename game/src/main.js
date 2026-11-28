// Boot: build the renderer, the world, the HUD and the run, then pump frames.
// Also hosts the two quiet entry points the tools use: ?shot= for real staged
// renders and ?test= for the headless win/lose checks.

import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { stageShot, shotFrame } from './shots.js';

const params = new URLSearchParams(window.location.search);
const canvas = document.getElementById('view');
const renderer = new Renderer(canvas);
const hud = new Hud();
const audio = new Audio();
const input = new Input(canvas);
const seed = Number(params.get('seed') || 7);
const game = new Game({ renderer, hud, audio, input, seed });
const shotName = params.get('shot');
const testMode = params.get('test');
if (shotName || testMode) audio.enabled = false;

function fit() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', fit);
fit();

hud.showScreen(shotName ? null : 'title');
if (shotName) stageShot(shotName, game);
hud.update(game);

document.getElementById('startBtn').addEventListener('click', () => game.start());
document.getElementById('resumeBtn').addEventListener('click', () => game.resume());
document.getElementById('winRestart').addEventListener('click', () => game.restart());
document.getElementById('loseRestart').addEventListener('click', () => game.restart());

canvas.addEventListener('click', () => {
  if (game.state === 'playing' && !input.locked) input.requestLock();
});

input.onLockChange = (locked) => {
  if (!locked && game.state === 'playing' && !shotName && !testMode) game.pause();
  if (locked && game.state === 'paused') game.resume();
};

input.onKey = (code) => {
  game.onKey(code);
  if (code === 'KeyR' && (game.state === 'won' || game.state === 'lost' || game.state === 'paused')) {
    game.restart();
  }
};

let last = performance.now();
let frames = 0;
const shotTime = 5.2;

function loop(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  frames++;
  game.renderClock = shotName ? shotTime : now / 1000;

  if (testMode) {
    if (!window.__testResult && frames > 1) {
      const result = game.runTest(testMode);
      window.__testResult = result;
      console.log('TEST_RESULT ' + JSON.stringify(result));
    }
    requestAnimationFrame(loop);
    return;
  }

  if (game.state === 'playing' && !shotName) game.update(dt);

  const frame = shotName ? shotFrame(game, shotTime) : game.frame();
  renderer.render(frame);

  if (shotName && frames >= 6) window.__shotReady = true;
  requestAnimationFrame(loop);
}

window.__rt = { game, renderer, hud, input, audio, stageShot };
requestAnimationFrame(loop);
