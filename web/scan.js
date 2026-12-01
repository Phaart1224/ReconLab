import { Quaternion, Vector3 } from 'three';
import { SENSOR_HZ } from './config.js';
import { DepthUnprojector } from './unproject.js?v=beam';

const INTERVAL_MS = 1000 / SENSOR_HZ;
const STILL_INTERVAL_MS = 1000;
const MOVEMENT_THRESHOLD = 0.08;
const ROTATION_THRESHOLD = 4 * Math.PI / 180;
const FUSION_BATCH_SIZE = 8192;
const FUSION_BUDGET_MS = 3;

export class ScanSession {
  constructor(sensor, captureAllowed = () => true) {
    this.sensor = sensor;
    this.captureAllowed = captureAllowed;
    this.map = null;
    this.stageId = null;
    this.pending = null;
    this.clueFlags = new Uint8Array(FUSION_BATCH_SIZE);
    this.worker = this.createWorker();
    this.lastRoot = new Vector3();
    this.lastRotation = new Quaternion();
    this.generation = 0;
    this.reset();
  }

  createWorker() {
    if (typeof Worker !== 'function') return null;
    try {
      const worker = new Worker(new URL('./scan-worker.js?v=beam', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const job = this.workerJob;
        if (!job) return;
        this.workerJob = null;
        job.frame.rgba = data.rgba;
        job.frame.depthRGBA = data.depthRGBA;
        this.reusableSamples = data.samples;
        job.resolve(data.samples);
      };
      worker.onerror = event => {
        event.preventDefault();
        worker.terminate();
        this.worker = null;
        this.reusableSamples = null;
        this.workerJob?.resolve(null);
        this.workerJob = null;
      };
      return worker;
    } catch {
      return null;
    }
  }

  unproject(frame) {
    if (!this.worker) {
      this.unprojector ??= new DepthUnprojector(this.sensor.width, this.sensor.height);
      return this.unprojector.unproject(frame);
    }
    return new Promise(resolve => {
      this.workerJob = { frame, resolve };
      const reuse = this.reusableSamples;
      this.reusableSamples = null;
      const transfer = [frame.rgba.buffer, frame.depthRGBA.buffer];
      if (reuse) transfer.push(reuse.positions.buffer, reuse.colors.buffer);
      try {
        this.worker.postMessage({ frame, reuse }, transfer);
      } catch {
        this.worker.terminate();
        this.worker = null;
        this.workerJob = null;
        resolve(null);
      }
    });
  }

  attachStage(stageId, map, room, pointsChanged) {
    this.room = room;
    this.stageId = stageId;
    this.map = map;
    this.pointsChanged = pointsChanged;
    this.reset();
  }

  detachStage() {
    this.room = null;
    this.stageId = null;
    this.map = null;
    this.pointsChanged = null;
    this.reset();
  }

  start() {
    if (!this.map || this.state === 'scanning') return;
    this.state = 'scanning';
    this.nextCaptureAt = 0;
  }

  pause() {
    if (this.state !== 'scanning') return;
    this.state = 'paused';
    this.generation++;
  }

  update(now, scene, camera, root) {
    if (this.pending || !this.map || this.state !== 'scanning' || now < this.nextCaptureAt) return null;
    if (this.frames > 0 && now - this.lastCaptureAt < STILL_INTERVAL_MS
        && root.distanceToSquared(this.lastRoot) < MOVEMENT_THRESHOLD ** 2
        && camera.quaternion.angleTo(this.lastRotation) < ROTATION_THRESHOLD) return null;

    const interval = this.sensor.asyncReadback === false ? Math.max(INTERVAL_MS, 1000 / 3) : INTERVAL_MS;
    this.nextCaptureAt = now + interval;
    const metadata = {
      doorX: this.room?.scanDoorX,
      id: this.frames + 1,
      stageId: this.stageId,
      generation: this.generation,
      timestamp: now,
    };
    this.lastCaptureAt = now;
    this.lastRoot.copy(root);
    this.lastRotation.copy(camera.quaternion);
    // This guard stays held even after a room change until the targets and buffers are free.
    this.pending = this.acquire(scene, camera, metadata);
    return this.pending.finally(() => { this.pending = null; });
  }

  async acquire(scene, camera, metadata) {
    try {
      const frame = await this.sensor.capture(scene, camera, metadata);
      if (!this.isCurrent(frame)) return null;
      const samples = await this.unproject(frame);
      return samples ? await this.integrateFrame(frame, samples) : null;
    } catch (error) {
      if (this.isCurrent(metadata)) throw error;
      return null;
    }
  }

  isCurrent(frame) {
    return this.captureAllowed() && this.map && this.state === 'scanning'
      && frame.stageId === this.stageId && frame.generation === this.generation;
  }

  async integrateFrame(frame, samples) {
    if (!this.isCurrent(frame)) return null;
    const { room, map, clueFlags } = this;
    let sliceStarted = performance.now();
    let hasPoints = false;
    for (let start = 0; start < samples.count; start += FUSION_BATCH_SIZE) {
      const end = Math.min(samples.count, start + FUSION_BATCH_SIZE);
      const batch = {
        positions: samples.positions.subarray(start * 3, end * 3),
        colors: samples.colors.subarray(start * 3, end * 3),
        count: end - start,
      };
      room?.filterSamples?.(batch, frame.doorX, clueFlags);
      if (!room?.liveScan) {
        const range = map.integrate(batch, frame.timestamp, room?.isClue, room?.filterSamples ? clueFlags : null);
        if (range) {
          hasPoints = true;
          this.pointsChanged?.(range, frame.timestamp);
        }
      }
      if (end < samples.count && performance.now() - sliceStarted >= FUSION_BUDGET_MS) {
        // Publish each completed batch so pausing can display the partial capture safely.
        await new Promise(resolve => requestAnimationFrame(resolve));
        if (!this.isCurrent(frame)) return null;
        sliceStarted = performance.now();
      }
    }
    this.frames++;
    return { frame, hasPoints };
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
