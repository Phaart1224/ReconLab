import * as THREE from 'three';
import { CAMERA_VFOV, SENSOR_MAX_RANGE, SENSOR_VFOV } from './config.js?v=beam';

export function scanWindowScale(displayFov = CAMERA_VFOV) {
  return Math.tan(THREE.MathUtils.degToRad(SENSOR_VFOV / 2))
    / Math.tan(THREE.MathUtils.degToRad(displayFov / 2));
}

export class LiveScan {
  constructor() {
    const width = 224;
    const height = 126;
    this.target = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
    });
    this.inverseProjection = { value: new THREE.Matrix4() };
    this.windowScale = { value: scanWindowScale() };
    this.camera = new THREE.Camera();
    this.scene = new THREE.Scene();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        tDepth: { value: this.target.depthTexture },
        tColor: { value: this.target.texture },
        resolution: { value: new THREE.Vector2(width, height) },
        inverseProjection: this.inverseProjection,
        windowScale: this.windowScale,
        maxRange: { value: SENSOR_MAX_RANGE },
      },
      vertexShader: `
        in vec3 position;
        out vec2 screenUV;
        void main() {
          screenUV = (position.xy + 1.0) * 0.5;
          gl_Position = vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        precision highp int;
        uniform highp sampler2D tDepth;
        uniform sampler2D tColor;
        uniform vec2 resolution;
        uniform mat4 inverseProjection;
        uniform float windowScale;
        uniform float maxRange;
        in vec2 screenUV;
        out vec4 outColor;
        void main() {
          vec3 dark = vec3(0.041, 0.058, 0.078);
          outColor = vec4(dark, 1.0);
          vec2 beam = (screenUV - 0.5) / windowScale + 0.5;
          if (any(lessThan(beam, vec2(0.0))) || any(greaterThanEqual(beam, vec2(1.0)))) return;
          vec2 grid = beam * resolution;
          ivec2 pixel = ivec2(floor(grid));
          float depth = texelFetch(tDepth, pixel, 0).r;
          if (depth >= 1.0) return;
          vec2 ndc = (vec2(pixel) + 0.5) / resolution * 2.0 - 1.0;
          vec4 view = inverseProjection * vec4(ndc, depth * 2.0 - 1.0, 1.0);
          float distance = length(view.xyz / view.w);
          if (distance > maxRange) return;
          float dotMask = 1.0 - smoothstep(0.24, 0.52, length(fract(grid) - 0.5));
          float edge = 1.0 - smoothstep(0.86, 1.0, length((beam - 0.5) * 1.45));
          vec3 color = texelFetch(tColor, pixel, 0).rgb;
          vec3 returnColor = vec3(0.08, 0.16, 0.18) + pow(color, vec3(0.60)) * 0.90;
          float strength = mix(1.0, 0.36, distance / maxRange);
          outColor.rgb = mix(dark, returnColor, (0.12 + 0.88 * dotMask) * edge * strength);
        }
      `,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });
    const points = new THREE.Mesh(geometry, material);
    points.frustumCulled = false;
    this.scene.add(points);
  }

  render(renderer, world, sensorCamera, windowScale) {
    this.inverseProjection.value.copy(sensorCamera.projectionMatrixInverse);
    this.windowScale.value = windowScale;
    const target = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(world, sensorCamera);
    } finally {
      renderer.setRenderTarget(target);
    }
    renderer.render(this.scene, this.camera);
  }
}
