import * as THREE from 'three';
import {
  CAMERA_NEAR, CAMERA_VFOV, DEVICE_PIXEL_RATIO, DISPLAY_CAMERA_FAR, DISPLAY_HEIGHT, DISPLAY_WIDTH,
  FOOTSTEP_VOLUME, MOUSE_SENSITIVITY, SENSOR_CAMERA_FAR, SENSOR_VFOV, SENSOR_HEIGHT, SENSOR_WIDTH,
} from './config.js?v=wide';
import { AdaptiveResolution } from './adaptive-resolution.js';
import { MOVE_KEYS, WalkingController } from './controller.js?v=collapse';
// import { FAST_KEYS } from './controller.js?v=collapse';
import { GameSession, SessionMode, WorldMode } from './game.js?v=p1';
import { createIndoorScene, createTestScene } from './indoor.js';
import { ScanSession } from './scan.js?v=wide';
import { ScannerViewmodel } from './scanner-viewmodel.js?v=collapse';
import { SensorPreview } from './sensor-preview.js';
import { RgbdSensor } from './sensor.js?v=g8';
import { Sound } from './sound.js?v=training-restored';
import { applyLabEnvironment, DISPLAY_ONLY_LAYER, SENSOR_ONLY_LAYER } from './lab-art.js?v=training-restored';
import { LiveScan, SCAN_WINDOW } from './live-scan.js';
import { createLab, labs } from './labs.js?v=perspective-controls';
import { ORIENTATION } from './orientation.js?v=training-restored';
import { StageManager } from './stage-manager.js?v=forced-perspective';

const viewport = document.getElementById('viewport');
const menu = document.getElementById('walk-menu');
const hud = document.getElementById('walk-hud');
const titleScreen = document.getElementById('title-screen');
const stageScreen = document.getElementById('stage-screen');
const pauseMenu = document.getElementById('pause-menu');
const newGameButton = document.getElementById('new-game');
const continueButton = document.getElementById('continue-game');
const stageChoice = document.getElementById('stage-choice');
const stageEnter = document.getElementById('stage-enter');
const trainingEntry = document.getElementById('training-entry');
const titleSettings = document.getElementById('title-settings');
const campaignStatus = document.getElementById('campaign-status');
const newGameDialog = document.getElementById('new-game-dialog');
const settingsDialog = document.getElementById('settings-dialog');
const controlsDialog = document.getElementById('controls-dialog');
const description = document.getElementById('walk-description');
const startButton = document.getElementById('walk-start');
const startStatus = document.getElementById('start-status');
const sceneWarning = document.getElementById('scene-warning');
const audioStatus = document.getElementById('audio-status');
const headBob = document.getElementById('head-bob');
const sensitivityInput = document.getElementById('sensitivity');
const volumeInput = document.getElementById('master-volume');
const muteInput = document.getElementById('mute');
const sensitivityValue = document.getElementById('sensitivity-value');
const volumeValue = document.getElementById('volume-value');
const reticle = document.getElementById('reticle');
const missionNote = document.getElementById('mission-note');
const missionTitle = document.getElementById('mission-title');
const interaction = document.getElementById('interaction-prompt');
const interactionLabel = interaction.querySelector('span');
const interactionKey = interaction.querySelector('kbd');
const liveSignal = document.getElementById('live-signal');
const scanHud = document.getElementById('scan-hud');
const worldModeLabel = document.getElementById('world-mode');
const scanState = document.getElementById('scan-state');
const scanCount = document.getElementById('scan-count');
const scanLimit = document.getElementById('scan-limit');
const mapMenu = document.getElementById('map-menu');
const mapEmpty = document.getElementById('map-empty');
const mapOpen = document.getElementById('map-open');
const viewerKeyHint = document.querySelector('#viewer-key-hint');
const switchViewHint = document.querySelector('#switch-view-hint');
const mapProjection = document.querySelector('#map-projection');
const mapTop = document.querySelector('#map-top');
const mapControlsHelp = document.querySelector('#map-controls-help');
const recordControls = document.querySelector('#map-record-controls');
const recordSelect = document.querySelector('#map-record-target');
const sectionControls = document.querySelector('#map-section-controls');
const sectionSelect = document.querySelector('#map-section');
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
const resolution = new AdaptiveResolution(renderer);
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
const titleCamera = displayCamera.clone();
titleCamera.position.set(3.4, 1.75, 3.8);
titleCamera.lookAt(-2.15, 1.24, 0.25);
const sensorCamera = new THREE.PerspectiveCamera(
  SENSOR_VFOV, SENSOR_WIDTH / SENSOR_HEIGHT, CAMERA_NEAR, SENSOR_CAMERA_FAR,
);
sensorCamera.layers.enable(SENSOR_ONLY_LAYER);
viewport.style.setProperty('--scan-window', (SCAN_WINDOW * 100) + '%');
let liveScan;
const testScene = new URLSearchParams(location.search).get('testScene') === '1';
const params = new URLSearchParams(location.search);
const fixture = testScene ? 'living-room-test' : params.get('scene') === 'living-room' ? 'living-room' : null;
const debugStages = params.get('debug') === '1';
const stageList = document.querySelector('#stage-select');
const terminal = document.querySelector('#terminal');
const entry = document.querySelector('#entry-code');
const reply = document.querySelector('#reply');
const terminalPrompt = document.querySelector('#terminal-prompt');
const objective = document.querySelector('#objective');
const fade = document.querySelector('#fade');
let hint = 0;
let feedbackUntil = 0;
let puzzleFeedback = '';
let nextBumpSoundAt = 0;
let finished = false;
let directoryOpen = false;
let selectedStage;
let objectiveUntil = 0;
let orientationFromCampaign = false;
const controller = new WalkingController(displayCamera, [], { x: 0, z: 0, yaw: 0 });
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');

