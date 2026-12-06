// B4: deniz hayatı — seyir halindeki teknenin köpük izi, iskele kazıklarında dalga halkaları, nadir yunus,
// ufukta uzak gemi ışıkları ve yanıp sönen deniz feneri.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT } from '../config.js';
import { createRng } from '../utils/random.js';
import { getRadial } from '../utils/canvasTextures.js';

const WATER = LAYOUT.sea.y;

function wakeMesh() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vL; void main(){ vL = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vL;
      void main(){
        float back = -vL.y - 3.6;            // kıçtan geriye doğru metre
        float x = vL.x;
        if (back < 0.0) discard;
        float u = clamp(back / 22.0, 0.0, 1.0);
        float arm = 0.45 + back * 0.17;
        float arms = exp(-pow((abs(x) - arm) * (2.6 - 1.2 * u), 2.0));
        float core = exp(-x * x / (0.35 + back * 0.12)) * (1.0 - u);
        float n = 0.65 + 0.35 * sin(back * 2.6 - uTime * 2.0 + x * 3.1) * sin(back * 1.3 + x * 5.0 - uTime);
        float a = (arms * 0.75 + core * 0.55) * n * pow(1.0 - u, 1.7) * smoothstep(0.0, 0.8, back);
        gl_FragColor = vec4(vec3(0.62, 0.78, 1.0) * a * 0.4, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(12, 26).rotateX(-Math.PI / 2).translate(0, 0, -16), mat);
  m.position.y = 0.05;
  m.renderOrder = 3;
  m.frustumCulled = false;
  m.name = 'boatWake';
  return { mesh: m, mat };
}

function ringMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uTint: { value: new THREE.Color(0.6, 0.78, 1.0) } },
    vertexShader: `attribute vec2 aRing; varying vec2 vUv; varying vec2 vR; varying float vWX;
      void main(){ vUv = uv; vR = aRing; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWX = w.x; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uTint; varying vec2 vUv; varying vec2 vR; varying float vWX;
      void main(){
        float d = length(vUv - 0.5) * 2.0;
        float ph = fract(uTime * vR.y + vR.x);
        float ring = exp(-pow((d - (0.25 + ph * 0.7)) * 9.0, 2.0)) * (1.0 - ph);
        float on = step(0.0, vR.y);
        gl_FragColor = vec4(uTint * ring * 0.55 * on * (1.0 - smoothstep(50.0, 61.0, abs(vWX))), 1.0);
      }`,
  });
}

function dolphinGeometry() {
  const parts = [];
  const add = (g, c) => {
    const n = g.getAttribute('position').count, a = new Float32Array(n * 3), col = new THREE.Color(c);
    for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  // yerel +Z burun
  add(new THREE.SphereGeometry(0.5, 14, 10).scale(0.34, 0.34, 1.3), 0x56697c);
  add(new THREE.SphereGeometry(0.5, 10, 8).scale(0.2, 0.18, 0.6).translate(0, -0.04, 0.78), 0x8aa0b4);   // gaga
  add(new THREE.ConeGeometry(0.16, 0.42, 8).rotateX(-0.5).translate(0, 0.34, -0.05), 0x44566a);         // sırt yüzgeci
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.34, 0.03, 0.16).translate(sx * 0.27, -0.12, 0.28), 0x44566a);
    add(new THREE.BoxGeometry(0.3, 0.03, 0.14).translate(sx * 0.2, 0.02, -0.95), 0x44566a);
  }
  add(new THREE.CylinderGeometry(0.1, 0.05, 0.5, 8).rotateX(Math.PI / 2).translate(0, 0, -0.75), 0x56697c);
  return mergeGeometries(parts, false);
}

