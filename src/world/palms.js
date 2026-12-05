// M7: prosedürel palmiyeler — halkalı kavisli gövde, yelpaze yapraklar, vertex shader ile rüzgâr sallanması,
// dipte aşağıdan pembe/mor aydınlatma (additive gövde kabuğu + yer havuzu + taç parıltısı).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT, PALETTE } from '../config.js';
import { createRng } from '../utils/random.js';
import { getRadial, getPalmBark } from '../utils/canvasTextures.js';

const S = LAYOUT.curbHeight;
const wind = { value: 0 };
const TOP_H = 7.2;

function patchWind(material, amp, flutter, key) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = 'uniform float uWind;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float wph = instanceMatrix[3][0] * 0.37;
      float hh = clamp(position.y / 7.5, 0.0, 1.4);
      float sw = sin(uWind * 1.1 + wph) * 0.28 + sin(uWind * 2.3 + wph * 1.7) * 0.1;
      transformed.x += sw * hh * hh * ${amp.toFixed(2)};
      transformed.z += cos(uWind * 0.9 + wph) * 0.16 * hh * hh * ${amp.toFixed(2)};
      transformed.y += sin(uWind * 3.1 + position.x * 2.0 + position.z * 1.7 + wph) * 0.05 * hh * ${flutter.toFixed(2)};`
    );
  };
  material.customProgramCacheKey = () => key;
}

const spine = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.2, 2.4, 0.08), new THREE.Vector3(0.32, 4.9, 0.05), new THREE.Vector3(0.18, TOP_H, -0.05),
]);

function trunk(radiusScale = 1, shell = false) {
  const RINGS = 26, SIDES = 10;
  const pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS;
    const p = spine.getPoint(t), tan = spine.getTangent(t);
    const n1 = new THREE.Vector3(1, 0, 0).sub(tan.clone().multiplyScalar(tan.x)).normalize();
    const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
    const flare = Math.max(0, 1 - t * 9) * 0.1;
    const r = (0.29 - 0.13 * t + flare) * radiusScale * (shell ? 1.07 : 1);
    const fade = shell ? Math.pow(Math.max(0, 1 - (p.y / 5.2)), 1.4) : 1;
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2;
      const q = n1.clone().multiplyScalar(Math.cos(a) * r).add(n2.clone().multiplyScalar(Math.sin(a) * r)).add(p);
      pos.push(q.x, q.y, q.z);
      uv.push(j / SIDES, (t * TOP_H) / 0.34);
      col.push(fade, fade, fade);
    }
  }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
    const a = i * (SIDES + 1) + j, b = a + SIDES + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function fronds() {
  const rng = createRng(555);
  const pos = [], col = [];
  const top = spine.getPoint(1);
  const cBase = new THREE.Color(0x1d6a30), cTip = new THREE.Color(0x46d068), c = new THREE.Color();
  const tri = (a, b, d, ca, cb, cd) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
    col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cd.r, cd.g, cd.b);
  };
  const N = 12, SEG = 14;
  for (let k = 0; k < N; k++) {
    const phi = (k / N) * Math.PI * 2 + rng.range(-0.15, 0.15);
    const u = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi)), sd = new THREE.Vector3(-Math.sin(phi), 0, Math.cos(phi));
    const L = rng.range(2.7, 3.4), rise = rng.range(0.9, 1.3), droop = rng.range(1.5, 2.2);
    const P = (t) => top.clone().add(u.clone().multiplyScalar(L * t)).add(new THREE.Vector3(0, rise * Math.sin(t * 1.9) - droop * t * t, 0));
    for (let j = 0; j < SEG; j++) {
      const t0 = j / SEG, t1 = (j + 1) / SEG;
      const B0 = P(t0), B1 = P(t1);
      const len = 0.95 * (Math.sin(Math.min(1, t0 * 1.15 + 0.12) * Math.PI) + 0.2);
      for (const side of [-1, 1]) {
        const tip = B0.clone().add(sd.clone().multiplyScalar(side * len)).add(u.clone().multiplyScalar(len * 0.3)).add(new THREE.Vector3(0, -len * 0.5, 0));
        tri(B0, tip, B1, cBase, c.copy(cTip).lerp(cBase, 0.15 * t0), cBase);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function createPalms() {
  const rng = createRng(2468);
  const group = new THREE.Group();
  group.name = 'palms';

  // --- Yerleşim ---
  const list = [];
  for (let k = 0; k < 10; k++) list.push({ x: -54 + 12 * k, z: 6.0, s: rng.range(0.92, 1.15), lit: true, c: k % 2 ? 0xb44bff : 0xff2fa8 });
  list.push({ x: -26.6, z: -4.75, s: 0.27, lit: false, c: 0 }); // saksı palmiyeleri (sol kaldırım)
  list.push({ x: 19.8, z: -4.75, s: 0.27, lit: false, c: 0 });
  const N = list.length;

  const bark = new THREE.MeshStandardMaterial({ map: getPalmBark(), color: 0xc8a888, roughness: 0.9 });
  patchWind(bark, 0.55, 0, 'palmTrunk');
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: THREE.DoubleSide, emissive: 0x08200e, emissiveIntensity: 0.8 });
  patchWind(leaf, 0.55, 1, 'palmFronds');
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide });
  patchWind(glowMat, 0.55, 0, 'palmGlow');

  const trunkMesh = new THREE.InstancedMesh(trunk(1), bark, N);
  const crown = new THREE.InstancedMesh(fronds(), leaf, N);
  const shell = new THREE.InstancedMesh(trunk(1, true), glowMat, N);
  trunkMesh.name = 'palmTrunks'; crown.name = 'palmFronds'; shell.name = 'palmUplight';
  for (const m of [trunkMesh, crown, shell]) m.frustumCulled = false;

  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: getRadial(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    N
  );
  pools.renderOrder = 2;
  pools.name = 'palmPools';

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const haloPos = [], haloCol = [];
  list.forEach((p, i) => {
    q.setFromEuler(e.set(rng.range(-0.03, 0.03), rng.range(0, 6.28), rng.range(-0.05, 0.05)));
    m4.compose(v.set(p.x, S, p.z), q, sc.setScalar(p.s));
    trunkMesh.setMatrixAt(i, m4);
    crown.setMatrixAt(i, m4);
    shell.setMatrixAt(i, m4);
    shell.setColorAt(i, col.set(p.lit ? p.c : 0x000000).multiplyScalar(p.lit ? 1.6 : 0));
    if (p.lit) {
      pools.setMatrixAt(i, m4.compose(v.set(p.x, S + 0.016, p.z), new THREE.Quaternion(), sc.set(6.5, 1, 6.5)));
      pools.setColorAt(i, col.set(p.c).multiplyScalar(0.75));
      const c = new THREE.Color(p.c).multiplyScalar(0.8);
      haloPos.push(p.x, S + 6.9 * p.s, p.z - 0.4 * p.s); haloCol.push(c.r, c.g, c.b);
    } else {
      pools.setMatrixAt(i, zero);
      pools.setColorAt(i, col.set(0x000000));
    }
  });
  group.add(trunkMesh, crown, shell, pools);

  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
  hg.setAttribute('color', new THREE.Float32BufferAttribute(haloCol, 3));
  const halos = new THREE.Points(hg, new THREE.PointsMaterial({
    map: getRadial(), vertexColors: true, size: 5.5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halos.frustumCulled = false;
  halos.name = 'palmCrownGlow';
  halos.renderOrder = 5;
  group.add(halos);

  return { group, update(t) { wind.value = t; }, count: N };
}
