// A1: ıslak yol/kaldırım için düzlemsel yansıma. Yalnızca "yansıyan" katmandaki (layer 1) nesneler aynalı kamerayla
// yarı çözünürlüklü bir HDR hedefe çizilir; yol shader'ı bunu pürüzlülük haritasına göre bulanıklaştırıp ekler.
import * as THREE from 'three';

export const REFLECT_LAYER = 1;
const PLANE_Y = 0.075; // yol (0) ile kaldırım (0.15) arası: ikisinde de hata ≤ 7 cm

/** Alt ağaçtaki tüm mesh/points/line nesnelerini yansıma katmanına ekler (filter(o) false dönerse atlanır). */
export function tagReflective(root, filter) {
  root.traverse((o) => {
    if ((o.isMesh || o.isPoints || o.isLine) && (!filter || filter(o))) o.layers.enable(REFLECT_LAYER);
  });
}

export function createRoadReflection(renderer, scene, camera) {
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: true });
  const vcam = new THREE.PerspectiveCamera();
  vcam.layers.set(REFLECT_LAYER);
  const texMatrix = new THREE.Matrix4();
  const uniforms = {
    tReflect: { value: rt.texture },
    uTexMat: { value: texMatrix },
    uTime: { value: 0 },
    uRain: { value: 0 },
    uReflOn: { value: 1 },
  };
  let scale = 0.5;
  let size = { w: 1, h: 1, pr: 1 };

  const _pos = new THREE.Vector3(), _look = new THREE.Vector3(), _up = new THREE.Vector3(), _rot = new THREE.Matrix4();

  function apply() {
    rt.setSize(Math.max(2, Math.floor(size.w * size.pr * scale)), Math.max(2, Math.floor(size.h * size.pr * scale)));
  }

  function updateVirtualCamera() {
    camera.updateMatrixWorld();
    _pos.setFromMatrixPosition(camera.matrixWorld);
    _rot.extractRotation(camera.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(_pos);
    _up.set(0, 1, 0).applyMatrix4(_rot);
    // PLANE_Y düzlemine göre yansıt
    _pos.y = 2 * PLANE_Y - _pos.y;
    _look.y = 2 * PLANE_Y - _look.y;
    _up.y = -_up.y;
    vcam.position.copy(_pos);
    vcam.up.copy(_up);
    vcam.lookAt(_look);
    vcam.near = camera.near;
    vcam.far = camera.far;
    vcam.updateMatrixWorld();
    vcam.projectionMatrix.copy(camera.projectionMatrix);
    vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    texMatrix.multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
  }

  /** Standart materyale yansıma ekler. mode: 'road' (birikintiler + hafif ıslaklık) | 'side' (yalnızca yağmurda) */
  function patch(mat, mode = 'road') {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uTexMat;\nvarying vec4 vReflUv;\nvarying vec3 vReflW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 reflW = modelMatrix * vec4( transformed, 1.0 );
          vReflUv = uTexMat * reflW;
          vReflW = reflW.xyz;`);
      shader.fragmentShader = (mode === 'side' ? '#define REFL_SIDE\n' : '') + shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D tReflect; uniform float uTime; uniform float uRain; uniform float uReflOn;
          varying vec4 vReflUv; varying vec3 vReflW;
          float rfHash( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
          vec2 rfRipples( vec2 p, float t ){
            vec2 acc = vec2( 0.0 );
            vec2 cell = floor( p * 2.4 );
            for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) {
              vec2 c = cell + vec2( float( i ), float( j ) );
              float h = rfHash( c );
              vec2 ctr = ( c + vec2( rfHash( c + 1.7 ), rfHash( c + 8.3 ) ) ) / 2.4;
              float ph = fract( t * 0.85 + h * 7.0 );
              vec2 dv = p - ctr; float d = length( dv ) + 1e-4;
              float w = exp( - pow( ( d - ph * 0.3 ) * 24.0, 2.0 ) ) * ( 1.0 - ph );
              acc += ( dv / d ) * w;
            }
            return acc;
          }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 1.0 - 0.32 * uRain;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= 1.0 - 0.5 * uRain;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if ( uReflOn > 0.5 ) {
            #ifdef REFL_SIDE
              float puddle = ( 1.0 - smoothstep( 0.22, 0.9, roughnessFactor ) ) * uRain * 0.6;
              float rs = puddle;
            #else
              float puddle = 1.0 - smoothstep( 0.08, 0.55, roughnessFactor );
              float baseW = 0.07 + 0.3 * uRain;
              float rs = mix( baseW, 1.0, puddle );
            #endif
            vec2 ruv = vReflUv.xy / vReflUv.w;
            vec2 dist = vec2( 0.0 );
            if ( uRain > 0.02 ) dist = rfRipples( vReflW.xz, uTime ) * 0.012 * uRain;
            float r = mix( 0.016, 0.0025, puddle ) + 0.008 * uRain;
            vec3 acc = texture2D( tReflect, ruv + dist ).rgb * 2.0;
            for ( int k = 0; k < 8; k ++ ) {
              float a = float( k ) * 0.785398 + 0.3;
              acc += texture2D( tReflect, ruv + dist + vec2( cos( a ) * 0.4, sin( a ) ) * r ).rgb;
            }
            acc /= 10.0;
            float ndv = abs( dot( normalize( vViewPosition ), normal ) );
            float fres = 0.18 + 0.82 * pow( 1.0 - ndv, 3.0 );
            float inb = smoothstep( 0.0, 0.03, ruv.x ) * smoothstep( 1.0, 0.97, ruv.x ) * smoothstep( 0.0, 0.03, ruv.y ) * smoothstep( 1.0, 0.97, ruv.y );
            totalEmissiveRadiance += acc * fres * rs * inb;
          }`);
    };
    mat.customProgramCacheKey = () => `roadRefl:${mode}`;
    mat.needsUpdate = true;
  }

  return {
    uniforms,
    patch,
    setSize(w, h, pr) { size = { w, h, pr }; apply(); },
    /** 0 → kapalı; aksi halde RT çözünürlük çarpanı */
    setScale(s) {
      if (s <= 0) { uniforms.uReflOn.value = 0; scale = 0.25; } else { uniforms.uReflOn.value = 1; scale = s; }
      apply();
    },
    get enabled() { return uniforms.uReflOn.value > 0.5; },
    setRain(v) { uniforms.uRain.value = v; },
    update(t) { uniforms.uTime.value = t; },
    render() {
      if (uniforms.uReflOn.value < 0.5) return;
      updateVirtualCamera();
      const prevTarget = renderer.getRenderTarget();
      const prevAuto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false; // gölge haritası ana geçişte güncellenir
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, vcam);
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = prevAuto;
    },
  };
}
