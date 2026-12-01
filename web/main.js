import * as THREE from 'three';
import {
  CAMERA_NEAR, CAMERA_VFOV, DEVICE_PIXEL_RATIO, DISPLAY_CAMERA_FAR, DISPLAY_HEIGHT, DISPLAY_WIDTH,
  FOOTSTEP_VOLUME, SENSOR_CAMERA_FAR, SENSOR_HEIGHT, SENSOR_WIDTH,
} from './config.js';
import { FAST_KEYS, MOVE_KEYS, WalkingController } from './controller.js?v=g4';
import { GameSession, SessionMode, WorldMode } from './game.js?v=g4';
import { createIndoorScene, createTestScene } from './indoor.js';
import { ScanSession } from './scan.js?v=g6b';
import { ScannerViewmodel } from './scanner-viewmodel.js?v=g7';
import { SensorPreview } from './sensor-preview.js';
import { RgbdSensor } from './sensor.js?v=g3';
import { Sound } from './sound.js?v=g7';
import { applyLabEnvironment, DISPLAY_ONLY_LAYER } from './lab-art.js?v=wall-trim';
import { createLab, labs } from './labs.js?v=wall-trim';
import { StageManager } from './stage-manager.js?v=g6b';

const viewport = document.getElementById('viewport');
const menu = document.getElementById('walk-menu');
const hud = document.getElementById('walk-hud');
const description = document.getElementById('walk-description');
const startButton = document.getElementById('walk-start');
const startStatus = document.getElementById('start-status');
const sceneWarning = document.getElementById('scene-warning');
const audioStatus = document.getElementById('audio-status');
const headBob = document.getElementById('head-bob');
const reticle = document.getElementById('reticle');
const scanHud = document.getElementById('scan-hud');
const worldModeLabel = document.getElementById('world-mode');
const scanState = document.getElementById('scan-state');
const scanCount = document.getElementById('scan-count');
const scanLimit = document.getElementById('scan-limit');
const mapMenu = document.getElementById('map-menu');
const mapEmpty = document.getElementById('map-empty');
const mapOpen = document.getElementById('map-open');
const switchViewHint = document.querySelector('#switch-view-hint');
const calibrationConfirm = document.querySelector('#calibration-confirm');
const mapProjection = document.querySelector('#map-projection');
const archiveControls = document.querySelector('#archive-controls');
const archiveLegend = document.querySelector('#archive-legend');
const archiveButtons = [...archiveControls.querySelectorAll('button')];
const mapTop = document.querySelector('#map-top');
const mapControlsHelp = document.querySelector('#map-controls-help');
const mapFront = document.querySelector('#map-front');
const mapReplay = document.querySelector('#map-replay');
const endingTitle = document.querySelector('#ending-title');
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
displayCamera.layers.enable(DISPLAY_ONLY_LAYER);
const sensorCamera = new THREE.PerspectiveCamera(
  CAMERA_VFOV, SENSOR_WIDTH / SENSOR_HEIGHT, CAMERA_NEAR, SENSOR_CAMERA_FAR,
);
const testScene = new URLSearchParams(location.search).get('testScene') === '1';
const params = new URLSearchParams(location.search);
const fixture = testScene ? 'living-room-test' : params.get('scene') === 'living-room' ? 'living-room' : null;
const debugStages = params.get('debug') === '1';
const select = document.querySelector('#stage-select');
const terminal = document.querySelector('#terminal');
const entry = document.querySelector('#entry-code');
const reply = document.querySelector('#reply');
const terminalPrompt = document.querySelector('#terminal-prompt');
const objective = document.querySelector('#objective');
const fade = document.querySelector('#fade');
let hint = 0;
let nextBumpSoundAt = 0;
let finished = false;
const controller = new WalkingController(displayCamera, [], { x: 0, z: 0, yaw: 0 });
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');

