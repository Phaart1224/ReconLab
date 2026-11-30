import * as THREE from 'three';

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();

export function standard(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
}

function planksTexture(map) {
  if (!textureCache.has(map)) {
    const url = new URL(`../assets/textures/Planks021/Planks021_1K-JPG_${map}.jpg`, import.meta.url);
    const request = textureLoader.loadAsync(url.href).then((texture) => {
      texture.colorSpace = map === 'Color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 4;
      return texture;
    }).catch((error) => {
      textureCache.delete(map);
      throw error;
    });
    textureCache.set(map, request);
  }
  return textureCache.get(map);
}

export function createPlankedFloor(width, depth, withOcclusion) {
  const material = standard(0xdfc6aa, {
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.86,
    aoMapIntensity: 0.5,
  });
  const maps = { map: 'Color', normalMap: 'NormalGL', roughnessMap: 'Roughness' };
  if (withOcclusion) maps.aoMap = 'AmbientOcclusion';

  const ready = Promise.allSettled(Object.entries(maps).map(async ([slot, map]) => {
    const texture = (await planksTexture(map)).clone();
    texture.repeat.set(width / 2.65, depth / 2.65);
    // The plane supplies uv; all four planks maps share that primary channel.
    texture.channel = 0;
    material[slot] = texture;
    material.needsUpdate = true;
  })).then((results) => {
    if (results.some((result) => result.status === 'rejected')) throw new Error('Planks021 텍스처 일부를 불러오지 못했습니다.');
  });

  return { material, ready };
}

export function createWovenMaterial(color, repeat) {
  const size = 32;
  const bytes = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const thread = ((x >> 2) + (y >> 2)) % 2 === 0 ? x : y;
      const shade = 226 + (thread % 4) * 7 + ((x * 11 + y * 7) % 6);
      const index = (y * size + x) * 4;
      bytes[index] = bytes[index + 1] = bytes[index + 2] = shade;
      bytes[index + 3] = 255;
    }
  }

  const weave = new THREE.DataTexture(bytes, size, size);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(repeat, repeat);
  weave.magFilter = THREE.LinearFilter;
  weave.minFilter = THREE.LinearMipmapLinearFilter;
  weave.generateMipmaps = true;
  weave.anisotropy = 4;
  weave.needsUpdate = true;

  return standard(color, { map: weave, bumpMap: weave, bumpScale: 0.006, roughness: 0.96 });
}
