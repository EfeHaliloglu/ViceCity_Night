// M4: retro kavisli sokak lambaları (InstancedMesh), ışık havuzları, halo'lar, böcek/toz partikülleri.
// Sonraki milestone'larda (M7) diğer sokak mobilyaları buraya eklenecek.
import * as THREE from 'three';
import { LAYOUT, PALETTE } from '../config.js';
import { GeoBatch } from '../utils/geometryHelpers.js';
import { createRng } from '../utils/random.js';

const BASE = LAYOUT.curbHeight;
const LAMP_H = 6.0;
const ARM = 1.2;
const GLOBE_Y = 5.74;
const SODIUM = new THREE.Color(PALETTE.sodiumLamp);

function radialTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function lampBodyGeometry() {
  const b = new GeoBatch(0);
  const steel = 0x2b3340, accent = 0x8a2a66;
  b.add(new THREE.CylinderGeometry(0.2, 0.26, 0.3, 10), steel, 0, 0.15, 0);
  b.add(new THREE.CylinderGeometry(0.1, 0.2, 0.55, 10), steel, 0, 0.55, 0);
  b.add(new THREE.CylinderGeometry(0.06, 0.1, 5.1, 10), steel, 0, 3.4, 0);
  for (const y of [1.2, 4.6]) b.add(new THREE.TorusGeometry(0.1, 0.025, 6, 12), accent, 0, y, 0, Math.PI / 2, 0, 0);
  // kavisli kol (yukarı kıvrılıp yola uzanır; +Z yönü)
  const arm = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 5.85, 0), new THREE.Vector3(0, 6.25, 0.18),
    new THREE.Vector3(0, 6.35, 0.65), new THREE.Vector3(0, 6.15, ARM),
  ]);
  b.add(new THREE.TubeGeometry(arm, 14, 0.04, 6), steel, 0, 0, 0);
  // fener: kapak + halka
  b.add(new THREE.ConeGeometry(0.32, 0.22, 10), steel, 0, 6.02, ARM);
  b.add(new THREE.CylinderGeometry(0.27, 0.27, 0.07, 10), accent, 0, GLOBE_Y + 0.2, ARM);
  b.add(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 8), steel, 0, GLOBE_Y - 0.25, ARM);
  return b.build();
}

export function createStreetProps() {
  const rng = createRng(4242);
  const group = new THREE.Group();
  group.name = 'streetProps';

  // --- Lamba yerleşimi ---
  const lamps = [];
  for (let k = 0; k < 10; k++) lamps.push({ x: k === 5 ? 9 : -57 + 12 * k, z: -4.45, dir: +1 }); // k=5: kulüp halısı boş kalsın // sol: kol yola (+Z)
  for (let k = 0; k < 9; k++) lamps.push({ x: k === 5 ? 7.5 : -48 + 12 * k, z: 4.45, dir: -1 }); // iskele girişi boş kalsın // sağ: kol yola (-Z)
  const N = lamps.length;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const body = new THREE.InstancedMesh(
    lampBodyGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6 }),
    N
  );
  const globes = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.21, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    N
  );
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: radialTex(), color: SODIUM.clone().multiplyScalar(0.8), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    }),
    N
  );
  const col = new THREE.Color();
  const haloPos = new Float32Array(N * 3);
  lamps.forEach((l, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.dir > 0 ? 0 : Math.PI);
    body.setMatrixAt(i, m4.compose(v.set(l.x, BASE, l.z), q, s));
    const gz = l.z + l.dir * ARM;
    globes.setMatrixAt(i, m4.compose(v.set(l.x, BASE + GLOBE_Y, gz), new THREE.Quaternion(), s));
    globes.setColorAt(i, col.copy(SODIUM).multiplyScalar(2.2));
    pools.setMatrixAt(i, m4.compose(v.set(l.x, BASE + 0.014, l.z + l.dir * 1.1), new THREE.Quaternion(), new THREE.Vector3(8, 1, 8)));
    haloPos.set([l.x, BASE + GLOBE_Y, gz], i * 3);
  });
  body.name = 'lampBodies'; globes.name = 'lampGlobes'; pools.name = 'lampPools';
  body.castShadow = true;
  pools.renderOrder = 2;
  group.add(body, globes, pools);

  // --- Halo (Points) ---
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(haloPos, 3));
  const halo = new THREE.Points(hg, new THREE.PointsMaterial({
    map: radialTex(), color: SODIUM.clone().multiplyScalar(1.1), size: 2.4, sizeAttenuation: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  halo.name = 'lampHalos';
  halo.frustumCulled = false;
  halo.renderOrder = 5;
  group.add(halo);

  // --- Böcek / toz partikülleri ---
  const PER = 6;
  const bugs = new Float32Array(N * PER * 3);
  const bugMeta = [];
  for (let i = 0; i < N * PER; i++) bugMeta.push({ r: rng.range(0.25, 0.8), sp: rng.range(0.6, 1.8), ph: rng.range(0, 6.28), dy: rng.range(-0.4, 0.5), l: Math.floor(i / PER) });
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(bugs, 3));
  const bugPts = new THREE.Points(bg, new THREE.PointsMaterial({
    color: 0xfff0c0, size: 0.05, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  bugPts.frustumCulled = false;
  bugPts.name = 'lampBugs';
  group.add(bugPts);

  // --- Gerçek ışıklar: 4 SpotLight ---
  const SPOT_IDX = [3, 7, 11, 16]; // iki sol, iki sağ
  const lights = [];
  const flickerIdx = 7; // "bozuk" lamba
  for (const i of SPOT_IDX) {
    const l = lamps[i];
    const sp = new THREE.SpotLight(PALETTE.sodiumLamp, 70, 20, 0.95, 0.7, 2);
    sp.position.set(l.x, BASE + GLOBE_Y, l.z + l.dir * ARM);
    sp.target.position.set(l.x, 0, l.z + l.dir * 1.3);
    sp.name = `lampSpot${i}`;
    group.add(sp, sp.target);
    lights.push({ light: sp, base: 70, idx: i });
  }

  const hash = (x) => { const t = Math.sin(x * 127.1) * 43758.5453; return t - Math.floor(t); };
  const flicker = { on: true };
  function update(t) {
    for (let i = 0; i < bugMeta.length; i++) {
      const b = bugMeta[i], l = lamps[b.l];
      const a = t * b.sp + b.ph;
      bugs[i * 3] = l.x + Math.cos(a) * b.r;
      bugs[i * 3 + 1] = BASE + GLOBE_Y + b.dy + Math.sin(a * 1.7) * 0.18;
      bugs[i * 3 + 2] = l.z + l.dir * ARM + Math.sin(a) * b.r;
    }
    bg.attributes.position.needsUpdate = true;
    // bozuk lamba titremesi
    let lv = 1;
    if (flicker.on) {
      const k = hash(Math.floor(t * 7)); // ≤ 7 Hz: ışığa duyarlı kullanıcılar için hızlı titreşim yok
      lv = hash(Math.floor(t * 0.5) + 9) > 0.55 ? (k > 0.45 ? 1 : 0.3) : 1;
    }
    globes.setColorAt(flickerIdx, col.copy(SODIUM).multiplyScalar(2.2 * lv));
    globes.instanceColor.needsUpdate = true;
    for (const L of lights) L.light.intensity = L.base * (L.idx === flickerIdx ? lv : 1);
  }
  update(0);

  return { group, update, lights, lampCount: N, state: flicker, lamps, globeY: BASE + GLOBE_Y, arm: ARM };
}
