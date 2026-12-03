// main.js — Velocity GP: boots the game, runs the loop, counts laps and
// owns the race state. Keyboard (arrows/WASD) and mouse (buttons) drive it;
// ?shot=1..4 freezes a staged frame for screenshots; ?autopilot=1 lets the
// player car drive itself (demo mode, also used by the play-test).

import { TRACK, TOTAL_LAPS, pointAtDistance, sampleDistance, maxCurvatureAhead, startStraightAngle } from './track.js';
import { createCar, stepCar, speedKmh, PLAYER_TOP_SPEED } from './car.js';
import { createRivals, stepRival } from './rivals.js';
import { createSoundEngine } from './audio.js';
import { renderScenery } from './scenery.js';
import { drawGame, VIEW_WIDTH, VIEW_HEIGHT } from './render.js';
import { shotNameOf, applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const scenery = renderScenery();
const sound = createSoundEngine();
const query = new URLSearchParams(window.location.search);

const state = {
  phase: 'menu', // menu | countdown | racing | finished
  cars: [],
  player: null,
  camera: { x: 1400, y: 900, scale: 0.45 },
  skidMarks: [],
  particles: [],
  raceMs: 0,
  raceStartMs: 0,
  countdownLights: 0,
  countdownLabel: '',
  countdownAtMs: 0,
  banner: null,
  bannerUntilMs: 0,
  position: 4,
  standings: [],
  nowMs: 0,
  autopilot: query.get('autopilot') === '1',
  shotFrozen: false,
};

function resetRace() {
  const rivals = createRivals();
  const start = pointAtDistance(-24);
  const snx = -Math.sin(start.angle);
  const sny = Math.cos(start.angle);
  const player = createCar(start.x + snx * 34, start.y + sny * 34, startStraightAngle(), '#1565c0', 'YOU');
  player.trackIndex = 0;
  player.lap = 1;
  state.cars = [player, ...rivals];
  state.player = player;
  state.skidMarks = [];
  state.particles = [];
  state.raceMs = 0;
  state.banner = null;
  state.standings = [];
  state.position = 4;
  // Rivals start a little ahead on the grid, like a real standing start.
  const grid = [[rivals[0], -20, -38], [rivals[1], -95, 38], [rivals[2], -95, -38]];
  for (const [car, arc, lat] of grid) {
    const p = pointAtDistance(arc);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    car.x = p.x + nx * lat;
    car.y = p.y + ny * lat;
    car.angle = startStraightAngle();
    car.lap = 1;
  }
}

// --- Input ---------------------------------------------------------------
const keys = new Set();
const PLAYER_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];

window.addEventListener('keydown', (e) => {
  if (PLAYER_KEYS.includes(e.code)) e.preventDefault();
  sound.unlock();
  if (e.code === 'KeyM') {
    sound.toggleMute();
    return;
  }
  if (e.code === 'KeyR' && (state.phase === 'racing' || state.phase === 'finished')) {
    startCountdown();
    return;
  }
  if (e.code === 'Space' || e.code === 'Enter') {
    if (state.phase === 'menu') startCountdown();
    else if (state.phase === 'finished') startCountdown();
    return;
  }
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('click', (e) => {
  sound.unlock();
  if (state.phase !== 'menu') return;
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * VIEW_WIDTH;
  const y = ((e.clientY - rect.top) / rect.height) * VIEW_HEIGHT;
  if (x > VIEW_WIDTH / 2 - 110 && x < VIEW_WIDTH / 2 + 110 && y > 470 && y < 534) {
    sound.click();
    startCountdown();
  }
});
canvas.addEventListener('mousedown', () => sound.unlock());

// --- Race flow -------------------------------------------------------------
function startCountdown() {
  resetRace();
  state.phase = 'countdown';
  state.countdownAtMs = performance.now();
  state.countdownLights = 0;
  state.countdownLabel = '';
  state.camera = { x: 1400, y: 900, scale: Math.min(VIEW_WIDTH / 2800, VIEW_HEIGHT / 1800) };
}

function goRacing() {
  state.phase = 'racing';
  state.raceStartMs = performance.now();
  state.player.lapStartTime = 0;
  state.banner = { text: 'GO!', sub: '', color: '#66bb6a' };
  state.bannerUntilMs = performance.now() + 900;
  sound.countdownBeep(true);
}

function finishRace() {
  const player = state.player;
  player.finished = true;
  player.finishMs = state.raceMs;
  // Rivals keep their order by progress; anyone not finished gets the
  // player's time plus their gap, so the table is complete.
  const order = [...state.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  state.standings = order.map((car) => ({
    name: car.name,
    color: car.color,
    finishMs: car.finished ? car.finishMs : state.raceMs + Math.round((player.totalProgress - car.totalProgress) / 2),
  }));
  state.position = order.indexOf(player) + 1;
  state.phase = 'finished';
  state.banner = null;
  sound.fanfare();
  spawnConfetti(160);
}

function spawnConfetti(count) {
  const colors = ['#ffd54f', '#e53935', '#42a5f5', '#66bb6a', '#ab47bc'];
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: state.player.x + (Math.random() - 0.5) * 1000,
      y: state.player.y + (Math.random() - 0.5) * 700,
      r: 3 + Math.random() * 5,
      color: colors[i % colors.length],
      alpha: 0.95,
      vx: (Math.random() - 0.5) * 30,
      vy: 20 + Math.random() * 40,
    });
  }
}

