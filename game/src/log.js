// The discovery log: the mission's written record. Every finding the
// survey makes lands here with its mission time, newest first, and the
// panel on screen shows it as it grows.

import { missionClock } from './world.js';

export function createLog() {
  return { entries: [] };
}

// Add an entry. `kind` styles the line: info, find, warn, good.
export function logEntry(log, world, text, kind = 'info') {
  log.entries.unshift({
    time: missionClock(world.missionTime),
    text,
    kind,
  });
  if (log.entries.length > 40) log.entries.length = 40;
}

// The entries the panel shows, newest first.
export function logLines(log) {
  return log.entries;
}
