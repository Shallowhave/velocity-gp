// scenery.js — the world outside the asphalt, pre-rendered once onto an
// offscreen canvas: mown grass stripes, tree clusters, a grandstand along
// the main straight, billboards and tyre stacks at the corners. The random
// scatter uses a fixed seed so every load looks identical.

import { TRACK, TRACK_HALF_WIDTH, WORLD_WIDTH, WORLD_HEIGHT, pointAtDistance } from './track.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distanceToTrack(x, y) {
  let best = Infinity;
  const samples = TRACK.samples;
  for (let i = 0; i < samples.length; i += 2) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function drawTree(ctx, x, y, r, rand) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(4, 6, r, r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  const greens = ['#2e7d32', '#388e3c', '#43a047', '#2f8f3a'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[Math.floor(rand() * greens.length)];
    ctx.beginPath();
    ctx.arc((rand() - 0.5) * r * 0.7, (rand() - 0.5) * r * 0.7, r * (0.55 + rand() * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(-2, r * 0.4, 4, r * 0.5);
  ctx.restore();
}

function drawBillboard(ctx, x, y, text, bg, fg) {
  // Boards always read horizontally: the camera never rotates, so a board
  // turned with the track would read upside down on half the circuit.
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#263238';
  ctx.fillRect(-4, 6, 128, 10);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(-64, -34, 128, 44, 6);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, -11);
  ctx.restore();
}

function drawTyreStack(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 15, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i % 2 ? '#c62828' : '#f5f5f5';
    ctx.beginPath();
    ctx.arc(0, -i * 7, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#212121';
    ctx.beginPath();
    ctx.arc(0, -i * 7, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGrandstand(ctx) {
  // Along the main straight, on the outside (below the track, y larger).
  ctx.save();
  ctx.translate(1200, 1660);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.roundRect(-330, -10, 660, 120, 10);
  ctx.fill();
  // Roof.
  ctx.fillStyle = '#ef5350';
  ctx.beginPath();
  ctx.roundRect(-340, -58, 680, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER CIRCUIT  •  VELOCITY GP', 0, -33);
  // Seat rows with a crowd of dots.
  const rand = mulberry32(77);
  const rowColors = ['#eceff1', '#90a4ae', '#ffd54f', '#ef5350', '#42a5f5'];
  for (let row = 0; row < 4; row++) {
    ctx.fillStyle = rowColors[row % rowColors.length];
    ctx.fillRect(-320, -18 + row * 26, 640, 22);
    for (let x = -310; x < 320; x += 14) {
      ctx.fillStyle = `hsl(${Math.floor(rand() * 360)}, 70%, ${45 + rand() * 25}%)`;
      ctx.beginPath();
      ctx.arc(x + rand() * 6, -8 + row * 26 + rand() * 8, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function renderScenery() {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_WIDTH;
  canvas.height = WORLD_HEIGHT;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(20261202);

  // Grass base with mow stripes.
  ctx.fillStyle = '#4caf50';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  ctx.fillStyle = '#43a047';
  for (let y = -200; y < WORLD_HEIGHT + 200; y += 120) {
    ctx.save();
    ctx.translate(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    ctx.rotate(-0.35);
    ctx.fillRect(-2200, y, 4400, 60);
    ctx.restore();
  }
  // Grass speckle.
  for (let i = 0; i < 5200; i++) {
    const x = rand() * WORLD_WIDTH;
    const y = rand() * WORLD_HEIGHT;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 3, 3);
  }

  // Infield decoration: a pond and flower beds inside the loop.
  ctx.fillStyle = '#29b6f6';
  ctx.beginPath();
  ctx.ellipse(1500, 800, 170, 90, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(1470, 780, 70, 30, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8d6e63';
  ctx.beginPath();
  ctx.ellipse(1500, 800, 178, 98, 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#a1887f';
  ctx.stroke();

  // Trees, kept clear of the asphalt.
  for (let i = 0; i < 260; i++) {
    const x = rand() * WORLD_WIDTH;
    const y = rand() * WORLD_HEIGHT;
    if (distanceToTrack(x, y) < TRACK_HALF_WIDTH + 90) continue;
    if (x > 820 && x < 1580 && y > 1580) continue; // grandstand ground
    if (Math.hypot(x - 1500, y - 800) < 260) continue; // pond
    drawTree(ctx, x, y, 15 + rand() * 18, rand);
  }

  // Tyre stacks guarding the outside of the sharp corners.
  const corners = [4, 5, 7, 10, 12, 14];
  for (const seg of corners) {
    const p = pointAtDistance((seg / 16) * TRACK.length);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    for (let k = -1; k <= 1; k++) {
      drawTyreStack(ctx, p.x + nx * (TRACK_HALF_WIDTH + 46) + Math.cos(p.angle) * k * 34, p.y + ny * (TRACK_HALF_WIDTH + 46) + Math.sin(p.angle) * k * 34);
    }
  }

  // Billboards around the outside.
  const boards = [
    { s: 0.06, text: 'TURBO COLA', bg: '#e53935', fg: '#ffffff' },
    { s: 0.22, text: 'APEX TYRES', bg: '#1e88e5', fg: '#ffffff' },
    { s: 0.41, text: 'PISTON COFFEE', bg: '#6d4c41', fg: '#ffe0b2' },
    { s: 0.58, text: 'SLIPSTREAM', bg: '#00897b', fg: '#ffffff' },
    { s: 0.76, text: 'NITRO OIL', bg: '#fdd835', fg: '#212121' },
    { s: 0.9, text: 'VELOCITY GP', bg: '#5e35b1', fg: '#ffffff' },
  ];
  for (const b of boards) {
    const p = pointAtDistance(b.s * TRACK.length);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    drawBillboard(ctx, p.x + nx * (TRACK_HALF_WIDTH + 110), p.y + ny * (TRACK_HALF_WIDTH + 110), b.text, b.bg, b.fg);
  }

  drawGrandstand(ctx);
  return canvas;
}
