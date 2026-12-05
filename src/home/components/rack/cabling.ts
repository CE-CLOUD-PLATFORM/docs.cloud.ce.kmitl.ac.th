import * as THREE from 'three';
import { CABLE_CHANNEL, FRONT_RAIL_Z, RACK_INNER_HEIGHT } from './layout';
import { PortRegistry, type PortDescriptor } from './portRegistry';
import { HardwareResources } from './resources';

export type CableFabric = 'uplink-fiber' | 'stack/uplink' | 'idrac' | 'oob' | 'vm-broadcom' | 'storage-mellanox' | 'ups-dc';
export const FABRIC_COLORS: Record<CableFabric, string> = {
  'uplink-fiber': '#f97316', 'stack/uplink': '#f59e0b', idrac: '#ef4444',
  oob: '#38bdf8', 'vm-broadcom': '#8b5cf6', 'storage-mellanox': '#10b981', 'ups-dc': '#dc2626',
};
export interface CableSpec {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly fabric: CableFabric;
  readonly color: string;
  readonly radius: number;
  /** Parallel lane within this fabric. Never changes the socket coordinates. */
  readonly lane: number;
  readonly revealStart: number;
  readonly revealEnd: number;
}

/** CE Cloud Rack.pdf, p.2. No inferred connections, splitters or unused NICs. */
function diagram(): readonly CableSpec[] {
  const links: Omit<CableSpec, 'id' | 'color' | 'radius' | 'lane' | 'revealStart' | 'revealEnd'>[] = [];
  const add = (fabric: CableFabric, from: string, to: string) => links.push({ fabric, from, to });
  add('uplink-fiber', 'u40-lc-1', 'router-sfp28-1');
  add('uplink-fiber', 'u40-lc-2', 'router-sfp28-2');
  for (const port of [3, 4]) add('stack/uplink', `sw01-qsfp28-${port}`, `sw02-qsfp28-${port}`);
  for (let i = 0; i < 4; i++) add('stack/uplink', `router-sfp-${9 + i}`, `sw0${i < 2 ? 1 : 2}-qsfp28-${i % 2 + 1}`);
  const servers = ['valve-01', 'vapor-01', 'vapor-02', 'vapor-03'];
  servers.forEach((server, i) => add('idrac', `${server}-idrac`, `sw03-rj45-${41 + i}`));
  servers.forEach((server, i) => add('oob', `${server}-oob-1`, `sw03-rj45-${1 + i}`));
  add('oob', 'router-mgmt', 'sw03-rj45-5');
  for (const [fabric, nic, firstPort] of [
    ['vm-broadcom', 'broadcom', 1], ['storage-mellanox', 'mellanox', 9],
  ] as const) servers.forEach((server, i) => {
    for (const side of [1, 2]) add(fabric, `${server}-${nic}-${side}`, `sw0${side}-sfp28-${firstPort + i}`);
  });
  add('ups-dc', 'ups-dc-out', 'battery-dc-in');
  const lanes = new Map<CableFabric, number>();
  return Object.freeze(links.map((link, i) => {
    const lane = lanes.get(link.fabric) ?? 0; lanes.set(link.fabric, lane + 1);
    const front = i < 8;
    const revealStart = front ? i * 0.026 : 0.43 + (i - 8) * 0.009;
    return Object.freeze({ ...link, id: `${link.from}->${link.to}`, color: FABRIC_COLORS[link.fabric], lane,
      radius: link.fabric === 'ups-dc' ? 0.015 : link.fabric === 'uplink-fiber' ? 0.0045 : link.fabric === 'stack/uplink' ? 0.007 : 0.0055,
      revealStart, revealEnd: front ? revealStart + 0.23 : revealStart + 0.32,
    });
  }));
}
export const CABLE_SPECS = diagram();
export const SOCKET_SEAT_DEPTH = 0.004;
const BOOT_EXIT = 0.132;
const axisZ = new THREE.Vector3(0, 0, 1);

export function validateCableTopology(registry: PortRegistry, specs = CABLE_SPECS): void {
  const used = new Set<string>();
  for (const spec of specs) for (const id of [spec.from, spec.to]) {
    registry.require(id);
    if (used.has(id)) throw new Error(`Socket connected twice: ${id}`);
    used.add(id);
  }
}

