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
// Yaya geçidi (ground.js CROSSWALK_X=-4, genişlik 3.2): dur çizgileri şerit ilerleme koordinatında (s)
const XW = { x: -4, half: 1.6 };
XW.stopA = XW.x - XW.half - 1.3;          // +X yönlü şerit: x = s
XW.stopB = -(XW.x + XW.half + 1.3);       // -X yönlü şerit: x = -s

export function createTraffic() {
  const rng = createRng(31337);
  const group = new THREE.Group();
  group.name = 'traffic';
  const state = { density: 1, running: true, calm: false, events: true, yieldReq: [false, false], pedOn: false, eventTimer: 1e9, forceType: null };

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
    const SLOTS = def.slots ?? SLOTS_PER_TYPE;
    const mk = (geo, mat, nm) => {
      const m = new THREE.InstancedMesh(geo, mat, SLOTS);
      m.name = `${name}:${nm}`;
      m.frustumCulled = false;
      for (let i = 0; i < SLOTS; i++) m.setMatrixAt(i, zero);
      group.add(m);
      return m;
    };
    const paint = mk(model.paint, paintMat, 'paint');
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < SLOTS; i++) paint.setColorAt(i, white);
    paint.castShadow = true;
    types[name] = {
      name, def, model, paint,
      trim: mk(model.trim, trimMat, 'trim'),
      lights: mk(model.lights, lightMat, 'lights'),
      slots: SLOTS,
      free: Array.from({ length: SLOTS }, (_, i) => i),
      base: globalCount,
    };
    globalCount += SLOTS;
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

  // B3: acil durum araçları — çakar halo'ları + yola vuran renkli yıkama (sahte ışık)
  const spos = new Float32Array(TOTAL * 2 * 3), scol = new Float32Array(TOTAL * 2 * 3);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  sg.setAttribute('color', new THREE.BufferAttribute(scol, 3));
  const sirenPts = new THREE.Points(sg, new THREE.PointsMaterial({
    map: getRadial(), vertexColors: true, size: 2.4, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  sirenPts.frustumCulled = false;
  sirenPts.name = 'sirenHalos';
  sirenPts.renderOrder = 6;
  group.add(sirenPts);
  const wash = new THREE.InstancedMesh(
    flat(1, 1),
    new THREE.MeshBasicMaterial({ map: getRadial(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    TOTAL
  );
  for (let i = 0; i < TOTAL; i++) { wash.setMatrixAt(i, zero); wash.setColorAt(i, new THREE.Color(0, 0, 0)); }
  wash.frustumCulled = false;
  wash.renderOrder = 2;
  wash.name = 'sirenWash';
  group.add(wash);
  const SIREN_COL = { red: new THREE.Color(2.6, 0.12, 0.1), blue: new THREE.Color(0.25, 0.45, 3.2), white: new THREE.Color(2.6, 2.6, 2.8) };
  const _sc = new THREE.Color(), _tc = new THREE.Color(), _s = new THREE.Vector3();

  // ---- Araç nesneleri (önceden oluşturulur; havuzdan alınır/bırakılır) ----
  const cars = [];
  for (const name of names) {
    for (let i = 0; i < types[name].slots; i++) {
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

  function setTypeVisible(T, v) { T.paint.visible = T.trim.visible = T.lights.visible = v; }
  for (const T of Object.values(types)) setTypeVisible(T, false);
  function pickType() {
    const avail = names.filter((n) => CAR_TYPES[n].weight > 0 && types[n].free.length);
    if (!avail.length) return null;
    const total = avail.reduce((s, n) => s + CAR_TYPES[n].weight, 0);
    let r = rng.next() * total;
    for (const n of avail) { r -= CAR_TYPES[n].weight; if (r <= 0) return n; }
    return avail[0];
  }

  function spawn(lane, forced) {
    const name = forced || pickType();
    if (!name) return false;
    const T = types[name];
    const slot = T.free.pop();
    setTypeVisible(T, true);
    const car = cars.find((c) => c.type === name && c.slot === slot);
    const special = !!T.def.special;
    const v0 = special ? rng.range(19, 23) : rng.range(10, 18);
    Object.assign(car, {
      active: true, lane, v0, v: v0, s: -SPAWN_X, T: special ? 0.9 : rng.range(1.1, 1.6), len: T.model.L, special,
      jitter: rng.range(-0.14, 0.14), slowCross: special ? false : rng.chance(0.18), accel: 0, pitch: 0,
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
    if (T.free.length === T.slots) setTypeVisible(T, false); // bu tipin tüm yuvaları boş: çizme
    T.paint.setMatrixAt(car.slot, zero); T.trim.setMatrixAt(car.slot, zero); T.lights.setMatrixAt(car.slot, zero);
    for (let k = 0; k < 4; k++) wheels.setMatrixAt(car.g * 4 + k, zero);
    shadows.setMatrixAt(car.g, zero); beams.setMatrixAt(car.g, zero); tails.setMatrixAt(car.g, zero);
    for (let k = 0; k < 4; k++) { const i = (car.g * 4 + k) * 3; hcol[i] = hcol[i + 1] = hcol[i + 2] = 0; }
    for (const m of [T.paint, T.trim, T.lights, wheels, shadows, beams, tails]) m.instanceMatrix.needsUpdate = true;
    hg.attributes.color.needsUpdate = true;
    wash.setMatrixAt(car.g, zero); wash.setColorAt(car.g, _sc.setRGB(0, 0, 0));
    spos.fill(0, car.g * 6, car.g * 6 + 6); scol.fill(0, car.g * 6, car.g * 6 + 6);
    wash.instanceMatrix.needsUpdate = true; wash.instanceColor.needsUpdate = true;
    sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true;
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
    // acil durum olayı (polis / ambulans): seyrek
    state.eventTimer -= dt;
    if (state.eventTimer <= 0) {
      if (!state.events) state.eventTimer = 10;
      else {
        const lane = lanes[rng.chance(0.5) ? 0 : 1];
        const name = state.forceType || (rng.chance(0.65) ? 'police' : 'ambulance');
        const clear = lane.cars.every((c) => c.s - c.len / 2 > -SPAWN_X + 24);
        if (clear && lane.cars.length < MAX_PER_LANE && types[name].free.length && spawn(lane, name)) state.eventTimer = rng.range(55, 110);
        else state.eventTimer = 2;
      }
    }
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
        if (state.yieldReq[lane === lanes[0] ? 0 : 1] || state.pedOn) {
          const front = car.s + car.len / 2;
          const sStop = lane.dir > 0 ? XW.stopA : XW.stopB;
          if (front < sStop + 0.2) {
            const dist = sStop - front;
            if (state.pedOn || dist > (car.v * car.v) / (2 * 6.5) + 0.4) {
              const sStar = IDM.s0 * 0.6 + Math.max(0, car.v * car.T + (car.v * car.v) / (2 * Math.sqrt(IDM.a * IDM.b)));
              acc = Math.min(acc, IDM.a * (1 - Math.pow(car.v / v0, 4)) - IDM.a * Math.pow(sStar / Math.max(0.1, dist), 2));
            }
          }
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
    let anySiren = false;
    for (const lane of lanes) {
      for (const car of lane.cars) {
        const T = types[car.type], M = T.model;
        const x = car.s * lane.dir;
        const brake = THREE.MathUtils.clamp((-car.accel - 0.9) / 2.8, 0, 1);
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
        tails.setMatrixAt(car.g, _w.compose(_v.set(x, 0.012, z), _q, _s.set(1 + 0.7 * brake, 1, 1 + 0.7 * brake)));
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
        _tc.copy(TAIL_C).multiplyScalar(1 + 2.4 * brake);
        place(-M.tail.x, M.tail.y, M.tail.z, _tc, 2);
        place(M.tail.x, M.tail.y, M.tail.z, _tc, 3);
        if (M.siren) {
          anySiren = true;
          const cyc = (t * 1.0 + car.phase) % 1;
          let on0, on1;
          if (state.calm) { on0 = cyc < 0.5 ? 1 : 0; on1 = 1 - on0; } // hareket azaltma: yavaş dönüşümlü
          else { on0 = cyc < 0.12 || (cyc > 0.2 && cyc < 0.32) ? 1 : 0; on1 = (cyc > 0.5 && cyc < 0.62) || (cyc > 0.7 && cyc < 0.82) ? 1 : 0; }
          const ons = [on0, on1];
          _sc.setRGB(0, 0, 0);
          M.siren.forEach((sd, k) => {
            const c = SIREN_COL[sd.c];
            const wx = x + sd.x * cy + sd.z * sy, wz2 = z - sd.x * sy + sd.z * cy, i = (car.g * 2 + k) * 3;
            spos[i] = wx; spos[i + 1] = sd.y + bob; spos[i + 2] = wz2;
            scol[i] = c.r * ons[k]; scol[i + 1] = c.g * ons[k]; scol[i + 2] = c.b * ons[k];
            _sc.r += c.r * ons[k] * 0.22; _sc.g += c.g * ons[k] * 0.22; _sc.b += c.b * ons[k] * 0.22;
          });
          wash.setMatrixAt(car.g, _l.compose(_v.set(x, 0.02, z), _q.identity(), _s.set(15, 1, 15)));
          wash.setColorAt(car.g, _sc);
        }
      }
    }
    for (const m of Object.values(types)) for (const mm of [m.paint, m.trim, m.lights]) mm.instanceMatrix.needsUpdate = true;
    for (const m of [wheels, shadows, beams, tails]) m.instanceMatrix.needsUpdate = true;
    hg.attributes.position.needsUpdate = true;
    hg.attributes.color.needsUpdate = true;
    sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true;
    wash.instanceMatrix.needsUpdate = true; wash.instanceColor.needsUpdate = true;
    sirenPts.visible = wash.visible = anySiren;
  }

  /** Yayalar için: şeritte, geçidin içinde veya duramayacak kadar yakın araç var mı? */
  function pedSafe(li) {
    const lane = lanes[li];
    const sStop = lane.dir > 0 ? XW.stopA : XW.stopB;
    const a = lane.dir > 0 ? XW.x - XW.half - 0.4 : -(XW.x + XW.half + 0.4);
    const b = lane.dir > 0 ? XW.x + XW.half + 0.4 : -(XW.x - XW.half - 0.4);
    const lo = Math.min(a, b), hi = Math.max(a, b);
    for (const c of lane.cars) {
      const front = c.s + c.len / 2, rear = c.s - c.len / 2;
      if (front > lo && rear < hi) return false;
      if (front <= lo && c.v > 0.8 && sStop - front < (c.v * c.v) / (2 * 6.5) + 0.4) return false;
    }
    return true;
  }

  // Başlangıçta yol boş olmasın: birkaç aracı yola yay (ilerletilmiş simülasyon)
  for (let i = 0; i < 6; i++) update(0.1);
  for (let step = 0; step < 220; step++) update(0.1);
  state.eventTimer = 20; // ilk acil durum aracı ~20 sn sonra

  return {
    group,
    state,
    tick(dt, t) { if (state.running) update(dt); render(t); },
    pedSafe,
    crossing: XW,
    /** Aktif acil durum aracı (polis/ambulans): { x, z } veya null */
    emergency() {
      for (let li = 0; li < 2; li++) for (const c of lanes[li].cars) if (c.special) return { x: c.s * lanes[li].dir, z: lanes[li].z + c.jitter, v: c.v };
      return null;
    },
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
