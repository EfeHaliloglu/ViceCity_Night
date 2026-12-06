// main.js: yalnızca kurulum ve döngü.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA, RENDERER, TIMING, FOG, MOON } from './config.js';
import { applyEdgeFade } from './world/edgeFade.js';
import { createSky, moonDirection } from './world/sky.js';
import { createStreetProps } from './world/streetProps.js';
import { createPost } from './post/effects.js';

applyEdgeFade(); // fog chunk yaması: materyaller derlenmeden önce
import { createSea } from './world/sea.js';
import { createPier } from './world/pier.js';
import { createBoats } from './world/boats.js';
import { createPalms } from './world/palms.js';
import { createStreetFurniture } from './world/streetFurniture.js';
import { createBackdrop } from './world/backdrop.js';
import { createTraffic } from './traffic/trafficSystem.js';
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
// Debug: ?cam=x,y,z,tx,ty,tz ile kamerayı ayarla (ekran görüntüleri için). ?nointro girişi atlar.
const camParam = new URLSearchParams(location.search).get('cam');
if (DEBUG && camParam) {
  const v = camParam.split(',').map(Number);
  if (v.length === 6 && v.every(Number.isFinite)) {
    camera.position.set(v[0], v[1], v[2]);
    controls.target.set(v[3], v[4], v[5]);
  }
}
controls.update();

// --- Sinematik giriş: denizden binalara 4.8 sn kayma, sonra kontrol kullanıcıda ---
const INTRO = { dur: 4.8, from: { pos: new THREE.Vector3(-34, 5, 46), target: new THREE.Vector3(-14, 5, -6) } };
const intro = { active: !(DEBUG && (camParam || new URLSearchParams(location.search).has('nointro'))), t: 0 };
const introEnd = { pos: camera.position.clone(), target: controls.target.clone() };
function endIntro() {
  if (!intro.active) return;
  intro.active = false;
  controls.enabled = true;
}
if (intro.active) {
  controls.enabled = false;
  camera.position.copy(INTRO.from.pos);
  controls.target.copy(INTRO.from.target);
  for (const ev of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(ev, endIntro, { once: false });
}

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
const palms = createPalms();
scene.add(palms.group);
scene.add(createStreetFurniture(buildings.info).group);
const backdrop = createBackdrop();
scene.add(backdrop.group);
const traffic = createTraffic();
scene.add(traffic.group);
window.__traffic = traffic; // debug / soak testi

// --- Post-processing ---
const post = createPost(renderer, scene, camera);
renderer.info.autoReset = false; // composer çok geçişli: sayaçlar kare başında sıfırlanır

// V: VHS modu aç/kapa (arayüz yazısı yok)
window.addEventListener('keydown', (e) => { if (e.code === 'KeyV' && !e.repeat) post.toggleVhs(); });

// --- Resize ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  post.setSize(window.innerWidth, window.innerHeight);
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
  gui.add(traffic.state, 'density', 0.3, 2.5, 0.1).name('traffic density');
  const fx = gui.addFolder('post');
  fx.add(post.bloom, 'strength', 0, 3, 0.01).name('bloom strength');
  fx.add(post.bloom, 'radius', 0, 1.5, 0.01).name('bloom radius');
  fx.add(post.bloom, 'threshold', 0, 2, 0.01).name('bloom threshold');
  fx.add(post.grade.uniforms.uVignette, 'value', 0, 1.5, 0.01).name('vignette');
  fx.add(post.grade.uniforms.uGrain, 'value', 0, 0.3, 0.005).name('grain');
  fx.add(post.grade.uniforms.uGrade, 'value', 0, 1, 0.01).name('color grade');
  fx.add(post.state, 'vhs').name('VHS (V)').onChange((v) => post.toggleVhs(v));
}

// Soak testi (?debug&soak=<saniye>): sahne çizmeden trafiği hızlandırıp çarpışma/havuz sızıntısı kontrolü
const soakSec = Number(new URLSearchParams(location.search).get('soak'));
if (DEBUG && soakSec > 0) {
  let minGap = Infinity, maxActive = 0, spawned = 0, prev = 0;
  for (let i = 0; i < soakSec * 10; i++) {
    traffic.tick(0.1, i * 0.1);
    minGap = Math.min(minGap, traffic.minGap());
    const st = traffic.stats();
    maxActive = Math.max(maxActive, st.active);
    if (st.active > prev) spawned += st.active - prev;
    prev = st.active;
  }
  const st = traffic.stats();
  const msg = `SOAK ${soakSec}s minGap=${minGap.toFixed(2)} maxActive=${maxActive} active=${st.active}/${st.total} perLane=${st.perLane.join(',')} geo=${renderer.info.memory.geometries} tex=${renderer.info.memory.textures}`;
  document.title = msg;
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:8px;bottom:8px;color:#0f0;font:14px monospace;background:#000a;padding:6px;z-index:9';
  el.textContent = msg;
  document.body.appendChild(el);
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
  traffic.tick(dt, elapsed);
  palms.update(elapsed);
  backdrop.update(elapsed);
  if (intro.active) {
    intro.t += dt;
    const k = Math.min(1, intro.t / INTRO.dur);
    const e = k * k * (3 - 2 * k) * (1 - 0.0) ; // smoothstep
    camera.position.lerpVectors(INTRO.from.pos, introEnd.pos, e);
    controls.target.lerpVectors(INTRO.from.target, introEnd.target, e);
    if (k >= 1) endIntro();
  }
  controls.update();
  renderer.info.reset();
  post.render(elapsed);
  if (stats) {
    stats.update();
    window.__info.calls = renderer.info.render.calls;
    window.__info.triangles = renderer.info.render.triangles;
  }
}
frame();
