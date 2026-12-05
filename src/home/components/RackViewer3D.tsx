import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildHardware, buildFiberPatch, buildCabinetDetails } from './rack/hardwareBuilders';
import { HardwareResources } from './rack/resources';
import { PortRegistry } from './rack/portRegistry';
import { installStudio } from './rack/studio';
import { buildCabling } from './rack/cabling';
import {
  UNIT_HEIGHT, CHASSIS_WIDTH, RAIL_WIDTH, RACK_OUTER_WIDTH, RACK_INNER_HEIGHT,
  MAX_CHASSIS_DEPTH, RACK_OUTER_DEPTH, FRONT_RAIL_Z, getUnitCenterY,
} from './rack/layout';
import {
  RACK_EQUIPMENT,
  AUXILIARY_RACK_FIXTURES,
  RACK_TOTAL_UNITS,
  type RackEquipmentItem,
} from '../data/equipment';
import { gsap } from '../story/gsap';
import type { StageState, TierId } from '../story/stageState';

interface RackViewer3DProps {
  /** Optional override to force static fallback mode when WebGL is unavailable */
  forceFallback?: boolean;
  /** Progress-driven stage state written by GSAP ScrollTrigger */
  stateRef?: React.MutableRefObject<StageState>;
  /** Allow clicking the front/rear cabinet doors to toggle them open/closed (used in Finale) */
  allowDoorToggle?: boolean;
  /** Show both hinged doors open immediately, independently of the scroll story. */
  defaultDoorsOpen?: boolean;
  /** Enable close inspection with wheel/pinch zoom and screen-space pan. */
  enableInspectControls?: boolean;
  /** Render with transparent WebGL background so subtle page backgrounds show through */
  transparentBackground?: boolean;
}

function isUnitOccupied(u: number): boolean {
  if (RACK_EQUIPMENT.some((eq) => u >= eq.uStart && u <= eq.uEnd)) {
    return true;
  }
  if (AUXILIARY_RACK_FIXTURES.some((fix) => fix.uPosition === u)) {
    return true;
  }
  return false;
}

function mapCategoryToTier(category: RackEquipmentItem['category']): Exclude<TierId, 'none'> {
  if (category === 'power') return 'power';
  if (category === 'compute') return 'compute';
  return 'network';
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function seg(p: number, a: number, b: number): number {
  return easeOutCubic(THREE.MathUtils.clamp((p - a) / (b - a), 0, 1));
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, 'rgba(224, 242, 254, 1)');
    grad.addColorStop(0.35, 'rgba(186, 230, 253, 0.72)');
    grad.addColorStop(0.7, 'rgba(125, 211, 252, 0.22)');
    grad.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRailMeasurementTexture(side: 'left' | 'right'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 42 * 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1d222b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
    grad.addColorStop(0, '#141820');
    grad.addColorStop(0.5, '#252b37');
    grad.addColorStop(1, '#141820');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let u = 1; u <= RACK_TOTAL_UNITS; u++) {
      const rowTop = (RACK_TOTAL_UNITS - u) * 64;
      const rowMid = rowTop + 32;

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, rowTop);
      ctx.lineTo(canvas.width, rowTop);
      ctx.stroke();

      const holeX = side === 'left' ? 116 : 28;
      ctx.fillStyle = '#090b10';
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
      ctx.lineWidth = 1.5;
      for (const offsetY of [12, 32, 52]) {
        ctx.fillRect(holeX, rowTop + offsetY - 6, 16, 12);
        ctx.strokeRect(holeX, rowTop + offsetY - 6, 16, 12);
      }

      const labelX = side === 'left' ? 58 : 102;
      ctx.fillStyle = isUnitOccupied(u) ? '#e2e8f0' : '#94a3b8';
      ctx.fillText(String(u).padStart(2, '0'), labelX, rowMid + 1);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createBlankPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 100;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#232830');
    grad.addColorStop(0.12, '#181c22');
    grad.addColorStop(0.88, '#161a20');
    grad.addColorStop(1, '#101317');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 6);
    ctx.lineTo(canvas.width - 24, 6);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.moveTo(24, canvas.height - 6);
    ctx.lineTo(canvas.width - 24, canvas.height - 6);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(46, 14, canvas.width - 92, canvas.height - 28);

    ctx.fillStyle = '#64748b';
    for (const x of [18, canvas.width - 18]) {
      for (const y of [24, canvas.height - 24]) {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 3, y);
        ctx.lineTo(x + 3, y);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createRackDoorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1792;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Matte dark powder-coated steel frame
    ctx.fillStyle = '#14171d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Perforated honeycomb/mesh center area (semi-transparent so rack equipment shows subtly behind)
    ctx.clearRect(44, 52, canvas.width - 88, canvas.height - 104);
    ctx.fillStyle = 'rgba(18, 22, 28, 0.84)';
    ctx.fillRect(44, 52, canvas.width - 88, canvas.height - 104);

    // Fine perforation grid via a 16x16 staggered pattern instead of thousands of arc calls
    const tile = document.createElement('canvas');
    tile.width = 16;
    tile.height = 16;
    const tCtx = tile.getContext('2d');
    if (tCtx) {
      tCtx.fillStyle = 'rgba(4, 6, 10, 0.72)';
      for (const [px, py] of [[0, 0], [8, 8], [16, 0], [0, 16], [16, 16]]) {
        tCtx.beginPath();
        tCtx.arc(px, py, 4.2, 0, Math.PI * 2);
        tCtx.fill();
      }
      const pattern = ctx.createPattern(tile, 'repeat');
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(52, 60, canvas.width - 104, canvas.height - 120);
      }
    }

    // Subtle steel border seam
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 52, canvas.width - 88, canvas.height - 104);

    // Vertical orange-accented latch handle on right side of door
    ctx.fillStyle = '#1e242d';
    ctx.fillRect(canvas.width - 34, canvas.height * 0.44, 18, 220);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(canvas.width - 28, canvas.height * 0.46, 6, 160);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function checkWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

interface BuildSlideItem {
  group: THREE.Group;
  startZ: number;
  from: number;
  to: number;
}

interface TrackedDeviceMaterial {
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
  tier: Exclude<TierId, 'none'>;
  deviceId: string;
}

