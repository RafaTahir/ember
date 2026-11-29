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
    this.MASTER = 0.72;
    this.musicVol = 1.0;
    this.voiceVol = 1.0;
    this.ducking = false;
    this.combo = 0;
    this.currentChord = PROGRESSIONS.dawn[0];
  }

  async start() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    await this.ctx.resume();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.master.gain.linearRampToValueAtTime(this.MASTER, ctx.currentTime + 4);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 38;
    hp.Q.value = 0.7;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -20;
    glue.knee.value = 10;
    glue.ratio.value = 3;
    glue.attack.value = 0.012;
    glue.release.value = 0.25;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.12;
    const clip = ctx.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) {
      const x = (i / 2047) * 2 - 1;
      curve[i] = (Math.tanh(1.4 * x) / Math.tanh(1.4)) * 0.71;
    }
    clip.curve = curve;
    clip.oversample = '4x';
    this.master.connect(hp).connect(glue).connect(limiter).connect(clip).connect(ctx.destination);
    this.voiceBus = ctx.createGain();
    this.voiceBus.gain.value = 1;
    this.voiceBus.connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(3.4, 2.6);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.3;
    const rhp = ctx.createBiquadFilter();
    rhp.type = 'highpass';
    rhp.frequency.value = 160;
    const rlp = ctx.createBiquadFilter();
    rlp.type = 'lowpass';
    rlp.frequency.value = 6500;
    this.reverb.connect(rhp).connect(rlp).connect(this.wet).connect(this.master);
    this.dry = ctx.createGain();
    this.dry.connect(this.master);

    const DRY_ONLY = new Set(['bass', 'kick', 'heart']);
    for (const name of Object.keys(this.targets)) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.dry);
      if (!DRY_ONLY.has(name)) g.connect(this.reverb);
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
    // crossfade the tail into the head so the loop seam doesn't tick
    const xf = Math.floor(ctx.sampleRate * 0.5);
    for (let i = 0; i < xf; i++) {
      const k = i / xf;
      d[i] = d[i] * k + d[len - xf + i] * (1 - k);
    }
    const body = len - xf;
    const buf2 = ctx.createBuffer(1, body, ctx.sampleRate);
    buf2.getChannelData(0).set(d.subarray(0, body));
    const src = ctx.createBufferSource();
    src.buffer = buf2;
    src.loop = true;
    const whp = ctx.createBiquadFilter();
    whp.type = 'highpass';
    whp.frequency.value = 80;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 600;
    bp.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 350;
    lfo.connect(lfoGain).connect(bp.frequency);
    src.connect(whp).connect(bp).connect(this.stems.wind);
    src.start();
    lfo.start();
  }

  setCombo(combo) {
    this.combo = combo;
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

  applyMasterGain() {
    if (!this.ctx) return;
    const duckMult = this.ducking ? 0.62 : 1.0;
    const target = this.muted ? 0.0001 : this.MASTER * this.musicVol * duckMult;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    if (this.droneGain) {
      this.setCombo(this.combo);
    }
  }

  setMusicVolume(v) {
    this.musicVol = Math.max(0, Math.min(1, v));
    this.applyMasterGain();
  }

  setVoiceVolume(v) {
    this.voiceVol = Math.max(0, Math.min(1, v));
    if (!this.ctx) return;
    this.voiceBus.gain.setTargetAtTime(this.muted ? 0.0001 : this.voiceVol, this.ctx.currentTime, 0.05);
  }

  setMuted(m) {
    this.muted = m;
    this.applyMasterGain();
    if (this.ctx) {
      this.voiceBus.gain.setTargetAtTime(m ? 0.0001 : this.voiceVol, this.ctx.currentTime, 0.1);
    }
  }

  duck(on) {
    this.ducking = on;
    this.applyMasterGain();
  }

  flourish(degree = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.02;
    for (let i = 0; i < 3; i++) {
      const d = degree + i;
      const n = 72 + PENTA[((d % 5) + 5) % 5] + Math.floor(d / 5) * 12;
      this.pluck(midi(n + 12), t + i * 0.08, 0.35);
    }
  }

  warmSwell(degree = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.02;
    const base = 48 + PENTA[((degree % 5) + 5) % 5];
    const chord = [base, base + 4, base + 7];
    const dur = 2.4;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 650;
    f.connect(this.stems.pad || this.dry);
    for (const n of chord) {
      this.tone('sawtooth', midi(n), t, dur, 0.025, f, 0.45);
    }
  }

  deepChime(degree = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.02;
    const n = 48 + PENTA[((degree % 5) + 5) % 5];
    this.bell(midi(n), t, 0.4, 'choir', 3.2);
  }

  echoNote() {
    if (!this.ctx || this.muted || !this.melody.length) return;
    const last = this.melody[this.melody.length - 1];
    const t = this.ctx.currentTime + 0.02;
    this.bell(midi(last.note), t, 0.32, 'box', 2.0);
  }

  lullabyHarpFlourish() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.04;
    for (let i = 0; i < 12; i++) {
      const degree = i;
      const n = 60 + PENTA[((degree % 5) + 5) % 5] + Math.floor(degree / 5) * 12;
      this.pluck(midi(n), t + i * 0.10, 0.28);
    }
  }

  rollWhoosh(intensity = 1) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const dur = 0.42;
    const peakGain = 0.08 * intensity;

    // Soft pinkish filtered air whoosh
    const noiseLen = Math.floor(ctx.sampleRate * dur);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.09;
      b1 = 0.96 * b1 + white * 0.15;
      b2 = 0.57 * b2 + white * 0.55;
      data[i] = (b0 + b1 + b2 + white * 0.5) * 0.08;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.2, t);
    bp.frequency.setValueAtTime(320, t);
    bp.frequency.exponentialRampToValueAtTime(900, t + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(360, t + dur);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, t);
    noiseGain.gain.linearRampToValueAtTime(peakGain, t + dur * 0.35);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    noiseSrc.connect(bp).connect(noiseGain);
    noiseGain.connect(this.stems.wind || this.dry);
    if (this.reverb) noiseGain.connect(this.reverb);
    noiseSrc.start(t);
    noiseSrc.stop(t + dur + 0.02);
  }

  soarBreath(intensity = 1) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const dur = 0.55;
    const peakGain = 0.04 * Math.min(1.2, intensity);

    const noiseLen = Math.floor(ctx.sampleRate * dur);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.98 * b0 + white * 0.12;
      b1 = 0.92 * b1 + white * 0.18;
      data[i] = (b0 + b1) * 0.05;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(450, t);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(0.85, t);
    bp.frequency.setValueAtTime(520, t);
    bp.frequency.exponentialRampToValueAtTime(1020, t + dur * 0.4);
    bp.frequency.exponentialRampToValueAtTime(480, t + dur);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, t);
    noiseGain.gain.linearRampToValueAtTime(peakGain, t + dur * 0.3);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    noiseSrc.connect(hp).connect(bp).connect(noiseGain);
    noiseGain.connect(this.stems.wind || this.dry);
    if (this.reverb) noiseGain.connect(this.reverb);
    noiseSrc.start(t);
    noiseSrc.stop(t + dur + 0.02);
  }

  fluteBreath(midiNote = 76, intensity = 1.0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const dur = 0.85;
    const peakGain = 0.032 * Math.min(1.2, intensity);
    const freq = midi(midiNote);

    // 1. Warm sine body with organic micro-vibrato
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0, t);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.008, t + 0.35); // subtle pitch vibrato
    lfo.connect(lfoGain).connect(osc.frequency);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, t);
    oscGain.gain.linearRampToValueAtTime(peakGain, t + 0.16);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    // 2. Whispering breath air
    const breathLen = Math.floor(ctx.sampleRate * 0.45);
    const breathBuf = ctx.createBuffer(1, breathLen, ctx.sampleRate);
    const bData = breathBuf.getChannelData(0);
    for (let i = 0; i < breathLen; i++) bData[i] = (Math.random() * 2 - 1) * 0.02;
    const breathSrc = ctx.createBufferSource();
    breathSrc.buffer = breathBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 480;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(2400, freq * 1.5);
    bp.Q.value = 2.4;

    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.0001, t);
    breathGain.gain.linearRampToValueAtTime(peakGain * 0.4, t + 0.1);
    breathGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

    breathSrc.connect(hp).connect(bp).connect(breathGain);

    osc.connect(oscGain);
    const out = this.reverb || this.stems.pad || this.dry;
    oscGain.connect(out);
    breathGain.connect(out);

    osc.start(t);
    lfo.start(t);
    breathSrc.start(t);
    osc.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
    breathSrc.stop(t + 0.5);
  }

  furinChime(basePitch = 84, count = 2, pan = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.01;
    const out = this.reverb || this.stems.box || this.dry;

    for (let c = 0; c < count; c++) {
      const strikeT = t0 + c * 0.045;
      const noteMidi = basePitch + (c === 1 ? 5 : c === 2 ? 7 : 0);
      const f0 = midi(noteMidi);
      // Inharmonic partials of a porcelain bell
      const partials = [1.0, 2.76, 5.4];
      const partialGains = [0.022, 0.011, 0.004];

      const chimePanVal = Math.max(-0.85, Math.min(0.85, pan + (c - (count - 1) * 0.5) * 0.25));
      const panner = (ctx.createStereoPanner && chimePanVal !== 0) ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.setValueAtTime(chimePanVal, strikeT);
        panner.connect(out);
      }

      for (let p = 0; p < partials.length; p++) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0 * partials[p], strikeT);

        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1400, strikeT);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, strikeT);
        g.gain.linearRampToValueAtTime(partialGains[p], strikeT + 0.004);
        const decay = 0.65 / (1 + p * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, strikeT + decay);

        osc.connect(hp).connect(g).connect(panner || out);
        osc.start(strikeT);
        osc.stop(strikeT + decay + 0.02);
      }
    }
  }

  zapImpact(degree = 0, intensity = 1, pan = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const pentIndex = ((degree % 5) + 5) % 5;
    const rootNote = 72 + PENTA[pentIndex] + Math.floor(degree / 5) * 12;
    const baseFreq = midi(rootNote);

    // 1. Soft miniature snap
    const snapLen = Math.floor(ctx.sampleRate * 0.03);
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      snapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snapLen * 0.22));
    }
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = snapBuf;
    const snapHp = ctx.createBiquadFilter();
    snapHp.type = 'highpass';
    snapHp.frequency.setValueAtTime(2600, t);
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.05 * intensity, t);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
    snapSrc.connect(snapHp).connect(snapGain).connect(this.dry);
    snapSrc.start(t);
    snapSrc.stop(t + 0.03);

    // 2. High crystal chime
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const fmGain = ctx.createGain();

    car.type = 'triangle';
    car.frequency.setValueAtTime(baseFreq * 2, t);
    car.frequency.exponentialRampToValueAtTime(baseFreq * 0.9, t + 0.16);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(baseFreq * 3.56, t);
    mod.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, t + 0.12);

    modGain.gain.setValueAtTime(baseFreq * 1.5 * intensity, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + 0.12);

    fmGain.gain.setValueAtTime(0.0001, t);
    fmGain.gain.linearRampToValueAtTime(0.08 * intensity, t + 0.004);
    fmGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

    const panVal = Math.max(-0.85, Math.min(0.85, pan));
    const panner = (ctx.createStereoPanner && panVal !== 0) ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(panVal, t);
      panner.connect(this.stems.box || this.dry);
    }

    mod.connect(modGain).connect(car.frequency);
    car.connect(fmGain);
    fmGain.connect(panner || this.stems.box || this.dry);
    if (this.reverb) fmGain.connect(this.reverb);

    car.start(t);
    mod.start(t);
    car.stop(t + 0.26);
    mod.stop(t + 0.26);

    // 3. Pentatonic crystalline shimmer sparkles
    const sparkles = [baseFreq * 2, midi(rootNote + 12 + 7), midi(rootNote + 24)];
    for (let idx = 0; idx < sparkles.length; idx++) {
      const st = t + 0.025 + idx * 0.035;
      const sOsc = ctx.createOscillator();
      const sGain = ctx.createGain();
      sOsc.type = 'sine';
      sOsc.frequency.setValueAtTime(sparkles[idx], st);
      sGain.gain.setValueAtTime(0.0001, st);
      sGain.gain.linearRampToValueAtTime(0.06 * intensity, st + 0.003);
      sGain.gain.exponentialRampToValueAtTime(0.0001, st + 0.15);
      sOsc.connect(sGain).connect(this.stems.harp || this.dry);
      sOsc.start(st);
      sOsc.stop(st + 0.18);
    }
  }

  birdChirp(t) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 2600 + Math.random() * 800;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, t + 0.04);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.96, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.032, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g).connect(this.wet);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  frostChime(t) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const f = 3400 + Math.random() * 600;
    osc.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.026, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(g).connect(this.wet);
    osc.start(t);
    osc.stop(t + 0.38);
  }

  async loadVoice(url) {
    const ctx = this.ctx;
    const res = await fetch(url);
    const buf = await ctx.decodeAudioData(await res.arrayBuffer());
    return buf;
  }

  playVoice(buf, vol = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    const t = ctx.currentTime + 0.02;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(this.muted ? 0.0001 : vol, t + 0.2);
    g.gain.setValueAtTime(this.muted ? 0.0001 : vol, t + Math.max(0.3, buf.duration - 0.3));
    g.gain.linearRampToValueAtTime(0.0001, t + buf.duration);
    src.buffer = buf;
    src.connect(g).connect(this.voiceBus);
    src.start(t);
    return buf.duration;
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
      if (this.nextTime < ctx.currentTime - 0.05 && this.step % STEPS_PER_BAR !== 0 && !this.replay.has(this.step)) {
        // main thread stalled: skip stale filler notes, but never the bar starts or replay notes
        this.nextTime += STEP;
        this.step++;
        continue;
      }
      this.scheduleStep(this.step, Math.max(this.nextTime, ctx.currentTime + 0.005));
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

    if (this.currentChord !== chord) {
      this.currentChord = chord;
    }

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

    // Natural seasonal ambient accents
    if (s === 2 && (act === 'dawn' || act === 'play') && bar % 4 === 1) {
      this.birdChirp(t);
    }
    if (s === 4 && act === 'winter' && bar % 3 === 0) {
      this.frostChime(t);
    }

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

  bell(freq, t, vel, stem = 'box', dur = 1.8, pan = 0) {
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
    g.gain.linearRampToValueAtTime(0.15 * vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    mod.connect(mg).connect(car.frequency);

    const panVal = Math.max(-0.85, Math.min(0.85, pan));
    if (ctx.createStereoPanner && panVal !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(panVal, t);
      car.connect(g).connect(panner).connect(this.stems[stem]);
    } else {
      car.connect(g).connect(this.stems[stem]);
    }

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
    for (const n of chord) this.tone('sine', midi(n + 24), t, dur + 1, 0.055, this.stems.choir, dur * 0.5);
  }

  bass(note, t, dur) {
    this.tone('sine', midi(note + 12), t, dur, 0.24, this.stems.bass, 0.02);
    this.tone('sine', midi(note + 24), t, dur, 0.06, this.stems.bass, 0.02);
  }

  kick(t, vel) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.4 * vel, t + 0.004);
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
    g.gain.linearRampToValueAtTime(0.42 * vel, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.stems.heart);
    o.start(t);
    o.stop(t + 0.25);
  }

  playNote(degree, octave = 0, rec = true, pan = 0) {
    if (!this.ctx) return;
    const note = 72 + octave * 12 + PENTA[((degree % 5) + 5) % 5] + Math.floor(degree / 5) * 12;
    this.pending.push({ note, rec, pan });
  }

  flushPending(step, t) {
    if (!this.pending.length || step % 1 !== 0) return;
    const bar = Math.floor(step / STEPS_PER_BAR);
    const act = actForBar(bar);
    const batch = this.pending.splice(0, 3);
    this.pending.length = 0;
    const vel = 0.75 / Math.sqrt(batch.length);
    for (const { note, rec, pan } of batch) {
      this.bell(midi(Math.min(note, 96)), t, rec ? vel : vel * 0.6, 'harp', 2.2, pan || 0);
      if (rec && act !== 'release') this.melody.push({ step, note });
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
    if (this.droneVoices) {
      for (const v of this.droneVoices) {
        try { v.osc.stop(); } catch (e) {}
      }
    }
    if (this.droneLfo) {
      try { this.droneLfo.stop(); } catch (e) {}
    }
    if (this.ctx) this.ctx.close();
  }
}