export function createSeaLife(boats, { calm = false } = {}) {
  const rng = createRng(6161);
  const group = new THREE.Group();
  group.name = 'seaLife';

  // --- Köpük izi: seyir halindeki tekneye bağlı ---
  const cruiser = boats.boats[3];
  const wake = wakeMesh();
  cruiser.group.add(wake.mesh);

  // --- Kazık halkaları ---
  const X = LAYOUT.pier.x, HALF = 1.5;
  const piles = [];
  for (let z = 9; z <= 25; z += 2.5) piles.push([X - HALF + 0.1, z], [X + HALF - 0.1, z]);
  for (const z of [26.4, 28.2, 29.8]) for (const dx of [-3.3, -1.1, 1.1, 3.3]) piles.push([X + dx, z]);
  const rm = ringMaterial();
  const NR = piles.length + 4; // son 4: yunus sıçrama halkaları
  const rg = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2);
  const ringAttr = new THREE.InstancedBufferAttribute(new Float32Array(NR * 2), 2);
  rg.setAttribute('aRing', ringAttr);
  const rings = new THREE.InstancedMesh(rg, rm, NR);
  rings.frustumCulled = false;
  rings.renderOrder = 3;
  const m4 = new THREE.Matrix4();
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  piles.forEach(([px, pz], i) => {
    rings.setMatrixAt(i, m4.makeTranslation(px, WATER + 0.04, pz));
    ringAttr.setXY(i, rng.range(0, 1), rng.range(0.16, 0.26));
  });
  for (let i = piles.length; i < NR; i++) { rings.setMatrixAt(i, zeroM); ringAttr.setXY(i, 0, -1); }
  rings.name = 'pileRipples';
  group.add(rings);

  // --- Yunus ---
  const dolphin = new THREE.Mesh(dolphinGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.15, emissive: 0x0a1018, emissiveIntensity: 1 }));
  dolphin.scale.setScalar(1.15);
  dolphin.visible = false;
  dolphin.castShadow = true;
  dolphin.name = 'dolphin';
  group.add(dolphin);
  const dol = { next: calm ? Infinity : 34, t0: -1, start: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), speed: 7.5, v0: 6.5, dur: 1.3 };

  // --- Uzak gemi ışıkları + deniz feneri ---
  const ships = [
    { x: -40, z: 52, y: 0.5, w: 1.0, c: [1, 0.95, 0.8] }, { x: -12, z: 60, y: 0.6, w: 1.3, c: [1, 0.95, 0.8] }, { x: 34, z: 56, y: 0.4, w: 0.9, c: [1, 0.95, 0.8] },
  ];
  const spos = new Float32Array(ships.length * 4 * 3), scol = new Float32Array(ships.length * 4 * 3);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  sg.setAttribute('color', new THREE.BufferAttribute(scol, 3));
  const shipPts = new THREE.Points(sg, new THREE.PointsMaterial({ map: getRadial(), vertexColors: true, size: 1.1, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  shipPts.frustumCulled = false;
  shipPts.name = 'distantShips';
  group.add(shipPts);
  const lhPos = new Float32Array([46, 9, 62, 46, 9.5, 62]);
  const lhCol = new Float32Array(6);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(lhPos, 3));
  lg.setAttribute('color', new THREE.BufferAttribute(lhCol, 3));
  const lhPts = new THREE.Points(lg, new THREE.PointsMaterial({ map: getRadial(), vertexColors: true, size: 11, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  lhPts.frustumCulled = false;
  lhPts.name = 'lighthouse';
  group.add(lhPts);

  function update(t) {
    wake.mat.uniforms.uTime.value = t;
    rm.uniforms.uTime.value = t;
    // gemiler: yavaş sürüklenme; direk beyaz, sancak yeşil / iskele kırmızı, güverte ışığı
    ships.forEach((s, i) => {
      const x = ((s.x + t * 0.22 * (i % 2 ? 1 : -1) + 70) % 140) - 70;
      const o = i * 12;
      const pts = [[x, s.y + 1.4, s.z], [x - 0.9 * s.w, s.y + 0.4, s.z - 0.3], [x + 0.9 * s.w, s.y + 0.4, s.z - 0.3], [x, s.y + 0.2, s.z]];
      const cols = [[1.6, 1.5, 1.2], [1.6, 0.15, 0.15], [0.2, 1.4, 0.4], [1.3, 0.9, 0.5]];
      pts.forEach((p, k) => { spos.set(p, o + k * 3); scol.set(cols[k].map((v) => v * (Math.abs(x) > 52 ? 0 : 1)), o + k * 3); });
    });
    sg.attributes.position.needsUpdate = true;
    sg.attributes.color.needsUpdate = true;
    // fener: 4.5 sn'de bir kısa parlama
    const ph = (t % 4.5) / 4.5;
    const on = ph < 0.075 ? Math.sin((ph / 0.075) * Math.PI) : 0;
    lhCol.set([2.2 * on, 2.0 * on, 1.5 * on, 0.5, 0.06, 0.06]);
    lg.attributes.color.needsUpdate = true;

    // yunus
    if (dol.t0 < 0 && t > dol.next) {
      dol.t0 = t;
      dol.start.set(rng.range(-34, -4), WATER - 0.2, rng.range(15, 27));
      dol.dir.set(rng.chance(0.5) ? 1 : -1, 0, rng.range(-0.25, 0.25)).normalize();
      dol.dur = (2 * dol.v0) / 9.8;
      const exitP = dol.start.clone().addScaledVector(dol.dir, dol.speed * dol.dur);
      rings.setMatrixAt(piles.length, m4.makeTranslation(dol.start.x, WATER + 0.05, dol.start.z));
      rings.setMatrixAt(piles.length + 1, m4.makeTranslation(exitP.x, WATER + 0.05, exitP.z));
      ringAttr.setXY(piles.length, -((t * 0.5) % 1), 0.5);
      ringAttr.setXY(piles.length + 1, -(((t + dol.dur) * 0.5) % 1), 0.5);
      rings.instanceMatrix.needsUpdate = true;
      ringAttr.needsUpdate = true;
    }
    if (dol.t0 >= 0) {
      const u = t - dol.t0;
      if (u > dol.dur + 2.2) { dol.t0 = -1; dol.next = t + rng.range(60, 110); dolphin.visible = false;
        ringAttr.setXY(piles.length, 0, -1); ringAttr.setXY(piles.length + 1, 0, -1); ringAttr.needsUpdate = true; }
      else {
        const air = u <= dol.dur;
        dolphin.visible = air;
        if (air) {
          const y = dol.v0 * u - 4.9 * u * u;
          const vy = dol.v0 - 9.8 * u;
          dolphin.position.set(dol.start.x + dol.dir.x * dol.speed * u, WATER - 0.2 + y, dol.start.z + dol.dir.z * dol.speed * u);
          dolphin.rotation.set(0, Math.atan2(dol.dir.x, dol.dir.z), 0);
          dolphin.rotateX(-Math.atan2(vy, dol.speed));
        }
      }
    }
  }
  update(0);
  return { group, update, wake: wake.mesh };
}