export interface CableRoute {
  curve: THREE.CatmullRomCurve3;
  /** Signed rack-local X; undefined for cables dressed entirely along a face. */
  channelX?: number;
  channelZ?: number;
}

/** Round orthogonal service paths before interpolation. Dense support points prevent
 * a long centripetal span from overshooting into a rail, flange or adjoining chassis.
 * Collinear socket leads also guarantee strictly normal entry/exit tangents.
 */
function dressedCurve(rawCorners: THREE.Vector3[]): THREE.CatmullRomCurve3 {
  const corners = rawCorners.filter((point, i) => i === 0 || point.distanceToSquared(rawCorners[i - 1]) > 1e-12);
  const points = [corners[0].clone()];
  const appendLine = (end: THREE.Vector3) => {
    const start = points[points.length - 1].clone();
    const steps = Math.ceil(start.distanceTo(end) / 0.035);
    for (let i = 1; i <= steps; i++) points.push(start.clone().lerp(end, i / steps));
  };
  for (let i = 1; i < corners.length - 1; i++) {
    const prev = corners[i - 1], at = corners[i], next = corners[i + 1];
    const inset = Math.min(0.045, prev.distanceTo(at) * 0.23, next.distanceTo(at) * 0.23);
    const entry = at.clone().lerp(prev, inset / at.distanceTo(prev));
    const exit = at.clone().lerp(next, inset / at.distanceTo(next));
    appendLine(entry);
    const bend = new THREE.QuadraticBezierCurve3(entry, at, exit);
    for (let j = 1; j <= 6; j++) points.push(bend.getPoint(j / 6));
  }
  appendLine(corners[corners.length - 1]);
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.4);
  curve.arcLengthDivisions = Math.max(512, points.length * 5);
  return curve;
}

const seated = (port: PortDescriptor) => port.position.clone().addScaledVector(port.normal, -SOCKET_SEAT_DEPTH);
const along = (port: PortDescriptor, distance: number) => port.position.clone().addScaledVector(port.normal, distance);

