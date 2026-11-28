// Headless playtest of the four rules that decide a run: the full win path,
// drowning, the dark-Beacon loss, and the mid island staying dry at water 8.
// Usage: node serve.ts &  node tools/playtest.mjs [baseUrl]

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const baseUrl = process.argv[2] || 'http://localhost:8080';
const PORT = 9334;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  const cache = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(cache)) {
    for (const entry of readdirSync(cache).sort().reverse()) {
      for (const rel of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const full = join(cache, entry, rel);
        if (existsSync(full)) return full;
      }
    }
  }
  throw new Error('No Chromium binary found; set CHROME_PATH.');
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
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message));
        else entry.resolve(msg.result);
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
      }, 20000);
    });
  }

  close() {
    try { this.ws.close(); } catch { /* already gone */ }
  }
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return result.result ? result.result.value : undefined;
}

async function main() {
  const chrome = findChrome();
  const profile = mkdtempSync(join(tmpdir(), 'rising-tide-test-'));
  const browser = spawn(chrome, [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--mute-audio',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--window-size=800,600',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore'] });

  let failed = 0;
  try {
    for (let i = 0; i < 120; i++) {
      try {
        if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break;
      } catch { /* starting */ }
      await sleep(100);
    }
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const page = list.find((target) => target.type === 'page');
    const cdp = new Cdp(page.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const cases = [
      { mode: 'win', expect: (r) => r.state === 'won' && r.beaconLit && r.waterLevel === 14 && r.wave === 5, label: 'win path: 3 crystals, tower at 20, lit Beacon survives 5 waves' },
      { mode: 'drown', expect: (r) => r.state === 'lost' && /head|tide/i.test(r.reason || ''), label: 'drown loss: head under water' },
      { mode: 'nobeacon', expect: (r) => r.state === 'lost' && !r.beaconLit, label: 'no-Beacon loss at the fifth wave' },
      { mode: 'tide', expect: (r) => r.waterAt8 === 8 && r.midAboveWaterAt8 && r.midIslandTop === 11, label: 'mid island top (11) stays above water at level 8' },
    ];

    for (const test of cases) {
      const url = `${baseUrl}/index.html?test=${test.mode}`;
      await cdp.send('Page.navigate', { url });
      let result = null;
      for (let i = 0; i < 300; i++) {
        await sleep(100);
        try { result = await evaluate(cdp, 'window.__testResult || null'); } catch { /* reloading */ }
        if (result) break;
      }
      if (!result) {
        console.log(`FAIL ${test.mode}: no result (${await evaluate(cdp, 'window.__bootError || "no error"')})`);
        failed++;
        continue;
      }
      const ok = test.expect(result);
      if (!ok) failed++;
      console.log(`${ok ? 'PASS' : 'FAIL'} ${test.label}`);
      console.log('     ' + JSON.stringify(result));
    }
    cdp.close();
  } finally {
    browser.kill('SIGKILL');
    await sleep(200);
    rmSync(profile, { recursive: true, force: true });
  }

  if (failed) {
    console.log(`${failed} playtest check(s) failed`);
    process.exit(1);
  }
  console.log('All playtest checks passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
