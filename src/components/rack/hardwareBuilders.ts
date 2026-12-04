import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { RackEquipmentItem } from '../../data/equipment';
import { PortRegistry, type PortDescriptor } from './portRegistry';
import { HardwareResources } from './resources';
import { photoMaterial } from './photoPbr';
import photoPorts from './photoPorts.json';
import { AUXILIARY_RACK_FIXTURES } from '../../data/equipment';
import {
  UNIT_HEIGHT, CHASSIS_WIDTH, MAX_CHASSIS_DEPTH, FRONT_RAIL_Z,
  RACK_INNER_HEIGHT, RACK_OUTER_WIDTH, RACK_OUTER_DEPTH, getUnitCenterY,
} from './layout';

export interface HardwareBuild {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  /** Live socket mouth transforms, parented to the device for Pass 2 cable animation. */
  sockets: Map<string, THREE.Object3D>;
}
type Material = THREE.MeshStandardMaterial;
type Hole = { x: number; y: number; w: number; h: number };
type Socket = Hole & {
  id: string; kind: PortDescriptor['kind']; group: string; label?: string;
};
const identity = new THREE.Matrix4();
const axisZ = new THREE.Vector3(0, 0, 1);

/** One draw per geometry/material pair per device. All repeated details are instances,
 * including cage walls, contacts, screws, LEDs, louvers and honeycomb cells.
 */
class Parts {
  private readonly batches = new Map<string, { geometry: THREE.BufferGeometry; material: Material; matrices: THREE.Matrix4[] }>();
  constructor(readonly root: THREE.Group, readonly resources: HardwareResources) {}

  part(key: string, geometry: THREE.BufferGeometry, material: Material,
    x: number, y: number, z: number, w = 1, h = 1, d = 1,
    frame = identity, rotation = new THREE.Quaternion()): void {
    const batchKey = `${key}:${material.uuid}`;
    let batch = this.batches.get(batchKey);
    if (!batch) {
      batch = { geometry, material, matrices: [] };
      this.batches.set(batchKey, batch);
    }
    batch.matrices.push(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), rotation, new THREE.Vector3(w, h, d),
    ).premultiply(frame));
  }

  box(material: Material, x: number, y: number, z: number,
    w: number, h: number, d: number, frame = identity, bevel = false): void {
    const key = bevel ? 'beveled-box' : 'box';
    const geometry = this.resources.geometry(key, () => bevel
      ? new RoundedBoxGeometry(1, 1, 1, 1, 0.045) : new THREE.BoxGeometry(1, 1, 1));
    this.part(key, geometry, material, x, y, z, w, h, d, frame);
  }

  disc(material: Material, x: number, y: number, z: number,
    radius: number, depth: number, frame = identity): void {
    const geometry = this.resources.geometry('disc', () =>
      new THREE.CylinderGeometry(1, 1, 1, 16).rotateX(Math.PI / 2));
    this.part('disc', geometry, material, x, y, z, radius, radius, depth, frame);
  }

  ring(material: Material, x: number, y: number, z: number,
    radius: number, frame = identity): void {
    const geometry = this.resources.geometry('ring', () => new THREE.TorusGeometry(1, 0.055, 5, 24));
    this.part('ring', geometry, material, x, y, z, radius, radius, radius, frame);
  }

  hex(material: Material, x: number, y: number, z: number,
    radius: number, depth: number, frame = identity): void {
    const geometry = this.resources.geometry('hex-cell', () => {
      const shape = new THREE.Shape();
      const hole = new THREE.Path();
      for (let i = 0; i <= 6; i++) {
        const a = i * Math.PI / 3;
        if (i === 0) { shape.moveTo(Math.cos(a), Math.sin(a)); hole.moveTo(Math.cos(-a) * 0.79, Math.sin(-a) * 0.79); }
        else { shape.lineTo(Math.cos(a), Math.sin(a)); hole.lineTo(Math.cos(-a) * 0.79, Math.sin(-a) * 0.79); }
      }
      shape.holes.push(hole);
      return new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, steps: 1 });
    });
    this.part('hex-cell', geometry, material, x, y, z, radius, radius, depth, frame);
  }

  /** A genuine metal plate with through-holes, rather than a painted black rectangle. */
  panel(key: string, material: Material, w: number, h: number, holes: Hole[], frame: THREE.Matrix4, photoUV = false): void {
    const geometry = this.resources.geometry(key, () => {
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2, -h / 2); shape.lineTo(w / 2, -h / 2);
      shape.lineTo(w / 2, h / 2); shape.lineTo(-w / 2, h / 2); shape.closePath();
      holes.forEach(({ x, y, w: hw, h: hh }) => {
        const hole = new THREE.Path();
        hole.moveTo(x - hw / 2, y - hh / 2); hole.lineTo(x - hw / 2, y + hh / 2);
        hole.lineTo(x + hw / 2, y + hh / 2); hole.lineTo(x + hw / 2, y - hh / 2); hole.closePath();
        shape.holes.push(hole);
      });
      const result = new THREE.ExtrudeGeometry(shape, {
        depth: 0.012, bevelEnabled: true, bevelThickness: 0.0015,
        bevelSize: 0.0015, bevelSegments: 1, steps: 1, curveSegments: 1,
      }).translate(0, 0, -0.012);
      if (photoUV) {
        const positions = result.getAttribute('position'), uv = result.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setXY(i, positions.getX(i) / w + 0.5, positions.getY(i) / h + 0.5);
      }
      return result;
    });
    this.part(key, geometry, material, 0, 0, 0, 1, 1, 1, frame);
  }

  flush(): void {
    this.batches.forEach(({ geometry, material, matrices }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      mesh.computeBoundingBox(); mesh.computeBoundingSphere();
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.name = `hardware:${geometry.type}:${material.name}`;
      this.resources.instance(mesh);
      this.root.add(mesh);
    });
    this.batches.clear();
  }
}

