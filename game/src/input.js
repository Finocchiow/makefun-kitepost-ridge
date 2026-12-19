// Keyboard and mouse flight controls. Held keys steer; one-shot presses (gear, flaps, cargo,
// camera, pause, confirm) are queued so a press between frames is never lost or doubled.

export const ACT_CONFIRM = 1;
export const ACT_PAUSE = 2;
export const ACT_GEAR = 4;
export const ACT_FLAPS = 8;
export const ACT_DROP = 16;
export const ACT_CAMERA = 32;
export const ACT_RESET = 64;

const ONESHOT = new Map([
  ['Space', ACT_CONFIRM], ['Enter', ACT_CONFIRM],
  ['KeyP', ACT_PAUSE], ['Escape', ACT_PAUSE],
  ['KeyG', ACT_GEAR], ['KeyF', ACT_FLAPS], ['KeyB', ACT_DROP],
  ['KeyC', ACT_CAMERA], ['KeyR', ACT_RESET],
]);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  const mouse = { x: 0, y: 0, down: false, active: false };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    held.add(event.code);
    const act = ONESHOT.get(event.code);
    if (act && !event.repeat) actions |= act;
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('pointerdown', () => {
    mouse.down = true;
    actions |= ACT_CONFIRM;
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });

  const axis = (neg, pos) => (held.has(pos) ? 1 : 0) - (held.has(neg) ? 1 : 0);

  return {
    mouse,
    /** Roll -1..1 (A/D or arrows), pitch -1..1 (W/S, up is climb), throttle -1..1 (Shift/Ctrl or Q/E). */
    controls() {
      let roll = axis('KeyA', 'KeyD') + axis('ArrowLeft', 'ArrowRight');
      let pitch = axis('KeyS', 'KeyW') + axis('ArrowDown', 'ArrowUp');
      if (mouse.down && mouse.active) {
        roll += mouse.x * 1.4;
        pitch += -mouse.y * 1.2;
      }
      const throttle = axis('KeyQ', 'KeyE') + (held.has('ShiftLeft') || held.has('ShiftRight') ? 1 : 0)
        - (held.has('ControlLeft') || held.has('ControlRight') ? 1 : 0);
      return {
        roll: Math.max(-1, Math.min(1, roll)),
        pitch: Math.max(-1, Math.min(1, pitch)),
        throttle: Math.max(-1, Math.min(1, throttle)),
        brake: held.has('Space'),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