const scan = new ScanSession(new RgbdSensor(renderer), () => isPlaying());
const scanner = new ScannerViewmodel();
const preview = new SensorPreview(document.getElementById('rgb-preview'), document.getElementById('depth-preview'));
const scanLabels = { idle: '스캔 대기', scanning: '스캔 중', paused: '스캔 일시정지' };
const formatCount = new Intl.NumberFormat('ko-KR');
let captureFailed = false;
let latestPreviewFrame = null;
let redrawWorld = true;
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
  sound.load([
    'step_resilient', 'move', 'select', 'bump', 'equip', 'scan_start', 'scan_stop', 'scan_clue',
    'solved', 'denied', 'dial', 'relay', 'door_slide', 'door_latch',
  ]).catch((error) => {
    if (sound.buffers.step_resilient) console.warn('Scanner audio unavailable:', error);
    else audioFailed(error);
  });
} catch (error) {
  audioFailed(error);
}

const campaign = ['calibration', 'dark', 'occlusion', 'perspective', 'section'];
const labEntries = [ORIENTATION, ...labs];
const stages = new StageManager({
  canvas, controller, scan, sound,
  sequence: campaign,
  levels: {
    ...Object.fromEntries(labEntries.map(lab => [lab.id, async () => {
      let pickup;
      if (lab === ORIENTATION) {
        try {
          await scanner.load();
          pickup = scanner.createPickupModel();
        } catch (error) { console.warn('Training scanner model unavailable:', error); }
      }
      const room = createLab(lab, pickup);
      if (lab === ORIENTATION && !pickup) room.warnings.push('RS-01 받침대에 임시 장비 표시를 사용합니다.');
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

const levelDescriptions = {
  orientation: '이동, 스캐너 사용, 복원 보기와 장치 조작을 익힙니다.',
  calibration: '세 모듈의 방향 기록을 복원해 상대 회전을 해석하고 중앙 콘솔에서 검증합니다.',
  dark: '스캐너가 비추는 표면을 따라 어두운 실험실을 탐색합니다.',
  occlusion: '무너진 통로의 발판을 복원해 출구까지 건넙니다.',
  perspective: '원근감을 이용해 광학 장치를 조립합니다.',
  section: '높이별 단면을 비교해 이어진 관로를 찾습니다.',
};
const stageButtons = new Map();
const stageNumber = id => String(campaign.indexOf(id) + 1).padStart(2, '0');
const canEnterStage = id => id === ORIENTATION.id || debugStages || stages.completed.has(id)
  || (stages.hasProgress && id === stages.continueId);
for (const lab of labEntries) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.stage = lab.id;
  const number = document.createElement('span');
  number.className = 'stage-index';
  number.textContent = stageNumber(lab.id);
  const name = document.createElement('span');
  name.textContent = lab.title;
  const status = document.createElement('small');
  button.append(number, name, status);
  button.addEventListener('click', () => {
    selectedStage = lab.id;
    menuClick();
    updateStageDirectory();
  });
  stageList.append(button);
  stageButtons.set(lab.id, { button, status });
}

function updateStageDirectory() {
  selectedStage ??= canEnterStage(stages.continueId) ? stages.continueId : ORIENTATION.id;
  for (const [id, { button, status }] of stageButtons) {
    button.disabled = !canEnterStage(id);
    button.setAttribute('aria-pressed', String(id === selectedStage));
    const completed = id === ORIENTATION.id ? stages.orientationCompleted : stages.completed.has(id);
    status.textContent = completed ? '완료' : button.disabled ? '잠김' : '';
  }
  const lab = labEntries.find(item => item.id === selectedStage);
  document.getElementById('stage-name').textContent = lab.title;
  document.getElementById('stage-description').textContent = levelDescriptions[lab.id];
  stageEnter.disabled = !canEnterStage(lab.id);
}

const SETTINGS_KEY = 'reconlab.settings.v1';
let savedSettings;
try { savedSettings = JSON.parse(localStorage.getItem(SETTINGS_KEY)); } catch { /* Storage is optional. */ }
function readSlider(value, fallback, min, max) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}
sensitivityInput.value = readSlider(savedSettings?.sensitivity, 100, 40, 200);
volumeInput.value = readSlider(savedSettings?.volume, 100, 0, 100);
muteInput.checked = savedSettings?.muted === true;
headBob.checked = savedSettings?.motion !== false;

function applySettings(persist = false) {
  const sensitivity = sensitivityInput.valueAsNumber;
  const volume = volumeInput.valueAsNumber;
  const muted = muteInput.checked;
  sensitivityValue.textContent = sensitivity + '%';
  volumeValue.textContent = volume + '%';
  controller.sensitivity = MOUSE_SENSITIVITY * sensitivity / 100;
  sound?.setVolume(volume / 100, muted);
  if (!audioUnavailable) audioStatus.textContent = muted ? '음소거' : '';
  if (persist) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sensitivity, volume, muted, motion: headBob.checked })); }
    catch { /* Settings still apply for this session. */ }
  }
}
applySettings();
for (const input of [sensitivityInput, volumeInput, muteInput, headBob]) {
  input.addEventListener('input', () => applySettings(true));
}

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
const hasEquipment = (room = stages.current?.room) => !!room && room.tutorial?.equipped !== false;
const canViewRoom = room => !!room && !room.liveScan && (!room.tutorial || (room.observed && room.tutorial.sawDigital));

