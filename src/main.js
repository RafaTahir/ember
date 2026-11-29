import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect } from 'postprocessing';
import { AudioEngine, actForBar, TOTAL_BARS, RELEASE_BAR } from './audio/engine.js';
import { createWorld } from './world.js';
import { createSparks, buzz, dotTexture } from './fx.js';
import { createUI } from './ui.js';

const canvas = document.getElementById('game');
const title = document.getElementById('title');
const coarse = window.matchMedia('(pointer: coarse)').matches;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const debug = new URLSearchParams(location.search).has('debug');

const qOverride = parseFloat(new URLSearchParams(location.search).get('q'));
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
const maxRatio = coarse ? 2.25 : 3;
let pixelRatio = Math.min(window.devicePixelRatio, maxRatio);
if (!coarse) {
  const mp = window.innerWidth * window.innerHeight;
  pixelRatio = Math.min(pixelRatio, Math.max(1, Math.sqrt(8e6 / mp)));
}
if (qOverride > 0) pixelRatio = qOverride;
renderer.setPixelRatio(pixelRatio);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x2a1c30, 0.05);

const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 220);
camera.position.set(0, 1.2, 6);

const bloom = new BloomEffect({ intensity: reduce ? 0.7 : 0.95, luminanceThreshold: 0.92, luminanceSmoothing: 0.1, mipmapBlur: true, radius: 0.5 });
const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.55 });
const toneMap = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
const composer = new EffectComposer(renderer, { multisampling: coarse ? 0 : 4, frameBufferType: THREE.HalfFloatType });
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new EffectPass(camera, bloom, toneMap, vignette, ...(coarse ? [new SMAAEffect()] : [])));

const ambient = new THREE.HemisphereLight(0xffd9a0, 0x1a1030, 0.5);
scene.add(ambient);
const sunLight = new THREE.DirectionalLight(0xffc890, 1.0);
sunLight.position.set(-18, 26, -30);
scene.add(sunLight);
const flame = new THREE.PointLight(0xffa24a, 18, 24, 2);
scene.add(flame);

const lantern = new THREE.Group();
const paperMat = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xff9a3c, emissiveIntensity: 1.1, roughness: 0.85, side: THREE.DoubleSide });
{
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    prof.push(new THREE.Vector2(0.16 + Math.sin(u * Math.PI) * 0.2 + (u > 0.5 ? 0 : 0.02), (u - 0.5) * 0.7));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), paperMat);
  lantern.add(body);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x5a3418, roughness: 0.7 });
  for (let i = 0; i < 12; i++) {
    const rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(prof.map((p) => new THREE.Vector3(p.x + 0.004, p.y, 0))), 16, 0.005, 4), ribMat);
    rib.rotation.y = (i / 12) * Math.PI * 2;
    lantern.add(rib);
  }
  for (const y of [-0.35, 0.35]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 32), ribMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    lantern.add(ring);
  }
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.8 }));
  tassel.position.y = -0.5;
  tassel.rotation.x = Math.PI;
  lantern.add(tassel);
}
const flameCore = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
flameCore.material.color.setRGB(3, 2, 0.8);
lantern.add(flameCore);
const flameGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xff9a3c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
flameGlow.scale.setScalar(1.3);
lantern.add(flameGlow);
scene.add(lantern);

const world = createWorld(scene, camera, { coarse });
const sparks = createSparks(scene, 700);

const ACTS = {
  dawn:    { fog: 0.017, amb: 0.5, ambCol: 0x9a8aa8, li: 0.5, lc: 0xff9a70, orb: 0xffd29a, stems: { box: 1.0, pad: 0.5, wind: 0.08 } },
  play:    { fog: 0.005, amb: 1.2, ambCol: 0xcfe6ff, li: 2.4, lc: 0xfff0c8, orb: 0xffe27a, stems: { box: 0.35, pad: 0.5, harp: 0.7, bass: 0.55, kick: 0.35, wind: 0.05 } },
  autumn:  { fog: 0.011, amb: 0.8, ambCol: 0xffc38a, li: 1.8, lc: 0xff9a50, orb: 0xff9a4a, stems: { box: 0.3, pad: 0.55, strings: 0.7, harp: 0.35, bass: 0.4, wind: 0.15 } },
  winter:  { fog: 0.017, amb: 0.55, ambCol: 0x7a9ad0, li: 0.7, lc: 0x9ec8ff, orb: 0xa8d4ff, stems: { heart: 0.6, wind: 0.3, pad: 0.2 } },
  release: { fog: 0.008, amb: 1.2, ambCol: 0xffd6ec, li: 2.2, lc: 0xffd8a0, orb: 0xfff0c0, stems: { box: 0.5, pad: 0.5, harp: 0.6, strings: 0.65, choir: 0.75, bass: 0.4, wind: 0.05 } },
};