/** Route in rack coordinates, accepting live poses as well as canonical registry ports. */
export function createCableRoute(spec: CableSpec, from: PortDescriptor, to: PortDescriptor): CableRoute {
  const sameFace = from.face === to.face;
  // Pulled-out servers must still exit beyond the fixed rear blanking panels
  // before changing height. Otherwise an upward dress can pierce the next U.
  const lead = (port: PortDescriptor) => port.face === 'rear'
    ? Math.max(0.175, port.position.z + FRONT_RAIL_Z + 0.055) : 0.175;
  const first = [seated(from), along(from, BOOT_EXIT), along(from, lead(from))];
  const last = [along(to, lead(to)), along(to, BOOT_EXIT), seated(to)];
  // All face dressing sits outside raised handles, PSUs and the deepest rear cover.
  const faceZ = (port: PortDescriptor) => port.face === 'front'
    ? FRONT_RAIL_Z + 0.205 + spec.lane * 0.012
    : -FRONT_RAIL_Z - 0.205 - spec.lane * 0.012;
  const startZ = faceZ(from), endZ = faceZ(to);
  if (sameFace) {
    const side = spec.fabric === 'uplink-fiber' ? -1 : 1;
    const dressX = spec.fabric === 'ups-dc' ? 0.83 : side * (0.88 + spec.lane * 0.018);
    return { curve: dressedCurve([...first,
      new THREE.Vector3(from.position.x, from.position.y, startZ),
      new THREE.Vector3(dressX, from.position.y, startZ),
      new THREE.Vector3(dressX, to.position.y, endZ),
      new THREE.Vector3(to.position.x, to.position.y, endZ), ...last]) };
  }
  const side = spec.fabric === 'vm-broadcom' || spec.fabric === 'oob' ? -1 : 1;
  // Two fabric bands per side, 4 x 2 lanes per band, inside the actual D-ring void.
  const band = spec.fabric === 'oob' || spec.fabric === 'idrac' ? 1 : 0;
  const channelX = side * (CABLE_CHANNEL.entryX + (spec.lane % 4) * 0.019);
  const channelZ = 0.737 + band * 0.137 + Math.floor(spec.lane / 4) * 0.026;
  // NIC columns are mirrored at the rear. A small face-level fabric offset keeps
  // opposing horizontal dress runs separate even where their X ranges overlap.
  const dressOffset = spec.fabric === 'vm-broadcom' || spec.fabric === 'idrac' ? -0.05 : 0.12;
  const access = (port: PortDescriptor, z: number): THREE.Vector3[] => {
    const portY = port.position.y;
    let bandY = portY + dressOffset;
    const firstRingY = 0.25 - RACK_INNER_HEIGHT / 2;
    const nearestRingY = firstRingY + Math.round((bandY - firstRingY) / 0.60) * 0.60;
    // Move the whole parallel band past a guide, preserving lane spacing.
    // Moving individual leads could collapse them onto unaffected neighbors.
    if (nearestRingY >= bandY - 0.035 && nearestRingY <= bandY + 7 * 0.014 + 0.035) {
      bandY = nearestRingY + 0.05;
    }
    const y = bandY + spec.lane * 0.014;
    const face = port.face === 'front' ? 1 : -1;
    // First approach the narrow passage BETWEEN the outer pillar and rail end
    // inboard of the pillar; then pass the rail OUTBOARD. The channel's back
    // flange is bypassed before entering its open inboard D-ring aperture.
    const pts = [
      along(port, lead(port)),
      new THREE.Vector3(port.position.x, y, along(port, lead(port)).z),
      new THREE.Vector3(port.position.x, y, z),
      new THREE.Vector3(side * CABLE_CHANNEL.entryX, y, z),
      new THREE.Vector3(side * CABLE_CHANNEL.entryX, y, face * CABLE_CHANNEL.railGapZ),
      new THREE.Vector3(side * CABLE_CHANNEL.railBypassX, y, face * CABLE_CHANNEL.railGapZ),
      new THREE.Vector3(side * CABLE_CHANNEL.railBypassX, y, CABLE_CHANNEL.flangeBypassZ),
      new THREE.Vector3(side * CABLE_CHANNEL.entryX, y, CABLE_CHANNEL.flangeBypassZ),
      new THREE.Vector3(side * CABLE_CHANNEL.entryX, y, channelZ),
      new THREE.Vector3(channelX, y, channelZ),
    ];
    return pts.filter((p, i) => i === 0 || p.distanceToSquared(pts[i - 1]) > 1e-12);
  };
  return { channelX, channelZ, curve: dressedCurve([...first, ...access(from, startZ),
    ...access(to, endZ).reverse(), ...last]) };
}

/** The jacket begins INSIDE the boot, rather than drawing a tube through the LC
 * duplex divider / transceiver body. The complete route still ends at the sockets.
 */
class JacketCurve extends THREE.Curve<THREE.Vector3> {
  private readonly inset: number;
  constructor(private readonly route: THREE.CatmullRomCurve3) {
    super(); this.inset = (BOOT_EXIT + SOCKET_SEAT_DEPTH - 0.012) / route.getLength();
  }
  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    return this.route.getPointAt(this.inset + t * (1 - 2 * this.inset), target);
  }
}

