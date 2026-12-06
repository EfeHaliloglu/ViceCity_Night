// M6: prosedürel 80'ler araç modelleri (gerçek marka yok). Yerel eksenler: +Z pruva, +X sağ, +Y yukarı. Zemin y=0.
// Her model üç geometri döner: paint (instance rengi alır), trim (cam, tampon, koltuk…), lights (unlit emissive).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

class CarBatch {
  constructor() { this.g = []; }
  _push(geo, color) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const c = color instanceof THREE.Color ? color : new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.g.push(g);
  }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    geo.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    this._push(geo, color);
  }
  ext(x0, x1, y0, y1, z0, z1, color) {
    const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this._push(g, color);
  }
  /** Yan profil (z,y) çokgenini araç genişliği boyunca çıkarır. */
  prof(points, width, color, bevel = 0.035) {
    const s = new THREE.Shape();
    s.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -(width - bevel * 2) / 2);
    g.rotateY(-Math.PI / 2);
    this._push(g, color);
  }
  build() {
    if (!this.g.length) return null;
    const m = mergeGeometries(this.g, false);
    this.g.forEach((x) => x.dispose());
    this.g = [];
    return m;
  }
}

const WHITE = 0xffffff;
const GLASS = 0x0a0f18;
const BLACK = 0x15151a;
const HEAD = new THREE.Color(0xfff0c8).multiplyScalar(2.4);
const TAIL = new THREE.Color(0xff2020).multiplyScalar(2.0);

/** Ortak: plaka + taban + tamponlar (trim) */
function common(trim, L, W, front, rear) {
  trim.ext(-W / 2 + 0.05, W / 2 - 0.05, 0.2, 0.3, -L / 2 + 0.05, L / 2 - 0.05, 0x101014); // alt etek
  trim.ext(-0.26, 0.26, 0.42, 0.55, rear - 0.01, rear + 0.01, 0xe8e8dc); // arka plaka
  trim.ext(-0.26, 0.26, 0.28, 0.4, front - 0.01, front + 0.01, 0xe8e8dc); // ön plaka
}

function sports() {
  const p = new CarBatch(), t = new CarBatch(), l = new CarBatch();
  const L = 4.4, W = 1.8;
  p.prof([[-2.2, 0.28], [2.2, 0.28], [2.25, 0.52], [1.0, 0.8], [-1.9, 0.9], [-2.2, 0.82]], W, WHITE);
  p.prof([[0.22, 1.15], [-1.25, 1.2], [-1.3, 1.13], [0.2, 1.08]], 1.5, WHITE, 0.02);
  p.ext(-0.85, 0.85, 1.0, 1.05, -2.25, -1.95, WHITE); // spoiler
  t.prof([[0.95, 0.78], [0.2, 1.1], [-1.25, 1.13], [-1.8, 0.88]], 1.52, GLASS, 0.02);
  for (const sx of [-0.7, 0.7]) t.ext(sx - 0.04, sx + 0.04, 0.86, 1.0, -2.1, -2.0, BLACK);
  t.ext(-0.9, 0.9, 0.22, 0.3, 2.1, 2.3, 0x101014); // ön spoiler
  common(t, L, W, 2.25, -2.2);
  for (const sx of [-1, 1]) {
    l.ext(sx * 0.45, sx * 0.78, 0.36, 0.5, 2.2, 2.29, HEAD);
    l.ext(sx * 0.35, sx * 0.82, 0.72, 0.8, -2.22, -2.17, TAIL);
  }
  l.ext(-0.35, 0.35, 0.72, 0.8, -2.22, -2.17, TAIL);
  return { paint: p.build(), trim: t.build(), lights: l.build(), L, W, wheelbase: [1.4, -1.35], radius: 0.31, head: { x: 0.62, y: 0.44, z: 2.3 }, tail: { x: 0.65, y: 0.76, z: -2.24 } };
}

