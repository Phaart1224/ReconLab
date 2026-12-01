function clue(id, count, contains) {
  return { id, count, contains, voxels: new Set() };
}

export function calibrationPuzzle(box, relief, label, wallZ, { panelStart = 1.45, spacing = 0.84, panelWidth = 0.76 } = {}) {
  let reviewed = false;
  box(0, 0.7, 0, 1.1, 1.4, 1.1, 0x42595f, true);
  const y = 1.02;
  const radius = 0.225;
  const front = 0.588;
  const back = -front;
  relief('circle', 0, y, 0.56, 0, radius, 0x83e6d2);
  relief('triangle', 0, y, -0.56, Math.PI, radius, 0xf5ae6e);
  label('FRONT', 0, 0.61, 0.552, 0.4, 0.12);
  label('REAR', 0, 0.61, -0.552, 0.4, 0.12).rotation.y = Math.PI;
  const links = ['△ → ○', '○ → △', '○ → ○'];
  for (const [i, text] of links.entries()) {
    const x = panelStart + i * spacing;
    const panel = box(x, 1.35, wallZ + 0.20, panelWidth, 0.53, 0.2, 0x31474d, true);
    const face = label(text, x, 1.35, wallZ + 0.305, panelWidth - 0.1, 0.23, 89);
    panel.userData.puzzleAction = face.userData.puzzleAction = 'route-' + i;
  }
  label('FRONT  TO  REAR', panelStart + spacing, 1.82, wallZ + 0.10, spacing * 2 + panelWidth - 0.04, 0.22);
  return {
    clues: [
      clue('front', 30, (x, height, z) => Math.abs(z - front) < 0.012 && Math.hypot(x, height - y) <= radius + 0.002),
      clue('rear', 30, (x, height, z) => {
        const dy = height - y;
        const halfWidth = (radius - dy) / Math.sqrt(3);
        return Math.abs(z - back) < 0.012 && dy >= -radius / 2 - 0.002
          && dy <= radius + 0.002 && Math.abs(x) <= halfWidth + 0.002;
      }),
    ],
    get reviewed() { return reviewed; },
    review() { reviewed = true; },
    reset() { reviewed = false; },
    use(target, ready) {
      if (!ready || !reviewed) return '두 면을 스캔해 Tab에서 보정을 먼저 확인하세요.';
      return target === 'route-1' ? '' : '앞면에서 뒷면으로 이어지는 순서를 확인하세요.';
    },
    instruction(ids, hint) {
      if (ids.length === 2) return reviewed ? '출구 옆에서 앞면 → 뒷면 순서와 맞는 패널을 선택하세요.'
        : 'Tab · 점군의 양면을 확인하세요.';
      if (!ids.includes('front')) return hint ? '중앙 장비의 청록색 원에 조준점을 맞추고 R을 누르세요.' : 'R · 중앙 장비의 원형 마크를 스캔하세요.';
      return hint ? '장비 옆으로 돌아가 반대쪽 주황색 삼각형을 스캔하세요.' : '장비 뒤쪽의 삼각형을 스캔하세요.';
    },
  };
}

