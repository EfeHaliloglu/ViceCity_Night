// M2: sol taraftaki 8 art deco bina + dükkan zemin katları + pencereler + çatı detayları.
// Tüm sabit geometri vertex-color ile tek mesh'e birleşir; pencereler InstancedMesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT, PALETTE, SEED } from '../config.js';
import { createRng } from '../utils/random.js';
import { GeoBatch, shade, lighten } from '../utils/geometryHelpers.js';
import { getBlinds } from '../utils/canvasTextures.js';

const F = LAYOUT.sidewalkLeft.zMin; // bina ön cephe düzlemi (z = -7)
const BASE = LAYOUT.curbHeight;
const FLOOR_H = 3.2;
const SKIN = 0.35; // cephe kabuğu kalınlığı (pencere derinliği)
const SHOP_DEPTH = 2.4;
const ALLEY_W = 6.5;

// Dükkan iç mekân renkleri (unlit → "yanık" görünür)
const SHOP = {
  reception: { wall: 0xe89a50, accent: 0xff4fa0, light: 0xffe0a0, kind: 'counter' },
  arcade: { wall: 0x2a1060, accent: 0x2ff3ff, light: 0xb44bff, kind: 'machines' },
  lobby: { wall: 0xd9a070, accent: 0xf5d27a, light: 0xffe6b0, kind: 'counter' },
  video: { wall: 0x1a3a8a, accent: 0xff2fa8, light: 0x6ab4ff, kind: 'shelves' },
  pizza: { wall: 0xc03a20, accent: 0xfff04a, light: 0xffa060, kind: 'counter' },
  club: { wall: 0x5a0a5a, accent: 0xff2fa8, light: 0xb44bff, kind: 'counter' },
  deli: { wall: 0x2c8a5a, accent: 0xf0f0e0, light: 0xc8ffd8, kind: 'shelves' },
  cafe: { wall: 0xb87838, accent: 0x39ff88, light: 0xffd090, kind: 'counter' },
  bar: { wall: 0x4a1a6a, accent: 0x2ff3ff, light: 0xff5fb0, kind: 'counter' },
};

const P = PALETTE;
// Roadmap §FAZ 3'teki dizilim (soldan sağa). `gapAfter`: sonrasında ara sokak.
export const BUILDING_SPECS = [
  {
    name: 'SUNSET MOTEL', style: 'motel', floors: 3, w: 13, depth: 11, color: P.decoCream, groundH: 3.7,
    details: ['corridor', 'eyebrow', 'fin', 'step'],
    shops: [{ type: 'reception', from: 0, to: 0.36, awning: [P.neonPink, 0xf4efe8] }],
  },
  {
    name: 'ARCADE', style: 'deco', floors: 4, w: 12, depth: 12, color: P.decoMint, groundH: 4.2,
    details: ['pilasters', 'eyebrow', 'glassBlock', 'step'],
    shops: [{ type: 'arcade', from: 0, to: 1, awning: [P.neonCyan, 0xf4efe8] }],
  },
  {
    name: 'PINK PELICAN HOTEL', style: 'deco', floors: 5, w: 15, depth: 13, color: P.decoPeach, groundH: 4.2,
    details: ['roundTower', 'pilasters', 'eyebrow', 'balconies', 'fin', 'step'], tower: 'right',
    shops: [{ type: 'lobby', from: 0, to: 0.82, awning: [P.neonPink, 0xf4efe8] }],
    gapAfter: true,
  },
  {
    name: 'VIDEO PALACE / PIZZA 24H', style: 'deco', floors: 3, w: 14, depth: 11, color: P.decoLilac, groundH: 4.2,
    details: ['pilasters', 'eyebrow', 'step', 'portholes'],
    shops: [
      { type: 'video', from: 0, to: 0.55, awning: [P.neonCyan, 0xf4efe8] },
      { type: 'pizza', from: 0.55, to: 1, awning: [0xe0403a, 0xf4efe8] },
    ],
  },
  {
    name: 'CLUB NOCTURNA', style: 'streamline', floors: 4, w: 13, depth: 12, color: P.decoSky, groundH: 4.4,
    details: ['speedlines', 'portholes', 'roundTower', 'fin'], tower: 'left',
    shops: [{ type: 'club', from: 0.18, to: 1, awning: null }],
  },
  {
    name: 'LIQUOR & DELI', style: 'deco', floors: 3, w: 12, depth: 10, color: P.decoCream, groundH: 4.2,
    details: ['glassBlock', 'eyebrow', 'pilasters', 'step'],
    shops: [{ type: 'deli', from: 0, to: 1, awning: [P.neonGreen, 0xf4efe8] }],
    gapAfter: true,
  },
  {
    name: 'CAFE TROPICANA', style: 'deco', floors: 5, w: 15, depth: 13, color: P.decoCoral, groundH: 4.2,
    details: ['roundTower', 'balconies', 'fin', 'eyebrow', 'step'], tower: 'left',
    shops: [{ type: 'cafe', from: 0.2, to: 1, awning: [P.neonOrange, 0xf4efe8] }],
  },
  {
    name: 'NEON NIGHTS', style: 'deco', floors: 4, w: 13, depth: 12, color: P.decoMint, groundH: 4.2,
    details: ['pilasters', 'eyebrow', 'portholes', 'glassBlock', 'step'],
    shops: [{ type: 'bar', from: 0, to: 1, awning: [P.neonPurple, 0xf4efe8] }],
  },
];

