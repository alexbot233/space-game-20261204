// Lightweight particle effects: engine sparks, crystal bursts, expanding scanner rings and small
// floating labels. They are plain arrays on the world state and update on the fixed step.

const TAU = Math.PI * 2;

export function addBurst(fx, x, y, color, count = 12, speed = 150, life = 0.7, gravity = 0) {
  // Small particle pop used for pickups, landings and impacts.
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * TAU;
    const velocity = speed * (0.35 + Math.random() * 0.8);
    fx.particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      color,
      size: 1.4 + Math.random() * 2.8,
      life: life * (0.65 + Math.random() * 0.55),
      maxLife: life,
      gravity,
    });
  }
}

export function addTrail(fx, x, y, color, vx = 0, vy = 0) {
  fx.particles.push({
    x,
    y,
    vx,
    vy,
    color,
    size: 1.6 + Math.random() * 1.8,
    life: 0.35 + Math.random() * 0.25,
    maxLife: 0.6,
    gravity: 0,
  });
}

export function addRing(fx, x, y, color, maxRadius = 150, life = 0.95, width = 2.5) {
  fx.rings.push({ x, y, color, maxRadius, life, maxLife: life, width });
}

export function addFloater(fx, x, y, text, color) {
  fx.floaters.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

export function updateFx(fx, dt) {
  for (let index = fx.particles.length - 1; index >= 0; index -= 1) {
    const particle = fx.particles[index];
    particle.life -= dt;
    if (particle.life <= 0) {
      fx.particles.splice(index, 1);
      continue;
    }
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += particle.gravity * dt;
    particle.vx *= 0.985;
    particle.vy *= 0.985;
  }
  for (let index = fx.rings.length - 1; index >= 0; index -= 1) {
    const ring = fx.rings[index];
    ring.life -= dt;
    if (ring.life <= 0) fx.rings.splice(index, 1);
  }
  for (let index = fx.floaters.length - 1; index >= 0; index -= 1) {
    const floater = fx.floaters[index];
    floater.life -= dt;
    floater.y -= 24 * dt;
    if (floater.life <= 0) fx.floaters.splice(index, 1);
  }
}
