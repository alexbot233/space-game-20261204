// Keyboard and mouse input. Held keys give an axis for the ship or rover; one-shot presses are
// queued as bit flags and taken once by the loop, so a tap between frames is never lost. Mouse
// clicks are queued in logical 1280x720 coordinates for the galaxy map and station panels.
import { FIELD } from './config.js';

export const ACTION = {
  CONFIRM: 1 << 0,
  BACK: 1 << 1,
  MAP: 1 << 2,
  LOG: 1 << 3,
  LAND: 1 << 4,
  INTERACT: 1 << 5,
  REFUEL: 1 << 6,
  LAUNCH: 1 << 7,
  DOCK: 1 << 8,
  PAUSE: 1 << 9,
  MENU1: 1 << 10,
  MENU2: 1 << 11,
  MENU3: 1 << 12,
  MENU4: 1 << 13,
  MENU5: 1 << 14,
  MENU6: 1 << 15,
};

const HELD = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
};

const PRESS = {
  Space: ACTION.CONFIRM, Enter: ACTION.CONFIRM,
  Escape: ACTION.BACK,
  KeyM: ACTION.MAP, Tab: ACTION.LOG,
  KeyL: ACTION.LAND, KeyE: ACTION.INTERACT, KeyF: ACTION.REFUEL,
  KeyB: ACTION.LAUNCH, KeyG: ACTION.DOCK, KeyP: ACTION.PAUSE,
  Digit1: ACTION.MENU1, Digit2: ACTION.MENU2, Digit3: ACTION.MENU3,
  Digit4: ACTION.MENU4, Digit5: ACTION.MENU5, Digit6: ACTION.MENU6,
};

const PREVENT = new Set([
  'Space', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyL', 'KeyM', 'KeyB', 'KeyG', 'KeyP',
]);

function logicalPoint(clientX, clientY) {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  const offsetX = (window.innerWidth - FIELD.width * scale) / 2;
  const offsetY = (window.innerHeight - FIELD.height * scale) / 2;
  return {
    x: (clientX - offsetX) / scale,
    y: (clientY - offsetY) / scale,
  };
}

export function createInput(canvas, onGesture) {
  const held = new Set();
  let actions = 0;
  let clicks = [];
  let pointer = { x: FIELD.width / 2, y: FIELD.height / 2, inside: false };

  function gesture() {
    // Audio unlock must happen from a real user gesture.
    if (onGesture !== undefined) onGesture();
  }

  window.addEventListener('keydown', (event) => {
    if (event.code in HELD) {
      held.add(HELD[event.code]);
      gesture();
    }
    const action = PRESS[event.code];
    if (action !== undefined) {
      if (!event.repeat) actions |= action;
      gesture();
    }
    if (PREVENT.has(event.code)) event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (event.code in HELD) held.delete(HELD[event.code]);
  });

  window.addEventListener('blur', () => {
    held.clear();
    pointer.inside = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    pointer = { ...logicalPoint(event.clientX, event.clientY), inside: true };
  });
  canvas.addEventListener('pointerleave', () => {
    pointer = { ...pointer, inside: false };
  });
  canvas.addEventListener('pointerdown', (event) => {
    gesture();
    const point = logicalPoint(event.clientX, event.clientY);
    pointer = { ...point, inside: true };
    clicks.push({ x: point.x, y: point.y, button: event.button });
    event.preventDefault();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** -1, 0 or 1 on each axis, for movement. */
    axis() {
      return {
        x: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
        y: (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0),
      };
    },
    /** Every one-shot action since the last call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The first queued click since the last call, in logical coordinates, or null. */
    takeClick() {
      return clicks.length > 0 ? clicks.shift() : null;
    },
    mouse() {
      return pointer;
    },
    clear() {
      held.clear();
      actions = 0;
      clicks = [];
    },
  };
}
