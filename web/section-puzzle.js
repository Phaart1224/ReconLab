import * as THREE from 'three';
import { clue } from './lab-puzzles.js?v=training-restored';

const plates = [
  { id: 'I', rows: ['S..#', '##.#', '...T', '.###'] },
  { id: 'II', rows: ['.#..', 'T..#', '##.S', '#..#'] },
  { id: 'III', rows: ['..#T', 'S#..', '.##.', '....'] },
];
const surveyHints = [
  '닫힌 덮개 안쪽에 코어가 지나갈 길이 있습니다.',
  '현재 플레이트를 정면으로 비춰 스캔하면 Tab에서 확대할 수 있습니다.',
  '현재 플레이트 전체를 향해 R을 누르세요. 표시등이 청록색으로 바뀌면 Tab에서 그 플레이트를 확인하세요.',
];
const routeHints = [
  '흰 원이 있는 칸에서 이어지는 빈 칸을 따라가 보세요.',
  '방향 버튼으로 X자 칸을 피해 이동하세요. 금색 소켓에 도달하면 TRANSFER를 누르세요.',
];
const transferRoutes = [
  'A1에서 오른쪽 두 번, 아래 두 번, 오른쪽 한 번을 눌러 C4에 놓고 TRANSFER를 누르세요.',
  'C4에서 왼쪽, 위, 왼쪽 두 번을 눌러 B1에 놓고 TRANSFER를 누르세요.',
  'B1에서 아래 두 번, 오른쪽 세 번, 위 세 번을 눌러 A4에 놓고 TRANSFER를 누르세요.',
];
const controls = [
  { id: 'left', sign: '←', x: -1.52, column: -1, row: 0, label: '코어를 왼쪽으로 이동' },
  { id: 'right', sign: '→', x: -0.84, column: 1, row: 0, label: '코어를 오른쪽으로 이동' },
  { id: 'transfer', sign: 'TRANSFER', x: 0, label: '잠금봉 밀기' },
  { id: 'up', sign: '↑', x: 0.84, column: 0, row: -1, label: '코어를 위로 이동' },
  { id: 'down', sign: '↓', x: 1.52, column: 0, row: 1, label: '코어를 아래로 이동' },
];
const actions = new Map(controls.map(control => ['interlock-' + control.id, control]));
const metal = 0x3b4250;
const edge = 0x747d87;
const graphite = 0x232b34;
const amber = 0xf1b766;
const teal = 0x76c8bd;

