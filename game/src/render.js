// Chase-camera renderer: painter-sorted terrain polygons over a glittering sea, the runway,
// mail rings, harbour, villages, lighthouse, clouds — and the mail plane herself in frame.
// A cockpit camera swaps the airframe for a lit instrument panel.
import { PALETTE, VIEW } from './config.js';
import { CLOUDS, DOCK, RINGS, RUNWAY, terrainHeight } from './world.js';

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

function fog(colour, distance) {
  const f = Math.min(0.5, distance / 5200);
  let r, g, b;
  if (colour.startsWith('#')) {
    const n = parseInt(colour.slice(1), 16);
    r = (n >> 16) & 255; g = (n >> 8) & 255; b = n & 255;
  } else {
    [r, g, b] = colour.match(/\d+/g).map(Number);
  }
  return `rgb(${Math.round(r + (207 - r) * f)},${Math.round(g + (233 - g) * f)},${Math.round(b + (244 - b) * f)})`;
}

function terrainColour(h, slope, x, z) {
  if (h < 3) return PALETTE.sand;
  if (h > 330) return PALETTE.snow;
  if (slope > 0.62) return shade(PALETTE.rock, 0.85 + ((x + z) % 7) * 0.03);
  if (h > 190) return shade(PALETTE.forest, 0.8);
  const checker = ((Math.floor(x / 180) + Math.floor(z / 180)) % 2 + 2) % 2;
  return checker ? PALETTE.grass : shade(PALETTE.grass, 1.14);
}

