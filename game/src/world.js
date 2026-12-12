// Rules and state only: Wren, the timer, moves, hearts, keys, doors, thorns,
// fireflies and levels. Presentation reads the event queue; it never writes back.

import {
  COMPASS_SECONDS, COMPASS_USES, DIRS, DIR_NAMES, LEVELS, START_HEARTS,
  STEP_SECONDS, THORN_TIME_PENALTY, TOTAL_FIREFLIES,
} from './config.js';
import { cellKey, doorOnEdge, findPath, generateMaze, openDegree } from './maze.js';
import { mulberry32 } from './random.js';

export class World {
  constructor(seed = 7) {
    this.best = null; // best finished run this session, memory only
    this.resetRun(seed);
    this.screen = 'title';
  }

  resetRun(seed) {
    this.seed = seed;
    this.levelIndex = 0;
    this.hearts = START_HEARTS;
    this.timer = 0;
    this.moves = 0;
    this.firefliesTotal = 0;
    this.simTime = 0;
    this.events = [];
    this.loadLevel(0);
  }

  loadLevel(index) {
    this.levelIndex = index;
    const level = LEVELS[index];
    this.maze = generateMaze(level, mulberry32(this.seed * 7919 + index * 104729 + 13));
    this.player = { ...this.maze.start };
    this.renderPos = { x: this.player.x, y: this.player.y };
    this.facing = 'east';
    this.slide = null;
    this.dirQueue = [];
    this.pathQueue = [];
    this.visited = new Set();
    this.seen = new Set();
    this.seenItems = new Set();
    this.keysHeld = new Set();
    this.compassUses = COMPASS_USES;
    this.compassUntil = -Infinity;
    this.levelFireflies = 0;
    this.hint = 'Reach the Golden Gate';
    this.markLanternLight();
  }

  get level() { return LEVELS[this.levelIndex]; }
  get compassActive() { return this.simTime < this.compassUntil; }

  emit(type, x = this.player.x, y = this.player.y, extra = {}) {
    this.events.push({ type, x, y, ...extra });
  }

  // The lantern's memory: stepped cells are visited, the ring around Wren is
  // seen. The minimap fills from exactly these two sets and nothing else.
  markLanternLight() {
    this.visited.add(cellKey(this.player.x, this.player.y));
    this.seen.add(cellKey(this.player.x, this.player.y));
    // Lantern light spills only through open passages, never through hedge.
    for (const name of DIR_NAMES) {
      const dir = DIRS[name];
      if (this.maze.cells[this.player.y][this.player.x].walls[dir.wall]) continue;
      const x = this.player.x + dir.dx;
      const y = this.player.y + dir.dy;
      if (x >= 0 && y >= 0 && x < this.maze.cols && y < this.maze.rows) this.seen.add(cellKey(x, y));
    }
    for (const key of this.maze.keys) {
      if (Math.abs(key.x - this.player.x) <= 2 && Math.abs(key.y - this.player.y) <= 2) {
        this.seenItems.add(`key${key.id}`);
      }
    }
    for (const door of this.maze.doors) {
      const near = Math.abs(door.ax - this.player.x) <= 2 && Math.abs(door.ay - this.player.y) <= 2;
      if (near) this.seenItems.add(`door${door.id}`);
    }
  }

  startPlay() {
    if (this.screen === 'title') {
      this.screen = 'play';
      this.emit('start');
    }
  }

  // Space / Enter / the on-screen button, whatever the current screen wants.
  primaryAction() {
    if (this.screen === 'title') this.startPlay();
    else if (this.screen === 'paused') this.screen = 'play';
    else if (this.screen === 'clear') {
      this.loadLevel(this.levelIndex + 1);
      this.screen = 'play';
      this.emit('levelstart');
    } else if (this.screen === 'over') this.retryLevel();
    else if (this.screen === 'win') {
      this.resetRun(this.seed + 1);
      this.screen = 'play';
      this.emit('start');
    }
  }

