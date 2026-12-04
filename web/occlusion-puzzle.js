import { clue } from './lab-puzzles.js?v=training-restored';

// Bounds are [left, right, far, near] in the horizontal plane.
const docks = [
  [-8.6, 8.6, 5.80, 10],
  [-8.75, 8.75, -10.9, -5.65],
];
const decks = [
  [4.12, 5.08, 1.45, 5.82],
  [0.98, 5.08, 1.43, 2.40],
  [0.54, 2.02, -0.43, 2.40],
  [-5.58, 1.75, -0.65, 0.32],
  [-5.65, -4.67, -2.25, 0.32],
  [-7.72, -4.90, -2.28, -1.28],
  [-7.72, -6.75, -4.54, -2.27],
  [-7.72, -4.68, -4.55, -3.58],
  [-5.65, -4.67, -5.70, -3.58],
  // These branches end at the void or stop short of another deck.
  [-4.83, -3.89, 3.42, 5.82],
  [-0.46, 0.46, 4.02, 5.82],
  [6.99, 7.94, 3.31, 5.82],
  [5.07, 6.09, -0.95, 2.10],
  [6.14, 7.10, -5.67, -1.65],
  [0.62, 1.54, -2.24, -0.43],
];
// These appear continuous from above, but sit on different levels.
const loweredDeck = [0.62, 1.54, -5.68, -2.21];
const raisedDeck = [-4.74, -3.82, 0.70, 3.44];

const deckColor = 0x687576;
const fascia = 0x3b4f53;
const inspectionPoints = [
  { id: 'east-joint', x: 2.82, z: 1.88 },
  { id: 'outer-joint', x: -7.24, z: -2.84 },
  { id: 'west-landing', x: -5.19, z: -4.21 },
];
const crossingHints = [
  '발판의 표면과 높이를 모두 관측하세요. 위에서 이어져 보여도 높이가 다를 수 있습니다.',
  '출발 쪽 오른쪽 발판에서 시작하세요. Tab의 상단 보기로 굽은 길을 확인하고 금색 접점 세 곳을 스캔하세요.',
  '오른쪽 발판으로 전진하고 중앙까지 왼쪽으로 이동하세요. 전진한 뒤 왼쪽 끝까지 가고, 한 번 더 왼쪽 바깥 길로 돌아 마지막 발판에서 오른쪽으로 꺾으세요.',
];
const missingHints = [
  '건너온 발판에 기록해야 할 표식이 남았습니다.',
  '오른쪽 첫 굽이와 왼쪽 바깥 길, 반대편 착륙장 직전의 금색 접점을 확인하세요.',
  '금색 접점 세 곳을 가까이에서 R로 비춘 뒤 반대편 착륙장으로 다시 이동하세요.',
];

export function occlusionPuzzle({ box, label, walkable, sensorOnlyLayer }) {
  function addDeck([left, right, far, near], height, visible) {
    const width = right - left, depth = near - far;
    const x = (left + right) / 2, z = (far + near) / 2;
    const deck = walkable(x, height - 0.17, z, width, 0.34, depth, deckColor);
    const trim = box(x, height - 0.255, z, width - 0.09, 0.12, depth - 0.09, fascia);
    const supportHeight = height + 3;
    const support = box(x, -3.2 + supportHeight / 2, z,
      Math.min(width * 0.4, 1.15), supportHeight, Math.min(depth * 0.48, 1.32), 0x3c494e);
    if (!visible) [deck, trim, support].forEach(mesh => mesh.layers.set(sensorOnlyLayer));
  }
  for (const dock of docks) addDeck(dock, 0, true);
  for (const deck of decks) addDeck(deck, 0, false);
  addDeck(loweredDeck, -0.86, false);
  addDeck(raisedDeck, 0.87, false);

  for (const [x, z, w, d, height] of [
    [3.13, 4.03, 0.22, 2.78, 2.24],
    [-2.76, 4.72, 0.23, 2.20, 2.05],
    [2.70, -0.12, 2.00, 0.23, 2.05],
    [-3.62, -2.55, 0.24, 3.60, 2.21],
    [6.20, -4.03, 0.21, 2.94, 1.86],
  ]) {
    box(x, height / 2 - 0.26, z, w, height, d, 0x405256, true);
    box(x, height - 0.24, z, w + 0.06, 0.07, d + 0.06, 0x718083);
    box(x, -1.72, z, Math.min(w, 0.56), 2.96, Math.min(d, 0.56), fascia);
  }

  const clues = inspectionPoints.map(({ id, x, z }) => {
    box(x, 0.022, z, 0.76, 0.044, 0.38, 0xc6ad70).layers.set(sensorOnlyLayer);
    box(x, 0.047, z, 0.40, 0.062, 0.25, 0xe4ca8e).layers.set(sensorOnlyLayer);
    return clue(id, 22, (px, y, pz) => Math.abs(px - x) <= 0.21
      && Math.abs(y - 0.078) <= 0.011 && Math.abs(pz - z) <= 0.135);
  });

  const exitSign = label('EXIT', 0, 2.55, -9.84, 0.93, 0.24);
  exitSign.material.fog = false;
  label('STRUCTURAL INSPECTION', -1.75, 1.55, 9.89, 1.65, 0.20).rotation.y = Math.PI;
  let reachedExit = false;
  return {
    clues,
    evidenceHeight: y => y >= 0.067 && y <= 0.089,
    topViewWidth: 38,
    allowJump: false,
    hasFallen: player => player.y < -0.60,
    advance(_dt, player) {
      if (Math.abs(player.y) < 0.09 && player.z < -5.92 && Math.abs(player.x) <= 8.55) reachedExit = true;
    },
    isSolved: observed => reachedExit && observed,
    instruction(ids, hint) {
      if (hint) return (reachedExit && ids.length < clues.length ? missingHints : crossingHints)[hint - 1];
      if (reachedExit && ids.length < clues.length) return '구조 관측 기록이 부족합니다.';
      return '붕괴 구역을 관측하세요.';
    },
  };
}
