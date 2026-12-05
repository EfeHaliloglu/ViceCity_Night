// Geçici/yardımcı ortam haritası: ıslak yüzeylerde yansıyacak mor ufuk + birkaç neon şerit.
// M3/M4'te gerçek tabela ve gökyüzü gelince yoğunluğu ayarlanır.
import * as THREE from 'three';
import { PALETTE } from '../config.js';

export function createEnvironment(renderer) {
  const env = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        top: { value: new THREE.Color(PALETTE.skyTop) },
        horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      },
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 horizon; varying vec3 p; void main(){ float h = clamp(p.y*1.4+0.15,0.,1.); gl_FragColor = vec4(mix(horizon, top, pow(h,0.6))*2.2, 1.); }',
    })
  );
  env.add(sky);
  const strips = [
    [PALETTE.neonPink, -30, 12, 20], [PALETTE.neonCyan, 10, 10, 20],
    [PALETTE.neonPurple, 30, 14, -20], [PALETTE.neonOrange, -10, 8, -20],
  ];
  for (const [c, x, y, z] of strips) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(6) }));
    m.position.set(x, y, z);
    env.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.02);
  pmrem.dispose();
  sky.geometry.dispose();
  return rt.texture;
}
