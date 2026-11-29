import * as THREE from 'three';

export function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createSparks(scene, count = 600) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const base = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const maxLife = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ size: 0.09, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  points.frustumCulled = false;
  scene.add(points);

  let cursor = 0;
  const c = new THREE.Color();

  function burst(origin, color, n, speed, lifeSec, up = 0.3) {
    c.set(color);
    for (let i = 0; i < n; i++) {
      const k = cursor++ % count;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const v = speed * (0.35 + Math.random() * 0.65);
      vel[k * 3] = Math.sin(phi) * Math.cos(theta) * v;
      vel[k * 3 + 1] = Math.cos(phi) * v + up * speed;
      vel[k * 3 + 2] = Math.sin(phi) * Math.sin(theta) * v;
      pos[k * 3] = origin.x;
      pos[k * 3 + 1] = origin.y;
      pos[k * 3 + 2] = origin.z;
      base[k * 3] = c.r;
      base[k * 3 + 1] = c.g;
      base[k * 3 + 2] = c.b;
      life[k] = maxLife[k] = lifeSec * (0.6 + Math.random() * 0.4);
    }
  }

  function shower(origin, color, n = 36, height = 14, spread = 3.2, lifeSec = 1.6) {
    c.set(color);
    for (let i = 0; i < n; i++) {
      const k = cursor++ % count;
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * spread;
      pos[k * 3] = origin.x + Math.cos(ang) * rad;
      pos[k * 3 + 1] = origin.y + Math.random() * height;
      pos[k * 3 + 2] = origin.z + Math.sin(ang) * rad;
      vel[k * 3] = (Math.random() - 0.5) * 0.35;
      vel[k * 3 + 1] = -(1.4 + Math.random() * 2.2);
      vel[k * 3 + 2] = (Math.random() - 0.5) * 0.35;
      base[k * 3] = c.r;
      base[k * 3 + 1] = c.g;
      base[k * 3 + 2] = c.b;
      life[k] = maxLife[k] = lifeSec * (0.65 + Math.random() * 0.45);
    }
  }

  function update(dt) {
    const drag = Math.pow(0.35, dt);
    for (let i = 0; i < count; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) {
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0;
        continue;
      }
      vel[i * 3] *= drag;
      vel[i * 3 + 1] = vel[i * 3 + 1] * drag + dt * 0.4;
      vel[i * 3 + 2] *= drag;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const f = life[i] / maxLife[i];
      col[i * 3] = base[i * 3] * f;
      col[i * 3 + 1] = base[i * 3 + 1] * f;
      col[i * 3 + 2] = base[i * 3 + 2] * f;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  return { burst, shower, update };
}

function rumble(ms) {
  const pad = navigator.getGamepads && navigator.getGamepads()[0];
  const actuator = pad && pad.vibrationActuator;
  if (actuator && actuator.playEffect) {
    actuator.playEffect('dual-rumble', { duration: Math.min(ms, 600), strongMagnitude: 0.3, weakMagnitude: 0.6 }).catch(() => {});
  }
}

export function buzz(pattern) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch (e) {
    /* vibration is optional */
  }
  rumble(Array.isArray(pattern) ? pattern[0] : pattern);
}
