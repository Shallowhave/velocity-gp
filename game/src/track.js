// track.js — the Ember Circuit: a closed-loop track built from a Catmull-Rom
// spline through hand-placed control points. All distances are world pixels;
// the world is 2800 x 1800 and the track is about 150 px wide.

export const WORLD_WIDTH = 2800;
export const WORLD_HEIGHT = 1800;
export const TRACK_HALF_WIDTH = 88;
export const TOTAL_LAPS = 3;

// Control points of the circuit, in order. The main straight runs along the
// bottom (y ~ 1480) where the start/finish line sits; the loop then climbs
// through a hairpin, an S-bend and a fast sweeper back to the straight.
const CONTROL_POINTS = [
  [430, 1482],
  [980, 1485],
  [1560, 1485],
  [2100, 1400],
  [2430, 1140],
  [2520, 790],
  [2380, 520],
  [2060, 360],
  [1720, 430],
  [1480, 290],
  [1120, 310],
  [830, 460],
  [590, 660],
  [700, 920],
  [440, 1060],
  [300, 1260],
];

const SAMPLES_PER_SEGMENT = 26;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCenterline() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      const t = s / SAMPLES_PER_SEGMENT;
      const [x, y] = catmullRom(p0, p1, p2, p3, t);
      samples.push({ x, y, angle: 0, curv: 0, dist: 0 });
    }
  }
  // Tangent angle, curvature and cumulative distance per sample.
  const count = samples.length;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    samples[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
    const prev = samples[(i - 1 + count) % count];
    samples[i].dist = total;
    total += Math.hypot(samples[i].x - prev.x, samples[i].y - prev.y);
  }
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 2 + count) % count];
    const b = samples[(i + 2) % count];
    let d = b.angle - a.angle;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const seg = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    samples[i].curv = d / seg;
  }
  return { samples, length: total, count };
}

export const TRACK = buildCenterline();

// Arc-length position of a sample index.
export function sampleDistance(index) {
  return TRACK.samples[((index % TRACK.count) + TRACK.count) % TRACK.count].dist;
}

// Interpolated point on the centerline at arc distance s (wraps around).
export function pointAtDistance(s) {
  const len = TRACK.length;
  let d = ((s % len) + len) % len;
  const samples = TRACK.samples;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= d) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const segLen = (b.dist - a.dist + len) % len || 1;
  const t = Math.min(1, Math.max(0, (d - a.dist) / segLen));
  let ang = b.angle - a.angle;
  while (ang > Math.PI) ang -= 2 * Math.PI;
  while (ang < -Math.PI) ang += 2 * Math.PI;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle + ang * t,
    curv: a.curv + (b.curv - a.curv) * t,
  };
}

// Nearest centerline sample to (x, y), searching a window around a hint index.
// Returns { index, lateral, distance } where lateral is signed: positive is
// to the left of the direction of travel.
export function nearestOnTrack(x, y, hintIndex) {
  const samples = TRACK.samples;
  const count = samples.length;
  const window = 48;
  let best = hintIndex;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((hintIndex + k) % count) + count) % count;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const s = samples[best];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  const lateral = (x - s.x) * nx + (y - s.y) * ny;
  return { index: best, lateral, distance: Math.sqrt(bestD2) };
}

// Is (x, y) on the asphalt? Returns lateral offset from the centerline.
export function trackInfoAt(x, y, hintIndex) {
  const near = nearestOnTrack(x, y, hintIndex);
  const onTrack = Math.abs(near.lateral) <= TRACK_HALF_WIDTH;
  return { ...near, onTrack };
}

// Tangent of the main straight just past the line: the grid sits on the
// bend into the straight, so cars aim along the straight, not into the wall.
export function startStraightAngle() {
  return pointAtDistance(100).angle;
}

// Curvature ahead of a sample: the sharpest bend within lookahead samples.
// Used by rivals and the autopilot to brake early for corners.
export function maxCurvatureAhead(index, lookahead) {
  let max = 0;
  for (let k = 0; k < lookahead; k++) {
    const c = Math.abs(TRACK.samples[(index + k) % TRACK.count].curv);
    if (c > max) max = c;
  }
  return max;
}
