// Full-screen moments: the title with its explanation of the loop, the game-over stats, the
// station dock menu and the galaxy map. They draw over the live world and own their own hit boxes.
import { FIELD, FONT, MONO, PALETTE } from './config.js';
import { cargoCount, cargoValue } from './credits.js';
import { drawPanel, drawText, roundRect, wrapText } from './hud.js';
import { refuelCost } from './fuel.js';
import { repairCost } from './ship.js';
import { upgradeRows } from './upgrades.js';
import { milestoneCount, recentLog } from './discovery.js';
import { nearestSystem } from './world.js';

export const SCREEN = { TITLE: 'title', PLAY: 'play', OVER: 'over' };

function drawSpaced(ctx, text, x, y, size, color, spacing) {
  ctx.font = `bold ${size}px ${FONT}`;
  const widths = Array.from(text, (char) => ctx.measureText(char).width);
  const total = widths.reduce((sum, width) => sum + width, 0) + spacing * (text.length - 1);
  let cursor = x - total / 2;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (let index = 0; index < text.length; index += 1) {
    ctx.fillText(text[index], cursor, y);
    cursor += widths[index] + spacing;
  }
}

function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

export function drawTitle(ctx, state, time) {
  const vignette = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 120, FIELD.width / 2, FIELD.height / 2, 760);
  vignette.addColorStop(0, 'rgba(3, 7, 15, 0.30)');
  vignette.addColorStop(0.62, 'rgba(3, 7, 15, 0.66)');
  vignette.addColorStop(1, 'rgba(3, 7, 15, 0.90)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  ctx.globalAlpha = 0.35 + Math.sin(time * 1.4) * 0.08;
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(390, 126);
  ctx.lineTo(890, 126);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.shadowColor = 'rgba(100, 231, 255, 0.65)';
  ctx.shadowBlur = 26;
  drawSpaced(ctx, 'STELLAR DRIFT', FIELD.width / 2, 184, 76, PALETTE.text, 7);
  ctx.shadowBlur = 0;
  drawText(ctx, 'A quiet voyage through the Vela Expanse', FIELD.width / 2, 216, 15, PALETTE.accent, 'center', 'normal', MONO);

  drawPanel(ctx, 206, 252, 868, 306, { radius: 14, fill: 'rgba(8, 17, 31, 0.90)', accent: true });

  drawText(ctx, 'THE LOOP', 246, 286, 11, PALETTE.accent, 'left', 'bold', MONO);
  const loop = 'Pilot between seven systems. Scan worlds for minerals, land, and drive the rover to harvest crystal deposits. Sell cargo at a station to refuel, repair, and buy a bigger tank, a faster engine or a deeper scanner. Fuel is life: drift too long with an empty tank and the voyage ends.';
  let cursor = 312;
  for (const line of wrapText(ctx, loop, 350, 14)) {
    drawText(ctx, line, 246, cursor, 14, PALETTE.text, 'left', 'normal', FONT);
    cursor += 20;
  }

  drawText(ctx, 'CONTROLS', 646, 286, 11, PALETTE.accent, 'left', 'bold', MONO);
  const controls = [
    ['WASD / ARROWS', 'thrust ship · drive rover'],
    ['E', 'scan planet · harvest · store'],
    ['L / G', 'land · dock at a station'],
    ['M / TAB', 'galaxy map · discovery log'],
    ['F / B', 'refuel at lander · launch'],
    ['SPACE', 'start · restart'],
  ];
  let row = 316;
  for (const [key, meaning] of controls) {
    drawText(ctx, key, 646, row, 12, PALETTE.gold, 'left', 'bold', MONO);
    drawText(ctx, meaning, 770, row, 13, PALETTE.muted, 'left', 'normal', FONT);
    row += 27;
  }

  if ((state.best ?? 0) > 0) {
    drawText(ctx, `BEST HAUL  ${state.best} CR`, 1034, 286, 11, PALETTE.gold, 'right', 'bold', MONO);
  }

  const pulse = 0.62 + Math.sin(time * 3.4) * 0.24;
  ctx.globalAlpha = pulse;
  drawText(ctx, 'PRESS SPACE OR CLICK TO LAUNCH', FIELD.width / 2, 620, 18, PALETTE.gold, 'center', 'bold', MONO);
  ctx.globalAlpha = 1;
  drawText(ctx, 'an original game · keyboard + mouse · no network', FIELD.width / 2, 672, 10, PALETTE.faint, 'center', 'normal', MONO);
}

