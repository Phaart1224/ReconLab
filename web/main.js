import * as THREE from 'three';
import {
  CAMERA_NEAR, CAMERA_VFOV, DEVICE_PIXEL_RATIO, DISPLAY_CAMERA_FAR, DISPLAY_HEIGHT, DISPLAY_WIDTH,
  FOOTSTEP_VOLUME, SENSOR_CAMERA_FAR, SENSOR_HEIGHT, SENSOR_WIDTH,
} from './config.js';
import { FAST_KEYS, MOVE_KEYS, WalkingController } from './controller.js';
import { GameSession, SessionMode, WorldMode } from './game.js';
import { createIndoorScene, createTestScene } from './indoor.js';
import { StageManager } from './stage-manager.js';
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
const sceneWarning = document.getElementById('scene-warning');
const audioStatus = document.getElementById('audio-status');
const headBob = document.getElementById('head-bob');
const scanHud = document.getElementById('scan-hud');
const worldModeLabel = document.getElementById('world-mode');
const scanState = document.getElementById('scan-state');
const scanCount = document.getElementById('scan-count');
const scanLimit = document.getElementById('scan-limit');
const mapMenu = document.getElementById('map-menu');
const mapEmpty = document.getElementById('map-empty');
const mapOpen = document.getElementById('map-open');
const mapBack = document.getElementById('map-back');
const mapReset = document.getElementById('map-reset');
const previews = document.getElementById('sensor-preview');
const restartButton = document.getElementById('restart-open');
const restartDialog = document.getElementById('restart-dialog');
const session = new GameSession();

const canvas = document.createElement('canvas');
const context = canvas.getContext('webgl2', { antialias: true });
if (!context) throw new Error('WebGL2를 시작할 수 없습니다. 브라우저의 그래픽 가속 설정을 확인하세요.');