function makeConnector(port: PortDescriptor, spec: CableSpec, resources: HardwareResources): THREE.Group {
  const root = new THREE.Group(); root.name = `connector:${port.id}`;
  root.userData.portId = port.id; root.userData.kind = port.kind;
  const metal = resources.material({ color: '#b9c3cb', metalness: 0.92, roughness: 0.30, envMapIntensity: 1.15 });
  const jacket = resources.material({ color: spec.color, roughness: 0.56, metalness: 0.02 });
  const black = resources.material({ color: '#171b21', roughness: 0.68 });
  const box = resources.geometry('cable:box', () => new THREE.BoxGeometry(1, 1, 1));
  const taper = resources.geometry('cable:taper', () => new THREE.CylinderGeometry(0.62, 1, 1, 12).rotateX(Math.PI / 2));
  const ring = resources.geometry('cable:rib', () => new THREE.TorusGeometry(1, 0.10, 4, 12));
  const batches = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material; matrices: THREE.Matrix4[] }>();
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const key = `${geometry.uuid}:${material.uuid}`;
    let batch = batches.get(key);
    if (!batch) { batch = { geometry, material, matrices: [] }; batches.set(key, batch); }
    batch.matrices.push(new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
  };
  const block = (material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => part(box, material, x, y, z, w, h, d);
  const boot = (x: number, z: number, radius: number, length: number) => {
    part(taper, jacket, x, 0, z, radius, radius, length);
    for (let i = 0; i < 3; i++) part(ring, jacket, x, 0, z - length * 0.3 + i * length * 0.22,
      radius * (0.94 - i * 0.10), radius * (0.94 - i * 0.10), radius * 0.8);
  };
  if (port.kind === 'lc-fiber') {
    for (const sign of [-1, 1]) {
      block(jacket, sign * 0.017, 0, 0.001, 0.024, 0.039, 0.078);
      block(black, sign * 0.017, 0.021, 0.014, 0.014, 0.006, 0.035);
      boot(sign * 0.017, 0.068, 0.010, 0.052);
      // Two boots taper into one duplex jacket, with no air gap at the merge.
      const merge = resources.geometry('cable:lc-merge', () => new THREE.CylinderGeometry(0.008, 0.027, 0.044, 12).rotateX(Math.PI / 2));
      if (sign === 1) part(merge, jacket, 0, 0, 0.111, 1, 0.42, 1);
    }
  } else if (port.kind === 'anderson') {
    for (const sign of [-1, 1]) {
      block(sign === -1 ? jacket : black, sign * 0.041, 0, 0.009, 0.069, 0.097, 0.096);
      block(metal, sign * 0.041, -0.033, 0.048, 0.037, 0.009, 0.015);
    }
    block(black, 0, 0, 0.071, 0.108, 0.069, 0.04);
    boot(0, 0.109, 0.027, 0.068);
  } else if (port.kind === 'rj45' || port.kind === 'idrac') {
    const w = port.id.startsWith('sw03-') ? 0.028 : 0.054;
    const plastic = resources.physicalMaterial({ color: '#d9e9f0', transparent: true, opacity: 0.75, transmission: 0.22, thickness: 0.012, ior: 1.49, roughness: 0.25, metalness: 0.02 });
    block(plastic, 0, 0, -0.005, w, 0.038, 0.068);
    block(plastic, 0, 0.022, 0.015, w * 0.52, 0.006, 0.049);
    const gold = resources.material({ color: '#d6b56a', metalness: 0.85, roughness: 0.25 });
    for (let i = 0; i < 8; i++) block(gold, (i - 3.5) * w * 0.095, -0.017, -0.019, w * 0.045, 0.003, 0.024);
    block(jacket, 0, 0, 0.046, w * 0.98, 0.039, 0.043);
    boot(0, 0.097, spec.radius * 1.9, 0.072);
  } else {
    const qsfp = port.kind === 'qsfp28';
    const w = qsfp ? 0.128 : port.id.startsWith('sw0') ? 0.058 : 0.076;
    block(metal, 0, 0, -0.007, w, 0.035, 0.100);
    block(black, 0, 0, 0.043, w * 0.84, 0.029, 0.014);
    // A real U-shaped colored pull bail, not a flat decal.
    for (const sign of [-1, 1]) block(jacket, sign * w * 0.42, -0.020, 0.060, 0.006, 0.008, 0.047);
    block(jacket, 0, -0.020, 0.083, w * 0.90, 0.008, 0.008);
    boot(0, 0.100, spec.radius * 1.9, 0.068);
  }
  for (const { geometry, material, matrices } of batches.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.computeBoundingBox(); mesh.computeBoundingSphere();
    mesh.castShadow = true; mesh.receiveShadow = true;
    resources.instance(mesh); root.add(mesh);
  }
  root.position.copy(port.position);
  root.quaternion.setFromUnitVectors(axisZ, port.normal);
  if (port.aperture) {
    const rj = port.kind === 'rj45' || port.kind === 'idrac';
    const baseWidth = rj ? (port.id.startsWith('sw03-') ? 0.028 : 0.054)
      : port.kind === 'lc-fiber' ? 0.058 : port.kind === 'anderson' ? 0.151
      : port.kind === 'qsfp28' ? 0.128 : port.id.startsWith('sw0') ? 0.058 : 0.076;
    const baseHeight = rj ? 0.038 : port.kind === 'lc-fiber' ? 0.039 : port.kind === 'anderson' ? 0.097 : 0.035;
    root.scale.set(port.aperture.width * 0.88 / baseWidth, port.aperture.height * 0.88 / baseHeight, 1);
  }
  return root;
}

