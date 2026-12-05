// M5: gece denizi — sakin dalgalar, Fresnel + gökyüzü, ay yansıma yolu, neon yansımaları, duvar köpüğü.
import * as THREE from 'three';
import { LAYOUT, PALETTE } from '../config.js';

const MAXR = 32;
export const SEA_Z0 = 8.3;

export function createSea(reflections, moonDir) {
  const z1 = LAYOUT.sea.zMax;
  const geo = new THREE.PlaneGeometry(LAYOUT.xMax - LAYOUT.xMin, z1 - SEA_Z0, 240, 74).rotateX(-Math.PI / 2);

  const rx = new Float32Array(MAXR), rw = new Float32Array(MAXR), rc = Array.from({ length: MAXR }, () => new THREE.Color(0, 0, 0));
  reflections.slice(0, MAXR).forEach((r, i) => { rx[i] = r.x; rw[i] = r.w; rc[i].set(r.color); });

  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uMoon: { value: moonDir.clone().normalize() },
      uDeep: { value: new THREE.Color(PALETTE.sea) },
      uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      uTop: { value: new THREE.Color(PALETTE.skyTop) },
      uMoonCol: { value: new THREE.Color(PALETTE.moon) },
      uRefN: { value: Math.min(reflections.length, MAXR) },
      uRefX: { value: rx }, uRefW: { value: rw }, uRefC: { value: rc },
      uZ0: { value: SEA_Z0 },
    },
    vertexShader: `
      uniform float uTime; uniform float uZ0;
      varying vec3 vWorld; varying vec3 vN;
      void main(){
        vec3 p = position;
        vec4 w0 = modelMatrix * vec4(p, 1.0);
        vec2 q = w0.xz;
        float damp = smoothstep(uZ0, uZ0 + 3.0, q.y) * 0.8 + 0.2;
        // 3 küçük genlikli dalga (yön, dalga sayısı, genlik, hız)
        vec4 W1 = vec4(0.8, 0.6, 0.45, 0.07);
        vec4 W2 = vec4(-0.3, 0.95, 0.8, 0.045);
        vec4 W3 = vec4(0.95, -0.2, 1.3, 0.025);
        float h = 0.0; vec2 d = vec2(0.0);
        float ph, c;
        ph = dot(q, W1.xy) * W1.z + uTime * 0.9;  h += W1.w * sin(ph); c = W1.w * W1.z * cos(ph); d += W1.xy * c;
        ph = dot(q, W2.xy) * W2.z + uTime * 1.2;  h += W2.w * sin(ph); c = W2.w * W2.z * cos(ph); d += W2.xy * c;
        ph = dot(q, W3.xy) * W3.z + uTime * 1.6;  h += W3.w * sin(ph); c = W3.w * W3.z * cos(ph); d += W3.xy * c;
        p.y += h * damp;
        vN = normalize(vec3(-d.x * damp, 1.0, -d.y * damp));
        vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uMoon; uniform vec3 uDeep; uniform vec3 uHorizon; uniform vec3 uTop; uniform vec3 uMoonCol;
      uniform int uRefN; uniform float uRefX[${MAXR}]; uniform float uRefW[${MAXR}]; uniform vec3 uRefC[${MAXR}]; uniform float uZ0;
      varying vec3 vWorld; varying vec3 vN;
      void main(){
        vec3 N = normalize(vN);
        // ince dalgacık
        vec2 p = vWorld.xz;
        N.xz += 0.05 * vec2(sin(p.x*3.1 + uTime*1.3 + sin(p.y*2.3)), sin(p.y*3.7 - uTime*1.1 + sin(p.x*2.7)));
        N.xz += 0.03 * vec2(sin(p.x*7.3 - uTime*1.9 + p.y*2.1), sin(p.y*8.1 + uTime*1.7 + p.x*1.3));
        N = normalize(N);
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 R = reflect(-V, N);
        float ndv = max(dot(N, V), 0.0);
        float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
        float ry = max(R.y, 0.0);
        vec3 sky = mix(uHorizon, uTop, pow(ry, 0.5)) * 1.6;
        sky += vec3(1.0, 0.25, 0.62) * exp(-ry * 6.0) * 0.16;
        vec3 col = mix(uDeep, sky, clamp(fres * 1.15, 0.0, 1.0));
        col += uDeep * 0.6;
        // ay yansıma yolu
        float s = max(dot(R, normalize(uMoon)), 0.0);
        float glit = pow(s, 700.0) * 9.0 + pow(s, 110.0) * 1.1 + pow(s, 16.0) * 0.3;
        // neon yansımaları: kıyıya yakın, dikey uzamış, dalgayla bozulan şeritler
        float zf = vWorld.z - uZ0;
        float fade = exp(-zf * 0.2) * smoothstep(0.0, 0.7, zf);
        for (int i = 0; i < ${MAXR}; i++) {
          if (i >= uRefN) break;
          float wob = sin(vWorld.z * 1.9 + uTime * 0.8 + float(i)) * 0.35 + sin(vWorld.z * 4.7 - uTime * 1.3) * 0.15;
          float dx = (vWorld.x - uRefX[i] + wob) / (uRefW[i] * 0.5 + 0.45);
          float band = exp(-dx * dx);
          float streak = band * fade * (0.68 + 0.32 * sin(vWorld.z * 4.0 - uTime * 1.4 + float(i) * 1.7));
          col += uRefC[i] * streak * 0.34;
        }
        // duvar köpüğü
        float f = 1.0 - smoothstep(0.0, 0.6, zf);
        float foam = f * (0.55 + 0.45 * sin(vWorld.x * 4.0 + uTime * 1.5) * sin(vWorld.x * 1.7 - uTime));
        col = mix(col, vec3(0.5, 0.62, 0.8) * 0.75, clamp(foam, 0.0, 1.0) * 0.75);
        // sahne kenarları siyaha erir
        float ex = 1.0 - smoothstep(50.0, 61.0, abs(vWorld.x));
        col *= ex * (1.0 - smoothstep(36.0, 45.0, vWorld.z));
        col += uMoonCol * glit * step(0.0, R.y) * ex * (1.0 - smoothstep(41.0, 45.0, vWorld.z)); // ay yolu uzakta da görünsün
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, LAYOUT.sea.y, (SEA_Z0 + z1) / 2);
  mesh.name = 'sea';
  mesh.frustumCulled = false;
  return { mesh, update(t) { mat.uniforms.uTime.value = t; } };
}
