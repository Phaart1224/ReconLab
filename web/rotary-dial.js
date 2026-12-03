import * as THREE from 'three';

const QUARTER_TURN = Math.PI / 2;
const TURN_DURATION = 0.2;

export class RotaryDial {
  constructor({ x, y, z, yaw = 0, initialStep = 0, action, queueTurns = false }) {
    this.frame = new THREE.Group();
    this.frame.position.set(x, y, z);
    this.frame.rotation.y = yaw;
    this.frame.userData.puzzleAction = action;
    this.rotor = new THREE.Group();
    this.frame.add(this.rotor);
    this.initialStep = initialStep;
    this.queueTurns = queueTurns;
    this.x = x;
    this.y = y;
    this.z = z;
    this.sin = Math.sin(yaw);
    this.cos = Math.cos(yaw);

    const metal = new THREE.MeshStandardMaterial({ color: 0x334b4e, roughness: 0.62 });
    const enamel = new THREE.MeshStandardMaterial({ color: 0xe1d0a3, roughness: 0.52 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x151e20, roughness: 0.82 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.76, 0.13), metal);
    const zero = new THREE.Mesh(new THREE.BoxGeometry(0.043, 0.092, 0.032), enamel);
    zero.position.set(0, 0.29, 0.07);
    this.frame.add(plate, zero);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.09, 28), rubber);
    drum.rotation.x = Math.PI / 2;
    drum.position.z = 0.115;
    const silhouette = new THREE.Shape();
    silhouette.moveTo(-0.025, -0.061);
    silhouette.lineTo(0.025, -0.061);
    silhouette.lineTo(0.025, 0.088);
    silhouette.lineTo(0.064, 0.088);
    silhouette.lineTo(0, 0.178);
    silhouette.lineTo(-0.064, 0.088);
    silhouette.lineTo(-0.025, 0.088);
    silhouette.closePath();
    const needle = new THREE.Mesh(new THREE.ExtrudeGeometry(silhouette, { depth: 0.012, bevelEnabled: false }), enamel);
    needle.position.z = 0.159;
    this.rotor.add(drum, needle);
    this.reset();
  }

  get rotating() { return this.elapsed < TURN_DURATION; }

  turn(direction = 1) {
    if (this.rotating) {
      if (!this.queueTurns || this.pendingTurn) return false;
      this.pendingTurn = direction;
      return true;
    }
    this.direction = direction;
    this.elapsed = 0;
    return true;
  }

  update(dt) {
    if (!this.rotating) return false;
    this.elapsed = Math.min(TURN_DURATION, this.elapsed + dt);
    const fraction = THREE.MathUtils.smoothstep(this.elapsed, 0, TURN_DURATION);
    // Looking at the +Z face, a clockwise turn is a negative local Z rotation.
    this.rotor.rotation.z = -(this.step + this.direction * fraction) * QUARTER_TURN;
    if (this.rotating) return false;
    this.step = (this.step + this.direction + 4) % 4;
    this.rotor.rotation.z = -this.step * QUARTER_TURN;
    if (this.pendingTurn) {
      const next = this.pendingTurn;
      this.pendingTurn = 0;
      this.turn(next);
      return false;
    }
    return true;
  }

  reset() {
    this.step = this.initialStep;
    this.pendingTurn = 0;
    this.elapsed = TURN_DURATION;
    this.rotor.rotation.z = -this.step * QUARTER_TURN;
  }

  containsMovingPoint(x, y, z) {
    const dx = x - this.x;
    const dz = z - this.z;
    const localZ = dx * this.sin + dz * this.cos;
    // The raised moving face is in front of the fixed plate and separate from the zero marker.
    return localZ >= 0.068 && localZ <= 0.193
      && Math.abs(dx * this.cos - dz * this.sin) < 0.234 && Math.abs(y - this.y) < 0.234;
  }
}