export function sectionPuzzle({ box, label, scene, displayOnlyLayer, sensorOnlyLayer }) {
  const pitch = 0.232;
  const plateY = 1.90;
  const plateZ = 0.21;
  const panelZ = 0.57;
  const slot = index => (index - 1.5) * pitch;
  const slotX = (x, column) => x + slot(column);
  const slotY = row => plateY - slot(row);
  const records = [];
  const stationary = [];
  const lamps = [];
  const shutters = [];
  const bright = color => new THREE.MeshBasicMaterial({ color });
  const indicator = (x, y, z, width, height, material) => {
    const mesh = box(x, y, z, width, height, 0.014, graphite);
    mesh.material = material;
    mesh.layers.set(displayOnlyLayer);
    return mesh;
  };

  box(0, 0.13, -0.32, 4.75, 0.26, 2.05, graphite, true);
  box(0, 1.44, -0.50, 4.48, 2.45, 1.28, metal, true);
  box(0, 0.67, 0.28, 4.48, 0.98, 0.70, metal, true);
  box(0, 2.70, -0.38, 4.65, 0.18, 1.73, edge);
  label('CONTAINMENT INTERLOCK', 0, 2.68, 0.497, 2.72, 0.139, 115);
  for (const x of [-1.7, 1.7]) {
    box(x, 2.94, -0.47, 0.22, 0.39, 0.34, graphite);
    box(x, 3.065, -3.46, 0.23, 0.13, 6.13, metal);
    for (const z of [-1.15, -2.85, -4.55, -6.25]) box(x, 3.13, z, 0.33, 0.13, 0.14, edge);
  }
  for (const x of [-2.44, 2.44]) {
    box(x, 0.006, 0.73, 0.041, 0.012, 3.6, edge);
    for (const z of [0.10, 0.47, 0.84, 1.21]) {
      box(x * 0.978, 0.011, z, 0.21, 0.013, 0.061, amber).rotation.y = Math.PI / 4;
    }
  }
  box(0, 0.85, panelZ, 4.37, 0.59, 0.17, graphite, true);
  for (const side of [-1, 1]) {
    const x = side * 2.19;
    box(x, 1.84, 0.26, 0.14, 1.48, 0.32, edge);
    box(x, 0.57, 0.48, 0.17, 0.58, 0.35, graphite);
    for (let rib = 0; rib < 6; rib++) box(x, 0.40 + rib * 0.06, 0.659, 0.13, 0.025, 0.016, edge);
  }
  box(0, 1.20, 0.44, 2.10, 0.14, 0.14, graphite);
  label('R  플레이트 스캔    ·    Tab  복원 보기', 0, 1.20, 0.514, 1.94, 0.115, 88);

  for (const [index, plate] of plates.entries()) {
    const x = (index - 1) * 1.40;
    const parts = [];
    const xray = (px, py, pz, w, h, d, color) => {
      const mesh = box(px, py, pz, w, h, d, color);
      mesh.layers.set(sensorOnlyLayer);
      parts.push(mesh);
      return mesh;
    };
    box(x, plateY, 0.172, 1.25, 1.15, 0.06, graphite);
    for (const side of [-1, 1]) {
      box(x + side * 0.592, plateY, 0.247, 0.050, 1.15, 0.11, edge);
      box(x, plateY + side * 0.552, 0.246, 1.23, 0.046, 0.11, edge);
      const cover = box(x, plateY + side * 0.265, 0.395, 1.10, 0.52, 0.035, metal);
      cover.layers.set(displayOnlyLayer);
      cover.userData.puzzleMoving = true;
      shutters.push({ object: cover, start: cover.position.y, side });
      const rib = box(x, plateY + side * 0.095, 0.418, 0.94, 0.032, 0.024, edge);
      rib.layers.set(displayOnlyLayer);
      rib.userData.puzzleMoving = true;
      shutters.push({ object: rib, start: rib.position.y, side });
    }
    label('PLATE ' + plate.id, x, 2.54, 0.314, 0.66, 0.11);
    const lamp = bright(graphite);
    indicator(x + 0.47, 2.535, 0.321, 0.115, 0.045, lamp);
    lamps.push(lamp);

    const sections = [];
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 4; column++) {
        const cell = plate.rows[row][column];
        const px = slotX(x, column);
        const py = slotY(row);
        const blocked = cell === '#';
        const transfer = cell === 'T';
        const material = blocked ? edge : transfer ? amber : cell === 'S' ? 0x84aacc : teal;
        xray(px, py, blocked ? plateZ + 0.062 : plateZ, 0.211, 0.211, blocked ? 0.15 : 0.028, material);
        if (blocked) {
          xray(px, py, plateZ + 0.143, 0.138, 0.034, 0.024, graphite).rotation.z = Math.PI / 4;
          xray(px, py, plateZ + 0.143, 0.138, 0.034, 0.024, graphite).rotation.z = -Math.PI / 4;
        }
        if (transfer) {
          for (const side of [-1, 1]) {
            xray(px + side * 0.049, py, plateZ + 0.035, 0.025, 0.128, 0.040, graphite);
            xray(px, py + side * 0.049, plateZ + 0.035, 0.128, 0.025, 0.040, graphite);
          }
        }
        sections.push({
          count: 3, voxels: new Set(),
          contains: (sx, sy, sz) => Math.abs(sx - px) < 0.11 && Math.abs(sy - py) < 0.11
            && sz >= plateZ - 0.003 && sz < plateZ + 0.165,
        });
      }
      const legend = label('ABCD'[row], x - 0.518, slotY(row), 0.31, 0.076, 0.088, 80);
      legend.layers.set(sensorOnlyLayer);
      parts.push(legend);
    }
    for (let column = 0; column < 4; column++) {
      const legend = label(String(column + 1), slotX(x, column), plateY + 0.493, 0.31, 0.080, 0.086, 80);
      legend.layers.set(sensorOnlyLayer);
      parts.push(legend);
    }
    const sectionAt = (px, py, pz) => {
      if (Math.abs(px - x) > 0.46 || Math.abs(py - plateY) > 0.46 || pz < plateZ - 0.003 || pz >= plateZ + 0.165) return;
      return sections.find(section => section.contains(px, py, pz));
    };
    const evidence = clue(plate.id, sections.length * 3, (px, py, pz) => !!sectionAt(px, py, pz));
    stationary.push({ ...evidence, sections, sectionAt, parts });
    records.push({
      id: plate.id, center: [x, plateY, 0.283], normal: [0, 0, 1],
      cursor: () => index === active ? [slotX(x, column), slotY(row), 0.465] : null,
    });
  }

  const visualControls = new Map();
  for (const [action, control] of actions) {
    const { x, sign } = control;
    const transfer = control.id === 'transfer';
    const width = transfer ? 0.74 : 0.53;
    const actionGroup = new THREE.Group();
    actionGroup.position.set(x, 0.89, panelZ + 0.12);
    actionGroup.userData.puzzleAction = action;
    scene.add(actionGroup);
    const base = box(x, 0.89, panelZ + 0.08, width + 0.06, 0.40, 0.07, edge);
    base.userData.puzzleAction = action;
    const button = box(0, 0, 0, width, 0.33, 0.09, transfer ? 0x996237 : 0x495c65);
    const face = label(sign, 0, 0, 0.047, width * 0.83, 0.17, transfer ? 81 : 104);
    button.layers.set(displayOnlyLayer);
    face.layers.set(displayOnlyLayer);
    actionGroup.add(button, face);
    const lamp = bright(graphite);
    indicator(x, 0.652, panelZ + 0.119, width * 0.68, 0.025, lamp);
    visualControls.set(action, { group: actionGroup, lamp, z: panelZ + 0.12 });
  }

  const railY = 1.348;
  box(0, railY, 0.263, 4.11, 0.22, 0.18, graphite);
  const bolt = box(-1.40, railY, 0.363, 0.38, 0.119, 0.131, amber);
  bolt.layers.set(displayOnlyLayer);
  bolt.userData.puzzleMoving = true;
  for (const x of [-1.40, 0, 1.40]) {
    box(x, railY, 0.326, 0.44, 0.152, 0.05, edge);
    box(x, railY - 0.074, 0.388, 0.56, 0.035, 0.077, metal);
  }
  const pin = indicator(-1.40, railY, 0.447, 0.072, 0.047, bright(teal));

  let active = 0;
  let column = 0;
  let row = 0;
  let actionTime = 0;
  let lastAction;
  let rejected = false;
  let release = 0;
  let solved = false;

  function use(action, _ready, _direction, observed) {
    if (active >= plates.length) return '';
    const control = actions.get(action);
    const plate = plates[active];
    lastAction = action;
    actionTime = 0.22;
    rejected = true;
    if (!observed.has(plate.id)) return '현재 플레이트를 정면에서 스캔하세요.';

    if (control.id === 'transfer') {
      if (plate.rows[row][column] !== 'T') return '잠금봉이 걸렸습니다. 코어를 금색 소켓까지 이동하세요.';
      active++;
    } else {
      const nextColumn = column + control.column;
      const nextRow = row + control.row;
      const cell = plate.rows[nextRow]?.[nextColumn];
      if (!cell || cell === '#') return '가이드에 걸렸습니다.';
      column = nextColumn;
      row = nextRow;
    }
    rejected = false;
    return '';
  }

  return {
    clues: stationary,
    records,
    use,
    canInteract: action => active < plates.length && actions.has(action),
    interaction: action => actions.get(action)?.label,
    isSolved: () => solved,
    get activeGuide() { return plates[active]?.id; },
    get mechanismStatus() {
      if (active >= plates.length) return '잠금봉 해제';
      return '플레이트 ' + plates[active].id + '  ·  코어 ' + 'ABCD'[row] + (column + 1);
    },
    advance(dt, _player, observed) {
      actionTime = Math.max(0, actionTime - dt);
      const pulse = Math.sin((actionTime / 0.22) * Math.PI);
      for (const [action, control] of visualControls) {
        const moving = action === lastAction && actionTime > 0;
        control.group.position.z = control.z - (moving ? pulse * (rejected ? 0.021 : 0.055) : 0);
        control.lamp.color.setHex(moving ? (rejected ? amber : teal) : graphite);
      }
      for (const [index, lamp] of lamps.entries()) {
        lamp.color.setHex(index < active ? 0x90d69b
          : observed.has(plates[index].id) ? (index === active ? teal : 0x4c8a91)
            : index === active ? amber : graphite);
      }
      if (active >= plates.length) {
        release = Math.min(1, release + dt / 0.9);
        const lid = THREE.MathUtils.smoothstep(release, 0, 1);
        for (const { object, start, side } of shutters) object.position.y = start + side * lid * 0.48;
        if (release === 1) {
          for (const record of stationary) for (const mesh of record.parts) mesh.layers.enable(0);
          solved = true;
        }
      }
      const targetX = active >= plates.length ? 1.96 : (active - 1) * 1.40 + slot(column) * 0.50;
      const targetY = railY + (1.5 - row) * 0.037;
      bolt.position.x = THREE.MathUtils.damp(bolt.position.x, targetX, 12, dt);
      pin.position.x = bolt.position.x;
      pin.position.y = THREE.MathUtils.damp(pin.position.y, targetY, 15, dt);
    },
    instruction(ids, hint) {
      if (active >= plates.length) return '잠금 장치가 열리는 중입니다.';
      if (hint) {
        if (!ids.includes(plates[active].id)) return surveyHints[hint - 1];
        return hint === 3 ? transferRoutes[active] : routeHints[hint - 1];
      }
      return '가이드 플레이트를 복원하고 격리 장치의 잠금봉을 해제하세요.';
    },
  };
}
