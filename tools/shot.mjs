// Take the hand-in screenshots from the real game in headless Chromium.
// Usage: node tools/shot.mjs [baseUrl]
// Reads shots.json, opens each staged scene, waits for window.__shotReady
// and captures a 1280x720 JPEG under screenshots/.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
const baseUrl = process.argv[2] || 'http://localhost:8080';
const outDir = join(root, 'screenshots');
const PORT = 9333;

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  const cache = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(cache)) {
    for (const entry of readdirSync(cache).sort().reverse()) {
      for (const rel of [
        'chrome-linux/chrome',
        'chrome-linux64/chrome',
        'chrome-headless-shell-linux64/chrome-headless-shell',
      ]) {
        const full = join(cache, entry, rel);
        if (existsSync(full)) return full;
      }
    }
  }
  throw new Error('No Chromium binary found; set CHROME_PATH.');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDevtools() {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return await res.json();
    } catch {
      // browser still starting
    }
    await sleep(100);
  }
  throw new Error('Chromium DevTools did not answer');
}

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('timeout: ' + method));
        }
      }, 30000);
    });
  }

  close() {
    try { this.ws.close(); } catch { /* already closed */ }
  }
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  return result.result ? result.result.value : undefined;
}

async function main() {
  const chrome = findChrome();
  mkdirSync(outDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), 'rising-tide-shot-'));
  const browser = spawn(chrome, [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--mute-audio',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--window-size=1280,720',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  let stderr = '';
  browser.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

  try {
    await waitForDevtools();
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const page = list.find((target) => target.type === 'page');
    if (!page) throw new Error('No page target');
    const cdp = new Cdp(page.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
    });

    for (const shot of shots) {
      const url = baseUrl + '/index.html' + shot.query;
      await cdp.send('Page.navigate', { url });
      let ready = false;
      for (let i = 0; i < 160; i++) {
        await sleep(100);
        try {
          ready = await evaluate(cdp, 'window.__shotReady === true');
        } catch {
          ready = false;
        }
        if (ready) break;
      }
      if (!ready) {
        const error = await evaluate(cdp, 'window.__bootError || document.title');
        throw new Error(`scene ${shot.name} never became ready (${error})`);
      }
      let quality = 90;
      let size = 0;
      for (let attempt = 0; attempt < 4; attempt++) {
        const result = await cdp.send('Page.captureScreenshot', {
          format: 'jpeg',
          quality,
          captureBeyondViewport: false,
        });
        const data = Buffer.from(result.data, 'base64');
        size = data.length;
        if (size <= 262144) {
          writeFileSync(join(outDir, shot.name), data);
          break;
        }
        quality -= 7;
      }
      if (size > 262144) throw new Error(`${shot.name} is ${size} bytes, over 256 KiB`);
      console.log(`${shot.name}: ${size} bytes (q${quality})`);
    }
    cdp.close();
  } finally {
    browser.kill('SIGKILL');
    await sleep(200);
    rmSync(profile, { recursive: true, force: true });
    if (stderr && /error/i.test(stderr) && stderr.length < 2000) {
      console.error(stderr.trim());
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
