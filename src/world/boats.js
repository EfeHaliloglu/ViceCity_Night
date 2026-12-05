// M5: tekneler — loft ile gövde üretimi (80'ler offshore hız teknesi, küçük yat, kayık, geçen tekne).
// Her tekne: sallanma (pitch/roll/heave) + gövde suya gömülü. Yön: yerel +Z = pruva.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT, PALETTE as P } from '../config.js';
import { GeoBatch } from '../utils/geometryHelpers.js';
import { getRadial } from '../utils/canvasTextures.js';

const WATER = LAYOUT.sea.y;

// ---------------------------------------------------------------------------
/** Kesit (station) loft'u. renkler: [kenar, şerit, orta, alt]. Dönüş: indexed geometri (pos/normal/uv/color). */
function hullGeometry({ L, W, deck, sheer, chine, keel, colors, deckColor, N = 16, open = false, bowPoint = 0.04 }) {
  const cols = colors.map((c) => new THREE.Color(c));
  const dc = new THREE.Color(deckColor);
  const pos = [], col = [], idx = [];
  const prof = (s) => {
    const f = s < 0.55 ? 1 : Math.max(bowPoint, 1 - Math.pow((s - 0.55) / 0.45, 1.8));
    const hw = W * f;
    const dY = deck + sheer * s * s;
    const cY = chine + 0.15 * s;
    const kY = keel * (1 - 0.55 * s * s);
    return [
      [hw, dY], [hw * 0.992, dY - 0.12], [hw * 0.975, dY - 0.3], [hw * 0.9, cY], [hw * 0.28, kY], [0, kY],
    ];
  };
  const stations = [];
  for (let i = 0; i <= N; i++) stations.push({ z: (i / N - 0.5) * L, p: prof(i / N) });
  const push = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
  // sancak + iskele bordası; her segment kendi köşe seti (renk sınırı keskin, boyunca pürüzsüz)
  for (const side of [1, -1]) {
    for (let j = 0; j < 4; j++) {
      const ids = stations.map((st) => [
        push(side * st.p[j][0], st.p[j][1], st.z, cols[j]),
        push(side * st.p[j + 1][0], st.p[j + 1][1], st.z, cols[j]),
      ]);
      for (let i = 0; i < N; i++) {
        const [a0, a1] = ids[i], [b0, b1] = ids[i + 1];
        if (side > 0) idx.push(a0, b0, a1, a1, b0, b1);
        else idx.push(a0, a1, b0, a1, b1, b0);
      }
    }
  }
  // güverte
  if (!open) {
    const ids = stations.map((st) => [push(st.p[0][0], st.p[0][1], st.z, dc), push(-st.p[0][0], st.p[0][1], st.z, dc)]);
    for (let i = 0; i < N; i++) {
      const [a0, a1] = ids[i], [b0, b1] = ids[i + 1];
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  }
  // kıç aynalık
  const st0 = stations[0];
  const tc = cols[0];
  const ring = [...st0.p.map((p) => [p[0], p[1]]), ...st0.p.slice().reverse().map((p) => [-p[0], p[1]])];
  const ids = ring.map(([x, y]) => push(x, y, st0.z, tc));
  const ci = push(0, (st0.p[0][1] + st0.p[4][1]) / 2, st0.z, tc);
  for (let i = 0; i < ids.length; i++) idx.push(ci, ids[(i + 1) % ids.length], ids[i]);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}

function mergeAll(list) {
  const m = mergeGeometries(list, false);
  list.forEach((g) => g.dispose());
  return m;
}

const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide, envMapIntensity: 1.2, emissive: 0x2a2a48, emissiveIntensity: 0.7 });
const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });

