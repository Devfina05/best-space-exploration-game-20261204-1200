// Everything the player sees, drawn on one canvas: the star map, the
// planets, the skiff, the HUD with its resource figures, the discovery
// log, and the title and end screens. No images — every planet, star and
// the ship are drawn from code.

import { CONFIG } from './config.js';
import { distance, missionClock } from './world.js';

const VIEW_W = CONFIG.view.width;
const VIEW_H = CONFIG.view.height;
const LOG_W = 296;
const HUD_H = 56;

// Camera: follows the ship, clamped to the map.
export function cameraFor(world) {
  const playW = VIEW_W - LOG_W;
  const cx = Math.max(playW / 2, Math.min(CONFIG.worldWidth - playW / 2, world.ship.x));
  const cy = Math.max(VIEW_H / 2, Math.min(CONFIG.worldHeight - VIEW_H / 2, world.ship.y));
  return { x: cx - playW / 2, y: cy - VIEW_H / 2 };
}

// World -> screen coordinates.
export function toScreen(camera, wx, wy) {
  return { x: wx - camera.x, y: wy - camera.y };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStars(ctx, world, camera, time) {
  for (const star of world.stars) {
    const sx = star.x - camera.x * star.depth;
    const sy = star.y - camera.y * star.depth;
    if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.4 + star.twinkle);
    ctx.globalAlpha = tw;
    ctx.fillStyle = star.color;
    ctx.beginPath();
    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawNebulae(ctx, world, camera) {
  for (const n of world.nebulae) {
    const sx = n.x - camera.x * 0.5;
    const sy = n.y - camera.y * 0.5;
    if (sx < -n.r || sx > VIEW_W + n.r || sy < -n.r || sy > VIEW_H + n.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = n.alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSite(ctx, site, sx, sy, time, hovered) {
  // Soft glow.
  const glow = ctx.createRadialGradient(sx, sy, site.radius * 0.6, sx, sy, site.radius * 2.1);
  glow.addColorStop(0, site.color + '33');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, site.radius * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Ring, where the world has one.
  if (site.hasRing) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(site.ringTilt);
    ctx.strokeStyle = site.ring;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, site.radius * 1.7, site.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Body: shaded sphere with craters.
  const g = ctx.createRadialGradient(
    sx - site.radius * 0.35, sy - site.radius * 0.4, site.radius * 0.1,
    sx, sy, site.radius,
  );
  g.addColorStop(0, lighten(site.color, 0.45));
  g.addColorStop(0.55, site.color);
  g.addColorStop(1, darken(site.color, 0.55));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, site.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (const c of site.craters) {
    ctx.beginPath();
    ctx.arc(sx + c.dx * site.radius, sy + c.dy * site.radius, c.r * site.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Station: docking arms instead of a plain disc.
  if (site.kind === 'station') {
    ctx.strokeStyle = '#f5d78a';
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + time * 0.05;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * site.radius * 0.7, sy + Math.sin(a) * site.radius * 0.7);
      ctx.lineTo(sx + Math.cos(a) * site.radius * 1.35, sy + Math.sin(a) * site.radius * 1.35);
      ctx.stroke();
    }
  }

  // Surveyed: a small check badge. Unsurveyed: a pulsing marker.
  if (site.surveyed) {
    ctx.fillStyle = '#7ee2a0';
    ctx.beginPath();
    ctx.arc(sx + site.radius * 0.75, sy - site.radius * 0.75, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0b1c12';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx + site.radius * 0.75 - 5, sy - site.radius * 0.75);
    ctx.lineTo(sx + site.radius * 0.75 - 1, sy - site.radius * 0.75 + 4);
    ctx.lineTo(sx + site.radius * 0.75 + 6, sy - site.radius * 0.75 - 5);
    ctx.stroke();
  } else if (site.id !== 'gate') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
    ctx.strokeStyle = `rgba(255, 214, 120, ${0.35 + 0.45 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, site.radius + 10 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Name label, and hover hint.
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = hovered ? '#ffe9a8' : '#dfe9f5';
  ctx.fillText(site.name.toUpperCase(), sx, sy + site.radius + 20);
  if (site.surveyed) {
    ctx.fillStyle = '#7ee2a0';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('SURVEYED', sx, sy + site.radius + 36);
  } else if (hovered && site.id !== 'gate') {
    ctx.fillStyle = '#ffd678';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('Click to set course · E to scan in range', sx, sy + site.radius + 36);
  }
}

// Hex colour lightened/darkened toward white/black by `amount` (0..1).
function shade(hex, amount, towardWhite) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (c) => Math.round(towardWhite ? c + (255 - c) * amount : c * (1 - amount));
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}
function lighten(hex, amount) { return shade(hex, amount, true); }
function darken(hex, amount) { return shade(hex, amount, false); }

function drawShip(ctx, world, sx, sy, time) {
  const ship = world.ship;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Engine flame while thrusting.
  if (ship.thrusting) {
    const flick = 14 + Math.sin(time * 40) * 5;
    const g = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
    g.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
    g.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept survey skiff, teal with a warm stripe.
  ctx.fillStyle = '#9fd8e8';
  ctx.strokeStyle = '#2c6b7a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-2, -4);
  ctx.lineTo(-2, 4);
  ctx.closePath();
  ctx.fill();
  // Cockpit.
  ctx.fillStyle = '#12303c';
  ctx.beginPath();
  ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Docked ring.
  if (ship.docked) {
    ctx.strokeStyle = 'rgba(126, 226, 160, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawParticles(ctx, particles, camera) {
  for (const p of particles) {
    const s = toScreen(camera, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawNavLine(ctx, world, camera) {
  if (!world.navTarget) return;
  const target = world.sites.find((s) => s.id === world.navTarget);
  if (!target) return;
  const a = toScreen(camera, world.ship.x, world.ship.y);
  const b = toScreen(camera, target.x, target.y);
  ctx.strokeStyle = 'rgba(255, 214, 120, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const d = Math.round(distance(world.ship.x, world.ship.y, target.x, target.y));
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd678';
  ctx.fillText(`${target.name} · ${d} u`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 10);
}

function drawScan(ctx, world, camera, time) {
  // Scan progress ring around the nearest in-range site.
  for (const site of world.sites) {
    if (site.scanProgress > 0 && !site.surveyed) {
      const s = toScreen(camera, site.x, site.y);
      ctx.strokeStyle = '#7ee2a0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, site.radius + 18, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
      ctx.stroke();
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7ee2a0';
      ctx.fillText(`SCANNING ${Math.round(site.scanProgress * 100)}%`, s.x, s.y - site.radius - 26);
    }
  }
  // The pulse that blooms out of a fresh discovery.
  if (world.scanPulse > 0 && world.scanPulseSite) {
    const s = toScreen(camera, world.scanPulseSite.x, world.scanPulseSite.y);
    const p = 1 - world.scanPulse;
    ctx.strokeStyle = `rgba(126, 226, 160, ${world.scanPulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, world.scanPulseSite.radius + p * 130, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawHud(ctx, world) {
  ctx.fillStyle = 'rgba(8, 16, 28, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.strokeStyle = 'rgba(159, 216, 232, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, HUD_H + 0.5);
  ctx.lineTo(VIEW_W, HUD_H + 0.5);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9fd8e8';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('MERIDIAN DRIFT', 16, HUD_H / 2 - 1);
  ctx.fillStyle = '#7c93a8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('SURVEY OF THE KESTREL REACH', 16, HUD_H / 2 + 15);

  // Fuel gauge.
  const fx = 250;
  ctx.fillStyle = '#7c93a8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('FUEL', fx, 16);
  ctx.fillStyle = '#1b2f42';
  roundRect(ctx, fx, 24, 150, 12, 6);
  ctx.fill();
  const fuelFrac = world.ship.fuel / CONFIG.ship.fuelMax;
  ctx.fillStyle = fuelFrac < 0.25 ? '#e0643a' : '#e8b64c';
  if (fuelFrac > 0) {
    roundRect(ctx, fx, 24, 150 * fuelFrac, 12, 6);
    ctx.fill();
  }
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`${Math.round(world.ship.fuel)}`, fx + 158, 30);

  // Resource figures: helion hauled and sites surveyed.
  const hx = 470;
  ctx.fillStyle = '#7c93a8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('HELION', hx, 16);
  ctx.fillStyle = '#ffd678';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`${world.helion}`, hx, 36);

  const rx = 580;
  ctx.fillStyle = '#7c93a8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('SITES SURVEYED', rx, 16);
  ctx.fillStyle = world.surveyedCount === CONFIG.mission.sitesToSurvey ? '#7ee2a0' : '#dfe9f5';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`${world.surveyedCount} / ${CONFIG.mission.sitesToSurvey}`, rx, 36);

  // Mission clock and score, right-aligned before the log panel.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7c93a8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('MISSION CLOCK', VIEW_W - LOG_W - 16, 16);
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(missionClock(world.missionTime), VIEW_W - LOG_W - 16, 36);
}

function drawLogPanel(ctx, log) {
  const x = VIEW_W - LOG_W;
  ctx.fillStyle = 'rgba(8, 16, 28, 0.88)';
  ctx.fillRect(x, 0, LOG_W, VIEW_H);
  ctx.strokeStyle = 'rgba(159, 216, 232, 0.25)';
  ctx.beginPath();
  ctx.moveTo(x + 0.5, 0);
  ctx.lineTo(x + 0.5, VIEW_H);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9fd8e8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('SHIP’S LOG', x + 16, 28);
  ctx.fillStyle = '#7c93a8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('Findings, newest first', x + 16, 48);

  const colors = { info: '#dfe9f5', find: '#7ee2a0', warn: '#e0643a', good: '#ffd678' };
  let y = 74;
  for (const entry of log.entries.slice(0, 12)) {
    if (y > VIEW_H - 130) break;
    ctx.fillStyle = '#7c93a8';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillText(entry.time, x + 16, y);
    y += 15;
    ctx.fillStyle = colors[entry.kind] || colors.info;
    ctx.font = '12px system-ui, sans-serif';
    const words = entry.text.split(' ');
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > LOG_W - 32 && line) {
        ctx.fillText(line, x + 16, y);
        y += 16;
        line = word;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x + 16, y);
      y += 16;
    }
    y += 12;
  }

  // Controls reminder at the foot of the panel.
  ctx.fillStyle = '#7c93a8';
  ctx.font = '11px system-ui, sans-serif';
  const help = [
    'W / ↑  thrust      A D  steer',
    'Click a planet  set course',
    'Hold E  scan in range',
    'Space  brake      R  restart',
    'M  mute',
  ];
  let hy = VIEW_H - help.length * 18 - 14;
  for (const line of help) {
    ctx.fillText(line, x + 16, hy);
    hy += 18;
  }
}

function drawMinimap(ctx, world) {
  const w = 190;
  const h = 126;
  const x = 16;
  const y = VIEW_H - h - 16;
  ctx.fillStyle = 'rgba(8, 16, 28, 0.8)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(159, 216, 232, 0.35)';
  ctx.stroke();
  const sx = (wx) => x + (wx / CONFIG.worldWidth) * w;
  const sy = (wy) => y + (wy / CONFIG.worldHeight) * h;
  for (const site of world.sites) {
    ctx.fillStyle = site.surveyed ? '#7ee2a0' : site.color;
    ctx.beginPath();
    ctx.arc(sx(site.x), sy(site.y), site.id === 'gate' ? 4 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(world.ship.x), sy(world.ship.y), 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sx(world.ship.x), sy(world.ship.y), 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#7c93a8';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DRIFT MAP', x + 8, y + 13);
}

function drawOverlay(ctx, world, log) {
  if (world.status === 'title') {
    ctx.fillStyle = 'rgba(4, 9, 17, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fd8e8';
    ctx.font = '700 54px system-ui, sans-serif';
    ctx.fillText('MERIDIAN DRIFT', VIEW_W / 2, 250);
    ctx.fillStyle = '#ffd678';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText('A survey of the Kestrel Reach', VIEW_W / 2, 292);
    ctx.fillStyle = '#dfe9f5';
    ctx.font = '15px/1.7 system-ui, sans-serif';
    const lines = [
      'Pilot the survey skiff Kestrel across a star map of six worlds.',
      'Thrust with W, steer with A and D, or click a planet to set a course.',
      'Hold E in range to scan a site. Dock at Meridian Gate to refuel.',
      'Survey all six sites before your fuel — or your nerve — runs out.',
    ];
    let y = 350;
    for (const line of lines) {
      ctx.fillText(line, VIEW_W / 2, y);
      y += 28;
    }
    ctx.fillStyle = '#7ee2a0';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to launch', VIEW_W / 2, 510);
    return;
  }

  if (world.status === 'complete' || world.status === 'stranded') {
    ctx.fillStyle = 'rgba(4, 9, 17, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    const done = world.status === 'complete';
    ctx.fillStyle = done ? '#7ee2a0' : '#e0643a';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText(done ? 'SURVEY COMPLETE' : 'STRANDED', VIEW_W / 2, 240);
    ctx.fillStyle = '#dfe9f5';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(world.endReason || '', VIEW_W / 2, 284);
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffd678';
    ctx.fillText(
      `Helion ${world.helion}  ·  Sites ${world.surveyedCount} / ${CONFIG.mission.sitesToSurvey}  ·  Score ${world.score}`,
      VIEW_W / 2,
      340,
    );
    ctx.fillStyle = '#9fd8e8';
    ctx.font = '15px system-ui, sans-serif';
    // Findings, wrapped to the play area so they never run under the log.
    const maxW = VIEW_W - LOG_W - 120;
    const best = log.entries.filter((e) => e.kind === 'find').slice(0, 3);
    let y = 396;
    for (const entry of best) {
      const words = `✦ ${entry.text}`.split(' ');
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxW && line) {
          ctx.fillText(line, VIEW_W / 2 - LOG_W / 2, y);
          y += 24;
          line = word;
        } else {
          line = test;
        }
      }
      if (line) {
        ctx.fillText(line, VIEW_W / 2 - LOG_W / 2, y);
        y += 24;
      }
      y += 6;
    }
    ctx.fillStyle = '#7ee2a0';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('Press R to fly the survey again', VIEW_W / 2, 560);
  }
}

// The hovered site under the mouse, for labels and click-to-course.
export function hoveredSite(world, input, camera) {
  if (input.mouse.x > VIEW_W - LOG_W) return null;
  for (const site of world.sites) {
    const s = toScreen(camera, site.x, site.y);
    if (Math.hypot(input.mouse.x - s.x, input.mouse.y - s.y) <= site.radius + 14) return site;
  }
  return null;
}

// One full frame. `view` carries the canvas context and transient fx.
export function render(ctx, world, log, input, particles, time) {
  const camera = cameraFor(world);
  const hover = hoveredSite(world, input, camera);

  ctx.fillStyle = '#050a13';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawNebulae(ctx, world, camera);
  drawStars(ctx, world, camera, time);

  // Debris, drifting.
  for (const d of world.debris) {
    const s = toScreen(camera, d.x, d.y);
    if (s.x < -6 || s.x > VIEW_W + 6 || s.y < -6 || s.y > VIEW_H + 6) continue;
    ctx.fillStyle = 'rgba(160, 180, 200, 0.5)';
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(d.angle);
    ctx.fillRect(-d.r, -d.r / 3, d.r * 2, (d.r * 2) / 3);
    ctx.restore();
  }

  for (const site of world.sites) {
    const s = toScreen(camera, site.x, site.y);
    if (s.x < -160 || s.x > VIEW_W + 160 || s.y < -160 || s.y > VIEW_H + 160) continue;
    drawSite(ctx, site, s.x, s.y, time, hover === site);
  }

  drawNavLine(ctx, world, camera);
  drawScan(ctx, world, camera, time);
  const shipScreen = toScreen(camera, world.ship.x, world.ship.y);
  drawParticles(ctx, particles, camera);
  drawShip(ctx, world, shipScreen.x, shipScreen.y, time);

  drawMinimap(ctx, world);
  drawHud(ctx, world);
  drawLogPanel(ctx, log);
  drawOverlay(ctx, world, log);

  return hover;
}
