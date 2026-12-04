import { calibrationPuzzle } from './lab-puzzles.js?v=training-restored';
import { RotaryDial } from './rotary-dial.js';

export const ORIENTATION = { id: 'orientation', title: 'Orientation', width: 6, depth: 12, startZ: 5.0, accent: 0x438e85 };

const trainingHints = {
  move: ['바닥의 표시가 받침대 쪽으로 이어집니다.', 'WASD로 받침대 가까이 이동하세요.', 'W를 잠깐 누른 뒤 오른쪽 받침대 위 RS-01을 바라보세요.'],
  pickup: ['받침대 위의 장비를 사용하세요.', '조준점을 RS-01에 맞추면 획득 문구가 뜹니다.', 'RS-01 획득 문구가 뜨면 E를 누르세요.'],
  front: ['중앙 보정 블록에는 양쪽에 서로 다른 표식이 있습니다.', '입구 쪽에서 보이는 청록색 원을 찾으세요.', '청록색 원을 정면으로 바라보고 R을 눌러 기록될 때까지 비추세요.'],
  rear: ['보정 블록의 반대쪽도 확인하세요.', '블록 옆으로 돌아가 주황색 표식을 찾으세요.', 'R 스캔을 켜고 출구 쪽에서 블록 뒷면의 주황색 삼각형을 비추세요.'],
  digital: ['스캔한 표면만 보는 모드가 있습니다.', '시야를 전환해 두 표식이 복원됐는지 확인하세요.', 'Q를 눌러 Digital 시야로 바꾼 뒤 Tab으로 복원 기록을 여세요.'],
  viewer: ['복원 기록에서는 물체를 둘러볼 수 있습니다.', 'Tab을 눌러 기록을 열고 회전과 확대를 모두 해보세요.', '왼쪽 버튼을 누른 채 드래그한 뒤 휠을 굴리세요. 관찰 완료가 뜨면 Tab으로 돌아오세요.'],
  leaveViewer: ['앞면과 뒷면의 표식을 기억하세요.', '복원 화면을 닫고 실물 패널을 찾아가세요.', 'Tab으로 돌아간 뒤 Q로 Reality 시야를 켜고, 출구 오른쪽의 ○ → △ 패널을 사용하세요.'],
  reality: ['실물 장치를 조작하려면 원래 시야로 돌아가세요.', 'Digital 시야에서는 출구 패널을 사용할 수 없습니다.', 'Q를 눌러 Reality로 전환한 뒤 출구 오른쪽 패널로 가세요.'],
  panel: ['두 표식의 순서를 생각해 보세요.', '입구 쪽 표식을 먼저, 출구 쪽 표식을 나중에 읽으세요.', '출구 오른쪽의 가운데 패널 ○ → △를 겨누고 E를 누르세요.'],
  dial: ['출구 왼쪽 장치의 고정 표식을 보세요.', '다이얼의 화살표가 위쪽 표시를 가리켜야 합니다.', '화살표가 12시를 가리킬 때까지 E로 돌리세요. 회전이 멈추면 출구가 열립니다.'],
};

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
    viewerInstruction(hint) {
      if (hint && orbited && zoomed) return `관찰 완료 · ${trainingHints.leaveViewer[hint - 1]}`;
      if (hint) return trainingHints.viewer[hint - 1];
      if (!orbited) return '왼쪽 버튼으로 드래그해 복원된 표식의 양면을 확인하세요.';
      if (!zoomed) return '휠로 확대하거나 축소해 표식의 형태를 살펴보세요.';
      return '관찰 완료 · Tab 또는 실험실로 돌아가기를 눌러주세요.';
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
      if (hint) {
        const step = !moved ? 'move' : !equipped ? 'pickup'
          : !ids.includes('front') ? 'front' : !ids.includes('rear') ? 'rear'
            : !sawDigital ? 'digital' : !calibration.reviewed ? 'viewer'
              : digital ? 'reality' : !verifiedPanel ? 'panel' : 'dial';
        return trainingHints[step][hint - 1];
      }
      if (!moved) return 'WASD로 바닥 표시를 따라 이동하세요.';
      if (!equipped) return '마우스로 받침대 위 RS-01을 조준한 뒤 E로 장비를 획득하세요.';
      if (!ids.includes('front')) return 'R 또는 클릭으로 스캔을 켜고, 중앙 보정 블록 앞면의 청록색 원을 비추세요.';
      if (!ids.includes('rear')) return '장비 옆으로 돌아가 뒷면의 주황색 삼각형을 스캔하세요.';
      if (!sawDigital) return 'Q를 눌러 스캔한 표면만 보이는 Digital 시야를 확인하세요.';
      if (!calibration.reviewed) return 'Tab으로 복원 기록을 열어 드래그하고 휠로 확대·축소하세요.';
      if (digital) return 'Q로 원본 시야로 돌아가 실제 장치를 조작하세요.';
      if (!verifiedPanel) return '출구 오른쪽에서 앞면 → 뒷면 순서와 맞는 패널을 E로 선택하세요.';
      return '출구 왼쪽 다이얼을 E로 돌려 화살표를 위쪽 고정 표시와 맞추세요.';
    },
  };
}