function cabrio() {
  const p = new CarBatch(), t = new CarBatch(), l = new CarBatch();
  const L = 4.8, W = 1.85;
  p.prof([[-2.4, 0.3], [2.4, 0.3], [2.43, 0.58], [1.3, 0.78], [0.7, 0.88], [-2.4, 0.9]], W, WHITE);
  // kokpit içi (koyu) ve beyaz deri koltuklar
  t.ext(-0.78, 0.78, 0.9, 0.93, -1.9, 0.62, 0x201a26);
  for (const z of [-0.5, -1.5]) for (const sx of [-0.4, 0.4]) {
    t.ext(sx - 0.33, sx + 0.33, 0.93, 1.07, z - 0.3, z + 0.3, 0xf6f0e6);
    t.ext(sx - 0.33, sx + 0.33, 1.07, 1.45, z - 0.3, z - 0.18, 0xf6f0e6);
  }
  t.add(new THREE.BoxGeometry(1.7, 0.42, 0.04), GLASS, 0, 1.1, 0.75, -0.62, 0, 0); // eğik ön cam
  for (const sx of [-0.86, 0.86]) t.ext(sx - 0.03, sx + 0.03, 0.9, 1.26, 0.52, 0.66, 0xc8ccd6);
  common(t, L, W, 2.43, -2.4);
  for (const sx of [-1, 1]) {
    l.ext(sx * 0.5, sx * 0.82, 0.42, 0.56, 2.42, 2.5, HEAD);
    l.ext(sx * 0.4, sx * 0.86, 0.68, 0.8, -2.43, -2.38, TAIL);
  }
  return { paint: p.build(), trim: t.build(), lights: l.build(), L, W, wheelbase: [1.55, -1.5], radius: 0.32, head: { x: 0.66, y: 0.5, z: 2.5 }, tail: { x: 0.64, y: 0.74, z: -2.44 } };
}

function sedanParts(taxi) {
  const p = new CarBatch(), t = new CarBatch(), l = new CarBatch();
  const L = 5.0, W = 1.85;
  p.prof([[-2.5, 0.3], [2.5, 0.3], [2.5, 0.68], [2.2, 0.86], [-2.3, 0.9], [-2.5, 0.78]], W, WHITE);
  p.ext(-0.81, 0.81, 1.36, 1.43, -1.45, 0.78, WHITE); // tavan
  t.prof([[1.15, 0.86], [0.78, 1.37], [-1.4, 1.39], [-1.85, 0.9]], 1.6, GLASS, 0.02);
  for (const sx of [-0.8, 0.8]) for (const z of [0.0, -0.9]) t.ext(sx - 0.02, sx + 0.02, 0.9, 1.34, z - 0.03, z + 0.03, 0x20242c); // direkler
  common(t, L, W, 2.5, -2.5);
  for (const sx of [-1, 1]) {
    l.ext(sx * 0.52, sx * 0.85, 0.52, 0.68, 2.49, 2.56, HEAD);
    l.ext(sx * 0.4, sx * 0.86, 0.7, 0.8, -2.55, -2.49, TAIL);
  }
  if (taxi) {
    t.ext(-0.32, 0.32, 1.43, 1.5, -0.45, 0.15, 0x202020);
    l.ext(-0.3, 0.3, 1.5, 1.66, -0.4, 0.1, new THREE.Color(0xffe08a).multiplyScalar(2.2)); // tepe lambası
    t.ext(-0.9, 0.9, 0.62, 0.7, -0.9, 0.9, 0x15151a); // kapı şeridi (damalı yerine koyu)
  }
  return { paint: p.build(), trim: t.build(), lights: l.build(), L, W, wheelbase: [1.6, -1.55], radius: 0.32, head: { x: 0.68, y: 0.6, z: 2.56 }, tail: { x: 0.63, y: 0.75, z: -2.56 } };
}

const RED_L = new THREE.Color(0xff2a20).multiplyScalar(1.3);
const BLUE_L = new THREE.Color(0x2a50ff).multiplyScalar(1.5);
const WHITE_L = new THREE.Color(0xfff6e8).multiplyScalar(1.4);

/** Polis arabası: kutu sedan gövdesi, siyah-beyaz kapılar, tepe çakarı (çakar halo'ları trafficSystem'de) */
function policeParts() {
  const m = sedanParts(false);
  const t = new CarBatch(), l = new CarBatch();
  for (const sx of [-1, 1]) t.ext(sx * 0.915, sx * 0.945, 0.46, 0.82, -1.55, 1.45, 0x14141a); // siyah kapı bandı
  t.ext(-0.55, 0.55, 1.43, 1.5, -0.7, 0.1, 0x1a1a22); // çakar tabanı
  l.ext(-0.52, -0.04, 1.5, 1.6, -0.62, 0.02, RED_L);
  l.ext(0.04, 0.52, 1.5, 1.6, -0.62, 0.02, BLUE_L);
  const tb = t.build(), lb = l.build();
  m.trim = mergeGeometries([m.trim, tb], false);
  m.lights = mergeGeometries([m.lights, lb], false);
  m.siren = [{ x: -0.3, y: 1.7, z: -0.3, c: 'red' }, { x: 0.3, y: 1.7, z: -0.3, c: 'blue' }];
  return m;
}