function updateScanHud() {
  const stage = stages.current;
  const map = stage?.map;
  const points = map?.size ?? 0;
  let label = captureFailed ? '스캔 오류' : scanLabels[scan.state];
  if (scanner.inspecting) label = scan.state === 'paused' ? '장비 확인 · 스캔 일시정지' : '장비 확인';
  else if (scanner.status(scan.state, captureFailed) === 'raising') label = '스캔 준비 중';
  else if (isPlaying() && scan.state === 'paused' && !scanner.scanRequested) label += captureFailed ? ' · R 재시도' : ' · R 재개';
  if (scanState.textContent !== label) scanState.textContent = label;
  scanCount.textContent = stage?.room.liveScan ? '실시간 · ' + SENSOR_CAMERA_FAR + 'm'
    : `프레임 ${formatCount.format(scan.frames)} · 점 ${formatCount.format(points)}`;
  scanLimit.hidden = !map?.everFull;
  previews.hidden = finished || !latestPreviewFrame || !isViewing();
  mapEmpty.hidden = points > 0;
  mapReset.disabled = scan.frames === 0 && points === 0;
}

function updateInterface() {
  redrawWorld = true;
  const playing = isPlaying();
  const viewing = isViewing();
  const paused = session.mode === SessionMode.PAUSE;
  const ready = session.mode === SessionMode.READY;
  const error = session.mode === SessionMode.ERROR;
  const loading = session.mode === SessionMode.LOADING;
  const title = !fixture && (session.mode === SessionMode.MENU || loading || error);
  const choosing = title && !loading && !error && directoryOpen;
  viewport.classList.toggle('is-playing', playing);
  menu.hidden = playing || viewing || terminal.open;
  menu.classList.toggle('is-paused', paused || ready);
  titleScreen.hidden = !title || choosing;
  stageScreen.hidden = !choosing;
  pauseMenu.hidden = !(paused || ready || (fixture && (error || loading)));
  newGameButton.disabled = loading || error;
  continueButton.disabled = loading || error || !stages.hasProgress || stages.campaignComplete;
  stageChoice.disabled = loading || error;
  trainingEntry.disabled = loading || error;
  titleSettings.disabled = loading;
  document.getElementById('menu-load-retry').hidden = !error;
  campaignStatus.hidden = !stages.campaignComplete;
  campaignStatus.textContent = '캠페인 완료 · 실험실 선택에서 다시 입장할 수 있습니다.';
  if (choosing) updateStageDirectory();
  hud.hidden = !playing;
  missionNote.hidden = finished || !(viewing || playing);
  missionNote.classList.toggle('in-viewer', viewing);
  if (viewing) objective.hidden = false;
  reticle.hidden = !playing;
  scanHud.hidden = !debugStages || finished || !(viewing || playing);
  mapMenu.hidden = !viewing;
  endingTitle.hidden = !finished;
  mapBack.hidden = finished;
  mapReset.hidden = finished;
  mapReplay.hidden = !finished;
  const stage = stages.current;
  const room = stage?.room;
  sound?.setAmbient(playing ? room?.art?.hum ?? 0 : 0);
  const mapView = stage?.mapView;
  const records = viewing && !finished ? room?.scannedRecords : undefined;
  recordControls.hidden = !records;
  if (records) {
    for (const option of recordSelect.options) {
      option.disabled = !!option.value && !records.some(record => record.id === option.value);
    }
    recordSelect.value = mapView.recordFocus ?? '';
  }
  sectionControls.hidden = !(viewing && room?.sectionLayers);
  if (!sectionControls.hidden) {
    const selected = mapView.section?.id ?? '';
    if (!sectionSelect.options.length) {
      sectionSelect.add(new Option('전체 높이', ''));
      for (const section of room.sectionLayers) sectionSelect.add(new Option(section.label, section.id));
    }
    sectionSelect.value = selected;
  }
  const orthographic = !!mapView?.viewerCamera.isOrthographicCamera;
  mapProjection.hidden = !mapView?.orthographicViewer || finished;
  mapProjection.textContent = orthographic ? '원근 보기' : '직교 보기';
  mapProjection.setAttribute('aria-pressed', String(orthographic));
  mapTop.hidden = !mapView?.topViewer || finished;
  mapTop.textContent = mapView?.topActive ? '자유 보기' : '상단 보기';
  mapTop.setAttribute('aria-pressed', String(!!mapView?.topActive));
  mapControlsHelp.textContent = mapView?.topActive
    ? (room?.sectionLayers ? '클릭해서 관로 표시' : '상단 보기')
    : stage?.id === 'occlusion' ? '드래그 회전 · 우클릭 드래그 이동 · 휠 확대/축소' : '드래그 회전 · 휠 확대/축소';
  switchViewHint.hidden = !!room?.digitalOnly;
  document.querySelector('#switch-view-key').hidden = switchViewHint.hidden;
  viewerKeyHint.hidden = !!room?.liveScan;
  document.querySelector('#viewer-key').hidden = viewerKeyHint.hidden;
  restartButton.hidden = !paused;
  const name = stage?.room.title ?? (fixture ? '거실 복원 실험' : '');
  const stageTitle = stage?.room.title ? `${stageNumber(stage.id)} ${name}` : name;
  document.getElementById('pause-title').textContent = paused ? '일시정지' : stageTitle;
  description.textContent = paused ? stageTitle : '';
  description.hidden = !paused;
  missionTitle.textContent = stageTitle;
  missionTitle.hidden = viewing || !name;
  startButton.textContent = error ? '다시 불러오기' : (paused ? '플레이 계속' : '플레이 시작');
  startButton.disabled = loading;
  mapOpen.hidden = !(paused || (ready && fixture)) || !canViewRoom(room);
  mapOpen.disabled = !session.canStart || !canViewRoom(room);
  document.getElementById('return-title').hidden = !!fixture;
  worldModeLabel.textContent = viewing ? 'Viewer' : (session.worldMode === WorldMode.DIGITAL ? 'Digital' : 'Reality');
  if (mapView) mapView.controls.enabled = viewing && !mapView.topActive;
  if (viewing && room?.tutorial && !finished) objective.textContent = room.tutorial.viewerInstruction();
  if (viewing && !finished && stage?.id === 'calibration') {
    objective.textContent = records?.length && !hint ? '복원 기록을 확인할 수 있습니다.' : room.instruction(hint);
  }
  if (viewing && room?.topViewer && !finished) objective.textContent = room.instruction(hint);
  if (viewing && room?.carryRig && !finished) objective.textContent = room.instruction(hint);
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
  if (!canViewRoom(stage?.room)) return;
  stage.mapView.viewerDirty = true;
  if (latestPreviewFrame) preview.update(latestPreviewFrame);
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
  trainingDrag = null;
  const room = stages.current?.room;
  if (room?.tutorial && canViewRoom(room)) room.tutorial.returnFromViewer();
  session.closeViewer();
  updateInterface();
  startButton.focus({ preventScroll: true });
}