const LIT_COLORS = [
  { c: 0xffc062, w: 6 }, // sıcak sarı
  { c: 0x6ab4ff, w: 3 }, // soğuk mavi TV
  { c: 0xff5fb0, w: 2 }, // pembe
  { c: 0xffe2a0, w: 3 }, // krem
];

function pickLit(rng) {
  const total = LIT_COLORS.reduce((s, e) => s + e.w, 0);
  let r = rng.next() * total;
  for (const e of LIT_COLORS) { r -= e.w; if (r <= 0) return e.c; }
  return LIT_COLORS[0].c;
}

export function createBuildings() {
  const rng = createRng(SEED + 7);
  const fac = new GeoBatch(BASE); // lit (standard) vertex color cephe
  const int = new GeoBatch(BASE); // unlit (basic) iç mekân / cam tuğla / port-hole
  const shopGlass = []; // şeffaf vitrin camları
  const wins = []; // pencere örnekleri
  const info = [];

  let x = LAYOUT.xMin;
  for (const spec of BUILDING_SPECS) {
    info.push(buildBuilding(spec, x, { fac, int, shopGlass, wins, rng }));
    x += spec.w + (spec.gapAfter ? ALLEY_W : 0);
    if (spec.gapAfter) buildAlley(x - ALLEY_W, x, { fac, rng });
  }

  const group = new THREE.Group();
  group.name = 'buildings';

  // 1) Cephe
  const facMesh = new THREE.Mesh(
    fac.build(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02, side: THREE.DoubleSide })
  );
  facMesh.name = 'buildingFacade';
  facMesh.castShadow = facMesh.receiveShadow = true;
  group.add(facMesh);

  // 2) Unlit iç mekân
  const intMesh = new THREE.Mesh(int.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  intMesh.name = 'shopInteriors';
  group.add(intMesh);

  // 3) Vitrin camları (tek geometri)
  const sg = mergeSimple(shopGlass);
  const shopGlassMesh = new THREE.Mesh(
    sg,
    new THREE.MeshStandardMaterial({
      color: 0x9cc4e0, transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0.4,
      envMapIntensity: 1.6, depthWrite: false,
    })
  );
  shopGlassMesh.name = 'shopGlass';
  shopGlassMesh.renderOrder = 2;
  group.add(shopGlassMesh);

  // 4) Pencereler (instanced): sönük / yanık / jaluzi
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const dark = wins.filter((w) => !w.lit);
  const lit = wins.filter((w) => w.lit);
  const blinds = lit.filter((w) => w.blind);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const place = (mesh, i, px, py, pz, sx, sy, ry) => {
    q.setFromEuler(e.set(0, ry, 0));
    mesh.setMatrixAt(i, m4.compose(v.set(px, py + BASE, pz), q, s.set(sx, sy, 1)));
  };

  const darkMesh = new THREE.InstancedMesh(
    planeGeo,
    new THREE.MeshStandardMaterial({ color: 0x0b1018, roughness: 0.12, metalness: 0.7, envMapIntensity: 1.3 }),
    Math.max(1, dark.length)
  );
  dark.forEach((w, i) => place(darkMesh, i, w.x, w.y, w.z, w.w, w.h, w.ry));
  darkMesh.count = dark.length;
  darkMesh.name = 'windowsDark';
  group.add(darkMesh);

  const litMesh = new THREE.InstancedMesh(planeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, lit.length));
  const col = new THREE.Color();
  lit.forEach((w, i) => {
    place(litMesh, i, w.x, w.y, w.z + 0.001, w.w, w.h, w.ry);
    litMesh.setColorAt(i, col.set(w.color).multiplyScalar(w.glow));
  });
  litMesh.count = lit.length;
  litMesh.name = 'windowsLit';
  group.add(litMesh);

  const blindMesh = new THREE.InstancedMesh(
    planeGeo,
    new THREE.MeshBasicMaterial({ color: 0x6a5238, alphaMap: getBlinds(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }),
    Math.max(1, blinds.length)
  );
  blinds.forEach((w, i) => {
    const bh = w.h * w.blind;
    place(blindMesh, i, w.x, w.y + (w.h - bh) / 2, w.z + 0.003, w.w, bh, w.ry);
  });
  blindMesh.count = blinds.length;
  blindMesh.name = 'windowBlinds';
  group.add(blindMesh);

  // B2: yaşayan pencereler — TV pencereleri titrer, bazı pencereler yavaşça açılıp kapanır, perdeden gölge geçer.
  const lrng = createRng(SEED + 4242);
  const life = lit.map((w, i) => ({
    i, tv: w.color === 0x6ab4ff, blind: !!w.blind,
    base: new THREE.Color(w.color).multiplyScalar(w.glow),
    level: 1, target: 1, next: lrng.range(20, 260), ph: lrng.range(0, 100),
  }));
  const tvAlt = new THREE.Color(0xc060ff);
  const folkIdx = [];
  lit.forEach((w, i) => { if (!w.blind && w.color !== 0x6ab4ff && w.w > 0.5 && folkIdx.length < 7 && lrng.chance(0.12)) folkIdx.push(i); });
  const folk = new THREE.InstancedMesh(
    planeGeo,
    new THREE.MeshBasicMaterial({ color: 0x140812, transparent: true, opacity: 0.88, depthWrite: false }),
    Math.max(1, folkIdx.length)
  );
  folk.count = folkIdx.length;
  folk.name = 'windowSilhouettes';
  folk.renderOrder = 1;
  folkIdx.forEach((_, k) => folk.setMatrixAt(k, new THREE.Matrix4().makeScale(0, 0, 0)));
  group.add(folk);
  const folkState = folkIdx.map(() => ({ next: lrng.range(8, 60), t0: -1, dur: 0, dir: 1 }));
  const hz = (x) => { const t = Math.sin(x * 127.1) * 43758.5453; return t - Math.floor(t); };
  const tmpc = new THREE.Color();
  let calm = false;

  function update(t, dt) {
    let dirty = false;
    for (const L of life) {
      if (!L.blind && !calm && t > L.next) {
        L.target = L.target > 0.5 ? 0 : 1;
        L.next = t + (L.target ? lrng.range(40, 200) : lrng.range(30, 150));
      }
      let moved = false;
      if (L.level !== L.target) {
        const step = dt * 2.5;
        L.level = Math.abs(L.target - L.level) <= step ? L.target : L.level + Math.sign(L.target - L.level) * step;
        moved = true;
      }
      if (L.tv || moved) {
        let f = 1;
        if (L.tv && !calm) {
          const n = hz(Math.floor(t * 5 + L.ph)), n2 = hz(Math.floor(t * 1.3 + L.ph * 2));
          f = 0.55 + 0.45 * (0.65 * n + 0.35 * Math.sin(t * 2.1 + L.ph));
          tmpc.copy(L.base).lerp(tvAlt, n2 > 0.8 ? 0.45 : 0);
        } else tmpc.copy(L.base);
        litMesh.setColorAt(L.i, tmpc.multiplyScalar(f * L.level));
        dirty = true;
      }
    }
    if (dirty) litMesh.instanceColor.needsUpdate = true;
    // gölge figürleri: pencere boyunca yavaşça yürür
    let fdirty = false;
    folkIdx.forEach((wi, k) => {
      const st = folkState[k], w = lit[wi], L = life[wi];
      if (st.t0 < 0 && !calm && t > st.next && L.level > 0.99) { st.t0 = t; st.dur = lrng.range(3, 5.5); st.dir = lrng.chance(0.5) ? 1 : -1; }
      if (st.t0 >= 0) {
        const u = (t - st.t0) / st.dur;
        if (u >= 1 || L.level < 0.99) { st.t0 = -1; st.next = t + lrng.range(25, 90); place(folk, k, w.x, w.y, w.z, 0, 0, 0); fdirty = true; return; }
        const dx = st.dir * (u - 0.5) * 0.7 * w.w;
        place(folk, k, w.x + dx * Math.cos(w.ry), w.y - w.h * 0.12, w.z - dx * Math.sin(w.ry) + 0.004, w.w * 0.2, w.h * 0.68, w.ry);
        fdirty = true;
      }
    });
    if (fdirty) folk.instanceMatrix.needsUpdate = true;
  }

  return { group, info, update, setCalm(v) { calm = v; } };
}

