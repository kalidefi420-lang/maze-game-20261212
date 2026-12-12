// Keyboard and pointer. Directions are buffered into the world so a step
// pressed mid-slide is never lost; holding a direction keeps Wren walking.

import { ACTION_BUTTON, COMPASS_BUTTON, VIEW } from './config.js';
import { cellAtPixel } from './render.js';

const KEY_DIRECTIONS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

const inside = (point, rect) =>
  point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;

export class Input {
  constructor(canvas, world, hooks) {
    this.canvas = canvas;
    this.world = world;
    this.hooks = hooks;
    this.held = [];
    this.hoverCell = null;

    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.onKeyUp(event));
    canvas.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    canvas.addEventListener('pointermove', (event) => this.onPointerMove(event));
    canvas.addEventListener('pointerleave', () => {
      this.hoverCell = null;
      this.hooks.onHover(null);
    });
  }

  heldDirection() {
    return this.held.length ? this.held[this.held.length - 1] : null;
  }

  onKeyDown(event) {
    this.hooks.onAnyInteraction();
    const direction = KEY_DIRECTIONS[event.code];
    if (direction) {
      event.preventDefault();
      if (!this.held.includes(direction)) this.held.push(direction);
      if (!event.repeat) this.world.tryStep(direction);
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault();
      if (!event.repeat) this.hooks.onPrimary();
    } else if (event.code === 'KeyC') {
      this.hooks.onCompass();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) this.hooks.onPause();
    } else if (event.code === 'KeyM') {
      if (!event.repeat) this.hooks.onMute();
    }
  }

  onKeyUp(event) {
    const direction = KEY_DIRECTIONS[event.code];
    if (direction) this.held = this.held.filter((name) => name !== direction);
  }

  logicalPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  onPointerDown(event) {
    this.hooks.onAnyInteraction();
    const point = this.logicalPoint(event);
    if (inside(point, COMPASS_BUTTON)) {
      this.hooks.onCompass();
      return;
    }
    if (this.world.screen !== 'play') {
      if (this.world.screen === 'title' || inside(point, ACTION_BUTTON)) this.hooks.onPrimary();
      return;
    }
    const cell = cellAtPixel(this.hooks.geometry(), this.world.maze, point.x, point.y);
    if (cell) this.world.clickCell(cell.x, cell.y);
  }

  onPointerMove(event) {
    const point = this.logicalPoint(event);
    const cell = this.world.screen === 'play'
      ? cellAtPixel(this.hooks.geometry(), this.world.maze, point.x, point.y)
      : null;
    this.hoverCell = cell;
    this.hooks.onHover(cell);
  }
}
