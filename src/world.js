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

export function createWorld(scene, camera, opts = {}) {
  const coarse = !!opts.coarse;
  const toLinear = (h) => new THREE.Color(h);
  const cur = {
    top: toLinear(PALETTE.dawn.top), hor: toLinear(PALETTE.dawn.hor), ground: toLinear(PALETTE.dawn.ground),
    leaf: toLinear(PALETTE.dawn.leaf), sun: toLinear(PALETTE.dawn.sun), flower: toLinear(PALETTE.dawn.flower),
    sunScale: PALETTE.dawn.sunScale, sunY: PALETTE.dawn.sunY, sunX: PALETTE.dawn.sunX, stars: PALETTE.dawn.stars, flowerK: PALETTE.dawn.flowerK,
    cloud: PALETTE.dawn.cloud, wind: PALETTE.dawn.wind, grass: PALETTE.dawn.grass, dirt: PALETTE.dawn.dirt,
  };
  let tgt = PALETTE.dawn;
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

  function patch(mat, { vertexExtra = '', fade = 0, fragExtra = '' } = {}) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = timeU;
      sh.uniforms.uWind = windU;
      sh.uniforms.uGrass = grassU;
      sh.uniforms.uFade = { value: fade };
      sh.vertexShader = 'uniform float uTime; uniform float uWind; uniform float uGrass;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexExtra}`);
      sh.fragmentShader = 'uniform float uFade;\n' + sh.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uFade > 0.0) { float fd = length(vViewPosition); float fk = 1.0 - smoothstep(uFade, uFade + 22.0, fd); float hs = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); if (hs > fk) discard; }`
      ).replace('#include <color_fragment>', `#include <color_fragment>\n${fragExtra}`);
    };
  }

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: cur.top.clone() }, uHor: { value: cur.hor.clone() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uTop; uniform vec3 uHor; varying vec3 vDir; void main(){ float h = clamp(vDir.y * 1.6 + 0.12, 0.0, 1.0); h = pow(h, 0.7); gl_FragColor = vec4(mix(uHor, uTop, h), 1.0); }',
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(190, 32, 20), skyMat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  const glowTex = glowTexture();
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: cur.sun.clone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  sun.renderOrder = -9;
  scene.add(sun);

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
    color: 0xffffff, size: 1.15, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false,
  }));
  stars.frustumCulled = false;
  stars.renderOrder = -8;
  scene.add(stars);

  const cloudTex = cloudTexture();
  const CLOUDS = 9;
  const clouds = [];
  for (let i = 0; i < CLOUDS; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, fog: false }));
    const w = rand(70, 130);
    s.scale.set(w, w * 0.375, 1);
    s.renderOrder = -7;
    clouds.push({ s, ox: rand(-140, 140), oy: rand(34, 70), oz: -rand(120, 175), vx: rand(0.2, 0.7) });
    scene.add(s);
  }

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

  const groundMat = new THREE.MeshStandardMaterial({ color: cur.ground.clone(), roughness: 0.82, metalness: 0.05 });
  groundMat.onBeforeCompile = (shader) => {
    shader.uniforms.uDirt = dirtU;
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
      .replace('#include <common>', `#include <common>\nvarying vec2 vWP; uniform float uDirt;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gn = fbm(vWP * 0.45);
        float gn2 = fbm(vWP * 0.06 + 7.0);
        float gn3 = fbm(vWP * 0.13 + 3.0);
        diffuseColor.rgb *= 0.7 + 0.55 * gn;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.02, 0.78), smoothstep(0.45, 0.75, gn2));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.26, 0.17) * (0.7 + 0.6 * gn), smoothstep(0.66, 0.8, gn3) * uDirt);`);
  };
  const GSEG = 1.25;
  const groundGeo = new THREE.PlaneGeometry(200, 170, Math.round(200 / GSEG), Math.round(170 / GSEG));
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.frustumCulled = false;
  scene.add(ground);

  const pondMat = new THREE.MeshStandardMaterial({
    color: 0x2e6587, roughness: 0.06, metalness: 0.88, transparent: true, opacity: 0.88,
  });
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.2, 28), pondMat);
  pond.position.set(-11.0, GROUND_Y - 0.1, -35);
  pond.scale.set(1.4, 1, 2.2);
  pond.visible = false;
  scene.add(pond);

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

  const GRASS = coarse ? 3200 : 7000;
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x6fae4a, roughness: 0.32, metalness: 0.14, side: THREE.FrontSide });
  patch(grassMat, {
    fade: 52,
    vertexExtra: `
      transformed.y *= (0.55 + 0.9 * fract(sin(instanceMatrix[3].x * 12.9 + instanceMatrix[3].z * 78.2) * 43758.5)) * uGrass;
      transformed.x *= 1.0;
      float gs = sin(uTime * 1.7 + instanceMatrix[3].x * 0.45 + instanceMatrix[3].z * 0.38);
      transformed.x += gs * 0.22 * position.y * position.y * uWind * 2.2;
      transformed.z += cos(uTime * 1.3 + instanceMatrix[3].z * 0.5) * 0.12 * position.y * position.y * uWind * 2.2;`,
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

  const FLOWERS = coarse ? 300 : 520;
  const flowerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 1), flowerMat, FLOWERS);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4f8a3a, roughness: 1 });
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.018, 1, 4);
  stemGeo.translate(0, 0.5, 0);
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, FLOWERS);
  flowers.frustumCulled = false;
  stems.frustumCulled = false;
  const palette = [0xff8fb1, 0xffe27a, 0xffffff, 0xb59bff, 0xff9a5a].map((h) => new THREE.Color(h));
  for (let i = 0; i < FLOWERS; i++) flowers.setColorAt(i, palette[i % palette.length]);
  scene.add(flowers, stems);
  const flowerZ = new Float32Array(FLOWERS);

  function placeFlower(i, z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * rand(1.4 * Math.max(lateral, 0.55), 20);
    const h = rand(0.35, 0.8);
    const y0 = GROUND_Y + groundH(x, z);
    flowerZ[i] = z;
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(x, y0 + h, z);
    dummy.scale.setScalar(rand(0.8, 1.7));
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y0, z);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    stems.setMatrixAt(i, dummy.matrix);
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
  const warmGlowTex = dotTexture();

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

  house.add(body, roof, chimney, win1, win2, winGable, windowGlow, door, porchDeck, post1, post2, porchAwning);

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

  function markDirty() {
    for (const m of [trunks, crowns, pines, shrubs, rocks, grass, flowers, stems]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  function seed(camZ) {
    for (let i = 0; i < TREES; i++) placeTree(i, camZ + 10 - Math.random() * 140);
    for (let i = 0; i < SHRUBS; i++) placeShrub(i, camZ + 10 - Math.random() * 110);
    for (let i = 0; i < ROCKS; i++) placeRock(i, camZ + 10 - Math.random() * 110);
    for (let i = 0; i < GRASS; i++) placeGrass(i, camZ + 6 - Math.random() * 68);
    for (let i = 0; i < FLOWERS; i++) placeFlower(i, camZ + 10 - Math.random() * 120);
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
    if (act === 'play') pondMat.color.setHex(0x2e6587);
    if (act === 'autumn') pondMat.color.setHex(0x42382e);
    tgt = PALETTE[act];
    tgtColors = {
      top: toLinear(tgt.top), hor: toLinear(tgt.hor), ground: toLinear(tgt.ground),
      leaf: toLinear(tgt.leaf), sun: toLinear(tgt.sun), flower: toLinear(tgt.flower),
    };
    if (instant) {
      for (const k of Object.keys(tgtColors)) cur[k].copy(tgtColors[k]);
      for (const k of ['sunScale', 'sunY', 'sunX', 'stars', 'flowerK', 'cloud', 'wind', 'grass', 'dirt']) cur[k] = tgt[k];
    }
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

  function update(dt, t, reduce) {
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
    dome.position.copy(cam);
    sun.position.set(cam.x + cur.sunX, cam.y + cur.sunY, cam.z - 160);
    const sunBoost = level >= 5 ? 1.25 : 1;
    sun.scale.set(cur.sunScale * sunBoost, cur.sunScale * sunBoost, 1);
    sun.material.color.copy(cur.sun);
    stars.position.copy(cam);
    stars.material.opacity = cur.stars * (0.85 + 0.15 * Math.sin(t * 1.3));
    stars.visible = cur.stars > 0.01;
    scene.fog.color.copy(cur.hor);
    scene.background = null;

    groundMat.color.copy(cur.ground);
    crownMat.color.copy(cur.leaf);
    grassMat.color.copy(cur.ground).multiplyScalar(1.12);
    stemMat.color.copy(cur.ground).lerp(white, 0.1);
    flowerMat.color.copy(cur.flower).multiplyScalar(cur.flowerK + (level >= 2 ? 0.45 : 0) + pulse * 1.6);

    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.ox += c.vx * dt * (reduce ? 0.3 : 1);
      if (c.ox > 150) c.ox = -150;
      c.s.position.set(cam.x + c.ox, cam.y + c.oy, cam.z + c.oz);
      c.s.material.opacity += (cur.cloud - c.s.material.opacity) * Math.min(1, dt);
      c.s.material.color.copy(tmpC.copy(cur.hor).lerp(white, 0.55));
    }
    for (const L of ridgeLayers) {
      L.mesh.position.set(cam.x, GROUND_Y + L.lift, cam.z + L.z);
      L.mesh.material.color.copy(cur.ground).multiplyScalar(0.45).lerp(cur.hor, L.mix);
    }

    ground.position.set(0, GROUND_Y, Math.floor((cam.z - 45) / (GSEG * 2)) * (GSEG * 2));

    let dirty = false;
    dirty = recycle(treeZ, TREES, 12, 105, 30, placeTree) || dirty;
    dirty = recycle(shrubZ, SHRUBS, 10, 90, 30, placeShrub) || dirty;
    dirty = recycle(rockZ, ROCKS, 10, 90, 30, placeRock) || dirty;
    dirty = recycle(grassZ, GRASS, 6, 58, 8, placeGrass) || dirty;
    dirty = recycle(flowerZ, FLOWERS, 8, 90, 30, placeFlower) || dirty;
    if (dirty) markDirty();

    const showBf = level >= 3 && curAct !== 'winter';
    butterflies.visible = showBf;
    if (showBf) {
      for (let i = 0; i < BUTTERFLIES; i++) {
        const b = bf[i];
        if (b.cz > cam.z + 6) {
          b.cx = rand(-12, 12);
          b.cz = cam.z - rand(40, 70);
        }
        const x = b.cx + Math.sin(t * b.sp + b.ph) * b.r;
        const z = b.cz + Math.cos(t * b.sp * 0.8 + b.ph) * b.r;
        const y = GROUND_Y + groundH(x, z) + 1.4 + Math.sin(t * 0.9 + b.ph * 2) * 0.6;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0.5, Math.sin(t * 0.5 + b.ph) * 0.8, Math.sin(t * 0.7 + b.ph) * 0.4);
        dummy.scale.set(0.25 + 0.75 * Math.abs(Math.sin(t * 11 + b.ph * 3)), 1, 1);
        dummy.updateMatrix();
        butterflies.setMatrixAt(i, dummy.matrix);
      }
      butterflies.instanceMatrix.needsUpdate = true;
    }

    const lanternCount = level >= 5 ? SKYLANTERNS : level >= 4 ? 9 : 0;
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

      for (let i = 0; i < candles.length; i++) {
        const c = candles[i];
        if (c.lit) {
          const f = 0.9 + Math.sin(t * 12 + i * 2) * 0.1;
          c.flame.scale.setScalar(0.7 * f);
          c.flame.material.opacity = 0.95;
        }
        c.stand.getWorldPosition(c.worldPos);
      }
      if (house.position.z > cam.z + 10) house.visible = false;
    }

    if (swing.visible) {
      pivot.rotation.z = Math.sin(t * (1.1 + swingNudge * 0.8)) * (reduce ? 0.12 : (0.28 + swingNudge * 0.5));
      swingNudge = Math.max(0, swingNudge - dt * 0.4);
      if (swing.position.z > cam.z + 10) swing.visible = false;
    }

    if (pond.visible) {
      pond.position.z = Math.floor(cam.z / 90) * 90 - 35;
      pond.position.y = GROUND_Y + groundH(pond.position.x, pond.position.z) - 0.2;
    }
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
    if (!swing.visible) return false;
    if (pos.distanceTo(swing.position) < 5.5) {
      swingNudge = Math.min(1.4, swingNudge + 0.8);
      return true;
    }
    return false;
  }

  return { update, setAct, placeSwing, setLateral, setLevel, bloomPulse, checkCandles, checkSwing, swing, house };
}