export function darkPuzzle(box, relief, label) {
  const start = '○';
  const target = '◇';
  let current = start;
  const switched = new Set();
  const signalRouting = {
    get current() { return current; },
    target,
    get deadEnd() { return current === '×'; },
    get reachedTarget() { return current === target; },
    get canReset() { return current !== start && !this.reachedTarget; },
  };
  const wall = 0x536773;
  // Keep 1.6 m openings at the outer ends so both faces of the partitions are reachable.
  box(-2.2, 1.35, -1.2, 0.2, 2.7, 4.4, wall, true);
  box(-0.6, 1.35, 1, 3.2, 2.7, 0.2, wall, true);
  box(1.6, 1.35, 1.15, 0.2, 2.7, 4.5, wall, true);
  box(-2.2, 0.14, -1.2, 0.29, 0.28, 4.4, 0x344853, true);
  box(1.6, 2.49, 1.15, 0.29, 0.32, 4.5, 0x6b828b);

  box(-0.35, 0.9, 2.45, 1.02, 1.8, 0.38, 0x36565b, true);
  label('SIGNAL SOURCE', -0.35, 1.62, 2.645, 0.88, 0.19);
  label('START  ○    TARGET  ◇', -0.35, 1.39, 2.645, 0.88, 0.18);
  for (const x of [-2.52, 2.11]) {
    for (const z of [2.6, 3.45, 4.3, 5.15]) box(x, 0.012, z, 0.10, 0.021, 0.44, 0xe6b968);
  }

  const y = 1.2;
  const controls = [
    { x: 1.75, z: 2.35, turn: Math.PI / 2, color: 0x9d89ea, shape: 'three', input: '○', output: '□' },
    { x: -1.52, z: 1.15, turn: 0, color: 0xc4a971, shape: 'circle', input: '○', output: '＋' },
    { x: -2.35, z: -2, turn: -Math.PI / 2, color: 0x68bee8, shape: 'one', input: '□', output: '△' },
    { x: -0.52, z: 0.85, turn: Math.PI, color: 0xf2a451, shape: 'two', input: '△', output: '◇' },
    { x: -6.86, z: -3.65, turn: Math.PI / 2, color: 0xbe7865, shape: 'triangle', input: '＋', output: '×' },
  ];
  const clues = controls.map(({ x, z, turn, color, shape, input, output }, index) => {
    const id = index + 1;
    const nx = Math.round(Math.sin(turn));
    const nz = Math.round(Math.cos(turn));
    const route = label(`R${id}   ${input} → ${output}`, x + nx * 0.041, y + 0.30, z + nz * 0.041, 0.80, 0.22, 92);
    route.rotation.y = turn;
    const plate = box(x, y, z, nx ? 0.065 : 0.36, 0.36, nx ? 0.36 : 0.065, color, true);
    const button = relief(shape, x + nx * 0.038, y, z + nz * 0.038, turn, 0.13, 0xe8f2e9);
    const indicator = box(x + nx * 0.037, y + 0.136, z + nz * 0.037, 0.046, 0.029, 0.046, 0x38251a);
    indicator.material = indicator.material.clone();
    plate.userData.switchId = button.userData.switchId = indicator.userData.switchId = id;
    return {
      ...clue(id, 20, (worldX, height, worldZ) => {
        const dx = worldX - x;
        const dz = worldZ - z;
        const depth = dx * nx + dz * nz;
        const lateral = dx * nz - dz * nx;
        return depth >= 0.027 && depth <= 0.078 && Math.abs(lateral) <= 0.18 && Math.abs(height - y) <= 0.18;
      }),
      indicator,
      position: plate.position,
    };
  });
  return {
    digitalOnly: true,
    liveScan: true,
    clues,
    switched,
    signalRouting,
    reset() {
      switched.clear();
      current = start;
      for (const { indicator } of clues) {
        indicator.material.color.setHex(0x38251a);
        indicator.material.emissive.setHex(0);
      }
    },
    activate(id) {
      const relay = controls[id - 1];
      if (!relay || switched.has(id) || relay.input !== current) return null;
      current = relay.output;
      switched.add(id);
      const { indicator, position } = clues[id - 1];
      indicator.material.color.setHex(signalRouting.deadEnd ? 0xffaf76 : 0xb7fbc7);
      indicator.material.emissive.setHex(signalRouting.deadEnd ? 0xb34621 : 0x24a55e);
      return position;
    },
    instruction(_ids, hint) {
      if (signalRouting.deadEnd) return '신호가 막혔습니다. F로 스캐너를 조사한 뒤 E로 신호를 재설정하세요.';
      if (hint) return '현재 신호와 입력이 같은 릴레이를 찾으세요. 출력이 다음 릴레이의 입력이 됩니다.';
      return 'R로 비춰 릴레이의 입력과 출력을 읽고, 신호를 ◇까지 연결하세요.';
    },
  };
}

