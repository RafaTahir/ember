import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dotTexture } from './fx.js';

export const GROUND_Y = -9;

export function groundH(x, z) {
  return (
    1.1 * Math.sin(x * 0.09 + 1.4 * Math.sin(z * 0.035)) +
    0.9 * Math.sin(z * 0.047 + x * 0.04) +
    0.35 * Math.sin(x * 0.23) * Math.sin(z * 0.19) +
    0.16 * Math.sin(x * 0.57 + 1.3) * Math.sin(z * 0.51)
  );
}

const GLSL_H = `float hh(vec2 p){ return 1.1*sin(p.x*0.09 + 1.4*sin(p.y*0.035)) + 0.9*sin(p.y*0.047 + p.x*0.04) + 0.35*sin(p.x*0.23)*sin(p.y*0.19) + 0.16*sin(p.x*0.57+1.3)*sin(p.y*0.51); }`;

const GLSL_NOISE = `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return vn(p)*0.5 + vn(p*2.1)*0.25 + vn(p*4.3)*0.125 + vn(p*8.9)*0.0625; }`;

const PALETTE = {
  dawn:    { top: 0x1d1633, hor: 0xc98a73, ground: 0x3a4a5a, leaf: 0x55687a, sun: 0xffa070, sunScale: 46,  sunY: 7,  sunX: -22, stars: 0.55, flower: 0x667788, flowerK: 0.7, cloud: 0.35, wind: 0.5, grass: 0.7, dirt: 0.5 },
  play:    { top: 0x3f78b8, hor: 0xffd9a0, ground: 0x5a9a45, leaf: 0x5fb046, sun: 0xffe6a0, sunScale: 60,  sunY: 52, sunX: 18,  stars: 0,    flower: 0xffffff, flowerK: 1.6, cloud: 0.8, wind: 0.9, grass: 1.0, dirt: 0.8 },
  autumn:  { top: 0x4a2d4f, hor: 0xf08a4b, ground: 0x9a6a2c, leaf: 0xe0702a, sun: 0xff8a40, sunScale: 84,  sunY: 14, sunX: 26,  stars: 0.08, flower: 0xffa860, flowerK: 1.0, cloud: 0.55, wind: 1.6, grass: 0.8, dirt: 1.0 },
  winter:  { top: 0x070d1f, hor: 0x2a4c7a, ground: 0xdde8f5, leaf: 0xdfeaf8, sun: 0x9ec8ff, sunScale: 30,  sunY: 48, sunX: -16, stars: 1,    flower: 0xbfdcff, flowerK: 1.3, cloud: 0.18, wind: 1.1, grass: 0.45, dirt: 0.0 },
  release: { top: 0x2b1750, hor: 0xffc27a, ground: 0x6faa6a, leaf: 0xffa6c6, sun: 0xffd890, sunScale: 130, sunY: 30, sunX: 0,   stars: 0.95, flower: 0xffe0f0, flowerK: 2.0, cloud: 0.6, wind: 1.0, grass: 1.2, dirt: 0.4 },
};

