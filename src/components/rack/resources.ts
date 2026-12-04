import * as THREE from 'three';

/** One owner per viewer; caches shared primitives and disposes each GPU resource once. */
export class HardwareResources {
  disposed = false;
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly instances = new Set<THREE.InstancedMesh>();

  geometry<T extends THREE.BufferGeometry>(key: string, create: () => T): T {
    if (!this.geometries.has(key)) this.geometries.set(key, create());
    return this.geometries.get(key) as T;
  }

  material(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const material = new THREE.MeshStandardMaterial(params);
    this.materials.add(material);
    return material;
  }

  physicalMaterial(params: THREE.MeshPhysicalMaterialParameters): THREE.MeshPhysicalMaterial {
    const material = new THREE.MeshPhysicalMaterial(params);
    this.materials.add(material);
    return material;
  }

  texture(key: string, create: () => THREE.Texture): THREE.Texture {
    if (!this.textures.has(key)) this.textures.set(key, create());
    return this.textures.get(key)!;
  }

  instance(mesh: THREE.InstancedMesh): void { this.instances.add(mesh); }

  dispose(): void {
    this.disposed = true;
    this.instances.forEach(mesh => mesh.dispose());
    this.geometries.forEach(geometry => geometry.dispose());
    this.materials.forEach(material => material.dispose());
    this.textures.forEach(texture => texture.dispose());
    this.instances.clear();
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
  }
}