export function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(3, 7, 15, 0.80)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const over = state.over ?? { title: 'SIGNAL LOST', cause: 'The voyage ended.' };
  const x = 250;
  const y = 88;
  const w = 780;
  const h = 548;
  drawPanel(ctx, x, y, w, h, { radius: 16, fill: 'rgba(8, 16, 30, 0.96)', accent: true });

  drawText(ctx, over.title, FIELD.width / 2, y + 78, 54, PALETTE.danger, 'center', 'bold', FONT);
  drawText(ctx, over.cause, FIELD.width / 2, y + 108, 14, PALETTE.muted, 'center', 'normal', MONO);

  const stats = [
    ['SYSTEMS CHARTED', `${state.stats.charted} / ${state.systems.length}`],
    ['WORLDS LANDED', `${state.stats.landed}`],
    ['CRYSTALS FOUND', `${state.stats.crystals}`],
    ['MILESTONES', `${milestoneCount(state)}`],
    ['CREDITS', `${Math.floor(state.credits)} CR`],
    ['BEST HAUL', `${state.best ?? Math.floor(state.credits)} CR`],
    ['VOYAGE TIME', formatTime(state.time)],
    ['DISCOVERIES LOGGED', `${state.log.length}`],
  ];
  for (let index = 0; index < stats.length; index += 1) {
    const column = index % 2;
    const line = Math.floor(index / 2);
    const sx = x + 84 + column * 330;
    const sy = y + 164 + line * 58;
    drawText(ctx, stats[index][0], sx, sy, 10, PALETTE.muted, 'left', 'bold', MONO);
    drawText(ctx, stats[index][1], sx, sy + 25, 22, PALETTE.text, 'left', 'bold', MONO);
  }

  ctx.strokeStyle = 'rgba(100, 231, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(x + 70, y + 408);
  ctx.lineTo(x + w - 70, y + 408);
  ctx.stroke();
  drawText(ctx, 'LAST DISCOVERIES', x + 84, y + 424, 10, PALETTE.accent, 'left', 'bold', MONO);
  const recent = recentLog(state, 3);
  let cursor = y + 448;
  if (recent.length === 0) {
    drawText(ctx, 'No discoveries recorded.', x + 84, cursor, 14, PALETTE.muted, 'left', 'normal', FONT);
  }
  for (const entry of recent) {
    ctx.beginPath();
    ctx.arc(x + 88, cursor - 4, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = entry.kind === 'milestone' || entry.kind === 'anomaly' ? PALETTE.gold : PALETTE.accent;
    ctx.fill();
    const lines = wrapText(ctx, entry.text, w - 190, 13, 'normal', FONT);
    drawText(ctx, lines[0], x + 100, cursor, 13, PALETTE.text, 'left', 'normal', FONT);
    cursor += 19;
  }

  drawText(ctx, 'PRESS SPACE OR CLICK TO DRIFT AGAIN', FIELD.width / 2, y + h + 28, 16, PALETTE.gold, 'center', 'bold', MONO);
}

function isInside(button, x, y) {
  return x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h;
}

/** The six dock actions, with live prices and affordability. Used for both drawing and clicks. */
export function stationButtons(state) {
  const rows = upgradeRows(state);
  const refuel = refuelCost(state);
  const repair = repairCost(state);
  const cargo = cargoCount(state);
  const buttons = [
    {
      id: 'sell',
      key: '1',
      title: 'SELL ALL CARGO',
      detail: cargo === 0 ? 'hold empty' : `${cargo} crystal${cargo === 1 ? '' : 's'} · ${cargoValue(state)} cr`,
      cost: cargo === 0 ? null : `+${cargoValue(state)} CR`,
      enabled: cargo > 0,
    },
    {
      id: 'refuel',
      key: '2',
      title: 'REFUEL TANK',
      detail: refuel === 0 ? 'tank already full' : 'filled to capacity',
      cost: refuel === 0 ? null : `${refuel} CR`,
      enabled: refuel > 0,
    },
    {
      id: 'repair',
      key: '3',
      title: 'REPAIR HULL',
      detail: repair === 0 ? 'hull already sound' : 'restored to 100%',
      cost: repair === 0 ? null : `${repair} CR`,
      enabled: repair > 0,
    },
  ];
  rows.forEach((row, index) => {
    buttons.push({
      id: row.id,
      key: String(index + 4),
      title: row.name.toUpperCase(),
      detail: row.maxed ? 'fully upgraded' : `${row.desc} · Mk ${row.level + 2}`,
      cost: row.maxed ? null : `${row.cost} CR`,
      enabled: !row.maxed,
    });
  });
  return buttons.map((button, index) => ({
    ...button,
    x: 222,
    y: 238 + index * 56,
    w: 836,
    h: 48,
  }));
}