const segments = {
  a: [0, 0.70, 0.82, 0.16],
  b: [0.37, 0.35, 0.16, 0.65],
  c: [0.37, -0.35, 0.16, 0.65],
  d: [0, -0.70, 0.82, 0.16],
  e: [-0.37, -0.35, 0.16, 0.65],
  f: [-0.37, 0.35, 0.16, 0.65],
  g: [0, 0, 0.82, 0.16],
};

export function perspectivePuzzle(box) {
  // Each depth is independent of the segment's coordinates in the front projection.
  const glyphs = [
    { center: -1.2, depths: { a: 0, b: 0.8, g: 1.6, e: -0.8, d: -1.6 } },
    { center: 1.2, depths: { a: 1.6, f: -0.8, g: 0, c: 0.8, d: -1.6 } },
  ];
  const clues = glyphs.flatMap(({ center, depths }, digit) => Object.entries(depths).map(([id, z]) => {
    const [u, v, width, height] = segments[id];
    const x = center + u;
    const y = 1.35 + v;
    const color = digit === 0 ? 0xf8c44d : 0x73e9e2;
    const supportHeight = y - height / 2 + 0.055;
    box(x, supportHeight / 2, z - 0.12, 0.038, supportHeight, 0.035, 0x4a555c, true);
    box(x, supportHeight - 0.015, z - 0.079, 0.028, 0.028, 0.084, 0x4a555c);
    box(x, y, z, width, height, 0.10, color, true);
    return clue(digit + id, 12, (px, py, pz) =>
      Math.abs(pz - z) <= 0.054 && Math.abs(px - x) <= width / 2 + 0.003
      && Math.abs(py - y) <= height / 2 + 0.003);
  }));
  return {
    clues,
    orthographicViewer: true,
    verifyProjection: true,
    instruction(ids, hint) {
      const progress = '막대 ' + ids.length + '/10';
      if (hint === 2) return progress + ' · 직교 보기에서 두 숫자가 똑바로 맞물리는 각도를 찾으세요.';
      if (hint === 1) return progress + ' · 막대는 서로 다른 깊이에 있습니다. 옆으로 이동하며 스캔하세요.';
      if (ids.length === 10) return progress + ' · Tab 직교 보기에서 시점을 맞추고 투영을 등록하세요.';
      return progress + ' · R로 여러 위치에서 스캔 · H 힌트';
    },
  };
}

const boothDigits = [
  { digit: '7', x: -2.65, z: -1.45, opening: '+z', color: 0xffb957, strokes: 'abc' },
  { digit: '2', x: 0, z: 1.28, opening: '-x', color: 0x79ead8, strokes: 'abged' },
  { digit: '4', x: 2.65, z: -0.72, opening: '-z', color: 0xc9a5ff, strokes: 'fgbc' },
];

