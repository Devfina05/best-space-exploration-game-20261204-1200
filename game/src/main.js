// Meridian Drift — the game loop. Owns the canvas, the frame timing, the
// mission states and the particles; the ship, the world and the renderer
// do the work it calls for.

import { CONFIG, MISSION_LINES } from './config.js';
import { createWorld, distance, nearestSite } from './world.js';
import { createInput, endFrame, readFlightControls } from './input.js';
import { createLog, logEntry } from './log.js';
import { stepShip, stepScan, finalScore } from './ship.js';
import { render, hoveredSite, cameraFor, toScreen } from './render.js';
import { createAudio, playScan, playDiscover, playDock, playWarn, setHum } from './audio.js';
import { applyShot } from './shots.js';

const DT = 1 / 60;

function makeParticles() {
  return [];
}

function spawnThrustParticles(particles, world) {
  const ship = world.ship;
  if (!ship.thrusting) return;
  const back = ship.angle + Math.PI;
  for (let i = 0; i < 2; i++) {
    particles.push({
      x: ship.x + Math.cos(back) * 14 + (Math.random() - 0.5) * 6,
      y: ship.y + Math.sin(back) * 14 + (Math.random() - 0.5) * 6,
      vx: Math.cos(back) * 60 + (Math.random() - 0.5) * 30,
      vy: Math.sin(back) * 60 + (Math.random() - 0.5) * 30,
      r: 2 + Math.random() * 2,
      life: 0.45,
      maxLife: 0.45,
      color: Math.random() < 0.5 ? '#ffcf5e' : '#ff7a3c',
    });
  }
}

function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  if (particles.length > 240) particles.splice(0, particles.length - 240);
}

export function startGame() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') || CONFIG.seed) || CONFIG.seed;

  let world = createWorld(seed);
  let log = createLog();
  const input = createInput(canvas);
  const audio = createAudio();
  let particles = makeParticles();
  let time = 0;
  let shotApplied = false;

  const statusEl = document.getElementById('status');
  function announce(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function launch() {
    world.status = 'flying';
    logEntry(log, world, MISSION_LINES.launch, 'info');
    announce('Survey launched. Fly to a planet and hold E to scan it.');
  }

  function restart() {
    world = createWorld(seed);
    log = createLog();
    particles = makeParticles();
    launch();
  }

  function handleEvents(events) {
    for (const event of events) {
      if (event.type === 'docked') {
        logEntry(log, world, MISSION_LINES.docked, 'good');
        playDock(audio);
      } else if (event.type === 'fuelLow') {
        logEntry(log, world, MISSION_LINES.fuelLow, 'warn');
        playWarn(audio);
      } else if (event.type === 'stranded') {
        world.score = finalScore(world);
        logEntry(log, world, MISSION_LINES.stranded, 'warn');
        announce('Stranded. Out of fuel. Press R to fly again.');
      } else if (event.type === 'arrived') {
        if (event.site.id === 'gate') {
          logEntry(log, world, 'Arrived at Meridian Gate.', 'info');
        } else {
          logEntry(log, world, `Arrived at ${event.site.name}. Hold E to scan.`, 'info');
        }
      }
    }
  }

  function completeSurvey(site) {
    logEntry(log, world, `${site.name}: ${site.note}`, 'find');
    playDiscover(audio);
    announce(`Surveyed ${site.name}. ${site.note}`);
    if (world.surveyedCount >= CONFIG.mission.sitesToSurvey) {
      world.status = 'complete';
      world.endReason = MISSION_LINES.complete;
      world.score = finalScore(world);
      logEntry(log, world, MISSION_LINES.complete, 'good');
      announce('Survey complete. All six sites logged.');
    }
  }

  // One fixed step of the mission: ship, scan, clock, particles.
  function step(dt) {
    time += dt;
    if (world.status === 'flying') {
      world.missionTime += dt;
      const controls = readFlightControls(input);
      controls.scanHeld = input.keys.has('KeyE');
      const events = stepShip(world, controls, dt);
      handleEvents(events);
      const found = stepScan(world, controls, dt);
      if (found) completeSurvey(found);
      if (world.scanPulse > 0) world.scanPulse = Math.max(0, world.scanPulse - dt * 0.8);
      spawnThrustParticles(particles, world);
      setHum(audio, world.ship.thrusting);
    } else {
      setHum(audio, false);
    }
    stepParticles(particles, dt);
    for (const d of world.debris) {
      d.angle += d.spin * dt;
      d.x += Math.cos(d.angle) * d.drift * dt;
      d.y += Math.sin(d.angle) * d.drift * dt;
      if (d.x < 0) d.x += CONFIG.worldWidth;
      if (d.x > CONFIG.worldWidth) d.x -= CONFIG.worldWidth;
      if (d.y < 0) d.y += CONFIG.worldHeight;
      if (d.y > CONFIG.worldHeight) d.y -= CONFIG.worldHeight;
    }
  }

  // Mouse: clicking a planet sets the autopilot course; clicking the
  // title screen launches.
  function handleClick() {
    if (world.status === 'title') {
      launch();
      return;
    }
    if (world.status !== 'flying') return;
    const camera = cameraFor(world);
    const site = hoveredSite(world, input, camera);
    if (site) {
      if (site.id === 'gate') {
        world.navTarget = 'gate';
        logEntry(log, world, 'Course set: Meridian Gate, to refuel.', 'info');
      } else if (site.surveyed) {
        logEntry(log, world, `${site.name} is already surveyed.`, 'info');
      } else {
        world.navTarget = site.id;
        logEntry(log, world, `Course set: ${site.name}.`, 'info');
      }
    }
  }

  function frame(now) {
    const controls = readFlightControls(input);

    if (controls.mute) {
      audio.muted = !audio.muted;
      setHum(audio, false);
    }

    if (controls.restart && world.status !== 'title') {
      restart();
    } else if (world.status === 'title' && (controls.confirm || input.mouse.clicked)) {
      launch();
    }

    if (input.mouse.clicked) handleClick();
    if (input.mouse.clicked) {
      // Clicking the scan prompt also scans: the button is the log panel's
      // own "SCAN" affordance when a site is in range.
      const { site, distance: gap } = nearestSite(world, world.ship.x, world.ship.y);
      if (world.status === 'flying' && site && !site.surveyed && site.id !== 'gate' && gap <= 150) {
        input.keys.add('KeyE');
        setTimeout(() => input.keys.delete('KeyE'), 120);
      }
    }

    // Screenshot states: ?shot=... fast-forwards real play, then holds.
    if (!shotApplied) {
      shotApplied = true;
      const shot = params.get('shot');
      if (shot) applyShot(shot, { world, log, input, step, launch, completeSurvey, stepScan });
    }

    step(DT);
    render(ctx, world, log, input, particles, time);
    endFrame(input);
    requestAnimationFrame(frame);
  }

  // Test and screenshot handle: the game's own state, exposed so a
  // driver can watch it and the mission can be verified live.
  window.ASTRAL = {
    get world() { return world; },
    get log() { return log; },
    launch,
    restart,
    step: (n = 1) => { for (let i = 0; i < n; i++) step(DT); },
    setCourse: (id) => { world.navTarget = id; },
    scanHeld: (on) => {
      if (on) input.keys.add('KeyE');
      else input.keys.delete('KeyE');
    },
  };

  canvas.width = CONFIG.view.width;
  canvas.height = CONFIG.view.height;
  requestAnimationFrame(frame);
}

startGame();