  togglePause() {
    if (this.screen === 'play') {
      this.screen = 'paused';
      this.emit('pause');
    } else if (this.screen === 'paused') {
      this.screen = 'play';
      this.emit('resume');
    }
  }

  retryLevel() {
    this.firefliesTotal -= this.levelFireflies;
    this.hearts = START_HEARTS;
    const index = this.levelIndex;
    this.loadLevel(index); // same seed: the same hedge, hearts refilled, timer keeps running
    this.screen = 'play';
    this.hint = 'The thorns let go — try again';
    this.emit('retry');
  }

  useCompass() {
    if (this.screen !== 'play' || this.compassUses <= 0) return false;
    this.compassUses--;
    this.compassUntil = this.simTime + COMPASS_SECONDS;
    this.hint = 'The compass points to the Golden Gate';
    this.emit('compass');
    return true;
  }

  // One step attempt. Returns 'step' | 'wall' | 'locked' | 'opened' | 'busy'.
  tryStep(name) {
    if (this.screen !== 'play') return 'busy';
    this.facing = name;
    if (this.slide) {
      if (this.dirQueue.length < 3) this.dirQueue.push(name);
      return 'busy';
    }
    const dir = DIRS[name];
    const nx = this.player.x + dir.dx;
    const ny = this.player.y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= this.maze.cols || ny >= this.maze.rows
      || this.maze.cells[this.player.y][this.player.x].walls[dir.wall]) {
      this.emit('bump', nx, ny);
      return 'wall';
    }
    const door = doorOnEdge(this.maze, this.player.x, this.player.y, nx, ny);
    if (door && !door.open) {
      if (this.keysHeld.has(door.id)) {
        door.open = true;
        this.hint = 'The amber door swings open';
        this.emit('door', nx, ny);
        return 'opened';
      }
      door.rattle = 1;
      this.hint = 'Locked — find the brass key';
      this.emit('locked', nx, ny);
      return 'locked';
    }
    this.slide = {
      from: { ...this.player },
      to: { x: nx, y: ny },
      t: 0,
      dir: name,
    };
    this.moves++;
    this.emit('step', nx, ny);
    return 'step';
  }

  finishSlide() {
    this.player = { ...this.slide.to };
    this.renderPos = { ...this.player };
    this.slide = null;
    this.markLanternLight();

    const fly = this.maze.fireflies.find((f) => !f.taken && f.x === this.player.x && f.y === this.player.y);
    if (fly) {
      fly.taken = true;
      this.levelFireflies++;
      this.firefliesTotal++;
      this.hint = `Firefly caught — ${this.firefliesTotal} of ${TOTAL_FIREFLIES}`;
      this.emit('firefly');
    }
    const key = this.maze.keys.find((k) => !k.taken && k.x === this.player.x && k.y === this.player.y);
    if (key) {
      key.taken = true;
      this.keysHeld.add(key.id);
      this.hint = 'Brass key — find the amber door';
      this.emit('key');
    }
    if (this.maze.thorns.has(cellKey(this.player.x, this.player.y))) {
      this.hearts--;
      this.timer += THORN_TIME_PENALTY;
      this.pathQueue = [];
      this.hint = `Thorns! −1 heart, +${THORN_TIME_PENALTY}s`;
      this.emit('thorn');
      if (this.hearts <= 0) {
        this.screen = 'over';
        this.hint = 'The thorns win — try again';
        this.emit('over');
        return;
      }
    }
    if (this.player.x === this.maze.exit.x && this.player.y === this.maze.exit.y) {
      if (this.levelIndex >= LEVELS.length - 1) {
        this.screen = 'win';
        this.hint = 'Run complete — the gate stands open';
        const run = { time: this.timer, moves: this.moves, fireflies: this.firefliesTotal };
        if (!this.best || run.time < this.best.time) this.best = run;
        this.emit('win');
      } else {
        this.screen = 'clear';
        this.hint = 'Gate reached — deeper into the hedge';
        this.emit('clear');
      }
    }
  }

  // Mouse rules: click an adjacent cell to step, click a visited cell and
  // Wren auto-walks the shortest known route there, bending around thorns.
  clickCell(x, y) {
    if (this.screen !== 'play') return false;
    const dx = x - this.player.x;
    const dy = y - this.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      const name = DIR_NAMES.find((n) => DIRS[n].dx === dx && DIRS[n].dy === dy);
      this.pathQueue = [];
      return this.tryStep(name) !== 'wall';
    }
    if (!this.visited.has(cellKey(x, y))) return false;
    const path = findPath(this.maze, this.player, { x, y }, {
      keysHeld: this.keysHeld,
      allowLockedWithKey: true,
    });
    if (!path || !path.length) return false;
    this.pathQueue = path;
    this.dirQueue = [];
    return true;
  }

  pathPreviewTo(x, y) {
    if (this.screen !== 'play' || !this.visited.has(cellKey(x, y))) return null;
    return findPath(this.maze, this.player, { x, y }, {
      keysHeld: this.keysHeld,
      allowLockedWithKey: true,
    });
  }

  // Is the cell Wren faces a dead end (walls on three sides)? The render
  // dims it so a wrong turn can be felt coming.
  facingDeadEnd() {
    const dir = DIRS[this.facing];
    const x = this.player.x + dir.dx;
    const y = this.player.y + dir.dy;
    if (x < 0 || y < 0 || x >= this.maze.cols || y >= this.maze.rows) return null;
    if (this.maze.cells[this.player.y][this.player.x].walls[dir.wall]) return null;
    return openDegree(this.maze, x, y) === 1 ? { x, y } : null;
  }

  update(dt, heldDirection = null) {
    this.simTime += dt;
    for (const door of this.maze.doors) door.rattle = Math.max(0, door.rattle - dt * 4);
    if (this.screen !== 'play') return;
    this.timer += dt;

    if (this.slide) {
      this.slide.t += dt / STEP_SECONDS;
      const t = Math.min(1, this.slide.t);
      const eased = 1 - (1 - t) * (1 - t);
      this.renderPos = {
        x: this.slide.from.x + (this.slide.to.x - this.slide.from.x) * eased,
        y: this.slide.from.y + (this.slide.to.y - this.slide.from.y) * eased,
      };
      if (t >= 1) this.finishSlide();
      if (this.screen !== 'play' || this.slide) return;
    }

    // Buffered steps are never lost: queue first, then click-to-walk path,
    // then whatever direction is still held down.
    if (this.dirQueue.length) {
      this.tryStep(this.dirQueue.shift());
    } else if (this.pathQueue.length) {
      const next = this.pathQueue[0];
      const name = DIR_NAMES.find((n) =>
        this.player.x + DIRS[n].dx === next.x && this.player.y + DIRS[n].dy === next.y);
      if (!name) {
        this.pathQueue = [];
      } else {
        const result = this.tryStep(name);
        if (result === 'step') this.pathQueue.shift();
        else if (result !== 'opened') this.pathQueue = [];
        // 'opened': keep the head of the path; the next update steps through.
      }
    } else if (heldDirection) {
      this.tryStep(heldDirection);
    }
  }

  stateText() {
    return JSON.stringify({
      screen: this.screen,
      seed: this.seed,
      level: this.levelIndex + 1,
      levelName: this.level.name,
      cols: this.maze.cols,
      rows: this.maze.rows,
      player: { ...this.player },
      exit: { ...this.maze.exit },
      timer: Math.round(this.timer * 10) / 10,
      moves: this.moves,
      hearts: this.hearts,
      fireflies: this.firefliesTotal,
      levelFireflies: this.levelFireflies,
      keysHeld: [...this.keysHeld],
      doorsOpen: this.maze.doors.map((d) => d.open),
      compassUses: this.compassUses,
      compassActive: this.compassActive,
      visited: this.visited.size,
      seen: this.seen.size,
      hint: this.hint,
    });
  }
}
