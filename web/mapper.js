import { MAP_CAPACITY, VOXEL_SIZE } from './config.js';

export class VoxelMap {
  constructor(capacity = MAP_CAPACITY, voxelSize = VOXEL_SIZE, clueReserve = 1024) {
    this.capacity = capacity;
    this.voxelSize = voxelSize;
    this.clueReserve = clueReserve;
    this.slots = new Map();
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.observations = new Uint32Array(capacity);
    this.createdAt = new Float32Array(capacity);
  }

  get size() {
    return this.slots.size;
  }

  integrate({ positions, colors, count }, timestamp = performance.now(), isClue) {
    let first = this.capacity;
    let last = -1;
    const createdAt = timestamp / 1000;
    for (let i = 0; i < count * 3; i += 3) {
      const x = Math.floor(positions[i] / this.voxelSize);
      const y = Math.floor(positions[i + 1] / this.voxelSize);
      const z = Math.floor(positions[i + 2] / this.voxelSize);
      // Three signed 16-bit voxel coordinates fit exactly in a JavaScript number.
      const compact = x >= -32768 && x < 32768 && y >= -32768 && y < 32768 && z >= -32768 && z < 32768;
      const key = compact ? ((x + 32768) * 65536 + y + 32768) * 65536 + z + 32768 : `${x},${y},${z}`;
      let slot = this.slots.get(key);
      if (slot === undefined) {
        if (this.size === this.capacity) continue;
        // Reserve slots for observed puzzle surfaces even when the rest of the map fills up.
        if (isClue && this.size >= this.capacity - this.clueReserve && !isClue(positions[i], positions[i+1], positions[i+2])) continue;
        slot = this.size;
        this.slots.set(key, slot);
        this.observations[slot] = 0;
        this.createdAt[slot] = createdAt;
      }

      const weight = 1 / ++this.observations[slot];
      const j = slot * 3;
      for (let axis = 0; axis < 3; axis++) {
        this.positions[j + axis] += (positions[i + axis] - this.positions[j + axis]) * weight;
        this.colors[j + axis] += (colors[i + axis] - this.colors[j + axis]) * weight;
      }
      first = Math.min(first, slot);
      last = Math.max(last, slot);
    }
    return last < first ? null : { first, last };
  }

  reset() {
    // A reused slot starts at weight 1, so a new observation replaces its previous mean.
    this.slots.clear();
  }
}
