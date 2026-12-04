# ReconLab 에셋과 라이선스

에셋의 사용 범위는 웹 캠페인, 웹 거실 테스트, Python 스타터 데모로 구분한다. 프로젝트에서 만든 에셋과 외부에서 가져온 에셋의 출처는 아래 표에 기록한다.

## 웹 캠페인

### 모델, 재질, 그래픽

| 에셋 | 파일 또는 생성 위치 | 출처와 라이선스 |
|---|---|---|
| RS-01 스캐너, 오른손 장갑, 전완 | [rs01.glb](assets/scanner/rs01.glb) | ReconLab 프로젝트에서 Blender로 제작한 오리지널 모델. GLB의 루트 노드 메타데이터에 제작 출처가 기록되어 있다. 프로젝트 에셋에 별도의 공개 라이선스는 지정되어 있지 않다. |
| 실험실 간접 환경광 | [studio_small_09_1k.hdr](assets/hdri/studio_small_09_1k.hdr) | [Poly Haven의 Studio Small 09](https://polyhaven.com/a/studio_small_09), [CC0](https://polyhaven.com/license). Starter Pack의 HDRI를 재사용한다. |
| 실험실 구조, 장치, 화물, 발판 | [실험실 구조](web/labs.js), [붕괴 통로](web/occlusion-puzzle.js), [원근 실험실](web/perspective-puzzle.js), [단면 실험실](web/section-puzzle.js) 등 | 프로젝트 코드가 도형과 메시를 생성한다. |
| 바닥·벽 표면, 문과 장치의 표지 | [lab-art.js](web/lab-art.js), [labs.js](web/labs.js) | 프로젝트 코드가 색·법선·거칠기 텍스처와 표지를 생성한다. |
| 스캐너 화면, 조준점, 메뉴와 HUD | [scanner-viewmodel.js](web/scanner-viewmodel.js), [index.html](web/index.html), [styles.css](web/styles.css) | 스캐너 화면은 CanvasTexture로, 화면 UI는 HTML과 CSS로 만든다. 글꼴은 브라우저가 기기에 설치된 글꼴과 시스템 대체 글꼴에서 선택한다. |

### 효과음

음원 파일은 [assets/sounds](assets/sounds)에 있으며, 역할과 음량은 [sounds.json](assets/sounds/sounds.json)에서 관리한다. 웹 캠페인은 **14개 역할, WAV 23개**를 불러온다. 파일 형식은 44.1 kHz 모노 PCM WAV다.

| 역할 | 파일 | 출처 |
|---|---|---|
| 발소리 | `step-soft-1.wav`–`step-soft-6.wav` | busabx, [clean footsteps in shoes on soft surface](https://freesound.org/people/busabx/sounds/726635/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 발소리를 분리하고 길이·음량·주파수를 조정했다. |
| 메뉴 열기·선택 | `menu-enter.wav`, `menu-contact.wav` | 프로젝트 합성 |
| 벽에 부딪히는 소리 | `suit-wall-contact-1.wav`–`suit-wall-contact-2.wav` | 프로젝트 합성 |
| 스캐너 획득·스캔 시작·종료·단서 기록 | `scanner-holster.wav`, `scanner-emitter-rise.wav`, `scanner-emitter-fall.wav`, `scanner-evidence-lock.wav` | 프로젝트 합성 |
| 퍼즐 성공·거절 | `security-clearance.wav`, `security-denied.wav` | 프로젝트 합성 |
| 다이얼·릴레이 | `detent-ratchet-1.wav`–`detent-ratchet-2.wav`, `electromechanical-relay-1.wav`–`electromechanical-relay-2.wav` | 프로젝트 합성 |
| 문과 승강대의 구동·잠금 | `door-rail-motor.wav`, `door-lock-bolt-1.wav`–`door-lock-bolt-2.wav` | 프로젝트 합성 |
| 실험실 배경의 기계음 | [sound.js](web/sound.js)의 `setAmbient()` | Web Audio로 실행 중에 생성한다. |

## 웹 거실 테스트

`?scene=living-room`에서 쓰는 별도 장면이다. HDRI와 웹 음원은 위 항목을 공유한다.

| 에셋 | 파일 또는 생성 위치 | 출처와 라이선스 |
|---|---|---|
| Mid Century Lounge Chair | [mid_century_lounge_chair.glb](assets/indoor/models/mid_century_lounge_chair.glb) | Kuutti Siitonen, [Poly Haven 원본](https://polyhaven.com/a/mid_century_lounge_chair), [CC0](https://polyhaven.com/license) |
| Modern Coffee Table 01 | [modern_coffee_table_01.glb](assets/indoor/models/modern_coffee_table_01.glb) | Amin, [Poly Haven 원본](https://polyhaven.com/a/modern_coffee_table_01), [CC0](https://polyhaven.com/license) |
| 나무 바닥 | [Planks021](assets/textures/Planks021)의 Color, NormalGL, Roughness, AmbientOcclusion | [ambientCG Planks 021](https://ambientcg.com/view?id=Planks021), [CC0](https://docs.ambientcg.com/license/) |
| 거실의 기본 구조와 직물 패턴 | [indoor.js](web/indoor.js), [materials.js](web/materials.js) | 프로젝트 코드가 도형과 텍스처를 생성한다. |

외부 가구 두 종은 1K glTF와 텍스처를 각각 하나의 GLB에 묶었다. 게임 코드에서 크기와 바닥 기준점을 조정한다.

## Python 스타터 데모

[scene.json](scene.json)의 마을 장면에서 참조하는 모델은 **58종**이다. 모델별 텍스처와 각 키트의 `License.txt`도 해당 폴더에 포함되어 있다.

| Kenney 키트 | 사용 모델 수 | 라이선스 |
|---|---:|---|
| [Mini Characters](https://kenney.nl/assets/mini-characters) | 1 | [CC0](assets/models/mini-characters/License.txt) |
| [Cube Pets](https://kenney.nl/assets/cube-pets) | 1 | [CC0](assets/models/cube-pets/License.txt) |
| [City Kit Suburban](https://kenney.nl/assets/city-kit-suburban) | 18 | [CC0](assets/models/city-kit-suburban/License.txt) |
| [Car Kit](https://kenney.nl/assets/car-kit) | 10 | [CC0](assets/models/car-kit/License.txt) |
| [Nature Kit](https://kenney.nl/assets/nature-kit) | 14 | [CC0](assets/models/nature-kit/License.txt) |
| [City Kit Roads](https://kenney.nl/assets/city-kit-roads) | 6 | [CC0](assets/models/city-kit-roads/License.txt) |
| [City Kit Commercial](https://kenney.nl/assets/city-kit-commercial) | 8 | [CC0](assets/models/city-kit-commercial/License.txt) |

| 소리 | 파일 | 출처와 라이선스 |
|---|---|---|
| 포장 바닥 발소리 | `step-concrete-1.wav`–`step-concrete-6.wav` | areniporgen, [Steps on concrete, indoor](https://freesound.org/people/areniporgen/sounds/712084/), [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 잔디 발소리와 공·강아지 효과음 | `boot-grass-*.wav`, `demo-ball-*.wav`, `demo-dog-*.wav` | 프로젝트 합성 |
| 메뉴 열기·선택 | `menu-enter.wav`, `menu-contact.wav` | 웹 게임과 공유하는 프로젝트 합성 효과음 |

## 웹 라이브러리

[three.js r170](https://github.com/mrdoob/three.js/tree/r170)과 로더, 카메라 조작 모듈은 [web/vendor/three-r170](web/vendor/three-r170)에 포함되어 있다. [MIT 라이선스 원문](web/vendor/three-r170/LICENSE).
