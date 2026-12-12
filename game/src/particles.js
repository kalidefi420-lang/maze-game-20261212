// Presentation-only juice: pooled particles, floating popups, trauma-based
// screen shake, hit flash, zoom punch and compass rings. It reads world
// events and never touches gameplay state, so determinism is safe. Its own
// seeded rng keeps staged screenshots identical frame for frame.

import { mulberry32 } from './random.js';

const POOL = 420;

export function createJuice() {
  return {
    rng: mulberry32(0x1a2b3c),
    particles: Array.from({ length: POOL }, () => ({ alive: false })),
    popups: [],
    rings: [],
    trauma: 0,
    flashRed: 0,
    flashGold: 0,
    zoom: 1,
    zoomUntil: 0,
    squashUntil: 0,
    heartPopUntil: 0,
    doorRattle: null, // {door, until}
    nowMs: 0,
  };
}

function spawn(juice, p) {
  const slot = juice.particles.find((q) => !q.alive);
  if (slot) Object.assign(slot, p, { alive: true, age: 0 });
}

export function burst(juice, x, y, { count = 12, color = '#ffd76a', speed = 130, life = 620, size = 3.4, gravity = 240 } = {}) {
  for (let i = 0; i < count; i++) {
    const a = juice.rng() * Math.PI * 2;
    const v = speed * (0.35 + juice.rng() * 0.85);
    spawn(juice, {
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: life * (0.6 + juice.rng() * 0.7), size: size * (0.6 + juice.rng() * 0.9),
      color, gravity, spin: (juice.rng() - 0.5) * 9, rect: false,
    });
  }
}

export function confetti(juice, w) {
  const colors = ['#ffd76a', '#f2607e', '#57c98a', '#7b4fd0', '#f7ecd2', '#f2b84b'];
  for (let i = 0; i < 130; i++) {
    spawn(juice, {
      x: juice.rng() * w, y: -20 - juice.rng() * 260,
      vx: (juice.rng() - 0.5) * 70, vy: 90 + juice.rng() * 150,
      life: 2600 + juice.rng() * 1600, size: 4 + juice.rng() * 5,
      color: colors[i % colors.length], gravity: 55,
      spin: (juice.rng() - 0.5) * 12, rect: true, angle: juice.rng() * 6.28,
    });
  }
}

export function popup(juice, x, y, text, color = '#ffd76a') {
  juice.popups.push({ x, y, text, color, age: 0, life: 1450 });
}

export function updateJuice(juice, dtMs) {
  juice.nowMs += dtMs;
  const dt = dtMs / 1000;
  juice.trauma = Math.max(0, juice.trauma - dt * 1.7);
  juice.flashRed = Math.max(0, juice.flashRed - dt * 2.4);
  juice.flashGold = Math.max(0, juice.flashGold - dt * 2.0);
  juice.zoom += ((juice.nowMs < juice.zoomUntil ? 1.03 : 1) - juice.zoom) * Math.min(1, dt * 14);
  for (const p of juice.particles) {
    if (!p.alive) continue;
    p.age += dtMs;
    if (p.age >= p.life) { p.alive = false; continue; }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.rect) p.angle += p.spin * dt;
  }
  juice.popups = juice.popups.filter((p) => (p.age += dtMs) < p.life);
  juice.rings = juice.rings.filter((r) => (r.age += dtMs) < r.life);
}

export function shakeOffset(juice) {
  const s = juice.trauma * juice.trauma * 11;
  if (s < 0.05) return { x: 0, y: 0 };
  const t = juice.nowMs / 1000;
  return { x: Math.sin(t * 71) * s, y: Math.cos(t * 83) * s * 0.8 };
}

export function drawJuice(ctx, juice) {
  for (const r of juice.rings) {
    const k = r.age / r.life;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 12 + k * r.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(46, 100%, 66%, ${0.75 * (1 - k)})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  for (const p of juice.particles) {
    if (!p.alive) continue;
    const fade = 1 - p.age / p.life;
    ctx.globalAlpha = Math.min(1, fade * 1.6);
    ctx.fillStyle = p.color;
    if (p.rect) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const p of juice.popups) {
    const k = p.age / p.life;
    const rise = Math.sin(Math.min(1, k) * Math.PI * 0.62) * 44;
    ctx.globalAlpha = 1 - k * k;
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(46,28,2,0.92)';
    ctx.strokeText(p.text, p.x, p.y - rise);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y - rise);
  }
  ctx.globalAlpha = 1;
}