interface Palette {
  body: Material; face: Material; metal: Material; dark: Material; rubber: Material;
  gold: Material; green: Material; blue: Material; amber: Material; orange: Material;
  aqua: Material; screen: Material;
}

function palette(resources: HardwareResources, light: boolean, color: string): Palette {
  const make = (name: string, params: THREE.MeshStandardMaterialParameters) => {
    const material = resources.material(params); material.name = name; return material;
  };
  // A shared, deterministic micrograin normal map. Only a surface finish, never hardware imagery.
  const grain = resources.texture('brushed-aluminum-normal', () => {
    const width = 64, height = 64;
    const pixels = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      pixels[offset] = 128;
      pixels[offset + 1] = 123 + ((y * 17 + x % 3) % 11);
      pixels[offset + 2] = 255; pixels[offset + 3] = 255;
    }
    const texture = new THREE.DataTexture(pixels, width, height);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(5, 2); texture.needsUpdate = true;
    return texture;
  });
  const lamp = (name: string, lampColor: string) => make(name, {
    color: lampColor, emissive: lampColor, emissiveIntensity: 0.45, roughness: 0.24, metalness: 0.15,
  });
  return {
    body: make('galvanized chassis', { color: light ? '#b5bdc3' : '#62696e', roughness: 0.48, metalness: 0.76, normalMap: grain, normalScale: new THREE.Vector2(0.12, 0.24) }),
    face: make(light ? 'brushed aluminum' : 'anodized bezel', {
      color: light ? '#cbd1d5' : '#30363b', roughness: light ? 0.3 : 0.38,
      metalness: 0.88, normalMap: grain, normalScale: new THREE.Vector2(0.22, 0.45),
    }),
    metal: make('nickel cage / latch', { color: '#9da7ad', metalness: 0.92, roughness: 0.28 }),
    dark: make('socket interior', { color: '#080d11', roughness: 0.93, metalness: 0.08 }),
    rubber: make('molded black polymer', { color: '#171d22', roughness: 0.65, metalness: 0.1 }),
    gold: make('gold plated contacts', { color: '#bda365', roughness: 0.28, metalness: 0.85 }),
    green: lamp('link LED', '#70ce8b'), blue: lamp('ID LED', '#4ea3e8'),
    amber: lamp('amber status', '#dca650'),
    orange: make('PSU release tab', { color: '#df813b', roughness: 0.43, metalness: 0.12 }),
    aqua: make('LC coupler polymer', { color: '#44bebc', roughness: 0.38, metalness: 0.12 }),
    screen: make('backlit LCD', { color: '#245a70', emissive: '#2c92bd', emissiveIntensity: 0.65, roughness: 0.22, metalness: 0.2 }),
  };
}

