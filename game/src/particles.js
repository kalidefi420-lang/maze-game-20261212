// Juice: particle pool, trauma shake, flash. Presentation only — consumes
// world events, never touches gameplay state or the gameplay RNG.
import { rng } from './random.js';
const rand = rng(424242);
const pool = Array.from({ length: 260 }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, ttl: 1, size: 3, color: '#fff', grav: 0 }));
let cursor = 0;
export const fx = {
  trauma: 0, flash: 0, flashColor: '255,80,60', zoomPunch: 0, confetti: false,
  burst(x, y, color, n = 12, speed = 130, size = 3.4, grav = 160) {
    for (let i = 0; i < n; i++) {
      const p = pool[cursor]; cursor = (cursor + 1) % pool.length;
      const a = rand() * Math.PI * 2, v = speed * (0.35 + rand() * 0.85);
      p.on = true; p.x = x; p.y = y; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v - 40;
      p.life = 0; p.ttl = 0.45 + rand() * 0.5; p.size = size * (0.6 + rand() * 0.9);
      p.color = color; p.grav = grav;
    }
  },
  onEvent(type, px, py) {
    switch (type) {
      case 'mote': this.burst(px, py, '#ffe27a', 12, 120); break;
      case 'key': this.burst(px, py, '#ffd76a', 20, 170, 4); this.zoomPunch = 0.02; break;
      case 'door': this.burst(px, py, '#ffb84d', 26, 200, 4.4); this.trauma = Math.min(1, this.trauma + 0.25); this.zoomPunch = 0.03; break;
      case 'hurt': this.burst(px, py, '#ff6b5e', 24, 220, 4.4); this.trauma = Math.min(1, this.trauma + 0.65); this.flash = 0.5; this.flashColor = '255,70,50'; break;
      case 'shears': this.burst(px, py, '#c8ffd8', 14, 150, 3); break;
      case 'flare': this.burst(px, py, '#fff3b0', 34, 300, 4.6, 40); this.flash = 0.35; this.flashColor = '255,240,180'; break;
      case 'dash': this.burst(px, py, '#9fe8ff', 10, 90, 3, 0); break;
      case 'shrine': this.burst(px, py, '#9fe8c0', 24, 150, 4, -60); break;
      case 'relic': this.burst(px, py, '#e8b0ff', 28, 190, 4.4, -40); this.zoomPunch = 0.03; break;
      case 'clear': case 'win': this.confetti = true; this.burst(px, py, '#ffd76a', 40, 280, 4.6); break;
      case 'spotted': this.flash = 0.3; this.flashColor = '255,60,90'; break;
      case 'compass': this.burst(px, py, '#ffd76a', 16, 200, 3, 0); break;
      case 'chalk': this.burst(px, py, '#ffffff', 6, 70, 2.6, 60); break;
    }
  },
  update(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.zoomPunch = Math.max(0, this.zoomPunch - dt * 0.12);
    for (const p of pool) {
      if (!p.on) continue;
      p.life += dt; if (p.life >= p.ttl) { p.on = false; continue; }
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (this.confetti && rand() < 0.55) {
      const colors = ['#ffd76a', '#ff8fa3', '#9fe8c0', '#9fd0ff', '#e8b0ff'];
      const p = pool[cursor]; cursor = (cursor + 1) % pool.length;
      p.on = true; p.x = 60 + rand() * 820; p.y = 60; p.vx = (rand() - 0.5) * 60; p.vy = 40 + rand() * 90;
      p.life = 0; p.ttl = 2.4 + rand(); p.size = 4 + rand() * 3;
      p.color = colors[Math.floor(rand() * colors.length)]; p.grav = 55;
    }
  },
  draw(ctx) {
    for (const p of pool) {
      if (!p.on) continue;
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.ttl);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.72);
    }
    ctx.globalAlpha = 1;
  },
  shakeOffset(t) {
    const s = this.trauma * this.trauma * 11;
    return { x: Math.sin(t * 71) * s, y: Math.cos(t * 83) * s * 0.8 };
  },
};
