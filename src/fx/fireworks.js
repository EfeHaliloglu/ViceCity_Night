// B6: seyrek havai fişek — denizden fırlayan roketler neon renklerde patlar (CPU parçacık, tek Points).
import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { createRng } from '../utils/random.js';
import { getRadial } from '../utils/canvasTextures.js';

const BURSTS = 4;
const P = 100;
const COLORS = [PALETTE.neonPink, PALETTE.neonCyan, PALETTE.neonPurple, PALETTE.neonOrange, PALETTE.neonGreen, PALETTE.neonYellow];

export function createFireworks({ calm = false } = {}) {
  const rng = createRng(4747);
  const total = BURSTS * (P + 1);
  const pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({
    map: getRadial(), vertexColors: true, size: 0.7, sizeAttenuation: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false,
  }));
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.name = 'fireworks';

  const bursts = Array.from({ length: BURSTS }, (_, i) => ({
    i, state: 'idle', t0: 0, start: new THREE.Vector3(), top: new THREE.Vector3(), color: new THREE.Color(), color2: new THREE.Color(),
    vel: new Float32Array(P * 3), p0: new Float32Array(3),
  }));
  let nextShow = 26, queue = [];
  const c = new THREE.Color();

  function schedule(t) {
    const cx = rng.range(-26, 22), n = 3 + rng.int(0, 2);
    for (let k = 0; k < n; k++) queue.push(t + k * rng.range(0.7, 1.3) + (k ? 0.4 : 0));
    queue.cx = cx;
  }

  function launch(b, t) {
    b.state = 'rise'; b.t0 = t;
    const cx = queue.cx + rng.range(-9, 9);
    b.start.set(cx, 0.3, rng.range(19, 30));
    b.top.set(cx + rng.range(-3, 3), rng.range(15, 21), b.start.z + rng.range(-4, 2));
    b.color.set(rng.pick(COLORS)).multiplyScalar(2.2);
    b.color2.set(rng.pick(COLORS)).multiplyScalar(2.2);
    for (let k = 0; k < P; k++) {
      const u = rng.range(-1, 1), a = rng.range(0, Math.PI * 2), r = Math.sqrt(1 - u * u), sp = rng.range(2.5, 7.5) * (rng.chance(0.2) ? 0.5 : 1);
      b.vel.set([Math.cos(a) * r * sp, u * sp, Math.sin(a) * r * sp], k * 3);
    }
  }

  function update(t) {
    if (calm) { points.visible = false; return; } // hareket azaltma: havai fişek yok
    points.visible = queue.length > 0 || bursts.some((b) => b.state !== 'idle');
    if (t > nextShow && queue.length === 0) { schedule(t); nextShow = t + rng.range(55, 100); }
    while (queue.length && t >= queue[0]) {
      const b = bursts.find((x) => x.state === 'idle');
      if (!b) break;
      queue.shift();
      launch(b, t);
    }
    for (const b of bursts) {
      const base = b.i * (P + 1);
      if (b.state === 'idle') {
        for (let k = 0; k <= P; k++) col.fill(0, (base + k) * 3, (base + k) * 3 + 3);
        continue;
      }
      const u = t - b.t0;
      if (b.state === 'rise') {
        const f = Math.min(1, u / 1.05);
        const e = 1 - (1 - f) * (1 - f);
        pos[base * 3] = b.start.x + (b.top.x - b.start.x) * e;
        pos[base * 3 + 1] = b.start.y + (b.top.y - b.start.y) * e;
        pos[base * 3 + 2] = b.start.z + (b.top.z - b.start.z) * e;
        col.set([1.6, 1.3, 0.9], base * 3);
        for (let k = 0; k < P; k++) col.fill(0, (base + 1 + k) * 3, (base + 2 + k) * 3);
        if (f >= 1) { b.state = 'boom'; b.t0 = t; }
        continue;
      }
      // patlama
      const life = 2.3;
      const f = u / life;
      if (f >= 1) { b.state = 'idle'; continue; }
      col.fill(0, base * 3, base * 3 + 3);
      const drag = Math.exp(-1.4 * u), fall = 0.5 * 3.6 * u * u;
      for (let k = 0; k < P; k++) {
        const j = (base + 1 + k) * 3;
        const sx = b.vel[k * 3] * (1 - drag) / 1.4, sy = b.vel[k * 3 + 1] * (1 - drag) / 1.4, sz = b.vel[k * 3 + 2] * (1 - drag) / 1.4;
        pos[j] = b.top.x + sx; pos[j + 1] = b.top.y + sy - fall; pos[j + 2] = b.top.z + sz;
        const tw = 0.6 + 0.4 * Math.sin(t * 17 + k * 2.1);
        const a = Math.pow(1 - f, 1.5) * tw * (u < 0.08 ? u / 0.08 : 1);
        c.copy(k % 3 === 0 ? b.color2 : b.color).multiplyScalar(a);
        col[j] = c.r; col[j + 1] = c.g; col[j + 2] = c.b;
      }
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }
  update(0);
  return { points, update };
}
