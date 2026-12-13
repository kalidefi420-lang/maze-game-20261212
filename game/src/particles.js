// Presentation-only juice: bursts, floating score popups, expanding rings.
// Nothing here feeds back into rules or randomness — events come in, pixels
// go out, and the deterministic core never notices.
import { hash01 } from './random.js';

export function makeFx() {
  return { particles: [], popups: [], rings: [], trauma: 0, flash: 0, flashColor: '#ffffff', hitPause: 0, seedTick: 0 };
}

export function burst(fx, x, y, colors, count = 12, speed = 1.6) {
  fx.seedTick++;
  for (let i = 0; i < count; i++) {
    const a = hash01(i, fx.seedTick, 7) * Math.PI * 2;
    const v = speed * (0.35 + hash01(i, fx.seedTick, 8) * 0.9);
    fx.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.7,
      life: 0, maxLife: 0.45 + hash01(i, fx.seedTick, 9) * 0.5,
      size: 0.05 + hash01(i, fx.seedTick, 10) * 0.09,
      color: colors[i % colors.length], gravity: 2.6, shape: 'dot',
    });
  }
  if (fx.particles.length > 420) fx.particles.splice(0, fx.particles.length - 420);
}

export function confetti(fx, w, h, count = 90) {
  const colors = ['#ffd75e', '#ff7a9c', '#5ee0c0', '#c9a7ff', '#ffb03a', '#ffffff'];
  fx.seedTick++;
  for (let i = 0; i < count; i++) {
    fx.particles.push({
      x: hash01(i, fx.seedTick, 21) * w, y: -hash01(i, fx.seedTick, 22) * h * 0.5,
      vx: (hash01(i, fx.seedTick, 23) - 0.5) * 0.8, vy: 1.1 + hash01(i, fx.seedTick, 24) * 1.4,
      life: 0, maxLife: 2.6 + hash01(i, fx.seedTick, 25) * 1.6,
      size: 0.07 + hash01(i, fx.seedTick, 26) * 0.08,
      color: colors[i % colors.length], gravity: 0.25, shape: 'rect',
      spin: hash01(i, fx.seedTick, 27) * 9,
    });
  }
}

export function popup(fx, x, y, text, color = '#ffe9a8', big = false) {
  fx.popups.push({ x, y, text, color, big, life: 0, maxLife: big ? 2.8 : 2.2 });
  if (fx.popups.length > 6) fx.popups.shift();
}

export function ring(fx, x, y, color, maxR = 3.2) {
  fx.rings.push({ x, y, color, life: 0, maxLife: 0.9, maxR });
}

export function shake(fx, amount) { fx.trauma = Math.min(1, fx.trauma + amount); }
export function flash(fx, color, amount = 0.35) { fx.flashColor = color; fx.flash = Math.max(fx.flash, amount); }

export function updateFx(fx, dt) {
  for (const p of fx.particles) {
    p.life += dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  fx.particles = fx.particles.filter((p) => p.life < p.maxLife);
  for (const p of fx.popups) { p.life += dt; p.y -= dt * 0.55; }
  fx.popups = fx.popups.filter((p) => p.life < p.maxLife);
  for (const r of fx.rings) r.life += dt;
  fx.rings = fx.rings.filter((r) => r.life < r.maxLife);
  fx.trauma = Math.max(0, fx.trauma - dt * 1.7);
  fx.flash = Math.max(0, fx.flash - dt * 1.4);
  fx.hitPause = Math.max(0, fx.hitPause - dt);
}
