import { SENSOR_MAX_RANGE } from './config.js?v=beam';

const MAX_PACKED_DEPTH = 0xffffff;
export const CLEAR_DEPTH = MAX_PACKED_DEPTH - 1;

export function readPackedDepth(bytes, offset) {
  return bytes[offset] * 65536 + bytes[offset + 1] * 256 + bytes[offset + 2];
}

export function linearDepth(packed, near, far) {
  const deviceDepth = packed / MAX_PACKED_DEPTH;
  return near * far / (far - deviceDepth * (far - near));
}

export class DepthUnprojector {
  constructor(width, height, maxRange = SENSOR_MAX_RANGE) {
    this.xNdc = Float64Array.from({ length: width }, (_, x) => 2 * (x + 0.5) / width - 1);
    this.yNdc = Float64Array.from({ length: height }, (_, y) => 2 * (y + 0.5) / height - 1);
    this.maxRangeSquared = maxRange ** 2;
    this.samples = {
      positions: new Float32Array(width * height * 3),
      colors: new Float32Array(width * height * 3),
      count: 0,
    };
  }

  unproject(frame) {
    const { rgba, depthRGBA, inverseProjection: p, cameraWorld: m, near, far } = frame;
    const { xNdc, yNdc, samples, maxRangeSquared } = this;
    const { positions, colors } = samples;
    let pixel = 0;
    let write = 0;

    for (const ny of yNdc) {
      for (const nx of xNdc) {
        const offset = pixel * 4;
        pixel++;
        const packed = readPackedDepth(depthRGBA, offset);
        if (packed >= CLEAR_DEPTH) continue;

        // Readback is bottom-up, which already matches WebGL NDC. Matrices are column-major.
        const nz = 2 * packed / MAX_PACKED_DEPTH - 1;
        const w = p[3] * nx + p[7] * ny + p[11] * nz + p[15];
        if (!Number.isFinite(w) || Math.abs(w) < 1e-8) continue;
        const x = (p[0] * nx + p[4] * ny + p[8] * nz + p[12]) / w;
        const y = (p[1] * nx + p[5] * ny + p[9] * nz + p[13]) / w;
        const z = (p[2] * nx + p[6] * ny + p[10] * nz + p[14]) / w;
        const axial = -z;
        if (!(axial >= near - 1e-6 && axial <= far + 1e-6) || !(x * x + y * y + z * z <= maxRangeSquared)) continue;

        const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
        const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(wz)) continue;
        positions[write] = wx;
        colors[write++] = rgba[offset] / 255;
        positions[write] = wy;
        colors[write++] = rgba[offset + 1] / 255;
        positions[write] = wz;
        colors[write++] = rgba[offset + 2] / 255;
      }
    }
    samples.count = write / 3;
    return samples;
  }
}