const rand = (a, b) => a + Math.random() * (b - a);

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.1, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.16, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 90 + Math.random() * 330;
    const y = 80 + (Math.random() - 0.5) * 50 + Math.sin(x * 0.02) * 10;
    const r = 28 + Math.random() * 44;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.5)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function smoothBlob(detail, amp, seed) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + seed * 1.7) * Math.sin(v.z * 3.3 + seed * 0.6);
    const m = 1 + amp * n + amp * 0.45 * Math.sin(v.x * 7.3 + v.z * 5.1 + seed) * Math.sin(v.y * 6.1 + seed * 2.1);
    v.multiplyScalar(m);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function bladeGeometry() {
  const rows = [[0, 0.5], [0.4, 0.4], [0.75, 0.22], [1, 0]];
  const pos = [];
  const nor = [];
  const hw = 0.045;
  const quad = (a, b, flip) => {
    const [y0, w0] = a;
    const [y1, w1] = b;
    const v = [[-w0 * hw * 2, y0], [w0 * hw * 2, y0], [w1 * hw * 2, y1], [-w1 * hw * 2, y1]];
    const idx = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    for (const k of idx) {
      pos.push(v[k][0], v[k][1], 0);
      nor.push(0, 1, 0);
    }
  };
  for (const flip of [false, true]) {
    quad(rows[0], rows[1], flip);
    quad(rows[1], rows[2], flip);
    const tip = flip ? [[-rows[2][1] * hw * 2, rows[2][0]], [0, 1], [rows[2][1] * hw * 2, rows[2][0]]] : [[-rows[2][1] * hw * 2, rows[2][0]], [rows[2][1] * hw * 2, rows[2][0]], [0, 1]];
    for (const t of tip) {
      pos.push(t[0], t[1], 0);
      nor.push(0, 1, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

function createWildflowerGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const parts = [];

  function addQuad(p0, p1, p2, p3, norm, uv0, uv1, uv2, uv3, part) {
    positions.push(...p0, ...p1, ...p2);
    normals.push(...norm, ...norm, ...norm);
    uvs.push(...uv0, ...uv1, ...uv2);
    parts.push(part, part, part);

    positions.push(...p0, ...p2, ...p3);
    normals.push(...norm, ...norm, ...norm);
    uvs.push(...uv0, ...uv2, ...uv3);
    parts.push(part, part, part);
  }

  function addTri(p0, p1, p2, n0, n1, n2, uv0, uv1, uv2, part) {
    positions.push(...p0, ...p1, ...p2);
    normals.push(...n0, ...n1, ...n2);
    uvs.push(...uv0, ...uv1, ...uv2);
    parts.push(part, part, part);
  }

  // --- PART 0: STEM ---
  // Slender tapered stem with 3 height segments (y: 0 -> 0.22 -> 0.45)
  const stemY = [0, 0.22, 0.45];
  const stemW = [0.022, 0.016, 0.011];
  for (let s = 0; s < 2; s++) {
    const y0 = stemY[s], y1 = stemY[s + 1];
    const w0 = stemW[s], w1 = stemW[s + 1];
    const v0 = y0 / 0.45, v1 = y1 / 0.45;
    addQuad([-w0, y0, 0], [w0, y0, 0], [w1, y1, 0], [-w1, y1, 0], [0, 0, 1], [0, v0], [1, v0], [1, v1], [0, v1], 0.0);
    addQuad([w0, y0, 0], [-w0, y0, 0], [-w1, y1, 0], [w1, y1, 0], [0, 0, -1], [1, v0], [0, v0], [0, v1], [1, v1], 0.0);
    addQuad([0, y0, -w0], [0, y0, w0], [0, y1, w1], [0, y1, -w1], [1, 0, 0], [0, v0], [1, v0], [1, v1], [0, v1], 0.0);
    addQuad([0, y0, w0], [0, y0, -w0], [0, y1, -w1], [0, y1, w1], [-1, 0, 0], [1, v0], [0, v0], [0, v1], [1, v1], 0.0);
  }

  // --- PART 1: BLOSSOM PETALS / LEAF FLAKES ---
  // 5 radiating sculpted petals curved slightly upward from blossom head at y = 0.45
  const PETAL_COUNT = 5;
  const petalBaseY = 0.45;
  const petalLen = 0.18;
  const petalWidthAngle = 0.26;
  for (let i = 0; i < PETAL_COUNT; i++) {
    const ang = i * (Math.PI * 2 / PETAL_COUNT);
    const angL = ang - petalWidthAngle;
    const angR = ang + petalWidthAngle;

    const pBase = [0, petalBaseY, 0];
    const pMidL = [Math.sin(angL) * petalLen * 0.58, petalBaseY + 0.035, Math.cos(angL) * petalLen * 0.58];
    const pMidR = [Math.sin(angR) * petalLen * 0.58, petalBaseY + 0.035, Math.cos(angR) * petalLen * 0.58];
    const pTip  = [Math.sin(ang) * petalLen, petalBaseY + 0.065, Math.cos(ang) * petalLen];

    const upNorm = [0, 0.94, 0.34];
    addTri(pBase, pMidL, pTip, upNorm, upNorm, upNorm, [0.5, 0], [0, 0.6], [0.5, 1], 1.0);
    addTri(pBase, pTip, pMidR, upNorm, upNorm, upNorm, [0.5, 0], [0.5, 1], [1, 0.6], 1.0);

    const downNorm = [0, -0.94, -0.34];
    addTri(pBase, pTip, pMidL, downNorm, downNorm, downNorm, [0.5, 0], [0.5, 1], [0, 0.6], 1.0);
    addTri(pBase, pMidR, pTip, downNorm, downNorm, downNorm, [0.5, 0], [1, 0.6], [0.5, 1], 1.0);
  }

  // --- PART 2: BLOSSOM CENTER DISC / DEW DROP / CRYSTAL CORE ---
  // Faceted 8-face octahedron at (0, 0.46, 0)
  const coreY = 0.46;
  const coreR = 0.044;
  const coreH = 0.048;
  const apexTop = [0, coreY + coreH, 0];
  const apexBtm = [0, coreY - coreH * 0.6, 0];
  const ring = [
    [coreR, coreY, 0],
    [0, coreY, coreR],
    [-coreR, coreY, 0],
    [0, coreY, -coreR],
  ];
  for (let j = 0; j < 4; j++) {
    const next = (j + 1) % 4;
    const nt = [ring[j][0] + ring[next][0], coreH, ring[j][2] + ring[next][2]];
    const lenT = Math.hypot(...nt);
    const nTop = nt.map((c) => c / lenT);
    addTri(apexTop, ring[j], ring[next], nTop, nTop, nTop, [0.5, 1], [0, 0.5], [1, 0.5], 2.0);

    const nb = [ring[j][0] + ring[next][0], -coreH, ring[j][2] + ring[next][2]];
    const lenB = Math.hypot(...nb);
    const nBtm = nb.map((c) => c / lenB);
    addTri(apexBtm, ring[next], ring[j], nBtm, nBtm, nBtm, [0.5, 0], [1, 0.5], [0, 0.5], 2.0);
  }

  // --- PART 3: ACCENT LEAF / WING BLADE ---
  // Stylized curved leaf branching from stem at y = 0.16
  const leafBase = [0, 0.16, 0];
  const leafTip = [0.15, 0.22, 0.04];
  const leafL = [0.07, 0.20, -0.035];
  const leafR = [0.08, 0.19, 0.07];
  const leafNorm = [0, 0.85, 0.52];
  addTri(leafBase, leafL, leafTip, leafNorm, leafNorm, leafNorm, [0.5, 0], [0, 0.6], [0.5, 1], 3.0);
  addTri(leafBase, leafTip, leafR, leafNorm, leafNorm, leafNorm, [0.5, 0], [0.5, 1], [1, 0.6], 3.0);
  const leafBackNorm = [0, -0.85, -0.52];
  addTri(leafBase, leafTip, leafL, leafBackNorm, leafBackNorm, leafBackNorm, [0.5, 0], [0.5, 1], [0, 0.6], 3.0);
  addTri(leafBase, leafR, leafTip, leafBackNorm, leafBackNorm, leafBackNorm, [0.5, 0], [1, 0.6], [0.5, 1], 3.0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
  return geo;
}

const SEASON_CONFIG = {
  dawn: {
    actIndex: 0.0,
    stemColor: new THREE.Color(0x385c44),   // soft morning dew green
    centerColor: new THREE.Color(0xd0e6ff), // glistening dew bead
    colors: [
      0x6ea0e4, 0x82b2f2, 0x5a88cf, 0x9bc3fa, 0x73a2e2, // small blue forget-me-not petals
      0xfffef6, 0xfbf4e2, 0xfff9ec, 0xf4eddc, 0xfff6e4, // delicate cream & ivory petals
    ],
  },
  play: {
    actIndex: 1.0,
    stemColor: new THREE.Color(0x388226),   // lush vibrant meadow green
    centerColor: new THREE.Color(0xffbf10), // bright sunny golden center disc
    colors: [
      0xffffff, 0xfdfdf7, 0xf6f9ff, 0xfdfdf8, // pure white meadow daisies
      0xffce00, 0xffd918, 0xffb800, 0xffe234, // vibrant golden buttercups
    ],
  },
  autumn: {
    actIndex: 2.0,
    stemColor: new THREE.Color(0x76542c),   // dried golden straw stalk
    centerColor: new THREE.Color(0x382012), // dark dried seed pod capsule
    colors: [
      0xb8783d, 0x9c5e26, 0xcfa055, 0x854e22, // rustling dry seed pods
      0xd83814, 0xe8641a, 0xf29624, 0xba2412, 0xc84e1c, 0x982010, // fallen maple leaves (scarlet, flame orange, amber, crimson)
    ],
  },
  winter: {
    actIndex: 3.0,
    stemColor: new THREE.Color(0x759bc4),   // frosted ice needle stalk
    centerColor: new THREE.Color(0xe0f2ff), // crystalline diamond core
    colors: [
      0xe2f5ff, 0xb8e2ff, 0x90d2fc, 0xffffff, 0xc6e8ff, 0x76baff, // crystalline frost shards & ice blossoms
    ],
  },
  release: {
    actIndex: 4.0,
    stemColor: new THREE.Color(0x56443c),   // tender spring twig shoot
    centerColor: new THREE.Color(0xf2588c), // deep magenta-rose stamen core
    colors: [
      0xffb2cb, 0xffc8dc, 0xff9ebd, 0xffdbe8, 0xfff0f5, 0xf484ab, // drifting sakura & cherry blossom petals
    ],
  },
};

export function createWorld(scene, camera, opts = {}) {
  const coarse = !!opts.coarse;
  const isTwilight = !!opts.isTwilight;

  const TWILIGHT_PALETTE = {
    dawn:    { top: 0x140e2b, hor: 0xb56d8a, ground: 0x2e354a, leaf: 0x48536b, sun: 0xffa094, sunScale: 52,  sunY: 10,  sunX: -22, stars: 0.75, flower: 0x7688aa, flowerK: 0.8, cloud: 0.32, wind: 0.5, grass: 0.7, dirt: 0.5 },
    play:    { top: 0x1d386b, hor: 0x72c4b8, ground: 0x3d7b5b, leaf: 0x469e72, sun: 0x7df6dd, sunScale: 68,  sunY: 54, sunX: 18,  stars: 0.25, flower: 0xd8ffff, flowerK: 1.8, cloud: 0.65, wind: 0.9, grass: 1.0, dirt: 0.8 },
    autumn:  { top: 0x381648, hor: 0xd96f60, ground: 0x754347, leaf: 0xb84f68, sun: 0xff7085, sunScale: 88,  sunY: 18, sunX: 26,  stars: 0.45, flower: 0xffa4be, flowerK: 1.2, cloud: 0.50, wind: 1.6, grass: 0.8, dirt: 1.0 },
    winter:  { top: 0x05081f, hor: 0x1a4884, ground: 0xc8ddf5, leaf: 0xd0e2f8, sun: 0x88f2ff, sunScale: 36,  sunY: 50, sunX: -16, stars: 1.0,  flower: 0xa8d8ff, flowerK: 1.4, cloud: 0.16, wind: 1.1, grass: 0.45, dirt: 0.0 },
    release: { top: 0x1c0f42, hor: 0x7ee0ce, ground: 0x4e8d78, leaf: 0xdf84c4, sun: 0xebadff, sunScale: 140, sunY: 32, sunX: 0,   stars: 1.0,  flower: 0xffd2ec, flowerK: 2.2, cloud: 0.55, wind: 1.0, grass: 1.2, dirt: 0.4 },
  };

  const ACTIVE_PALETTE = isTwilight ? TWILIGHT_PALETTE : PALETTE;
  const toLinear = (h) => new THREE.Color(h);
  const cur = {
    top: toLinear(ACTIVE_PALETTE.dawn.top), hor: toLinear(ACTIVE_PALETTE.dawn.hor), ground: toLinear(ACTIVE_PALETTE.dawn.ground),
    leaf: toLinear(ACTIVE_PALETTE.dawn.leaf), sun: toLinear(ACTIVE_PALETTE.dawn.sun), flower: toLinear(ACTIVE_PALETTE.dawn.flower),
    sunScale: ACTIVE_PALETTE.dawn.sunScale, sunY: ACTIVE_PALETTE.dawn.sunY, sunX: ACTIVE_PALETTE.dawn.sunX, stars: ACTIVE_PALETTE.dawn.stars, flowerK: ACTIVE_PALETTE.dawn.flowerK,
    cloud: ACTIVE_PALETTE.dawn.cloud, wind: ACTIVE_PALETTE.dawn.wind, grass: ACTIVE_PALETTE.dawn.grass, dirt: ACTIVE_PALETTE.dawn.dirt,
  };
  let tgt = ACTIVE_PALETTE.dawn;
  let tgtColors = {
    top: toLinear(tgt.top), hor: toLinear(tgt.hor), ground: toLinear(tgt.ground),
    leaf: toLinear(tgt.leaf), sun: toLinear(tgt.sun), flower: toLinear(tgt.flower),
  };
  let lateral = 1;
  let curAct = 'dawn';
  let level = 1;
  let pulse = 0;

  const timeU = { value: 0 };
  const windU = { value: 0.5 };
  const grassU = { value: 0.7 };
  const dirtU = { value: 0.5 };

  const lanternPosU = { value: new THREE.Vector3(0, 2, 0) };
  const lanternColorU = { value: new THREE.Color(0xffa24a) };
  const warmthAuraU = { value: 2.2 };

  function patch(mat, { vertexExtra = '', fade = 0, fragExtra = '' } = {}) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = timeU;
      sh.uniforms.uWind = windU;
      sh.uniforms.uGrass = grassU;
      sh.uniforms.uFade = { value: fade };
      sh.uniforms.uLanternPos = lanternPosU;
      sh.uniforms.uLanternColor = lanternColorU;
      sh.uniforms.uWarmthAura = warmthAuraU;
      sh.vertexShader = 'uniform float uTime; uniform float uWind; uniform float uGrass; uniform vec3 uLanternPos; uniform float uWarmthAura;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexExtra}`);
      sh.fragmentShader = 'uniform float uFade; uniform vec3 uLanternPos; uniform vec3 uLanternColor; uniform float uWarmthAura;\n' + sh.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uFade > 0.0) { float fd = length(vViewPosition); float fk = 1.0 - smoothstep(uFade, uFade + 22.0, fd); float hs = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); if (hs > fk) discard; }`
      ).replace('#include <color_fragment>', `#include <color_fragment>\n${fragExtra}`);
    };
  }

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: cur.top.clone() },
      uHor: { value: cur.hor.clone() },
      uAurora: { value: isTwilight ? 1.0 : 0.0 },
      uTime: timeU,
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHor;
      uniform float uAurora;
      uniform float uTime;
      varying vec3 vDir;

      void main() {
        float h = clamp(vDir.y * 1.6 + 0.12, 0.0, 1.0);
        h = pow(h, 0.7);
        vec3 col = mix(uHor, uTop, h);

        if (uAurora > 0.01 && vDir.y > 0.04) {
          // Shimmering Aurora Borealis curtains
          float t = uTime * 0.28;
          float x = vDir.x * 2.6;
          float z = vDir.z * 2.6;

          float wave1 = sin(x * 1.6 + z * 0.9 + t * 1.6) * 0.45;
          float wave2 = cos(x * 1.1 - z * 1.5 - t * 1.3) * 0.45;
          float wave = sin(x * 3.4 + wave1 * 2.2 + t) + cos(z * 2.8 + wave2 * 2.2 - t * 0.9);

          float alt = smoothstep(0.06, 0.42, vDir.y) * (1.0 - smoothstep(0.72, 0.98, vDir.y));
          float curtain1 = pow(clamp(0.5 + 0.5 * sin(x * 4.6 + wave * 1.4 + t * 1.5), 0.0, 1.0), 3.2);
          float curtain2 = pow(clamp(0.5 + 0.5 * cos(z * 4.2 - wave * 1.6 - t * 1.2), 0.0, 1.0), 3.8);

          vec3 auroraTeal = vec3(0.18, 0.88, 0.76);
          vec3 auroraMint = vec3(0.32, 0.96, 0.58);
          vec3 auroraViolet = vec3(0.72, 0.42, 0.98);

          vec3 aurora = mix(auroraTeal, auroraMint, 0.5 + 0.5 * sin(x * 2.2 + t));
          aurora = mix(aurora, auroraViolet, curtain2 * 0.75);

          float intensity = (curtain1 * 0.78 + curtain2 * 0.68) * alt * uAurora;
          col += aurora * intensity * 0.92;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(190, 32, 20), skyMat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  const glowTex = glowTexture();
  const warmGlowTex = dotTexture();
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: cur.sun.clone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  sun.renderOrder = -9;
  scene.add(sun);

  // Volumetric Sunbeams / God Rays for Act V (Release / Finale)
  const rayGeos = [];
  const rayAngles = [-0.34, -0.22, -0.11, 0.0, 0.11, 0.22, 0.34];
  for (let i = 0; i < rayAngles.length; i++) {
    const rGeo = new THREE.CylinderGeometry(0.8 + i * 0.12, 13.0 + (i % 3) * 2.5, 220, 16, 1, true);
    rGeo.translate(0, -110, 0);
    rGeo.rotateZ(rayAngles[i] * 0.42);
    rGeo.rotateX((i % 2 === 0 ? 0.07 : -0.05));
    rGeo.translate(rayAngles[i] * 22, 0, (i - 3) * 6);
    rayGeos.push(rGeo);
  }
  const mergedRayGeo = mergeGeometries(rayGeos, false);
  const godRaysMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0.0 },
      uTime: timeU,
      uColor: { value: new THREE.Color(0xffe6a8) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        if (uOpacity <= 0.001) discard;
        float yFade = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float shimmer = 0.88 + 0.12 * sin(vUv.y * 16.0 - uTime * 1.6 + vUv.x * 6.28);
        float alpha = yFade * shimmer * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const godRaysMesh = new THREE.Mesh(mergedRayGeo, godRaysMat);
  godRaysMesh.frustumCulled = false;
  godRaysMesh.renderOrder = -8.5;
  scene.add(godRaysMesh);

  const STARS = 1100;
  const starPos = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) {
    const theta = Math.random() * Math.PI * 2;
    const y = 0.05 + Math.random() * 0.95;
    const r = Math.sqrt(1 - y * y);
    starPos[i * 3] = Math.cos(theta) * r * 150;
    starPos[i * 3 + 1] = y * 150;
    starPos[i * 3 + 2] = Math.sin(theta) * r * 150;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: isTwilight ? 0xa8f0ff : 0xffffff, size: isTwilight ? 1.4 : 1.15, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false,
  }));
  stars.frustumCulled = false;
  stars.renderOrder = -8;
  scene.add(stars);

  // Altered Light Constellations & Her Lullaby Constellation
  let constellationGroup = new THREE.Group();
  constellationGroup.renderOrder = -7.5;
  let constellationLines = null;
  let constellationNodes = null;

  const R = 146;
  const constellationDefs = [
    // 1. The Phoenix / Firebird (wings aloft)
    {
      center: [0.15, 0.55, -0.7],
      nodes: [
        [0, 0], [0.1, 0.12], [0.18, 0.22],
        [-0.12, -0.05], [-0.26, -0.12],
        [0.12, -0.15], [0.24, -0.22],
        [-0.08, 0.15], [-0.18, 0.24],
      ],
      edges: [[0, 1], [1, 2], [0, 3], [3, 4], [0, 5], [5, 6], [0, 7], [7, 8]],
    },
    // 2. The Celestial Hearth (W beacon)
    {
      center: [-0.65, 0.45, -0.45],
      nodes: [
        [-0.14, 0.08], [-0.07, -0.06], [0.0, 0.08], [0.07, -0.06], [0.14, 0.08],
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
    },
    // 3. The Lyra / Harp of Her Lullaby
    {
      center: [0.65, 0.48, -0.4],
      nodes: [
        [-0.08, 0.12], [0.08, 0.12], [0.1, -0.1], [-0.1, -0.1],
        [0.0, 0.2],
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4]],
    },
    // 4. The Lantern Bearer
    {
      center: [-0.25, 0.72, -0.4],
      nodes: [
        [0, 0.12], [0, 0.0], [0, -0.12],
        [-0.1, 0.05], [0.1, 0.05],
        [0.18, 0.16], [0.18, 0.08],
      ],
      edges: [[0, 1], [1, 2], [3, 1], [1, 4], [4, 5], [5, 6]],
    },
    // 5. The River of Souls (Celestial Arc)
    {
      center: [0.4, 0.65, 0.2],
      nodes: [
        [-0.2, -0.1], [-0.1, -0.04], [0.0, 0.02], [0.1, 0.06], [0.22, 0.08],
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
    },
  ];

  const linePoints = [];
  const nodePoints = [];

  for (const c of constellationDefs) {
    const cx = c.center[0], cy = c.center[1], cz = c.center[2];
    const star3D = [];
    for (const [nx, ny] of c.nodes) {
      let v = new THREE.Vector3(cx + nx, cy + ny, cz);
      v.normalize().multiplyScalar(R);
      star3D.push(v);
      nodePoints.push(v.x, v.y, v.z);
    }
    for (const [i1, i2] of c.edges) {
      const p1 = star3D[i1];
      const p2 = star3D[i2];
      linePoints.push(p1.x, p1.y, p1.z);
      linePoints.push(p2.x, p2.y, p2.z);
    }
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePoints, 3));
  constellationLines = new THREE.LineSegments(
    lineGeo,
    new THREE.LineBasicMaterial({
      color: isTwilight ? 0x8be8ff : 0xffe6b8,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );

  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute('position', new THREE.Float32BufferAttribute(nodePoints, 3));
  constellationNodes = new THREE.Points(
    nodeGeo,
    new THREE.PointsMaterial({
      color: isTwilight ? 0xc8ffff : 0xfffae0,
      size: 3.4,
      sizeAttenuation: false,
      map: dotTexture(),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );

  constellationGroup.add(constellationLines);
  constellationGroup.add(constellationNodes);
  scene.add(constellationGroup);

  // Dedicated 12-Star Celestial Lullaby Constellation linking overhead
  const LULLABY_STAR_COUNT = 12;
  const lullabyStarSprites = [];
  const lullabyGroup = new THREE.Group();
  lullabyGroup.renderOrder = -7.4;

  const lullabyPoints = [];
  const lullabyNodesPos = [];
  const R_LULLABY = 144;
  for (let i = 0; i < LULLABY_STAR_COUNT; i++) {
    const tNorm = i / (LULLABY_STAR_COUNT - 1);
    const theta = -0.58 + tNorm * 1.16;
    const phi = 0.48 + 0.16 * Math.sin(tNorm * Math.PI);
    const x = R_LULLABY * Math.sin(theta) * Math.cos(phi);
    const y = R_LULLABY * Math.sin(phi);
    const z = -R_LULLABY * Math.cos(theta) * Math.cos(phi);
    lullabyNodesPos.push(new THREE.Vector3(x, y, z));
  }

  for (let i = 0; i < LULLABY_STAR_COUNT - 1; i++) {
    const p1 = lullabyNodesPos[i];
    const p2 = lullabyNodesPos[i + 1];
    lullabyPoints.push(p1.x, p1.y, p1.z);
    lullabyPoints.push(p2.x, p2.y, p2.z);
  }

  const lullabyLineGeo = new THREE.BufferGeometry();
  lullabyLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lullabyPoints, 3));
  lullabyLineGeo.setDrawRange(0, 0);

  const lullabyLineMat = new THREE.LineBasicMaterial({
    color: isTwilight ? 0xa5f3fc : 0xffd885,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const lullabyLines = new THREE.LineSegments(lullabyLineGeo, lullabyLineMat);
  lullabyGroup.add(lullabyLines);

  for (let i = 0; i < LULLABY_STAR_COUNT; i++) {
    const p = lullabyNodesPos[i];
    const spMat = new THREE.SpriteMaterial({
      map: dotTexture(),
      color: 0x8899aa,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sp = new THREE.Sprite(spMat);
    sp.position.copy(p);
    sp.scale.setScalar(3.2);
    lullabyGroup.add(sp);
    lullabyStarSprites.push(sp);
  }
  scene.add(lullabyGroup);

  const cloudTex = cloudTexture();
  const CLOUDS = 9;
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex, color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, fog: false, side: THREE.DoubleSide,
  });
  const cloudMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.375), cloudMat, CLOUDS);
  cloudMesh.frustumCulled = false;
  cloudMesh.renderOrder = -7;
  scene.add(cloudMesh);
  for (let i = 0; i < CLOUDS; i++) {
    const w = rand(70, 130);
    clouds.push({ w, ox: rand(-140, 140), oy: rand(34, 70), oz: -rand(120, 175), vx: rand(0.2, 0.7) });
  }

  // Low-lying valley mist wisps drifting through trees and terrain hollows
  const MIST_COUNT = 8;
  const mistPlanes = [];
  const mistMat = new THREE.MeshBasicMaterial({
    map: cloudTex, color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide,
  });
  const mistMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.4), mistMat, MIST_COUNT);
  mistMesh.frustumCulled = false;
  scene.add(mistMesh);
  for (let i = 0; i < MIST_COUNT; i++) {
    const w = rand(24, 44);
    mistPlanes.push({
      w, ox: rand(-30, 30), oy: rand(0.6, 2.2), oz: -rand(15, 95), vx: rand(0.3, 0.8), ph: Math.random() * Math.PI * 2,
    });
  }

  // Celestial shooting stars / meteor streaks across the night/dawn sky
  const SHOOTING_STARS = 3;
  const shootingStarGeo = new THREE.BufferGeometry();
  const ssPos = new Float32Array(SHOOTING_STARS * 2 * 3);
  const ssCol = new Float32Array(SHOOTING_STARS * 2 * 3);
  shootingStarGeo.setAttribute('position', new THREE.BufferAttribute(ssPos, 3));
  shootingStarGeo.setAttribute('color', new THREE.BufferAttribute(ssCol, 3));
  const shootingStarMat = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const shootingStarMesh = new THREE.LineSegments(shootingStarGeo, shootingStarMat);
  shootingStarMesh.frustumCulled = false;
  scene.add(shootingStarMesh);

  const shootingStars = [];
  for (let i = 0; i < SHOOTING_STARS; i++) {
    shootingStars.push({
      active: false,
      timer: 0,
      duration: 0.65,
      delay: rand(3.5, 9.0),
      head: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      length: 14.0,
      speed: 92.0,
    });
  }

  // Ambient seasonal weather particle system (pollen motes, autumn leaves, winter snow, release embers)
  const WEATHER_COUNT = 340;
  const weatherPos = new Float32Array(WEATHER_COUNT * 3);
  const weatherCol = new Float32Array(WEATHER_COUNT * 3);
  const weatherPhase = new Float32Array(WEATHER_COUNT);
  const weatherSpeed = new Float32Array(WEATHER_COUNT);

  for (let i = 0; i < WEATHER_COUNT; i++) {
    weatherPos[i * 3] = rand(-18, 18);
    weatherPos[i * 3 + 1] = rand(-2, 12);
    weatherPos[i * 3 + 2] = -rand(0, 50);
    weatherCol[i * 3] = 1.0;
    weatherCol[i * 3 + 1] = 0.9;
    weatherCol[i * 3 + 2] = 0.6;
    weatherPhase[i] = Math.random() * Math.PI * 2;
    weatherSpeed[i] = rand(0.7, 1.4);
  }

  const weatherGeo = new THREE.BufferGeometry();
  weatherGeo.setAttribute('position', new THREE.BufferAttribute(weatherPos, 3));
  weatherGeo.setAttribute('color', new THREE.BufferAttribute(weatherCol, 3));
  const weatherMat = new THREE.PointsMaterial({
    size: 0.16,
    map: dotTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
  weatherPoints.frustumCulled = false;
  weatherPoints.renderOrder = -6;
  scene.add(weatherPoints);

  // Act II Play: Firefly guide cluster leading player along flight path
  const FIREFLY_COUNT = 7;
  const fireflyPos = new Float32Array(FIREFLY_COUNT * 3);
  const fireflyCol = new Float32Array(FIREFLY_COUNT * 3);
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    fireflyCol[i * 3] = 0.52;
    fireflyCol[i * 3 + 1] = 0.98;
    fireflyCol[i * 3 + 2] = 0.56;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  fireflyGeo.setAttribute('color', new THREE.BufferAttribute(fireflyCol, 3));
  const fireflyMat = new THREE.PointsMaterial({
    size: 0.38,
    map: dotTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMat);
  fireflyPoints.frustumCulled = false;
  scene.add(fireflyPoints);
  const fireflyLeader = new THREE.Vector3(0, 2, -30);
  let fireflyCooldown = 0;

  // Luminous bottom field lights (ignite and fill the meadow when the 12 objective lanterns are filled)
  const BOTTOM_LIGHTS = 48;
  const bottomLightGeo = new THREE.BufferGeometry();
  const bottomLightPos = new Float32Array(BOTTOM_LIGHTS * 3);
  const bottomLightCol = new Float32Array(BOTTOM_LIGHTS * 3);
  const BL_COLORS = [
    new THREE.Color(0xffd27a), // warm gold
    new THREE.Color(0xff9e54), // amber
    new THREE.Color(0x86efac), // soft mint
    new THREE.Color(0xf472b6), // rose
    new THREE.Color(0x93c5fd), // twilight azure
  ];
  for (let i = 0; i < BOTTOM_LIGHTS; i++) {
    const x = rand(-26, 26);
    const z = -rand(15, 110);
    bottomLightPos[i * 3] = x;
    bottomLightPos[i * 3 + 1] = GROUND_Y + groundH(x, z) + 0.35;
    bottomLightPos[i * 3 + 2] = z;

    const c = BL_COLORS[i % BL_COLORS.length];
    bottomLightCol[i * 3] = c.r;
    bottomLightCol[i * 3 + 1] = c.g;
    bottomLightCol[i * 3 + 2] = c.b;
  }
  bottomLightGeo.setAttribute('position', new THREE.BufferAttribute(bottomLightPos, 3));
  bottomLightGeo.setAttribute('color', new THREE.BufferAttribute(bottomLightCol, 3));
  const bottomLightMat = new THREE.PointsMaterial({
    size: 0.9,
    map: dotTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bottomLightPoints = new THREE.Points(bottomLightGeo, bottomLightMat);
  bottomLightPoints.frustumCulled = false;
  scene.add(bottomLightPoints);

  const ridgeLayers = [
    { z: -165, lift: 0, mix: 0.55, amp: 1, color: new THREE.Color() },
    { z: -200, lift: 6, mix: 0.8, amp: 1.5, color: new THREE.Color() },
  ].map((L, li) => {
    const g = new THREE.PlaneGeometry(460, 80, 140, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      if (p.getY(i) > 0) {
        const h = 6 + 12 * (0.5 + 0.5 * Math.sin(x * 0.03 + 1 + li * 2)) + 6 * Math.sin(x * 0.09 + li) + 3 * Math.sin(x * 0.21 + li * 4);
        p.setY(i, h * L.amp);
      } else p.setY(i, -30);
    }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x556677, fog: true }));
    m.frustumCulled = false;
    scene.add(m);
    return { ...L, mesh: m };
  });

  const cloudU = { value: 0.4 };
  const groundMat = new THREE.MeshStandardMaterial({ color: cur.ground.clone(), roughness: 0.82, metalness: 0.05 });
  groundMat.onBeforeCompile = (shader) => {
    shader.uniforms.uDirt = dirtU;
    shader.uniforms.uTime = timeU;
    shader.uniforms.uCloud = cloudU;
    shader.uniforms.uLanternPos = lanternPosU;
    shader.uniforms.uLanternColor = lanternColorU;
    shader.uniforms.uWarmthAura = warmthAuraU;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vWP;\n${GLSL_H}`)
      .replace('#include <beginnormal_vertex>', `
        vec2 wp0 = position.xz + modelMatrix[3].xz;
        float ne = 0.12;
        float hx = hh(wp0 + vec2(ne, 0.0)) - hh(wp0 - vec2(ne, 0.0));
        float hz = hh(wp0 + vec2(0.0, ne)) - hh(wp0 - vec2(0.0, ne));
        vec3 objectNormal = normalize(vec3(-hx, 2.0 * ne, -hz));
        #ifdef USE_TANGENT
        vec3 objectTangent = vec3( tangent.xyz );
        #endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = wp0;\n transformed.y += hh(wp0);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vWP; uniform float uDirt; uniform float uTime; uniform float uCloud; uniform vec3 uLanternPos; uniform vec3 uLanternColor; uniform float uWarmthAura;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gn = fbm(vWP * 0.45);
        float gn2 = fbm(vWP * 0.06 + 7.0);
        float gn3 = fbm(vWP * 0.13 + 3.0);
        float cShadow = fbm(vWP * 0.024 + vec2(uTime * 0.032, uTime * 0.012));
        diffuseColor.rgb *= 0.7 + 0.55 * gn;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.02, 0.78), smoothstep(0.45, 0.75, gn2));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.26, 0.17) * (0.7 + 0.6 * gn), smoothstep(0.66, 0.8, gn3) * uDirt);
        diffuseColor.rgb *= 1.0 - smoothstep(0.46, 0.72, cShadow) * 0.22 * uCloud;
        float dEmber = length(vWP - uLanternPos.xz);
        float radius = max(4.5, uWarmthAura * 1.4);
        if (dEmber < radius + 3.0) {
          float thawK = 1.0 - smoothstep(0.0, radius, dEmber);
          float caustic = sin(dEmber * 4.8 - uTime * 2.8) * 0.5 + 0.5;
          float hAtten = clamp(1.0 - (uLanternPos.y - 0.5) * 0.14, 0.22, 1.0);
          diffuseColor.rgb += uLanternColor * thawK * (0.34 + 0.22 * caustic) * hAtten;
        }`);
  };
  const GSEG = 1.25;
  const groundGeo = new THREE.PlaneGeometry(200, 170, Math.round(200 / GSEG), Math.round(170 / GSEG));
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.frustumCulled = false;
  scene.add(ground);

  const pondLanternPos = new THREE.Vector3(0, 0, 0);
  const pondLanternUniform = { value: pondLanternPos };
  const pondLanternLightUniform = { value: 0.0 };

  const pondMat = new THREE.MeshStandardMaterial({
    color: 0x2e6587, roughness: 0.06, metalness: 0.88, transparent: true, opacity: 0.88,
  });
  pondMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeU;
    shader.uniforms.uLanternPos = pondLanternUniform;
    shader.uniforms.uLanternLight = pondLanternLightUniform;
    shader.vertexShader = 'uniform float uTime;\nuniform vec3 uLanternPos;\nuniform float uLanternLight;\nvarying vec2 vPondWorld;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec2 p = position.xz * 1.8;
      vec2 wp = (modelMatrix * vec4(position, 1.0)).xz;
      vPondWorld = wp;
      float w1 = sin(p.x * 2.2 + uTime * 2.2) * 0.035;
      float w2 = cos(p.y * 2.6 - uTime * 1.8) * 0.035;
      float distToL = length(wp - uLanternPos.xz);
      float rip = sin(distToL * 4.5 - uTime * 7.0) * exp(-distToL * 0.35) * 0.07 * uLanternLight;
      transformed.y += w1 + w2 + rip;`
    ).replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
      vec2 np = position.xz * 1.8;
      float nw1 = cos(np.x * 2.2 + uTime * 2.2) * 0.14;
      float nw2 = -sin(np.y * 2.6 - uTime * 1.8) * 0.14;
      objectNormal = normalize(vec3(objectNormal.x - nw1, objectNormal.y, objectNormal.z - nw2));`
    );
    shader.fragmentShader = 'uniform float uTime;\nuniform vec3 uLanternPos;\nuniform float uLanternLight;\nvarying vec2 vPondWorld;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float dL = length(vPondWorld - uLanternPos.xz);
      vec3 reflectGlow = vec3(1.0, 0.78, 0.42) * exp(-dL * dL * 0.14) * 0.9 * uLanternLight;
      float skimRipple = sin(dL * 6.5 - uTime * 6.8) * 0.5 + 0.5;
      vec3 rippleCol = vec3(0.55, 0.88, 1.0) * skimRipple * exp(-dL * 0.38) * 0.55 * uLanternLight;
      diffuseColor.rgb += reflectGlow + rippleCol;`
    );
  };
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.2, 28), pondMat);
  pond.position.set(-11.0, GROUND_Y - 0.1, -35);
  pond.scale.set(1.4, 1, 2.2);
  pond.visible = false;

  const lilyPadGeo = new THREE.CircleGeometry(0.55, 8);
  lilyPadGeo.rotateX(-Math.PI / 2);
  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x2e6b45, roughness: 0.7, side: THREE.DoubleSide });
  const lilyGroup = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const pad = new THREE.Mesh(lilyPadGeo, lilyMat);
    const ang = (i / 6) * Math.PI * 2 + 0.35;
    const rad = 2.8 + (i % 3) * 1.4;
    pad.position.set(Math.cos(ang) * rad, 0.12, Math.sin(ang) * rad * 1.35);
    pad.rotation.y = ang + 0.4;
    lilyGroup.add(pad);
  }
  pond.add(lilyGroup);
  scene.add(pond);

  // Ancient Stone Lantern Shrines (Tōrō) along the scenic meadow trail
  const SHRINE_COUNT = 4;
  const shrines = [];
  const shrineStoneMat = new THREE.MeshStandardMaterial({
    color: 0x6e6b66, roughness: 0.95, flatShading: true,
  });
  patch(shrineStoneMat, { fade: 84 });

  const shrineRoofGeo = new THREE.ConeGeometry(0.72, 0.32, 4);
  shrineRoofGeo.rotateY(Math.PI / 4);
  const shrineBaseGeo = new THREE.BoxGeometry(0.75, 0.18, 0.75);
  const shrinePostGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.7, 6);
  const shrineMidGeo = new THREE.BoxGeometry(0.62, 0.12, 0.62);

  const shrineGroup = new THREE.Group();
  for (let i = 0; i < SHRINE_COUNT; i++) {
    const s = new THREE.Group();
    const base = new THREE.Mesh(shrineBaseGeo, shrineStoneMat);
    base.position.y = 0.09;
    const post = new THREE.Mesh(shrinePostGeo, shrineStoneMat);
    post.position.y = 0.52;
    const mid = new THREE.Mesh(shrineMidGeo, shrineStoneMat);
    mid.position.y = 0.94;
    const roof = new THREE.Mesh(shrineRoofGeo, shrineStoneMat);
    roof.position.y = 1.35;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), shrineStoneMat);
    finial.position.y = 1.55;

    const flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: warmGlowTex, color: 0xffd27a, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    flame.position.y = 1.08;
    flame.scale.set(1.4, 1.4, 1);

    const runeRingGeo = new THREE.RingGeometry(0.72, 1.4, 28);
    runeRingGeo.rotateX(-Math.PI / 2);
    const runeRing = new THREE.Mesh(runeRingGeo, new THREE.MeshBasicMaterial({
      color: isTwilight ? 0xa5f3fc : 0xffd27a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    runeRing.position.y = 0.02;

    s.add(base, post, mid, roof, finial, flame, runeRing);
    const side = (i % 2 === 0) ? -1 : 1;
    const sx = side * rand(5.5, 9.5);
    const sz = -32 - i * 44;
    s.position.set(sx, GROUND_Y + groundH(sx, sz), sz);
    shrineGroup.add(s);
    shrines.push({ group: s, flame, runeRing, lit: false, worldPos: s.position });
  }
  scene.add(shrineGroup);

  // Ascending Starlight Beacons for Lit Shrines
  const SHRINE_BEACON_PARTICLES = 36;
  const shrineBeaconPos = new Float32Array(SHRINE_BEACON_PARTICLES * 3);
  const shrineBeaconPhases = new Float32Array(SHRINE_BEACON_PARTICLES);
  const shrineBeaconIdx = new Uint8Array(SHRINE_BEACON_PARTICLES);
  for (let i = 0; i < SHRINE_BEACON_PARTICLES; i++) {
    shrineBeaconIdx[i] = i % SHRINE_COUNT;
    shrineBeaconPhases[i] = Math.random();
    shrineBeaconPos[i * 3 + 1] = -999;
  }
  const shrineBeaconGeo = new THREE.BufferGeometry();
  shrineBeaconGeo.setAttribute('position', new THREE.BufferAttribute(shrineBeaconPos, 3));
  const shrineBeaconMat = new THREE.PointsMaterial({
    map: dotTexture(),
    color: isTwilight ? 0xa5f3fc : 0xffe29a,
    size: 2.2,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: true,
  });
  const shrineBeaconMesh = new THREE.Points(shrineBeaconGeo, shrineBeaconMat);
  scene.add(shrineBeaconMesh);

  // Updraft Thermal Wind Vortexes (gentle swirling columns of starlight, leaves and petals)
  const UPDRAFT_COUNT = 3;
  const updrafts = [];
  const UPDRAFT_PARTICLES = 36;
  const updraftGeo = new THREE.BufferGeometry();
  const updraftPos = new Float32Array(UPDRAFT_COUNT * UPDRAFT_PARTICLES * 3);
  const updraftCol = new Float32Array(UPDRAFT_COUNT * UPDRAFT_PARTICLES * 3);
  const updraftPhases = new Float32Array(UPDRAFT_COUNT * UPDRAFT_PARTICLES);
  const updraftSpeeds = new Float32Array(UPDRAFT_COUNT * UPDRAFT_PARTICLES);

  for (let u = 0; u < UPDRAFT_COUNT; u++) {
    const side = u % 2 === 0 ? -1 : 1;
    const ux = side * rand(2.5, 7.5);
    const uz = -28 - u * 48;
    updrafts.push({
      x: ux, y: GROUND_Y + groundH(ux, uz), z: uz,
      radius: 3.2, height: 6.5, cooldown: 0,
    });
    for (let p = 0; p < UPDRAFT_PARTICLES; p++) {
      const idx = (u * UPDRAFT_PARTICLES + p);
      updraftPhases[idx] = Math.random() * Math.PI * 2;
      updraftSpeeds[idx] = 0.8 + Math.random() * 0.9;
    }
  }
  updraftGeo.setAttribute('position', new THREE.BufferAttribute(updraftPos, 3));
  updraftGeo.setAttribute('color', new THREE.BufferAttribute(updraftCol, 3));
  const updraftMat = new THREE.PointsMaterial({
    size: 0.42, map: dotTexture(), vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const updraftPoints = new THREE.Points(updraftGeo, updraftMat);
  updraftPoints.frustumCulled = false;
  scene.add(updraftPoints);

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  const TREES = coarse ? 64 : 92;
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.27, 1, 8, 3);
  trunkGeo.translate(0, 0.5, 0);
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 });
  patch(barkMat, { fade: 84 });
  const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, TREES);

  const blobGeo = smoothBlob(2, 0.2, 1.3);
  const crownMat = new THREE.MeshStandardMaterial({ color: cur.leaf.clone(), roughness: 0.92 });
  patch(crownMat, {
    fade: 84,
    vertexExtra: 'transformed.x += sin(uTime*0.9 + instanceMatrix[3].x*0.31 + instanceMatrix[3].z*0.23) * 0.07 * (position.y + 1.2) * uWind; transformed.z += cos(uTime*0.7 + instanceMatrix[3].z*0.2) * 0.04 * (position.y + 1.2) * uWind;',
  });
  const crowns = new THREE.InstancedMesh(blobGeo, crownMat, TREES * 4);

  const coneParts = [
    new THREE.ConeGeometry(1.5, 1.9, 9).translate(0, 0.95, 0),
    new THREE.ConeGeometry(1.15, 1.7, 9).translate(0, 2.05, 0),
    new THREE.ConeGeometry(0.8, 1.5, 9).translate(0, 3.1, 0),
  ];
  const coneGeo = mergeGeometries(coneParts.map((g) => { g.deleteAttribute('uv'); return g; }));
  const pines = new THREE.InstancedMesh(coneGeo, crownMat, TREES);

  for (const m of [trunks, crowns, pines]) {
    m.frustumCulled = false;
    scene.add(m);
  }
  const treeZ = new Float32Array(TREES);

  function hideInstance(mesh, i) {
    dummy.position.set(0, -400, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  function placeTree(i, z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * (9 * Math.max(lateral, 0.7) + Math.random() * Math.random() * 30);
    const y0 = GROUND_Y + groundH(x, z);
    const s = rand(0.8, 1.8);
    const pine = Math.random() < 0.3;
    treeZ[i] = z;
    const H = pine ? rand(3.4, 5) * s : rand(2.8, 4) * s;
    dummy.rotation.set(rand(-0.05, 0.05), Math.random() * 6.28, rand(-0.05, 0.05));
    dummy.position.set(x, y0 - 0.15, z);
    dummy.scale.set(s * (pine ? 0.7 : 1), H, s * (pine ? 0.7 : 1));
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    if (pine) {
      for (let k = 0; k < 4; k++) hideInstance(crowns, i * 4 + k);
      dummy.position.set(x, y0 + H * 0.28, z);
      dummy.rotation.set(0, Math.random() * 6.28, 0);
      dummy.scale.setScalar(s * rand(0.8, 1.1));
      dummy.updateMatrix();
      pines.setMatrixAt(i, dummy.matrix);
      col.setRGB(rand(0.45, 0.62), rand(0.62, 0.78), rand(0.55, 0.7));
      pines.setColorAt(i, col);
    } else {
      hideInstance(pines, i);
      const cy = y0 + H * 0.95;
      const a = Math.random() * 6.28;
      const blobs = [
        [0, 0.35, 0, 1.9, 1.0],
        [Math.cos(a) * 1.35, -0.25, Math.sin(a) * 1.35, 1.45, 0.88],
        [Math.cos(a + 2.4) * 1.3, -0.1, Math.sin(a + 2.4) * 1.3, 1.5, 0.92],
        [Math.cos(a + 4.2) * 0.5, 1.45, Math.sin(a + 4.2) * 0.5, 1.3, 1.16],
      ];
      for (let k = 0; k < 4; k++) {
        const b = blobs[k];
        dummy.position.set(x + b[0] * s, cy + b[1] * s, z + b[2] * s);
        dummy.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        dummy.scale.set(b[3] * s, b[3] * s * rand(0.78, 0.95), b[3] * s);
        dummy.updateMatrix();
        crowns.setMatrixAt(i * 4 + k, dummy.matrix);
        const v = b[4] * rand(0.88, 1.12);
        col.setRGB(v * rand(0.95, 1.08), v, v * rand(0.88, 1.0));
        crowns.setColorAt(i * 4 + k, col);
      }
    }
  }

  const SHRUBS = coarse ? 30 : 56;
  const shrubs = new THREE.InstancedMesh(smoothBlob(1, 0.28, 4.1), crownMat, SHRUBS);
  const shrubZ = new Float32Array(SHRUBS);
  const ROCKS = coarse ? 18 : 32;
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x77706a, roughness: 1 });
  patch(rockMat, { fade: 84 });
  const rocks = new THREE.InstancedMesh(smoothBlob(1, 0.34, 8.7), rockMat, ROCKS);
  const rockZ = new Float32Array(ROCKS);
  for (const m of [shrubs, rocks]) {
    m.frustumCulled = false;
    scene.add(m);
  }

  function placeShrub(i, z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * rand(6 * Math.max(lateral, 0.7), 26);
    const s = rand(0.4, 0.95);
    shrubZ[i] = z;
    dummy.rotation.set(0, Math.random() * 6, 0);
    dummy.position.set(x, GROUND_Y + groundH(x, z) + s * 0.25, z);
    dummy.scale.set(s * 1.3, s * 0.8, s * 1.1);
    dummy.updateMatrix();
    shrubs.setMatrixAt(i, dummy.matrix);
    const v = rand(0.65, 1.05);
    col.setRGB(v, v * rand(0.92, 1.08), v * 0.9);
    shrubs.setColorAt(i, col);
  }

  function placeRock(i, z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * rand(5 * Math.max(lateral, 0.7), 28);
    const s = rand(0.3, 1.0);
    rockZ[i] = z;
    dummy.rotation.set(0, Math.random() * 6, 0);
    dummy.position.set(x, GROUND_Y + groundH(x, z) + s * 0.1, z);
    dummy.scale.set(s * rand(0.8, 1.5), s * rand(0.4, 0.8), s * rand(0.7, 1.3));
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    const v = rand(0.7, 1.15);
    col.setRGB(v, v * 0.97, v * 0.92);
    rocks.setColorAt(i, col);
  }

  const MUSHROOMS = coarse ? 32 : 56;
  const mushGeo = new THREE.SphereGeometry(0.15, 8, 6);
  mushGeo.scale(1.2, 0.52, 1.2);
  const mushMat = new THREE.MeshStandardMaterial({
    roughness: 0.38, emissive: 0xffffff, emissiveIntensity: 0.82, vertexColors: true,
  });
  patch(mushMat, { fade: 72 });
  const mushrooms = new THREE.InstancedMesh(mushGeo, mushMat, MUSHROOMS);
  mushrooms.frustumCulled = false;
  scene.add(mushrooms);
  const mushZ = new Float32Array(MUSHROOMS);
  const MUSH_COLS = [0x86efac, 0xffd27a, 0xa5f3fc, 0xf472b6, 0xfde047];

  function placeMushroom(i, z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * rand(3.5, 22);
    mushZ[i] = z;
    const s = rand(0.6, 1.3);
    dummy.rotation.set(rand(-0.2, 0.2), Math.random() * 6.28, rand(-0.2, 0.2));
    dummy.position.set(x, GROUND_Y + groundH(x, z) + 0.08, z);
    dummy.scale.set(s, s * rand(0.8, 1.4), s);
    dummy.updateMatrix();
    mushrooms.setMatrixAt(i, dummy.matrix);
    col.setHex(MUSH_COLS[i % MUSH_COLS.length]);
    mushrooms.setColorAt(i, col);
  }

  const GRASS = coarse ? 3200 : 7000;
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x6fae4a, roughness: 0.32, metalness: 0.14, side: THREE.FrontSide });
  patch(grassMat, {
    fade: 52,
    vertexExtra: `
      transformed.y *= (0.55 + 0.9 * fract(sin(instanceMatrix[3].x * 12.9 + instanceMatrix[3].z * 78.2) * 43758.5)) * uGrass;
      transformed.x *= 1.0;
      float gs = sin(uTime * 1.7 + instanceMatrix[3].x * 0.45 + instanceMatrix[3].z * 0.38);
      float gustWave = sin(uTime * 2.2 - instanceMatrix[3].z * 0.08 + instanceMatrix[3].x * 0.04);
      float gust = smoothstep(0.4, 0.95, gustWave) * 0.28 * uWind * position.y;
      transformed.x += gs * 0.22 * position.y * position.y * uWind * 2.2;
      transformed.z += (cos(uTime * 1.3 + instanceMatrix[3].z * 0.5) * 0.12 * position.y * position.y * uWind * 2.2) + (gust * 1.2);
      transformed.y -= gust * 0.22;
      vec2 dGrass = instanceMatrix[3].xz - uLanternPos.xz;
      float dGDist = length(dGrass);
      float wakeRadius = max(3.8, uWarmthAura * 1.35);
      if (dGDist < wakeRadius) {
        float wakeK = (1.0 - dGDist / wakeRadius) * position.y * 0.48;
        vec2 wakeDir = dGrass / max(dGDist, 0.001);
        transformed.x += wakeDir.x * wakeK;
        transformed.z += wakeDir.y * wakeK;
      }`,
  });
  const grass = new THREE.InstancedMesh(bladeGeometry(), grassMat, GRASS);
  grass.frustumCulled = false;
  scene.add(grass);
  const grassZ = new Float32Array(GRASS);

  function placeGrass(i, z) {
    const x = rand(-24, 24);
    grassZ[i] = z;
    dummy.rotation.set(0, Math.random() * 6.28, 0);
    dummy.position.set(x, GROUND_Y + groundH(x, z) - 0.02, z);
    dummy.scale.setScalar(rand(0.8, 1.5));
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    const v = rand(0.7, 1.25);
    col.setRGB(v * rand(0.9, 1.1), v, v * rand(0.7, 1.0));
    grass.setColorAt(i, col);
  }

  const WILDFLOWERS = coarse ? 380 : 640;
  const uAct = { value: 0.0 };
  const uPulse = { value: 0.0 };
  const uStemColor = { value: new THREE.Color(0x385c44) };
  const uCenterColor = { value: new THREE.Color(0xd0e6ff) };

  const wildflowerMat = new THREE.MeshStandardMaterial({
    color: cur.flower.clone(),
    roughness: 0.42,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });

  wildflowerMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeU;
    sh.uniforms.uWind = windU;
    sh.uniforms.uAct = uAct;
    sh.uniforms.uPulse = uPulse;
    sh.uniforms.uStemColor = uStemColor;
    sh.uniforms.uCenterColor = uCenterColor;
    sh.uniforms.uFade = { value: 58 };
    sh.uniforms.uLanternPos = lanternPosU;
    sh.uniforms.uLanternColor = lanternColorU;
    sh.uniforms.uWarmthAura = warmthAuraU;

    sh.vertexShader = `
      attribute float aPart;
      attribute vec4 aFlowerData;
      uniform float uTime;
      uniform float uWind;
      uniform float uAct;
      uniform float uPulse;
      varying float vPart;
      varying vec4 vFlowerData;
      varying vec3 vWorldPos;
    ` + sh.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vPart = aPart;
        vFlowerData = aFlowerData;

        float isAir = aFlowerData.x;
        vec3 worldInst = vec3(instanceMatrix[3].x, instanceMatrix[3].y, instanceMatrix[3].z);

        if (isAir > 0.5) {
          if (aPart < 0.5) {
            transformed = vec3(0.0);
          } else {
            transformed.y -= 0.45;
            transformed.xyz *= 1.35;
          }
        }

        // GROUNDED BLOSSOM SWAY & NOD
        if (isAir < 0.5) {
          float stemK = clamp(position.y / 0.45, 0.0, 1.0);
          float sway = sin(uTime * 2.1 + worldInst.x * 0.45 + worldInst.z * 0.35 + aFlowerData.z) * uWind;
          float swayZ = cos(uTime * 1.6 + worldInst.z * 0.4 + aFlowerData.z) * uWind * 0.6;

          if (uAct < 0.5) {
            // Dawn: delicate nodding under morning dew-drop
            float nod = sin(uTime * 1.2 + aFlowerData.z) * 0.08;
            transformed.x += nod * stemK;
            transformed.y -= abs(nod) * 0.04 * stemK;
          } else if (uAct < 1.5) {
            // Play: cheerful bouncy sway
            float bounce = sin(uTime * 3.2 + aFlowerData.z * 2.0) * 0.07;
            transformed.x += (sway * 0.16 + bounce) * stemK;
            transformed.z += swayZ * 0.12 * stemK;
          } else if (uAct < 2.5) {
            // Autumn: stiff dry rattle
            float rattle = sin(uTime * 5.2 * uWind + aFlowerData.z * 4.0) * 0.07 * uWind;
            transformed.x += (sway * 0.13 + rattle) * stemK;
          } else if (uAct < 3.5) {
            // Winter: rigid crystalline frost
            transformed.x += sway * 0.03 * stemK;
          } else {
            // Release: gentle harmonic sway
            transformed.x += sway * 0.14 * stemK;
            transformed.z += swayZ * 0.14 * stemK;
          }
        }

        // AIRBORNE & DRIFTING DYNAMICS
        if (isAir > 0.5) {
          if (uAct >= 3.5) {
            // Release: Drifting sakura / cherry blossom petals swirling upward
            float tCycle = fract(uTime * 0.22 + aFlowerData.z * 0.7);
            float fadeScale = smoothstep(0.0, 0.12, tCycle) * (1.0 - smoothstep(0.82, 1.0, tCycle));
            float liftY = tCycle * 8.5;
            float swirlA = uTime * 1.6 + tCycle * 7.0 + aFlowerData.z * 6.28;
            float swirlR = 0.9 + tCycle * 2.2 + sin(uTime * 1.8 + aFlowerData.w) * 0.35;

            transformed.x += cos(swirlA) * swirlR;
            transformed.y += liftY;
            transformed.z += sin(swirlA) * swirlR;
            transformed.xyz *= fadeScale;

            // Tumbling flutter
            float tumble = uTime * 3.8 + aFlowerData.z * 12.0;
            float ct = cos(tumble), st = sin(tumble);
            transformed.xz = mat2(ct, -st, st, ct) * transformed.xz;
            transformed.yz = mat2(ct, -st, st, ct) * transformed.yz;
          } else if (uAct >= 1.5 && uAct < 2.5) {
            // Autumn: Rustling fallen maple leaves skittering along the ground
            float gust = max(0.0, sin(uTime * 1.8 + worldInst.x * 0.25));
            float skitter = sin(uTime * 7.5 + aFlowerData.z) * 0.18 * gust * uWind;
            transformed.x += skitter + gust * 0.32 * uWind;
            transformed.y += abs(sin(uTime * 8.0 + aFlowerData.z)) * 0.07 * gust;
            transformed.z += cos(uTime * 6.0 + aFlowerData.z) * 0.08;
          } else if (uAct >= 2.5 && uAct < 3.5) {
            // Winter: Crystalline frost shards hovering and sparkling
            float hoverY = sin(uTime * 1.4 + aFlowerData.z * 3.0) * 0.5 + 0.6;
            float hoverX = cos(uTime * 1.0 + aFlowerData.z * 2.0) * 0.35;
            transformed.y += hoverY;
            transformed.x += hoverX;
            float spin = uTime * 2.2 + aFlowerData.z * 6.0;
            float cs = cos(spin), ss = sin(spin);
            transformed.xz = mat2(cs, -ss, ss, cs) * transformed.xz;
          } else if (uAct >= 0.5 && uAct < 1.5) {
            // Play: fluttering summer petals
            float floatY = sin(uTime * 1.6 + aFlowerData.z * 2.5) * 0.6 + 0.8;
            float driftX = sin(uTime * 1.1 + aFlowerData.z) * 0.5;
            transformed.y += floatY;
            transformed.x += driftX;
            float flip = sin(uTime * 3.5 + aFlowerData.z * 5.0);
            transformed.y += flip * 0.06;
          } else {
            // Dawn: low dewy drift
            float dewBob = sin(uTime * 1.3 + aFlowerData.z * 3.0) * 0.22 + 0.25;
            transformed.y += dewBob;
            transformed.x += cos(uTime * 0.7 + aFlowerData.z) * 0.12;
          }
        }

        vWorldPos = (modelMatrix * (instanceMatrix * vec4(transformed, 1.0))).xyz;
      `);

    sh.fragmentShader = `
      varying float vPart;
      varying vec4 vFlowerData;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uAct;
      uniform float uPulse;
      uniform vec3 uStemColor;
      uniform vec3 uCenterColor;
      uniform float uFade;
      uniform vec3 uLanternPos;
      uniform vec3 uLanternColor;
      uniform float uWarmthAura;
    ` + sh.fragmentShader
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uFade > 0.0) {
          float fd = length(vViewPosition);
          float fk = 1.0 - smoothstep(uFade, uFade + 20.0, fd);
          float hs = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          if (hs > fk) discard;
        }`
      )
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>

        if (vPart < 0.5) {
          diffuseColor.rgb = uStemColor * (0.8 + 0.35 * diffuseColor.rgb);
        } else if (vPart > 1.5 && vPart < 2.5) {
          if (uAct < 0.5) {
            vec3 viewDir = normalize(vViewPosition);
            float dewGlint = pow(max(0.0, dot(reflect(-viewDir, normal), vec3(0.4, 0.8, 0.4))), 10.0);
            diffuseColor.rgb = mix(uCenterColor, vec3(1.0, 1.0, 1.0), dewGlint * 0.85) * 1.4;
          } else if (uAct < 1.5) {
            diffuseColor.rgb = uCenterColor;
          } else if (uAct < 2.5) {
            diffuseColor.rgb = uCenterColor;
          } else if (uAct < 3.5) {
            diffuseColor.rgb = vec3(1.25, 1.4, 1.7);
          } else {
            diffuseColor.rgb = uCenterColor;
          }
        } else if (vPart > 2.5) {
          if (uAct < 2.5) {
            diffuseColor.rgb = mix(diffuseColor.rgb, uStemColor * 1.15, 0.35);
          }
        }

        if (uAct >= 2.5 && uAct < 3.5) {
          vec3 viewDir = normalize(vViewPosition);
          vec3 halfVec = normalize(vec3(-0.4, 0.85, -0.3) + viewDir);
          float nh = max(0.0, dot(normal, halfVec));
          float specGlint = pow(nh, 24.0);
          float n1 = sin(dot(vWorldPos.xz, vec2(17.1, 43.7)) + uTime * 4.5 + vFlowerData.z * 10.0);
          float n2 = cos(dot(vWorldPos.xz, vec2(53.3, 21.9)) - uTime * 3.5);
          float sparkleNoise = smoothstep(0.72, 1.0, n1 * n2);
          float sparkle = (sparkleNoise * 2.2 + specGlint * 2.8);
          diffuseColor.rgb += vec3(0.85, 1.15, 1.5) * sparkle;
        }

        if (uPulse > 0.01) {
          diffuseColor.rgb += diffuseColor.rgb * uPulse * 1.7;
        }

        float dFlower = length(vWorldPos.xz - uLanternPos.xz);
        float bioRadius = max(4.2, uWarmthAura * 1.35);
        if (dFlower < bioRadius) {
          float bioK = (1.0 - smoothstep(0.0, bioRadius, dFlower)) * (0.36 + 0.22 * sin(dFlower * 4.2 - uTime * 3.5));
          diffuseColor.rgb += uLanternColor * bioK;
        }
      `);
  };

  const wildflowerGeo = createWildflowerGeometry();
  const flowerData = new Float32Array(WILDFLOWERS * 4);
  wildflowerGeo.setAttribute('aFlowerData', new THREE.InstancedBufferAttribute(flowerData, 4));

  const wildflowers = new THREE.InstancedMesh(wildflowerGeo, wildflowerMat, WILDFLOWERS);
  wildflowers.frustumCulled = false;
  scene.add(wildflowers);
  const wildflowerZ = new Float32Array(WILDFLOWERS);

  function recolorWildflowers(act) {
    const cfg = SEASON_CONFIG[act] || SEASON_CONFIG.dawn;
    for (let i = 0; i < WILDFLOWERS; i++) {
      const hex = cfg.colors[i % cfg.colors.length];
      col.setHex(hex);
      const jitter = 0.94 + 0.12 * (((i * 13) % 10) / 10);
      col.multiplyScalar(jitter);
      wildflowers.setColorAt(i, col);
    }
    if (wildflowers.instanceColor) wildflowers.instanceColor.needsUpdate = true;
  }
  recolorWildflowers('dawn');

  function placeWildflower(i, z) {
    const isAir = (i >= Math.floor(WILDFLOWERS * 0.72));
    const side = Math.random() < 0.5 ? -1 : 1;
    wildflowerZ[i] = z;

    const cfg = SEASON_CONFIG[curAct] || SEASON_CONFIG.dawn;
    const hex = cfg.colors[i % cfg.colors.length];
    col.setHex(hex);
    col.multiplyScalar(0.94 + 0.12 * Math.random());
    wildflowers.setColorAt(i, col);

    const fIdx = i * 4;
    flowerData[fIdx + 0] = isAir ? 1.0 : 0.0;
    flowerData[fIdx + 1] = i % 4;
    flowerData[fIdx + 2] = Math.random() * 6.28;
    flowerData[fIdx + 3] = rand(0.6, 1.4);

    if (isAir) {
      const x = rand(-16, 16);
      const groundAtPos = GROUND_Y + groundH(x, z);
      const y = (curAct === 'autumn') ? groundAtPos + 0.04 : groundAtPos + rand(0.4, 2.5);
      dummy.position.set(x, y, z);
      dummy.rotation.set(rand(-0.8, 0.8), Math.random() * 6.28, rand(-0.8, 0.8));
      dummy.scale.setScalar(rand(0.85, 1.35));
    } else {
      const x = side * rand(1.3 * Math.max(lateral, 0.55), 22);
      const y0 = GROUND_Y + groundH(x, z);
      dummy.position.set(x, y0, z);
      dummy.rotation.set(rand(-0.08, 0.08), Math.random() * 6.28, rand(-0.08, 0.08));
      dummy.scale.setScalar(rand(0.85, 1.5));
    }
    dummy.updateMatrix();
    wildflowers.setMatrixAt(i, dummy.matrix);
  }

  const BUTTERFLIES = 26;
  const bfMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const butterflies = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.3, 0.22), bfMat, BUTTERFLIES);
  butterflies.frustumCulled = false;
  const bfColors = [0xffd27a, 0xff9fc0, 0xbfe0ff, 0xffffff, 0xc9a8ff].map((h) => new THREE.Color(h));
  const bf = [];
  for (let i = 0; i < BUTTERFLIES; i++) {
    butterflies.setColorAt(i, bfColors[i % bfColors.length].clone().multiplyScalar(1.4));
    bf.push({ cx: 0, cz: 0, ph: Math.random() * 6.28, sp: rand(0.35, 0.8), r: rand(1.5, 3.5) });
  }
  butterflies.visible = false;
  scene.add(butterflies);

  const SKYLANTERNS = 22;
  const skyLs = [];
  for (let i = 0; i < SKYLANTERNS; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: new THREE.Color().setRGB(2.2, 1.2, 0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0,
    }));
    s.scale.setScalar(rand(1.6, 3));
    s.visible = false;
    scene.add(s);
    skyLs.push({ s, ox: rand(-45, 45), oy: rand(-4, 18), oz: -rand(35, 120), vy: rand(0.5, 1.2), ph: Math.random() * 6 });
  }

  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3c28, flatShading: true, roughness: 0.95 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x3d2719, flatShading: true, roughness: 1.0 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6e6359, flatShading: true, roughness: 0.9 });

  const swing = new THREE.Group();
  for (const sz of [-1.3, 1.3]) {
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), wood);
      leg.position.set(sx * 0.5, 1.7, sz);
      leg.rotation.z = -sx * 0.15;
      swing.add(leg);
    }
  }
  const topBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 6), wood);
  topBeam.rotation.x = Math.PI / 2;
  topBeam.position.y = 3.35;
  swing.add(topBeam);

  const pivot = new THREE.Group();
  pivot.position.y = 3.3;
  for (const sz of [-0.4, 0.4]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.3, 5), woodDark);
    rope.position.set(0, -1.15, sz);
    pivot.add(rope);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 1.0), wood);
  seat.position.y = -2.3;
  pivot.add(seat);
  swing.add(pivot);
  swing.scale.setScalar(1.3);
  swing.visible = false;
  scene.add(swing);

  let swingNudge = 0;
  let swingCooldown = 0;

  // Rich Rustic Cottage
  const house = new THREE.Group();
  const housePlanks = new THREE.MeshStandardMaterial({ color: 0x5a3e2e, flatShading: true, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.7, 3.6), housePlanks);
  body.position.y = 1.35;

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x382628, flatShading: true, roughness: 0.95 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.9, 4), roofMat);
  roof.position.y = 3.65;
  roof.rotation.y = Math.PI / 4;

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.4, 0.65), stoneMat);
  chimney.position.set(1.2, 4.1, -0.6);

  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(2.5, 1.6, 0.7) });
  const win1 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), winMat);
  win1.position.set(-1.0, 1.5, 1.81);
  const win2 = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), winMat);
  win2.position.set(0.2, 1.5, 1.81);
  const winGable = new THREE.Mesh(new THREE.CircleGeometry(0.35, 8), winMat);
  winGable.position.set(-0.4, 3.2, 1.81);

  const windowGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: warmGlowTex, color: 0xffa045, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  windowGlow.position.set(-0.6, 1.5, 2.1);
  windowGlow.scale.set(3.2, 3.2, 1);

  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.6), woodDark);
  door.position.set(1.25, 0.8, 1.81);

  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.4), wood);
  porchDeck.position.set(0.2, 0.09, 2.4);
  const post1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), wood);
  post1.position.set(-1.2, 1.1, 3.0);
  const post2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), wood);
  post2.position.set(1.6, 1.1, 3.0);
  const porchAwning = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.6), roofMat);
  porchAwning.position.set(0.2, 2.2, 2.5);
  porchAwning.rotation.x = 0.15;

  const porchLantern = new THREE.Group();
  porchLantern.position.set(-0.85, 2.05, 2.9);
  const lanternRing = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 4, 12), woodDark);
  lanternRing.position.y = 0.05;
  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 0.16, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(2.5, 1.8, 0.9) })
  );
  lanternGlass.position.y = -0.05;
  const lanternRoof = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.08, 6), woodDark);
  lanternRoof.position.y = 0.06;
  const lanternGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: warmGlowTex, color: 0xffa44a, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  lanternGlow.scale.set(1.1, 1.1, 1);
  lanternGlow.position.y = -0.05;
  porchLantern.add(lanternRing, lanternGlass, lanternRoof, lanternGlow);

  house.add(body, roof, chimney, win1, win2, winGable, windowGlow, door, porchDeck, post1, post2, porchAwning, porchLantern);

  const SMOKE_COUNT = 7;
  const smokePuffs = [];
  const smokeMat = new THREE.PointsMaterial({
    color: 0xded8d0, size: 0.8, map: warmGlowTex, transparent: true, opacity: 0.35, depthWrite: false,
  });
  const smokeGeo = new THREE.BufferGeometry();
  const smokePos = new Float32Array(SMOKE_COUNT * 3);
  for (let i = 0; i < SMOKE_COUNT; i++) {
    smokePuffs.push({
      y: Math.random() * 3.5,
      x: (Math.random() - 0.5) * 0.4,
      z: (Math.random() - 0.5) * 0.4,
      speed: 0.5 + Math.random() * 0.4,
      drift: 0.2 + Math.random() * 0.3,
    });
  }
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  house.add(smokePoints);

  const EMBER_COUNT = 14;
  const chimneyEmbers = [];
  const emberMat = new THREE.PointsMaterial({
    color: 0xffb04a, size: 0.32, map: warmGlowTex, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(EMBER_COUNT * 3);
  for (let i = 0; i < EMBER_COUNT; i++) {
    chimneyEmbers.push({
      y: Math.random() * 4.0,
      x: (Math.random() - 0.5) * 0.3,
      z: (Math.random() - 0.5) * 0.3,
      speed: 0.8 + Math.random() * 0.6,
      swirl: Math.random() * 6.28,
    });
  }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  house.add(emberPoints);

  const candleMat = new THREE.MeshStandardMaterial({ color: 0xd9b375, roughness: 0.8 });
  const candles = [];
  const candleXs = [-0.8, 0.1, 1.1];
  for (let i = 0; i < 3; i++) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.22, 6), candleMat);
    stand.position.set(candleXs[i], 0.3, 3.0);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: warmGlowTex, color: 0xffd27a, transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    flame.position.set(candleXs[i], 0.48, 3.0);
    flame.scale.setScalar(0.4);
    house.add(stand, flame);
    candles.push({ stand, flame, lit: false, worldPos: new THREE.Vector3() });
  }

  house.position.set(6.5, GROUND_Y + groundH(6.5, -14), -14);
  scene.add(house);

  // Sacred Vermilion Torii Gate Landmark (Gateway to the Sacred Mountain / Winter Grounds)
  const torii = new THREE.Group();
  const toriiWood = new THREE.MeshStandardMaterial({ color: 0x8e2c22, flatShading: true, roughness: 0.82 });
  const toriiBlack = new THREE.MeshStandardMaterial({ color: 0x1f1917, flatShading: true, roughness: 0.88 });
  patch(toriiWood, { fade: 85 });
  patch(toriiBlack, { fade: 85 });

  // Twin pillars (Hashira) with stone plinths
  const postGeo = new THREE.CylinderGeometry(0.22, 0.26, 4.8, 8);
  const baseStoneGeo = new THREE.CylinderGeometry(0.34, 0.42, 0.4, 8);
  for (const sx of [-2.6, 2.6]) {
    const post = new THREE.Mesh(postGeo, toriiWood);
    post.position.set(sx, 2.4, 0);
    post.rotation.z = -sx * 0.022;
    const bStone = new THREE.Mesh(baseStoneGeo, stoneMat);
    bStone.position.set(sx, 0.2, 0);
    torii.add(post, bStone);
  }

  // Lower tie beam (Nuki) spanning between pillars
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 0.35), toriiWood);
  nuki.position.set(0, 3.4, 0);

  // Upper lintel beams (Kasagi & Shimaki) with decorative black top
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.28, 0.46), toriiWood);
  shimaki.position.set(0, 4.35, 0);
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.22, 0.54), toriiBlack);
  kasagi.position.set(0, 4.58, 0);

  // Twin hanging furin chimes swaying from the Kasagi
  const toriiChimes = [];
  for (const cx of [-1.6, 1.6]) {
    const cGroup = new THREE.Group();
    cGroup.position.set(cx, 4.2, 0);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 4), woodDark);
    cord.position.y = -0.35;
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 6), toriiBlack);
    bell.position.y = -0.72;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: warmGlowTex, color: 0xffd27a, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.position.y = -0.74;
    glow.scale.setScalar(0.75);
    cGroup.add(cord, bell, glow);
    torii.add(cGroup);
    toriiChimes.push(cGroup);
  }

  torii.add(nuki, shimaki, kasagi);
  torii.visible = false;
  scene.add(torii);

  let toriiCooldown = 0;
  function placeTorii(z) {
    const x = 0;
    torii.position.set(x, GROUND_Y + groundH(x, z), z);
    torii.visible = true;
  }

  function checkTorii(pos) {
    if (!torii.visible || !pos || toriiCooldown > 0) return false;
    const dx = pos.x - torii.position.x;
    const dz = pos.z - torii.position.z;
    const dy = pos.y - torii.position.y;
    if (Math.abs(dx) < 2.8 && Math.abs(dz) < 1.9 && dy >= 0.5 && dy <= 4.4) {
      toriiCooldown = 5.0;
      return true;
    }
    return false;
  }

  function markDirty() {
    for (const m of [trunks, crowns, pines, shrubs, rocks, grass, wildflowers, mushrooms]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    if (wildflowers.geometry.attributes.aFlowerData) {
      wildflowers.geometry.attributes.aFlowerData.needsUpdate = true;
    }
  }

  function seed(camZ) {
    for (let i = 0; i < TREES; i++) placeTree(i, camZ + 10 - Math.random() * 140);
    for (let i = 0; i < SHRUBS; i++) placeShrub(i, camZ + 10 - Math.random() * 110);
    for (let i = 0; i < ROCKS; i++) placeRock(i, camZ + 10 - Math.random() * 110);
    for (let i = 0; i < MUSHROOMS; i++) placeMushroom(i, camZ + 10 - Math.random() * 110);
    for (let i = 0; i < GRASS; i++) placeGrass(i, camZ + 6 - Math.random() * 68);
    for (let i = 0; i < WILDFLOWERS; i++) placeWildflower(i, camZ + 10 - Math.random() * 120);
    for (const b of bf) {
      b.cx = rand(-14, 14);
      b.cz = camZ - rand(6, 50);
    }
    markDirty();
  }
  seed(camera.position.z);

  function setAct(act, instant = false) {
    curAct = act;
    pond.visible = (act === 'play' || act === 'autumn');
    if (act === 'play') pondMat.color.setHex(isTwilight ? 0x1f566b : 0x2e6587);
    if (act === 'autumn') pondMat.color.setHex(isTwilight ? 0x3d263b : 0x42382e);
    tgt = ACTIVE_PALETTE[act];
    tgtColors = {
      top: toLinear(tgt.top), hor: toLinear(tgt.hor), ground: toLinear(tgt.ground),
      leaf: toLinear(tgt.leaf), sun: toLinear(tgt.sun), flower: toLinear(tgt.flower),
    };
    if (instant) {
      for (const k of Object.keys(tgtColors)) cur[k].copy(tgtColors[k]);
      for (const k of ['sunScale', 'sunY', 'sunX', 'stars', 'flowerK', 'cloud', 'wind', 'grass', 'dirt']) cur[k] = tgt[k];
      const sc = SEASON_CONFIG[act] || SEASON_CONFIG.dawn;
      uAct.value = sc.actIndex;
      uStemColor.value.copy(sc.stemColor);
      uCenterColor.value.copy(sc.centerColor);
    }
    recolorWildflowers(act);
  }

  function placeSwing(z) {
    const x = -6.5 * Math.max(lateral, 0.55);
    swing.position.set(x, GROUND_Y + groundH(x, z), z);
    swing.visible = true;
  }

  function setLateral(f) {
    lateral = f;
    house.position.x = 6.5 * Math.max(f, 0.55);
    house.position.y = GROUND_Y + groundH(house.position.x, -14);
  }

  function setLevel(n) {
    level = n;
  }

  function bloomPulse() {
    pulse = 1;
  }

  const tmpC = new THREE.Color();
  const white = new THREE.Color(1, 1, 1);

  function recycle(zArr, count, behind, ahead, jitter, place) {
    let dirty = false;
    const camZ = camera.position.z;
    for (let i = 0; i < count; i++) {
      if (zArr[i] > camZ + behind) {
        place(i, camZ - ahead - Math.random() * jitter);
        dirty = true;
      }
    }
    return dirty;
  }

  function update(dt, t, reduce, lanternPos = null, isHolding = false, starsCount = 0, objectiveFilled = false, flameColor = null) {
    if (lanternPos) lanternPosU.value.copy(lanternPos);
    if (flameColor) lanternColorU.value.copy(flameColor);
    const targetAura = (isHolding && curAct === 'winter') ? 5.8 : (isHolding ? 4.2 : 2.2);
    warmthAuraU.value += (targetAura - warmthAuraU.value) * Math.min(1, dt * 4.0);

    const k = Math.min(1, dt * 0.9);
    for (const key of Object.keys(tgtColors)) cur[key].lerp(tgtColors[key], k);
    for (const key of ['sunScale', 'sunY', 'sunX', 'stars', 'flowerK', 'cloud', 'wind', 'grass', 'dirt']) cur[key] += (tgt[key] - cur[key]) * k;
    pulse = Math.max(0, pulse - dt * 0.35);
    timeU.value = t;
    windU.value = cur.wind * (reduce ? 0.4 : 1);
    grassU.value = cur.grass;
    dirtU.value = cur.dirt;

    const cam = camera.position;
    skyMat.uniforms.uTop.value.copy(cur.top);
    skyMat.uniforms.uHor.value.copy(cur.hor);
    const targetAurora = (isTwilight || curAct === 'winter') ? 1.0 : 0.0;
    skyMat.uniforms.uAurora.value += (targetAurora - skyMat.uniforms.uAurora.value) * Math.min(1, dt * 1.4);

    dome.position.copy(cam);
    sun.position.set(cam.x + cur.sunX, cam.y + cur.sunY, cam.z - 160);
    const sunBoost = level >= 5 ? 1.25 : 1;
    sun.scale.set(cur.sunScale * sunBoost, cur.sunScale * sunBoost, 1);
    sun.material.color.copy(cur.sun);

    const targetGodRays = (curAct === 'release' || objectiveFilled) ? (level >= 4 ? 0.38 : 0.30) : (curAct === 'dawn') ? 0.18 : 0.0;
    godRaysMat.uniforms.uOpacity.value += (targetGodRays - godRaysMat.uniforms.uOpacity.value) * Math.min(1, dt * 1.5);
    godRaysMesh.position.set(sun.position.x, sun.position.y - 12, sun.position.z + 20);
    godRaysMesh.rotation.z = Math.sin(t * 0.18) * 0.03;
    godRaysMat.uniforms.uColor.value.copy(cur.sun);

    stars.position.copy(cam);
    stars.material.opacity = cur.stars * (0.85 + 0.15 * Math.sin(t * 1.3));
    stars.visible = cur.stars > 0.01;

    if (constellationGroup) {
      constellationGroup.position.copy(cam);
      const pulseRate = 0.55 + 0.35 * Math.sin(t * 1.2);
      constellationLines.material.opacity = (0.35 + 0.25 * pulseRate) * Math.max(0.35, cur.stars);
      constellationNodes.material.opacity = (0.7 + 0.3 * Math.sin(t * 1.8)) * Math.max(0.35, cur.stars);
    }
    if (lullabyGroup) {
      lullabyGroup.position.copy(cam);
      const activeSegs = Math.max(0, starsCount - 1);
      lullabyLineGeo.setDrawRange(0, Math.min(22, activeSegs * 2));
      const celestialPulse = 0.8 + 0.2 * Math.sin(t * 2.4);
      lullabyLines.material.opacity = objectiveFilled ? (0.95 * celestialPulse) : 0.72;

      for (let i = 0; i < 12; i++) {
        const sp = lullabyStarSprites[i];
        if (i < starsCount) {
          sp.material.color.setHex(isTwilight ? 0xa5f3fc : 0xffe29a);
          sp.scale.setScalar(objectiveFilled ? (6.5 + 1.8 * Math.sin(t * 3.0 + i)) : (5.2 + 1.1 * Math.sin(t * 2.0 + i)));
          sp.material.opacity = 0.95;
        } else if (i === starsCount) {
          sp.material.color.setHex(isTwilight ? 0x7be8ff : 0xffaa44);
          sp.scale.setScalar(3.6 + 1.2 * Math.sin(t * 4.0));
          sp.material.opacity = 0.55 + 0.35 * Math.sin(t * 4.0);
        } else {
          sp.material.color.setHex(0x708090);
          sp.scale.setScalar(2.4);
          sp.material.opacity = 0.18;
        }
      }
    }

    scene.fog.color.copy(cur.hor);
    scene.background = null;

    const sc = SEASON_CONFIG[curAct] || SEASON_CONFIG.dawn;
    uAct.value += (sc.actIndex - uAct.value) * Math.min(1, dt * 3.5);
    uStemColor.value.lerp(sc.stemColor, Math.min(1, dt * 2.8));
    uCenterColor.value.lerp(sc.centerColor, Math.min(1, dt * 2.8));
    uPulse.value = pulse;

    groundMat.color.copy(cur.ground);
    crownMat.color.copy(cur.leaf);
    grassMat.color.copy(cur.ground).multiplyScalar(1.12);
    wildflowerMat.color.copy(cur.flower).multiplyScalar(cur.flowerK + (level >= 2 ? 0.45 : 0) + pulse * 1.6);

    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.ox += c.vx * dt * (reduce ? 0.3 : 1);
      if (c.ox > 150) c.ox = -150;
      dummy.position.set(cam.x + c.ox, cam.y + c.oy, cam.z + c.oz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(c.w, c.w, 1);
      dummy.updateMatrix();
      cloudMesh.setMatrixAt(i, dummy.matrix);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;
    cloudMat.opacity += (cur.cloud - cloudMat.opacity) * Math.min(1, dt);
    cloudMat.color.copy(tmpC.copy(cur.hor).lerp(white, 0.55));

    // Update low-lying valley mist wisps drifting through tree hollows
    const targetMistOp = (curAct === 'autumn' ? 0.38 : curAct === 'dawn' ? 0.28 : curAct === 'winter' ? 0.22 : 0.08);
    mistMat.opacity += (targetMistOp - mistMat.opacity) * Math.min(1, dt * 1.5);
    mistMat.color.copy(tmpC.copy(cur.hor).lerp(white, 0.48));
    if (mistMat.opacity > 0.01) {
      for (let i = 0; i < MIST_COUNT; i++) {
        const mp = mistPlanes[i];
        mp.ox += mp.vx * dt * (reduce ? 0.3 : 1.0);
        if (mp.ox > 45) mp.ox = -45;
        const mx = cam.x + mp.ox;
        let mz = cam.z + mp.oz;
        if (mz > cam.z + 10) mp.oz -= 90;
        mz = cam.z + mp.oz;
        const my = GROUND_Y + groundH(mx, mz) + mp.oy + Math.sin(t * 0.8 + mp.ph) * 0.32;
        dummy.position.set(mx, my, mz);
        dummy.rotation.set(-0.25, Math.sin(mp.ph + t * 0.1) * 0.3, 0);
        dummy.scale.set(mp.w, mp.w * 0.35, 1);
        dummy.updateMatrix();
        mistMesh.setMatrixAt(i, dummy.matrix);
      }
      mistMesh.instanceMatrix.needsUpdate = true;
    }

    // Update shooting stars streaking across the celestial dome
    const canShoot = cur.stars > 0.15 || curAct === 'dawn' || curAct === 'release';
    for (let s = 0; s < SHOOTING_STARS; s++) {
      const ss = shootingStars[s];
      const s6 = s * 6;
      if (!ss.active) {
        if (canShoot) {
          ss.delay -= dt;
          if (ss.delay <= 0) {
            ss.active = true;
            ss.timer = 0;
            ss.duration = rand(0.5, 0.85);
            ss.speed = rand(75, 105);
            ss.length = rand(12, 18);
            const startAng = rand(-1.4, 1.4);
            const startElevation = rand(45, 95);
            ss.head.set(
              cam.x + Math.sin(startAng) * 110,
              cam.y + startElevation,
              cam.z - rand(60, 130)
            );
            const downAng = rand(-0.35, -0.65);
            const dirX = (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 0.85);
            ss.dir.set(dirX, downAng, rand(-0.3, 0.3)).normalize();
          }
        }
        ssPos[s6] = ssPos[s6 + 1] = ssPos[s6 + 2] = 0;
        ssPos[s6 + 3] = ssPos[s6 + 4] = ssPos[s6 + 5] = 0;
        ssCol[s6] = ssCol[s6 + 1] = ssCol[s6 + 2] = 0;
        ssCol[s6 + 3] = ssCol[s6 + 4] = ssCol[s6 + 5] = 0;
      } else {
        ss.timer += dt;
        const prog = ss.timer / ss.duration;
        if (prog >= 1.0) {
          ss.active = false;
          ss.delay = rand(4.5, 12.0);
        } else {
          ss.head.addScaledVector(ss.dir, ss.speed * dt);
          const tail = ss.head.clone().addScaledVector(ss.dir, -ss.length);

          ssPos[s6] = ss.head.x;
          ssPos[s6 + 1] = ss.head.y;
          ssPos[s6 + 2] = ss.head.z;

          ssPos[s6 + 3] = tail.x;
          ssPos[s6 + 4] = tail.y;
          ssPos[s6 + 5] = tail.z;

          const fade = Math.sin(prog * Math.PI);
          ssCol[s6] = 1.0 * fade;
          ssCol[s6 + 1] = 0.95 * fade;
          ssCol[s6 + 2] = 0.82 * fade;

          ssCol[s6 + 3] = 0.6 * fade;
          ssCol[s6 + 4] = 0.75 * fade;
          ssCol[s6 + 5] = 1.0 * fade;
        }
      }
    }
    shootingStarGeo.attributes.position.needsUpdate = true;
    shootingStarGeo.attributes.color.needsUpdate = true;

    // Update seasonal airborne weather particles
    const camZ = cam.z;
    const camX = cam.x;
    const camY = cam.y;
    const isAutumn = curAct === 'autumn';
    const isWinter = curAct === 'winter';
    const isRelease = curAct === 'release';

    let tgtR = 1.0, tgtG = 0.92, tgtB = 0.65, tgtSize = 0.15;
    if (curAct === 'dawn') {
      tgtR = 1.0; tgtG = 0.82; tgtB = 0.88; tgtSize = 0.17;
    } else if (curAct === 'play') {
      tgtR = 0.68; tgtG = 0.96; tgtB = 0.74; tgtSize = 0.15;
    } else if (isAutumn) {
      tgtR = 0.95; tgtG = 0.46; tgtB = 0.18; tgtSize = 0.22;
    } else if (isWinter) {
      tgtR = 0.88; tgtG = 0.94; tgtB = 1.0; tgtSize = 0.18;
    } else if (isRelease) {
      tgtR = 1.0; tgtG = 0.84; tgtB = 0.52; tgtSize = 0.20;
    }
    weatherMat.size += (tgtSize - weatherMat.size) * Math.min(1, dt * 1.5);

    const posAttr = weatherGeo.attributes.position;
    const colAttr = weatherGeo.attributes.color;
    const pArr = posAttr.array;
    const cArr = colAttr.array;

    for (let i = 0; i < WEATHER_COUNT; i++) {
      const i3 = i * 3;
      const spd = weatherSpeed[i];
      const ph = weatherPhase[i];

      // Horizontal wobble with wind and aerodynamic leaf fluttering
      if (isAutumn) {
        pArr[i3] += Math.sin(t * 3.2 + ph) * dt * (1.1 + cur.wind * 0.6);
        pArr[i3 + 2] += Math.cos(t * 2.8 + ph) * dt * 0.45;
      } else {
        pArr[i3] += Math.sin(t * 1.8 + ph) * dt * (0.8 + cur.wind * 0.4);
      }

      // Vertical drift
      if (isAutumn || isWinter) {
        pArr[i3 + 1] -= dt * (0.75 + spd * 0.45);
      } else {
        pArr[i3 + 1] += dt * (0.28 + spd * 0.25) * (isRelease ? 1.6 : 1.0);
      }

      // Seasonal interactive particle vortexes reacting to lantern flight & warmth
      if (lanternPos) {
        const dx = pArr[i3] - lanternPos.x;
        const dy = pArr[i3 + 1] - lanternPos.y;
        const dz = pArr[i3 + 2] - lanternPos.z;
        const dsq = dx * dx + dy * dy + dz * dz;

        if (isWinter && isHolding) {
          // Winter snow parting around lantern warmth field while holding
          if (dsq < 25 && dsq > 0.04) {
            const d = Math.sqrt(dsq);
            const force = (5.0 - d) * dt * 8.5;
            pArr[i3] += (dx / d) * force;
            pArr[i3 + 1] += (dy / d) * force + dt * 2.2;
            pArr[i3 + 2] += (dz / d) * force;
            cArr[i3] = 1.0;
            cArr[i3 + 1] = 0.88;
            cArr[i3 + 2] = 0.52;
          }
        } else if (isAutumn && dsq < 18 && dsq > 0.04) {
          // Autumn golden leaves caught in aerodynamic swirling vortex
          const d = Math.sqrt(dsq);
          const swirlK = (4.2 - d) * dt * 3.8;
          pArr[i3] += -dz * swirlK + (dx / d) * 0.4 * dt;
          pArr[i3 + 1] += (isHolding ? 3.6 : 1.8) * dt;
          pArr[i3 + 2] += dx * swirlK + (dz / d) * 0.4 * dt;
          cArr[i3] = 1.0;
          cArr[i3 + 1] = 0.65;
          cArr[i3 + 2] = 0.22;
        } else if (curAct === 'play' && dsq < 14 && dsq > 0.04) {
          // Spring cherry blossom petals fluttering and dancing in flight wake
          const d = Math.sqrt(dsq);
          const swirlK = (3.7 - d) * dt * 2.6;
          pArr[i3] += -dz * swirlK;
          pArr[i3 + 1] += (isHolding ? 2.8 : 1.2) * dt;
          pArr[i3 + 2] += dx * swirlK;
          cArr[i3] = 0.95;
          cArr[i3 + 1] = 0.72;
          cArr[i3 + 2] = 0.82;
        }
      }

      // Depth wrapping
      if (pArr[i3 + 2] > camZ + 8) {
        pArr[i3 + 2] = camZ - 48 - Math.random() * 8;
        pArr[i3] = camX + rand(-18, 18);
        pArr[i3 + 1] = camY + rand(-2, 10);
      } else if (pArr[i3 + 2] < camZ - 56) {
        pArr[i3 + 2] = camZ + rand(-2, 6);
      }

      // Height bounds wrapping
      const gHeight = GROUND_Y + groundH(pArr[i3], pArr[i3 + 2]);
      if (pArr[i3 + 1] < gHeight + 0.1) {
        pArr[i3 + 1] = camY + rand(6, 12);
        pArr[i3 + 2] = camZ - rand(10, 45);
      } else if (pArr[i3 + 1] > camY + 14) {
        pArr[i3 + 1] = gHeight + rand(0.5, 4);
      }

      // Color lerp
      cArr[i3] += (tgtR - cArr[i3]) * Math.min(1, dt * 2.0);
      cArr[i3 + 1] += (tgtG - cArr[i3 + 1]) * Math.min(1, dt * 2.0);
      cArr[i3 + 2] += (tgtB - cArr[i3 + 2]) * Math.min(1, dt * 2.0);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    for (const L of ridgeLayers) {
      L.mesh.position.set(cam.x, GROUND_Y + L.lift, cam.z + L.z);
      L.mesh.material.color.copy(cur.ground).multiplyScalar(0.45).lerp(cur.hor, L.mix);
    }

    ground.position.set(0, GROUND_Y, Math.floor((cam.z - 45) / (GSEG * 2)) * (GSEG * 2));

    let dirty = false;
    dirty = recycle(treeZ, TREES, 12, 105, 30, placeTree) || dirty;
    dirty = recycle(shrubZ, SHRUBS, 10, 90, 30, placeShrub) || dirty;
    dirty = recycle(rockZ, ROCKS, 10, 90, 30, placeRock) || dirty;
    dirty = recycle(mushZ, MUSHROOMS, 10, 90, 30, placeMushroom) || dirty;
    dirty = recycle(grassZ, GRASS, 6, 58, 8, placeGrass) || dirty;
    dirty = recycle(wildflowerZ, WILDFLOWERS, 8, 90, 30, placeWildflower) || dirty;
    if (dirty) markDirty();

    mushMat.emissiveIntensity = (0.75 + 0.25 * Math.sin(t * 3.2)) * (1.0 + pulse * 0.85);

    const showBf = level >= 3 && curAct !== 'winter';
    butterflies.visible = showBf;
    if (showBf) {
      for (let i = 0; i < BUTTERFLIES; i++) {
        const b = bf[i];
        if (b.cz > cam.z + 6) {
          b.cx = rand(-12, 12);
          b.cz = cam.z - rand(40, 70);
        }
        let bx = b.cx + Math.sin(t * b.sp + b.ph) * b.r;
        let bz = b.cz + Math.cos(t * b.sp * 0.8 + b.ph) * b.r;
        let by = GROUND_Y + groundH(bx, bz) + 1.4 + Math.sin(t * 0.9 + b.ph * 2) * 0.6;
        let wingSpeed = 11;
        if (lanternPos) {
          const dx = bx - lanternPos.x;
          const dy = by - lanternPos.y;
          const dz = bz - lanternPos.z;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < 14.0 && distSq > 0.04) {
            const d = Math.sqrt(distSq);
            const repel = (3.74 - d) * 0.45;
            bx += (dx / d) * repel;
            by += (dy / d) * repel + 0.35;
            bz += (dz / d) * repel;
            wingSpeed = 20;
          }
        }
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0.5, Math.sin(t * 0.5 + b.ph) * 0.8, Math.sin(t * 0.7 + b.ph) * 0.4);
        dummy.scale.set(0.25 + 0.75 * Math.abs(Math.sin(t * wingSpeed + b.ph * 3)), 1, 1);
        dummy.updateMatrix();
        butterflies.setMatrixAt(i, dummy.matrix);
      }
      butterflies.instanceMatrix.needsUpdate = true;
    }

    const lanternCount = (curAct === 'release' || objectiveFilled) ? SKYLANTERNS : level >= 5 ? SKYLANTERNS : level >= 4 ? 9 : 0;
    for (let i = 0; i < skyLs.length; i++) {
      const L = skyLs[i];
      const on = i < lanternCount;
      L.s.visible = on || L.s.material.opacity > 0.02;
      if (!L.s.visible) continue;
      L.oy += L.vy * dt * 0.6;
      if (L.oy > 30) L.oy = -6;
      L.s.position.set(cam.x + L.ox + Math.sin(t * 0.3 + L.ph) * 2, cam.y + L.oy, cam.z + L.oz);
      const want = on ? 0.75 * (0.8 + 0.2 * Math.sin(t * 2 + L.ph)) : 0;
      L.s.material.opacity += (want - L.s.material.opacity) * Math.min(1, dt * 0.8);
    }

    if (house.visible) {
      for (let i = 0; i < SMOKE_COUNT; i++) {
        const p = smokePuffs[i];
        p.y += dt * p.speed;
        p.x += dt * (Math.sin(t * 0.8 + i) * 0.15 + 0.05);
        if (p.y > 4.2) {
          p.y = 0;
          p.x = (Math.random() - 0.5) * 0.3;
        }
        smokePos[i * 3] = chimney.position.x + p.x;
        smokePos[i * 3 + 1] = chimney.position.y + 0.7 + p.y;
        smokePos[i * 3 + 2] = chimney.position.z + p.z;
      }
      smokeGeo.attributes.position.needsUpdate = true;
      smokeMat.opacity = Math.max(0.08, 0.35 * (1 - cur.wind * 0.2));

      for (let i = 0; i < EMBER_COUNT; i++) {
        const ep = chimneyEmbers[i];
        ep.y += dt * ep.speed;
        ep.swirl += dt * 2.8;
        if (ep.y > 4.6) {
          ep.y = 0;
          ep.x = (Math.random() - 0.5) * 0.2;
          ep.z = (Math.random() - 0.5) * 0.2;
        }
        emberPos[i * 3] = chimney.position.x + ep.x + Math.sin(ep.swirl) * 0.18;
        emberPos[i * 3 + 1] = chimney.position.y + 0.7 + ep.y;
        emberPos[i * 3 + 2] = chimney.position.z + ep.z + Math.cos(ep.swirl) * 0.18;
      }
      emberGeo.attributes.position.needsUpdate = true;

      for (let i = 0; i < candles.length; i++) {
        const c = candles[i];
        if (c.lit) {
          const f = 0.9 + Math.sin(t * 12 + i * 2) * 0.1;
          c.flame.scale.setScalar(0.7 * f);
          c.flame.material.opacity = 0.95;
        }
        c.stand.getWorldPosition(c.worldPos);
      }
      porchLantern.rotation.z = Math.sin(t * 1.6) * (reduce ? 0.02 : 0.08);
      porchLantern.rotation.x = Math.cos(t * 1.3) * (reduce ? 0.01 : 0.05);
      if (house.position.z > cam.z + 10) house.visible = false;
    }

    if (swing.visible) {
      pivot.rotation.z = Math.sin(t * (1.1 + swingNudge * 0.8)) * (reduce ? 0.12 : (0.28 + swingNudge * 0.5));
      swingNudge = Math.max(0, swingNudge - dt * 0.4);
      if (swing.position.z > cam.z + 10) swing.visible = false;
    }
    if (swingCooldown > 0) swingCooldown -= dt;

    if (torii.visible) {
      for (let i = 0; i < toriiChimes.length; i++) {
        toriiChimes[i].rotation.z = Math.sin(t * 2.1 + i * 1.5) * (reduce ? 0.02 : 0.12);
        toriiChimes[i].rotation.x = Math.cos(t * 1.7 + i * 1.5) * (reduce ? 0.01 : 0.08);
      }
      if (torii.position.z > cam.z + 14) torii.visible = false;
    }
    if (toriiCooldown > 0) toriiCooldown -= dt;

    if (pond.visible) {
      pond.position.z = Math.floor(cam.z / 90) * 90 - 35;
      pond.position.y = GROUND_Y + groundH(pond.position.x, pond.position.z) - 0.2;
      lilyGroup.position.y = Math.sin(t * 1.8) * 0.02;

      if (lanternPos) {
        pondLanternPos.copy(lanternPos);
        const dy = Math.max(0.1, lanternPos.y - (GROUND_Y + 0.1));
        pondLanternLightUniform.value = Math.max(0.0, 1.0 - dy * 0.16);
      } else {
        pondLanternLightUniform.value = 0.0;
      }
    } else {
      pondLanternLightUniform.value = 0.0;
    }

    if (pondRippleCooldown > 0) pondRippleCooldown -= dt;

    // Update firefly guide cluster (Act II Play)
    const isPlay = curAct === 'play';
    const targetFireflyOp = isPlay ? 0.95 : 0.0;
    fireflyMat.opacity += (targetFireflyOp - fireflyMat.opacity) * Math.min(1, dt * 2.5);
    if (fireflyCooldown > 0) fireflyCooldown -= dt;

    if (fireflyMat.opacity > 0.02) {
      if (fireflyLeader.z > cam.z - 14) {
        fireflyLeader.z = cam.z - 34;
      }
      fireflyLeader.x = Math.sin(t * 1.1) * 3.6;
      fireflyLeader.y = 1.8 + Math.cos(t * 1.4) * 1.2;

      const fPos = fireflyGeo.attributes.position.array;
      const fCol = fireflyGeo.attributes.color.array;
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const fi = i * 3;
        let px = fireflyLeader.x + Math.sin(t * (2.4 + i * 0.4) + i * 1.2) * (0.65 + i * 0.12);
        let py = fireflyLeader.y + Math.cos(t * (1.9 + i * 0.3) + i * 0.9) * (0.45 + i * 0.1);
        let pz = fireflyLeader.z + Math.sin(t * (2.1 + i * 0.5) + i * 1.7) * (0.8 + i * 0.15);

        if (lanternPos) {
          const dx = px - lanternPos.x;
          const dy = py - lanternPos.y;
          const dz = pz - lanternPos.z;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < 14.0 && distSq > 0.01) {
            const d = Math.sqrt(distSq);
            const repel = (3.74 - d) * 0.45;
            px += (dx / d) * repel;
            py += (dy / d) * repel + 0.12;
            pz += (dz / d) * repel;
          }
        }

        fPos[fi] = px;
        fPos[fi + 1] = py;
        fPos[fi + 2] = pz;

        const flicker = 0.75 + Math.sin(t * 7.5 + i * 2.2) * 0.25;
        fCol[fi] = 0.52 * flicker;
        fCol[fi + 1] = 0.98 * flicker;
        fCol[fi + 2] = 0.56 * flicker;
      }
      fireflyGeo.attributes.position.needsUpdate = true;
      fireflyGeo.attributes.color.needsUpdate = true;
    }

    // Bottom field lights: ignite and fill up when the 12 objective lanterns are gathered
    const targetBottomOp = objectiveFilled ? 0.95 : Math.min(0.28, starsCount / 32);
    bottomLightMat.opacity += (targetBottomOp - bottomLightMat.opacity) * Math.min(1, dt * 2.0);

    if (bottomLightMat.opacity > 0.01) {
      const bArr = bottomLightGeo.attributes.position.array;
      const bColArr = bottomLightGeo.attributes.color.array;
      const camZ = cam.z;
      for (let i = 0; i < BOTTOM_LIGHTS; i++) {
        const bi = i * 3;
        if (bArr[bi + 2] > camZ + 8) {
          const x = rand(-26, 26);
          const z = camZ - rand(45, 115);
          bArr[bi] = x;
          bArr[bi + 1] = GROUND_Y + groundH(x, z) + 0.35;
          bArr[bi + 2] = z;
        }
        const sh = 0.82 + 0.18 * Math.sin(t * 2.8 + i * 1.4);
        const c = BL_COLORS[i % BL_COLORS.length];
        bColArr[bi] = c.r * sh;
        bColArr[bi + 1] = c.g * sh;
        bColArr[bi + 2] = c.b * sh;
      }
      bottomLightGeo.attributes.position.needsUpdate = true;
      bottomLightGeo.attributes.color.needsUpdate = true;
      bottomLightMat.size = (0.8 + Math.sin(t * 2.4) * 0.14) * (objectiveFilled ? 1.35 : 1.0);
    }

    if (objectiveFilled) {
      pulse = Math.max(pulse, 0.45 + 0.25 * Math.sin(t * 1.8));
    }

    cloudU.value = cur.cloud;

    // Animate and recycle ancient shrines
    for (let i = 0; i < SHRINE_COUNT; i++) {
      const s = shrines[i];
      if (s.lit) {
        const flk = 0.9 + Math.sin(t * 11 + i * 3) * 0.1;
        s.flame.scale.setScalar(1.5 * flk);
        s.flame.material.opacity = Math.min(1.0, s.flame.material.opacity + dt * 2.2);
        if (s.runeRing) {
          s.runeRing.material.opacity = Math.min(0.68, s.runeRing.material.opacity + dt * 1.6);
          s.runeRing.rotation.z += dt * 0.35;
          s.runeRing.scale.setScalar(1.0 + Math.sin(t * 2.2 + i) * 0.05);
        }
      }
      if (s.group.position.z > cam.z + 14) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const nx = side * rand(5.5, 9.5);
        const nz = cam.z - rand(45, 120);
        s.group.position.set(nx, GROUND_Y + groundH(nx, nz), nz);
        s.lit = false;
        s.flame.material.opacity = 0.0;
        if (s.runeRing) s.runeRing.material.opacity = 0.0;
      }
    }

    // Animate ascending starlight beacons for lit shrines
    const sbPos = shrineBeaconGeo.attributes.position.array;
    for (let i = 0; i < SHRINE_BEACON_PARTICLES; i++) {
      const sIdx = shrineBeaconIdx[i];
      const s = shrines[sIdx];
      if (s.lit) {
        shrineBeaconPhases[i] = (shrineBeaconPhases[i] + dt * 0.52) % 1.0;
        const prog = shrineBeaconPhases[i];
        const rad = 0.18 + 0.36 * prog;
        const ang = prog * Math.PI * 6 + i * 1.5;
        sbPos[i * 3] = s.group.position.x + Math.cos(ang) * rad;
        sbPos[i * 3 + 1] = s.group.position.y + 1.2 + prog * 6.8;
        sbPos[i * 3 + 2] = s.group.position.z + Math.sin(ang) * rad;
      } else {
        sbPos[i * 3 + 1] = -999;
      }
    }
    shrineBeaconGeo.attributes.position.needsUpdate = true;

    // Animate and recycle updraft thermal wind vortexes
    const uPosArr = updraftGeo.attributes.position.array;
    const uColArr = updraftGeo.attributes.color.array;
    for (let u = 0; u < UPDRAFT_COUNT; u++) {
      const upd = updrafts[u];
      if (upd.cooldown > 0) upd.cooldown -= dt;
      if (upd.z > cam.z + 14) {
        const side = u % 2 === 0 ? -1 : 1;
        upd.x = side * rand(2.5, 7.5);
        upd.z = cam.z - rand(45, 110);
        upd.y = GROUND_Y + groundH(upd.x, upd.z);
      }
      for (let p = 0; p < UPDRAFT_PARTICLES; p++) {
        const idx = u * UPDRAFT_PARTICLES + p;
        const i3 = idx * 3;
        const phase = updraftPhases[idx] + t * updraftSpeeds[idx] * 2.2;
        const cycle = ((t * 0.45 * updraftSpeeds[idx] + p / UPDRAFT_PARTICLES) % 1.0);
        const curY = cycle * upd.height;
        const r = upd.radius * (0.35 + 0.65 * cycle);

        uPosArr[i3] = upd.x + Math.cos(phase) * r;
        uPosArr[i3 + 1] = upd.y + curY;
        uPosArr[i3 + 2] = upd.z + Math.sin(phase) * r;

        const fade = Math.sin(cycle * Math.PI);
        if (curAct === 'autumn') {
          uColArr[i3] = 1.0 * fade;
          uColArr[i3 + 1] = 0.62 * fade;
          uColArr[i3 + 2] = 0.25 * fade;
        } else if (curAct === 'play') {
          uColArr[i3] = 0.52 * fade;
          uColArr[i3 + 1] = 0.95 * fade;
          uColArr[i3 + 2] = 0.6 * fade;
        } else {
          uColArr[i3] = 1.0 * fade;
          uColArr[i3 + 1] = 0.88 * fade;
          uColArr[i3 + 2] = 0.55 * fade;
        }
      }
    }
    updraftGeo.attributes.position.needsUpdate = true;
    updraftGeo.attributes.color.needsUpdate = true;
  }

  function checkCandles(pos) {
    let newlyLit = 0;
    if (!house.visible) return newlyLit;
    for (const c of candles) {
      if (!c.lit && c.worldPos.distanceTo(pos) < 3.8) {
        c.lit = true;
        c.flame.material.opacity = 0.95;
        c.flame.scale.setScalar(0.75);
        newlyLit++;
      }
    }
    return newlyLit;
  }

  function checkSwing(pos) {
    if (!swing.visible || swingCooldown > 0) return false;
    if (pos.distanceTo(swing.position) < 5.2) {
      swingNudge = Math.min(1.8, swingNudge + 1.2);
      swingCooldown = 4.0;
      return true;
    }
    return false;
  }

  function checkFireflies(pos) {
    if (curAct !== 'play' || fireflyCooldown > 0) return false;
    if (pos.distanceTo(fireflyLeader) < 3.8) {
      fireflyCooldown = 3.5;
      fireflyLeader.z -= 24;
      return true;
    }
    return false;
  }

  function checkShrines(pos) {
    let newlyLit = 0;
    for (const s of shrines) {
      if (!s.lit && s.worldPos.distanceTo(pos) < 4.4) {
        s.lit = true;
        s.flame.material.opacity = 0.95;
        newlyLit++;
      }
    }
    return newlyLit;
  }

  let pondRippleCooldown = 0;
  function checkPond(pos) {
    if (!pond.visible || !pos) return false;
    const dx = pos.x - pond.position.x;
    const dz = pos.z - pond.position.z;
    const inside = (dx * dx) / (10.5 * 10.5) + (dz * dz) / (16.5 * 16.5) < 1.0;
    if (inside && pos.y < pond.position.y + 2.2) {
      if (pondRippleCooldown <= 0) {
        pondRippleCooldown = 1.4;
        return true;
      }
    }
    return false;
  }

  function checkUpdraft(pos) {
    for (const u of updrafts) {
      if (u.cooldown > 0) continue;
      const dx = pos.x - u.x;
      const dz = pos.z - u.z;
      const dy = pos.y - u.y;
      if (dx * dx + dz * dz < u.radius * u.radius && dy >= -0.5 && dy <= u.height + 1.2) {
        u.cooldown = 2.5;
        return true;
      }
    }
    return false;
  }

  return {
    update, setAct, placeSwing, placeTorii, setLateral, setLevel, bloomPulse,
    checkCandles, checkSwing, checkFireflies, checkShrines, checkUpdraft, checkPond, checkTorii,
    fireflyLeader, swing, house, shrines, pond, torii,
  };
}
