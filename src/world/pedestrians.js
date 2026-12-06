// B1: yayalar — prosedürel instanced siluetler (gövde, kafa, iki bacak). Kaldırımda yürüyenler, koşucu, patenci,
// kulüp kuyruğu + kapıcı ve yaya geçidinden karşıya geçenler (araçlar gerçekten durur: trafficSystem yieldReq/pedOn).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT } from '../config.js';
import { createRng } from '../utils/random.js';

const CH = LAYOUT.curbHeight;
const LEFT_Z = -5.2, RIGHT_Z = 5.15;
const WRAP = 59;

const SHIRTS = [0xff7ac0, 0x7fe8d0, 0xf4f0e6, 0x39c0ff, 0xb07aff, 0xff9a4a, 0x20202a, 0xffe66a, 0xff5a6a];
const PANTS = [0xf4f0e6, 0x2a3a6a, 0xe8b8a0, 0x20202a, 0x6ad0c0, 0xcfd6e8];
const SKINS = [0xf0c8a8, 0xd9a07a, 0xa8714a, 0x6b4328, 0xffdcc0];

function paintGeo(g, fn) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const p = g.getAttribute('position'), a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); a[i * 3] = v; a[i * 3 + 1] = v; a[i * 3 + 2] = v; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

function torsoGeometry() {
  const parts = [
    new THREE.BoxGeometry(0.44, 0.6, 0.25).translate(0, 1.18, 0),
    new THREE.BoxGeometry(0.1, 0.56, 0.11).translate(-0.28, 1.17, 0),
    new THREE.BoxGeometry(0.1, 0.56, 0.11).translate(0.28, 1.17, 0),
  ].map((g) => paintGeo(g, (x, y) => (y < 0.95 ? 0.85 : 1)));
  return mergeGeometries(parts, false);
}
function headGeometry() {
  const parts = [
    new THREE.SphereGeometry(0.115, 10, 8).translate(0, 1.64, 0),
    new THREE.CylinderGeometry(0.05, 0.06, 0.1, 6).translate(0, 1.52, 0),
  ].map((g) => paintGeo(g, (x, y) => (y > 1.68 ? 0.22 : 1))); // saç = koyu üst kısım
  return mergeGeometries(parts, false);
}
function legGeometry() {
  return paintGeo(new THREE.BoxGeometry(0.17, 0.88, 0.2).translate(0, -0.44, 0), (x, y) => (y < -0.78 ? 0.16 : 1)); // ayakkabı
}