export interface CableBuild extends CableRoute {
  spec: CableSpec;
  jacket: THREE.Mesh<THREE.TubeGeometry, THREE.MeshStandardMaterial>;
  jacketCurve: JacketCurve;
  connectors: readonly [THREE.Group, THREE.Group];
  pulse: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  segments: number;
}
export interface CablingBuild {
  group: THREE.Group;
  cables: CableBuild[];
  /** Call after hardware animation, before render. Resources are owned by HardwareResources. */
  update(progress: number, seconds: number): void;
}

/** Reveal from BOTH seated connectors toward the middle. Both plugs remain seated
 * throughout the draw-in; reversing scroll removes the same segments deterministically.
 */
function jacketGeometry(curve: THREE.CatmullRomCurve3, segments: number, radius: number): THREE.TubeGeometry {
  const geometry = new THREE.TubeGeometry(new JacketCurve(curve), segments, radius, 10, false);
  const original = geometry.index!.array.slice();
  const ordered = geometry.index!.array;
  const stride = 10 * 6;
  for (let i = 0; i < segments; i++) {
    const source = i % 2 === 0 ? i / 2 : segments - 1 - Math.floor(i / 2);
    ordered.set(original.subarray(source * stride, (source + 1) * stride), i * stride);
  }
  geometry.index!.needsUpdate = true;
  return geometry;
}

