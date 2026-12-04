// Drawing only. The renderer turns a world state and a camera into the star map or the planet
// surface, then hands the HUD and full-screen panels their turn. Distinct planet types, a
// parallax star field, a top-down rover, a lander, crystals and vector panels are all original
// flat/shaded canvas art; there are no image files and no network requests.
import { FIELD, MAP, MONO, PALETTE, PLANET_TYPES } from './config.js';
import { shakeOffset } from './camera.js';
import { drawHud, drawLogOverlay, drawText, roundRect } from './hud.js';
import { createRandom } from './random.js';
import {
  SCREEN, drawGalaxyMap, drawGameOver, drawStation, drawTitle,
} from './screens.js';
import { planetPosition, wrapDelta } from './world.js';

const TAU = Math.PI * 2;

function mod(value, size) {
  return ((value % size) + size) % size;
}

function hexToRgba(hex, alpha) {
  const value = hex.replace('#', '');
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function makeStars(random, count, sizeMin, sizeMax) {
  const colors = ['#ffffff', '#d7ecff', '#ffe9c4', '#b7d4ff'];
  const stars = [];
  for (let index = 0; index < count; index += 1) {
    stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: sizeMin + random() * (sizeMax - sizeMin),
      phase: random() * TAU,
      rate: 0.35 + random() * 1.3,
      color: colors[Math.floor(random() * colors.length)],
      alpha: 0.35 + random() * 0.55,
    });
  }
  return stars;
}

function spacePoint(camera, x, y) {
  return {
    x: FIELD.width / 2 + wrapDelta(x - camera.x, MAP.width),
    y: FIELD.height / 2 + wrapDelta(y - camera.y, MAP.height),
  };
}

function inView(point, margin = 80) {
  return point.x > -margin && point.x < FIELD.width + margin && point.y > -margin && point.y < FIELD.height + margin;
}