const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
renderer.setPixelRatio(DEVICE_PIXEL_RATIO);
renderer.setSize(DISPLAY_WIDTH, DISPLAY_HEIGHT, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', '실내 3D 장면');
viewport.append(canvas);

const displayCamera = new THREE.PerspectiveCamera(
  CAMERA_VFOV, DISPLAY_WIDTH / DISPLAY_HEIGHT, CAMERA_NEAR, DISPLAY_CAMERA_FAR,
);
const sensorCamera = new THREE.PerspectiveCamera(
  CAMERA_VFOV, SENSOR_WIDTH / SENSOR_HEIGHT, CAMERA_NEAR, SENSOR_CAMERA_FAR,
);
const testScene = new URLSearchParams(location.search).get('testScene') === '1';
const initialStageId = testScene ? 'living-room-test' : 'living-room';
const controller = new WalkingController(displayCamera, [], { x: 0, z: 0, yaw: 0 });
controller.bobEnabled = headBob.checked;
const scan = new ScanSession(new RgbdSensor(renderer));
const preview = new SensorPreview(document.getElementById('rgb-preview'), document.getElementById('depth-preview'));
const scanLabels = { idle: '스캔 대기', scanning: '스캔 중', paused: '스캔 일시정지' };
const formatCount = new Intl.NumberFormat('ko-KR');
let captureFailed = false;
let lockRequested = false;

let sound;
let audioUnavailable = false;
function audioFailed(error) {
  console.warn('Footstep audio unavailable:', error);
  audioUnavailable = true;
  audioStatus.textContent = '발소리 사용 불가';
}
try {
  sound = new Sound();
  sound.load(['step_hard']).catch(audioFailed);
} catch (error) {
  audioFailed(error);
}

const stages = new StageManager({
  canvas, controller, scan, sound,
  levels: {
    'living-room': (progress) => createIndoorScene(renderer, progress),
    'living-room-test': async () => {
      const room = createTestScene();
      await room.floorReady.catch((error) => {
        console.warn(error);
        room.warnings.push(error.message);
      });
      return room;
    },
  },
});

const isLocked = () => document.pointerLockElement === canvas;
const isPlaying = () => session.mode === SessionMode.PLAY && isLocked() && !document.hidden;
const isViewing = () => session.mode === SessionMode.VIEWER;

function updateScanHud() {
  const map = stages.current?.map;
  const points = map?.size ?? 0;
  let label = captureFailed ? '스캔 오류' : scanLabels[scan.state];
  if (isPlaying() && scan.state === 'paused') label += captureFailed ? ' · R 재시도' : ' · R 재개';
  if (scanState.textContent !== label) scanState.textContent = label;
  scanCount.textContent = `프레임 ${formatCount.format(scan.frames)} · 점 ${formatCount.format(points)}`;
  scanLimit.hidden = !map || points < map.capacity;
  previews.hidden = scan.frames === 0 || !(isPlaying() || isViewing());
  mapEmpty.hidden = points > 0;
  mapReset.disabled = scan.frames === 0;
}

function updateInterface() {
  const playing = isPlaying();
  const viewing = isViewing();
  const paused = session.mode === SessionMode.PAUSE;
  const error = session.mode === SessionMode.ERROR;
  const loading = session.mode === SessionMode.LOADING;
  menu.hidden = playing || viewing;
  hud.hidden = !playing;
  scanHud.hidden = !(viewing || playing);
  mapMenu.hidden = !viewing;
  restartButton.hidden = !paused;
  description.textContent = paused
    ? '걷기를 일시정지했습니다.'
    : '거실에서 스캔하고 실제로 복원된 표면을 확인하세요.';
  startButton.textContent = error ? '다시 불러오기' : (paused ? '계속 걷기' : '걷기 시작');
  startButton.disabled = loading;
  mapOpen.disabled = !session.canStart;
  worldModeLabel.textContent = viewing ? 'Viewer' : (session.worldMode === WorldMode.DIGITAL ? 'Digital' : 'Reality');
  if (stages.current) stages.current.mapView.controls.enabled = viewing;
  updateScanHud();
}

function suspendPlay() {
  lockRequested = false;
  controller.stop();
  controller.update(0);
  scan.pause();
  if (isLocked()) document.exitPointerLock();
}

function openViewer() {
  if (!session.canStart && !isPlaying()) return;
  session.openViewer();
  suspendPlay();
  updateInterface();
  canvas.focus({ preventScroll: true });
}

function closeViewer() {
  if (!isViewing()) return;
  session.closeViewer();
  updateInterface();
  startButton.focus({ preventScroll: true });
}

function resetMap() {
  scan.reset();
  stages.current?.mapView.reset();
  preview.reset();
  captureFailed = false;
}

function toggleScan() {
  if (!isPlaying()) return;
  captureFailed = false;
  scan.toggle();
  updateScanHud();
}

function toggleMute() {
  if (!sound || audioUnavailable) return;
  sound.toggleMute();
  audioStatus.textContent = sound.muted ? '음소거' : '';
}

function lockFailed(error) {
  lockRequested = false;
  if (!session.canStart) return;
  const detail = error?.message ? ` (${error.message})` : '';
  startStatus.textContent = `마우스를 잠글 수 없습니다. 잠시 뒤 걷기 버튼을 다시 눌러주세요.${detail}`;
}

function startWalking() {
  if (!session.canStart || restartDialog.open || lockRequested || isLocked() || document.hidden) return;
  startStatus.textContent = '';
  lockRequested = true;
  sound?.resume()?.catch(audioFailed);
  try {
    if (!canvas.requestPointerLock) throw new Error('이 브라우저는 마우스 잠금을 지원하지 않습니다.');
    const request = canvas.requestPointerLock();
    request?.catch(lockFailed);
  } catch (error) {
    lockFailed(error);
  }
}

function pauseWalking() {
  if (session.mode !== SessionMode.PLAY && !lockRequested) return;
  session.pause();
  suspendPlay();
  updateInterface();
  if (document.hasFocus()) startButton.focus({ preventScroll: true });
}

document.addEventListener('pointerlockerror', () => {
  if (lockRequested) lockFailed();
});
document.addEventListener('pointerlockchange', () => {
  if (!isLocked()) {
    pauseWalking();
    return;
  }
  if (!lockRequested || restartDialog.open || document.hidden || !session.beginPlay()) {
    lockRequested = false;
    document.exitPointerLock();
    return;
  }
  lockRequested = false;
  startStatus.textContent = '';
  canvas.focus({ preventScroll: true });
  updateInterface();
});

startButton.addEventListener('click', () => {
  if (session.mode === SessionMode.ERROR) loadRoom();
  else startWalking();
});
canvas.addEventListener('click', () => {
  if (isPlaying()) toggleScan();
  else startWalking();
});
mapOpen.addEventListener('click', openViewer);
mapBack.addEventListener('click', closeViewer);
mapReset.addEventListener('click', () => {
  resetMap();
  updateScanHud();
  canvas.focus({ preventScroll: true });
});
restartButton.addEventListener('click', () => {
  lockRequested = false;
  restartDialog.returnValue = '';
  restartDialog.showModal();
});
restartDialog.addEventListener('close', async () => {
  if (restartDialog.returnValue !== 'restart') return;
  await loadRoom(true);
  startButton.focus({ preventScroll: true });
});
headBob.addEventListener('change', () => {
  controller.bobEnabled = headBob.checked;
});

window.addEventListener('keydown', (event) => {
  if (restartDialog.open) return;
  if (isViewing() && event.code === 'Escape') {
    event.preventDefault();
    if (!event.repeat) closeViewer();
    return;
  }
  if ((isPlaying() || isViewing()) && event.code === 'KeyM' && !event.repeat) toggleMute();
  if (document.activeElement !== canvas) return;
  if (event.code === 'Tab' && !event.shiftKey && (isPlaying() || isViewing())) {
    event.preventDefault();
    if (!event.repeat) {
      if (isViewing()) closeViewer();
      else openViewer();
    }
    return;
  }
  if (!isPlaying()) return;
  if (MOVE_KEYS.has(event.code)) {
    event.preventDefault();
    controller.keys.add(event.code);
  } else if (FAST_KEYS.has(event.code)) {
    controller.keys.add(event.code);
  } else if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) controller.jump();
  } else if (event.code === 'KeyR' && !event.repeat) {
    toggleScan();
  } else if (event.code === 'KeyQ' && !event.repeat) {
    session.toggleWorld();
    updateInterface();
  }
});
window.addEventListener('keyup', (event) => controller.keys.delete(event.code));
document.addEventListener('mousemove', (event) => {
  if (isPlaying()) controller.look(event.movementX, event.movementY);
});
window.addEventListener('blur', pauseWalking);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseWalking();
});

