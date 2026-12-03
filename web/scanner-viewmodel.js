import * as THREE from 'three';
import { DISPLAY_HEIGHT, DISPLAY_WIDTH, MAX_DT } from './config.js';
import { GLTFLoader } from './vendor/three-r170/loaders/GLTFLoader.js';

const MODEL = new URL('../assets/scanner/rs01.glb', import.meta.url);
const HIP = new THREE.Vector3(0.32, -0.234, -0.60);
const INSPECT = new THREE.Vector3(0.055, -0.17, -0.48);
const RAISE_TIME = 0.235;
const LOWER_TIME = 0.25;
const INSPECT_TIME = 0.24;
const WALL_RANGE = 0.65;
const SCREEN_INTERVAL = 100;
const HAND_MESHES = new Set(['Coat cuff fabric', 'Forearm sleeve', 'Glove TPU', 'Posed right glove', 'Webbing and seams']);
const SCREENS = {
  ready: ['READY', '#81e2d7'],
  raising: ['STARTING', '#f2bd74'],
  scanning: ['SCANNING', '#76f6e2'],
  paused: ['PAUSED', '#b1bdc1'],
  error: ['SCAN ERROR', '#f3a777'],
};

export class ScannerViewmodel {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.name = 'RS-01 Viewmodel';
    this.camera = new THREE.PerspectiveCamera(55, DISPLAY_WIDTH / DISPLAY_HEIGHT, 0.01, 5);
    this.rig = new THREE.Group();
    const key = new THREE.DirectionalLight(0xfff7e9, 3.1);
    key.position.set(-1, 2, 2);
    const rim = new THREE.DirectionalLight(0xa5daf4, 2.0);
    rim.position.set(2, 1, -2);
    this.scene.add(this.rig, new THREE.HemisphereLight(0xd6ebf5, 0x7c8892, 1.9), key, rim);

