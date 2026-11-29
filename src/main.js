import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, BrightnessContrastEffect, ChromaticAberrationEffect } from 'postprocessing';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AudioEngine, actForBar, TOTAL_BARS, RELEASE_BAR } from './audio/engine.js';
import { createWorld, groundH, GROUND_Y } from './world.js';
import { createSparks, buzz, dotTexture } from './fx.js';
import { createUI } from './ui.js';

const canvas = document.getElementById('game');
const title = document.getElementById('title');
const coarse = window.matchMedia('(pointer: coarse)').matches;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const debug = new URLSearchParams(location.search).has('debug');

const COMPLETED_KEY = 'ember_completed_journey';
function isJourneyCompleted() {
  try {
    const p = new URLSearchParams(location.search);
    if (p.has('secondJourney') || p.has('twilight')) return true;
    return localStorage.getItem(COMPLETED_KEY) === 'true';
  } catch (e) {
    return false;
  }
}
function markJourneyCompleted() {
  try {
    localStorage.setItem(COMPLETED_KEY, 'true');
  } catch (e) {}
}
const isTwilight = isJourneyCompleted();

if (isTwilight && title) {
  const purpose = title.querySelector('.purpose');
  if (purpose) {
    purpose.innerHTML = '<span style="color:#a5f3fc;letter-spacing:0.18em;font-size:1.05em;display:block;margin-bottom:0.3em">✦ Twilight Voyage ✦</span>Her second journey through shimmering aurora and altered constellations.<br/>Carry her flame once more into the quiet heavens.';
  }
}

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

const bloom = new BloomEffect({ intensity: reduce ? 0.6 : 0.85, luminanceThreshold: 0.94, luminanceSmoothing: 0.06, mipmapBlur: true, radius: 0.42 });
const contrast = new BrightnessContrastEffect({ contrast: 0.08, brightness: 0.015 });
const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.52 });
const toneMap = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
const chroma = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0, 0) });
const chromaOffset = new THREE.Vector2(0, 0);
const composer = new EffectComposer(renderer, { multisampling: 0, frameBufferType: THREE.HalfFloatType });
composer.addPass(new RenderPass(scene, camera));
const postEffects = [bloom, contrast, toneMap, vignette, chroma];
if (!coarse) postEffects.push(new SMAAEffect());
composer.addPass(new EffectPass(camera, ...postEffects));

const ambient = new THREE.HemisphereLight(0xffd9a0, 0x1a1030, 0.5);
scene.add(ambient);
const sunLight = new THREE.DirectionalLight(0xffc890, 1.0);
sunLight.position.set(-18, 26, -30);
scene.add(sunLight);
const flame = new THREE.PointLight(0xffa24a, 18, 24, 2);
scene.add(flame);

const lantern = new THREE.Group();
const paperMat = new THREE.MeshStandardMaterial({
  color: 0xfff2d4,
  emissive: isTwilight ? 0x5cd6ff : 0xff9438,
  emissiveIntensity: 1.15,
  roughness: 0.46,
  metalness: 0.04,
  side: THREE.DoubleSide,
});

const baseFlameColor = new THREE.Color(isTwilight ? 0x9be8ff : 0xffa24a);
const basePaperEmissive = new THREE.Color(isTwilight ? 0x5cd6ff : 0xff9438);
const currentFlameColor = baseFlameColor.clone();
const currentPaperEmissive = basePaperEmissive.clone();
const targetFlameColor = baseFlameColor.clone();
const targetPaperEmissive = basePaperEmissive.clone();

let tasselPivot;
{
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    prof.push(new THREE.Vector2(0.16 + Math.sin(u * Math.PI) * 0.2 + (u > 0.5 ? 0 : 0.02), (u - 0.5) * 0.7));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), paperMat);
  lantern.add(body);

  const cageParts = [];
  for (let i = 0; i < 16; i++) {
    const curve = new THREE.CatmullRomCurve3(prof.map((p) => new THREE.Vector3(p.x + 0.003, p.y, 0)));
    const staveGeo = new THREE.TubeGeometry(curve, 16, 0.004, 4);
    staveGeo.rotateY((i / 16) * Math.PI * 2);
    cageParts.push(staveGeo);
  }
  for (const y of [-0.35, -0.18, 0.0, 0.18, 0.35]) {
    const u = (y / 0.7) + 0.5;
    const rAtY = 0.16 + Math.sin(u * Math.PI) * 0.2 + (u > 0.5 ? 0 : 0.02);
    const hoopGeo = new THREE.TorusGeometry(rAtY + 0.002, 0.0035, 6, 24);
    hoopGeo.rotateX(Math.PI / 2);
    hoopGeo.translate(0, y, 0);
    cageParts.push(hoopGeo);
  }
  const cageGeo = mergeGeometries(cageParts);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x3d2110, roughness: 0.5, metalness: 0.08 });
  const cage = new THREE.Mesh(cageGeo, ribMat);
  lantern.add(cage);

  tasselPivot = new THREE.Group();
  tasselPivot.position.y = -0.36;
  const tasselMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.026, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: 0xb81c1c, roughness: 0.6 })
  );
  tasselMesh.position.y = -0.11;
  tasselMesh.rotation.x = Math.PI;
  tasselPivot.add(tasselMesh);
  lantern.add(tasselPivot);
}

