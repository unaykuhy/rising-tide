#!/usr/bin/env node
// Drive the real game in headless Chrome through its DevTools protocol and report what happened.
// Usage: node tools/playtest.mjs probe|win|lose
// This is a development tool: it never runs in the game and is not part of what main.ts hands in.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const CHROME = process.env.CHROME
  ?? `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const URL = process.env.PLAYTEST_URL ?? 'http://localhost:8080/';
const phase = process.argv[2] ?? 'probe';
const width = 1280;
const height = 720;
const port = 9800 + (process.pid % 400);
const profile = `/tmp/rising-tide-playtest-${port}`;
const evidenceDir = '/tmp/rising-tide-playtest';
mkdirSync(evidenceDir, { recursive: true });
rmSync(profile, { recursive: true, force: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (...args) => console.log(...args);

const chrome = spawn(CHROME, [
  '--headless=new',
  '--no-sandbox',
  '--enable-unsafe-swiftshader',
  '--hide-scrollbars',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
  '--disable-features=CalculateNativeWinOcclusion',
  '--autoplay-policy=no-user-gesture-required',
  `--window-size=${width},${height}`,
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${port}`,
  URL,
], { stdio: 'ignore' });

async function pageTarget() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl);
      if (page) return page;
    } catch {
      // Chrome is still starting.
    }
    await sleep(100);
  }
  throw new Error('Chrome did not expose a page target');
}

function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  const pending = new Map();
  let id = 0;
  const ready = new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve());
    socket.addEventListener('error', reject);
  });
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    if (message.error) entry.reject(new Error(JSON.stringify(message.error)));
    else entry.resolve(message.result);
  });
  return {
    ready,
    send(method, params = {}) {
      id += 1;
      const messageId = id;
      return new Promise((resolve, reject) => {
        pending.set(messageId, { resolve, reject });
        socket.send(JSON.stringify({ id: messageId, method, params }));
      });
    },
    close() {
      socket.close();
    },
  };
}

const KEYS = {
  KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68],
  Space: [' ', 32], ShiftLeft: ['Shift', 16], Enter: ['Enter', 13],
  Digit1: ['1', 49], Digit2: ['2', 50], Digit3: ['3', 51], Digit4: ['4', 52], Digit5: ['5', 53],
};

let client;
let failures = 0;

function check(name, pass, detail) {
  if (!pass) failures += 1;
  log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function evaluate(expression) {
  const result = await client.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

async function state() {
  return evaluate('window.__rt ? window.__rt.state() : null');
}

async function key(code, type) {
  const [keyName, vk] = KEYS[code];
  await client.send('Input.dispatchKeyEvent', {
    type,
    code,
    key: keyName,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
  });
}

async function tapKey(code, ms = 90) {
  await key(code, 'keyDown');
  await sleep(ms);
  await key(code, 'keyUp');
}

async function holdKey(code, ms) {
  await key(code, 'keyDown');
  await sleep(ms);
  await key(code, 'keyUp');
}

async function mouseMove(x, y) {
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
}

async function click(button = 'left', x = width / 2, y = height / 2) {
  await client.send('Input.dispatchMouseEvent', {
    type: 'mousePressed', x, y, button, buttons: button === 'left' ? 1 : 2, clickCount: 1,
  });
  await sleep(60);
  await client.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1,
  });
}

async function shot(name) {
  const png = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const file = `${evidenceDir}/${name}.png`;
  writeFileSync(file, Buffer.from(png.data, 'base64'));
  log(`  screenshot ${file}`);
}

async function waitFor(predicateSource, timeoutMs, label) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeoutMs) {
    last = await state();
    if (last && predicateSource(last)) return last;
    await sleep(200);
  }
  log(`  still ${JSON.stringify(last)}`);
  throw new Error(`timeout waiting for ${label}`);
}

// Look by dragging the mouse: the page sets body.yaw/pitch from locked-mouse movement.
async function look(dx, dy) {
  const steps = 8;
  for (let i = 1; i <= steps; i += 1) {
    await mouseMove(width / 2 + (dx * i) / steps, height / 2 + (dy * i) / steps);
    await sleep(16);
  }
}

