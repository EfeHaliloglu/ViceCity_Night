// M0: yerleşim planını doğrulayan gri yer tutucular. İlerleyen milestone'larda
// ground.js / buildings.js / sea.js tarafından değiştirilecek.
import * as THREE from 'three';
import { LAYOUT } from '../config.js';

function box(name, x0, x1, z0, z1, y0, y1, color) {
  const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function createPlaceholders() {
  const g = new THREE.Group();
  g.name = 'placeholders';
  const { xMin, xMax, road, sidewalkLeft, sidewalkRight, buildings, sea } = LAYOUT;

  g.add(box('road', xMin, xMax, road.zMin, road.zMax, -0.1, 0, 0x2a2a30));
  g.add(box('sidewalkLeft', xMin, xMax, sidewalkLeft.zMin, sidewalkLeft.zMax, -0.1, LAYOUT.curbHeight, 0x6a6672));
  g.add(box('sidewalkRight', xMin, xMax, sidewalkRight.zMin, sidewalkRight.zMax, -0.1, LAYOUT.curbHeight, 0x6a6672));
  g.add(box('buildingBlock', xMin, xMax, buildings.zMin, buildings.zMax, 0, 14, 0x555560));
  g.add(box('seaWall', xMin, xMax, LAYOUT.seaWallZ - 0.3, LAYOUT.seaWallZ, -1.2, 1.0, 0x777780));
  g.add(box('sea', xMin, xMax, sea.zMin, sea.zMax, sea.y - 0.2, sea.y, 0x0b2a44));
  g.add(box('pier', LAYOUT.pier.x - 1.5, LAYOUT.pier.x + 1.5, LAYOUT.pier.zMin, LAYOUT.pier.zMax, -0.3, 0.1, 0x7a5a3a));
  return g;
}
