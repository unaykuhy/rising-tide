// Every sound in the game is synthesized here with WebAudio: no files, no
// network, no library. Small gestures for blocks and big ones for the tide.

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.started = false;
    this.enabled = true;
  }

  ensure() {
    if (!this.enabled) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoise(1.2);
    this.started = true;
  }

  makeNoise(seconds) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  toggle() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.6;
    return this.muted;
  }

  tone(freq, duration, { type = 'sine', gain = 0.2, slide = 0, delay = 0, attack = 0.01 } = {}) {
    if (!this.enabled || !this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + duration);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  noise(duration, { freq = 900, gain = 0.18, q = 0.8, delay = 0, slide = 0 } = {}) {
    if (!this.enabled || !this.ctx || this.muted || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t0);
    if (slide) filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq + slide), t0 + duration);
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter).connect(env).connect(this.master);
    src.start(t0);
    src.stop(t0 + duration + 0.05);
  }

  dig() {
    this.noise(0.11, { freq: 620, gain: 0.16, q: 1.4, slide: -260 });
    this.tone(118, 0.09, { type: 'triangle', gain: 0.08, slide: -40 });
  }

  place() {
    this.tone(94, 0.1, { type: 'triangle', gain: 0.16, slide: -26 });
    this.noise(0.06, { freq: 420, gain: 0.09, q: 1.1 });
  }

  splash() {
    this.noise(0.5, { freq: 1200, gain: 0.14, q: 0.6, slide: -900 });
  }

  swim() {
    this.noise(0.22, { freq: 500, gain: 0.05, q: 0.5, slide: 260 });
  }

  crystal() {
    const notes = [660, 880, 1174.7, 1568];
    notes.forEach((f, i) => {
      this.tone(f, 0.5, { type: 'sine', gain: 0.12, delay: i * 0.07 });
      this.tone(f * 2, 0.32, { type: 'triangle', gain: 0.04, delay: i * 0.07 });
    });
  }

  wave() {
    this.noise(2.2, { freq: 200, gain: 0.22, q: 0.5, slide: 500 });
    this.tone(58, 1.9, { type: 'sine', gain: 0.24, slide: 12 });
    this.tone(116, 1.6, { type: 'triangle', gain: 0.1, delay: 0.25, slide: -20 });
  }

  tideNear() {
    this.tone(440, 0.18, { type: 'sine', gain: 0.09 });
    this.tone(660, 0.2, { type: 'sine', gain: 0.07, delay: 0.12 });
  }

  beacon() {
    const chord = [261.6, 329.6, 392, 523.3, 659.3];
    chord.forEach((f, i) => this.tone(f, 2.4, { type: 'sine', gain: 0.1, delay: i * 0.12 }));
    this.noise(1.4, { freq: 2400, gain: 0.07, q: 0.4, slide: 1200 });
  }

  win() {
    const melody = [392, 523.3, 659.3, 784, 1046.5];
    melody.forEach((f, i) => {
      this.tone(f, 0.7, { type: 'triangle', gain: 0.14, delay: i * 0.16 });
      this.tone(f / 2, 0.7, { type: 'sine', gain: 0.08, delay: i * 0.16 });
    });
  }

  lose() {
    const melody = [330, 294, 247, 196];
    melody.forEach((f, i) => {
      this.tone(f, 0.8, { type: 'sine', gain: 0.16, delay: i * 0.2, slide: -18 });
    });
    this.noise(1.6, { freq: 300, gain: 0.12, q: 0.5, slide: -180 });
  }

  warn() {
    this.tone(220, 0.14, { type: 'square', gain: 0.05 });
  }
}
