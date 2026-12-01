import * as THREE from 'three';
import { SENSOR_HEIGHT, SENSOR_WIDTH } from './config.js';

export class RgbdSensor {
  constructor(renderer, width = SENSOR_WIDTH, height = SENSOR_HEIGHT) {
    this.renderer = renderer;
    this.width = width;
    this.height = height;
    this.asyncReadback = typeof renderer.readRenderTargetPixelsAsync === 'function';

    this.colorTarget = new THREE.WebGLRenderTarget(width, height, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.LinearSRGBColorSpace,
      stencilBuffer: false,
      samples: 0,
    });
    this.colorTarget.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
    this.packTarget = new THREE.WebGLRenderTarget(width, height, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      colorSpace: THREE.NoColorSpace,
    });

    // A fullscreen triangle covers the target so fragCoord addresses the same depth texel.
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { tDepth: { value: this.colorTarget.depthTexture } },
      vertexShader: `
        in vec3 position;
        void main() { gl_Position = vec4(position, 1.0); }
      `,
      fragmentShader: `
        precision highp float;
        precision highp int;
        uniform highp sampler2D tDepth;
        out vec4 outColor;
        void main() {
          float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r;
          uint q = uint(roundEven(clamp(d, 0.0, 1.0) * 16777215.0));
          uvec3 bytes = uvec3(q >> 16u, (q >> 8u) & 255u, q & 255u);
          outColor = vec4(vec3(bytes) / 255.0, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NoBlending,
    });
    const triangle = new THREE.Mesh(geometry, material);
    triangle.frustumCulled = false;
    this.packScene = new THREE.Scene();
    this.packScene.add(triangle);
    this.packCamera = new THREE.Camera();
    this.clearColor = new THREE.Color();
  }

  capture(scene, camera, { id, stageId, generation, timestamp, doorX }) {
    const { renderer, width, height } = this;
    camera.updateMatrixWorld(true);
    const frame = {
      id, stageId, generation, timestamp, doorX, width, height,
      rgba: new Uint8Array(width * height * 4),
      depthRGBA: new Uint8Array(width * height * 4),
      cameraWorld: new Float32Array(camera.matrixWorld.elements),
      inverseProjection: new Float32Array(camera.projectionMatrixInverse.elements),
      near: camera.near,
      far: camera.far,
      colorEncoding: 'linear',
    };

    const target = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const mipLevel = renderer.getActiveMipmapLevel();
    const autoClear = renderer.autoClear;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clearColor);
    const gl = renderer.getContext();
    const dither = gl.isEnabled(gl.DITHER);
    let readback;

    try {
      // Each target carries its own full-size viewport and disabled scissor test.
      renderer.autoClear = false;
      renderer.setRenderTarget(this.colorTarget);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);

      renderer.setRenderTarget(this.packTarget);
      gl.disable(gl.DITHER);
      renderer.render(this.packScene, this.packCamera);

      if (!this.asyncReadback) {
        this.readSync(frame);
        return frame;
      }
      readback = [
        renderer.readRenderTargetPixelsAsync(this.colorTarget, 0, 0, width, height, frame.rgba),
        renderer.readRenderTargetPixelsAsync(this.packTarget, 0, 0, width, height, frame.depthRGBA),
      ];
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    } finally {
      if (dither) gl.enable(gl.DITHER);
      renderer.setRenderTarget(target, face, mipLevel);
      renderer.setClearColor(this.clearColor, alpha);
      renderer.autoClear = autoClear;
    }

    // The renderer is back on its previous target before either GPU fence settles.
    return Promise.allSettled(readback).then(results => {
      if (results.every(result => result.status === 'fulfilled' && result.value)) return frame;
      if (gl.isContextLost()) throw new Error('RGB-D readback interrupted by WebGL context loss');
      this.asyncReadback = false;
      this.readSync(frame);
      return frame;
    });
  }

  readSync(frame) {
    this.renderer.readRenderTargetPixels(this.colorTarget, 0, 0, frame.width, frame.height, frame.rgba);
    this.renderer.readRenderTargetPixels(this.packTarget, 0, 0, frame.width, frame.height, frame.depthRGBA);
  }
}
