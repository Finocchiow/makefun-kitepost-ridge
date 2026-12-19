// Instruments and screens: compass tape, altitude and speed tapes, artificial horizon,
// mission card, warnings, title menu and the debrief. Drawn over the 3D view, never instead of it.
import { FONT, MISSIONS, PALETTE, VIEW } from './config.js';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(159,216,234,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

const pad3 = (n) => String(Math.round(n)).padStart(3, '0');

function compassTape(ctx, s) {
  const w = 460, x = VIEW.width / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 52);
  const heading = ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 6, y + 4, w - 12, 44); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(heading / 5) * 5 + d) % 360 + 360) % 360;
    const px = VIEW.width / 2 + (d - (heading % 5)) * 3.4;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? PALETTE.cream : 'rgba(255,246,223,0.45)';
    ctx.lineWidth = major ? 2.5 : 1.2;
    ctx.beginPath(); ctx.moveTo(px, y + 40); ctx.lineTo(px, y + (major ? 26 : 33)); ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : pad3(deg / 10 * 10).slice(0, 2);
      text(ctx, label, px, y + 16, 17, PALETTE.cream, 'center', 700);
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 9, y + 52);
  ctx.lineTo(VIEW.width / 2 + 9, y + 52);
  ctx.lineTo(VIEW.width / 2, y + 40);
  ctx.closePath(); ctx.fill();
  panel(ctx, VIEW.width / 2 - 52, y + 54, 104, 34, 8);
  text(ctx, `HDG ${pad3(heading)}°`, VIEW.width / 2, y + 71, 19, PALETTE.amber, 'center', 800);
}

function tape(ctx, x, value, label, unit, step, dangerBelow) {
  const y = 150, h = 330;
  panel(ctx, x, y, 92, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 4, y + 30, 84, h - 40); ctx.clip();
  const base = Math.round(value / step) * step;
  for (let d = -4; d <= 4; d += 1) {
    const v = base + d * step;
    const py = y + h / 2 - (v - value) * (h / (step * 8));
    ctx.strokeStyle = 'rgba(255,246,223,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x + 58, py); ctx.lineTo(x + 82, py); ctx.stroke();
    text(ctx, String(Math.round(v)), x + 52, py, 16, PALETTE.cream, 'right', 600);
  }
  ctx.restore();
  text(ctx, label, x + 46, y + 17, 15, '#9fd8ea', 'center', 800);
  const danger = dangerBelow !== null && value < dangerBelow;
  ctx.fillStyle = danger ? PALETTE.red : PALETTE.amber;
  ctx.beginPath();
  ctx.moveTo(x + 92, y + h / 2 - 13);
  ctx.lineTo(x + 92, y + h / 2 + 13);
  ctx.lineTo(x + 76, y + h / 2);
  ctx.closePath(); ctx.fill();
  panel(ctx, x - 4, y + h + 8, 100, 42, 8);
  text(ctx, `${Math.round(value)} ${unit}`, x + 46, y + h + 29, 19, danger ? '#ff8a7a' : PALETTE.cream, 'center', 800);
}

function horizon(ctx, s) {
  const cx = 118, cy = VIEW.height - 118, r = 70;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-s.roll);
  const pitchPx = s.pitch * 130;
  ctx.fillStyle = '#3f8fc4';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff6df';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.lineWidth = 2;
  for (const d of [-30, -15, 15, 30]) {
    const py = pitchPx + d * 1.5;
    ctx.beginPath(); ctx.moveTo(-24, py); ctx.lineTo(24, py); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#fff6df';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy); ctx.lineTo(cx - 14, cy); ctx.lineTo(cx, cy + 9); ctx.lineTo(cx + 14, cy); ctx.lineTo(cx + 44, cy);
  ctx.stroke();
  text(ctx, 'ATTITUDE', cx, cy + r + 16, 13, '#9fd8ea', 'center', 800);
}

