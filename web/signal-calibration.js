import * as THREE from 'three';
import { RotaryDial } from './rotary-dial.js?v=calibration-controls';

const MODULES = [
  { id: 'A', x: -5.2, z: -0.8, yaw: Math.PI / 2, step: 1, anchor: true },
  { id: 'B', x: 5.2, z: -0.8, yaw: -Math.PI / 2, step: 1, from: 'A' },
  { id: 'C', x: 0, z: -5.55, yaw: 0, step: 2, from: 'B' },
];
const RECORD_Y = 1.40;
const RECORD_DEPTH = 0.081;
const DIAL_Y = 1.30;
const SECTION_VOXELS = 7;
const GLYPH_SCALE = 0.80;
const GLYPH_OFFSET = -0.095;
const LABEL_Y = 0.352;
const LABEL_HEIGHT = 0.32;
const LABEL_DEPTH = 0.046;

const scanHints = [
  '다이얼이 달린 면의 반대쪽에 관측 기록이 숨겨져 있습니다.',
  'A·B·C 모듈의 뒤로 돌아가 검은 판을 R로 스캔하세요. Tab에서 스캔한 모듈을 골라 볼 수 있습니다.',
  'A는 왼쪽 벽 쪽, B는 오른쪽 벽 쪽, C는 출구 쪽에서 검은 판의 문자와 화살표를 모두 비추세요.',
];
const dialHints = [
  '세 모듈은 서로 이어집니다. 기준 모듈부터 읽어보세요.',
  'A는 보이는 방향 그대로입니다. B는 A에서 한 칸, C는 B에서 두 칸 더 시계 방향으로 돕니다.',
  '각 다이얼을 정면에서 봤을 때 A는 오른쪽, B는 아래, C는 위를 가리켜야 합니다. 중앙에서 보정을 검증하세요.',
];

function makeGlyph(module) {
  const shape = new THREE.Shape();
  const regions = [];
  if (module.anchor) {
    shape.moveTo(-0.34, -0.077);
    shape.lineTo(0.09, -0.077);
    shape.lineTo(0.09, -0.19);
    shape.lineTo(0.35, 0);
    shape.lineTo(0.09, 0.19);
    shape.lineTo(0.09, 0.077);
    shape.lineTo(-0.34, 0.077);
    regions.push([-0.24, 0], [0, 0], [0.18, 0]);
  } else {
    const end = module.step * Math.PI / 2;
    const steps = module.step * 12;
    shape.moveTo(0, 0.334);
    for (let i = 1; i <= steps; i++) {
      const angle = end * i / steps;
      shape.lineTo(0.334 * Math.sin(angle), 0.334 * Math.cos(angle));
    }
    const sin = Math.sin(end), cos = Math.cos(end);
    shape.lineTo(0.431 * sin, 0.431 * cos);
    shape.lineTo(0.269 * sin + 0.167 * cos, 0.269 * cos - 0.167 * sin);
    shape.lineTo(0.107 * sin, 0.107 * cos);
    shape.lineTo(0.204 * sin, 0.204 * cos);
    for (let i = steps - 1; i >= 0; i--) {
      const angle = end * i / steps;
      shape.lineTo(0.204 * Math.sin(angle), 0.204 * Math.cos(angle));
    }
    regions.push([0.269 * Math.sin(0.15), 0.269 * Math.cos(0.15)],
      [0.269 * Math.sin(end * 0.54), 0.269 * Math.cos(end * 0.54)],
      [0.269 * sin + 0.065 * cos, 0.269 * cos - 0.065 * sin]);
  }
  shape.closePath();
  return { shape, regions };
}

