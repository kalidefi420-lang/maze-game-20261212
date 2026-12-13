// World: all game rules and state. Deterministic — sim time only advances via
// step(dt); presentation (particles/audio) consumes world.events, never feeds back.
import { GARDENS, SCORE, CHAIN_WINDOW, TOOLS, SENTINEL_STEP } from './config.js';
import { generate, bfs, pathTo, canStep, doorAt, idx, DIRS, edgeKey } from './maze.js';
import { rng } from './random.js';

export class World {
  constructor(seed = 7) { this.seed = seed; this.mode = 'title'; this.events = []; this.popups = []; this.banner = null; this.resetRun(); this.loadGarden(0); }
  resetRun() {
    this.score = 0; this.hearts = 3; this.totalMoves = 0; this.totalTime = 0;
    this.relics = 0; this.grades = []; this.motesGot = 0; this.gardenIdx = 0;
  }
  get g() { return GARDENS[this.gardenIdx]; }
  get mult() { return 1 + 0.1 * this.relics; }
  addScore(base) { const v = Math.round(base * this.mult); this.score += v; return v; }
  event(type, data = {}) { this.events.push({ type, ...data }); }
  popup(x, y, text, color = '#ffd76a', big = false, ttl = 1.6) {
    this.popups.push({ x, y, text, color, big, born: this.time, ttl });
    if (this.popups.length > 6) this.popups.shift();
  }
  showBanner(text, ttl = 3.2, priority = 1) {
    if (this.banner && this.time < this.banner.until && (this.banner.priority || 1) > priority) return;
    this.banner = { text, until: this.time + ttl, priority }; this.event('banner', { text });
  }