function gauges(ctx, s) {
  const x = VIEW.width - 252, y = VIEW.height - 196;
  panel(ctx, x, y, 228, 172);
  const rows = [
    ['THR', s.throttle, PALETTE.amber, `${Math.round(s.throttle * 100)}%`],
    ['FUEL', s.fuel / 100, s.fuel < 22 ? PALETTE.red : PALETTE.teal, `${Math.round(s.fuel)}%`],
    ['HULL', 1 - s.damage / 100, s.damage > 55 ? PALETTE.red : '#5da653', `${Math.round(100 - s.damage)}%`],
  ];
  rows.forEach(([label, frac, colour, value], i) => {
    const ry = y + 30 + i * 38;
    text(ctx, label, x + 16, ry, 15, '#9fd8ea', 'left', 800);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(x + 72, ry - 9, 92, 18, 6); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(x + 72, ry - 9, Math.max(4, 92 * Math.max(0, Math.min(1, frac))), 18, 6); ctx.fill();
    text(ctx, value, x + 212, ry, 16, PALETTE.cream, 'right', 700);
  });
  const chips = [
    [`GEAR ${s.gear ? 'DOWN' : 'UP'}`, s.gear],
    [`FLAPS ${s.flaps}`, s.flaps > 0],
    [`MAIL ${s.cargo ? 'ABOARD' : s.cargoLanded ? 'DELIVERED' : 'FALLING'}`, s.cargoLanded],
  ];
  chips.forEach(([label, on], i) => {
    const cx = x + 10 + i * 71;
    ctx.fillStyle = on ? 'rgba(93,166,83,0.85)' : 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(cx, y + 132, 67, 28, 7); ctx.fill();
    text(ctx, label, cx + 33.5, y + 146, 10.5, '#fff', 'center', 800);
  });
}

function missionCard(ctx, s, objective) {
  const stage = s.ring < 5 ? 0 : !s.cargoLanded ? 1 : 2;
  panel(ctx, 22, 16, 318, 128);
  text(ctx, 'KITEPOST RIDGE', 40, 40, 19, PALETTE.amber, 'left', 800);
  text(ctx, `SCORE ${s.score}`, 322, 40, 18, PALETTE.cream, 'right', 800);
  MISSIONS.forEach((mission, i) => {
    const done = i < stage || (i === 0 && s.ring >= 5) || (i === 1 && s.cargoLanded) || (i === 2 && s.landed);
    const active = i === stage && !s.landed;
    const mark = done ? '✓' : active ? '▶' : '·';
    text(ctx, `${mark} ${mission.name}`, 40, 72 + i * 25, 16.5, done ? '#8fe3a0' : active ? '#fff' : 'rgba(255,246,223,0.55)', 'left', active ? 800 : 600);
    if (i === 0) text(ctx, `${s.ring}/5 rings`, 322, 72, 15, '#9fd8ea', 'right', 700);
  });
  const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
  text(ctx, `${mins}:${String(secs).padStart(2, '0')}`, 322, 122, 16, '#9fd8ea', 'right', 700);
  void objective;
}

function targetMarker(ctx, project, s, objective, time) {
  const p = project(objective.x, objective.y, objective.z);
  const dist = Math.round(Math.hypot(objective.x - s.x, objective.z - s.z));
  let mx, my;
  if (p && p[0] > 60 && p[0] < VIEW.width - 60 && p[1] > 110 && p[1] < VIEW.height - 60) {
    mx = p[0]; my = p[1];
  } else {
    const bearing = Math.atan2(objective.x - s.x, objective.z - s.z);
    let rel = bearing - s.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    mx = VIEW.width / 2 + Math.max(-430, Math.min(430, Math.tan(Math.max(-1.2, Math.min(1.2, rel))) * 430));
    my = 150 + Math.abs(rel) * 46;
  }
  const pulse = 1 + Math.sin(time * 5) * 0.14;
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 3.5;
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-15 * pulse, -15 * pulse, 30 * pulse, 30 * pulse);
  ctx.restore();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath(); ctx.arc(mx, my, 4, 0, Math.PI * 2); ctx.fill();
  panel(ctx, mx - 74, my + 26, 148, 34, 8);
  text(ctx, `${objective.label} · ${dist} m`, mx, my + 43, 15.5, PALETTE.cream, 'center', 800);
}

export function drawHud(ctx, s, project, objective, time) {
  compassTape(ctx, s);
  tape(ctx, 22, s.knots, 'SPEED', 'kt', 20, 52);
  tape(ctx, VIEW.width - 114, s.y * 3.28084, 'ALTITUDE', 'ft', 200, null);
  horizon(ctx, s);
  gauges(ctx, s);
  missionCard(ctx, s, objective);
  targetMarker(ctx, project, s, objective, time);
  // Flight-path reticle.
  ctx.strokeStyle = 'rgba(255,246,223,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(VIEW.width / 2, VIEW.height * 0.44, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 34, VIEW.height * 0.44); ctx.lineTo(VIEW.width / 2 - 20, VIEW.height * 0.44);
  ctx.moveTo(VIEW.width / 2 + 20, VIEW.height * 0.44); ctx.lineTo(VIEW.width / 2 + 34, VIEW.height * 0.44);
  ctx.stroke();
  const vs = Math.round(s.vspeed * 197);
  text(ctx, `${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs)} fpm`, VIEW.width / 2, VIEW.height * 0.44 + 42, 16, '#fff', 'center', 700);
  if (s.stall) {
    panel(ctx, VIEW.width / 2 - 150, 196, 300, 46, 10);
    text(ctx, '⚠ STALL — nose down, add power', VIEW.width / 2, 219, 19, '#ff8a7a', 'center', 800);
  } else if (s.fuel < 18) {
    panel(ctx, VIEW.width / 2 - 130, 196, 260, 46, 10);
    text(ctx, '⚠ LOW FUEL', VIEW.width / 2, 219, 20, PALETTE.amber, 'center', 800);
  }
  if (s.messageTime > 0 && s.message) {
    panel(ctx, VIEW.width / 2 - 330, VIEW.height - 86, 660, 44, 10);
    text(ctx, s.message, VIEW.width / 2, VIEW.height - 64, 18.5, PALETTE.cream, 'center', 700);
  }
}

