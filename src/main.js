import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect } from 'postprocessing';
import { AudioEngine, actForBar, TOTAL_BARS, RELEASE_BAR } from './audio/engine.js';

const canvas = document.getElementById('game');
const title = document.getElementById('title');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b0a14, 0.045);
scene.background = new THREE.Color(0x0b0a14);

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
camera.position.set(0, 1.2, 6);

const bloom = new BloomEffect({ intensity: 1.6, luminanceThreshold: 0.35, luminanceSmoothing: 0.4, mipmapBlur: true, radius: 0.8 });
const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.6 });
const composer = new EffectComposer(renderer, { multisampling: 4 });

const ambient = new THREE.HemisphereLight(0xffd9a0, 0x1a1030, 0.5);
scene.add(ambient);
const flame = new THREE.PointLight(0xffa24a, 18, 22, 2);
scene.add(flame);

const lantern = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.35, 2),
  new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff9a3c, emissiveIntensity: 2.2, roughness: 0.6 })
);
scene.add(lantern);

composer.addPass(new RenderPass(scene, camera));
composer.addPass(new EffectPass(camera, bloom, vignette));

const ACTS = {
  dawn:    { sky: 0x2a1c30, fog: 0.05,  orb: 0xffd29a, amb: 0.6, stems: { box: 0.9, pad: 0.35, wind: 0.08 } },
  play:    { sky: 0x3b6a8a, fog: 0.028, orb: 0xffe27a, amb: 1.1, stems: { box: 0.35, pad: 0.5, harp: 0.8, bass: 0.7, kick: 0.45, wind: 0.05 } },
  autumn:  { sky: 0x6a3a22, fog: 0.04,  orb: 0xff9a4a, amb: 0.75, stems: { box: 0.3, pad: 0.55, strings: 0.7, harp: 0.35, bass: 0.45, wind: 0.2 } },
  winter:  { sky: 0x0e1a33, fog: 0.07,  orb: 0xa8d4ff, amb: 0.3, stems: { heart: 0.9, wind: 0.35, pad: 0.12 } },
  release: { sky: 0x4a2a5a, fog: 0.02,  orb: 0xfff0c0, amb: 1.2, stems: { box: 0.5, pad: 0.6, harp: 0.6, strings: 0.8, choir: 0.9, bass: 0.5, wind: 0.05 } },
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

const whisper = document.createElement('div');
Object.assign(whisper.style, {
  position: 'fixed', left: '0', right: '0', bottom: '12vh', textAlign: 'center', color: '#ffe6b8',
  fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: 'italic', fontSize: 'clamp(1rem, 3vw, 1.6rem)',
  letterSpacing: '0.06em', opacity: '0', transition: 'opacity 1.4s ease', pointerEvents: 'none', textShadow: '0 0 18px rgba(255,160,70,0.6)',
});
whisper.setAttribute('aria-live', 'polite');
document.body.appendChild(whisper);

let whisperTimer = 0;
function say(text) {
  whisper.textContent = text;
  whisper.style.opacity = '1';
  clearTimeout(whisperTimer);
  whisperTimer = setTimeout(() => (whisper.style.opacity = '0'), 4200);
}

const audio = new AudioEngine();
const input = { x: 0, y: 0, hold: false, tx: 0, ty: 0, pointer: false };
const keys = new Set();

window.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (e.key === ' ') input.hold = true;
  if (e.key.toLowerCase() === 'm') audio.setMuted(!audio.muted);
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
  if (e.key === ' ') input.hold = false;
});
function pointerToTarget(e) {
  input.tx = (e.clientX / window.innerWidth) * 2 - 1;
  input.ty = -((e.clientY / window.innerHeight) * 2 - 1);
}
canvas.addEventListener('pointerdown', (e) => { input.pointer = true; input.hold = true; pointerToTarget(e); });
canvas.addEventListener('pointermove', (e) => { if (input.pointer || e.pointerType === 'mouse') pointerToTarget(e); });
window.addEventListener('pointerup', () => { input.pointer = false; input.hold = false; });

const buzz = (pattern) => {
  if (navigator.vibrate) navigator.vibrate(pattern);
};

const ORB_COUNT = 40;
const orbGeo = new THREE.SphereGeometry(0.18, 12, 12);
const orbMat = new THREE.MeshStandardMaterial({ color: 0x221100, emissive: 0xffe27a, emissiveIntensity: 2.4, roughness: 0.4 });
const orbs = [];
for (let i = 0; i < ORB_COUNT; i++) {
  const m = new THREE.Mesh(orbGeo, orbMat);
  scene.add(m);
  orbs.push({ mesh: m, active: false, degree: 0, drift: 0 });
}

const motes = new THREE.Points(
  new THREE.BufferGeometry(),
  new THREE.PointsMaterial({ color: 0xffe6b8, size: 0.06, transparent: true, opacity: 0.8, depthWrite: false })
);
const MOTES = 700;
const motePos = new Float32Array(MOTES * 3);
for (let i = 0; i < MOTES; i++) {
  motePos[i * 3] = (Math.random() - 0.5) * 40;
  motePos[i * 3 + 1] = (Math.random() - 0.5) * 20;
  motePos[i * 3 + 2] = -Math.random() * 80 + 10;
}
motes.geometry.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
scene.add(motes);