function faceFrame(z: number, rear = false): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(rear ? Math.PI : 0).setPosition(0, 0, z);
}
function bolt(parts: Parts, p: Palette, x: number, y: number, frame: THREE.Matrix4): void {
  parts.disc(p.dark, x, y, 0.004, 0.015, 0.007, frame);
  parts.disc(p.metal, x, y, 0.011, 0.010, 0.01, frame);
  parts.box(p.dark, x, y, 0.017, 0.011, 0.0025, 0.002, frame);
  parts.box(p.dark, x, y, 0.017, 0.0025, 0.011, 0.002, frame);
}

function fan(parts: Parts, p: Palette, x: number, y: number, r: number, frame: THREE.Matrix4): void {
  parts.disc(p.dark, x, y, -0.024, r, 0.02, frame);
  for (let ring = 1; ring <= 4; ring++) parts.ring(p.metal, x, y, 0.006, r * ring / 4, frame);
  parts.disc(p.rubber, x, y, -0.006, r * 0.22, 0.024, frame);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    parts.box(p.rubber, x + Math.cos(a) * r * 0.48, y + Math.sin(a) * r * 0.48,
      -0.013, r * 0.36, r * 0.3, 0.014, frame, true);
  }
  parts.box(p.metal, x, y, 0.009, r * 1.95, 0.003, 0.005, frame);
  parts.box(p.metal, x, y, 0.009, 0.003, r * 1.95, 0.005, frame);
}

function socket(parts: Parts, p: Palette, spec: Socket, frame: THREE.Matrix4,
  face: PortDescriptor['face'], deviceId: string, registry: PortRegistry,
  sockets: Map<string, THREE.Object3D>): void {
  const { x, y, w, h, kind } = spec;
  const rj = kind === 'rj45' || kind === 'idrac';
  const fiber = kind === 'lc-fiber';
  const dc = kind === 'anderson';
  const depth = dc ? 0.07 : 0.085;
  const wall = dc ? 0.009 : fiber ? 0.005 : 0.0035;
  const material = dc ? p.orange : fiber ? p.aqua : p.metal;
  const mouth = 0.018;
  // Four cage walls extend from the visible lip deep into the chassis.
  for (const sx of [-1, 1]) parts.box(material, x + sx * (w / 2 - wall / 2), y,
    mouth - depth / 2, wall, h, depth, frame);
  for (const sy of [-1, 1]) parts.box(material, x, y + sy * (h / 2 - wall / 2),
    mouth - depth / 2, w, wall, depth, frame);
  parts.box(p.dark, x, y, mouth - depth, w - wall * 2, h - wall * 2, 0.006, frame);
  if (fiber || dc) {
    parts.box(material, x, y, mouth - depth / 2, wall, h, depth, frame);
    for (const sx of [-1, 1]) {
      if (dc) parts.disc(p.gold, x + sx * w * 0.23, y, mouth - depth * 0.7, h * 0.18, 0.012, frame);
      else {
        parts.box(p.rubber, x + sx * w * 0.22, y, mouth - depth * 0.65, w * 0.29, h * 0.65, 0.012, frame);
        parts.disc(p.metal, x + sx * w * 0.22, y, mouth - depth * 0.6, h * 0.16, 0.012, frame);
      }
    }
  } else {
    const contacts = rj ? 8 : 10;
    for (let i = 0; i < contacts; i++) parts.box(p.gold,
      x + (i - (contacts - 1) / 2) * (w * 0.7 / contacts), y - h * 0.28,
      mouth - depth * 0.72, w * 0.028, 0.003, depth * 0.25, frame);
    // RJ latch recess / SFP spring retention and cage lip.
    parts.box(p.rubber, x, y + h * 0.29, mouth - 0.012, w * (rj ? 0.42 : 0.66), h * 0.19, 0.018, frame);
    parts.box(material, x, y - h / 2, mouth + 0.001, w + 0.004, 0.004, 0.006, frame);
    // Keep socket lips unlit; only measured real LED locations glow below.
  }
  const anchor = new THREE.Object3D();
  anchor.name = spec.id; anchor.userData.portId = spec.id;
  anchor.position.set(x, y, mouth).applyMatrix4(frame);
  anchor.quaternion.setFromRotationMatrix(frame);
  parts.root.add(anchor); sockets.set(spec.id, anchor);
  registry.register({
    id: spec.id, deviceId, face, kind, group: spec.group, label: spec.label,
    aperture: { width: w - wall * 2, height: h - wall * 2 },
    position: anchor.position.clone().add(parts.root.position),
    normal: axisZ.clone().transformDirection(frame),
  });
}

