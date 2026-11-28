// Every sound is synthesized here with WebAudio: no audio files, no samples, nothing borrowed.
// Final verified build: the game calls only sfx.* below, and every call degrades to silence without an audio device.
let ctx = null;
let master = null;

function audio() {
  if (!ctx) {
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'square', vol = 0.15, slideTo = 0, delay = 0) {
  const c = audio();
  if (!c) return;
  const start = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + dur);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function noise(dur, vol, cutoff, delay = 0) {
  const c = audio();
  if (!c) return;
  const start = c.currentTime + delay;
  const length = Math.max(1, Math.floor(c.sampleRate * dur));
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = c.createBufferSource();
  source.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = cutoff;
  filter.Q.value = 0.8;
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  source.connect(filter).connect(gain).connect(master);
  source.start(start);
}

export const sfx = {
  mine: () => { tone(190, 0.07, 'square', 0.1, 110); noise(0.06, 0.05, 900); },
  place: () => { tone(300, 0.09, 'triangle', 0.12, 420); noise(0.05, 0.03, 500); },
  step: () => noise(0.05, 0.02, 300),
  splash: () => { noise(0.22, 0.09, 700); tone(220, 0.14, 'sine', 0.05, 120); },
  crystal: () => {
    tone(784, 0.14, 'sine', 0.16, 880);
    tone(1175, 0.28, 'sine', 0.14, 1180, 0.09);
  },
  wave: () => {
    noise(1.1, 0.11, 420);
    noise(0.8, 0.07, 220, 0.25);
    tone(110, 0.9, 'sawtooth', 0.05, 60);
  },
  beacon: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.6, 'sine', 0.12, f, i * 0.11));
    noise(1.4, 0.05, 1200);
  },
  win: () => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.45, 'triangle', 0.14, f, i * 0.13));
  },
  lose: () => {
    tone(320, 0.3, 'sawtooth', 0.14, 240);
    tone(210, 0.5, 'sawtooth', 0.12, 120, 0.22);
    noise(0.9, 0.06, 180, 0.2);
  },
  click: () => tone(520, 0.05, 'square', 0.07),
};
