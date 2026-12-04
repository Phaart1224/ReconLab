import * as THREE from 'three';
import { clue } from './lab-puzzles.js?v=training-restored';

const dropAction = 'perspective-drop';
const liftAction = 'perspective-lift';
const apertureAction = 'perspective-aperture';
const inspectAction = 'perspective-inspect';
const initialSize = 0.34;
const floor = 0.046;
const fieldLimit = 8.6;
const steel = 0x34464e;
const trim = 0x7a9399;
const amber = 0xf3be72;
const axes = ['x', 'y', 'z'];
const freightHints = {
  shutter: ['바닥 배선이 앞쪽 발판과 셔터를 연결합니다.', '화물 하나를 SHUTTER 압력판에 올려 시야를 확보하세요.', '작은 화물을 압력판 위에 내려놓고, 남은 화물로 왼쪽 하역 장치를 가동하세요.'],
  span: ['앞뒤 조리개의 열린 틈을 함께 보세요.', '셔터를 열고 APERTURE를 전환한 뒤, 정면에서 벗어나 두 틈이 겹쳐 보이는 지점을 찾으세요.', '조리개를 B로 바꾸세요. 접점 두 곳을 스캔하고, 셔터 왼쪽 뒤편에서 틈 사이로 조준해 큰 화물을 내려놓으세요.'],
  lift: ['압력판에 둔 화물은 이제 다른 곳에 쓸 수 있습니다.', '앞쪽 화물을 회수하고 SERVICE ACCESS를 지나 작은 승강대에 올리세요.', '오른쪽 통로로 돌아가 승강대 안쪽 접점을 스캔하세요. 작은 화물을 받침에 놓고 LIFT ↕ 패널에서 E를 누르세요.'],
  exit: ['광선과 검사 패널의 표시등을 함께 보세요.', '승강대에서 화물을 회수하세요. 크기와 위치를 바꿔 놓을 때마다 어떤 채널이 바뀌는지 비교하세요.', '작은 화물을 두 사선 광선이 교차하는 바닥에 놓아보세요. 표시등이 모두 초록이면 EXIT INSPECTION에서 E를 누르세요.'],
};

function opticalContact(origin, direction, growth, limit, bounds) {
  let enter = 0;
  let exit = limit;
  for (const axis of axes) {
    // The swept cube grows with depth. These inequalities bound overlap on this axis.
    const lower = bounds.min[axis] - origin[axis];
    const upper = origin[axis] - bounds.max[axis];
    const positive = direction[axis] + growth;
    const negative = -direction[axis] + growth;
    if (positive > 0) enter = Math.max(enter, lower / positive);
    else if (positive < 0) exit = Math.min(exit, lower / positive);
    else if (lower > 0) return limit;
    if (negative > 0) enter = Math.max(enter, upper / negative);
    else if (negative < 0) exit = Math.min(exit, upper / negative);
    else if (upper > 0) return limit;
  }
  return enter <= exit ? enter : limit;
}

