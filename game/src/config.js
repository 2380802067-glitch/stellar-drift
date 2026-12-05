// Every tuning number, name and colour in one place. The playfield is a fixed 1280x720
// logical view over a much larger star map; the renderer scales the view to the window,
// so no rule below depends on the screen size.
export const VIEW = { width: 1280, height: 720 };

/** The star map the ship explores, in world units. */
export const WORLD = { width: 7200, height: 5400 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The survey window: seconds of mission time before the window closes. */
export const MISSION_TIME = 360;

export const SHIP = {
  radius: 14,
  turnSpeed: 3.4,
  thrust: 260,
  brake: 320,
  maxSpeed: 430,
  drag: 0.08,
  fuelBurn: 3.5,
};

export const FUEL_MAX = 100;
export const HULL_MAX = 100;

export const SCAN = {
  radius: 560,
  surveyRadius: 230,
  cost: 2,
  cooldown: 1.2,
  pulseSeconds: 0.9,
};

export const REFUEL = { radius: 170, rate: 30, maxSpeed: 90 };

export const ASTEROID = { fields: 3, rocksPerField: 12, minRadius: 14, maxRadius: 34, hitDamage: 8, invulnerable: 1.0 };

/** Survey value by distance tier from the home station: the further out, the richer. */
export const TIER = [
  { planetCredits: 120, anomalyCredits: 220, samples: 2 },
  { planetCredits: 180, anomalyCredits: 320, samples: 3 },
  { planetCredits: 260, anomalyCredits: 420, samples: 5 },
];
export const TIER_RADIUS = [1500, 2500];

export const PLANET_DEFS = [
  { name: 'Ember K-2', type: 'ember world', color: '#e2703a', glow: '#ff9a5c', radius: 64 },
  { name: 'Tidewater', type: 'ocean world', color: '#3a7bd5', glow: '#6fb1ff', radius: 58 },
  { name: 'Glaciem', type: 'ice world', color: '#cfe8f5', glow: '#ffffff', radius: 52 },
  { name: 'Halcyon', type: 'jungle world', color: '#4caf6d', glow: '#8fe0a8', radius: 60 },
  { name: 'Rustfall', type: 'desert world', color: '#c98f4e', glow: '#e8b878', radius: 56 },
  { name: 'Aurelia', type: 'gas giant', color: '#d8b36a', glow: '#f2d491', radius: 92, ring: true },
  { name: 'Obsidian', type: 'volcanic world', color: '#8a2f2f', glow: '#ff6b4a', radius: 54 },
  { name: 'Zephyr', type: 'crystal world', color: '#9b7ed9', glow: '#c4aef2', radius: 50 },
  { name: 'Cinder', type: 'barren world', color: '#9a9a92', glow: '#c9c9c0', radius: 48 },
];

export const ANOMALY_DEFS = [
  { name: 'Derelict “Wayfarer”', type: 'derelict ship', color: '#d8d3c3' },
  { name: 'Signal Beacon X-9', type: 'signal source', color: '#7fe0d4' },
  { name: 'Asteroid Cache', type: 'supply cache', color: '#e8c878' },
  { name: 'Nebula Bloom', type: 'nebula bloom', color: '#e07fd0' },
  { name: 'Comet Tail', type: 'comet', color: '#a8d8ff' },
  { name: 'Ancient Monolith', type: 'monolith', color: '#b8a8e8' },
  { name: 'Black Box “Icarus”', type: 'flight recorder', color: '#f2f2f2' },
  { name: 'Flare Remnant', type: 'flare remnant', color: '#ffb84d' },
];

export const DEPOT_NAMES = ['Outpost Kestrel', 'Outpost Lantern', 'Outpost Vela'];
export const STATION_NAME = 'Meridian Gate';

export const RANKS = [
  { credits: 0, title: 'Rookie Surveyor' },
  { credits: 1200, title: 'Surveyor' },
  { credits: 2400, title: 'Cartographer' },
  { credits: 3400, title: 'Master of the Reach' },
];

export const PALETTE = {
  backdrop: '#05070f',
  spaceTop: '#0a1024',
  spaceBottom: '#04050c',
  panel: 'rgba(10, 16, 34, 0.82)',
  panelEdge: '#2a3a5f',
  text: '#e8eefc',
  muted: '#93a1c0',
  gold: '#f2c94c',
  cyan: '#6fd3ff',
  green: '#7fe0a8',
  red: '#ff6b5e',
  fuel: '#ffb84d',
  hull: '#7fe0a8',
  ship: '#e8eefc',
  flame: '#ffb84d',
  waypoint: '#6fd3ff',
  scanRing: '#6fd3ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survey is kept between visits (this browser only). */
export const BEST_KEY = 'stellar-drift.best';

/** HUD buttons, in logical view coordinates; input hit-tests these rects. */
export const BUTTONS = {
  scan: { x: 1010, y: 668, w: 84, h: 38, label: 'SCAN [E]' },
  map: { x: 1100, y: 668, w: 84, h: 38, label: 'MAP [M]' },
  pause: { x: 1190, y: 668, w: 66, h: 38, label: 'II [P]' },
};
