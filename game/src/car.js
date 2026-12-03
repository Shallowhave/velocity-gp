// car.js — arcade car physics shared by the player and the rival drivers.
// The car is a point with a heading; steering bites harder at low speed,
// grass drags, and the walls scrape speed off instead of stopping the car.

import { TRACK, TRACK_HALF_WIDTH, nearestOnTrack } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

export const PLAYER_TOP_SPEED = 560; // px/s, about 215 km/h on the HUD
export const PLAYER_ACCEL = 300;
export const PLAYER_BRAKE = 620;
export const PLAYER_REVERSE_TOP = 140;

export function createCar(x, y, angle, color, name) {
  return {
    x, y, angle,
    speed: 0,
    steer: 0, // -1..1, smoothed
    color, name,
    // Track progress, for laps and positions.
    trackIndex: 0,
    lateral: 0,
    lap: 1,
    lapStartTime: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    totalProgress: 0, // lap * samples + index, monotonic while racing
    finished: false,
    finishMs: 0,
    // Feel.
    drifting: false,
    offTrack: false,
    scraping: false,
    slip: 0,
  };
}

// One physics step. input: { throttle 0..1, brake 0..1, steer -1..1 }.
// dt is seconds. Returns nothing; mutates the car.
export function stepCar(car, input, dt, topSpeed = PLAYER_TOP_SPEED) {
  const onGrassBefore = car.offTrack;

  // Steering smooths toward the input; grip falls off at high speed.
  const steerTarget = input.steer || 0;
  car.steer += (steerTarget - car.steer) * Math.min(1, dt * 9);
  const speedFactor = Math.max(0.35, 1 - Math.abs(car.speed) / (topSpeed * 1.6));
  const turnRate = 2.9 * speedFactor;
  // No steering authority when standing still; reversing flips the turn.
  const grip = Math.min(1, Math.abs(car.speed) / 120);
  car.angle += car.steer * turnRate * grip * dt * (car.speed < 0 ? -1 : 1);

  // Longitudinal forces.
  if (input.throttle > 0) {
    car.speed += PLAYER_ACCEL * input.throttle * dt * (car.offTrack ? 0.45 : 1);
  }
  if (input.brake > 0) {
    if (car.speed > 5) car.speed -= PLAYER_BRAKE * input.brake * dt;
    else car.speed -= PLAYER_ACCEL * 0.55 * input.brake * dt; // reverse
  }
  // Drag and rolling resistance.
  car.speed -= car.speed * (car.offTrack ? 0.9 : 0.22) * dt;
  if (!input.throttle && !input.brake) car.speed -= car.speed * 0.55 * dt;

  const cap = car.offTrack ? topSpeed * 0.52 : topSpeed;
  if (car.speed > cap) car.speed = cap;
  if (car.speed < -PLAYER_REVERSE_TOP) car.speed = -PLAYER_REVERSE_TOP;
  if (Math.abs(car.speed) < 2 && !input.throttle && !input.brake) car.speed = 0;

  // Drift: hard steering at speed scrubs speed and lays rubber.
  const lateralG = Math.abs(car.steer) * Math.abs(car.speed);
  car.drifting = lateralG > 330 && Math.abs(car.speed) > 240;
  if (car.drifting) {
    car.speed -= car.speed * 0.25 * dt;
    car.slip = Math.min(1, car.slip + dt * 6);
  } else {
    car.slip = Math.max(0, car.slip - dt * 4);
  }

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Track contact: grass slows, the wall scrapes.
  const near = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  car.offTrack = Math.abs(near.lateral) > TRACK_HALF_WIDTH;
  car.scraping = false;
  const wallLimit = TRACK_HALF_WIDTH - CAR_WIDTH / 2 - 2;
  if (Math.abs(near.lateral) > wallLimit) {
    const s = TRACK.samples[near.index];
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const push = (Math.abs(near.lateral) - wallLimit) * Math.sign(near.lateral);
    car.x -= nx * push;
    car.y -= ny * push;
    car.lateral = near.lateral - push;
    if (Math.abs(car.speed) > 60) {
      car.speed *= Math.max(0.6, 1 - 1.4 * dt);
      car.scraping = true;
    }
  }
  if (onGrassBefore !== car.offTrack) car.slip = Math.max(car.slip, car.offTrack ? 0.4 : 0);
}

// HUD speed in km/h.
export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * 0.385);
}