function socketHoles(specs: Socket[]): Hole[] {
  return specs.map(({ x, y, w, h }) => ({ x, y, w: w + 0.003, h: h + 0.003 }));
}

/** The catalog stores image-space coordinates; faceFrame mirrors local X at the rear.
 * This keeps the image UVs, aperture geometry and live cable anchors in one transform.
 */
function measuredSockets(deviceId: string, face: PortDescriptor['face'], h: number): Socket[] {
  return photoPorts.filter(port => port.deviceId === deviceId && port.face === face).map(port => ({
    id: port.id, kind: port.kind as PortDescriptor['kind'], group: port.group,
    x: (port.u - 0.5) * CHASSIS_WIDTH, y: (port.v - 0.5) * h,
    w: port.width * CHASSIS_WIDTH, h: port.height * h,
  }));
}

function photoFace(parts: Parts, material: Material, key: string, h: number, specs: Socket[], frame: THREE.Matrix4) {
  parts.panel(key, material, CHASSIS_WIDTH, h, socketHoles(specs), frame, true);
}

/** A raised piece of the original photo, with the exact global UV crop. Its side
 * walls cast real shadows; labels, handles and bezel features never get repainted.
 */
function photoAccent(parts: Parts, p: Palette, material: Material, key: string,
  h: number, u: number, v: number, uw: number, vh: number, depth: number, frame: THREE.Matrix4) {
  const x = (u - 0.5) * CHASSIS_WIDTH, y = (v - 0.5) * h;
  const w = uw * CHASSIS_WIDTH, ah = vh * h;
  parts.box(p.rubber, x, y, depth / 2 - 0.001, w, ah, depth, frame, true);
  const geometry = parts.resources.geometry(key, () => {
    const g = new THREE.PlaneGeometry(w, ah);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + (uv.getX(i) - 0.5) * uw, v + (uv.getY(i) - 0.5) * vh);
    return g;
  });
  parts.part(key, geometry, material, x, y, depth + 0.0005, 1, 1, 1, frame);
}

