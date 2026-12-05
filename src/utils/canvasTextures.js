// Prosedürel CanvasTexture üreticileri. Hepsi bir kez üretilir ve cache'lenir.
import * as THREE from 'three';
import { createRng } from './random.js';

const cache = new Map();
function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

function toTexture(canvas, { srgb = true, repeat = true, anisotropy = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

// Gürültü ekler (seamless: piksel bazlı)
function addNoise(ctx, w, h, rng, amount, speckle = 0) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    let n = (rng.next() - 0.5) * amount;
    if (speckle && rng.next() < speckle) n += rng.range(15, 45);
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

// X ekseninde sarılarak çizilen daire (seamless tiling için)
function wrapX(w, x, r, draw) {
  draw(x);
  if (x - r < 0) draw(x + w);
  if (x + r > w) draw(x - w);
}

function blob(ctx, w, cx, cy, rx, ry, rot) {
  wrapX(w, cx, rx, (x) => {
    ctx.beginPath();
    ctx.ellipse(x, cy, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * Asfalt: albedo (şerit çizgileri dahil) + roughness haritası.
 * Doku 30 m (X) × 7 m (Z) kaplar; X'te tekrarlanır. Üst kenar = z -3.5 (bina tarafı).
 */
export const ASPHALT_TILE = { w: 30, h: 7 };

export function getAsphalt() {
  return cached('asphalt', () => {
    const W = 2048, H = 512;
    const rng = createRng(101);
    const pxZ = H / ASPHALT_TILE.h;
    const zToY = (z) => (z + 3.5) * pxZ;

    // Birikinti listesi: yol kenarlarına ve tekerlek izlerine yakın
    const puddles = [];
    for (let i = 0; i < 11; i++) {
      const lane = rng.chance(0.5) ? 1.75 : -1.75;
      const z = lane + rng.range(-1.3, 1.3);
      puddles.push({
        x: rng.range(0, W),
        y: zToY(z),
        rx: rng.range(40, 150),
        ry: rng.range(10, 28),
        rot: rng.range(-0.15, 0.15),
        // yan elipsler: düzensiz kenar
        extra: Array.from({ length: 3 }, () => ({
          dx: rng.range(-60, 60), dy: rng.range(-6, 6), s: rng.range(0.5, 0.9),
        })),
      });
    }
    const drawPuddles = (ctx, style, blurPx) => {
      ctx.save();
      ctx.filter = `blur(${blurPx}px)`;
      ctx.fillStyle = style;
      for (const p of puddles) {
        blob(ctx, W, p.x, p.y, p.rx, p.ry, p.rot);
        for (const e of p.extra) blob(ctx, W, p.x + e.dx, p.y + e.dy, p.rx * e.s, p.ry * e.s, p.rot);
      }
      ctx.restore();
    };

    // --- Albedo ---
    const [cA, a] = makeCanvas(W, H);
    a.fillStyle = '#26262e';
    a.fillRect(0, 0, W, H);
    // büyük lekeler (yama/yağ)
    for (let i = 0; i < 70; i++) {
      const l = rng.range(18, 44);
      a.fillStyle = `rgba(${l},${l},${l + 6},${rng.range(0.1, 0.3)})`;
      blob(a, W, rng.range(0, W), rng.range(0, H), rng.range(30, 160), rng.range(10, 50), rng.range(0, 3));
    }
    // tekerlek izi koyulukları
    for (const z of [-2.55, -0.95, 0.95, 2.55]) {
      const g = a.createLinearGradient(0, zToY(z) - 24, 0, zToY(z) + 24);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, 'rgba(0,0,0,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      a.fillStyle = g;
      a.fillRect(0, zToY(z) - 24, W, 48);
    }
    addNoise(a, W, H, rng, 26, 0.012);
    // çatlaklar
    a.strokeStyle = 'rgba(8,8,10,0.55)';
    a.lineWidth = 1.2;
    for (let i = 0; i < 14; i++) {
      let x = rng.range(0, W - 200), y = rng.range(0, H);
      a.beginPath();
      a.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x += rng.range(8, 30);
        y += rng.range(-10, 10);
        a.lineTo(x, y);
      }
      a.stroke();
    }
    drawPuddles(a, 'rgba(4,4,8,0.55)', 6);

    // Şerit çizgileri (ayrı katman → aşınma → birleştir)
    const [cL, l] = makeCanvas(W, H);
    const line = (z, wMeters, color) => {
      l.fillStyle = color;
      const t = wMeters * pxZ;
      l.fillRect(0, zToY(z) - t / 2, W, t);
    };
    line(-0.11, 0.11, '#d9b72a'); // çift sarı
    line(0.11, 0.11, '#d9b72a');
    line(-3.22, 0.13, '#d8d8d8'); // kenar beyaz
    line(3.22, 0.13, '#d8d8d8');
    // aşınma: rastgele delikler
    l.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i++) {
      l.fillStyle = `rgba(0,0,0,${rng.range(0.25, 0.9)})`;
      const w = rng.range(2, 22), h = rng.range(1, 6);
      l.fillRect(rng.range(0, W), rng.range(0, H), w, h);
    }
    l.globalCompositeOperation = 'source-over';
    a.globalAlpha = 0.82;
    a.drawImage(cL, 0, 0);
    a.globalAlpha = 1;

    // --- Roughness (G kanalı kullanılır) ---
    const [cR, r] = makeCanvas(W, H);
    r.fillStyle = 'rgb(222,222,222)';
    r.fillRect(0, 0, W, H);
    for (let i = 0; i < 50; i++) {
      const v = rng.range(170, 245);
      r.fillStyle = `rgba(${v},${v},${v},0.35)`;
      blob(r, W, rng.range(0, W), rng.range(0, H), rng.range(30, 140), rng.range(10, 40), rng.range(0, 3));
    }
    addNoise(r, W, H, rng, 28);
    drawPuddles(r, 'rgba(18,18,18,0.95)', 5);

    const map = toTexture(cA);
    const roughnessMap = toTexture(cR, { srgb: false });
    return { map, roughnessMap };
  });
}

/** Zebra geçit: 3.2 m (X) × 7 m (Z) için alfa kanallı doku */
export function getCrosswalk() {
  return cached('crosswalk', () => {
    const W = 128, H = 512;
    const rng = createRng(202);
    const [c, ctx] = makeCanvas(W, H);
    const pxZ = H / 7;
    ctx.fillStyle = '#dcdcdc';
    for (let k = 0; k < 7; k++) {
      ctx.fillRect(4, (k * 1.0 + 0.25) * pxZ, W - 8, 0.5 * pxZ);
    }
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(0,0,0,${rng.range(0.25, 0.85)})`;
      ctx.fillRect(rng.range(0, W), rng.range(0, H), rng.range(2, 14), rng.range(1, 5));
    }
    return toTexture(c, { repeat: false });
  });
}

/** Sol kaldırım: kare karo, 2.4 m × 2.4 m (4×4 karo) */
export function getTiles() {
  return cached('tiles', () => {
    const S = 512, n = 4, t = S / n;
    const rng = createRng(303);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#17151a';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = 66 + rng.range(-9, 9);
        ctx.fillStyle = `rgb(${v + 4},${v},${v + 10})`;
        ctx.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
      }
    }
    addNoise(ctx, S, S, rng, 16, 0.01);
    return toTexture(c);
  });
}

/** Sağ kaldırım: pastel pembe-krem dalgalı bantlar, 3 m × 3 m */
export function getBoardwalk() {
  return cached('boardwalk', () => {
    const S = 512;
    const rng = createRng(404);
    const [c, ctx] = makeCanvas(S, S);
    const bands = 8, bh = S / bands, amp = 16, periods = 2;
    const y = (x, b) => b * bh + Math.sin((x / S) * Math.PI * 2 * periods) * amp;
    for (let b = -1; b < bands + 1; b++) {
      ctx.fillStyle = b % 2 === 0 ? '#c9879f' : '#d8c3a8';
      ctx.beginPath();
      ctx.moveTo(0, y(0, b));
      for (let x = 0; x <= S; x += 8) ctx.lineTo(x, y(x, b));
      for (let x = S; x >= 0; x -= 8) ctx.lineTo(x, y(x, b + 1));
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,20,40,0.35)';
    ctx.lineWidth = 2;
    for (let b = 0; b <= bands; b++) {
      ctx.beginPath();
      for (let x = 0; x <= S; x += 8) (x ? ctx.lineTo(x, y(x, b)) : ctx.moveTo(x, y(x, b)));
      ctx.stroke();
    }
    addNoise(ctx, S, S, rng, 18, 0.008);
    return toTexture(c);
  });
}

/** Beton: bordür / duvar / gövde */
export function getConcrete() {
  return cached('concrete', () => {
    const S = 256;
    const rng = createRng(505);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#8b8892';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) {
      const v = rng.range(110, 160);
      ctx.fillStyle = `rgba(${v},${v - 2},${v + 6},0.18)`;
      ctx.beginPath();
      ctx.arc(rng.range(0, S), rng.range(0, S), rng.range(8, 40), 0, Math.PI * 2);
      ctx.fill();
    }
    addNoise(ctx, S, S, rng, 22, 0.02);
    return toTexture(c);
  });
}

/** Yağmur ızgarası: 0.8 × 0.35 m */
export function getGrate() {
  return cached('grate', () => {
    const W = 256, H = 112;
    const [c, ctx] = makeCanvas(W, H);
    ctx.fillStyle = '#6b6f78';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#050507';
    for (let i = 0; i < 12; i++) ctx.fillRect(14 + i * 19.5, 10, 9, H - 20);
    ctx.strokeStyle = '#8a8e98';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
    return toTexture(c, { repeat: false });
  });
}

/** Rögar kapağı: 0.7 m çap */
export function getManhole() {
  return cached('manhole', () => {
    const S = 256;
    const rng = createRng(606);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#2b2d33';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#4a4d56';
    ctx.lineWidth = 8;
    for (const r of [118, 88, 58, 28]) {
      ctx.beginPath();
      ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 6;
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(S / 2 + Math.cos(ang) * 30, S / 2 + Math.sin(ang) * 30);
      ctx.lineTo(S / 2 + Math.cos(ang) * 115, S / 2 + Math.sin(ang) * 115);
      ctx.stroke();
    }
    addNoise(ctx, S, S, rng, 18);
    return toTexture(c, { repeat: false });
  });
}

/** Jaluzi: yatay çizgili, alfa testli (aralıklardan yanık pencere görünür) */
export function getBlinds() {
  return cached('blinds', () => {
    const [c, ctx] = makeCanvas(32, 64);
    ctx.fillStyle = '#fff';
    for (let y = 0; y < 64; y += 8) ctx.fillRect(0, y, 32, 5);
    const t = toTexture(c, { repeat: false });
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
}

/** Yumuşak radyal ışık dokusu (halo / glow) */
export function getRadial() {
  return cached('radial', () => {
    const [c, ctx] = makeCanvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return toTexture(c, { repeat: false });
  });
}

/** Ahşap tahta damarı (gri tonlu; renk instance/vertex'ten gelir) */
export function getWood() {
  return cached('wood', () => {
    const W = 256, H = 64;
    const rng = createRng(808);
    const [c, ctx] = makeCanvas(W, H);
    ctx.fillStyle = '#b8b8b8';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 38; i++) {
      const v = rng.range(130, 215);
      ctx.strokeStyle = `rgba(${v},${v},${v},0.55)`;
      ctx.lineWidth = rng.range(0.6, 2);
      const y = rng.range(0, H);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(W * 0.3, y + rng.range(-3, 3), W * 0.6, y + rng.range(-3, 3), W, y + rng.range(-2, 2));
      ctx.stroke();
    }
    addNoise(ctx, W, H, rng, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, 3, H);
    return toTexture(c);
  });
}

/** Far huzmesi: üstte (yakın) parlak/dar, altta (uzak) geniş ve sönük */
export function getBeam() {
  return cached('beam', () => {
    const W = 64, H = 128;
    const [c, ctx] = makeCanvas(W, H);
    const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      const t = y / (H - 1); // 0 yakın, 1 uzak
      const half = 0.22 + 0.78 * t; // genişlik
      for (let x = 0; x < W; x++) {
        const u = Math.abs((x / (W - 1)) * 2 - 1) / half;
        const a = Math.max(0, 1 - u * u) * Math.pow(1 - t, 1.6);
        const i = (y * W + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(255 * Math.min(1, a));
      }
    }
    ctx.putImageData(img, 0, 0);
    return toTexture(c, { repeat: false });
  });
}

/** Palmiye gövdesi: yatay halkalı kabuk (gri tonlu, renk vertex/instance'tan) */
export function getPalmBark() {
  return cached('palmBark', () => {
    const W = 64, H = 64;
    const rng = createRng(1212);
    const [c, ctx] = makeCanvas(W, H);
    ctx.fillStyle = '#b0a090';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#4a4036';
    ctx.fillRect(0, 0, W, 7); // halka çizgisi
    ctx.fillStyle = 'rgba(40,30,20,0.35)';
    ctx.fillRect(0, 7, W, 5);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${rng.int(60, 120)},${rng.int(50, 100)},${rng.int(40, 80)},0.3)`;
      ctx.fillRect(rng.range(0, W), rng.range(8, H), rng.range(1, 4), rng.range(2, 12));
    }
    addNoise(ctx, W, H, rng, 18);
    return toTexture(c);
  });
}

/** Gökdelen cephesi: koyu cam ızgarası + seyrek yanık pencereler */
export function getTowerFacade() {
  return cached('towerFacade', () => {
    const W = 256, H = 512, cols = 10, rows = 26;
    const rng = createRng(1313);
    const [c, ctx] = makeCanvas(W, H);
    ctx.fillStyle = '#0d0a18';
    ctx.fillRect(0, 0, W, H);
    const cw = W / cols, ch = H / rows;
    const lit = ['#ffc062', '#6ab4ff', '#ff5fb0', '#ffe2a0'];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const on = rng.chance(0.06);
        ctx.fillStyle = on ? lit[rng.int(0, lit.length - 1)] : (rng.chance(0.5) ? '#16122a' : '#120f22');
        ctx.fillRect(i * cw + 3, j * ch + 4, cw - 6, ch - 8);
      }
    }
    return toTexture(c);
  });
}
