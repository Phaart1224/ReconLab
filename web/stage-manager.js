import { MapView } from './map-view.js?v=forced-perspective';
import { VoxelMap } from './mapper.js?v=wide';

const PROGRESS_KEY = 'reconlab.completed.v2';
const ORIENTATION_KEY = 'reconlab.orientation.v1';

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
      const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '[]');
      if (Array.isArray(saved)) for (const id of sequence) {
        if (!saved.includes(id)) break;
        this.completed.add(id);
      }
    } catch { /* Storage is optional in embedded browsers. */ }
    this.orientationCompleted = false;
    try { this.orientationCompleted = localStorage.getItem(ORIENTATION_KEY) === 'true'; }
    catch { /* Training can still be completed in memory. */ }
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
    const map = new VoxelMap(undefined, room.voxelSize);
    const showCameraPath = id !== 'calibration' && id !== 'occlusion';
    const mapView = new MapView(this.canvas, map, room.orthographicViewer, room.topViewWidth, showCameraPath);
    if (room.tutorial) {
      mapView.camera.position.set(2.65, 2.2, 3.7);
      mapView.controls.target.set(0, 0.85, 0);
      mapView.controls.update();
      mapView.controls.saveState();
    }
    if (id === 'occlusion') {
      mapView.topCamera.position.z = 0.8;
      mapView.camera.position.set(4.4, 5, -6.25);
      mapView.controls.target.set(-0.8, 0.5, -0.06);
      mapView.controls.update();
      mapView.controls.saveState();
    }
    this.current = { id, room, map, mapView };
    this.controller.setWorld(room.colliders, room.spawn, room.bounds.max.y);
    this.scan.attachStage(id, map, room, (range, timestamp) => mapView.markPoints(range, timestamp));
    this.sound?.setScene(room.scene);
    return this.current;
  }

  get continueId() {
    return this.sequence.find(id => !this.completed.has(id)) ?? this.sequence.at(-1);
  }

  get hasProgress() {
    return this.orientationCompleted || this.completed.size > 0;
  }

  get campaignComplete() {
    return this.sequence.length > 0 && this.completed.size === this.sequence.length;
  }

  resetProgress() {
    this.completed.clear();
    this.saveProgress();
  }

  completeStage(debug) {
    const stage = this.current;
    if (debug || stage?.room.doorState !== 'open' || stage.id !== this.continueId) return;
    this.completed.add(stage.id);
    this.saveProgress();
  }

  saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify([...this.completed]));
    } catch { /* In-memory progress still works. */ }
  }

  completeOrientation(debug) {
    if (debug || !this.current?.room.tutorial || this.current.room.doorState !== 'open') return;
    this.orientationCompleted = true;
    try { localStorage.setItem(ORIENTATION_KEY, 'true'); }
    catch { /* The session still remembers completion. */ }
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