function mergeSimple(list) {
  return list.length ? mergeGeos(list) : new THREE.BufferGeometry();
}
function mergeGeos(list) {
  const g = mergeGeometries(list, false);
  list.forEach((x) => x.dispose());
  return g;
}

// ---------------------------------------------------------------------------
function buildAlley(x0, x1, { fac, rng }) {
  const back = -20;
  const dk = 0x15131a;
  fac.ext(x0, x1, -0.05, 0.12, back, F, dk); // zemin
  fac.ext(x0, x1, 0, 11, back - 0.2, back, 0x1b1822); // arka duvar
  // çöp konteyneri (yeşil + kapak)
  const cx = x0 + 0.4;
  fac.ext(cx, cx + 1.9, 0.12, 1.25, F - 4.2, F - 3.3, 0x2f6a44);
  fac.ext(cx - 0.05, cx + 1.95, 1.25, 1.33, F - 4.25, F - 3.25, 0x234d33);
  // kasalar
  fac.ext(x1 - 1.8, x1 - 1.0, 0.12, 0.7, F - 2.4, F - 1.7, 0x7a5a3a);
  fac.ext(x1 - 1.5, x1 - 0.8, 0.7, 1.2, F - 2.3, F - 1.65, 0x8a6a46);
  fac.ext(x1 - 1.2, x1 - 0.5, 0.12, 0.6, F - 3.5, F - 2.9, 0x6a4c30);
  // duvar borusu
  fac.add(new THREE.CylinderGeometry(0.1, 0.1, 9, 8), 0x4a4650, x0 + 0.2, 4.6, F - 6);
  fac.add(new THREE.CylinderGeometry(0.07, 0.07, 6, 8), 0x4a4650, x1 - 0.2, 3.2, F - 8);
}

