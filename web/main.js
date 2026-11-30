import * as THREE from 'three';
import {
  CAMERA_FAR, CAMERA_NEAR, CAMERA_VFOV, DEVICE_PIXEL_RATIO, DISPLAY_HEIGHT, DISPLAY_WIDTH, FOOTSTEP_VOLUME,
} from './config.js';
import { FAST_KEYS, MOVE_KEYS, WalkingController } from './controller.js';
import { createTestScene } from './indoor.js';
import { MapView } from './map-view.js';
import { VoxelMap } from './mapper.js';
import { ScanSession } from './scan.js';
import { SensorPreview } from './sensor-preview.js';
import { RgbdSensor } from './sensor.js';
import { Sound } from './sound.js';

const viewport = document.getElementById('viewport');
const menu = document.getElementById('walk-menu');
const hud = document.getElementById('walk-hud');
const description = document.getElementById('walk-description');
const startButton = document.getElementById('walk-start');
const startStatus = document.getElementById('start-status');
const audioStatus = document.getElementById('audio-status');
const headBob = document.getElementById('head-bob');
const scanHud = document.getElementById('scan-hud');
const scanState = document.getElementById('scan-state');
const scanCount = document.getElementById('scan-count');
const scanLimit = document.getElementById('scan-limit');
const mapMenu = document.getElementById('map-menu');
const mapEmpty = document.getElementById('map-empty');
const mapOpen = document.getElementById('map-open');
const mapBack = document.getElementById('map-back');
const mapReset = document.getElementById('map-reset');
const previews = document.getElementById('sensor-preview');

const canvas = document.createElement('canvas');
const context = canvas.getContext('webgl2', { antialias: true });
if (!context) throw new Error('WebGL2를 시작할 수 없습니다. 브라우저의 그래픽 가속 설정을 확인하세요.');