export function occlusionPuzzle(box, label) {
  const boardHeight = 0.85;
  const strokeHeight = 0.075;
  const onStroke = y => Math.abs(y - (boardHeight + strokeHeight)) <= 0.006;
  const onTrack = y => Math.abs(y - 0.0495) < 0.020;
  const onStart = y => Math.abs(y - 0.105) < 0.020;
  const wallHeight = 1.86;
  const offset = 0.82;
  const clues = boothDigits.map(({ digit, x, z, opening, color, strokes }) => {
    const wallColor = 0x35535d;
    for (const sign of [-1, 1]) {
      if (opening !== (sign === -1 ? '-x' : '+x')) {
        box(x + sign * offset, wallHeight / 2, z, 0.13, wallHeight, 1.74, wallColor, true);
      }
      if (opening !== (sign === -1 ? '-z' : '+z')) {
        box(x, wallHeight / 2, z + sign * offset, 1.74, wallHeight, 0.13, wallColor, true);
      }
    }
    box(x, boardHeight / 2, z, 1.04, boardHeight, 1.18, 0x25323b, true);
    const sections = [...strokes].map(id => {
      const [u, v, width, height] = segments[id];
      const cx = x + u * 0.84;
      const cz = z - v * 0.52;
      const w = width * 0.84;
      const d = id === 'a' || id === 'g' || id === 'd' ? 0.128 : height * 0.52;
      box(cx, boardHeight + strokeHeight / 2, cz, w, strokeHeight, d, color, true);
      return clue(id, 9, (px, py, pz) => Math.abs(px - cx) < w / 2 + 0.002 && Math.abs(pz - cz) < d / 2 + 0.002);
    });
    const sectionAt = (px, py, pz) => {
      if (!onStroke(py) || Math.abs(px - x) > 0.42 || Math.abs(pz - z) > 0.45) return undefined;
      return sections.find(section => section.contains(px, py, pz));
    };
    return { ...clue(digit, 30, (px, py, pz) => !!sectionAt(px, py, pz)), sections, sectionAt };
  });

  // The circuit starts at the center booth, reaches the right booth, then loops to the left.
  const path = [[-1.40, 1.28], [-1.40, -2.60], [2.65, -2.60], [2.65, -1.82],
    [3.70, -1.82], [3.70, 2.52], [-2.65, 2.52], [-2.65, -0.16]];
  for (let i = 1; i < path.length; i++) {
    const [x1, z1] = path[i - 1], [x2, z2] = path[i];
    box((x1 + x2) / 2, 0.025, (z1 + z2) / 2, Math.abs(x2 - x1) + 0.10, 0.049,
      Math.abs(z2 - z1) + 0.10, 0xe9ad47);
  }
  box(-1.40, 0.053, 1.28, 0.36, 0.105, 0.36, 0xe9ad47);
  const start = label('START', -1.78, 0.012, 1.69, 0.62, 0.26, 85);
  start.rotation.x = -Math.PI / 2;
  clues.push(clue('track-start', 5, (x, y, z) =>
    onStart(y) && Math.abs(x + 1.40) < 0.15 && Math.abs(z - 1.28) < 0.15));
  for (let i = 1; i < path.length; i++) {
    const [x1, z1] = path[i - 1];
    const [x2, z2] = path[i];
    const count = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.4);
    const sections = Array.from({ length: count }, (_, section) => {
      const t = (section + 0.5) / count;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      return clue(section, 4, (px, py, pz) => Math.abs(px - x) < 0.20 && Math.abs(pz - z) < 0.20);
    });
    const minX = Math.min(x1, x2) - 0.20, maxX = Math.max(x1, x2) + 0.20;
    const minZ = Math.min(z1, z2) - 0.20, maxZ = Math.max(z1, z2) + 0.20;
    const sectionAt = (x, y, z) => {
      if (!onTrack(y) || x < minX || x > maxX || z < minZ || z > maxZ) return undefined;
      return sections.find(section => section.contains(x, y, z));
    };
    clues.push({ ...clue('track-' + i, count * 4, (x, y, z) => !!sectionAt(x, y, z)), sections, sectionAt });
  }
  return {
    clues,
    evidenceHeight: y => onTrack(y) || onStart(y) || onStroke(y),
    code: [1, 2, 0].map(index => boothDigits[index].digit).join(''),
    topViewWidth: 14.2,
    terminalPrompt: '상단 보기에서 START부터 노란 회로를 따라간 순서로 입력하세요.',
    instruction(ids, hint) {
      const scannedTrack = ids.filter(id => id.startsWith('track-')).length;
      const progress = '작업대 ' + (ids.length - scannedTrack) + '/3 · 회로 ' + scannedTrack + '/' + path.length;
      if (hint === 3 || ids.length === clues.length) return progress + ' · Tab → 상단 보기 · START에서 회로를 따라가세요.';
      if (hint === 2 || ids.length - scannedTrack === 3) return progress + ' · 바닥의 노란 회로를 따라가며 스캔하세요.';
      if (hint === 1) return progress + ' · 칸막이가 다른 작업대의 단서를 가립니다.';
      return progress + ' · 각 작업대의 돌출 숫자를 R로 스캔 · H 힌트';
    },
  };
}
