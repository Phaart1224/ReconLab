import * as THREE from 'three';
import { sectionPuzzle } from './section-puzzle.js?v=interlock';
import { createLabArt, DISPLAY_ONLY_LAYER, SENSOR_ONLY_LAYER } from './lab-art.js?v=training-restored';
import { VOXEL_SIZE } from './config.js';
import { darkPuzzle } from './lab-puzzles.js?v=training-restored';
import { occlusionPuzzle } from './occlusion-puzzle.js?v=hidden-decks';
import { perspectivePuzzle } from './perspective-puzzle.js?v=perspective-controls';
import { voxelKey } from './mapper.js?v=wide';
import { orientationPuzzle } from './orientation.js?v=training-restored';
import { signalCalibration } from './signal-calibration.js?v=point-cloud';

export const labs = [
  { id: 'calibration', title: 'Signal Calibration', width: 18, depth: 18, startZ: 2.5, accent: 0x438e85 },
  { id: 'dark', title: 'Dark Chamber', width: 14, depth: 14, startZ: 4, accent: 0xbc8740 },
  { id: 'occlusion', title: 'Collapse Passage', width: 22, depth: 20, startZ: 8.25, floorY: -3.2, accent: 0xad684e },
  { id: 'perspective', title: 'Perspective Lab', width: 18, depth: 18, startZ: 3, accent: 0x527ea9 },
  { id: 'section', title: 'Section Lab', width: 16, depth: 14, startZ: 4.6, accent: 0x88739d },
];

