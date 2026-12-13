// Presentation-only juice: pooled particles, floating score popups, screen
// shake and hit-pause. Gameplay state never depends on any of this, so the
// deterministic double-run stays byte-identical.
const POOL_SIZE = 320;
const pool = [];
for (let i = 0; i < POOL_SIZE; i++) pool.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 4, color: "#fff", shape: "dot" });
let cursor = 0;
export const popups = [];
export let trauma = 0;
let frozenUntil = 0;
let seedCounter = 7;

function jitter() {
  seedCounter = (seedCounter * 16807) % 2147483647;
  return seedCounter / 2147483647;
}

export function burstParticles(x, y, color, count, shape) {
  for (let i = 0; i < (count || 14); i++) {
    const p = pool[cursor];
    cursor = (cursor + 1) % POOL_SIZE;
    const angle = jitter() * Math.PI * 2;
    const speed = 40 + jitter() * 170;
    p.alive = true; p.x = x; p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - 70;
    p.life = 0; p.maxLife = 0.45 + jitter() * 0.5;
    p.size = 3 + jitter() * 6;
    p.color = color; p.shape = shape || "dot";
  }
}

export function spawnPopup(text, x, y, opts) {
  popups.push({
    text, x, y, life: 0, maxLife: 1.6,
    big: !!(opts && opts.big), bad: !!(opts && opts.bad),
  });
  if (popups.length > 6) popups.shift();
}

export function addShake(amount) { trauma = Math.min(1, trauma + amount); }
export function hitPause(ms, now) { frozenUntil = Math.max(frozenUntil, now + ms); }
export function isFrozen(now) { return now < frozenUntil; }
export function shakeOffset(now) {
  if (trauma <= 0.01) return { x: 0, y: 0 };
  const mag = trauma * trauma * 11;
  return { x: Math.sin(now * 0.09) * mag, y: Math.cos(now * 0.11) * mag * 0.7 };
}

export function updateParticles(dt) {
  trauma = Math.max(0, trauma - dt * 1.8);
  for (const p of pool) {
    if (!p.alive) continue;
    p.life += dt;
    if (p.life >= p.maxLife) { p.alive = false; continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.vx *= 0.92;
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    popups[i].life += dt;
    if (popups[i].life >= popups[i].maxLife) popups.splice(i, 1);
  }
}

export function drawParticles(ctx) {
  for (const p of pool) {
    if (!p.alive) continue;
    const t = 1 - p.life / p.maxLife;
    ctx.globalAlpha = Math.max(0, t);
    ctx.fillStyle = p.color;
    if (p.shape === "petal") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 6);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.shape === "star") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 4);
      ctx.fillRect(-p.size, -p.size * 0.3, p.size * 2, p.size * 0.6);
      ctx.fillRect(-p.size * 0.3, -p.size, p.size * 0.6, p.size * 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * t + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

export function clearJuice() {
  for (const p of pool) p.alive = false;
  popups.length = 0;
  trauma = 0;
}
