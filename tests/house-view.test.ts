import {
  BoxGeometry,
  Color,
  DirectionalLight,
  InstancedMesh,
  InstancedBufferAttribute,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
} from 'three/webgpu';
import { it, expect } from 'vitest';
import { houseView } from '../src/frontier/world/house-view';

it('keeps visible lots and offscreen shadow casters paired with their own roof and plaster after a turn and reload', () => {
  const scene = new Scene(),
    camera = new PerspectiveCamera(50, 1, 0.1, 50),
    sun = new DirectionalLight();
  sun.position.set(-20, 10, -5);
  sun.target.position.set(-20, 0, -5);
  sun.castShadow = true;
  scene.add(sun);
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 4);
  const roof = new InstancedBufferAttribute(new Float32Array(16), 4);
  mesh.geometry.setAttribute('roofFinish', roof);
  scene.add(mesh);
  const refresh = houseView(scene, camera, [mesh]);
  function fill(xs: number[]) {
    mesh.count = xs.length;
    xs.forEach((x, i) => {
      mesh.setMatrixAt(i, new Matrix4().makeTranslation(x, 0, -5));
      mesh.setColorAt(i, new Color(i, 0, 0));
      roof.setXYZW(i, i, 1, 1, 1);
    });
    mesh.computeBoundingSphere();
    refresh();
  }
  function view(x: number, ids: number[]) {
    camera.position.x = x;
    camera.updateMatrixWorld();
    Reflect.apply(scene.onBeforeRender, scene, [null, scene, camera]);
    expect(mesh.count).toBe(ids.length);
    expect(mesh.visible).toBe(ids.length > 0);
    ids.forEach((id, i) => {
      expect(roof.getX(i)).toBe(id);
      expect(mesh.instanceColor!.getX(i)).toBe(id);
    });
  }
  fill([20, -20, 0, 40]);
  view(0, [1, 2]);
  expect(mesh.instanceMatrix.array[12]).toBe(-20);
  const version = mesh.instanceMatrix.version;
  view(0, [1, 2]);
  expect(mesh.instanceMatrix.version).toBe(version);
  view(20, [0, 1]);
  view(90, [1]);
  view(0, [1, 2]);
  fill([100, 110, 120]);
  view(0, []);
  view(120, [2]);
  fill([0, 1]);
  expect(roof.updateRanges).toHaveLength(0);
  view(0, [0, 1]);
  fill([0]);
  view(0, [0]);
});
