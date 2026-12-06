// M8 + A2: post-processing — MSAA'lı HDR hedef → UnrealBloom → anamorfik flare → (vignette, grain, renk düzeltme, VHS, flash) → OutputPass.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const FLARE_STRENGTH = 0.6;
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';

/** A2: parlak kaynaklardan yatay (anamorfik) ışık çizgisi. Girişi okur, sonucu kendi hedefine yazar (needsSwap=false). */
class FlarePass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt1 = new THREE.WebGLRenderTarget(2, 2, o); // 1/2 çözünürlük: eşik + yatay kutu bulanıklığı
    this.rt2 = new THREE.WebGLRenderTarget(2, 2, o); // 1/4 çözünürlük: geniş yatay gauss
    this.quad = new FullScreenQuad();
    this.matA = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uPx: { value: 1 }, uThresh: { value: 1.15 } },
      vertexShader: VS,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uPx; uniform float uThresh; varying vec2 vUv;
        void main(){
          vec3 acc = vec3(0.0);
          for (int i = 0; i < 8; i++) { float o = (float(i) - 3.5) * 2.0 * uPx; acc += texture2D(tDiffuse, vUv + vec2(o, 0.0)).rgb; }
          acc /= 8.0;
          float l = max(acc.r, max(acc.g, acc.b));
          acc *= max(l - uThresh, 0.0) / max(l, 1e-4);
          gl_FragColor = vec4(acc, 1.0);
        }`,
    });
    this.matB = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uStep: { value: 1 } },
      vertexShader: VS,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uStep; varying vec2 vUv;
        void main(){
          vec3 acc = vec3(0.0); float ws = 0.0;
          for (int i = -20; i <= 20; i++) {
            float f = float(i);
            float w = exp(-f * f / 128.0);
            acc += texture2D(tDiffuse, vUv + vec2(f * uStep, 0.0)).rgb * w; ws += w;
          }
          gl_FragColor = vec4(acc / ws, 1.0);
        }`,
    });
  }
  get texture() { return this.rt2.texture; }
  setSize(w, h) {
    this.rt1.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    this.rt2.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
    this.matA.uniforms.uPx.value = 1 / w;
    this.matB.uniforms.uStep.value = 4 / this.rt1.width;
  }
  render(renderer, writeBuffer, readBuffer) {
    this.quad.material = this.matA;
    this.matA.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.rt1);
    this.quad.render(renderer);
    this.quad.material = this.matB;
    this.matB.uniforms.tDiffuse.value = this.rt1.texture;
    renderer.setRenderTarget(this.rt2);
    this.quad.render(renderer);
  }
  dispose() { this.rt1.dispose(); this.rt2.dispose(); this.matA.dispose(); this.matB.dispose(); this.quad.dispose(); }
}

const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null },
    tFlare: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uVignette: { value: 1.0 },
    uGrain: { value: 0.07 },
    uGrade: { value: 1.0 },
    uVhs: { value: 0.0 },
    uFlare: { value: 1.0 },
    uFlash: { value: 0.0 },
  },
  vertexShader: VS,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform sampler2D tFlare; uniform float uTime; uniform vec2 uRes;
    uniform float uVignette; uniform float uGrain; uniform float uGrade; uniform float uVhs; uniform float uFlare; uniform float uFlash;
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
      // anamorfik flare: mavimsi yatay çizgiler
      if (uFlare > 0.001) c += texture2D(tFlare, uv).rgb * vec3(0.55, 0.85, 1.25) * uFlare;
      // şimşek parlaması
      c += uFlash * vec3(0.16, 0.15, 0.30) * (0.4 + 0.6 * smoothstep(0.0, 0.6, 1.0 - vUv.y));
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
  const flare = new FlarePass();
  flare.setSize(size.x * pr, size.y * pr);
  composer.addPass(flare);
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.uRes.value.set(size.x * pr, size.y * pr);
  grade.uniforms.tFlare.value = flare.texture;
  grade.uniforms.uFlare.value = FLARE_STRENGTH;
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  const state = { vhs: false, flare: true };
  const api = {
    composer, bloom, grade, flare, state,
    setSize(w, h) {
      const p = renderer.getPixelRatio();
      composer.setPixelRatio(p);
      composer.setSize(w, h);
      flare.setSize(w * p, h * p);
      grade.uniforms.uRes.value.set(w * p, h * p);
    },
    toggleVhs(on = !state.vhs) { state.vhs = on; grade.uniforms.uVhs.value = on ? 1 : 0; },
    setFlare(on) { state.flare = on; flare.enabled = on; grade.uniforms.uFlare.value = on ? FLARE_STRENGTH : 0; },
    /** MSAA örnek sayısı (0 = kapalı); hedefler bir sonraki karede yeniden oluşur */
    setSamples(n) {
      for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
        if (rt.samples !== n) { rt.samples = n; rt.dispose(); }
      }
    },
    render(t) { grade.uniforms.uTime.value = t; composer.render(); },
  };
  return api;
}