let currentAct = 'dawn';
let nextOrbAt = 0;
let degreeWalk = 0;
let flameSize = 1;
let released = false;
let finished = false;
let combo = 0;
let comboTimer = 0;
const worldZ = { v: 0 };
const skyTarget = new THREE.Color(ACTS.dawn.sky);

function applyAct(act) {
  currentAct = act;
  const a = ACTS[act];
  skyTarget.set(a.sky);
  orbMat.emissive.set(a.orb);
  const levels = { box: 0, pad: 0, harp: 0, bass: 0, strings: 0, kick: 0, wind: 0, heart: 0, choir: 0, ...a.stems };
  audio.setStems(levels);
  if (act === 'winter') buzz([60, 400, 60, 700]);
  if (act === 'release') {
    released = true;
    audio.buildReplay();
    buzz([200, 100, 200]);
  }
}

audio.onBar = (bar, act) => {
  if (act !== currentAct) applyAct(act);
  for (const [b, text] of WHISPERS) if (b === bar) say(text);
  if (act === 'winter' && bar % 2 === 0) buzz([40, 120, 40]);
  if (bar >= TOTAL_BARS - 1 && !finished) {
    finished = true;
    setTimeout(() => say('Ember Home'), 2500);
  }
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
  buzz(18);
  combo++;
  comboTimer = 3;
  flameSize = Math.min(1.5, flameSize + 0.05);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

let started = false;
async function begin() {
  if (started) return;
  started = true;
  title.classList.add('hidden');
  await audio.start();
  applyAct('dawn');
}
title.addEventListener('pointerdown', begin);
title.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') begin();
});

const clock = new THREE.Clock();
const tmp = new THREE.Color();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (keys.has('arrowleft') || keys.has('a')) input.tx -= dt * 1.8;
  if (keys.has('arrowright') || keys.has('d')) input.tx += dt * 1.8;
  if (keys.has('arrowup') || keys.has('w')) input.ty += dt * 1.8;
  if (keys.has('arrowdown') || keys.has('s')) input.ty -= dt * 1.8;
  input.tx = Math.max(-1, Math.min(1, input.tx));
  input.ty = Math.max(-1, Math.min(1, input.ty));

  const pad = (navigator.getGamepads && navigator.getGamepads()[0]) || null;
  if (pad) {
    if (Math.abs(pad.axes[0]) > 0.12) input.tx = Math.max(-1, Math.min(1, input.tx + pad.axes[0] * dt * 2));
    if (Math.abs(pad.axes[1]) > 0.12) input.ty = Math.max(-1, Math.min(1, input.ty - pad.axes[1] * dt * 2));
    if (pad.buttons[0]?.pressed) input.hold = true;
  }

  const bar = started ? audio.barFloat : 0;
  const act = started ? actForBar(Math.max(0, Math.floor(bar))) : 'dawn';
  const a = ACTS[act];
  const spread = 9;

  const winter = act === 'winter';
  let targetY = input.ty * 4;
  if (winter) targetY -= input.hold ? 0.2 : 2.2;
  lantern.position.x += (input.tx * spread * 0.5 - lantern.position.x) * Math.min(1, dt * 3.2);
  lantern.position.y += (targetY - lantern.position.y) * Math.min(1, dt * (winter ? 1.4 : 3.2));
  lantern.position.y += Math.sin(t * 0.8) * 0.004;
  lantern.position.z -= dt * (act === 'dawn' ? 4 : act === 'winter' ? 3 : 6);

  let size = 1;
  if (winter) size = input.hold ? 0.75 : 0.4;
  if (act === 'release') size = released ? 1.6 + Math.sin(t * 0.6) * 0.1 : 1;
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

  tmp.copy(skyTarget);
  scene.background.lerp(tmp, Math.min(1, dt * 0.8));
  scene.fog.color.copy(scene.background);
  scene.fog.density += (a.fog - scene.fog.density) * Math.min(1, dt * 0.8);
  ambient.intensity += (a.amb - ambient.intensity) * Math.min(1, dt * 0.8);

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

  comboTimer -= dt;
  if (comboTimer <= 0) combo = 0;

  const pos = motes.geometry.attributes.position;
  for (let i = 0; i < MOTES; i++) {
    let z = pos.getZ(i);
    if (z > camera.position.z + 2) z = camera.position.z - 70;
    pos.setZ(i, z);
    const fall = act === 'autumn' ? -0.5 : act === 'winter' ? -0.9 : act === 'release' ? 0.4 : 0.05;
    let y = pos.getY(i) + fall * dt;
    if (y < -10) y = 10;
    if (y > 10) y = -10;
    pos.setY(i, y);
    pos.setX(i, pos.getX(i) + Math.sin(t * 0.5 + i) * dt * 0.1);
  }
  pos.needsUpdate = true;
  motes.material.color.set(a.orb);

  composer.render(dt);
  requestAnimationFrame(frame);
}
frame();

window.__ember = { audio, input, get act() { return currentAct; }, RELEASE_BAR };
