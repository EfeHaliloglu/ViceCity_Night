// Tüm sabitler burada: ölçüler, renkler, hızlar. 1 birim = 1 metre.
// Yol X ekseninde uzanır. -Z = binalar, +Z = deniz.

export const SEED = 1984;

export const PALETTE = {
  // Neonlar
  neonPink: 0xff2fa8,
  neonCyan: 0x2ff3ff,
  neonPurple: 0xb44bff,
  neonOrange: 0xff8a2b,
  neonGreen: 0x39ff88,
  neonYellow: 0xfff04a,
  // Art deco pastel cepheler
  decoPeach: 0xe8a98c,
  decoMint: 0x8fd6c0,
  decoLilac: 0xb9a3d9,
  decoSky: 0x8ec5e6,
  decoCream: 0xf1e2c4,
  decoCoral: 0xf08a7e,
  // Çevre
  asphalt: 0x1b1b22,
  sidewalk: 0x4a4650,
  sea: 0x061a2e,
  skyTop: 0x05030f,
  skyHorizon: 0x2a0f3d,
  sodiumLamp: 0xffb85c,
  moon: 0xdfe8ff,
};

// Koordinat planı (Roadmap §3)
export const LAYOUT = {
  xMin: -60,
  xMax: 60,
  road: { zMin: -3.5, zMax: 3.5 },
  sidewalkLeft: { zMin: -7, zMax: -3.5 },
  buildings: { zMin: -20, zMax: -7 },
  sidewalkRight: { zMin: 3.5, zMax: 8 },
  seaWallZ: 8,
  sea: { zMin: 8, zMax: 45, y: -1.2 },
  pier: { x: 12, zMin: 8, zMax: 30 },
  curbHeight: 0.15,
  lanes: { right: 1.75, left: -1.75 }, // +X yönü / -X yönü
  spawnX: 62,
};

export const CAMERA = {
  fov: 45,
  near: 0.1,
  far: 400,
  start: { position: [28, 14, 34], target: [0, 3, -4] },
  minDistance: 15,
  maxDistance: 90,
  maxPolarAngle: (82 * Math.PI) / 180,
};

export const RENDERER = {
  exposure: 0.9,
  maxPixelRatio: 2,
};

export const TIMING = {
  maxDelta: 0.1, // sekmeye dönünce nesneler ışınlanmasın
};

// Ay: deniz tarafında (+Z), alçakta. Yön birim vektör değil; kullanan normalize eder.
export const MOON = { dir: [0.32, 0.27, 0.9], distance: 135 };
export const FOG = { color: 0x14081f, density: 0.0065 };