/** R6515 security grille: open metal cells stand off the original drive-caddy photo. */
function dell1UBezel(parts: Parts, p: Palette, h: number, front: THREE.Matrix4): void {
  const resources = parts.resources;
  const silver = resources.material({ color: '#cbd1d5', metalness: 0.88, roughness: 0.3,
    normalMap: p.face.normalMap, normalScale: new THREE.Vector2(0.22, 0.45) });
  silver.name = 'Dell satin aluminum security bezel';
  const chrome = resources.material({ color: '#e0e4e6', metalness: 0.92, roughness: 0.22 });
  chrome.name = 'Dell chrome emblem plate';
  const w = CHASSIS_WIDTH * 0.82, bh = h * 0.88, z = 0.021;
  const grille = resources.geometry('dell-1u-open-honeycomb', () => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -bh / 2); shape.lineTo(w / 2, -bh / 2);
    shape.lineTo(w / 2, bh / 2); shape.lineTo(-w / 2, bh / 2); shape.closePath();
    const radius = 0.09, pitchY = Math.sqrt(3) * radius;
    for (let col = -6; col <= 6; col++) for (let row = -1; row <= 1; row++) {
      const cx = col * radius * 1.5, cy = (row + (Math.abs(col) % 2) / 2) * pitchY;
      const inner = radius - 0.008;
      if (Math.abs(cx) + inner > w / 2 - 0.008 || Math.abs(cy) - inner * Math.sqrt(3) / 2 >= bh / 2 - 0.008) continue;
      const hole = new THREE.Path();
      // Clip the top/bottom cells inside a continuous narrow silver perimeter.
      for (let k = 0; k < 6; k++) {
        const angle = -k * Math.PI / 3;
        const x = cx + Math.cos(angle) * inner;
        const y = THREE.MathUtils.clamp(cy + Math.sin(angle) * inner, -bh / 2 + 0.008, bh / 2 - 0.008);
        if (k === 0) hole.moveTo(x, y); else hole.lineTo(x, y);
      }
      hole.closePath(); shape.holes.push(hole);
    }
    return new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: true,
      bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 1, steps: 1 });
  });
  parts.part('dell-1u-open-honeycomb', grille, silver, 0, 0, z - 0.002, 1, 1, 1, front);
  // The lock and badge sit on the grille; both photographed control ears remain exposed.
  parts.disc(p.dark, -w / 2 + 0.055, 0, z + 0.004, 0.026, 0.008, front);
  parts.ring(chrome, -w / 2 + 0.055, 0, z + 0.009, 0.026, front);
  parts.box(p.metal, -w / 2 + 0.055, 0, z + 0.009, 0.003, 0.017, 0.001, front);
  parts.box(chrome, 0, 0, z + 0.004, 0.196, bh * 0.46, 0.008, front, true);
  const lettering = resources.geometry('dell-emblem-lettering', () => {
    const polygon = (points: number[][]) => {
      const shape = new THREE.Shape();
      points.forEach(([x, y], index) => index ? shape.lineTo(x, y) : shape.moveTo(x, y));
      shape.closePath(); return shape;
    };
    const d = polygon([[0, 0], [0.45, 0], [0.7, 0.22], [0.7, 0.78], [0.45, 1], [0, 1]]);
    const hole = new THREE.Path();
    hole.moveTo(0.2, 0.2); hole.lineTo(0.2, 0.8); hole.lineTo(0.39, 0.8);
    hole.lineTo(0.5, 0.68); hole.lineTo(0.5, 0.32); hole.lineTo(0.39, 0.2); hole.closePath();
    d.holes.push(hole);
    const e = polygon([[0, 0], [0.65, 0], [0.65, 0.2], [0.2, 0.2], [0.2, 0.4], [0.6, 0.4],
      [0.6, 0.6], [0.2, 0.6], [0.2, 0.8], [0.65, 0.8], [0.65, 1], [0, 1]]);
    const l = polygon([[0, 0], [0.65, 0], [0.65, 0.2], [0.2, 0.2], [0.2, 1], [0, 1]]);
    // Vector lettering stays crisp at close range, including Dell's distinctive tilted E.
    const shapes = [d, e, l, l.clone()];
    const positions: number[] = [];
    shapes.forEach((shape, index) => {
      const g = new THREE.ShapeGeometry(shape).toNonIndexed();
      if (index === 1) g.translate(-0.325, -0.5, 0).rotateZ(Math.PI / 5).translate(0.325, 0.5, 0);
      g.translate(index * 0.85 - 1.625, -0.5, 0).scale(0.049, 0.049, 1);
      positions.push(...g.getAttribute('position').array); g.dispose();
    });
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    result.computeVertexNormals(); return result;
  });
  parts.part('dell-emblem-lettering', lettering, p.rubber, 0, 0, z + 0.0085, 1, 1, 1, front);
}