export function signalCalibration({ box, label, scene, displayOnlyLayer, sensorOnlyLayer }) {
  const plaqueMaterial = new THREE.MeshStandardMaterial({ color: 0x193033, roughness: 0.78 });
  const clueMaterial = new THREE.MeshStandardMaterial({ color: 0xf4c969, roughness: 0.63, emissive: 0x38200a, emissiveIntensity: 0.55 });
  const dials = new Map();
  const solutions = new Map();
  const indicators = [];
  const records = [];
  const clues = MODULES.map(module => {
    const { id, x, z, yaw, from, step, anchor } = module;
    const nx = Math.round(Math.sin(yaw)), nz = Math.round(Math.cos(yaw));
    const width = nx ? 0.68 : 1.19, depth = nx ? 1.19 : 0.68;
    box(x, 0.96, z, width, 1.92, depth, 0x3c5054, true);
    box(x, 0.15, z, width + 0.18, 0.30, depth + 0.18, 0x27383d, true);
    const header = label('MODULE ' + id, x + nx * 0.351, 1.76, z + nz * 0.351, 0.94, 0.18);
    header.rotation.y = yaw;
    const dial = new RotaryDial({
      x: x + nx * 0.345, y: DIAL_Y, z: z + nz * 0.345, yaw, action: 'signal-dial-' + id, queueTurns: true,
    });
    scene.add(dial.frame);
    dials.set(id, dial);
    solutions.set(id, (step + (anchor ? 0 : solutions.get(from))) % 4);
    const indicator = box(x + nx * 0.357, 1.94, z + nz * 0.357, 0.09, 0.025, 0.09, 0xb79c62);
    indicator.material = new THREE.MeshBasicMaterial({ color: 0xb79c62 });
    indicator.layers.set(displayOnlyLayer);
    indicators.push(indicator);

    const backX = x - nx * 0.365, backZ = z - nz * 0.365;
    const backYaw = yaw + Math.PI;
    const plaque = new THREE.Group();
    plaque.position.set(backX, RECORD_Y, backZ);
    plaque.rotation.y = backYaw;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.02, 0.06), plaqueMaterial);
    plaque.add(board);
    const { shape, regions } = makeGlyph(module);
    const glyph = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }), clueMaterial);
    glyph.scale.set(GLYPH_SCALE, GLYPH_SCALE, 1);
    glyph.position.y = GLYPH_OFFSET;
    glyph.position.z = RECORD_DEPTH - 0.05;
    glyph.layers.set(sensorOnlyLayer);
    plaque.add(glyph);
    scene.add(plaque);
    const sin = Math.sin(backYaw), cos = Math.cos(backYaw);
    const sign = label(anchor ? 'A' : `${from} ➜ ${id}`, backX + LABEL_DEPTH * sin, RECORD_Y + LABEL_Y,
      backZ + LABEL_DEPTH * cos, 0.92, LABEL_HEIGHT, 115);
    sign.rotation.y = backYaw;
    sign.layers.set(sensorOnlyLayer);
    records.push({ id, center: [backX, RECORD_Y, backZ], normal: [sin, 0, cos] });
    const sections = regions.map(() => ({ count: SECTION_VOXELS, voxels: new Set() }));
    const headerSection = { count: 16, voxels: new Set() };
    sections.push(headerSection);
    function sectionAt(px, py, pz) {
      const dx = px - backX, dz = pz - backZ, v = py - RECORD_Y;
      const depth = dx * sin + dz * cos;
      const u = dx * cos - dz * sin;
      if (Math.abs(u) > 0.47) return undefined;
      if (Math.abs(v - LABEL_Y) <= LABEL_HEIGHT / 2 && Math.abs(u) <= 0.461 && Math.abs(depth - LABEL_DEPTH) < 0.006) return headerSection;
      if (Math.abs(v) > 0.47 || Math.abs(depth - RECORD_DEPTH) > 0.012) return undefined;
      for (let i = 0; i < regions.length; i++) {
        const [sx, sy] = regions[i];
        if ((u - sx * GLYPH_SCALE) ** 2 + (v - sy * GLYPH_SCALE - GLYPH_OFFSET) ** 2 < 0.087 ** 2) return sections[i];
      }
      return undefined;
    }
    return { id, count: regions.length * SECTION_VOXELS + headerSection.count, voxels: new Set(), sections, sectionAt,
      contains: (px, py, pz) => Boolean(sectionAt(px, py, pz)) };
  });

  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) box(side * (1.9 + i * 0.75), 0.008, -0.8, 0.40, 0.014, 0.075, 0x79989a);
  }
  for (let i = 0; i < 4; i++) box(0, 0.008, -2.1 - i * 0.64, 0.075, 0.014, 0.32, 0x79989a);
  const consoleAction = 'signal-verify';
  const consoleBase = box(0, 0.61, 0.25, 1.22, 1.22, 0.71, 0x344b4d, true);
  const consoleFace = label('SIGNAL VERIFY', 0, 1.16, 0.612, 1.06, 0.19, 82);
  const verify = box(0, 0.92, 0.627, 0.22, 0.105, 0.055, 0xc7af74);
  verify.material = new THREE.MeshBasicMaterial({ color: 0xc7af74 });
  consoleBase.userData.puzzleAction = consoleFace.userData.puzzleAction = verify.userData.puzzleAction = consoleAction;
  box(-1.95, 1.31, 1.38, 2.49, 0.66, 0.13, 0x344b4d, true);
  for (const x of [-2.82, -1.08]) box(x, 0.54, 1.38, 0.095, 1.08, 0.12, 0x27383d, true);
  label('A / REFERENCE   B / FROM A   C / FROM B', -1.95, 1.46, 1.452, 2.30, 0.17, 82);
  label('E ↻   SHIFT+E ↺   /   TOP = ZERO', -1.95, 1.19, 1.452, 2.08, 0.16, 78);

  let verified = false;
  function showVerified(value) {
    for (const lamp of indicators) lamp.material.color.setHex(value ? 0x9ebf8b : 0xb79c62);
    verify.material.color.setHex(value ? 0x9ebf8b : 0xc7af74);
  }
  const rotaryDevices = [...dials.values()];
  return {
    clues,
    records,
    evidenceHeight: y => y > RECORD_Y - 0.47 && y < RECORD_Y + LABEL_Y + LABEL_HEIGHT / 2,
    isMovingPoint: (x, y, z) => Math.abs(y - DIAL_Y) < 0.234 && rotaryDevices.some(dial => dial.containsMovingPoint(x, y, z)),
    isSolved: () => verified,
    advance(dt) {
      for (const dial of rotaryDevices) dial.update(Math.min(dt, 0.05));
    },
    reset() {
      verified = false;
      showVerified(false);
      for (const dial of rotaryDevices) dial.reset();
    },
    use(action, ready, direction) {
      if (action !== consoleAction) {
        const dial = dials.get(action.slice(-1));
        return dial?.turn(direction) ? '' : '다이얼이 회전 중입니다.';
      }
      if (!ready) return '보정에 필요한 관측 기록이 부족합니다.';
      if (rotaryDevices.some(dial => dial.rotating)) return '다이얼이 멈춘 뒤 다시 검증하세요.';
      if (MODULES.some(({ id }) => dials.get(id).step !== solutions.get(id))) return '보정 관계가 일치하지 않습니다.';
      verified = true;
      showVerified(true);
      return '';
    },
    instruction(ids, hint) {
      if (hint) return (ids.length === clues.length ? dialHints : scanHints)[hint - 1];
      return '실험실의 장비를 살펴보세요.';
    },
  };
}