const scan = new ScanSession(new RgbdSensor(renderer));
const scanner = new ScannerViewmodel();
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
  sound.load(['step_hard', 'move', 'step_resilient', 'scan_start', 'scan_clue', 'solved', 'denied', 'door_slide', 'door_latch']).catch((error) => {
    if (sound.buffers.step_hard) console.warn('Scanner audio unavailable:', error);
    else audioFailed(error);
  });
} catch (error) {
  audioFailed(error);
}

const campaign = ['calibration', 'dark', 'occlusion', 'perspective', 'memory'];
const stages = new StageManager({
  canvas, controller, scan, sound,
  sequence: campaign,
  levels: {
    ...Object.fromEntries(labs.map(lab => [lab.id, async () => {
      const room = createLab(lab);
      await applyLabEnvironment(renderer, room);
      return room;
    }])),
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

for (const lab of labs) {
  if (debugStages || campaign.includes(lab.id)) select.add(new Option(lab.title, lab.id));
}
select.addEventListener('change', () => loadRoom(false, select.value));
document.querySelector('#stage-choice').hidden = !!fixture;

for (const digit of ['1','2','3','4','5','6','7','8','9','지우기','0','⌫']) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = digit;
  button.onclick = () => {
    if (digit === '지우기') entry.value = '';
    else if (digit === '⌫') entry.value = entry.value.slice(0,-1);
    else if (entry.value.length < 4) entry.value += digit;
    entry.focus();
  };
  document.querySelector('#digits').append(button);
}
entry.oninput = () => { entry.value = entry.value.replace(/[^0-9]/g,'').slice(0,4); };
document.querySelector('#terminal-close').onclick = () => terminal.close();
document.querySelector('#terminal-form').onsubmit = event => {
  event.preventDefault();
  const message = stages.current.room.submit(entry.value);
  sound?.play(message ? 'denied' : 'solved');
  if (message) {
    reply.textContent = message;
    entry.select();
  } else {
    terminal.close();
  }
};
terminal.addEventListener('close', () => {
  session.mode = SessionMode.PAUSE;
  updateInterface();
  startButton.focus();
});

const isLocked = () => document.pointerLockElement === canvas;
const isPlaying = () => session.mode === SessionMode.PLAY && isLocked() && !document.hidden;
const isViewing = () => finished || session.mode === SessionMode.VIEWER;

function updateScanHud() {
  const stage = stages.current;
  const map = stage?.map;
  const points = map?.size ?? 0;
  let label = captureFailed ? '스캔 오류' : scanLabels[scan.state];
  if (scanner.inspecting) label = scan.state === 'paused' ? '장비 확인 · 스캔 일시정지' : '장비 확인';
  else if (scanner.status(scan.state, captureFailed) === 'raising') label = '스캔 준비 중';
  else if (isPlaying() && scan.state === 'paused' && !scanner.scanRequested) label += captureFailed ? ' · R 재시도' : ' · R 재개';
  if (scanState.textContent !== label) scanState.textContent = label;
  const archived = isViewing() && stage?.mapView.archiveMode === 'A' ? stage.mapView.archivePoints : null;
  scanCount.textContent = archived
    ? `기록 A · 점 ${formatCount.format(archived.geometry.attributes.position.count)}`
    : `프레임 ${formatCount.format(scan.frames)} · 점 ${formatCount.format(points)}`;
  scanLimit.hidden = !map || points < map.capacity;
  previews.hidden = finished || scan.frames === 0 || !isViewing() || !!stages.current?.mapView.archivePoints;
  mapEmpty.hidden = points > 0;
  mapReset.disabled = scan.frames === 0;
}

function updateInterface() {
  const playing = isPlaying();
  const viewing = isViewing();
  const paused = session.mode === SessionMode.PAUSE;
  const error = session.mode === SessionMode.ERROR;
  const loading = session.mode === SessionMode.LOADING;
  viewport.classList.toggle('is-playing', playing);
  menu.hidden = playing || viewing || terminal.open;
  hud.hidden = !playing;
  reticle.hidden = !playing;
  scanHud.hidden = finished || !(viewing || playing);
  mapMenu.hidden = !viewing;
  endingTitle.hidden = !finished;
  mapBack.hidden = finished;
  mapReset.hidden = finished;
  mapReplay.hidden = !finished;
  const room = stages.current?.room;
  sound?.setAmbient(playing ? room?.art?.hum ?? 0 : 0);
  const mapView = stages.current?.mapView;
  archiveControls.hidden = !(viewing && mapView?.archivePoints && room?.observed);
  archiveLegend.hidden = mapView?.archiveMode !== 'compare';
  for (const button of archiveButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.archive === mapView?.archiveMode));
  }
  const orthographic = !!mapView?.viewerCamera.isOrthographicCamera;
  mapProjection.hidden = !mapView?.orthographicViewer || finished;
  mapProjection.textContent = orthographic ? '원근 보기' : '직교 보기';
  mapProjection.setAttribute('aria-pressed', String(orthographic));
  mapTop.hidden = !mapView?.topViewer || finished;
  mapTop.textContent = mapView?.topActive ? '자유 보기' : '상단 보기';
  mapTop.setAttribute('aria-pressed', String(!!mapView?.topActive));
  mapControlsHelp.textContent = mapView?.topActive ? '왼쪽부터 읽기' : '드래그 회전 · 휠 확대/축소';
  mapFront.hidden = !orthographic || hint < 2 || finished;
  switchViewHint.hidden = !!room?.digitalOnly;
  calibrationConfirm.hidden = !room?.calibration;
  calibrationConfirm.disabled = !(viewing && room?.observed && room.doorState === 'locked');
  restartButton.hidden = !paused;
  description.textContent = paused
    ? '걷기를 일시정지했습니다.'
    : '거실에서 스캔하고 실제로 복원된 표면을 확인하세요.';
  const stage = stages.current;
  if (stage?.room.title) description.textContent = stage.room.title;
  if (paused && stage?.room.doorState === 'unlocked') {
    description.textContent = '잠금이 풀렸습니다. 계속 걷기를 눌러 출구로 이동하세요.';
  }
  select.disabled = loading;
  for (const option of select.options) option.disabled = !(debugStages || stages.completed.has(option.value) || option.value === stages.continueId);
  if (stage?.room.title) select.value = stage.id;
  startButton.textContent = error ? '다시 불러오기' : (paused ? '계속 걷기' : '걷기 시작');
  if (stage?.room.title && session.mode === SessionMode.MENU && stages.completed.size) startButton.textContent = '계속하기';
  startButton.disabled = loading;
  mapOpen.disabled = !session.canStart;
  worldModeLabel.textContent = viewing ? 'Viewer' : (session.worldMode === WorldMode.DIGITAL ? 'Digital' : 'Reality');
  if (mapView) mapView.controls.enabled = viewing && !mapView.topActive;
  if (viewing && room?.archive) {
    objective.textContent = archiveControls.hidden ? room.instruction(hint)
      : '보관 기록 · 이동한 물체가 A에 있던 칸을 확인하세요.';
  }
  if (viewing && room?.topViewer) objective.textContent = room.instruction(hint);
  if (viewing && !finished && room?.orthographicViewer) {
    objective.textContent = hint === 0 ? '막대 ' + room.clueCount + '/10 · H 힌트' : room.instruction(hint);
  }
  updateScanHud();
}

