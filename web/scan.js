import { Quaternion, Vector3 } from 'three';
import { SENSOR_HZ } from './config.js';
import { DepthUnprojector } from './unproject.js';

const INTERVAL_MS = 1000 / SENSOR_HZ;
const STILL_INTERVAL_MS = 1000;
const MOVEMENT_THRESHOLD = 0.08;
const ROTATION_THRESHOLD = 4 * Math.PI / 180;

export class ScanSession {
  constructor(sensor) {
    this.sensor = sensor;
    this.map = null;
    this.stageId = null;
    this.unprojector = new DepthUnprojector(sensor.width, sensor.height);
    this.lastRoot = new Vector3();
    this.lastRotation = new Quaternion();
    this.generation = 0;
    this.reset();
  }

  attachStage(stageId, map, room) {
    this.room = room;
    this.stageId = stageId;
    this.map = map;
    this.reset();
  }

  detachStage() {
    this.room = null;
    this.stageId = null;
    this.map = null;
    this.reset();
  }

  start() {
    if (!this.map || this.state === 'scanning') return;
    this.state = 'scanning';
    this.nextCaptureAt = 0;
  }

  pause() {
    if (this.state === 'scanning') this.state = 'paused';
  }

  update(now, scene, camera, root) {
    if (this.room?.archive?.changing || !this.map || this.state !== 'scanning' || now < this.nextCaptureAt) return null;
    this.nextCaptureAt = now + INTERVAL_MS;
    if (this.frames > 0 && now - this.lastCaptureAt < STILL_INTERVAL_MS
        && root.distanceToSquared(this.lastRoot) < MOVEMENT_THRESHOLD ** 2
        && camera.quaternion.angleTo(this.lastRotation) < ROTATION_THRESHOLD) return null;

    // Capture and fusion are synchronous. There is no pending queue or catch-up work.
    const frame = this.sensor.capture(scene, camera, {
      epoch: this.room?.epoch ?? null, id: this.frames + 1, stageId: this.stageId, generation: this.generation, timestamp: now,
    });
    const update = this.integrateFrame(frame);
    if (update) {
      this.lastCaptureAt = now;
      this.lastRoot.copy(root);
      this.lastRotation.copy(camera.quaternion);
    }
    return update;
  }

  integrateFrame(frame) {
    if (this.room?.archive?.changing) return null;
    if ((frame.epoch ?? null) !== (this.room?.epoch ?? null)) return null;
    if (!this.map || frame.stageId !== this.stageId || frame.generation !== this.generation || this.state !== 'scanning') {
      return null;
    }
    const samples = this.unprojector.unproject(frame);
    this.room?.filterSamples?.(samples);
    const range = this.map.integrate(samples, frame.timestamp, this.room?.isClue);
    this.frames++;
    return { frame, range };
  }

  reset() {
    this.generation++;
    this.map?.reset();
    this.state = 'idle';
    this.frames = 0;
    this.nextCaptureAt = 0;
    this.lastCaptureAt = -Infinity;
  }
}
