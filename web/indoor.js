import * as THREE from 'three';
import { createPlankedFloor, createWovenMaterial, standard } from './materials.js';
import { RoundedBoxGeometry } from './vendor/three-r170/RoundedBoxGeometry.js';

const ROOM_WIDTH = 7.8;
const ROOM_DEPTH = 6.2;
const ROOM_HEIGHT = 2.7;
const WALL_THICKNESS = 0.15;
const BOX = new THREE.BoxGeometry(1, 1, 1);

function addMesh(parent, geometry, material, position) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function box(parent, [width, height, depth], position, material, radius = 0) {
  const geometry = radius ? new RoundedBoxGeometry(width, height, depth, 3, radius) : BOX;
  const mesh = addMesh(parent, geometry, material, position);
  if (!radius) mesh.scale.set(width, height, depth);
  mesh.castShadow = parent.isGroup;
  return mesh;
}

function cylinder(parent, dimensions, position, material) {
  const mesh = addMesh(parent, new THREE.CylinderGeometry(...dimensions, 24), material, position);
  mesh.castShadow = true;
  return mesh;
}

function place(scene, x, z, yaw = 0) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  scene.add(group);
  return group;
}

function boxCollider(object, walkable = false) {
  object.updateWorldMatrix(true, false);
  const { min, max } = new THREE.Box3().setFromObject(object, true);
  return { type: 'box', lo: [min.x, min.z], hi: [max.x, max.z], minY: min.y, height: max.y, walkable };
}

function chairCollider(root, x, z, radius, height, walkable = true) {
  const center = root.localToWorld(new THREE.Vector3(x, 0, z));
  return { type: 'circle', c: [center.x, center.z], r: radius, height, walkable };
}

