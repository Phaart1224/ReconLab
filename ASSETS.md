# 에셋 목록과 라이선스

외부 에셋은 아래에 적은 라이선스를 따릅니다. 별도 표기가 없는 외부 에셋은 **CC0 (Creative Commons Zero, public domain)** 입니다.
출처 표기 없이 수정하고, 공개하고, 상업적으로도 쓸 수 있습니다.
그래도 보고서와 발표 자료에 출처를 적어 주면 좋습니다.

## 3D 모델 (Kenney, kenney.nl)

| 폴더 | 키트 (버전) | 보관한 모델 수 | 내용 | 받은 곳 |
|---|---|---:|---|---|
| `assets/models/mini-characters` | Mini Characters (2.0) | 1 | 캐릭터 20명(skinned, 애니메이션 32개), 무기, 방패, 보조기구 | https://kenney.nl/assets/mini-characters |
| `assets/models/cube-pets` | Cube Pets (2.0) | 1 | 동물 24종(부위별 rigid 애니메이션 8개: idle, walk, run, eat, dance, gesture 등) | https://kenney.nl/assets/cube-pets |
| `assets/models/city-kit-suburban` | City Kit Suburban (2.0) | 18 | 주택 21종, 진입로, 울타리, 길, 나무 | https://kenney.nl/assets/city-kit-suburban |
| `assets/models/car-kit` | Car Kit (3.1) | 10 | 승용차, 트럭, 카트, 바퀴, 부서진 부품 | https://kenney.nl/assets/car-kit |
| `assets/models/nature-kit` | Nature Kit (2.1) | 14 | 나무, 바위, 꽃, 절벽, 다리, 텐트, 캠프파이어 | https://kenney.nl/assets/nature-kit |
| `assets/models/city-kit-roads` | City Kit Roads (2.2) | 6 | 도로 타일(직선, 교차로, 횡단보도, 곡선, 다리), 가로등, 신호등, 표지판, 전봇대 | https://kenney.nl/assets/city-kit-roads |
| `assets/models/city-kit-commercial` | City Kit Commercial (2.1) | 8 | 상가 건물, 고층 빌딩, 차양, 파라솔 | https://kenney.nl/assets/city-kit-commercial |

- 포함된 Python 장면에서 쓰는 GLB와 외부 텍스처, 원본 라이선스를 보관합니다.
- 원본 키트에는 FBX, OBJ 형식도 있습니다. 이 팩에는 GLB만 넣었습니다.
- **Nature Kit 보정:** 원본 GLB는 색 값(baseColorFactor)을 sRGB로 저장하고 metallic을 1로 두어 glTF 규격과 맞지 않습니다. 그대로 쓰면 three.js에서 금속처럼 어둡게 보입니다. 이 팩의 파일은 색 값을 linear로 바꾸고 metallic을 0으로 고친 것입니다. 각 파일의 `asset.extras.p3_fixed`에 그 기록이 있습니다.
- **크기 단위가 키트마다 다릅니다.** 도로와 상가 키트는 타일 한 장이 1 단위라 배율 8(타일 8 m)을 씁니다. `scene.json`의 `kitScale`이 키트별 기본 배율입니다(캐릭터 키 약 1.7 m 기준).

## 효과음 (`assets/sounds`)

웹 게임의 실험실은 모두 튜토리얼과 같은 발소리를 사용합니다. 녹음은 한 걸음씩 잘라 모노로 변환하고, 길이와 음량 및 주파수를 조정했습니다.

| 게임 내 용도 | 녹음 · 제작자 | 라이선스 |
|---|---|---|
| Python 데모의 포장 바닥 | [Steps on concrete, indoor · areniporgen](https://freesound.org/people/areniporgen/sounds/712084/) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 웹 게임의 실험실 | [clean footsteps in shoes on soft surface · busabx](https://freesound.org/people/busabx/sounds/726635/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

스캐너, 릴레이, 다이얼, 문, 메뉴 효과음은 프로젝트에서 합성했습니다. 포함된 Python 데모의 잔디 발소리, 공, 강아지 효과음도 합성했습니다. 파일은 44.1 kHz mono PCM WAV이며, 재생 역할과 음량은 `assets/sounds/sounds.json`에서 관리합니다.

## HDRI (Poly Haven, polyhaven.com)

| 파일 | 내용 | 받은 곳 |
|---|---|---|
| `assets/hdri/studio_small_09_1k.hdr` | 작은 스튜디오 | https://polyhaven.com/a/studio_small_09 |

## PBR 텍스처 (ambientCG, ambientcg.com)

각 폴더에 Color, NormalGL(OpenGL 방향 normal map), Roughness, AmbientOcclusion 네 장이 있습니다(1K JPG).

| 폴더 | 받은 곳 |
|---|---|
| `assets/textures/Planks021` | https://ambientcg.com/view?id=Planks021 |

## ReconLab 실내 에셋

| 파일 | 에셋 · 제작자 | 출처 | 라이선스 |
|---|---|---|---|
| `assets/indoor/models/mid_century_lounge_chair.glb` | Mid Century Lounge Chair · Kuutti Siitonen | https://polyhaven.com/a/mid_century_lounge_chair | [CC0](https://polyhaven.com/license) |
| `assets/indoor/models/modern_coffee_table_01.glb` | Modern Coffee Table 01 · Amin | https://polyhaven.com/a/modern_coffee_table_01 | [CC0](https://polyhaven.com/license) |

두 모델은 Poly Haven의 1K glTF, 메시 바이너리, JPG 텍스처를 각각 단일 GLB로 묶었습니다. 장면에서 사용할 때 크기와 바닥 기준점을 조정했습니다. 바닥에는 위의 Planks021, 간접 환경광에는 기존 Studio Small 09를 재사용합니다.

## 에셋을 더 쓰고 싶다면

- Kenney에는 이 밖에도 CC0 3D 키트가 많습니다(가구, 우주, 성, 음식, 플랫포머 등). 같은 스타일이라 섞어 쓰기 좋습니다.
- 다른 곳의 에셋을 쓸 때는 라이선스를 확인하고 보고서에 출처를 적으세요. CC-BY는 출처 표기가 필수입니다.
