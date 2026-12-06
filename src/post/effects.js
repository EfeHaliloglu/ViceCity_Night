// M8: post-processing — MSAA'lı HDR render hedefi → UnrealBloom → (vignette, grain, renk düzeltme, VHS) → OutputPass (tone mapping + sRGB).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uVignette: { value: 1.0 },
    uGrain: { value: 0.07 },
    uGrade: { value: 1.0 },
    uVhs: { value: 0.0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes;
    uniform float uVignette; uniform float uGrain; uniform float uGrade; uniform float uVhs;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main(){
      vec2 uv = vUv;
      vec3 c;
      if (uVhs > 0.5) {
        // VHS: satır kayması, kromatik sapma, tarama çizgileri
        float band = smoothstep(0.97, 1.0, sin(uv.y * 3.0 - uTime * 0.7));
        uv.x += (hash(vec2(floor(uv.y * uRes.y * 0.5), floor(uTime * 24.0))) - 0.5) * 0.0025 + band * 0.01;
        float ca = 0.0022;
        c = vec3(texture2D(tDiffuse, uv + vec2(ca, 0.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - vec2(ca, 0.0)).b);
        c *= 0.86 + 0.14 * sin(uv.y * uRes.y * 3.14159);
        c += (hash(uv * uRes + uTime) - 0.5) * 0.02;
      } else {
        c = texture2D(tDiffuse, uv).rgb;
      }
      // renk düzeltme: gölgelerde mor-mavi, parlak noktalarda pembe-turuncu eğilim
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float sh = 1.0 - smoothstep(0.0, 0.35, lum);
      float hi = smoothstep(0.6, 2.5, lum);
      vec3 g = c * mix(vec3(1.0), vec3(0.88, 0.84, 1.22), sh * 0.7) * mix(vec3(1.0), vec3(1.14, 0.96, 0.88), hi * 0.6);
      c = mix(c, g, uGrade);
      // film grain (çarpımsal: siyah siyah kalır)
      float n = hash(vUv * uRes + fract(uTime) * 91.7) - 0.5;
      c *= 1.0 + n * uGrain;
      // vignette: kenarları siyaha karartır
      float d = length((vUv - 0.5) * vec2(1.0, 0.9)) * 1.45;
      c *= 1.0 - smoothstep(0.62, 1.22, d) * uVignette;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function createPost(renderer, scene, camera) {
  const size = renderer.getSize(new THREE.Vector2());
  const pr = renderer.getPixelRatio();
  const target = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(pr);
  composer.setSize(size.x, size.y);

  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.65, 0.5, 1.0);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.uRes.value.set(size.x * pr, size.y * pr);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  const state = { vhs: false };
  return {
    composer, bloom, grade, state,
    setSize(w, h) {
      composer.setSize(w, h);
      grade.uniforms.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
    },
    toggleVhs(on = !state.vhs) { state.vhs = on; grade.uniforms.uVhs.value = on ? 1 : 0; },
    render(t) { grade.uniforms.uTime.value = t; composer.render(); },
  };
}