function resetMap() {
  scan.reset();
  scanner.reset();
  stages.current?.room.resetObservations?.();
  if (stages.current?.room.tutorial) session.worldMode = WorldMode.REALITY;
  if (stages.current?.mapView?.recordFocus) stages.current.mapView.focusRecord(null);
  stages.current?.mapView?.setSection(null);
  if (stages.current?.room.sectionLayers) sectionSelect.value = '';
  stages.current?.mapView?.reset();
  latestPreviewFrame = null;
  preview.reset();
  captureFailed = false;
}

function toggleScan() {
  if (!isPlaying() || !hasEquipment()) return;
  captureFailed = false;
  scanner.scanRequested = !scanner.scanRequested;
  if (!scanner.scanRequested) {
    pauseCapture();
    sound?.play('scan_stop');
  }
  updateScanHud();
}

function pauseCapture() {
  scan.pause();
  reticle.classList.remove('scanning');
}

function toggleInspect() {
  if (!hasEquipment()) return;
  scanner.inspecting = !scanner.inspecting;
  if (scanner.inspecting) pauseCapture();
  updateScanHud();
}

function interactionTarget(room) {
  if (scanner.inspecting && room.signalRouting?.canReset) return 'signal-reset';
  if (room.carryRig?.active) return session.worldMode === WorldMode.REALITY ? 'perspective-mount' : null;
  return room.target(displayCamera, session.worldMode === WorldMode.DIGITAL, scan.state === 'scanning');
}

function toggleMute() {
  if (!sound || audioUnavailable) return;
  muteInput.checked = !muteInput.checked;
  applySettings(true);
}

function lockFailed(error) {
  lockRequested = false;
  if (!session.canStart) return;
  if (session.mode === SessionMode.MENU) {
    session.mode = SessionMode.READY;
    updateInterface();
    startButton.focus({ preventScroll: true });
  }
  const detail = error?.message ? ` (${error.message})` : '';
  startStatus.textContent = `마우스를 잠글 수 없습니다. 잠시 뒤 다시 시도해 주세요.${detail}`;
}