const NARRATION = [
  ['d1', 0.6], ['d2', 2.6], ['d3', 4.8], ['d4', 7.1], ['k1', 9.0],
  ['p1', 11.5], ['p2', 14.5], ['p3', 17], ['k2', 19.2], ['p4', 21.6], ['p5', 25.5],
  ['a1', 32], ['k3', 34.2], ['a2', 36.8], ['a3', 41], ['a4', 45],
  ['w1', 51.5], ['k4', 54.5], ['w2', 58], ['w3', 63.5],
  ['r1', 68.5], ['r2', 73.5], ['r3', 77], ['r4', 82.5], ['r5', 86.5], ['r6', 88.5],
];
const voice = { manifest: null, buffers: {}, played: new Set() };
async function loadVoices() {
  try {
    const res = await fetch('/voice/manifest.json');
    voice.manifest = await res.json();
    await Promise.all(NARRATION.map(async ([id]) => {
      try { voice.buffers[id] = await audio.loadVoice(`/voice/${id}.mp3`); } catch (e) { /* caption only */ }
    }));
  } catch (e) {
    voice.manifest = {};
  }
}
let voiceUntil = 0;
const levelQueue = [];
function speak(id) {
  const info = voice.manifest && voice.manifest[id];
  if (!info) return;
  ui.say(info.text, Math.max(3200, info.duration * 1000 + 600));
  const buf = voice.buffers[id];
  if (buf && !audio.muted) {
    audio.playVoice(buf, 1.0);
    audio.duck(true);
    voiceUntil = audio.ctx.currentTime + buf.duration + 0.4;
  }
}
function narrate(bar) {
  if (!voice.manifest) return;
  const free = !voiceUntil || audio.ctx.currentTime > voiceUntil;
  if (voiceUntil && free) {
    voiceUntil = 0;
    audio.duck(false);
  }
  if (!free) return;
  for (const [id, start] of NARRATION) {
    if (voice.played.has(id) || bar < start) continue;
    voice.played.add(id);
    if (bar > start + 1.5) continue;
    speak(id);
    return;
  }
  if (levelQueue.length) speak(levelQueue.shift());
}

let stars = 0;
let actOrbs = 0;
let xp = 0;
let level = 1;
let calmUntil = 0;
const XP_PER_STAR = 450;
const LEVEL_AT = [0, 3, 6, 9, 12];
const LEVEL_NAME = ['ember', 'bloom', 'wings', 'lanterns', 'sky'];
const LEVEL_LINE = [null, 'l2', 'l3', 'l4', 'l5'];
const LIGHT = {
  gold:  { col: 0xffd27a, name: 'memory' },
  green: { col: 0x7ae89a, name: 'growth' },
  rose:  { col: 0xff8fb8, name: 'warmth' },
  blue:  { col: 0x8cc8ff, name: 'calm' },
  echo:  { col: 0xfff6d6, name: 'echo' },
};
const FAVOURITE = { dawn: 'gold', play: 'green', autumn: 'rose', winter: 'blue', release: null };

const LEVEL_STEM_BOOSTS = {
  1: {},
  2: { harp: 0.35 },
  3: { harp: 0.35, choir: 0.25 },
  4: { harp: 0.45, choir: 0.4, strings: 0.45 },
  5: { harp: 0.6, choir: 0.6, strings: 0.65 },
};

function refreshStems() {
  if (!currentAct) return;
  const a = ACTS[currentAct];
  const boost = LEVEL_STEM_BOOSTS[level] || {};
  const merged = { box: 0, pad: 0, harp: 0, bass: 0, strings: 0, kick: 0, wind: 0, heart: 0, choir: 0, ...a.stems };
  for (const [stem, val] of Object.entries(boost)) {
    merged[stem] = Math.max(merged[stem] || 0, val);
  }
  audio.setStems(merged);
}