function makeBoat(name, hull, hb, lb, halos, opts) {
  const g = new THREE.Group();
  g.name = name;
  g.rotation.order = 'YXZ';
  const parts = [hull, hb.build()].filter(Boolean);
  const m = new THREE.Mesh(mergeAll(parts), hullMat);
  m.castShadow = true;
  m.name = `${name}:hull`;
  g.add(m);
  const lg = lb.build();
  if (lg) {
    const lm = new THREE.Mesh(lg, lightMat);
    lm.name = `${name}:lights`;
    g.add(lm);
  }
  if (halos.length) {
    const pos = new Float32Array(halos.length * 3), colr = new Float32Array(halos.length * 3);
    halos.forEach((h, i) => { pos.set(h.p, i * 3); const c = new THREE.Color(h.c).multiplyScalar(1.3); colr.set([c.r, c.g, c.b], i * 3); });
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    hg.setAttribute('color', new THREE.BufferAttribute(colr, 3));
    const pts = new THREE.Points(hg, new THREE.PointsMaterial({
      map: getRadial(), vertexColors: true, size: opts.haloSize ?? 1.4, sizeAttenuation: true,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    pts.frustumCulled = false;
    g.add(pts);
  }
  g.position.set(opts.x, WATER + (opts.lift ?? 0), opts.z);
  g.rotation.y = opts.yaw ?? 0;
  return { group: g, opts };
}

// ---------------------------------------------------------------------------
function speedboat() {
  const hull = hullGeometry({
    L: 6.8, W: 1.0, deck: 0.5, sheer: 0.26, chine: -0.16, keel: -0.5, bowPoint: 0.03,
    colors: [0xf4efe8, P.neonPink, 0xf4efe8, 0x1d6a73], deckColor: 0xe9e3d8,
  });
  const b = new GeoBatch(0), lb = new GeoBatch(0);
  const white = 0xf4efe8, leather = 0xfff6ea, dark = 0x1a2230;
  // motor kaputu + kıç güneşlenme alanı
  b.ext(-0.7, 0.7, 0.5, 0.92, -2.5, -1.3, white);
  b.ext(-0.72, 0.72, 0.78, 0.84, -2.5, -1.3, P.neonPink);
  b.ext(-0.9, 0.9, 0.5, 0.62, -3.35, -2.5, 0xff6fb8);
  // koltuklar
  for (const dx of [-0.48, 0.48]) {
    b.ext(dx - 0.36, dx + 0.36, 0.5, 0.82, -1.25, -0.55, leather);
    b.ext(dx - 0.36, dx + 0.36, 0.82, 1.2, -1.25, -1.12, leather);
  }
  // konsol + ön cam
  b.ext(-0.85, 0.85, 0.5, 0.95, 0.05, 0.55, white);
  b.add(new THREE.BoxGeometry(1.75, 0.5, 0.05), dark, 0, 1.12, 0.35, -0.55, 0, 0);
  b.ext(-0.9, 0.9, 0.9, 0.96, 0.52, 0.6, 0x2fd6e0);
  for (const sx of [-0.88, 0.88]) b.ext(sx - 0.03, sx + 0.03, 0.55, 1.3, 0.28, 0.4, white);
  // korkuluk + uç dümen detayları
  b.ext(-0.05, 0.05, 0.5, 0.85, 3.1, 3.2, 0xdad4c8);
  // ışıklar (unlit): dümen göstergesi, kıç lambası, seyir
  lb.ext(-0.5, 0.5, 0.88, 0.92, 0.12, 0.2, new THREE.Color(P.neonCyan).multiplyScalar(1.3));
  lb.ext(-0.06, 0.06, 0.9, 1.05, -3.4, -3.3, new THREE.Color(0xfff0c0).multiplyScalar(1.6));
  return makeBoat('speedboat', hull, b, lb, [{ p: [0, 1.1, -3.35], c: 0xffe6b0 }, { p: [0, 0.95, 0.3], c: P.neonCyan }], { x: 14.7, z: 17.2, yaw: 0.05, haloSize: 1.1 });
}

function yacht() {
  const hull = hullGeometry({
    L: 13, W: 1.95, deck: 0.85, sheer: 0.5, chine: -0.35, keel: -1.0, bowPoint: 0.05,
    colors: [0xf4efe8, P.neonCyan, 0xf4efe8, 0x1c3a58], deckColor: 0xdad2c0,
  });
  const b = new GeoBatch(0), lb = new GeoBatch(0);
  const white = 0xf4efe8, dark = 0x131a26;
  b.ext(-1.45, 1.45, 0.85, 2.15, -3.4, 2.4, white); // ana kabin
  b.ext(-1.55, 1.55, 2.15, 2.25, -3.5, 2.5, 0xdad4c8); // kabin çatısı
  b.ext(-1.05, 1.05, 2.25, 2.95, -2.0, 0.6, white); // fly-bridge
  b.ext(-1.15, 1.15, 2.95, 3.05, -2.1, 0.7, 0xdad4c8);
  b.ext(-1.0, 1.0, 2.3, 2.9, 0.58, 0.68, dark); // fly-bridge ön cam
  b.add(new THREE.BoxGeometry(2.7, 0.75, 0.06), dark, 0, 1.55, 2.4, -0.35, 0, 0); // ön cam (eğik)
  b.add(new THREE.CylinderGeometry(0.05, 0.07, 3.0, 8), 0xc8c8d0, 0, 4.5, -0.6); // direk
  b.ext(-0.5, 0.5, 3.7, 3.74, -0.62, -0.58, 0xc8c8d0);
  b.ext(-1.6, 1.6, 0.85, 1.25, -5.5, -3.5, 0xe9e3d8); // kıç güverte
  b.ext(-1.6, 1.6, 1.25, 1.33, -5.5, -3.5, 0xc8c8d0); // kıç korkuluk üstü
  // pencereler (sıcak yanık): kabin yan yüzleri
  const warm = new THREE.Color(0xffc062).multiplyScalar(1.6);
  const pink = new THREE.Color(0xff7ac0).multiplyScalar(1.5);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z0 = -2.9 + i * 1.25;
      lb.ext(sx * 1.455, sx * 1.47, 1.2, 1.85, z0, z0 + 0.8, i === 2 ? pink : warm);
    }
  }
  lb.ext(-1.2, 1.2, 1.35, 1.8, 2.41, 2.44, warm.clone().multiplyScalar(0.8));
  // seyir ışıkları
  lb.add(new THREE.SphereGeometry(0.09, 8, 6), new THREE.Color(0xfff0c0).multiplyScalar(2), 0, 6.05, -0.6);
  lb.add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.Color(0xff3030).multiplyScalar(2), -1.4, 1.5, 2.6);
  lb.add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.Color(0x30ff70).multiplyScalar(2), 1.4, 1.5, 2.6);
  return makeBoat('yacht', hull, b, lb, [
    { p: [0, 6.05, -0.6], c: 0xfff0c0 }, { p: [-1.4, 1.5, 2.6], c: 0xff3030 }, { p: [1.4, 1.5, 2.6], c: 0x30ff70 },
    { p: [0, 1.5, 0], c: 0xffc062 },
  ], { x: -6, z: 27, yaw: 2.25, haloSize: 2.0 });
}

