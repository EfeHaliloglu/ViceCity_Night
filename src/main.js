// main.js: kurulum ve döngü. Sahne adım adım kurulur (yükleme ekranı boyanabilsin diye adımlar arasında kareye döner).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA, RENDERER, TIMING, FOG } from './config.js';
import { applyEdgeFade } from './world/edgeFade.js';
import { createSky, moonDirection } from './world/sky.js';
import { createStreetProps } from './world/streetProps.js';
import { createPost } from './post/effects.js';
import { createSea } from './world/sea.js';
import { createPier } from './world/pier.js';
import { createBoats } from './world/boats.js';
import { createSeaLife } from './world/seaLife.js';
import { createPalms } from './world/palms.js';
import { createStreetFurniture } from './world/streetFurniture.js';
import { createBackdrop } from './world/backdrop.js';
import { createBirds } from './world/birds.js';
import { createHelicopter } from './world/helicopter.js';
import { createPedestrians } from './world/pedestrians.js';
import { createTraffic } from './traffic/trafficSystem.js';
import { createGround } from './world/ground.js';
import { createBuildings } from './world/buildings.js';
import { createNeonSigns } from './world/neonSigns.js';
import { createEnvironment } from './world/envMap.js';
import { createRoadReflection, tagReflective, REFLECT_LAYER } from './fx/roadReflection.js';
import { createLampCones, createGroundMist, createSteam } from './fx/atmosphere.js';
import { createRain } from './fx/rain.js';
import { createFireworks } from './fx/fireworks.js';
import { createQuality, buildLevels } from './quality.js';

applyEdgeFade(); // fog chunk yaması: materyaller derlenmeden önce

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // C5: hareket azaltma
const coarse = matchMedia('(pointer: coarse)').matches;               // dokunmatik cihaz

// --- Yükleme ekranı (C1) ---
const bootEl = document.getElementById('boot');
const fillEl = document.getElementById('boot-fill');
const subEl = document.getElementById('boot-sub');
const paint = () => new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 90); });
async function step(p, label) {
  fillEl.style.width = `${Math.round(p * 100)}%`;
  if (label) subEl.textContent = label;
  await paint();
}
function fail(msg) {
  subEl.textContent = '';
  const e = document.createElement('div');
  e.className = 'b-err';
  e.textContent = msg;
  bootEl.querySelector('.b-inner').appendChild(e);
  throw new Error(msg);
}

// --- Renderer ---
const levels = buildLevels(window.devicePixelRatio || 1);
const startLevel = DEBUG ? Number(params.get('quality') ?? 0) : (coarse ? 2 : 0);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); // MSAA post hedefinde
} catch (e) {
  fail('WebGL başlatılamadı. Güncel Chrome, Edge veya Firefox ile (donanım hızlandırma açık) dene.');
}
renderer.setPixelRatio(levels[Math.min(startLevel, levels.length - 1)].pr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = RENDERER.exposure;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const dom = renderer.domElement;

// WebGL bağlam kaybı: kurtarılamazsa sayfayı yenile
let running = true;
dom.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; });
dom.addEventListener('webglcontextrestored', () => location.reload());

// --- Sahne (arka plan siyah: model dışı her yer siyah) ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

// --- Kamera ---
const camera = new THREE.PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far);
camera.position.set(...CAMERA.start.position);

const controls = new OrbitControls(camera, dom);
controls.target.set(...CAMERA.start.target);
controls.enableDamping = true;
controls.minDistance = CAMERA.minDistance;
controls.maxDistance = CAMERA.maxDistance;
controls.maxPolarAngle = CAMERA.maxPolarAngle;
// Debug: ?cam=x,y,z,tx,ty,tz ile kamerayı ayarla (ekran görüntüleri için). ?nointro girişi atlar.
const camParam = params.get('cam');
if (DEBUG && camParam) {
  const v = camParam.split(',').map(Number);
  if (v.length === 6 && v.every(Number.isFinite)) {
    camera.position.set(v[0], v[1], v[2]);
    controls.target.set(v[3], v[4], v[5]);
  }
}