function addRoomShell(scene, colliders, floorMaterial, detailed) {
  const halfX = ROOM_WIDTH / 2;
  const halfZ = ROOM_DEPTH / 2;
  const halfWall = WALL_THICKNESS / 2;
  const wallY = ROOM_HEIGHT / 2;
  const plaster = standard(detailed ? 0xece4d7 : 0xe6dfd2, { roughness: 0.94 });
  const sageWall = standard(detailed ? 0x9ca89b : 0xa8b1a2, { roughness: 0.93 });
  const trim = standard(0xeae3d6);

  const floor = addMesh(scene, new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH), floorMaterial, [0, 0, 0]);
  floor.rotation.x = -Math.PI / 2;
  box(scene, [ROOM_WIDTH, 0.10, ROOM_DEPTH], [0, ROOM_HEIGHT + 0.05, 0], standard(0xf4ebdf));

  box(scene, [WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH], [-halfX, wallY, 0], sageWall);
  box(scene, [WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH], [halfX, wallY, 0], plaster);
  box(scene, [ROOM_WIDTH, ROOM_HEIGHT, WALL_THICKNESS], [0, wallY, halfZ], plaster);
  colliders.push(
    { type: 'box', lo: [-halfX - halfWall, -halfZ], hi: [-halfX + halfWall, halfZ], height: ROOM_HEIGHT },
    { type: 'box', lo: [halfX - halfWall, -halfZ], hi: [halfX + halfWall, halfZ], height: ROOM_HEIGHT },
    { type: 'box', lo: [-halfX, halfZ - halfWall], hi: [halfX, halfZ + halfWall], height: ROOM_HEIGHT },
    { type: 'box', lo: [-halfX, -halfZ - halfWall], hi: [halfX, -halfZ + halfWall], height: ROOM_HEIGHT },
  );

  const windowWidth = 3.24;
  const windowBottom = 0.82;
  const windowTop = 2.45;
  const windowHeight = windowTop - windowBottom;
  const windowY = (windowTop + windowBottom) / 2;
  const sideWidth = (ROOM_WIDTH - windowWidth) / 2;
  const sideX = (ROOM_WIDTH + windowWidth) / 4;
  for (const side of [-1, 1]) {
    box(scene, [sideWidth, ROOM_HEIGHT, WALL_THICKNESS], [side * sideX, wallY, -halfZ], plaster);
  }
  box(scene, [windowWidth, windowBottom, WALL_THICKNESS], [0, windowBottom / 2, -halfZ], plaster);
  box(scene, [windowWidth, ROOM_HEIGHT - windowTop, WALL_THICKNESS], [0, (ROOM_HEIGHT + windowTop) / 2, -halfZ], plaster);

  const glass = standard(0xbadcf2, { emissive: 0xa2d1f3, emissiveIntensity: detailed ? 0.54 : 0.85 });
  box(scene, [windowWidth, windowHeight, 0.04], [0, windowY, -halfZ - 0.035], glass);
  for (const x of [-windowWidth / 2, -windowWidth / 6, windowWidth / 6, windowWidth / 2]) {
    box(scene, [0.055, windowHeight, 0.08], [x, windowY, -halfZ + 0.012], trim);
  }
  for (const y of [windowBottom, windowTop]) {
    box(scene, [windowWidth + 0.09, 0.06, 0.09], [0, y, -halfZ + 0.02], trim);
  }
  box(scene, [windowWidth + 0.24, 0.055, 0.23], [0, windowBottom - 0.03, -halfZ + 0.09], trim);

  const curtain = detailed ? createWovenMaterial(0xddd1bf, 5) : standard(0xd6c9b6);
  curtain.side = THREE.DoubleSide;
  const folds = new THREE.PlaneGeometry(0.64, 1.78, 28, 1);
  const positions = folds.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    positions.setZ(i, Math.cos(positions.getX(i) * 54) * 0.033);
  }
  folds.computeVertexNormals();
  for (const x of [-1.81, 1.81]) addMesh(scene, folds, curtain, [x, 1.65, -halfZ + 0.18]);
  if (detailed) {
    const rod = cylinder(scene, [0.014, 0.014, 4.36], [0, 2.58, -halfZ + 0.17], standard(0x3a3733, {
      metalness: 0.6, roughness: 0.49,
    }));
    rod.rotation.z = Math.PI / 2;
    rod.castShadow = false;
  }

  for (const edge of [-1, 1]) {
    box(scene, [ROOM_WIDTH - 0.15, 0.09, 0.035], [0, 0.045, edge * (halfZ - 0.09)], trim);
    box(scene, [0.035, 0.09, ROOM_DEPTH - 0.15], [edge * (halfX - 0.09), 0.045, 0], trim);
  }
  const doorWood = standard(0xbe9875);
  const doorX = 2.18;
  const doorZ = halfZ - 0.10;
  box(scene, [0.94, 2.10, 0.040], [doorX, 1.05, doorZ], doorWood);
  for (const x of [doorX - 0.50, doorX + 0.50]) {
    box(scene, [0.07, 2.17, 0.065], [x, 1.085, doorZ], trim);
  }
  box(scene, [1.07, 0.07, 0.065], [doorX, 2.135, doorZ], trim);
  box(scene, [0.11, 0.026, 0.055], [doorX - 0.32, 1.03, doorZ - 0.035], standard(0x363636));

  cylinder(scene, [0.28, 0.28, 0.085], [0, ROOM_HEIGHT - 0.046, 0.35],
    standard(0xf6ebd5, { emissive: 0xe8cfaa, emissiveIntensity: 0.25 })).castShadow = false;
}