/** Ambulans: yüksek kutu kasa, kırmızı şerit, tepe lambaları */
function ambulance() {
  const p = new CarBatch(), t = new CarBatch(), l = new CarBatch();
  const L = 5.6, W = 2.0;
  p.prof([[-2.8, 0.38], [2.8, 0.38], [2.8, 0.92], [2.0, 1.0], [-2.8, 1.0]], W, WHITE);
  p.ext(-0.98, 0.98, 1.0, 2.2, -2.8, 0.72, WHITE); // kasa
  p.ext(-0.9, 0.9, 1.72, 1.8, 0.72, 1.6, WHITE); // kabin tavanı
  t.prof([[2.0, 1.0], [1.6, 1.72], [0.74, 1.74], [0.74, 1.0]], 1.8, GLASS, 0.02); // kabin camı
  for (const sx of [-1, 1]) {
    t.ext(sx * 0.99, sx * 1.01, 1.28, 1.5, -2.7, 0.7, 0xd02030); // yan şerit
    t.ext(sx * 0.99, sx * 1.01, 1.55, 2.0, -1.55, -1.1, 0xd02030); // haç (dikey)
    t.ext(sx * 0.99, sx * 1.01, 1.7, 1.85, -1.75, -0.9, 0xd02030); // haç (yatay)
  }
  t.ext(-0.6, 0.6, 2.2, 2.26, -0.2, 0.55, 0x1a1a22); // tavan lamba tabanı
  l.ext(-0.58, -0.04, 2.26, 2.36, -0.15, 0.5, RED_L);
  l.ext(0.04, 0.58, 2.26, 2.36, -0.15, 0.5, WHITE_L);
  common(t, L, W, 2.8, -2.8);
  for (const sx of [-1, 1]) {
    l.ext(sx * 0.62, sx * 0.9, 0.62, 0.78, 2.79, 2.86, HEAD);
    l.ext(sx * 0.86, sx * 0.97, 0.9, 1.3, -2.84, -2.79, TAIL);
  }
  return {
    paint: p.build(), trim: t.build(), lights: l.build(), L, W, wheelbase: [1.75, -1.75], radius: 0.34,
    head: { x: 0.76, y: 0.7, z: 2.88 }, tail: { x: 0.92, y: 1.1, z: -2.86 },
    siren: [{ x: -0.3, y: 2.45, z: 0.2, c: 'red' }, { x: 0.3, y: 2.45, z: 0.2, c: 'white' }],
  };
}

export const CAR_TYPES = {
  sports: { build: sports, weight: 3, paints: [0xe8e8f0, 0xe0508a, 0x20c0c0, 0x15151c, 0xc0202a, 0x9ea4b0] },
  cabrio: { build: cabrio, weight: 2, paints: [0xe8e8f0, 0xe0508a, 0x20c0c0, 0xc0202a, 0x9ea4b0] },
  sedan: { build: () => sedanParts(false), weight: 4, paints: [0xe8e8f0, 0x15151c, 0x9ea4b0, 0x20c0c0, 0xc0202a, 0xe0508a] },
  taxi: { build: () => sedanParts(true), weight: 2, paints: [0xf2c01a] },
  // acil durum araçları: rastgele spawn olmaz (weight 0); trafficSystem seyrek olay olarak yollar
  police: { build: policeParts, weight: 0, slots: 2, special: true, paints: [0xeef0f6] },
  ambulance: { build: ambulance, weight: 0, slots: 2, special: true, paints: [0xf6f6fa] },
};

/** 4 tekerleğin tek geometrisi (lastik + jant + kollar), eksen X, orijin merkez. */
export function wheelGeometry(radius = 0.32, width = 0.24) {
  const b = new CarBatch();
  const tire = new THREE.CylinderGeometry(radius, radius, width, 18).rotateZ(Math.PI / 2);
  b.add(tire, 0x16161b);
  const hub = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 14).rotateZ(Math.PI / 2);
  b.add(hub, 0xaeb4c2);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(width + 0.04, radius * 0.18, radius * 0.9), 0x6a707e, 0, Math.sin(a) * radius * 0.3, Math.cos(a) * radius * 0.3, a, 0, 0);
  }
  b.add(new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width + 0.05, 8).rotateZ(Math.PI / 2), 0x20222a);
  return b.build();
}