const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
renderer.setPixelRatio(DEVICE_PIXEL_RATIO);
renderer.setSize(DISPLAY_WIDTH, DISPLAY_HEIGHT, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', '실내 3D 장면');
viewport.append(canvas);

const camera = new THREE.PerspectiveCamera(CAMERA_VFOV, DISPLAY_WIDTH / DISPLAY_HEIGHT, CAMERA_NEAR, CAMERA_FAR);
const { scene, colliders, spawn } = createTestScene();
const controller = new WalkingController(camera, colliders, spawn);
controller.bobEnabled = headBob.checked;

const map = new VoxelMap();
const scan = new ScanSession(new RgbdSensor(renderer), map);
const mapView = new MapView(canvas, map);
const preview = new SensorPreview(document.getElementById('rgb-preview'), document.getElementById('depth-preview'));
const scanLabels = { idle: '스캔 대기', scanning: '스캔 중', paused: '스캔 일시정지' };
const formatCount = new Intl.NumberFormat('ko-KR');
let mode = 'explore';
let captureFailed = false;

let sound;
let audioUnavailable = false;
function audioFailed(error) {
  console.warn('Footstep audio unavailable:', error);
  audioUnavailable = true;
  audioStatus.textContent = '발소리 사용 불가';
}
try {
  sound = new Sound(scene);
  sound.load(['step_hard']).catch(audioFailed);
} catch (error) {
  audioFailed(error);
}

const isLocked = () => document.pointerLockElement === canvas;
const isWalking = () => mode === 'explore' && isLocked();

function updateScanHud() {
  let label = captureFailed ? '스캔 오류' : scanLabels[scan.state];
  if (isWalking() && scan.state === 'paused') label += captureFailed ? ' · R 재시도' : ' · R 재개';
  if (scanState.textContent !== label) scanState.textContent = label;
  scanCount.textContent = `프레임 ${formatCount.format(scan.frames)} · 점 ${formatCount.format(map.size)}`;
  scanLimit.hidden = map.size < map.capacity;
  previews.hidden = scan.frames === 0 || !(isWalking() || mode === 'map');
  mapEmpty.hidden = map.size > 0;
  mapReset.disabled = scan.frames === 0;
}

function updateModeUI() {
  const mapMode = mode === 'map';
  const walking = isWalking();
  menu.hidden = mapMode || walking;
  hud.hidden = !walking;
  scanHud.hidden = !(mapMode || walking);
  mapMenu.hidden = !mapMode;
  mapView.controls.enabled = mapMode;
  updateScanHud();
}

function setMode(nextMode) {
  mode = nextMode;
  scan.pause();
  controller.stop();
  if (isLocked()) document.exitPointerLock();
  updateModeUI();
  (mode === 'map' ? canvas : startButton).focus({ preventScroll: true });
}

function lockFailed(error) {
  const detail = error?.message ? ` (${error.message})` : '';
  startStatus.textContent = `마우스를 잠글 수 없습니다. 잠시 뒤 걷기 버튼을 다시 눌러주세요.${detail}`;
}
function startWalking() {
  if (mode !== 'explore' || isLocked()) return;
  startStatus.textContent = '';
  sound?.resume()?.catch(audioFailed);
  try {
    if (!canvas.requestPointerLock) throw new Error('이 브라우저는 마우스 잠금을 지원하지 않습니다.');
    const request = canvas.requestPointerLock();
    request?.catch(lockFailed);
  } catch (error) {
    lockFailed(error);
  }
}

document.addEventListener('pointerlockerror', () => {
  if (!startStatus.textContent) lockFailed();
});
document.addEventListener('pointerlockchange', () => {
  controller.stop();
  if (isWalking()) {
    startStatus.textContent = '';
    canvas.focus({ preventScroll: true });
  } else {
    scan.pause();
    description.textContent = '걷기를 일시정지했습니다.';
    startButton.textContent = '계속 걷기';
    if (mode === 'explore') startButton.focus({ preventScroll: true });
  }
  updateModeUI();
});
startButton.addEventListener('click', startWalking);
canvas.addEventListener('click', startWalking);
mapOpen.addEventListener('click', () => setMode('map'));
mapBack.addEventListener('click', () => setMode('explore'));
mapReset.addEventListener('click', () => {
  scan.reset();
  mapView.reset();
  preview.reset();
  captureFailed = false;
  updateScanHud();
  canvas.focus({ preventScroll: true });
});
headBob.addEventListener('change', () => {
  controller.bobEnabled = headBob.checked;
});

window.addEventListener('keydown', (event) => {
  if (document.activeElement !== canvas) return;
  if (event.code === 'Tab' && !event.shiftKey && (isWalking() || mode === 'map')) {
    event.preventDefault();
    if (!event.repeat) setMode(mode === 'map' ? 'explore' : 'map');
    return;
  }
  if (!isWalking()) return;
  if (MOVE_KEYS.has(event.code)) {
    event.preventDefault();
    controller.keys.add(event.code);
  } else if (FAST_KEYS.has(event.code)) {
    controller.keys.add(event.code);
  } else if (event.code === 'KeyR' && !event.repeat) {
    captureFailed = false;
    scan.toggle();
    updateScanHud();
  } else if (event.code === 'KeyM' && !event.repeat && sound && !audioUnavailable) {
    sound.toggleMute();
    audioStatus.textContent = sound.muted ? '음소거' : '';
  }
});
window.addEventListener('keyup', (event) => controller.keys.delete(event.code));
document.addEventListener('mousemove', (event) => {
  if (isWalking()) controller.look(event.movementX, event.movementY);
});

function pauseWalking() {
  controller.stop();
  scan.pause();
  if (isLocked()) document.exitPointerLock();
  updateScanHud();
}
window.addEventListener('blur', pauseWalking);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseWalking();
});

function captureFrame() {
  try {
    const result = scan.update(performance.now(), scene, camera, controller.root);
    if (!result) return;
    mapView.addFrame(result.frame, result.range);
    preview.update(result.frame);
    updateScanHud();
  } catch (error) {
    console.error('RGB-D capture failed:', error);
    scan.pause();
    captureFailed = true;
    updateScanHud();
  }
}

let previousTime;
renderer.setAnimationLoop((time) => {
  const dt = previousTime === undefined ? 0 : (time - previousTime) / 1000;
  previousTime = time;
  if (mode === 'map') {
    mapView.render(renderer);
  } else {
    const stepped = controller.update(dt);
    sound?.setListener(camera.position, camera.quaternion);
    if (stepped) sound?.play('step_hard', controller.root, FOOTSTEP_VOLUME);
    if (isWalking() && !document.hidden && scan.state === 'scanning') captureFrame();
    renderer.render(scene, camera);
  }
});

startStatus.textContent = '';
startButton.disabled = false;
mapOpen.disabled = false;
