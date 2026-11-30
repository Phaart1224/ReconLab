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
