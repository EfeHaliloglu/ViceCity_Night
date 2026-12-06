// B5: seyrek geçen polis helikopteri + yolda gezinen arama ışığı konisi (sahte ışık: gerçek ışık bütçesi etkilenmez).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../utils/random.js';
import { getRadial } from '../utils/canvasTextures.js';
import { EDGE_GLSL } from '../utils/pointScale.js';

const Y = 15.5;
const CYCLE = [85, 130];
const FLIGHT = 26;     // saniye
const SPEED = 5.4;
const HALF = 0.5 * FLIGHT * SPEED;

function bodyGeometry() {
  const parts = [];
  const paint = (g, c) => {
    const n = g.getAttribute('position').count, a = new Float32Array(n * 3), col = new THREE.Color(c);
    for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  paint(new THREE.SphereGeometry(0.75, 14, 10).scale(0.9, 0.85, 1.5), 0x1c212c);                 // gövde
  paint(new THREE.SphereGeometry(0.5, 10, 8).scale(0.8, 0.6, 0.9).translate(0, 0.12, 0.9), 0x0b0e14); // kabin camı
  paint(new THREE.CylinderGeometry(0.18, 0.1, 3.4, 8).rotateX(Math.PI / 2).translate(0, 0.15, -2.4), 0x1c212c); // kuyruk
  paint(new THREE.BoxGeometry(0.06, 0.8, 0.5).translate(0, 0.5, -4.0), 0x1c212c);                // dikey kanat
  paint(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 6).translate(0, 0.95, 0), 0x2a2f3a);         // mast
  for (const sx of [-1, 1]) {
    paint(new THREE.BoxGeometry(0.06, 0.06, 2.4).translate(sx * 0.6, -0.85, 0.1), 0x2a2f3a);
    for (const z of [-0.5, 0.7]) paint(new THREE.BoxGeometry(0.05, 0.5, 0.05).translate(sx * 0.58, -0.6, z), 0x2a2f3a);
  }
  return mergeGeometries(parts, false);
}

