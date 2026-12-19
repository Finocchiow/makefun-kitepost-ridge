// Boot and loop for Kitepost Ridge. Screens: menu (live scenic flight behind it), flying,
// paused and debrief. ?shot=cover|ring|landing|menu stages a deterministic scene for screenshots.
import { BEST_KEY, STEP } from './config.js';
import { buildProps } from './world.js';
import { createFlight, EV_CRASH, EV_DROP, EV_LANDED, EV_RING } from './flight.js';
import {
  ACT_CAMERA, ACT_CONFIRM, ACT_DROP, ACT_FLAPS, ACT_GEAR, ACT_PAUSE, ACT_RESET, createInput,
} from './input.js';
import { createRenderer } from './render.js';
import { drawDebrief, drawHud, drawMenu, drawPaused } from './hud.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const flight = createFlight();
const renderer = createRenderer(canvas, buildProps());
const audio = createAudio();
const shot = new URLSearchParams(window.location.search).get('shot');

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* private window */ }
}

/** Stage the four screenshot scenes: same renderer, same HUD, fixed flight state. */
function stageShot(name) {
  const s = flight.state;
  flight.reset();
  let screen = 'fly';
  if (name === 'cover') {
    Object.assign(s, {
      x: -140, y: 232, z: -720, heading: 0.09, pitch: 0.03, roll: -0.14,
      knots: 96, throttle: 0.66, fuel: 88, score: 0, time: 42,
      message: 'Thread ring 1 over the home strip', messageTime: 4,
    });
  } else if (name === 'ring') {
    Object.assign(s, {
      x: -600, y: 262, z: 500, heading: -0.72, pitch: 0.05, roll: -0.5,
      knots: 104, throttle: 0.72, fuel: 64, ring: 4, score: 1600, time: 196,
      message: 'Ring 5 of 5 — lighthouse turn, then the dock drop', messageTime: 4,
    });
  } else if (name === 'landing') {
    Object.assign(s, {
      x: 36, y: 58, z: -660, heading: -0.04, pitch: -0.05, roll: 0.06,
      knots: 68, throttle: 0.34, fuel: 41, ring: 5, cargo: false, cargoDropped: true,
      cargoLanded: true, cargoX: -960, cargoY: 8, cargoZ: 540,
      gear: true, flaps: 2, score: 2540, time: 342,
      message: 'Final runway 36 — gear down, flaps 2, watch the PAPI', messageTime: 4,
    });
  } else {
    screen = 'menu';
    Object.assign(s, {
      x: -420, y: 330, z: -620, heading: 0.5, pitch: 0.02, roll: -0.2,
      knots: 98, throttle: 0.64, fuel: 92, score: 0, time: 0,
    });
  }
  let painted = 0;
  const paint = () => {
    const project = renderer.draw(s, 'chase', 12.4);
    if (screen === 'menu') {
      void project;
      drawMenu(renderer.context, 2540);
    } else {
      drawHud(renderer.context, s, project, flight.objective(), 12.4);
    }
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'menu';
  let camera = 'chase';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;
  // Scenic menu flight: a gentle circuit over the home island.
  Object.assign(flight.state, { x: -420, y: 330, z: -620, heading: 0.5, roll: -0.2, knots: 98 });

  function announce(message) { status.textContent = message; }

  function startSortie() {
    flight.reset();
    screen = 'fly';
    audio.start();
    announce('Airborne. Thread the five mail rings.');
  }

  function finishSortie() {
    screen = 'debrief';
    if (flight.state.score > best) {
      best = flight.state.score;
      saveBest(best);
    }
    announce(flight.state.landed ? `Mail delivered. Score ${flight.state.score}.` : `Sortie over. Score ${flight.state.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const s = flight.state;
    if (actions & ACT_CONFIRM) {
      audio.start();
      if (screen === 'menu' || screen === 'debrief') startSortie();
      else if (screen === 'paused') screen = 'fly';
    }
    if (actions & ACT_PAUSE) {
      if (screen === 'fly') screen = 'paused';
      else if (screen === 'paused') screen = 'fly';
    }
    if (screen !== 'fly') return;
    if (actions & ACT_GEAR) {
      s.gear = !s.gear;
      flight.say(s.gear ? 'Gear down and locked' : 'Gear up');
    }
    if (actions & ACT_FLAPS) {
      s.flaps = (s.flaps + 1) % 3;
      flight.say(`Flaps ${s.flaps}`);
    }
    if (actions & ACT_DROP) flight.dropCargo();
    if (actions & ACT_CAMERA) {
      camera = camera === 'chase' ? 'cockpit' : 'chase';
      flight.say(camera === 'cockpit' ? 'Cockpit view' : 'Chase view');
    }
    if (actions & ACT_RESET) startSortie();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    elapsed += dt;
    handleActions();
    if (screen === 'menu') {
      const s = flight.state;
      s.heading += dt * 0.11;
      s.roll = -0.22;
      s.x += Math.sin(s.heading) * 46 * dt;
      s.z += Math.cos(s.heading) * 46 * dt;
      s.y = 330 + Math.sin(elapsed * 0.4) * 18;
    } else if (screen === 'fly') {
      accumulator += dt;
      while (accumulator >= STEP) {
        const events = flight.step(STEP, input.controls());
        accumulator -= STEP;
        if (events & EV_RING) audio.ring();
        if (events & EV_DROP) audio.drop();
        if (events & EV_LANDED) { audio.landed(); finishSortie(); }
        if (events & EV_CRASH) { audio.crash(); finishSortie(); }
        if (screen !== 'fly') break;
      }
    } else {
      accumulator = 0;
    }
    const s = flight.state;
    audio.update(s.throttle, s.knots, screen === 'fly');
    const project = renderer.draw(s, camera, elapsed);
    if (screen !== 'menu') drawHud(renderer.context, s, project, flight.objective(), elapsed);
    if (screen === 'menu') drawMenu(renderer.context, best);
    else if (screen === 'paused') drawPaused(renderer.context);
    else if (screen === 'debrief') drawDebrief(renderer.context, s, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'fly') screen = 'paused';
  });
  announce('Kitepost Ridge. Press Space or click to take off.');
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
else runGame();
