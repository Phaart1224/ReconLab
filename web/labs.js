import * as THREE from 'three';
import { archivePuzzle } from './archive-puzzle.js?v=g6b';
import { createLabArt } from './lab-art.js?v=wall-trim';
import { VOXEL_SIZE } from './config.js';
import { calibrationPuzzle, darkPuzzle, perspectivePuzzle, occlusionPuzzle } from './lab-puzzles.js?v=occlusion';

export const labs = [
  { id: 'calibration', title: 'Calibration Room', width: 15, depth: 15, accent: 0x438e85 },
  { id: 'dark', title: 'Dark Chamber', width: 10, depth: 10, accent: 0xbc8740 },
  { id: 'occlusion', title: 'Occlusion Lab', width: 10, depth: 10, accent: 0xad684e },
  { id: 'perspective', title: 'Perspective Lab', width: 12, depth: 10, accent: 0x527ea9 },
  { id: 'memory', title: 'Memory Archive', width: 8, depth: 8, accent: 0x88739d },
];

export function createLab({ id, title, width, depth, accent }) {
  const voxelSize = id === 'calibration' ? 0.04 : VOXEL_SIZE;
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
  const floor = box(0, -0.08, -0.45, width, 0.16, depth + 0.9, 0x646f74);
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
  }
  const puzzleStart = scene.children.length;
  const puzzle = id === 'calibration' ? calibrationPuzzle(box, relief, label)
    : id === 'dark' ? darkPuzzle(box, relief)
    : id === 'perspective' ? perspectivePuzzle(box)
    : id === 'occlusion' ? occlusionPuzzle(box)
    : id === 'memory' ? archivePuzzle(scene, colliders, box, label) : null;
  for (const object of scene.children.slice(puzzleStart)) {
    if (object.isMesh && !object.material.isMeshBasicMaterial) object.castShadow = true;
  }
  const answer = puzzle?.code;
  const keypad = answer ? box(1.48, 1.48, front + 0.21, 0.58, 0.70, 0.21, 0x31474d, true) : null;
  const screen = answer ? label('KEYPAD', 1.48, 1.55, front + 0.325, 0.53, 0.20) : null;
  const { decorate } = createLabArt({ id, title, width, depth, accent, scene, box, label, textures });
  const art = decorate(floor, ceiling, walls, door, keypad, screen);
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  ray.far = 2.2;
  const forward = new THREE.Vector3();
  const clues = puzzle.clues;
  const observed = new Set();
  const isClue = (x, y, z) => clues.some(clue => clue.contains(x, y, z));
  const spawn = id === 'perspective'
    ? { x: -1.2, z: 3, yaw: -0.32 }
    : { x: 0, z: id === 'calibration' ? 2.5 : depth / 2 - 1, yaw: 0 };
  return {
    scene, colliders, title, warnings: [], spawn,
    bounds:new THREE.Box3(new THREE.Vector3(-width/2,0,front),new THREE.Vector3(width/2,3.2,depth/2)),
    doorState:'locked', elapsed:0, failures:0,
    voxelSize,
    art,
    doorPosition: door.position.clone(),
    digitalOnly: !!puzzle?.digitalOnly,
    orthographicViewer: !!puzzle?.orthographicViewer,
    topViewer: !!puzzle?.topViewer,
    archive: puzzle.archive,
    get epoch() { return puzzle.archive?.epoch ?? null; },
    terminalPrompt: puzzle?.terminalPrompt,
    clueReserve: puzzle?.clueReserve,
    calibration: id === 'calibration',
    get observed() { return observed.size === clues.length; },
    get clueCount() { return observed.size; },
    clueTotal: clues.length,
    instruction(hint) {
      if (this.doorState !== 'locked') return '시작 지점 반대편의 열린 출구로 이동하세요.';
      return puzzle.instruction([...observed], hint);
    },
    confirmCalibration() {
      if (!this.calibration || !this.observed || this.doorState !== 'locked') return false;
      this.doorState = 'unlocked';
      return true;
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
    filterSamples(samples) {
      const {positions,colors,count} = samples;
      let kept=0;
      for (let i=0;i<count;i++) {
        const offset=i*3, x=positions[offset], y=positions[offset+1], z=positions[offset+2];
        if (Math.abs(z-front)<0.065 && y>=-0.001 && y<=2.401 && Math.abs(x-door.position.x)<0.755) continue;
        if (observed.size < clues.length) {
          for (const clue of clues) {
            if (observed.has(clue.id)) continue;
            const section = clue.sectionAt ? clue.sectionAt(x, y, z) : clue.contains(x, y, z) ? clue : null;
            if (!section) continue;
            const key = [x, y, z].map(value => Math.floor(value / voxelSize)).join(',');
            clue.voxels.add(key);
            section.voxels.add(key);
            if (clue.voxels.size >= clue.count && (!clue.sections || clue.sections.every(stroke => stroke.voxels.size >= stroke.count))) {
              observed.add(clue.id);
            }
          }
        }
        if (kept!==i) for (let a=0;a<3;a++) {
          positions[kept*3+a]=positions[offset+a];
          colors[kept*3+a]=colors[offset+a];
        }
        kept++;
      }
      samples.count=kept;
    },
    isClue,
    target(camera, digital) {
      if (this.doorState !== 'locked' || this.calibration || (digital && !this.digitalOnly && !this.observed)) return null;
      ray.set(camera.position, camera.getWorldDirection(forward));
      const hit = ray.intersectObjects(scene.children, false)[0]?.object;
      if (!hit) return null;
      if (hit === keypad || hit === screen || hit.userData.keypad) return 'keypad';
      if (this.epoch === 'A' && hit.userData.archiveConsole) return 'archive';
      const switchId = hit.userData.switchId;
      return observed.has(switchId) && !puzzle?.switched?.has(switchId) ? switchId : null;
    },
    activateSwitch(switchId) {
      if (!this.digitalOnly || this.doorState !== 'locked' || !observed.has(switchId) || !puzzle.activate(switchId)) return false;
      if (puzzle.switched.size === clues.length) this.doorState = 'unlocked';
      return true;
    },
    submit(value) {
      if (this.doorState!=='locked') return '';
      if (!keypad) return '이 방에서는 번호를 입력하지 않습니다.';
      if (this.archive && this.epoch !== 'B') return '먼저 기록 A를 저장하세요.';
      if (!this.observed) {
        if (this.archive) return '이동 후 선반 아홉 칸을 다시 스캔하세요.';
        if (this.topViewer) return '세 작업대의 돌출 숫자를 모두 스캔하세요.';
        return '표시된 막대 10개를 먼저 스캔하세요.';
      }
      if (value!==answer) { this.failures++; return '번호가 다릅니다.'; }
      this.doorState='unlocked';
      return '';
    },
    advance(dt,player) {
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
      for (const object of scene.children) {
        if (!object.isMesh) continue;
        if (object.isInstancedMesh) object.dispose();
        geometries.add(object.geometry);
        usedMaterials.add(object.material);
      }
      for (const geometry of geometries) geometry.dispose();
      for (const material of usedMaterials) material.dispose();
      for (const tex of textures) tex.dispose();
      art.shadow.dispose();
      scene.clear();
    },
  };
}