  loadGarden(i) {
    this.gardenIdx = i;
    this.lvl = generate(i, this.seed);
    const s = this.lvl.start;
    this.player = { x: s.x, y: s.y, px: s.x, py: s.y, dir: 1, moving: null, queue: [], path: [], dashing: false };
    this.keysHeld = 0; this.gardenMoves = 0; this.gardenTime = 0; this.time = this.time || 0;
    this.chain = { n: 0, movesLeft: 0 };
    this.tools = { compass: TOOLS.compass, chalk: i >= 1 ? TOOLS.chalk : 0,
      shears: i >= 2 ? TOOLS.shears : 0, flare: i >= 2 ? TOOLS.flare : 0 };
    this.oil = 100; this.dashStam = 100; this.dashCd = 0;
    this.visited = new Set([idx(this.lvl, s.x, s.y)]);
    this.seen = new Set(); this.trail = [{ x: s.x, y: s.y }];
    this.chalk = new Set(); this.compassFx = null; this.shrineUsed = false;
    this.invulnUntil = 0; this.freezeUntil = 0; this.stepCount = 0; this.bumpAt = -9; this.exitSightShown = false;
    this.rand = rng((this.seed * 7919 + i * 104729 + 13) >>> 0);
    const sp = this.lvl.sentinelSpawn;
    this.sentinel = sp ? { x: sp.x, y: sp.y, px: sp.x, py: sp.y, dir: 3, state: 'patrol',
      stunUntil: 0, waypoint: null, spawn: { ...sp }, spotted: false } : null;
    this.markSeen();
    this.objective = this.computeObjective();
  }
  startRun() { this.resetRun(); this.time = 0; this.popups = []; this.banner = null; this.loadGarden(0); this.mode = 'play'; this.showBanner('GARDEN 1 — FIRST DUSK', 2.4); }
  nextGarden() {
    if (this.gardenIdx >= 8) { this.mode = 'win'; return; }
    this.loadGarden(this.gardenIdx + 1); this.mode = 'play';
    this.showBanner(`GARDEN ${this.gardenIdx + 1} — ${this.g.name.toUpperCase()}`, 2.4);
  }
  get mapPct() { return Math.round(100 * this.visited.size / (this.lvl.cols * this.lvl.rows)); }
  markSeen() {
    const { x, y } = this.player;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < this.lvl.cols && ny < this.lvl.rows) this.seen.add(idx(this.lvl, nx, ny));
    }
  }
  doorsOpenCount() { return this.lvl.doors.filter((d) => d.open).length; }
  allDoorsOpen() { return this.lvl.doors.every((d) => d.open); }
  computeObjective() {
    const closed = this.lvl.doors.find((d) => !d.open);
    if (!closed) return { kind: 'exit', x: this.lvl.exit.x, y: this.lvl.exit.y, label: 'Reach the Dawn Gate' };
    if (this.keysHeld > 0) return { kind: 'door', x: closed.x, y: closed.y, label: 'Open the amber door' };
    const key = this.lvl.keys.find((k) => !k.taken);
    if (key) return { kind: 'key', x: key.x, y: key.y, label: 'Find the brass key' };
    return { kind: 'door', x: closed.x, y: closed.y, label: 'Open the amber door' };
  }
  objectiveSteps() {
    const o = this.objective;
    const r = bfs(this.lvl, this.player.x, this.player.y);
    const p = pathTo(this.lvl, r, o.x, o.y);
    return p ? p.length - 1 : -1;
  }
  exitSteps() {
    const r = bfs(this.lvl, this.player.x, this.player.y);
    const p = pathTo(this.lvl, r, this.lvl.exit.x, this.lvl.exit.y);
    return p ? p.length - 1 : -1;
  }

  // ---- actions -----------------------------------------------------------
  queueDir(d) { this.player.queue = [d]; this.player.path = []; }
  setPath(cells) { this.player.path = cells.slice(1); this.player.queue = []; }
  tryStep(d) {
    const p = this.player, lvl = this.lvl;
    p.dir = d;
    const nx = p.x + DIRS[d].dx, ny = p.y + DIRS[d].dy;
    if (nx < 0 || ny < 0 || nx >= lvl.cols || ny >= lvl.rows || (lvl.walls[idx(lvl, p.x, p.y)] & DIRS[d].bit)) {
      if (this.time - this.bumpAt > 0.25) { this.bumpAt = this.time; this.event('bump', { x: p.x, y: p.y, d }); }
      return false;
    }
    const door = doorAt(lvl, p.x, p.y, d);
    if (door && !door.open) {
      if (this.keysHeld <= 0) {
        if (this.time - this.bumpAt > 0.4) {
          this.bumpAt = this.time;
          this.popup(nx, ny - 0.4, 'LOCKED — NEED A BRASS KEY', '#ffb84d', false, 1.4);
          this.event('locked', { x: nx, y: ny });
        }
        return false;
      }
      this.keysHeld--; door.open = true;
      const v = this.addScore(SCORE.door);
      this.popup(nx, ny - 0.5, `OPEN! +${v}`, '#ffd76a', true, 1.8);
      this.event('door', { x: nx, y: ny });
      if (this.allDoorsOpen()) this.showBanner(lvl.doors.length > 1 ? 'BOTH DOORS OPEN!' : 'DOOR OPEN!', 4, 2);
      this.objective = this.computeObjective();
    }
    p.moving = { fx: p.x, fy: p.y, tx: nx, ty: ny, t: 0, dur: p.dashing ? 0.055 : 0.115 };
    return true;
  }
  onEnterCell() {
    const p = this.player, lvl = this.lvl;
    this.gardenMoves++; this.totalMoves++; this.stepCount++;
    this.visited.add(idx(lvl, p.x, p.y)); this.trail.push({ x: p.x, y: p.y });
    if (this.trail.length > 900) this.trail.shift();
    this.markSeen();
    if (this.chain.n > 0 && --this.chain.movesLeft <= 0) { this.chain.n = 0; this.event('chainEnd', {}); }
    for (const m of lvl.motes) if (!m.taken && m.x === p.x && m.y === p.y) {
      m.taken = true; this.motesGot++;
      this.chain.n = Math.min(6, this.chain.n + 1); this.chain.movesLeft = CHAIN_WINDOW;
      const v = this.addScore(SCORE.mote * this.chain.n);
      this.popup(p.x, p.y - 0.6, this.chain.n > 1 ? `+${v} ×${this.chain.n} CHAIN` : `+${v}`, '#ffe27a', this.chain.n >= 3, 1.5);
      this.event('mote', { x: p.x, y: p.y, chain: this.chain.n });
    }
    for (const k of lvl.keys) if (!k.taken && k.x === p.x && k.y === p.y) {
      k.taken = true; this.keysHeld++;
      const v = this.addScore(SCORE.key);
      this.popup(p.x, p.y - 0.6, `BRASS KEY +${v}`, '#ffd76a', true, 1.7);
      this.event('key', { x: p.x, y: p.y });
      this.objective = this.computeObjective();
    }
    if (lvl.shrine && !this.shrineUsed && lvl.shrine.x === p.x && lvl.shrine.y === p.y) {
      this.shrineUsed = true; this.oil = 100; this.tools.flare++;
      const v = this.addScore(SCORE.shrine);
      this.popup(p.x, p.y - 0.6, `SHRINE +${v} · OIL FULL`, '#9fe8c0', true, 1.8);
      this.event('shrine', { x: p.x, y: p.y });
    }
    if (lvl.relic && !lvl.relic.taken && lvl.relic.x === p.x && lvl.relic.y === p.y) {
      lvl.relic.taken = true; this.relics++;
      const v = this.addScore(SCORE.relic);
      this.popup(p.x, p.y - 0.6, `RELIC +${v} · SCORE ×${this.mult.toFixed(1)}`, '#e8b0ff', true, 2);
      this.event('relic', { x: p.x, y: p.y });
    }
    if (lvl.thorns.some((t) => t.x === p.x && t.y === p.y)) this.damage('thorn');
    if (this.mode !== 'play') return;
    if (p.x === lvl.exit.x && p.y === lvl.exit.y) {
      if (this.allDoorsOpen()) return this.clearGarden();
      this.popup(p.x, p.y - 0.6, 'THE GATE IS SEALED — OPEN EVERY DOOR', '#ffb84d', false, 1.6);
    }
    if (this.allDoorsOpen() && this.exitSteps() > 16) this.exitSightShown = false;
    if (!this.exitSightShown && this.allDoorsOpen() && this.exitSteps() >= 0 && this.exitSteps() <= 12) {
      this.exitSightShown = true;
      this.showBanner('BOTH DOORS OPEN — EXIT IN SIGHT!', 14, 2);
      this.event('exitSight', { x: p.x, y: p.y });
    }
    this.sentinelTurn();
    this.checkCatch();
  }
  damage(source) {
    if (this.time < this.invulnUntil) return;
    this.hearts--; this.gardenTime += 5; this.totalTime += 5;
    this.freezeUntil = this.time + 0.09; this.invulnUntil = this.time + 2.5;
    this.popup(this.player.x, this.player.y - 0.7, source === 'thorn' ? 'THORNS! −1 ♥ +5s' : 'CAUGHT! −1 ♥ +5s', '#ff6b5e', true, 1.8);
    this.event('hurt', { x: this.player.x, y: this.player.y, source });
    if (this.sentinel && source === 'sentinel') {
      Object.assign(this.sentinel, { x: this.sentinel.spawn.x, y: this.sentinel.spawn.y,
        px: this.sentinel.spawn.x, py: this.sentinel.spawn.y, state: 'patrol', spotted: false });
    }
    if (this.hearts <= 0) { this.mode = 'over'; this.event('over', {}); }
  }
  clearGarden() {
    const underPar = Math.max(0, this.lvl.parMoves - this.gardenMoves) * 2;
    const mapBonus = this.mapPct * 3;
    const v = this.addScore(SCORE.clear + underPar + mapBonus);
    const ratio = this.gardenMoves / this.lvl.parMoves;
    const grade = ratio <= 0.85 && this.mapPct >= 65 ? 'S' : ratio <= 1.05 ? 'A' : ratio <= 1.35 ? 'B' : 'C';
    const stars = grade === 'S' ? 3 : grade === 'A' ? 3 : grade === 'B' ? 2 : 1;
    this.lastClear = { bonus: v, underPar, mapBonus, grade, stars, mapPct: this.mapPct,
      moves: this.gardenMoves, time: this.gardenTime };
    this.grades[this.gardenIdx] = { grade, stars };
    this.event('clear', { x: this.player.x, y: this.player.y });
    if (this.gardenIdx >= 8) {
      const sCount = this.grades.filter((g) => g && (g.grade === 'S' || g.grade === 'A')).length;
      this.winGrade = this.hearts >= 2 && sCount >= 5 ? 'S' : sCount >= 3 ? 'A' : 'B';
      this.mode = 'win'; this.event('win', {});
    } else this.mode = 'clear';
  }
  // ---- sentinel ----------------------------------------------------------
  gazeCells() {
    const s = this.sentinel; if (!s) return [];
    const cells = [], d = DIRS[s.dir];
    const perp = DIRS[(s.dir + 1) % 4];
    for (let i = 1; i <= 4; i++) for (let j = -(i >> 1); j <= (i >> 1); j++) {
      const x = s.x + d.dx * i + perp.dx * j, y = s.y + d.dy * i + perp.dy * j;
      if (x >= 0 && y >= 0 && x < this.lvl.cols && y < this.lvl.rows) cells.push({ x, y });
    }
    return cells;
  }
  losClear(x0, y0, x1, y1) {
    // Bresenham-ish walk; blocked if a wall crosses between consecutive cells.
    let x = x0, y = y0, guard = 0;
    while ((x !== x1 || y !== y1) && guard++ < 12) {
      const dx = Math.sign(x1 - x), dy = Math.sign(y1 - y);
      const d = Math.abs(x1 - x) >= Math.abs(y1 - y)
        ? DIRS.findIndex((dd) => dd.dx === dx && dd.dy === 0)
        : DIRS.findIndex((dd) => dd.dx === 0 && dd.dy === dy);
      if (this.lvl.walls[idx(this.lvl, x, y)] & DIRS[d].bit) return false;
      x += DIRS[d].dx; y += DIRS[d].dy;
    }
    return true;
  }
  sentinelDist() {
    if (!this.sentinel) return 99;
    const r = bfs(this.lvl, this.sentinel.x, this.sentinel.y, this.doorsOpenCount());
    const d = r.dist[idx(this.lvl, this.player.x, this.player.y)];
    return d < 0 ? 99 : d;
  }
  sentinelTurn() {
    const s = this.sentinel; if (!s || this.mode !== 'play') return;
    if (this.time < s.stunUntil) { s.state = 'stunned'; return; }
    const tier = this.g.sentinel;
    let interval = SENTINEL_STEP[tier];
    if (tier === 4 && this.gardenMoves < 20) interval = 2; // grace in the last garden
    const dist = this.sentinelDist();
    const inGaze = this.gazeCells().some((c) => c.x === this.player.x && c.y === this.player.y) &&
      this.losClear(s.x, s.y, this.player.x, this.player.y);
    if (inGaze && !s.spotted) {
      s.spotted = true; this.showBanner('SPOTTED — THE SENTINEL HUNTS!', 2.6);
      this.event('spotted', { x: s.x, y: s.y });
    }
    const hunting = dist <= 6 || s.spotted;
    s.state = hunting ? 'hunt' : 'patrol';
    // Patrol is a step slower than the hunt; only fast sentinels gain speed
    // once they have actually spotted Mina in the gaze cone.
    const effInterval = !hunting ? interval + 1
      : s.spotted && tier >= 3 ? Math.max(1, interval - 1) : interval;
    if (this.stepCount % Math.max(1, effInterval) !== 0) return;
    let target = null;
    if (hunting) target = { x: this.player.x, y: this.player.y };
    else {
      if (!s.waypoint || (s.x === s.waypoint.x && s.y === s.waypoint.y)) {
        const r = bfs(this.lvl, s.x, s.y, this.doorsOpenCount());
        const far = [];
        const fromSpawn = bfs(this.lvl, s.spawn.x, s.spawn.y, this.doorsOpenCount()).dist;
        for (let y = 0; y < this.lvl.rows; y++) for (let x = 0; x < this.lvl.cols; x++)
          if (r.dist[idx(this.lvl, x, y)] >= 5 && fromSpawn[idx(this.lvl, x, y)] >= 0 &&
              fromSpawn[idx(this.lvl, x, y)] <= 11) far.push({ x, y });
        s.waypoint = far.length ? far[Math.floor(this.rand() * far.length)] : { x: s.spawn.x, y: s.spawn.y };
      }
      target = s.waypoint;
    }
    const r = bfs(this.lvl, s.x, s.y, this.doorsOpenCount());
    const path = pathTo(this.lvl, r, target.x, target.y);
    if (path && path.length > 1) {
      const n = path[1];
      s.dir = DIRS.findIndex((dd) => s.x + dd.dx === n.x && s.y + dd.dy === n.y);
      s.x = n.x; s.y = n.y;
    }
    if (dist > 9) s.spotted = false;
  }
  checkCatch() {
    const s = this.sentinel; if (!s || this.mode !== 'play') return;
    if (s.x === this.player.x && s.y === this.player.y &&
        this.time >= s.stunUntil && !this.player.dashing) this.damage('sentinel');
  }
  // ---- tools -------------------------------------------------------------
  useCompass() {
    if (this.mode !== 'play' || this.tools.compass <= 0) return false;
    this.tools.compass--;
    this.objective = this.computeObjective();
    const r = bfs(this.lvl, this.player.x, this.player.y);
    const path = pathTo(this.lvl, r, this.objective.x, this.objective.y) || [];
    this.compassFx = { path, steps: Math.max(0, path.length - 1), kind: this.objective.kind, until: this.time + 3.5 };
    this.event('compass', { x: this.player.x, y: this.player.y });
    return true;
  }
  useChalk() {
    if (this.mode !== 'play' || this.tools.chalk <= 0) return false;
    const k = idx(this.lvl, this.player.x, this.player.y);
    if (this.chalk.has(k)) return false;
    this.tools.chalk--; this.chalk.add(k);
    this.event('chalk', { x: this.player.x, y: this.player.y });
    return true;
  }
  useShears(d = this.player.dir) {
    if (this.mode !== 'play' || this.tools.shears <= 0) return false;
    const p = this.player, nx = p.x + DIRS[d].dx, ny = p.y + DIRS[d].dy;
    if (nx < 0 || ny < 0 || nx >= this.lvl.cols || ny >= this.lvl.rows) return false;
    if (!(this.lvl.walls[idx(this.lvl, p.x, p.y)] & DIRS[d].bit)) return false;
    this.tools.shears--;
    this.lvl.walls[idx(this.lvl, p.x, p.y)] &= ~DIRS[d].bit;
    this.lvl.walls[idx(this.lvl, nx, ny)] &= ~DIRS[d].opp;
    this.lvl.sheared.add(edgeKey(p.x, p.y, d));
    this.popup((p.x + nx) / 2, (p.y + ny) / 2 - 0.4, 'SNIP!', '#c8ffd8', false, 1.2);
    this.event('shears', { x: nx, y: ny });
    return true;
  }
  useFlare() {
    if (this.mode !== 'play' || this.tools.flare <= 0 || !this.sentinel) return false;
    this.tools.flare--;
    this.sentinel.stunUntil = this.time + 6; this.sentinel.state = 'stunned'; this.sentinel.spotted = false;
    this.popup(this.sentinel.x, this.sentinel.y - 0.7, 'STUNNED!', '#ffe27a', true, 1.8);
    this.event('flare', { x: this.player.x, y: this.player.y });
    return true;
  }
  useDash(d = this.player.dir) {
    if (this.mode !== 'play' || this.dashStam < 34 || this.time < this.dashCd || this.player.moving) return false;
    this.dashStam -= 34; this.dashCd = this.time + 0.6;
    this.player.dashing = true; this.player.dashLeft = 3; this.player.dir = d;
    this.event('dash', { x: this.player.x, y: this.player.y, d });
    return true;
  }
  // ---- sim step ----------------------------------------------------------
  step(dt) {
    this.popups = this.popups.filter((p) => this.time - p.born < p.ttl);
    if (this.mode !== 'play') return;
    if (this.time < this.freezeUntil) { this.time += dt; return; }
    this.time += dt; this.gardenTime += dt; this.totalTime += dt;
    this.oil = Math.max(0, this.oil - dt * 0.42);
    this.dashStam = Math.min(100, this.dashStam + dt * 16);
    const p = this.player;
    if (p.moving) {
      p.moving.t += dt / p.moving.dur;
      const t = Math.min(1, p.moving.t);
      const e = t * t * (3 - 2 * t);
      p.px = p.moving.fx + (p.moving.tx - p.moving.fx) * e;
      p.py = p.moving.fy + (p.moving.ty - p.moving.fy) * e;
      if (t >= 1) {
        p.x = p.moving.tx; p.y = p.moving.ty; p.px = p.x; p.py = p.y; p.moving = null;
        this.onEnterCell();
      }
      return;
    }
    if (p.dashing) {
      if (p.dashLeft > 0 && this.tryStep(p.dir)) { p.dashLeft--; return; }
      p.dashing = false; p.dashLeft = 0; return;
    }
    if (p.path.length) {
      const n = p.path[0];
      const d = DIRS.findIndex((dd) => p.x + dd.dx === n.x && p.y + dd.dy === n.y);
      if (d < 0) { p.path = []; return; }
      if (this.tryStep(d)) p.path.shift(); else p.path = [];
      return;
    }
    if (p.queue.length) { const d = p.queue.shift(); this.tryStep(d); }
  }
  advance(ms) { const n = Math.round(ms / (1000 / 60)); for (let i = 0; i < n; i++) this.step(1 / 60); }
  // Sentinel render position eases toward its cell (presentation only).
  easeSentinel(dt) {
    const s = this.sentinel; if (!s) return;
    const k = Math.min(1, dt * 7);
    s.px += (s.x - s.px) * k; s.py += (s.y - s.py) * k;
  }
  stateText() {
    return JSON.stringify({ mode: this.mode, garden: this.gardenIdx + 1, gardenName: this.g.name,
      score: this.score, hearts: this.hearts, moves: this.gardenMoves, totalMoves: this.totalMoves,
      time: Math.round(this.gardenTime), mapPct: this.mapPct, keysHeld: this.keysHeld,
      doorsOpen: this.doorsOpenCount(), chain: this.chain.n, oil: Math.round(this.oil),
      dashStam: Math.round(this.dashStam), tools: this.tools, relics: this.relics,
      player: { x: this.player.x, y: this.player.y },
      sentinel: this.sentinel ? { x: this.sentinel.x, y: this.sentinel.y, state: this.sentinel.state, dist: this.sentinelDist() } : null,
      objective: this.objective, exitSteps: this.exitSteps(), banner: this.banner?.text || null,
      grades: this.grades, winGrade: this.winGrade || null });
  }
}
