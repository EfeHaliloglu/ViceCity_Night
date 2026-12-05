// M7: sokak mobilyaları ve tema ekleri — telefon kulübesi, musluk, çöp kovası, gazete otomatı, bank, kadife ip + kırmızı halı,
// kafe masaları, park etmiş araç, scooter, bisiklet, cankurtaran kulübesi (kum şeridi), ara sokak yangın merdiveni.
// Statik parçalar vertex-color ile birleşik; ışıklı parçalar unlit batch'te.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT, PALETTE as P } from '../config.js';
import { GeoBatch, shade, strut, rope } from '../utils/geometryHelpers.js';
import { getRadial } from '../utils/canvasTextures.js';
import { CAR_TYPES, wheelGeometry } from '../traffic/carFactory.js';

const S = LAYOUT.curbHeight; // kaldırım üst yüzeyi
const F = LAYOUT.sidewalkLeft.zMin;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createStreetFurniture(info) {
  const group = new THREE.Group();
  group.name = 'streetFurniture';
  const fb = new GeoBatch(0); // lit
  const eb = new GeoBatch(0); // unlit/emissive
  const glass = []; // şeffaf camlar
  const pools = []; // { x,y,z,size,color }
  const cyl = (b, r0, r1, h, x, y, z, color, seg = 10) => b.add(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y + h / 2, z);

  // ---------------- SOL KALDIRIM ----------------
  // Telefon kulübesi (içi aydınlık)
  {
    const bx = -9.2, bz = -5.5, c = 0x20b3ae;
    fb.ext(bx - 0.5, bx + 0.5, S, S + 0.12, bz - 0.5, bz + 0.5, shade(c, 0.6));
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) fb.ext(bx + dx * 0.46 - 0.04, bx + dx * 0.46 + 0.04, S, S + 2.3, bz + dz * 0.46 - 0.04, bz + dz * 0.46 + 0.04, c);
    fb.ext(bx - 0.55, bx + 0.55, S + 2.3, S + 2.4, bz - 0.55, bz + 0.55, c);
    fb.ext(bx - 0.45, bx + 0.45, S + 2.4, S + 2.5, bz - 0.45, bz + 0.45, shade(c, 0.8));
    for (const y of [S + 1.15, S + 2.25]) {
      fb.ext(bx - 0.5, bx + 0.5, y, y + 0.05, bz - 0.5, bz - 0.46, c);
      fb.ext(bx - 0.5, bx - 0.46, y, y + 0.05, bz - 0.5, bz + 0.5, c);
      fb.ext(bx + 0.46, bx + 0.5, y, y + 0.05, bz - 0.5, bz + 0.5, c);
      fb.ext(bx - 0.5, bx + 0.5, y, y + 0.05, bz + 0.46, bz + 0.5, c);
    }
    const g = (w, h, x, y, z, ry) => { const p = new THREE.PlaneGeometry(w, h); p.rotateY(ry); p.translate(x, y, z); glass.push(p); };
    g(0.9, 2.1, bx, S + 1.2, bz + 0.48, 0); g(0.9, 2.1, bx - 0.48, S + 1.2, bz, -Math.PI / 2); g(0.9, 2.1, bx + 0.48, S + 1.2, bz, Math.PI / 2); g(0.9, 2.1, bx, S + 1.2, bz - 0.48, Math.PI);
    eb.ext(bx - 0.42, bx + 0.42, S + 0.15, S + 2.25, bz - 0.44, bz - 0.4, new THREE.Color(0xffe0a0).multiplyScalar(1.3)); // aydınlık arka panel
    eb.ext(bx - 0.4, bx + 0.4, S + 2.22, S + 2.26, bz - 0.4, bz + 0.4, new THREE.Color(0xfff4d0).multiplyScalar(1.6)); // tavan lambası
    eb.ext(bx - 0.3, bx + 0.3, S + 2.52, S + 2.62, bz + 0.5, bz + 0.54, new THREE.Color(P.neonCyan).multiplyScalar(1.6)); // TEL tabelası
    fb.ext(bx - 0.18, bx + 0.18, S + 0.95, S + 1.45, bz - 0.4, bz - 0.28, 0x2a2630); // ankesörlü telefon
    fb.ext(bx - 0.08, bx + 0.08, S + 1.3, S + 1.34, bz - 0.28, bz - 0.2, 0xb0b4c0);
    pools.push({ x: bx, y: S, z: bz + 1.0, size: 4.2, color: 0xffe0a0, k: 0.6 }, { x: bx, y: S, z: bz, size: 2.6, color: P.neonCyan, k: 0.5 });
  }
  // Yangın muslukları
  for (const hx of [-32.5, 24]) {
    const z = -4.3;
    cyl(fb, 0.13, 0.15, 0.55, hx, S, z, 0xc92a2a);
    fb.add(new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xe03a3a, hx, S + 0.55, z);
    cyl(fb, 0.06, 0.06, 0.1, hx, S + 0.66, z, 0xd8c070);
    for (const sx of [-1, 1]) fb.add(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 8).rotateZ(Math.PI / 2), 0xd8c070, hx + sx * 0.16, S + 0.35, z);
    cyl(fb, 0.17, 0.17, 0.05, hx, S, z, 0x8a1f1f);
  }
  // Çöp kovaları
  for (const [tx, tz] of [[-37, -4.25], [1.8, -4.25], [40, -4.25], [-12, 6.55], [48, 6.55], [-36, 6.55]]) {
    cyl(fb, 0.27, 0.23, 0.85, tx, S, tz, 0x35504a, 12);
    cyl(fb, 0.29, 0.29, 0.06, tx, S + 0.85, tz, 0x24352f, 12);
    for (let k = 0; k < 3; k++) fb.ext(tx - 0.2, tx + 0.2, S + 0.2 + k * 0.2, S + 0.24 + k * 0.2, tz + 0.2, tz + 0.27, 0x24352f);
  }
  // Gazete otomatları
  for (const [nx, nz, nc] of [[-7.4, -6.55, 0x2a5ac8], [34.6, -6.55, 0xe0503a]]) {
    fb.ext(nx - 0.27, nx + 0.27, S + 0.45, S + 1.0, nz - 0.22, nz + 0.22, nc);
    fb.ext(nx - 0.22, nx + 0.22, S, S + 0.45, nz - 0.18, nz + 0.18, shade(nc, 0.7));
    fb.ext(nx - 0.3, nx + 0.3, S + 1.0, S + 1.06, nz - 0.25, nz + 0.25, shade(nc, 0.5));
    eb.ext(nx - 0.2, nx + 0.2, S + 0.6, S + 0.9, nz + 0.215, nz + 0.225, new THREE.Color(0xfff0c8).multiplyScalar(0.9)); // cam kapak
  }
  // Bank + saksı palmiyesi (palmiye palms.js'te)
  const bench = (b, x, z, dirZ, wood = 0xe8e0d0, leg = 0xd8508a) => {
    b.ext(x - 0.9, x + 0.9, S + 0.42, S + 0.47, z - 0.25, z + 0.25, wood);
    b.ext(x - 0.9, x + 0.9, S + 0.62, S + 1.02, z - 0.27 * dirZ - 0.03, z - 0.27 * dirZ + 0.03, wood);
    for (const sx of [-0.8, 0.8]) { b.ext(x + sx - 0.04, x + sx + 0.04, S, S + 0.62, z - 0.22, z + 0.22, leg); b.ext(x + sx - 0.04, x + sx + 0.04, S + 0.47, S + 1.02, z - 0.3 * dirZ - 0.03, z - 0.3 * dirZ + 0.03, leg); }
  };
  bench(fb, 17.4, -4.65, -1); // sol: yola bakar (+Z); sırtı binaya
  cyl(fb, 0.3, 0.22, 0.45, 19.8, S, -4.75, 0xd8704a, 10); // saksı
  cyl(fb, 0.3, 0.22, 0.45, -26.6, S, -4.75, 0x4aa8d8, 10);
  // Scooter
  {
    const sb = new GeoBatch(0), pink = 0xff4fa8;
    for (const z of [-0.55, 0.58]) sb.add(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 12).rotateZ(Math.PI / 2), 0x16161b, 0, 0.17, z);
    sb.ext(-0.17, 0.17, 0.2, 0.26, -0.45, 0.28, pink); // zemin
    sb.ext(-0.15, 0.15, 0.26, 0.62, -0.56, -0.26, pink); // arka gövde
    sb.ext(-0.14, 0.14, 0.62, 0.7, -0.5, -0.05, 0x20222a); // koltuk
    strut(sb, V(0, 0.22, 0.3), V(0, 0.95, 0.5), 0.03, 0xc8ccd6);
    sb.ext(-0.3, 0.3, 0.94, 0.98, 0.46, 0.54, 0x20222a); // gidon
    strut(sb, V(0, 0.9, 0.52), V(0, 0.17, 0.58), 0.02, 0xc8ccd6);
    sb.ext(-0.1, 0.1, 0.34, 0.4, 0.48, 0.6, pink);
    const m = new THREE.Matrix4().compose(V(21.5, S, -6.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0.1)), V(1, 1, 1));
    fb.absorb(sb, m);
    eb.add(new THREE.BoxGeometry(0.14, 0.1, 0.03), 0x7a7a70, 21.5 + 0.55, S + 0.95, -6.2 + 0); // sönük far
  }
  // Kadife ip + kırmızı halı (Club Nocturna kapısı)
  {
    const club = info[4], s = club.shops[0];
    const cx = s.door === 'left' ? s.x0 + 0.35 + 0.55 : s.x1 - 0.35 - 0.55;
    fb.ext(cx - 0.9, cx + 0.9, S, S + 0.014, F + 0.02, -3.78, 0x8e1320);
    fb.ext(cx - 0.9, cx - 0.84, S + 0.014, S + 0.02, F + 0.02, -3.78, 0xd8c070); // altın şerit
    fb.ext(cx + 0.84, cx + 0.9, S + 0.014, S + 0.02, F + 0.02, -3.78, 0xd8c070);
    const zs = [-6.4, -5.3, -4.2];
    for (const sx of [-1, 1]) {
      const px = cx + sx * 1.15;
      zs.forEach((z, i) => {
        cyl(fb, 0.03, 0.03, 0.95, px, S, z, 0xd8c070, 8);
        cyl(fb, 0.14, 0.14, 0.03, px, S, z, 0xb89a50, 12);
        fb.add(new THREE.SphereGeometry(0.07, 10, 8), 0xe8d080, px, S + 1.0, z);
        if (i < zs.length - 1) rope(fb, V(px, S + 0.85, z), V(px, S + 0.85, zs[i + 1]), 0.16, 0.025, 0xb01830);
      });
    }
    pools.push({ x: cx, y: S, z: -5.2, size: 5.2, color: P.neonPink, k: 0.45 });
  }
  // Kafe masaları (Cafe Tropicana tentesi altı)
  {
    const cafe = info[6], s = cafe.shops[0];
    for (const tx of [s.x0 + 2.3, s.x0 + 5.6, s.x0 + 8.9]) {
      const tz = -6.1;
      cyl(fb, 0.33, 0.33, 0.04, tx, S + 0.72, tz, 0xf0e8dc, 14);
      cyl(fb, 0.04, 0.04, 0.72, tx, S, tz, 0x3a3a44, 6);
      cyl(fb, 0.2, 0.2, 0.03, tx, S, tz, 0x3a3a44, 10);
      for (const dz of [-0.62, 0.62]) {
        fb.ext(tx - 0.2, tx + 0.2, S + 0.42, S + 0.46, tz + dz - 0.2, tz + dz + 0.2, 0x20b3ae);
        fb.ext(tx - 0.2, tx + 0.2, S + 0.46, S + 0.85, tz + dz + Math.sign(dz) * 0.18 - 0.02, tz + dz + Math.sign(dz) * 0.18 + 0.02, 0x20b3ae);
        for (const [lx, lz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) fb.ext(tx + lx - 0.015, tx + lx + 0.015, S, S + 0.42, tz + dz + lz - 0.015, tz + dz + lz + 0.015, 0x3a3a44);
      }
      eb.add(new THREE.SphereGeometry(0.06, 8, 6), new THREE.Color(0xffc060).multiplyScalar(2), tx, S + 0.8, tz); // mum lambası
      pools.push({ x: tx, y: S, z: tz, size: 1.8, color: 0xffb060, k: 0.5 });
    }
  }

  // ---------------- ALAY / ARA SOKAK ----------------
  // Park etmiş araç (motor kapalı, farlar sönük) – ara sokak A
  {
    const T = CAR_TYPES.sports, M = T.build();
    const paint = new THREE.Color(0xe0508a);
    const recolor = (g, f) => { const a = g.getAttribute('color'); for (let i = 0; i < a.count; i++) a.setXYZ(i, f(a.getX(i), 0), f(a.getY(i), 1), f(a.getZ(i), 2)); };
    const pc = M.paint.clone(); recolor(pc, (v, ch) => paint.toArray()[ch] * v);
    const lt = M.lights.clone(); recolor(lt, (v) => Math.min(v, 1) * 0.18);
    const parts = [pc, M.trim.clone(), lt];
    const wg = wheelGeometry();
    for (const wz of M.wheelbase) for (const sx of [-1, 1]) {
      const w = wg.clone();
      w.applyMatrix4(new THREE.Matrix4().makeTranslation(sx * (M.W / 2 - 0.1), M.radius, wz));
      parts.push(w);
    }
    const merged = mergeGeometries(parts, false);
    const car = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5, envMapIntensity: 1.5 }));
    car.position.set(-16.45, 0.12, -10.6);
    car.rotation.y = Math.PI; // pruva ara sokağın içine
    car.castShadow = car.receiveShadow = true;
    car.name = 'parkedCar';
    group.add(car);
  }
  // Yangın merdiveni (Pink Pelican yan duvarı, x=-20)
  {
    const x0 = -20, z0 = -13, z1 = -10.8, steel = 0x2a2e38;
    const levels = [4.45, 7.65, 10.85];
    levels.forEach((y, i) => {
      fb.ext(x0, x0 + 1.2, y, y + 0.05, z0, z1, steel);
      fb.ext(x0 + 1.15, x0 + 1.2, y + 0.05, y + 1.0, z0, z1, steel);
      fb.ext(x0, x0 + 1.2, y + 0.95, y + 1.0, z0, z0 + 0.05, steel);
      fb.ext(x0, x0 + 1.2, y + 0.95, y + 1.0, z1 - 0.05, z1, steel);
      fb.ext(x0 + 1.15, x0 + 1.2, y + 0.9, y + 1.0, z0, z1, 0x4a5060);
      for (let zz = z0; zz <= z1; zz += 0.37) fb.ext(x0 + 1.14, x0 + 1.18, y + 0.05, y + 0.95, zz - 0.012, zz + 0.012, steel);
      // merdiven (bir üst seviyeye dik)
      if (i < levels.length - 1) {
        const top = levels[i + 1];
        for (const zz of [z0 + 0.3, z0 + 0.6]) fb.ext(x0 + 0.5, x0 + 0.54, y + 0.05, top + 1.0, zz - 0.015, zz + 0.015, steel);
        for (let r = y + 0.3; r < top; r += 0.3) fb.ext(x0 + 0.5, x0 + 0.54, r, r + 0.03, z0 + 0.3, z0 + 0.6, steel);
      }
    });
    // alt uç: sarkan merdiven
    for (const zz of [z0 + 0.3, z0 + 0.6]) fb.ext(x0 + 0.5, x0 + 0.54, 2.1, 4.5, zz - 0.015, zz + 0.015, steel);
    for (let r = 2.2; r < 4.4; r += 0.3) fb.ext(x0 + 0.5, x0 + 0.54, r, r + 0.03, z0 + 0.3, z0 + 0.6, steel);
    eb.ext(x0 + 0.02, x0 + 0.12, 4.0, 4.3, z1 + 0.3, z1 + 0.5, new THREE.Color(0xffc062).multiplyScalar(1.2)); // sönük duvar lambası
  }

  // ---------------- SAĞ KALDIRIM (SAHİL) ----------------
  for (const bx of [-24, 0, 36]) bench(fb, bx, 6.45, +1, 0xf0eadc, 0x2fb8b0); // denize bakan bankalar
  // Bisiklet (korkuluğa/duvar kenarına yaslı)
  {
    const bb = new GeoBatch(0), bike = 0xff4fa8;
    for (const z of [-0.55, 0.55]) {
      bb.add(new THREE.TorusGeometry(0.34, 0.025, 6, 20), 0x1a1a20, 0, 0.36, z, 0, Math.PI / 2, 0);
      bb.add(new THREE.TorusGeometry(0.34, 0.012, 4, 20), 0x909098, 0, 0.36, z, 0, Math.PI / 2, 0);
    }
    strut(bb, V(0, 0.36, -0.55), V(0, 0.68, -0.1), 0.022, bike);
    strut(bb, V(0, 0.68, -0.1), V(0, 0.7, 0.38), 0.022, bike);
    strut(bb, V(0, 0.36, -0.55), V(0, 0.7, 0.38), 0.022, bike);
    strut(bb, V(0, 0.7, 0.38), V(0, 0.36, 0.55), 0.022, bike);
    strut(bb, V(0, 0.68, -0.1), V(0, 0.36, -0.1), 0.02, bike);
    bb.ext(-0.04, 0.04, 0.78, 0.82, -0.22, 0.0, 0x20222a);
    bb.ext(-0.27, 0.27, 0.95, 0.98, 0.38, 0.42, 0x20222a);
    strut(bb, V(0, 0.7, 0.38), V(0, 0.97, 0.4), 0.02, 0xc8ccd6);
    fb.absorb(bb, new THREE.Matrix4().compose(V(41.5, S + 0.02, 7.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, Math.PI / 2, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0))), V(1, 1, 1)));
  }
  // Kum şeridi + pastel cankurtaran kulübesi
  {
    const sx0 = 19.5, sx1 = 26.3, sz0 = 4.5, sz1 = 7.3;
    fb.ext(sx0, sx1, S, S + 0.05, sz0, sz1, 0xd8c090);
    fb.ext(sx0 + 0.3, sx1 - 0.3, S + 0.05, S + 0.075, sz0 + 0.2, sz1 - 0.2, 0xe2cc9c);
    const hx = 23, hz = 5.9, mint = P.decoMint, coral = P.decoCoral;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) fb.ext(hx + dx * 1.0 - 0.06, hx + dx * 1.0 + 0.06, S + 0.05, S + 1.35, hz + dz * 0.8 - 0.06, hz + dz * 0.8 + 0.06, 0xe8e0d0);
    fb.ext(hx - 1.2, hx + 1.2, S + 1.35, S + 1.45, hz - 1.0, hz + 1.0, 0xe8e0d0); // platform
    fb.ext(hx - 0.95, hx + 0.95, S + 1.45, S + 3.15, hz - 0.75, hz + 0.75, mint);
    fb.ext(hx - 1.15, hx + 1.15, S + 3.15, S + 3.3, hz - 0.95, hz + 0.95, coral); // çatı
    fb.ext(hx - 0.85, hx + 0.85, S + 3.3, S + 3.5, hz - 0.8, hz + 0.8, shade(coral, 0.85));
    fb.ext(hx - 0.2, hx + 0.2, S + 1.45, S + 2.6, hz + 0.75, hz + 0.78, 0x2a2630); // kapı
    for (let k = 0; k < 4; k++) fb.ext(hx - 0.35, hx + 0.35, S + 0.1 + k * 0.32, S + 0.16 + k * 0.32, hz + 1.0 + (3 - k) * 0.13 - 0.1, hz + 1.0 + (3 - k) * 0.13 + 0.1, 0xd8c8a8); // basamaklar
    strut(fb, V(hx + 0.95, S + 3.4, hz + 0.6), V(hx + 0.95, S + 5.2, hz + 0.6), 0.03, 0xd8d8e0); // bayrak direği
    eb.ext(hx + 0.95, hx + 1.55, S + 4.7, S + 5.15, hz + 0.58, hz + 0.62, new THREE.Color(P.neonPink).multiplyScalar(1.6)); // bayrak
    eb.ext(hx - 1.15, hx + 1.15, S + 3.12, S + 3.15, hz + 0.93, hz + 0.97, new THREE.Color(P.neonCyan).multiplyScalar(1.8)); // neon şerit
    eb.ext(hx - 0.85, hx + 0.85, S + 1.52, S + 1.56, hz + 0.76, hz + 0.8, new THREE.Color(P.neonCyan).multiplyScalar(1.8));
    eb.ext(hx - 0.8, hx - 0.25, S + 1.9, S + 2.5, hz + 0.76, hz + 0.78, new THREE.Color(0xffc062).multiplyScalar(1.5)); // pencere
    eb.ext(hx + 0.4, hx + 0.8, S + 1.9, S + 2.5, hz + 0.76, hz + 0.78, new THREE.Color(0xffc062).multiplyScalar(1.5));
    pools.push({ x: hx, y: S + 0.08, z: hz + 0.8, size: 6.5, color: P.neonCyan, k: 0.55 }, { x: hx, y: S + 0.08, z: hz, size: 5, color: P.neonPink, k: 0.4 });
  }

  // ---------------- Birleştirme ----------------
  const fm = new THREE.Mesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.2, side: THREE.DoubleSide }));
  fm.name = 'furniture';
  fm.castShadow = fm.receiveShadow = true;
  group.add(fm);
  const em = new THREE.Mesh(eb.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  em.name = 'furnitureLit';
  group.add(em);
  const gm = new THREE.Mesh(
    mergeGeometries(glass, false),
    new THREE.MeshStandardMaterial({ color: 0xa8d0e8, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.4, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 })
  );
  gm.name = 'furnitureGlass';
  gm.renderOrder = 2;
  group.add(gm);

  const pm = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: getRadial(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    pools.length
  );
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  pools.forEach((p, i) => {
    pm.setMatrixAt(i, m4.compose(V(p.x, p.y + 0.014, p.z), new THREE.Quaternion(), V(p.size, 1, p.size)));
    pm.setColorAt(i, col.set(p.color).multiplyScalar(p.k));
  });
  pm.renderOrder = 2;
  pm.name = 'furnitureGlow';
  group.add(pm);

  return { group };
}
