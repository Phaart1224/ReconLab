import { MAP_CAPACITY, VOXEL_SIZE } from './config.js';

export function voxelKey(px, py, pz, size) {
  const x = Math.floor(px / size);
  const y = Math.floor(py / size);
  const z = Math.floor(pz / size);
  // Three signed 16-bit voxel coordinates fit exactly in a JavaScript number.
  const compact = x >= -32768 && x < 32768 && y >= -32768 && y < 32768 && z >= -32768 && z < 32768;
  return compact ? ((x + 32768) * 65536 + y + 32768) * 65536 + z + 32768 : `${x},${y},${z}`;
}

export class VoxelMap {
  constructor(capacity = MAP_CAPACITY, voxelSize = VOXEL_SIZE) {
    this.capacity = capacity;
    this.voxelSize = voxelSize;
    this.keys = new Array(capacity);
    this.protected = new Uint8Array(capacity);
    this.evictCursor = 0;
    this.protectedCount = 0;
    this.everFull = false;
    this.slots = new Map();
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.observations = new Uint32Array(capacity);
    this.createdAt = new Float32Array(capacity);
  }

  get size() {
    return this.slots.size;
  }

  protectSlot(slot) {
    if (this.protected[slot]) return;
    this.protected[slot] = 1;
    this.protectedCount++;
  }

  nextSlot(isClue) {
    if (this.slots.size < this.capacity) return this.slots.size;
    if (this.protectedCount === this.capacity) return undefined;
    for (let i = 0; i < this.capacity; i++) {
      const slot = this.evictCursor;
      this.evictCursor = (slot + 1) % this.capacity;
      if (this.protected[slot]) continue;

      const j = slot * 3;
      if (isClue?.(this.positions[j], this.positions[j + 1], this.positions[j + 2])) {
        this.protectSlot(slot);
        continue;
      }
      this.slots.delete(this.keys[slot]);
      return slot;
    }
    return undefined;
  }

  integrate({ positions, colors, count }, timestamp = performance.now(), isClue, clueFlags) {
    const { slots, capacity, voxelSize, positions: mapPositions, colors: mapColors, observations, createdAt } = this;
    const timestampSeconds = timestamp / 1000;
    let first = capacity;
    let last = -1;
    let birthFirst = capacity;
    let birthLast = -1;
    let previousKey;
    let previousSlot;
    for (let i = 0; i < count * 3; i += 3) {
      const px = positions[i], py = positions[i + 1], pz = positions[i + 2];
      const key = voxelKey(px, py, pz, voxelSize);
      let slot = key === previousKey ? previousSlot : slots.get(key);
      if (slot === undefined) {
        slot = this.nextSlot(isClue);
        if (slot === undefined) continue;
        slots.set(key, slot);
        this.keys[slot] = key;
        this.protected[slot] = 0;
        this.everFull ||= slots.size === capacity;
        observations[slot] = 0;
        createdAt[slot] = timestampSeconds;
        birthFirst = Math.min(birthFirst, slot);
        birthLast = Math.max(birthLast, slot);
      }
      if (clueFlags?.[i / 3]) this.protectSlot(slot);
      previousKey = key;
      previousSlot = slot;
      const weight = 1 / ++observations[slot];
      const j = slot * 3;
      mapPositions[j] += (px - mapPositions[j]) * weight;
      mapPositions[j + 1] += (py - mapPositions[j + 1]) * weight;
      mapPositions[j + 2] += (pz - mapPositions[j + 2]) * weight;
      mapColors[j] += (colors[i] - mapColors[j]) * weight;
      mapColors[j + 1] += (colors[i + 1] - mapColors[j + 1]) * weight;
      mapColors[j + 2] += (colors[i + 2] - mapColors[j + 2]) * weight;
      first = Math.min(first, slot);
      last = Math.max(last, slot);
    }
    return last < first ? null : { first, last, birthFirst, birthLast };
  }

  reset() {
    // A reused slot starts at weight 1, so a new observation replaces its previous mean.
    this.slots.clear();
    this.protected.fill(0);
    this.evictCursor = 0;
    this.protectedCount = 0;
    this.everFull = false;
  }
}
