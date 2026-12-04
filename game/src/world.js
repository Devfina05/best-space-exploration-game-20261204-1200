// The world of the Meridian Drift: the star map itself. Builds the
// starfield, nebulae and drifting debris from the seed, places the survey
// sites from config, and owns the mission state (fuel, helion, findings).

import { CONFIG, SITES } from './config.js';
import { makeRandom, pick, range } from './random.js';

const STAR_COLORS = ['#ffffff', '#cfe4ff', '#ffe9c4', '#ffb3a0'];
const NEBULA_COLORS = ['#274b63', '#4a2b5e', '#173d33', '#5e2b3a'];

export function createWorld(seed = CONFIG.seed) {
  const random = makeRandom(seed);

  const stars = [];
  for (let i = 0; i < CONFIG.view.starCount; i++) {
    stars.push({
      x: random() * CONFIG.worldWidth,
      y: random() * CONFIG.worldHeight,
      r: range(random, 0.6, 2.2),
      color: pick(random, STAR_COLORS),
      twinkle: range(random, 0, Math.PI * 2),
      depth: range(random, 0.25, 1), // parallax factor
    });
  }

  const nebulae = [];
  for (let i = 0; i < CONFIG.view.nebulaCount; i++) {
    nebulae.push({
      x: random() * CONFIG.worldWidth,
      y: random() * CONFIG.worldHeight,
      r: range(random, 180, 420),
      color: pick(random, NEBULA_COLORS),
      alpha: range(random, 0.10, 0.2),
    });
  }

  // Drifting debris: harmless, but it makes the map feel travelled.
  const debris = [];
  for (let i = 0; i < 40; i++) {
    debris.push({
      x: random() * CONFIG.worldWidth,
      y: random() * CONFIG.worldHeight,
      r: range(random, 1.5, 4),
      angle: random() * Math.PI * 2,
      spin: range(random, -0.4, 0.4),
      drift: range(random, 2, 9),
    });
  }

  // Sites are copies of the config entries, each with survey state.
  const sites = SITES.map((site, index) => ({
    ...site,
    index,
    surveyed: false,
    scanProgress: 0, // 0..1 while the skiff holds a scan
    // Pre-baked surface detail so every planet reads as a place.
    craters: Array.from({ length: 7 }, () => ({
      dx: range(random, -0.6, 0.6),
      dy: range(random, -0.6, 0.6),
      r: range(random, 0.08, 0.22),
    })),
    hasRing: site.kind === 'crystal' || site.kind === 'ocean',
    ringTilt: range(random, -0.5, 0.5),
  }));

  const gate = sites[0];

  return {
    seed,
    stars,
    nebulae,
    debris,
    sites,
    gate,
    // Mission state.
    ship: {
      x: gate.x + gate.radius + 90,
      y: gate.y,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2, // nose up
      thrusting: false,
      fuel: CONFIG.ship.fuelMax,
      docked: false,
    },
    navTarget: null, // site id the autopilot is steering toward
    helion: 0,
    surveyedCount: 0,
    missionTime: 0, // seconds since launch
    status: 'title', // title | flying | complete | stranded
    scanPulse: 0, // 0..1, animates the scan ring after a survey
    scanPulseSite: null,
    lowFuelWarned: false,
    endReason: '',
    score: 0,
  };
}

// Distance between two points in world units.
export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

// The nearest site to a point, and how far away it is.
export function nearestSite(world, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of world.sites) {
    const d = distance(x, y, site.x, site.y) - site.radius;
    if (d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return { site: best, distance: bestDistance };
}

// Mission clock as a SOL time string, e.g. "SOL 03 · 04:12".
export function missionClock(seconds) {
  const total = Math.floor(seconds);
  const sol = Math.floor(total / 120) + 1;
  const mm = String(Math.floor((total % 120) / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `SOL ${String(sol).padStart(2, '0')} · ${mm}:${ss}`;
}