export function createHelicopter() {
  const rng = createRng(9911);
  const group = new THREE.Group();
  group.name = 'helicopter';
  const heli = new THREE.Group();
  heli.add(new THREE.Mesh(bodyGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5 })));
  // rotor: bulanık disk + iki kanat
  const rotor = new THREE.Group();
  rotor.position.y = 1.2;
  rotor.add(new THREE.Mesh(new THREE.CircleGeometry(2.7, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x20242e, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })));
  for (const a of [0, Math.PI / 2]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.025, 0.14), new THREE.MeshBasicMaterial({ color: 0x14161c }));
    b.rotation.y = a;
    rotor.add(b);
  }
  heli.add(rotor);
  const tailRotor = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), new THREE.MeshBasicMaterial({ color: 0x20242e, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
  tailRotor.rotation.y = Math.PI / 2;
  tailRotor.position.set(0.15, 0.4, -4.0);
  heli.add(tailRotor);
  group.add(heli);

  // seyir ışıkları + strobe
  const lp = new Float32Array([-0.85, -0.1, 0.2, 0.85, -0.1, 0.2, 0, 0.55, -4.1]);
  const lc = new Float32Array(9);
  const lg = new THREE.BufferGeometry();
  const lposAttr = new THREE.BufferAttribute(new Float32Array(9), 3);
  lg.setAttribute('position', lposAttr);
  lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lmat = new THREE.PointsMaterial({ map: getRadial(), vertexColors: true, size: 1.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const lights = new THREE.Points(lg, lmat);
  lights.frustumCulled = false;
  lights.renderOrder = 6;
  group.add(lights);

  // arama ışığı konisi
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(1, 1, 28, 1, true).translate(0, -0.5, 0),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uCol: { value: new THREE.Color(0.7, 0.82, 1.0).multiplyScalar(0.35) } },
      vertexShader: `varying float vAlong; varying vec3 vN; varying vec3 vV; varying float vWX;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWX = w.x; vec4 mv = viewMatrix * w; vAlong = clamp(-position.y, 0.0, 1.0);
          vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uCol; varying float vAlong; varying vec3 vN; varying vec3 vV; varying float vWX; ${EDGE_GLSL}
        void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 1.3) * (1.0 - vAlong * 0.5) * smoothstep(0.0, 0.05, vAlong);
          gl_FragColor = vec4(uCol * a * edgeK(vWX), 1.0); }`,
    })
  );
  cone.frustumCulled = false;
  cone.renderOrder = 3;
  group.add(cone);
  const spot = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: getRadial(), color: new THREE.Color(0.75, 0.88, 1.0).multiplyScalar(1.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  );
  spot.renderOrder = 3;
  spot.frustumCulled = false;
  group.add(spot);

  const st = { next: 18, t0: -1, dir: 1, z: 3, tx: 0, tz: 0 };
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
  const DOWN = new THREE.Vector3(0, -1, 0);

  group.visible = false;
  return {
    group,
    pointsLights: lights,
    update(t, emergency) {
      if (st.t0 < 0 && t > st.next) {
        st.t0 = t; st.dir = rng.chance(0.5) ? 1 : -1; st.z = rng.range(-1.5, 5);
      }
      if (st.t0 < 0) { group.visible = false; return; }
      const u = t - st.t0;
      if (u > FLIGHT) { st.t0 = -1; st.next = t + rng.range(CYCLE[0], CYCLE[1]); group.visible = false; return; }
      group.visible = true;
      const x = st.dir * (-HALF + u * SPEED);
      const y = Y + Math.sin(t * 0.8) * 0.25;
      heli.position.set(x, y, st.z);
      heli.rotation.set(Math.sin(t * 0.7) * 0.02, st.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0.05 * st.dir + Math.sin(t * 0.9) * 0.02);
      rotor.rotation.y = t * 38;
      tailRotor.rotation.x = t * 45;
      // ışıklar
      const strobe = (t * 1.3) % 1 < 0.14 ? 1 : 0.04;
      lc.set([2.2, 0.15, 0.15, 0.15, 2.0, 0.4, strobe * 2.4, strobe * 2.4, strobe * 2.4]);
      lg.attributes.color.needsUpdate = true;
      const lpos = lposAttr.array;
      const sy = Math.sin(heli.rotation.y), cy = Math.cos(heli.rotation.y);
      for (let i = 0; i < 3; i++) {
        const lx = lp[i * 3], ly = lp[i * 3 + 1], lz = lp[i * 3 + 2];
        lpos[i * 3] = x + lx * cy + lz * sy;
        lpos[i * 3 + 1] = y + ly;
        lpos[i * 3 + 2] = st.z - lx * sy + lz * cy;
      }
      lposAttr.needsUpdate = true;
      // hedef: acil durum aracı yakınsa onu izle, yoksa yolda salın
      let tx, tz;
      if (emergency && Math.abs(emergency.x - x) < 26) { tx = emergency.x; tz = emergency.z; }
      else { tx = x + st.dir * (9 + 6 * Math.sin(t * 0.5)); tz = Math.sin(t * 0.85) * 4.6; }
      st.tx += (tx - st.tx) * Math.min(1, 0.06 + 0.04) * 0.5;
      st.tz += (tz - st.tz) * 0.08;
      if (u < 0.1) { st.tx = tx; st.tz = tz; }
      const fade = Math.min(1, u / 1.5, (FLIGHT - u) / 1.5);
      _a.set(x + st.dir * 0.9, y - 0.7, st.z);
      _b.set(st.tx, 0.04, st.tz);
      _d.subVectors(_b, _a);
      const len = _d.length();
      _d.normalize();
      _q.setFromUnitVectors(DOWN, _d);
      const R = len * 0.115;
      cone.position.copy(_a);
      cone.quaternion.copy(_q);
      cone.scale.set(R, len, R);
      cone.material.uniforms.uCol.value.set(0.7, 0.82, 1.0).multiplyScalar(0.35 * fade);
      spot.position.copy(_b);
      spot.scale.set(R * 3.2, 1, R * 2.1);
      spot.material.color.set(0.75, 0.88, 1.0).multiplyScalar(1.1 * fade);
    },
  };
}
