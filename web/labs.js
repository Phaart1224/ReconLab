import * as THREE from 'three';

export const labs = [
  { id: 'calibration', title: 'Calibration Room', width: 7, depth: 7, accent: 0x438e85, code: '31' },
  { id: 'dark', title: 'Dark Chamber', width: 10, depth: 10, accent: 0xbc8740, code: '42' },
  { id: 'occlusion', title: 'Occlusion Lab', width: 10, depth: 10, accent: 0xad684e, code: '53' },
  { id: 'perspective', title: 'Perspective Lab', width: 12, depth: 10, accent: 0x527ea9, code: '64' },
  { id: 'memory', title: 'Memory Archive', width: 8, depth: 8, accent: 0x88739d, code: '75' },
];

export function createLab({ id, title, width, depth, accent, code }) {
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
    mesh.scale.set(w, h, d);
    scene.add(mesh);
    if (solid) colliders.push({ type:'box', lo:[x-w/2,z-d/2], hi:[x+w/2,z+d/2], minY:y-h/2, height:y+h/2 });
    return mesh;
  }
  function label(text, x, y, z, w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#153038';
    ctx.fillRect(0,0,512,128);
    ctx.fillStyle = '#e6f5ee';
    ctx.font = 'bold 78px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text,256,92,482);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.push(texture);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({ map:texture }));
    mesh.position.set(x,y,z);
    scene.add(mesh);
    return mesh;
  }
  const front = -depth/2;
  const side = (width-1.5)/2;
  box(0,-0.08,-0.45,width,0.16,depth+0.9,0x646f74);
  box(0,3.28,0,width,0.16,depth,0xc4cecc);
  box(0,1.6,depth/2,width,3.2,0.18,0xadb9b8,true);
  for (const sign of [-1,1]) {
    box(sign*width/2,1.6,0,0.18,3.2,depth,0xa6b3b1,true);
    box(sign*(0.75+side/2),1.6,front,side,3.2,0.18,0xb9c5c3,true);
    box(sign*(0.75+side/2),1.05,front+0.10,side,0.10,0.04,accent);
    box(sign*0.84,1.22,front+0.11,0.16,2.44,0.24,0x354950,true);
    box(sign*0.84,1.2,front-0.5,0.18,2.4,1,0x354950,true);
  }
  box(0,2.8,front,1.52,0.8,0.2,0x354950,true);
  const door = box(0,1.2,front,1.5,2.4,0.12,accent,true);
  const doorCollider = colliders.at(-1);
  label(title,0,2.8,front+0.115,2.5,0.42);
  const terminal = box(1.48,1.48,front+0.21,0.58,0.70,0.21,0x31474d,true);
  const screen = label('KEYPAD',1.48,1.55,front+0.325,0.53,0.20);
  const plaque = label(code,-1.55,1.55,front+0.16,0.65,0.32);
  const fixtures = {
    calibration: [[-2.4,-0.6,0.8,0.9,1.2]],
    dark: [[-3,-1,1,1.6,1],[3,1,1,1,1]],
    occlusion: [[-2,0,0.24,2.2,3],[2,-1,1.5,1.1,1]],
    perspective: [[-3,-1,0.45,2.2,0.45],[2,1,0.5,1.6,0.5],[3,-2,0.6,2.3,0.6]],
    memory: [[-2.7,-0.4,0.65,1.7,2.4],[2.7,-0.4,0.65,1.7,2.4]],
  };
  for (const [x,z,w,h,d] of fixtures[id]) box(x,h/2,z,w,h,d,accent,true);
  scene.add(new THREE.HemisphereLight(0xedf8ff,0x989184,1.8));
  const lamp = new THREE.PointLight(0xfff0da,70);
  lamp.position.set(0,2.95,0);
  scene.add(lamp);
  box(0,3.17,0,2.2,0.06,0.5,0xffffff);
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  ray.far = 2.2;
  const forward = new THREE.Vector3();
  const evidence = new Set();
  return {
    scene, colliders, title, epoch: id === 'memory' ? 'A' : null, warnings:[], spawn:{x:0,z:depth/2-1,yaw:0},
    bounds:new THREE.Box3(new THREE.Vector3(-width/2,0,front),new THREE.Vector3(width/2,3.2,depth/2)),
    doorState:'locked', elapsed:0, failures:0,
    get observed() { return evidence.size >= 16; },
    filterSamples(samples) {
      const {positions,colors,count} = samples;
      let kept=0;
      for (let i=0;i<count;i++) {
        const offset=i*3, x=positions[offset], y=positions[offset+1], z=positions[offset+2];
        if (Math.abs(z-front)<0.065 && y>=-0.001 && y<=2.401 && Math.abs(x-door.position.x)<0.755) continue;
        if (!this.observed && this.isClue(x,y,z)) evidence.add(Math.floor((x+2)*40)*100+Math.floor(y*40));
        if (kept!==i) for (let a=0;a<3;a++) {
          positions[kept*3+a]=positions[offset+a];
          colors[kept*3+a]=colors[offset+a];
        }
        kept++;
      }
      samples.count=kept;
    },
    isClue(x,y,z) {
      return Math.abs(z-plaque.position.z)<0.002 && Math.abs(x+1.55)<0.325 && Math.abs(y-1.55)<0.16;
    },
    targetsTerminal(camera) {
      if (this.doorState!=='locked') return false;
      ray.set(camera.position,camera.getWorldDirection(forward));
      const hit=ray.intersectObjects(scene.children,false)[0]?.object;
      return hit===terminal || hit===screen;
    },
    submit(value) {
      if (this.doorState!=='locked') return '';
      if (!this.observed) return '먼저 번호판을 스캔하세요.';
      if (value!==code) { this.failures++; return '번호가 다릅니다.'; }
      this.doorState='unlocked';
      return '';
    },
    advance(dt,player) {
      if (this.doorState==='unlocked') this.doorState='opening';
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
      geometry.dispose();
      for (const obj of scene.children) if (obj.isMesh && obj.geometry!==geometry) { obj.geometry.dispose(); obj.material.dispose(); }
      for (const mat of materials.values()) mat.dispose();
      for (const tex of textures) tex.dispose();
      scene.clear();
    },
  };
}