function addFurniture(scene, colliders, detailed) {
  const oak = standard(0xb1825c);
  const darkOak = standard(0x765038);
  const metal = standard(0x252b2b, { roughness: 0.45, metalness: 0.35 });
  const fabric = detailed ? createWovenMaterial(0xc7b5a5, 8) : standard(0xc8b4a1);
  const cushion = detailed ? createWovenMaterial(0xdcc7ae, 6) : standard(0xe0c9b4);
  const olive = standard(0x7c8b71);
  const rust = standard(0xba795f);
  const ivory = standard(0xe8dac1);

  const footprint = (object, walkable = false) => {
    const collider = boxCollider(object, walkable);
    colliders.push(collider);
    return collider;
  };

  const rug = detailed ? createWovenMaterial(0xc9b9a5, 18) : standard(0xc6b49d);
  const rugEdge = standard(detailed ? 0x988675 : 0x9c806b);
  box(scene, [3.75, 0.012, 3.0], [-0.84, 0.006, 0.17], rug, 0.005);
  for (const side of [-1, 1]) {
    box(scene, [3.58, 0.002, 0.035], [-0.84, 0.013, 0.17 + side * 1.40], rugEdge);
    box(scene, [0.035, 0.002, 2.84], [-0.84 + side * 1.79, 0.013, 0.17], rugEdge);
  }

  const sofa = place(scene, -3.12, 0.18, Math.PI / 2);
  footprint(box(sofa, [3.04, 0.27, 1.06], [0, 0.29, 0], fabric, 0.09), true);
  footprint(box(sofa, [3.03, 0.60, 0.22], [0, 0.63, -0.45], fabric, 0.095));
  for (const x of [-1.41, 1.41]) {
    footprint(box(sofa, [0.23, 0.41, 0.98], [x, 0.50, 0.023], fabric, 0.09), true);
  }
  for (const x of [-0.88, 0, 0.88]) {
    footprint(box(sofa, [0.85, 0.16, 0.72], [x, 0.44, 0.10], cushion, 0.065), true);
    const back = box(sofa, [0.85, 0.43, 0.16], [x, 0.69, -0.272], cushion, 0.071);
    back.rotation.x = -0.12;
    footprint(back, true);
  }
  box(sofa, [0.40, 0.37, 0.13], [-0.98, 0.65, -0.10], olive, 0.06).rotation.z = 0.16;
  box(sofa, [0.38, 0.34, 0.13], [0.99, 0.63, -0.08], rust, 0.06).rotation.z = -0.18;
  for (const x of [-1.24, 1.24]) {
    for (const z of [-0.37, 0.37]) box(sofa, [0.13, 0.18, 0.13], [x, 0.09, z], darkOak, 0.017);
  }

  const table = place(scene, -0.84, 0.12);
  const tableFallback = new THREE.Group();
  const tabletop = new THREE.Group();
  tabletop.position.y = 0.4825;
  table.add(tableFallback, tabletop);
  box(tableFallback, [1.10, 0.085, 1.66], [0, 0.44, 0], oak, 0.040);
  for (const x of [-0.38, 0.38]) {
    for (const z of [-0.59, 0.59]) box(tableFallback, [0.085, 0.42, 0.085], [x, 0.21, z], darkOak, 0.016);
  }
  box(tabletop, [0.29, 0.034, 0.24], [-0.22, 0.017, -0.40], olive, 0.008);
  box(tabletop, [0.24, 0.026, 0.19], [-0.21, 0.047, -0.38], ivory, 0.006).rotation.y = 0.18;
  cylinder(tabletop, [0.077, 0.082, 0.065], [0.23, 0.033, 0.38], ivory);
  const tableCollider = footprint(tableFallback, true);

  const chair = place(scene, detailed ? 1.62 : 1.92, detailed ? -1.55 : -1.77, -0.95);
  const chairFallback = new THREE.Group();
  chair.add(chairFallback);
  const chairSeat = box(chairFallback, [0.84, 0.16, 0.76], [0, 0.42, 0.02], olive, 0.074);
  const chairBack = box(chairFallback, [0.86, 0.53, 0.17], [0, 0.66, -0.35], olive, 0.075);
  chairBack.rotation.x = -0.12;
  for (const x of [-0.32, 0.32]) {
    for (const z of [-0.26, 0.28]) box(chairFallback, [0.072, 0.36, 0.072], [x, 0.18, z], darkOak, 0.014);
  }
  const seatCollider = footprint(chairSeat, true);
  const backCollider = footprint(chairBack, true);

  const media = place(scene, 3.43, 0.14, -Math.PI / 2);
  footprint(box(media, [2.54, 0.50, 0.50], [0, 0.37, 0], oak, 0.033), true);
  for (const x of [-0.83, 0, 0.83]) {
    box(media, [0.80, 0.41, 0.038], [x, 0.37, 0.242], darkOak, 0.017);
    box(media, [0.15, 0.021, 0.035], [x, 0.49, 0.272], metal, 0.008);
  }
  box(media, [2.22, 0.12, 0.39], [0, 0.06, 0], metal, 0.015);
  box(media, [0.46, 0.044, 0.25], [0, 0.643, -0.05], metal, 0.012);
  footprint(box(media, [1.90, 1.07, 0.068], [0, 1.18, -0.08], metal, 0.024));
  box(media, [1.83, 1.00, 0.012], [0, 1.18, -0.04], standard(0x202c32, { roughness: 0.32 }));
  if (detailed) {
    const pottery = new THREE.LatheGeometry([
      new THREE.Vector2(0, 0), new THREE.Vector2(0.052, 0), new THREE.Vector2(0.083, 0.04),
      new THREE.Vector2(0.078, 0.12), new THREE.Vector2(0.036, 0.21), new THREE.Vector2(0.040, 0.25),
      new THREE.Vector2(0.031, 0.25), new THREE.Vector2(0.029, 0.21), new THREE.Vector2(0, 0.03),
    ], 24);
    addMesh(media, pottery, rust, [-1.09, 0.62, 0.065]).castShadow = true;
    box(media, [0.19, 0.052, 0.23], [1.10, 0.646, 0.045], olive, 0.008);
    box(media, [0.17, 0.034, 0.20], [1.11, 0.689, 0.04], ivory, 0.007).rotation.y = -0.12;
  }

  const lamp = place(scene, -3.36, 2.05);
  cylinder(lamp, [0.21, 0.22, 0.045], [0, 0.026, 0], metal);
  cylinder(lamp, [0.015, 0.015, 1.48], [0, 0.77, 0], metal);
  cylinder(lamp, [0.15, 0.255, 0.25], [0, 1.58, 0], standard(0xe4caaa, { emissive: 0xe0b986, emissiveIntensity: 0.20 }));
  const lampGlow = new THREE.PointLight(0xffd4a1, 7, 3.5);
  lampGlow.position.set(0, 1.42, 0);
  lamp.add(lampGlow);
  footprint(lamp);

  return {
    table: { root: table, fallback: tableFallback, collider: tableCollider, tabletop },
    chair: { root: chair, fallback: chairFallback, seatCollider, backCollider },
  };
}

