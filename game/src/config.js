// Meridian Drift — tuning and content for the survey game.
// Every number that shapes how the game feels lives here, so the rest of
// the code reads as rules, not magic constants.

export const CONFIG = {
  // World: one star map, 2400 x 1600 units, camera follows the skiff.
  worldWidth: 2400,
  worldHeight: 1600,
  seed: 7,

  // The skiff Kestrel.
  ship: {
    radius: 14,
    thrust: 260, // acceleration, units / s^2
    maxSpeed: 320,
    turnRate: 3.4, // radians / s with A/D or arrow keys
    drag: 0.35, // velocity retained per second when coasting
    brake: 0.9, // extra damping while Space is held
    fuelBurn: 2.6, // fuel per second at full thrust
    fuelMax: 100,
    scanRange: 150, // must be this close to a site to scan it
    dockRange: 120, // refuel when this close to Meridian Gate
    refuelRate: 22, // fuel per second while docked
  },

  // Mission: survey every site, then the survey is complete.
  mission: {
    sitesToSurvey: 6,
    helionPerSite: [42, 35, 58, 27, 64, 48],
    timeLimitSeconds: 900, // 15 minutes of mission clock
  },

  // Presentation.
  view: {
    width: 1280,
    height: 800,
    starCount: 260,
    nebulaCount: 7,
  },
};

// The six places worth reaching. Each is a real destination with its own
// look, its own resource yield and its own field note when surveyed.
// Names, colours and notes are original to this game.
export const SITES = [
  {
    id: 'gate',
    name: 'Meridian Gate',
    kind: 'station',
    x: 300,
    y: 800,
    radius: 46,
    color: '#e8b64c',
    ring: '#8a6d2f',
    helion: 0,
    note: 'Home station. Dock here to refuel the skiff before the long legs.',
    blurb: 'Fuel depot and survey HQ. Your survey starts and ends here.',
  },
  {
    id: 'thalassa',
    name: 'Thalassa',
    kind: 'ocean',
    x: 820,
    y: 420,
    radius: 58,
    color: '#3fa7c9',
    ring: '#2a6f87',
    helion: 42,
    note: 'Ocean world. The scan found helion vents on the sea floor, glowing teal through the ice shelf.',
    blurb: 'A blue ocean world under a cracked ice shelf.',
  },
  {
    id: 'pyralis',
    name: 'Pyralis',
    kind: 'volcanic',
    x: 1560,
    y: 330,
    radius: 52,
    color: '#e0643a',
    ring: '#7e3418',
    helion: 35,
    note: 'Volcanic world. Rivers of lava vent helion gas; the skiff\'s filters caught a full canister.',
    blurb: 'A volcanic world, its dark side stitched with lava.',
  },
  {
    id: 'verdant',
    name: 'Verdant Hollow',
    kind: 'jungle',
    x: 2050,
    y: 760,
    radius: 62,
    color: '#6fbf5a',
    ring: '#3f7a34',
    helion: 58,
    note: 'Jungle world. Spore clouds over the canopy tested rich in helion — the largest haul of the survey.',
    blurb: 'A green jungle world breathing spore clouds.',
  },
  {
    id: 'kargath',
    name: 'Kargath',
    kind: 'desert',
    x: 1780,
    y: 1280,
    radius: 55,
    color: '#d9a05b',
    ring: '#8a6234',
    helion: 27,
    note: 'Desert world. Buried ruins under the dunes; the scan logged helion traces in the old foundations.',
    blurb: 'A dune world hiding ruins under its sands.',
  },
  {
    id: 'nyx',
    name: 'Nyx Relic',
    kind: 'derelict',
    x: 950,
    y: 1330,
    radius: 48,
    color: '#9a7fd1',
    ring: '#5b4787',
    helion: 64,
    note: 'Derelict station, silent for decades. Its cold reactors still hold the richest helion cache of the Drift.',
    blurb: 'A silent derelict, cold and violet, holding old secrets.',
  },
  {
    id: 'aurel',
    name: 'Aurel',
    kind: 'crystal',
    x: 520,
    y: 1240,
    radius: 50,
    color: '#e8e6f0',
    ring: '#8f8ca3',
    helion: 48,
    note: 'Crystal world. The whole surface sings when scanned — helion locked in singing quartz spires.',
    blurb: 'A pale crystal world that hums when scanned.',
  },
];

// Log lines the game writes as the mission unfolds (not tied to a site).
export const MISSION_LINES = {
  launch: 'Skiff Kestrel away from Meridian Gate. Survey all six sites, then come home.',
  fuelLow: 'Fuel below 25. Head for Meridian Gate to refuel.',
  stranded: 'Fuel exhausted. The Kestrel drifts, cold and quiet.',
  complete: 'Survey complete. All six sites logged. The Drift is charted — bring her home.',
  docked: 'Docked at Meridian Gate. Tanks refilling.',
};
