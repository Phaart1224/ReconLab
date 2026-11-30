import * as THREE from 'three';
import { GLTFLoader } from './vendor/three-r170/loaders/GLTFLoader.js';
import { RGBELoader } from './vendor/three-r170/loaders/RGBELoader.js';

const loader = new GLTFLoader();
const modelCache = new Map();

function loadModel(name) {
  if (!modelCache.has(name)) {
    const url = new URL(`../assets/indoor/models/${name}.glb`, import.meta.url);
    const request = loader.loadAsync(url.href).then((gltf) => {
      gltf.scene.traverse((object) => {
        if (!object.isMesh) return;
        object.castShadow = true;
        object.receiveShadow = true;
        for (const material of [object.material].flat()) {
          // Opaque room surfaces should agree in the display and the sensor depth pass.
          material.transparent = false;
          material.depthWrite = true;
          for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
            if (material[slot]) material[slot].anisotropy = 4;
          }
        }
      });
      return gltf.scene;
    }).catch((error) => {
      modelCache.delete(name);
      throw error;
    });
    modelCache.set(name, request);
  }
  return modelCache.get(name);
}

export async function replaceFurniture({ root, fallback }, name, height) {
  const model = (await loadModel(name)).clone(true);
  const bounds = new THREE.Box3().setFromObject(model, true);
  const naturalHeight = bounds.max.y - bounds.min.y;
  if (!Number.isFinite(naturalHeight) || naturalHeight <= 0) throw new Error(`Invalid geometry in ${name}`);

  // Fit the model in metres and move the export pivot to the centre of its floor contact.
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = height / naturalHeight;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  root.remove(fallback);
  root.add(model);
  return model;
}

export async function applyRoomEnvironment(renderer, scene) {
  const url = new URL('../assets/hdri/studio_small_09_1k.hdr', import.meta.url);
  const hdr = await new RGBELoader().loadAsync(url.href);
  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    const environment = pmrem.fromEquirectangular(hdr);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.25;
    scene.environmentRotation.y = 0.55;
    return environment;
  } finally {
    hdr.dispose();
    pmrem.dispose();
  }
}