// C2: dikey/dar ekranlarda yatay görüş açısı daralır → FOV'u büyüt, kamerayı uzaklaştır
let aspectMult = 1;
function fitAspect() {
  const aspect = window.innerWidth / window.innerHeight;
  const k = THREE.MathUtils.clamp(1.3 / aspect, 1, 2.8);
  const fov = Math.min(72, CAMERA.fov * (1 + (k - 1) * 0.42));
  const mult = (k * Math.tan(THREE.MathUtils.degToRad(CAMERA.fov / 2))) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  camera.aspect = aspect;
  camera.fov = fov;
  camera.updateProjectionMatrix();
  controls.minDistance = CAMERA.minDistance * mult;
  controls.maxDistance = CAMERA.maxDistance * mult;
  const off = camera.position.clone().sub(controls.target).multiplyScalar(mult / aspectMult);
  camera.position.copy(controls.target).add(off);
  aspectMult = mult;
}
fitAspect();
controls.update();

// --- Sinematik giriş: denizden binalara 4.8 sn kayma, sonra kontrol kullanıcıda ---
const INTRO = { dur: 4.8, from: { pos: new THREE.Vector3(-34, 5, 46), target: new THREE.Vector3(-14, 5, -6) } };
INTRO.from.pos.sub(INTRO.from.target).multiplyScalar(aspectMult).add(INTRO.from.target);
const intro = { active: !calm && !(DEBUG && (camParam || params.has('nointro'))), t: 0 };
const introEnd = { pos: camera.position.clone(), target: controls.target.clone() };
const introEvents = ['pointerdown', 'wheel', 'keydown'];
function endIntro() {
  if (!intro.active) return;
  intro.active = false;
  controls.enabled = true;
  for (const ev of introEvents) window.removeEventListener(ev, endIntro);
}
if (intro.active) {
  controls.enabled = false;
  camera.position.copy(INTRO.from.pos);
  controls.target.copy(INTRO.from.target);
  for (const ev of introEvents) window.addEventListener(ev, endIntro);
}

await step(0.06, 'ışıklar yakılıyor');

// --- Gece aydınlatması ---
scene.fog = new THREE.FogExp2(FOG.color, FOG.density);
const hemi = new THREE.HemisphereLight(0x3a2a6a, 0x0a1224, 0.55);
scene.add(hemi);
const moonLight = new THREE.DirectionalLight(0x9fb4ff, 1.0);
moonLight.position.copy(moonDirection()).multiplyScalar(80);
moonLight.target.position.set(0, 0, 0);
moonLight.castShadow = true; // sahnedeki tek gölge ışığı
moonLight.shadow.mapSize.set(2048, 2048);
Object.assign(moonLight.shadow.camera, { left: -80, right: 80, top: 50, bottom: -50, near: 1, far: 220 });
moonLight.shadow.bias = -0.0004;
moonLight.shadow.normalBias = 0.06;
scene.add(moonLight, moonLight.target);

// --- Dünya ---
const reflection = createRoadReflection(renderer, scene, camera); // A1: ıslak yol yansıması
scene.environment = createEnvironment(renderer);
scene.environmentIntensity = 0.3;
const sky = createSky();
scene.add(sky.group);
const props = createStreetProps();
scene.add(props.group);
await step(0.18, 'asfalt ıslatılıyor');
scene.add(createGround(reflection));
const buildings = createBuildings();
scene.add(buildings.group);
await step(0.34, 'neonlar yanıyor');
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
const seaLife = createSeaLife(boats, { calm });
scene.add(seaLife.group);
await step(0.52, 'palmiyeler dikiliyor');
const palms = createPalms();
scene.add(palms.group);
scene.add(createStreetFurniture(buildings.info).group);
const backdrop = createBackdrop();
scene.add(backdrop.group);
const birds = createBirds();
scene.add(birds.mesh);
await step(0.66, 'trafik ısınıyor');
const traffic = createTraffic();
traffic.state.calm = calm;
scene.add(traffic.group);
const peds = createPedestrians({ traffic, buildingsInfo: buildings.info });
scene.add(peds.group);
const heli = createHelicopter();
scene.add(heli.group);
await step(0.8, 'hava hazırlanıyor');
const cones = createLampCones(props);
scene.add(cones);
const mist = createGroundMist();
scene.add(mist.mesh);
const steam = createSteam();
scene.add(steam.points);
const rain = createRain({ calm });
scene.add(rain.lines);
const fireworks = createFireworks({ calm });
scene.add(fireworks.points);

