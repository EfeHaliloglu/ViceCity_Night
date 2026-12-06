// A4: ara sıra sahilden geçen martı/kuş sürüsü — binaların ışıklı cephesi önünde koyu siluetler (kanat çırpma shader'da).
import * as THREE from 'three';
import { createRng } from '../utils/random.js';

const N = 6;
const CYCLE = 80;      // sürü her 80 sn'de bir geçer
const SPEED = 4.2;

export function createBirds() {
  const rng = createRng(777);
  // Kuş: gövde + iki kanat (3 üçgen). aWing: kanat ucunda ±1, gövdede 0.
  const pos = [0, 0, 0.32, -0.07, 0, -0.18, 0.07, 0, -0.18, // gövde
    -0.07, 0, 0.05, -0.75, 0, -0.1, -0.1, 0, -0.22, // sol kanat
    0.07, 0, 0.05, 0.1, 0, -0.22, 0.75, 0, -0.1]; // sağ kanat
  const wing = [0, 0, 0, 0, 1, 0.3, 0, 0.3, 1];
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  const off = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) off.set([rng.range(0, 7), rng.range(13, 19), 14 + rng.range(-2, 2), rng.range(5, 9)], i * 4);
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); // gecikme, y, z, kanat hızı
  g.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute float aWing; attribute vec4 aOff; uniform float uTime; varying float vOn;
      void main(){
        float u = mod(uTime * 1.0 + ${CYCLE.toFixed(1)} - 28.0 - aOff.x, ${CYCLE.toFixed(1)});
        float x = -62.0 + u * ${SPEED.toFixed(2)};
        vOn = step(x, 62.0);
        vec3 p = vec3(position.z, position.y, -position.x) * 1.35; // burun +X yönüne bakar
        p.y += sin(uTime * aOff.w + aOff.x * 3.0) * aWing * 0.28;
        p.y += sin(uTime * 0.5 + aOff.x) * 0.5 + aOff.y;
        p.z += aOff.z + sin(uTime * 0.37 + aOff.x * 2.0) * 0.8;
        p.x += x;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `varying float vOn; void main(){ if (vOn < 0.5) discard; gl_FragColor = vec4(0.02, 0.012, 0.03, 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.name = 'birds';
  return { mesh, update(t) { mat.uniforms.uTime.value = t; mesh.visible = ((t + CYCLE - 28) % CYCLE) < 37; } };
}