export function stationHit(state, x, y) {
  for (const button of stationButtons(state)) if (isInside(button, x, y)) return button;
  return null;
}

export function drawStation(ctx, state) {
  ctx.fillStyle = 'rgba(3, 7, 15, 0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const x = 174;
  const y = 62;
  const w = 932;
  const h = 596;
  drawPanel(ctx, x, y, w, h, { radius: 16, fill: 'rgba(8, 17, 31, 0.97)', accent: true });
  // Subtle top glow to match HUD/log art style.
  const glow = ctx.createLinearGradient(x, y, x, y + 90);
  glow.addColorStop(0, 'rgba(100, 231, 255, 0.08)');
  glow.addColorStop(1, 'rgba(100, 231, 255, 0)');
  ctx.fillStyle = glow;
  roundRect(ctx, x + 2, y + 2, w - 4, 88, 14);
  ctx.fill();
  const dock = state.docked;
  drawText(ctx, 'DOCKED', x + 34, y + 38, 11, PALETTE.accent, 'left', 'bold', MONO);
  drawText(ctx, `${dock.planetName.toUpperCase()} STATION`, x + 34, y + 72, 30, PALETTE.text, 'left', 'bold', FONT);
  drawText(ctx, dock.systemName, x + 34, y + 96, 12, PALETTE.muted, 'left', 'normal', MONO);
  drawText(ctx, `${Math.floor(state.credits)} CR`, x + w - 34, y + 70, 28, PALETTE.gold, 'right', 'bold', MONO);
  drawText(ctx, `HOLD ${cargoCount(state)} · ${cargoValue(state)} CR`, x + w - 34, y + 94, 11, PALETTE.muted, 'right', 'normal', MONO);

  drawText(ctx, 'SERVICES', x + 34, y + 146, 10, PALETTE.faint, 'left', 'bold', MONO);
  drawText(ctx, '↑ ↓ 1–6  ·  CLICK  ·  G / ESC TO UNDOCK', x + w - 34, y + 146, 10, PALETTE.faint, 'right', 'bold', MONO);

  const mouse = state.uiMouse ?? { x: -1, y: -1 };
  for (const button of stationButtons(state)) {
    const hover = isInside(button, mouse.x, mouse.y);
    const fill = button.enabled
      ? (hover ? 'rgba(100, 231, 255, 0.14)' : 'rgba(20, 36, 56, 0.70)')
      : 'rgba(20, 30, 44, 0.36)';
    drawPanel(ctx, button.x, button.y, button.w, button.h, {
      radius: 8,
      fill,
      stroke: hover && button.enabled ? PALETTE.accent : 'rgba(54, 84, 112, 0.55)',
    });
    const tint = button.enabled ? PALETTE.text : PALETTE.faint;
    drawText(ctx, button.key, button.x + 20, button.y + 29, 13, button.enabled ? PALETTE.gold : PALETTE.faint, 'left', 'bold', MONO);
    drawText(ctx, button.title, button.x + 54, button.y + 22, 14, tint, 'left', 'bold', FONT);
    drawText(ctx, button.detail, button.x + 54, button.y + 39, 11, PALETTE.muted, 'left', 'normal', MONO);
    if (button.cost !== null) {
      const good = button.cost.startsWith('+');
      drawText(ctx, button.cost, button.x + button.w - 22, button.y + 31, 14, good ? PALETTE.good : button.enabled ? PALETTE.gold : PALETTE.faint, 'right', 'bold', MONO);
    }
  }

  drawText(ctx, 'Upgrades improve every ship in the fleet. Undock with G.', FIELD.width / 2, y + h - 22, 11, PALETTE.muted, 'center', 'normal', MONO);
}

function mapTransform(state) {
  const rect = { x: 128, y: 122, w: 1024, h: 474 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const system of state.systems) {
    minX = Math.min(minX, system.x);
    maxX = Math.max(maxX, system.x);
    minY = Math.min(minY, system.y);
    maxY = Math.max(maxY, system.y);
  }
  const pad = 250;
  minX -= pad;
  maxX += pad;
  minY -= pad;
  maxY += pad;
  const scale = Math.min(rect.w / (maxX - minX), rect.h / (maxY - minY));
  return {
    rect,
    scale,
    ox: rect.x + (rect.w - (maxX - minX) * scale) / 2 - minX * scale,
    oy: rect.y + (rect.h - (maxY - minY) * scale) / 2 - minY * scale,
    toMap(x, y) {
      return { x: this.ox + x * this.scale, y: this.oy + y * this.scale };
    },
  };
}

