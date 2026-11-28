import * as THREE from 'three';

export const GROUND_Y = -9;

export function groundH(x, z) {
  return (
    1.1 * Math.sin(x * 0.09 + 1.4 * Math.sin(z * 0.035)) +
    0.9 * Math.sin(z * 0.047 + x * 0.04) +
    0.35 * Math.sin(x * 0.23) * Math.sin(z * 0.19)
  );
}

const GLSL_H = `float hh(vec2 p){ return 1.1*sin(p.x*0.09 + 1.4*sin(p.y*0.035)) + 0.9*sin(p.y*0.047 + p.x*0.04) + 0.35*sin(p.x*0.23)*sin(p.y*0.19); }`;

const PALETTE = {
  dawn:    { top: 0x1d1633, hor: 0xc98a73, ground: 0x34405a, leaf: 0x4a5a70, sun: 0xffa070, sunScale: 46,  sunY: 7,  sunX: -22, stars: 0.55, flower: 0x556677, flowerK: 0.7 },
  play:    { top: 0x3f78b8, hor: 0xffd9a0, ground: 0x5a9a45, leaf: 0x6cc04a, sun: 0xffe6a0, sunScale: 60,  sunY: 52, sunX: 18,  stars: 0,    flower: 0xffffff, flowerK: 1.6 },
  autumn:  { top: 0x4a2d4f, hor: 0xf08a4b, ground: 0x9a6a2c, leaf: 0xe0702a, sun: 0xff8a40, sunScale: 84,  sunY: 14, sunX: 26,  stars: 0.08, flower: 0xffa860, flowerK: 1.0 },
  winter:  { top: 0x070d1f, hor: 0x2a4c7a, ground: 0xdde8f5, leaf: 0xe6f0fb, sun: 0x9ec8ff, sunScale: 30,  sunY: 48, sunX: -16, stars: 1,    flower: 0xbfdcff, flowerK: 1.3 },
  release: { top: 0x2b1750, hor: 0xffc27a, ground: 0x6faa6a, leaf: 0xffa6c6, sun: 0xffd890, sunScale: 130, sunY: 30, sunX: 0,   stars: 0.95, flower: 0xffe0f0, flowerK: 2.0 },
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
  return new THREE.CanvasTexture(c);
}