function suspendPlay() {
  lockRequested = false;
  controller.stop();
  controller.update(0);
  scan.pause();
  scanner.reset();
  reticle.classList.remove('scanning');
  if (isLocked()) document.exitPointerLock();
}

function openViewer() {
  if (!session.canStart && !isPlaying()) return;
  const stage = stages.current;
  if (stage.room.archive?.changing) return;
  stage.mapView.viewerDirty = true;
  session.openViewer();
  suspendPlay();
  if (stage.room.digitalOnly) {
    displayCamera.updateMatrixWorld(true);
    stage.mapView.setMarker(displayCamera.matrixWorld.elements);
  }
  updateInterface();
  canvas.focus({ preventScroll: true });
}

function closeViewer() {
  if (finished || !isViewing()) return;
  session.closeViewer();
  updateInterface();
  startButton.focus({ preventScroll: true });
}

function resetMap() {
  scan.reset();
  scanner.reset();
  stages.current?.room.resetObservations?.();
  stages.current?.mapView.setArchiveMode('B');
  stages.current?.mapView.reset();
  preview.reset();
  captureFailed = false;
}

function toggleScan() {
  if (!isPlaying() || stages.current.room.archive?.changing) return;
  captureFailed = false;
  scanner.scanRequested = !scanner.scanRequested;
  if (!scanner.scanRequested) pauseCapture();
  updateScanHud();
}

