#!/usr/bin/env node
// Capture one staged scene of the game, through Chrome's DevTools protocol, at exactly 1280x720.
// The approved screenshots were taken with this tool from the scene queries in shots.json; it never edits an image.
// Usage: node tools/shot.mjs "http://localhost:8080/?shot=hero&seed=7" out.png
// This is a development tool: it never runs in the game and is not part of what main.ts hands in.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const CHROME = process.env.CHROME
  ?? `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const url = process.argv[2];
const out = process.argv[3];
const width = 1280;
const height = 720;

if (!url || !out) {
  console.error('usage: node tools/shot.mjs <url> <out.png>');
  process.exit(2);
}
mkdirSync(dirname(out), { recursive: true });

const port = 9300 + (process.pid % 500);
const profile = `/tmp/rising-tide-chrome-${port}`;
rmSync(profile, { recursive: true, force: true });

const chrome = spawn(CHROME, [
  '--headless=new',
  '--no-sandbox',
  '--enable-unsafe-swiftshader',
  '--hide-scrollbars',
  '--disable-lcd-text',
  `--window-size=${width},${height}`,
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${port}`,
  url,
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pageTarget() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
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

try {
  const target = await pageTarget();
  const client = connect(target.webSocketDebuggerUrl);
  await client.ready;
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: false,
  });

  const ready = await client.send('Runtime.evaluate', {
    expression: `new Promise((resolve) => {
      const start = performance.now();
      const tick = () => {
        if (window.__shotReady) resolve('ready');
        else if (performance.now() - start > 20000) resolve('timeout');
        else setTimeout(tick, 40);
      };
      tick();
    })`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (ready.result.value !== 'ready') throw new Error(`scene not ready: ${ready.result.value}`);
  await sleep(120);

  const shot = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const bytes = Buffer.from(shot.data, 'base64');
  writeFileSync(out, bytes);
  client.close();

  const pngWidth = bytes.readUInt32BE(16);
  const pngHeight = bytes.readUInt32BE(20);
  console.log(`${out} ${pngWidth}x${pngHeight} ${bytes.length} bytes`);
} finally {
  chrome.kill('SIGKILL');
  rmSync(profile, { recursive: true, force: true });
}