const groundSpot = new THREE.SpotLight(0xffa24a, 3.8, 28, Math.PI / 3.4, 0.6, 1.8);
groundSpot.position.set(0, -0.2, 0);
const spotTarget = new THREE.Object3D();
spotTarget.position.set(0, -10, 0);
lantern.add(spotTarget);
groundSpot.target = spotTarget;
lantern.add(groundSpot);

const flameCore = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
flameCore.material.color.setRGB(3, 2, 0.8);
lantern.add(flameCore);
const flameGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xff9a3c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
flameGlow.scale.setScalar(1.3);
lantern.add(flameGlow);

const warmthAuraMat = new THREE.MeshBasicMaterial({
  color: 0xffb266,
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.BackSide,
});
const warmthAura = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 16), warmthAuraMat);
warmthAura.scale.setScalar(0.001);
lantern.add(warmthAura);
scene.add(lantern);

const beamGeo = new THREE.CylinderGeometry(0.35, 1.2, 1, 16, 1, true);
beamGeo.translate(0, -0.5, 0);
const beamMat = new THREE.MeshBasicMaterial({
  color: 0xffdf88, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
});
const beamMesh = new THREE.Mesh(beamGeo, beamMat);
beamMesh.visible = false;
scene.add(beamMesh);

const ringGeo = new THREE.RingGeometry(0.5, 1.1, 32);
ringGeo.rotateX(-Math.PI / 2);
const ringMat = new THREE.MeshBasicMaterial({
  color: 0xffb84d, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
});
const ringMesh = new THREE.Mesh(ringGeo, ringMat);
ringMesh.visible = false;
scene.add(ringMesh);

const bloomFieldLight = new THREE.PointLight(0xffb040, 0, 24, 2);
scene.add(bloomFieldLight);

// Soft trailing ribbon projected by lantern's flame as combo ascends
const RIBBON_SEGS = 52;
const ribbonIndices = [];
for (let i = 0; i < RIBBON_SEGS - 1; i++) {
  const a = i * 2;
  const b = i * 2 + 1;
  const c = (i + 1) * 2;
  const d = (i + 1) * 2 + 1;
  ribbonIndices.push(a, b, c, b, d, c);
}
const ribbonGeo = new THREE.BufferGeometry();
const ribbonPos = new Float32Array(RIBBON_SEGS * 2 * 3);
const ribbonCol = new Float32Array(RIBBON_SEGS * 2 * 3);
ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPos, 3));
ribbonGeo.setAttribute('color', new THREE.BufferAttribute(ribbonCol, 3));
ribbonGeo.setIndex(ribbonIndices);
const ribbonMat = new THREE.MeshBasicMaterial({
  vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
});
const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
ribbonMesh.frustumCulled = false;
scene.add(ribbonMesh);

// Starfield spiral trailing the lantern as combo ascends
const SPIRAL_STARS = 76;
const spiralGeo = new THREE.BufferGeometry();
const spiralPos = new Float32Array(SPIRAL_STARS * 3);
const spiralCol = new Float32Array(SPIRAL_STARS * 3);
spiralGeo.setAttribute('position', new THREE.BufferAttribute(spiralPos, 3));
spiralGeo.setAttribute('color', new THREE.BufferAttribute(spiralCol, 3));
const spiralMat = new THREE.PointsMaterial({
  size: 0.16, map: dotTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
});
const spiralMesh = new THREE.Points(spiralGeo, spiralMat);
spiralMesh.frustumCulled = false;
scene.add(spiralMesh);

// Aerodynamic flight streamlines rushing past during updrafts and rolls
const STREAMLINE_COUNT = 24;
const streamlineGeo = new THREE.BufferGeometry();
const streamlinePos = new Float32Array(STREAMLINE_COUNT * 2 * 3);
const streamlineCol = new Float32Array(STREAMLINE_COUNT * 2 * 3);
streamlineGeo.setAttribute('position', new THREE.BufferAttribute(streamlinePos, 3));
streamlineGeo.setAttribute('color', new THREE.BufferAttribute(streamlineCol, 3));
const streamlineMat = new THREE.LineBasicMaterial({
  vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
});
const streamlineMesh = new THREE.LineSegments(streamlineGeo, streamlineMat);
streamlineMesh.frustumCulled = false;
scene.add(streamlineMesh);

