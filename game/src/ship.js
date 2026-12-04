// The skiff Kestrel: thrust, drift, autopilot, scanning and docking.
// One step advances the ship a fixed slice of time; the loop calls it
// sixty times a second, and the screenshot driver calls it in a tight
// loop to fast-forward real play.

import { CONFIG } from './config.js';
import { distance, nearestSite } from './world.js';

// Keep an angle in (-PI, PI].
export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle <= -Math.PI) angle += Math.PI * 2;
  return angle;
}

// Steer the ship one step. `controls` comes from input.js; `world` is the
// mission state. Returns events the main loop turns into log lines and
// sounds: docked, undocked, fuelLow, stranded, arrived.
export function stepShip(world, controls, dt) {
  const ship = world.ship;
  const cfg = CONFIG.ship;
  const events = [];

  if (world.status !== 'flying') return events;

  // Manual input cancels station-keeping.
  const manual = controls.thrust || controls.turnLeft || controls.turnRight;
  if (manual) world.autoPark = false;

  // --- Autopilot: clicking a site sets a course; the skiff turns toward
  // it and burns toward it, easing off as it closes so it arrives slow,
  // then parks itself beside the site.
  if (world.navTarget) {
    const target = world.sites.find((s) => s.id === world.navTarget);
    if (target) {
      const want = Math.atan2(target.y - ship.y, target.x - ship.x);
      const diff = wrapAngle(want - ship.angle);
      const turn = Math.max(-cfg.turnRate * dt, Math.min(cfg.turnRate * dt, diff));
      ship.angle += turn;
      const d = distance(ship.x, ship.y, target.x, target.y) - target.radius;
      // Close to scan range (and inside the Gate's dock range) before
      // calling it arrived, so the skiff can actually scan or dock.
      const approach = cfg.scanRange - 90;
      const speed = Math.hypot(ship.vx, ship.vy);
      const wantSpeed = Math.max(30, Math.min(cfg.maxSpeed, d * 0.8));
      if (d > approach) {
        if (Math.abs(diff) < 0.5 && speed < wantSpeed) {
          controls = { ...controls, thrust: true };
        } else if (speed > wantSpeed) {
          controls = { ...controls, brake: true };
        }
      } else {
        world.navTarget = null;
        world.autoPark = true;
        events.push({ type: 'arrived', site: target });
      }
    } else {
      world.navTarget = null;
    }
  }

  // --- Station-keeping: after the autopilot arrives, brake to a stop
  // beside the site unless the pilot takes over.
  if (world.autoPark && !world.navTarget) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 8) {
      controls = { ...controls, brake: true };
    } else {
      world.autoPark = false;
    }
  }

  // --- Manual turning.
  if (controls.turnLeft) ship.angle -= cfg.turnRate * dt;
  if (controls.turnRight) ship.angle += cfg.turnRate * dt;

  // --- Thrust: burns fuel, pushes the nose forward, leaves a flame.
  ship.thrusting = false;
  if (controls.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * cfg.thrust * dt;
    ship.vy += Math.sin(ship.angle) * cfg.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - cfg.fuelBurn * dt);
    ship.thrusting = true;
  }

  // --- Drag and braking, then cap the speed.
  const drag = controls.brake ? cfg.brake : cfg.drag;
  const keep = Math.pow(1 - drag, dt);
  ship.vx *= keep;
  ship.vy *= keep;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > cfg.maxSpeed) {
    ship.vx = (ship.vx / speed) * cfg.maxSpeed;
    ship.vy = (ship.vy / speed) * cfg.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // --- The map has edges: bounce softly, so a new pilot cannot get lost.
  const m = 30;
  if (ship.x < m) { ship.x = m; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > CONFIG.worldWidth - m) { ship.x = CONFIG.worldWidth - m; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < m) { ship.y = m; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > CONFIG.worldHeight - m) { ship.y = CONFIG.worldHeight - m; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // --- Docking at Meridian Gate refuels the skiff.
  const gateGap = distance(ship.x, ship.y, world.gate.x, world.gate.y) - world.gate.radius;
  const wasDocked = ship.docked;
  ship.docked = gateGap <= cfg.dockRange;
  if (ship.docked) {
    ship.fuel = Math.min(cfg.fuelMax, ship.fuel + cfg.refuelRate * dt);
    if (!wasDocked) events.push({ type: 'docked' });
  }

  // --- Fuel warnings and stranding.
  if (ship.fuel < 25 && !world.lowFuelWarned) {
    world.lowFuelWarned = true;
    events.push({ type: 'fuelLow' });
  }
  if (ship.fuel > 30) world.lowFuelWarned = false;
  if (ship.fuel <= 0 && speed < 6) {
    const { distance: gateDistance } = nearestSite(world, ship.x, ship.y);
    if (gateDistance > cfg.dockRange + 40 && world.status === 'flying') {
      world.status = 'stranded';
      world.endReason = 'Out of fuel, adrift in the Drift.';
      events.push({ type: 'stranded' });
    }
  }

  return events;
}

// Hold-to-scan: the skiff must sit in scan range of an unsurveyed site.
// Returns the site when a scan completes this step, else null.
export function stepScan(world, controls, dt) {
  if (world.status !== 'flying') return null;
  const { site, distance: gap } = nearestSite(world, world.ship.x, world.ship.y);
  if (!site || site.surveyed || site.id === 'gate') return null;
  if (gap > CONFIG.ship.scanRange) {
    site.scanProgress = Math.max(0, site.scanProgress - dt * 0.5);
    return null;
  }
  if (!controls.scanHeld) {
    site.scanProgress = Math.max(0, site.scanProgress - dt * 0.5);
    return null;
  }
  site.scanProgress += dt / 2.2; // about 2.2 s of holding E to survey
  if (site.scanProgress >= 1) {
    site.surveyed = true;
    site.scanProgress = 0;
    world.surveyedCount += 1;
    world.helion += site.helion;
    world.scanPulse = 1;
    world.scanPulseSite = site;
    return site;
  }
  return null;
}

// Score at mission end: helion hauled, minus the clock.
export function finalScore(world) {
  return Math.max(0, world.helion * 10 + world.surveyedCount * 150 - Math.floor(world.missionTime));
}
