import { MapView } from './map-view.js?v=g6b';
import { VoxelMap } from './mapper.js?v=g5';

export class StageManager {
  constructor({ canvas, controller, scan, sound, levels, sequence = [] }) {
    this.canvas = canvas;
    this.controller = controller;
    this.scan = scan;
    this.sound = sound;
    this.levels = levels;
    this.sequence = sequence;
    this.completed = new Set();
    try {
      const stored = localStorage.getItem('reconlab.completed.g6b');
      const legacyG6a = localStorage.getItem('reconlab.completed.g6a');
      const legacyG5 = localStorage.getItem('reconlab.completed.g5');
      const legacyG4 = localStorage.getItem('reconlab.completed.g4');
      const saved = JSON.parse(stored ?? legacyG6a ?? legacyG5 ?? legacyG4 ?? '[]');
      const legacyStages = stored !== null ? sequence
        : legacyG6a !== null ? sequence.filter(id => id !== 'memory')
        : legacyG5 !== null ? sequence.filter(id => id !== 'occlusion' && id !== 'memory')
        : sequence.slice(0, 2);
      if (Array.isArray(saved)) {
        for (const id of legacyStages) if (saved.includes(id)) this.completed.add(id);
      }
    } catch { /* Storage is optional in embedded browsers. */ }
    this.current = null;
    this.loadGeneration = 0;
  }

  async loadStage(stageId, onProgress) {
    if (!Object.hasOwn(this.levels, stageId)) throw new Error(`알 수 없는 Stage: ${stageId}`);
    const build = this.levels[stageId];

    this.disposeCurrentStage();
    const generation = this.loadGeneration;
    let room;
    try {
      room = await build((done, total) => {
        if (generation === this.loadGeneration) onProgress?.(done, total);
      });
    } catch (error) {
      if (generation === this.loadGeneration) throw error;
      return null;
    }

    if (generation !== this.loadGeneration) {
      room.dispose();
      return null;
    }
    try {
      return this.initializeStage(stageId, room);
    } catch (error) {
      if (this.current?.room === room) this.disposeCurrentStage();
      else room.dispose();
      throw error;
    }
  }

  initializeStage(id, room) {
    const map = new VoxelMap(undefined, room.voxelSize, room.clueReserve);
    const mapView = new MapView(this.canvas, map, room.orthographicViewer, room.topViewer);
    this.current = { id, room, map, mapView };
    this.controller.setWorld(room.colliders, room.spawn, room.bounds.max.y);
    this.scan.attachStage(id, map, room);
    this.sound?.setScene(room.scene);
    return this.current;
  }

  get continueId() {
    return this.sequence.find(id => !this.completed.has(id)) ?? this.sequence.at(-1);
  }

  completeStage(debug) {
    const stage = this.current;
    if (debug || stage?.room.doorState !== 'open' || stage.id !== this.continueId) return;
    this.completed.add(stage.id);
    try {
      localStorage.setItem('reconlab.completed.g6b', JSON.stringify([...this.completed]));
    } catch { /* In-memory progress still works. */ }
  }

  nextStage(progress) {
    const index = this.sequence.indexOf(this.current?.id);
    const next = this.sequence[index + 1];
    if (index < 0 || !next) throw new Error('다음 실험실이 없습니다.');
    return this.loadStage(next, progress);
  }

  restartStage(onProgress) {
    if (!this.current) throw new Error('다시 시작할 Stage가 없습니다.');
    return this.loadStage(this.current.id, onProgress);
  }

  disposeCurrentStage() {
    this.loadGeneration++;
    this.scan.detachStage();
    const stage = this.current;
    this.current = null;
    if (!stage) return;

    this.controller.colliders = [];
    this.controller.stop();
    this.sound?.setScene(null);
    stage.mapView.dispose();
    stage.room.dispose();
  }
}
