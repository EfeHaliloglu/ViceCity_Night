// M3: neon tabelalar — canvas yazı (harf bazlı animasyon, shader), tüp figürler, braketler,
// sahte glow decal'ları ve en fazla 6 gerçek PointLight.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYOUT, PALETTE as P } from '../config.js';
import { GeoBatch } from '../utils/geometryHelpers.js';

const F = LAYOUT.sidewalkLeft.zMin;
const BASE = LAYOUT.curbHeight;
const MAX_LETTERS = 20;
const MAX_SIGNS = 48;

const SANS = '"Arial Black", Impact, "Segoe UI Black", sans-serif';
const SCRIPT = '"Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive';
const STEEL = 0x6a707c;
const PIER_X = LAYOUT.pier.x;
const PANEL = 0x1a1424;

const hash = (x) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------------------------------------------------------------------------
// Animasyonlar: her biri n harf için seviye (0..1) üretir
function computeLevels(anim, t, n, seed, out) {
  const type = anim?.type || 'buzz';
  for (let i = 0; i < n; i++) out[i] = 1;
  if (type === 'broken') {
    // bir harf sürekli titrer
    const i = anim.letter;
    const k = hash(Math.floor(t * 13 + seed));
    out[i] = k > 0.5 ? 1 : k > 0.18 ? 0.35 : 0.04;
    if (hash(Math.floor(t * 0.7 + seed * 3)) > 0.93) out[i] = 0.02; // arada tamamen söner
  } else if (type === 'sequence') {
    // harf harf yan, bekle, iki kez yanıp sön
    const step = 0.28, hold = 2.4, total = n * step + hold + 1.2;
    const ph = t % total;
    for (let i = 0; i < n; i++) {
      if (ph < n * step) out[i] = ph > i * step ? 1 : 0.06;
      else if (ph < n * step + hold) out[i] = 1;
      else {
        const b = ph - (n * step + hold);
        out[i] = Math.floor(b / 0.3) % 2 === 0 ? 0.08 : 1;
      }
    }
  } else if (type === 'offOn') {
    // çoğunlukla sönük (NO VACANCY): ara sıra yanar
    const on = hash(Math.floor(t * 0.35 + seed)) > 0.72;
    for (let i = 0; i < n; i++) out[i] = on ? (hash(Math.floor(t * 20 + i)) > 0.3 ? 1 : 0.4) : 0.05;
  } else {
    // buzz: nadiren kısa kararma
    const dip = hash(Math.floor(t * 9 + seed)) > 0.985 ? 0.35 : 1;
    const wob = 0.96 + 0.04 * Math.sin(t * 7 + seed);
    for (let i = 0; i < n; i++) out[i] = dip * wob;
  }
}

