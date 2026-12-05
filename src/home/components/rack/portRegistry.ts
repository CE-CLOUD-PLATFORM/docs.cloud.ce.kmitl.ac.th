import * as THREE from 'three';

export interface PortDescriptor {
  id: string;
  deviceId: string;
  face: 'front' | 'rear';
  kind: 'sfp28' | 'sfp+' | 'qsfp28' | 'rj45' | 'idrac' | 'lc-fiber' | 'anderson';
  /** Socket mouth, in the fully installed rackGroup's local coordinates. */
  position: THREE.Vector3;
  /** Unit vector pointing out of the socket, in rackGroup local coordinates. */
  normal: THREE.Vector3;
  group: string;
  label?: string;
  /** Measured clear opening in rack units, used to size the inserted plug. */
  aperture?: { width: number; height: number };
}

const copyPort = (port: PortDescriptor): PortDescriptor => ({
  ...port, position: port.position.clone(), normal: port.normal.clone(),
  ...(port.aperture ? { aperture: { ...port.aperture } } : {}),
});

/** Insertion-ordered, deterministic socket catalog. Reads cannot mutate the catalog.
 * Installation/pull-out animation never changes these canonical rack-local coordinates.
 * HardwareBuild.sockets supplies live Object3D anchors for animation-aware wiring.
 */
export class PortRegistry {
  private readonly ports = new Map<string, PortDescriptor>();

  get size(): number { return this.ports.size; }

  register(port: PortDescriptor): void {
    if (this.ports.has(port.id)) throw new Error(`Duplicate port: ${port.id}`);
    if (!port.id || !port.deviceId || !port.group) throw new Error('Ports require id, deviceId and group');
    const components = [...port.position.toArray(), ...port.normal.toArray()];
    if (!components.every(Number.isFinite) || port.normal.lengthSq() < 1e-12) {
      throw new Error(`Invalid socket transform: ${port.id}`);
    }
    const stored = copyPort(port);
    stored.normal.normalize();
    this.ports.set(port.id, stored);
  }

  get(id: string): PortDescriptor | undefined {
    const port = this.ports.get(id);
    return port ? copyPort(port) : undefined;
  }

  require(id: string): PortDescriptor {
    const port = this.get(id);
    if (!port) throw new Error(`Unknown port: ${id}`);
    return port;
  }

  getByDevice(deviceId: string, group?: string): PortDescriptor[] {
    return [...this.ports.values()]
      .filter(port => port.deviceId === deviceId && (group === undefined || port.group === group))
      .map(copyPort);
  }

  all(): PortDescriptor[] { return [...this.ports.values()].map(copyPort); }
  clear(): void { this.ports.clear(); }
}
