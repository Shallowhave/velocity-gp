// render.js — draws the whole race: the pre-rendered scenery, the asphalt
// with red/white curbs and the chequered start line, the cars with shadows
// and skid marks, then the HUD, the minimap and the race overlays.

import { TRACK, TRACK_HALF_WIDTH, WORLD_WIDTH, WORLD_HEIGHT, TOTAL_LAPS } from './track.js';
import { CAR_LENGTH, CAR_WIDTH, speedKmh } from './car.js';

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 900;

function edgePoints(side) {
  const pts = [];
  const samples = TRACK.samples;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    pts.push([s.x + nx * TRACK_HALF_WIDTH * side, s.y + ny * TRACK_HALF_WIDTH * side]);
  }
  return pts;
}

function tracePath(ctx, pts, close = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}

function drawTrack(ctx) {
  const samples = TRACK.samples;
  const left = edgePoints(1);
  const right = edgePoints(-1);

  // Asphalt ribbon.
  ctx.fillStyle = '#3d414c';
  tracePath(ctx, [...left, ...right.reverse()]);
  ctx.fill();
  // Inner asphalt tone.
  ctx.strokeStyle = '#454a56';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 - 16;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
  ctx.stroke();

  // Edge lines.
  ctx.strokeStyle = '#f5f5f5';
  ctx.lineWidth = 4;
  tracePath(ctx, left);
  ctx.stroke();
  tracePath(ctx, right);
  ctx.stroke();

  // Dashed centre line.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Red/white curbs on the outside of the sharp corners.
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (Math.abs(s.curv) < 0.0011) continue;
    if (i % 2) continue;
    const side = s.curv > 0 ? -1 : 1;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const cx = s.x + nx * TRACK_HALF_WIDTH * side;
    const cy = s.y + ny * TRACK_HALF_WIDTH * side;
    const step = Math.floor(i / 2) % 2 === 0;
    ctx.fillStyle = step ? '#e53935' : '#fafafa';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.angle);
    ctx.fillRect(-9, -11, 18, 22);
    ctx.restore();
  }

  // Chequered start/finish line across the main straight.
  const s0 = samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle + Math.PI / 2);
  const rows = 2;
  const cols = 10;
  const cw = (TRACK_HALF_WIDTH * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(-TRACK_HALF_WIDTH + c * cw, -14 + r * 14, cw, 14);
    }
  }
  ctx.restore();

  // Start gantry.
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  ctx.fillStyle = '#263238';
  ctx.fillRect(-8, -TRACK_HALF_WIDTH - 26, 16, 14);
  ctx.fillRect(-8, TRACK_HALF_WIDTH + 12, 16, 14);
  ctx.fillStyle = '#eceff1';
  ctx.fillRect(-8, -TRACK_HALF_WIDTH - 26, 16, 40 + TRACK_HALF_WIDTH * 2);
  ctx.restore();
}