function addDecor(scene, colliders) {
  const plant = place(scene, -3.15, -2.37);
  const pot = standard(0xb66f57);
  const stems = standard(0x5c6b41);
  const leaves = [standard(0x55764b), standard(0x788e57)];
  cylinder(plant, [0.22, 0.155, 0.34], [0, 0.17, 0], pot);
  cylinder(plant, [0.198, 0.198, 0.02], [0, 0.344, 0], standard(0x524333));
  const leafShape = new THREE.SphereGeometry(1, 12, 8);
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.4;
    const tip = new THREE.Vector3(Math.cos(angle) * 0.25, 0.65 + (i % 4) * 0.16, Math.sin(angle) * 0.25);
    const base = new THREE.Vector3(0, 0.30, 0);
    const direction = tip.clone().sub(base);
    const stem = cylinder(plant, [0.012, 0.010, direction.length()], base.lerp(tip, 0.5).toArray(), stems);
    stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    const leaf = addMesh(plant, leafShape, leaves[i % 2], tip.toArray());
    leaf.scale.set(0.079, 0.21, 0.038);
    leaf.quaternion.copy(stem.quaternion);
    leaf.castShadow = true;
  }
  colliders.push({ type: 'circle', c: [-3.15, -2.37], r: 0.22, height: 1.3 });

  const frame = standard(0x574334);
  const paper = standard(0xe3d3b5);
  const art = [standard(0xa16852), standard(0x667e69)];
  for (const [i, z] of [-0.42, 0.46].entries()) {
    const picture = place(scene, -ROOM_WIDTH / 2 + 0.11, z, Math.PI / 2);
    box(picture, [0.66, 0.77, 0.055], [0, 1.78, 0], frame).castShadow = false;
    box(picture, [0.60, 0.71, 0.009], [0, 1.78, 0.032], paper).castShadow = false;
    addMesh(picture, new THREE.CircleGeometry(0.16, 28), art[i], [i ? 0.075 : -0.05, 1.82, 0.038]);
    box(picture, [0.31, 0.08, 0.004], [0, 1.64, 0.040], art[1 - i]).castShadow = false;
  }
}

