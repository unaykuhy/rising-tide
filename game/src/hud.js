// The DOM HUD: tide status, message banner, hotbar, objective line and the title, pause, win and
// lose screens. It only reads the game state; it never changes it.
// Final verified build: every readout is redrawn from run state each frame, nothing else.
import { BLOCKS, CRYSTALS_NEEDED, HOTBAR, TIDE, TOWER_HEIGHT } from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

function hex(color) {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function clock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  if (s >= 60) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return `${s}s`;
}

export function createHud() {
  const el = {
    wave: document.getElementById('wave'),
    next: document.getElementById('next'),
    fill: document.getElementById('tidefill'),
    water: document.getElementById('water'),
    height: document.getElementById('height'),
    crystals: document.getElementById('crystals'),
    blocks: document.getElementById('blocks'),
    score: document.getElementById('score'),
    banner: document.getElementById('banner'),
    objective: document.getElementById('objective-text'),
    hotbar: document.getElementById('hotbar'),
    tint: document.getElementById('tint'),
    overlay: document.getElementById('overlay'),
    eyebrow: document.getElementById('eyebrow'),
    title: document.getElementById('overlay-title'),
    body: document.getElementById('overlay-body'),
    hint: document.getElementById('overlay-hint'),
  };

  const slots = HOTBAR.map((id, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const swatch = document.createElement('i');
    swatch.className = 'swatch';
    swatch.style.background = `linear-gradient(150deg, ${hex(BLOCKS[id].color)}, ${hex(BLOCKS[id].color)} 55%, rgba(0,0,0,0.35))`;
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(index + 1);
    slot.append(swatch, key);
    el.hotbar.appendChild(slot);
    return slot;
  });
  const heldName = document.createElement('div');
  heldName.id = 'held-name';
  el.hotbar.appendChild(heldName);

  let signature = '';
  let overlaySignature = '';

  function draw(game, best = 0) {
    const run = game.run;
    const minutes = TIDE.interval;
    const tideSpan = TIDE.rise * (TIDE.waves - 1);
    const fill = Math.max(0, Math.min(1, (run.waterLevel - TIDE.start) / tideSpan));

    const sig = [
      run.mode, run.wave, Math.ceil(run.waveTimer), run.waterLevel, run.crystals,
      run.blocksPlaced, run.heightReached, run.beaconLit, run.selectedBlock,
      Math.ceil(run.messageTimer * 4), run.message, run.headUnder, run.tint ? 1 : 0, best,
    ].join('|');
    if (sig !== signature) {
      signature = sig;
      el.wave.textContent = `WAVE ${Math.min(run.wave, TIDE.waves)}/${TIDE.waves}`;
      el.next.textContent = run.wave < TIDE.waves
        ? `next wave ${clock(run.waveTimer)}`
        : `tide ends ${clock(run.waveTimer)}`;
      el.fill.style.width = `${(fill * 100).toFixed(1)}%`;
      el.water.textContent = String(run.waterLevel);
      el.height.textContent = `${run.heightReached}/${TOWER_HEIGHT}`;
      el.crystals.textContent = `${run.crystals}/${CRYSTALS_NEEDED}`;
      el.blocks.textContent = String(run.blocksPlaced);
      el.score.textContent = String(game.score());

      const showBanner = run.messageTimer > 0 && run.message;
      el.banner.textContent = showBanner ? run.message : '';
      el.banner.classList.toggle('show', Boolean(showBanner));

      if (run.beaconLit) el.objective.textContent = 'Survive the last wave — the Beacon is lit';
      else if (run.crystals < CRYSTALS_NEEDED) {
        el.objective.textContent = `Collect ${CRYSTALS_NEEDED - run.crystals} more Tide Crystal${CRYSTALS_NEEDED - run.crystals === 1 ? '' : 's'}`;
      } else if (run.heightReached < TOWER_HEIGHT) {
        el.objective.textContent = `Build your tower to ${TOWER_HEIGHT} (${run.heightReached}/${TOWER_HEIGHT})`;
      } else {
        el.objective.textContent = 'Place the Beacon on top · slot 5';
      }

      el.hotbar.querySelectorAll('.slot').forEach((slot, index) => {
        slot.classList.toggle('sel', HOTBAR[index] === run.selectedBlock);
      });
      heldName.textContent = BLOCKS[run.selectedBlock].name.toUpperCase();

      el.tint.classList.toggle('on', run.headUnder);
    }

    const overlaySig = `${run.mode}|${run.cause}|${game.score()}|${run.wave}|${run.crystals}|${run.heightReached}|${run.blocksPlaced}|${best}`;
    if (overlaySig === overlaySignature) return;
    overlaySignature = overlaySig;

    let mode = run.mode;
    if (mode === MODE_PLAY) {
      el.overlay.classList.remove('show');
      el.overlay.dataset.mode = 'play';
      el.eyebrow.textContent = '';
      el.title.textContent = '';
      el.body.textContent = '';
      el.hint.textContent = '';
      return;
    }
    el.overlay.classList.add('show');
    el.overlay.dataset.mode = mode;

    if (mode === MODE_TITLE) {
      el.eyebrow.textContent = 'A VOXEL SANDBOX AGAINST THE SEA';
      el.title.textContent = 'RISING TIDE';
      el.body.textContent =
        'Three islands. Three Tide Crystals. Five waves.\n'
        + 'Every minute the sea rises 2 blocks, and the low islands go under first.\n\n'
        + 'Collect a crystal from each island, raise a tower to 20 blocks and place the Beacon.\n'
        + 'Then hold on until the fifth wave has passed. The water does not go back down.';
      el.hint.textContent = best > 0
        ? `PRESS ENTER OR CLICK TO BEGIN   ·   BEST SCORE ${best}`
        : 'PRESS ENTER OR CLICK TO BEGIN';
    } else if (mode === MODE_PAUSED) {
      el.eyebrow.textContent = 'PAUSED';
      el.title.textContent = 'The tide waits';
      el.body.textContent = `Wave ${run.wave}/${TIDE.waves} · sea level ${run.waterLevel} · score ${game.score()}`;
      el.hint.textContent = 'P OR ENTER TO RESUME';
    } else if (mode === MODE_WON) {
      el.eyebrow.textContent = 'YOU SURVIVED ALL FIVE WAVES';
      el.title.textContent = 'THE TIDE TURNED';
      el.body.textContent =
        `Beacon lit on a ${run.heightReached} block tower, above a sea at ${run.waterLevel}.\n`
        + `Crystals ${run.crystals}/${CRYSTALS_NEEDED} · Blocks placed ${run.blocksPlaced} · Wave ${TIDE.waves}/${TIDE.waves}\n`
        + `SCORE ${game.score()}${best > game.score() ? `   ·   BEST ${best}` : ''}`;
      el.hint.textContent = 'PRESS ENTER TO PLAY AGAIN';
    } else if (mode === MODE_LOST) {
      el.eyebrow.textContent = 'THE SEA WON THIS ONE';
      el.title.textContent = 'THE TIDE WON';
      el.body.textContent =
        `${run.cause}.\n`
        + `Wave ${run.wave}/${TIDE.waves} · Sea level ${run.waterLevel} · Crystals ${run.crystals}/${CRYSTALS_NEEDED} · Tower ${run.heightReached}/${TOWER_HEIGHT}\n`
        + `SCORE ${game.score()}${best > game.score() ? `   ·   BEST ${best}` : ''}`;
      el.hint.textContent = 'PRESS ENTER TO TRY AGAIN';
    }
  }

  return { draw };
}
