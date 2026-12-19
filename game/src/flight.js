// Flight model and sortie rules: throttle, banked turns, stall, fuel, damage, the ring course,
// the cargo drop and the landing judgement. No drawing and no browser in here.
import { PLANE } from './config.js';
import { DOCK, RINGS, onRunway, terrainHeight } from './world.js';

export const EV_RING = 1;
export const EV_DROP = 2;
export const EV_LANDED = 4;
export const EV_CRASH = 8;
export const EV_WARN = 16;

export function createFlight() {
  const s = {};
  function reset() {
    Object.assign(s, {
      x: 0, y: 235, z: -980, heading: 0, pitch: 0.02, roll: 0,
      knots: 92, throttle: 0.62, fuel: 100, damage: 0,
      gear: false, flaps: 0, ring: 0, cargo: true, cargoDropped: false,
      cargoX: 0, cargoY: -100, cargoZ: 0, cargoVy: 0, cargoLanded: false,
      score: 0, time: 0, landed: false, crashed: false, message: '', bounceCooldown: 0,
      messageTime: 0, stall: false, vspeed: 0, wind: 6, gust: 0,
    });
  }
  reset();

  function say(text) {
    s.message = text;
    s.messageTime = 4;
  }

  function dropCargo() {
    if (!s.cargo || s.cargoDropped) return 0;
    if (s.ring < RINGS.length) {
      say('Not yet — thread the mail rings before the dock drop');
      return EV_WARN;
    }
    s.cargo = false;
    s.cargoDropped = true;
    s.cargoX = s.x; s.cargoY = s.y - 4; s.cargoZ = s.z; s.cargoVy = 0;
    const speedMs = s.knots * 0.514;
    s.cargoVx = Math.sin(s.heading) * speedMs * 0.55;
    s.cargoVz = Math.cos(s.heading) * speedMs * 0.55;
    say('Parcel away — it carries your speed, drop early');
    return EV_DROP;
  }

  function step(dt, ctl) {
    if (s.landed || s.crashed) return 0;
    let events = 0;
    s.time += dt;
    if (s.messageTime > 0) s.messageTime -= dt;
    if (s.bounceCooldown > 0) s.bounceCooldown -= dt;
    s.gust = Math.sin(s.time * 0.7) * 2.2 + Math.sin(s.time * 1.9) * 1.1;

    s.throttle = Math.max(0, Math.min(1, s.throttle + ctl.throttle * dt * 0.55));
    if (s.fuel <= 0) s.throttle = Math.max(0, s.throttle - dt * 0.4);
    s.fuel = Math.max(0, s.fuel - PLANE.fuelBurn * (0.25 + s.throttle) * dt);

    const targetRoll = ctl.roll * 0.95;
    s.roll += (targetRoll - s.roll) * Math.min(1, dt * 3.2);
    const authority = Math.min(1, s.knots / 70);
    s.heading += Math.sin(s.roll) * PLANE.turnRate * authority * dt;

    const stallSpeed = PLANE.stallKnots - s.flaps * 7;
    s.stall = s.knots < stallSpeed;
    const targetPitch = ctl.pitch * 0.34 - (s.stall ? 0.3 : 0);
    s.pitch += (targetPitch - s.pitch) * Math.min(1, dt * 2.4);

    const drag = 13 + s.flaps * 5 + (s.gear ? 3.5 : 0) + Math.abs(s.roll) * 2.5;
    const accel = s.throttle * 24 - drag * (s.knots / 100) ** 2 - Math.sin(s.pitch) * 26
      - (ctl.brake ? 7 : 0);
    s.knots = Math.max(18, Math.min(PLANE.maxKnots, s.knots + accel * dt));

    const speedMs = s.knots * 0.514;
    s.vspeed = Math.sin(s.pitch) * speedMs * 0.72 - (s.stall ? 5.5 : 0) + s.gust * 0.35;
    s.x += Math.sin(s.heading) * speedMs * dt + s.wind * 0.22 * dt;
    s.z += Math.cos(s.heading) * speedMs * dt;
    s.y += s.vspeed * dt;
    s.y = Math.min(950, s.y);

    // Ring course: fly through the lit ring, in order.
    if (s.ring < RINGS.length) {
      const r = RINGS[s.ring];
      const d = Math.hypot(s.x - r.x, s.y - r.y, s.z - r.z);
      if (d < r.radius) {
        s.ring += 1;
        s.score += 400;
        events |= EV_RING;
        say(s.ring >= RINGS.length
          ? 'All five rings threaded — now drop the parcel at the harbour'
          : `Ring ${s.ring} of ${RINGS.length} — next ring lit ahead`);
      }
    }

    // Falling parcel with a little parachute drag.
    if (s.cargoDropped && !s.cargoLanded) {
      s.cargoVy = Math.max(-16, s.cargoVy - 22 * dt);
      s.cargoY += s.cargoVy * dt;
      s.cargoVx *= Math.max(0, 1 - dt * 0.55);
      s.cargoVz *= Math.max(0, 1 - dt * 0.55);
      s.cargoX += (s.cargoVx + s.wind * 0.5) * dt;
      s.cargoZ += s.cargoVz * dt;
      const ground = Math.max(0, terrainHeight(s.cargoX, s.cargoZ));
      if (s.cargoY <= ground + 2) {
        s.cargoY = ground + 2;
        s.cargoLanded = true;
        const off = Math.hypot(s.cargoX - DOCK.x, s.cargoZ - DOCK.z);
        if (off < DOCK.radius) {
          s.score += Math.round(600 - off * 3);
          say(`Parcel on the dock target, ${Math.round(off)} m from centre — bring her home`);
        } else {
          s.score += 80;
          say(`Parcel down ${Math.round(off)} m off target — bring her home anyway`);
        }
        events |= EV_DROP;
      }
    }

    // Ground contact: a landing on the strip, a bounce, or a crash.
    const ground = terrainHeight(s.x, s.z);
    const floor = Math.max(0, ground) + 3;
    if (s.y <= floor) {
      const headingErr = Math.abs(((s.heading * 180 / Math.PI) % 360 + 360) % 360);
      const aligned = headingErr < 22 || headingErr > 338;
      const gentle = s.vspeed > -8.5 && Math.abs(s.roll) < 0.45;
      const jobsDone = s.ring >= RINGS.length && s.cargoLanded;
      if (onRunway(s.x, s.z) && s.gear && s.flaps >= 1 && aligned && gentle && s.knots < 105 && jobsDone) {
        s.y = floor;
        s.landed = true;
        const smooth = Math.max(0, 500 - Math.abs(s.vspeed) * 55 - Math.abs(s.x) * 4);
        s.score += Math.round(smooth + s.fuel * 3 + (100 - s.damage) * 2);
        say('Touchdown on runway 36 — mail delivered');
        events |= EV_LANDED;
      } else if (gentle && s.knots < 88 && ground > 2) {
        s.y = floor + 9;
        if (s.bounceCooldown <= 0) {
          s.damage = Math.min(100, s.damage + 14);
          s.bounceCooldown = 2.5;
        }
        s.knots *= 0.72;
        s.pitch = Math.abs(s.pitch) * 0.4;
        say(!jobsDone && onRunway(s.x, s.z)
          ? 'Too soon — finish the rings and the dock drop first'
          : !s.gear ? 'Belly scrape! Gear down with G before landing'
            : s.flaps < 1 && onRunway(s.x, s.z) ? 'No flaps, no landing — F for flaps, then try again'
              : 'Rough bounce off the strip — climb away');
        events |= EV_WARN;
      } else {
        s.y = floor;
        s.crashed = true;
        s.damage = 100;
        say(ground <= 2 ? 'Ditched in the sea' : 'Crashed into the ridge');
        events |= EV_CRASH;
      }
    }
    if (s.damage >= 100 && !s.crashed) {
      s.crashed = true;
      say('Airframe written off');
      events |= EV_CRASH;
    }
    return events;
  }

  /** The current objective as a world point for the target marker. */
  function objective() {
    if (s.ring < RINGS.length) {
      const r = RINGS[s.ring];
      return { x: r.x, y: r.y, z: r.z, label: `RING ${s.ring + 1}/${RINGS.length}` };
    }
    if (!s.cargoLanded) return { x: DOCK.x, y: 30, z: DOCK.z, label: s.cargo ? 'DROP [B]' : 'PARCEL' };
    return { x: 0, y: 30, z: -300, label: 'RUNWAY 36' };
  }

  return { state: s, reset, step, dropCargo, objective, say };
}
