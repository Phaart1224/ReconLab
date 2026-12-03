import * as THREE from 'three';
import { clue } from './lab-puzzles.js?v=training-restored';

const quarter = Math.PI / 2;
const parts = [
  {
    id: 'I', color: 0xb8a374, origin: [-5.6, 1.08, 4.60], startScale: 0.50,
    socket: [-4.95, 1.36, -3.85], socketScale: 1.55, step: 1,
    body: [[0, -0.20, 0, 0.95, 0.23, 0.48], [-0.31, 0.08, 0.02, 0.25, 0.55, 0.46], [0.16, -0.01, -0.17, 0.40, 0.24, 0.21]],
  },
  {
    id: 'II', color: 0x719fa0, origin: [-6.72, 1.17, -6.38], startScale: 1.18,
    socket: [4.88, 1.44, -3.80], socketScale: 0.78, step: 2,
    body: [[0, -0.16, 0.08, 0.88, 0.23, 0.67], [0.28, 0.12, 0.10, 0.24, 0.56, 0.57], [-0.27, 0.014, 0.18, 0.24, 0.36, 0.40]],
  },
  {
    id: 'III', color: 0x8f90b0, origin: [6.52, 1.03, -6.30], startScale: 0.56,
    socket: [0, 1.53, -7.40], socketScale: 1.26, step: 3,
    body: [[-0.09, -0.19, 0, 0.73, 0.23, 0.69], [0.22, -0.08, -0.21, 0.42, 0.30, 0.29], [-0.26, 0.08, 0.21, 0.29, 0.55, 0.27]],
  },
];
const contactPins = [
  [0.37, 0.285, 0.23, 0.20, 0.12, 0.16],
  [-0.22, 0.352, -0.28, 0.16, 0.12, 0.20],
];
const pinColor = 0xf5d599;
const placeAction = 'perspective-mount';
const positionTolerance = 0.33;
const scaleTolerance = 0.11;
const wheelSensitivity = 0.00055;

function createSocket(box, label, part, sensorOnlyLayer) {
  const [x, y, z] = part.socket;
  const scale = part.socketScale;
  const angle = part.step * quarter;
  const cos = Math.round(Math.cos(angle)), sin = Math.round(Math.sin(angle));
  const geometry = [...part.body, ...contactPins];
  const width = Math.max(...geometry.map(([px, , pz, w, , d]) =>
    Math.abs(px * cos + pz * sin) + (cos ? w : d) / 2)) * scale + 0.13;
  const bottom = y + Math.min(...geometry.map(([, py, , , h]) => py - h / 2)) * scale - 0.10;
  const top = y + Math.max(...geometry.map(([, py, , , h]) => py + h / 2)) * scale + 0.10;
  const back = z - 0.43 * scale;
  const pedestalDepth = Math.max(0.46, scale * 0.65);
  box(x, bottom / 2, z, width * 2 + 0.18, bottom, pedestalDepth, 0x34474d, true);
  label(part.id, x, bottom - 0.14, z + pedestalDepth / 2 + 0.003, 0.35, 0.13);
  for (const side of [-1, 1]) {
    box(x + side * width, (bottom + top) / 2, back, 0.065, top - bottom, 0.07, 0x769196);
    box(x + side * (width - 0.1), top, back, 0.20, 0.065, 0.07, 0x8b9d9e);
  }
  const lamp = box(x + width - 0.09, bottom - 0.12, z + pedestalDepth / 2, 0.082, 0.055, 0.040, 0xb69360);
  lamp.material = lamp.material.clone();
  const pinSections = contactPins.map(([px, py, pz, w, h, d]) => {
    const bx = x + scale * (px * cos + pz * sin);
    const by = y + scale * py;
    const bz = z + scale * (-px * sin + pz * cos);
    const sx = scale * (cos ? w : d) / 2, sy = scale * h / 2, sz = scale * (cos ? d : w) / 2;
    box(bx, by, bz, 2 * sx, 2 * sy, 2 * sz, pinColor).layers.set(sensorOnlyLayer);
    return {
      count: 9, voxels: new Set(),
      contains: (x, y, z) => Math.abs(x - bx) < sx + 0.006 && Math.abs(y - by) < sy + 0.006
        && Math.abs(z - bz) < sz + 0.006,
    };
  });
  const sectionAt = (x, y, z) => pinSections.find(section => section.contains(x, y, z));
  return {
    lamp,
    clue: {
      ...clue(part.id, 18, (x, y, z) => !!sectionAt(x, y, z)),
      sections: pinSections, sectionAt,
    },
  };
}

