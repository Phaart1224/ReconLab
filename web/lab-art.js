import * as THREE from 'three';
import { standard } from './materials.js';
import { applyRoomEnvironment } from './room-assets.js';

export const DISPLAY_ONLY_LAYER = 1;

const palettes = {
  calibration: { wall: 0xd6e1df, floor: 0x7b8e92, trim: 0x314d53, light: 0xf2fcff, fill: 0xeafaff, hum: 0.015 },
  dark: { wall: 0x78858b, floor: 0x414c53, trim: 0x283339, light: 0xffe0ac, fill: 0xdce9f3, hum: 0.019 },
  occlusion: { wall: 0xa9aaa2, floor: 0x69716e, trim: 0x485357, light: 0xffe2c7, fill: 0xf2ece3, hum: 0.017 },
  perspective: { wall: 0x425563, floor: 0x4b5d6b, trim: 0x263846, light: 0xd8eeff, fill: 0xd7eaff, hum: 0.014 },
  section: { wall: 0x9696a8, floor: 0x515362, trim: 0x37364a, light: 0xe7e0fe, fill: 0xe5e7f4, hum: 0.018 },
};

const environments = new WeakMap();
export async function applyLabEnvironment(renderer, room) {
  if (!environments.has(renderer)) {
    environments.set(renderer, applyRoomEnvironment(renderer, room.scene).catch(error => {
      environments.delete(renderer);
      throw error;
    }));
  }
  try {
    room.scene.environment = (await environments.get(renderer)).texture;
    room.scene.environmentIntensity = 0.28;
  } catch (error) {
    console.warn('Lab environment lighting unavailable:', error);
    room.warnings.push('실험실 간접광을 기본 조명으로 표시합니다.');
  }
}

const textureTiles = new Map();
function surfaceTile(type) {
  if (textureTiles.has(type)) return textureTiles.get(type);
  const size = 128;
  const grain = new Float32Array(size * size);
  let seed = 7418;
  for (let i = 0; i < grain.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = i % size;
    const y = Math.floor(i / size);
    const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
    const seam = type === 'floor' && edge < 2 ? -0.20 : 0;
    const grainStrength = type === 'floor' ? 0.10 : 0.052;
    grain[i] = seam + (seed / 0xffffffff - 0.5) * grainStrength
      + Math.sin(x * Math.PI * 2 / size) * Math.cos(y * Math.PI * 4 / size) * 0.018;
  }
  const color = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(color.length);
  const normal = new Uint8Array(color.length);
  const value = (x, y) => grain[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4;
      const tone = value(x, y);
      color.set([224 + tone * 182, 224 + tone * 182, 224 + tone * 182, 255], index);
      const roughness = Math.round((type === 'floor' ? 213 : 173) - tone * 72);
      rough.set([roughness, roughness, roughness, 255], index);
      const nx = (value(x - 1, y) - value(x + 1, y)) * 0.48;
      const ny = (value(x, y - 1) - value(x, y + 1)) * 0.48;
      normal.set([128 + nx * 127, 128 + ny * 127, 255, 255], index);
    }
  }
  textureTiles.set(type, [color, rough, normal].map((data, i) => {
    const texture = new THREE.DataTexture(data, size, size);
    if (i === 0) texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  }));
  return textureTiles.get(type);
}

