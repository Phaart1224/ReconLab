function clue(id, count, contains) {
  return { id, count, contains, voxels: new Set() };
}

export function calibrationPuzzle(box, relief, label) {
  box(0, 0.7, 0, 1.1, 1.4, 1.1, 0x42595f, true);
  const y = 1.02;
  const radius = 0.225;
  const front = 0.588;
  const back = -front;
  relief('circle', 0, y, 0.56, 0, radius, 0x83e6d2);
  relief('triangle', 0, y, -0.56, Math.PI, radius, 0xf5ae6e);
  label('FRONT', 0, 0.61, 0.552, 0.4, 0.12);
  label('REAR', 0, 0.61, -0.552, 0.4, 0.12).rotation.y = Math.PI;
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
    instruction(ids, hint) {
      if (ids.length === 2) return 'Tab · 점군의 양면을 확인하세요.';
      if (!ids.includes('front')) return hint ? '중앙 장비의 청록색 원에 조준점을 맞추고 R을 누르세요.' : 'R · 중앙 장비의 원형 마크를 스캔하세요.';
      return hint ? '장비 옆으로 돌아가 반대쪽 주황색 삼각형을 스캔하세요.' : '장비 뒤쪽의 삼각형을 스캔하세요.';
    },
  };
}

export function darkPuzzle(box, relief) {
  const wall = 0x536773;
  // Keep 1.6 m openings at the outer ends so both faces of the partitions are reachable.
  box(-2.2, 1.35, -1.2, 0.2, 2.7, 4.4, wall, true);
  box(-0.6, 1.35, 1, 3.2, 2.7, 0.2, wall, true);
  box(1.6, 1.35, 1.15, 0.2, 2.7, 4.5, wall, true);

  const y = 1.2;
  const controls = [
    { x: -2.35, z: -2, turn: -Math.PI / 2, color: 0x68bee8, shape: 'one' },
    { x: -0.52, z: 0.85, turn: Math.PI, color: 0xf2a451, shape: 'two' },
    { x: 1.75, z: 2.35, turn: Math.PI / 2, color: 0x9d89ea, shape: 'three' },
  ];
  const clues = controls.map(({ x, z, turn, color, shape }, index) => {
    const nx = Math.round(Math.sin(turn));
    const nz = Math.round(Math.cos(turn));
    const plate = box(x, y, z, nx ? 0.065 : 0.36, 0.36, nx ? 0.36 : 0.065, color, true);
    const button = relief(shape, x + nx * 0.038, y, z + nz * 0.038, turn, 0.13, 0xe8f2e9);
    const indicator = box(x + nx * 0.037, y + 0.136, z + nz * 0.037, 0.046, 0.029, 0.046, 0x38251a);
    indicator.material = indicator.material.clone();
    plate.userData.switchId = button.userData.switchId = indicator.userData.switchId = index;
    return {
      ...clue(index, 20, (worldX, height, worldZ) => {
        const dx = worldX - x;
        const dz = worldZ - z;
        const depth = dx * nx + dz * nz;
        const lateral = dx * nz - dz * nx;
        return depth >= 0.027 && depth <= 0.078 && Math.abs(lateral) <= 0.18 && Math.abs(height - y) <= 0.18;
      }),
      indicator,
    };
  });
  return {
    digitalOnly: true,
    clues,
    switched: new Set(),
    reset() {
      this.switched.clear();
      for (const { indicator } of clues) {
        indicator.material.color.setHex(0x38251a);
        indicator.material.emissive.setHex(0);
      }
    },
    activate(id) {
      if (this.switched.has(id)) return false;
      this.switched.add(id);
      const light = clues[id].indicator.material;
      light.color.setHex(0xb7fbc7);
      light.emissive.setHex(0x24a55e);
      return true;
    },
    instruction(ids, hint) {
      const progress = '전원 ' + this.switched.size + '/3';
      if (hint) {
        if (!this.switched.has(0)) return progress + ' · 왼쪽 벽을 따라 파란 스위치를 찾으세요.';
        if (!this.switched.has(1)) return progress + ' · 중앙 가로 칸막이의 반대편을 스캔하세요.';
        return progress + ' · 오른쪽 벽을 따라 보라색 스위치를 찾으세요.';
      }
      return progress + (ids.length ? ' · 등록된 스위치에 E · H 힌트' : ' · R로 앞쪽 통로 스캔 · H 힌트');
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
    code: '25',
    clueReserve: 10000,
    instruction(ids, hint) {
      const progress = '막대 ' + ids.length + '/10';
      if (hint === 2) return progress + ' · Tab의 직교 보기에서 정면 버튼을 사용하세요.';
      if (hint === 1) return progress + ' · 막대는 서로 다른 깊이에 있습니다. 옆으로 이동하며 스캔하세요.';
      if (ids.length === 10) return progress + ' · Tab에서 숫자를 읽고 출구 옆 단말기에 입력하세요.';
      return progress + ' · R로 여러 위치에서 스캔 · H 힌트';
    },
  };
}

const boothDigits = [
  { digit: '7', x: -2.65, z: -1.45, opening: '+z', color: 0xffb957, strokes: 'abc' },
  { digit: '2', x: 0, z: 1.28, opening: '-x', color: 0x79ead8, strokes: 'abged' },
  { digit: '4', x: 2.65, z: -0.72, opening: '-z', color: 0xc9a5ff, strokes: 'fgbc' },
];

export function occlusionPuzzle(box) {
  const boardHeight = 0.85;
  const strokeHeight = 0.075;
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
      if (Math.abs(py - (boardHeight + strokeHeight)) > 0.006 || Math.abs(px - x) > 0.42 || Math.abs(pz - z) > 0.45) return undefined;
      return sections.find(section => section.contains(px, py, pz));
    };
    return { ...clue(digit, 30, (px, py, pz) => !!sectionAt(px, py, pz)), sections, sectionAt };
  });

  return {
    clues,
    code: boothDigits.map(booth => booth.digit).join(''),
    topViewer: true,
    clueReserve: 5000,
    terminalPrompt: '기록된 기호를 위에서 왼쪽부터 읽어 입력하세요.',
    instruction(ids, hint) {
      const progress = '작업대 ' + ids.length + '/3';
      if (hint === 3 || ids.length === 3) return progress + ' · Tab → 상단 보기 · 왼쪽부터 읽으세요.';
      if (hint === 2) return progress + ' · 칸막이를 돌아 각 작업대의 열린 쪽에서 스캔하세요.';
      if (hint === 1) return progress + ' · 칸막이가 다른 작업대의 단서를 가립니다.';
      return progress + ' · 각 작업대의 돌출 숫자를 R로 스캔 · H 힌트';
    },
  };
}
