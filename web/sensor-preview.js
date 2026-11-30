import { CLEAR_DEPTH, linearDepth, readPackedDepth } from './unproject.js';

const PREVIEW_WIDTH = 192;
const PREVIEW_HEIGHT = 108;

const DISPLAY_RGB = Uint8Array.from({ length: 256 }, (_, value) => {
  const linear = value / 255;
  const srgb = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.round(255 * srgb);
});

export class SensorPreview {
  constructor(rgbCanvas, depthCanvas) {
    for (const canvas of [rgbCanvas, depthCanvas]) {
      canvas.width = PREVIEW_WIDTH;
      canvas.height = PREVIEW_HEIGHT;
    }
    this.rgb = rgbCanvas.getContext('2d');
    this.depth = depthCanvas.getContext('2d');
    this.rgbImage = this.rgb.createImageData(PREVIEW_WIDTH, PREVIEW_HEIGHT);
    this.depthImage = this.depth.createImageData(PREVIEW_WIDTH, PREVIEW_HEIGHT);
  }

  update({ width, height, near, far, rgba, depthRGBA }) {
    const rgb = this.rgbImage.data;
    const depth = this.depthImage.data;
    for (let row = 0; row < PREVIEW_HEIGHT; row++) {
      const sourceY = height - 1 - Math.floor((row + 0.5) * height / PREVIEW_HEIGHT);
      for (let col = 0; col < PREVIEW_WIDTH; col++) {
        const sourceX = Math.floor((col + 0.5) * width / PREVIEW_WIDTH);
        const from = (sourceY * width + sourceX) * 4;
        const to = (row * PREVIEW_WIDTH + col) * 4;
        rgb[to] = DISPLAY_RGB[rgba[from]];
        rgb[to + 1] = DISPLAY_RGB[rgba[from + 1]];
        rgb[to + 2] = DISPLAY_RGB[rgba[from + 2]];
        rgb[to + 3] = 255;

        const packed = readPackedDepth(depthRGBA, from);
        const shade = packed >= CLEAR_DEPTH ? 0 : Math.round(255 * (far - linearDepth(packed, near, far)) / (far - near));
        depth[to] = shade;
        depth[to + 1] = shade;
        depth[to + 2] = shade;
        depth[to + 3] = 255;
      }
    }
    this.rgb.putImageData(this.rgbImage, 0, 0);
    this.depth.putImageData(this.depthImage, 0, 0);
  }

  reset() {
    this.rgb.clearRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
    this.depth.clearRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
  }
}
