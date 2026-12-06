// A3 + A6: hacimsel hava — lamba ışık konileri, kıyı sisi, rögar buharı.
import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { createRng } from '../utils/random.js';
import { pointScaleHook, EDGE_GLSL } from '../utils/pointScale.js';

const NOISE_GLSL = `
  float h21(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
`;

/** A3: sokak lambalarının altına inen yumuşak ışık konileri (instanced, additive). */
export function createLampCones(props) {
  const H = 6.4, R = 2.9;
  const geo = new THREE.ConeGeometry(R, H, 28, 1, true).translate(0, -H / 2, 0); // tepe (0,0,0), taban y=-H
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uCol: { value: new THREE.Color(PALETTE.sodiumLamp).multiplyScalar(0.55) }, uH: { value: H } },
    vertexShader: `uniform float uH; varying float vAlong; varying vec3 vN; varying vec3 vV; varying float vWX;
      void main(){
        mat4 im = mat4(1.0);
        #ifdef USE_INSTANCING
          im = instanceMatrix;
        #endif
        vec4 w = modelMatrix * im * vec4(position, 1.0);
        vWX = w.x;
        vec4 mv = viewMatrix * w;
        vAlong = clamp(-position.y / uH, 0.0, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vAlong; varying vec3 vN; varying vec3 vV; varying float vWX;
      ${EDGE_GLSL}
      void main(){
        float f = abs(dot(normalize(vN), normalize(vV)));
        float a = pow(f, 1.6) * pow(1.0 - vAlong, 1.7) * smoothstep(0.0, 0.06, vAlong);
        gl_FragColor = vec4(uCol * a * edgeK(vWX), 1.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, props.lamps.length);
  const m = new THREE.Matrix4();
  props.lamps.forEach((l, i) => mesh.setMatrixAt(i, m.makeTranslation(l.x, props.globeY - 0.1, l.z + l.dir * props.arm)));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.name = 'lampCones';
  return mesh;
}

/** A3: deniz duvarı boyunca süzülen alçak sis. */
export function createGroundMist() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; varying vec3 vW; ${NOISE_GLSL} ${EDGE_GLSL}
      void main(){
        float f = fbm(vW.xz * 0.11 + vec2(uTime * 0.035, uTime * 0.012));
        float g = fbm(vW.xz * 0.23 - vec2(uTime * 0.02, 0.0) + 7.3);
        float a = smoothstep(0.38, 0.85, f);
        a *= smoothstep(8.2, 9.6, vW.z) * (1.0 - smoothstep(13.0, 30.0, vW.z));
        vec3 col = mix(vec3(0.55, 0.2, 0.55), vec3(0.18, 0.45, 0.62), g) * a * 0.34;
        gl_FragColor = vec4(col * edgeK(vW.x), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(130, 24).rotateX(-Math.PI / 2), mat);
  mesh.position.set(0, -0.35, 20);
  mesh.renderOrder = 3;
  mesh.name = 'groundMist';
  mesh.frustumCulled = false;
  return { mesh, update(t) { mat.uniforms.uTime.value = t; } };
}

/** A6: rögar ve havalandırmalardan yükselen buhar (Points, shader'da hareket). */
export function createSteam() {
  const rng = createRng(8181);
  const sources = [
    { p: [-40, 0.01, 1.4], c: 0xff4fa8 }, { p: [18, 0.01, -1.9], c: 0x2ff3ff }, { p: [33, 0.01, 1.6], c: 0xffb060 },
    { p: [-18, 0.16, -5.4], c: 0xb44bff }, { p: [28, 0.16, -5.6], c: 0xff4fa8 },
  ];
  const PER = 26;
  const N = sources.length * PER;
  const src = new Float32Array(N * 3), seed = new Float32Array(N * 2), tint = new Float32Array(N * 3);
  const col = new THREE.Color();
  let k = 0;
  for (const s of sources) {
    col.set(s.c);
    for (let i = 0; i < PER; i++, k++) {
      src.set(s.p, k * 3);
      seed.set([rng.range(0, 1), rng.range(0.7, 1.3)], k * 2);
      tint.set([col.r, col.g, col.b], k * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(src, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
  g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uScale: { value: 400 } },
    vertexShader: `attribute vec2 aSeed; attribute vec3 aTint; uniform float uTime; uniform float uScale;
      varying float vA; varying vec3 vC; varying float vWX;
      void main(){
        float life = fract(uTime * 0.16 * aSeed.y + aSeed.x);
        float ph = aSeed.x * 40.0;
        vec3 p = position;
        p.y += life * 2.7;
        p.x += life * 0.9 + sin(uTime * 0.7 + ph) * 0.25 * life;
        p.z += cos(uTime * 0.6 + ph * 1.3) * 0.25 * life;
        vA = sin(life * 3.14159) * (1.0 - life * 0.4) * 0.55;
        vC = aTint * 0.55 + 0.45;
        vWX = p.x;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_PointSize = (0.45 + 1.5 * life) * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; varying vec3 vC; varying float vWX; ${EDGE_GLSL}
      void main(){
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, r); a *= a;
        gl_FragColor = vec4(vC * a * vA * 0.5 * edgeK(vWX), 1.0);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pointScaleHook(pts, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  pts.name = 'steam';
  return { points: pts, update(t) { mat.uniforms.uTime.value = t; } };
}