// ---------------------------------------------------------------------------
// Yazı tabelası (canvas + shader)
const textVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const textFrag = `
uniform sampler2D uMap; uniform vec3 uColA; uniform vec3 uColB; uniform float uMix;
uniform float uLv[${MAX_LETTERS}]; uniform float uBounds[${MAX_LETTERS + 1}]; uniform int uN; uniform float uAxis; uniform float uGain;
varying vec2 vUv;
void main(){
  float a = texture2D(uMap, vUv).a;
  float p = uAxis < 0.5 ? vUv.x : 1.0 - vUv.y;
  float lv = 1.0;
  for (int i = 0; i < ${MAX_LETTERS}; i++) { if (i < uN && p >= uBounds[i] && p < uBounds[i+1]) lv = uLv[i]; }
  vec3 tint = mix(uColA, uColB, uMix);
  vec3 col = mix(tint, vec3(1.0), smoothstep(0.8, 1.0, a) * 0.6);
  gl_FragColor = vec4(col * lv * uGain, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function textCanvas(text, { font = SANS, vertical = false, spacing = 0, fs = 110 }) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const pad = Math.round(fs * 0.45);
  const fontStr = `${font === SCRIPT ? 'bold italic' : ''} ${fs}px ${font}`.trim();
  ctx.font = fontStr;
  const n = text.length;
  let W, Hc;
  const edges = [];
  const place = []; // her harfin çizim konumu
  if (vertical) {
    const lh = fs * 1.05;
    W = Math.round(fs * 1.2 + pad * 2);
    Hc = Math.round(n * lh + pad * 2);
    for (let i = 0; i < n; i++) { place.push([W / 2, pad + lh * (i + 0.5)]); edges.push(i === 0 ? 0 : (pad + lh * i) / Hc); }
    edges.push(1);
  } else if (spacing > 0 || font !== SCRIPT) {
    // harf harf, el ile aralık
    const sp = spacing * fs;
    const starts = [], widths = [];
    let x = pad;
    for (let i = 0; i < n; i++) {
      const w = ctx.measureText(text[i]).width;
      starts.push(x); widths.push(w);
      place.push([x + w / 2, null]);
      x += w + sp;
    }
    W = Math.round(x - sp + pad);
    Hc = Math.round(fs * 1.25 + pad * 2);
    edges.push(0);
    for (let i = 1; i < n; i++) edges.push((starts[i] - sp / 2 - (sp === 0 ? 0 : 0)) / W);
    edges.push(1);
  } else {
    // script: bağlı yazı, bütün olarak
    const total = ctx.measureText(text).width;
    W = Math.round(total + pad * 2);
    Hc = Math.round(fs * 1.25 + pad * 2);
    edges.push(0);
    for (let i = 1; i <= n; i++) edges.push((pad + ctx.measureText(text.slice(0, i)).width) / W);
    edges[n] = 1;
  }
  c.width = W;
  c.height = Hc;
  ctx.font = fontStr;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineJoin = 'round';
  const my = Hc / 2 + fs * 0.04;
  const draw = () => {
    if (vertical) place.forEach(([x, y], i) => ctx.fillText(text[i], x, y));
    else if (spacing > 0 || font !== SCRIPT) place.forEach(([x], i) => ctx.fillText(text[i], x, my));
    else { ctx.textAlign = 'left'; ctx.fillText(text, pad, my); }
  };
  // glow katmanları
  ctx.shadowColor = '#fff';
  for (const [blur, alpha] of [[fs * 0.5, 0.5], [fs * 0.28, 0.7], [fs * 0.12, 0.9]]) {
    ctx.shadowBlur = blur;
    ctx.globalAlpha = alpha;
    draw();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.lineWidth = fs * 0.04;
  draw();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, W, H: Hc, fs, pad, edges, n };
}

// ---------------------------------------------------------------------------
// Tüp figürleri (2D noktalar → TubeGeometry)
function ellipse(cx, cy, rx, ry, n = 16, rot = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return pts;
}

const FIGURES = {
  flamingo: {
    scale: 0.85, w: 1.55, h: 1.95,
    curves: [
      { pts: ellipse(0, 0.95, 0.38, 0.22, 14, 0.15), color: P.neonPink, closed: true },
      { pts: [[0.28, 1.05], [0.52, 1.3], [0.36, 1.62], [0.44, 1.84], [0.62, 1.93]], color: P.neonPink },
      { pts: [[0.62, 1.93], [0.82, 1.88], [0.74, 1.78]], color: P.neonOrange },
      { pts: [[-0.36, 0.95], [-0.6, 0.85], [-0.76, 0.66]], color: P.neonPink },
      { pts: [[0.05, 0.75], [0.08, 0.4], [0.0, 0.02], [0.14, 0.02]], color: P.neonPink },
      { pts: [[-0.1, 0.75], [-0.04, 0.55], [0.1, 0.5], [0.1, 0.3]], color: P.neonPink },
    ],
  },
  palm: {
    scale: 0.5, w: 2.7, h: 2.95,
    curves: [
      { pts: ellipse(0.55, 1.15, 0.5, 0.5, 18), color: P.neonOrange, closed: true },
      { pts: [[0, 0], [0.06, 0.7], [0.02, 1.4], [-0.08, 1.95]], color: P.neonPink },
      { pts: [[-0.08, 1.95], [-0.5, 2.3], [-1.0, 2.15], [-1.35, 1.75]], color: P.neonGreen },
      { pts: [[-0.08, 1.95], [-0.35, 2.45], [-0.7, 2.75], [-1.05, 2.7]], color: P.neonGreen },
      { pts: [[-0.08, 1.95], [0.0, 2.5], [0.1, 2.92]], color: P.neonGreen },
      { pts: [[-0.08, 1.95], [0.3, 2.45], [0.7, 2.7], [1.05, 2.6]], color: P.neonGreen },
      { pts: [[-0.08, 1.95], [0.4, 2.25], [0.9, 2.1], [1.3, 1.7]], color: P.neonGreen },
    ],
  },
  arrow: {
    scale: 1, w: 0.5, h: 0.95,
    curves: [
      { pts: [[0, 0.95], [0, 0]], color: P.neonOrange, straight: true },
      { pts: [[-0.26, 0.32], [0, 0], [0.26, 0.32]], color: P.neonOrange, straight: true },
    ],
  },
  cocktail: {
    scale: 0.95, w: 1.15, h: 1.7,
    curves: [
      { pts: [[-0.55, 1.4], [0.55, 1.4], [0, 0.7]], color: P.neonCyan, closed: true, straight: true },
      { pts: [[0, 0.7], [0, 0.12]], color: P.neonCyan, straight: true },
      { pts: [[-0.35, 0.1], [0.35, 0.1]], color: P.neonCyan, straight: true },
      { pts: [[-0.38, 1.15], [0.38, 1.15]], color: P.neonPink, straight: true },
      { pts: [[0.05, 1.0], [-0.3, 1.62]], color: P.neonGreen, straight: true },
      { pts: ellipse(-0.3, 1.62, 0.07, 0.07, 8), color: P.neonGreen, closed: true },
    ],
  },
};

function buildFigureGeometry(def, radius = 0.032) {
  const geos = [];
  for (const cv of def.curves) {
    const pts3 = cv.pts.map(([x, y]) => new THREE.Vector3(x, y, 0));
    const curve = new THREE.CatmullRomCurve3(pts3, !!cv.closed, cv.straight ? 'catmullrom' : 'centripetal', cv.straight ? 0 : 0.5);
    const segs = Math.max(8, Math.round(curve.getLength() * 28));
    const g = new THREE.TubeGeometry(curve, segs, radius / def.scale, 6, !!cv.closed);
    const c = new THREE.Color(cv.color).lerp(new THREE.Color(1, 1, 1), 0.25).multiplyScalar(1.5);
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.deleteAttribute('uv');
    geos.push(g);
  }
  const m = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  m.scale(def.scale, def.scale, def.scale);
  return m;
}

// ---------------------------------------------------------------------------
// Glow decal'ları: tek mesh, tabela başına seviye uniform'u
function radialTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

class GlowBatch {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.sid = []; this.idx = []; }
  /** orient: 'wall' (normal +z) veya 'floor' (normal +y) */
  add(orient, x, y, z, w, h, color, sid, strength = 1) {
    const base = this.pos.length / 3;
    const c = new THREE.Color(color).multiplyScalar(strength);
    const quad = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
    for (const [qx, qy, u, v] of quad) {
      if (orient === 'wall') this.pos.push(x + (qx * w) / 2, y + BASE + (qy * h) / 2, z);
      else this.pos.push(x + (qx * w) / 2, y, z - (qy * h) / 2);
      this.uv.push(u, v);
      this.col.push(c.r, c.g, c.b);
      this.sid.push(sid);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  build(levels) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSign', new THREE.Float32BufferAttribute(this.sid, 1));
    g.setIndex(this.idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: radialTexture() }, uLevels: { value: levels }, uPower: { value: 0.5 } },
      vertexShader: `attribute vec3 color; attribute float aSign; varying vec3 vColor; varying vec2 vUv; varying float vSign;
        void main(){ vColor = color; vUv = uv; vSign = aSign; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uLevels[${MAX_SIGNS}]; uniform float uPower;
        varying vec3 vColor; varying vec2 vUv; varying float vSign;
        void main(){ float a = texture2D(uMap, vUv).a; float lv = uLevels[int(vSign + 0.5)];
          gl_FragColor = vec4(vColor * lv * uPower, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment> }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = 'neonGlow';
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    return mesh;
  }
}

