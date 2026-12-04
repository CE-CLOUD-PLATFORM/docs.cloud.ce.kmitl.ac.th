import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RACK_INNER_HEIGHT } from './layout';

/** PMREM and its render target have separate lifetimes; the returned cleanup owns both. */
export function installStudio(scene: THREE.Scene, renderer: THREE.WebGLRenderer): () => void {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  let environment: THREE.WebGLRenderTarget;
  try {
    environment = pmrem.fromScene(room, 0.035);
  } finally {
    // RoomEnvironment.dispose() releases meshes' geometry/materials, but not instance buffers.
    room.traverse(object => { if (object instanceof THREE.InstancedMesh) object.dispose(); });
    room.dispose();
    pmrem.dispose();
  }
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.60;

  const lights: THREE.DirectionalLight[] = [];
  const addLight = (color: number, intensity: number, position: [number, number, number]) => {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(...position); scene.add(light); lights.push(light);
    return light;
  };
  const key = addLight(0xfff4e8, 1.426, [5, 9, 8]);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 7, bottom: -7, near: 0.5, far: 30 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.018;
  key.shadow.radius = 3;
  addLight(0xddeaff, 0.589, [-6, 3, 6]);
  addLight(0xe4efff, 0.961, [-4, 6, -8]);
  addLight(0xffffff, 0.744, [3, 7, -5]);
  const hemi = new THREE.HemisphereLight(0xf1f6ff, 0x7b8189, 0.248);
  scene.add(hemi);

  const geometry = new THREE.PlaneGeometry(1, 1);
  const groundY = -RACK_INNER_HEIGHT / 2 - 0.403;
  const shadowMaterial = new THREE.ShadowMaterial({ opacity: 0.13, depthWrite: false });
  const catcher = new THREE.Mesh(geometry, shadowMaterial);
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = groundY;
  catcher.scale.set(12, 12, 1); catcher.receiveShadow = true;
  scene.add(catcher);

  // Premultiplied-looking black alpha falloff works on either white or transparent backgrounds.
  const size = 128, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + 0.5 - size / 2) / (size / 2), (y + 0.5 - size / 2) / (size / 2));
    pixels[(y * size + x) * 4 + 3] = Math.round(255 * Math.pow(Math.max(0, 1 - r * r), 2.5));
  }
  const texture = new THREE.DataTexture(pixels, size, size); texture.needsUpdate = true;
  texture.magFilter = THREE.LinearFilter;
  const contactMaterial = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.24, depthWrite: false });
  const contact = new THREE.Mesh(geometry, contactMaterial);
  contact.rotation.x = -Math.PI / 2; contact.position.y = groundY + 0.001;
  contact.scale.set(3.7, 4.0, 1); scene.add(contact);

  return () => {
    scene.environment = null;
    environment.dispose();
    geometry.dispose(); shadowMaterial.dispose(); contactMaterial.dispose(); texture.dispose();
    lights.forEach(light => { light.dispose(); scene.remove(light); });
    scene.remove(hemi, catcher, contact);
  };
}
