// Özel Points shader'ları için boyut ölçeği: gl_PointSize = aSize * uScale / -mv.z
// Render hedefinin (post-process / yansıma RT'si) gerçek yüksekliğine göre ayarlanır.
import * as THREE from 'three';

const _v = new THREE.Vector2();

export function pointScaleHook(points, material) {
  points.onBeforeRender = (renderer) => {
    const rt = renderer.getRenderTarget();
    material.uniforms.uScale.value = (rt ? rt.height : renderer.getDrawingBufferSize(_v).y) * 0.5;
  };
}

/** Sahne kenarlarında siyaha erime (edgeFade ile aynı eşikler) — özel shader'lar için GLSL parçası. */
export const EDGE_GLSL = 'float edgeK(float x){ return 1.0 - smoothstep(50.0, 61.0, abs(x)); }';
