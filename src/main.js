// main.js: yalnızca kurulum ve döngü.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA, RENDERER, TIMING } from './config.js';
import { createPlaceholders } from './world/placeholders.js';
import { createGround } from './world/ground.js';
import { createBuildings } from './world/buildings.js';
import { createNeonSigns } from './world/neonSigns.js';
import { createEnvironment } from './world/envMap.js';

const DEBUG = new URLSearchParams(location.search).has('debug');

// --- Renderer ---
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, RENDERER.maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = RENDERER.exposure;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// --- Sahne (arka plan siyah: model dışı her yer siyah) ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

// --- Kamera ---
const camera = new THREE.PerspectiveCamera(
  CAMERA.fov,
  window.innerWidth / window.innerHeight,
  CAMERA.near,
  CAMERA.far
);
camera.position.set(...CAMERA.start.position);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(...CAMERA.start.target);
controls.enableDamping = true;
controls.minDistance = CAMERA.minDistance;
controls.maxDistance = CAMERA.maxDistance;
controls.maxPolarAngle = CAMERA.maxPolarAngle;
// Debug: ?cam=x,y,z,tx,ty,tz ile kamerayı ayarla (ekran görüntüleri için)
const camParam = new URLSearchParams(location.search).get('cam');
if (DEBUG && camParam) {
  const v = camParam.split(',').map(Number);
  if (v.length === 6 && v.every(Number.isFinite)) {
    camera.position.set(v[0], v[1], v[2]);
    controls.target.set(v[3], v[4], v[5]);
  }
}
controls.update();

// --- M0 geçici ışık (M4'te gerçek gece aydınlatmasıyla değişecek) ---
scene.add(new THREE.HemisphereLight(0x8a7fb0, 0x101828, 1.2));
const moon = new THREE.DirectionalLight(0xdfe8ff, 1.5);
moon.position.set(-20, 40, 50);
scene.add(moon);

// --- Dünya ---
scene.environment = createEnvironment(renderer);
scene.environmentIntensity = 0.5;
scene.add(createGround());
const buildings = createBuildings();
scene.add(buildings.group);
const neon = createNeonSigns(buildings.info);
scene.add(neon.group);
scene.add(createPlaceholders());

// --- Resize ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Debug (yalnızca ?debug) ---
let stats = null;
if (DEBUG) {
  const [{ default: Stats }, { GUI }] = await Promise.all([
    import('three/addons/libs/stats.module.js'),
    import('lil-gui'),
  ]);
  stats = new Stats();
  document.body.appendChild(stats.dom);
  const gui = new GUI({ title: 'Debug' });
  gui.add(renderer, 'toneMappingExposure', 0.2, 2, 0.01).name('exposure');
  const info = { calls: 0, triangles: 0 };
  gui.add(info, 'calls').listen().disable();
  gui.add(info, 'triangles').listen().disable();
  window.__info = info;
  gui.add(neon.state, 'flicker').name('neon flicker');
}

// --- Döngü ---
const clock = new THREE.Clock();
let running = true;
let elapsed = 0;
document.addEventListener('visibilitychange', () => {
  running = !document.hidden;
  if (running) clock.getDelta(); // birikmiş zamanı at
});

function frame() {
  requestAnimationFrame(frame);
  if (!running) return;
  const dt = Math.min(clock.getDelta(), TIMING.maxDelta);
  elapsed += dt;
  neon.update(elapsed);
  controls.update();
  renderer.render(scene, camera);
  if (stats) {
    stats.update();
    window.__info.calls = renderer.info.render.calls;
    window.__info.triangles = renderer.info.render.triangles;
  }
}
frame();
