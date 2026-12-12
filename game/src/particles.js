// Juice: pooled particles, floating popups, trauma shake, hit-pause, slow-mo
// and zoom punches. Presentation only — nothing here touches gameplay state.

import { mulberry32 } from './random.js';

const POOL_SIZE = 360;

export class Juice {
  constructor(seed = 7) {
    this.rng = mulberry32(seed * 31 + 999);
    this.pool = Array.from({ length: POOL_SIZE }, () => ({
      alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
      size: 3, colour: '#ffc94d', gravity: 0, shape: 'dot',
    }));
    this.popups = [];
    this.rings = [];
    this.trauma = 0;
    this.hitPause = 0;
    this.slowMo = 0;
    this.zoomPunch = 0;
    this.redFlash = 0;
    this.goldFlash = 0;
    this.squash = 0;
    this.heartPop = 0;
    this.time = 0;
  }

  spawn(x, y, count, { colour = '#ffc94d', speed = 90, life = 0.6, size = 3.4, gravity = 60, shape = 'dot' } = {}) {
    let spawned = 0;
    for (const p of this.pool) {
      if (spawned >= count) break;
      if (p.alive) continue;
      const angle = this.rng() * Math.PI * 2;
      const velocity = speed * (0.35 + this.rng() * 0.85);
      p.alive = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(angle) * velocity;
      p.vy = Math.sin(angle) * velocity - speed * 0.35;
      p.maxLife = life * (0.6 + this.rng() * 0.7);
      p.life = p.maxLife;
      p.size = size * (0.6 + this.rng() * 0.8);
      p.colour = colour;
      p.gravity = gravity;
      p.shape = shape;
      spawned++;
    }
  }

  popup(x, y, text, colour = '#ffe9a8') {
    this.popups.push({ x, y, text, colour, age: 0 });
  }

  ring(x, y) {
    this.rings.push({ x, y, age: 0 });
  }

  confetti(width) {
    const colours = ['#ffc94d', '#ffe9a8', '#3f8a5f', '#7a4fd0', '#ff5d6c'];
    for (let i = 0; i < 130; i++) {
      const p = this.pool.find((slot) => !slot.alive);
      if (!p) break;
      p.alive = true;
      p.x = this.rng() * width;
      p.y = -20 - this.rng() * 260;
      p.vx = (this.rng() - 0.5) * 60;
      p.vy = 90 + this.rng() * 130;
      p.maxLife = 2.6 + this.rng() * 1.6;
      p.life = p.maxLife;
      p.size = 4 + this.rng() * 4;
      p.colour = colours[i % colours.length];
      p.gravity = 26;
      p.shape = 'confetti';
    }
  }

  // One game event in, feedback in at least three channels out. `at` converts
  // a maze cell to canvas pixels; `viewWidth` is for confetti rain.
  react(event, at, viewWidth) {
    const point = at(event.x, event.y);
    switch (event.type) {
      case 'step':
        this.squash = 1;
        this.spawn(point.x, point.y + point.cell * 0.32, 3,
          { colour: '#cbb98a', speed: 26, life: 0.4, size: 2.4, gravity: -12 });
        break;
      case 'bump':
        this.trauma = Math.min(1, this.trauma + 0.12);
        break;
      case 'firefly':
        this.goldFlash = 1;
        this.spawn(point.x, point.y, 12, { colour: '#ffe9a8', speed: 110, life: 0.7 });
        this.popup(point.x, point.y - point.cell * 0.4, '+1');
        break;
      case 'key':
        this.goldFlash = 1;
        this.spawn(point.x, point.y, 14, { colour: '#ffc94d', speed: 100, life: 0.8 });
        this.popup(point.x, point.y - point.cell * 0.4, 'KEY', '#ffc94d');
        break;
      case 'locked':
        this.trauma = Math.min(1, this.trauma + 0.18);
        break;
      case 'door':
        this.zoomPunch = 1;
        this.goldFlash = 1;
        this.spawn(point.x, point.y, 22, { colour: '#ffc94d', speed: 150, life: 0.9, size: 4 });
        this.ring(point.x, point.y);
        break;
      case 'thorn':
        this.trauma = Math.min(1, this.trauma + 0.55);
        this.hitPause = 0.09;
        this.redFlash = 1;
        this.heartPop = 1;
        this.spawn(point.x, point.y, 14, { colour: '#d64555', speed: 130, life: 0.6 });
        this.popup(point.x, point.y - point.cell * 0.4, '−1 ♥', '#ff8d99');
        break;
      case 'compass':
        this.ring(point.x, point.y);
        break;
      case 'clear':
      case 'win':
        this.slowMo = 0.6;
        this.zoomPunch = 1;
        this.goldFlash = 1;
        this.confetti(viewWidth);
        this.spawn(point.x, point.y, 30, { colour: '#ffe9a8', speed: 190, life: 1.1, size: 4.4 });
        break;
      case 'over':
        this.redFlash = 1;
        this.trauma = Math.min(1, this.trauma + 0.4);
        break;
      default:
        break;
    }
  }

  // The main loop asks how fast the world may run this frame.
  timeScale() {
    if (this.hitPause > 0) return 0;
    if (this.slowMo > 0) return 0.35;
    return 1;
  }

  update(dt) {
    this.time += dt;
    this.hitPause = Math.max(0, this.hitPause - dt);
    this.slowMo = Math.max(0, this.slowMo - dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    this.zoomPunch = Math.max(0, this.zoomPunch - dt * 6);
    this.redFlash = Math.max(0, this.redFlash - dt * 2.4);
    this.goldFlash = Math.max(0, this.goldFlash - dt * 2.8);
    this.squash = Math.max(0, this.squash - dt * 6);
    this.heartPop = Math.max(0, this.heartPop - dt * 3);
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const popup of this.popups) popup.age += dt;
    this.popups = this.popups.filter((p) => p.age < 1.15);
    for (const ring of this.rings) ring.age += dt;
    this.rings = this.rings.filter((r) => r.age < 0.85);
  }

  shakeOffset() {
    const strength = this.trauma * this.trauma * 13;
    return {
      x: Math.sin(this.time * 71) * strength,
      y: Math.cos(this.time * 83) * strength * 0.8,
    };
  }

  draw(ctx) {
    for (const ring of this.rings) {
      const t = ring.age / 0.85;
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.75;
      ctx.strokeStyle = '#ffc94d';
      ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, 18 + t * 150, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const p of this.pool) {
      if (!p.alive) continue;
      const fade = Math.min(1, p.life / (p.maxLife * 0.45));
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.colour;
      if (p.shape === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.x * 0.05 + this.time * 3);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * fade, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '800 30px system-ui, sans-serif';
    for (const popup of this.popups) {
      const t = popup.age / 1.15;
      const arc = Math.sin(Math.min(1, t) * Math.PI) * 14;
      ctx.globalAlpha = 1 - t * t;
      ctx.fillStyle = popup.colour;
      ctx.strokeStyle = 'rgba(10,18,16,0.85)';
      ctx.lineWidth = 5;
      const y = popup.y - t * 54 - arc;
      ctx.strokeText(popup.text, popup.x, y);
      ctx.fillText(popup.text, popup.x, y);
    }
    ctx.restore();
  }
}