function startWalking() {
  if (finished || !session.canStart || document.querySelector('dialog[open]') || lockRequested || isLocked() || document.hidden) return;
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
  objectiveUntil = performance.now() + 8000;
  canvas.focus({ preventScroll: true });
  updateInterface();
});

startButton.addEventListener('click', () => {
  if (session.mode === SessionMode.ERROR) location.reload();
  else startWalking();
});

function menuClick() {
  if (!sound || audioUnavailable) return;
  Promise.resolve(sound.resume()).then(() => sound.play('move', null, 0.45)).catch(audioFailed);
}

function enterStage(id, afterConfirmation = false) {
  directoryOpen = false;
  menuClick();
  if (stages.current?.id === id && session.mode === SessionMode.MENU) {
    if (afterConfirmation) session.mode = SessionMode.READY;
    updateInterface();
    if (afterConfirmation) startButton.focus({ preventScroll: true });
    else startWalking();
  } else {
    void loadRoom(false, id);
  }
}

function startNewCampaign(skipTraining = false) {
  if (!debugStages && stages.completed.size) stages.resetProgress();
  orientationFromCampaign = !skipTraining;
  enterStage(skipTraining ? campaign[0] : ORIENTATION.id, true);
}

newGameButton.addEventListener('click', () => {
  const restoring = !debugStages && stages.completed.size > 0;
  if (!restoring && !stages.orientationCompleted) {
    startNewCampaign();
    return;
  }
  const detail = document.getElementById('new-game-detail');
  detail.textContent = restoring ? '현재 캠페인의 실험실 완료 기록이 초기화됩니다.' : '완료한 훈련을 다시 하거나 첫 실험실로 바로 입장할 수 있습니다.';
  newGameDialog.querySelector('[value="skip"]').hidden = !stages.orientationCompleted;
  newGameDialog.querySelector('[value="new"]').textContent = stages.orientationCompleted ? '훈련부터 시작' : '새 게임';
  menuClick();
  newGameDialog.showModal();
});
newGameDialog.querySelector('form').addEventListener('submit', (event) => {
  const choice = event.submitter?.value;
  if (choice !== 'new' && !(choice === 'skip' && stages.orientationCompleted)) return;
  event.preventDefault();
  newGameDialog.close();
  startNewCampaign(choice === 'skip');
});
trainingEntry.addEventListener('click', () => {
  orientationFromCampaign = false;
  enterStage(ORIENTATION.id);
});
continueButton.addEventListener('click', () => enterStage(stages.continueId));
stageChoice.addEventListener('click', () => {
  selectedStage = canEnterStage(stages.continueId) ? stages.continueId : ORIENTATION.id;
  directoryOpen = true;
  menuClick();
  updateInterface();
  stageButtons.get(selectedStage).button.focus();
});
function closeStageDirectory() {
  directoryOpen = false;
  menuClick();
  updateInterface();
  stageChoice.focus();
}
document.getElementById('stage-back').addEventListener('click', closeStageDirectory);
stageEnter.addEventListener('click', () => {
  if (!canEnterStage(selectedStage)) return;
  orientationFromCampaign = false;
  enterStage(selectedStage);
});
for (const [id, dialog] of [['title-settings', settingsDialog], ['pause-settings', settingsDialog], ['controls-open', controlsDialog]]) {
  document.getElementById(id).addEventListener('click', () => {
    menuClick();
    dialog.showModal();
  });
}
document.getElementById('return-title').addEventListener('click', () => {
  orientationFromCampaign = false;
  menuClick();
  void loadRoom(false, campaign[0], false, SessionMode.MENU);
});
document.getElementById('menu-load-retry').addEventListener('click', () => location.reload());