export function createLab({ id, title, width, depth, startZ, accent, floorY = 0 }, pickup) {
  const voxelSize = id === 'calibration' || id === 'orientation' ? 0.04 : VOXEL_SIZE;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x202c34);
  const colliders = [];
  const geometry = new THREE.BoxGeometry();
  const materials = new Map();
  const textures = [];
  function box(x, y, z, w, h, d, color, solid = false) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.78 }));
    const mesh = new THREE.Mesh(geometry, materials.get(color));
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.scale.set(w, h, d);
    scene.add(mesh);
    if (solid) colliders.push({ type:'box', lo:[x-w/2,z-d/2], hi:[x+w/2,z+d/2], minY:y-h/2, height:y+h/2 });
    return mesh;
  }
  function walkable(x, y, z, w, h, d, color) {
    const mesh = box(x, y, z, w, h, d, color, true);
    colliders.at(-1).walkable = true;
    return mesh;
  }
  function label(text, x, y, z, w, h, fontSize = 78) {
    const canvas = document.createElement('canvas');
    canvas.width = fontSize === 78 ? 512 : Math.round(128 * w / h);
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#153038';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#e6f5ee';
    ctx.font = `bold ${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(text, canvas.width / 2, fontSize === 78 ? 92 : 103, canvas.width - 18);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.push(texture);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({ map:texture }));
    mesh.position.set(x,y,z);
    scene.add(mesh);
    return mesh;
  }
  function relief(shape, x, y, z, turn, size, color) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    const outline = new THREE.Shape();
    if (shape === 'circle') {
      outline.absarc(0, 0, size, 0, Math.PI * 2, false);
    } else if (shape === 'triangle') {
      outline.moveTo(0, size);
      outline.lineTo(-size * Math.sqrt(3) / 2, -size / 2);
      outline.lineTo(size * Math.sqrt(3) / 2, -size / 2);
      outline.closePath();
    } else {
      // The switch glyphs are raised bars that can be identified from the reconstructed geometry.
      const bars = { one: 1, two: 2, three: 3 }[shape];
      for (let i = 0; i < bars; i++) {
        const left = (i - (bars - 1) / 2) * size * 0.56 - size * 0.15;
        outline.moveTo(left, -size);
        outline.lineTo(left + size * 0.30, -size);
        outline.lineTo(left + size * 0.30, size);
        outline.lineTo(left, size);
        outline.closePath();
      }
    }
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.028, bevelEnabled: false }), materials.get(color));
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    scene.add(mesh);
    return mesh;
  }
  const front = -depth/2;
  const side = (width-1.5)/2;
  const floor = box(0, floorY - 0.08, -0.45, width, 0.16, depth + 0.9, 0x646f74);
  const ceiling = box(0, 3.28, 0, width, 0.16, depth, 0xc4cecc);
  const walls = [{ mesh: box(0, 1.6, depth / 2, width, 3.2, 0.18, 0xadb9b8, true), span: width }];
  for (const sign of [-1, 1]) {
    walls.push({ mesh: box(sign * width / 2, 1.6, 0, 0.18, 3.2, depth, 0xa6b3b1, true), span: depth });
    walls.push({ mesh: box(sign * (0.75 + side / 2), 1.6, front, side, 3.2, 0.18, 0xb9c5c3, true), span: side });
    box(sign*0.84,1.22,front+0.11,0.16,2.44,0.24,0x354950,true);
    box(sign*0.84,1.2,front-0.5,0.18,2.4,1,0x354950,true);
  }
  box(0,2.8,front,1.52,0.8,0.2,0x354950,true);
  const door = box(0,1.2,front,1.5,2.4,0.12,accent,true);
  const doorCollider = colliders.at(-1);
  if (id === 'dark') {
    for (const x of [-0.86, 0.86]) box(x, 1.55, front + 0.239, 0.065, 1.16, 0.025, 0xf4be63);
    for (const z of [-2.2, -3.3, -4.4, -5.5, -6.55]) {
      for (const x of [-0.62, 0.62]) box(x, 0.01, z, 0.10, 0.017, 0.38, 0xf4be63);
    }
  }
  const puzzleStart = scene.children.length;
  const puzzle = id === 'orientation' ? orientationPuzzle({ box, relief, label, scene, front, pickup })
    : id === 'calibration' ? signalCalibration({
      box, label, scene, displayOnlyLayer: DISPLAY_ONLY_LAYER, sensorOnlyLayer: SENSOR_ONLY_LAYER,
    })
    : id === 'dark' ? darkPuzzle(box, relief, label)
    : id === 'perspective' ? perspectivePuzzle({ box, label, scene, displayOnlyLayer: DISPLAY_ONLY_LAYER, sensorOnlyLayer: SENSOR_ONLY_LAYER })
    : id === 'occlusion' ? occlusionPuzzle({ box, label, walkable, sensorOnlyLayer: SENSOR_ONLY_LAYER })
    : id === 'section' ? sectionPuzzle({ box, label, scene, displayOnlyLayer: DISPLAY_ONLY_LAYER, sensorOnlyLayer: SENSOR_ONLY_LAYER }) : null;
  for (const object of scene.children.slice(puzzleStart)) {
    if (object.isMesh && object.layers.isEnabled(0) && !object.material.isMeshBasicMaterial && !object.userData.puzzleMoving) object.castShadow = true;
  }
  const answer = puzzle?.code;
  const keypad = answer ? box(1.48, 1.48, front + 0.21, 0.58, 0.70, 0.21, 0x31474d, true) : null;
  const screen = answer ? label('KEYPAD', 1.48, 1.55, front + 0.325, 0.53, 0.20) : null;
  const { decorate } = createLabArt({ id, title, width, depth, accent, scene, box, label, textures });
  const art = decorate(floor, ceiling, walls, door, keypad, screen);
  if (id === 'occlusion') scene.fog = new THREE.Fog(0x202c34, 3.35, 12);
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  if (puzzle.carryRig || puzzle.interaction) ray.layers.enable(DISPLAY_ONLY_LAYER);
  ray.far = 2.2;
  const targets = scene.children.filter(object => object === keypad || object === screen
    || object.userData.keypad || object.userData.puzzleAction || object.userData.switchId !== undefined);
  const lookThroughGroups = targets.some(object => object.children.length > 0);
  const hits = [];
  const forward = new THREE.Vector3();
  const clues = puzzle.clues;
  const { evidenceHeight, isMovingPoint, tutorial } = puzzle;
  const observed = new Set();
  const isClue = (x, y, z) => (!evidenceHeight || evidenceHeight(y)) && clues.some(clue => clue.contains(x, y, z));
  const spawn = id === 'perspective'
    ? { x: -1.2, z: startZ, yaw: -0.32 }
    : { x: 0, z: startZ, yaw: 0 };
  return {
    scene, colliders, title, warnings: [], spawn, floorY,
    bounds:new THREE.Box3(new THREE.Vector3(-width/2,floorY,front),new THREE.Vector3(width/2,3.2,depth/2)),
    doorState:'locked', elapsed:0, failures:0,
    voxelSize,
    art,
    doorPosition: door.position.clone(),
    get scanDoorX() { return door.position.x; },
    digitalOnly: !!puzzle?.digitalOnly,
    orthographicViewer: !!puzzle.orthographicViewer,
    topViewer: !!puzzle.topViewWidth,
    topViewWidth: puzzle.topViewWidth,
    liveScan: !!puzzle.liveScan,
    signalRouting: puzzle.signalRouting,
    tutorial,
    allowJump: puzzle.allowJump,
    hasFallen: puzzle.hasFallen,
    carryRig: puzzle.carryRig,
    interaction: puzzle.interaction,
    get mechanismStatus() { return puzzle.mechanismStatus; },
    get activeGuide() { return puzzle.activeGuide; },
    records: puzzle.records,
    get scannedRecords() { return puzzle.records?.filter(record => observed.has(record.id)); },
    terminalPrompt: puzzle?.terminalPrompt,
    get observed() { return observed.size === clues.length; },
    get clueCount() { return observed.size; },
    clueTotal: clues.length,
    instruction(hint) {
      if (this.doorState !== 'locked') return '출입문 잠금이 해제됐습니다.';
      return puzzle.instruction([...observed], hint);
    },
    use(target, direction) {
      if (!puzzle.use || this.doorState !== 'locked') return '장치가 대기 중입니다.';
      if (puzzle.canInteract && !puzzle.canInteract(target)) return '장치가 대기 중입니다.';
      const message = puzzle.use(target, this.observed, direction, observed);
      if (!message && (!puzzle.isSolved || puzzle.isSolved())) this.doorState = 'unlocked';
      return message;
    },
    resetObservations() {
      if (this.doorState !== 'locked') return;
      observed.clear();
      for (const clue of clues) {
        clue.voxels.clear();
        for (const section of clue.sections ?? []) section.voxels.clear();
      }
      puzzle?.reset?.();
    },
    filterSamples(samples, doorX = door.position.x, flags) {
      const {positions,colors,count} = samples;
      let kept=0;
      for (let i=0;i<count;i++) {
        const offset=i*3, x=positions[offset], y=positions[offset+1], z=positions[offset+2];
        if (Math.abs(z-front)<0.065 && y>=-0.001 && y<=2.401 && Math.abs(x-doorX)<0.755) continue;
        if (isMovingPoint?.(x, y, z)) continue;
        let clueSurface = false;
        if (observed.size < clues.length && (!evidenceHeight || evidenceHeight(y))) {
          for (const clue of clues) {
            if (observed.has(clue.id)) continue;
            const section = clue.sectionAt ? clue.sectionAt(x, y, z) : clue.contains(x, y, z) ? clue : null;
            if (!section) continue;
            clueSurface = true;
            const key = voxelKey(x, y, z, voxelSize);
            clue.voxels.add(key);
            if (section !== clue) section.voxels.add(key);
            if (clue.voxels.size >= clue.count && (!clue.sections || clue.sections.every(stroke => stroke.voxels.size >= stroke.count))) {
              observed.add(clue.id);
            }
          }
        }
        if (kept!==i) for (let a=0;a<3;a++) {
          positions[kept*3+a]=positions[offset+a];
          colors[kept*3+a]=colors[offset+a];
        }
        if (flags) flags[kept] = Number(clueSurface);
        kept++;
      }
      samples.count=kept;
    },
    isClue,
    target(camera, digital, live = false) {
      if (this.doorState !== 'locked' || (this.liveScan && (!digital || !live || this.signalRouting?.deadEnd))
        || (digital && !this.digitalOnly && !this.observed)) return null;
      ray.set(camera.position, camera.getWorldDirection(forward));
      if (ray.intersectObjects(targets, lookThroughGroups, hits).length === 0) return null;
      hits.length = 0;
      // A nearby control still needs an unobstructed line of sight.
      const hit = ray.intersectObjects(scene.children, lookThroughGroups, hits)[0]?.object;
      hits.length = 0;
      if (!hit) return null;
      if (hit === keypad || hit === screen || hit.userData.keypad) return 'keypad';
      let actionable = hit;
      while (lookThroughGroups && actionable !== scene && !actionable.userData.puzzleAction) actionable = actionable.parent;
      const action = actionable.userData.puzzleAction;
      if (action) return !puzzle.canInteract || puzzle.canInteract(action) ? action : null;
      const switchId = hit.userData.switchId;
      return observed.has(switchId) && !puzzle?.switched?.has(switchId) ? switchId : null;
    },
    activateSwitch(switchId) {
      if (!this.signalRouting || this.doorState !== 'locked' || !observed.has(switchId)) return null;
      const position = puzzle.activate(switchId);
      if (this.signalRouting.reachedTarget) this.doorState = 'unlocked';
      return position;
    },
    resetSignal() { if (this.signalRouting?.canReset) puzzle.reset(); },
    submit(value) {
      if (this.doorState!=='locked') return '';
      if (!keypad) return '이 방에서는 번호를 입력하지 않습니다.';
      if (!this.observed) {
        return puzzle.incompleteMessage?.([...observed]) ?? '퍼즐에 필요한 관측 기록이 부족합니다.';
      }
      if (value!==answer) { this.failures++; return '번호가 다릅니다.'; }
      this.doorState='unlocked';
      return '';
    },
    advance(dt,player) {
      if (this.doorState === 'locked' && puzzle.advance) {
        puzzle.advance(dt, player, observed);
        if (puzzle.isSolved(this.observed)) this.doorState = 'unlocked';
      }
      if (this.doorState === 'unlocked') {
        this.doorState = 'opening';
        art.updateDoor('opening');
      }
      if (this.doorState==='opening') {
        this.elapsed=Math.min(1,this.elapsed+Math.min(dt,0.1)/0.85);
        door.position.x=1.62*THREE.MathUtils.smoothstep(this.elapsed,0,1);
        if (this.elapsed===1) {
          this.doorState='open';
          colliders.splice(colliders.indexOf(doorCollider),1);
        }
      }
      return this.doorState==='open' && Math.abs(player.x)<0.75 && player.z<front-0.2;
    },
    dispose() {
      const geometries = new Set();
      const usedMaterials = new Set(materials.values());
      scene.traverse(object => {
        if (!object.isMesh || object.userData.sharedEquipment) return;
        if (object.isInstancedMesh) object.dispose();
        geometries.add(object.geometry);
        usedMaterials.add(object.material);
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of usedMaterials) material.dispose();
      for (const tex of textures) tex.dispose();
      art.shadow.dispose();
      scene.clear();
    },
  };
}