export function perspectivePuzzle({ box, label, scene, colliders, width, depth, displayOnlyLayer, sensorOnlyLayer }) {
  const solids = [];
  function solid(x, y, z, w, h, d, color) {
    solids.push(new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2),
      new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2)));
    return box(x, y, z, w, h, d, color, true);
  }

  const cargo = [[-2.37, 0.81, 4.36], [2.37, 0.81, 4.36]].map((origin, index) => {
    const [x, , z] = origin;
    const part = new THREE.Group();
    part.userData.puzzleAction = 'perspective-pick-' + index;
    for (const [geometry, color] of [
      [[0, 0, 0, 0.96, 0.92, 0.96], index === 0 ? 0xb67c49 : 0x658c9d],
      [[0, 0, 0, 1, 0.24, 1], steel],
      [[0, 0.44, 0, 0.63, 0.12, 0.63], trim],
      [[0, 0, 0.487, 0.33, 0.13, 0.023], amber],
    ]) {
      const mesh = box(...geometry, color);
      mesh.layers.set(displayOnlyLayer);
      part.add(mesh);
    }
    scene.add(part);
    solid(x, 0.32, z, 0.70, 0.64, 0.70, steel);
    label('CARGO ' + (index + 1), x, 0.48, z + 0.354, 0.56, 0.15);
    const collider = { type: 'box', lo: [0, 0], hi: [0, 0], minY: 0, height: 0 };
    return { origin, part, collider, bounds: new THREE.Box3(), size: initialSize, drop: null, atHome: true };
  });

  const span = { id: 'span', x: -3.15, z: -6.10, y: floor, contacts: [[-0.65, 0.20], [0.65, -0.24]], title: 'DUAL CONTACT' };
  const slot = { id: 'slot', x: 3.15, z: -6.25, y: 0.75, contacts: [[0, 0]], title: 'CARGO LIFT' };
  const lanes = [span, slot];
  for (const lane of lanes) {
    const { x, y, z, id } = lane;
    const wide = id === 'span';
    const base = box(x, 0.02, z, wide ? 2.43 : 2.18, 0.041, 1.51, steel);
    base.receiveShadow = true;
    const sections = [];
    for (const [dx, dz] of lane.contacts) {
      const cx = x + dx;
      const cz = z + dz;
      if (wide) box(cx, 0.032, cz, 0.18, 0.062, 0.25, steel).layers.set(displayOnlyLayer);
      box(cx, y + 0.014, cz, 0.17, 0.066, 0.22, amber).layers.set(sensorOnlyLayer);
      sections.push({
        count: 8, voxels: new Set(),
        contains: (px, py, pz) => Math.abs(px - cx) < 0.092 && Math.abs(py - y) < 0.052 && Math.abs(pz - cz) < 0.116,
      });
    }
    const sectionAt = (x, y, z) => sections.find(section => section.contains(x, y, z));
    lane.evidence = { ...clue(id, sections.length * 8, (x, y, z) => !!sectionAt(x, y, z)), sections, sectionAt };
    lane.lamps = lane.contacts.map((_, index) => {
      const lamp = box(x + (index - (lane.contacts.length - 1) / 2) * 0.34, 1.84, z - 0.56, 0.23, 0.08, 0.035, amber);
      lamp.material = new THREE.MeshBasicMaterial({ color: 0x57564c });
      lamp.layers.set(displayOnlyLayer);
      return lamp;
    });
    for (const side of [-1, 1]) {
      solid(x + side * 1.04, 0.85, z - 0.55, 0.16, 1.70, 0.20, trim);
      box(x + side * (wide ? 1.09 : 0.52), 0.006, z + 1.4, 0.048, 0.012, 1.50, amber);
    }
    box(x, 1.91, z - 0.64, 2.25, 0.57, 0.15, steel);
    label(lane.title, x, 2.04, z - 0.56, 1.91, 0.17, 91);
    if (!wide) {
      for (const side of [-1, 1]) {
        solid(x + side * 0.70, 0.68, z, 0.48, 1.36, 1.52, steel);
        box(x + side * 0.474, 0.89, z + 0.55, 0.025, 0.80, 0.07, trim);
      }
      solid(x, 1.58, z, 1.91, 0.22, 1.52, steel);
      box(x, 1.50, z + 0.77, 0.92, 0.048, 0.034, trim);
    }
  }

  const dividerZ = -2.65;
  const gate = { x: span.x, z: dividerZ, halfWidth: 1.26, halfDepth: 0.12, level: 0 };
  for (const [left, right] of [[-width / 2, -4.41], [-1.89, 2.46], [3.84, width / 2]]) {
    solid((left + right) / 2, 1.60, dividerZ, right - left, 3.2, 0.25, steel);
  }
  for (const [x, opening, title] of [[span.x, 2.52, 'OPTICAL SHUTTER'], [slot.x, 1.38, 'SERVICE ACCESS']]) {
    solid(x, 2.91, dividerZ, opening, 0.58, 0.30, steel);
    label(title, x, 2.78, dividerZ + 0.16, opening * 0.88, 0.15, 84);
    box(x, 0.009, dividerZ + 0.25, opening - 0.13, 0.017, 0.045, trim);
  }
  for (const side of [-1, 1]) {
    solid(span.x + side * 1.34, 1.6, -4.77, 0.18, 3.2, 4.10, steel);
    for (const y of [0.25, 2.53]) box(span.x + side * 1.235, y, -4.77, 0.035, 0.055, 4.02, trim);
  }
  solid(span.x, 1.6, -6.88, 2.86, 3.2, 0.18, steel);
  // The dark rear wall closes the freight bay. The measured contacts remain visible from the corridor.
  gate.panel = solid(gate.x, 1.33, gate.z, 2.49, 2.66, 0.20, 0x526778);
  gate.bounds = solids.at(-1);
  gate.collider = colliders.at(-1);
  gate.panel.userData.puzzleMoving = true;
  gate.stripe = box(gate.x, 0.34, gate.z + 0.11, 2.26, 0.11, 0.025, amber);
  gate.stripe.userData.puzzleMoving = true;
  gate.stripe.layers.set(displayOnlyLayer);

  const aperture = { z: -3.25, left: -3.93, right: -2.28, width: 0.98, depth: 0.16, setting: 0, position: 0 };
  aperture.panel = solid(aperture.left, 1.52, aperture.z, aperture.width, 3.04, aperture.depth, 0x526778);
  aperture.panel.userData.puzzleMoving = true;
  aperture.bounds = solids.at(-1);
  aperture.collider = colliders.at(-1);
  aperture.edge = box(aperture.left, 1.06, aperture.z + 0.092, aperture.width - 0.04, 0.08, 0.024, amber);
  aperture.edge.layers.set(displayOnlyLayer);
  aperture.edge.userData.puzzleMoving = true;
  solid(span.x, 3.06, aperture.z, 2.60, 0.17, 0.30, trim);
  for (const [left, right] of [[-4.43, -4.33], [-2.43, -1.80]]) {
    solid((left + right) / 2, 1.52, -4.72, right - left, 3.04, 0.16, steel);
    const edge = right < span.x ? right : left;
    box(edge, 1.08, -4.627, 0.04, 2.11, 0.025, trim);
  }
  const selector = solid(-1.36, 1.15, -2.42, 0.68, 0.56, 0.26, steel);
  const selectorFace = label('APERTURE', -1.36, 1.23, -2.281, 0.58, 0.15, 79);
  selector.userData.puzzleAction = selectorFace.userData.puzzleAction = apertureAction;
  const apertureLabels = ['A', 'B'].map((name, index) => {
    const x = -1.48 + index * 0.24;
    const mark = label(name, x, 1.01, -2.277, 0.11, 0.09, 83);
    mark.userData.puzzleAction = apertureAction;
    const lamp = box(x, 1.105, -2.276, 0.12, 0.03, 0.018, amber);
    lamp.material = new THREE.MeshBasicMaterial({ color: amber });
    lamp.layers.set(displayOnlyLayer);
    return lamp;
  });

  const pedal = { x: 0.20, z: -1.02, radius: 0.51 };
  box(pedal.x, 0.019, pedal.z, 1.12, 0.038, 1.12, 0x56747e);
  const pedalLamp = box(pedal.x, 0.036, pedal.z + 0.49, 0.92, 0.016, 0.045, amber);
  pedalLamp.material = new THREE.MeshBasicMaterial({ color: amber });
  pedalLamp.layers.set(displayOnlyLayer);
  label('SHUTTER', pedal.x, 0.027, pedal.z + 0.76, 0.90, 0.23, 84).rotation.x = -Math.PI / 2;
  for (const [x, z, w, d] of [[-1.51, -1.58, 3.44, 0.04], [-3.23, -2.05, 0.04, 0.97], [0.20, -1.37, 0.04, 0.41]]) {
    box(x, 0.011, z, w, 0.015, d, amber);
  }

  const lift = { y: floor, target: floor, size: 0.90, rider: null };
  lift.platform = box(slot.x, floor - 0.023, slot.z, lift.size, 0.046, 0.98, 0x72939a);
  lift.platform.layers.set(displayOnlyLayer);
  lift.platform.userData.puzzleMoving = true;
  const liftPanel = solid(4.65, 1.01, -5.36, 0.58, 0.48, 0.37, steel);
  const liftFace = label('LIFT  ↕', 4.65, 1.02, -5.17, 0.48, 0.16, 89);
  liftPanel.userData.puzzleAction = liftFace.userData.puzzleAction = liftAction;

  const checkX = 4.03;
  const checkZ = -8.49;
  const checkPanel = solid(checkX, 1.09, checkZ, 0.93, 0.60, 0.37, steel);
  const checkFace = label('EXIT INSPECTION', checkX, 1.22, checkZ + 0.19, 0.84, 0.13, 78);
  checkPanel.userData.puzzleAction = checkFace.userData.puzzleAction = inspectAction;

  const beamHeight = 0.43;
  const rodGeometry = new THREE.CylinderGeometry(0.013, 0.013, 1, 8);
  const up = new THREE.Vector3(0, 1, 0);
  const channels = [
    { id: 'A', left: -9.70, right: -7.60, color: 0xffb85c, interrupt: true },
    { id: 'B', left: -7.60, right: -9.70, color: 0xd6aeff, interrupt: true },
    { id: 'C', left: -9.20, right: -9.20, color: 0x74e1de, interrupt: false },
  ].map((channel, index) => {
    const start = new THREE.Vector3(-1.28, beamHeight, channel.left);
    const end = new THREE.Vector3(3.05, beamHeight, channel.right);
    for (const point of [start, end]) {
      solid(point.x, 0.35, point.z, 0.15, 0.70, 0.15, steel);
      box(point.x, 0.35, point.z, 0.24, 0.078, 0.24, channel.color);
      label(channel.id, point.x, 0.59, point.z + 0.078, 0.115, 0.11, 86);
    }
    const delta = end.clone().sub(start);
    const length = delta.length();
    const direction = delta.normalize();
    const ray = new THREE.Ray(start, direction);
    const rod = new THREE.Mesh(rodGeometry, new THREE.MeshBasicMaterial({ color: channel.color }));
    rod.quaternion.setFromUnitVectors(up, direction);
    rod.layers.set(displayOnlyLayer);
    rod.visible = false;
    rod.frustumCulled = false;
    scene.add(rod);
    const x = checkX + (index - 1) * 0.24;
    const lamp = box(x, 1.09, checkZ + 0.194, 0.11, 0.04, 0.019, channel.color);
    lamp.material = new THREE.MeshBasicMaterial({ color: steel });
    lamp.layers.set(displayOnlyLayer);
    lamp.userData.puzzleAction = inspectAction;
    label(channel.id, x, 0.99, checkZ + 0.19, 0.11, 0.09, 86).userData.puzzleAction = inspectAction;
    return { ...channel, ray, length, rod, lamp };
  });

  for (const x of [-5.4, 5.4]) {
    box(x, 2.95, -2.8, 0.15, 0.17, 7.2, trim);
    for (const z of [-5.4, -3.6, -1.8, 0]) box(x, 3.10, z, 0.25, 0.20, 0.16, steel);
  }
  const signZ = 1.93;
  const sign = label('OPTICAL CARGO', 0, 1.83, signZ + 0.111, 1.91, 0.20, 96);
  const instructions = label('E 집기 / 내려놓기    ·    X 화물 복귀', 0, 1.57, signZ + 0.111, 2.2, 0.13, 85);
  solid(0, 1.70, signZ, 2.55, 0.65, 0.21, steel);
  for (const x of [-1.09, 1.09]) {
    solid(x, 0.71, signZ, 0.105, 1.42, 0.17, steel);
    box(x, 0.055, signZ, 0.28, 0.11, 0.35, trim);
  }
  sign.renderOrder = instructions.renderOrder = 1;

  let camera;
  let held = null;
  let ratio = 0;
  let ready = false;
  let powered = false;
  let spanPowered = false;
  let verified = false;
  let player;
  const direction = new THREE.Vector3();
  const position = new THREE.Vector3();
  const beamImpact = new THREE.Vector3();
  const room = new THREE.Box3(new THREE.Vector3(-width / 2 + 0.09, floor, -depth / 2 + 0.10),
    new THREE.Vector3(width / 2 - 0.09, 3.19, depth / 2 - 0.09));
  const footprint = new THREE.RingGeometry(0.671, Math.SQRT1_2, 4).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(footprint, new THREE.MeshBasicMaterial({ color: 0x91d2dd, depthWrite: false }));
  ring.layers.set(displayOnlyLayer);
  ring.visible = false;
  scene.add(ring);

  function setBody(crate, center, size) {
    const half = size / 2;
    crate.part.position.copy(center);
    crate.part.scale.setScalar(size);
    crate.bounds.min.set(center.x - half, center.y - half, center.z - half);
    crate.bounds.max.set(center.x + half, center.y + half, center.z + half);
    crate.size = size;
  }

  function register(crate) {
    const { collider, bounds } = crate;
    collider.lo[0] = bounds.min.x; collider.lo[1] = bounds.min.z;
    collider.hi[0] = bounds.max.x; collider.hi[1] = bounds.max.z;
    collider.minY = bounds.min.y; collider.height = bounds.max.y;
    if (!colliders.includes(collider)) colliders.push(collider);
  }

  function home(crate) {
    if (lift.rider === crate) lift.rider = null;
    crate.drop = null;
    crate.atHome = true;
    setBody(crate, position.fromArray(crate.origin), initialSize);
    register(crate);
  }
  for (const crate of cargo) home(crate);

  function overlapsBelow(block, body) {
    const margin = 0.012;
    return block.max.y > floor + margin && block.min.y < body.max.y - margin
      && block.max.x > body.min.x + margin && block.min.x < body.max.x - margin
      && block.max.z > body.min.z + margin && block.min.z < body.max.z - margin;
  }

  function fitPreview(show) {
    if (!held) return;
    const eye = camera.position;
    camera.getWorldDirection(direction);
    const growth = ratio / 2;
    let distance = fieldLimit;
    for (const axis of axes) {
      if (direction[axis] + growth > 0) distance = Math.min(distance, (room.max[axis] - eye[axis]) / (direction[axis] + growth));
      if (growth - direction[axis] > 0) distance = Math.min(distance, (eye[axis] - room.min[axis]) / (growth - direction[axis]));
    }
    for (const block of solids) distance = opticalContact(eye, direction, growth, distance, block);
    for (const other of cargo) {
      if (other !== held) distance = opticalContact(eye, direction, growth, distance, other.bounds);
    }
    // Keep the preview on the near side of a contacting wall.
    distance = Math.max(0, distance - 0.016);
    held.part.visible = distance > 0.44;
    setBody(held, position.copy(eye).addScaledVector(direction, distance), Math.max(0.001, ratio * distance));
    ready = held.part.visible && distance >= 0.67 && direction.y < -0.03
      && Math.hypot(held.part.position.x - eye.x, held.part.position.z - eye.z) > held.size / 2 + 0.29
      && !atShutter(held.part.position, held.size / 2)
      && !atAperture(held.part.position, held.size / 2)
      && !(lift.y > floor && overLift(held.part.position, held.size / 2))
      && !solids.some(block => overlapsBelow(block, held.bounds))
      && !cargo.some(other => other !== held && overlapsBelow(other.bounds, held.bounds));
    ring.visible = show && ready;
    if (ring.visible) {
      ring.position.set(held.part.position.x, floor + 0.012, held.part.position.z);
      ring.scale.setScalar(held.size);
    }
  }

  const carryRig = {
    get active() { return held !== null; },
    update(view, reality) {
      camera = view;
      fitPreview(reality);
    },
    cancel() {
      if (held) {
        held.part.visible = true;
        home(held);
        held = null;
      } else {
        for (const crate of cargo) home(crate);
        lift.target = floor;
      }
      ring.visible = false;
    },
  };

  function contactOn(lane, [dx, dz]) {
    return cargo.some(crate => !crate.atHome && !crate.drop && crate !== held
      && Math.abs(crate.part.position.y - crate.size / 2 - lane.y) < 0.02
      && Math.abs(crate.part.position.x - lane.x - dx) <= crate.size / 2 - 0.055
      && Math.abs(crate.part.position.z - lane.z - dz) <= crate.size / 2 - 0.055);
  }
  function lanePowered(lane, observed) {
    return (lane !== slot || lift.y === slot.y) && observed.has(lane.id)
      && lane.contacts.every(contact => contactOn(lane, contact));
  }

  function clearLength(channel) {
    let distance = channel.length;
    for (const crate of cargo) {
      if (crate === held || crate.drop || crate.atHome || !channel.ray.intersectBox(crate.bounds, beamImpact)) continue;
      distance = Math.min(distance, channel.ray.origin.distanceTo(beamImpact));
    }
    return distance;
  }

  function beamPassesInspection(channel, distance) {
    return (distance < channel.length - 0.03) === channel.interrupt;
  }

  function checkExit() {
    if (!powered) return '먼저 두 하역 장치에 전원을 공급하세요.';
    if (!channels.every(channel => beamPassesInspection(channel, clearLength(channel)))) {
      return '검사를 통과하지 못했습니다. 패널의 표시등을 확인하세요.';
    }
    verified = true;
    return '';
  }

  function overLift(point, margin = 0) {
    return Math.abs(point.x - slot.x) < lift.size / 2 + margin
      && Math.abs(point.z - slot.z) < 0.49 + margin;
  }

  function atShutter(point, margin = 0) {
    return Math.abs(point.x - gate.x) < gate.halfWidth + margin
      && Math.abs(point.z - gate.z) < gate.halfDepth + margin;
  }

  function atAperture(point, margin = 0) {
    return Math.abs(point.x - span.x) < gate.halfWidth + margin
      && Math.abs(point.z - aperture.z) < aperture.depth / 2 + margin;
  }

  function useAperture() {
    if (gate.level < 0.98) return '셔터가 열려 있어야 조리개를 전환할 수 있습니다.';
    if (aperture.position !== aperture.setting) return '조리개가 이동 중입니다.';
    if (player && atAperture(player, 0.28)) return '조리개 통로에서 물러나세요.';
    aperture.setting = 1 - aperture.setting;
    return '';
  }

  function useLift() {
    if (lift.y !== lift.target) return '화물 승강대가 이동 중입니다.';
    if (player && overLift(player)) return '승강대에서 내려온 뒤 조작하세요.';
    if (lift.y > floor) {
      lift.target = floor;
      return '';
    }
    const crate = cargo.find(crate => !crate.atHome && !crate.drop && crate.size <= 0.79
      && Math.abs(crate.part.position.x - slot.x) + crate.size / 2 <= lift.size / 2 + 0.015
      && Math.abs(crate.part.position.z - slot.z) + crate.size / 2 <= 0.505);
    if (!crate) return '작은 화물을 승강대 안에 놓으세요.';
    lift.rider = crate;
    lift.target = slot.y;
    return '';
  }

  function advanceMachinery(dt, player) {
    const pressed = cargo.some(crate => !crate.atHome && !crate.drop && crate !== held
      && Math.abs(crate.part.position.y - crate.size / 2 - floor) < 0.02
      && Math.abs(crate.part.position.x - pedal.x) < pedal.radius
      && Math.abs(crate.part.position.z - pedal.z) < pedal.radius);
    const opening = pressed || (gate.level > 0.76 && atShutter(player, 0.29));
    gate.level = THREE.MathUtils.clamp(gate.level + dt * (opening ? 1.5 : -1.35), 0, 1);
    const offset = THREE.MathUtils.smoothstep(gate.level, 0, 1) * 2.67;
    gate.panel.position.y = 1.33 + offset;
    gate.stripe.position.y = 0.34 + offset;
    gate.bounds.min.y = gate.collider.minY = offset;
    gate.bounds.max.y = gate.collider.height = 2.66 + offset;
    pedalLamp.material.color.setHex(pressed ? 0x91e49e : amber);

    if (!atAperture(player, 0.29)) {
      const difference = aperture.setting - aperture.position;
      const step = dt * 2.0;
      aperture.position = Math.abs(difference) <= step ? aperture.setting : aperture.position + Math.sign(difference) * step;
    }
    const apertureX = THREE.MathUtils.lerp(aperture.left, aperture.right, THREE.MathUtils.smoothstep(aperture.position, 0, 1));
    aperture.panel.position.x = aperture.edge.position.x = apertureX;
    aperture.bounds.min.x = aperture.collider.lo[0] = apertureX - aperture.width / 2;
    aperture.bounds.max.x = aperture.collider.hi[0] = apertureX + aperture.width / 2;
    for (const [index, lamp] of apertureLabels.entries()) {
      lamp.material.color.setHex(aperture.position === index ? 0x91e49e : aperture.setting === index ? amber : 0x37434a);
    }

    if (lift.y !== lift.target) {
      const difference = lift.target - lift.y;
      const step = dt * 0.91;
      lift.y = Math.abs(difference) <= step ? lift.target : lift.y + Math.sign(difference) * step;
      lift.platform.position.y = lift.y - 0.023;
      const crate = lift.rider;
      if (crate) {
        setBody(crate, position.set(crate.part.position.x, lift.y + crate.size / 2, crate.part.position.z), crate.size);
        register(crate);
      }
    }
  }

  return {
    clues: lanes.map(lane => lane.evidence),
    carryRig,
    isMovingPoint: (x, _y, z) => Math.abs(x - gate.x) < 1.28
      && (Math.abs(z - gate.z) < 0.11 || Math.abs(z - aperture.z) < 0.089),
    canInteract(action) {
      if (held) return action === dropAction;
      return action === liftAction || action === apertureAction || action === inspectAction
        || cargo.some(crate => crate.part.userData.puzzleAction === action && !crate.drop
        && (crate !== lift.rider || lift.y === lift.target));
    },
    use(action) {
      if (action === liftAction) return useLift();
      if (action === apertureAction) return useAperture();
      if (action === inspectAction) return checkExit();
      if (action !== dropAction) {
        const crate = cargo.find(crate => crate.part.userData.puzzleAction === action);
        if (crate === lift.rider) lift.rider = null;
        held = crate;
        ratio = crate.size / Math.max(1.2, camera.position.distanceTo(crate.part.position));
        // Keep both freight sizes reachable after picking up an enlarged or reduced crate.
        ratio = THREE.MathUtils.clamp(ratio, 0.18, 0.30);
        colliders.splice(colliders.indexOf(crate.collider), 1);
        fitPreview(true);
        return '';
      }
      fitPreview(true);
      if (!ready) return '화물을 놓을 수 있는 바닥을 바라보세요.';
      held.atHome = false;
      held.drop = { y: held.part.position.y, speed: 0 };
      held = null;
      ring.visible = false;
      return '';
    },
    advance(dt, feet, observed) {
      player = feet;
      dt = Math.min(dt, 0.05);
      for (const crate of cargo) {
        if (!crate.drop) continue;
        const bottom = floor + crate.size / 2;
        crate.drop.speed += dt * 8;
        crate.drop.y = Math.max(bottom, crate.drop.y - crate.drop.speed * dt);
        setBody(crate, position.set(crate.part.position.x, crate.drop.y, crate.part.position.z), crate.size);
        if (crate.drop.y === bottom) {
          crate.drop = null;
          register(crate);
        }
      }
      advanceMachinery(dt, feet);
      spanPowered = lanePowered(span, observed);
      powered ||= spanPowered && lanePowered(slot, observed);
      for (const lane of lanes) {
        for (const [index, lamp] of lane.lamps.entries()) {
          lamp.material.color.setHex(!observed.has(lane.id) ? 0x4d5049
            : powered || contactOn(lane, lane.contacts[index]) ? 0x91e49e : amber);
        }
      }
      for (const channel of channels) {
        channel.rod.visible = powered;
        if (!powered) {
          channel.lamp.material.color.setHex(steel);
          continue;
        }
        const distance = clearLength(channel);
        channel.ray.at(distance * 0.5, channel.rod.position);
        channel.rod.scale.y = distance;
        channel.lamp.material.color.setHex(beamPassesInspection(channel, distance) ? 0x91e49e : 0xd48659);
      }
    },
    isSolved: () => verified,
    reset: () => {
      if (held) carryRig.cancel();
      for (const crate of cargo) home(crate);
      lift.target = floor;
      aperture.setting = 0;
      powered = false;
      spanPowered = false;
      verified = false;
    },
    instruction(_ids, hint) {
      if (hint) {
        const phase = powered ? 'exit' : spanPowered ? 'lift' : gate.level > 0.90 ? 'span' : 'shutter';
        return freightHints[phase][hint - 1];
      }
      return powered ? '출구 앞 광학 검사 장치를 가동하세요.' : '뒤쪽 화물실의 두 장치를 가동하세요.';
    },
  };
}