let tracePointer;
let trainingDrag;
canvas.addEventListener('pointerdown', event => {
  tracePointer = [event.clientX, event.clientY];
  const stage = stages.current;
  if (!event.isTrusted || event.button !== 0 || !isViewing() || !stage?.room.tutorial || !canViewRoom(stage.room)) return;
  const controls = stage.mapView.controls;
  trainingDrag = {
    stage, pointerId: event.pointerId, x: event.clientX, y: event.clientY,
    azimuth: controls.getAzimuthalAngle(), polar: controls.getPolarAngle(),
  };
});
canvas.addEventListener('pointerup', event => {
  const drag = trainingDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  trainingDrag = null;
  if (!event.isTrusted || !isViewing() || stages.current !== drag.stage || !canViewRoom(drag.stage.room)
    || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
  const controls = drag.stage.mapView.controls;
  if (Math.abs(controls.getAzimuthalAngle() - drag.azimuth) + Math.abs(controls.getPolarAngle() - drag.polar) < 0.025) return;
  drag.stage.room.tutorial.recordOrbit();
  updateInterface();
});
canvas.addEventListener('pointercancel', () => { trainingDrag = null; });
canvas.addEventListener('wheel', event => {
  const stage = stages.current;
  if (!event.isTrusted || !event.deltaY || !isViewing() || !stage?.room.tutorial || !canViewRoom(stage.room)) return;
  const distance = stage.mapView.controls.getDistance();
  requestAnimationFrame(() => {
    if (stages.current !== stage || !isViewing() || !canViewRoom(stage.room)
      || Math.abs(stage.mapView.controls.getDistance() - distance) < 0.001) return;
    stage.room.tutorial.recordZoom();
    updateInterface();
  });
}, { capture: true, passive: true });
canvas.addEventListener('wheel', event => {
  const rig = stages.current?.room.carryRig;
  if (!isPlaying() || session.worldMode !== WorldMode.REALITY || !rig?.active) return;
  event.preventDefault();
  const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 120 : 1);
  rig.changeDistance(pixels);
}, { passive: false });
canvas.addEventListener('click', event => {
  if (isViewing()) {
    const stage = stages.current;
    const view = stage.mapView;
    if (finished || !stage.room.sectionLayers || !view.topActive || !view.section) return;
    if (!tracePointer || Math.hypot(event.clientX - tracePointer[0], event.clientY - tracePointer[1]) > 5) return;
    const bounds = canvas.getBoundingClientRect();
    const point = view.sectionPoint(2 * (event.clientX - bounds.left) / bounds.width - 1,
      1 - 2 * (event.clientY - bounds.top) / bounds.height);
    const result = stage.room.traceSection(view.section.id, point.x, point.z);
    objective.textContent = result.message;
    if (result.marks) view.setSectionTrace(result.marks);
  } else if (isPlaying()) toggleScan();
  else if (session.mode === SessionMode.READY || session.mode === SessionMode.PAUSE) startWalking();
});
mapOpen.addEventListener('click', openViewer);
mapBack.addEventListener('click', closeViewer);
recordSelect.addEventListener('change', () => {
  const stage = stages.current;
  if (!isViewing() || !stage.room.scannedRecords) return;
  const record = stage.room.scannedRecords.find(item => item.id === recordSelect.value);
  stage.mapView.focusRecord(record);
  updateInterface();
  canvas.focus({ preventScroll: true });
});
sectionSelect.addEventListener('change', () => {
  const stage = stages.current;
  stage.room.resetSectionTrace();
  stage.mapView.setSection(stage.room.sectionLayers.find(section => section.id === sectionSelect.value) ?? null);
  canvas.focus({ preventScroll: true });
});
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
mapReplay.addEventListener('click', () => loadRoom(false, campaign[0]));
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
  if (document.querySelector('dialog[open]')) return;
  if (event.code === 'Escape' && directoryOpen && session.mode === SessionMode.MENU) {
    event.preventDefault();
    closeStageDirectory();
    return;
  }
  if (event.code === 'Escape' && (isViewing() || session.mode === SessionMode.PLAY || lockRequested)) {
    event.preventDefault();
    if (event.repeat) return;
    if (isViewing()) closeViewer();
    else pauseWalking();
    return;
  }
  if ((isPlaying() || isViewing()) && event.code === 'KeyM' && !event.repeat) toggleMute();
  const lab = stages.current?.room;
  if (event.code === 'KeyH' && !event.repeat && (isPlaying() || (isViewing()
    && (lab?.tutorial || stages.current?.id === 'calibration' || lab?.orthographicViewer || lab?.topViewer) && !finished))) {
    hint = hint ? 0 : 1;
    objectiveUntil = performance.now() + 10000;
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
  if (event.code === 'KeyE' && !event.repeat && lab?.target) {
    const target = interactionTarget(lab);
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
    } else if (target === 'signal-reset') {
      lab.resetSignal();
      puzzleFeedback = '초기 신호 ○로 돌아왔습니다. F를 눌러 탐색을 계속하세요.';
      feedbackUntil = performance.now() + 2200;
      sound?.play('select');
    } else if (typeof target === 'number') {
      const position = lab.activateSwitch(target);
      if (position) {
        puzzleFeedback = '';
        sound?.play('relay', position);
        if (lab.signalRouting.deadEnd) sound?.play('denied');
        else if (lab.signalRouting.reachedTarget) sound?.play('solved');
      } else {
        puzzleFeedback = '이 릴레이의 입력 기호가 현재 신호와 다릅니다.';
        feedbackUntil = performance.now() + 1800;
        sound?.play('denied');
      }
    } else if (target !== null) {
      const message = lab.use(target, event.shiftKey ? -1 : 1);
      puzzleFeedback = message;
      feedbackUntil = performance.now() + (target === 'perspective-mount' ? 3200 : 1800);
      if (!message && target === 'training-pickup') {
        scanner.equip();
        renderer.shadowMap.needsUpdate = true;
        sound?.play('equip');
      } else if (!message && isDialAction(target)) {
        sound?.play('dial');
      } else if (!message && target === 'perspective-mount' && lab.doorState === 'locked') {
        sound?.play('door_latch');
      } else {
        sound?.play(message ? 'denied' : lab.doorState === 'unlocked' ? 'solved' : 'scan_clue');
      }
    }

  } else if (MOVE_KEYS.has(event.code)) {
    event.preventDefault();
    controller.keys.add(event.code);
  // } else if (FAST_KEYS.has(event.code)) {
  //   controller.keys.add(event.code);
  } else if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat && lab?.allowJump !== false) controller.jump();
  } else if (lab?.carryRig?.active && !event.repeat && event.code === 'KeyT' && session.worldMode === WorldMode.REALITY) {
    lab.carryRig.turn();
    sound?.play('dial');
  } else if (lab?.carryRig?.active && !event.repeat && event.code === 'KeyX') {
    lab.carryRig.cancel();
    sound?.play('select');
  } else if (event.code === 'KeyR' && !event.repeat) {
    toggleScan();
  } else if (event.code === 'KeyF' && !event.repeat) {
    toggleInspect();
  } else if (event.code === 'KeyQ' && !event.repeat && !lab?.digitalOnly) {
    if (lab?.tutorial && !lab.observed) return;
    session.toggleWorld();
    lab?.tutorial?.setDigital(session.worldMode === WorldMode.DIGITAL);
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

async function loadRoom(restart = false, id = fixture ?? stages.continueId, next = false, arrival = SessionMode.READY) {
  finished = false;
  directoryOpen = false;
  trainingDrag = null;
  hint = 0;
  feedbackUntil = 0;
  sectionSelect.replaceChildren();
  nextBumpSoundAt = 0;
  objective.textContent = '';
  session.beginLoading();
  suspendPlay();
  captureFailed = false;
  latestPreviewFrame = null;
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
    stage.mapView?.render(renderer);
    renderer.shadowMap.needsUpdate = true;
    if (stage.room.digitalOnly) stage.mapView.render(renderer, displayCamera);
    else renderer.render(stage.room.scene, displayCamera);
    startStatus.textContent = '';
    session.restart(stage.room.digitalOnly, arrival);
  } catch (error) {
    console.error('Stage loading failed:', error);
    startStatus.textContent = `공간을 불러오지 못했습니다. ${error.message || error}`;
    session.failLoading();
  }
  updateInterface();
  if (session.mode === SessionMode.READY) startButton.focus({ preventScroll: true });
}