function lightStar(n = 1) {
  const before = stars;
  stars = Math.min(12, stars + n);
  if (stars > before) {
    ui.setStars(stars);
    buzz(30);
    sparks.burst(lantern.position, 0xffe6a0, 40, 4, 2, 0.5);
    while (level < 5 && stars >= LEVEL_AT[level]) {
      level++;
      world.setLevel(level);
      refreshStems();
      levelQueue.push(LEVEL_LINE[level - 1]);
      ui.levelUp(LEVEL_NAME[level - 1]);
      world.bloomPulse();
      buzz([40, 60, 40, 60, 80]);
    }
  }
}
function addXp(n) {
  xp += n;
  while (stars < 12 && xp >= (stars + 1) * XP_PER_STAR) lightStar(1);
  ui.setXp(stars >= 12 ? 1 : (xp - stars * XP_PER_STAR) / XP_PER_STAR, level, LEVEL_NAME[level - 1]);
}
let holdSeconds = 0;

const SETTINGS_KEY = 'ember_settings';
let settings = { musicVol: 1.0, voiceVol: 1.0, reducedMotion: false };
try {
  const saved = localStorage.getItem(SETTINGS_KEY);
  if (saved) settings = { ...settings, ...JSON.parse(saved) };
} catch (e) {}
let reducedMotion = Boolean(settings.reducedMotion) || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      musicVol: audio.musicVol,
      voiceVol: audio.voiceVol,
      reducedMotion,
    }));
  } catch (e) {}
}

const BEST_KEY = 'ember_best';
function getBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}
function saveBest(count, starCount, lvl) {
  let best = getBest();
  const current = { count, stars: starCount, level: lvl };
  if (!best || current.stars > best.stars || (current.stars === best.stars && current.count > best.count)) {
    best = current;
    try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) {}
  }
  return best;
}

const audio = new AudioEngine();
audio.setMusicVolume(settings.musicVol);
audio.setVoiceVolume(settings.voiceVol);
let paused = false;
let started = false;
let perfActive = window.location.search.includes('perf');

function replayLullaby() {
  if (!audio.ctx) return;
  audio.buildReplay();
  audio.setStems({ box: 0.5, pad: 0.5, harp: 0.6, strings: 0.7, choir: 0.75, bass: 0.4, wind: 0.05 });
  ui.say('listening to the notes you gathered...', 4000);
  buzz([60, 100, 60]);
  sparks.burst(lantern.position, 0xffe6a0, 140, 5, 2.5);
}

const ui = createUI({
  onToggleMute: () => {
    audio.setMuted(!audio.muted);
    ui.setMuted(audio.muted);
  },
  onResume: () => setPaused(false),
  onRestart: () => location.reload(),
  onReplayLullaby: () => replayLullaby(),
  onSetMusicVolume: (v) => {
    audio.setMusicVolume(v);
    saveSettings();
  },
  onSetVoiceVolume: (v) => {
    audio.setVoiceVolume(v);
    saveSettings();
  },
  onToggleReducedMotion: (v) => {
    reducedMotion = v;
    saveSettings();
  },
  initialSettings: {
    musicVol: settings.musicVol,
    voiceVol: settings.voiceVol,
    reducedMotion,
  },
});
if (perfActive) ui.showPerf(true);

function setPaused(p) {
  if (!started || p === paused) return;
  paused = p;
  ui.setPaused(p);
  if (audio.ctx) (p ? audio.ctx.suspend() : audio.ctx.resume()).catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setPaused(true);
});
window.addEventListener('blur', () => setPaused(true));

