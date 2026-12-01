import { clue, segments } from './lab-puzzles.js?v=p5';

const low = 0.10;
const high = 0.43;
const wireWidth = 0.16;
const wireHeight = 0.08;
const crossingX = -1.62;
const crossingZ = -0.22;

const booths = [
  { id: 'a', digit: '2', x: 0, z: 1.28, opening: '-x', color: 0x79ead8, strokes: 'abged' },
  { id: 'b', digit: '4', x: 2.65, z: -0.72, opening: '-z', color: 0xc9a5ff, strokes: 'fgbc' },
  { id: 'c', digit: '7', x: -2.65, z: -1.45, opening: '+z', color: 0xffb957, strokes: 'abc' },
];

const nodes = {
  start: [-3.75, low, 4.40],
  'entry-tee': [-2.80, low, 4.40],
  'entry-stop': [-2.80, low, 5.42],
  'a-in': [-0.55, low, 1.58],
  'a-out': [-0.55, low, 0.98],
  'bridge-tee': [-1.05, low, crossingZ],
  'bridge-rise': [-1.05, high, crossingZ],
  'bridge-stop': [-2.10, high, crossingZ],
  'b-in': [2.35, low, -1.32],
  'b-out': [2.95, low, -1.32],
  'c-in': [-2.95, low, -0.86],
  'c-out': [-2.35, low, -0.86],
  exit: [0.10, low, -4.05],
};

// The plan-view crossing has no node: the upper spur passes over C's lower outlet.
const edges = [
  ['start', 'entry-tee'],
  ['entry-tee', 'entry-stop'],
  ['entry-tee', 'a-in', [[-1.73, low, 4.40], [-1.73, low, 1.58]]],
  ['a-in', 'a-out'],
  ['a-out', 'bridge-tee', [[-1.05, low, 0.98]]],
  ['bridge-tee', 'bridge-rise'],
  ['bridge-rise', 'bridge-stop'],
  ['bridge-tee', 'b-in', [[-1.05, low, -3.15], [2.35, low, -3.15]]],
  ['b-in', 'b-out'],
  ['b-out', 'c-in', [[2.95, low, -4.55], [-4.10, low, -4.55], [-4.10, low, 0.72], [-2.95, low, 0.72]]],
  ['c-in', 'c-out'],
  ['c-out', 'exit', [[-2.35, low, 0.26], [crossingX, low, 0.26], [crossingX, low, -4.05]]],
];

function routeCode(node, visited) {
  if (node === 'exit') return '';
  visited.add(node);
  for (const [from, to] of edges) {
    const next = node === from ? to : node === to ? from : null;
    if (!next || visited.has(next)) continue;
    const rest = routeCode(next, visited);
    if (rest !== null) {
      const digit = booths.find(({ id }) => node === id + '-in')?.digit ?? '';
      return digit + rest;
    }
  }
  return null;
}

const code = routeCode('start', new Set());

function surface(id, count, x, y, z, width, depth) {
  return clue(id, count, (px, py, pz) => Math.abs(py - y) <= 0.008
    && Math.abs(px - x) <= width / 2 + 0.003 && Math.abs(pz - z) <= depth / 2 + 0.003);
}

function groupedClue(id, sections) {
  const sectionAt = (x, y, z) => sections.find(section => section.contains(x, y, z));
  return { ...clue(id, sections.reduce((sum, section) => sum + section.count, 0),
    (x, y, z) => !!sectionAt(x, y, z)), sections, sectionAt };
}

const wireColor = 0xb98b51;
const connectorColor = 0xf1ca81;
const sleeveColor = 0x56646a;

function buildBooth(box, { id, x, z, opening, color, strokes }) {
  const boardHeight = 0.85;
  const strokeHeight = 0.075;
  const wallHeight = 1.86;
  const offset = 0.82;
  const wallColor = 0x35535d;
  for (const sign of [-1, 1]) {
    const face = sign === -1 ? '-' : '+';
    if (opening !== face + 'x') {
      box(x + sign * offset, wallHeight / 2, z, 0.13, wallHeight, 1.74, wallColor, true);
    }
    if (opening !== face + 'z') {
      box(x, wallHeight / 2, z + sign * offset, 1.74, wallHeight, 0.13, wallColor, true);
    }
  }
  box(x, boardHeight / 2, z, 1.04, boardHeight, 1.18, 0x25323b, true);
  const digit = [...strokes].map(stroke => {
    const [u, v, width, height] = segments[stroke];
    const cx = x + u * 0.84;
    const cz = z - v * 0.52;
    const w = width * 0.84;
    const d = 'agd'.includes(stroke) ? 0.128 : height * 0.52;
    box(cx, boardHeight + strokeHeight / 2, cz, w, strokeHeight, d, color, true);
    return surface(stroke, 9, cx, boardHeight + strokeHeight, cz, w, d);
  });
  const ports = ['in', 'out'].map(side => {
    const [px, , pz] = nodes[id + '-' + side];
    box(px, 0.19, pz, 0.22, 0.38, 0.22, connectorColor);
    return surface(side, 8, px, 0.38, pz, 0.22, 0.22);
  });
  return groupedClue('booth-' + id, [...digit, ...ports]);
}

