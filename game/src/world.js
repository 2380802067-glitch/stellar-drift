// The star map and the mission state: where every planet, anomaly, depot and asteroid
// field sits, what has been charted and surveyed, and the ship's fuel, hull, credits and
// clock. No drawing and no browser in here: step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing about
// screens or sound.
import {
  ANOMALY_DEFS, ASTEROID, DEPOT_NAMES, FUEL_MAX, HULL_MAX, MISSION_TIME,
  PLANET_DEFS, REFUEL, SCAN, STATION_NAME, TIER, TIER_RADIUS, WORLD,
} from './config.js';
import { randomRange } from './random.js';
import { stepShip } from './ship.js';
import { surveySite } from './scan.js';
import { createLog, LOG_BAD, LOG_GOOD, LOG_INFO, LOG_WARN } from './log.js';

export const EVENT_SCAN = 1;
export const EVENT_SURVEY = 2;
export const EVENT_HIT = 4;
export const EVENT_REFUEL = 8;
export const EVENT_LOW_FUEL = 16;
export const EVENT_END = 32;

const STATION = { x: WORLD.width / 2, y: WORLD.height / 2 };
const MARGIN = 320;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** 1, 2 or 3 by how far a site sits from the home station: further out pays more. */
function tierFor(x, y) {
  const d = distance(x, y, STATION.x, STATION.y);
  return d < TIER_RADIUS[0] ? 0 : d < TIER_RADIUS[1] ? 1 : 2;
}

/** A spot on a ring around the station, far enough from every site already placed. */
function ringSpot(random, sites, minRadius, maxRadius) {
  for (let tries = 0; tries < 60; tries += 1) {
    const angle = random() * Math.PI * 2;
    const radius = randomRange(random, minRadius, maxRadius);
    const x = STATION.x + Math.cos(angle) * radius;
    const y = STATION.y + Math.sin(angle) * radius;
    if (x < MARGIN || x > WORLD.width - MARGIN || y < MARGIN || y > WORLD.height - MARGIN) continue;
    let clear = true;
    for (const site of sites) {
      if (distance(x, y, site.x, site.y) < 520) { clear = false; break; }
    }
    if (clear) return { x, y };
  }
  return { x: STATION.x + minRadius, y: STATION.y };
}

function buildSites(random) {
  const sites = [];
  sites.push({
    id: 'station', kind: 'station', name: STATION_NAME, type: 'home station',
    x: STATION.x, y: STATION.y, radius: 46, color: '#6fd3ff',
    charted: true, surveyed: false, tier: 0,
  });
  for (const def of PLANET_DEFS) {
    const ring = sites.length % 3;
    const spot = ringSpot(random, sites, 750 + ring * 850, 1250 + ring * 850);
    sites.push({
      id: `planet-${def.name}`, kind: 'planet', name: def.name, type: def.type,
      x: spot.x, y: spot.y, radius: def.radius, color: def.color, glow: def.glow,
      ring: Boolean(def.ring), charted: false, surveyed: false,
      tier: tierFor(spot.x, spot.y),
    });
  }
  for (const def of ANOMALY_DEFS) {
    const spot = ringSpot(random, sites, 900, 3300);
    sites.push({
      id: `anomaly-${def.name}`, kind: 'anomaly', name: def.name, type: def.type,
      x: spot.x, y: spot.y, radius: 26, color: def.color,
      charted: false, surveyed: false, tier: tierFor(spot.x, spot.y),
    });
  }
  for (const name of DEPOT_NAMES) {
    const spot = ringSpot(random, sites, 1400, 2600);
    sites.push({
      id: `depot-${name}`, kind: 'depot', name, type: 'fuel depot',
      x: spot.x, y: spot.y, radius: 34, color: '#ffb84d',
      charted: false, surveyed: false, tier: 0,
    });
  }
  return sites;
}