async function recordArchive(stage) {
  const { room, mapView } = stage;
  const { archive } = room;
  if (!archive || archive.changing || archive.epoch !== 'A') return;
  if (!room.observed || !mapView.saveArchive()) {
    archive.blockedUntil = performance.now() + 1800;
    return;
  }

  archive.changing = true;
  pauseCapture();
  scanner.reset();
  sound?.play('move', null, 0.3);
  fade.classList.add('archive-shift');
  try {
    // Capture runs on this thread. Nothing can add to A while the scene changes.
    await new Promise(resolve => setTimeout(resolve, 460));
    if (stages.current !== stage) return;
    archive.moveObjects();
    renderer.shadowMap.needsUpdate = true;
    room.scene.updateMatrixWorld(true);
    resetMap();
  } finally {
    archive.changing = false;
    fade.classList.remove('archive-shift');
  }
}

function pauseCapture() {
  scan.pause();
  reticle.classList.remove('scanning');
}

function toggleInspect() {
  scanner.inspecting = !scanner.inspecting;
  if (scanner.inspecting) pauseCapture();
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
  if (finished || !session.canStart || restartDialog.open || lockRequested || isLocked() || document.hidden) return;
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
  if (session.mode === SessionMode.ERROR) location.reload();
  else startWalking();
});
canvas.addEventListener('click', () => {
  if (isPlaying()) toggleScan();
  else startWalking();
});
mapOpen.addEventListener('click', openViewer);
mapBack.addEventListener('click', closeViewer);
for (const button of archiveButtons) {
  button.addEventListener('click', () => {
    if (archiveControls.hidden) return;
    stages.current.mapView.setArchiveMode(button.dataset.archive);
    updateInterface();
  });
}
mapProjection.addEventListener('click', () => {
  const view = stages.current.mapView;
  view.setOrthographic(!view.viewerCamera.isOrthographicCamera);
  updateInterface();
  canvas.focus({ preventScroll: true });
});
mapTop.addEventListener('click', () => {
  const view = stages.current.mapView;
  view.setTop(!view.topActive);
  updateInterface();
  canvas.focus({ preventScroll: true });
});
mapFront.addEventListener('click', () => {
  stages.current.mapView.setOrthographic(true, true);
  canvas.focus({ preventScroll: true });
});
mapReplay.addEventListener('click', () => loadRoom(false, campaign[0]));
calibrationConfirm.addEventListener('click', () => {
  if (!isViewing() || !stages.current.room.confirmCalibration()) return;
  sound?.play('solved');
  closeViewer();
});
mapReset.addEventListener('click', () => {
  resetMap();
  updateInterface();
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
window.addEventListener('keydown', (event) => {
  if (restartDialog.open || terminal.open) return;
  if (event.code === 'Escape' && (isViewing() || session.mode === SessionMode.PLAY || lockRequested)) {
    event.preventDefault();
    if (event.repeat) return;
    if (isViewing()) closeViewer();
    else pauseWalking();
    return;
  }
  if ((isPlaying() || isViewing()) && event.code === 'KeyM' && !event.repeat) toggleMute();
  const lab = stages.current?.room;
  if (event.code === 'KeyH' && !event.repeat && (isPlaying() || (isViewing() && (lab?.orthographicViewer || lab?.topViewer || lab?.archive) && !finished))) {
    hint = (hint + 1) % (lab?.topViewer ? 4 : lab?.orthographicViewer ? 3 : 2);
    updateInterface();
    return;
  }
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
  if (event.code === 'KeyE' && !event.repeat && lab?.target && !lab.archive?.changing) {
    const target = lab.target(displayCamera, session.worldMode === WorldMode.DIGITAL);
    if (target === 'keypad') {
      session.mode = SessionMode.TERMINAL;
      suspendPlay();
      entry.value = '';
      reply.textContent = '';
      terminalPrompt.textContent = lab.terminalPrompt ?? '';
      terminalPrompt.hidden = !lab.terminalPrompt;
      terminal.showModal();
      updateInterface();
      entry.focus();
    } else if (target === 'archive') {
      void recordArchive(stages.current);
    } else if (target !== null && lab.activateSwitch(target)) {
      sound?.play(lab.doorState === 'unlocked' ? 'solved' : 'scan_clue');
    }

  } else if (MOVE_KEYS.has(event.code)) {
    event.preventDefault();
    controller.keys.add(event.code);
  } else if (FAST_KEYS.has(event.code)) {
    controller.keys.add(event.code);
  } else if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) controller.jump();
  } else if (event.code === 'KeyR' && !event.repeat) {
    toggleScan();
  } else if (event.code === 'KeyF' && !event.repeat) {
    toggleInspect();
  } else if (event.code === 'KeyQ' && !event.repeat && !lab?.digitalOnly) {
    session.toggleWorld();
    updateInterface();
  }
});
window.addEventListener('keyup', (event) => controller.keys.delete(event.code));
document.addEventListener('mousemove', (event) => {
  if (!isPlaying()) return;
  controller.look(event.movementX, event.movementY);
  scanner.look(event.movementX, event.movementY);
});
window.addEventListener('blur', pauseWalking);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseWalking();
});