const input = { hold: false, tx: 0, ty: 0, pointer: false };
const keys = new Set();

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'escape') {
    setPaused(!paused);
    return;
  }
  if (k === 'p') {
    perfActive = !perfActive;
    ui.showPerf(perfActive);
    return;
  }
  keys.add(k);
  if (e.key === ' ') {
    input.hold = true;
    e.preventDefault();
  }
  if (k === 'm') {
    audio.setMuted(!audio.muted);
    ui.setMuted(audio.muted);
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
  if (e.key === ' ') input.hold = false;
});
function pointerToTarget(e) {
  input.tx = (e.clientX / window.innerWidth) * 2 - 1;
  input.ty = -((e.clientY / window.innerHeight) * 2 - 1);
}
canvas.addEventListener('pointerdown', (e) => {
  input.pointer = true;
  input.hold = true;
  pointerToTarget(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (input.pointer || e.pointerType === 'mouse') pointerToTarget(e);
});
window.addEventListener('pointerup', () => {
  input.pointer = false;
  input.hold = false;
});
window.addEventListener('pointercancel', () => {
  input.pointer = false;
  input.hold = false;
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

const ORB_COUNT = 40;
const orbGeo = new THREE.SphereGeometry(0.18, 12, 12);
const orbMats = {};
const orbHaloTex = dotTexture();
for (const [k, v] of Object.entries(LIGHT)) {
  orbMats[k] = new THREE.MeshStandardMaterial({ color: 0x120a04, emissive: v.col, emissiveIntensity: 2.4, roughness: 0.4 });
}
const orbs = [];
for (let i = 0; i < ORB_COUNT; i++) {
  const m = new THREE.Mesh(orbGeo, orbMats.gold);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbHaloTex, color: 0xffd27a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.3);
  m.add(halo);
  m.visible = false;
  scene.add(m);
  orbs.push({ mesh: m, halo, active: false, degree: 0, drift: 0, kind: 'gold', fav: false });
}

const motes = new THREE.Points(
  new THREE.BufferGeometry(),
  new THREE.PointsMaterial({ color: 0xffe6b8, size: 0.09, map: dotTexture(), transparent: true, opacity: 0.85, depthWrite: false })
);
const MOTES = coarse ? 450 : 750;
const motePos = new Float32Array(MOTES * 3);
for (let i = 0; i < MOTES; i++) {
  motePos[i * 3] = (Math.random() - 0.5) * 40;
  motePos[i * 3 + 1] = (Math.random() - 0.5) * 20;
  motePos[i * 3 + 2] = -Math.random() * 80 + 10;
}
motes.geometry.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
motes.frustumCulled = false;
scene.add(motes);

let currentAct = null;
let nextOrbAt = 0;
let degreeWalk = 0;
let flameSize = 1;
let finished = false;
let ended = false;
let collected = 0;
let combo = 0;
let comboTimer = 0;
const ambTarget = new THREE.Color();
const lightTarget = new THREE.Color();
const tmpV = new THREE.Vector3();

function updateFlow() {
  if (currentAct === 'play') audio.targets.strings = Math.min(0.6, combo * 0.07);
}

function applyAct(act, instant = false) {
  currentAct = act;
  actOrbs = 0;
  ui.setFavourite(FAVOURITE[act], LIGHT);
  world.setAct(act, instant);
  refreshStems();
  if (act === 'autumn') world.placeSwing(lantern.position.z - 52);
  if (act === 'winter') {
    buzz([60, 400, 60, 700]);
    ui.hint(coarse ? 'touch and hold to keep the light up' : 'hold space or click to keep the light up', 8000);
  }
  if (act === 'release') {
    audio.buildReplay();
    sparks.burst(lantern.position, 0xffe0a0, 220, 7, 3.4, 0.5);
    buzz([200, 100, 200]);
  }
}

audio.onBar = (bar, act) => {
  if (act === 'winter' && bar % 2 === 0) buzz([40, 120, 40]);
  if (bar === 2) ui.hint(coarse ? 'drag to guide the light' : 'move to guide the light', 6000);
  if (bar === 69) ui.hint('you can let go now', 5000);
  if (bar >= TOTAL_BARS - 1 && !finished) finished = true;
};
audio.onReplay = () => {
  sparks.burst(lantern.position, 0xfff0c0, 18, 3, 1.6, 0.6);
  buzz(12);
  lightStar(1);
};

function spawnOrb(spread) {
  const o = orbs.find((x) => !x.active);
  if (!o) return;
  o.active = true;
  o.degree = degreeWalk = Math.max(-3, Math.min(9, degreeWalk + Math.round((Math.random() - 0.5) * 3)));
  o.drift = currentAct === 'autumn' ? (Math.random() - 0.5) * 2 : 0;
  const fav = FAVOURITE[currentAct];
  const r = Math.random();
  const pool = Object.keys(LIGHT).filter((k) => k !== fav && k !== 'echo');
  let chosen = currentAct === 'dawn' ? 'gold' : fav && r < 0.34 ? fav : pool[Math.floor(Math.random() * pool.length)];
  if (currentAct !== 'dawn' && stars >= 3 && Math.random() < 0.08) {
    chosen = 'echo';
  }
  o.kind = chosen;
  o.fav = o.kind === fav;
  o.mesh.material = orbMats[o.kind] || orbMats.gold;
  o.halo.material.color.setHex(LIGHT[o.kind].col);
  o.mesh.userData.base = o.fav ? 1.35 : 1;
  o.mesh.position.set((Math.random() - 0.5) * spread, (Math.random() - 0.3) * (spread * 0.5), lantern.position.z - 45);
  o.mesh.visible = true;
}

function collect(o) {
  o.active = false;
  o.mesh.visible = false;
  const kind = o.kind;
  audio.playNote(o.degree);
  sparks.burst(o.mesh.position, LIGHT[kind].col, o.fav ? 26 : 12, 2.4, 1.1);
  buzz(o.fav ? [18, 40, 30] : 18);
  collected++;
  actOrbs++;
  combo++;
  comboTimer = 3;
  const mult = 1 + Math.min(combo, 10) * 0.1;
  const base = currentAct === 'release' ? 20 : o.fav ? 30 : 10;
  addXp(Math.round(base * mult));
  if (kind === 'green') {
    world.bloomPulse();
    audio.flourish(o.degree);
  }
  if (kind === 'rose') {
    flameSize = Math.min(1.7, flameSize + 0.3);
    audio.warmSwell(o.degree);
  }
  if (kind === 'blue') {
    calmUntil = performance.now() + 7000;
    audio.deepChime(o.degree);
  }
  if (kind === 'echo') {
    audio.echoNote();
    sparks.burst(o.mesh.position, 0xffffff, 28, 3.2, 1.8);
  }
  if (o.fav) ui.favFlash(LIGHT[kind].name);
  updateFlow();
  flameSize = Math.min(1.7, flameSize + 0.05);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h, false);
  composer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

async function begin() {
  if (started) return;
  started = true;
  title.classList.add('hidden');
  try {
    await audio.start();
  } catch (e) {
    ui.hint('sound could not start', 5000);
  }
  ui.showControls();
  applyAct('dawn', true);
  loadVoices();
}
title.addEventListener('pointerdown', begin);
title.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') begin();
});