function buildAsteroids(random) {
  const rocks = [];
  for (let field = 0; field < ASTEROID.fields; field += 1) {
    const cx = randomRange(random, 900, WORLD.width - 900);
    const cy = randomRange(random, 900, WORLD.height - 900);
    for (let i = 0; i < ASTEROID.rocksPerField; i += 1) {
      rocks.push({
        x: cx + randomRange(random, -380, 380),
        y: cy + randomRange(random, -380, 380),
        vx: randomRange(random, -14, 14),
        vy: randomRange(random, -14, 14),
        radius: randomRange(random, ASTEROID.minRadius, ASTEROID.maxRadius),
        rot: random() * Math.PI * 2,
        vr: randomRange(random, -0.25, 0.25),
        shade: randomRange(random, 0.25, 0.55),
      });
    }
  }
  return rocks;
}

function buildStars(random) {
  const layers = [[], [], []];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = 90 + layer * 60;
    for (let i = 0; i < count; i += 1) {
      layers[layer].push({
        x: random(), y: random(),
        radius: randomRange(random, 0.6, 1.1 + layer * 0.5),
        twinkle: random() * Math.PI * 2,
      });
    }
  }
  return layers;
}

function buildNebulae(random) {
  const nebulae = [];
  const colors = ['#1c2a5e', '#3a1c5e', '#0e3a4a', '#4a1c3a'];
  for (let i = 0; i < 7; i += 1) {
    nebulae.push({
      x: randomRange(random, 400, WORLD.width - 400),
      y: randomRange(random, 400, WORLD.height - 400),
      radius: randomRange(random, 500, 1100),
      color: colors[i % colors.length],
    });
  }
  return nebulae;
}

