import { SENSOR_HEIGHT, SENSOR_WIDTH } from './config.js';
import { CLEAR_DEPTH, linearDepth, readPackedDepth } from './unproject.js';

const DISPLAY_RGB = Uint8Array.from({ length: 256 }, (_, value) => {
  const linear = value / 255;
  const srgb = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.round(255 * srgb);
});

export class SensorPreview {
  constructor(rgbCanvas, depthCanvas) {
    for (const canvas of [rgbCanvas, depthCanvas]) {
      canvas.width = SENSOR_WIDTH;
      canvas.height = SENSOR_HEIGHT;
    }
    this.rgb = rgbCanvas.getContext('2d');
    this.depth = depthCanvas.getContext('2d');
    this.rgbImage = this.rgb.createImageData(SENSOR_WIDTH, SENSOR_HEIGHT);
    this.depthImage = this.depth.createImageData(SENSOR_WIDTH, SENSOR_HEIGHT);
  }

  update({ width, height, near, far, rgba, depthRGBA }) {
    const rgb = this.rgbImage.data;
    const depth = this.depthImage.data;
    const rowSize = width * 4;
    for (let row = 0; row < height; row++) {
      // Display canvases start at the top, but the sensor and unprojection start at the bottom.
      let from = (height - 1 - row) * rowSize;
      const end = (row + 1) * rowSize;
      for (let to = row * rowSize; to < end; to += 4, from += 4) {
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
    this.rgb.clearRect(0, 0, SENSOR_WIDTH, SENSOR_HEIGHT);
    this.depth.clearRect(0, 0, SENSOR_WIDTH, SENSOR_HEIGHT);
  }
}