export function drawMenu(ctx, best) {
  const x = 56, y = 92, w = 560, h = 536;
  panel(ctx, x, y, w, h, 22);
  text(ctx, '✉ KITEPOST RIDGE', x + 38, y + 58, 44, PALETTE.amber, 'left', 800);
  text(ctx, 'Island mail flight — one plane, three jobs, home by dark.', x + 38, y + 100, 18, PALETTE.cream, 'left', 600);
  MISSIONS.forEach((mission, i) => {
    const my = y + 152 + i * 62;
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath(); ctx.roundRect(x + 34, my - 24, w - 68, 50, 12); ctx.fill();
    text(ctx, `${i + 1}`, x + 62, my, 26, PALETTE.amber, 'center', 800);
    text(ctx, mission.name, x + 92, my - 9, 20, '#fff', 'left', 800);
    text(ctx, mission.brief, x + 92, my + 14, 15.5, '#cfe9f4', 'left', 500);
  });
  const lines = [
    'A/D or ←/→ bank · W/S climb & descend · hold mouse to steer',
    'E/Q throttle · F flaps · G gear · B drop parcel · C camera',
    'Land slow, gear down, into runway 36. Mind fuel, stall and hull.',
  ];
  lines.forEach((line, i) => text(ctx, line, x + 38, y + 362 + i * 30, 16.5, '#cfe9f4', 'left', 500));
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath(); ctx.roundRect(x + 38, y + h - 78, 300, 52, 14); ctx.fill();
  text(ctx, '▶  TAKE OFF  (Space)', x + 188, y + h - 52, 21, PALETTE.ink, 'center', 800);
  if (best > 0) text(ctx, `Best sortie ${best}`, x + w - 38, y + h - 52, 17, '#9fd8ea', 'right', 700);
}

export function drawDebrief(ctx, s, best) {
  const w = 620, h = 420, x = VIEW.width / 2 - w / 2, y = VIEW.height / 2 - h / 2;
  panel(ctx, x, y, w, h, 22);
  text(ctx, s.landed ? '✉ MAIL DELIVERED' : 'SORTIE OVER', VIEW.width / 2, y + 64, 42, s.landed ? '#8fe3a0' : '#ff8a7a', 'center', 800);
  text(ctx, s.message || '', VIEW.width / 2, y + 108, 18, PALETTE.cream, 'center', 600);
  const rows = [
    ['Rings threaded', `${s.ring} / 5`],
    ['Parcel', s.cargoLanded ? 'delivered to the dock' : s.cargoDropped ? 'still falling' : 'never dropped'],
    ['Fuel remaining', `${Math.round(s.fuel)}%`],
    ['Hull', `${Math.round(100 - s.damage)}%`],
    ['Sortie time', `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`],
    ['Score', String(s.score)],
    ['Best', String(Math.max(best, s.score))],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, x + 70, y + 156 + i * 32, 18, '#cfe9f4', 'left', 500);
    text(ctx, value, x + w - 70, y + 156 + i * 32, 18, '#fff', 'right', 800);
  });
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - 170, y + h - 66, 340, 48, 14); ctx.fill();
  text(ctx, '↻  FLY AGAIN  (Space)', VIEW.width / 2, y + h - 42, 20, PALETTE.ink, 'center', 800);
}

export function drawPaused(ctx) {
  panel(ctx, VIEW.width / 2 - 210, VIEW.height / 2 - 90, 420, 180, 20);
  text(ctx, 'PAUSED', VIEW.width / 2, VIEW.height / 2 - 34, 40, PALETTE.amber, 'center', 800);
  text(ctx, 'P to resume · R to restart the sortie', VIEW.width / 2, VIEW.height / 2 + 22, 18, PALETTE.cream, 'center', 600);
}