export function buildCabling(registry: PortRegistry, resources: HardwareResources, live?: {
  rack: THREE.Object3D; sockets: ReadonlyMap<string, THREE.Object3D>;
}): CablingBuild {
  validateCableTopology(registry);
  const group = new THREE.Group(); group.name = 'diagram-cabling'; group.visible = false;
  const pulseGeo = resources.geometry('cable:pulse', () => new THREE.SphereGeometry(1, 8, 6));
  const cables = CABLE_SPECS.map(spec => {
    const from = registry.require(spec.from), to = registry.require(spec.to);
    const route = createCableRoute(spec, from, to);
    const segments = Math.max(160, Math.ceil(route.curve.getLength() * 65));
    const geometry = resources.geometry(`cable:jacket:${spec.id}`, () => jacketGeometry(route.curve, segments, spec.radius));
    const material = resources.material({ color: spec.color, roughness: 0.55, metalness: 0.03,
      emissive: spec.color, emissiveIntensity: 0.06 });
    material.name = `cable jacket: ${spec.fabric}`;
    const jacket = new THREE.Mesh(geometry, material); jacket.name = spec.id;
    jacket.castShadow = true; jacket.receiveShadow = true;
    const connectors = [makeConnector(from, spec, resources), makeConnector(to, spec, resources)] as const;
    const pulseMaterial = resources.material({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.06, roughness: 0.55 });
    const pulse = new THREE.Mesh(pulseGeo, pulseMaterial); pulse.scale.setScalar(spec.radius * 1.45);
    group.add(jacket, ...connectors, pulse);
    return { spec, ...route, jacket, jacketCurve: new JacketCurve(route.curve), connectors, pulse, segments };
  });
  const inverse = new THREE.Matrix4();
  const canonical = new Map(registry.all().map(port => [port.id, port]));
  const poses = new Map(registry.all().map(port => [port.id, { ...port, position: port.position.clone(), normal: port.normal.clone() }]));
  const previousCoords = new Map<string, Float64Array>();
  const resolve = (id: string): PortDescriptor => {
    const port = poses.get(id)!;
    const anchor = live?.sockets.get(id);
    if (anchor) {
      anchor.updateWorldMatrix(true, false);
      anchor.getWorldPosition(port.position).applyMatrix4(inverse);
      port.normal.copy(axisZ).transformDirection(anchor.matrixWorld).transformDirection(inverse);
    } else {
      port.position.copy(canonical.get(id)!.position); port.normal.copy(canonical.get(id)!.normal);
    }
    return port;
  };
  return { group, cables, update(progress, seconds) {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    group.visible = p > 0;
    if (!group.visible) return;
    if (live) { live.rack.updateWorldMatrix(true, false); inverse.copy(live.rack.matrixWorld).invert(); }
    for (const [i, cable] of cables.entries()) {
      const { spec, jacket, connectors, pulse, segments } = cable;
      const from = resolve(spec.from), to = resolve(spec.to);
      const prev = previousCoords.get(spec.id);
      const changed = !prev
        || Math.abs(prev[0] - from.position.x) > 1e-6 || Math.abs(prev[1] - from.position.y) > 1e-6 || Math.abs(prev[2] - from.position.z) > 1e-6
        || Math.abs(prev[3] - to.position.x) > 1e-6 || Math.abs(prev[4] - to.position.y) > 1e-6 || Math.abs(prev[5] - to.position.z) > 1e-6
        || Math.abs(prev[6] - from.normal.x) > 1e-6 || Math.abs(prev[7] - from.normal.y) > 1e-6 || Math.abs(prev[8] - from.normal.z) > 1e-6
        || Math.abs(prev[9] - to.normal.x) > 1e-6 || Math.abs(prev[10] - to.normal.y) > 1e-6 || Math.abs(prev[11] - to.normal.z) > 1e-6;
      if (changed) {
        // First use at the canonical pose needs no allocation; subsequent changes
        // rebuild only the affected route, keeping the tracked GPU geometry owner.
        if (prev || [from, to].some(port => {
          const installed = canonical.get(port.id)!;
          return port.position.distanceToSquared(installed.position) > 1e-12 || port.normal.distanceToSquared(installed.normal) > 1e-12;
        })) {
          Object.assign(cable, createCableRoute(spec, from, to));
          cable.jacketCurve = new JacketCurve(cable.curve);
          const replacement = jacketGeometry(cable.curve, segments, spec.radius);
          // Reuse GPU attributes: BufferGeometry.copy would orphan old WebGL buffers.
          for (const name of ['position', 'normal', 'uv']) {
            const attribute = jacket.geometry.getAttribute(name) as THREE.BufferAttribute;
            attribute.copyArray(replacement.getAttribute(name).array); attribute.needsUpdate = true;
          }
          jacket.geometry.computeBoundingSphere(); jacket.geometry.computeBoundingBox(); replacement.dispose();
        }
        [from, to].forEach((port, index) => {
          connectors[index].position.copy(port.position);
          connectors[index].quaternion.setFromUnitVectors(axisZ, port.normal);
        });
        const coords = prev ?? new Float64Array(12);
        coords[0] = from.position.x; coords[1] = from.position.y; coords[2] = from.position.z;
        coords[3] = to.position.x; coords[4] = to.position.y; coords[5] = to.position.z;
        coords[6] = from.normal.x; coords[7] = from.normal.y; coords[8] = from.normal.z;
        coords[9] = to.normal.x; coords[10] = to.normal.y; coords[11] = to.normal.z;
        if (!prev) previousCoords.set(spec.id, coords);
      }
      const t = THREE.MathUtils.clamp((p - spec.revealStart) / (spec.revealEnd - spec.revealStart), 0, 1);
      const draw = t * t * (3 - 2 * t);
      const count = Math.floor(segments * draw);
      jacket.geometry.setDrawRange(0, count * 60);
      jacket.visible = count > 0;
      connectors.forEach(connector => { connector.visible = count > 0; });
      pulse.visible = t === 1 && spec.fabric !== 'ups-dc';
      if (pulse.visible) {
        const position = ((seconds * 0.17 + i * 0.137) % 1 + 1) % 1;
        // Data indicator stays on the exposed jacket, outside both connectors.
        cable.jacketCurve.getPoint(position, pulse.position);
      }
    }
  } };
}
