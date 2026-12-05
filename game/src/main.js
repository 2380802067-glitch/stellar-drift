// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the star map. ?shot=cover|approach|map|start|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_END, EVENT_HIT, EVENT_LOW_FUEL, EVENT_REFUEL, EVENT_SCAN, EVENT_SURVEY } from './world.js';
import { ACTION_CONFIRM, ACTION_MAP, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { playEnd, playHit, playRefuel, playScan, playSurvey } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { best: scene.best, mapOpen: scene.mapOpen, now: 1200 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let mapOpen = false;
  let accumulator = 0;
  let last = performance.now();
  let titleDrift = 0;

  // A click in logical view coordinates (0..1280, 0..720) to a world point: on the star
  // map overlay it lands on the map, otherwise it lands through the camera.
  function toWorld(x, y) {
    if (mapOpen) {
      const inner = { x: 160, y: 126, w: 960, h: 480 };
      const scale = Math.min(inner.w / WORLD.width, inner.h / WORLD.height);
      const ox = inner.x + (inner.w - WORLD.width * scale) / 2;
      const oy = inner.y + (inner.h - WORLD.height * scale) / 2;
      if (x < ox || x > ox + WORLD.width * scale || y < oy || y > oy + WORLD.height * scale) return null;
      return { x: (x - ox) / scale, y: (y - oy) / scale };
    }
    const cam = world.state.camera;
    return { x: cam.x + (x - VIEW.width / 2), y: cam.y + (y - VIEW.height / 2) };
  }

  const input = createInput(canvas, (x, y) => toWorld(x, y));

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    mapOpen = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Survey launched. Scan planets and anomalies before the window closes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.credits > best) {
      best = world.state.credits;
      saveBest(best);
    }
    playEnd(world.state.status === 'won');
    announce(`Mission over. ${world.state.endReason} Credits ${world.state.credits}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const waypoint = input.takeWaypoint();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_SCAN)) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM | ACTION_SCAN)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_MAP) {
      mapOpen = !mapOpen;
      announce(mapOpen ? 'Star map open.' : 'Star map closed.');
    }
    if (waypoint) world.state.waypoint = waypoint;
    if (actions & ACTION_SCAN) pendingScan = true;
  }

  let pendingScan = false;

  function step() {
    if (screen === SCREEN_TITLE) {
      // Slow drift around the home station behind the title panel.
      titleDrift += STEP;
      world.state.camera.x = WORLD.width / 2 + Math.cos(titleDrift * 0.12) * 500;
      world.state.camera.y = WORLD.height / 2 + Math.sin(titleDrift * 0.12) * 320;
      return;
    }
    const scan = pendingScan;
    pendingScan = false;
    const events = world.step(STEP, {
      turn: input.turn(),
      thrust: input.thrusting(),
      brake: input.braking(),
      scan,
      waypoint: null,
    });
    if (events & EVENT_SCAN) playScan();
    if (events & EVENT_SURVEY) playSurvey();
    if (events & EVENT_HIT) {
      playHit();
      announce(`Hull strike. Hull ${Math.round(world.state.hull)} percent.`);
    }
    if (events & EVENT_REFUEL) playRefuel();
    if (events & EVENT_LOW_FUEL) announce('Warning: fuel below 20 percent.');
    if (events & EVENT_END) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (screen === SCREEN_PAUSED) {
      // Keep the paused frame alive without advancing the world.
      renderer.draw(world.state, screen, { best, mapOpen, now });
      return;
    }
    renderer.draw(world.state, screen, { best, mapOpen, now });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A small handle for automated play-tests (and for players poking at the game):
  // the world and the current screen / map state, read-only from outside.
  window.__stellarDrift = {
    world,
    getScreen: () => screen,
    isMapOpen: () => mapOpen,
  };

  announce('Stellar Drift. Press Space or click to launch your survey.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