function buildWires(box) {
  for (const [from, to, bends = []] of edges) {
    const path = [nodes[from], ...bends, nodes[to]];
    for (let i = 1; i < path.length; i++) {
      const [x1, y1, z1] = path[i - 1];
      const [x2, y2, z2] = path[i];
      box((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2,
        Math.abs(x2 - x1) + wireWidth, Math.abs(y2 - y1) + wireHeight,
        Math.abs(z2 - z1) + wireWidth, wireColor);
    }
  }
}

function buildTerminal(box, label, node) {
  const [x, , z] = nodes[node];
  const width = node === 'start' ? 0.58 : 0.50;
  box(x, 0.10, z, width, 0.20, 0.30, connectorColor);
  label(node.toUpperCase(), x, 0.201, z, width - 0.05, 0.23, 90).rotation.x = -Math.PI / 2;
  return surface(node, 12, x, 0.201, z, width, 0.30);
}

function buildStop(box, node, acrossX) {
  const [x, y, z] = nodes[node];
  const [width, depth] = acrossX ? [0.24, 0.34] : [0.34, 0.24];
  box(x, y, z, width, 0.16, depth, sleeveColor);
  box(x, y + 0.09, z, width * 0.6, 0.04, depth * 0.6, 0xe28f67);
  return surface(node, 8, x, y + 0.11, z, width * 0.6, depth * 0.6);
}

export function occlusionPuzzle(box, label) {
  const clues = booths.map(booth => buildBooth(box, booth));
  buildWires(box);
  const [entryX, , entryZ] = nodes['entry-tee'];
  box(entryX, 0.10, entryZ, 0.30, 0.16, 0.30, connectorColor);
  const [bridgeX, , bridgeZ] = nodes['bridge-tee'];
  box(bridgeX, 0.105, bridgeZ, 0.30, 0.17, 0.30, connectorColor);
  box(bridgeX, high, bridgeZ, 0.23, 0.14, 0.23, connectorColor);
  const [stopX, , stopZ] = nodes['bridge-stop'];
  box(stopX, 0.195, stopZ, 0.11, 0.39, 0.12, sleeveColor);

  clues.push(
    buildTerminal(box, label, 'start'),
    buildTerminal(box, label, 'exit'),
    groupedClue('entry-branch', [
      surface('entry-tee', 10, entryX, 0.18, entryZ, 0.30, 0.30),
      buildStop(box, 'entry-stop', false),
    ]),
    groupedClue('bridge', [
      surface('bridge-tee', 10, bridgeX, 0.19, bridgeZ, 0.30, 0.30),
      surface('bridge-rise', 8, bridgeX, high + 0.07, bridgeZ, 0.23, 0.23),
      surface('upper-wire', 12, crossingX, high + wireHeight / 2, crossingZ, 0.43, wireWidth),
      surface('lower-wire', 12, crossingX, low + wireHeight / 2, crossingZ, wireWidth, 0.50),
      buildStop(box, 'bridge-stop', true),
    ]),
  );
  label('CIRCUIT TEST', 0, 1.61, 2.169, 1.42, 0.22, 82);
  label('START → EXIT · 연결된 작업대 숫자 순서', 0, 1.35, 2.169, 1.42, 0.22, 55);
  label('겹친 배선은 자유 보기에서 높이를 비교', 0, 1.10, 2.169, 1.42, 0.22, 52);

  return {
    clues,
    evidenceHeight: y => (y > 0.128 && y < 0.22) || (y > 0.37 && y < 0.55) || (y > 0.915 && y < 0.935),
    code,
    topViewWidth: 22,
    terminalPrompt: 'START부터 EXIT까지 실제로 연결된 작업대의 숫자를 순서대로 입력하세요.',
    incompleteMessage(ids) {
      return booths.every(({ id }) => ids.includes('booth-' + id))
        ? '일부 접합부의 기록이 부족합니다. 시작·종료 단자와 분기점, 높이가 다른 교차부를 스캔하세요.'
        : '각 작업대의 돌출 숫자와 입·출력 단자를 스캔하세요.';
    },
    instruction(ids, hint) {
      const workbenches = ids.filter(id => id.startsWith('booth-')).length;
      const progress = `작업대 ${workbenches}/3 · 접합부 ${ids.length - workbenches}/${clues.length - booths.length} · `;
      if (hint === 3 || ids.length === clues.length) return progress + 'Tab의 상단 보기에서 경로를 찾고, 자유 보기로 겹친 배선의 높이를 비교하세요.';
      if (hint === 2 || workbenches === booths.length) return progress + 'START와 EXIT, 분기와 교차부의 실제 연결을 스캔하세요.';
      if (hint === 1) return progress + '작업대의 열린 쪽에서 돌출 숫자와 아래의 두 단자를 관측하세요.';
      return progress + '작업대의 돌출 숫자와 배선 접합부를 R로 스캔하세요.';
    },
  };
}
