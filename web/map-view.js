import * as THREE from 'three';
import { SENSOR_VFOV, DISPLAY_HEIGHT, DISPLAY_WIDTH } from './config.js?v=beam';
import { OrbitControls } from './vendor/three-r170/OrbitControls.js';

const PATH_CAPACITY = 4096;
const PATH_DISTANCE = 0.2;
const ORTHO_HEIGHT = 4.4;
const PATH_ROTATION = 8 * Math.PI / 180;

export class MapView {
  constructor(canvas, map, orthographicViewer = false, topViewWidth = 0, showCameraPath = true) {
    this.map = map;
    this.orthographicViewer = orthographicViewer;
    this.topViewer = topViewWidth > 0;
    this.topActive = false;
    this.showCameraPath = showCameraPath;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x141b24);
    const aspect = DISPLAY_WIDTH / DISPLAY_HEIGHT;
    this.camera = new THREE.PerspectiveCamera(49, aspect, 0.1, 60);
    this.camera.position.set(5.2, 5.2, 7.2);
    this.orthoCamera = orthographicViewer ? new THREE.OrthographicCamera(
      -ORTHO_HEIGHT * aspect / 2, ORTHO_HEIGHT * aspect / 2, ORTHO_HEIGHT / 2, -ORTHO_HEIGHT / 2, 0.1, 60,
    ) : null;
    const halfWidth = topViewWidth / 2;
    this.topCamera = this.topViewer ? new THREE.OrthographicCamera(-halfWidth, halfWidth,
      halfWidth / aspect, -halfWidth / aspect, 0.08, 12) : null;
    if (this.topCamera) {
      // Start below the ceiling and keep -Z at the top of the display.
      this.topCamera.position.set(0, 2.48, 0);
      this.topCamera.up.set(0, 0, -1);
      this.topCamera.lookAt(0, 0, 0);
    }
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 1, -0.5);
    if (orthographicViewer) {
      this.camera.position.set(5.5, 2.65, 5.5);
      this.controls.target.set(0, 1.35, 0);
    }
    this.controls.minZoom = 0.5;
    this.controls.maxZoom = 4;
    this.controls.minDistance = 0.6;
    this.controls.maxDistance = 25;
    this.controls.update();
    this.controls.saveState();
    this.controls.enabled = false;
    this.controls.addEventListener('change', () => { this.viewerDirty = true; });

    this.viewerHelpers = new THREE.Group();
    this.scene.add(this.viewerHelpers);
    const grid = new THREE.GridHelper(16, 32, 0x536674, 0x293a48);
    grid.position.y = -0.04;
    this.viewerHelpers.add(grid);

    this.pointGeometry = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(map.positions, 3).setUsage(THREE.DynamicDrawUsage);
    this.colors = new THREE.BufferAttribute(map.colors, 3).setUsage(THREE.DynamicDrawUsage);
    this.createdAt = new THREE.BufferAttribute(map.createdAt, 1).setUsage(THREE.DynamicDrawUsage);
    this.pointGeometry.setAttribute('position', this.positions);
    this.pointGeometry.setAttribute('color', this.colors);
    this.pointGeometry.setAttribute('createdAt', this.createdAt);
    const pointMaterial = new THREE.PointsMaterial({
      vertexColors: true,
      size: map.voxelSize,
      sizeAttenuation: true,
    });
    this.pointTime = { value: 0 };
    this.highlightStrength = { value: 1 };
    this.section = null;
    this.sectionBounds = { value: new THREE.Vector2(-1e6, 1e6) };
    this.viewerDirection = new THREE.Vector3();
    this.recordBounds = { value: new THREE.Vector4() };
    this.recordNormal = { value: new THREE.Vector2() };
    this.sectionCursor = new THREE.Vector3();
    const traceGeometry = new THREE.BufferGeometry();
    traceGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3));
    this.sectionTrace = new THREE.Line(traceGeometry, new THREE.LineBasicMaterial({ color: 0xffdf83, depthTest: false }));
    this.sectionTrace.frustumCulled = false;
    this.sectionTrace.visible = false;
    this.sectionTrace.renderOrder = 5;
    this.scene.add(this.sectionTrace);
    pointMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.pointTime = this.pointTime;
      shader.uniforms.highlightStrength = this.highlightStrength;
      shader.uniforms.sectionBounds = this.sectionBounds;
      shader.uniforms.recordBounds = this.recordBounds;
      shader.uniforms.recordNormal = this.recordNormal;
      shader.vertexShader = `
        uniform float pointTime;
        uniform float highlightStrength;
        uniform vec2 sectionBounds;
        uniform vec4 recordBounds;
        uniform vec2 recordNormal;
        attribute float createdAt;
        ${shader.vertexShader.replace('#include <color_vertex>', `
          #include <color_vertex>
          float age = max(0.0, pointTime - createdAt);
          float flash = exp(-age / 0.34) * highlightStrength;
          vColor.rgb = mix(vColor.rgb, vec3(0.025, 0.72, 0.88), flash);
        `).replace('#include <project_vertex>', `
          #include <project_vertex>
          if (position.y < sectionBounds.x || position.y > sectionBounds.y) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          if (recordBounds.w > 0.0) {
            vec3 delta = position - recordBounds.xyz;
            float depth = dot(delta.xz, recordNormal);
            float lateral = dot(delta.xz, vec2(recordNormal.y, -recordNormal.x));
            if (depth < -0.08 || depth > 0.14 || abs(lateral) > 0.56 || abs(delta.y) > 0.55)
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          }
        `)}
      `;
    };
    this.pointMaterial = pointMaterial;
    const points = new THREE.Points(this.pointGeometry, pointMaterial);
    points.frustumCulled = false;
    this.scene.add(points);

    this.pathGeometry = new THREE.BufferGeometry();
    this.path = new THREE.BufferAttribute(new Float32Array(PATH_CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.pathGeometry.setAttribute('position', this.path);
    const trajectory = new THREE.Line(this.pathGeometry, new THREE.LineBasicMaterial({ color: 0x62e6cc }));
    trajectory.frustumCulled = false;
    trajectory.visible = showCameraPath;
    this.viewerHelpers.add(trajectory);

    // The sensor marker draws a short frustum so its direction is visible in the orbit view.
    const z = -0.35;
    const y = -z * Math.tan(THREE.MathUtils.degToRad(SENSOR_VFOV / 2));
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

  markPoints(range, timestamp) {
    this.viewerDirty = true;
    this.firstChanged = Math.min(this.firstChanged, range.first);
    this.lastChanged = Math.max(this.lastChanged, range.last);
    if (range.birthLast >= range.birthFirst) {
      this.birthFirst = Math.min(this.birthFirst, range.birthFirst);
      this.birthLast = Math.max(this.birthLast, range.birthLast);
      this.highlightUntil = timestamp + 2000;
    }
  }

  addFrame(frame) {
    this.setMarker(frame.cameraWorld);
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

  setMarker(matrix) {
    this.frustum.matrix.fromArray(matrix);
    this.frustum.matrixWorldNeedsUpdate = true;
    this.frustum.visible = this.showCameraPath;
    this.viewerDirty = true;
  }

  get viewerCamera() {
    return this.topActive ? this.topCamera : this.controls.object;
  }

  setOrthographic(enabled) {
    if (!this.orthoCamera) return;
    const camera = enabled ? this.orthoCamera : this.camera;
    this.controls.object = camera;
    this.controls.target.set(0, 1.35, 0);
    camera.position.set(5.5, 2.65, 5.5);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    this.controls.update();
    this.viewerDirty = true;
  }

  focusRecord(record) {
    this.focusedRecord = record;
    if (record) {
      this.controls.target.fromArray(record.center);
      this.controls.object.position.fromArray(record.normal).multiplyScalar(1.9).add(this.controls.target);
      this.controls.update();
    } else {
      this.controls.reset();
    }
    this.viewerDirty = true;
  }

  get recordFocus() { return this.focusedRecord?.id; }

  setSection(section) {
    this.section = section;
    this.setSectionTrace([]);
  }

  setSectionTrace(marks) {
    const positions = this.sectionTrace.geometry.attributes.position;
    marks.forEach(([x, y, z], i) => positions.setXYZ(i, x, y, z));
    positions.needsUpdate = true;
    this.sectionTrace.geometry.setDrawRange(0, marks.length);
    this.viewerDirty = true;
  }

  sectionPoint(x, y) {
    this.topCamera.updateMatrixWorld(true);
    return this.sectionCursor.set(x, y, 0).unproject(this.topCamera);
  }

  projectionAligned() {
    if (!this.viewerCamera.isOrthographicCamera || !this.orthographicViewer) return false;
    const camera = this.viewerCamera;
    camera.getWorldDirection(this.viewerDirection);
    const { target } = this.controls;
    return -this.viewerDirection.z > 0.996 && Math.abs(target.x) < 0.45 && Math.abs(target.y - 1.35) < 0.40
      && camera.zoom <= 1.7;
  }

  setTop(enabled) {
    if (!this.topCamera) return;
    this.topActive = enabled;
    this.viewerDirty = true;
  }

  reset() {
    this.firstChanged = Infinity;
    this.lastChanged = -1;
    this.birthFirst = Infinity;
    this.birthLast = -1;
    this.viewerDirty = true;
    this.highlightUntil = -Infinity;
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

  needsViewerRender(reducedMotion) {
    return this.viewerDirty || this.highlightStrength.value !== Number(!reducedMotion)
      || (!reducedMotion && this.pointTime.value * 1000 < this.highlightUntil);
  }

  render(renderer, camera = this.viewerCamera, time = performance.now(), reducedMotion = false) {
    const viewing = camera === this.viewerCamera;
    if (viewing && !this.needsViewerRender(reducedMotion)) return;
    this.viewerDirty = !viewing;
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
    if (this.birthLast >= this.birthFirst) {
      this.createdAt.addUpdateRange(this.birthFirst, this.birthLast - this.birthFirst + 1);
      this.createdAt.needsUpdate = true;
      this.birthFirst = Infinity;
      this.birthLast = -1;
    }
    this.pointTime.value = time / 1000;
    this.highlightStrength.value = reducedMotion ? 0 : 1;
    this.pointGeometry.setDrawRange(0, this.map.size);
    this.pathGeometry.setDrawRange(0, this.pathCount);
    const record = viewing ? this.focusedRecord : null;
    this.viewerHelpers.visible = viewing && !record && !this.orthographicViewer && !this.topViewer;
    this.recordBounds.value.w = Number(!!record);
    if (record) {
      this.recordBounds.value.set(...record.center, 1);
      this.recordNormal.value.set(record.normal[0], record.normal[2]);
    }
    this.pointMaterial.size = camera.isOrthographicCamera
      ? this.map.voxelSize * DISPLAY_HEIGHT * camera.zoom / (camera.top - camera.bottom)
      : this.map.voxelSize * (record ? 1.9 : 1);
    const section = viewing ? this.section : null;
    this.sectionTrace.visible = !!section && this.topActive;
    this.sectionBounds.value.set(section ? section.y - 0.105 : -1e6, section ? section.y + 0.105 : 1e6);
    renderer.render(this.scene, camera);
  }
}