export function createWorld(scene, camera) {
  const toLinear = (h) => new THREE.Color(h);
  const cur = {
    top: toLinear(PALETTE.dawn.top), hor: toLinear(PALETTE.dawn.hor), ground: toLinear(PALETTE.dawn.ground),
    leaf: toLinear(PALETTE.dawn.leaf), sun: toLinear(PALETTE.dawn.sun), flower: toLinear(PALETTE.dawn.flower),
    sunScale: PALETTE.dawn.sunScale, sunY: PALETTE.dawn.sunY, sunX: PALETTE.dawn.sunX, stars: PALETTE.dawn.stars, flowerK: PALETTE.dawn.flowerK,
  };
  let tgt = PALETTE.dawn;
  let tgtColors = {
    top: toLinear(tgt.top), hor: toLinear(tgt.hor), ground: toLinear(tgt.ground),
    leaf: toLinear(tgt.leaf), sun: toLinear(tgt.sun), flower: toLinear(tgt.flower),
  };
  let lateral = 1;

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: cur.top.clone() }, uHor: { value: cur.hor.clone() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uTop; uniform vec3 uHor; varying vec3 vDir; void main(){ float h = clamp(vDir.y * 1.6 + 0.12, 0.0, 1.0); h = pow(h, 0.7); gl_FragColor = vec4(mix(uHor, uTop, h), 1.0); }',
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(190, 24, 16), skyMat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: cur.sun.clone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  sun.renderOrder = -9;
  scene.add(sun);

  const STARS = 900;
  const starPos = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const y = 0.05 + v * 0.95;
    const r = Math.sqrt(1 - y * y);
    starPos[i * 3] = Math.cos(theta) * r * 150;
    starPos[i * 3 + 1] = y * 150;
    starPos[i * 3 + 2] = Math.sin(theta) * r * 150;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false,
  }));
  stars.frustumCulled = false;
  stars.renderOrder = -8;
  scene.add(stars);

  const groundMat = new THREE.MeshStandardMaterial({ color: cur.ground.clone(), flatShading: true, roughness: 1, metalness: 0 });
  groundMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL_H}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += hh(transformed.xz + modelMatrix[3].xz);');
  };
  const groundGeo = new THREE.PlaneGeometry(200, 170, 100, 85);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.frustumCulled = false;
  scene.add(ground);

  const dummy = new THREE.Object3D();
  const TREES = 56;
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1, 6);
  trunkGeo.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x4a3426, flatShading: true, roughness: 1 }), TREES);
  const crownMat = new THREE.MeshStandardMaterial({ color: cur.leaf.clone(), flatShading: true, roughness: 0.9 });
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), crownMat, TREES);
  trunks.frustumCulled = false;
  crowns.frustumCulled = false;
  scene.add(trunks, crowns);
  const treeZ = new Float32Array(TREES);

  function placeTree(i, z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * (7 * Math.max(lateral, 0.55) + Math.random() * 24);
    const s = rand(0.8, 2.3);
    const y0 = GROUND_Y + groundH(x, z);
    treeZ[i] = z;
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(x, y0 - 0.1, z);
    dummy.scale.set(s, 3 * s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y0 + 3.9 * s, z);
    dummy.rotation.set(0, Math.random() * 6.28, 0);
    dummy.scale.set(1.7 * s, 1.4 * s, 1.7 * s);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  }

  const FLOWERS = 360;
  const flowerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0), flowerMat, FLOWERS);
  flowers.frustumCulled = false;
  const palette = [0xff8fb1, 0xffe27a, 0xffffff, 0xb59bff, 0xff9a5a].map((h) => new THREE.Color(h));
  for (let i = 0; i < FLOWERS; i++) flowers.setColorAt(i, palette[i % palette.length]);
  scene.add(flowers);
  const flowerZ = new Float32Array(FLOWERS);

  function placeFlower(i, z) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * rand(1.5 * Math.max(lateral, 0.55), 18);
    const y = GROUND_Y + groundH(x, z) + rand(0.15, 0.35);
    flowerZ[i] = z;
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(x, y, z);
    dummy.scale.setScalar(rand(0.7, 1.6));
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
  }

  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a32, flatShading: true, roughness: 1 });
  const swing = new THREE.Group();
  for (const sz of [-1.2, 1.2]) {
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.4, 0.14), wood);
      leg.position.set(sx * 0.45, 1.6, sz);
      leg.rotation.z = -sx * 0.14;
      swing.add(leg);
    }
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2.8), wood);
  bar.position.y = 3.25;
  swing.add(bar);
  const pivot = new THREE.Group();
  pivot.position.y = 3.2;
  for (const sz of [-0.35, 0.35]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 5), wood);
    rope.position.set(0, -1.1, sz);
    pivot.add(rope);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.9), wood);
  seat.position.y = -2.25;
  pivot.add(seat);
  swing.add(pivot);
  swing.scale.setScalar(1.3);
  swing.visible = false;
  scene.add(swing);

  const house = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(4, 2.6, 3.4), new THREE.MeshStandardMaterial({ color: 0x6a4b3a, flatShading: true, roughness: 1 }));
  body.position.y = 1.3;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.8, 4), new THREE.MeshStandardMaterial({ color: 0x3b2a2f, flatShading: true, roughness: 1 }));
  roof.position.y = 3.5;
  roof.rotation.y = Math.PI / 4;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.5), body.material);
  chimney.position.set(1.1, 3.9, -0.5);
  const windowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(2.4, 1.5, 0.6) });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), windowMat);
  win.position.set(-0.7, 1.5, 1.71);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.5), new THREE.MeshStandardMaterial({ color: 0x2b1d1a, roughness: 1 }));
  door.position.set(0.9, 0.75, 1.71);
  house.add(body, roof, chimney, win, door);
  house.position.set(6.5, GROUND_Y + groundH(6.5, -14), -14);
  scene.add(house);

  function seed(camZ) {
    for (let i = 0; i < TREES; i++) placeTree(i, camZ + 10 - Math.random() * 140);
    for (let i = 0; i < FLOWERS; i++) placeFlower(i, camZ + 10 - Math.random() * 120);
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    flowers.instanceMatrix.needsUpdate = true;
  }
  seed(camera.position.z);

  function setAct(act, instant = false) {
    tgt = PALETTE[act];
    tgtColors = {
      top: toLinear(tgt.top), hor: toLinear(tgt.hor), ground: toLinear(tgt.ground),
      leaf: toLinear(tgt.leaf), sun: toLinear(tgt.sun), flower: toLinear(tgt.flower),
    };
    if (instant) {
      for (const k of Object.keys(tgtColors)) cur[k].copy(tgtColors[k]);
      cur.sunScale = tgt.sunScale;
      cur.sunY = tgt.sunY;
      cur.sunX = tgt.sunX;
      cur.stars = tgt.stars;
      cur.flowerK = tgt.flowerK;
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

  function update(dt, t, reduce) {
    const k = Math.min(1, dt * 0.9);
    for (const key of Object.keys(tgtColors)) cur[key].lerp(tgtColors[key], k);
    cur.sunScale += (tgt.sunScale - cur.sunScale) * k;
    cur.sunY += (tgt.sunY - cur.sunY) * k;
    cur.sunX += (tgt.sunX - cur.sunX) * k;
    cur.stars += (tgt.stars - cur.stars) * k;
    cur.flowerK += (tgt.flowerK - cur.flowerK) * k;

    const cam = camera.position;
    skyMat.uniforms.uTop.value.copy(cur.top);
    skyMat.uniforms.uHor.value.copy(cur.hor);
    dome.position.copy(cam);
    sun.position.set(cam.x + cur.sunX, cam.y + cur.sunY, cam.z - 160);
    sun.scale.set(cur.sunScale, cur.sunScale, 1);
    sun.material.color.copy(cur.sun);
    stars.position.copy(cam);
    stars.material.opacity = cur.stars;
    stars.visible = cur.stars > 0.01;
    scene.fog.color.copy(cur.hor);
    scene.background = null;

    groundMat.color.copy(cur.ground);
    crownMat.color.copy(cur.leaf);
    flowerMat.color.copy(cur.flower).multiplyScalar(cur.flowerK);

    ground.position.set(0, GROUND_Y, Math.floor((cam.z - 45) / 2) * 2);

    let treesDirty = false;
    for (let i = 0; i < TREES; i++) {
      if (treeZ[i] > cam.z + 12) {
        placeTree(i, cam.z - 105 - Math.random() * 30);
        treesDirty = true;
      }
    }
    if (treesDirty) {
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
    }
    let flowersDirty = false;
    for (let i = 0; i < FLOWERS; i++) {
      if (flowerZ[i] > cam.z + 8) {
        placeFlower(i, cam.z - 90 - Math.random() * 30);
        flowersDirty = true;
      }
    }
    if (flowersDirty) flowers.instanceMatrix.needsUpdate = true;

    if (swing.visible) {
      pivot.rotation.z = Math.sin(t * 0.9) * (reduce ? 0.12 : 0.35);
      if (swing.position.z > cam.z + 10) swing.visible = false;
    }
    if (house.visible && house.position.z > cam.z + 10) house.visible = false;
  }

  return { update, setAct, placeSwing, setLateral };
}