// Hareket azaltma: titreşimleri kapat
if (calm) { neon.state.flicker = false; props.state.on = false; buildings.setCalm(true); }

// --- Yansıyan katman: yalnızca ışık kaynakları ve görünür yüzeyler yola yansır ---
tagReflective(sky.group);
tagReflective(buildings.group);
tagReflective(neon.group, (o) => o.name === 'signHalos'); // yazı mesh'leri tek tek çizilir (pahalı): yola yumuşak halo olarak yansır
tagReflective(props.group, (o) => /lampBodies|lampGlobes|lampHalos/.test(o.name));
tagReflective(palms.group, (o) => o.name !== 'palmPools');
tagReflective(traffic.group, (o) => /:(paint|trim|lights)$|carHalos|sirenHalos/.test(o.name));
tagReflective(peds.group);
tagReflective(heli.group, (o) => o.isPoints);
scene.traverse((o) => { if (o.isLight) o.layers.enable(REFLECT_LAYER); });

await step(0.92, 'son rötuşlar');

// --- Post-processing ---
const post = createPost(renderer, scene, camera);
renderer.info.autoReset = false; // composer çok geçişli: sayaçlar kare başında sıfırlanır
if (calm) { post.grade.uniforms.uGrain.value = 0.02; }

// C3: adaptif kalite
function applyQuality(l) {
  renderer.setPixelRatio(l.pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  post.setSize(window.innerWidth, window.innerHeight);
  reflection.setSize(window.innerWidth, window.innerHeight, l.pr);
  reflection.setScale(l.refl);
  post.setFlare(l.flare);
  post.setSamples(l.samples);
}
const adaptive = !DEBUG || params.has('adaptive');
const quality = createQuality({ levels, start: startLevel, apply: applyQuality, adaptive });

// --- Klavye: V = VHS, R = yağmur, P = fotoğraf, F = tam ekran ---
let shotReq = false;
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyV' && !calm) post.toggleVhs();
  else if (e.code === 'KeyR') rain.toggle();
  else if (e.code === 'KeyP') shotReq = true;
  else if (e.code === 'KeyF') {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }
});

// --- B7: tabelaya tıkla → söner/yanar ---
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pickSign(ev) {
  const r = dom.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(neon.pickables, false)[0];
  return hit ? neon.sidOf(hit.object) : undefined;
}
let down = null, lastMove = 0;
dom.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
dom.addEventListener('pointerup', (e) => {
  if (!down || intro.active || e.button !== 0) { down = null; return; }
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (moved < 7 && performance.now() - down.t < 450) {
    const sid = pickSign(e);
    if (sid !== undefined) neon.toggle(sid);
  }
  down = null;
});
dom.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || e.buttons || intro.active) return;
  const n = performance.now();
  if (n - lastMove < 70) return;
  lastMove = n;
  dom.style.cursor = pickSign(e) !== undefined ? 'pointer' : '';
});

