const BPM = 72;
const STEP = 60 / BPM / 2;
const STEPS_PER_BAR = 8;
export const TOTAL_BARS = 90;
export const RELEASE_BAR = 68;

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const PENTA = [0, 2, 4, 7, 9];

const PROGRESSIONS = {
  dawn: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]],
  play: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]],
  autumn: [[45, 48, 52], [38, 41, 45], [41, 45, 48], [40, 44, 47]],
  winter: [[45, 48, 52], [41, 45, 48], [45, 48, 52], [40, 43, 47]],
  release: [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]],
};

export function actForBar(bar) {
  if (bar < 9) return 'dawn';
  if (bar < 30) return 'play';
  if (bar < 50) return 'autumn';
  if (bar < RELEASE_BAR) return 'winter';
  return 'release';
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.step = 0;
    this.running = false;
    this.stems = {};
    this.targets = { box: 0, pad: 0, harp: 0, bass: 0, strings: 0, kick: 0, wind: 0, heart: 0, choir: 0 };
    this.melody = [];
    this.pending = [];
    this.replay = new Map();
    this.onBar = null;
    this.onReplay = null;
    this.startTime = 0;
    this.lastBar = -1;
    this.muted = false;
  }

  async start() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    await this.ctx.resume();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.master.gain.linearRampToValueAtTime(0.8, ctx.currentTime + 4);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(3.4, 2.6);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.38;
    this.reverb.connect(this.wet).connect(this.master);
    this.dry = ctx.createGain();
    this.dry.connect(this.master);

    for (const name of Object.keys(this.targets)) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.dry);
      g.connect(this.reverb);
      this.stems[name] = g;
    }
    this.startWind();

    this.startTime = ctx.currentTime + 0.25;
    this.nextTime = this.startTime;
    this.step = 0;
    this.running = true;
    this.timer = setInterval(() => this.pump(), 25);
    this.smoother = setInterval(() => this.smooth(), 50);
  }

  makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  startWind() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 600;
    bp.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 350;
    lfo.connect(lfoGain).connect(bp.frequency);
    src.connect(bp).connect(this.stems.wind);
    src.start();
    lfo.start();
  }

  setStems(levels) {
    Object.assign(this.targets, levels);
  }

  smooth() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [name, g] of Object.entries(this.stems)) {
      g.gain.setTargetAtTime(this.targets[name] ?? 0, now, 0.6);
    }
  }

  setMuted(m) {
    this.muted = m;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(m ? 0.0001 : 0.8, this.ctx.currentTime, 0.1);
  }

  get now() {
    return this.ctx ? this.ctx.currentTime - this.startTime : 0;
  }

  get barFloat() {
    return this.now / (STEP * STEPS_PER_BAR);
  }

  pump() {
    if (!this.running) return;
    const ctx = this.ctx;
    while (this.nextTime < ctx.currentTime + 0.18) {
      this.scheduleStep(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step++;
      if (this.step >= TOTAL_BARS * STEPS_PER_BAR) {
        this.running = false;
        clearInterval(this.timer);
        break;
      }
    }
  }

  scheduleStep(step, t) {
    const bar = Math.floor(step / STEPS_PER_BAR);
    const s = step % STEPS_PER_BAR;
    const act = actForBar(bar);
    const chord = PROGRESSIONS[act][bar % 4];
    const lv = this.targets;

    if (s === 0 && bar !== this.lastBar) {
      this.lastBar = bar;
      const delay = Math.max(0, (t - this.ctx.currentTime) * 1000);
      setTimeout(() => this.onBar && this.onBar(bar, act), delay);
    }

    this.flushPending(step, t);

    if (s === 0) {
      if (lv.pad > 0.01) this.pad(chord, t, STEP * 8);
      if (lv.strings > 0.01) this.strings(chord[0] + 12, t, STEP * 8);
      if (lv.choir > 0.01) this.choir(chord, t, STEP * 8);
    }
    if (lv.bass > 0.01 && (s === 0 || s === 5)) this.bass(chord[0] - 12, t, STEP * 3);
    if (lv.kick > 0.01 && (s === 0 || s === 4)) this.kick(t, s === 0 ? 1 : 0.7);
    if (lv.harp > 0.01) {
      const arp = [0, 1, 2, 1, 0, 1, 2, 1][s];
      if (s % 1 === 0) this.pluck(midi(chord[arp] + 24), t, 0.5);
    }
    if (lv.box > 0.01 && (s === 0 || s === 3 || s === 6)) {
      const deg = PENTA[(bar * 3 + s) % 5] + 72;
      this.bell(midi(deg), t, 0.5, 'box');
    }
    if (lv.heart > 0.01 && (s === 0 || s === 1)) this.heartbeat(t, s === 0 ? 1 : 0.6);

    const rep = this.replay.get(step);
    if (rep !== undefined) {
      this.bell(midi(rep), t, 0.9, 'choir', 2.4);
      const delay = Math.max(0, (t - this.ctx.currentTime) * 1000);
      setTimeout(() => this.onReplay && this.onReplay(rep), delay);
    }
  }

  tone(type, freq, t, dur, peak, dest, attack = 0.01, detune = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    return g;
  }

  bell(freq, t, vel, stem = 'box', dur = 1.8) {
    const ctx = this.ctx;
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const mg = ctx.createGain();
    const g = ctx.createGain();
    car.frequency.value = freq;
    mod.frequency.value = freq * 3.5;
    mg.gain.setValueAtTime(freq * 1.4, t);
    mg.gain.exponentialRampToValueAtTime(1, t + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22 * vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    mod.connect(mg).connect(car.frequency);
    car.connect(g).connect(this.stems[stem]);
    car.start(t);
    mod.start(t);
    car.stop(t + dur + 0.05);
    mod.stop(t + dur + 0.05);
  }

  pluck(freq, t, vel) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = freq;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14 * vel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(f).connect(g).connect(this.stems.harp);
    o.start(t);
    o.stop(t + 1);
  }

  pad(chord, t, dur) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    f.connect(this.stems.pad);
    for (const n of chord) {
      for (const dt of [-9, 9]) {
        const g = this.tone('sawtooth', midi(n + 12), t, dur + 1.2, 0.045, f, dur * 0.45, dt);
        void g;
      }
    }
  }

  strings(note, t, dur) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1400;
    f.connect(this.stems.strings);
    for (const dt of [-7, 0, 7]) this.tone('sawtooth', midi(note), t, dur + 0.8, 0.05, f, dur * 0.35, dt);
  }

  choir(chord, t, dur) {
    for (const n of chord) this.tone('sine', midi(n + 24), t, dur + 1, 0.07, this.stems.choir, dur * 0.5);
  }

  bass(note, t, dur) {
    this.tone('sine', midi(note), t, dur, 0.3, this.stems.bass, 0.02);
  }

  kick(t, vel) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g).connect(this.stems.kick);
    o.start(t);
    o.stop(t + 0.3);
  }

  heartbeat(t, vel) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.55 * vel, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.stems.heart);
    o.start(t);
    o.stop(t + 0.25);
  }

  playNote(degree, octave = 0) {
    if (!this.ctx) return;
    const note = 72 + octave * 12 + PENTA[((degree % 5) + 5) % 5] + Math.floor(degree / 5) * 12;
    this.pending.push(note);
  }

  flushPending(step, t) {
    if (!this.pending.length || step % 1 !== 0) return;
    const bar = Math.floor(step / STEPS_PER_BAR);
    const act = actForBar(bar);
    for (const note of this.pending.splice(0, 3)) {
      this.bell(midi(note), t, 0.9, 'harp', 2.2);
      if (act !== 'release') this.melody.push({ step, note });
    }
  }

  buildReplay() {
    this.replay.clear();
    const notes = this.melody.slice();
    const fallback = [72, 76, 79, 76, 81, 79, 76, 74, 72, 79, 84, 81, 79, 76, 74, 72];
    let s = notes.length ? notes[notes.length - 1].step : 0;
    while (notes.length < 12) {
      s += 3;
      notes.push({ step: s, note: fallback[notes.length % fallback.length] });
    }
    const first = notes[0].step;
    const span = Math.max(1, notes[notes.length - 1].step - first);
    const startStep = (RELEASE_BAR + 2) * STEPS_PER_BAR;
    const windowSteps = 16 * STEPS_PER_BAR;
    for (const n of notes) {
      let slot = startStep + Math.floor(((n.step - first) / span) * windowSteps);
      slot -= slot % 2;
      if (!this.replay.has(slot)) this.replay.set(slot, n.note);
    }
  }

  stop() {
    this.running = false;
    clearInterval(this.timer);
    clearInterval(this.smoother);
    if (this.ctx) this.ctx.close();
  }
}
