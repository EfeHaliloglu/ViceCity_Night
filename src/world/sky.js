// M4: gradyan gökyüzü kubbesi, parıldayan yıldızlar, halo'lu ay.
import * as THREE from 'three';
import { PALETTE, MOON } from '../config.js';
import { createRng } from '../utils/random.js';

const TM = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

export function moonDirection() {
  return new THREE.Vector3(...MOON.dir).normalize();
}

export function createSky() {
  const group = new THREE.Group();
  group.name = 'sky';

  // --- Kubbe ---
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(150, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(PALETTE.skyTop) }, horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
        glow: { value: new THREE.Color(0xff3fa0) } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; varying vec3 vDir;
        void main(){
          float h = vDir.y;
          vec3 col = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.45));
          col += glow * exp(-abs(h) * 7.0) * (0.07 + 0.10 * clamp(vDir.z, 0.0, 1.0));   // ufukta pembe-mor ışıma
          col *= smoothstep(-0.04, 0.08, h);                                          // ufkun altı siyah
          col *= 1.0 - smoothstep(0.62, 0.97, abs(vDir.x));                           // kenarlar siyaha erir
          gl_FragColor = vec4(col, 1.0);
          ${TM}
        }`,
    })
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  dome.name = 'skyDome';
  group.add(dome);

  // --- Yıldızlar ---
  const rng = createRng(777);
  const N = 900;
  const pos = new Float32Array(N * 3), size = new Float32Array(N), phase = new Float32Array(N), tint = new Float32Array(N * 3);
  const tints = [[1, 1, 1], [0.75, 0.85, 1], [1, 0.8, 0.9], [1, 0.95, 0.75]];
  for (let i = 0; i < N; i++) {
    let d;
    do {
      const u = rng.range(-1, 1), a = rng.range(0, Math.PI * 2), r = Math.sqrt(1 - u * u);
      d = new THREE.Vector3(Math.cos(a) * r, Math.abs(u), Math.sin(a) * r);
    } while (d.y < 0.1 || Math.abs(d.x) > 0.88);
    pos.set([d.x * 140, d.y * 140, d.z * 140], i * 3);
    size[i] = rng.chance(0.08) ? rng.range(3.2, 4.5) : rng.range(1.2, 2.6);
    phase[i] = rng.range(0, 6.28);
    tint.set(tints[rng.int(0, 3)], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  sg.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  sg.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uPR: { value: Math.min(window.devicePixelRatio, 2) } },
    vertexShader: `attribute float aSize; attribute float aPhase; attribute vec3 aTint; uniform float uTime; uniform float uPR;
      varying vec3 vTint; varying float vA;
      void main(){
        vec3 d = normalize(position);
        float tw = 0.65 + 0.35 * sin(uTime * (1.5 + aPhase * 0.4) + aPhase * 7.0);
        vA = tw * smoothstep(0.1, 0.35, d.y) * (1.0 - smoothstep(0.6, 0.9, abs(d.x)));
        vTint = aTint;
        gl_PointSize = aSize * uPR * (0.8 + 0.4 * tw);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec3 vTint; varying float vA;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, r); gl_FragColor = vec4(vTint * vA * 1.4, a * vA); }`,
  });
  const stars = new THREE.Points(sg, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -9;
  stars.name = 'stars';
  group.add(stars);

  // --- Ay ---
  const dir = moonDirection();
  const moon = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { col: { value: new THREE.Color(PALETTE.moon) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 col; varying vec2 vUv;
        void main(){
          vec2 p = (vUv - 0.5) * 2.0; float r = length(p);
          float disc = smoothstep(0.2, 0.185, r);
          float maria = 0.82 + 0.18 * sin(p.x * 21.0 + sin(p.y * 13.0)) * sin(p.y * 17.0 + 1.3);
          float halo = exp(-r * 5.5) * 0.55 + exp(-r * 14.0) * 0.5;
          vec3 c = col * (disc * maria * 1.7 + halo);
          gl_FragColor = vec4(c, clamp(disc + halo, 0.0, 1.0));
          ${TM}
        }`,
    })
  );
  moon.position.copy(dir).multiplyScalar(MOON.distance);
  moon.lookAt(0, 0, 0);
  moon.renderOrder = -8;
  moon.frustumCulled = false;
  moon.name = 'moon';
  group.add(moon);

  return { group, update(t) { starMat.uniforms.uTime.value = t; } };
}
