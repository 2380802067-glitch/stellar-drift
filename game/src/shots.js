// The screenshot scenes behind ?shot=cover|approach|map|start|end. Each one plays the
// real rules forward from a fresh world for a fixed time, steered by a simple autopilot
// (turn toward the nearest unsurveyed site, thrust when lined up, brake when close, scan
// when in range), so the frame is what a real game looks like and the same seed always
// gives the same frame.
import { STEP, WORLD } from './config.js';
import { EVENT_END } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The home station sits at the map's centre; the start scene frames it from here. */
const WORLD_CENTER_X = WORLD.width / 2;
const WORLD_CENTER_Y = WORLD.height / 2;

const MAP_SECONDS = 55;
const END_LIMIT_SECONDS = 400;

function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Steer toward the nearest unsurveyed site and scan when a site is close enough to read.
 * Low on fuel, the pilot breaks off for the nearest station or depot and stays docked
 * until the tanks are nearly full; a rock close ahead wins over the target bearing. */
function autopilot(state) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  let target = null;
  let refuelRun = false;
  if (state.fuel < 45 || (state.refuelling && state.fuel < 95)) {
    refuelRun = true;
    let bestD = Infinity;
    for (const site of state.sites) {
      if (site.kind !== 'station' && site.kind !== 'depot') continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d < bestD) { bestD = d; target = site; }
    }
  } else {
    let bestD = Infinity;
    for (const site of state.surveyable) {
      if (site.surveyed) continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d < bestD) { bestD = d; target = site; }
    }
  }
  if (!target) return { turn: 0, thrust: false, brake: true, scan: false };
  let want = Math.atan2(target.y - ship.y, target.x - ship.x);
  // A rock dead ahead gets a sidestep; one behind or beside the ship is ignored, so
  // the pilot weaves through a field instead of spinning in it. Close to a dock the
  // pilot stops dodging — docking matters more than a glancing hit.
  if (!(refuelRun && Math.hypot(target.x - ship.x, target.y - ship.y) < 300)) {
    const hx = Math.cos(ship.angle);
    const hy = Math.sin(ship.angle);
    for (const rock of state.asteroids) {
      const rx = rock.x - ship.x;
      const ry = rock.y - ship.y;
      const d = Math.hypot(rx, ry);
      if (d > 240) continue;
      const ahead = (rx * hx + ry * hy) / d;
      if (ahead < 0.3) continue;
      want = Math.atan2(ship.y - rock.y, ship.x - rock.x);
      break;
    }
  }
  const diff = angleDiff(want, ship.angle);
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  // Cruise at ~220 between sites and coast; creep in slow for docking so the ship
  // is under the 90-speed docking limit when it arrives.
  const cruise = refuelRun ? (dist < 400 ? 70 : 180) : 220;
  const arrive = refuelRun ? 400 : 300;
  const slow = refuelRun ? 70 : 150;
  return {
    turn: diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0,
    thrust: Math.abs(diff) < 0.45 && speed < cruise && !(dist < arrive && speed > slow),
    brake: dist < arrive && speed > slow,
    scan: !refuelRun && dist < 420 && state.scanCooldown <= 0,
  };
}

/** The planet to share a frame with the ship: ahead of it and close enough that both
 * sit on screen, the planet clear of the discovery log. Null when none qualifies. */
function framingPlanet(state) {
  const ship = state.ship;
  const windows = [
    { minDx: 80, maxDx: 650, maxDy: 400 },
    { minDx: -500, maxDx: 650, maxDy: 400 },
  ];
  for (const window of windows) {
    let planet = null;
    let bestD = Infinity;
    for (const site of state.sites) {
      if (site.kind !== 'planet') continue;
      const dx = site.x - ship.x;
      const dy = site.y - ship.y;
      if (dx < window.minDx || dx > window.maxDx || Math.abs(dy) > window.maxDy) continue;
      const d = Math.hypot(dx, dy);
      if (d < bestD) { bestD = d; planet = site; }
    }
    if (planet) return planet;
  }
  return null;
}

/** Frame the ship and a nearby planet together: the camera sits between them, the ship
 * left of centre so the discovery log never covers the planet. */
function frameShipAndPlanet(state) {
  const ship = state.ship;
  const planet = framingPlanet(state);
  if (!planet) return;
  state.camera.x = (ship.x + planet.x) / 2;
  state.camera.y = (ship.y + planet.y) / 2;
}

function playFor(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilot(world.state);
    if (world.step(STEP, input) & EVENT_END) break;
  }
}

// Exported for the local play-test harness: the same pilot the shots use.
export { autopilot };

/**
 * Set `world` to the named scene and return the screen to draw over it, whether the
 * star map is open, and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'start') {
    // Title screen: the ship parked clear of the panel, off the station's starboard side.
    world.state.ship.x = WORLD_CENTER_X + 520;
    world.state.ship.y = WORLD_CENTER_Y - 160;
    world.state.ship.angle = -Math.PI / 2 + 0.4;
    world.state.camera.x = WORLD_CENTER_X;
    world.state.camera.y = WORLD_CENTER_Y;
    return { screen: SCREEN_TITLE, mapOpen: false, best: 1240 };
  }
  if (name === 'map') {
    playFor(world, MAP_SECONDS);
    return { screen: SCREEN_PLAY, mapOpen: true, best: 1240 };
  }
  if (name === 'approach') {
    // Fly until a planet is close enough to scan, then freeze a scan pulse mid-ring.
    // Ignore the opening seconds: a planet can sit near the launch point.
    const steps = Math.floor(150 / STEP);
    for (let i = 0; i < steps; i += 1) {
      if (world.step(STEP, autopilot(world.state)) & EVENT_END) break;
      if (world.state.elapsed < 20) continue;
      const near = world.state.sites.find(
        (site) => site.kind === 'planet' && Math.hypot(site.x - world.state.ship.x, site.y - world.state.ship.y) < 320,
      );
      if (near) break;
    }
    world.state.scanPulse = 0.45;
    frameShipAndPlanet(world.state);
    return { screen: SCREEN_PLAY, mapOpen: false, best: 1240 };
  }
  if (name === 'end') {
    playFor(world, END_LIMIT_SECONDS);
    return { screen: SCREEN_OVER, mapOpen: false, best: world.state.credits };
  }
  // Cover: a busy mid-game — several sites surveyed, log full, ship beside a planet.
  // Fly in 1-second legs and stop just after the ship surveys a planet with at least
  // 3 sites already banked: the ship is close to a planet and the log is fresh.
  // Fall back to 100 seconds of flight.
  let surveyedBefore = 0;
  for (let t = 0; t < 100; t += 1) {
    playFor(world, 1);
    if (world.state.status !== 'playing') break;
    if (world.state.surveyedCount > surveyedBefore) {
      surveyedBefore = world.state.surveyedCount;
      const nearPlanet = world.state.sites.find(
        (site) => site.kind === 'planet' && site.surveyed
          && Math.hypot(site.x - world.state.ship.x, site.y - world.state.ship.y) < 500,
      );
      if (nearPlanet && world.state.surveyedCount >= 3) break;
    }
  }
  frameShipAndPlanet(world.state);
  return { screen: SCREEN_PLAY, mapOpen: false, best: 1240 };
}