export function buildHardware(item: RackEquipmentItem, resources: HardwareResources, registry: PortRegistry): HardwareBuild {
  const group = new THREE.Group(); group.name = item.id;
  group.position.y = getUnitCenterY(item.uStart, item.uEnd);
  const parts = new Parts(group, resources), sockets = new Map<string, THREE.Object3D>();
  const p = palette(resources, item.category === 'routing' || item.id === 'cecloud-sw-03', item.chassisColor);
  if (item.category === 'power') { p.body.color.set(item.chassisColor); p.body.roughness = 0.72; }
  const h = item.heightU * UNIT_HEIGHT - 0.006, depth = MAX_CHASSIS_DEPTH * item.depthRatio;
  const front = faceFrame(FRONT_RAIL_Z), rear = faceFrame(FRONT_RAIL_Z - depth, true);
  const frontPhoto = photoMaterial(item.assets.frontTexture, resources), rearPhoto = photoMaterial(item.assets.rearTexture, resources);
  // Folded steel cover, open behind the photographed through-hole faceplates.
  for (const sy of [-1, 1]) parts.box(p.body, 0, sy * (h / 2 - 0.005), FRONT_RAIL_Z - depth / 2,
    CHASSIS_WIDTH, 0.010, depth - 0.03, identity, true);
  for (const sx of [-1, 1]) {
    const sideFrame = new THREE.Matrix4().makeRotationY(sx * Math.PI / 2)
      .setPosition(sx * CHASSIS_WIDTH / 2, 0, FRONT_RAIL_Z - depth / 2);
    const vents = Array.from({ length: 12 }, (_, i) => ({
      x: depth * (0.26 + i * 0.036 - 0.5), y: 0, w: 0.007, h: h * 0.36,
    }));
    parts.panel(`${item.model}:vented-side:${sx}`, p.body, depth - 0.025, h, vents, sideFrame);
    // Dark inner plenum is behind the cutouts, never on top of the steel skin.
    parts.box(p.dark, sx * (CHASSIS_WIDTH / 2 - 0.035), 0, FRONT_RAIL_Z - depth / 2, 0.004, h * 0.65, depth * 0.75);
    parts.box(p.metal, sx * 0.943, h / 2, FRONT_RAIL_Z - depth / 2, 0.003, 0.003, depth * 0.96);
    // Telescopic server rails and folded short-depth switch mounting sliders.
    parts.box(p.metal, sx * 0.967, -h * 0.20, FRONT_RAIL_Z - depth / 2, 0.016, 0.026, depth * 0.91);
    parts.box(p.dark, sx * 0.969, -h * 0.20, FRONT_RAIL_Z - depth / 2, 0.018, 0.004, depth * 0.83);
    for (let i = 1; i <= 4; i++) {
      const top = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, h / 2, FRONT_RAIL_Z - depth * i / 5);
      bolt(parts, p, sx * 0.90, 0, top);
    }
    // Machined rack ear, washer and cross-head M6 fasteners outside image bounds.
    parts.box(p.face, sx * 0.995, 0, FRONT_RAIL_Z, 0.07, h * 0.94, 0.026, identity, true);
    for (const sy of [-1, 1]) bolt(parts, p, sx * 0.995, sy * (h / 2 - 0.027), front);
  }
  const frontSpecs = measuredSockets(item.id, 'front', h), rearSpecs = measuredSockets(item.id, 'rear', h);
  photoFace(parts, frontPhoto, `${item.id}:photo-front`, h, frontSpecs, front);
  photoFace(parts, rearPhoto, `${item.id}:photo-rear`, h, rearSpecs, rear);
  if (item.category === 'compute') {
    // Thin bezel lip and shadow gap; preserve the real handle/control-panel photos.
    for (const sy of [-1, 1]) parts.box(p.rubber, 0, sy * (h / 2 - 0.004), 0.009, CHASSIS_WIDTH * 0.97, 0.006, 0.023, front, true);
    for (const u of [0.032, 0.971]) photoAccent(parts, p, frontPhoto, `${item.id}:handle:${u}`, h, u, 0.5, 0.038, 0.86, 0.026, front);
    // The 2U silver honeycomb is a tessellated, photo-height-derived 3D surface.
    if (item.heightU === 2) {
      const relief = resources.geometry(`${item.id}:bezel-relief`, () => new THREE.PlaneGeometry(CHASSIS_WIDTH * 0.80, h * 0.88, 480, 88));
      const uv = relief.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.10 + uv.getX(i) * 0.80, 0.06 + uv.getY(i) * 0.88);
      frontPhoto.userData.applyRelief = (lum: Float32Array, width: number, height: number) => {
        const pos = relief.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const x = Math.min(width - 1, Math.round(uv.getX(i) * (width - 1)));
          const y = Math.min(height - 1, Math.round((1 - uv.getY(i)) * (height - 1)));
          pos.setZ(i, 0.001 + THREE.MathUtils.smoothstep(lum[y * width + x], 0.25, 0.75) * 0.019);
        }
        pos.needsUpdate = true; relief.computeVertexNormals(); relief.computeBoundingSphere();
      };
      parts.part('bezel-relief', relief, frontPhoto, 0, 0, 0.0008, 1, 1, 1, front);
    } else {
      // Individual hot-swap caddy lips follow the ten photographed drive bays.
      for (let col = 0; col < 5; col++) for (const v of [0.29, 0.67]) {
        photoAccent(parts, p, frontPhoto, `${item.id}:drive:${col}:${v}`, h, 0.151 + col * 0.17, v, 0.150, 0.28, 0.007, front);
      }
      if (item.id === 'valve-01') dell1UBezel(parts, p, h, front);
    }
    const twoU = item.heightU === 2;
    for (const u of twoU ? [0.201, 0.979] : [0.192, 0.971]) {
      photoAccent(parts, p, rearPhoto, `${item.id}:PSU-release:${u}`, h, u, twoU ? 0.244 : 0.475, 0.014, twoU ? 0.28 : 0.34, 0.024, rear);
    }
    // IEC shrouds: sidewalls and deep black interiors, exact photo-space positions.
    for (const u of twoU ? [0.166, 0.932] : [0.168, 0.945]) {
      const x = (u - 0.5) * CHASSIS_WIDTH, y = (twoU ? -0.25 : -0.02) * h;
      const w = 0.055 * CHASSIS_WIDTH, ih = h * (twoU ? 0.33 : 0.62);
      for (const sign of [-1, 1]) {
        parts.box(p.rubber, x + sign * w / 2, y, 0.006, 0.004, ih, 0.028, rear, true);
        parts.box(p.rubber, x, y + sign * ih / 2, 0.006, w, 0.004, 0.028, rear, true);
      }
    }
  } else if (item.category === 'switching' && item.id !== 'cecloud-sw-03') {
    // Preserve the actual pictured fan releases, including their source colors.
    for (const u of [0.245, 0.356, 0.57, 0.681]) photoAccent(parts, p, rearPhoto, `${item.id}:fan-release:${u}`, h, u, 0.46, 0.011, 0.40, 0.018, rear);
  }
  const led = (material: Material, px: number, py: number, imageWidth: number, imageHeight: number, frame: THREE.Matrix4) => {
    parts.disc(material, (px / imageWidth - 0.5) * CHASSIS_WIDTH, (0.5 - py / imageHeight) * h, 0.003, 0.0020, 0.004, frame);
  };
  if (item.id === 'cecloud-router') {
    led(p.green, 831, 49, 1200, 118, front);
    led(p.green, 831, 88, 1200, 118, front);
  } else if (item.id === 'cecloud-sw-03') {
    // RJ45 link indicators are at the photographed lower corners of each jack.
    for (const spec of frontSpecs.filter(spec => spec.kind === 'rj45' && Number(spec.id.split('-').at(-1)) <= 5)) {
      parts.box(p.green, spec.x - spec.w * 0.32, spec.y - spec.h * 0.42, 0.003, 0.002, 0.0014, 0.003, front);
    }
  } else if (item.category === 'compute') {
    led(p.green, item.heightU === 2 ? 1147 : 1152, item.heightU === 2 ? 34 : 16, 1200, item.heightU === 2 ? 220 : 111, front);
  }
  if (item.category === 'power') {
    const relief = resources.geometry(`${item.id}:fascia-relief`, () => new THREE.PlaneGeometry(CHASSIS_WIDTH * 0.98, h * 0.96, 384, 96));
    const uv = relief.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01 + uv.getX(i) * 0.98, 0.02 + uv.getY(i) * 0.96);
    frontPhoto.userData.applyRelief = (lum: Float32Array, width: number, height: number) => {
      const pos = relief.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = Math.round(uv.getX(i) * (width - 1)), y = Math.round((1 - uv.getY(i)) * (height - 1));
        pos.setZ(i, 0.001 + THREE.MathUtils.smoothstep(lum[y * width + x], 0.02, 0.25) * 0.008);
      }
      pos.needsUpdate = true; relief.computeVertexNormals(); relief.computeBoundingSphere();
    };
    parts.part('fascia-relief', relief, frontPhoto, 0, 0, 0.0008, 1, 1, 1, front);
  }
  frontSpecs.forEach(spec => socket(parts, p, spec, front, 'front', item.id, registry, sockets));
  rearSpecs.forEach(spec => socket(parts, p, spec, rear, 'rear', item.id, registry, sockets));
  return finishHardware(parts, group, sockets);
}