export const RackViewer3D: React.FC<RackViewer3DProps> = ({
  forceFallback = false,
  stateRef,
  allowDoorToggle = false,
  defaultDoorsOpen = false,
  enableInspectControls = false,
  transparentBackground = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglSupported, setWebglSupported] = useState<boolean>(
    () => !forceFallback && checkWebGLAvailable()
  );
  const [hoveredDevice, setHoveredDevice] = useState<RackEquipmentItem | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setWebglSupported(!forceFallback && checkWebGLAvailable());
  }, [forceFallback]);

  useEffect(() => {
    if (!webglSupported) return;
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let animationFrameId = 0;

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMaterials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposableTextures.push(t);
      return t;
    };

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: transparentBackground,
      });
    } catch {
      setWebglSupported(false);
      return;
    }

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 280);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    if (transparentBackground) {
      renderer.setClearColor(0x000000, 0);
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    // r186 folds soft PCF filtering into PCFShadowMap (PCFSoftShadowMap was removed).
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    let sceneDirty = true;
    const refreshPhotoShadows = () => {
      renderer.shadowMap.needsUpdate = true;
      sceneDirty = true;
    };
    window.addEventListener('rack-photo-ready', refreshPhotoShadows);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.90;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = transparentBackground ? null : new THREE.Color('#ffffff');

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    camera.position.set(4.5, 0.4, 13.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableZoom = enableInspectControls;
    controls.enablePan = enableInspectControls;
    controls.screenSpacePanning = true;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.85;
    controls.minDistance = enableInspectControls ? 1.6 : 3.2;
    controls.maxDistance = enableInspectControls ? 18.0 : 19.0;
    controls.maxPolarAngle = Math.PI * 0.88;
    controls.minPolarAngle = Math.PI * 0.08;
    controls.target.set(0, -0.1, 0);
    controls.update();

    const disposeStudio = installStudio(scene, renderer);
    const hardwareResources = new HardwareResources();
    const portRegistry = new PortRegistry();

    const rackGroup = new THREE.Group();
    scene.add(rackGroup);
    // Canonical installed coordinates plus live anchors for animation-aware Pass 2 wiring.
    rackGroup.userData.portRegistry = portRegistry;
    const socketAnchors = new Map<string, THREE.Object3D>();
    rackGroup.userData.socketAnchors = socketAnchors;

    const frameMetalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1b2028',
        roughness: 0.48,
        metalness: 0.65,
      })
    );
    const darkTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#11141a',
        roughness: 0.55,
        metalness: 0.5,
      })
    );
    const steelRailMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#343b46',
        roughness: 0.38,
        metalness: 0.78,
      })
    );

    const baseGroup = new THREE.Group();
    const verticalsGroup = new THREE.Group();
    const topGroup = new THREE.Group();
    const sidesGroup = new THREE.Group();
    rackGroup.add(baseGroup, verticalsGroup, topGroup, sidesGroup);

    // Bottom Plinth & Casters
    const plinthGeo = trackGeo(new THREE.BoxGeometry(RACK_OUTER_WIDTH, 0.2, RACK_OUTER_DEPTH));
    const bottomPlinth = new THREE.Mesh(plinthGeo, frameMetalMat);
    bottomPlinth.position.set(0, -RACK_INNER_HEIGHT / 2 - 0.1, 0);
    bottomPlinth.castShadow = true;
    bottomPlinth.receiveShadow = true;
    baseGroup.add(bottomPlinth);

    const casterBracketGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.1, 0.16));
    const casterWheelGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 20));
    casterWheelGeo.rotateZ(Math.PI / 2);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = sx * (RACK_OUTER_WIDTH / 2 - 0.18);
        const cz = sz * (RACK_OUTER_DEPTH / 2 - 0.18);
        const bracket = new THREE.Mesh(casterBracketGeo, steelRailMat);
        bracket.position.set(cx, -RACK_INNER_HEIGHT / 2 - 0.23, cz);
        bracket.castShadow = true; bracket.receiveShadow = true;
        baseGroup.add(bracket);

        const wheel = new THREE.Mesh(casterWheelGeo, darkTrimMat);
        wheel.position.set(cx, -RACK_INNER_HEIGHT / 2 - 0.31, cz);
        wheel.castShadow = true; wheel.receiveShadow = true;
        baseGroup.add(wheel);
      }
    }

    // Verticals Group (pivots from bottom of rack)
    verticalsGroup.position.set(0, -RACK_INNER_HEIGHT / 2, 0);

    const pillarGeo = trackGeo(new THREE.BoxGeometry(0.08, RACK_INNER_HEIGHT, 0.08));
    const pillarX = RACK_OUTER_WIDTH / 2 - 0.04;
    const pillarZ = RACK_OUTER_DEPTH / 2 - 0.04;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pillar = new THREE.Mesh(pillarGeo, frameMetalMat);
        pillar.position.set(sx * pillarX, RACK_INNER_HEIGHT / 2, sz * pillarZ);
        verticalsGroup.add(pillar);
      }
    }

    const leftRailTex = trackTex(createRailMeasurementTexture('left'));
    const rightRailTex = trackTex(createRailMeasurementTexture('right'));

    const leftRailFaceMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: leftRailTex,
        roughness: 0.42,
        metalness: 0.45,
      })
    );
    const rightRailFaceMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: rightRailTex,
        roughness: 0.42,
        metalness: 0.45,
      })
    );

    const railPostGeo = trackGeo(new THREE.BoxGeometry(RAIL_WIDTH, RACK_INNER_HEIGHT, 0.05));
    const railX = CHASSIS_WIDTH / 2 + RAIL_WIDTH / 2;

    const railPosts = new THREE.InstancedMesh(railPostGeo, frameMetalMat, 4);
    let railIndex = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      railPosts.setMatrixAt(railIndex++, new THREE.Matrix4().makeTranslation(
        sx * railX, RACK_INNER_HEIGHT / 2, sz * (FRONT_RAIL_Z - 0.025),
      ));
    }
    railPosts.castShadow = true; railPosts.receiveShadow = true;
    hardwareResources.instance(railPosts); verticalsGroup.add(railPosts);
    const measurementGeo = trackGeo(new THREE.PlaneGeometry(RAIL_WIDTH, RACK_INNER_HEIGHT));
    for (const [material, frontSide] of [[leftRailFaceMat, -1], [rightRailFaceMat, 1]] as const) {
      const faces = new THREE.InstancedMesh(measurementGeo, material, 2);
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? 1 : -1;
        const matrix = new THREE.Matrix4().makeRotationY(i === 0 ? 0 : Math.PI);
        matrix.setPosition(frontSide * side * railX, RACK_INNER_HEIGHT / 2, side * (FRONT_RAIL_Z + 0.0005));
        faces.setMatrixAt(i, matrix);
      }
      hardwareResources.instance(faces); verticalsGroup.add(faces);
    }

    // Perimeter roof housing supports the flush, recessed exhaust tray.
    const topBeamGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const topBeams = new THREE.InstancedMesh(topBeamGeo, frameMetalMat, 4);
    for (let i = 0; i < 4; i++) {
      const isSide = i < 2, sign = i % 2 === 0 ? -1 : 1;
      const matrix = new THREE.Matrix4().makeScale(
        isSide ? 0.14 : RACK_OUTER_WIDTH,
        0.2,
        isSide ? RACK_OUTER_DEPTH - 0.28 : 0.14,
      );
      matrix.setPosition(
        isSide ? sign * (RACK_OUTER_WIDTH / 2 - 0.07) : 0,
        RACK_INNER_HEIGHT / 2 + 0.1,
        isSide ? 0 : sign * (RACK_OUTER_DEPTH / 2 - 0.07),
      );
      topBeams.setMatrixAt(i, matrix);
    }
    topBeams.castShadow = true; topBeams.receiveShadow = true;
    hardwareResources.instance(topBeams); topGroup.add(topBeams);

    // Solid opaque powder-coated steel side panels
    const sideCoverMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#181c23',
        roughness: 0.54,
        metalness: 0.48,
      })
    );
    const sidePanelGeo = trackGeo(
      new THREE.BoxGeometry(0.03, RACK_INNER_HEIGHT, RACK_OUTER_DEPTH - 0.12)
    );
    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(sidePanelGeo, sideCoverMat);
      panel.position.set(sx * (RACK_OUTER_WIDTH / 2 - 0.025), 0, 0);
      panel.castShadow = true;
      panel.receiveShadow = true;
      sidesGroup.add(panel);
    }

    const pickableMeshes: THREE.Object3D[] = [];
    const hoverOutlines = new Map<string, THREE.LineSegments>();
    const vaporDeviceGroups: THREE.Group[] = [];
    const trackedMaterials: TrackedDeviceMaterial[] = [];
    const installAnims: BuildSlideItem[] = [];

    const sortedEquipment = [...RACK_EQUIPMENT].sort((a, b) => a.uStart - b.uStart);
    const devStart = 0.35;
    const devSpan = 0.5;
    const perDev = devSpan / sortedEquipment.length;

    sortedEquipment.forEach((item: RackEquipmentItem, index: number) => {
      const equipHeight = item.heightU * UNIT_HEIGHT - 0.006;
      const centerY = getUnitCenterY(item.uStart, item.uEnd);
      const tier = mapCategoryToTier(item.category);

      const hardware = buildHardware(item, hardwareResources, portRegistry);
      const deviceGroup = new THREE.Group();
      deviceGroup.name = `${item.id}:installation`;
      deviceGroup.add(hardware.group);
      rackGroup.add(deviceGroup);
      if (item.id.startsWith('vapor-')) vaporDeviceGroups.push(deviceGroup);
      hardware.sockets.forEach((anchor, id) => socketAnchors.set(id, anchor));
      hardware.materials.forEach(material => trackedMaterials.push({
        material, baseColor: material.color.clone(),
        baseEmissive: material.emissive.clone(), baseEmissiveIntensity: material.emissiveIntensity,
        tier, deviceId: item.id,
      }));
      hardware.group.traverse(object => {
        if (object instanceof THREE.Mesh) pickableMeshes.push(object);
      });

      const outlineGeo = trackGeo(
        new THREE.EdgesGeometry(
          trackGeo(new THREE.BoxGeometry(CHASSIS_WIDTH + 0.1, equipHeight + 0.025, MAX_CHASSIS_DEPTH + 0.05))
        )
      );
      const hoverMat = trackMat(
        new THREE.LineBasicMaterial({
          color: 0x0284c7,
          linewidth: 2,
        })
      );
      const hoverOutline = new THREE.LineSegments(outlineGeo, hoverMat);
      hoverOutline.position.set(0, centerY, 0);
      hoverOutline.visible = false;
      deviceGroup.add(hoverOutline);
      hoverOutlines.set(item.id, hoverOutline);

      const from = devStart + index * perDev * 0.72;
      const to = Math.min(0.86, from + perDev * 1.4);
      installAnims.push({
        group: deviceGroup,
        startZ: 2.2,
        from,
        to,
      });
    });

    // Auxiliary U40 6-port fiber patch bracket
    const auxGroup = new THREE.Group();
    rackGroup.add(auxGroup);
    const fiberPatch = buildFiberPatch(hardwareResources, portRegistry);
    auxGroup.add(fiberPatch.group);
    fiberPatch.sockets.forEach((anchor, id) => socketAnchors.set(id, anchor));
    fiberPatch.materials.forEach(material => trackedMaterials.push({
      material, baseColor: material.color.clone(),
      baseEmissive: material.emissive.clone(), baseEmissiveIntensity: material.emissiveIntensity,
      tier: 'network', deviceId: 'u40-fiber-patch',
    }));
    buildCabinetDetails(hardwareResources, { base: baseGroup, verticals: verticalsGroup, top: topGroup });

    installAnims.push({
      group: auxGroup,
      startZ: 1.6,
      from: 0.82,
      to: 0.92,
    });

    // Blanking panels on BOTH front and rear
    const blankPanelTex = trackTex(createBlankPanelTexture());
    const blankFaceMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: blankPanelTex,
        roughness: 0.55,
        metalness: 0.42,
      })
    );
    const blankGeo = trackGeo(new THREE.BoxGeometry(CHASSIS_WIDTH + 0.08, UNIT_HEIGHT - 0.006, 0.03));

    const frontBlanksGroup = new THREE.Group();
    const rearBlanksGroup = new THREE.Group();
    rackGroup.add(frontBlanksGroup, rearBlanksGroup);

    const vacantUnits = Array.from({ length: RACK_TOTAL_UNITS }, (_, index) => index + 1)
      .filter(u => !isUnitOccupied(u));
    // All blank panels on each face share one draw call.
    for (const [parent, side] of [[frontBlanksGroup, 1], [rearBlanksGroup, -1]] as const) {
      const panels = new THREE.InstancedMesh(blankGeo, blankFaceMat, vacantUnits.length);
      vacantUnits.forEach((u, index) => {
        const matrix = new THREE.Matrix4().makeRotationY(side === 1 ? 0 : Math.PI);
        matrix.setPosition(0, getUnitCenterY(u, u), side * (FRONT_RAIL_Z - 0.01));
        panels.setMatrixAt(index, matrix);
      });
      panels.computeBoundingSphere(); panels.castShadow = true; panels.receiveShadow = true;
      hardwareResources.instance(panels); parent.add(panels);
    }

    installAnims.push(
      { group: frontBlanksGroup, startZ: 1.2, from: 0.85, to: 1.0 },
      { group: rearBlanksGroup, startZ: -1.2, from: 0.85, to: 1.0 }
    );

    // Power Tier Visual Story: dual vertical PDU power feeds rising from Battery (U1-U3) -> UPS (U4-U5) -> Rack
    const powerGroup = new THREE.Group();
    powerGroup.visible = false;
    rackGroup.add(powerGroup);

    const pduBottomY = getUnitCenterY(1, 3);
    const pduTopY = getUnitCenterY(38, 38);
    const pduCurves = [-1, 1].map(
      (sx) =>
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * (CHASSIS_WIDTH * 0.44), pduBottomY, FRONT_RAIL_Z + 0.03),
          new THREE.Vector3(sx * (CHASSIS_WIDTH * 0.48), getUnitCenterY(4, 5), FRONT_RAIL_Z + 0.08),
          new THREE.Vector3(sx * (CHASSIS_WIDTH * 0.48), pduTopY, FRONT_RAIL_Z + 0.04),
        ])
    );
    const pduSphereGeo = trackGeo(new THREE.SphereGeometry(0.024, 10, 10));
    const pduRails = pduCurves.map((curve) => {
      const geo = trackGeo(new THREE.TubeGeometry(curve, 36, 0.009, 8, false));
      const totalIdx = geo.index ? geo.index.count : 0;
      const mat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: 0.85,
        })
      );
      powerGroup.add(new THREE.Mesh(geo, mat));

      const pulses = [0, 1, 2].map(() => {
        const pMat = trackMat(
          new THREE.MeshBasicMaterial({
            color: 0x34d399,
            transparent: true,
            opacity: 0.95,
          })
        );
        const mesh = new THREE.Mesh(pduSphereGeo, pMat);
        powerGroup.add(mesh);
        return mesh;
      });
      return { curve, geo, totalIdx, pulses };
    });

    // Creative Valve -> Vapor -> Cloud 3D story animation
    const vaporCloudGroup = new THREE.Group();
    vaporCloudGroup.visible = false;
    rackGroup.add(vaporCloudGroup);

    const particleTex = trackTex(createSoftParticleTexture());

    // 1. Curved control conduits from valve-01 (U23) to vapor-01 (U18-19), vapor-02 (U16-17), vapor-03 (U14-15)
    const valveY = getUnitCenterY(23, 23);
    const vaporNodeTargets = [
      { y: getUnitCenterY(18, 19), xOffset: -0.52 },
      { y: getUnitCenterY(16, 17), xOffset: 0.0 },
      { y: getUnitCenterY(14, 15), xOffset: 0.52 },
    ];
    const conduitMaterials: THREE.MeshBasicMaterial[] = [];
    vaporNodeTargets.forEach((node, idx) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-CHASSIS_WIDTH * 0.44, valveY, FRONT_RAIL_Z + 0.04),
        new THREE.Vector3(-CHASSIS_WIDTH * 0.46 - idx * 0.03, (valveY + node.y) * 0.5, FRONT_RAIL_Z + 0.22),
        new THREE.Vector3(node.xOffset, node.y, FRONT_RAIL_Z + 0.06),
      ]);
      const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 24, 0.012, 8, false));
      const tubeMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x0ea5e9,
          transparent: true,
          opacity: 0,
        })
      );
      conduitMaterials.push(tubeMat);
      vaporCloudGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
    });

    // 2. Three swirling vapor plumes rising from vapor-01, vapor-02, vapor-03 into the cloud
    const cloudCenter = new THREE.Vector3(0, valveY + 0.95, FRONT_RAIL_Z + 1.05);
    const vaporCount = 180;
    const vaporPositions = new Float32Array(vaporCount * 3);
    const vaporSeeds = Array.from({ length: vaporCount }, (_, i) => {
      const node = vaporNodeTargets[i % 3];
      return {
        xStart: node.xOffset + (((i % 9) / 8) - 0.5) * 0.65,
        yStart: node.y,
        zStart: FRONT_RAIL_Z + 0.08,
        xEnd: cloudCenter.x + (((i % 13) / 12) - 0.5) * 1.6,
        yEnd: cloudCenter.y + (((i % 5) / 4) - 0.5) * 0.35,
        zEnd: cloudCenter.z + (((i % 7) / 6) - 0.5) * 0.45,
        phase: (i / vaporCount) % 1,
        speed: 0.24 + (i % 7) * 0.035,
        helixRadius: 0.12 + (i % 5) * 0.04,
        helixFreq: 3.2 + (i % 3) * 0.9,
      };
    });
    const vaporGeo = trackGeo(new THREE.BufferGeometry());
    vaporGeo.setAttribute('position', new THREE.BufferAttribute(vaporPositions, 3));
    const vaporMat = trackMat(
      new THREE.PointsMaterial({
        map: particleTex,
        size: 0.32,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    vaporCloudGroup.add(new THREE.Points(vaporGeo, vaporMat));

    // 3. Sculpted multi-puff volumetric 3D Cloud + 3 orbiting VM workload cubes inside
    const cloudPuffOffsets: [number, number, number, number][] = [
      [0.0, 0.24, 0.0, 1.45],
      [-0.58, 0.06, 0.06, 1.15],
      [0.6, 0.08, 0.05, 1.12],
      [-1.02, -0.14, 0.02, 0.85],
      [1.04, -0.12, 0.02, 0.82],
      [-0.32, -0.12, 0.18, 1.02],
      [0.34, -0.12, 0.16, 1.02],
      [0.0, -0.18, -0.16, 1.1],
      [-0.72, -0.16, -0.1, 0.86],
      [0.74, -0.14, -0.1, 0.84],
      [-0.22, 0.36, -0.06, 0.95],
      [0.28, 0.34, -0.04, 0.92],
    ];
    const cloudPuffs = cloudPuffOffsets.map(([ox, oy, oz, scale]) => {
      const mat = trackMat(
        new THREE.SpriteMaterial({
          map: particleTex,
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(cloudCenter.x + ox, cloudCenter.y + oy, cloudCenter.z + oz);
      sprite.userData = { baseScale: scale, baseY: cloudCenter.y + oy, baseX: cloudCenter.x + ox };
      vaporCloudGroup.add(sprite);
      return { sprite, mat };
    });

    // 3 tiny orbiting VM cubes inside the formed Cloud
    const vmCubeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, 0.14));
    const vmEdgeGeo = trackGeo(new THREE.EdgesGeometry(vmCubeGeo));
    const vmCubes = [0, 1, 2].map((idx) => {
      const mat = trackMat(
        new THREE.LineBasicMaterial({
          color: 0x0284c7,
          transparent: true,
          opacity: 0,
        })
      );
      const cube = new THREE.LineSegments(vmEdgeGeo, mat);
      cube.userData = { angleOffset: (idx * Math.PI * 2) / 3 };
      vaporCloudGroup.add(cube);
      return { cube, mat };
    });

    // Front & rear cabinet doors hinge outward at the outer pillars.
    const doorsGroup = new THREE.Group();
    doorsGroup.visible = defaultDoorsOpen;
    rackGroup.add(doorsGroup);

    const doorTex = trackTex(createRackDoorTexture());
    const doorFaceMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: doorTex,
        transparent: true,
        opacity: 0.96,
        roughness: 0.5,
        metalness: 0.45,
      })
    );
    const doorWidth = RACK_OUTER_WIDTH - 0.08;
    const doorGeo = trackGeo(new THREE.BoxGeometry(doorWidth, RACK_INNER_HEIGHT, 0.035));

    // Front door hinged on left front pillar
    const doorMeshes: THREE.Object3D[] = [];
    const frontDoorPivot = new THREE.Group();
    frontDoorPivot.position.set(-doorWidth / 2, 0, RACK_OUTER_DEPTH / 2 - 0.018);
    const frontDoorMesh = new THREE.Mesh(doorGeo, [
      darkTrimMat,
      darkTrimMat,
      darkTrimMat,
      darkTrimMat,
      doorFaceMat,
      doorFaceMat,
    ]);
    frontDoorMesh.position.set(doorWidth / 2, 0, 0);
    frontDoorMesh.castShadow = true;
    frontDoorMesh.receiveShadow = true;
    frontDoorMesh.userData = { doorSide: 'front' };
    frontDoorPivot.add(frontDoorMesh);
    doorsGroup.add(frontDoorPivot);
    doorMeshes.push(frontDoorMesh);

    // Rear door hinged on right rear pillar
    const rearDoorPivot = new THREE.Group();
    rearDoorPivot.position.set(doorWidth / 2, 0, -RACK_OUTER_DEPTH / 2 + 0.018);
    const rearDoorMesh = new THREE.Mesh(doorGeo, [
      darkTrimMat,
      darkTrimMat,
      darkTrimMat,
      darkTrimMat,
      doorFaceMat,
      doorFaceMat,
    ]);
    rearDoorMesh.position.set(-doorWidth / 2, 0, 0);
    rearDoorMesh.castShadow = true;
    rearDoorMesh.receiveShadow = true;
    rearDoorMesh.userData = { doorSide: 'rear' };
    rearDoorPivot.add(rearDoorMesh);
    doorsGroup.add(rearDoorPivot);
    doorMeshes.push(rearDoorMesh);
    const initialDoorAngle = defaultDoorsOpen ? -Math.PI * 0.58 : THREE.MathUtils.lerp(-Math.PI * 0.58, 0, easeOutCubic(stateRef?.current.doorClose ?? 0));
    frontDoorPivot.rotation.y = initialDoorAngle;
    rearDoorPivot.rotation.y = initialDoorAngle;

    // Dedicated, diagram-accurate cabling; live anchors follow installation/pull-out.
    const cabling = buildCabling(portRegistry, hardwareResources, { rack: rackGroup, sockets: socketAnchors });
    rackGroup.add(cabling.group);

    // Pure progress-based rack build pose
    const applyBuild = (rawP: number) => {
      const p = THREE.MathUtils.clamp(rawP, 0, 1);
      baseGroup.visible = p > 0.002;
      baseGroup.position.y = THREE.MathUtils.lerp(-0.6, 0, seg(p, 0.0, 0.1));
      verticalsGroup.visible = p > 0.04;
      verticalsGroup.scale.y = Math.max(0.001, seg(p, 0.05, 0.25));

      const topT = seg(p, 0.2, 0.3);
      topGroup.visible = p > 0.2;
      topGroup.position.y = THREE.MathUtils.lerp(0.6, 0, topT);

      const sideT = seg(p, 0.25, 0.35);
      sidesGroup.visible = p > 0.25;
      sidesGroup.scale.x = THREE.MathUtils.lerp(1.06, 1, sideT);

      for (const anim of installAnims) {
        const t = seg(p, anim.from, anim.to);
        anim.group.visible = t > 0;
        anim.group.position.z = THREE.MathUtils.lerp(anim.startZ, 0, t);
      }
    };

    // Spherical camera state for silk-smooth circular orbits around the rack
    const camSpherical = new THREE.Spherical(13.6, 1.5, 0.32);
    camSpherical.setFromVector3(camera.position.clone().sub(controls.target));
    let targetY = controls.target.y;
    let motionEnabled = false;
    const motionMedia = gsap.matchMedia();
    motionMedia.add('(prefers-reduced-motion: no-preference)', () => {
      motionEnabled = true;
      return () => { motionEnabled = false; };
    });
    const tierWeights = { power: 0, compute: 0, network: 0 };
    const tierDims = { power: 0, compute: 0, network: 0 };
    let vaporAmount = stateRef?.current.vaporCloud ?? 0;
    let powerAmount = stateRef?.current.powerFlow ?? 0;
    let wiringAmount = stateRef?.current.networkWiring ?? 0;
    let lastTime = performance.now();
    let elapsed = 0;

    let lastCamSig = '';
    let lastShadowPose = '';
    let lastBuildVal = -1;
    let lastMaterialKey = '';
    let lastRenderPose = '';
    let userControlling = false;
    const onControlStart = () => {
      userControlling = true;
    };
    controls.addEventListener('start', onControlStart);

    // Hover state
    let activeHoverId: string | null = null;
    const applyHoverOutline = (nextId: string | null) => {
      if (activeHoverId === nextId) return;
      if (activeHoverId) {
        const prevOutline = hoverOutlines.get(activeHoverId);
        if (prevOutline) prevOutline.visible = false;
      }
      activeHoverId = nextId;
      if (nextId) {
        const nextOutline = hoverOutlines.get(nextId);
        if (nextOutline) nextOutline.visible = true;
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const doorOpenState = { front: defaultDoorsOpen, rear: defaultDoorsOpen };
    let pointerDownPos: { x: number; y: number } | null = null;

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!allowDoorToggle || !pointerDownPos || !doorsGroup.visible) {
        pointerDownPos = null;
        return;
      }
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist >= 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const doorHits = raycaster.intersectObjects(doorMeshes, false);
      if (doorHits.length > 0) {
        const side = doorHits[0].object.userData?.doorSide as 'front' | 'rear' | undefined;
        if (side === 'front') doorOpenState.front = !doorOpenState.front;
        if (side === 'rear') doorOpenState.rear = !doorOpenState.rear;
      }
    };

    let lastHoverRx = -1;
    let lastHoverRy = -1;
    let lastPointerMoveAt = 0;

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastPointerMoveAt < 16) return;
      lastPointerMoveAt = now;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      if (allowDoorToggle && doorsGroup.visible) {
        const doorHits = raycaster.intersectObjects(doorMeshes, false);
        renderer.domElement.style.cursor = doorHits.length > 0 ? 'pointer' : 'grab';
      }

      const hits = raycaster.intersectObjects(pickableMeshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData?.deviceId as string | undefined;
        const matched = id ? RACK_EQUIPMENT.find((d) => d.id === id) ?? null : null;
        if (matched) {
          if (activeHoverId !== matched.id) {
            applyHoverOutline(matched.id);
            setHoveredDevice(matched);
            sceneDirty = true;
          }
          const rx = Math.round(Math.min(Math.max(e.clientX - rect.left, 90), rect.width - 90));
          const ry = Math.round(Math.max(e.clientY - rect.top - 14, 40));
          if (rx !== lastHoverRx || ry !== lastHoverRy) {
            lastHoverRx = rx;
            lastHoverRy = ry;
            setHoverPos({ x: rx, y: ry });
          }
          return;
        }
      }
      if (activeHoverId !== null) {
        applyHoverOutline(null);
        setHoveredDevice(null);
        sceneDirty = true;
      }
      if (lastHoverRx !== -1 || lastHoverRy !== -1) {
        lastHoverRx = -1;
        lastHoverRy = -1;
        setHoverPos(null);
      }
    };

    const onPointerLeave = () => {
      if (activeHoverId !== null) {
        applyHoverOutline(null);
        setHoveredDevice(null);
        sceneDirty = true;
      }
      if (lastHoverRx !== -1 || lastHoverRy !== -1) {
        lastHoverRx = -1;
        lastHoverRy = -1;
        setHoverPos(null);
      }
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointerdown', onPointerDown);
    domElem.addEventListener('pointerup', onPointerUp);
    domElem.addEventListener('pointermove', onPointerMove);
    domElem.addEventListener('pointerleave', onPointerLeave);

    const handleResize = () => {
      if (!container || disposed) return;
      const newW = Math.max(container.clientWidth, 240);
      const newH = Math.max(container.clientHeight, 280);
      camera.aspect = newW / newH;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(newW, newH);
      sceneDirty = true;
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // The tour and finale share this viewer: only shade the rack currently on screen.
    let inView = true;
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
    }, { rootMargin: '100px' });
    visibilityObserver.observe(container);

    const dimGrey = new THREE.Color('#94a3b8');
    const liftEmissive = new THREE.Color('#0c2d48');
    const inspectMin = new THREE.Vector3(-1.6, -4.5, -1.6);
    const inspectMax = new THREE.Vector3(1.6, 4.5, 1.6);
    const panCorrection = new THREE.Vector3();

    const animate = () => {
      if (disposed) return;
      animationFrameId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!inView) return;
      if (motionEnabled) elapsed += dt;
      const cameraAlpha = motionEnabled ? 1 - Math.exp(-9 * dt) : 1;
      const visualAlpha = motionEnabled ? 1 - Math.exp(-8 * dt) : 1;
      const doorAlpha = motionEnabled ? 1 - Math.exp(-9 * dt) : 1;
      controls.enableDamping = motionEnabled && userControlling;
      controls.dampingFactor = cameraAlpha;

      const state = stateRef?.current;
      const buildVal = state ? state.build : 1;
      if (buildVal !== lastBuildVal) {
        applyBuild(buildVal);
        lastBuildVal = buildVal;
      }

      if (state) {
        const sig = `${state.camTheta.toFixed(3)}:${state.camPhi.toFixed(3)}:${state.camRadius.toFixed(2)}:${state.camTargetY.toFixed(2)}`;
        if (sig !== lastCamSig && !(enableInspectControls && userControlling)) {
          if (userControlling) {
            camSpherical.setFromVector3(camera.position.clone().sub(controls.target));
            // Preserve the authored orbit direction when returning from manual inspection.
            camSpherical.theta += Math.round((state.camTheta - camSpherical.theta) / (Math.PI * 2)) * Math.PI * 2;
            targetY = controls.target.y;
          }
          userControlling = false;
          lastCamSig = sig;
        }
        if (!userControlling) {
          camSpherical.radius = THREE.MathUtils.lerp(camSpherical.radius, state.camRadius, cameraAlpha);
          camSpherical.phi = THREE.MathUtils.lerp(camSpherical.phi, THREE.MathUtils.clamp(state.camPhi, 0.2, Math.PI - 0.2), cameraAlpha);
          camSpherical.theta = THREE.MathUtils.lerp(camSpherical.theta, state.camTheta, cameraAlpha);
          targetY = THREE.MathUtils.lerp(targetY, state.camTargetY, cameraAlpha);
          controls.target.set(0, targetY, 0);
          camera.position.setFromSpherical(camSpherical).add(controls.target);
        }
      }

      // Power Tier visual story
      powerAmount = THREE.MathUtils.lerp(powerAmount, THREE.MathUtils.clamp(state?.powerFlow ?? 0, 0, 1), visualAlpha);
      if (powerAmount > 0.01) {
        powerGroup.visible = true;
        const tSec = elapsed;
        const drawT = easeOutCubic(powerAmount);
        pduRails.forEach((rail, rIdx) => {
          const rawCount = Math.floor(rail.totalIdx * drawT);
          rail.geo.setDrawRange(0, rawCount - (rawCount % 6));
          rail.pulses.forEach((pulse, pIdx) => {
            const u = ((tSec * 0.45 + pIdx * 0.33 + rIdx * 0.15) % 1) * drawT;
            rail.curve.getPointAt(u, pulse.position);
          });
        });
      } else {
        powerGroup.visible = false;
      }

      // Tier dimming + hover emissive lift
      const activeTier = state?.tier ?? 'none';
      const dimAmount = state?.dim ?? 0;
      vaporAmount = THREE.MathUtils.lerp(vaporAmount, THREE.MathUtils.clamp(state?.vaporCloud ?? 0, 0, 1), visualAlpha);
      for (const tier of ['power', 'compute', 'network'] as const) {
        tierWeights[tier] = THREE.MathUtils.lerp(tierWeights[tier], activeTier === tier ? dimAmount : 0, visualAlpha);
        tierDims[tier] = THREE.MathUtils.lerp(tierDims[tier], activeTier !== 'none' && activeTier !== tier ? dimAmount : 0, visualAlpha);
      }

      // Gently slide vapor-01..03 forward on their rails during the Compute story
      if (buildVal >= 0.99) {
        const pullOutZ = Math.sin(vaporAmount * Math.PI * 0.5) * 0.16;
        vaporDeviceGroups.forEach((grp, idx) => {
          grp.position.z = THREE.MathUtils.lerp(grp.position.z, pullOutZ * (1 - idx * 0.08), visualAlpha);
        });
      }

      if (vaporAmount > 0.01) {
        vaporCloudGroup.visible = true;
        const tSec = elapsed;

        // Stage A: Valve conduits open (0.0 -> 0.35)
        const conduitT = seg(vaporAmount, 0.0, 0.35);
        conduitMaterials.forEach((mat, idx) => {
          const pulse = 0.72 + 0.28 * Math.sin(tSec * 3.0 - idx * 0.9);
          mat.opacity = conduitT * 0.85 * pulse;
        });

        // Stage B: Three swirling vapor plumes rise from vapor-01..03 (0.15 -> 0.8)
        const plumeT = seg(vaporAmount, 0.15, 0.75);
        vaporMat.opacity = plumeT * 0.85;
        const posAttr = vaporGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < vaporCount; i++) {
          const s = vaporSeeds[i];
          const life = (s.phase + tSec * s.speed) % 1;
          const rise = easeOutCubic(life) * Math.min(1, vaporAmount * 1.25);
          const angle = rise * s.helixFreq * Math.PI + tSec * 1.4 + i;
          const swirlAmp = Math.sin(rise * Math.PI) * s.helixRadius;
          const x = THREE.MathUtils.lerp(s.xStart, s.xEnd, rise) + Math.cos(angle) * swirlAmp;
          const y = THREE.MathUtils.lerp(s.yStart, s.yEnd, rise);
          const z = THREE.MathUtils.lerp(s.zStart, s.zEnd, rise) + Math.sin(angle) * swirlAmp;
          posAttr.setXYZ(i, x, y, z);
        }
        posAttr.needsUpdate = true;

        // Stage C: Cloud condenses & 3 VM cubes orbit inside (0.45 -> 1.0)
        const cloudFormT = seg(vaporAmount, 0.42, 1.0);
        cloudPuffs.forEach(({ sprite, mat }, idx) => {
          const baseScale = sprite.userData.baseScale as number;
          const baseY = sprite.userData.baseY as number;
          const baseX = sprite.userData.baseX as number;
          const breathe = 1 + Math.sin(tSec * 1.4 + idx * 0.7) * 0.05;
          const s = baseScale * (0.2 + 0.8 * cloudFormT) * breathe;
          sprite.scale.set(s, s * 0.76, 1);
          sprite.position.x = baseX + Math.cos(tSec * 0.7 + idx) * 0.03;
          sprite.position.y = baseY + Math.sin(tSec * 1.1 + idx) * 0.03;
          mat.opacity = cloudFormT * 0.82;
        });

        const vmT = seg(vaporAmount, 0.58, 1.0);
        vmCubes.forEach(({ cube, mat }, idx) => {
          const a = (cube.userData.angleOffset as number) + tSec * 0.9;
          cube.position.set(
            cloudCenter.x + Math.cos(a) * 0.48,
            cloudCenter.y + Math.sin(tSec * 1.3 + idx) * 0.08,
            cloudCenter.z + Math.sin(a) * 0.22
          );
          cube.rotation.x = tSec * 0.8 + idx;
          cube.rotation.y = tSec * 1.1;
          cube.scale.setScalar(0.4 + 0.6 * vmT);
          mat.opacity = vmT * 0.85;
        });
      } else {
        vaporCloudGroup.visible = false;
      }

      // Default-open inspection doors remain independent of the authored scroll pose.
      const doorAmount = THREE.MathUtils.clamp(state?.doorClose ?? 0, 0, 1);
      if (defaultDoorsOpen || doorAmount > 0.001) {
        doorsGroup.visible = true;
        const closedT = defaultDoorsOpen ? 1 : easeOutCubic(doorAmount);
        const openAngle = -Math.PI * 0.58;
        const targetFrontAngle = doorOpenState.front
          ? openAngle
          : THREE.MathUtils.lerp(openAngle, 0, closedT);
        const targetRearAngle = doorOpenState.rear
          ? openAngle
          : THREE.MathUtils.lerp(openAngle, 0, closedT);
        frontDoorPivot.rotation.y = THREE.MathUtils.lerp(
          frontDoorPivot.rotation.y,
          targetFrontAngle,
          doorAlpha
        );
        rearDoorPivot.rotation.y = THREE.MathUtils.lerp(
          rearDoorPivot.rotation.y,
          targetRearAngle,
          doorAlpha
        );
      } else {
        doorsGroup.visible = false;
        frontDoorPivot.rotation.y = -Math.PI * 0.58;
        rearDoorPivot.rotation.y = -Math.PI * 0.58;
      }

      wiringAmount = THREE.MathUtils.lerp(wiringAmount, state?.networkWiring ?? 0, visualAlpha);
      cabling.update(wiringAmount, elapsed);

      const materialKey = `${activeHoverId ?? ''}:${tierWeights.power.toFixed(3)}:${tierWeights.compute.toFixed(3)}:${tierWeights.network.toFixed(3)}:${tierDims.power.toFixed(3)}:${tierDims.compute.toFixed(3)}:${tierDims.network.toFixed(3)}`;
      if (materialKey !== lastMaterialKey) {
        lastMaterialKey = materialKey;
        for (const entry of trackedMaterials) {
          const isHovered = activeHoverId === entry.deviceId;
          const dimWeight = isHovered ? 0 : tierDims[entry.tier];
          const highlightWeight = tierWeights[entry.tier];
          entry.material.color.copy(entry.baseColor).lerp(dimGrey, dimWeight * 0.65);
          entry.material.emissive.copy(entry.baseEmissive).multiplyScalar(1 - dimWeight * 0.75);
          entry.material.emissive.r += liftEmissive.r * (isHovered ? 1 : highlightWeight);
          entry.material.emissive.g += liftEmissive.g * (isHovered ? 1 : highlightWeight);
          entry.material.emissive.b += liftEmissive.b * (isHovered ? 1 : highlightWeight);
          entry.material.emissiveIntensity = Math.max(
            entry.baseEmissiveIntensity, isHovered ? 0.9 : 0.35 * highlightWeight
          );
        }
      }

      // Orbiting changes reflections, but only moving hardware needs a fresh shadow map.
      const shadowPose = [buildVal, vaporAmount, doorAmount, wiringAmount,
        frontDoorPivot.rotation.y, rearDoorPivot.rotation.y].map(value => value.toFixed(4)).join(':');
      if (shadowPose !== lastShadowPose) {
        renderer.shadowMap.needsUpdate = true;
        lastShadowPose = shadowPose;
      }
      const controlsMoved = (userControlling || !state) ? controls.update() : false;
      if (!userControlling && state) camera.lookAt(controls.target);
      if (enableInspectControls) {
        // Ease excess pan back inside the cabinet bounds without snapping the view.
        panCorrection.copy(controls.target).clamp(inspectMin, inspectMax)
          .sub(controls.target).multiplyScalar(visualAlpha);
        if (panCorrection.lengthSq() > 1e-8) {
          controls.target.add(panCorrection);
          camera.position.add(panCorrection);
          sceneDirty = true;
        }
      }

      const continuousAnim = motionEnabled && (powerGroup.visible || vaporCloudGroup.visible || cabling.group.visible);
      const renderPose = `${camera.position.x.toFixed(3)}:${camera.position.y.toFixed(3)}:${camera.position.z.toFixed(3)}:${controls.target.x.toFixed(3)}:${controls.target.y.toFixed(3)}:${controls.target.z.toFixed(3)}:${shadowPose}:${materialKey}`;
      if (sceneDirty || continuousAnim || controlsMoved || userControlling || renderPose !== lastRenderPose) {
        lastRenderPose = renderPose;
        sceneDirty = false;
        renderer.render(scene, camera);
      }
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      motionMedia.revert();
      controls.dispose();
      domElem.removeEventListener('pointerdown', onPointerDown);
      domElem.removeEventListener('pointerup', onPointerUp);
      domElem.removeEventListener('pointermove', onPointerMove);
      domElem.removeEventListener('pointerleave', onPointerLeave);
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      hardwareResources.dispose();
      portRegistry.clear();
      socketAnchors.clear();
      disposeStudio();
      window.removeEventListener('rack-photo-ready', refreshPhotoShadows);
      renderer.dispose();
      // Release renderer-owned BRDF lookup/default textures and the context itself.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [webglSupported, stateRef, allowDoorToggle, defaultDoorsOpen, enableInspectControls, transparentBackground]);

  if (!webglSupported) {
    return (
      <div
        className={`flex h-full min-h-[280px] w-full items-center justify-center p-6 text-center text-sm text-gray-400 ${
          transparentBackground ? 'bg-transparent' : 'bg-white'
        }`}
        data-testid="rack-fallback-view"
      >
        <span>3D rack view requires WebGL.</span>
      </div>
    );
  }

  return (
    <div
      className={`relative h-full min-h-[280px] w-full select-none ${
        transparentBackground ? 'bg-transparent' : 'bg-white'
      }`}
    >
      <div
        ref={containerRef}
        data-testid="rack-3d-canvas-container"
        aria-label="3D view of the CE Cloud 42U server rack"
        className="h-full w-full"
      />
      {hoveredDevice && hoverPos && (
        <div
          data-testid="rack-hover-tooltip"
          style={{ left: `${hoverPos.x}px`, top: `${hoverPos.y}px` }}
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-md border border-gray-200 bg-white/95 px-3 py-1.5 shadow-lg backdrop-blur-sm"
        >
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-sky-600 shrink-0" />
            <span className="font-mono text-xs font-semibold text-gray-900">
              {hoveredDevice.name}
            </span>
          </div>
          <div className="mt-0.5 pl-4 text-[11px] text-gray-500">{hoveredDevice.model}</div>
        </div>
      )}
    </div>
  );
};