async function loadRoom(restart = false, id = fixture ?? stages.continueId, next = false) {
  finished = false;
  hint = 0;
  nextBumpSoundAt = 0;
  objective.textContent = '';
  session.beginLoading();
  suspendPlay();
  captureFailed = false;
  preview.reset();
  sceneWarning.textContent = '';
  startStatus.textContent = '공간을 불러오는 중…';
  updateInterface();
  renderer.clear();

  try {
    const progress = (done, total) => {
      startStatus.textContent = `거실 재질과 가구를 불러오는 중… (${done}/${total})`;
    };
    const equipment = scanner.load().then(() => '', (error) => {
      console.error('Scanner loading failed:', error);
      return 'RS-01 장비 모델을 불러오지 못했습니다. R 키로 스캔할 수 있습니다.';
    });
    const [stage, equipmentWarning] = await Promise.all([
      next ? stages.nextStage(progress) : (restart ? stages.restartStage(progress) : stages.loadStage(id, progress)),
      equipment,
    ]);
    if (!stage) return;
    sceneWarning.textContent = [...stage.room.warnings, equipmentWarning].filter(Boolean).join(' ');
    // Allocate the point buffers and compile the viewer shaders during stage loading.
    stage.mapView.render(renderer);
    renderer.shadowMap.needsUpdate = true;
    if (stage.room.digitalOnly) stage.mapView.render(renderer, displayCamera);
    else renderer.render(stage.room.scene, displayCamera);
    startStatus.textContent = '';
    session.restart(stage.room.digitalOnly);
  } catch (error) {
    console.error('Stage loading failed:', error);
    startStatus.textContent = `공간을 불러오지 못했습니다. ${error.message || error}`;
    session.failLoading();
  }
  updateInterface();
}

function captureFrame(stage) {
  try {
    // Both cameras use the controller's pose; the sensor retains its own projection and depth range.
    sensorCamera.position.copy(displayCamera.position);
    sensorCamera.quaternion.copy(displayCamera.quaternion);
    const priorClues = stage.room.clueCount;
    const result = scan.update(performance.now(), stage.room.scene, sensorCamera, controller.root);
    if (!result) return;
    if (result.range) scanner.signalCapture();
    if (stage.room.clueCount > priorClues) sound?.play('scan_clue');
    stage.mapView.addFrame(result.frame, result.range);
    preview.update(result.frame);
    updateScanHud();
  } catch (error) {
    console.error('RGB-D capture failed:', error);
    scanner.scanRequested = false;
    pauseCapture();
    captureFailed = true;
    updateScanHud();
  }
}

