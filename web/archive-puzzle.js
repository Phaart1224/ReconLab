import * as THREE from 'three';

const OBJECT_Z = -1.04;
const LABEL_Z = -0.627;
const LABEL_WIDTH = 0.41;
const LABEL_HEIGHT = 0.25;
const LABEL_OFFSET_Y = 0.12;
const BACK_Z = -1.50;
const SLOT_WIDTH = 1.48;
const SHELF_LEVELS = [2.07, 1.27, 0.47];
const MOVEMENTS = [
  { id: 'sphere', from: 2, to: 3 },
  { id: 'cube', from: 5, to: 6 },
  { id: 'prism', from: 8, to: 9 },
];

function slotCenter(number) {
  const index = number - 1;
  return { x: (index % 3 - 1) * SLOT_WIDTH, y: SHELF_LEVELS[Math.floor(index / 3)] };
}

export function archivePuzzle(scene, colliders, box, label) {
  for (const y of SHELF_LEVELS) box(0, y - 0.045, -1.1, 4.56, 0.09, 0.94, 0x3c4d5a, true);
  for (const x of [-2.28, 2.28]) box(x, 1.39, -1.14, 0.10, 2.78, 0.95, 0x465b69, true);
  box(0, 1.39, BACK_Z - 0.04, 4.56, 2.78, 0.08, 0x243442, true);
  for (let slot = 1; slot <= 9; slot++) {
    const { x, y } = slotCenter(slot);
    label(String(slot), x, y - LABEL_OFFSET_Y, LABEL_Z, LABEL_WIDTH, LABEL_HEIGHT, 112);
  }

  const specifications = [
    ['cylinder', 1, new THREE.CylinderGeometry(0.17, 0.17, 0.39, 20), 0x84c7ff],
    ['torus', 4, new THREE.TorusGeometry(0.15, 0.055, 10, 22), 0xe287b2],
    ['pyramid', 7, new THREE.ConeGeometry(0.25, 0.43, 4).rotateY(Math.PI / 4), 0x7ddf9c],
    ['sphere', 2, new THREE.SphereGeometry(0.205, 22, 16), 0xefc45d],
    ['cube', 5, new THREE.BoxGeometry(0.36, 0.36, 0.36), 0x78e0dc],
    ['prism', 8, new THREE.CylinderGeometry(0.24, 0.24, 0.42, 3).rotateX(Math.PI / 2), 0xc8a1f4],
  ];
  const bounds = new THREE.Box3();
  function place(object, number) {
    const { x, y } = slotCenter(number);
    object.mesh.position.set(x, y - object.mesh.geometry.boundingBox.min.y, OBJECT_Z);
    bounds.setFromObject(object.mesh);
    Object.assign(object.collider, {
      lo: [bounds.min.x, bounds.min.z],
      hi: [bounds.max.x, bounds.max.z],
      minY: bounds.min.y,
      height: bounds.max.y,
    });
    object.slot = number;
  }
  const objects = new Map(specifications.map(([id, number, geometry, color]) => {
    geometry.computeBoundingBox();
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.63 });
    const mesh = new THREE.Mesh(geometry, material);
    const object = { mesh, collider: { type: 'box' }, slot: number };
    scene.add(mesh);
    colliders.push(object.collider);
    place(object, number);
    return [id, object];
  }));

  const console = box(-1.54, 1.42, -3.79, 0.62, 0.56, 0.22, 0x433d61, true);
  const consoleLabel = label('RECORD A', -1.54, 1.47, -3.675, 0.53, 0.16);
  console.userData.archiveConsole = consoleLabel.userData.archiveConsole = true;

  function sectionsFor(number) {
    const { x, y } = slotCenter(number);
    const occupied = [...objects.values()].find(object => object.slot === number);
    const numberPlate = [-1, 1].map(side => ({
      count: 12,
      voxels: new Set(),
      contains: (px, py, pz) => {
        const half = (py - (y - LABEL_OFFSET_Y)) * side;
        return Math.abs(px - x) <= 0.11 && half >= 0 && half <= 0.092 && Math.abs(pz - LABEL_Z) < 0.004;
      },
    }));
    if (!occupied) return [...numberPlate, {
      count: 30, voxels: new Set(),
      contains: (px, py, pz) => Math.abs(px - x) < 0.18 && py > y + 0.08 && py < y + 0.38
        && Math.abs(pz - BACK_Z) < 0.006,
    }];
    const { min, max } = occupied.mesh.geometry.boundingBox;
    const base = occupied.mesh.position.y;
    return [...numberPlate, {
      count: 30, voxels: new Set(),
      contains: (px, py, pz) => px >= x + min.x - 0.004 && px <= x + max.x + 0.004
        && py > y + 0.023 && py <= base + max.y + 0.004
        && pz >= OBJECT_Z + min.z - 0.004 && pz <= OBJECT_Z + max.z + 0.004,
    }];
  }

  const clues = Array.from({ length: 9 }, (_, index) => {
    const number = index + 1;
    const entry = {
      id: number,
      sections: sectionsFor(number),
      count: 54,
      voxels: new Set(),
      sectionAt(x, y, z) { return this.sections.find(section => section.contains(x, y, z)); },
      contains(x, y, z) { return !!this.sectionAt(x, y, z); },
    };
    return entry;
  });
  const archive = {
    epoch: 'A',
    changing: false,
    moveObjects() {
      for (const { id, to } of MOVEMENTS) place(objects.get(id), to);
      for (const entry of clues) entry.sections = sectionsFor(entry.id);
      this.epoch = 'B';
    },
  };

  return {
    archive,
    code: MOVEMENTS.map(move => move.from).sort((a, b) => a - b).join(''),
    clues,
    clueReserve: 12000,
    terminalPrompt: '이동한 물체가 이전에 놓여 있던 칸의 번호를 작은 수부터 입력하세요.',
    instruction(ids, hint) {
      if (archive.changing) return '기록 A 저장 중 · 물체를 이동하고 있습니다.';
      const progress = '기록 ' + archive.epoch + ' · ' + ids.length + '/9';
      if (archive.epoch === 'A') {
        if (ids.length === 9) return progress + ' · 출구 왼쪽 RECORD A에서 E로 저장하세요.';
        return progress + (hint ? ' · 선반을 좌우로 훑으며 번호와 물체, 빈 칸 뒤쪽까지 스캔하세요.' : ' · R로 선반 아홉 칸을 스캔하세요 · H 힌트');
      }
      if (ids.length < 9) return progress + ' · 이동 후 선반의 아홉 칸을 다시 스캔하세요.';
      if (hint) return progress + ' · 비교에서 이동한 물체가 A에 있던 번호를 작은 수부터 읽으세요.';
      return progress + ' · Tab에서 이동 전후 기록을 비교하세요.';
    },
  };
}
