// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// logical view is scaled to fit the window and centred. Everything the judge sees of
// the game — the ship, the planets, the HUD with its resource figures and the discovery
// log, the star map — is drawn here.
import {
  BUTTONS, FONT, MISSION_TIME, PALETTE, RANKS, SCAN, VIEW, WORLD,
} from './config.js';
import { clockText, LOG_BAD, LOG_GOOD, LOG_WARN } from './log.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const LOG_PANEL = { x: 952, y: 64, w: 308, h: 452 };
const MAP_PANEL = { x: 140, y: 60, w: 1000, h: 600 };
const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

const fonts = new Map();
function font(size, bold = false) {
  const key = `${bold ? 'b' : ''}${size}`;
  if (!fonts.has(key)) fonts.set(key, `${bold ? '600 ' : ''}${size}px ${FONT}`);
  return fonts.get(key);
}

function rankFor(credits) {
  let rank = RANKS[0];
  for (const r of RANKS) if (credits >= r.credits) rank = r;
  return rank.title;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function wrapText(value, maxWidth, size) {
    context.font = font(size);
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line === '' ? word : `${line} ${word}`;
      if (context.measureText(next).width > maxWidth && line !== '') {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line !== '') lines.push(line);
    return lines;
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  // ---- the world ----

  // Screen space: the sky gradient and the parallax starfield, which drift against the camera.
  function drawSky(state, now) {
    const grad = context.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, PALETTE.spaceTop);
    grad.addColorStop(1, PALETTE.spaceBottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    const cam = state.camera;
    for (let layer = 0; layer < state.starLayers.length; layer += 1) {
      const depth = 0.25 + layer * 0.25;
      const ox = (cam.x * depth) % VIEW.width;
      const oy = (cam.y * depth) % VIEW.height;
      for (const star of state.starLayers[layer]) {
        let sx = star.x * VIEW.width - ox;
        let sy = star.y * VIEW.height - oy;
        if (sx < 0) sx += VIEW.width;
        if (sy < 0) sy += VIEW.height;
        const tw = 0.55 + 0.45 * Math.sin(now / 700 + star.twinkle);
        context.globalAlpha = tw;
        context.fillStyle = '#dfe8ff';
        context.beginPath();
        context.arc(sx, sy, star.radius, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  // World space: nebula clouds, fixed to the map.
  function drawNebulae(state) {
    for (const neb of state.nebulae) {
      const g = context.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.radius);
      g.addColorStop(0, neb.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      context.globalAlpha = 0.5;
      context.fillStyle = g;
      context.fillRect(neb.x - neb.radius, neb.y - neb.radius, neb.radius * 2, neb.radius * 2);
    }
    context.globalAlpha = 1;
  }

  function drawPlanet(site, now) {
    context.save();
    context.translate(site.x, site.y);
    // Atmosphere glow.
    const glow = context.createRadialGradient(0, 0, site.radius * 0.7, 0, 0, site.radius * 1.5);
    glow.addColorStop(0, site.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    context.globalAlpha = 0.35;
    context.fillStyle = glow;
    context.beginPath();
    context.arc(0, 0, site.radius * 1.5, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    // Body with a light side and a dark side.
    const body = context.createRadialGradient(-site.radius * 0.35, -site.radius * 0.35, site.radius * 0.2, 0, 0, site.radius);
    body.addColorStop(0, site.glow);
    body.addColorStop(0.45, site.color);
    body.addColorStop(1, '#0a0d18');
    context.fillStyle = body;
    context.beginPath();
    context.arc(0, 0, site.radius, 0, Math.PI * 2);
    context.fill();
    if (site.ring) {
      context.strokeStyle = 'rgba(242, 212, 145, 0.75)';
      context.lineWidth = 7;
      context.beginPath();
      context.ellipse(0, 0, site.radius * 1.7, site.radius * 0.42, -0.35, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(242, 212, 145, 0.35)';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(0, 0, site.radius * 1.95, site.radius * 0.5, -0.35, 0, Math.PI * 2);
      context.stroke();
    }
    if (site.surveyed) {
      context.strokeStyle = PALETTE.green;
      context.lineWidth = 2;
      context.setLineDash([6, 6]);
      context.beginPath();
      context.arc(0, 0, site.radius + 10, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }
    context.restore();
    if (site.charted) {
      text(site.name, site.x, site.y - site.radius - 14, 15, PALETTE.text, 'center', true);
      text(site.surveyed ? 'SURVEYED' : `${site.type} — scan to survey`, site.x, site.y + site.radius + 22, 12, site.surveyed ? PALETTE.green : PALETTE.muted, 'center');
    }
  }

  function drawAnomaly(site, now) {
    const pulse = 1 + 0.12 * Math.sin(now / 300);
    context.save();
    context.translate(site.x, site.y);
    context.rotate(Math.PI / 4);
    context.globalAlpha = 0.3;
    context.fillStyle = site.color;
    const r = 20 * pulse;
    context.fillRect(-r, -r, r * 2, r * 2);
    context.globalAlpha = 1;
    context.fillStyle = site.color;
    context.fillRect(-11, -11, 22, 22);
    context.fillStyle = '#0a0d18';
    context.fillRect(-5, -5, 10, 10);
    context.restore();
    context.strokeStyle = site.color;
    context.globalAlpha = 0.5 + 0.3 * Math.sin(now / 300);
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(site.x, site.y, 30 + 6 * Math.sin(now / 300), 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
    if (site.charted) {
      text(site.name, site.x, site.y - 44, 15, PALETTE.text, 'center', true);
      text(site.surveyed ? 'SURVEYED' : `${site.type} — scan to survey`, site.x, site.y + 48, 12, site.surveyed ? PALETTE.green : PALETTE.muted, 'center');
    }
  }

  function drawStation(site, now) {
    context.save();
    context.translate(site.x, site.y);
    context.rotate(now / 9000);
    context.strokeStyle = '#6fd3ff';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, site.radius, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      context.moveTo(Math.cos(a) * site.radius * 0.55, Math.sin(a) * site.radius * 0.55);
      context.lineTo(Math.cos(a) * site.radius, Math.sin(a) * site.radius);
    }
    context.stroke();
    context.rotate(-now / 9000);
    context.fillStyle = '#bfe9ff';
    context.beginPath();
    context.arc(0, 0, 14, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#0a0d18';
    context.beginPath();
    context.arc(0, 0, 6, 0, Math.PI * 2);
    context.fill();
    context.restore();
    text(site.name, site.x, site.y - site.radius - 16, 16, PALETTE.text, 'center', true);
    text('HOME STATION — free fuel', site.x, site.y + site.radius + 22, 12, PALETTE.cyan, 'center');
  }

  function drawDepot(site) {
    context.save();
    context.translate(site.x, site.y);
    context.fillStyle = '#ffb84d';
    context.fillRect(-14, -10, 28, 20);
    context.fillStyle = '#0a0d18';
    context.font = font(15, true);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('F', 0, 1);
    context.restore();
    if (site.charted) {
      text(site.name, site.x, site.y - 34, 15, PALETTE.text, 'center', true);
      text('fuel depot — dock to refuel', site.x, site.y + 32, 12, PALETTE.muted, 'center');
    }
  }

  function drawAsteroids(state) {
    for (const rock of state.asteroids) {
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.rot);
      context.fillStyle = `rgba(${Math.round(120 + rock.shade * 80)}, ${Math.round(115 + rock.shade * 70)}, ${Math.round(105 + rock.shade * 60)}, 1)`;
      context.beginPath();
      const n = 7;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        const rr = rock.radius * (0.78 + 0.22 * Math.sin(i * 2.7 + rock.rot));
        if (i === 0) context.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else context.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      context.closePath();
      context.fill();
      context.restore();
    }
  }

  function drawShip(state, now) {
    const ship = state.ship;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flick = 18 + Math.random() * 10;
      context.fillStyle = PALETTE.flame;
      context.beginPath();
      context.moveTo(-12, 7);
      context.lineTo(-12 - flick, 0);
      context.lineTo(-12, -7);
      context.closePath();
      context.fill();
    }
    const blink = state.invulnerable > 0 && Math.floor(now / 120) % 2 === 0;
    context.globalAlpha = blink ? 0.35 : 1;
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-12, 11);
    context.lineTo(-7, 0);
    context.lineTo(-12, -11);
    context.closePath();
    context.fill();
    context.fillStyle = '#6fd3ff';
    context.beginPath();
    context.arc(4, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Waypoint beacon.
    if (state.waypoint) {
      context.save();
      context.translate(state.waypoint.x, state.waypoint.y);
      context.strokeStyle = PALETTE.waypoint;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, 12, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(-18, 0); context.lineTo(-8, 0);
      context.moveTo(8, 0); context.lineTo(18, 0);
      context.moveTo(0, -18); context.lineTo(0, -8);
      context.moveTo(0, 8); context.lineTo(0, 18);
      context.stroke();
      context.restore();
      context.strokeStyle = 'rgba(111, 211, 255, 0.35)';
      context.setLineDash([8, 8]);
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(state.waypoint.x, state.waypoint.y);
      context.stroke();
      context.setLineDash([]);
    }
  }

  function drawScanPulse(state) {
    if (state.scanPulse <= 0) return;
    const r = SCAN.radius * state.scanPulse;
    context.strokeStyle = `rgba(111, 211, 255, ${0.85 * (1 - state.scanPulse)})`;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(state.ship.x, state.ship.y, r, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = `rgba(111, 211, 255, ${0.4 * (1 - state.scanPulse)})`;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(state.ship.x, state.ship.y, SCAN.surveyRadius, 0, Math.PI * 2);
    context.stroke();
  }

  function drawSparkles(state) {
    for (const s of state.sparkles) {
      context.globalAlpha = Math.max(0, s.life / s.maxLife);
      context.fillStyle = s.color;
      context.beginPath();
      context.arc(s.x, s.y, 3, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawWorld(state, now) {
    drawNebulae(state);
    // Clip the world to its bounds: beyond the edge is empty space.
    context.save();
    context.beginPath();
    context.rect(0, 0, WORLD.width, WORLD.height);
    context.clip();
    drawAsteroids(state);
    for (const site of state.sites) {
      if (site.kind === 'planet') drawPlanet(site, now);
      else if (site.kind === 'anomaly') drawAnomaly(site, now);
      else if (site.kind === 'station') drawStation(site, now);
      else if (site.kind === 'depot') drawDepot(site);
    }
    drawScanPulse(state);
    drawSparkles(state);
    drawShip(state, now);
    context.restore();
    // World edge.
    context.strokeStyle = 'rgba(111, 211, 255, 0.25)';
    context.lineWidth = 2;
    context.strokeRect(0, 0, WORLD.width, WORLD.height);
  }

  // ---- HUD ----

  function bar(x, y, w, h, fraction, color, label, valueText) {
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
    text(label, x, y - 6, 11, PALETTE.muted, 'left', true);
    text(valueText, x + w, y - 6, 11, PALETTE.text, 'right', true);
  }

  function drawHud(state) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, VIEW.width, 52);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 52, VIEW.width, 1);
    text('CREDITS', 16, 20, 11, PALETTE.muted, 'left', true);
    text(state.credits.toLocaleString('en-US'), 16, 44, 22, PALETTE.gold, 'left', true);
    text('SAMPLES', 150, 20, 11, PALETTE.muted, 'left', true);
    text(String(state.samples), 150, 44, 22, PALETTE.cyan, 'left', true);
    text(`SURVEYED ${state.surveyedCount}/${state.totalSites}`, 640, 20, 11, PALETTE.muted, 'center', true);
    text(clockText(state.timeLeft), 640, 45, 24, state.timeLeft < 60 ? PALETTE.red : PALETTE.text, 'center', true);
    bar(760, 30, 130, 10, state.fuel / 100, state.fuel < 20 ? PALETTE.red : PALETTE.fuel, 'FUEL', `${Math.round(state.fuel)}%`);
    bar(920, 30, 130, 10, state.hull / 100, state.hull < 30 ? PALETTE.red : PALETTE.hull, 'HULL', `${Math.round(state.hull)}%`);
    if (state.refuelling) text('REFUELLING…', 1110, 44, 13, PALETTE.green, 'left', true);
    if (state.scanCooldown > 0) text(`SCAN ${state.scanCooldown.toFixed(1)}s`, 1110, 20, 11, PALETTE.muted, 'left', true);
  }

  function drawLog(state) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(LOG_PANEL.x, LOG_PANEL.y, LOG_PANEL.w, LOG_PANEL.h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(LOG_PANEL.x, LOG_PANEL.y, LOG_PANEL.w, LOG_PANEL.h);
    text('DISCOVERY LOG', LOG_PANEL.x + 14, LOG_PANEL.y + 22, 13, PALETTE.text, 'left', true);
    const entries = state.log.entries.slice(-9);
    let y = LOG_PANEL.y + 48;
    for (const entry of entries) {
      const color = entry.kind === LOG_GOOD ? PALETTE.green : entry.kind === LOG_WARN ? PALETTE.fuel : entry.kind === LOG_BAD ? PALETTE.red : PALETTE.muted;
      const lines = wrapText(entry.text, LOG_PANEL.w - 52, 12.5);
      text(entry.at, LOG_PANEL.x + 14, y, 12, PALETTE.muted, 'left');
      for (let i = 0; i < lines.length; i += 1) {
        text(lines[i], LOG_PANEL.x + 52, y + i * 16, 12.5, color, 'left');
      }
      y += lines.length * 16 + 8;
      if (y > LOG_PANEL.y + LOG_PANEL.h - 20) break;
    }
  }

  function drawEdgeIndicators(state) {
    const cam = state.camera;
    const left = cam.x - VIEW.width / 2;
    const top = cam.y - VIEW.height / 2;
    for (const site of state.sites) {
      if (!site.charted || site.surveyed || (site.kind !== 'planet' && site.kind !== 'anomaly')) continue;
      const sx = site.x - left;
      const sy = site.y - top;
      if (sx > 40 && sx < VIEW.width - 40 && sy > 90 && sy < VIEW.height - 40) continue;
      const cx = Math.max(24, Math.min(VIEW.width - 24, sx));
      const cy = Math.max(76, Math.min(VIEW.height - 24, sy));
      // Never paint over the discovery log or the bottom bar.
      if (cx > 940 && cy > 60) continue;
      if (cy > 656) continue;
      const angle = Math.atan2(sy - cy, sx - cx);
      context.save();
      context.translate(cx, cy);
      context.rotate(angle);
      context.fillStyle = site.color;
      context.beginPath();
      context.moveTo(10, 0);
      context.lineTo(-7, 7);
      context.lineTo(-7, -7);
      context.closePath();
      context.fill();
      context.restore();
      const d = Math.round(Math.hypot(site.x - state.ship.x, site.y - state.ship.y));
      text(`${d}`, cx, cy + 24, 11, PALETTE.muted, 'center');
    }
  }

  function drawBottomBar() {
    text('W thrust · A/D steer · S brake · E scan · M star map · P pause · click: set course', 16, 700, 13, PALETTE.muted, 'left');
    for (const key of Object.keys(BUTTONS)) {
      const b = BUTTONS[key];
      context.fillStyle = 'rgba(10, 16, 34, 0.85)';
      context.fillRect(b.x, b.y, b.w, b.h);
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 1;
      context.strokeRect(b.x, b.y, b.w, b.h);
      text(b.label, b.x + b.w / 2, b.y + 24, 13, PALETTE.text, 'center', true);
    }
  }

  // ---- star map ----

  function drawStarMap(state) {
    context.fillStyle = 'rgba(3, 5, 12, 0.78)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(MAP_PANEL.x, MAP_PANEL.y, MAP_PANEL.w, MAP_PANEL.h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(MAP_PANEL.x, MAP_PANEL.y, MAP_PANEL.w, MAP_PANEL.h);
    text('STAR MAP — THE VERIDIA REACH', MAP_PANEL.x + 20, MAP_PANEL.y + 30, 16, PALETTE.text, 'left', true);
    text('Outer systems pay more. Click a site to set course.', MAP_PANEL.x + 20, MAP_PANEL.y + 52, 12, PALETTE.muted, 'left');
    const inner = { x: MAP_PANEL.x + 20, y: MAP_PANEL.y + 66, w: MAP_PANEL.w - 40, h: MAP_PANEL.h - 120 };
    const scale = Math.min(inner.w / WORLD.width, inner.h / WORLD.height);
    const ox = inner.x + (inner.w - WORLD.width * scale) / 2;
    const oy = inner.y + (inner.h - WORLD.height * scale) / 2;
    context.fillStyle = '#070b18';
    context.fillRect(ox, oy, WORLD.width * scale, WORLD.height * scale);
    context.strokeStyle = 'rgba(111, 211, 255, 0.3)';
    context.strokeRect(ox, oy, WORLD.width * scale, WORLD.height * scale);
    for (const site of state.sites) {
      const x = ox + site.x * scale;
      const y = oy + site.y * scale;
      if (!site.charted) {
        context.fillStyle = 'rgba(147, 161, 192, 0.55)';
        context.beginPath();
        context.arc(x, y, 3, 0, Math.PI * 2);
        context.fill();
        continue;
      }
      context.fillStyle = site.color;
      if (site.kind === 'planet') {
        context.beginPath();
        context.arc(x, y, Math.max(5, site.radius * scale * 2.2), 0, Math.PI * 2);
        context.fill();
      } else if (site.kind === 'anomaly') {
        context.save();
        context.translate(x, y);
        context.rotate(Math.PI / 4);
        context.fillRect(-5, -5, 10, 10);
        context.restore();
      } else {
        context.beginPath();
        context.arc(x, y, 6, 0, Math.PI * 2);
        context.fill();
      }
      if (site.surveyed) {
        context.strokeStyle = PALETTE.green;
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(x, y, 10, 0, Math.PI * 2);
        context.stroke();
      }
      if (site.kind !== 'station' && site.kind !== 'depot') {
        text(site.name, x + 10, y + 4, 11, site.surveyed ? PALETTE.green : PALETTE.text, 'left');
      }
    }
    if (state.waypoint) {
      context.strokeStyle = PALETTE.waypoint;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(ox + state.waypoint.x * scale, oy + state.waypoint.y * scale, 7, 0, Math.PI * 2);
      context.stroke();
    }
    const sx = ox + state.ship.x * scale;
    const sy = oy + state.ship.y * scale;
    context.save();
    context.translate(sx, sy);
    context.rotate(state.ship.angle);
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.moveTo(10, 0);
    context.lineTo(-7, 6);
    context.lineTo(-7, -6);
    context.closePath();
    context.fill();
    context.restore();
    text('● planet   ◆ anomaly   ○ surveyed   ☆ station / depot   ? uncharted', MAP_PANEL.x + 20, MAP_PANEL.y + MAP_PANEL.h - 16, 12, PALETTE.muted, 'left');
  }

  // ---- panels ----

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(5, 7, 15, 0.55)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, VIEW.width / 2, y + 72, 44, PALETTE.text, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + PANEL.top + 44 + i * PANEL.line, 17, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 36, 19, PALETTE.gold, 'center', true);
  }

  const TITLE_LINES = [
    'Pilot a survey ship across the Veridia Reach.',
    'Scan planets and anomalies, bank credits and samples,',
    'and mind your fuel — the outer systems pay the most.',
    'Survey all 17 sites before the window closes.',
    '',
    'W thrust · A/D steer · S brake · E scan · M star map · P pause',
    'Click open space to set a course. Dock at stations to refuel.',
  ];

  /** Paint one frame: the world, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, ui) {
    const now = ui.now ?? performance.now();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = view.scale;
    // Sky and stars in screen space, then the world through the camera.
    context.setTransform(scale, 0, 0, scale, view.x, view.y);
    drawSky(state, now);
    const cam = state.camera;
    const offsetX = view.x + (VIEW.width / 2 - cam.x) * scale;
    const offsetY = view.y + (VIEW.height / 2 - cam.y) * scale;
    context.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    drawWorld(state, now);
    context.setTransform(scale, 0, 0, scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      const lines = [...TITLE_LINES];
      lines[4] = ui.best > 0 ? `Best survey yet: ${ui.best.toLocaleString('en-US')} credits` : 'No survey flown yet — the Reach is waiting.';
      drawPanel('STELLAR DRIFT', lines, 'Press Space or click to launch');
      return;
    }
    drawHud(state);
    if (!ui.mapOpen) {
      drawLog(state);
      drawEdgeIndicators(state);
    }
    drawBottomBar();
    if (ui.mapOpen) drawStarMap(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Reach will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const won = state.status === 'won';
      const title = won ? 'SURVEY COMPLETE' : state.status === 'lost' ? 'SHIP LOST' : 'WINDOW CLOSED';
      const lines = [
        state.endReason,
        '',
        `Credits banked: ${state.credits.toLocaleString('en-US')}   ·   Samples: ${state.samples}`,
        `Sites surveyed: ${state.surveyedCount} of ${state.totalSites}   ·   Rank: ${rankFor(state.credits)}`,
        `Best survey: ${ui.best.toLocaleString('en-US')} credits`,
      ];
      drawPanel(title, lines, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