export function createLabArt({ id, title, width, depth, accent, scene, box, label, textures }) {
  const style = id === 'orientation' ? palettes.calibration : palettes[id];
  const roomNumber = Object.keys(palettes).indexOf(id) + 1;
  const front = -depth / 2;
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const paint = new Map();

  function surface(mesh, kind, color, horizontal, vertical) {
    const key = [kind, color, horizontal, vertical].join();
    if (!paint.has(key)) {
      const [map, roughnessMap, normalMap] = surfaceTile(kind).map(source => {
        const texture = source.clone();
        texture.repeat.set(horizontal, vertical);
        textures.push(texture);
        return texture;
      });
      paint.set(key, standard(color, {
        map, roughnessMap, normalMap,
        normalScale: new THREE.Vector2(0.46, 0.46),
        roughness: 0.96,
        metalness: kind === 'wall' ? 0.13 : 0.04,
      }));
    }
    mesh.material = paint.get(key);
  }

  function wallTrim(height, bandHeight, thickness, color) {
    const x = halfWidth - 0.08;
    const z = halfDepth - 0.08;
    const opening = 0.96;
    const contour = new THREE.Shape();
    contour.moveTo(-opening, z);
    for (const [px, py] of [
      [-x, z], [-x, -z], [x, -z], [x, z], [opening, z],
      [opening, z - thickness], [x - thickness, z - thickness], [x - thickness, -z + thickness],
      [-x + thickness, -z + thickness], [-x + thickness, z - thickness], [-opening, z - thickness],
    ]) contour.lineTo(px, py);
    contour.closePath();
    const geometry = new THREE.ExtrudeGeometry(contour, { bevelEnabled: false, depth: bandHeight });
    const band = new THREE.Mesh(geometry, standard(color, { roughness: 0.59, metalness: 0.12 }));
    band.rotation.x = -Math.PI / 2;
    band.position.y = height - bandHeight / 2;
    band.receiveShadow = true;
    scene.add(band);
  }

  function wallPanels() {
    const panelRuns = Math.round((depth - 0.18) / 1.30);
    const rearRuns = Math.round((width - 0.18) / 1.30);
    const frontSpan = halfWidth - 0.09 - 0.96;
    const frontRuns = Math.round(frontSpan / 1.30);
    const seamSections = [[0.20, 0.99], [1.11, 2.70]];
    const sideFace = halfWidth - 0.087;
    const rearFace = halfDepth - 0.087;
    const frontFace = -rearFace;
    const seamCount = seamSections.length * (rearRuns - 1 + 2 * (panelRuns + frontRuns - 2));
    const seams = new THREE.InstancedMesh(new THREE.BoxGeometry(), standard(style.trim, { roughness: 0.78 }), seamCount);
    seams.receiveShadow = true;
    const transform = new THREE.Matrix4();
    let index = 0;
    function placeSeam(x, y, z, w, h, d) {
      transform.makeScale(w, h, d).setPosition(x, y, z);
      seams.setMatrixAt(index++, transform);
    }

    for (const [bottom, top] of seamSections) {
      const y = (top + bottom) / 2;
      for (let i = 1; i < rearRuns; i++) {
        const x = (i / rearRuns * 2 - 1) * sideFace;
        placeSeam(x, y, rearFace, 0.012, top - bottom, 0.009);
      }
      for (const side of [-1, 1]) {
        for (let i = 1; i < panelRuns; i++) {
          const z = (i / panelRuns * 2 - 1) * rearFace;
          placeSeam(side * sideFace, y, z, 0.009, top - bottom, 0.012);
        }
        for (let i = 1; i < frontRuns; i++) {
          const x = side * (0.96 + frontSpan * i / frontRuns);
          placeSeam(x, y, frontFace, 0.012, top - bottom, 0.009);
        }
      }
    }
    scene.add(seams);
    wallTrim(0.12, 0.09, 0.028, style.trim);
    wallTrim(1.05, 0.10, 0.020, accent);
    wallTrim(2.76, 0.09, 0.028, style.trim);

    for (const side of [-1, 1]) {
      const wallX = side * sideFace;
      const position = side * (halfDepth * 0.39);
      const normal = -side;
      box(wallX, 1.6, position, 0.064, 0.77, 1.40, style.trim);
      box(wallX + normal * 0.036, 1.6, position, 0.015, 0.66, 1.25, 0x596871);
      for (let row = 0; row < 5; row++) {
        box(wallX + normal * 0.048, 1.40 + row * 0.093, position, 0.013, 0.020, 0.86, style.trim);
      }
      const sign = label(title.toUpperCase(), wallX + normal * 0.048, 2.32, position, 1.65, 0.30);
      sign.rotation.y = normal * Math.PI / 2;
    }
  }

  function ceilingLights() {
    const rows = depth > 11 ? [-depth * 0.31, 0, depth * 0.31] : [-depth * 0.27, depth * 0.27];
    const columns = width > 11 ? [-width * 0.28, 0, width * 0.28] : [-width * 0.25, width * 0.25];
    const diffuser = new THREE.MeshBasicMaterial({ color: style.light });
    for (const x of columns) {
      box(x, 3.10, 0, 0.16, 0.15, depth - 0.32, style.trim);
      for (const z of rows) {
        box(x, 3.075, z, 2.04, 0.13, 0.37, style.trim);
        const face = box(x, 2.997, z, 1.87, 0.027, 0.29, style.light);
        face.material = diffuser;
      }
    }
    scene.add(new THREE.HemisphereLight(style.fill, 0xa5a0a0, id === 'dark' ? 1.35 : 1.48));
    const key = new THREE.SpotLight(style.light, 120, Math.max(width, depth), Math.PI / 2.8, 0.74);
    key.position.set(-width * 0.17, 2.97, depth * 0.16);
    key.target.position.set(0, 0, -depth * 0.12);
    key.castShadow = true;
    key.shadow.mapSize.set(768, 768);
    key.shadow.camera.near = 0.45;
    key.shadow.normalBias = 0.022;
    key.shadow.bias = -0.00016;
    scene.add(key, key.target);
    const fill = new THREE.PointLight(style.fill, 44, Math.max(width, depth));
    fill.position.set(width * 0.22, 2.90, -depth * 0.18);
    scene.add(fill);
    return key.shadow;
  }

  function decorate(floor, ceiling, walls, door, keypad, screen) {
    surface(floor, 'floor', style.floor, Math.round(width / 1.15), Math.round((depth + 0.9) / 1.15));
    surface(ceiling, 'wall', 0xaebdc3, Math.round(width / 1.75), Math.round(depth / 1.75));
    for (const { mesh, span } of walls) {
      surface(mesh, 'wall', style.wall, Math.max(1, Math.round(span / 1.28)), 3);
    }
    wallPanels();
    const shadow = ceilingLights();
    // Painted markings stay within the moving leaf's original volume for scan masking.
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');
    const metal = ctx.createLinearGradient(0, 0, canvas.width, 0);
    metal.addColorStop(0, '#2c3a43');
    metal.addColorStop(0.5, '#60707a');
    metal.addColorStop(1, '#31414a');
    ctx.fillStyle = metal;
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = '#1c292e';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 15, 228, 354);
    ctx.strokeRect(28, 28, 200, 328);
    ctx.fillStyle = new THREE.Color(accent).getStyle();
    ctx.fillRect(32, 73, 192, 10);
    ctx.fillRect(32, 320, 192, 12);
    ctx.fillStyle = '#e8f0ef';
    ctx.font = 'bold 90px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(roomNumber).padStart(2, '0'), 128, 230);
    ctx.font = '600 15px sans-serif';
    ctx.fillText('RESEARCH WING', 128, 260);
    const doorTexture = new THREE.CanvasTexture(canvas);
    doorTexture.colorSpace = THREE.SRGBColorSpace;
    textures.push(doorTexture);
    door.material = standard(0xffffff, { map: doorTexture, roughness: 0.48, metalness: 0.30 });

    label('LAB ' + String(roomNumber).padStart(2, '0') + '  /  ' + title.toUpperCase(), 0, 2.78, front + 0.122, 2.55, 0.35);
    const stateLight = box(0, 2.53, front + 0.135, 0.86, 0.042, 0.031, 0xffbc68);
    stateLight.material = new THREE.MeshBasicMaterial({ color: 0xffbc68 });
    stateLight.layers.set(DISPLAY_ONLY_LAYER);

    // Guides and vents are placed on the boundary so they preserve walking clearances.
    for (const side of [-1, 1]) {
      box(side * (halfWidth - 0.33), 0.005, 0, 0.055, 0.009, depth - 0.44, accent);
      box(side * 0.62, 0.008, front + 0.66, 0.041, 0.010, 1.12, accent);
      box(side * 0.88, 1.42, front + 0.215, 0.052, 2.28, 0.033, style.trim);
    }
    if (keypad) {
      keypad.material = standard(style.trim, { roughness: 0.46, metalness: 0.36 });
      for (const x of [-0.18, 0, 0.18]) {
        for (const y of [1.20, 1.29, 1.38]) {
          const key = box(1.48 + x, y, front + 0.320, 0.085, 0.047, 0.040, 0x687b84);
          key.userData.keypad = true;
        }
      }
      screen.position.y += 0.045;
    }

    return {
      shadow,
      hum: style.hum,
      footsteps: id === 'orientation' || id === 'calibration' || id === 'section' ? 'step_resilient' : 'step_hard',
      updateDoor(state) {
        stateLight.material.color.setHex(state === 'locked' ? 0xffbc68 : 0x7ef2bc);
      },
    };
  }

  return { decorate };
}