function captureFrame(stage) {
  if (scan.pending) return;
  sensorCamera.position.copy(displayCamera.position);
  sensorCamera.quaternion.copy(displayCamera.quaternion);
  const priorClues = stage.room.clueCount;
  const pending = scan.update(performance.now(), stage.room.scene, sensorCamera, controller.root);
  pending?.then(result => {
    if (!result || stages.current !== stage || !scan.isCurrent(result.frame)) return;
    if (result.hasPoints || stage.room.liveScan) scanner.signalCapture();
    if (stage.room.clueCount > priorClues) sound?.play('scan_clue');
    if (!stage.room.liveScan) {
      stage.mapView.addFrame(result.frame);
      latestPreviewFrame = result.frame;
    }
    updateScanHud();
  }).catch(error => {
    if (stages.current !== stage || !isPlaying()) return;
    console.error('RGB-D capture failed:', error);
    scanner.scanRequested = false;
    pauseCapture();
    captureFailed = true;
    puzzleFeedback = '스캔 오류 · R로 다시 시도하세요.';
    feedbackUntil = performance.now() + 6000;
    updateScanHud();
  });
}

async function exitLab(stage) {
  session.beginLoading();
  suspendPlay();
  fade.classList.add('active');
  if (stage.room.tutorial) stages.completeOrientation(debugStages);
  else stages.completeStage(debugStages);
  updateInterface();
  await new Promise(resolve => setTimeout(resolve, 210));
  if (stage.room.tutorial) {
    const continueCampaign = orientationFromCampaign;
    orientationFromCampaign = false;
    await loadRoom(false, campaign[0], false, continueCampaign ? SessionMode.READY : SessionMode.MENU);
    if (session.mode !== SessionMode.ERROR) startStatus.textContent = '훈련을 완료했습니다.';
  } else if (stage.id === campaign.at(-1) || !campaign.includes(stage.id)) {
    finished = true;
    endingTitle.textContent = campaign.includes(stage.id) ? '시설 탈출 완료 · 마지막 복원 기록' : '실험실 완료 · 마지막 복원 기록';
    objective.textContent = '';
    session.restart();
    stage.mapView.viewerDirty = true;
    updateInterface();
    mapReplay.focus();
  } else await loadRoom(false, undefined, true);
  fade.classList.remove('active');
}

function isDialAction(target) {
  return target === 'training-dial' || (typeof target === 'string' && (target.startsWith('signal-dial-')));
}