// --- Resize ---
window.addEventListener('resize', () => {
  fitAspect();
  renderer.setSize(window.innerWidth, window.innerHeight);
  post.setSize(window.innerWidth, window.innerHeight);
  reflection.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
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
  let nLights = 0;
  scene.traverse((o) => { if (o.isPointLight || o.isSpotLight) nLights++; });
  window.__lights = nLights;
  window.__traffic = traffic;
  window.__quality = quality;
  gui.add(neon.state, 'flicker').name('neon flicker');
  gui.add(traffic.state, 'density', 0.3, 2.5, 0.1).name('traffic density');
  gui.add(traffic.state, 'events').name('police/ambulance');
  gui.add({ level: quality.level }, 'level', 0, quality.count - 1, 1).name('quality level').onChange((v) => quality.set(v));
  gui.add({ rain: false }, 'rain').name('rain (R)').onChange((v) => rain.toggle(v));
  if (params.has('clean')) { gui.domElement.style.display = 'none'; stats.dom.style.display = 'none'; } // temiz ekran görüntüsü
  const fx = gui.addFolder('post');
  fx.add(post.bloom, 'strength', 0, 3, 0.01).name('bloom strength');
  fx.add(post.bloom, 'radius', 0, 1.5, 0.01).name('bloom radius');
  fx.add(post.bloom, 'threshold', 0, 2, 0.01).name('bloom threshold');
  fx.add(post.grade.uniforms.uVignette, 'value', 0, 1.5, 0.01).name('vignette');
  fx.add(post.grade.uniforms.uGrain, 'value', 0, 0.3, 0.005).name('grain');
  fx.add(post.grade.uniforms.uGrade, 'value', 0, 1, 0.01).name('color grade');
  fx.add(post.grade.uniforms.uFlare, 'value', 0, 3, 0.01).name('flare');
  fx.add(post.state, 'vhs').name('VHS (V)').onChange((v) => post.toggleVhs(v));
  if (params.get('rain')) rain.set(Number(params.get('rain')));
  if (['police', 'ambulance'].includes(params.get('event'))) { traffic.state.forceType = params.get('event'); traffic.state.eventTimer = 0.2; }
}

// Soak testi (?debug&soak=<saniye>): sahne çizmeden trafiği hızlandırıp çarpışma/havuz sızıntısı kontrolü
const soakSec = Number(params.get('soak'));
if (DEBUG && soakSec > 0) {
  let minGap = Infinity, maxActive = 0, spawned = 0, prev = 0;
  for (let i = 0; i < soakSec * 10; i++) {
    traffic.tick(0.1, i * 0.1);
    peds.update(i * 0.1, 0.1); // yayalar araçları durdurur: bunu da sına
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

// --- Fotoğraf (P): son kareyi PNG olarak indir ---
function savePhoto() {
  dom.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ViceCity-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
  const f = document.getElementById('flash');
  f.style.transition = 'none';
  f.style.opacity = '0.55';
  requestAnimationFrame(() => { f.style.transition = 'opacity 0.5s ease-out'; f.style.opacity = '0'; });
}

// --- Döngü ---
const clock = new THREE.Clock();
let elapsed = DEBUG ? Number(params.get('t0') ?? 0) : 0;
document.addEventListener('visibilitychange', () => {
  running = !document.hidden;
  if (running) clock.getDelta(); // birikmiş zamanı at
});

/** Dünya simülasyonunu dt kadar ilerletir (kamera ve çizim hariç) */
function tickWorld(dt) {
  elapsed += dt;
  neon.update(elapsed);
  props.update(elapsed);
  sky.update(elapsed);
  sea.update(elapsed);
  boats.update(elapsed);
  seaLife.update(elapsed);
  traffic.tick(dt, elapsed);
  peds.update(elapsed, dt);
  palms.update(elapsed);
  backdrop.update(elapsed);
  birds.update(elapsed);
  buildings.update(elapsed, dt);
  heli.update(elapsed, traffic.emergency());
  mist.update(elapsed);
  steam.update(elapsed);
  fireworks.update(elapsed);
  // yağmur / şimşek
  const rs = rain.update(dt, elapsed);
  reflection.setRain(rs.level);
  sky.setOvercast(rs.level);
  sky.setFlash(rs.flash);
  scene.fog.density = FOG.density * (1 + 0.8 * rs.level);
  hemi.intensity = 0.55 + rs.flash * 2.4;
  post.grade.uniforms.uFlash.value = rs.flash;
  reflection.update(elapsed);
}
if (DEBUG) window.__advance = (sec) => { for (let i = 0; i < sec * 10; i++) tickWorld(0.1); }; // ekran görüntüleri için hızlı ileri sarma

function frame() {
  requestAnimationFrame(frame);
  if (!running) return;
  const dtRaw = clock.getDelta();
  quality.tick(dtRaw);
  const dt = Math.min(dtRaw, TIMING.maxDelta);
  tickWorld(dt);
  if (intro.active) {
    intro.t += dt;
    const k = Math.min(1, intro.t / INTRO.dur);
    const e = k * k * (3 - 2 * k); // smoothstep
    camera.position.lerpVectors(INTRO.from.pos, introEnd.pos, e);
    controls.target.lerpVectors(INTRO.from.target, introEnd.target, e);
    if (k >= 1) endIntro();
  }
  controls.update();
  renderer.info.reset();
  reflection.render();
  post.render(elapsed);
  if (shotReq) { shotReq = false; savePhoto(); }
  if (stats) {
    stats.update();
    window.__info.calls = renderer.info.render.calls;
    window.__info.triangles = renderer.info.render.triangles;
  }
}
frame();

await step(1, '');
bootEl.classList.add('done');
setTimeout(() => bootEl.remove(), 1200);