export function galaxyMapHit(state, x, y) {
  const map = mapTransform(state);
  if (x < map.rect.x || x > map.rect.x + map.rect.w || y < map.rect.y || y > map.rect.y + map.rect.h) return null;
  let best = null;
  let bestDistance = 34;
  for (const system of state.systems) {
    const point = map.toMap(system.x, system.y);
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < bestDistance) {
      best = system;
      bestDistance = distance;
    }
  }
  return best;
}

export function drawGalaxyMap(ctx, state) {
  ctx.fillStyle = 'rgba(3, 7, 15, 0.86)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const x = 80;
  const y = 46;
  const w = 1120;
  const h = 628;
  drawPanel(ctx, x, y, w, h, { radius: 16, fill: 'rgba(8, 17, 31, 0.97)', accent: true });
  drawText(ctx, 'GALAXY MAP', x + 34, y + 48, 26, PALETTE.text, 'left', 'bold', FONT);
  drawText(ctx, 'M / ESC — CLOSE', x + w - 34, y + 44, 11, PALETTE.muted, 'right', 'bold', MONO);
  drawText(ctx, 'CLICK A SYSTEM TO PLOT A COURSE', x + 34, y + 70, 10, PALETTE.accent, 'left', 'bold', MONO);

  const map = mapTransform(state);
  for (let gx = map.rect.x; gx <= map.rect.x + map.rect.w + 1; gx += 64) {
    ctx.strokeStyle = 'rgba(72, 116, 150, 0.10)';
    ctx.beginPath();
    ctx.moveTo(gx, map.rect.y);
    ctx.lineTo(gx, map.rect.y + map.rect.h);
    ctx.stroke();
  }
  for (let gy = map.rect.y; gy <= map.rect.y + map.rect.h + 1; gy += 64) {
    ctx.strokeStyle = 'rgba(72, 116, 150, 0.10)';
    ctx.beginPath();
    ctx.moveTo(map.rect.x, gy);
    ctx.lineTo(map.rect.x + map.rect.w, gy);
    ctx.stroke();
  }

  const near = state.mode === 'space' ? state.ship : null;
  if (state.navTarget !== null && near !== null) {
    const target = state.systems[state.navTarget];
    const a = map.toMap(near.x, near.y);
    const b = map.toMap(target.x, target.y);
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = 'rgba(255, 211, 110, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const current = nearestSystem(state, state.ship.x, state.ship.y).system;
  for (const system of state.systems) {
    const point = map.toMap(system.x, system.y);
    const target = state.navTarget === system.id;
    ctx.beginPath();
    ctx.arc(point.x, point.y, system.charted ? 8 : 6, 0, Math.PI * 2);
    ctx.fillStyle = system.charted ? system.star : 'rgba(10, 20, 34, 0.9)';
    ctx.fill();
    ctx.strokeStyle = target ? PALETTE.gold : system.charted ? 'rgba(255,255,255,0.55)' : PALETTE.faint;
    ctx.lineWidth = target ? 2.5 : 1.2;
    ctx.stroke();
    if (target) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 16, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 211, 110, 0.5)';
      ctx.stroke();
    }
    if (system.charted) {
      for (let index = 0; index < system.planets.length; index += 1) {
        const angle = (index / system.planets.length) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(point.x + Math.cos(angle) * 18, point.y + Math.sin(angle) * 18, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = system.planets[index].station ? PALETTE.gold : 'rgba(255,255,255,0.6)';
        ctx.fill();
      }
      drawText(ctx, system.name.toUpperCase(), point.x, point.y + 32, 11, PALETTE.text, 'center', 'bold', MONO);
      drawText(ctx, `${system.planets.length} worlds`, point.x, point.y + 45, 9, PALETTE.muted, 'center', 'normal', MONO);
    } else {
      drawText(ctx, 'UNCHARTED', point.x, point.y + 30, 9, PALETTE.faint, 'center', 'bold', MONO);
    }
    if (current !== null && system === current) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 24, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(100, 231, 255, 0.35)';
      ctx.stroke();
    }
  }

  if (state.mode === 'space') {
    const point = map.toMap(state.ship.x, state.ship.y);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(state.ship.angle);
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, 5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawText(ctx, '● CHARTED', x + 36, y + h - 38, 10, PALETTE.accent, 'left', 'bold', MONO);
  drawText(ctx, '○ UNCHARTED', x + 150, y + h - 38, 10, PALETTE.faint, 'left', 'bold', MONO);
  drawText(ctx, '◆ STATION', x + 284, y + h - 38, 10, PALETTE.gold, 'left', 'bold', MONO);
  drawText(ctx, 'Your course is drawn as a dashed gold line on the star map.', x + w - 36, y + h - 38, 10, PALETTE.muted, 'right', 'normal', MONO);
}
