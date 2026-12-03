// shots.js — the four staged screenshots (?shot=1..4, or ?shot=start|play|
// finish|podium). Each preset places every car, the clock and the camera at
// fixed values so the same URL always renders the same frame.

import { TRACK, WORLD_WIDTH, WORLD_HEIGHT, pointAtDistance, startStraightAngle } from './track.js';
import { VIEW_WIDTH, VIEW_HEIGHT } from './render.js';

const SHOT_NAMES = { 1: 'start', 2: 'play', 3: 'finish', 4: 'podium', start: 'start', play: 'play', finish: 'finish', podium: 'podium' };

export function shotNameOf(query) {
  const raw = query.get('shot');
  if (!raw) return null;
  return SHOT_NAMES[raw] || null;
}

function placeOnTrack(car, arcDistance, lateral) {
  const p = pointAtDistance(arcDistance);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  car.x = p.x + nx * lateral;
  car.y = p.y + ny * lateral;
  car.angle = p.angle;
  car.trackIndex = Math.round(((((arcDistance % TRACK.length) + TRACK.length) % TRACK.length) / TRACK.length) * TRACK.count) % TRACK.count;
  car.lateral = lateral;
  car.arc = ((arcDistance % TRACK.length) + TRACK.length) % TRACK.length;
}

function addSkidTrail(state, car, count) {
  for (let i = 1; i <= count; i++) {
    const back = pointAtDistance(car.arc - i * 14);
    const nx = -Math.sin(back.angle);
    const ny = Math.cos(back.angle);
    state.skidMarks.push({
      x1: back.x + nx * (car.lateral - 9), y1: back.y + ny * (car.lateral - 9),
      x2: back.x + nx * (car.lateral + 9), y2: back.y + ny * (car.lateral + 9),
      alpha: 0.55 * (1 - i / count),
    });
  }
}

function addConfetti(state, count, seed) {
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const colors = ['#ffd54f', '#e53935', '#42a5f5', '#66bb6a', '#ab47bc'];
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: state.player.x + (rand() - 0.5) * 900,
      y: state.player.y + (rand() - 0.5) * 600,
      r: 3 + rand() * 5,
      color: colors[i % colors.length],
      alpha: 0.95,
    });
  }
}

function gridStart(state) {
  // 2x2 grid behind the line: player front-right, rivals around it.
  const grid = [
    [state.player, -20, 38],
    [state.cars[1], -20, -38],
    [state.cars[2], -95, 38],
    [state.cars[3], -95, -38],
  ];
  for (const [car, arc, lat] of grid) {
    placeOnTrack(car, arc, lat);
    car.angle = startStraightAngle();
    car.speed = 0;
    car.lap = 1;
  }
  // Close on the grid: the four cars, the chequered line and the grandstand
  // fill the frame; the minimap still shows the whole circuit.
  state.camera = { x: 700, y: 1400, scale: 0.72 };
  state.raceMs = 0;
  state.position = 2;
}

// Keep the view (mostly) inside the world so no flat background shows.
function clampCamera(cam) {
  const halfW = VIEW_WIDTH / 2 / cam.scale;
  const halfH = VIEW_HEIGHT / 2 / cam.scale;
  cam.x = Math.max(halfW - 200, Math.min(WORLD_WIDTH - halfW + 200, cam.x));
  cam.y = Math.max(halfH - 200, Math.min(WORLD_HEIGHT - halfH + 200, cam.y));
}

export function applyShot(state, name) {
  state.skidMarks.length = 0;
  state.particles.length = 0;
  state.banner = null;
  const [p, r1, r2, r3] = state.cars;

  if (name === 'start') {
    state.phase = 'countdown';
    state.countdownLights = 1;
    state.countdownLabel = '3';
    gridStart(state);
    p.lastLapMs = 0;
    p.bestLapMs = 0;
  } else if (name === 'play') {
    state.phase = 'racing';
    // Mid-race in the S-bend: the player dives inside rival Juno.
    const corner = TRACK.length * 0.42;
    placeOnTrack(p, corner, -30);
    placeOnTrack(r2, corner + 55, 28);
    placeOnTrack(r1, corner + 260, -20);
    placeOnTrack(r3, corner - 190, 40);
    p.speed = 470;
    r2.speed = 430;
    r1.speed = 460;
    r3.speed = 420;
    p.lap = 2;
    r1.lap = 2; r2.lap = 2; r3.lap = 2;
    p.lastLapMs = 17382;
    p.bestLapMs = 17382;
    state.raceMs = 26300;
    state.position = 2;
    addSkidTrail(state, p, 14);
    state.camera = { x: p.x + Math.cos(p.angle) * 120, y: p.y + Math.sin(p.angle) * 120, scale: 0.85 };
  } else if (name === 'finish') {
    state.phase = 'racing';
    // Final lap, crossing the chequered line at full speed.
    placeOnTrack(p, 26, -12);
    placeOnTrack(r1, -160, 30);
    placeOnTrack(r2, -320, -25);
    placeOnTrack(r3, -540, 20);
    p.speed = 545;
    r1.speed = 500; r2.speed = 490; r3.speed = 470;
    p.lap = 3;
    r1.lap = 3; r2.lap = 3; r3.lap = 3;
    p.lastLapMs = 16666;
    p.bestLapMs = 16649;
    state.raceMs = 50600;
    state.position = 1;
    state.banner = { text: 'FINISH!', sub: 'You take the chequered flag', color: '#ffd54f' };
    addSkidTrail(state, p, 8);
    addConfetti(state, 90, 4242);
    state.camera = { x: p.x + Math.cos(p.angle) * 140, y: p.y + Math.sin(p.angle) * 140, scale: 0.85 };
  } else if (name === 'podium') {
    state.phase = 'finished';
    placeOnTrack(p, 120, 0);
    p.speed = 0;
    p.lap = 3;
    p.lastLapMs = 16649;
    p.bestLapMs = 16649;
    state.raceMs = 50698;
    state.position = 1;
    state.standings = [
      { name: 'YOU', color: '#1565c0', finishMs: 50698 },
      { name: 'MARA', color: '#e5484d', finishMs: 51183 },
      { name: 'JUNO', color: '#f5a524', finishMs: 51340 },
      { name: 'KAI', color: '#7c5cff', finishMs: 51196 },
    ];
    addConfetti(state, 140, 999);
    state.camera = { x: 1400, y: 900, scale: Math.min(1280 / 2800, 900 / 1800) };
  }
  clampCamera(state.camera);
}