export function createPedestrians({ traffic, buildingsInfo }) {
  const rng = createRng(5555);
  const group = new THREE.Group();
  group.name = 'pedestrians';

  const people = [];
  const add = (p) => { p.i = people.length; people.push(p); return p; };
  const base = () => ({
    shirt: rng.pick(SHIRTS), pants: rng.pick(PANTS), skin: rng.pick(SKINS), scale: rng.range(0.94, 1.07),
    phase: rng.range(0, 6.28), x: 0, z: 0, y: CH, yaw: 0, speed: 0, amp: 0.55, rate: 4.2, active: true, bob: 0.03,
  });

  // --- Kaldırım yürüyüşçüleri ---
  const walkerDefs = [
    [-1, +1], [-1, -1], [-1, +1], [-1, -1], [+1, +1], [+1, -1], [+1, +1], [+1, -1], [+1, -1],
  ];
  walkerDefs.forEach(([side, dir], k) => {
    const sp = rng.range(1.05, 1.5);
    const z = side < 0 ? LEFT_Z + (dir > 0 ? -0.2 : 0.35) + rng.range(-0.12, 0.12) : RIGHT_Z + (dir > 0 ? -0.1 : 0.32) + rng.range(-0.08, 0.08);
    add({ ...base(), kind: 'walker', x: rng.range(-WRAP, WRAP), z, dir, speed: sp, yaw: dir > 0 ? Math.PI / 2 : -Math.PI / 2, amp: 0.55 + sp * 0.1 });
    if (k === 0 || k === 5) { // çiftler: yanında ikinci kişi
      const q = people[people.length - 1];
      add({ ...base(), kind: 'walker', x: q.x - dir * 0.62, z: q.z + 0.1, dir, speed: sp, yaw: q.yaw, amp: q.amp });
    }
  });
  // koşucular + patenci (sahil kaldırımı)
  add({ ...base(), kind: 'jogger', x: -30, z: RIGHT_Z - 0.15, dir: +1, speed: 2.9, yaw: Math.PI / 2, amp: 0.95, rate: 3.2, bob: 0.06, shirt: 0xff5a6a });
  add({ ...base(), kind: 'jogger', x: 40, z: RIGHT_Z + 0.2, dir: -1, speed: 2.6, yaw: -Math.PI / 2, amp: 0.9, rate: 3.2, bob: 0.06, shirt: 0x39c0ff });
  add({ ...base(), kind: 'skater', x: -10, z: RIGHT_Z - 0.35, dir: +1, speed: 3.9, yaw: Math.PI / 2, amp: 0.28, rate: 1.5, bob: 0.015, shirt: 0xb07aff, pants: 0xf4f0e6 });

  // --- Kulüp kuyruğu + kapıcı ---
  const club = buildingsInfo[4], cs = club.shops[0];
  const cx = cs.door === 'left' ? cs.x0 + 0.35 + 0.55 : cs.x1 - 0.35 - 0.55;
  const side = cx - cs.x0 > cs.x1 - cx ? -1 : +1;
  for (let k = 0; k < 6; k++) {
    add({ ...base(), kind: 'queue', x: cx + side * (1.75 + k * 0.78), z: -4.55 + rng.range(-0.1, 0.1), yaw: -side * Math.PI / 2 + rng.range(-0.3, 0.3), speed: 0, amp: 0.05, bob: 0.008 });
  }
  add({ ...base(), kind: 'queue', x: cx + side * 0.55, z: -4.15, yaw: 0, speed: 0, amp: 0.02, bob: 0, scale: 1.13, shirt: 0x14141a, pants: 0x14141a, skin: 0x8a5a3a });

  // --- Yaya geçidinden geçenler ---
  const XW = traffic.crossing;
  const crossers = [];
  for (let k = 0; k < 3; k++) {
    const p = add({ ...base(), kind: 'crosser', active: false, mode: 'hidden', timer: 4 + k * 9 + rng.range(0, 6), from: 1, speed: 1.4, amp: 0.6 });
    crossers.push(p);
  }

  // --- Mesh'ler ---
  const N = people.length;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05, emissive: 0x14081c, emissiveIntensity: 1 });
  const torso = new THREE.InstancedMesh(torsoGeometry(), mat, N);
  const head = new THREE.InstancedMesh(headGeometry(), mat, N);
  const legL = new THREE.InstancedMesh(legGeometry(), mat, N);
  const legR = new THREE.InstancedMesh(legGeometry(), mat, N);
  const col = new THREE.Color();
  people.forEach((p, i) => {
    torso.setColorAt(i, col.set(p.shirt));
    head.setColorAt(i, col.set(p.skin));
    legL.setColorAt(i, col.set(p.pants));
    legR.setColorAt(i, col.set(p.pants));
  });
  [[torso, 'pedTorsos'], [head, 'pedHeads'], [legL, 'pedLegsL'], [legR, 'pedLegsR']].forEach(([m, n]) => { m.name = n; m.frustumCulled = false; group.add(m); });

  const _B = new THREE.Matrix4(), _M = new THREE.Matrix4(), _L = new THREE.Matrix4(), _R = new THREE.Matrix4();
  const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  function pose(p, t) {
    const walkSin = Math.sin(p.phase);
    const bob = Math.abs(walkSin) * p.bob;
    _q.setFromAxisAngle(Y, p.yaw);
    _B.compose(_v.set(p.x, p.y + bob, p.z), _q, _s.setScalar(p.scale));
    torso.setMatrixAt(p.i, _B);
    head.setMatrixAt(p.i, _B);
    const swing = walkSin * p.amp;
    const lean = p.kind === 'skater' ? 0.25 : 0;
    for (const [mesh, sx, a] of [[legL, -0.105, swing + lean], [legR, 0.105, -swing + lean * 0.4]]) {
      _L.makeTranslation(sx, 0.88, 0);
      _R.makeRotationX(a);
      _M.copy(_B).multiply(_L).multiply(_R);
      mesh.setMatrixAt(p.i, _M);
    }
  }
  function hide(p) {
    for (const m of [torso, head, legL, legR]) m.setMatrixAt(p.i, zero);
  }

  function update(t, dt) {
    let waiting = false, onRoad = false;
    for (const p of people) {
      if (p.kind === 'walker' || p.kind === 'jogger' || p.kind === 'skater') {
        p.x += p.dir * p.speed * dt;
        if (p.x > WRAP) p.x = -WRAP; else if (p.x < -WRAP) p.x = WRAP;
        p.phase += p.speed * p.rate * dt;
      } else if (p.kind === 'queue') {
        p.phase += dt * 1.1; // hafif sallanma
      } else if (p.kind === 'crosser') {
        if (p.mode === 'hidden') {
          p.timer -= dt;
          if (p.timer <= 0) {
            p.mode = 'wait'; p.wait = 0; p.active = true;
            p.from = rng.chance(0.5) ? -1 : 1;                    // -1: sol (bina) kaldırımı, +1: sahil kaldırımı
            p.x = XW.x + rng.range(-1.1, 1.1);
            p.z = p.from * 4.2; p.y = CH;
            p.yaw = p.from > 0 ? Math.PI : 0;                      // yola bakar
            p.shirt = rng.pick(SHIRTS); p.pants = rng.pick(PANTS);
            torso.setColorAt(p.i, col.set(p.shirt)); legL.setColorAt(p.i, col.set(p.pants)); legR.setColorAt(p.i, col.set(p.pants));
            torso.instanceColor.needsUpdate = legL.instanceColor.needsUpdate = legR.instanceColor.needsUpdate = true;
          }
        } else if (p.mode === 'wait') {
          p.wait += dt;
          waiting = true;
          if (p.wait > 1.6 && traffic.pedSafe(0) && traffic.pedSafe(1)) p.mode = 'cross';
        } else if (p.mode === 'cross') {
          p.z -= p.from * 1.45 * dt;
          p.phase += 1.45 * 4.2 * dt;
          onRoad = true;
          p.y = CH * THREE.MathUtils.smoothstep(Math.abs(p.z), 3.45, 3.8);
          if (Math.abs(p.z) > 4.2 && Math.sign(p.z) === -p.from) { p.mode = 'leave'; p.leave = rng.range(5, 9); p.dir = rng.chance(0.5) ? 1 : -1; p.yaw = p.dir * Math.PI / 2; }
        } else if (p.mode === 'leave') {
          p.x += p.dir * 1.3 * dt;
          p.phase += 1.3 * 4.2 * dt;
          p.leave -= dt;
          if (p.leave <= 0) { p.mode = 'hidden'; p.active = false; p.timer = rng.range(14, 38); }
        }
        // dikkat: yola adım atmış ya da basmak üzere olanlar
        if (p.mode === 'cross' && Math.abs(p.z) < 4.0) onRoad = true;
      }
      if (p.active) pose(p, t); else hide(p);
    }
    traffic.state.yieldReq[0] = traffic.state.yieldReq[1] = waiting;
    traffic.state.pedOn = onRoad;
    for (const m of [torso, head, legL, legR]) m.instanceMatrix.needsUpdate = true;
  }
  update(0, 0.016);

  return { group, update, count: N };
}