function addLighting(scene, detailed) {
  scene.add(new THREE.HemisphereLight(0xf3f1ff, 0xc8c4bb, detailed ? 0.90 : 1.45));
  const daylight = new THREE.DirectionalLight(0xffedd3, detailed ? 1.90 : 2.15);
  daylight.position.set(-0.85, 4.4, -5.6);
  daylight.target.position.set(0.65, 0.55, 0.9);
  daylight.castShadow = true;
  daylight.shadow.mapSize.set(2048, 2048);
  Object.assign(daylight.shadow.camera, { left: -5.7, right: 5.7, top: 5.2, bottom: -5.2, near: 0.5, far: 17 });
  daylight.shadow.bias = -0.0002;
  daylight.shadow.normalBias = 0.028;
  daylight.shadow.autoUpdate = false;
  daylight.shadow.needsUpdate = true;
  scene.add(daylight, daylight.target);
  if (detailed) {
    const ceilingBounce = new THREE.PointLight(0xffe3bf, 5, 4.8);
    ceilingBounce.position.set(0, 2.35, 0.35);
    const windowFill = new THREE.PointLight(0xe4efff, 4, 4);
    windowFill.position.set(1.18, 1.98, -2.52);
    scene.add(ceilingBounce, windowFill);
  }
}

function createRoom(detailed) {
  const scene = new THREE.Scene();
  const colliders = [];
  const spawn = { x: 1.65, z: 2.32, yaw: 0.48 };
  const bounds = new THREE.Box3(
    new THREE.Vector3(-ROOM_WIDTH / 2, 0, -ROOM_DEPTH / 2),
    new THREE.Vector3(ROOM_WIDTH / 2, ROOM_HEIGHT, ROOM_DEPTH / 2),
  );

  const floor = createPlankedFloor(ROOM_WIDTH, ROOM_DEPTH, detailed);
  addRoomShell(scene, colliders, floor.material, detailed);
  const furniture = addFurniture(scene, colliders, detailed);
  addDecor(scene, colliders);
  addLighting(scene, detailed);

  // Collect the room's resources before imported models attach their cached geometry and materials.
  const geometryAndShadows = new Set();
  const materials = new Set();
  scene.traverse((object) => {
    if (object.geometry && object.geometry !== BOX) geometryAndShadows.add(object.geometry);
    if (object.shadow) geometryAndShadows.add(object.shadow);
    if (object.material) materials.add(object.material);
  });

  const room = { scene, colliders, spawn, bounds, furniture, floorReady: floor.ready, warnings: [] };
  room.dispose = () => {
    const textures = new Set();
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
    for (const resource of geometryAndShadows) resource.dispose();
    materials.clear();
    geometryAndShadows.clear();
    room.environmentTarget?.dispose();
    room.environmentTarget = null;
    scene.environment = null;
    scene.clear();
  };
  return room;
}

export function createTestScene() {
  return createRoom(false);
}

export async function createIndoorScene(renderer, onProgress) {
  const { replaceFurniture, applyRoomEnvironment } = await import('./room-assets.js');
  const room = createRoom(true);
  const { table, chair } = room.furniture;
  const tasks = [
    ['바닥 재질 일부를 기본값으로 표시합니다.', room.floorReady],
    ['커피 테이블을 기본 모델로 표시합니다.', replaceFurniture(table, 'modern_coffee_table_01', 0.483).then((model) => {
      Object.assign(table.collider, boxCollider(model, true));
      table.tabletop.position.y = table.collider.height;
    })],
    ['안락의자를 기본 모델로 표시합니다.', replaceFurniture(chair, 'mid_century_lounge_chair', 0.94).then(() => {
      const seatIndex = room.colliders.indexOf(chair.seatCollider);
      const backIndex = room.colliders.indexOf(chair.backCollider);
      // The tilted upholstery needs separate seat, back and arm volumes, so it has no flat top at backrest height.
      room.colliders[seatIndex] = chairCollider(chair.root, 0, 0.16, 0.36, 0.42);
      room.colliders[backIndex] = chairCollider(chair.root, 0, -0.35, 0.24, 0.94, false);
      for (const x of [-0.35, 0.35]) room.colliders.push(chairCollider(chair.root, x, 0.02, 0.075, 0.55));
    })],
    ['기본 실내 조명으로 표시합니다.', applyRoomEnvironment(renderer, room.scene).then((target) => {
      room.environmentTarget = target;
    })],
  ];
  let finished = 0;
  onProgress(0, tasks.length);
  const results = await Promise.all(tasks.map(async ([warning, task]) => {
    try {
      await task;
      return null;
    } catch (error) {
      console.warn(warning, error);
      return warning;
    } finally {
      onProgress(++finished, tasks.length);
    }
  }));
  room.warnings = results.filter(Boolean);
  return room;
}
