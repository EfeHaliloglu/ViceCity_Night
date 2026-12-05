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

  
  
  
  g.add(box('buildingBlock', xMin, xMax, buildings.zMin, buildings.zMax, 0, 14, 0x555560));
  
  g.add(box('sea', xMin, xMax, 8.3, sea.zMax, sea.y - 0.2, sea.y, 0x0b2a44));
  g.add(box('pier', LAYOUT.pier.x - 1.5, LAYOUT.pier.x + 1.5, LAYOUT.pier.zMin, LAYOUT.pier.zMax, -0.3, 0.1, 0x7a5a3a));
  return g;
}
