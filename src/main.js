import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect } from 'postprocessing';
import { AudioEngine, actForBar, TOTAL_BARS, RELEASE_BAR } from './audio/engine.js';
import { createWorld } from './world.js';
import { createSparks, buzz, dotTexture } from './fx.js';
import { createUI } from './ui.js';

const canvas = document.getElementById('game');
const title = document.getElementById('title');
const coarse = window.matchMedia('(pointer: coarse)').matches;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const debug = new URLSearchParams(location.search).has('debug');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
let pixelRatio = Math.min(window.devicePixelRatio, coarse ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x2a1c30, 0.05);

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
camera.position.set(0, 1.2, 6);

const bloom = new BloomEffect({ intensity: reduce ? 0.9 : 1.5, luminanceThreshold: 0.55, luminanceSmoothing: 0.35, mipmapBlur: true, radius: 0.8 });
const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.6 });
const composer = new EffectComposer(renderer, { multisampling: coarse ? 0 : 4 });
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new EffectPass(camera, bloom, vignette));

const ambient = new THREE.HemisphereLight(0xffd9a0, 0x1a1030, 0.5);
scene.add(ambient);
const sunLight = new THREE.DirectionalLight(0xffc890, 1.0);
sunLight.position.set(-18, 26, -30);
scene.add(sunLight);
const flame = new THREE.PointLight(0xffa24a, 18, 24, 2);
scene.add(flame);

const lantern = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.35, 2),
  new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff9a3c, emissiveIntensity: 2.2, roughness: 0.6 })
);
scene.add(lantern);

const world = createWorld(scene, camera);
const sparks = createSparks(scene, 700);

const ACTS = {
  dawn:    { fog: 0.02,  amb: 0.5, ambCol: 0x9a8aa8, li: 0.5, lc: 0xff9a70, orb: 0xffd29a, stems: { box: 0.9, pad: 0.35, wind: 0.08 } },
  play:    { fog: 0.007, amb: 1.2, ambCol: 0xcfe6ff, li: 2.4, lc: 0xfff0c8, orb: 0xffe27a, stems: { box: 0.35, pad: 0.5, harp: 0.8, bass: 0.7, kick: 0.45, wind: 0.05 } },
  autumn:  { fog: 0.016, amb: 0.8, ambCol: 0xffc38a, li: 1.8, lc: 0xff9a50, orb: 0xff9a4a, stems: { box: 0.3, pad: 0.55, strings: 0.7, harp: 0.35, bass: 0.45, wind: 0.2 } },
  winter:  { fog: 0.024, amb: 0.55, ambCol: 0x7a9ad0, li: 0.7, lc: 0x9ec8ff, orb: 0xa8d4ff, stems: { heart: 0.9, wind: 0.35, pad: 0.12 } },
  release: { fog: 0.01,  amb: 1.2, ambCol: 0xffd6ec, li: 2.2, lc: 0xffd8a0, orb: 0xfff0c0, stems: { box: 0.5, pad: 0.6, harp: 0.6, strings: 0.8, choir: 0.9, bass: 0.5, wind: 0.05 } },
};

const WHISPERS = [
  [1, 'a hand strikes a match'],
  [4, 'the smell of rain on warm stone'],
  [12, 'summers were louder then'],
  [24, 'she hummed while she worked'],
  [34, 'the swing still remembers'],
  [44, 'some days the light drifts away'],
  [53, 'hold on'],
  [60, 'it was heavy because it was love'],
  [69, 'let go'],
  [76, 'the light was never only yours'],
  [86, 'pass it on'],
];

const audio = new AudioEngine();
let paused = false;
let started = false;

