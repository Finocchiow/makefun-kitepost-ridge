// The archipelago: island heightfield, runway, mail rings, harbour target and set dressing.
// Everything is placed by hand or by a seeded scatter, so every flight crosses the same ridge.

const ISLANDS = [
  { x: 0, z: 120, radius: 760, height: 150 },      // home island, runway on its south shore
  { x: -1150, z: 650, radius: 620, height: 235 },  // lighthouse point
  { x: 1050, z: 900, radius: 700, height: 300 },   // the ridge
  { x: -700, z: 1750, radius: 780, height: 330 },
  { x: 750, z: 2050, radius: 850, height: 380 },
  { x: -1600, z: -500, radius: 560, height: 190 },
  { x: 1550, z: -350, radius: 640, height: 220 },
  { x: 150, z: 2950, radius: 900, height: 420 },
  { x: -2400, z: 1400, radius: 700, height: 260 },
  { x: 2400, z: 1600, radius: 760, height: 290 },
];

export const RUNWAY = { x: 0, zNear: -520, zFar: 340, width: 64, headingDeg: 360 };
export const DOCK = { x: -980, z: 520, radius: 95 };

export const RINGS = [
  { x: 0, y: 235, z: 520, radius: 58 },
  { x: 420, y: 300, z: 1050, radius: 54 },
  { x: 120, y: 380, z: 1600, radius: 52 },
  { x: -520, y: 330, z: 1450, radius: 54 },
  { x: -980, y: 250, z: 900, radius: 58 },
];

function hash(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** Ground height in metres; 0 is the sea. The runway strip is graded flat. */
export function terrainHeight(x, z) {
  let h = -14;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isle.radius;
    if (d < 1.25) {
      const dome = Math.max(0, 1 - d * d);
      const rough = 0.55 + valueNoise(x, z, 260) * 0.7 + valueNoise(x, z, 90) * 0.35;
      h = Math.max(h, isle.height * dome * dome * rough - 10);
    }
  }
  // Grade the home strip and its apron flat so a landing reads as a landing.
  const stripX = Math.abs(x - RUNWAY.x);
  if (stripX < 150 && z > RUNWAY.zNear - 260 && z < RUNWAY.zFar + 320) {
    const blend = Math.min(1, Math.max(0, (150 - stripX) / 110));
    h = h * (1 - blend) + 18 * blend;
  }
  // Harbour shelf by the dock target.
  const dd = Math.hypot(x - DOCK.x, z - DOCK.z);
  if (dd < 260) h = Math.max(h, 6 * (1 - dd / 260));
  return h;
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 && z > RUNWAY.zNear && z < RUNWAY.zFar;
}

/** Seeded scatter of trees, houses and boats that sit on the terrain. */
export function buildProps() {
  const props = [];
  let seed = 1917;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 900; i += 1) {
    const x = (rand() - 0.5) * 5600;
    const z = (rand() - 0.5) * 5200 + 900;
    const h = terrainHeight(x, z);
    if (h > 24 && h < 300 && !onRunway(x, z) && Math.abs(x) > 90) {
      props.push({ kind: 'tree', x, z, y: h, size: 13 + rand() * 15, tone: rand() });
    }
  }
  const villages = [
    { x: 190, z: -160 }, { x: -240, z: 60 }, { x: -900, z: 430 },
    { x: 620, z: 1180 }, { x: -620, z: 1500 }, { x: 260, z: 230 },
  ];
  for (const v of villages) {
    for (let i = 0; i < 14; i += 1) {
      const x = v.x + (rand() - 0.5) * 300;
      const z = v.z + (rand() - 0.5) * 300;
      const h = terrainHeight(x, z);
      if (h > 8 && !onRunway(x, z)) {
        props.push({ kind: 'house', x, z, y: h, size: 16 + rand() * 14, tone: rand(), roof: rand() });
      }
    }
  }
  props.push({ kind: 'lighthouse', x: -1120, z: 700, y: terrainHeight(-1120, 700), size: 74, tone: 0 });
  props.push({ kind: 'tower', x: 120, z: -330, y: terrainHeight(120, -330), size: 46, tone: 0 });
  for (let i = 0; i < 16; i += 1) {
    const x = (rand() - 0.5) * 4800;
    const z = (rand() - 0.5) * 4200 + 700;
    if (terrainHeight(x, z) < -4) props.push({ kind: 'boat', x, z, y: 0, size: 20 + rand() * 16, tone: rand() });
  }
  return props;
}

export const CLOUDS = Array.from({ length: 42 }, (_, i) => ({
  x: ((i * 733) % 5600) - 2800,
  y: 520 + ((i * 389) % 260),
  z: ((i * 1049) % 5200) - 1600,
  size: 150 + ((i * 271) % 240),
}));