export function createRenderer(canvas, props) {
  const ctx = canvas.getContext('2d');
  let scale = 1, ox = 0, oy = 0;

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    ox = (canvas.width - VIEW.width * scale) / 2;
    oy = (canvas.height - VIEW.height * scale) / 2;
  }
  resize();
  window.addEventListener('resize', resize);

  /** Project a world point; returns [screenX, screenY, depth] or null behind the camera. */
  function makeProjector(s, camera) {
    const back = camera === 'cockpit' ? 2 : 46;
    const lift = camera === 'cockpit' ? 4 : 15;
    const cx = s.x - Math.sin(s.heading) * back;
    const cy = s.y + lift;
    const cz = s.z - Math.cos(s.heading) * back;
    const sinH = Math.sin(s.heading), cosH = Math.cos(s.heading);
    const camPitch = -s.pitch * 0.55 + 0.045;
    const sinP = Math.sin(camPitch), cosP = Math.cos(camPitch);
    const roll = -s.roll * 0.42;
    const sinR = Math.sin(roll), cosR = Math.cos(roll);
    return (x, y, z) => {
      let dx = x - cx, dy = y - cy, dz = z - cz;
      const rx = dx * cosH - dz * sinH;
      const rz = dx * sinH + dz * cosH;
      dx = rx; dz = rz;
      const py = dy * cosP - dz * sinP;
      const pz = dy * sinP + dz * cosP;
      dy = py;
      if (pz < 6) return null;
      let sx = VIEW.width / 2 + (dx / pz) * VIEW.fov;
      let sy = VIEW.height * 0.46 - (dy / pz) * VIEW.fov;
      const px = sx - VIEW.width / 2, pyv = sy - VIEW.height * 0.46;
      sx = VIEW.width / 2 + px * cosR - pyv * sinR;
      sy = VIEW.height * 0.46 + px * sinR + pyv * cosR;
      return [sx, sy, pz];
    };
  }

  function poly(points, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  function drawSky(s, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyLow);
    grad.addColorStop(0.56, '#bfe0ea');
    grad.addColorStop(1, PALETTE.seaDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Sun with a soft halo, fixed to the north-east so turns read against it.
    const sunAz = 0.7 - s.heading;
    if (Math.abs(sunAz) < 1.5) {
      const sx = VIEW.width / 2 + Math.tan(sunAz) * VIEW.fov;
      const sy = 118 - s.pitch * 160;
      const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 150);
      halo.addColorStop(0, 'rgba(255,244,200,0.95)');
      halo.addColorStop(0.18, 'rgba(255,230,160,0.55)');
      halo.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(sx - 160, sy - 160, 320, 320);
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2); ctx.fill();
    }
    void time;
  }

  function drawSea(project, s, time) {
    // A coarse sea grid so the surface has perspective and moving glints.
    const step = 420, range = 3400;
    const gx = Math.round(s.x / step) * step, gz = Math.round(s.z / step) * step;
    const cells = [];
    for (let ix = -range; ix < range; ix += step) {
      for (let iz = -range; iz < range; iz += step) {
        cells.push([gx + ix, gz + iz]);
      }
    }
    cells.sort((a, b) => Math.hypot(b[0] - s.x, b[1] - s.z) - Math.hypot(a[0] - s.x, a[1] - s.z));
    for (const [x, z] of cells) {
      const corners = [
        project(x, 0, z), project(x + step, 0, z),
        project(x + step, 0, z + step), project(x, 0, z + step),
      ];
      if (corners.some((c) => !c)) continue;
      const checker = ((Math.floor(x / step) + Math.floor(z / step)) % 2 + 2) % 2;
      poly(corners, checker ? PALETTE.sea : shade(PALETTE.sea, 1.1));
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 130; i += 1) {
      const x = s.x + ((i * 977 + Math.floor(time * 24) * 37) % 3600) - 1800;
      const z = s.z + ((i * 613) % 3400) - 900;
      if (terrainHeight(x, z) > 0) continue;
      const p = project(x, 0.6, z);
      if (!p || p[2] > 2600) continue;
      const w = Math.max(1.5, 2600 / p[2]);
      ctx.fillRect(p[0], p[1], w * 2.4, Math.max(1, w * 0.32));
    }
  }

  function drawTerrain(project, s) {
    const step = 150, range = 2550;
    const gx = Math.round(s.x / step) * step, gz = Math.round(s.z / step) * step;
    const cells = [];
    for (let ix = -range; ix < range; ix += step) {
      for (let iz = -range; iz < range; iz += step) {
        const x = gx + ix, z = gz + iz;
        const h00 = terrainHeight(x, z), h10 = terrainHeight(x + step, z);
        const h11 = terrainHeight(x + step, z + step), h01 = terrainHeight(x, z + step);
        if (Math.max(h00, h10, h11, h01) < 1) continue;
        cells.push({ x, z, h00, h10, h11, h01, d: Math.hypot(x + step / 2 - s.x, z + step / 2 - s.z) });
      }
    }
    cells.sort((a, b) => b.d - a.d);
    for (const c of cells) {
      const corners = [
        project(c.x, c.h00, c.z), project(c.x + step, c.h10, c.z),
        project(c.x + step, c.h11, c.z + step), project(c.x, c.h01, c.z + step),
      ];
      if (corners.some((p) => !p)) continue;
      const hAvg = (c.h00 + c.h10 + c.h11 + c.h01) / 4;
      const slope = Math.max(Math.abs(c.h10 - c.h00), Math.abs(c.h01 - c.h00)) / step;
      poly(corners, fog(terrainColour(hAvg, slope, c.x, c.z), c.d));
    }
  }

  function drawRunway(project, s, time) {
    const y = 18.6, w = RUNWAY.width / 2;
    const strip = [
      project(-w, y, RUNWAY.zNear), project(w, y, RUNWAY.zNear),
      project(w, y, RUNWAY.zFar), project(-w, y, RUNWAY.zFar),
    ];
    if (strip.some((p) => !p)) return;
    poly(strip, '#3c4348');
    // Threshold piano keys, centreline dashes and the big 36.
    ctx.fillStyle = '#f5f2e8';
    for (let i = -2; i <= 2; i += 1) {
      const a = project(i * 8 - 2, y + 0.2, RUNWAY.zNear + 8);
      const b = project(i * 8 + 2, y + 0.2, RUNWAY.zNear + 8);
      const c = project(i * 8 + 2, y + 0.2, RUNWAY.zNear + 52);
      const d = project(i * 8 - 2, y + 0.2, RUNWAY.zNear + 52);
      if (a && b && c && d) poly([a, b, c, d], '#f5f2e8');
    }
    for (let z = RUNWAY.zNear + 90; z < RUNWAY.zFar - 40; z += 78) {
      const a = project(-1.6, y + 0.2, z), b = project(1.6, y + 0.2, z);
      const c = project(1.6, y + 0.2, z + 42), d = project(-1.6, y + 0.2, z + 42);
      if (a && b && c && d) poly([a, b, c, d], '#f5f2e8');
    }
    const num = project(0, y + 0.3, RUNWAY.zNear + 118);
    if (num && num[2] < 1500) {
      ctx.fillStyle = '#f5f2e8';
      ctx.font = `700 ${Math.max(9, 15000 / num[2])}px ${'system-ui, sans-serif'}`;
      ctx.textAlign = 'center';
      ctx.fillText('36', num[0], num[1]);
    }
    // Edge lights and PAPI boxes beside the threshold.
    for (let z = RUNWAY.zNear; z <= RUNWAY.zFar; z += 85) {
      for (const side of [-1, 1]) {
        const p = project(side * (w + 5), y + 2, z);
        if (!p) continue;
        ctx.fillStyle = Math.floor(time * 2 + z / 85) % 2 ? '#ffe9a3' : '#fffbe8';
        ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1.4, 900 / p[2]), 0, Math.PI * 2); ctx.fill();
      }
    }
    const glide = (s.y - 18) / Math.max(1, (RUNWAY.zNear - s.z)) ;
    for (let i = 0; i < 4; i += 1) {
      const p = project(-w - 16 - i * 9, y + 3, RUNWAY.zNear + 130);
      if (!p) continue;
      ctx.fillStyle = glide > 0.085 - i * 0.018 ? '#ffffff' : '#ff4b3a';
      const r = Math.max(2, 1500 / p[2]);
      ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
    }
    void s;
  }

  function drawDock(project, time) {
    const y = Math.max(2, terrainHeight(DOCK.x, DOCK.z)) + 1;
    for (const [radius, colour] of [[DOCK.radius, '#f2c94c'], [DOCK.radius * 0.62, '#d84a35'], [DOCK.radius * 0.3, '#fff6df']]) {
      const pts = [];
      for (let i = 0; i <= 28; i += 1) {
        const a = (i / 28) * Math.PI * 2;
        const p = project(DOCK.x + Math.cos(a) * radius, y, DOCK.z + Math.sin(a) * radius);
        if (p) pts.push(p);
      }
      if (pts.length > 8) poly(pts, colour);
    }
    // Beacon mast so the target reads from altitude.
    const base = project(DOCK.x, y, DOCK.z);
    const top = project(DOCK.x, y + 90, DOCK.z);
    if (base && top) {
      ctx.strokeStyle = 'rgba(255,180,58,0.85)';
      ctx.lineWidth = Math.max(1.5, 1400 / base[2]);
      ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
      ctx.fillStyle = Math.floor(time * 2) % 2 ? '#ffb43a' : '#fff0c0';
      ctx.beginPath(); ctx.arc(top[0], top[1], Math.max(2.5, 2600 / base[2]), 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawRings(project, s, time) {
    RINGS.forEach((ring, i) => {
      const centre = project(ring.x, ring.y, ring.z);
      if (!centre || centre[2] > 3400) return;
      const active = i === s.ring;
      const done = i < s.ring;
      const pts = [];
      for (let k = 0; k <= 40; k += 1) {
        const a = (k / 40) * Math.PI * 2;
        const p = project(ring.x + Math.cos(a) * ring.radius, ring.y + Math.sin(a) * ring.radius, ring.z);
        if (p) pts.push(p);
      }
      if (pts.length < 10) return;
      ctx.strokeStyle = done ? 'rgba(120,220,150,0.55)' : active ? '#ffb43a' : 'rgba(255,246,223,0.6)';
      ctx.lineWidth = Math.max(2, (active ? 15000 : 9000) / centre[2]);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      if (active) {
        ctx.strokeStyle = `rgba(255,180,58,${0.35 + Math.sin(time * 5) * 0.2})`;
        ctx.lineWidth = Math.max(5, 26000 / centre[2]);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (const p of pts) ctx.lineTo(p[0], p[1]);
        ctx.stroke();
        // Pennants on the active ring.
        for (const a of [0.4, 2.2, 4.0, 5.6]) {
          const p = project(ring.x + Math.cos(a) * ring.radius, ring.y + Math.sin(a) * ring.radius, ring.z);
          if (!p) continue;
          const sz = Math.max(5, 7000 / centre[2]);
          poly([[p[0], p[1]], [p[0] + sz, p[1] + sz * 0.35], [p[0], p[1] + sz * 0.7]], '#d84a35');
        }
      }
    });
  }

  function drawProps(project, s, time) {
    const near = props
      .map((p) => ({ p, d: Math.hypot(p.x - s.x, p.z - s.z) }))
      .filter((e) => e.d < 2400)
      .sort((a, b) => b.d - a.d);
    for (const { p, d } of near) {
      const base = project(p.x, p.y, p.z);
      if (!base) continue;
      const unit = VIEW.fov / base[2];
      if (p.kind === 'tree') {
        const h = p.size * unit;
        if (h < 3) continue;
        ctx.fillStyle = '#6b4a2f';
        ctx.fillRect(base[0] - h * 0.04, base[1] - h * 0.25, h * 0.08, h * 0.25);
        poly([[base[0] - h * 0.34, base[1] - h * 0.2], [base[0] + h * 0.34, base[1] - h * 0.2], [base[0], base[1] - h]], shade(PALETTE.forest, 0.8 + p.tone * 0.45));
        poly([[base[0] - h * 0.25, base[1] - h * 0.5], [base[0] + h * 0.25, base[1] - h * 0.5], [base[0], base[1] - h * 1.18]], shade(PALETTE.forest, 1 + p.tone * 0.4));
      } else if (p.kind === 'house') {
        const w = p.size * unit, h = w * 0.62;
        if (w < 4) continue;
        ctx.fillStyle = p.tone > 0.5 ? '#f2e3c2' : '#e8d8e0';
        ctx.fillRect(base[0] - w / 2, base[1] - h, w, h);
        poly([[base[0] - w * 0.62, base[1] - h], [base[0] + w * 0.62, base[1] - h], [base[0], base[1] - h * 1.75]], p.roof > 0.5 ? '#b5502f' : '#7a4a63');
        ctx.fillStyle = '#ffd977';
        ctx.fillRect(base[0] - w * 0.28, base[1] - h * 0.62, w * 0.16, h * 0.3);
        ctx.fillRect(base[0] + w * 0.14, base[1] - h * 0.62, w * 0.16, h * 0.3);
      } else if (p.kind === 'lighthouse') {
        const h = p.size * unit, w = h * 0.2;
        for (let i = 0; i < 5; i += 1) {
          ctx.fillStyle = i % 2 ? '#d84a35' : '#fff6df';
          const y0 = base[1] - (h * i) / 5, y1 = base[1] - (h * (i + 1)) / 5;
          const w0 = w * (1 - i * 0.07), w1 = w * (1 - (i + 1) * 0.07);
          poly([[base[0] - w0, y0], [base[0] + w0, y0], [base[0] + w1, y1], [base[0] - w1, y1]], ctx.fillStyle);
        }
        ctx.fillStyle = '#10222e';
        ctx.fillRect(base[0] - w * 0.8, base[1] - h * 1.14, w * 1.6, h * 0.15);
        const lampOn = Math.floor(time * 1.4) % 2 === 0;
        ctx.fillStyle = lampOn ? '#ffe9a3' : '#c9a94e';
        ctx.beginPath(); ctx.arc(base[0], base[1] - h * 1.06, Math.max(2, w * 0.42), 0, Math.PI * 2); ctx.fill();
        if (lampOn && d < 2200) {
          ctx.fillStyle = 'rgba(255,233,163,0.16)';
          poly([[base[0], base[1] - h * 1.06], [base[0] + h * 2.6, base[1] - h * 1.5], [base[0] + h * 2.6, base[1] - h * 0.55]], ctx.fillStyle);
        }
      } else if (p.kind === 'tower') {
        const h = p.size * unit, w = h * 0.34;
        ctx.fillStyle = '#e8e2d2';
        ctx.fillRect(base[0] - w / 2, base[1] - h, w, h);
        ctx.fillStyle = '#1b8a8f';
        ctx.fillRect(base[0] - w * 0.72, base[1] - h * 1.22, w * 1.44, h * 0.24);
        ctx.fillStyle = '#bfe9f4';
        ctx.fillRect(base[0] - w * 0.6, base[1] - h * 1.18, w * 1.2, h * 0.15);
      } else if (p.kind === 'boat') {
        const w = p.size * unit;
        if (w < 5) continue;
        const bob = Math.sin(time * 1.6 + p.x) * w * 0.03;
        poly([[base[0] - w, base[1] + bob], [base[0] + w, base[1] + bob], [base[0] + w * 0.6, base[1] + w * 0.3 + bob], [base[0] - w * 0.6, base[1] + w * 0.3 + bob]], '#8a4a2f');
        poly([[base[0], base[1] - w * 1.15 + bob], [base[0], base[1] + bob], [base[0] + w * 0.72, base[1] + bob]], '#fff6df');
      }
    }
  }

  function drawClouds(project, s, time) {
    for (const cloud of CLOUDS) {
      const x = cloud.x + ((time * 7) % 400);
      const p = project(x, cloud.y, cloud.z);
      if (!p || p[2] > 4200) continue;
      const w = (cloud.size * VIEW.fov) / p[2];
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      for (const [dx, dy, r] of [[-0.32, 0.05, 0.3], [0, -0.08, 0.42], [0.34, 0.04, 0.32], [0.1, 0.12, 0.36]]) {
        ctx.beginPath();
        ctx.ellipse(p[0] + dx * w, p[1] + dy * w, r * w, r * w * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    void s;
  }

  function drawCargo(project, s) {
    if (!s.cargoDropped) return;
    const p = project(s.cargoX, s.cargoY, s.cargoZ);
    if (!p) return;
    const u = Math.max(3, 5200 / p[2]);
    if (!s.cargoLanded) {
      ctx.fillStyle = '#ffb43a';
      ctx.beginPath(); ctx.arc(p[0], p[1] - u * 1.5, u * 1.25, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(16,34,46,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p[0] - u * 1.2, p[1] - u * 1.5); ctx.lineTo(p[0], p[1]);
      ctx.moveTo(p[0] + u * 1.2, p[1] - u * 1.5); ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
    ctx.fillStyle = '#a86a35';
    ctx.fillRect(p[0] - u * 0.6, p[1] - u * 0.5, u * 1.2, u);
    ctx.strokeStyle = '#6b4a2f';
    ctx.strokeRect(p[0] - u * 0.6, p[1] - u * 0.5, u * 1.2, u);
  }

  /** The mail plane from behind: cream fuselage, teal wings, red tail, lit lamps, mail sack. */
  function drawPlane(s, time) {
    const cx = VIEW.width / 2;
    const cy = VIEW.height * 0.66 - s.pitch * 90;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.roll * 0.82);
    const bob = Math.sin(time * 9) * 1.6;
    ctx.translate(0, bob);
    // Shadow-side wing then lit wing, with dihedral and red tips.
    for (const side of [-1, 1]) {
      const tipY = -30 - Math.abs(s.roll) * 8 * side * Math.sign(s.roll || 1);
      poly([[side * 26, -10], [side * 206, tipY], [side * 212, tipY + 22], [side * 34, 26]], side < 0 ? '#14686e' : '#1b8a8f');
      poly([[side * 172, tipY + 5], [side * 206, tipY], [side * 212, tipY + 22], [side * 178, tipY + 25]], '#d84a35');
      // Aileron hinge line and navigation lamp.
      ctx.strokeStyle = 'rgba(10,40,46,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(side * 104, -14); ctx.lineTo(side * 196, tipY + 16);
      ctx.stroke();
      ctx.fillStyle = side < 0 ? '#ff5a4a' : '#5aff8a';
      ctx.beginPath(); ctx.arc(side * 208, tipY + 11, 5, 0, Math.PI * 2); ctx.fill();
    }
    // Tailplane and fin.
    poly([[-86, 66], [86, 66], [64, 84], [-64, 84]], '#1b8a8f');
    poly([[-8, 30], [10, -34], [30, 52], [6, 74], [-14, 66]], '#d84a35');
    ctx.fillStyle = '#fff6df';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KP', 8, 34);
    // Fuselage tapering to the tail, canopy glass, cheatline.
    const body = ctx.createLinearGradient(-34, 0, 34, 0);
    body.addColorStop(0, '#d9c9a3');
    body.addColorStop(0.45, '#fff6df');
    body.addColorStop(1, '#cbb98f');
    poly([[-30, -58], [30, -58], [22, 44], [8, 76], [-8, 76], [-22, 44]], body);
    poly([[-30, -8], [30, -8], [26, 12], [-26, 12]], '#d84a35');
    const glass = ctx.createLinearGradient(-20, -58, 20, -58);
    glass.addColorStop(0, '#274b5e');
    glass.addColorStop(0.5, '#9fd8ea');
    glass.addColorStop(1, '#274b5e');
    poly([[-19, -56], [19, -56], [23, -22], [-23, -22]], glass);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    poly([[-12, -54], [-2, -54], [-8, -26], [-16, -26]], ctx.fillStyle);
    // Propeller disc ahead of the nose, blurred by throttle.
    ctx.fillStyle = `rgba(230,240,245,${0.1 + s.throttle * 0.14})`;
    ctx.beginPath(); ctx.ellipse(0, -64, 66, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(16,34,46,0.35)';
    ctx.lineWidth = 3;
    const blade = time * (14 + s.throttle * 40);
    ctx.beginPath();
    ctx.moveTo(Math.cos(blade) * 62, -64 + Math.sin(blade) * 11);
    ctx.lineTo(-Math.cos(blade) * 62, -64 - Math.sin(blade) * 11);
    ctx.stroke();
    ctx.fillStyle = '#10222e';
    ctx.beginPath(); ctx.arc(0, -62, 8, 0, Math.PI * 2); ctx.fill();
    // Mail sack under the belly while the parcel is still aboard.
    if (s.cargo) {
      ctx.fillStyle = '#a86a35';
      ctx.beginPath(); ctx.ellipse(0, 34, 17, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff6df';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText('MAIL', 0, 38);
    }
    // Gear legs and wheels when down; flap surfaces when deployed.
    if (s.gear) {
      ctx.strokeStyle = '#33424c'; ctx.lineWidth = 5;
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(side * 20, 30); ctx.lineTo(side * 42, 74); ctx.stroke();
        ctx.fillStyle = '#18242c';
        ctx.beginPath(); ctx.ellipse(side * 44, 82, 11, 15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c9d4da';
        ctx.beginPath(); ctx.arc(side * 44, 82, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (s.flaps > 0) {
      for (const side of [-1, 1]) {
        poly([[side * 44, 20], [side * 150, 2], [side * 150, 2 + s.flaps * 16], [side * 44, 20 + s.flaps * 16]], '#14686e');
      }
    }
    ctx.restore();
  }

  function drawCockpit(s) {
    // Lit panel across the bottom: glareshield, six gauges, yoke and throttle quadrant.
    const top = VIEW.height - 196;
    ctx.fillStyle = '#1c2b33';
    ctx.beginPath();
    ctx.moveTo(0, VIEW.height);
    ctx.lineTo(0, top + 56);
    ctx.quadraticCurveTo(VIEW.width / 2, top - 26, VIEW.width, top + 56);
    ctx.lineTo(VIEW.width, VIEW.height);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2b3f49';
    ctx.fillRect(0, top + 58, VIEW.width, 5);
    const gauges = [
      ['KT', Math.round(s.knots)], ['ALT', Math.round(s.y * 3.28 / 10) * 10],
      ['HDG', Math.round(((s.heading * 180 / Math.PI) % 360 + 360) % 360)],
      ['VSI', Math.round(s.vspeed * 197)], ['FUEL', Math.round(s.fuel)], ['RPM', Math.round(s.throttle * 100)],
    ];
    gauges.forEach(([label, value], i) => {
      const gx = 300 + i * 136, gy = top + 118;
      ctx.fillStyle = '#0d1a21';
      ctx.beginPath(); ctx.arc(gx, gy, 52, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffb43a'; ctx.lineWidth = 2; ctx.stroke();
      const a = -2.2 + ((value % 100) / 100) * 4.4;
      ctx.strokeStyle = '#fff6df'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(a) * 38, gy + Math.sin(a) * 38); ctx.stroke();
      ctx.fillStyle = '#9fd8ea';
      ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(label, gx, gy + 34);
      ctx.fillStyle = '#fff6df';
      ctx.font = '700 19px system-ui, sans-serif';
      ctx.fillText(String(value), gx, gy + 72);
    });
    ctx.strokeStyle = '#0d1a21'; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.arc(VIEW.width / 2, VIEW.height + 30, 118, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  }

  function draw(state, camera, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.seaDeep;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    const project = makeProjector(state, camera);
    drawSky(state, time);
    drawSea(project, state, time);
    drawTerrain(project, state);
    drawDock(project, time);
    drawRunway(project, state, time);
    drawProps(project, state, time);
    drawRings(project, state, time);
    drawCargo(project, state);
    drawClouds(project, state, time);
    if (camera === 'cockpit') drawCockpit(state);
    else drawPlane(state, time);
    return project;
  }

  return { draw, context: ctx };
}