async function aimPitch(targetPitch) {
  for (let i = 0; i < 40; i += 1) {
    const pitch = await evaluate('window.__rt.game.body.pitch');
    const diff = targetPitch - pitch;
    if (Math.abs(diff) < 0.02) return;
    await look(0, -diff / 0.0022);
    await sleep(60);
  }
}

async function aimAt(x, y, z) {
  for (let i = 0; i < 6; i += 1) {
    const angles = await evaluate(`(() => {
      const b = window.__rt.game.body;
      const dx = ${x} - b.x, dy = ${y} - (b.y + 1.62), dz = ${z} - b.z;
      return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
    })()`);
    const now = await evaluate('({ yaw: window.__rt.game.body.yaw, pitch: window.__rt.game.body.pitch })');
    let dyaw = angles.yaw - now.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const dpitch = angles.pitch - now.pitch;
    if (Math.abs(dyaw) < 0.01 && Math.abs(dpitch) < 0.01) return;
    await look(-dyaw / 0.0022, -dpitch / 0.0022);
    await sleep(60);
  }
}

async function teleport(x, y, z) {
  await evaluate(`(() => {
    const b = window.__rt.game.body;
    b.x = ${x}; b.y = ${y}; b.z = ${z}; b.vx = 0; b.vy = 0; b.vz = 0;
    return 1;
  })()`);
  await sleep(250);
}

// Headless Chrome can drop the pointer lock right after it is granted, which pauses the run; a
// second real click on the canvas resumes it.
async function startRun() {
  await click('left', width / 2, height / 2);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await sleep(350);
    const s = await state();
    if (s.mode === 'play') return s;
    if (s.mode === 'paused') {
      log('  (headless dropped pointer lock; clicking again to resume)');
      await click('left', width / 2, height / 2);
    } else {
      return s;
    }
  }
  return state();
}

async function overlay() {
  return evaluate(`(() => ({
    text: document.getElementById('overlay-title')?.textContent ?? '',
    body: document.getElementById('overlay-body')?.textContent ?? '',
    mode: document.getElementById('overlay')?.dataset.mode ?? '',
  }))()`);
}

// Jump and place one block under the player's feet; repeat to stack a tower.
async function jumpPlace(times) {
  for (let i = 1; i <= times; i += 1) {
    await key('Space', 'keyDown');
    await sleep(330);
    const before = await state();
    await click('right');
    await key('Space', 'keyUp');
    await sleep(650);
    const after = await state();
    log(`  block ${i}: y ${before.y} -> ${after.y}, height ${after.heightReached}, placed ${after.blocksPlaced}`);
    if (after.heightReached < before.heightReached + 1) {
      throw new Error(`jump-place ${i} did not raise the tower`);
    }
  }
}

