import * as THREE from 'three';
import { CAMERA_VFOV, DISPLAY_HEIGHT, DISPLAY_WIDTH, VOXEL_SIZE } from './config.js';
import { OrbitControls } from './vendor/three-r170/OrbitControls.js';

const PATH_CAPACITY = 4096;
const PATH_DISTANCE = 0.2;
const PATH_ROTATION = 8 * Math.PI / 180;

export class MapView {
  constructor(canvas, map) {
    this.map = map;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x141b24);
    const aspect = DISPLAY_WIDTH / DISPLAY_HEIGHT;
    this.camera = new THREE.PerspectiveCamera(49, aspect, 0.1, 60);
    this.camera.position.set(5.2, 5.2, 7.2);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 1, -0.5);
    this.controls.minDistance = 0.6;
    this.controls.maxDistance = 25;
    this.controls.update();
    this.controls.saveState();
    this.controls.enabled = false;

    this.viewerHelpers = new THREE.Group();
    this.scene.add(this.viewerHelpers);
    const grid = new THREE.GridHelper(12, 24, 0x536674, 0x293a48);
    grid.position.y = -0.04;
    this.viewerHelpers.add(grid);

    this.pointGeometry = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(map.positions, 3).setUsage(THREE.DynamicDrawUsage);
    this.colors = new THREE.BufferAttribute(map.colors, 3).setUsage(THREE.DynamicDrawUsage);
    this.pointGeometry.setAttribute('position', this.positions);
    this.pointGeometry.setAttribute('color', this.colors);
    const points = new THREE.Points(this.pointGeometry, new THREE.PointsMaterial({
      vertexColors: true,
      size: VOXEL_SIZE,
      sizeAttenuation: true,
    }));
    points.frustumCulled = false;
    this.scene.add(points);

    this.pathGeometry = new THREE.BufferGeometry();
    this.path = new THREE.BufferAttribute(new Float32Array(PATH_CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.pathGeometry.setAttribute('position', this.path);
    const trajectory = new THREE.Line(this.pathGeometry, new THREE.LineBasicMaterial({ color: 0x62e6cc }));
    trajectory.frustumCulled = false;
    this.viewerHelpers.add(trajectory);

    // The sensor marker draws a short frustum so its direction is visible in the orbit view.
    const z = -0.35;
    const y = -z * Math.tan(THREE.MathUtils.degToRad(CAMERA_VFOV / 2));
    const x = y * aspect;
    const corners = [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
    const segments = corners.flatMap((corner, index) => [0, 0, 0, ...corner, ...corner, ...corners[(index + 1) % 4]]);
    const frustumGeometry = new THREE.BufferGeometry();
    frustumGeometry.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
    this.frustum = new THREE.LineSegments(frustumGeometry, new THREE.LineBasicMaterial({ color: 0xffca84 }));
    this.frustum.matrixAutoUpdate = false;
    this.viewerHelpers.add(this.frustum);
    this.position = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    this.pathPosition = new THREE.Vector3();
    this.pathRotation = new THREE.Quaternion();

    this.reset();
  }

  addFrame(frame, range) {
    if (range) {
      this.firstChanged = Math.min(this.firstChanged, range.first);
      this.lastChanged = Math.max(this.lastChanged, range.last);
    }

    this.frustum.matrix.fromArray(frame.cameraWorld);
    this.frustum.matrixWorldNeedsUpdate = true;
    this.frustum.visible = true;
    this.position.setFromMatrixPosition(this.frustum.matrix);
    this.rotation.setFromRotationMatrix(this.frustum.matrix).normalize();
    if (this.pathCount < PATH_CAPACITY && (this.pathCount === 0
        || this.position.distanceToSquared(this.pathPosition) >= PATH_DISTANCE ** 2
        || this.rotation.angleTo(this.pathRotation) >= PATH_ROTATION)) {
      this.path.setXYZ(this.pathCount++, this.position.x, this.position.y, this.position.z);
      this.pathPosition.copy(this.position);
      this.pathRotation.copy(this.rotation);
      this.path.needsUpdate = true;
    }
  }

  reset() {
    this.firstChanged = Infinity;
    this.lastChanged = -1;
    this.pathCount = 0;
    this.pointGeometry.setDrawRange(0, 0);
    this.pathGeometry.setDrawRange(0, 0);
    this.frustum.visible = false;
  }

  dispose() {
    this.controls.dispose();
    this.scene.traverse((object) => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    this.scene.clear();
  }

  render(renderer, camera = this.camera) {
    if (this.lastChanged >= this.firstChanged) {
      const offset = this.firstChanged * 3;
      const count = (this.lastChanged - this.firstChanged + 1) * 3;
      for (const attribute of [this.positions, this.colors]) {
        attribute.addUpdateRange(offset, count);
        attribute.needsUpdate = true;
      }
      this.firstChanged = Infinity;
      this.lastChanged = -1;
    }
    this.pointGeometry.setDrawRange(0, this.map.size);
    this.pathGeometry.setDrawRange(0, this.pathCount);
    this.viewerHelpers.visible = camera === this.camera;
    renderer.render(this.scene, camera);
  }
}
