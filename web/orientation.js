import { calibrationPuzzle } from './lab-puzzles.js?v=p5';
import { RotaryDial } from './rotary-dial.js';

export const ORIENTATION = { id: 'orientation', title: 'Orientation', width: 6, depth: 12, startZ: 5.0, accent: 0x438e85 };

export function orientationPuzzle({ box, relief, label, scene, front, pickup }) {
  const calibration = calibrationPuzzle(box, relief, label, front, { panelStart: 1.22, spacing: 0.69, panelWidth: 0.55 });
  const pedestal = box(1.17, 0.54, 3.05, 0.73, 1.08, 0.72, 0x31474d, true);
  const badge = label('RS-01', 1.17, 0.86, 3.417, 0.47, 0.13);
  pedestal.userData.puzzleAction = badge.userData.puzzleAction = 'training-pickup';
  if (pickup) {
    pickup.position.set(1.17, 1.36, 3.05);
    pickup.scale.setScalar(2.4);
    pickup.userData.puzzleAction = 'training-pickup';
    scene.add(pickup);
  } else {
    pickup = box(1.17, 1.23, 3.05, 0.46, 0.28, 0.34, 0x465a5a);
    pickup.userData.puzzleAction = 'training-pickup';
  }

  for (let z = 4.55; z > 2.35; z -= 0.32) box(0.14, 0.007, z, 0.07, 0.012, 0.18, 0xd6be7c);
  label('EQUIPMENT', 2.891, 1.95, 3.10, 1.28, 0.20).rotation.y = -Math.PI / 2;
  label('RECONSTRUCTION', -2.891, 1.95, 0, 1.97, 0.20).rotation.y = Math.PI / 2;
  const dial = new RotaryDial({ x: -1.70, y: 1.30, z: front + 0.24, initialStep: 2, action: 'training-dial' });
  scene.add(dial.frame);
  const dialLabel = label('ALIGN TO ZERO', -1.70, 1.86, front + 0.12, 1.46, 0.17);
  dialLabel.userData.puzzleAction = 'training-dial';

  let moved = false;
  let equipped = false;
  let digital = false;
  let sawDigital = false;
  let orbited = false;
  let zoomed = false;
  let verifiedPanel = false;

  const tutorial = {
    get equipped() { return equipped; },
    get sawDigital() { return sawDigital; },
    get dial() { return dial; },
    setDigital(value) {
      digital = value;
      sawDigital ||= value;
    },
    recordOrbit() { orbited = true; },
    recordZoom() { zoomed = true; },
    returnFromViewer() {
      if (orbited && zoomed) calibration.review();
    },
    viewerInstruction() {
      if (!orbited) return '왼쪽 버튼으로 드래그해 복원된 표식의 양면을 확인하세요.';
      if (!zoomed) return '휠로 확대하거나 축소해 표식의 형태를 살펴보세요.';
      return '관찰 완료 · Tab 또는 보행으로 돌아가기를 눌러주세요.';
    },
  };

  return {
    clues: calibration.clues,
    get reviewed() { return calibration.reviewed; },
    tutorial,
    isMovingPoint: (x, y, z) => dial.containsMovingPoint(x, y, z),
    canInteract(action) {
      if (action === 'training-pickup') return moved && !equipped;
      if (action === 'training-dial') return verifiedPanel && !digital;
      return calibration.reviewed && !digital && !verifiedPanel;
    },
    use(action, ready) {
      if (action === 'training-pickup') {
        equipped = true;
        // Clear the stand's action as well as removing the world scanner.
        delete pedestal.userData.puzzleAction;
        delete badge.userData.puzzleAction;
        pickup.removeFromParent();
        return '';
      }
      if (action === 'training-dial') return dial.turn() ? '' : '다이얼이 회전 중입니다.';
      const message = calibration.use(action, ready);
      if (!message) verifiedPanel = true;
      return message;
    },
    isSolved: () => verifiedPanel && !dial.rotating && dial.step === 0,
    advance(dt, player) {
      moved ||= Math.hypot(player.x, player.z - ORIENTATION.startZ) >= 0.76;
      dial.update(Math.min(dt, 0.05));
    },
    reset() {
      calibration.reset();
      digital = false;
      sawDigital = false;
      orbited = false;
      zoomed = false;
      verifiedPanel = false;
      dial.reset();
    },
    instruction(ids, hint) {
      if (!moved) return 'WASD로 바닥 표시를 따라 이동하세요.';
      if (!equipped) return '마우스로 받침대 위 RS-01을 조준한 뒤 E로 장비를 획득하세요.';
      if (!ids.includes('front')) return 'R 또는 클릭으로 스캔을 켜고, 중앙 보정 블록 앞면의 청록색 원을 비추세요.';
      if (!ids.includes('rear')) return '장비 옆으로 돌아가 뒷면의 주황색 삼각형을 스캔하세요.';
      if (!sawDigital) return 'Q를 눌러 스캔한 표면만 보이는 Digital 시야를 확인하세요.';
      if (!calibration.reviewed) return 'Tab으로 복원 기록을 열어 드래그하고 휠로 확대·축소하세요.';
      if (digital) return 'Q로 원본 시야로 돌아가 실제 장치를 조작하세요.';
      if (!verifiedPanel) return hint ? '원형은 앞면, 삼각형은 뒷면입니다. 출구 오른쪽에서 해당 순서의 패널을 고르세요.'
        : '출구 오른쪽에서 앞면 → 뒷면 순서와 맞는 패널을 E로 선택하세요.';
      return '출구 왼쪽 다이얼을 E로 돌려 화살표를 위쪽 고정 표시와 맞추세요.';
    },
  };
}
