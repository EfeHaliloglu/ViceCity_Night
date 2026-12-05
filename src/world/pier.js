// M5: ahşap iskele — tahtalar (instanced), kazıklar (instanced), halat korkuluk, T-baş, kulübe, bank, lamba, can simidi.
import * as THREE from 'three';
import { LAYOUT, PALETTE } from '../config.js';
import { GeoBatch, shade } from '../utils/geometryHelpers.js';
import { getWood, getRadial } from '../utils/canvasTextures.js';
import { createRng } from '../utils/random.js';

const X = LAYOUT.pier.x;
const DECK_TOP = 0.74;
const WATER = LAYOUT.sea.y;
const HALF = 1.5; // dar kısım yarı genişlik
const HEAD = { z0: 26, z1: 30, half: 3.5 };
const Z_START = 7.5;

export function createPier() {
  const rng = createRng(9090);
  const group = new THREE.Group();
  group.name = 'pier';

  // ---- Tahtalar ----
  const boards = [];
  const T = 0.235;
  for (let z = Z_START + 0.11; z < HEAD.z0; z += T) boards.push({ z, half: HALF });
  for (let z = HEAD.z0 + 0.11; z < HEAD.z1; z += T) boards.push({ z, half: HEAD.half });
  const wood = getWood();
  const bm = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.08, 0.205),
    new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85, envMapIntensity: 0.4 }),
    boards.length
  );
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  const base = new THREE.Color(0x8a5f3c);
  boards.forEach((b, i) => {
    bm.setMatrixAt(i, m4.compose(new THREE.Vector3(X, DECK_TOP - 0.04, b.z), new THREE.Quaternion(), new THREE.Vector3(b.half * 2 - 0.02, 1, 1)));
    c.copy(base).offsetHSL(rng.range(-0.015, 0.015), rng.range(-0.05, 0.05), rng.range(-0.07, 0.05));
    bm.setColorAt(i, c);
  });
  bm.name = 'pierBoards';
  bm.receiveShadow = true;
  group.add(bm);

  // ---- Kiriş, kulübe, bank vb. (tek birleşik mesh) ----
  const b = new GeoBatch(0);
  const dark = 0x4a3524, dk2 = 0x3a2a1c;
  // boyuna kirişler + enine kirişler
  for (const dx of [-1.1, 0, 1.1]) b.ext(X + dx - 0.08, X + dx + 0.08, 0.45, 0.66, Z_START, HEAD.z0, dark);
  for (let z = 9; z < HEAD.z0; z += 2.5) b.ext(X - HALF, X + HALF, 0.38, 0.5, z - 0.07, z + 0.07, dk2);
  for (const dx of [-3.0, -1.5, 0, 1.5, 3.0]) b.ext(X + dx - 0.08, X + dx + 0.08, 0.45, 0.66, HEAD.z0, HEAD.z1, dark);
  for (const z of [26.6, 28, 29.4]) b.ext(X - HEAD.half, X + HEAD.half, 0.38, 0.5, z - 0.07, z + 0.07, dk2);
  // giriş basamakları
  const stepC = 0x8a8792;
  b.ext(X - 1.45, X + 1.45, 0.0, 0.34, 5.9, 6.5, stepC);
  b.ext(X - 1.45, X + 1.45, 0.0, 0.53, 6.5, 7.0, shade(stepC, 1.1));
  b.ext(X - 1.45, X + 1.45, 0.0, 0.70, 7.0, 7.5, shade(stepC, 1.2));
  // korkuluk direkleri + halatlar
  const hemp = 0xb89a6a;
  const posts = [];
  for (let z = 9.5; z <= 25.5; z += 2.0) posts.push(z);
  for (const sx of [-1, 1]) {
    const px = X + sx * (HALF - 0.05);
    posts.forEach((z, i) => {
      b.ext(px - 0.05, px + 0.05, DECK_TOP, DECK_TOP + 1.05, z - 0.05, z + 0.05, 0x6a4a30);
      b.add(new THREE.SphereGeometry(0.075, 8, 6), 0x7a5a3a, px, DECK_TOP + 1.08, z);
      if (i < posts.length - 1) {
        const z2 = posts[i + 1];
        for (const [y, sag] of [[1.0, 0.14], [0.55, 0.12]]) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(px, DECK_TOP + y, z), new THREE.Vector3(px, DECK_TOP + y - sag, (z + z2) / 2), new THREE.Vector3(px, DECK_TOP + y, z2),
          ]);
          b.add(new THREE.TubeGeometry(curve, 8, 0.018, 5), hemp, 0, 0, 0);
        }
      }
    });
  }
  // T-baş: köşe direkleri (bağlama babaları) + kenar halatları
  for (const [dx, z] of [[-3.4, 26.1], [3.4, 26.1], [-3.4, 29.9], [3.4, 29.9], [0, 29.9]]) {
    b.add(new THREE.CylinderGeometry(0.1, 0.12, 0.5, 8), 0x5a4030, X + dx, DECK_TOP + 0.25, z);
    b.add(new THREE.CylinderGeometry(0.15, 0.1, 0.1, 8), 0x6a4a30, X + dx, DECK_TOP + 0.55, z);
  }
  // kulübe (pastel art deco, solda)
  const hx = X - 2.1, hz = 28.2, mint = PALETTE.decoMint, coral = PALETTE.decoCoral;
  b.ext(hx - 1.2, hx + 1.2, DECK_TOP, DECK_TOP + 2.3, hz - 1.0, hz + 1.0, mint);
  b.ext(hx - 1.35, hx + 1.35, DECK_TOP + 2.3, DECK_TOP + 2.5, hz - 1.15, hz + 1.2, coral);
  b.ext(hx - 1.0, hx + 1.0, DECK_TOP + 2.5, DECK_TOP + 2.75, hz - 0.9, hz + 1.0, shade(coral, 0.9));
  b.ext(hx - 1.25, hx + 1.25, DECK_TOP + 1.9, DECK_TOP + 1.97, hz + 1.0, hz + 1.06, 0xf4efe8); // kornis çizgisi
  b.ext(hx + 0.1, hx + 0.9, DECK_TOP, DECK_TOP + 1.8, hz + 1.0, hz + 1.04, 0x2a2630); // kapı
  b.ext(hx - 0.95, hx - 0.15, DECK_TOP + 0.85, DECK_TOP + 1.65, hz + 1.0, hz + 1.03, 0x2a2630); // pencere çerçevesi
  // can simidi (kulübe duvarında): beyaz halka + 4 kırmızı yay
  const lbx = hx - 1.0, lby = DECK_TOP + 1.5, lbz = hz + 1.08;
  const lbw = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.07, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xf4efe8, roughness: 0.7 })
  );
  lbw.position.set(lbx, lby, lbz);
  group.add(lbw);
  for (let k = 0; k < 4; k++) {
    const arc = new THREE.TorusGeometry(0.27, 0.075, 8, 6, Math.PI / 4);
    arc.rotateZ(k * Math.PI / 2 + Math.PI / 8);
    b.add(arc, 0xe03a3a, lbx, lby - DECK_TOP + DECK_TOP, lbz + 0.005);
  }
  // bank (sağda, denize bakan)
  const bx = X + 2.0, bz = 28.9;
  b.ext(bx - 0.9, bx + 0.9, DECK_TOP + 0.42, DECK_TOP + 0.48, bz - 0.25, bz + 0.25, 0xe8e0d0);
  b.ext(bx - 0.9, bx + 0.9, DECK_TOP + 0.62, DECK_TOP + 1.05, bz - 0.28, bz - 0.22, 0xe8e0d0);
  for (const dx of [-0.8, 0.8]) b.ext(bx + dx - 0.04, bx + dx + 0.04, DECK_TOP, DECK_TOP + 0.42, bz - 0.22, bz + 0.22, 0x2a2630);

  // retro lamba direkleri (iskele ucu + orta)
  const lampSpots = [[X - 3.3, 29.6], [X + 3.3, 29.6], [X - HALF + 0.05, 17.5]];
  for (const [lx, lz] of lampSpots) {
    b.add(new THREE.CylinderGeometry(0.05, 0.08, 3.0, 8), 0x2b3340, lx, DECK_TOP + 1.5, lz);
    b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 8), 0x8a2a66, lx, DECK_TOP + 3.05, lz);
    b.add(new THREE.ConeGeometry(0.3, 0.2, 10), 0x2b3340, lx, DECK_TOP + 3.38, lz);
  }
  const geo = b.build();
  const hardware = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1, side: THREE.DoubleSide }));
  hardware.name = 'pierHardware';
  hardware.castShadow = hardware.receiveShadow = true;
  group.add(hardware);

  // ---- Kazıklar (instanced) ----
  const piles = [];
  for (let z = 9; z <= 25; z += 2.5) piles.push([X - HALF + 0.1, z], [X + HALF - 0.1, z]);
  for (const z of [26.4, 28.2, 29.8]) for (const dx of [-3.3, -1.1, 1.1, 3.3]) piles.push([X + dx, z]);
  const pm = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.13, 0.15, 1, 9),
    new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.95 }),
    piles.length
  );
  piles.forEach(([px, pz], i) => {
    const top = 0.55 + rng.range(-0.05, 0.1), bottom = -2.8;
    pm.setMatrixAt(i, m4.compose(new THREE.Vector3(px, (top + bottom) / 2, pz), new THREE.Quaternion(), new THREE.Vector3(1, top - bottom, 1)));
  });
  pm.name = 'pierPiles';
  group.add(pm);

  // ---- Lamba küreleri + halo ----
  const gl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.19, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), lampSpots.length);
  const sod = new THREE.Color(PALETTE.sodiumLamp);
  const hp = new Float32Array(lampSpots.length * 3);
  lampSpots.forEach(([lx, lz], i) => {
    gl.setMatrixAt(i, m4.makeTranslation(lx, DECK_TOP + 3.22, lz));
    gl.setColorAt(i, c.copy(sod).multiplyScalar(2.2));
    hp.set([lx, DECK_TOP + 3.22, lz], i * 3);
  });
  gl.name = 'pierLampGlobes';
  group.add(gl);
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  const halo = new THREE.Points(hg, new THREE.PointsMaterial({
    map: getRadial(), color: sod.clone().multiplyScalar(1.1), size: 2.2, sizeAttenuation: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.frustumCulled = false;
  halo.name = 'pierHalos';
  group.add(halo);

  // kulübe penceresi (yanık) + zemin ışık havuzları
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc062).multiplyScalar(1.6) }));
  win.position.set(hx - 0.55, DECK_TOP + 1.25, hz + 1.045);
  group.add(win);
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: getRadial(), color: sod.clone().multiplyScalar(0.7), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    lampSpots.length
  );
  lampSpots.forEach(([lx, lz], i) => pools.setMatrixAt(i, m4.compose(new THREE.Vector3(lx, DECK_TOP + 0.012, lz), new THREE.Quaternion(), new THREE.Vector3(5.5, 1, 5.5))));
  pools.renderOrder = 2;
  group.add(pools);

  return { group, DECK_TOP, WATER, head: HEAD };
}
