import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

/**
 * Vertex-color'lı geometrileri toplayıp tek geometriye birleştirir (draw call tasarrufu).
 * Tüm eklenen geometriler indexed + position/normal/uv içermeli (Three'nin standart primitifleri).
 */

export function shade(hex, f) {
  return new THREE.Color(hex).multiplyScalar(f);
}
export function lighten(hex, t) {
  return new THREE.Color(hex).lerp(new THREE.Color(1, 1, 1), t);
}

export class GeoBatch {
  constructor(baseY = 0) {
    this.geos = [];
    this.baseY = baseY;
  }
  /** Min/max sınırlarıyla kutu. */
  ext(x0, x1, y0, y1, z0, z1, color) {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
    if (w < 1e-4 || h < 1e-4 || d < 1e-4) return;
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2 + this.baseY, (z0 + z1) / 2);
    this._push(g, color);
  }
  /** Herhangi bir geometri; (x,y,z) konumu, rotasyon Euler. */
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y + this.baseY, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    geo.applyMatrix4(m);
    this._push(geo, color);
  }
  _push(g, color) {
    const c = color instanceof THREE.Color ? color : new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.geos.push(g);
  }
  build() {
    if (!this.geos.length) return null;
    const merged = mergeGeometries(this.geos, false);
    this.geos.forEach((g) => g.dispose());
    this.geos = [];
    return merged;
  }
}

// --- M7 yardımcıları ---
GeoBatch.prototype.absorb = function (other, matrix) {
  for (const g of other.geos) {
    if (matrix) g.applyMatrix4(matrix);
    this.geos.push(g);
  }
  other.geos = [];
};

/** a→b arasında ince silindir (boru, çerçeve, küçük parçalar) */
export function strut(batch, a, b, r, color, sides = 6) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  if (len < 1e-5) return;
  const g = new THREE.CylinderGeometry(r, r, len, sides);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  batch._push(g, color);
}

/** a→b arasında sarkan ip/halat */
export function rope(batch, a, b, sag, r, color) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y -= sag;
  const curve = new THREE.CatmullRomCurve3([a, mid, b]);
  batch._push(new THREE.TubeGeometry(curve, 8, r, 5), color);
}