export function perspectivePuzzle({ box, label, scene, displayOnlyLayer, sensorOnlyLayer }) {
  const modules = parts.map(part => {
    const [x, y, z] = part.origin;
    const action = 'perspective-pick-' + part.id;
    const stand = box(x, (y - 0.30) / 2, z, 0.97, y - 0.30, 0.72, 0x34474d, true);
    const badge = label('MODULE ' + part.id, x, y - 0.42, z + 0.364, 0.83, 0.16);
    stand.userData.puzzleAction = badge.userData.puzzleAction = action;
    const object = new THREE.Group();
    object.userData.puzzleAction = action;
    for (const [index, dimensions] of [...part.body, ...contactPins].entries()) {
      const mesh = box(...dimensions, index < part.body.length ? part.color : pinColor);
      mesh.material = mesh.material.clone();
      mesh.layers.set(displayOnlyLayer);
      object.add(mesh);
    }
    scene.add(object);
    const socket = createSocket(box, label, part, sensorOnlyLayer);
    return { ...part, action, object, ...socket, destination: new THREE.Vector3(...part.socket) };
  });

  // Bulkheads separate the three bays without blocking their working sight lines.
  for (const [x, z, w, d] of [[-2.17, -1.75, 0.23, 3.6], [2.21, -1.58, 0.23, 3.55], [0, 2.0, 2.05, 0.23]]) {
    box(x, 1.18, z, w, 2.36, d, 0x43555c, true);
    box(x, 2.35, z, w + 0.08, 0.095, d + 0.08, 0x799092);
  }
  box(-5.58, 1.73, 3.72, 1.65, 0.50, 0.12, 0x34474d);
  label('OPTICAL TRANSFER', -5.58, 1.79, 3.787, 1.47, 0.18);

  let index = 0;
  let carried = null;
  let camera;
  const ray = new THREE.Raycaster();
  const axis = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const hits = [];

  function setPreview(item, preview) {
    for (const mesh of item.object.children) {
      mesh.material.transparent = preview;
      mesh.material.opacity = preview ? 0.51 : 1;
      mesh.material.depthWrite = !preview;
    }
  }

  function restorePart(item) {
    item.object.position.fromArray(item.origin);
    item.object.rotation.y = 0;
    item.object.scale.setScalar(item.startScale);
    setPreview(item, false);
  }

  const carryRig = {
    get active() { return carried !== null; },
    get distance() { return carried?.distance ?? null; },
    update(view) {
      camera = view;
      if (!carried) return;
      camera.getWorldDirection(axis);
      const { item, distance, ratio, step } = carried;
      item.object.position.copy(camera.position).addScaledVector(axis, distance);
      item.object.scale.setScalar(distance * ratio);
      item.object.rotation.y = step * quarter;
    },
    changeDistance(delta) {
      if (!carried) return;
      carried.distance = THREE.MathUtils.clamp(carried.distance * Math.exp(delta * wheelSensitivity), 0.48, 9.25);
    },
    turn() { if (carried) carried.step = (carried.step + 1) % 4; },
    cancel() {
      if (!carried) return;
      restorePart(carried.item);
      carried = null;
    },
  };

  function reset() {
    carried = null;
    index = 0;
    for (const item of modules) {
      restorePart(item);
      item.object.visible = item === modules[0];
      item.lamp.material.color.setHex(0xb69360);
      item.lamp.material.emissive.setHex(0);
    }
  }
  reset();

  return {
    clues: modules.map(item => item.clue),
    orthographicViewer: true,
    carryRig,
    canInteract(action) { return carried ? action === placeAction : action === modules[index]?.action; },
    use(action, _ready, _direction, observed) {
      if (action !== placeAction) {
        const item = modules[index];
        const distance = Math.max(0.48, camera.position.distanceTo(item.object.position));
        carried = { item, distance, ratio: item.startScale / distance, step: 0 };
        setPreview(item, true);
        return '';
      }
      const { item, ratio, step } = carried;
      carryRig.update(camera);
      if (!observed.has(item.id)) return '현재 장착부의 관측 기록이 부족합니다.';
      if (step !== item.step) return '모듈 방향이 다릅니다. T로 회전하세요.';

      offset.copy(item.destination).sub(camera.position);
      const socketDepth = offset.dot(axis);
      const aimError = offset.addScaledVector(axis, -socketDepth).length();
      if (socketDepth <= 0 || aimError > positionTolerance) return '조준점을 장착부 중앙에 맞추세요.';

      const positionError = item.object.position.distanceTo(item.destination);
      const scaleError = Math.abs(item.object.scale.x / item.socketScale - 1);
      if (positionError > positionTolerance || scaleError > scaleTolerance) {
        const depthTolerance = Math.sqrt(Math.max(0, positionTolerance ** 2 - aimError ** 2));
        if ((socketDepth + depthTolerance) * ratio < item.socketScale * (1 - scaleTolerance)) {
          return '이 위치에서는 모듈이 작습니다. 한 걸음 뒤로 물러나 휠로 다시 맞추세요.';
        }
        if ((socketDepth - depthTolerance) * ratio > item.socketScale * (1 + scaleTolerance)) {
          return '이 위치에서는 모듈이 큽니다. 한 걸음 앞으로 가서 휠로 다시 맞추세요.';
        }
        if (positionError > positionTolerance) {
          return carried.distance < socketDepth ? '모듈이 틀보다 앞에 있습니다. 휠을 아래로 굴리세요.'
            : '모듈이 틀보다 뒤에 있습니다. 휠을 위로 굴리세요.';
        }
        return item.object.scale.x < item.socketScale ? '모듈이 작습니다. 휠을 아래로 조금 굴리세요.'
          : '모듈이 큽니다. 휠을 위로 조금 굴리세요.';
      }
      axis.copy(item.destination).sub(camera.position);
      const distance = axis.length();
      ray.set(camera.position, axis.normalize());
      ray.far = distance - 0.06;
      hits.length = 0;
      if (ray.intersectObjects(scene.children, true, hits).length) return '장착부가 가려져 있습니다.';

      item.object.position.copy(item.destination);
      item.object.scale.setScalar(item.socketScale);
      setPreview(item, false);
      item.lamp.material.color.setHex(0xa7c68f);
      item.lamp.material.emissive.setHex(0x2c502f);
      carried = null;
      index++;
      if (modules[index]) modules[index].object.visible = true;
      return '';
    },
    isSolved: () => index === modules.length,
    reset,
    instruction(_ids, hint) {
      return hint ? '장착부의 기록을 확인하고, 물체를 든 위치에서 거리를 조절하세요.' : '장착부를 살펴보세요.';
    },
  };
}