const ui = createUI({
  onToggleMute: () => {
    audio.setMuted(!audio.muted);
    ui.setMuted(audio.muted);
  },
  onResume: () => setPaused(false),
  onRestart: () => location.reload(),
});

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
  if (k === 'escape' || k === 'p') {
    setPaused(!paused);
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
const orbMat = new THREE.MeshStandardMaterial({ color: 0x221100, emissive: 0xffe27a, emissiveIntensity: 2.4, roughness: 0.4 });
const orbs = [];
for (let i = 0; i < ORB_COUNT; i++) {
  const m = new THREE.Mesh(orbGeo, orbMat);
  m.visible = false;
  scene.add(m);
  orbs.push({ mesh: m, active: false, degree: 0, drift: 0 });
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
  const a = ACTS[act];
  orbMat.emissive.set(a.orb);
  world.setAct(act, instant);
  audio.setStems({ box: 0, pad: 0, harp: 0, bass: 0, strings: 0, kick: 0, wind: 0, heart: 0, choir: 0, ...a.stems });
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
  for (const [b, text] of WHISPERS) if (b === bar) ui.say(text);
  if (act === 'winter' && bar % 2 === 0) buzz([40, 120, 40]);
  if (bar === 2) ui.hint(coarse ? 'drag to guide the light' : 'move to guide the light', 6000);
  if (bar >= TOTAL_BARS - 1 && !finished) finished = true;
};
audio.onReplay = () => {
  sparks.burst(lantern.position, 0xfff0c0, 18, 3, 1.6, 0.6);
  buzz(12);
};

function spawnOrb(spread) {
  const o = orbs.find((x) => !x.active);
  if (!o) return;
  o.active = true;
  o.degree = degreeWalk = Math.max(-3, Math.min(9, degreeWalk + Math.round((Math.random() - 0.5) * 3)));
  o.drift = currentAct === 'autumn' ? (Math.random() - 0.5) * 2 : 0;
  o.mesh.position.set((Math.random() - 0.5) * spread, (Math.random() - 0.3) * (spread * 0.5), lantern.position.z - 45);
  o.mesh.visible = true;
}

function collect(o) {
  o.active = false;
  o.mesh.visible = false;
  audio.playNote(o.degree);
  sparks.burst(o.mesh.position, ACTS[currentAct].orb, 12, 2.4, 1.1);
  buzz(18);
  collected++;
  combo++;
  comboTimer = 3;
  updateFlow();
  flameSize = Math.min(1.5, flameSize + 0.05);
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
}
title.addEventListener('pointerdown', begin);
title.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') begin();
});

const clock = new THREE.Clock();
let slowTime = 0;
let qualityLevel = 0;
let sinceStart = 0;

function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta();
  if (paused) return;
  const dt = Math.min(raw, 0.05);
  const t = clock.elapsedTime;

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
  lantern.position.z -= dt * (act === 'dawn' ? 4 : winter ? 3 : 6);

  let size = 1;
  if (winter) size = input.hold ? 0.75 : 0.4;
  if (act === 'release') size = 1.6 + Math.sin(t * 0.6) * 0.1;
  flameSize += (size - flameSize) * Math.min(1, dt * 1.2);

  const flicker = 1 + Math.sin(t * 9) * 0.04 + Math.sin(t * 23) * 0.025;
  flame.position.copy(lantern.position);
  flame.intensity = 18 * flameSize * flicker;
  lantern.scale.setScalar(0.7 + flameSize * 0.3);
  lantern.material.emissiveIntensity = 2.2 * flameSize * flicker;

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

  if (started && !finished) {
    if (lantern.position.z < nextOrbAt) {
      spawnOrb(spread);
      nextOrbAt = lantern.position.z - (winter ? 7 : act === 'autumn' ? 5.5 : 4);
    }
    for (const o of orbs) {
      if (!o.active) continue;
      o.mesh.position.x += o.drift * dt;
      o.mesh.position.y += Math.sin(t * 2 + o.degree) * dt * 0.1;
      o.mesh.scale.setScalar(1 + Math.sin(t * 5 + o.degree) * 0.12);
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

  if (act === 'release' && handsOff) {
    tmpV.copy(lantern.position);
    sparks.burst(tmpV, 0xffe0a0, 2, 1.6, 2.4, 0.6);
  }
  sparks.update(dt);

  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) {
      combo = 0;
      updateFlow();
    }
  }

  if (started && !ended && bar >= TOTAL_BARS + 1.5) {
    ended = true;
    ui.showEnd(collected);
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
  }
  pos.needsUpdate = true;
  motes.material.color.set(a.orb);

  if (started) {
    sinceStart += dt;
    slowTime += raw > 0.034 ? raw : -raw * 0.5;
    if (slowTime < 0) slowTime = 0;
    if (sinceStart > 4 && slowTime > 1.2 && qualityLevel < 2) {
      qualityLevel++;
      slowTime = 0;
      pixelRatio = Math.max(0.7, pixelRatio * 0.75);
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
    jump(bar) {
      audio.startTime -= (bar - audio.barFloat) * (60 / 72 / 2) * 8;
      world.setAct(actForBar(Math.floor(bar)), true);
    },
    camera,
    lantern,
  };
}