const streamlines = [];
for (let i = 0; i < STREAMLINE_COUNT; i++) {
  const ang = (i / STREAMLINE_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
  const rad = 0.5 + Math.random() * 1.8;
  streamlines.push({
    rx: Math.cos(ang) * rad,
    ry: Math.sin(ang) * rad * 0.7,
    z: (Math.random() - 0.5) * 10.0,
    speed: 14.0 + Math.random() * 16.0,
    len: 0.9 + Math.random() * 1.4,
  });
}

// Companion escort spirits orbiting the lantern when combo is maintained
const COMPANION_COUNT = 3;
const companionGeo = new THREE.BufferGeometry();
const companionPos = new Float32Array(COMPANION_COUNT * 3);
const companionCol = new Float32Array(COMPANION_COUNT * 3);
companionGeo.setAttribute('position', new THREE.BufferAttribute(companionPos, 3));
companionGeo.setAttribute('color', new THREE.BufferAttribute(companionCol, 3));
const companionMat = new THREE.PointsMaterial({
  size: 0.32, map: dotTexture(), vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
});
const companionMesh = new THREE.Points(companionGeo, companionMat);
companionMesh.frustumCulled = false;
scene.add(companionMesh);

const companions = [
  { orbitR: 1.15, heightOffset: 0.22, phase: 0.0, speed: 2.2 },
  { orbitR: 1.55, heightOffset: -0.18, phase: 2.1, speed: -1.7 },
  { orbitR: 1.85, heightOffset: 0.38, phase: 4.2, speed: 1.5 },
];

const trailHistory = [];

const world = createWorld(scene, camera, { coarse, isTwilight });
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
    sparks.shower(lantern.position, isTwilight ? 0xa5f3fc : 0xffe6a0, 42, 14, 3.2, 1.8);
    if (stars >= 12) {
      ui.fillBottomLights();
      sparks.burst(lantern.position, 0xffd97d, 90, 5.5, 2.8, 0.6);
      sparks.shower(lantern.position, 0xffd97d, 80, 22, 5.2, 2.6);
      buzz([50, 80, 50, 100]);
      audio.lullabyHarpFlourish();
      audio.furinChime(84, 4);
    }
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

const priorBest = getBest();
if (priorBest && priorBest.stars > 0) {
  const bestEl = document.getElementById('bestRecord');
  if (bestEl) {
    bestEl.style.display = 'block';
    bestEl.textContent = `past journey · ${priorBest.stars} notes gathered · ${priorBest.count} lights`;
  }
}

let replayStarIdx = 0;

function replayLullaby() {
  if (!audio.ctx) return;
  replayStarIdx = 0;
  audio.buildReplay();
  audio.setStems({ box: 0.5, pad: 0.5, harp: 0.6, strings: 0.7, choir: 0.75, bass: 0.4, wind: 0.05 });
  ui.say('listening to the notes you gathered...', 4000);
  buzz([60, 100, 60]);
  sparks.burst(lantern.position, 0xffe6a0, 140, 5, 2.5);
}

const spinState = {
  active: false,
  timer: 0,
  duration: 0.52,
  cooldown: 0,
  maxCooldown: 1.2,
};

const shineState = {
  active: false,
  timer: 0,
  duration: 0.65,
  cooldown: 0,
  maxCooldown: 1.4,
};

const rollState = spinState; // alias for backwards compatibility

let tasselAngleX = 0, tasselAngleZ = 0;
let tasselVelX = 0, tasselVelZ = 0;
let prevLanternX = 0, prevLanternZ = 0;
let lanternTilt = 0;

function triggerSpin() {
  if (spinState.cooldown > 0 || !started || paused || ended) return;
  spinState.active = true;
  spinState.timer = 0;
  spinState.cooldown = spinState.maxCooldown;

  ui.setSpinCooldown(spinState.maxCooldown);
  audio.rollWhoosh(1.0);
  buzz([18, 30]);
  sparks.burst(lantern.position, 0xffd97d, 28, 3.6, 1.4, 0.4);
}

function triggerShine() {
  if (shineState.cooldown > 0 || !started || paused || ended) return;
  shineState.active = true;
  shineState.timer = 0;
  shineState.cooldown = shineState.maxCooldown;

  ui.setShineCooldown(shineState.maxCooldown);
  const shinePan = Math.max(-0.75, Math.min(0.75, lantern.position.x / 4.5));
  audio.zapImpact(level, 1, shinePan);
  world.bloomPulse();
  buzz([25, 45]);

  const gx = lantern.position.x;
  const gz = lantern.position.z;
  const gy = GROUND_Y + groundH(gx, gz);
  sparks.burst(new THREE.Vector3(gx, gy + 0.3, gz), 0xffecc0, 36, 4.6, 1.5, 0.5);
}

function triggerRollZap() {
  triggerShine();
  triggerSpin();
}

const ui = createUI({
  onToggleMute: () => {
    audio.setMuted(!audio.muted);
    ui.setMuted(audio.muted);
  },
  onResume: () => setPaused(false),
  onRestart: () => location.reload(),
  onReplayLullaby: () => replayLullaby(),
  onTriggerShine: () => triggerShine(),
  onTriggerSpin: () => triggerSpin(),
  onTriggerZap: () => triggerRollZap(),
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
  if (p) document.body.classList.remove('in-game');
  else if (started && !ended) document.body.classList.add('in-game');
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
  if (k === 'e' || k === 'r') {
    triggerSpin();
  }
  if (k === 'f' || k === 'q' || k === 'shift') {
    triggerShine();
  }
  keys.add(k);
  if (e.key === ' ' || e.code === 'Space') {
    if (!input.hold && started && !paused) {
      audio.soarBreath(0.8);
    }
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
  if (e.key === ' ' || e.code === 'Space') input.hold = false;
});
function pointerToTarget(e) {
  input.tx = (e.clientX / window.innerWidth) * 2 - 1;
  input.ty = -((e.clientY / window.innerHeight) * 2 - 1);
}
canvas.addEventListener('pointerdown', (e) => {
  input.pointer = true;
  pointerToTarget(e);
  if (e.pointerType === 'mouse') {
    if (e.button === 0) triggerShine();
    else if (e.button === 2) triggerSpin();
  } else {
    input.hold = true;
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (input.pointer || e.pointerType === 'mouse') pointerToTarget(e);
});
window.addEventListener('pointerup', (e) => {
  input.pointer = false;
  if (e.pointerType !== 'mouse') input.hold = false;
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
let fluteCooldown = 0;

function updateFlow() {
  if (currentAct === 'play') audio.targets.strings = Math.min(0.6, combo * 0.07);
  audio.setCombo(combo);
}

function applyAct(act, instant = false) {
  currentAct = act;
  actOrbs = 0;
  ui.setFavourite(FAVOURITE[act], LIGHT);
  world.setAct(act, instant);
  refreshStems();
  if (!instant) {
    audio.furinChime(81, 3);
  }
  if (act === 'autumn') world.placeSwing(lantern.position.z - 52);
  if (act === 'winter') {
    world.placeTorii(lantern.position.z - 48);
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
  if (bar === 2) ui.hint(coarse ? 'drag to guide · tap 💫 or ✨' : 'left click: shine field · right click: spin · space: soar', 7500);
  if (bar === 69) ui.hint('you can let go now', 5000);
  if (bar >= TOTAL_BARS - 1 && !finished) finished = true;
};
audio.onReplay = (degree) => {
  sparks.burst(lantern.position, 0xfff0c0, 24, 3.5, 1.8, 0.6);
  buzz(14);
  lightStar(1);
  ui.pulseReplayStar(replayStarIdx++, degree);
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
  const pan = Math.max(-0.85, Math.min(0.85, (o.mesh.position.x - lantern.position.x) / 3.8));
  audio.playNote(o.degree, 0, true, pan);
  const orbTint = new THREE.Color(LIGHT[kind].col);
  targetFlameColor.copy(orbTint);
  targetPaperEmissive.copy(orbTint);
  sparks.burst(o.mesh.position, LIGHT[kind].col, o.fav ? 26 : 12, 2.4, 1.1);
  if (isTwilight) {
    sparks.burst(o.mesh.position, 0xa5f3fc, 8, 3.2, 1.3);
  }
  buzz(o.fav ? [18, 40, 30] : 18);
  collected++;
  actOrbs++;
  combo++;
  comboTimer = 3;
  if (combo >= 3) {
    sparks.burst(lantern.position, isTwilight ? 0xa5f3fc : 0xffe29a, Math.min(18, 4 + combo * 2), 2.2, 0.8, 0.4);
  }
  if (combo === 4 || combo === 8 || combo === 12) {
    const chimePan = Math.max(-0.65, Math.min(0.65, lantern.position.x / 4.5));
    audio.furinChime(80 + combo * 2, 2, chimePan);
    sparks.shower(lantern.position, isTwilight ? 0xa5f3fc : 0xffe29a, 22, 9, 2.2, 1.2);
  }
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
  document.body.classList.add('in-game');
  title.classList.add('hidden');
  try {
    await audio.start();
  } catch (e) {
    ui.hint('sound could not start', 5000);
  }
  ui.showControls();
  applyAct('dawn', true);
  if (isTwilight) {
    ui.hint('twilight voyage · the constellations remember your flame', 6500);
  }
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
  const holding = Boolean(input.hold);

  let targetY = wantY * 4;
  if (holding) targetY += 1.8;
  if (winter) targetY -= holding ? 0.2 : 2.2;
  lantern.position.x += (wantX * spread * 0.5 - lantern.position.x) * Math.min(1, dt * 3.2);
  lantern.position.y += (targetY - lantern.position.y) * Math.min(1, dt * (winter ? 1.4 : 3.2));
  lantern.position.y += Math.sin(t * 0.8) * 0.004;
  const calm = performance.now() < calmUntil ? 0.65 : 1;
  lantern.position.z -= dt * calm * (act === 'dawn' ? 4 : winter ? 3 : 6);

  let size = 1;
  if (winter) size = holding ? 0.75 : 0.4;
  if (act === 'release') size = 1.6 + Math.sin(t * 0.6) * 0.1;
  flameSize += (size - flameSize) * Math.min(1, dt * 1.2);

  const flicker = 1 + Math.sin(t * 9) * 0.04 + Math.sin(t * 23) * 0.025;
  const comboHarmonic = combo >= 3 ? 1 + Math.sin(t * 4.2) * (0.05 * Math.min(combo, 8) / 8) : 1;
  const comboGlowMult = 1 + Math.min(combo, 10) * 0.08;

  targetFlameColor.lerp(baseFlameColor, Math.min(1, dt * 0.75));
  targetPaperEmissive.lerp(basePaperEmissive, Math.min(1, dt * 0.75));
  currentFlameColor.lerp(targetFlameColor, Math.min(1, dt * 5.0));
  currentPaperEmissive.lerp(targetPaperEmissive, Math.min(1, dt * 5.0));

  flame.color.copy(currentFlameColor);
  flameGlow.material.color.copy(currentFlameColor);
  groundSpot.color.copy(currentFlameColor);
  paperMat.emissive.copy(currentPaperEmissive);

  flame.position.copy(lantern.position);
  flame.intensity = (18 + Math.min(combo, 10) * 1.5) * flameSize * flicker * comboHarmonic;
  groundSpot.intensity = 3.8 * flameSize * flicker;
  lantern.scale.setScalar(0.7 + flameSize * 0.3);
  paperMat.emissiveIntensity = (1.15 + Math.min(combo, 10) * 0.12) * flameSize * flicker * comboHarmonic;
  flameGlow.scale.setScalar(1.3 * comboGlowMult * comboHarmonic);
  flameGlow.material.opacity = Math.min(1, 0.55 * flameSize * flicker * comboGlowMult);
  flameCore.scale.setScalar((1 + Math.min(combo, 8) * 0.06) * (1 + Math.sin(t * 18.0) * 0.05));
  flameCore.position.set(Math.sin(t * 14.0) * 0.007, Math.cos(t * 11.0) * 0.007, Math.sin(t * 9.5) * 0.007);

  if ((holding || spinState.active) && Math.random() < (spinState.active ? 0.65 : 0.32)) {
    const wakeOffX = (Math.random() - 0.5) * 0.25;
    const wakeOffY = (Math.random() - 0.5) * 0.25;
    const wakePos = new THREE.Vector3(lantern.position.x + wakeOffX, lantern.position.y + wakeOffY, lantern.position.z + 0.35);
    sparks.burst(wakePos, currentFlameColor.getHex(), 1, 0.7, 0.45, 0.1);
  }

  const altitudeBreeze = Math.max(0, (lantern.position.y - 1.2) * 0.04);
  const holdBreeze = input.hold ? 0.06 : 0;
  audio.targets.wind = Math.min(0.22, (winter ? 0.12 : 0.03) + altitudeBreeze + holdBreeze);

  const warmthActive = (winter || input.hold) && input.hold;
  warmthAura.scale.setScalar(warmthActive ? 2.5 + Math.sin(t * 3.5) * 0.15 : 0.001);
  warmthAuraMat.opacity += ((warmthActive ? 0.22 : 0) - warmthAuraMat.opacity) * Math.min(1, dt * 5.0);

  // Abilities: Spin (Right Click / E / R) & Shine Field (Left Click / F / Shift)
  if (spinState.cooldown > 0) spinState.cooldown = Math.max(0, spinState.cooldown - dt);
  if (shineState.cooldown > 0) shineState.cooldown = Math.max(0, shineState.cooldown - dt);

  let rollRotZ = 0;
  let rollRotX = 0;
  if (spinState.active) {
    spinState.timer += dt;
    const p = Math.min(1, spinState.timer / spinState.duration);
    const eased = 0.5 - 0.5 * Math.cos(p * Math.PI);

    rollRotX = -Math.sin(p * Math.PI) * (reducedMotion ? 0.12 : 0.35);
    const rollDir = input.tx >= 0 ? -1 : 1;
    rollRotZ = reducedMotion ? 0 : rollDir * eased * Math.PI * 2;

    if (Math.random() < 0.45) {
      sparks.burst(lantern.position, 0xffe6a0, 3, 2.5, 0.8, 0.3);
    }

    // Aerodynamic barrel roll pulls in orbs in flight
    for (const o of orbs) {
      if (!o.active) continue;
      const d = o.mesh.position.distanceTo(lantern.position);
      if (d < 6.5) {
        o.mesh.position.lerp(lantern.position, Math.min(1, dt * 7.5));
      }
    }

    if (p >= 1) {
      spinState.active = false;
    }
  }

  if (shineState.active) {
    shineState.timer += dt;
    const p = Math.min(1, shineState.timer / shineState.duration);
    const eased = 0.5 - 0.5 * Math.cos(p * Math.PI);

    const gx = lantern.position.x;
    const gz = lantern.position.z;
    const gy = GROUND_Y + groundH(gx, gz);
    const beamH = Math.max(0.1, lantern.position.y - gy);

    const fieldRadius = 14.0;
    const ringScale = 0.8 + eased * (fieldRadius * 0.95);
    ringMesh.visible = true;
    ringMesh.position.set(gx, gy + 0.06, gz);
    ringMesh.scale.set(ringScale, 1, ringScale);
    ringMat.opacity = (1 - eased) * 0.85;

    if (Math.random() < 0.45) {
      const ringAng = Math.random() * Math.PI * 2;
      const spX = gx + Math.cos(ringAng) * (ringScale * 0.48);
      const spZ = gz + Math.sin(ringAng) * (ringScale * 0.48);
      const spY = GROUND_Y + groundH(spX, spZ) + 0.12;
      sparks.burst(new THREE.Vector3(spX, spY, spZ), 0xffe29a, 2, 1.4, 0.6, 0.2);
    }

    beamMesh.visible = true;
    beamMesh.position.set(gx, lantern.position.y, gz);
    beamMesh.scale.set(0.7 + Math.sin(p * Math.PI) * 0.5, beamH, 0.7 + Math.sin(p * Math.PI) * 0.5);
    beamMat.opacity = Math.sin(p * Math.PI) * 0.8;

    bloomFieldLight.position.set(gx, gy + 0.8, gz);
    bloomFieldLight.intensity = Math.sin(p * Math.PI) * 32;

    // Resonant attraction for nearby orbs in the field below
    for (const o of orbs) {
      if (!o.active) continue;
      const dx = o.mesh.position.x - gx;
      const dz = o.mesh.position.z - gz;
      if (dx * dx + dz * dz < fieldRadius * fieldRadius) {
        o.mesh.position.lerp(lantern.position, Math.min(1, dt * 9.0));
      }
    }

    // Ignite ancient stone shrines struck by the shine field
    const struckShrines = world.checkShrines(new THREE.Vector3(gx, gy, gz));
    if (struckShrines > 0) {
      audio.playNote(2, 1, false);
      audio.playNote(6, 2, false);
      sparks.burst(new THREE.Vector3(gx, gy + 1, gz), 0xffd27a, 32 * struckShrines, 3.6, 1.8);
      buzz([25, 45, 60]);
      addXp(35 * struckShrines);
      ui.favFlash('shrine ignited by light');
    }

    if (p >= 1) {
      shineState.active = false;
      beamMesh.visible = false;
      ringMesh.visible = false;
      bloomFieldLight.intensity = 0;
    }
  }

  lantern.rotation.x = rollRotX;
  lantern.rotation.z = Math.sin(t * 0.9) * (reducedMotion ? 0.02 : 0.06) + rollRotZ + (reducedMotion ? 0 : lanternTilt);

  // Dynamic Tassel & Lantern Banking Physics
  if (tasselPivot) {
    const dX = lantern.position.x - prevLanternX;
    const dZ = lantern.position.z - prevLanternZ;
    prevLanternX = lantern.position.x;
    prevLanternZ = lantern.position.z;

    const lateralVel = dX / Math.max(0.001, dt);
    const targetTilt = -Math.max(-0.25, Math.min(0.25, lateralVel * 0.035));
    lanternTilt += (targetTilt - lanternTilt) * Math.min(1, dt * 8.5);

    const spring = 22.0;
    const damping = 5.0;
    tasselVelX += (-dX * 14.0 - tasselAngleX * spring) * dt - tasselVelX * damping * dt;
    tasselVelZ += (-dZ * 14.0 - tasselAngleZ * spring) * dt - tasselVelZ * damping * dt;
    tasselAngleX += tasselVelX * dt;
    tasselAngleZ += tasselVelZ * dt;

    tasselPivot.rotation.x = Math.PI + (reducedMotion ? 0 : tasselAngleZ);
    tasselPivot.rotation.z = reducedMotion ? 0 : -tasselAngleX;
  }

  const spinPunch = spinState.active ? (reducedMotion ? 1.5 : 4.0) * Math.sin(Math.min(1, spinState.timer / spinState.duration) * Math.PI) : 0;
  const shinePunch = shineState.active ? 1.6 * Math.sin(Math.min(1, shineState.timer / shineState.duration) * Math.PI) : 0;
  const targetCamFov = (act === 'release' ? 62 : act === 'winter' ? 49 : act === 'play' ? 56 : 52) + (holding ? 2.5 : 0) + spinPunch + shinePunch;
  if (Math.abs(camera.fov - targetCamFov) > 0.05) {
    camera.fov += (targetCamFov - camera.fov) * Math.min(1, dt * (spinState.active ? 4.5 : 1.6));
    camera.updateProjectionMatrix();
  }

  const spinChroma = spinState.active ? (reducedMotion ? 0.0008 : 0.0028) * Math.sin(Math.min(1, spinState.timer / spinState.duration) * Math.PI) : 0;
  const shineChroma = shineState.active ? (reducedMotion ? 0.0006 : 0.0018) * Math.sin(Math.min(1, shineState.timer / shineState.duration) * Math.PI) : 0;
  const targetChroma = Math.max(spinChroma, shineChroma);
  chromaOffset.x += (targetChroma - chromaOffset.x) * Math.min(1, dt * 7.0);
  chromaOffset.y += (targetChroma * 0.6 - chromaOffset.y) * Math.min(1, dt * 7.0);
  chroma.offset.copy(chromaOffset);
  const camElev = act === 'release' ? 1.8 : act === 'play' ? 1.45 : 1.2;
  const camDist = act === 'release' ? 6.8 : 6.0;
  camera.position.x += (lantern.position.x * 0.6 - camera.position.x) * Math.min(1, dt * 2);
  camera.position.y += (lantern.position.y * 0.5 + camElev - camera.position.y) * Math.min(1, dt * 2);
  const camFloat = Math.sin(t * 1.2) * (reducedMotion ? 0 : 0.035);
  camera.position.y += camFloat;
  camera.position.z = lantern.position.z + camDist;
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

  world.update(dt, t, reduce, lantern.position, input.hold && winter, stars, stars >= 12, currentFlameColor);

  // Soaring bamboo flute breath aloft
  if (fluteCooldown > 0) fluteCooldown -= dt;
  if (input.hold && lantern.position.y > 2.0 && fluteCooldown <= 0) {
    fluteCooldown = 3.6;
    audio.fluteBreath(74, 0.85);
  }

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

  // Micro-verb: Play firefly trail
  if (currentAct === 'play') {
    if (world.checkFireflies(lantern.position)) {
      audio.playNote(3, 1, false);
      audio.playNote(5, 2, false);
      sparks.burst(lantern.position, 0x86efac, 22, 2.4, 1.3);
      sparks.burst(world.fireflyLeader, 0xfef08a, 14, 2.0, 1.0);
      buzz([18, 30, 24]);
      addXp(30);
      ui.favFlash('firefly trail');
    }
  }

  // Micro-verb: Autumn swing
  if (currentAct === 'autumn') {
    if (world.checkSwing(lantern.position)) {
      audio.frostChime();
      sparks.burst(world.swing.position, 0xdf8435, 24, 2.5, 1.4);
      sparks.burst(lantern.position, 0xffa050, 16, 2.0, 1.2);
      buzz(24);
      addXp(25);
      ui.favFlash('the swing sways...');
    }
  }

  // Micro-verb: Ancient stone shrines
  const shrinesLit = world.checkShrines(lantern.position);
  if (shrinesLit > 0) {
    audio.playNote(1, 1, false);
    setTimeout(() => audio.playNote(3, 1, false), 75);
    setTimeout(() => audio.playNote(5, 2, false), 150);
    setTimeout(() => audio.playNote(8, 2, false), 225);
    audio.furinChime(86, 3);
    sparks.burst(lantern.position, 0xffd27a, 34 * shrinesLit, 3.4, 1.8);
    buzz([20, 35, 45]);
    addXp(30 * shrinesLit);
    ui.favFlash('ancient shrine awakened');
  }

  // Micro-verb: Updraft thermal wind vortexes (buoyant aerodynamic lift)
  if (world.checkUpdraft(lantern.position)) {
    lantern.position.y += dt * 5.2;
    flameSize = Math.min(1.8, flameSize + 0.25);
    audio.playNote(5, 2, false);
    audio.soarBreath(1.15);
    sparks.burst(lantern.position, 0xffe8a0, 16, 2.8, 1.2, 0.4);
    buzz(16);
    addXp(15);
    ui.favFlash('riding wind draft');
  }

  // Micro-verb: Reflective water skim
  if (world.checkPond(lantern.position)) {
    audio.playNote(3, 1, false);
    sparks.burst(new THREE.Vector3(lantern.position.x, world.pond.position.y + 0.15, lantern.position.z), 0x9be8ff, 18, 2.2, 0.8, 0.3);
    buzz(14);
    addXp(15);
    ui.favFlash('water reflects her light');
  }

  // Micro-verb: Sacred Torii Gate threshold
  if (world.checkTorii(lantern.position)) {
    audio.furinChime(88, 3);
    audio.playNote(1, 2, false);
    audio.playNote(5, 2, false);
    sparks.burst(lantern.position, 0xffd27a, 38, 3.8, 1.8, 0.4);
    buzz([30, 45, 55]);
    addXp(35);
    ui.favFlash('passing the sacred threshold');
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

  // Lantern chimney ember smoke wisps
  if (Math.random() < 0.28) {
    tmpV.copy(lantern.position);
    tmpV.y += 0.38;
    tmpV.x += (Math.random() - 0.5) * 0.06;
    tmpV.z += (Math.random() - 0.5) * 0.06;
    sparks.burst(tmpV, isTwilight ? 0xa5f3fc : 0xffe29a, 1, 0.7, 1.2, 0.7);
  }

  sparks.update(dt);

  // Dynamic Trailing Ribbon & Starfield Spiral projected by the lantern's flame
  trailHistory.unshift({ x: lantern.position.x, y: lantern.position.y, z: lantern.position.z });
  if (trailHistory.length > RIBBON_SEGS) trailHistory.pop();

  const boostTrail = holding || spinState.active;
  const minRibbon = boostTrail ? (spinState.active ? 38 : 26) : (combo > 0 ? 12 : 8);
  const activeRibbon = Math.min(trailHistory.length, Math.max(minRibbon, Math.floor(6 + combo * 4.5)));
  for (let i = 0; i < RIBBON_SEGS; i++) {
    const idx2 = i * 2;
    if (i < activeRibbon && trailHistory[i]) {
      const p = trailHistory[i];
      const segT = i / activeRibbon;
      const effectiveCombo = Math.max(boostTrail ? (spinState.active ? 6 : 4) : 1.2, combo);
      const width = (0.08 + Math.min(effectiveCombo, 12) * 0.036) * (1.0 - segT * 0.72) * (1.0 + 0.18 * Math.sin(t * 6.0 - i * 0.45));
      const undulateY = Math.sin(t * 4.5 - i * 0.35) * (0.015 + effectiveCombo * 0.005);

      ribbonPos[idx2 * 3] = p.x - width;
      ribbonPos[idx2 * 3 + 1] = p.y + undulateY;
      ribbonPos[idx2 * 3 + 2] = p.z;

      ribbonPos[(idx2 + 1) * 3] = p.x + width;
      ribbonPos[(idx2 + 1) * 3 + 1] = p.y - undulateY * 0.5;
      ribbonPos[(idx2 + 1) * 3 + 2] = p.z;

      const fade = (1.0 - segT) * Math.min(1.0, (effectiveCombo / 3.0) * 0.92);
      const r = currentFlameColor.r * (1.0 - segT * 0.2);
      const g = currentFlameColor.g * (1.0 - segT * 0.35);
      const b = currentFlameColor.b * (0.8 + segT * 0.2);

      ribbonCol[idx2 * 3] = r * fade;
      ribbonCol[idx2 * 3 + 1] = g * fade;
      ribbonCol[idx2 * 3 + 2] = b * fade;
      ribbonCol[(idx2 + 1) * 3] = r * fade;
      ribbonCol[(idx2 + 1) * 3 + 1] = g * fade;
      ribbonCol[(idx2 + 1) * 3 + 2] = b * fade;
    } else {
      ribbonCol[idx2 * 3] = ribbonCol[idx2 * 3 + 1] = ribbonCol[idx2 * 3 + 2] = 0;
      ribbonCol[(idx2 + 1) * 3] = ribbonCol[(idx2 + 1) * 3 + 1] = ribbonCol[(idx2 + 1) * 3 + 2] = 0;
    }
  }
  ribbonGeo.attributes.position.needsUpdate = true;
  ribbonGeo.attributes.color.needsUpdate = true;

  const activeSpiral = combo > 0 || boostTrail;
  const maxSpiral = Math.min(SPIRAL_STARS, Math.floor(10 + Math.max(boostTrail ? 5 : 0, combo) * 6.5));
  for (let j = 0; j < SPIRAL_STARS; j++) {
    if (activeSpiral && j < maxSpiral) {
      const seg = Math.min(trailHistory.length - 1, Math.floor(j * 0.65));
      const ref = trailHistory[seg] || lantern.position;
      const angle = t * 4.2 + j * 0.42;
      const r = (0.22 + Math.min(Math.max(boostTrail ? 4 : 0, combo), 12) * 0.08) * (0.45 + 0.55 * Math.sin(j * 0.2 + t * 2.0));
      spiralPos[j * 3] = ref.x + Math.cos(angle) * r;
      spiralPos[j * 3 + 1] = ref.y + Math.sin(angle) * r;
      spiralPos[j * 3 + 2] = ref.z + j * 0.04;

      const twinkle = 0.5 + 0.5 * Math.sin(t * 8.0 + j * 1.7);
      const intensity = Math.min(1.0, Math.max(boostTrail ? 1.0 : 0.4, combo / 4.5)) * twinkle * (1.0 - j / SPIRAL_STARS);

      spiralCol[j * 3] = currentFlameColor.r * intensity;
      spiralCol[j * 3 + 1] = currentFlameColor.g * intensity;
      spiralCol[j * 3 + 2] = currentFlameColor.b * intensity;
    } else {
      spiralCol[j * 3] = spiralCol[j * 3 + 1] = spiralCol[j * 3 + 2] = 0;
    }
  }
  spiralGeo.attributes.position.needsUpdate = true;
  spiralGeo.attributes.color.needsUpdate = true;

  // Aerodynamic flight streamlines: accelerate and elongate during updrafts & rolls
  const boostStream = holding || spinState.active;
  const streamSpeedMult = boostStream ? (spinState.active ? 2.5 : 2.0) : (combo > 1 ? 1.35 : 1.0);
  const streamAlpha = boostStream ? (spinState.active ? 0.95 : 0.82) : (combo > 1 ? 0.38 : 0.12);

  for (let i = 0; i < STREAMLINE_COUNT; i++) {
    const sl = streamlines[i];
    sl.z += dt * sl.speed * streamSpeedMult;
    if (sl.z > 6.0) {
      sl.z = -8.0 - Math.random() * 4.0;
      const ang = Math.random() * Math.PI * 2;
      const rad = (boostStream ? 0.45 : 0.75) + Math.random() * 1.6;
      sl.rx = Math.cos(ang) * rad;
      sl.ry = Math.sin(ang) * rad * 0.65;
    }
    const i6 = i * 6;
    const lx = lantern.position.x + sl.rx;
    const ly = lantern.position.y + sl.ry;
    const lz = lantern.position.z + sl.z;
    const slLen = sl.len * (boostStream ? 2.0 : 1.0);

    streamlinePos[i6] = lx;
    streamlinePos[i6 + 1] = ly;
    streamlinePos[i6 + 2] = lz - slLen;

    streamlinePos[i6 + 3] = lx;
    streamlinePos[i6 + 4] = ly;
    streamlinePos[i6 + 5] = lz;

    const fade = Math.sin(Math.min(1, Math.max(0, (sl.z + 8.0) / 14.0)) * Math.PI) * streamAlpha;
    streamlineCol[i6] = currentFlameColor.r * fade * 0.35;
    streamlineCol[i6 + 1] = currentFlameColor.g * fade * 0.35;
    streamlineCol[i6 + 2] = currentFlameColor.b * fade * 0.35;

    streamlineCol[i6 + 3] = (currentFlameColor.r * 0.7 + 0.3) * fade;
    streamlineCol[i6 + 4] = (currentFlameColor.g * 0.7 + 0.3) * fade;
    streamlineCol[i6 + 5] = (currentFlameColor.b * 0.7 + 0.3) * fade;
  }
  streamlineGeo.attributes.position.needsUpdate = true;
  streamlineGeo.attributes.color.needsUpdate = true;

  // Companion escort spirits: flutter around lantern when combo >= 2
  const companionTargetOp = combo >= 2 ? 0.95 : 0;
  companionMat.opacity += (companionTargetOp - companionMat.opacity) * Math.min(1, dt * 3.0);
  if (companionMat.opacity > 0.02) {
    for (let c = 0; c < COMPANION_COUNT; c++) {
      const comp = companions[c];
      comp.phase += dt * comp.speed * (spinState.active ? 4.5 : 1.0);
      const ang = comp.phase;
      const r = comp.orbitR * (spinState.active ? 1.4 : 1.0);
      const cx = lantern.position.x + Math.cos(ang) * r;
      const cy = lantern.position.y + comp.heightOffset + Math.sin(t * 3.2 + c * 1.5) * 0.14;
      const cz = lantern.position.z + Math.sin(ang) * (r * 0.85);

      companionPos[c * 3] = cx;
      companionPos[c * 3 + 1] = cy;
      companionPos[c * 3 + 2] = cz;

      const flicker = 0.8 + 0.2 * Math.sin(t * 9.0 + c * 2.0);
      companionCol[c * 3] = (isTwilight ? 0.52 : 1.0) * flicker;
      companionCol[c * 3 + 1] = (isTwilight ? 0.92 : 0.86) * flicker;
      companionCol[c * 3 + 2] = (isTwilight ? 1.0 : 0.44) * flicker;
    }
    companionGeo.attributes.position.needsUpdate = true;
    companionGeo.attributes.color.needsUpdate = true;
  }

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
    document.body.classList.remove('in-game');
    markJourneyCompleted();
    const best = saveBest(collected, stars, level);
    ui.showEnd(collected, stars, level, LEVEL_NAME[level - 1], best, isTwilight);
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

  const targetBloom = (reduce ? 0.6 : 0.85) + (level - 1) * 0.08;
  bloom.intensity += (targetBloom - bloom.intensity) * Math.min(1, dt * 1.5);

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
    triggerRollZap,
    get rollState() { return rollState; },
    get combo() { return combo; },
    setCombo(c) { combo = c; updateFlow(); },
    get isTwilight() { return isTwilight; },
    markJourneyCompleted,
  };
}