export function createWorld(random) {
  const sites = buildSites(random);
  const surveyable = sites.filter((s) => s.kind === 'planet' || s.kind === 'anomaly');
  const state = {
    sites,
    asteroids: buildAsteroids(random),
    starLayers: buildStars(random),
    nebulae: buildNebulae(random),
    surveyable,
    totalSites: surveyable.length,
    ship: { x: STATION.x, y: STATION.y + 260, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false, braking: false },
    camera: { x: STATION.x, y: STATION.y + 260 },
    credits: 0,
    samples: 0,
    fuel: FUEL_MAX,
    hull: HULL_MAX,
    timeLeft: MISSION_TIME,
    elapsed: 0,
    surveyedCount: 0,
    scanPulse: 0,
    scanCooldown: 0,
    waypoint: null,
    status: 'playing',
    endReason: '',
    invulnerable: 0,
    refuelling: false,
    lowFuelWarned: false,
    lastHitLog: -10,
    log: createLog(),
    sparkles: [],
  };

  function reset() {
    state.credits = 0;
    state.samples = 0;
    state.fuel = FUEL_MAX;
    state.hull = HULL_MAX;
    state.timeLeft = MISSION_TIME;
    state.elapsed = 0;
    state.surveyedCount = 0;
    state.scanPulse = 0;
    state.scanCooldown = 0;
    state.waypoint = null;
    state.status = 'playing';
    state.endReason = '';
    state.invulnerable = 0;
    state.refuelling = false;
    state.lowFuelWarned = false;
    state.lastHitLog = -10;
    state.sparkles.length = 0;
    state.log.entries.length = 0;
    state.ship.x = STATION.x;
    state.ship.y = STATION.y + 260;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = -Math.PI / 2;
    state.ship.thrusting = false;
    state.ship.braking = false;
    state.camera.x = state.ship.x;
    state.camera.y = state.ship.y;
    for (const site of sites) {
      site.charted = site.kind === 'station';
      site.surveyed = false;
    }
    state.log.add('Survey window open. Chart the Veridia Reach before it closes.', LOG_INFO, 0);
    state.log.add('Meridian Gate is charted. Fuel is free here — dock close and slow.', LOG_INFO, 0);
  }

  function end(status, reason) {
    state.status = status;
    state.endReason = reason;
  }

  function nearestRefuel() {
    let best = null;
    let bestD = Infinity;
    for (const site of sites) {
      if (site.kind !== 'station' && site.kind !== 'depot') continue;
      const d = distance(state.ship.x, state.ship.y, site.x, site.y);
      if (d < bestD) { bestD = d; best = site; }
    }
    return { site: best, distance: bestD };
  }

  /**
   * One fixed step. `input` is {turn, thrust, brake, scan, waypoint} from input.js.
   * Returns bit flags (EVENT_*) for sounds and announcements.
   */
  function step(dt, input) {
    if (state.status !== 'playing') return 0;
    let events = 0;
    state.elapsed += dt;
    state.timeLeft = Math.max(0, MISSION_TIME - state.elapsed);
    if (state.scanCooldown > 0) state.scanCooldown -= dt;
    if (state.scanPulse > 0) state.scanPulse = Math.min(1, state.scanPulse + dt / SCAN.pulseSeconds);
    if (state.scanPulse >= 1) state.scanPulse = 0;
    if (state.invulnerable > 0) state.invulnerable -= dt;

    if (input.waypoint) state.waypoint = input.waypoint;
    if (input.scan) {
      const found = surveySite(state);
      if (found) {
        events |= EVENT_SCAN;
        if (found.surveyed.length > 0) events |= EVENT_SURVEY;
      }
    }

    stepShip(state, input, dt);

    // Asteroids drift, and a rock that catches the ship costs hull.
    for (const rock of state.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.vr * dt;
      if (rock.x < 0 || rock.x > WORLD.width) rock.vx *= -1;
      if (rock.y < 0 || rock.y > WORLD.height) rock.vy *= -1;
      if (state.invulnerable > 0) continue;
      const d = distance(state.ship.x, state.ship.y, rock.x, rock.y);
      if (d < rock.radius + 14) {
        state.hull = Math.max(0, state.hull - ASTEROID.hitDamage);
        state.invulnerable = ASTEROID.invulnerable;
        state.ship.vx = (state.ship.x - rock.x) / d * 160;
        state.ship.vy = (state.ship.y - rock.y) / d * 160;
        if (state.elapsed - state.lastHitLog > 2) {
          state.lastHitLog = state.elapsed;
          state.log.add(`Hull strike — asteroid impact. Hull ${Math.round(state.hull)}%.`, LOG_BAD, state.elapsed);
        }
        events |= EVENT_HIT;
      }
    }

    // Docking close and slow at a station or depot refuels the ship.
    const { site, distance: dockD } = nearestRefuel();
    const speed = Math.hypot(state.ship.vx, state.ship.vy);
    if (site && dockD < site.radius + REFUEL.radius && speed < REFUEL.maxSpeed) {
      if (!state.refuelling) {
        state.log.add(`Docked at ${site.name} — refuelling.`, LOG_GOOD, state.elapsed);
        events |= EVENT_REFUEL;
      }
      state.refuelling = true;
      state.fuel = Math.min(FUEL_MAX, state.fuel + REFUEL.rate * dt);
    } else {
      state.refuelling = false;
    }

    if (state.fuel < 20 && !state.lowFuelWarned) {
      state.lowFuelWarned = true;
      state.log.add('Warning: fuel below 20%. Find a station or depot.', LOG_WARN, state.elapsed);
      events |= EVENT_LOW_FUEL;
    } else if (state.fuel >= 25) {
      state.lowFuelWarned = false;
    }

    for (let i = state.sparkles.length - 1; i >= 0; i -= 1) {
      state.sparkles[i].life -= dt;
      if (state.sparkles[i].life <= 0) state.sparkles.splice(i, 1);
    }

    if (state.hull <= 0) {
      end('lost', 'Hull breached — the survey ship was lost among the rocks.');
      return events | EVENT_END;
    }
    if (state.fuel <= 0 && speed < 20 && !state.refuelling) {
      end('lost', 'Out of fuel and adrift — no station within reach.');
      return events | EVENT_END;
    }
    if (state.surveyedCount >= state.totalSites) {
      end('won', 'Every planet and anomaly in the Reach is charted and surveyed.');
      return events | EVENT_END;
    }
    if (state.timeLeft <= 0) {
      end(state.surveyedCount >= 12 ? 'won' : 'timeout',
        state.surveyedCount >= 12
          ? 'Window closed with the Reach largely mapped — a survey to be proud of.'
          : 'Survey window closed. The Reach keeps the rest of its secrets.');
      return events | EVENT_END;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}

/** Credits and samples a site of this tier is worth. */
export function siteValue(site) {
  const tier = TIER[site.tier];
  return {
    credits: site.kind === 'planet' ? tier.planetCredits : tier.anomalyCredits,
    samples: tier.samples,
  };
}