function rowboat() {
  const hull = hullGeometry({
    L: 3.4, W: 0.62, deck: 0.2, sheer: 0.12, chine: -0.05, keel: -0.17, open: true, bowPoint: 0.05,
    colors: [0x8a5a36, P.neonCyan, 0x9a6a42, 0x5a3a24], deckColor: 0x8a5a36,
  });
  const b = new GeoBatch(0), lb = new GeoBatch(0);
  for (const z of [-0.8, 0, 0.8]) b.ext(-0.52, 0.52, 0.04, 0.1, z - 0.12, z + 0.12, 0xb98a5a);
  b.add(new THREE.BoxGeometry(0.05, 0.03, 2.1), 0xc8a070, 0.2, 0.17, 0.1, 0, 0.12, 0);
  b.add(new THREE.BoxGeometry(0.05, 0.03, 2.1), 0xc8a070, -0.2, 0.17, 0.1, 0, -0.12, 0);
  b.ext(-0.06, 0.06, 0.18, 0.3, 1.5, 1.58, 0xe8e0d0);
  lb.add(new THREE.SphereGeometry(0.05, 6, 5), new THREE.Color(0xffe0a0).multiplyScalar(1.8), 0, 0.5, -1.55);
  return makeBoat('rowboat', hull, b, lb, [{ p: [0, 0.5, -1.55], c: 0xffe0a0 }], { x: 8.85, z: 13.6, yaw: 0.14, haloSize: 0.7 });
}