function buildBuilding(spec, X0, ctx) {
  const { fac, int, shopGlass, wins, rng } = ctx;
  const X1 = X0 + spec.w;
  const w = spec.w;
  const H = spec.groundH;
  const floors = spec.floors;
  const roofY = H + (floors - 1) * FLOOR_H;
  const back = F - spec.depth;
  const col = spec.color;
  const trim = lighten(col, 0.35);
  const frame = lighten(col, 0.55);
  const coreC = shade(col, 0.68);
  const bandC = 0x211828; // tabela bandı (koyu erik)
  const has = (d) => spec.details.includes(d);
  const motel = spec.style === 'motel';
  const streamline = spec.style === 'streamline';
  const R = 2.1; // kule yarıçapı
  const towerCx = spec.tower === 'left' ? X0 + R : spec.tower === 'right' ? X1 - R : null;
  const towerZone = has('roundTower') ? (spec.tower === 'left' ? [X0, X0 + 2 * R + 0.2] : [X1 - 2 * R - 0.2, X1]) : null;

  // ---- Çekirdek hacim ----
  fac.ext(X0, X1, 0, H, back, F - SHOP_DEPTH - 0.05, coreC);
  fac.ext(X0, X1, H, roofY, back, F - SKIN, coreC);
  fac.ext(X0, X1, roofY, roofY + 0.04, back, F, 0x16141a); // çatı yüzeyi

  // ---- Zemin kat bölgeleri ----
  const shops = spec.shops.map((s, i) => {
    const a = X0 + s.from * w + (s.from === 0 ? 0.6 : 0.25);
    const b = X0 + s.to * w - (s.to === 1 ? 0.6 : 0.25);
    return { ...s, x0: a, x1: b, door: i % 2 === 0 ? 'left' : 'right' };
  });
  const glassTop = H - 0.9;
  let cur = X0;
  const fill = (a, b) => {
    if (b - a < 0.05) return;
    if (motel && b - a > 3) {
      // motel odaları (zemin)
      fac.ext(a, b, 0, H, F - SHOP_DEPTH, F - SKIN, coreC);
      motelCells(a, b, 0, H, false);
    } else {
      fac.ext(a, b, 0, H, F - SHOP_DEPTH, F, col); // dolu ayak
    }
  };
  for (const s of shops) { fill(cur, s.x0); cur = s.x1; }
  fill(cur, X1);

  for (const s of shops) buildShop(s);

  // kornis: zemin / üst kat ayrımı
  fac.ext(X0 - 0.05, X1 + 0.05, H - 0.08, H + 0.14, F - 0.3, F + 0.42, trim);

  // ---- Üst katlar ----
  const nBays = motel ? Math.round(w / 3.25) : Math.round(w / 2.75);
  const bw = w / nBays;
  const winSpec = streamline ? { ww: 1.9, wh: 1.4, sill: 1.05 } : { ww: 1.3, wh: 1.85, sill: 0.85 };
  for (let f = 1; f < floors; f++) {
    const y0 = H + (f - 1) * FLOOR_H;
    if (motel) {
      motelCells(X0, X1, y0, FLOOR_H, true);
      continue;
    }
    for (let b = 0; b < nBays; b++) {
      const cx0 = X0 + b * bw;
      if (towerZone && cx0 + bw > towerZone[0] + 0.01 && cx0 < towerZone[1] - 0.01) {
        fac.ext(cx0, cx0 + bw, y0, y0 + FLOOR_H, F - SKIN, F, col); // kule arkası dolu duvar
        continue;
      }
      // port-hole sırası (2. katta)
      if (has('portholes') && f === 1 && (streamline || b % 2 === 0)) {
        fac.ext(cx0, cx0 + bw, y0, y0 + FLOOR_H, F - SKIN, F, col);
        portHole(cx0 + bw / 2, y0 + FLOOR_H / 2, bw > 2.5 ? 0.62 : 0.55);
        continue;
      }
      windowCell(cx0, bw, y0, FLOOR_H, { ...winSpec, cx: bw / 2 }, has('eyebrow') && !streamline);
    }
    // streamline: yatay hız çizgileri
    if (has('speedlines')) {
      fac.ext(X0 - 0.04, X1 + 0.04, y0 + FLOOR_H - 0.18, y0 + FLOOR_H - 0.05, F - 0.3, F + 0.14, 0xf4efe8);
      fac.ext(X0 - 0.04, X1 + 0.04, y0 + 0.02, y0 + 0.1, F - 0.3, F + 0.1, 0xff6fb8);
    }
  }
  // Pilasterler
  if (has('pilasters')) {
    for (let b = 0; b <= nBays; b++) {
      const px = X0 + b * bw;
      if (towerZone && px > towerZone[0] - 0.01 && px < towerZone[1] + 0.01) continue;
      const a = Math.max(X0, px - 0.17), c = Math.min(X1, px + 0.17);
      fac.ext(a, c, H + 0.1, roofY + 0.15, F - 0.2, F + 0.16, trim);
    }
  }
  // Balkonlar (kavisli)
  if (has('balconies')) {
    for (let f = 1; f < floors - 1; f++) {
      const y0 = H + (f - 1) * FLOOR_H;
      for (let b = 0; b < nBays; b++) {
        if ((b + f) % 2) continue;
        const cx0 = X0 + b * bw;
        if (towerZone && cx0 + bw > towerZone[0] && cx0 < towerZone[1]) continue;
        balcony(cx0 + bw / 2, y0);
      }
    }
  }
  // Yuvarlak köşe kulesi
  if (towerCx !== null) tower(towerCx);

  // Parapet + ziggurat
  fac.ext(X0, X1, roofY, roofY + 0.85, F - 0.3, F + 0.05, col);
  fac.ext(X0, X0 + 0.25, roofY, roofY + 0.85, back, F, col);
  fac.ext(X1 - 0.25, X1, roofY, roofY + 0.85, back, F, col);
  fac.ext(X0, X1, roofY, roofY + 0.85, back, back + 0.25, col);
  fac.ext(X0 - 0.1, X1 + 0.1, roofY + 0.82, roofY + 0.96, F - 0.4, F + 0.3, trim);
  if (has('step')) {
    const cxm = (X0 + X1) / 2;
    [[0.8, 0.5], [0.56, 0.5], [0.3, 0.45]].forEach(([fw, hh], i) => {
      const y = roofY + 0.96 + i * 0.5;
      fac.ext(cxm - (w * fw) / 2, cxm + (w * fw) / 2, y, y + hh, F - 0.35, F + 0.1, i % 2 ? trim : col);
    });
  }
  // Dikey fin (bina adı kulesi)
  let finX = null;
  if (has('fin')) {
    finX = X0 + w * (towerZone && spec.tower === 'left' ? 0.62 : 0.3);
    fac.ext(finX - 0.75, finX + 0.75, roofY, roofY + 5.2, F - 0.25, F + 0.28, shade(col, 0.95));
    fac.ext(finX - 0.82, finX + 0.82, roofY + 5.2, roofY + 5.35, F - 0.3, F + 0.34, trim);
  }
  roofProps();

  // Zemin kat sağ/sol dış köşe dikmeleri
  fac.ext(X0, X0 + 0.15, 0, roofY, F - 0.35, F + 0.08, trim);
  fac.ext(X1 - 0.15, X1, 0, roofY, F - 0.35, F + 0.08, trim);

  return {
    name: spec.name, x0: X0, x1: X1, w, F, floors, groundH: H, roofY, depth: spec.depth,
    color: col, style: spec.style, finX, finTop: roofY + 5.2,
    shops: shops.map((s) => ({ type: s.type, x0: s.x0, x1: s.x1, door: s.door })),
    glassTop,
  };

  // ======================= iç fonksiyonlar =======================
  function windowCell(cx0, cw, y0, ch, ws, eyebrow) {
    const wx0 = cx0 + ws.cx - ws.ww / 2, wx1 = wx0 + ws.ww;
    const yb = y0 + ws.sill, yt = yb + ws.wh;
    fac.ext(cx0, wx0, y0, y0 + ch, F - SKIN, F, col);
    fac.ext(wx1, cx0 + cw, y0, y0 + ch, F - SKIN, F, col);
    fac.ext(wx0, wx1, y0, yb, F - SKIN, F, col);
    fac.ext(wx0, wx1, yt, y0 + ch, F - SKIN, F, col);
    // çerçeve
    const t = 0.07, fz0 = F - 0.2, fz1 = F - 0.12;
    fac.ext(wx0, wx1, yb, yb + t, fz0, fz1, frame);
    fac.ext(wx0, wx1, yt - t, yt, fz0, fz1, frame);
    fac.ext(wx0, wx0 + t, yb, yt, fz0, fz1, frame);
    fac.ext(wx1 - t, wx1, yb, yt, fz0, fz1, frame);
    fac.ext((wx0 + wx1) / 2 - 0.025, (wx0 + wx1) / 2 + 0.025, yb, yt, fz0, fz1, frame);
    // denizlik (pencere altı çıkıntı)
    fac.ext(wx0 - 0.08, wx1 + 0.08, yb - 0.07, yb, F - 0.2, F + 0.1, trim);
    if (eyebrow) fac.ext(wx0 - 0.22, wx1 + 0.22, yt + 0.12, yt + 0.2, F - 0.2, F + 0.32, trim);
    addWindow((wx0 + wx1) / 2, (yb + yt) / 2, F - SKIN + 0.02, ws.ww - 0.02, ws.wh - 0.02, 0, yt);
  }

  function addWindow(px, py, pz, ww, wh, ry, yTopForBlind) {
    const lit = rng.chance(0.42);
    const o = { x: px, y: py, z: pz, w: ww, h: wh, ry, lit, color: 0xffffff, glow: 1.4, blind: 0 };
    if (lit) {
      o.color = pickLit(rng);
      o.glow = rng.range(1.1, 1.7);
      if (rng.chance(0.3)) o.blind = rng.range(0.3, 0.7);
    }
    wins.push(o);
  }

  function portHole(px, py, r) {
    const ring = new THREE.TorusGeometry(r, 0.06, 8, 20);
    fac.add(ring, frame, px, py, F + 0.02);
    const lit = rng.chance(0.55);
    const c = lit ? pickLit(rng) : 0x0b1018;
    const disc = new THREE.CircleGeometry(r - 0.02, 20);
    int.add(disc, new THREE.Color(c).multiplyScalar(lit ? 1.3 : 1), px, py, F - 0.02);
  }

  function motelCells(a, b, y0, ch, withWalk) {
    const n = Math.max(1, Math.round((b - a) / 3.25));
    const cw = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const cx0 = a + i * cw;
      windowCell(cx0, cw, y0, ch, { ww: 1.2, wh: 1.15, sill: 1.0, cx: cw * 0.68 }, true);
      const dc = [0x2fb8b0, 0xff5fb0, 0xf4efe8][(i + (y0 > 1 ? 1 : 0)) % 3];
      fac.ext(cx0 + 0.3, cx0 + 1.2, y0, y0 + 2.15, F - 0.05, F + 0.06, dc);
      int.ext(cx0 + 0.62, cx0 + 0.88, y0 + 2.3, y0 + 2.45, F + 0.02, F + 0.07, 0xffd890); // oda lambası
    }
    if (withWalk) {
      fac.ext(a, b, y0 - 0.14, y0, F, F + 1.5, 0xcfc8d4); // koridor döşemesi
      fac.ext(a, b, y0 + 0.92, y0 + 1.0, F + 1.44, F + 1.5, 0xf4efe8); // korkuluk üstü
      fac.ext(a, b, y0 + 0.4, y0 + 0.45, F + 1.46, F + 1.5, 0xf4efe8);
      for (let px = a + 0.1; px <= b; px += 1.0) fac.ext(px - 0.02, px + 0.02, y0, y0 + 0.95, F + 1.46, F + 1.5, 0xf4efe8);
      if (y0 > H - 0.01 || true) {
        for (let px = a + 0.3; px < b; px += 4.3) fac.ext(px - 0.07, px + 0.07, 0, y0 - 0.14, F + 1.4, F + 1.54, 0xcfc8d4);
      }
    }
  }

  function balcony(px, y0) {
    const slab = new THREE.CylinderGeometry(0.95, 0.95, 0.12, 14, 1, false, -Math.PI / 2, Math.PI);
    fac.add(slab, 0xd8d2c8, px, y0 - 0.02, F);
    const rail = new THREE.TorusGeometry(0.93, 0.025, 6, 14, Math.PI);
    fac.add(rail, 0x2a2630, px, y0 + 0.95, F, Math.PI / 2, 0, 0);
    const rail2 = new THREE.TorusGeometry(0.93, 0.02, 6, 14, Math.PI);
    fac.add(rail2, 0x2a2630, px, y0 + 0.45, F, Math.PI / 2, 0, 0);
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI - Math.PI / 2;
      fac.add(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 5), 0x2a2630, px + Math.sin(a) * 0.93, y0 + 0.5, F + Math.cos(a) * 0.93);
    }
  }

  function tower(cx) {
    const cz = F - R + 0.55;
    const th = roofY + 1.2;
    fac.add(new THREE.CylinderGeometry(R, R, th, 28), col, cx, th / 2, cz);
    // zemin kat: dükkan vitrini gibi koyu bant
    fac.add(new THREE.CylinderGeometry(R + 0.05, R + 0.05, 0.9, 28), bandC, cx, H - 0.45, cz);
    for (let f = 1; f <= floors; f++) {
      const y = f === 1 ? H : H + (f - 1) * FLOOR_H;
      fac.add(new THREE.CylinderGeometry(R + 0.09, R + 0.09, 0.2, 28), trim, cx, y, cz);
    }
    for (let f = 1; f < floors; f++) {
      const y0 = H + (f - 1) * FLOOR_H;
      for (let k = -2; k <= 2; k++) {
        const th2 = k * 0.42;
        const px = cx + Math.sin(th2) * (R + 0.01), pz = cz + Math.cos(th2) * (R + 0.01);
        const cyl = new THREE.BoxGeometry(0.98, 1.7, 0.06);
        fac.add(cyl, frame, px, y0 + 1.75, pz, 0, th2, 0);
        const lit = rng.chance(0.45);
        wins.push({
          x: cx + Math.sin(th2) * (R + 0.045), y: y0 + 1.75, z: cz + Math.cos(th2) * (R + 0.045),
          w: 0.86, h: 1.55, ry: th2, lit,
          color: lit ? pickLit(rng) : 0xffffff, glow: lit ? rng.range(1.1, 1.7) : 1, blind: 0,
        });
      }
    }
    // kule tepesi
    fac.add(new THREE.CylinderGeometry(R + 0.25, R + 0.25, 0.3, 28), trim, cx, roofY + 1.25, cz);
    fac.add(new THREE.CylinderGeometry(R - 0.5, R - 0.2, 0.5, 28), col, cx, roofY + 1.65, cz);
    fac.add(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8), trim, cx, roofY + 3, cz);
  }

  function buildShop(s) {
    const sw = s.x1 - s.x0;
    const meta = SHOP[s.type];
    // ayaklar + tabela bandı
    fac.ext(s.x0, s.x1, glassTop, H, F - SHOP_DEPTH, F + 0.14, bandC);
    // tabela bandı çerçeve çizgisi
    fac.ext(s.x0, s.x1, glassTop - 0.05, glassTop + 0.03, F + 0.02, F + 0.2, trim);
    // bulkhead (vitrin altı) – kapı aralığı hariç
    const doorW = 1.1;
    const dx0 = s.door === 'left' ? s.x0 + 0.35 : s.x1 - 0.35 - doorW;
    const dx1 = dx0 + doorW;
    if (dx0 - s.x0 > 0.01) fac.ext(s.x0, dx0, 0, 0.5, F - 0.25, F + 0.03, shade(col, 0.55));
    if (s.x1 - dx1 > 0.01) fac.ext(dx1, s.x1, 0, 0.5, F - 0.25, F + 0.03, shade(col, 0.55));
    // kapı çerçevesi
    fac.ext(dx0 - 0.04, dx0 + 0.04, 0, 2.3, F - 0.1, F + 0.05, 0x2a2630);
    fac.ext(dx1 - 0.04, dx1 + 0.04, 0, 2.3, F - 0.1, F + 0.05, 0x2a2630);
    fac.ext(dx0 - 0.04, dx1 + 0.04, 2.26, 2.34, F - 0.1, F + 0.05, 0x2a2630);
    fac.ext(dx0 + doorW / 2 - 0.02, dx0 + doorW / 2 + 0.02, 0.9, 1.25, F - 0.02, F + 0.08, 0xd8d0c0); // kapı kolu
    // vitrin dikmeleri
    const mulls = Math.max(1, Math.round(sw / 2.2));
    for (let k = 1; k < mulls; k++) {
      const mx = s.x0 + (sw * k) / mulls;
      if (mx > dx0 - 0.1 && mx < dx1 + 0.1) continue;
      fac.ext(mx - 0.03, mx + 0.03, 0.5, glassTop, F - 0.1, F + 0.03, 0x2a2630);
    }
    fac.ext(s.x0, s.x1, glassTop - 0.07, glassTop, F - 0.1, F + 0.03, 0x2a2630);
    // vitrin camı
    const pg = new THREE.PlaneGeometry(sw, glassTop - 0.5);
    pg.translate((s.x0 + s.x1) / 2, (glassTop + 0.5) / 2 + BASE, F - 0.06);
    shopGlass.push(pg);

    // awning
    if (s.awning) awning(s.x0 - 0.1, s.x1 + 0.1, glassTop + 0.1, s.awning);

    // iç mekân
    interior(s, meta, glassTop);
  }

  function awning(ax0, ax1, yTop, [c1, c2]) {
    const proj = 1.35, tilt = 0.36;
    const n = Math.max(2, Math.round((ax1 - ax0) / 0.34));
    const sw = (ax1 - ax0) / n;
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? c2 : c1;
      const px = ax0 + sw * (i + 0.5);
      const g = new THREE.BoxGeometry(sw, 0.04, proj);
      fac.add(g, c, px, yTop - 0.22, F + proj / 2, tilt, 0, 0);
      // ön dik şerit + dilimli kenar
      const yf = yTop - Math.sin(tilt) * proj - 0.02;
      const zf = F + Math.cos(tilt) * proj;
      fac.ext(px - sw / 2, px + sw / 2, yf - 0.16, yf, zf - 0.01, zf + 0.02, c);
      const sc = new THREE.CircleGeometry(sw / 2, 8, Math.PI, Math.PI);
      fac.add(sc, c, px, yf - 0.16, zf + 0.011);
    }
    // yan üçgen kapaklar
    for (const sx of [ax0, ax1]) fac.ext(sx - 0.015, sx + 0.015, yTop - 0.5, yTop, F, F + proj * 0.92, shade(c1, 0.8));
  }

  function interior(s, meta, gTop) {
    const x0 = s.x0, x1 = s.x1;
    const zb = F - SHOP_DEPTH;
    const wall = new THREE.Color(meta.wall), lit = new THREE.Color(meta.light), acc = new THREE.Color(meta.accent);
    int.ext(x0 + 0.01, x1 - 0.01, 0, gTop, zb, zb + 0.02, wall); // arka duvar
    int.ext(x0 + 0.01, x0 + 0.03, 0, gTop, zb, F - 0.1, wall.clone().multiplyScalar(0.6));
    int.ext(x1 - 0.03, x1 - 0.01, 0, gTop, zb, F - 0.1, wall.clone().multiplyScalar(0.6));
    int.ext(x0, x1, 0.01, 0.03, zb, F - 0.1, wall.clone().multiplyScalar(0.3)); // zemin
    int.ext(x0, x1, gTop - 0.03, gTop - 0.01, zb, F - 0.1, wall.clone().multiplyScalar(0.8)); // tavan
    // tavan ışık şeritleri
    int.ext(x0 + 0.3, x1 - 0.3, gTop - 0.05, gTop - 0.03, zb + 0.5, zb + 0.7, lit.clone().multiplyScalar(1.5));
    int.ext(x0 + 0.3, x1 - 0.3, gTop - 0.05, gTop - 0.03, zb + 1.4, zb + 1.6, lit.clone().multiplyScalar(1.5));
    // aksan neon çizgisi (arka duvarda)
    int.ext(x0 + 0.2, x1 - 0.2, gTop - 0.45, gTop - 0.38, zb + 0.02, zb + 0.05, acc.clone().multiplyScalar(1.6));

    const dark = wall.clone().multiplyScalar(0.35);
    if (meta.kind === 'shelves') {
      // arka duvar rafları + renkli ürünler
      for (const y of [0.55, 1.2, 1.85]) {
        int.ext(x0 + 0.2, x1 - 0.2, y, y + 0.04, zb + 0.02, zb + 0.45, dark);
        for (let px = x0 + 0.25; px < x1 - 0.35; px += 0.22) {
          const hh = rng.range(0.18, 0.44);
          const c = new THREE.Color().setHSL(rng.next(), 0.7, 0.55);
          int.ext(px, px + 0.16, y + 0.04, y + 0.04 + hh, zb + 0.06, zb + 0.32, c);
        }
      }
      // orta raf adası
      int.ext(x0 + 0.8, x1 - 0.8, 0.03, 1.2, zb + 1.2, zb + 1.5, dark);
      for (let px = x0 + 0.85; px < x1 - 0.95; px += 0.2) {
        int.ext(px, px + 0.14, 1.2, 1.2 + rng.range(0.15, 0.35), zb + 1.22, zb + 1.46, new THREE.Color().setHSL(rng.next(), 0.7, 0.55));
      }
    } else if (meta.kind === 'machines') {
      const n = Math.max(3, Math.floor((x1 - x0) / 1.3));
      const mw = (x1 - x0 - 0.4) / n;
      for (let i = 0; i < n; i++) {
        const mx = x0 + 0.2 + i * mw;
        int.ext(mx + 0.06, mx + mw - 0.06, 0.03, 1.85, zb + 0.1, zb + 0.75, 0x1a0c3a);
        const sc = [0x2ff3ff, 0xff2fa8, 0x39ff88, 0xfff04a][i % 4];
        int.ext(mx + 0.16, mx + mw - 0.16, 1.1, 1.65, zb + 0.75, zb + 0.78, new THREE.Color(sc).multiplyScalar(1.5));
        int.ext(mx + 0.12, mx + mw - 0.12, 0.95, 1.02, zb + 0.75, zb + 0.9, new THREE.Color(sc).multiplyScalar(0.7));
      }
      // ikinci sıra (ortada)
      for (let i = 0; i < Math.max(2, n - 2); i++) {
        const mx = x0 + 0.9 + i * mw;
        int.ext(mx + 0.06, mx + mw - 0.06, 0.03, 1.6, zb + 1.6, zb + 2.15, 0x2a1060);
        int.ext(mx + 0.16, mx + mw - 0.16, 0.9, 1.4, zb + 1.6, zb + 1.62, new THREE.Color([0xff2fa8, 0x2ff3ff][i % 2]).multiplyScalar(1.5));
      }
    } else {
      // tezgâh + arkada şişe/raf
      int.ext(x0 + 0.4, x1 - 0.4, 0.03, 1.0, zb + 0.9, zb + 1.35, dark);
      int.ext(x0 + 0.35, x1 - 0.35, 1.0, 1.05, zb + 0.85, zb + 1.4, acc.clone().multiplyScalar(0.9));
      for (const y of [1.15, 1.75]) {
        int.ext(x0 + 0.2, x1 - 0.2, y, y + 0.04, zb + 0.02, zb + 0.4, dark);
        for (let px = x0 + 0.3; px < x1 - 0.4; px += 0.2) {
          const c = rng.chance(0.4) ? acc.clone().multiplyScalar(1.1) : new THREE.Color().setHSL(rng.next(), 0.6, 0.55);
          int.ext(px, px + 0.09, y + 0.04, y + 0.04 + rng.range(0.2, 0.36), zb + 0.08, zb + 0.17, c);
        }
      }
      // tabureler
      if (s.type === 'bar' || s.type === 'cafe' || s.type === 'pizza') {
        for (let px = x0 + 0.7; px < x1 - 0.5; px += 0.8) int.ext(px, px + 0.3, 0.03, 0.7, zb + 1.7, zb + 2.0, acc.clone().multiplyScalar(0.8));
      }
    }
  }

  function roofProps() {
    const n = rng.int(2, 4);
    for (let i = 0; i < n; i++) {
      const px = rng.range(X0 + 1.5, X1 - 1.5), pz = rng.range(back + 1.5, F - 3);
      const kind = rng.int(0, 3);
      if (kind === 0 || kind === 3) {
        fac.ext(px - 0.6, px + 0.6, roofY, roofY + 0.9, pz - 0.5, pz + 0.5, 0x8a8a94); // klima
        fac.add(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12), 0x2a2a30, px, roofY + 0.93, pz);
      } else if (kind === 1) {
        // su deposu
        fac.add(new THREE.CylinderGeometry(0.9, 0.9, 1.7, 14), 0x6a4c38, px, roofY + 2.3, pz);
        fac.add(new THREE.ConeGeometry(0.98, 0.5, 14), 0x4a3426, px, roofY + 3.4, pz);
        for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) fac.ext(px + dx - 0.05, px + dx + 0.05, roofY, roofY + 1.5, pz + dz - 0.05, pz + dz + 0.05, 0x3a3a42);
      } else {
        // anten
        fac.add(new THREE.CylinderGeometry(0.03, 0.03, 4.2, 6), 0x9a9aa4, px, roofY + 2.1, pz);
        for (const [y, l] of [[3.4, 1.2], [2.7, 0.9], [2.1, 0.7]]) fac.ext(px - l / 2, px + l / 2, roofY + y, roofY + y + 0.03, pz - 0.015, pz + 0.015, 0x9a9aa4);
      }
    }
    // çatı kapısı kulübesi
    const hx = rng.range(X0 + 2, X1 - 3.5);
    fac.ext(hx, hx + 2, roofY, roofY + 2.3, back + 1.2, back + 3.2, shade(col, 0.8));
    fac.ext(hx - 0.1, hx + 2.1, roofY + 2.3, roofY + 2.4, back + 1.1, back + 3.3, 0x2a2630);
  }
}