function updatePlayHud(room, target, time) {
  const signalDial = typeof target === 'string' && target.startsWith('signal-dial-');
  const key = signalDial ? 'E ↻ · Shift+E ↺' : 'E';
  const action = target === 'signal-reset' ? '신호 재설정'
    : target === 'keypad' ? '단말기 사용' : typeof target === 'number' ? '릴레이에 신호 보내기'
    : target === 'training-pickup' ? 'RS-01 획득' : isDialAction(target) ? '다이얼 회전'
      : target === 'signal-verify' ? '보정 검증' : target === 'perspective-mount'
        ? `장착 · ${room.carryRig.distance.toFixed(2)}m · 휠 ↑ 가까이 ↓ 멀리 · T 회전 · X 반환`
        : target?.startsWith?.('perspective-pick-') ? '모듈 들기' : target !== null ? '패널 선택' : '';
  if (interactionLabel.textContent !== action) interactionLabel.textContent = action;
  if (interactionKey.textContent !== key) interactionKey.textContent = key;
  if (interaction.hidden !== !action) interaction.hidden = !action;
  const instruction = room.instruction(hint);
  const feedback = puzzleFeedback && time < feedbackUntil;
  const routing = room.signalRouting;
  const showObjective = !!room.tutorial || debugStages || !!feedback || time < objectiveUntil
    || room.doorState !== 'locked' || !!routing?.deadEnd;
  const signal = routing ? `신호 ${routing.current}   목표 ${routing.target}` : '';
  if (liveSignal.textContent !== signal) liveSignal.textContent = signal;
  if (liveSignal.hidden !== !signal) liveSignal.hidden = !signal;
  const text = feedback ? puzzleFeedback : instruction;
  if (objective.textContent !== text) objective.textContent = text;
  if (objective.hidden !== !showObjective) objective.hidden = !showObjective;
  if (missionTitle.hidden !== !showObjective) missionTitle.hidden = !showObjective;
  if (missionNote.hidden !== !showObjective) missionNote.hidden = !showObjective;
}

let previousTime;
renderer.setAnimationLoop((time) => {
  const dt = previousTime === undefined ? 0 : (time - previousTime) / 1000;
  previousTime = time;
  const stage = stages.current;
  if (!stage) return;
  const reducedMotion = motionPreference.matches || !headBob.checked;
  if (isViewing()) {
    resolution.sample(time, stage.mapView.needsViewerRender(reducedMotion));
    stage.mapView.render(renderer, undefined, time, reducedMotion);
    return;
  }
  const playing = isPlaying();
  resolution.sample(time, playing);
  if (!playing && !redrawWorld) return;
  redrawWorld = false;
  if (session.mode === SessionMode.MENU && !fixture) {
    renderer.render(stage.room.scene, titleCamera);
    return;
  }
  if (playing) {
    controller.bobEnabled = !reducedMotion;
    const stepped = controller.update(dt);
    if (stage.room.title) {
      const room = stage.room;
      if (room.hasFallen?.(controller.root)) {
        pauseCapture();
        controller.reset(room.spawn);
        puzzleFeedback = '발판에서 떨어져 시작 지점으로 돌아왔습니다.';
        feedbackUntil = time + 2200;
        sound?.play('denied');
      }
      const priorDoor = room.doorState;
      if (room.advance(dt, controller.root)) { void exitLab(stage); return; }
      if (priorDoor !== room.doorState) {
        if (room.doorState === 'opening') {
          if (room.tutorial) sound?.play('solved');
          sound?.play('door_slide', room.doorPosition);
        }
        if (room.doorState === 'open') sound?.play('door_latch', room.doorPosition);
      }
      room.carryRig?.update(displayCamera);
      const target = interactionTarget(room);
      updatePlayHud(room, target, time);
      if (room.digitalOnly && controller.bumped && time >= nextBumpSoundAt) {
        nextBumpSoundAt = time + 650;
        sound?.play('bump');
      }
    } else if (!objective.textContent) {
      objective.textContent = 'R 또는 클릭으로 스캔하고 Tab으로 복원 기록을 확인하세요.';
      objective.hidden = false;
    }
    sound?.setListener(displayCamera.position, displayCamera.quaternion);
    if (stepped) sound?.play('step_resilient', controller.root, FOOTSTEP_VOLUME);
    if (hasEquipment(stage.room)) {
      scanner.update(dt, controller, reducedMotion);
      if (scanner.captureRequested && scan.state !== 'scanning') {
        scan.start();
        sound?.play('scan_start');
        reticle.classList.add('scanning');
        updateScanHud();
      }
      if (scan.state === 'scanning') captureFrame(stage);
    }
  }
  if (stage.room.liveScan && playing && scan.state === 'scanning') {
    liveScan ??= new LiveScan();
    sensorCamera.position.copy(displayCamera.position);
    sensorCamera.quaternion.copy(displayCamera.quaternion);
    liveScan.render(renderer, stage.room.scene, sensorCamera);
  } else if (stage.room.digitalOnly || session.worldMode === WorldMode.DIGITAL) {
    stage.mapView.render(renderer, displayCamera, time, reducedMotion);
  }
  else renderer.render(stage.room.scene, displayCamera);
  if (playing && hasEquipment(stage.room)) {
    scanner.updateScreen(time, { stageId: stage.id, stageTitle: stage.room.title,
      clueCount: stage.room.clueCount, clueTotal: stage.room.clueTotal,
      status: scanner.status(scan.state, captureFailed), points: stage.map.size, diagnostics: debugStages,
      signalRouting: stage.room.signalRouting });
    scanner.render(renderer);
  }
});

await loadRoom(false, fixture ?? campaign[0], false, fixture ? SessionMode.READY : SessionMode.MENU);