function finishHardware(parts: Parts, group: THREE.Group, sockets: Map<string, THREE.Object3D>): HardwareBuild {
  parts.flush();
  const materials = new Set<Material>();
  group.traverse(object => {
    if (object instanceof THREE.Mesh) {
      object.userData.deviceId = group.name;
      if (object.material instanceof THREE.MeshStandardMaterial) materials.add(object.material);
    }
  });
  return { group, materials: [...materials], sockets };
}

export function buildFiberPatch(resources: HardwareResources, registry: PortRegistry): HardwareBuild {
  const fixture = AUXILIARY_RACK_FIXTURES.find(item => item.id === 'u40-fiber-patch') ?? AUXILIARY_RACK_FIXTURES[0];
  const group = new THREE.Group(); group.name = 'u40-fiber-patch'; group.position.y = getUnitCenterY(fixture.uPosition, fixture.uPosition);
  const parts = new Parts(group, resources), sockets = new Map<string, THREE.Object3D>();
  const p = palette(resources, false, '#22292e'), frame = faceFrame(FRONT_RAIL_Z), h = UNIT_HEIGHT - 0.006;
  const specs = measuredSockets(group.name, 'front', h);
  photoFace(parts, photoMaterial(fixture.texture, resources), 'fiber-photo', h, specs, frame);
  for (const sy of [-1, 1]) parts.box(p.body, 0, sy * (h / 2 - 0.008), FRONT_RAIL_Z - 0.09, CHASSIS_WIDTH, 0.016, 0.18);
  specs.forEach(spec => socket(parts, p, spec, frame, 'front', group.name, registry, sockets));
  return finishHardware(parts, group, sockets);
}