function drawCar(ctx, car, isPlayer, timeMs) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 5, CAR_LENGTH / 2, CAR_WIDTH / 2, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Body with a speed-line stretch at pace.
  const stretch = Math.min(4, Math.abs(car.speed) / 140);
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2 - stretch, -CAR_WIDTH / 2, CAR_LENGTH + stretch, CAR_WIDTH, 7);
  ctx.fill();
  // Nose stripe and cockpit.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(CAR_LENGTH / 2 - 14, -CAR_WIDTH / 2 + 3, 9, CAR_WIDTH - 6);
  ctx.fillStyle = '#1a1d24';
  ctx.beginPath();
  ctx.roundRect(-6, -8, 16, 16, 5);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = '#1a1d24';
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 3, 6, CAR_WIDTH + 6);
  // Wheels.
  ctx.fillStyle = '#14161a';
  const wheelY = [-CAR_WIDTH / 2 - 1, CAR_WIDTH / 2 - 3];
  for (const wy of wheelY) {
    ctx.fillRect(CAR_LENGTH / 2 - 15, wy, 12, 6);
    ctx.fillRect(-CAR_LENGTH / 2 + 3, wy, 12, 6);
  }
  // Headlight glow at speed.
  if (Math.abs(car.speed) > 200) {
    ctx.fillStyle = 'rgba(255,244,180,0.25)';
    ctx.beginPath();
    ctx.moveTo(CAR_LENGTH / 2, -8);
    ctx.lineTo(CAR_LENGTH / 2 + 46, -20);
    ctx.lineTo(CAR_LENGTH / 2 + 46, 20);
    ctx.lineTo(CAR_LENGTH / 2, 8);
    ctx.closePath();
    ctx.fill();
  }
  // Player marker: a gold chevron above the car.
  if (isPlayer) {
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.moveTo(0, -CAR_WIDTH / 2 - 16);
    ctx.lineTo(-8, -CAR_WIDTH / 2 - 28);
    ctx.lineTo(8, -CAR_WIDTH / 2 - 28);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Driver name tag.
  ctx.save();
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(car.name, car.x + 1, car.y - CAR_WIDTH / 2 - 33 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(car.name, car.x, car.y - CAR_WIDTH / 2 - 33);
  ctx.restore();
}

function formatTime(ms) {
  if (ms == null || !isFinite(ms) || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const mm = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}

function drawMinimap(ctx, cars, player) {
  const w = 218;
  const h = 142;
  const x0 = VIEW_WIDTH - w - 18;
  const y0 = 18;
  const scale = Math.min(w / WORLD_WIDTH, h / WORLD_HEIGHT);
  const ox = x0 + (w - WORLD_WIDTH * scale) / 2;
  const oy = y0 + (h - WORLD_HEIGHT * scale) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Track ribbon.
  ctx.strokeStyle = '#eceff1';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  TRACK.samples.forEach((s, i) => {
    const px = ox + s.x * scale;
    const py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  // Car dots.
  for (const car of cars) {
    ctx.fillStyle = car === player ? '#ffd54f' : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car === player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER CIRCUIT', x0 + 10, y0 + h - 8);
  ctx.restore();
}

function drawHud(ctx, state) {
  const player = state.player;
  const pos = state.position;
  const posColor = pos === 1 ? '#ffd54f' : '#ffffff';

  // Lap + position, top left.
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.beginPath();
  ctx.roundRect(18, 18, 250, 92, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 34, 44);
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText(`${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 34, 88);
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillStyle = posColor;
  ctx.textAlign = 'right';
  ctx.fillText(`P${pos}`, 250, 86);
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillStyle = '#b0bec5';
  ctx.fillText(pos === 1 ? 'LEADING' : `${['', '1st', '2nd', '3rd', '4th'][pos]} PLACE`, 250, 58);
  ctx.restore();

  // Speed, bottom right.
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.beginPath();
  ctx.roundRect(VIEW_WIDTH - 238, VIEW_HEIGHT - 118, 220, 100, 12);
  ctx.fill();
  const kmh = speedKmh(player);
  ctx.fillStyle = player.offTrack ? '#ff8a65' : '#ffffff';
  ctx.font = 'bold 52px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_WIDTH - 66, VIEW_HEIGHT - 48);
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillStyle = '#b0bec5';
  ctx.fillText('km/h', VIEW_WIDTH - 34, VIEW_HEIGHT - 48);
  // Speed bar.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(VIEW_WIDTH - 220, VIEW_HEIGHT - 34, 184, 8);
  ctx.fillStyle = kmh > 180 ? '#ff5252' : kmh > 120 ? '#ffb300' : '#66bb6a';
  ctx.fillRect(VIEW_WIDTH - 220, VIEW_HEIGHT - 34, 184 * Math.min(1, kmh / 220), 8);
  ctx.restore();

  // Times, bottom left.
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.beginPath();
  ctx.roundRect(18, VIEW_HEIGHT - 118, 300, 100, 12);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillStyle = '#b0bec5';
  ctx.fillText('RACE TIME', 34, VIEW_HEIGHT - 88);
  ctx.fillText('LAST LAP', 34, VIEW_HEIGHT - 62);
  ctx.fillText('BEST LAP', 34, VIEW_HEIGHT - 36);
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(formatTime(state.raceMs), 150, VIEW_HEIGHT - 88);
  ctx.fillText(formatTime(player.lastLapMs), 150, VIEW_HEIGHT - 62);
  ctx.fillStyle = '#ffd54f';
  ctx.fillText(formatTime(player.bestLapMs), 150, VIEW_HEIGHT - 36);
  ctx.restore();

  // Off-track warning.
  if (player.offTrack && state.phase === 'racing') {
    ctx.save();
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a65';
    ctx.fillText('OFF TRACK — SLOWING DOWN', VIEW_WIDTH / 2, 120);
    ctx.restore();
  }

  drawMinimap(ctx, state.cars, player);

  // Controls hint, only before the start.
  if (state.phase === 'countdown' || state.phase === 'menu') {
    ctx.save();
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('↑ / W accelerate    ↓ / S brake    ← → / A D steer    M mute    R restart', VIEW_WIDTH / 2, VIEW_HEIGHT - 16);
    ctx.restore();
  }
}

function drawCountdown(ctx, state) {
  if (state.phase !== 'countdown') return;
  const lights = state.countdownLights;
  ctx.save();
  // Light gantry.
  ctx.fillStyle = 'rgba(10,14,20,0.8)';
  ctx.beginPath();
  ctx.roundRect(VIEW_WIDTH / 2 - 150, 150, 300, 74, 12);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(VIEW_WIDTH / 2 - 90 + i * 90, 187, 26, 0, Math.PI * 2);
    ctx.fillStyle = i < lights ? '#ff1744' : '#37474f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  const label = state.countdownLabel;
  ctx.fillText(label, VIEW_WIDTH / 2, 330);
  ctx.restore();
}

function drawBanner(ctx, text, sub, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 72px Arial, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(text, VIEW_WIDTH / 2 + 3, 303);
  ctx.fillStyle = color;
  ctx.fillText(text, VIEW_WIDTH / 2, 300);
  if (sub) {
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sub, VIEW_WIDTH / 2, 348);
  }
  ctx.restore();
}

function drawResults(ctx, state) {
  const player = state.player;
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,16,0.78)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd54f';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.fillText('RACE COMPLETE', VIEW_WIDTH / 2, 110);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText(`You finished P${state.position} — ${formatTime(state.raceMs)}`, VIEW_WIDTH / 2, 158);

  // Podium.
  const order = state.standings;
  const podiumX = VIEW_WIDTH / 2;
  const baseY = 560;
  const heights = [150, 110, 80];
  const slots = [1, 0, 2]; // draw 2nd, 1st, 3rd left to right
  slots.forEach((rankIdx, col) => {
    const entry = order[rankIdx];
    if (!entry) return;
    const x = podiumX + (col - 1) * 190;
    const h = heights[rankIdx];
    const medal = ['#ffd54f', '#cfd8dc', '#ff8a65'][rankIdx];
    ctx.fillStyle = medal;
    ctx.beginPath();
    ctx.roundRect(x - 80, baseY - h, 160, h, 8);
    ctx.fill();
    ctx.fillStyle = entry.color;
    ctx.beginPath();
    ctx.arc(x, baseY - h - 42, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText(entry.name, x, baseY - h - 48);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.fillText(String(rankIdx + 1), x, baseY - h + 48);
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText(formatTime(entry.finishMs || state.raceMs), x, baseY - 12);
  });

  // Times table.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(`Best lap  ${formatTime(player.bestLapMs)}      Last lap  ${formatTime(player.lastLapMs)}`, VIEW_WIDTH / 2, 640);
  ctx.fillStyle = '#b0bec5';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText('Press R to race again  •  Velocity GP — Ember Circuit', VIEW_WIDTH / 2, 690);
  ctx.restore();
}

// Main draw. state holds phase, cars, camera, particles, skid marks.
export function drawGame(ctx, state, sceneryCanvas) {
  const cam = state.camera;
  ctx.save();
  // Grass under everything: any part of the view past the world edge still
  // reads as grass instead of the page background.
  ctx.fillStyle = '#43a047';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  // World space.
  ctx.translate(VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(sceneryCanvas, 0, 0);
  drawTrack(ctx);
  // Skid marks.
  for (const mark of state.skidMarks) {
    ctx.strokeStyle = `rgba(20,20,24,${mark.alpha})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }
  // Dust puffs and confetti.
  for (const p of state.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Cars: rivals first, player on top.
  const ordered = [...state.cars].sort((a, b) => (a === state.player ? 1 : b === state.player ? -1 : 0));
  for (const car of ordered) drawCar(ctx, car, car === state.player, state.nowMs);
  ctx.restore();

  // Screen space: HUD and overlays.
  drawHud(ctx, state);
  drawCountdown(ctx, state);
  if (state.banner) drawBanner(ctx, state.banner.text, state.banner.sub, state.banner.color);
  if (state.phase === 'finished') drawResults(ctx, state);

  // Menu title card.
  if (state.phase === 'menu') {
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,16,0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd54f';
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.fillText('VELOCITY GP', VIEW_WIDTH / 2, 330);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText('Ember Circuit  •  3 laps  •  4 drivers', VIEW_WIDTH / 2, 385);
    ctx.fillStyle = '#b0bec5';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('Click START or press Space — out-drive Mara, Juno and Kai', VIEW_WIDTH / 2, 430);
    ctx.fillStyle = '#66bb6a';
    ctx.beginPath();
    ctx.roundRect(VIEW_WIDTH / 2 - 110, 470, 220, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText('▶  START RACE', VIEW_WIDTH / 2, 512);
    ctx.restore();
  }
}
