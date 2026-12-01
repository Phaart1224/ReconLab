const layers = [
  { id: 'low', label: '하단', y: 0.60, color: 0xf6bd66,
    runs: [[-1.62, -0.58, -0.28, -0.58], [0.28, -0.58, 1.62, -0.58]] },
  { id: 'mid', label: '중단', y: 1.29, color: 0x76decb,
    runs: [[-1.62, 0.36, -0.46, 0.36], [-0.46, 0.36, -0.46, -0.58], [-0.46, -0.58, 0.49, -0.58],
      [0.49, -0.58, 0.49, 0.36], [0.49, 0.36, 1.62, 0.36]] },
  { id: 'high', label: '상단', y: 1.98, color: 0xb1a7fa,
    runs: [[-1.62, 0.36, -0.10, 0.36], [0.10, 0.36, 0.10, -0.58], [0.10, -0.58, 1.62, -0.58]] },
];

export function sectionPuzzle(box, label, front) {
  const casing = 0x292d3e;
  box(0, 0.15, -0.11, 3.85, 0.30, 1.92, casing, true);
  box(0, 2.42, -0.11, 3.85, 0.17, 1.92, casing, true);
  for (const x of [-1.88, 1.88]) {
    box(x, 1.35, -0.11, 0.16, 2.48, 1.92, casing, true);
    for (const z of [-1.05, 0.83]) box(x * 0.91, 1.35, z, 0.11, 2.48, 0.08, 0x646180);
  }
  for (const y of [0.93, 1.61]) box(0, y, -0.11, 3.68, 0.075, 1.84, casing, true);
  box(0, 1.34, -0.11, 0.24, 2.20, 0.24, 0x3f4054, true);
  label('IN', -1.61, 2.42, 0.861, 0.36, 0.18, 90);
  label('OUT', 1.61, 2.42, 0.861, 0.43, 0.18, 90);
  for (const [i, layer] of layers.entries()) {
    const { id, y, color, runs } = layer;
    for (const [x1, z1, x2, z2] of runs) {
      box((x1 + x2) / 2, y, (z1 + z2) / 2, Math.abs(x2 - x1) + 0.12, 0.12,
        Math.abs(z2 - z1) + 0.12, color, true);
    }
    for (const [x, z] of [[runs[0][0], runs[0][1]], runs.at(-1).slice(2)]) {
      box(x, y, z, 0.17, 0.17, 0.17, color, true);
    }
    const panelX = 1.62 + i * 0.68;
    const panel = box(panelX, 1.35, front + 0.21, 0.60, 0.52, 0.20, casing, true);
    const face = label(layer.label, panelX, 1.35, front + 0.315, 0.50, 0.24, 90);
    panel.userData.puzzleAction = face.userData.puzzleAction = id;
  }

  function region(y, x1, z1, x2, z2, from, to) {
    const tx1 = x1 + (x2 - x1) * from;
    const tx2 = x1 + (x2 - x1) * to;
    const tz1 = z1 + (z2 - z1) * from;
    const tz2 = z1 + (z2 - z1) * to;
    return {
      count: 9,
      voxels: new Set(),
      contains: (x, py, z) => Math.abs(py - y) < 0.074
        && x >= Math.min(tx1, tx2) - 0.066 && x <= Math.max(tx1, tx2) + 0.066
        && z >= Math.min(tz1, tz2) - 0.066 && z <= Math.max(tz1, tz2) + 0.066,
    };
  }

  const clues = layers.map(({ id, y, runs }) => {
    const first = runs[0];
    const last = runs.at(-1);
    const middle = runs.length > 2 ? runs.slice(1, -1) : [];
    const sections = [
      region(y, ...first, 0, 0.3),
      region(y, ...first, 0.65, 1),
      ...middle.map(run => region(y, ...run, 0.14, 0.86)),
      region(y, ...last, 0, 0.35),
      region(y, ...last, 0.7, 1),
    ];
    const sectionAt = (x, height, z) => sections.find(section => section.contains(x, height, z));
    return { id, count: sections.length * 9, voxels: new Set(), sections, sectionAt,
      contains: (x, height, z) => !!sectionAt(x, height, z) };
  });
  let retainedLayer = null;
  let tracedLayer = null;
  let marks = [];
  function follow(layerId, x, z) {
    const layer = layers.find(item => item.id === layerId);
    if (!layer) return { message: '먼저 단면의 층을 선택하세요.' };
    if (layerId !== tracedLayer) {
      tracedLayer = layerId;
      marks = [];
    }
    const [start] = layer.runs;
    const corners = [start.slice(0, 2)];
    let connected = true;
    for (const [x1, z1, x2, z2] of layer.runs) {
      if (Math.hypot(x1 - corners.at(-1)[0], z1 - corners.at(-1)[1]) > 0.12) {
        connected = false;
        break;
      }
      corners.push([x2, z2]);
    }
    if (marks.length === corners.length) {
      return { marks, message: connected ? '관로 등록 완료 · 출구 패널에서 이 층을 선택하세요.'
        : '관로가 여기서 끊깁니다. 다른 층을 확인하세요.' };
    }
    const [nextX, nextZ] = corners[marks.length];
    if (Math.hypot(x - nextX, z - nextZ) > 0.22) {
      return { marks, message: marks.length ? '이 지점에서 이어진 관로의 다음 모서리를 누르세요.'
        : '왼쪽의 IN 끝점부터 누르세요.' };
    }
    marks.push([nextX, layer.y + 0.09, nextZ]);
    if (marks.length < corners.length) return { marks, message: '관로를 따라 다음 모서리를 누르세요.' };
    if (!connected) return { marks, message: '관로가 여기서 끊깁니다. 다른 층을 확인하세요.' };
    retainedLayer = layerId;
    return { marks, message: '관로 등록 완료 · 출구 패널에서 이 층을 선택하세요.' };
  }

  return {
    clues,
    evidenceHeight: y => Math.abs(y - layers[0].y) < 0.074 || Math.abs(y - layers[1].y) < 0.074
      || Math.abs(y - layers[2].y) < 0.074,
    topViewWidth: 10.3,
    sectionLayers: layers.map(({ id, label, y }) => ({ id, label, y })),
    follow,
    resetTrace() {
      tracedLayer = null;
      marks = [];
    },
    reset() {
      retainedLayer = null;
      this.resetTrace();
    },
    use(target, ready) {
      if (!ready) return '장치의 앞뒤에서 세 층을 충분히 스캔하세요.';
      if (!retainedLayer) return '상단 단면에서 IN부터 OUT까지 관로를 먼저 등록하세요.';
      return target === retainedLayer ? '' : '등록한 관로와 다른 층입니다.';
    },
    instruction(ids, hint) {
      if (hint >= 2) return '상단 단면에서 IN부터 관로가 꺾이는 곳과 OUT을 차례로 누르세요.';
      if (hint === 1) return '한쪽에서 가려진 관로는 장치 반대편에서 스캔하세요.';
      return ids.length === clues.length ? 'Tab · 연결된 층을 찾아 관로를 등록하세요.'
        : '분석 ' + ids.length + '/3층 · R로 장치 앞뒤 관측 · H 힌트';
    },
  };
}