    const screen = document.createElement('canvas');
    screen.width = 512;
    screen.height = 256;
    this.screen = screen.getContext('2d');
    this.texture = new THREE.CanvasTexture(screen);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.flipY = false;
    this.texture.anisotropy = 4;
    this.nextRedraw = 0;
    this.countFormat = new Intl.NumberFormat('ko-KR');
    this.ray = new THREE.Ray();
    this.hit = new THREE.Vector3();
    this.box = new THREE.Box3();
    this.mouse = new THREE.Vector2();
    this.sway = new THREE.Vector2();
    this.reset();
  }

  load() {
    this.modelRequest ??= new GLTFLoader().loadAsync(MODEL.href).then(({ scene }) => {
      const display = scene.getObjectByName('Display');
      const led = scene.getObjectByName('Status_LED');
      if (!display?.isMesh || !led?.material?.emissive) throw new Error('RS-01 GLB is missing its screen or LED');
      this.standDisplayMaterial = display.material;
      display.material = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false });
      this.led = led.material;
      this.asset = scene;
      this.rig.add(scene);
    }).catch((error) => {
      this.modelRequest = null;
      throw error;
    });
    return this.modelRequest;
  }

  createPickupModel() {
    if (!this.pickupBody) {
      const body = this.asset.clone(true);
      const hand = [];
      let trim;
      body.traverse(node => {
        // GLTFLoader sanitizes Object3D names but preserves the source name in userData.
        if (HAND_MESHES.has(node.userData.name)) hand.push(node);
        if (node.userData.name === 'Safety ochre') trim = node;
      });
      hand.forEach(node => node.removeFromParent());
      if (trim?.geometry.index) {
        // The source asset puts the yellow glove tag and the scanner trim in one indexed mesh.
        const geometry = trim.geometry.clone();
        const position = geometry.getAttribute('position');
        const indices = geometry.index.array;
        const scannerTriangles = [];
        for (let i = 0; i < indices.length; i += 3) {
          const a = indices[i], b = indices[i + 1], c = indices[i + 2];
          if (Math.min(position.getY(a), position.getY(b), position.getY(c)) >= 0) scannerTriangles.push(a, b, c);
        }
        geometry.setIndex(scannerTriangles);
        trim.geometry = geometry;
      }
      body.getObjectByName('Display').material = this.standDisplayMaterial;
      const led = body.getObjectByName('Status_LED');
      led.material = led.material.clone();
      led.material.emissiveIntensity = 0;
      body.traverse(mesh => { if (mesh.isMesh) mesh.userData.sharedEquipment = true; });
      this.pickupBody = body;
    }
    return this.pickupBody.clone(true);
  }

  reset() {
    this.scanRequested = false;
    this.inspecting = false;
    this.raise = 0;
    this.equipProgress = 1;
    this.inspect = 0;
    this.retract = 0;
    this.elapsed = 0;
    this.signal = 0;
    this.mouse.set(0, 0);
    this.sway.set(0, 0);
  }

  get captureRequested() {
    return this.scanRequested && !this.inspecting && this.inspect === 0 && this.raise === 1 && this.equipProgress === 1;
  }

  equip() { this.equipProgress = 0; }

  status(scanState, failed) {
    if (failed) return 'error';
    if (scanState === 'scanning') return 'scanning';
    if (this.inspecting) return 'paused';
    if (this.scanRequested && this.inspect === 0 && this.raise < 1) return 'raising';
    return scanState === 'paused' ? 'paused' : 'ready';
  }

  signalCapture() {
    this.signal = 1;
  }

  look(dx, dy) {
    this.mouse.x += dx;
    this.mouse.y += dy;
  }

  wallDistance(camera, colliders) {
    this.ray.direction.set(0, 0, -1).applyQuaternion(camera.quaternion);
    let nearest = WALL_RANGE;
    // Check both the reticle and the part of the view occupied by the scanner.
    for (let offset = 0; offset < 2; offset++) {
      this.ray.origin.set(0.23 * offset, -0.18 * offset, 0).applyQuaternion(camera.quaternion).add(camera.position);
      for (const collider of colliders) {
        const bottom = collider.minY ?? 0;
        if (collider.type === 'circle') {
          const [x, z] = collider.c;
          const r = collider.r;
          this.box.min.set(x - r, bottom, z - r);
          this.box.max.set(x + r, collider.height, z + r);
        } else {
          this.box.min.set(collider.lo[0], bottom, collider.lo[1]);
          this.box.max.set(collider.hi[0], collider.height, collider.hi[1]);
        }
        if (this.box.containsPoint(this.ray.origin)) return 0;
        const contact = this.ray.intersectBox(this.box, this.hit);
        if (contact) nearest = Math.min(nearest, this.ray.origin.distanceTo(contact));
      }
    }
    return nearest;
  }

  update(delta, controller, reducedMotion) {
    const dt = Math.min(delta, MAX_DT);
    this.elapsed += dt;
    this.signal = Math.max(0, this.signal - dt * 5.2);
    if (this.led) {
      const active = this.screenStatus === 'scanning';
      this.led.emissiveIntensity = this.screenStatus === 'paused' ? 0.10 : 0.48;
      if (active && !reducedMotion) this.led.emissiveIntensity += 0.34 * this.signal;
    }
    this.raise = this.scanRequested ? Math.min(1, this.raise + dt / RAISE_TIME) : Math.max(0, this.raise - dt / LOWER_TIME);
    this.equipProgress = reducedMotion ? 1 : Math.min(1, this.equipProgress + dt / RAISE_TIME);
    this.inspect = this.inspecting ? Math.min(1, this.inspect + dt / INSPECT_TIME) : Math.max(0, this.inspect - dt / INSPECT_TIME);
    this.retract = THREE.MathUtils.damp(this.retract, 1 - this.wallDistance(controller.camera, controller.colliders) / WALL_RANGE, 16, dt);

    const blend = reducedMotion ? 1 : 1 - Math.exp(-13 * dt);
    const mouseScale = reducedMotion ? 0 : 0.00018;
    const { clamp, lerp, smoothstep } = THREE.MathUtils;
    this.sway.x = lerp(this.sway.x, clamp(this.mouse.x * mouseScale, -0.035, 0.035), blend);
    this.sway.y = lerp(this.sway.y, clamp(this.mouse.y * mouseScale, -0.035, 0.035), blend);
    this.mouse.set(0, 0);

    const raised = smoothstep(this.raise, 0, 1);
    const inspected = smoothstep(this.inspect, 0, 1);
    const normal = 1 - inspected;
    const tuck = this.retract * normal;
    const walk = reducedMotion || !controller.grounded ? 0 : controller.bobWeight * normal;
    const phase = controller.stride * Math.PI;
    const idle = reducedMotion ? 0 : Math.sin(this.elapsed * Math.PI * 0.7) * 0.002 * normal;

    this.rig.position.copy(HIP).lerp(INSPECT, inspected);
    this.rig.position.x += Math.sin(phase) * 0.009 * walk - this.sway.x * 0.28 * normal;
    this.rig.position.y += Math.sin(phase * 2) * 0.006 * walk + idle + 0.034 * raised * normal - 0.072 * tuck;
    this.rig.position.y -= 0.48 * (1 - smoothstep(this.equipProgress, 0, 1));
    this.rig.position.z += -0.038 * raised * normal + 0.16 * tuck;
    this.rig.rotation.set(
      lerp(0.05 - 0.12 * raised, -0.03, inspected) - 0.23 * tuck + this.sway.y * normal,
      lerp(-0.16, 0, inspected) + this.sway.x * normal,
      lerp(-0.052, 0.012, inspected) - this.sway.x * 0.3 * normal,
    );
  }

  updateScreen(now, { stageId, stageTitle, status, points, clueCount, clueTotal, diagnostics = false, signalRouting }) {
    const stage = (stageTitle ?? stageId.replaceAll('-', ' ')).toUpperCase();
    const signal = signalRouting?.current;
    const changed = status !== this.screenStatus || stage !== this.screenStage || clueCount !== this.screenClues
      || signal !== this.screenSignal;
    if (!this.led || (!changed && (!diagnostics || points === this.screenPoints || now < this.nextRedraw))) return;
    this.screenStatus = status;
    this.screenStage = stage;
    this.screenClues = clueCount;
    this.screenPoints = points;
    this.screenSignal = signal;
    this.nextRedraw = now + SCREEN_INTERVAL;
    let [label, color] = SCREENS[status];
    if (signalRouting?.deadEnd) {
      label = 'NO VALID ROUTE';
      color = SCREENS.error[1];
    } else if (signalRouting && status === 'scanning') {
      label = 'LIVE SCAN';
    }
    const ctx = this.screen;
    ctx.fillStyle = '#0a1b21';
    ctx.fillRect(0, 0, 512, 256);
    ctx.font = '600 21px monospace';
    ctx.fillStyle = '#b7cbd0';
    ctx.fillText('RS-01', 22, 37);
    ctx.textAlign = 'right';
    ctx.fillText(stage, 490, 37, 395);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#37535d';
    ctx.fillRect(22, 51, 468, 2);
    ctx.fillRect(22, 168, 468, 2);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(38, 110, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = signalRouting?.deadEnd ? '700 42px monospace' : '700 57px monospace';
    ctx.fillText(label, 63, signalRouting?.deadEnd ? 122 : 131, 420);
    ctx.fillStyle = '#99b5bd';
    ctx.font = '600 23px monospace';
    if (signalRouting) {
      if (signalRouting.deadEnd) {
        ctx.fillText(status === 'scanning' ? 'LIVE SCAN' : SCREENS[status][0], 64, 152);
      }
      ctx.font = '700 29px system-ui, sans-serif';
      ctx.fillText(`SIGNAL  ${signal}`, 22, 219);
      ctx.textAlign = 'right';
      ctx.fillText(`TARGET  ${signalRouting.target}`, 490, 219);
      ctx.textAlign = 'left';
    } else if (diagnostics) {
      ctx.fillText(clueTotal ? `${stageId === 'calibration' ? 'CALIBRATION' : 'CLUE'} ${clueCount}/${clueTotal}   POINTS` : 'POINTS', 22, 219);
      ctx.fillStyle = '#e2f1f2';
      ctx.font = '700 32px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(this.countFormat.format(points), 490, 222);
      ctx.textAlign = 'left';
    } else {
      const record = clueTotal && clueCount === clueTotal ? 'RECORD ACQUIRED' : 'LOCAL RECORD';
      ctx.fillText(record, 22, 219);
    }
    this.texture.needsUpdate = true;
    this.led.color.set(color);
    this.led.emissive.set(color);
    this.led.emissiveIntensity = status === 'paused' ? 0.1 : 0.55;
  }

  render(renderer) {
    if (!this.led) return;
    const autoClear = renderer.autoClear;
    try {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(this.scene, this.camera);
    } finally {
      renderer.autoClear = autoClear;
    }
  }
}
