// A smooth camera for two very different spaces: a wrapping star map where the shortest path
// across the seam is the right one, and a bounded planet surface that must never show past its
// edge. The renderer only asks the camera where the view is centred.
import { wrapDelta, wrapValue } from './world.js';

export function createCamera(x, y) {
  return { x, y, shake: 0, time: 0 };
}

export function snapCamera(camera, x, y) {
  camera.x = x;
  camera.y = y;
  camera.shake = 0;
}

/**
 * Ease the camera toward `target`. Pass `wrapWidth`/`wrapHeight` for the toroidal star map, or
 * `bounds` {width, height, viewWidth, viewHeight} for a bounded surface.
 */
export function followCamera(camera, target, dt, options = {}) {
  const ease = 1 - Math.exp(-(options.smooth ?? 7) * dt);
  camera.time += dt;

  if (options.wrapWidth !== undefined) {
    const dx = wrapDelta(target.x - camera.x, options.wrapWidth);
    camera.x = wrapValue(camera.x + dx * ease, options.wrapWidth);
  } else {
    camera.x += (target.x - camera.x) * ease;
  }
  if (options.wrapHeight !== undefined) {
    const dy = wrapDelta(target.y - camera.y, options.wrapHeight);
    camera.y = wrapValue(camera.y + dy * ease, options.wrapHeight);
  } else {
    camera.y += (target.y - camera.y) * ease;
  }

  if (options.bounds !== undefined) {
    const { width, height, viewWidth, viewHeight } = options.bounds;
    const halfW = Math.min(width / 2, viewWidth / 2);
    const halfH = Math.min(height / 2, viewHeight / 2);
    camera.x = Math.max(halfW, Math.min(width - halfW, camera.x));
    camera.y = Math.max(halfH, Math.min(height - halfH, camera.y));
  }

  camera.shake = Math.max(0, camera.shake - dt * 2.8);
}

export function shakeCamera(camera, amount) {
  camera.shake = Math.min(18, camera.shake + amount);
}

/** A deterministic little camera offset for the current shake. */
export function shakeOffset(camera, time) {
  if (camera.shake <= 0.01) return { x: 0, y: 0 };
  // Two different frequencies keep the shake feeling organic but stable frame-to-frame.
  return {
    x: Math.sin(time * 63.1) * camera.shake,
    y: Math.cos(time * 81.7) * camera.shake,
  };
}