function cruiser() {
  const hull = hullGeometry({
    L: 8.5, W: 1.25, deck: 0.7, sheer: 0.4, chine: -0.3, keel: -0.8, bowPoint: 0.04,
    colors: [0x2a3040, 0x2fd6e0, 0x2a3040, 0x14161e], deckColor: 0x30343f,
  });
  const b = new GeoBatch(0), lb = new GeoBatch(0);
  b.ext(-0.9, 0.9, 0.7, 1.9, -2.5, 1.2, 0x39404e);
  b.ext(-0.95, 0.95, 1.9, 1.98, -2.6, 1.3, 0x555c6c);
  b.add(new THREE.CylinderGeometry(0.04, 0.06, 2.2, 6), 0x9a9aa4, 0, 3.1, -0.5);
  const warm = new THREE.Color(0xffc062).multiplyScalar(1.5);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) lb.ext(sx * 0.905, sx * 0.92, 1.15, 1.65, -2.2 + i * 1.0, -1.5 + i * 1.0, warm);
  lb.add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.Color(0xfff0c0).multiplyScalar(2), 0, 4.25, -0.5);
  // sancak (yeşil) +x, iskele (kırmızı) -x
  lb.add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.Color(0xff3030).multiplyScalar(2), -0.95, 1.5, 1.35);
  lb.add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.Color(0x30ff70).multiplyScalar(2), 0.95, 1.5, 1.35);
  const r = makeBoat('cruiser', hull, b, lb, [
    { p: [0, 4.25, -0.5], c: 0xfff0c0 }, { p: [-0.95, 1.5, 1.35], c: 0xff3030 }, { p: [0.95, 1.5, 1.35], c: 0x30ff70 },
  ], { x: -50, z: 36.5, yaw: Math.PI / 2, haloSize: 1.4 });
  r.opts.cruise = { speed: 1.5, x0: -58, x1: 58 };
  return r;
}

// ---------------------------------------------------------------------------
export function createBoats() {
  const group = new THREE.Group();
  group.name = 'boats';
  const boats = [speedboat(), yacht(), rowboat(), cruiser()];
  const params = [
    { h: 0.06, w1: 0.9, w2: 0.75, w3: 1.0, pitch: 0.025, roll: 0.04 },
    { h: 0.09, w1: 0.6, w2: 0.5, w3: 0.65, pitch: 0.02, roll: 0.035 },
    { h: 0.08, w1: 1.1, w2: 0.95, w3: 1.25, pitch: 0.05, roll: 0.07 },
    { h: 0.07, w1: 0.8, w2: 0.7, w3: 0.9, pitch: 0.02, roll: 0.03 },
  ];
  boats.forEach((b, i) => { b.p = params[i]; b.ph = i * 1.9 + 0.4; group.add(b.group); });
  function update(t) {
    boats.forEach((b) => {
      const { p, ph } = b, g = b.group;
      g.position.y = WATER + (b.opts.lift ?? 0) + p.h * Math.sin(t * p.w1 + ph);
      g.rotation.x = p.pitch * Math.sin(t * p.w2 + ph * 1.3);
      g.rotation.z = p.roll * Math.sin(t * p.w3 + ph * 0.7);
      if (b.opts.cruise) {
        const c = b.opts.cruise;
        g.position.x = c.x0 + ((t * c.speed) % (c.x1 - c.x0));
      }
    });
  }
  update(0);
  return { group, update, boats };
}
