// rivals.js — three AI drivers who race the centerline. Each holds a racing
// line offset and a pace factor, brakes early for corners, and rubber-bands
// gently so the field stays close for a whole race.

import { TRACK, pointAtDistance, maxCurvatureAhead, startStraightAngle } from './track.js';
import { createCar, stepCar, PLAYER_TOP_SPEED } from './car.js';

export const RIVAL_DEFS = [
  { name: 'MARA', color: '#e5484d', pace: 0.965, offset: -34 },
  { name: 'JUNO', color: '#f5a524', pace: 0.985, offset: 30 },
  { name: 'KAI', color: '#7c5cff', pace: 1.0, offset: 0 },
];

export function createRivals() {
  const gridAngle = startStraightAngle();
  return RIVAL_DEFS.map((def, i) => {
    const start = pointAtDistance(-(i + 1) * 70);
    const car = createCar(start.x, start.y, gridAngle, def.color, def.name);
    car.pace = def.pace;
    car.lineOffset = def.offset;
    car.arc = TRACK.length - (i + 1) * 70; // arc distance along the track
    car.trackIndex = Math.round(((TRACK.length - (i + 1) * 70) / TRACK.length) * TRACK.count) % TRACK.count;
    return car;
  });
}

// Steer a rival toward a lookahead point on its racing line and pick a
// corner-safe target speed. playerProgress is the player's total progress,
// used only for the gentle rubber-band.
export function stepRival(car, dt, playerProgress) {
  const lookahead = 150 + Math.abs(car.speed) * 0.55;
  const target = pointAtDistance(car.arc + lookahead);
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * car.lineOffset;
  const ty = target.y + ny * car.lineOffset;

  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake early: the sharper the bend ahead, the lower the target speed.
  const ahead = maxCurvatureAhead(car.trackIndex, 26);
  let targetSpeed = PLAYER_TOP_SPEED * car.pace;
  if (ahead > 0.0016) targetSpeed = Math.min(targetSpeed, 300);
  else if (ahead > 0.0011) targetSpeed = Math.min(targetSpeed, 400);
  else if (ahead > 0.0007) targetSpeed = Math.min(targetSpeed, 480);

  // Rubber-band: a rival far ahead eases off, one far behind pushes on.
  const gap = playerProgress - car.totalProgress;
  if (gap > 900) targetSpeed *= 1.06;
  else if (gap < -900) targetSpeed *= 0.94;

  const input = {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 25 ? 1 : 0,
    steer,
  };
  stepCar(car, input, dt, PLAYER_TOP_SPEED * car.pace);

  // Rivals are glued to the racing line: keep their arc position honest.
  const moved = car.speed * dt;
  car.arc = (car.arc + moved + TRACK.length) % TRACK.length;
}
