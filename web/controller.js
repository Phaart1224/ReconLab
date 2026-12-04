import { MathUtils, Vector3 } from 'three';
import {
  ACCEL, BOB_LATERAL, BOB_VERTICAL, COLLISION_PASSES, COLLISION_STEP, DECEL,
  EYE_HEIGHT, GRAVITY, JUMP_SPEED, MAX_DT, MOUSE_SENSITIVITY,
  PITCH_LIMIT, PLAYER_HEIGHT, PLAYER_RADIUS, SPRINT_SPEED, WALK_SPEED, WALK_STEP_LENGTH,
} from './config.js?v=sprint-view';
import { pushOut } from './physics.js';

export const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
export const SPRINT_KEYS = new Set(['ShiftLeft', 'ShiftRight']);
const CONTACT_EPSILON = 1e-5;

export class WalkingController {
  constructor(camera, colliders, spawn, ceiling = Infinity) {
    this.camera = camera;
    this.colliders = colliders;
    this.floorY = 0;
    this.root = new Vector3(spawn.x, 0, spawn.z);
    this.yaw = spawn.yaw;
    this.pitch = 0;
    this.velocity = new Vector3();
    this.verticalSpeed = 0;
    this.grounded = true;
    this.maximumFeetHeight = ceiling - PLAYER_HEIGHT;
    this.velocityChange = new Vector3();
    this.keys = new Set();
    this.sensitivity = MOUSE_SENSITIVITY;
    this.bobEnabled = true;
    this.bobWeight = 0;
    this.sprintMotion = 0;
    this.stride = 0;
    this.update(0);
  }

  look(dx, dy) {
    this.yaw -= dx * this.sensitivity;
    this.pitch = MathUtils.clamp(this.pitch - dy * this.sensitivity, -PITCH_LIMIT, PITCH_LIMIT);
  }

  stop() {
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.sprintMotion = 0;
    this.verticalSpeed = 0;
    this.root.y = this.supportHeight();
    this.grounded = true;
  }

  reset(spawn) {
    this.root.set(spawn.x, 0, spawn.z);
    this.yaw = spawn.yaw;
    this.pitch = 0;
    this.stop();
    this.bobWeight = 0;
    this.stride = 0;
    this.update(0);
  }

  setWorld(colliders, spawn, ceiling, floorY = 0) {
    this.colliders = colliders;
    this.floorY = floorY;
    this.maximumFeetHeight = ceiling - PLAYER_HEIGHT;
    this.reset(spawn);
  }

  jump() {
    if (this.grounded) {
      this.verticalSpeed = JUMP_SPEED;
      this.grounded = false;
      this.bobWeight = 0;
    }
  }

  update(delta) {
    const dt = Math.min(delta, MAX_DT);
    const forward = Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS'));
    const right = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'));
    const isMoving = forward !== 0 || right !== 0;
    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);

    // Ground movement uses yaw only, with local -Z forward.
    this.velocityChange.set(right * cos - forward * sin, 0, -right * sin - forward * cos);
    this.velocityChange.normalize().multiplyScalar(speed).sub(this.velocity);
    this.velocityChange.clampLength(0, (isMoving ? ACCEL : DECEL) * dt);
    this.velocity.add(this.velocityChange);

    this.bumped = false;
    const groundDistance = this.move(dt);
    this.sprintMotion = sprinting && isMoving ? MathUtils.clamp(this.velocity.length() / SPRINT_SPEED, 0, 1) : 0;
    const nextStride = this.stride + groundDistance / WALK_STEP_LENGTH;
    const stepped = this.grounded && Math.floor(nextStride) > Math.floor(this.stride);
    // Two steps complete one lateral cycle. Keep phase bounded while preserving either foot.
    this.stride = nextStride % 2;

    const bobTarget = dt > 0 ? Math.min(groundDistance / (speed * dt), 1) : 0;
    this.bobWeight = MathUtils.lerp(this.bobWeight, bobTarget, 1 - Math.exp(-10 * dt));
    const weight = this.bobEnabled && this.grounded ? this.bobWeight : 0;
    const phase = this.stride * Math.PI * 2;
    const lateral = BOB_LATERAL * weight * Math.sin(phase / 2);
    const vertical = BOB_VERTICAL * weight * Math.sin(phase);
    this.camera.position.set(this.root.x + cos * lateral, this.root.y + EYE_HEIGHT + vertical, this.root.z - sin * lateral);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    return stepped;
  }

  supportHeight() {
    const { x, y, z } = this.root;
    let height = this.floorY;
    for (const collider of this.colliders) {
      if (!collider.walkable || collider.height <= height || collider.height > y + CONTACT_EPSILON) continue;
      if (collider.type === 'circle') {
        if (Math.hypot(x - collider.c[0], z - collider.c[1]) < PLAYER_RADIUS + collider.r) {
          height = collider.height;
        }
      } else {
        const nearestX = MathUtils.clamp(x, collider.lo[0], collider.hi[0]);
        const nearestZ = MathUtils.clamp(z, collider.lo[1], collider.hi[1]);
        if (Math.hypot(x - nearestX, z - nearestZ) < PLAYER_RADIUS) height = collider.height;
      }
    }
    return height;
  }

  moveVertically(dt) {
    const support = this.supportHeight();
    // A descending player can land on the highest intersecting surface beneath their feet.
    const height = this.root.y + this.verticalSpeed * dt - 0.5 * GRAVITY * dt * dt;
    if (height <= support) {
      this.root.y = support;
      this.verticalSpeed = 0;
      this.grounded = true;
    } else if (height >= this.maximumFeetHeight && this.verticalSpeed > 0) {
      this.root.y = this.maximumFeetHeight;
      this.verticalSpeed = 0;
      this.grounded = false;
    } else {
      this.root.y = height;
      this.verticalSpeed -= GRAVITY * dt;
      this.grounded = false;
    }
  }

  move(dt) {
    if (dt === 0) return 0;
    const speed = Math.max(this.velocity.length(), Math.abs(this.verticalSpeed) + GRAVITY * dt);
    const steps = Math.max(1, Math.ceil(speed * dt / COLLISION_STEP));

    const stepTime = dt / steps;
    let groundDistance = 0;
    for (let i = 0; i < steps; i++) {
      const previousX = this.root.x;
      const previousZ = this.root.z;
      const wasGrounded = this.grounded;
      this.root.addScaledVector(this.velocity, stepTime);
      const targetX = this.root.x;
      const targetZ = this.root.z;

      // A furniture side only blocks the player while its vertical span intersects the body.
      const blocking = this.colliders.filter((collider) =>
        this.root.y < collider.height - CONTACT_EPSILON
        && this.root.y + PLAYER_HEIGHT > (collider.minY ?? 0) + CONTACT_EPSILON);
      for (let pass = 0; pass < COLLISION_PASSES; pass++) {
        pushOut(this.root, PLAYER_RADIUS, blocking);
      }

      const dx = this.root.x - previousX;
      const dz = this.root.z - previousZ;
      if (this.root.x !== targetX || this.root.z !== targetZ) {
        if (Math.hypot(this.root.x - targetX, this.root.z - targetZ) > 0.001) this.bumped = true;
        // Follow the resolved displacement so the component along a wall can keep moving.
        this.velocity.set(dx / stepTime, 0, dz / stepTime);
      }
      this.moveVertically(stepTime);
      if (wasGrounded && this.grounded) groundDistance += Math.hypot(dx, dz);
    }
    return groundDistance;
  }
}