// ---------------------------------------------------------------------------
export function createNeonSigns(buildingInfo) {
  const group = new THREE.Group();
  group.name = 'neon';
  const hw = new GeoBatch(BASE); // montaj çerçeveleri, braketler, arka paneller
  const glow = new GlowBatch();
  const glowLevels = new Float32Array(MAX_SIGNS).fill(1);
  const signs = []; // { sid, kind, update(t) }
  const lights = [];
  const state = { flicker: true };
  const reflections = []; // deniz shader'ı için: { x, w, color }
  // B7: tabelaya tıklayınca söner/yanar. Güç seviyesi yumuşak geçer; yanarken kısa bir "ateşleme" titremesi olur.
  const power = new Float32Array(MAX_SIGNS).fill(1), powerTarget = new Float32Array(MAX_SIGNS).fill(1);
  const pickables = [];
  let lastT = 0;
  const powerAt = (sid, t) => {
    const p = power[sid];
    if (p >= 0.999 || powerTarget[sid] < 0.5) return p;
    return p * (hash(Math.floor(t * 6 + sid * 3)) > 0.35 ? 1 : 0.3); // ateşleme titremesi (≤ 6 Hz)
  };
  // A3: tabela çevresinde yumuşak sis parıltısı (Points; seviyeler sign güç/flicker ile birlikte hareket eder)
  const halos = []; // { x, y, z, color, sid, size, k }
  const addHalo = (x, y, z, color, sid, size, k = 0.3) => halos.push({ x, y, z, color: new THREE.Color(color), sid, size, k });
  let sidCounter = 0;

  // -------- yazı tabelası --------
  function textSign(text, o) {
    const { tex, W, H, fs, pad, edges, n } = textCanvas(text, o);
    // dünya boyutu: em yüksekliği
    let em = o.em;
    const textWEm = (W - 2 * pad) / fs;
    if (!o.vertical && o.maxW) em = Math.min(em, o.maxW / textWEm);
    const wm = (W * em) / fs, hm = (H * em) / fs;
    const sid = sidCounter++;
    const colA = new THREE.Color(o.a), colB = new THREE.Color(o.b ?? o.a);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex }, uColA: { value: colA }, uColB: { value: colB }, uMix: { value: 0 },
        uLv: { value: new Float32Array(MAX_LETTERS).fill(1) },
        uBounds: { value: (() => { const b = new Float32Array(MAX_LETTERS + 1).fill(2); edges.forEach((e, i) => (b[i] = e)); return b; })() },
        uN: { value: Math.min(n, MAX_LETTERS) }, uAxis: { value: o.vertical ? 1 : 0 }, uGain: { value: o.gain ?? 1.5 },
      },
      vertexShader: textVert, fragmentShader: textFrag,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), mat);
    mesh.position.set(o.x, o.y + BASE, o.z);
    mesh.renderOrder = 4;
    mesh.name = `sign:${text}`;
    group.add(mesh);
    pickables.push({ mesh, sid });
    const lv = mat.uniforms.uLv.value;
    const tmp = new Float32Array(MAX_LETTERS);
    signs.push({
      sid,
      update(t) {
        if (state.flicker) computeLevels(o.anim, t, Math.min(n, MAX_LETTERS), sid * 1.7 + 3, tmp);
        else tmp.fill(1);
        let sum = 0;
        const pk = powerAt(sid, t);
        for (let i = 0; i < Math.min(n, MAX_LETTERS); i++) { lv[i] = tmp[i] * pk; sum += tmp[i] * pk; }
        glowLevels[sid] = sum / Math.max(1, Math.min(n, MAX_LETTERS));
        if (o.b !== undefined && o.anim?.type === 'shift') mat.uniforms.uMix.value = 0.5 + 0.5 * Math.sin(t * 0.55);
      },
    });
    return { sid, wm, hm, textW: wm - (2 * pad * em) / fs, textH: hm - (2 * pad * em) / fs, mesh };
  }

  // -------- tüp figür --------
  function figureSign(name, x, y, z) {
    const def = FIGURES[name];
    const mesh = new THREE.Mesh(buildFigureGeometry(def), new THREE.MeshBasicMaterial({ vertexColors: true }));
    mesh.position.set(x, y + BASE, z);
    mesh.name = `figure:${name}`;
    group.add(mesh);
    const sid = sidCounter++;
    pickables.push({ mesh, sid });
    signs.push({
      sid,
      update(t) {
        let lv = 1;
        if (state.flicker) {
          const k = hash(Math.floor(t * 11 + sid * 5));
          lv = (hash(Math.floor(t * 0.6 + sid)) > 0.9 ? (k > 0.5 ? 1 : 0.25) : 1) * (0.96 + 0.04 * Math.sin(t * 5 + sid));
        }
        lv *= powerAt(sid, t);
        mesh.material.color.setScalar(lv);
        glowLevels[sid] = lv;
      },
    });
    return { sid, w: def.w * def.scale, h: def.h * def.scale };
  }

  // -------- montaj çerçevesi / braketler --------
  function bandHardware(cx, cy, w, h, zFront, zWall) {
    const x0 = cx - w / 2 - 0.08, x1 = cx + w / 2 + 0.08, y0 = cy - h / 2 - 0.05, y1 = cy + h / 2 + 0.05;
    const t = 0.03;
    hw.ext(x0, x1, y1, y1 + t, zWall, zFront + 0.02, STEEL);
    hw.ext(x0, x1, y0 - t, y0, zWall, zFront + 0.02, STEEL);
    for (const px of [x0 + 0.1, cx, x1 - 0.1]) {
      for (const py of [y1, y0 - t]) hw.ext(px - 0.02, px + 0.02, py, py + t, zWall, zFront + 0.02, STEEL);
      hw.ext(px - 0.015, px + 0.015, y0, y1, zFront + 0.0, zFront + 0.03, 0x3a3e48);
    }
    hw.ext(x0, x0 + t, y0 - t, y1 + t, zFront - 0.02, zFront + 0.03, STEEL);
    hw.ext(x1 - t, x1, y0 - t, y1 + t, zFront - 0.02, zFront + 0.03, STEEL);
  }

  function finHardware(cx, y0, y1, zWall) {
    const w = 1.44;
    hw.ext(cx - w / 2, cx + w / 2, y0, y1, zWall, zWall + 0.05, PANEL);
    const t = 0.04, z1 = zWall + 0.1;
    hw.ext(cx - w / 2, cx + w / 2, y0, y0 + t, zWall, z1, STEEL);
    hw.ext(cx - w / 2, cx + w / 2, y1 - t, y1, zWall, z1, STEEL);
    hw.ext(cx - w / 2, cx - w / 2 + t, y0, y1, zWall, z1, STEEL);
    hw.ext(cx + w / 2 - t, cx + w / 2, y0, y1, zWall, z1, STEEL);
    for (const px of [cx - 0.55, cx + 0.55]) {
      for (const py of [y0 + 0.4, (y0 + y1) / 2, y1 - 0.4]) hw.ext(px - 0.025, px + 0.025, py - 0.025, py + 0.025, zWall + 0.05, zWall + 0.2, STEEL);
    }
  }

  // ===================== yerleşim =====================
  const BAND = [
    [{ text: 'Sunset Motel', font: SCRIPT, a: P.neonPink, anim: { type: 'buzz' }, em: 0.82 }],
    [{ text: 'ARCADE', a: P.neonCyan, spacing: 0.7, anim: { type: 'broken', letter: 2 }, em: 0.5 }],
    [{ text: 'PINK PELICAN HOTEL', a: P.neonPink, spacing: 0.08, em: 0.5 }],
    [
      { text: 'VIDEO PALACE', a: P.neonCyan, spacing: 0.1, em: 0.5 },
      { text: 'PIZZA 24H', a: P.neonOrange, spacing: 0.12, em: 0.5 },
    ],
    [{ text: 'CLUB NOCTURNA', a: P.neonPink, spacing: 0.25, anim: { type: 'sequence' }, em: 0.5 }],
    [{ text: 'LIQUOR & DELI', a: P.neonYellow, spacing: 0.15, em: 0.5 }],
    [{ text: 'Cafe Tropicana', font: SCRIPT, a: P.neonOrange, em: 0.85 }],
    [{ text: 'NEON NIGHTS', a: P.neonPink, b: P.neonCyan, spacing: 0.2, anim: { type: 'shift' }, em: 0.5 }],
  ];
  const FIN = { 0: ['palm', 'MOTEL', P.neonCyan], 2: ['flamingo', 'HOTEL', P.neonCyan], 4: ['cocktail', 'CLUB', P.neonPurple], 6: ['palm', 'CAFE', P.neonYellow] };
  const OPEN = { 3: [[0, P.neonPink], [1, P.neonGreen]], 5: [[0, P.neonPink]], 6: [[0, P.neonGreen]], 7: [[0, P.neonCyan]], 1: [[0, P.neonGreen]] };
  const LIGHTED = new Set([1, 2, 3, 4, 6, 7]); // en fazla 6 gerçek PointLight
  const lightColors = { 1: P.neonCyan, 2: P.neonPink, 3: P.neonCyan, 4: P.neonPink, 6: P.neonOrange, 7: P.neonPurple };

  buildingInfo.forEach((b, bi) => {
    // ana tabelalar (bant)
    const bandDefs = BAND[bi];
    let mainSid = null;
    b.shops.forEach((s, si) => {
      const d = bandDefs[Math.min(si, bandDefs.length - 1)];
      const cx = (s.x0 + s.x1) / 2;
      const cy = b.groundH - 0.45;
      const zWall = F + 0.14, z = F + 0.3;
      const sg = textSign(d.text, { ...d, x: cx, y: cy, z, maxW: s.x1 - s.x0 - 0.7 });
      addHalo(cx, cy + BASE + 0.2, z + 0.9, new THREE.Color(d.a).lerp(new THREE.Color(d.b ?? d.a), 0.5), sg.sid, Math.min(sg.textW * 1.25 + 2, 10), 0.34);
      bandHardware(cx, cy, sg.textW, 0.62, z, zWall);
      if (si === 0) mainSid = sg.sid;
      reflections.push({ x: cx, w: sg.textW, color: new THREE.Color(d.a).lerp(new THREE.Color(d.b ?? d.a), 0.5).getHex() });
      const sid = sg.sid;
      glow.add('floor', cx, BASE + 0.012, F + 1.8, Math.min(s.x1 - s.x0 + 2, 9), 4.6, d.a, sid, 1.0);
      glow.add('wall', cx, b.groundH + 1.2, F + 0.46, Math.min(sg.textW + 3.5, s.x1 - s.x0 + 2), 3.6, d.a, sid, 0.7);
      if (LIGHTED.has(bi) && si === 0) {
        const L = new THREE.PointLight(lightColors[bi] ?? d.a, 14, 15, 2);
        L.position.set(cx, b.groundH + 0.3, F + 1.9);
        L.name = `neonLight:${b.name}`;
        group.add(L);
        lights.push({ light: L, sid, base: 14 });
      }
    });

    // dikey fin: figür + dikey yazı
    if (FIN[bi] && b.finX !== null) {
      const [fig, word, wcol] = FIN[bi];
      const cx = b.finX;
      const y0 = b.roofY + 0.12, y1 = b.roofY + 5.12;
      const zWall = F + 0.28;
      finHardware(cx, y0, y1, zWall);
      const f = figureSign(fig, cx, b.roofY + 3.05, zWall + 0.22);
      const ts = textSign(word, { font: SANS, vertical: true, spacing: 0, a: wcol, em: 0.46, x: cx, y: b.roofY + 1.55, z: zWall + 0.2, anim: { type: 'buzz' } });
      addHalo(cx, b.roofY + BASE + 2.7, zWall + 0.9, wcol, ts.sid, 5.2, 0.3);
      reflections.push({ x: cx, w: 0.9, color: wcol });
      glow.add('wall', cx, b.roofY + 2.6, zWall + 0.4, 3.2, 5.6, wcol, ts.sid, 0.45);
      glow.add('wall', cx, b.roofY + 4.0, zWall + 0.42, 2.6, 2.6, fig === 'cocktail' ? P.neonCyan : P.neonPink, f.sid, 0.6);
    }

    // vitrin OPEN / VACANCY tabelaları
    (OPEN[bi] || []).forEach(([si, color]) => {
      const s = b.shops[si];
      if (!s) return;
      const cx = s.door === 'left' ? s.x1 - 1.15 : s.x0 + 1.15;
      const y = b.glassTop - 1.0;
      const sg = textSign('OPEN', { font: SANS, spacing: 0.25, a: color, em: 0.2, x: cx, y, z: F - 0.38, anim: { type: 'buzz' }, gain: 1.7 });
      hw.ext(cx - 0.01, cx + 0.01, y + 0.15, b.glassTop - 0.02, F - 0.39, F - 0.37, 0x303540);
      glow.add('wall', cx, y, F - 0.3, 1.5, 0.9, color, sg.sid, 0.4);
    });
    if (bi === 0) {
      const s = b.shops[0];
      const cx = s.x0 + 1.4, y = b.glassTop - 1.0;
      const v = textSign('VACANCY', { font: SANS, spacing: 0.15, a: P.neonGreen, em: 0.17, x: cx + 0.35, y, z: F - 0.38, anim: { type: 'buzz' }, gain: 1.7 });
      const nn = textSign('NO', { font: SANS, spacing: 0.15, a: P.neonPink, em: 0.17, x: cx - 0.55, y, z: F - 0.38, anim: { type: 'offOn' }, gain: 1.7 });
      glow.add('wall', cx, y, F - 0.3, 2.0, 0.9, P.neonGreen, v.sid, 0.35);
      void nn;
    }
  });


  // ---- İskele girişi: BOAT RENTALS kapısı (iki yüzlü yazı + aşağı neon oklar) ----
  {
    const px = PIER_X, pz = 6.9, bw = 4.4;
    for (const sx of [-1, 1]) hw.ext(px + sx * (bw / 2) - 0.07, px + sx * (bw / 2) + 0.07, 0, 3.9, pz - 0.07, pz + 0.07, STEEL);
    hw.ext(px - bw / 2, px + bw / 2, 3.05, 4.05, pz - 0.06, pz + 0.06, PANEL);
    const t = 0.04;
    hw.ext(px - bw / 2, px + bw / 2, 3.05, 3.05 + t, pz - 0.09, pz + 0.09, STEEL);
    hw.ext(px - bw / 2, px + bw / 2, 4.05 - t, 4.05, pz - 0.09, pz + 0.09, STEEL);
    const o = { font: SANS, spacing: 0.12, a: P.neonCyan, em: 0.34, x: px, y: 3.55, maxW: 3.8, anim: { type: 'buzz' } };
    const front = textSign('BOAT RENTALS', { ...o, z: pz + 0.1 });
    addHalo(px, 3.55 + BASE, pz + 0.9, P.neonCyan, front.sid, 6.5, 0.3);
    const back = textSign('BOAT RENTALS', { ...o, z: pz - 0.1 });
    back.mesh.rotation.y = Math.PI;
    for (const ax of [-1.35, 1.35]) figureSign('arrow', px + ax, 1.95, pz);
    glow.add('wall', px, 3.55, pz + 0.4, 6.5, 2.6, P.neonCyan, front.sid, 0.7);
    glow.add('floor', px, BASE + 0.012, pz + 0.6, 6.5, 4.5, P.neonCyan, front.sid, 0.7);
    reflections.push({ x: px, w: 3.4, color: P.neonCyan });
    void back;
  }

  // ---- birleşik mesh'ler ----
  const hwGeo = hw.build();
  if (hwGeo) {
    const hwMesh = new THREE.Mesh(hwGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.6 }));
    hwMesh.name = 'signHardware';
    hwMesh.castShadow = true;
    group.add(hwMesh);
  }
  group.add(glow.build(glowLevels));

  // sis parıltıları
  const hpos = new Float32Array(halos.length * 3), hcol = new Float32Array(halos.length * 3), hsize = new Float32Array(halos.length);
  halos.forEach((h, i) => { hpos.set([h.x, h.y, h.z], i * 3); hsize[i] = h.size; });
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(hpos, 3));
  hg.setAttribute('color', new THREE.BufferAttribute(hcol, 3));
  hg.setAttribute('aSize', new THREE.BufferAttribute(hsize, 1));
  const hmat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute float aSize; attribute vec3 color; uniform float uScale; varying vec3 vC; varying float vWX;
      void main(){ vC = color; vec4 w = modelMatrix * vec4(position, 1.0); vWX = w.x; vec4 mv = viewMatrix * w; gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vWX;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(smoothstep(1.0, 0.0, r), 2.2); gl_FragColor = vec4(vC * a * (1.0 - smoothstep(50.0, 61.0, abs(vWX))), 1.0); }`,
  });
  const haloPts = new THREE.Points(hg, hmat);
  haloPts.frustumCulled = false;
  haloPts.renderOrder = 5;
  haloPts.name = 'signHalos';
  haloPts.onBeforeRender = (renderer) => {
    const rt = renderer.getRenderTarget();
    hmat.uniforms.uScale.value = (rt ? rt.height : renderer.getDrawingBufferSize(new THREE.Vector2()).y) * 0.5;
  };
  group.add(haloPts);

  function update(t) {
    const dt = Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;
    for (let i = 0; i < MAX_SIGNS; i++) {
      const d = powerTarget[i] - power[i];
      if (d !== 0) power[i] += Math.sign(d) * Math.min(Math.abs(d), dt * (d > 0 ? 3 : 7));
    }
    for (const s of signs) s.update(t);
    for (const l of lights) l.light.intensity = l.base * glowLevels[l.sid];
    for (let i = 0; i < halos.length; i++) {
      const h = halos[i], k = h.k * glowLevels[h.sid];
      hcol[i * 3] = h.color.r * k; hcol[i * 3 + 1] = h.color.g * k; hcol[i * 3 + 2] = h.color.b * k;
    }
    hg.attributes.color.needsUpdate = true;
  }
  update(0);

  /** Tıklanan tabela: söner ↔ yanar. Dönüş: yeni durum (true = yanık) */
  function toggle(sid) {
    powerTarget[sid] = powerTarget[sid] > 0.5 ? 0 : 1;
    return powerTarget[sid] > 0.5;
  }

  return { group, update, state, lights, reflections, signCount: signs.length, pickables: pickables.map((p) => p.mesh), sidOf: (mesh) => pickables.find((p) => p.mesh === mesh)?.sid, toggle };
}
