// Sound effects with 3D placement (Web Audio through three.js), same idea as python/sound.py:
//   - THREE.AudioListener sits on an "ears" object at the player's head, turned like the camera
//   - each placed sound is a THREE.PositionalAudio: 'inverse' distance model, equal-power panning
//   - roles, files and gains come from assets/sounds/sounds.json; M mutes
// Browsers start audio only after the first click or key press, so main.js calls resume() then.
import * as THREE from 'three';

const SOUNDS = '../assets/sounds/';
const REF_DISTANCE = 3.0;    // m, full volume inside this distance
const ROLLOFF = 1.0;
const MAX_DISTANCE = 40.0;   // m, silent beyond this
const VOICES = 16;           // positional sounds that can play at the same time

export class Sound {
  constructor(scene) {
    this.ears = new THREE.Object3D();
    this.listener = new THREE.AudioListener();
    this.ears.add(this.listener);
    this.voices = [];
    for (let i = 0; i < VOICES; i++) {
      const v = new THREE.PositionalAudio(this.listener);
      v.setDistanceModel('inverse');
      v.setRefDistance(REF_DISTANCE);
      v.setRolloffFactor(ROLLOFF);
      v.setMaxDistance(MAX_DISTANCE);
      v.panner.panningModel = 'equalpower';
      this.voices.push(v);
    }
    this.next = 0;
    this.roles = {};
    this.buffers = {};
    this.lastTake = new Map();
    this.muted = false;
    this.volume = 1;
    this.time = 0;           // simulation time, set by main.js
    this.log = null;         // an array here records every play() call (used by tests)
    if (scene) this.setScene(scene);
  }

  setScene(scene) {
    this.ears.removeFromParent();
    for (const voice of this.voices) {
      if (voice.isPlaying) voice.stop();
      voice.removeFromParent();
    }
    scene?.add(this.ears, ...this.voices);
  }

  async load(selectedRoles) {
    const roles = await (await fetch(SOUNDS + 'sounds.json?v=training-restored')).json();
    const loader = new THREE.AudioLoader();
    for (const [role, r] of Object.entries(roles)) {
      if (role.startsWith('_') || (selectedRoles && !selectedRoles.includes(role))) continue;
      this.roles[role] = r;
      this.buffers[role] = await Promise.all(r.files.map((f) => loader.loadAsync(SOUNDS + f)));
    }
  }

  resume() {
    if (this.listener.context.state !== 'running') return this.listener.context.resume();
  }

  // call once per frame: ears at the player's head, facing where the camera faces
  setListener(position, cameraQuaternion) {
    this.ears.position.copy(position);
    this.ears.quaternion.copy(cameraQuaternion);
  }

  // play one take of `role` at world position `pos` (null = UI sound, no placement)
  play(role, pos = null, volume = 1) {
    const r = this.roles[role], takes = this.buffers[role];
    if (this.log) this.log.push([this.time, role]);   // test mode: remember what would play
    if (this.muted || !r || !takes || this.listener.context.state !== 'running') return;
    let index = Math.floor(Math.random() * takes.length);
    const previous = this.lastTake.get(role);
    if (takes.length > 1 && previous !== undefined) {
      index = (previous + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length;
    }
    this.lastTake.set(role, index);
    const buffer = takes[index];
    const gain = (r.gain ?? 1) * volume;
    if (pos === null || r.ui) {
      const a = new THREE.Audio(this.listener);
      a.setBuffer(buffer);
      a.setVolume(gain);
      a.play();
      a.source.onended = () => a.disconnect();
      return;
    }
    const v = this.voices[this.next];
    this.next = (this.next + 1) % VOICES;
    if (v.isPlaying) v.stop();
    v.position.copy(pos);
    v.updateMatrixWorld();
    v.setBuffer(buffer);
    v.setVolume(gain);
    v.play();
  }

  setAmbient(volume) {
    if (!this.ambient && volume > 0) {
      const context = this.listener.context;
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const wave = buffer.getChannelData(0);
      for (let i = 0; i < wave.length; i++) {
        const t = 2 * Math.PI * i / context.sampleRate;
        wave[i] = 0.46 * Math.sin(55 * t) + 0.18 * Math.sin(92 * t) + Math.sin(110 * t) * (0.12 + 0.09 * Math.sin(1.5 * t));
      }
      this.ambient = new THREE.Audio(this.listener);
      this.ambient.setBuffer(buffer).setLoop(true).setVolume(0).play();
    }
    if (!this.ambient) return;
    const now = this.listener.context.currentTime;
    this.ambient.gain.gain.setTargetAtTime(volume, now, 0.12);
  }

  toggleMute() {
    this.setVolume(this.volume, !this.muted);
  }

  setVolume(volume, muted = this.muted) {
    this.volume = volume;
    this.muted = muted;
    this.listener.setMasterVolume(muted ? 0 : volume);
    if (this.muted) for (const v of this.voices) if (v.isPlaying) v.stop();
  }
}