try {
  const target = await pageTarget();
  client = connect(target.webSocketDebuggerUrl);
  await client.ready;
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: false,
  });
  await evaluate('new Promise((resolve) => { const t = () => window.__rt ? resolve(1) : setTimeout(t, 40); t(); })');
  await sleep(400);

  log(`phase ${phase}`);
  const initial = await state();
  check('title screen is the first mode', initial.mode === 'title', JSON.stringify(initial));

  if (phase === 'probe') {
    // Start with a real click on the canvas.
    let s = await startRun();
    check('click starts the run', s.mode === 'play', `mode=${s.mode}`);
    const loaded = await evaluate(`({ origin: location.origin, names: performance.getEntriesByType('resource').map((e) => e.name) })`);
    check('every resource loads from the game itself', loaded.names.length > 0
      && loaded.names.every((name) => name.startsWith(loaded.origin)),
    `${loaded.names.length} resources: ${loaded.names.map((n) => n.replace(loaded.origin, '')).join(', ')}`);
    const clock0 = s.time;
    await sleep(2000);
    const clock1 = (await state()).time;
    log(`  note: game clock advanced ${(clock1 - clock0).toFixed(2)}s in 2 real seconds (software WebGL renders below real time here)`);
    check('pointer lock engaged', await evaluate('document.pointerLockElement !== null'));

    const yaw0 = await evaluate('window.__rt.game.body.yaw');
    await look(160, 0);
    await sleep(150);
    const yaw1 = await evaluate('window.__rt.game.body.yaw');
    check('mouse look turns the camera', Math.abs(yaw1 - yaw0) > 0.05, `yaw ${yaw0} -> ${yaw1}`);

    const x0 = s.x, z0 = s.z;
    await holdKey('KeyW', 1200);
    await sleep(200);
    s = await state();
    check('walking moves the player', Math.hypot(s.x - x0, s.z - z0) > 1, `${x0.toFixed(2)},${z0.toFixed(2)} -> ${s.x},${s.z}`);

    // Aim at the ground a couple of blocks ahead, then mine and place through real clicks.
    await aimPitch(-0.85);
    await sleep(200);
    s = await state();
    check('crosshair finds a block within reach', s.target !== null, JSON.stringify(s.target));
    if (s.target) {
      const t = s.target;
      const before = await evaluate(`window.__rt.game.world.get(${t.x},${t.y},${t.z})`);
      await click('left');
      await sleep(260);
      const after = await evaluate(`window.__rt.game.world.get(${t.x},${t.y},${t.z})`);
      s = await state();
      check('left click mines the aimed block', before !== 0 && after === 0, `block ${before} -> ${after}`);
    }

    await tapKey('Digit3');
    await sleep(100);
    s = await state();
    check('hotbar key 3 selects Reef Rock', s.selectedBlock === 3, `selected=${s.selectedBlock}`);
    await tapKey('Digit1');
    await sleep(100);

    // Back on the home island: settle on the ground, then aim at the top face of a nearby block.
    await teleport(17.5, 12, 24.5);
    await sleep(1200);
    s = await state();
    log(`  standing on the home island at ${s.x},${s.y},${s.z}`);
    const spot = await evaluate(`(() => {
      const w = window.__rt.game.world;
      const b = window.__rt.game.body;
      let best = null;
      for (let dz = -3; dz <= 3; dz += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          const x = Math.floor(b.x) + dx, z = Math.floor(b.z) + dz;
          const y = w.topY(x, z);
          if (y < b.y - 3 || y > b.y || w.get(x, y + 1, z) !== 0) continue;
          if (dx === 0 && dz === 0) continue;
          if (!best || Math.hypot(dx, dz) < best.d) best = { x, y, z, d: Math.hypot(dx, dz) };
        }
      }
      return best;
    })()`);
    await aimAt(spot.x + 0.5, spot.y + 1.01, spot.z + 0.5);
    await sleep(200);
    s = await state();
    log(`  aim debug: pos ${s.x},${s.y},${s.z} angles ${JSON.stringify(await evaluate('({yaw: window.__rt.game.body.yaw, pitch: window.__rt.game.body.pitch})'))} target ${JSON.stringify(s.target)} wanted ${JSON.stringify(spot)}`);
    check('crosshair finds the chosen block', s.target?.x === spot.x && s.target?.z === spot.z,
      `target=${JSON.stringify(s.target)} wanted ${JSON.stringify(spot)}`);
    const placed0 = s.blocksPlaced;
    await click('right');
    await sleep(300);
    const placed1 = (await state()).blocksPlaced;
    check('right click places a block', placed1 === placed0 + 1, `blocks ${placed0} -> ${placed1}`);
    await shot('probe-after-build');

    // A wave: fast-forward the clock in the run only (the tide code itself stays untouched).
    await evaluate('window.__rt.game.run.waveTimer = 0.5; 1');
    const wave = await waitFor((v) => v.wave === 2, 4000, 'wave 2');
    check('wave 2 raises the water by 2', wave.waterLevel === 5, `water=${wave.waterLevel}, wave=${wave.wave}`);

    // Swim in open water at the new level: a column with a two block floor leaves the head above
    // the surface, so Space must swim up rather than jump off the ground.
    const waterColumn = await evaluate(`(() => {
      const w = window.__rt.game.world;
      for (let z = 6; z < w.depth - 6; z += 1) {
        for (let x = 6; x < w.width - 6; x += 1) {
          if (w.topY(x, z) === 1) return { x, z };
        }
      }
      return null;
    })()`);
    const waterSpot = (y) => `b.x = ${waterColumn.x + 0.5}; b.y = ${y}; b.z = ${waterColumn.z + 0.5}; b.vx = 0; b.vy = 0; b.vz = 0;`;
    await evaluate(`(() => { const b = window.__rt.game.body; ${waterSpot(2)} window.__rt.game.run.breath = 0; return 1; })()`);
    await sleep(120);
    let before = await state();
    check('standing in the sea counts as swimming', before.inWater === true,
      `inWater=${before.inWater}, y=${before.y}, headUnder=${before.headUnder}`);
    const ySwim = before.y;
    // Hold Space and keep the breath meter topped up, so this probe measures swimming rather
    // than how long the run can stay underwater.
    await key('Space', 'keyDown');
    for (let i = 0; i < 4; i += 1) {
      await sleep(140);
      await evaluate('window.__rt.game.run.breath = 0; 1');
    }
    await key('Space', 'keyUp');
    s = await state();
    check('space swims upward in open water', s.y > ySwim + 0.15, `y ${ySwim} -> ${s.y}`);
    await shot('probe-swim');
    // Back onto dry land before the breath meter runs out.
    await teleport(17.5, 12, 24.5);
    await evaluate('window.__rt.game.run.breath = 0; 1');
    await sleep(600);

    // Idle in water sinks slowly rather than floating, measured in a short mid-water window.
    await evaluate(`(() => { const b = window.__rt.game.body; ${waterSpot(4.2)} window.__rt.game.run.breath = 0; return 1; })()`);
    await sleep(80);
    before = await state();
    for (let i = 0; i < 3; i += 1) {
      await sleep(120);
      await evaluate('window.__rt.game.run.breath = 0; 1');
    }
    s = await state();
    check('idle swimming sinks slowly', s.y < before.y, `y ${before.y} -> ${s.y}`);
    await teleport(17.5, 12, 24.5);
    await evaluate('window.__rt.game.run.breath = 0; 1');
    await sleep(500);

    // Pause and resume with P.
    await tapKey('KeyW'); // no-op, keeps keys sane
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyP', key: 'p', windowsVirtualKeyCode: 80 });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyP', key: 'p', windowsVirtualKeyCode: 80 });
    await sleep(250);
    s = await state();
    check('P pauses the run', s.mode === 'paused', `mode=${s.mode}`);
  } else if (phase === 'win') {
    await startRun();
    await waitFor((v) => v.mode === 'play', 3000, 'play');
    log('started a run');

    for (const island of ['Home', 'Low', 'High']) {
      const crystal = await evaluate(`(() => {
        const c = window.__rt.game.world.crystals.find((k) => k.island === ${JSON.stringify(island)});
        return { x: c.x, y: c.y, z: c.z };
      })()`);
      await teleport(crystal.x + 0.5, crystal.y, crystal.z + 0.5);
      const got = await waitFor((v) => v.crystals >= 1, 3000, `crystal on ${island}`);
      log(`  walked into the ${island} crystal: crystals=${got.crystals}, message="${got.message}"`);
    }
    let s = await state();
    check('all 3 crystals collected', s.crystals === 3, `crystals=${s.crystals}`);

    // Stand on the high island summit and raise a tower to height 20 by jump-placing.
    await teleport(33.5, 11.02, 42.5);
    await sleep(300);
    s = await state();
    log(`  standing at y=${s.y} on the high island, height=${s.heightReached}`);
    await aimPitch(-1.38);
    await jumpPlace(9);
    s = await state();
    check('tower reached height 20', s.heightReached >= 20, `height=${s.heightReached}, y=${s.y}`);

    // Light the Beacon on top: select slot 5, jump-place it.
    await tapKey('Digit5');
    await sleep(120);
    await key('Space', 'keyDown');
    await sleep(330);
    await click('right');
    await key('Space', 'keyUp');
    await sleep(700);
    s = await state();
    check('Beacon lit on the tower', s.beaconLit === true, `beaconLit=${s.beaconLit}, height=${s.heightReached}, msg="${s.message}"`);
    await shot('win-beacon');
    log(`  beacon lit at wave ${s.wave}, water ${s.waterLevel}, score ${s.score}`);

    // Software rendering here runs the frame loop well below real time, so fast-forward only the
    // tide timer: each wave still runs the game's own tickTide branch, and the win still fires
    // only when wave 5 ends with the Beacon lit.
    while (s.wave < 5) {
      await evaluate('window.__rt.game.run.waveTimer = 0.3; 1');
      const wave = s.wave + 1;
      s = await waitFor((v) => v.wave === wave || v.mode !== 'play', 5000, `wave ${wave}`);
      log(`  wave ${s.wave} arrived, water level ${s.waterLevel}, mode ${s.mode}`);
    }
    await evaluate('window.__rt.game.run.waveTimer = 0.3; 1');
    s = await waitFor((v) => v.mode !== 'play', 5000, 'end of wave 5');
    log(`  end of wave 5: mode ${s.mode}, cause "${s.cause}"`);
    check('survived all 5 waves and won', s.mode === 'won', `mode=${s.mode}, wave=${s.wave}, water=${s.waterLevel}, cause="${s.cause}"`);
    check('the win names its cause', typeof s.cause === 'string' && s.cause.length > 0, `cause="${s.cause}"`);
    const won = await overlay();
    check('win screen is shown', won.mode === 'won' && won.text.length > 0, JSON.stringify(won));
    await shot('win-screen');

    // Restart from the win screen.
    await tapKey('Enter');
    await sleep(600);
    s = await state();
    check('restart after a win starts a fresh run', s.mode === 'play' && s.crystals === 0 && s.wave === 1 && s.waterLevel === 3,
      `mode=${s.mode}, crystals=${s.crystals}, wave=${s.wave}, water=${s.waterLevel}`);
  } else if (phase === 'lose') {
    await startRun();
    await waitFor((v) => v.mode === 'play', 3000, 'play');

    // Drown: drop into open water deep enough to cover the player's head.
    const deep = await evaluate(`(() => {
      const w = window.__rt.game.world;
      for (let z = 4; z < w.depth - 4; z += 1) {
        for (let x = 4; x < w.width - 4; x += 1) {
          if (w.topY(x, z) <= 0) return { x: x + 0.5, z: z + 0.5 };
        }
      }
      return null;
    })()`);
    log(`  deep water column ${JSON.stringify(deep)}`);
    await teleport(deep.x, 1, deep.z);
    // The breath timer runs on the game clock, which software rendering slows to about 0.2x;
    // 3 real seconds of immersion still needs up to ~30 real seconds to reach 1.4 game seconds.
    const lost = await waitFor((v) => v.mode !== 'play', 40000, 'drowning');
    const drownedCause = await evaluate('window.__rt.game.run.cause');
    check('drowning ends the run as a loss', lost.mode === 'lost' && /drown/i.test(drownedCause),
      `mode=${lost.mode}, cause="${drownedCause}", headUnder=${lost.headUnder}, breath=${lost.breath}`);
    const lostScreen = await overlay();
    check('lose screen is shown', lostScreen.mode === 'lost' && lostScreen.text.length > 0, JSON.stringify(lostScreen));
    await shot('lose-drowned');

    // Restart after a loss, then let wave 5 end with no Beacon: the other lose branch.
    await tapKey('Enter');
    await sleep(600);
    let s = await state();
    check('restart after a loss starts a fresh run', s.mode === 'play' && s.wave === 1 && s.crystals === 0,
      `mode=${s.mode}, wave=${s.wave}, crystals=${s.crystals}`);
    await evaluate('window.__rt.game.run.wave = 5; window.__rt.game.run.waterLevel = 11; window.__rt.game.run.waveTimer = 0.3; 1');
    s = await waitFor((v) => v.mode !== 'play', 4000, 'wave 5 timeout');
    const timeoutCause = await evaluate('window.__rt.game.run.cause');
    const timeoutScreen = await overlay();
    check('no Beacon by the end of wave 5 is a loss', s.mode === 'lost' && /beacon/i.test(timeoutCause),
      `mode=${s.mode}, cause="${timeoutCause}"`);
    check('the timeout loss names the tide', timeoutScreen.mode === 'lost' && /tide/i.test(timeoutScreen.body),
      JSON.stringify(timeoutScreen));
    await shot('lose-no-beacon');

    // Restart once more to prove the loop is clean.
    await tapKey('Enter');
    await sleep(600);
    s = await state();
    check('second restart is clean', s.mode === 'play' && s.wave === 1 && s.waterLevel === 3 && s.beaconLit === false,
      `mode=${s.mode}, wave=${s.wave}, water=${s.waterLevel}`);
  } else {
    log('unknown phase');
    process.exitCode = 2;
  }

  log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`}`);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  client?.close();
  chrome.kill('SIGKILL');
  rmSync(profile, { recursive: true, force: true });
}
