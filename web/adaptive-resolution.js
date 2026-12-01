import { DEVICE_PIXEL_RATIO } from './config.js?v=wide';

const SCALES = [1, 0.875, 0.75, 0.625, 0.5];
const WINDOW_MS = 1000;
const RECOVERY_MS = 8000;

export class AdaptiveResolution {
  constructor(renderer) {
    this.renderer = renderer;
    this.level = 0;
    this.healthyMs = 0;
    this.resetWindow();
  }

  sample(time, active) {
    const elapsed = time - this.previous;
    this.previous = active ? time : undefined;
    if (!active || !Number.isFinite(elapsed) || elapsed > 250) {
      this.resetWindow();
      this.healthyMs = 0;
      return;
    }
    this.elapsed += elapsed;
    this.frames++;
    if (elapsed > 21) this.lateFrames++;
    if (this.elapsed < WINDOW_MS) return;

    const lateShare = this.lateFrames / this.frames;
    const frameTime = this.elapsed / this.frames;
    if (lateShare >= 0.12 || frameTime > 19) {
      this.setLevel(Math.min(this.level + 1, SCALES.length - 1));
      this.healthyMs = 0;
    } else if (lateShare < 0.04 && frameTime < 17.5) {
      this.healthyMs += this.elapsed;
      if (this.healthyMs >= RECOVERY_MS) {
        this.setLevel(Math.max(this.level - 1, 0));
        this.healthyMs = 0;
      }
    } else {
      this.healthyMs = 0;
    }
    this.resetWindow();
  }

  setLevel(level) {
    if (this.level === level) return;
    this.level = level;
    this.renderer.setPixelRatio(DEVICE_PIXEL_RATIO * SCALES[level]);
  }

  resetWindow() {
    this.elapsed = 0;
    this.frames = 0;
    this.lateFrames = 0;
  }
}