// --- Lap counting ----------------------------------------------------------
// A lap counts when the car crosses the start line (sample index wraps from
// the last stretch to the first) having passed the halfway checkpoint.
const HALF = Math.floor(TRACK.count / 2);
function updateLap(car, prevIndex) {
  if (car.finished) return;
  const idx = car.trackIndex;
  if (idx > HALF && idx < HALF + 60) car.passedHalf = true;
  if (prevIndex > TRACK.count - 40 && idx < 40 && car.passedHalf) {
    car.passedHalf = false;
    const now = state.raceMs;
    const lapMs = now - car.lapStartTime;
    car.lapStartTime = now;
    if (car.lap > 1 || lapMs > 5000) {
      car.lastLapMs = lapMs;
      if (!car.bestLapMs || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    }
    car.lap += 1;
    if (car === state.player) {
      if (car.lap > TOTAL_LAPS) {
        finishRace();
        return;
      }
      state.banner = { text: car.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`, sub: '', color: '#ffffff' };
      state.bannerUntilMs = performance.now() + 1400;
      sound.lapBeep();
    }
  }
  car.totalProgress = (car.lap - 1) * TRACK.length + sampleDistance(idx);
}

// --- Autopilot (demo mode) ---------------------------------------------------
function autopilotInput(car) {
  const lookahead = 170 + Math.abs(car.speed) * 0.6;
  const target = pointAtDistance(sampleDistance(car.trackIndex) + lookahead);
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const ahead = maxCurvatureAhead(car.trackIndex, 26);
  let targetSpeed = PLAYER_TOP_SPEED;
  if (ahead > 0.0016) targetSpeed = 300;
  else if (ahead > 0.0011) targetSpeed = 400;
  else if (ahead > 0.0007) targetSpeed = 480;
  return {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 25 ? 1 : 0,
    steer: Math.max(-1, Math.min(1, diff * 2.6)),
  };
}

function playerInput() {
  if (state.autopilot) return autopilotInput(state.player);
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
  };
}

// --- Camera ------------------------------------------------------------------
function updateCamera(dt) {
  const player = state.player;
  const targetScale = state.phase === 'menu' || state.phase === 'countdown'
    ? Math.min(VIEW_WIDTH / 2800, VIEW_HEIGHT / 1800)
    : 0.85;
  const lookX = player.x + Math.cos(player.angle) * Math.min(160, Math.abs(player.speed) * 0.25);
  const lookY = player.y + Math.sin(player.angle) * Math.min(160, Math.abs(player.speed) * 0.25);
  const k = 1 - Math.pow(0.001, dt); // smooth follow
  state.camera.x += (lookX - state.camera.x) * k;
  state.camera.y += (lookY - state.camera.y) * k;
  state.camera.scale += (targetScale - state.camera.scale) * k;
  // Keep the view inside the world.
  const halfW = VIEW_WIDTH / 2 / state.camera.scale;
  const halfH = VIEW_HEIGHT / 2 / state.camera.scale;
  state.camera.x = Math.max(halfW - 260, Math.min(2800 - halfW + 260, state.camera.x));
  state.camera.y = Math.max(halfH - 260, Math.min(1800 - halfH + 260, state.camera.y));
}

// --- Main loop ---------------------------------------------------------------
let lastTs = performance.now();

function frame(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;
  state.nowMs = ts;

  if (state.phase === 'countdown') {
    const elapsed = ts - state.countdownAtMs;
    const step = Math.floor(elapsed / 700);
    if (step !== state.countdownLights && step <= 3) {
      state.countdownLights = step;
      if (step >= 1 && step <= 3) {
        state.countdownLabel = String(4 - step);
        sound.countdownBeep(false);
      }
    }
    if (elapsed >= 2800) goRacing();
  }

  if (state.phase === 'racing') {
    state.raceMs = ts - state.raceStartMs;
    if (state.banner && ts > state.bannerUntilMs) state.banner = null;
  }

  if (state.phase === 'racing') {
    const prevIndices = state.cars.map((c) => c.trackIndex);
    stepCar(state.player, playerInput(), dt);
    for (let i = 1; i < state.cars.length; i++) {
      stepRival(state.cars[i], dt, state.player.totalProgress);
    }
    state.cars.forEach((car, i) => updateLap(car, prevIndices[i]));

    // Skid marks and dust while drifting or off track.
    const p = state.player;
    if (p.drifting || (p.offTrack && Math.abs(p.speed) > 120)) {
      const back = pointAtDistance(sampleDistance(p.trackIndex) - 24);
      const nx = -Math.sin(back.angle);
      const ny = Math.cos(back.angle);
      state.skidMarks.push({
        x1: back.x + nx * (p.lateral - 9), y1: back.y + ny * (p.lateral - 9),
        x2: back.x + nx * (p.lateral + 9), y2: back.y + ny * (p.lateral + 9),
        alpha: p.drifting ? 0.5 : 0.25,
      });
      if (state.skidMarks.length > 400) state.skidMarks.splice(0, state.skidMarks.length - 400);
      if (p.offTrack) {
        state.particles.push({ x: p.x, y: p.y, r: 4 + Math.random() * 5, color: '#a1887f', alpha: 0.5, vx: 0, vy: 0 });
      }
    }

    // Positions by total progress.
    const order = [...state.cars].sort((a, b) => b.totalProgress - a.totalProgress);
    state.position = order.indexOf(state.player) + 1;

    sound.updateEngine(Math.abs(state.player.speed) / PLAYER_TOP_SPEED, state.player.slip);
  }

  // Particles drift and fade.
  for (const pt of state.particles) {
    pt.x += (pt.vx || 0) * dt;
    pt.y += (pt.vy || 0) * dt;
    pt.alpha -= dt * 0.25;
  }
  state.particles = state.particles.filter((pt) => pt.alpha > 0);

  updateCamera(dt);
  drawGame(ctx, state, scenery);
  window.__race = {
    phase: state.phase,
    lap: state.player.lap,
    speedKmh: speedKmh(state.player),
    position: state.position,
    raceMs: state.raceMs,
    bestLapMs: state.player.bestLapMs,
    lastLapMs: state.player.lastLapMs,
    playerX: state.player.x,
    playerY: state.player.y,
    offTrack: state.player.offTrack,
    finished: state.player.finished,
    standings: state.standings,
  };
  if (!state.shotFrozen) requestAnimationFrame(frame);
}

// --- Boot --------------------------------------------------------------------
resetRace();
const shot = shotNameOf(query);
if (shot) {
  applyShot(state, shot);
  state.shotFrozen = true;
  state.nowMs = performance.now();
  drawGame(ctx, state, scenery);
  window.__race = {
    phase: state.phase,
    lap: state.player.lap,
    speedKmh: speedKmh(state.player),
    position: state.position,
    raceMs: state.raceMs,
    bestLapMs: state.player.bestLapMs,
    lastLapMs: state.player.lastLapMs,
    playerX: state.player.x,
    playerY: state.player.y,
    offTrack: state.player.offTrack,
    finished: state.player.finished,
    standings: state.standings,
    shot,
  };
  window.__raceReady = true;
} else {
  if (state.autopilot) startCountdown();
  requestAnimationFrame(frame);
  window.__raceReady = true;
}
