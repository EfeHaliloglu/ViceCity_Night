import * as THREE from 'three';

/** Pahlı bordür profili: x = genişlik (yol tarafı 0), y = yükseklik. Z boyunca `length` uzatılır. */
export function curbGeometry(width, height, bevel, length) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(width, 0);
  s.lineTo(width, height);
  s.lineTo(bevel, height);
  s.lineTo(0, height - bevel);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false });
}

/** Zemine yatan düzlem (normal +Y), UV'ler plane ile aynı. v=1 → -Z yönü. */
export function groundPlane(w, d) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  return g;
}
