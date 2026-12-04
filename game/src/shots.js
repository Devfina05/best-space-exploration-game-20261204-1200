// Screenshot states (?shot=...): each one plays the real game, fast,
// then holds the frame. Nothing here draws a picture on its own — the
// shots are the game's own simulation, run through its own step function.
//
//   ?shot=start     title screen, skiff waiting at Meridian Gate
//   ?shot=cruise    mid-flight, burning toward Thalassa, log started
//   ?shot=survey    Thalassa surveyed, discovery in the log, scan pulse out
//   ?shot=complete  all six sites surveyed, mission-complete screen
//
// The driver runs at most ~40 simulated seconds per shot; the game then
// keeps running live from that state.

import { CONFIG } from './config.js';
import { distance } from './world.js';

const STEP = 1 / 60;
const MAX_STEPS = 60 * 45;

// Fly the autopilot to `siteId`, then hold E until it is surveyed.
// Returns true when the site was surveyed.
function flyAndSurvey(game, siteId) {
  const { world, step } = game;
  world.navTarget = siteId;
  let steps = 0;
  const site = world.sites.find((s) => s.id === siteId);
  while (steps < MAX_STEPS) {
    step(STEP);
    steps += 1;
    if (world.status !== 'flying') return false;
    if (site.surveyed) return true;
    const gap = distance(world.ship.x, world.ship.y, site.x, site.y) - site.radius;
    if (gap <= CONFIG.ship.scanRange) {
      game.input.keys.add('KeyE');
      // Keep stepping until the scan lands or we drift out of range.
      let scanSteps = 0;
      while (scanSteps < 60 * 6) {
        step(STEP);
        scanSteps += 1;
        if (site.surveyed) {
          game.input.keys.delete('KeyE');
          return true;
        }
        if (world.status !== 'flying') {
          game.input.keys.delete('KeyE');
          return false;
        }
      }
      game.input.keys.delete('KeyE');
    }
  }
  return site.surveyed;
}

// Dock at Meridian Gate until the tanks are full.
function refuel(game) {
  const { world, step } = game;
  world.navTarget = 'gate';
  let steps = 0;
  while (steps < MAX_STEPS) {
    step(STEP);
    steps += 1;
    if (world.status !== 'flying') return;
    if (world.ship.fuel >= CONFIG.ship.fuelMax - 0.5) return;
    if (world.ship.docked && world.ship.fuel >= CONFIG.ship.fuelMax - 0.5) return;
  }
}

export function applyShot(shot, game) {
  const { world, step, launch } = game;
  if (shot === 'start') return; // title screen, untouched

  launch();

  if (shot === 'cruise') {
    // A long leg, caught mid-flight: burning toward Pyralis, nav line out.
    world.navTarget = 'pyralis';
    for (let i = 0; i < 60 * 3; i++) step(STEP);
    return;
  }

  if (shot === 'survey') {
    flyAndSurvey(game, 'thalassa');
    return;
  }

  if (shot === 'complete') {
    // A real survey route: two worlds, refuel at the Gate, then the rest.
    const route = ['thalassa', 'pyralis', 'verdant'];
    for (const id of route) {
      if (!flyAndSurvey(game, id)) return;
    }
    refuel(game);
    for (const id of ['kargath', 'nyx', 'aurel']) {
      if (!flyAndSurvey(game, id)) return;
    }
  }
}