function drawStars(ctx, layers, camera, time) {
  for (const layer of layers) {
    for (const star of layer.stars) {
      const x = mod(star.x - camera.x * layer.factor, FIELD.width);
      const y = mod(star.y - camera.y * layer.factor, FIELD.height);
      const twinkle = 0.72 + Math.sin(time * star.rate + star.phase) * 0.28;
      ctx.globalAlpha = Math.min(1, star.alpha * twinkle * layer.alpha);
      ctx.fillStyle = star.color;
      if (star.r > 1.55) {
        ctx.beginPath();
        ctx.arc(x, y, star.r, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, star.r * 1.4, star.r * 1.4);
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawPlanetDetails(ctx, x, y, r, planet, type, time) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r - 1, 0, TAU);
  ctx.clip();
  const id = planet.id;
  if (planet.type === 'verdant') {
    for (let index = 0; index < 4; index += 1) {
      const angle = id * 1.7 + index * 1.9 + time * 0.03;
      ctx.fillStyle = type.light;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(
        x + Math.cos(angle) * r * 0.36,
        y + Math.sin(angle) * r * 0.42,
        r * (0.24 + (index % 2) * 0.08),
        r * 0.16,
        angle,
        0,
        TAU,
      );
      ctx.fill();
    }
  } else if (planet.type === 'ice') {
    ctx.strokeStyle = type.light;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = Math.max(1, r * 0.06);
    for (let index = 0; index < 4; index += 1) {
      const offset = -r + ((index + id) % 5) * r * 0.42;
      ctx.beginPath();
      ctx.moveTo(x - r, y + offset);
      ctx.lineTo(x + r, y + offset + r * 0.5);
      ctx.stroke();
    }
  } else if (planet.type === 'ember') {
    ctx.strokeStyle = type.light;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = Math.max(1, r * 0.055);
    for (let index = 0; index < 5; index += 1) {
      const angle = id * 0.9 + index * 1.24;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * r * 0.1, y + Math.sin(angle) * r * 0.1);
      ctx.lineTo(x + Math.cos(angle + 0.5) * r * 0.72, y + Math.sin(angle + 0.5) * r * 0.72);
      ctx.stroke();
    }
  } else if (planet.type === 'crystal') {
    ctx.fillStyle = type.light;
    ctx.globalAlpha = 0.42;
    for (let index = 0; index < 4; index += 1) {
      const angle = id + index * 1.6;
      const cx = x + Math.cos(angle) * r * 0.36;
      const cy = y + Math.sin(angle) * r * 0.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.2);
      ctx.lineTo(cx + r * 0.12, cy);
      ctx.lineTo(cx, cy + r * 0.2);
      ctx.lineTo(cx - r * 0.12, cy);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = type.light;
    ctx.globalAlpha = 0.24;
    for (let index = 0; index < 5; index += 1) {
      const band = -r + ((index * r) / 2.5) + Math.sin(id + index) * 3;
      ctx.beginPath();
      ctx.ellipse(x, y + band, r, r * 0.13, 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Small glyph so planet types read at a glance on the star map. */
function drawPlanetTypeIcon(ctx, x, y, planet, type) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = hexToRgba(type.accent, 0.95);
  ctx.fillStyle = hexToRgba(type.accent, 0.25);
  ctx.lineWidth = 1.2;
  const s = 5;
  ctx.beginPath();
  if (planet.type === 'verdant') {
    // leaf
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s, -s * 0.2, 0, s);
    ctx.quadraticCurveTo(-s, -s * 0.2, 0, -s);
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -s * 0.5); ctx.lineTo(0, s * 0.8); ctx.stroke();
  } else if (planet.type === 'ice') {
    // snowflake/cross
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 4;
      ctx.moveTo(Math.cos(a) * -s, Math.sin(a) * -s);
      ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
    }
    ctx.stroke();
  } else if (planet.type === 'ember') {
    // flame
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.6, s * 0.1);
    ctx.lineTo(s * 0.2, s * 0.1);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.2, s * 0.1);
    ctx.lineTo(-s * 0.6, s * 0.1);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (planet.type === 'crystal') {
    // diamond
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.7, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.7, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    // dusk rings
    ctx.arc(0, 0, s * 0.75, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.25, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlanetBody(ctx, x, y, r, planet, time) {
  const type = PLANET_TYPES[planet.type];
  const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.2);
  glow.addColorStop(0, hexToRgba(type.rim, 0.26));
  glow.addColorStop(1, hexToRgba(type.rim, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.2, 0, TAU);
  ctx.fill();

  const body = ctx.createRadialGradient(x - r * 0.38, y - r * 0.45, r * 0.1, x, y, r * 1.05);
  body.addColorStop(0, type.light);
  body.addColorStop(0.46, type.body);
  body.addColorStop(1, type.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();

  drawPlanetDetails(ctx, x, y, r, planet, type, time);

  ctx.strokeStyle = hexToRgba(type.rim, 0.65);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.arc(x, y, r - 2, Math.PI * 1.05, Math.PI * 1.7);
  ctx.stroke();
}

function drawStationRing(ctx, x, y, r, time, planet) {
  const radius = r + 17;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.32);
  ctx.setLineDash([7, 9]);
  ctx.strokeStyle = 'rgba(255, 211, 110, 0.62)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius, radius * 0.34, 0, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  const angle = time * 0.55 + planet.id;
  const sx = Math.cos(angle) * radius;
  const sy = Math.sin(angle) * radius * 0.34;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(sx - 3, sy - 3, 6, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(sx - 1, sy - 1, 2, 2);
  ctx.restore();
}

function drawSpaceSystem(ctx, state, camera, system, time) {
  const centre = spacePoint(camera, system.x, system.y);
  if (!inView(centre, 420)) return;
  for (const planet of system.planets) {
    ctx.strokeStyle = 'rgba(95, 144, 179, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, planet.orbit, planet.orbit * 0.72, 0, 0, TAU);
    ctx.stroke();
  }

  const glow = ctx.createRadialGradient(centre.x, centre.y, 4, centre.x, centre.y, 84);
  glow.addColorStop(0, hexToRgba(system.star, 0.85));
  glow.addColorStop(0.25, hexToRgba(system.star, 0.28));
  glow.addColorStop(1, hexToRgba(system.star, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 84, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 9, 0, TAU);
  ctx.fill();
  ctx.fillStyle = system.star;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 14, 0, TAU);
  ctx.globalAlpha = 0.35;
  ctx.fill();
  ctx.globalAlpha = 1;

  if (system.charted) {
    drawText(ctx, system.name.toUpperCase(), centre.x, centre.y + 42, 11, PALETTE.text, 'center', 'bold', MONO);
    drawText(ctx, 'CHARTED', centre.x, centre.y + 55, 8, PALETTE.accent, 'center', 'bold', MONO);
  } else {
    drawText(ctx, 'UNCHARTED', centre.x, centre.y + 42, 9, PALETTE.faint, 'center', 'bold', MONO);
  }

  for (const planet of system.planets) {
    const position = planetPosition(system, planet, time);
    const point = spacePoint(camera, position.x, position.y);
    if (!inView(point, 90)) continue;
    drawPlanetBody(ctx, point.x, point.y, planet.radius, planet, time);
    if (planet.station) drawStationRing(ctx, point.x, point.y, planet.radius, time, planet);
    if (planet.scanned) {
      ctx.strokeStyle = hexToRgba(PLANET_TYPES[planet.type].accent, 0.8);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(point.x, point.y, planet.radius + 7, -0.9, 0.4);
      ctx.stroke();
    }
    if (planet.landed) {
      ctx.fillStyle = PALETTE.good;
      ctx.beginPath();
      ctx.arc(point.x + planet.radius * 0.82, point.y - planet.radius * 0.82, 3, 0, TAU);
      ctx.fill();
    }
    if (system.charted || planet.scanned) {
      const type = PLANET_TYPES[planet.type];
      drawText(ctx, planet.name, point.x, point.y + planet.radius + 16, 10, PALETTE.muted, 'center', 'normal', MONO);
      // Type icon + label makes planets readable against the starfield at a glance.
      drawPlanetTypeIcon(ctx, point.x - 24, point.y + planet.radius + 24, planet, type);
      drawText(ctx, type.label, point.x + 6, point.y + planet.radius + 28, 8, hexToRgba(type.accent, 0.9), 'center', 'normal', MONO);
      if (planet.station) {
        drawText(ctx, 'STATION', point.x, point.y + planet.radius + 40, 7, PALETTE.gold, 'center', 'bold', MONO);
      }
    }
  }
}

function drawAsteroids(ctx, state, camera) {
  for (const asteroid of state.asteroids) {
    const point = spacePoint(camera, asteroid.x, asteroid.y);
    if (!inView(point, 50)) continue;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(asteroid.rot);
    ctx.beginPath();
    for (let index = 0; index < asteroid.shape.length; index += 1) {
      const angle = (index / asteroid.shape.length) * TAU;
      const radius = asteroid.r * asteroid.shape[index];
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const fill = ctx.createLinearGradient(-asteroid.r, -asteroid.r, asteroid.r, asteroid.r);
    fill.addColorStop(0, '#7b8796');
    fill.addColorStop(0.45, '#4b5564');
    fill.addColorStop(1, '#252d3a');
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 208, 228, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(15, 20, 28, 0.45)';
    ctx.beginPath();
    ctx.arc(asteroid.r * 0.25, -asteroid.r * 0.2, asteroid.r * 0.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawShip(ctx, state, camera, time) {
  const ship = state.ship;
  const point = spacePoint(camera, ship.x, ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(ship.angle);

  if (ship.thrusting) {
    // Deterministic flicker (no Math.random) so shot renders stay stable.
    const flicker = 0.72 + Math.sin(time * 38) * 0.16 + Math.sin(time * 63) * 0.08;
    const flame = ctx.createLinearGradient(-10, 0, -38 * flicker, 0);
    flame.addColorStop(0, 'rgba(255, 244, 190, 0.95)');
    flame.addColorStop(0.4, 'rgba(100, 231, 255, 0.8)');
    flame.addColorStop(1, 'rgba(70, 120, 255, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.lineTo(-16 - 24 * flicker, 0);
    ctx.lineTo(-9, 6);
    ctx.closePath();
    ctx.fill();
  }

  ctx.shadowColor = 'rgba(100, 231, 255, 0.55)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#dceeff';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-7, 10);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, -10);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#5d7f9c';
  ctx.beginPath();
  ctx.moveTo(2, -5);
  ctx.lineTo(-8, -10);
  ctx.lineTo(-5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2, 5);
  ctx.lineTo(-8, 10);
  ctx.lineTo(-5, 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath();
  ctx.ellipse(4, 0, 4.4, 2.8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(5, -0.7, 1.3, 0, TAU);
  ctx.fill();

  if (speed > 220) {
    ctx.strokeStyle = 'rgba(100, 231, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-20, -4);
    ctx.lineTo(-34, -8);
    ctx.moveTo(-20, 4);
    ctx.lineTo(-34, 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFxSpace(ctx, state, camera) {
  const fx = state.fx;
  for (const particle of fx.particles) {
    const point = spacePoint(camera, particle.x, particle.y);
    if (!inView(point, 20)) continue;
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.fillRect(point.x - particle.size / 2, point.y - particle.size / 2, particle.size, particle.size);
  }
  ctx.globalAlpha = 1;
  for (const ring of fx.rings) {
    const point = spacePoint(camera, ring.x, ring.y);
    const progress = 1 - ring.life / ring.maxLife;
    ctx.globalAlpha = Math.max(0, 1 - progress) * 0.8;
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.width;
    ctx.beginPath();
    ctx.arc(point.x, point.y, ring.maxRadius * progress, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const floater of fx.floaters) {
    const point = spacePoint(camera, floater.x, floater.y);
    ctx.globalAlpha = Math.max(0, floater.life / floater.maxLife);
    drawText(ctx, floater.text, point.x, point.y, 11, floater.color, 'center', 'bold', MONO);
  }
  ctx.globalAlpha = 1;
}

function drawNavCourse(ctx, state, camera) {
  if (state.mode !== 'space') return;
  // Highlight the nearest landable/targetable planet so it reads against the starfield.
  const near = (function nearest() {
    let best = null;
    let bestDistance = Infinity;
    for (const system of state.systems) {
      for (const planet of system.planets) {
        const pos = planetPosition(system, planet, state.time);
        const dx = wrapDelta(pos.x - state.ship.x, MAP.width);
        const dy = wrapDelta(pos.y - state.ship.y, MAP.height);
        const d = Math.hypot(dx, dy) - planet.radius;
        if (d < bestDistance) { bestDistance = d; best = { system, planet, pos, d }; }
      }
    }
    return best;
  })();
  if (near !== null && near.d < 900) {
    const point = spacePoint(camera, near.pos.x, near.pos.y);
    if (inView(point, 160)) {
      const r = near.planet.radius + 18;
      const pulse = 0.7 + Math.sin(state.time * 3.2) * 0.25;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 211, 110, ${0.55 * pulse})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(point.x, point.y, r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      // corner ticks for instant readability
      ctx.strokeStyle = `rgba(100, 231, 255, ${0.7 * pulse})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + state.time * 0.5;
        ctx.beginPath();
        ctx.arc(point.x, point.y, r + 5, a - 0.22, a + 0.22);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 211, 110, 0.9)';
      ctx.font = `bold 9px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText('TARGET', point.x, point.y - r - 10);
      ctx.restore();
    }
  }

  if (state.navTarget === null) return;
  const target = state.systems[state.navTarget];
  if (target === undefined) return;
  const dx = wrapDelta(target.x - state.ship.x, MAP.width);
  const dy = wrapDelta(target.y - state.ship.y, MAP.height);
  const start = spacePoint(camera, state.ship.x, state.ship.y);
  const end = { x: start.x + dx, y: start.y + dy };
  ctx.setLineDash([5, 10]);
  ctx.strokeStyle = 'rgba(255, 211, 110, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawSpace(ctx, state, camera, time) {
  const background = ctx.createLinearGradient(0, 0, FIELD.width, FIELD.height);
  background.addColorStop(0, '#040710');
  background.addColorStop(0.55, '#08101f');
  background.addColorStop(1, '#0b1427');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  const nebulaA = ctx.createRadialGradient(930, 180, 20, 930, 180, 520);
  nebulaA.addColorStop(0, 'rgba(46, 94, 160, 0.16)');
  nebulaA.addColorStop(1, 'rgba(46, 94, 160, 0)');
  ctx.fillStyle = nebulaA;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const nebulaB = ctx.createRadialGradient(270, 600, 20, 270, 600, 470);
  nebulaB.addColorStop(0, 'rgba(128, 62, 142, 0.13)');
  nebulaB.addColorStop(1, 'rgba(128, 62, 142, 0)');
  ctx.fillStyle = nebulaB;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  drawStars(ctx, state.starLayers, camera, time);

  const shake = shakeOffset(camera, time);
  ctx.save();
  ctx.translate(shake.x, shake.y);

  for (const system of state.systems) drawSpaceSystem(ctx, state, camera, system, time);
  drawAsteroids(ctx, state, camera);
  drawNavCourse(ctx, state, camera);
  drawFxSpace(ctx, state, camera);
  drawShip(ctx, state, camera, time);

  ctx.restore();
}

function drawLander(ctx, surface, time) {
  const { x, y } = surface.landing;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(10, 12, 48, 30, 0, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = 'rgba(100, 231, 255, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = 'rgba(255, 211, 110, 0.38)';
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let index = 0; index < 4; index += 1) {
    const angle = time * 0.5 + (index * Math.PI) / 2;
    ctx.fillStyle = index % 2 === 0 ? PALETTE.gold : PALETTE.accent;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * 62, Math.sin(angle) * 62, 2.4, 0, TAU);
    ctx.fill();
  }

  ctx.rotate(-0.32);
  ctx.fillStyle = '#b9cbdd';
  ctx.beginPath();
  ctx.moveTo(32, 0);
  ctx.lineTo(0, 18);
  ctx.lineTo(-25, 12);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-25, -12);
  ctx.lineTo(0, -18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5e7488';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#40566b';
  ctx.fillRect(-28, -22, 54, 5);
  ctx.fillRect(-28, 17, 54, 5);
  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath();
  ctx.ellipse(7, 0, 10, 7, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(9, -2, 2.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(-15, -3, 7, 6);
  ctx.restore();
}

function drawRover(ctx, rover, time) {
  ctx.save();
  ctx.translate(rover.x, rover.y);
  ctx.rotate(rover.angle + Math.PI / 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(7, 9, 20, 14, 0, 0, TAU);
  ctx.fill();

  ctx.fillStyle = '#1b2634';
  for (const [wx, wy] of [[-15, -12], [15, -12], [-15, 12], [15, 12]]) {
    roundRect(ctx, wx - 5, wy - 7, 10, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#33465b';
    ctx.fillRect(wx - 4, wy - 5, 8, 3);
    ctx.fillStyle = '#1b2634';
  }

  ctx.fillStyle = '#d8e6f2';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(13, -7);
  ctx.lineTo(11, 13);
  ctx.lineTo(-11, 13);
  ctx.lineTo(-13, -7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#70879d';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#5a7894';
  ctx.beginPath();
  ctx.arc(0, -3, 7.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath();
  ctx.arc(0, -3, 4.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(-1.5, -4.5, 1.5, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(4, -18);
  ctx.lineTo(4, -30);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(4, -31, 2.2 + Math.sin(time * 4) * 0.5, 0, TAU);
  ctx.fill();

  const headlight = ctx.createLinearGradient(0, -18, 0, -76);
  headlight.addColorStop(0, 'rgba(255, 235, 170, 0.22)');
  headlight.addColorStop(1, 'rgba(255, 235, 170, 0)');
  ctx.fillStyle = headlight;
  ctx.beginPath();
  ctx.moveTo(-7, -18);
  ctx.lineTo(-26, -76);
  ctx.lineTo(26, -76);
  ctx.lineTo(7, -18);
  ctx.closePath();
  ctx.fill();

  if (rover.cargo.length > 0) {
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(-8, 8, 2, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-3, 10, 2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawCrystal(ctx, crystal, time) {
  const pulse = 0.84 + Math.sin(time * 2.4 + crystal.phase) * 0.16;
  const size = crystal.size * pulse;
  const glow = ctx.createRadialGradient(crystal.x, crystal.y, 2, crystal.x, crystal.y, size * 3.4);
  glow.addColorStop(0, hexToRgba(crystal.glow, 0.42));
  glow.addColorStop(1, hexToRgba(crystal.glow, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(crystal.x, crystal.y, size * 3.4, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(crystal.x, crystal.y);
  const shards = [
    { x: 0, y: -size * 0.8, w: size * 0.5, h: size * 1.7, tilt: 0 },
    { x: -size * 0.62, y: -size * 0.1, w: size * 0.34, h: size * 1.15, tilt: -0.28 },
    { x: size * 0.62, y: -size * 0.16, w: size * 0.3, h: size * 0.95, tilt: 0.3 },
  ];
  for (const shard of shards) {
    ctx.save();
    ctx.translate(shard.x, shard.y);
    ctx.rotate(shard.tilt);
    ctx.beginPath();
    ctx.moveTo(0, -shard.h / 2);
    ctx.lineTo(shard.w / 2, 0);
    ctx.lineTo(0, shard.h / 2);
    ctx.lineTo(-shard.w / 2, 0);
    ctx.closePath();
    const fill = ctx.createLinearGradient(-shard.w / 2, -shard.h / 2, shard.w / 2, shard.h / 2);
    fill.addColorStop(0, crystal.glow);
    fill.addColorStop(0.55, crystal.color);
    fill.addColorStop(1, hexToRgba(crystal.color, 0.55));
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = hexToRgba(crystal.glow, 0.75);
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  if (crystal.rare) {
    ctx.strokeStyle = hexToRgba(crystal.glow, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(crystal.x, crystal.y, size * 2.6 + Math.sin(time * 2 + crystal.phase) * 2, 0, TAU);
    ctx.stroke();
  }
}

function drawRock(ctx, rock, type) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
  ctx.beginPath();
  ctx.ellipse(6, 8, rock.r * 0.95, rock.r * 0.72, 0.3, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  const count = rock.points.length;
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * TAU;
    const radius = rock.r * rock.points[index];
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius * 0.85;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const fill = ctx.createLinearGradient(-rock.r, -rock.r, rock.r, rock.r);
  fill.addColorStop(0, hexToRgba(type.decal, Math.min(1, 1.18)));
  fill.addColorStop(0.55, type.ground2);
  fill.addColorStop(1, type.ground);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = hexToRgba(type.decal, 0.8);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.beginPath();
  ctx.arc(-rock.r * 0.18, -rock.r * 0.22, rock.r * 0.52, Math.PI * 1.08, Math.PI * 1.75);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.beginPath();
  ctx.arc(rock.r * 0.22, rock.r * 0.08, rock.r * 0.18, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFxSurface(ctx, state) {
  const fx = state.fx;
  for (const particle of fx.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
  }
  ctx.globalAlpha = 1;
  for (const ring of fx.rings) {
    const progress = 1 - ring.life / ring.maxLife;
    ctx.globalAlpha = Math.max(0, 1 - progress) * 0.85;
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.width;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.maxRadius * progress, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const floater of fx.floaters) {
    ctx.globalAlpha = Math.max(0, floater.life / floater.maxLife);
    drawText(ctx, floater.text, floater.x, floater.y, 12, floater.color, 'center', 'bold', MONO);
  }
  ctx.globalAlpha = 1;
}

function drawSurface(ctx, state, camera, time) {
  const surface = state.surface;
  const type = surface.type;
  ctx.fillStyle = '#050a10';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  const shake = shakeOffset(camera, time);
  ctx.save();
  ctx.translate(FIELD.width / 2 - camera.x + shake.x, FIELD.height / 2 - camera.y + shake.y);

  const ground = ctx.createLinearGradient(0, 0, surface.width, surface.height);
  ground.addColorStop(0, type.ground);
  ground.addColorStop(0.55, type.ground2);
  ground.addColorStop(1, type.ground);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, surface.width, surface.height);

  const left = camera.x - FIELD.width / 2 - 120;
  const right = camera.x + FIELD.width / 2 + 120;
  const top = camera.y - FIELD.height / 2 - 120;
  const bottom = camera.y + FIELD.height / 2 + 120;
  const visible = (x, y, margin = 100) => x > left - margin && x < right + margin && y > top - margin && y < bottom + margin;

  for (const patch of surface.patches) {
    if (!visible(patch.x, patch.y, patch.r)) continue;
    ctx.globalAlpha = patch.alpha;
    ctx.fillStyle = patch.color;
    ctx.beginPath();
    ctx.arc(patch.x, patch.y, patch.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const crater of surface.craters) {
    if (!visible(crater.x, crater.y, crater.r)) continue;
    ctx.globalAlpha = crater.alpha;
    ctx.fillStyle = '#02060b';
    ctx.beginPath();
    ctx.arc(crater.x, crater.y, crater.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(type.decal, 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(crater.x, crater.y, crater.r, 0.4, 2.4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (const pebble of surface.pebbles) {
    if (!visible(pebble.x, pebble.y, 6)) continue;
    ctx.globalAlpha = pebble.alpha;
    ctx.fillRect(pebble.x, pebble.y, pebble.r, pebble.r);
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = 'rgba(100, 231, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, surface.width - 2, surface.height - 2);

  drawLander(ctx, surface, time);

  for (const crystal of surface.crystals) {
    if (crystal.collected || !visible(crystal.x, crystal.y, 80)) continue;
    drawCrystal(ctx, crystal, time);
  }
  for (const rock of surface.rocks) {
    if (!visible(rock.x, rock.y, rock.r + 40)) continue;
    drawRock(ctx, rock, type);
  }

  drawFxSurface(ctx, state);
  drawRover(ctx, state.rover, time);
  ctx.restore();

  const vignette = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 260, FIELD.width / 2, FIELD.height / 2, 760);
  vignette.addColorStop(0, 'rgba(3, 7, 15, 0)');
  vignette.addColorStop(1, 'rgba(3, 7, 15, 0.52)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function drawTransition(ctx, state) {
  const transition = state.transition;
  if (transition === null) return;
  const progress = Math.max(0, Math.min(1, 1 - transition.t / transition.max));
  const alpha = Math.sin(Math.PI * progress) * 0.55;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = transition.kind === 'land' ? '#64e7ff' : '#ffd36e';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.globalAlpha = 1;

  ctx.globalAlpha = Math.sin(Math.PI * progress) * 0.7;
  const label = transition.kind === 'land' ? 'TOUCHDOWN' : 'LIFT OFF';
  drawText(ctx, label, FIELD.width / 2, 388, 22, transition.kind === 'land' ? '#eaffff' : '#fff3d0', 'center', 'bold', MONO);
  ctx.globalAlpha = 1;
  for (let index = 0; index < 14; index += 1) {
    const y = ((index * 97 + progress * 620) % FIELD.height);
    const width = 40 + ((index * 53) % 150);
    ctx.globalAlpha = alpha * 0.45;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect((index * 173) % FIELD.width, y, width, 1);
  }
  ctx.globalAlpha = 1;
}

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const random = createRandom((seed ^ 0xa53c9e1) >>> 0);
  const starLayers = [
    { factor: 0.12, alpha: 0.85, stars: makeStars(random, 90, 0.5, 1.2) },
    { factor: 0.28, alpha: 0.9, stars: makeStars(random, 64, 0.7, 1.7) },
    { factor: 0.52, alpha: 0.95, stars: makeStars(random, 38, 0.9, 2.2) },
  ];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function draw(state, ui) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, FIELD.width, FIELD.height);
    ctx.clip();

    state.starLayers = starLayers;
    if (state.mode === 'surface') drawSurface(ctx, state, ui.camera, state.time);
    else drawSpace(ctx, state, ui.camera, state.time);

    drawTransition(ctx, state);
    if (ui.screen === SCREEN.PLAY) drawHud(ctx, state, state.time);
    if (ui.stationOpen) drawStation(ctx, state);
    else if (ui.mapOpen) drawGalaxyMap(ctx, state);
    else if (ui.logOpen) drawLogOverlay(ctx, state);
    if (ui.screen === SCREEN.TITLE) drawTitle(ctx, state, state.time);
    else if (ui.screen === SCREEN.OVER) drawGameOver(ctx, state);

    ctx.restore();
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize };
}