async function exitLab(stage) {
  session.beginLoading();
  suspendPlay();
  fade.classList.add('active');
  stages.completeStage(debugStages);
  updateInterface();
  await new Promise(resolve => setTimeout(resolve, 210));
  if (stage.id === campaign.at(-1) || !campaign.includes(stage.id)) {
    finished = true;
    endingTitle.textContent = campaign.includes(stage.id) ? '시설 탈출 완료 · 마지막 복원 기록' : '실험실 완료 · 마지막 복원 기록';
    objective.textContent = '';
    session.restart();
    stage.mapView.setArchiveMode('B');
    stage.mapView.viewerDirty = true;
    updateInterface();
    mapReplay.focus();
  } else await loadRoom(false, undefined, true);
  fade.classList.remove('active');
}

let previousTime;
renderer.setAnimationLoop((time) => {
  const dt = previousTime === undefined ? 0 : (time - previousTime) / 1000;
  previousTime = time;
  const stage = stages.current;
  if (!stage) return;
  const reducedMotion = motionPreference.matches || !headBob.checked;
  if (isViewing()) {
    stage.mapView.render(renderer, undefined, time, reducedMotion);
    return;
  }
  const playing = isPlaying();
  if (playing) {
    controller.bobEnabled = !reducedMotion;
    const stepped = controller.update(dt);
    if (stage.room.title) {
      const room = stage.room;
      const priorDoor = room.doorState;
      if (room.advance(dt, controller.root)) { void exitLab(stage); return; }
      if (priorDoor !== room.doorState) {
        if (room.doorState === 'opening') sound?.play('door_slide', room.doorPosition);
        if (room.doorState === 'open') sound?.play('door_latch', room.doorPosition);
      }
      const target = room.target(displayCamera, session.worldMode === WorldMode.DIGITAL);
      let action = room.instruction(hint);
      if (room.archive?.changing) {
        action = '기록 A 저장 중 · 물체를 이동하고 있습니다.';
      } else if (target === 'archive') {
        action = time < (room.archive.blockedUntil ?? 0) ? '선반 아홉 칸을 먼저 스캔하세요.' : 'E · 기록 A 저장';
      } else if (target === 'keypad') {
        action = 'E · 단말기 사용';
      } else if (target !== null) {
        action = 'E · 전원 스위치 켜기';
      }
      if (room.digitalOnly && controller.bumped && time >= nextBumpSoundAt) {
        nextBumpSoundAt = time + 650;
        sound?.play('move', null, 0.11);
      }
      const text = room.title + ' · ' + action;
      if (objective.textContent !== text) objective.textContent = text;
    }
    sound?.setListener(displayCamera.position, displayCamera.quaternion);
    if (stepped) sound?.play(stage.room.art?.footsteps ?? 'step_hard', controller.root, FOOTSTEP_VOLUME);
    scanner.update(dt, controller, reducedMotion);
    if (scanner.captureRequested && scan.state !== 'scanning') {
      scan.start();
      sound?.play('scan_start');
      reticle.classList.add('scanning');
      updateScanHud();
    }
    if (scan.state === 'scanning') captureFrame(stage);
  }
  if (stage.room.digitalOnly || session.worldMode === WorldMode.DIGITAL) stage.mapView.render(renderer, displayCamera, time, reducedMotion);
  else renderer.render(stage.room.scene, displayCamera);
  if (playing) {
    scanner.updateScreen(time, { stageId: stage.id, clueCount: stage.room.clueCount, clueTotal: stage.room.clueTotal, status: scanner.status(scan.state, captureFailed), points: stage.map.size });
    scanner.render(renderer);
  }
});

await loadRoom();
