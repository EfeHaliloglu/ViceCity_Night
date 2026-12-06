// M1: yol, şerit çizgileri, zebra geçit, bordür, kaldırımlar, deniz duvarı + korkuluk, rögar/ızgara.
import * as THREE from 'three';
import { LAYOUT, PALETTE } from '../config.js';
import { getAsphalt, getCrosswalk, getTiles, getBoardwalk, getConcrete, getGrate, getManhole, ASPHALT_TILE } from '../utils/canvasTextures.js';
import { curbGeometry, groundPlane } from '../utils/geometryHelpers.js';

const CURB_W = 0.25;
const CROSSWALK_X = -4;
const WALL = { z0: 7.5, z1: 8.3, top: 0.7, bottom: -1.7 };
const RAIL_Z = 7.9;

function tex(base, rx, ry) {
  const t = base.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

export function createGround(reflection) {
  const g = new THREE.Group();
  g.name = 'ground';
  const { xMin, xMax, curbHeight: CH, road } = LAYOUT;
  const L = xMax - xMin;
  const cx = (xMin + xMax) / 2;
  const concrete = getConcrete();

  const concreteMat = new THREE.MeshStandardMaterial({
    map: tex(concrete, L / 2, 1), color: 0xb0aeb8, roughness: 0.92,
  });
  const add = (mesh, shadow = true) => {
    mesh.receiveShadow = true;
    mesh.castShadow = shadow;
    g.add(mesh);
    return mesh;
  };

  // --- Asfalt ---
  const asphalt = getAsphalt();
  const roadMat = new THREE.MeshStandardMaterial({
    map: tex(asphalt.map, L / ASPHALT_TILE.w, 1),
    roughnessMap: tex(asphalt.roughnessMap, L / ASPHALT_TILE.w, 1),
    roughness: 1, metalness: 0.05, envMapIntensity: 1.4,
  });
  reflection?.patch(roadMat, 'road'); // A1: ıslak yol yansıması
  const roadMesh = new THREE.Mesh(groundPlane(L, road.zMax - road.zMin), roadMat);
  roadMesh.position.set(cx, 0, 0);
  roadMesh.name = 'road';
  add(roadMesh, false);

  // --- Zebra geçit ---
  const cw = new THREE.Mesh(
    groundPlane(3.2, 7),
    new THREE.MeshStandardMaterial({
      map: getCrosswalk(), transparent: true, roughness: 0.8,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false,
    })
  );
  cw.position.set(CROSSWALK_X, 0.004, 0);
  cw.name = 'crosswalk';
  add(cw, false);

  // --- Kaldırım gövdeleri (beton) ---
  const walkBody = (z0, z1, name) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(L, CH + 0.3, z1 - z0), concreteMat);
    m.position.set(cx, (CH - 0.3) / 2, (z0 + z1) / 2);
    m.name = name;
    add(m);
  };
  const SL = LAYOUT.sidewalkLeft, SR = LAYOUT.sidewalkRight;
  const leftZ = [SL.zMin, road.zMin - CURB_W];       // -7 → -3.75
  const rightZ = [road.zMax + CURB_W, WALL.z0];      // 3.75 → 7.5
  walkBody(...leftZ, 'sidewalkLeftBody');
  walkBody(...rightZ, 'sidewalkRightBody');

  // --- Kaldırım üst yüzeyleri ---
  const topY = CH + 0.002;
  const tiles = getTiles();
  const leftMat = new THREE.MeshStandardMaterial({ map: tex(tiles, L / 2.4, (leftZ[1] - leftZ[0]) / 2.4), roughness: 0.78 });
  reflection?.patch(leftMat, 'side'); // yağmurda ıslanır
  const left = new THREE.Mesh(groundPlane(L, leftZ[1] - leftZ[0]), leftMat);
  left.position.set(cx, topY, (leftZ[0] + leftZ[1]) / 2);
  left.name = 'sidewalkLeftTop';
  add(left, false);

  const boardwalk = getBoardwalk();
  const rightMat = new THREE.MeshStandardMaterial({ map: tex(boardwalk, L / 3, (rightZ[1] - rightZ[0]) / 3), roughness: 0.7, envMapIntensity: 0.6 });
  reflection?.patch(rightMat, 'side');
  const right = new THREE.Mesh(groundPlane(L, rightZ[1] - rightZ[0]), rightMat);
  right.position.set(cx, topY, (rightZ[0] + rightZ[1]) / 2);
  right.name = 'sidewalkRightTop';
  add(right, false);

  // --- Pahlı bordürler ---
  const curbMat = new THREE.MeshStandardMaterial({ map: tex(concrete, L / 2, 0.15), color: 0xcfccd6, roughness: 0.85 });
  const curbL = new THREE.Mesh(curbGeometry(CURB_W, CH, 0.05, L).rotateY(Math.PI / 2), curbMat);
  curbL.position.set(xMin, 0, road.zMin);
  curbL.name = 'curbLeft';
  add(curbL);
  const curbR = new THREE.Mesh(curbGeometry(CURB_W, CH, 0.05, L).rotateY(-Math.PI / 2), curbMat);
  curbR.position.set(xMax, 0, road.zMax);
  curbR.name = 'curbRight';
  add(curbR);

  // --- Deniz duvarı ---
  const wallBody = new THREE.Mesh(
    new THREE.BoxGeometry(L, WALL.top - 0.15 - WALL.bottom, WALL.z1 - WALL.z0 - 0.2),
    concreteMat
  );
  wallBody.position.set(cx, (WALL.top - 0.15 + WALL.bottom) / 2, (WALL.z0 + WALL.z1) / 2);
  wallBody.name = 'seaWall';
  add(wallBody);
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(L, 0.15, WALL.z1 - WALL.z0 + 0.1),
    new THREE.MeshStandardMaterial({ map: tex(concrete, L / 2, 0.4), color: 0xd8d4de, roughness: 0.8 })
  );
  cap.position.set(cx, WALL.top - 0.075, (WALL.z0 + WALL.z1) / 2);
  cap.name = 'seaWallCap';
  add(cap);

  // --- Korkuluk (art deco: beyaz dikmeler + başlıklar + 2 ray) ---
  const railMat = new THREE.MeshStandardMaterial({ color: 0xf2ece4, roughness: 0.45, emissive: 0x2a2630, emissiveIntensity: 0.5 });
  const gap = LAYOUT.pier.x;
  const postXs = [];
  for (let x = xMin + 1; x <= xMax - 1; x += 2) if (Math.abs(x - gap) > 1.8) postXs.push(x);
  const postH = 0.95;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, postH, 0.1), railMat, postXs.length);
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.11, 0.12, 4).rotateY(Math.PI / 4), railMat, postXs.length);
  const m4 = new THREE.Matrix4();
  postXs.forEach((x, i) => {
    posts.setMatrixAt(i, m4.makeTranslation(x, WALL.top + postH / 2, RAIL_Z));
    caps.setMatrixAt(i, m4.makeTranslation(x, WALL.top + postH + 0.06, RAIL_Z));
  });
  posts.name = 'railPosts';
  caps.name = 'railCaps';
  add(posts);
  add(caps);
  for (const [a, b] of [[xMin, gap - 1.5], [gap + 1.5, xMax]]) {
    for (const [h, th] of [[postH, 0.07], [postH * 0.5, 0.05]]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(b - a, th, 0.06), railMat);
      r.position.set((a + b) / 2, WALL.top + h, RAIL_Z);
      r.name = 'rail';
      add(r);
    }
  }

  // --- Rögar kapakları (InstancedMesh) ---
  const manholes = [
    [-40, 1.4, 0], [18, -1.9, 0], [33, 1.6, 0], [-18, -5.4, CH], [28, -5.6, CH],
    [-27, 5.8, CH], [5, 6.1, CH], [45, 5.7, CH],
  ];
  const mh = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.36, 24).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: getManhole(), roughness: 0.55, metalness: 0.6, envMapIntensity: 1.2,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    manholes.length
  );
  manholes.forEach(([x, z, y], i) => mh.setMatrixAt(i, m4.makeTranslation(x, y + 0.006, z)));
  mh.name = 'manholes';
  mh.receiveShadow = true;
  g.add(mh);

  // --- Yağmur ızgaraları (yol kenarı) ---
  const grates = [
    [-50, -3.28], [-22, -3.28], [14, -3.28], [41, -3.28],
    [-33, 3.28], [-9, 3.28], [24, 3.28], [52, 3.28],
  ];
  const gr = new THREE.InstancedMesh(
    groundPlane(0.8, 0.36),
    new THREE.MeshStandardMaterial({ map: getGrate(), roughness: 0.5, metalness: 0.5,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    grates.length
  );
  grates.forEach(([x, z], i) => gr.setMatrixAt(i, m4.makeTranslation(x, 0.006, z)));
  gr.name = 'grates';
  gr.receiveShadow = true;
  g.add(gr);

  return g;
}