/** Additional cabinet metalwork fits the existing assembly animation groups. */
export function buildCabinetDetails(resources: HardwareResources, groups: {
  base: THREE.Group; verticals: THREE.Group; top: THREE.Group;
}): void {
  const p = palette(resources, false, '#252c32');
  p.body.color.set('#252c32'); p.body.roughness = 0.78; p.body.metalness = 0.48;
  const vertical = new Parts(groups.verticals, resources);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // Folded L profile return flange behind each existing graduated rail face.
      vertical.box(p.face, sx * 1.085, RACK_INNER_HEIGHT / 2, sz * (FRONT_RAIL_Z - 0.105),
        0.018, RACK_INNER_HEIGHT, 0.21);
    }
    // U-section cable channel inside each post, open toward the equipment.
    vertical.box(p.body, sx * 1.108, RACK_INNER_HEIGHT / 2, 0.83, 0.026, RACK_INNER_HEIGHT, 0.38);
    for (const z of [0.64, 1.02]) vertical.box(p.face, sx * 1.073, RACK_INNER_HEIGHT / 2, z, 0.085, RACK_INNER_HEIGHT, 0.018);
    for (let i = 0; i < 14; i++) {
      const y = 0.25 + i * 0.60;
      // Four-sided D-ring guides, with clear central void and a narrow access gap.
      vertical.box(p.rubber, sx * 1.048, y, 0.98, 0.12, 0.024, 0.022, identity, true);
      vertical.box(p.rubber, sx * 1.048, y, 0.69, 0.12, 0.024, 0.022, identity, true);
      vertical.box(p.rubber, sx * 0.99, y, 0.835, 0.022, 0.024, 0.29, identity, true);
    }
  }
  vertical.flush();
  const top = new Parts(groups.top, resources);
  // A full-width roof plate overlaps all four perimeter beams (roof surface +0.2).
  // Fan housings extend down into the plinth; no component floats above the roof.
  const roofY = RACK_INNER_HEIGHT / 2 + 0.2;
  const roofFrame = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, roofY, 0);
  const fanFrame = roofFrame.clone().setPosition(0, roofY - 0.03, 0);
  top.panel('top-fan-tray', p.face, RACK_OUTER_WIDTH, RACK_OUTER_DEPTH,
    [-0.47, 0.47].flatMap(x => [-0.48, 0.48].map(fy => ({ x, y: fy, w: 0.64, h: 0.64 }))), roofFrame);
  for (const x of [-0.47, 0.47]) for (const fy of [-0.48, 0.48]) {
    // Solid square casing walls overlap the aperture edges and seat the fan internals.
    for (const side of [-1, 1]) {
      top.box(p.body, x + side * 0.31, fy, -0.06, 0.04, 0.66, 0.11, roofFrame);
      top.box(p.body, x, fy + side * 0.31, -0.06, 0.66, 0.04, 0.11, roofFrame);
    }
    fan(top, p, x, fy, 0.29, fanFrame);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      bolt(top, p, x + sx * 0.31, fy + sy * 0.31, fanFrame);
    }
  }
  top.flush();
  const base = new Parts(groups.base, resources);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (RACK_OUTER_WIDTH / 2 - 0.18), z = sz * (RACK_OUTER_DEPTH / 2 - 0.18);
    const wheelY = -RACK_INNER_HEIGHT / 2 - 0.31;
    const axleFrame = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, wheelY, z);
    for (const side of [-1, 1]) {
      base.box(p.metal, x + side * 0.052, wheelY + 0.035, z, 0.018, 0.12, 0.115, identity, true);
      base.disc(p.metal, 0, 0, side * 0.043, 0.044, 0.016, axleFrame);
      base.disc(p.dark, 0, 0, side * 0.055, 0.014, 0.008, axleFrame);
    }
    base.box(p.face, x, wheelY + 0.105, z + 0.045, 0.12, 0.014, 0.11, identity, true);
    base.box(p.rubber, x, wheelY + 0.12, z + 0.09, 0.09, 0.018, 0.04, identity, true);
  }
  base.flush();
}
