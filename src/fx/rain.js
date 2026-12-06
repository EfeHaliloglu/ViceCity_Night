// A5: yağmur modu (R tuşu). Yağmur çizgileri (shader'da hareket), şimşek zamanlayıcısı ve seviye yönetimi.
// Birikinti halkaları/yol yansıması roadReflection.js'te uRain ile çalışır.
import * as THREE from 'three';
import { createRng } from '../utils/random.js';
import { EDGE_GLSL } from '../utils/pointScale.js';

const COUNT = 9000;
const BOX = { x0: -56, x1: 56, z0: -24, z1: 46, h: 26 };

export function createRain({ calm = false } = {}) {
  const rng = createRng(1313);
  const seed = new Float32Array(COUNT * 2 * 3), end = new Float32Array(COUNT * 2), pos = new Float32Array(COUNT * 2 * 3);
  for (let i = 0; i < COUNT; i++) {
    const a = rng.next(), b = rng.next(), c = rng.next();
    for (let k = 0; k < 2; k++) {
      seed.set([a, b, c], (i * 2 + k) * 3);
      end[i * 2 + k] = k;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uLevel: { value: 0 } },
    vertexShader: `attribute vec3 aSeed; attribute float aEnd; uniform float uTime; uniform float uLevel;
      varying float vA; varying float vWX;
      void main(){
        float speed = 22.0 + aSeed.x * 8.0;
        float y = ${BOX.h.toFixed(1)} - mod(uTime * speed + aSeed.y * ${BOX.h.toFixed(1)}, ${BOX.h.toFixed(1)});
        vec3 p = vec3(mix(${BOX.x0.toFixed(1)}, ${BOX.x1.toFixed(1)}, aSeed.x), y, mix(${BOX.z0.toFixed(1)}, ${BOX.z1.toFixed(1)}, aSeed.z));
        p.x += (${BOX.h.toFixed(1)} - y) * 0.06;          // hafif rüzgâr eğimi
        float len = 0.9 + aSeed.z * 0.5;
        p.y += aEnd * len; p.x += aEnd * len * 0.06;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float vis = step(aSeed.y, uLevel);                // seviyeye göre damla sayısı
        float d = -mv.z;
        vA = vis * (1.0 - aEnd * 0.9) * smoothstep(1.5, 6.0, d) * exp(-d * 0.014) * smoothstep(0.0, 0.5, p.y);
        vWX = p.x;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; varying float vWX; ${EDGE_GLSL}
      void main(){ gl_FragColor = vec4(vec3(0.55, 0.68, 1.0) * vA * 0.4 * edgeK(vWX), 1.0); }`,
  });
  const lines = new THREE.LineSegments(g, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 7;
  lines.name = 'rain';
  lines.visible = false;

  const state = { target: 0, level: 0, flash: 0, calm };
  let nextBolt = 6, boltT0 = -1, boltPattern = [];
  const lrng = createRng(2929);

  return {
    lines, state,
    toggle(on = state.target < 0.5) { state.target = on ? 1 : 0; },
    set(v) { state.target = v; state.level = v; },
    /** dt saniye; t toplam süre. Dönüş: { level, flash } */
    update(dt, t) {
      const k = state.target > state.level ? 0.5 : 0.7; // yavaş başlar/biter
      state.level += Math.sign(state.target - state.level) * Math.min(Math.abs(state.target - state.level), dt * k);
      lines.visible = state.level > 0.01;
      mat.uniforms.uTime.value = t;
      mat.uniforms.uLevel.value = state.level;
      // şimşek: yalnızca sağanak seviyesinde ve hareket azaltma kapalıyken
      state.flash = 0;
      if (!state.calm && state.level > 0.85) {
        if (boltT0 < 0 && t > nextBolt) {
          boltT0 = t;
          boltPattern = [[0, 0.07, lrng.range(0.6, 1)], [0.2, 0.3, lrng.range(0.3, 0.7)]]; // çift çakma, ≤ 3 Hz
        }
        if (boltT0 >= 0) {
          const u = t - boltT0;
          for (const [a, b, amp] of boltPattern) if (u >= a && u < b) state.flash = Math.max(state.flash, amp * (1 - (u - a) / (b - a) * 0.6));
          if (u > 0.9) { boltT0 = -1; nextBolt = t + lrng.range(9, 24); }
        }
      } else if (boltT0 >= 0) boltT0 = -1;
      return state;
    },
  };
}