async function loadRoom(restart = false) {
  session.beginLoading();
  suspendPlay();
  captureFailed = false;
  preview.reset();
  sceneWarning.textContent = '';
  startStatus.textContent = '거실을 불러오는 중…';
  updateInterface();
  renderer.clear();

  try {
    const progress = (done, total) => {
      startStatus.textContent = `거실 재질과 가구를 불러오는 중… (${done}/${total})`;
    };
    const stage = restart
      ? await stages.restartStage(progress)
      : await stages.loadStage(initialStageId, progress);
    if (!stage) return;
    sceneWarning.textContent = stage.room.warnings.join(' ');
    renderer.shadowMap.needsUpdate = true;
    startStatus.textContent = '';
    session.restart();
  } catch (error) {
    console.error('Stage loading failed:', error);
    startStatus.textContent = `거실을 불러오지 못했습니다. ${error.message || error}`;
    session.failLoading();
  }
  updateInterface();
}

function captureFrame(stage) {
  try {
    // Both cameras use the controller's pose; the sensor retains its own projection and depth range.
    sensorCamera.position.copy(displayCamera.position);
    sensorCamera.quaternion.copy(displayCamera.quaternion);
    const result = scan.update(performance.now(), stage.room.scene, sensorCamera, controller.root);
    if (!result) return;
    stage.mapView.addFrame(result.frame, result.range);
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
  const stage = stages.current;
  if (!stage) return;
  if (isViewing()) {
    stage.mapView.render(renderer);
    return;
  }
  if (isPlaying()) {
    const stepped = controller.update(dt);
    sound?.setListener(displayCamera.position, displayCamera.quaternion);
    if (stepped) sound?.play('step_hard', controller.root, FOOTSTEP_VOLUME);
    if (scan.state === 'scanning') captureFrame(stage);
  }
  if (session.worldMode === WorldMode.DIGITAL) stage.mapView.render(renderer, displayCamera);
  else renderer.render(stage.room.scene, displayCamera);
});

await loadRoom();