const clock = new THREE.Clock();
let slowTime = 0;
let qualityLevel = 0;
let sinceStart = 0;
let fpsFrames = 0;
let fpsTime = 0;
let lastFps = 60;
let lastMs = 16.6;

function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta();
  if (paused) return;
  const dt = Math.min(raw, 0.05);
  const t = clock.elapsedTime;

  fpsFrames++;
  fpsTime += raw;
  if (fpsTime >= 0.25) {
    lastFps = fpsFrames / fpsTime;
    lastMs = (fpsTime / fpsFrames) * 1000;
    fpsFrames = 0;
    fpsTime = 0;
    if (perfActive) {
      ui.updatePerf({
        fps: lastFps,
        ms: lastMs,
        dpr: pixelRatio,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        act: currentAct || 'dawn',
        bar: started && audio.ctx ? audio.barFloat : 0,
        stars,
        xp,
        levelName: LEVEL_NAME[level - 1],
      });
    }
  }

  if (keys.has('arrowleft') || keys.has('a')) input.tx -= dt * 1.8;
  if (keys.has('arrowright') || keys.has('d')) input.tx += dt * 1.8;
  if (keys.has('arrowup') || keys.has('w')) input.ty += dt * 1.8;
  if (keys.has('arrowdown') || keys.has('s')) input.ty -= dt * 1.8;

  const pad = (navigator.getGamepads && navigator.getGamepads()[0]) || null;
  if (pad) {
    if (Math.abs(pad.axes[0]) > 0.12) input.tx += pad.axes[0] * dt * 2;
    if (Math.abs(pad.axes[1]) > 0.12) input.ty -= pad.axes[1] * dt * 2;
    if (pad.buttons[0] && pad.buttons[0].pressed) input.hold = true;
    else if (!input.pointer && !keys.has(' ')) input.hold = false;
  }
  input.tx = Math.max(-1, Math.min(1, input.tx));
  input.ty = Math.max(-1, Math.min(1, input.ty));

  const bar = started && audio.ctx ? audio.barFloat : 0;
  const act = started ? actForBar(Math.max(0, Math.floor(bar))) : 'dawn';
  if (started && audio.ctx && act !== currentAct) applyAct(act);
  const a = ACTS[act];
  const spread = 9;

  const winter = act === 'winter';
  const handsOff = act === 'release' && bar < RELEASE_BAR + 4;
  const wantX = handsOff ? 0 : input.tx;
  const wantY = handsOff ? 0.55 : input.ty;

  let targetY = wantY * 4;
  if (winter) targetY -= input.hold ? 0.2 : 2.2;
  lantern.position.x += (wantX * spread * 0.5 - lantern.position.x) * Math.min(1, dt * 3.2);
  lantern.position.y += (targetY - lantern.position.y) * Math.min(1, dt * (winter ? 1.4 : 3.2));
  lantern.position.y += Math.sin(t * 0.8) * 0.004;
  const calm = performance.now() < calmUntil ? 0.65 : 1;
  lantern.position.z -= dt * calm * (act === 'dawn' ? 4 : winter ? 3 : 6);

  let size = 1;
  if (winter) size = input.hold ? 0.75 : 0.4;
  if (act === 'release') size = 1.6 + Math.sin(t * 0.6) * 0.1;
  flameSize += (size - flameSize) * Math.min(1, dt * 1.2);

  const flicker = 1 + Math.sin(t * 9) * 0.04 + Math.sin(t * 23) * 0.025;
  flame.position.copy(lantern.position);
  flame.intensity = 18 * flameSize * flicker;
  lantern.scale.setScalar(0.7 + flameSize * 0.3);
  paperMat.emissiveIntensity = 1.1 * flameSize * flicker;
  flameGlow.material.opacity = Math.min(1, 0.55 * flameSize * flicker);
  lantern.rotation.z = Math.sin(t * 0.9) * (reducedMotion ? 0.02 : 0.06);

  camera.position.x += (lantern.position.x * 0.6 - camera.position.x) * Math.min(1, dt * 2);
  camera.position.y += (lantern.position.y * 0.5 + 1.2 - camera.position.y) * Math.min(1, dt * 2);
  camera.position.z = lantern.position.z + 6;
  camera.lookAt(lantern.position.x * 0.5, lantern.position.y * 0.6, lantern.position.z - 6);

  const k = Math.min(1, dt * 0.8);
  scene.fog.density += (a.fog - scene.fog.density) * k;
  ambient.intensity += (a.amb - ambient.intensity) * k;
  ambient.color.lerp(ambTarget.set(a.ambCol), k);
  sunLight.intensity += (a.li - sunLight.intensity) * k;
  sunLight.color.lerp(lightTarget.set(a.lc), k);
  sunLight.position.set(camera.position.x - 18, 26, camera.position.z - 30);
  sunLight.target.position.set(camera.position.x, -9, camera.position.z - 40);
  sunLight.target.updateMatrixWorld();

  world.update(dt, t, reduce);

  // Micro-verb: Dawn window candles
  if (currentAct === 'dawn') {
    const newlyLit = world.checkCandles(lantern.position);
    if (newlyLit > 0) {
      audio.playNote(4, 1, false);
      sparks.burst(lantern.position, 0xffd27a, 22 * newlyLit, 2.6, 1.4);
      buzz(24);
      addXp(20 * newlyLit);
      ui.favFlash('candle lit');
    }
  }

  // Micro-verb: Autumn swing
  if (currentAct === 'autumn') {
    if (world.checkSwing(lantern.position)) {
      buzz(14);
    }
  }

  if (started && !finished) {
    if (lantern.position.z < nextOrbAt) {
      spawnOrb(spread);
      nextOrbAt = lantern.position.z - (winter ? 7 : act === 'autumn' ? 5.5 : 4);
    }
    for (const o of orbs) {
      if (!o.active) continue;
      o.mesh.position.x += o.drift * dt;
      o.mesh.position.y += Math.sin(t * 2 + o.degree) * dt * 0.1;
      o.mesh.scale.setScalar((o.mesh.userData.base || 1) * (1 + Math.sin(t * 5 + o.degree) * 0.12));
      if (o.mesh.position.z > camera.position.z) {
        o.active = false;
        o.mesh.visible = false;
      } else {
        const d = o.mesh.position.distanceTo(lantern.position);
        if (d < 4.5) o.mesh.position.lerp(lantern.position, Math.min(1, dt * (4.5 - d) * 0.9));
        if (d < 1.5) collect(o);
      }
    }
  }

  if (act === 'release' && (handsOff || input.pointer)) {
    tmpV.copy(lantern.position);
    tmpV.x += (Math.random() - 0.5) * 1.5;
    tmpV.y += (Math.random() - 0.5) * 1.5;
    sparks.burst(tmpV, 0xffe0a0, handsOff ? 2 : 1, 1.8, 2.0, 0.5);
  }
  sparks.update(dt);

  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) {
      combo = 0;
      updateFlow();
    }
  }

  if (started && audio.ctx) {
    narrate(bar);
    if (bar > 4.8) ui.showStars();
    if (bar > 9) ui.showLegend();
    if (winter && input.hold && flameSize > 0.6) {
      holdSeconds += dt;
      if (holdSeconds >= 1) {
        holdSeconds -= 1;
        addXp(5);
      }
    }
    if (bar >= 86.5 && stars < 12) lightStar(12 - stars);
    if (bar >= 86.5) ui.flareStars();
  }

  if (started && !ended && bar >= TOTAL_BARS + 1.5) {
    ended = true;
    const best = saveBest(collected, stars, level);
    ui.showEnd(collected, stars, level, LEVEL_NAME[level - 1], best);
  }

  const pos = motes.geometry.attributes.position;
  const fall = (act === 'autumn' ? -0.5 : winter ? -0.9 : act === 'release' ? 0.4 : 0.05) * (reduce ? 0.4 : 1);
  for (let i = 0; i < MOTES; i++) {
    let z = pos.getZ(i);
    if (z > camera.position.z + 2) z = camera.position.z - 70;
    pos.setZ(i, z);
    let y = pos.getY(i) + fall * dt;
    if (y < -10) y = 10;
    if (y > 10) y = -10;
    pos.setY(i, y);
    pos.setX(i, pos.getX(i) + Math.sin(t * 0.5 + i) * dt * 0.1);

    // Micro-verb: Winter snow parting around lantern while holding
    if (winter && input.hold) {
      const mx = pos.getX(i);
      const my = pos.getY(i);
      const mz = pos.getZ(i);
      const dx = mx - lantern.position.x;
      const dy = my - lantern.position.y;
      const dz = mz - lantern.position.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 20 && d2 > 0.04) {
        const d = Math.sqrt(d2);
        const push = (4.5 - d) * dt * 4.5;
        pos.setX(i, mx + (dx / d) * push);
        pos.setY(i, my + (dy / d) * push);
      }
    }
  }
  pos.needsUpdate = true;
  motes.material.color.set(a.orb);

  if (started) {
    sinceStart += dt;
    slowTime += raw > 0.034 ? raw : -raw * 0.5;
    if (slowTime < 0) slowTime = 0;
    if (!(qOverride > 0) && sinceStart > 4 && slowTime > 1.5 && qualityLevel < 4 && pixelRatio > 1) {
      qualityLevel++;
      slowTime = 0;
      pixelRatio = Math.max(1, pixelRatio - 0.25);
      resize();
    }
  }

  composer.render(dt);
}
frame();

if (debug) {
  window.__ember = {
    audio,
    input,
    get act() { return currentAct; },
    get collected() { return collected; },
    get quality() { return qualityLevel; },
    get stars() { return stars; },
    get xp() { return xp; },
    addXp,
    orbs,
    get level() { return level; },
    get pixelRatio() { return pixelRatio; },
    jump(bar) {
      audio.startTime -= (bar - audio.barFloat) * (60 / 72 / 2) * 8;
      audio.step = Math.ceil(bar * 8);
      audio.nextTime = audio.startTime + audio.step * (60 / 72 / 2);
      world.setAct(actForBar(Math.floor(bar)), true);
    },
    camera,
    lantern,
  };
}
