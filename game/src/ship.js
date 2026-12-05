// The survey ship's flight model: rotate, thrust and drift. Velocity persists between
// thrusts, so a route is a decision — burn to go, burn again to stop — and a waypoint
// steers the ship for the player while manual input always wins.
import { SHIP, WORLD } from './config.js';

function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Advance the ship one fixed step. `input` is {turn (-1, 0, 1), thrust, brake, waypoint}:
 * a waypoint auto-turns and auto-thrusts toward it until manual steering takes over.
 */
export function stepShip(state, input, dt) {
  const ship = state.ship;
  let turn = input.turn;
  let thrust = input.thrust;
  const waypoint = state.waypoint;

  if (waypoint && turn === 0 && !input.thrust && !input.brake) {
    const dx = waypoint.x - ship.x;
    const dy = waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (dist < 90) {
      state.waypoint = null;
    } else {
      const want = Math.atan2(dy, dx);
      const diff = angleDiff(want, ship.angle);
      turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
      if (Math.abs(diff) < 0.45) thrust = true;
      if (dist < 320 && speed > 150) thrust = false;
    }
  }

  ship.angle += turn * SHIP.turnSpeed * dt;
  ship.thrusting = false;
  ship.braking = false;
  if (thrust && state.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
    state.fuel = Math.max(0, state.fuel - SHIP.fuelBurn * dt);
    ship.thrusting = true;
  }
  if (input.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const cut = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
      ship.braking = true;
    }
  }

  // Gentle drag keeps drift honest without killing it; soft cap on top speed.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 40) { ship.x = WORLD.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 40) { ship.y = WORLD.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // The camera chases the ship and stops at the map's edge.
  state.camera.x += (ship.x - state.camera.x) * Math.min(1, 5 * dt);
  state.camera.y += (ship.y - state.camera.y) * Math.min(1, 5 * dt);
}
