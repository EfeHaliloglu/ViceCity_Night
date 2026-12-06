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
        glow: { value: new THREE.Color(0xff3fa0) }, uTime: { value: 0 }, uCloud: { value: 0 }, uFlash: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; uniform float uTime; uniform float uCloud; uniform float uFlash; varying vec3 vDir;
        float h21(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
        float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1.0,0.0)), f.x), mix(h21(i + vec2(0.0,1.0)), h21(i + vec2(1.0,1.0)), f.x), f.y); }
        float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
        void main(){
          float h = vDir.y;
          vec3 col = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.45));
          col += glow * exp(-abs(h) * 7.0) * (0.07 + 0.10 * clamp(vDir.z, 0.0, 1.0));   // ufukta pembe-mor ışıma
          // ince bulut şeritleri: şehir ışığıyla alttan pembe/mor aydınlanır; yağmurda kapanır
          vec2 cp = vDir.xz / max(vDir.y + 0.16, 0.06) * 1.7 + vec2(uTime * 0.012, 3.1);
          float cn = fbm(cp * vec2(1.0, 2.2));
          float cm = smoothstep(0.50 - 0.18 * uCloud, 0.82 - 0.2 * uCloud, cn) * smoothstep(0.01, 0.2, h) * (1.0 - smoothstep(0.6, 0.95, h));
          vec3 cc = mix(vec3(0.55, 0.12, 0.38), vec3(0.16, 0.12, 0.42), smoothstep(0.0, 0.5, h));
          col += cc * cm * (0.3 + 0.45 * uCloud) * (0.6 + 0.4 * clamp(vDir.z * 0.5 + 0.5, 0.0, 1.0));
          col += uFlash * (vec3(0.25, 0.26, 0.5) * (0.4 + cm * 1.4));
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
  const domeMat = dome.material;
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
    uniforms: { uTime: { value: 0 }, uPR: { value: Math.min(window.devicePixelRatio, 2) }, uVis: { value: 1 } },
    vertexShader: `attribute float aSize; attribute float aPhase; attribute vec3 aTint; uniform float uTime; uniform float uPR; uniform float uVis;
      varying vec3 vTint; varying float vA;
      void main(){
        vec3 d = normalize(position);
        float tw = 0.65 + 0.35 * sin(uTime * (1.5 + aPhase * 0.4) + aPhase * 7.0);
        vA = tw * uVis * smoothstep(0.1, 0.35, d.y) * (1.0 - smoothstep(0.6, 0.9, abs(d.x)));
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

  // --- Kayan yıldız (A4): seyrek, kısa; kuyruk Points ile ---
  const TRAIL = 16;
  const sp = new Float32Array(TRAIL * 3), sa = new Float32Array(TRAIL);
  const shg = new THREE.BufferGeometry();
  shg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  shg.setAttribute('aAlpha', new THREE.BufferAttribute(sa, 1));
  const shMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uPR: { value: Math.min(window.devicePixelRatio, 2) } },
    vertexShader: `attribute float aAlpha; uniform float uPR; varying float vA;
      void main(){ vA = aAlpha; gl_PointSize = (1.5 + 3.5 * aAlpha) * uPR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, r) * vA; gl_FragColor = vec4(vec3(0.85, 0.92, 1.0) * a * 1.6, a); }`,
  });
  const shoot = new THREE.Points(shg, shMat);
  shoot.frustumCulled = false;
  shoot.renderOrder = -7;
  shoot.name = 'shootingStar';
  group.add(shoot);
  const srng = createRng(5150);
  const star = { next: 14, t0: -1, a: new THREE.Vector3(), v: new THREE.Vector3(), dur: 0.9, enabled: true };
  function updateShoot(t) {
    if (star.t0 < 0 && star.enabled && t > star.next) {
      star.t0 = t;
      const side = srng.chance(0.6) ? -1 : 1; // çoğunlukla bina tarafı (varsayılan kameranın baktığı yön)
      const az = srng.range(-0.55, 0.55);
      const el = srng.range(0.38, 0.62);
      star.a.set(Math.sin(az), el, side * Math.cos(az)).normalize().multiplyScalar(130);
      const dir = new THREE.Vector3(srng.chance(0.5) ? 1 : -1, -srng.range(0.25, 0.5), 0).normalize();
      star.v.copy(dir).multiplyScalar(srng.range(60, 90));
      star.dur = srng.range(0.7, 1.1);
    }
    let on = false;
    if (star.t0 >= 0) {
      const u = (t - star.t0) / star.dur;
      if (u >= 1) { star.t0 = -1; star.next = t + srng.range(22, 55); }
      else {
        on = true;
        const env = Math.sin(u * Math.PI);
        for (let i = 0; i < TRAIL; i++) {
          const back = i * 0.014;
          sp[i * 3] = star.a.x + star.v.x * (u * star.dur - back);
          sp[i * 3 + 1] = star.a.y + star.v.y * (u * star.dur - back);
          sp[i * 3 + 2] = star.a.z + star.v.z * (u * star.dur - back);
          sa[i] = env * Math.pow(1 - i / TRAIL, 1.6);
        }
        shg.attributes.position.needsUpdate = true;
        shg.attributes.aAlpha.needsUpdate = true;
      }
    }
    shoot.visible = on;
  }
  shoot.visible = false;

  return {
    group,
    update(t) { starMat.uniforms.uTime.value = t; domeMat.uniforms.uTime.value = t; updateShoot(t); },
    /** Yağmur/kapalı hava: 0..1 (bulut örtüsü artar, yıldızlar söner) */
    setOvercast(v) { domeMat.uniforms.uCloud.value = v; starMat.uniforms.uVis.value = 1 - 0.92 * v; star.enabled = v < 0.2; },
    setFlash(v) { domeMat.uniforms.uFlash.value = v; },
  };
}
