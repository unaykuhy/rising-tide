// The HUD is plain DOM over the canvas: wave clock, water, height, crystals,
// blocks, score, the hotbar and the four full-screen moments.

import { BLOCKS, HOTBAR, SEA, TOWER_TARGET } from './config.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.waveNum = $('waveNum');
    this.waveTimer = $('waveTimer');
    this.waterLevel = $('waterLevel');
    this.heightNow = $('heightNow');
    this.crystalCount = $('crystalCount');
    this.blocksPlaced = $('blocksPlaced');
    this.score = $('score');
    this.beaconState = $('beaconState');
    this.banner = $('banner');
    this.bannerTitle = $('bannerTitle');
    this.bannerSub = $('bannerSub');
    this.prompt = $('prompt');
    this.toasts = $('toasts');
    this.hotbar = $('hotbar');
    this.tint = $('tint');
    this.hud = $('hud');
    this.screens = {
      title: $('titleScreen'),
      pause: $('pauseScreen'),
      win: $('winScreen'),
      lose: $('loseScreen'),
    };
    this.bannerTimer = 0;
    this.buildHotbar();
  }

  buildHotbar() {
    this.hotbar.innerHTML = '';
    this.slots = HOTBAR.map((id, i) => {
      const block = BLOCKS[id];
      const el = document.createElement('div');
      el.className = 'slot';
      el.innerHTML = `<div class="swatch" style="background:${block.color}"></div>` +
        `<div class="key">${i + 1}</div>${block.name}`;
      this.hotbar.appendChild(el);
      return el;
    });
  }

  setSelected(index) {
    this.slots.forEach((el, i) => el.classList.toggle('active', i === index));
  }

  update(game) {
    this.waveNum.textContent = String(game.wave);
    const seconds = Math.max(0, Math.ceil(game.waveClock));
    this.waveTimer.textContent = game.state === 'playing' ? seconds + 's' : '—';
    this.waveTimer.classList.toggle('warn', seconds <= 10 && game.state === 'playing');
    this.waterLevel.textContent = String(game.waterLevel);
    this.heightNow.textContent = String(Math.floor(game.player.maxY));
    this.crystalCount.textContent = `${game.crystals}/3`;
    this.blocksPlaced.textContent = String(game.blocksPlaced);
    this.score.textContent = String(game.score());
    if (game.beaconLit) {
      this.beaconState.textContent = 'Beacon: burning';
      this.beaconState.style.color = '#ffe08a';
    } else if (game.crystals >= 3) {
      this.beaconState.textContent = `Beacon: light it at ${TOWER_TARGET} high`;
      this.beaconState.style.color = '#b9ffe9';
    } else {
      this.beaconState.textContent = 'Beacon: dark';
      this.beaconState.style.color = '#9fd6cc';
    }
    this.tint.style.opacity = game.underwater ? '0.85' : '0';
    if (this.bannerTimer > 0) {
      this.bannerTimer -= game.frameDt || 0;
      if (this.bannerTimer <= 0) this.banner.classList.remove('show');
    }
    this.setPrompt(game.promptText());
  }

  setPrompt(text) {
    if (text) {
      this.prompt.textContent = text;
      this.prompt.classList.add('show');
    } else {
      this.prompt.classList.remove('show');
    }
  }

  showBanner(title, sub, seconds = 2.8) {
    this.bannerTitle.textContent = title;
    this.bannerSub.textContent = sub;
    this.banner.classList.add('show');
    this.bannerTimer = seconds;
    clearTimeout(this.bannerTimeout);
    this.bannerTimeout = setTimeout(() => this.banner.classList.remove('show'), seconds * 1000);
  }

  toast(text) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    this.toasts.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  showScreen(name) {
    for (const [key, el] of Object.entries(this.screens)) {
      el.classList.toggle('hidden', key !== name);
    }
    this.hud.style.visibility = name === 'title' ? 'hidden' : 'visible';
    document.getElementById('crosshair').style.display = name ? 'none' : 'block';
    document.getElementById('hotbar').style.display = name ? 'none' : 'flex';
    document.getElementById('prompt').style.display = name ? 'none' : '';
    if (name) this.prompt.classList.remove('show');
  }

  updateWin(game) {
    $('winScore').textContent = String(game.score());
    $('winHeight').textContent = String(Math.floor(game.player.maxY));
    $('winBlocks').textContent = String(game.blocksPlaced);
    $('winTime').textContent = formatTime(game.runTime);
  }

  updateLose(game, reason) {
    $('loseReason').textContent = reason;
    $('loseScore').textContent = String(game.score());
    $('loseWave').textContent = `${game.wave}/${SEA.waves}`;
    $('loseCrystals').textContent = `${game.crystals}/3`;
  }
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
