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
    this.droneVoices = [];
    this.droneGain = null;
    this.droneFilter = null;
    this.droneFormant = null;
    this.droneLfo = null;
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
    this.initHarmonicResonance();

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

  initHarmonicResonance() {
    const ctx = this.ctx;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    // Warm resonant lowpass filter whose cutoff frequency and Q swell with combo
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.setValueAtTime(620, ctx.currentTime);
    this.droneFilter.Q.setValueAtTime(1.8, ctx.currentTime);

    // Vocal formant peaking filter for ethereal singing overtone presence
    this.droneFormant = ctx.createBiquadFilter();
    this.droneFormant.type = 'peaking';
    this.droneFormant.frequency.setValueAtTime(1550, ctx.currentTime);
    this.droneFormant.Q.setValueAtTime(2.6, ctx.currentTime);
    this.droneFormant.gain.setValueAtTime(4.0, ctx.currentTime);

    this.droneGain.connect(this.droneFilter);
    this.droneFilter.connect(this.droneFormant);
    this.droneFormant.connect(this.dry);
    if (this.reverb) {
      const droneVerb = ctx.createGain();
      droneVerb.gain.value = 0.85;
      this.droneFormant.connect(droneVerb).connect(this.reverb);
    }

    // Voice specs: [type, octaveOffset, semitoneOffset, detuneCents, gainVal]
    // Fundamental root, choral 5th, octave overtones, and celestial singing overtones
    const voiceSpecs = [
      { type: 'sine', oct: 1, semi: 0, detune: -4, gain: 0.16 },
      { type: 'triangle', oct: 1, semi: 0, detune: 5, gain: 0.10 },
      { type: 'sine', oct: 1, semi: 7, detune: 2, gain: 0.14 },
      { type: 'sine', oct: 2, semi: 0, detune: -2, gain: 0.09 },
      { type: 'sine', oct: 2, semi: 7, detune: 4, gain: 0.08 },
      { type: 'sine', oct: 2, semi: 4, detune: -3, gain: 0.07 },
    ];

    const chord = this.currentChord || PROGRESSIONS.dawn[0];
    const rootMidi = chord[0];

    this.droneVoices = voiceSpecs.map((spec) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = spec.type;
      const note = rootMidi + spec.oct * 12 + spec.semi;
      osc.frequency.setValueAtTime(midi(note), ctx.currentTime);
      osc.detune.setValueAtTime(spec.detune, ctx.currentTime);
      g.gain.setValueAtTime(spec.gain, ctx.currentTime);
      osc.connect(g).connect(this.droneGain);
      osc.start();
      return { osc, spec, gain: g };
    });

    // Slow organic LFO modulating formant slightly for choral breathing effect
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(0.18, ctx.currentTime);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(90, ctx.currentTime);
    lfo.connect(lfoGain).connect(this.droneFormant.frequency);
    lfo.start();
    this.droneLfo = lfo;
  }

  setCombo(combo) {
    this.combo = combo;
    if (!this.ctx || !this.droneGain) return;
    const now = this.ctx.currentTime;
    const isMuted = this.muted;

    if (combo < 3) {
      // Below 3: crossfade out smoothly to near silence
      this.droneGain.gain.setTargetAtTime(0.0001, now, 0.45);
      this.droneFilter.frequency.setTargetAtTime(580, now, 0.5);
    } else {
      // combo >= 3: crossfade in ethereal overtone choir
      // Intensity swells with combo count: combo 3 is ~0.17, combo 8+ reaches 1.0+
      const intensity = Math.min(1.0, (combo - 2) / 6.0);

      // Volume swells with combo count
      const targetVol = isMuted ? 0.0001 : (0.13 + 0.22 * intensity) * this.musicVol;
      this.droneGain.gain.setTargetAtTime(targetVol, now, 0.35);

      // Harmonic brightness swells with combo count:
      // Filter cutoff opens from ~680 Hz at combo 3 up to 2800 Hz at high combo
      const cutoff = 680 + 2150 * Math.pow(intensity, 1.15);
      this.droneFilter.frequency.setTargetAtTime(cutoff, now, 0.3);
      this.droneFilter.Q.setTargetAtTime(1.8 + 2.5 * intensity, now, 0.3);

      // Vocal formant presence brightens
      const formantFreq = 1400 + 900 * intensity;
      const formantBoost = 4.0 + 8.5 * intensity;
      this.droneFormant.frequency.setTargetAtTime(formantFreq, now, 0.3);
      this.droneFormant.gain.setTargetAtTime(formantBoost, now, 0.3);
    }
  }

  updateResonancePitches(t = 0) {
    if (!this.ctx || !this.droneVoices.length || !this.currentChord) return;
    const rootMidi = this.currentChord[0];
    const when = t > 0 ? t : this.ctx.currentTime + 0.01;
    for (const v of this.droneVoices) {
      const note = rootMidi + v.spec.oct * 12 + v.spec.semi;
      const freq = midi(note);
      v.osc.frequency.setTargetAtTime(freq, when, 0.55);
    }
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

  rollWhoosh(intensity = 1) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const dur = 0.55;
    const peakGain = Math.min(0.35, 0.22 * intensity);

    // 1. Filtered pinkish noise sweep for rushing air
    const noiseLen = Math.floor(ctx.sampleRate * dur);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.16;
      b2 = 0.57 * b2 + white * 0.56926;
      data[i] = (b0 + b1 + b2 + white * 0.5362) * 0.12;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.8, t);
    bp.frequency.setValueAtTime(260, t);
    bp.frequency.exponentialRampToValueAtTime(1400, t + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(380, t + dur);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, t);
    noiseGain.gain.linearRampToValueAtTime(peakGain, t + dur * 0.35);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    noiseSrc.connect(bp).connect(noiseGain);
    noiseGain.connect(this.stems.wind || this.dry);
    if (this.reverb) noiseGain.connect(this.reverb);
    noiseSrc.start(t);
    noiseSrc.stop(t + dur + 0.02);

    // 2. Pitched sine aerodynamic vortex sweep
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + dur * 0.4);
    osc.frequency.exponentialRampToValueAtTime(160, t + dur);

    oscGain.gain.setValueAtTime(0.0001, t);
    oscGain.gain.linearRampToValueAtTime(peakGain * 0.45, t + dur * 0.3);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(oscGain);
    oscGain.connect(this.stems.pad || this.dry);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  zapImpact(degree = 0, intensity = 1) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const pentIndex = ((degree % 5) + 5) % 5;
    const rootNote = 72 + PENTA[pentIndex] + Math.floor(degree / 5) * 12;
    const baseFreq = midi(rootNote);

    // 1. Transient lightning snap crack
    const snapLen = Math.floor(ctx.sampleRate * 0.04);
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      snapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snapLen * 0.22));
    }
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = snapBuf;
    const snapHp = ctx.createBiquadFilter();
    snapHp.type = 'highpass';
    snapHp.frequency.setValueAtTime(2200, t);
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.14 * intensity, t);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);
    snapSrc.connect(snapHp).connect(snapGain).connect(this.dry);
    snapSrc.start(t);
    snapSrc.stop(t + 0.04);

    // 2. High-speed FM electric sparkle
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const fmGain = ctx.createGain();

    car.type = 'triangle';
    car.frequency.setValueAtTime(baseFreq * 2, t);
    car.frequency.exponentialRampToValueAtTime(baseFreq * 0.75, t + 0.18);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(baseFreq * 3.56, t);
    mod.frequency.exponentialRampToValueAtTime(baseFreq * 1.2, t + 0.15);

    modGain.gain.setValueAtTime(baseFreq * 4.2 * intensity, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + 0.14);

    fmGain.gain.setValueAtTime(0.0001, t);
    fmGain.gain.linearRampToValueAtTime(0.24 * intensity, t + 0.004);
    fmGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);

    mod.connect(modGain).connect(car.frequency);
    car.connect(fmGain);
    fmGain.connect(this.stems.box || this.dry);
    if (this.reverb) fmGain.connect(this.reverb);

    car.start(t);
    mod.start(t);
    car.stop(t + 0.35);
    mod.stop(t + 0.35);

    // 3. Pentatonic crystalline shimmer sparkles
    const sparkles = [baseFreq * 2, midi(rootNote + 12 + 7), midi(rootNote + 24)];
    for (let idx = 0; idx < sparkles.length; idx++) {
      const st = t + 0.025 + idx * 0.035;
      const sOsc = ctx.createOscillator();
      const sGain = ctx.createGain();
      sOsc.type = 'sine';
      sOsc.frequency.setValueAtTime(sparkles[idx], st);
      sGain.gain.setValueAtTime(0.0001, st);
      sGain.gain.linearRampToValueAtTime(0.09 * intensity, st + 0.003);
      sGain.gain.exponentialRampToValueAtTime(0.0001, st + 0.18);
      sOsc.connect(sGain).connect(this.stems.harp || this.dry);
      sOsc.start(st);
      sOsc.stop(st + 0.2);
    }

    // 4. Deep sub-bass ground resonant thud
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    const subFilter = ctx.createBiquadFilter();

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(125, t + 0.005);
    subOsc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    subOsc.frequency.setValueAtTime(38, t + 0.45);

    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(180, t);
    subFilter.frequency.linearRampToValueAtTime(75, t + 0.35);

    subGain.gain.setValueAtTime(0.0001, t);
    subGain.gain.linearRampToValueAtTime(0.48 * intensity, t + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);

    subOsc.connect(subFilter).connect(subGain).connect(this.stems.kick || this.dry);
    subOsc.start(t);
    subOsc.stop(t + 0.5);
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
      this.updateResonancePitches(t);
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
    g.gain.linearRampToValueAtTime(0.15 * vel, t + 0.005);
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

  playNote(degree, octave = 0, rec = true) {
    if (!this.ctx) return;
    const note = 72 + octave * 12 + PENTA[((degree % 5) + 5) % 5] + Math.floor(degree / 5) * 12;
    this.pending.push({ note, rec });
  }

  flushPending(step, t) {
    if (!this.pending.length || step % 1 !== 0) return;
    const bar = Math.floor(step / STEPS_PER_BAR);
    const act = actForBar(bar);
    const batch = this.pending.splice(0, 3);
    this.pending.length = 0;
    const vel = 0.75 / Math.sqrt(batch.length);
    for (const { note, rec } of batch) {
      this.bell(midi(Math.min(note, 96)), t, rec ? vel : vel * 0.6, 'harp', 2.2);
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
