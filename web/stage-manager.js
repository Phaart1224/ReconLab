import { MapView } from './map-view.js';
import { VoxelMap } from './mapper.js?v=voxel-births';

export class StageManager {
  constructor({ canvas, controller, scan, sound, levels }) {
    this.canvas = canvas;
    this.controller = controller;
    this.scan = scan;
    this.sound = sound;
    this.levels = levels;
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
    const map = new VoxelMap();
    const mapView = new MapView(this.canvas, map);
    this.current = { id, room, map, mapView };
    this.controller.setWorld(room.colliders, room.spawn, room.bounds.max.y);
    this.scan.attachStage(id, map);
    this.sound?.setScene(room.scene);
    return this.current;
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
