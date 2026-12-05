// M7 (opsiyonel): binaların arkasında siyaha eriyen uzak gökdelen silüetleri + yavaş geçen ışıklı uçak.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../utils/random.js';
import { getTowerFacade, getRadial } from '../utils/canvasTextures.js';

export function createBackdrop() {
  const rng = createRng(6006);
  const group = new THREE.Group();
  group.name = 'backdrop';

  // Gökdelenler
  const defs = [];
  [-54, -36, -17, 3, 22, 41, 58].forEach((x, i) => {
    defs.push({ x: x + rng.range(-3, 3), z: rng.range(-78, -62) - (i % 2) * 16, w: rng.range(12, 20), d: rng.range(12, 18), h: rng.range(36, 68) });
  });
  const geos = [];
  const tex = getTowerFacade();
  for (const t of defs) {
    const g = new THREE.BoxGeometry(t.w, t.h, t.d);
    const uv = g.getAttribute('uv'), nr = g.getAttribute('normal');
    for (let i = 0; i < uv.count; i++) {
      const horizX = Math.abs(nr.getZ(i)) > 0.5 ? t.w : t.d;
      const top = Math.abs(nr.getY(i)) > 0.5;
      uv.setXY(i, uv.getX(i) * (top ? 0.001 : horizX / 7), uv.getY(i) * (top ? 0.001 : t.h / 14));
    }
    g.translate(t.x, t.h / 2, t.z);
    geos.push(g);
  }
  const towers = new THREE.Mesh(mergeGeometries(geos, false), new THREE.MeshBasicMaterial({ map: tex, color: 0x3a3650 }));
  towers.name = 'skylineTowers';
  group.add(towers);

  // Çatı uyarı ışıkları (yavaş yanıp söner)
  const pos = [], col = [];
  defs.forEach((t) => { pos.push(t.x + rng.range(-2, 2), t.h + 0.8, t.z); col.push(1, 0.1, 0.1); });
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const beaconMat = new THREE.PointsMaterial({ map: getRadial(), vertexColors: true, size: 5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const beacons = new THREE.Points(bg, beaconMat);
  beacons.name = 'towerBeacons';
  beacons.frustumCulled = false;
  group.add(beacons);

  // Uçak: kırmızı/yeşil kanat ışıkları + beyaz strobe
  const ap = new Float32Array(9), ac = new Float32Array(9);
  const ag = new THREE.BufferGeometry();
  ag.setAttribute('position', new THREE.BufferAttribute(ap, 3));
  ag.setAttribute('color', new THREE.BufferAttribute(ac, 3));
  const plane = new THREE.Points(ag, new THREE.PointsMaterial({
    map: getRadial(), vertexColors: true, size: 5, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  plane.frustumCulled = false;
  plane.name = 'aircraft';
  group.add(plane);

  function update(t) {
    beaconMat.color.setScalar(0.35 + 0.65 * (Math.sin(t * 2.2) > 0.2 ? 1 : 0.15));
    const x = -110 + ((t * 6) % 220), y = 92, z = -30;
    const fade = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 55, 88);
    ap.set([x - 1.4, y, z, x + 1.4, y, z, x, y + 0.4, z]);
    const strobe = Math.floor(t * 1.7) % 2 === 0 && (t * 1.7) % 1 < 0.18 ? 1 : 0.05;
    ac.set([fade, 0.08 * fade, 0.08 * fade, 0.08 * fade, fade, 0.2 * fade, strobe * fade, strobe * fade, strobe * fade]);
    ag.attributes.position.needsUpdate = true;
    ag.attributes.color.needsUpdate = true;
  }
  update(0);
  return { group, update };
}
