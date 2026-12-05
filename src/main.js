// main.js: yalnızca kurulum ve döngü.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA, RENDERER, TIMING, FOG, MOON } from './config.js';
import { applyEdgeFade } from './world/edgeFade.js';
import { createSky, moonDirection } from './world/sky.js';
import { createStreetProps } from './world/streetProps.js';

applyEdgeFade(); // fog chunk yaması: materyaller derlenmeden önce
import { createSea } from './world/sea.js';
import { createPier } from './world/pier.js';
import { createBoats } from './world/boats.js';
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

// --- Gece aydınlatması ---
scene.fog = new THREE.FogExp2(FOG.color, FOG.density);
scene.add(new THREE.HemisphereLight(0x3a2a6a, 0x0a1224, 0.55));
const moonLight = new THREE.DirectionalLight(0x9fb4ff, 1.0);
moonLight.position.copy(moonDirection()).multiplyScalar(80);
moonLight.target.position.set(0, 0, 0);
moonLight.castShadow = true; // sahnedeki tek gölge ışığı
moonLight.shadow.mapSize.set(2048, 2048);
Object.assign(moonLight.shadow.camera, { left: -80, right: 80, top: 50, bottom: -50, near: 1, far: 220 });
moonLight.shadow.bias = -0.0004;
moonLight.shadow.normalBias = 0.06;
scene.add(moonLight, moonLight.target);
void MOON;

// --- Dünya ---
scene.environment = createEnvironment(renderer);
scene.environmentIntensity = 0.3;
const sky = createSky();
scene.add(sky.group);
const props = createStreetProps();
scene.add(props.group);
scene.add(createGround());
const buildings = createBuildings();
scene.add(buildings.group);
const neon = createNeonSigns(buildings.info);
scene.add(neon.group);
const sea = createSea([
  ...neon.reflections,
  ...Array.from({ length: 9 }, (_, k) => ({ x: k === 5 ? 7.5 : -48 + 12 * k, w: 0.2, color: 0xff9a3c })), // sağ kaldırım lambaları
], moonDirection());
scene.add(sea.mesh);
scene.add(createPier().group);
const boats = createBoats();
scene.add(boats.group);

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
  props.update(elapsed);
  sky.update(elapsed);
  sea.update(elapsed);
  boats.update(elapsed);
  controls.update();
  renderer.render(scene, camera);
  if (stats) {
    stats.update();
    window.__info.calls = renderer.info.render.calls;
    window.__info.triangles = renderer.info.render.triangles;
  }
}
frame();
