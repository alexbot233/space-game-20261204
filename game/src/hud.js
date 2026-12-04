// The heads-up display and the shared UI drawing helpers: resource bars, the always-visible mini
// discovery log, the surface map, contextual key prompts, toasts and the full log panel.
import { FIELD, FONT, MONO, PALETTE, ROVER, SHIP } from './config.js';
import { cargoCount } from './credits.js';
import { recentLog } from './discovery.js';
import { fuelRatio } from './fuel.js';
import { distanceToLander, nearestCrystal } from './rover.js';
import { maxFuel, scanCostOf, scanRangeOf } from './upgrades.js';
import { nearestPlanet, nearestStation, nearestSystem, torusDistance } from './world.js';

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawPanel(ctx, x, y, w, h, options = {}) {
  roundRect(ctx, x, y, w, h, options.radius ?? 10);
  ctx.fillStyle = options.fill ?? PALETTE.panelSoft;
  ctx.fill();
  if (options.stroke !== false) {
    ctx.strokeStyle = options.stroke ?? PALETTE.panelEdge;
    ctx.lineWidth = options.lineWidth ?? 1;
    ctx.stroke();
  }
  if (options.accent === true) {
    ctx.strokeStyle = PALETTE.accent;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(x + 14, y);
    ctx.lineTo(x + Math.min(w - 14, 110), y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

export function drawText(ctx, value, x, y, size, color, align = 'left', weight = 'normal', family = FONT) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

export function wrapText(ctx, value, maxWidth, size, weight = 'normal', family = FONT) {
  ctx.font = `${weight} ${size}px ${family}`;
  const words = String(value).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line.length === 0 ? word : `${line} ${word}`;
    if (ctx.measureText(next).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

function drawBar(ctx, x, y, w, h, ratio, color) {
  // Styled bar: dark track with subtle inner glow and segmented sheen to match the game's vector HUD.
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(4, 12, 24, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(100, 231, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const fillW = Math.max(0, w * Math.min(1, ratio));
  if (fillW > 1) {
    roundRect(ctx, x + 1, y + 1, Math.max(h - 2, fillW - 2), h - 2, (h - 2) / 2);
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, color);
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = grad;
    ctx.fill();
    // sheen
    ctx.globalAlpha = 0.25;
    roundRect(ctx, x + 2, y + 2, Math.max(0, fillW - 4), Math.max(2, (h - 2) * 0.45), 3);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // tick marks for readability
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i += 1) {
    const tx = x + (w * i) / 4;
    ctx.beginPath();
    ctx.moveTo(tx, y + 1);
    ctx.lineTo(tx, y + h - 1);
    ctx.stroke();
  }
}

function sectionLabel(ctx, text, x, y) {
  drawText(ctx, text, x, y, 10, PALETTE.muted, 'left', 'bold', MONO);
}

function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

function kindColor(kind) {
  if (kind === 'milestone') return PALETTE.gold;
  if (kind === 'anomaly') return '#ff8ad8';
  if (kind === 'mineral' || kind === 'cargo') return PALETTE.good;
  if (kind === 'trade') return PALETTE.gold;
  if (kind === 'planet') return '#ffb36b';
  if (kind === 'scan' || kind === 'system') return PALETTE.accent;
  return PALETTE.muted;
}

function currentPlace(state) {
  if (state.mode === 'surface') {
    return `${state.surface.systemName} / ${state.surface.planetName}`;
  }
  const near = nearestSystem(state, state.ship.x, state.ship.y);
  return near.system.name;
}

function navLabel(state) {
  if (state.navTarget === null) return { name: 'FREE FLIGHT', distance: '' };
  const system = state.systems[state.navTarget];
  if (system === undefined) return { name: 'FREE FLIGHT', distance: '' };
  const distance = torusDistance(state.ship.x, state.ship.y, system.x, system.y);
  return { name: system.name.toUpperCase(), distance: `${Math.round(distance)} ly` };
}

export function drawMiniLog(ctx, state) {
  const x = 970;
  const y = 88;
  const w = 292;
  const h = 300;
  drawPanel(ctx, x, y, w, h, { accent: true, fill: 'rgba(10, 19, 36, 0.88)' });
  // header strip to match HUD style
  ctx.fillStyle = 'rgba(100, 231, 255, 0.07)';
  roundRect(ctx, x + 1, y + 1, w - 2, 38, 9);
  ctx.fill();
  drawText(ctx, 'DISCOVERY LOG', x + 18, y + 26, 11, PALETTE.accent, 'left', 'bold', MONO);
  drawText(ctx, `${state.log.length} ENTRIES`, x + w - 18, y + 26, 10, PALETTE.faint, 'right', 'normal', MONO);
  ctx.strokeStyle = 'rgba(100, 231, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 40);
  ctx.lineTo(x + w - 12, y + 40);
  ctx.stroke();
  const entries = recentLog(state, 7);
  let cursor = y + 62;
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    const color = kindColor(entry.kind);
    ctx.beginPath();
    ctx.arc(x + 21, cursor - 4, 3, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    const lines = wrapText(ctx, entry.text, w - 52, 12);
    for (const line of lines) {
      if (cursor > y + h - 16) break;
      drawText(ctx, line, x + 32, cursor, 12, PALETTE.text, 'left', 'normal', FONT);
      cursor += 16;
    }
    cursor += 5;
    if (cursor > y + h - 14) break;
  }
}

function drawSurfaceMap(ctx, state) {
  const surface = state.surface;
  const x = 18;
  const y = 486;
  const w = 206;
  const h = 154;
  drawPanel(ctx, x, y, w, h, { radius: 8 });
  drawText(ctx, 'SURFACE MAP', x + 14, y + 24, 10, PALETTE.accent, 'left', 'bold', MONO);
  const innerX = x + 12;
  const innerY = y + 34;
  const innerW = w - 24;
  const innerH = h - 48;
  const scale = Math.min(innerW / surface.width, innerH / surface.height);
  const ox = innerX + (innerW - surface.width * scale) / 2;
  const oy = innerY + (innerH - surface.height * scale) / 2;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(innerX, innerY, innerW, innerH);
  for (const crystal of surface.crystals) {
    if (crystal.collected) continue;
    ctx.fillStyle = crystal.color;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(ox + crystal.x * scale - 1, oy + crystal.y * scale - 1, 2.5, 2.5);
  }
  ctx.globalAlpha = 1;
  const pad = surface.landing;
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(ox + pad.x * scale, oy + pad.y * scale, 3.2, 0, Math.PI * 2);
  ctx.fill();
  const rover = state.rover;
  ctx.fillStyle = PALETTE.white;
  ctx.beginPath();
  ctx.arc(ox + rover.x * scale, oy + rover.y * scale, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 1;
  ctx.strokeRect(innerX, innerY, innerW, innerH);
}

export function drawHud(ctx, state, time) {
  const ship = state.ship;
  const ratio = fuelRatio(state);
  const max = maxFuel(ship);

  drawPanel(ctx, 18, 14, 1244, 60, { radius: 10, accent: true });

  sectionLabel(ctx, 'FUEL', 34, 33);
  drawBar(ctx, 34, 41, 124, 11, ratio, ratio < 0.2 ? PALETTE.danger : PALETTE.fuel);
  drawText(ctx, `${Math.ceil(ship.fuel)} / ${max}`, 162, 52, 11, ratio < 0.2 ? PALETTE.danger : PALETTE.text, 'right', 'bold', MONO);

  sectionLabel(ctx, 'HULL', 196, 33);
  const hullRatio = Math.max(0, Math.min(1, ship.hull / SHIP.hull));
  drawBar(ctx, 196, 41, 124, 11, hullRatio, hullRatio < 0.3 ? PALETTE.danger : PALETTE.hull);
  drawText(ctx, `${Math.ceil(ship.hull)}%`, 324, 52, 11, PALETTE.text, 'right', 'bold', MONO);

  sectionLabel(ctx, 'CREDITS', 358, 33);
  drawText(ctx, `${Math.floor(state.credits)} CR`, 358, 55, 21, PALETTE.gold, 'left', 'bold', MONO);

  sectionLabel(ctx, state.mode === 'surface' ? 'ROVER HOLD' : 'SHIP HOLD', 536, 33);
  if (state.mode === 'surface') {
    drawText(ctx, `${state.rover.cargo.length} / ${ROVER.hold}`, 536, 55, 21, PALETTE.text, 'left', 'bold', MONO);
    drawText(ctx, `${cargoCount(state)} in ship`, 668, 55, 11, PALETTE.muted, 'right', 'normal', MONO);
  } else {
    drawText(ctx, `${cargoCount(state)} CRYSTALS`, 536, 55, 19, PALETTE.text, 'left', 'bold', MONO);
  }

  const nav = navLabel(state);
  sectionLabel(ctx, 'COURSE', 704, 33);
  drawText(ctx, nav.name, 704, 51, 12, PALETTE.accent, 'left', 'bold', MONO);
  if (nav.distance !== '') drawText(ctx, nav.distance, 704, 63, 9, PALETTE.muted, 'left', 'normal', MONO);

  sectionLabel(ctx, state.mode === 'surface' ? 'PLANET' : 'SECTOR', 892, 33);
  drawText(ctx, currentPlace(state), 892, 54, 15, PALETTE.text, 'left', 'bold', FONT);
  drawText(ctx, `${state.stats.charted}/${state.systems.length} charted  ·  ${state.stats.landed} landed`, 1234, 52, 10, PALETTE.muted, 'right', 'normal', MONO);

  drawMiniLog(ctx, state);
  if (state.mode === 'surface') drawSurfaceMap(ctx, state);

  drawContextPrompt(ctx, state);
  drawToast(ctx, state, time);
}

function promptFor(state) {
  if (state.mode === 'surface') {
    const near = distanceToLander(state);
    if (near <= ROVER.shipRange) {
      const reserve = state.surface.refuelLeft > 0 ? 'reserve ready' : 'paid refuel';
      return `E store cargo   ·   F refuel (${reserve})   ·   B launch`;
    }
    const crystal = nearestCrystal(state);
    if (crystal !== null) return `E harvest ${crystal.name}   ·   WASD drive   ·   F refuel at ship`;
    return 'WASD drive   ·   E harvest / scan   ·   F refuel at ship   ·   B launch';
  }
  const near = nearestPlanet(state, state.ship.x, state.ship.y);
  const station = nearestStation(state, state.ship.x, state.ship.y);
  const stationReady = station !== null && station.distance <= station.planet.radius + SHIP.stationRange;
  if (stationReady) return `G dock at ${station.planet.name} station   ·   E scan   ·   L land   ·   M map`;
  if (near !== null && near.distance <= near.planet.radius + SHIP.landRange) {
    return `L land on ${near.planet.name}   ·   E scan (${scanCostOf(state.ship)} fuel)   ·   G dock if near a station`;
  }
  if (near !== null && near.distance <= near.planet.radius + scanRangeOf(state.ship)) {
    return `E scan ${near.planet.name}   ·   fly closer to land   ·   M galaxy map`;
  }
  return 'WASD / Arrows thrust   ·   E scan   ·   L land   ·   G dock   ·   M map   ·   Tab log';
}

function drawContextPrompt(ctx, state) {
  const text = promptFor(state);
  ctx.font = `normal 13px ${MONO}`;
  const width = Math.min(980, Math.max(460, ctx.measureText(text).width));
  const boxWidth = Math.max(560, width + 44);
  drawPanel(ctx, (FIELD.width - boxWidth) / 2, 652, boxWidth, 42, { radius: 8, fill: 'rgba(8, 16, 29, 0.86)' });
  drawText(ctx, text, FIELD.width / 2, 679, 13, PALETTE.text, 'center', 'normal', MONO);
}

function drawToast(ctx, state, time) {
  if (state.toast === null) return;
  const toast = state.toast;
  const alpha = Math.min(1, toast.life / 0.35);
  const color = toast.tone === 'good' ? PALETTE.good
    : toast.tone === 'warn' ? PALETTE.danger
      : toast.tone === 'milestone' ? PALETTE.gold : PALETTE.accent;
  ctx.globalAlpha = alpha;
  const width = Math.min(620, Math.max(340, toast.text.length * 8.2 + 48));
  // Anchor left-of-center so the toast never overlaps the right-side discovery log panel.
  const x = Math.max(24, FIELD.width * 0.5 - width / 2 - 150);
  const y = 594;
  drawPanel(ctx, x, y, width, 38, { radius: 19, fill: 'rgba(7, 14, 28, 0.94)', stroke: color });
  // small tone pip for cohesion with HUD/log
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + 18, y + 19, 4, 0, Math.PI * 2);
  ctx.fill();
  drawText(ctx, toast.text, x + width / 2 + 6, y + 25, 14, color, 'center', 'bold', FONT);
  ctx.globalAlpha = 1;
  if (toast.tone === 'milestone') {
    ctx.globalAlpha = 0.3 + Math.sin(time * 6) * 0.12;
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1;
    roundRect(ctx, x - 4, y - 4, width + 8, 46, 23);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

export function drawLogOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(3, 8, 17, 0.86)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const x = 150;
  const y = 62;
  const w = 980;
  const h = 596;
  drawPanel(ctx, x, y, w, h, { radius: 14, fill: 'rgba(10, 20, 36, 0.97)', accent: true });
  drawText(ctx, 'DISCOVERY LOG', x + 34, y + 52, 28, PALETTE.text, 'left', 'bold', FONT);
  drawText(ctx, 'TAB / ESC — CLOSE', x + w - 34, y + 48, 11, PALETTE.muted, 'right', 'bold', MONO);
  drawText(ctx,
    `${state.stats.charted}/${state.systems.length} systems charted   ·   ${state.stats.landed} worlds landed   ·   ${state.stats.crystals} crystals found   ·   ${Object.keys(state.milestones).length} milestones`,
    x + 34, y + 82, 12, PALETTE.accent, 'left', 'normal', MONO);

  ctx.strokeStyle = 'rgba(100, 231, 255, 0.18)';
  ctx.beginPath();
  ctx.moveTo(x + 34, y + 96);
  ctx.lineTo(x + w - 34, y + 96);
  ctx.stroke();

  const entries = state.log.slice().reverse();
  let cursor = y + 126;
  if (entries.length === 0) {
    drawText(ctx, 'Nothing charted yet. Fly, scan, and land.', x + 46, cursor, 15, PALETTE.muted, 'left', 'normal', FONT);
  }
  for (const entry of entries) {
    if (cursor > y + h - 34) break;
    const color = kindColor(entry.kind);
    drawText(ctx, formatTime(entry.t), x + 38, cursor, 11, PALETTE.faint, 'left', 'normal', MONO);
    ctx.beginPath();
    ctx.arc(x + 102, cursor - 4, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    const lines = wrapText(ctx, entry.text, w - 180, 14, 'normal', FONT);
    for (const line of lines) {
      drawText(ctx, line, x + 118, cursor, 14, PALETTE.text, 'left', 'normal', FONT);
      cursor += 18;
    }
    cursor += 8;
  }
  drawText(ctx, 'MILESTONES', x + w - 290, y + 52, 10, PALETTE.gold, 'right', 'bold', MONO);
}
