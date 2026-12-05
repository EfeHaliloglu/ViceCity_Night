// M6: trafik — havuzlu (instanced) araçlar, IDM takip modeli (çarpışma yok), şeritli spawn/despawn.
import * as THREE from 'three';
import { LAYOUT } from '../config.js';
import { createRng } from '../utils/random.js';
import { getRadial, getBeam } from '../utils/canvasTextures.js';
import { CAR_TYPES, wheelGeometry } from './carFactory.js';

const SLOTS_PER_TYPE = 6;
const MAX_PER_LANE = 4;
const SPAWN_X = LAYOUT.spawnX;
const CROSSWALK = { x0: -10, x1: 2 };
const IDM = { a: 3.0, b: 3.2, s0: 2.6 };

export function createTraffic() {
  const rng = createRng(31337);
  const group = new THREE.Group();
  group.name = 'traffic';
  const state = { density: 1, running: true };

  // ---- Modeller + instanced mesh'ler ----
  const types = {};
  const names = Object.keys(CAR_TYPES);
  let globalCount = 0;
  const paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.55, envMapIntensity: 1.7 });
  const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.4, envMapIntensity: 1.3 });
  const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const name of names) {
    const def = CAR_TYPES[name];
    const model = def.build();
    const mk = (geo, mat, nm) => {
      const m = new THREE.InstancedMesh(geo, mat, SLOTS_PER_TYPE);
      m.name = `${name}:${nm}`;
      m.frustumCulled = false;
      for (let i = 0; i < SLOTS_PER_TYPE; i++) m.setMatrixAt(i, zero);
      group.add(m);
      return m;
    };
    const paint = mk(model.paint, paintMat, 'paint');
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < SLOTS_PER_TYPE; i++) paint.setColorAt(i, white);
    paint.castShadow = true;
    types[name] = {
      name, def, model, paint,
      trim: mk(model.trim, trimMat, 'trim'),
      lights: mk(model.lights, lightMat, 'lights'),
      free: Array.from({ length: SLOTS_PER_TYPE }, (_, i) => i),
      base: globalCount,
    };
    globalCount += SLOTS_PER_TYPE;
  }
  const TOTAL = globalCount;

  // tekerlekler (tek instanced mesh)
  const wheels = new THREE.InstancedMesh(
    wheelGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 }),
    TOTAL * 4
  );
  wheels.name = 'wheels';
  wheels.frustumCulled = false;
  for (let i = 0; i < TOTAL * 4; i++) wheels.setMatrixAt(i, zero);
  group.add(wheels);

  // gölge lekesi, far huzmesi, stop parıltısı (instanced decal'lar)
  const flat = (w, d, z0 = 0) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, 0, z0);
  const shadows = new THREE.InstancedMesh(
    flat(2.3, 5.4),
    new THREE.MeshBasicMaterial({ map: getRadial(), color: 0x000000, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    TOTAL
  );
  const beams = new THREE.InstancedMesh(
    flat(3.6, 9, 6.7),
    new THREE.MeshBasicMaterial({ map: getBeam(), color: new THREE.Color(0xffe6b0).multiplyScalar(0.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    TOTAL
  );
  const tails = new THREE.InstancedMesh(
    flat(3.2, 3.2, -3.3),
    new THREE.MeshBasicMaterial({ map: getRadial(), color: new THREE.Color(0xff2a2a).multiplyScalar(0.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    TOTAL
  );
  for (const m of [shadows, beams, tails]) {
    for (let i = 0; i < TOTAL; i++) m.setMatrixAt(i, zero);
    m.frustumCulled = false;
    m.renderOrder = 2;
    group.add(m);
  }
  shadows.name = 'carShadows'; beams.name = 'headlightBeams'; tails.name = 'taillightGlow';
  shadows.renderOrder = 1;

  // far/stop halo noktaları (Points)
  const hpos = new Float32Array(TOTAL * 4 * 3), hcol = new Float32Array(TOTAL * 4 * 3);
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(hpos, 3));
  hg.setAttribute('color', new THREE.BufferAttribute(hcol, 3));
  const halos = new THREE.Points(hg, new THREE.PointsMaterial({
    map: getRadial(), vertexColors: true, size: 1.1, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halos.frustumCulled = false;
  halos.name = 'carHalos';
  halos.renderOrder = 5;
  group.add(halos);

  // ---- Araç nesneleri (önceden oluşturulur; havuzdan alınır/bırakılır) ----
  const cars = [];
  for (const name of names) {
    for (let i = 0; i < SLOTS_PER_TYPE; i++) {
      cars.push({ type: name, slot: i, g: types[name].base + i, active: false, spin: 0 });
    }
  }
  const lanes = [
    { z: LAYOUT.lanes.right, dir: +1, timer: 0.5, cars: [] },
    { z: LAYOUT.lanes.left, dir: -1, timer: 2.0, cars: [] },
  ];

  // ---- Yardımcılar ----
  const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _l = new THREE.Matrix4(), _r = new THREE.Matrix4();
  const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
  const col = new THREE.Color();
  const HEAD_C = new THREE.Color(0xfff0c8), TAIL_C = new THREE.Color(0xff2a2a);

  function pickType() {
    const avail = names.filter((n) => types[n].free.length);
    if (!avail.length) return null;
    const total = avail.reduce((s, n) => s + CAR_TYPES[n].weight, 0);
    let r = rng.next() * total;
    for (const n of avail) { r -= CAR_TYPES[n].weight; if (r <= 0) return n; }
    return avail[0];
  }

  function spawn(lane) {
    const name = pickType();
    if (!name) return false;
    const T = types[name];
    const slot = T.free.pop();
    const car = cars.find((c) => c.type === name && c.slot === slot);
    const v0 = rng.range(10, 18);
    Object.assign(car, {
      active: true, lane, v0, v: v0, s: -SPAWN_X, T: rng.range(1.1, 1.6), len: T.model.L,
      jitter: rng.range(-0.14, 0.14), slowCross: rng.chance(0.18), accel: 0, pitch: 0,
      phase: rng.range(0, 6.28), freq: rng.range(5, 9), spin: rng.range(0, 6.28),
    });
    T.paint.setColorAt(slot, col.set(rng.pick(T.def.paints)));
    T.paint.instanceColor.needsUpdate = true;
    // lider hızına uyarla (arkadan çarpma olmasın)
    const lead = leaderOf(car, lane);
    if (lead) car.v = Math.min(car.v, lead.v);
    lane.cars.push(car);
    return true;
  }

  function release(car) {
    car.active = false;
    types[car.type].free.push(car.slot);
    const T = types[car.type];
    T.paint.setMatrixAt(car.slot, zero); T.trim.setMatrixAt(car.slot, zero); T.lights.setMatrixAt(car.slot, zero);
    for (let k = 0; k < 4; k++) wheels.setMatrixAt(car.g * 4 + k, zero);
    shadows.setMatrixAt(car.g, zero); beams.setMatrixAt(car.g, zero); tails.setMatrixAt(car.g, zero);
    for (let k = 0; k < 4; k++) { const i = (car.g * 4 + k) * 3; hcol[i] = hcol[i + 1] = hcol[i + 2] = 0; }
    for (const m of [T.paint, T.trim, T.lights, wheels, shadows, beams, tails]) m.instanceMatrix.needsUpdate = true;
    hg.attributes.color.needsUpdate = true;
  }

  /** Aynı şeritte, ilerleme yönünde en yakın öndeki araç */
  function leaderOf(car, lane) {
    let best = null;
    for (const c of lane.cars) {
      if (c === car || !c.active) continue;
      if (c.s > car.s && (!best || c.s < best.s)) best = c;
    }
    return best;
  }

  function update(dt) {
    dt = Math.min(dt, 0.1);
    // spawn
    for (const lane of lanes) {
      lane.timer -= dt;
      if (lane.timer <= 0 && lane.cars.length < MAX_PER_LANE) {
        const first = lane.cars.reduce((m, c) => (m === null || c.s < m.s ? c : m), null);
        const clear = !first || (first.s - -SPAWN_X) - first.len > 14;
        if (clear && spawn(lane)) lane.timer = rng.range(2, 5) / state.density;
        else if (!clear) lane.timer = 0.4;
      }
    }
    // fizik
    for (const lane of lanes) {
      for (let i = lane.cars.length - 1; i >= 0; i--) {
        const car = lane.cars[i];
        const x = car.s * lane.dir;
        const lead = leaderOf(car, lane);
        const v0 = car.slowCross && x > CROSSWALK.x0 && x < CROSSWALK.x1 ? 5.5 : car.v0;
        let acc = IDM.a * (1 - Math.pow(car.v / v0, 4));
        if (lead) {
          const gap = Math.max(0.1, lead.s - car.s - (lead.len + car.len) / 2);
          const dv = car.v - lead.v;
          const sStar = IDM.s0 + Math.max(0, car.v * car.T + (car.v * dv) / (2 * Math.sqrt(IDM.a * IDM.b)));
          acc -= IDM.a * Math.pow(sStar / gap, 2);
        }
        acc = Math.max(-9, Math.min(IDM.a, acc));
        car.accel += (acc - car.accel) * Math.min(1, dt * 6);
        car.v = Math.max(0, car.v + acc * dt);
        car.s += car.v * dt;
        car.spin += (car.v * dt) / types[car.type].model.radius;
        if (car.s > SPAWN_X) { lane.cars.splice(i, 1); release(car); }
      }
    }
  }

  function render(t) {
    for (const lane of lanes) {
      for (const car of lane.cars) {
        const T = types[car.type], M = T.model;
        const x = car.s * lane.dir;
        const bob = 0.012 * Math.sin(t * car.freq + car.phase) + 0.004 * Math.sin(t * car.freq * 2.3 + car.phase);
        const pitch = -car.accel * 0.006 + 0.003 * Math.sin(t * car.freq * 0.8 + car.phase);
        const roll = 0.004 * Math.sin(t * car.freq * 1.3 + car.phase * 2);
        const yaw = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        const z = lane.z + car.jitter;
        _q.setFromEuler(_e.set(pitch, yaw, roll));
        _m.compose(_v.set(x, bob, z), _q, _one);
        T.paint.setMatrixAt(car.slot, _m);
        T.trim.setMatrixAt(car.slot, _m);
        T.lights.setMatrixAt(car.slot, _m);
        // tekerlekler: gövde matrisi × konum × dönüş
        let k = 0;
        for (const wz of M.wheelbase) {
          for (const sx of [-1, 1]) {
            _l.makeTranslation(sx * (M.W / 2 - 0.1), M.radius, wz);
            _r.makeRotationX(car.spin);
            _w.multiplyMatrices(_m, _l).multiply(_r);
            wheels.setMatrixAt(car.g * 4 + k++, _w);
          }
        }
        // zemin decal'ları (gövde bob'u olmadan)
        _q.setFromEuler(_e.set(0, yaw, 0));
        _w.compose(_v.set(x, 0.012, z), _q, _one);
        shadows.setMatrixAt(car.g, _w);
        beams.setMatrixAt(car.g, _w);
        tails.setMatrixAt(car.g, _w);
        // halo noktaları
        const sy = Math.sin(yaw), cy = Math.cos(yaw);
        const place = (lx, ly, lz, c, idx) => {
          const wx = x + lx * cy + lz * sy, wz2 = z - lx * sy + lz * cy;
          const i = (car.g * 4 + idx) * 3;
          hpos[i] = wx; hpos[i + 1] = ly + bob; hpos[i + 2] = wz2;
          hcol[i] = c.r; hcol[i + 1] = c.g; hcol[i + 2] = c.b;
        };
        place(-M.head.x, M.head.y, M.head.z, HEAD_C, 0);
        place(M.head.x, M.head.y, M.head.z, HEAD_C, 1);
        place(-M.tail.x, M.tail.y, M.tail.z, TAIL_C, 2);
        place(M.tail.x, M.tail.y, M.tail.z, TAIL_C, 3);
      }
    }
    for (const m of Object.values(types)) for (const mm of [m.paint, m.trim, m.lights]) mm.instanceMatrix.needsUpdate = true;
    for (const m of [wheels, shadows, beams, tails]) m.instanceMatrix.needsUpdate = true;
    hg.attributes.position.needsUpdate = true;
    hg.attributes.color.needsUpdate = true;
  }

  // Başlangıçta yol boş olmasın: birkaç aracı yola yay (ilerletilmiş simülasyon)
  for (let i = 0; i < 6; i++) update(0.1);
  for (let step = 0; step < 220; step++) update(0.1);

  return {
    group,
    state,
    tick(dt, t) { if (state.running) update(dt); render(t); },
    stats: () => ({ active: cars.filter((c) => c.active).length, total: cars.length, perLane: lanes.map((l) => l.cars.length) }),
    // test: aynı şeritte iç içe geçme var mı? (min gap)
    minGap() {
      let min = Infinity;
      for (const lane of lanes) {
        const s = lane.cars.slice().sort((a, b) => a.s - b.s);
        for (let i = 0; i < s.length - 1; i++) min = Math.min(min, s[i + 1].s - s[i].s - (s[i].len + s[i + 1].len) / 2);
      }
      return min;
    },
  };
}
