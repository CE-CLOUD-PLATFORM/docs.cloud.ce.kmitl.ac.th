import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  RACK_EQUIPMENT,
  AUXILIARY_RACK_FIXTURES,
  RACK_TOTAL_UNITS,
  type RackEquipmentItem,
} from '../data/equipment';
import type { StageState, TierId } from '../story/stageState';

interface RackViewer3DProps {
  /** Optional override to force static fallback mode when WebGL is unavailable */
  forceFallback?: boolean;
  /** Progress-driven stage state written by GSAP ScrollTrigger */
  stateRef?: React.MutableRefObject<StageState>;
  /** Allow clicking the front/rear cabinet doors to toggle them open/closed (used in Finale) */
  allowDoorToggle?: boolean;
  /** Render with transparent WebGL background so subtle page backgrounds show through */
  transparentBackground?: boolean;
}

const UNIT_HEIGHT = 0.2;
const CHASSIS_WIDTH = 1.92;
const RAIL_WIDTH = 0.14;
const RACK_OUTER_WIDTH = CHASSIS_WIDTH + RAIL_WIDTH * 2 + 0.16;
const RACK_INNER_HEIGHT = RACK_TOTAL_UNITS * UNIT_HEIGHT;
const MAX_CHASSIS_DEPTH = 2.35;
const RACK_OUTER_DEPTH = MAX_CHASSIS_DEPTH + 0.26;
const FRONT_RAIL_Z = MAX_CHASSIS_DEPTH / 2;

function getUnitCenterY(uStart: number, uEnd: number): number {
  const bottomY = -RACK_INNER_HEIGHT / 2 + (uStart - 1) * UNIT_HEIGHT;
  const height = (uEnd - uStart + 1) * UNIT_HEIGHT;
  return bottomY + height / 2;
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

function createChassisCoverTexture(baseHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 512; i += 4) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 476, 476);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 70; y <= 190; y += 16) {
      for (let x = 60; x <= 440; x += 36) {
        ctx.fillRect(x, y, 22, 6);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

    // Fine perforation grid
    ctx.fillStyle = 'rgba(4, 6, 10, 0.72)';
    for (let y = 64; y < canvas.height - 64; y += 16) {
      const offset = (Math.floor(y / 16) % 2) * 8;
      for (let x = 56 + offset; x < canvas.width - 56; x += 16) {
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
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
  tier: Exclude<TierId, 'none'>;
  deviceId: string;
}

export const RackViewer3D: React.FC<RackViewer3DProps> = ({
  forceFallback = false,
  stateRef,
  allowDoorToggle = false,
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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = transparentBackground ? null : new THREE.Color('#ffffff');

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    camera.position.set(4.5, 0.4, 13.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableZoom = false; // Allow page scroll to drive ScrollTrigger smoothly
    controls.minDistance = 3.2;
    controls.maxDistance = 19.0;
    controls.maxPolarAngle = Math.PI * 0.88;
    controls.minPolarAngle = Math.PI * 0.08;
    controls.target.set(0, -0.1, 0);
    controls.update();

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 1.35);
    hemiLight.position.set(0, 12, 0);
    scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambientLight);

    const frontKeyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    frontKeyLight.position.set(5, 8, 11);
    frontKeyLight.castShadow = true;
    frontKeyLight.shadow.mapSize.width = 1024;
    frontKeyLight.shadow.mapSize.height = 1024;
    frontKeyLight.shadow.bias = -0.0005;
    scene.add(frontKeyLight);

    const rearKeyLight = new THREE.DirectionalLight(0xf8fafc, 1.25);
    rearKeyLight.position.set(-5, 7, -11);
    scene.add(rearKeyLight);

    const rackGroup = new THREE.Group();
    scene.add(rackGroup);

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
        baseGroup.add(bracket);

        const wheel = new THREE.Mesh(casterWheelGeo, darkTrimMat);
        wheel.position.set(cx, -RACK_INNER_HEIGHT / 2 - 0.31, cz);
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

    const frontLeftRail = new THREE.Mesh(railPostGeo, [
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      leftRailFaceMat,
      frameMetalMat,
    ]);
    frontLeftRail.position.set(-railX, RACK_INNER_HEIGHT / 2, FRONT_RAIL_Z - 0.025);
    verticalsGroup.add(frontLeftRail);

    const frontRightRail = new THREE.Mesh(railPostGeo, [
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      rightRailFaceMat,
      frameMetalMat,
    ]);
    frontRightRail.position.set(railX, RACK_INNER_HEIGHT / 2, FRONT_RAIL_Z - 0.025);
    verticalsGroup.add(frontRightRail);

    const rearLeftRail = new THREE.Mesh(railPostGeo, [
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      rightRailFaceMat,
    ]);
    rearLeftRail.position.set(-railX, RACK_INNER_HEIGHT / 2, -FRONT_RAIL_Z + 0.025);
    verticalsGroup.add(rearLeftRail);

    const rearRightRail = new THREE.Mesh(railPostGeo, [
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      frameMetalMat,
      leftRailFaceMat,
    ]);
    rearRightRail.position.set(railX, RACK_INNER_HEIGHT / 2, -FRONT_RAIL_Z + 0.025);
    verticalsGroup.add(rearRightRail);

    // Top Plinth
    const topPlinth = new THREE.Mesh(plinthGeo, frameMetalMat);
    topPlinth.position.set(0, RACK_INNER_HEIGHT / 2 + 0.1, 0);
    topPlinth.castShadow = true;
    topPlinth.receiveShadow = true;
    topGroup.add(topPlinth);

    const topVentGeo = trackGeo(
      new THREE.BoxGeometry(RACK_OUTER_WIDTH * 0.72, 0.04, RACK_OUTER_DEPTH * 0.65)
    );
    const topVent = new THREE.Mesh(topVentGeo, darkTrimMat);
    topVent.position.set(0, RACK_INNER_HEIGHT / 2 + 0.21, 0);
    topGroup.add(topVent);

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

    const textureLoader = new THREE.TextureLoader();
    const loadDeviceTexture = (url: string): THREE.Texture => {
      const tex = textureLoader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
      return trackTex(tex);
    };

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

      const deviceGroup = new THREE.Group();
      rackGroup.add(deviceGroup);
      if (item.id.startsWith('vapor-')) {
        vaporDeviceGroups.push(deviceGroup);
      }

      const frontTex = loadDeviceTexture(item.assets.frontTexture);
      const rearTex = loadDeviceTexture(item.assets.rearTexture);
      const coverTex = trackTex(createChassisCoverTexture(item.chassisColor));

      const chassisSideMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: item.chassisColor,
          roughness: 0.48,
          metalness: 0.58,
        })
      );
      const chassisCoverMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: coverTex,
          roughness: 0.5,
          metalness: 0.55,
        })
      );
      const frontFaceMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: frontTex,
          roughness: 0.35,
          metalness: 0.18,
        })
      );
      const rearFaceMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: rearTex,
          roughness: 0.38,
          metalness: 0.2,
        })
      );

      [chassisSideMat, chassisCoverMat, frontFaceMat, rearFaceMat].forEach((m) => {
        trackedMaterials.push({
          material: m,
          baseColor: m.color.clone(),
          tier,
          deviceId: item.id,
        });
      });

      const bodyDepth = MAX_CHASSIS_DEPTH * item.depthRatio;
      const zFrontFace = FRONT_RAIL_Z;
      const zFrontBodyCenter = zFrontFace - bodyDepth / 2;

      const chassisGeo = trackGeo(new THREE.BoxGeometry(CHASSIS_WIDTH, equipHeight, bodyDepth));
      const chassisMesh = new THREE.Mesh(chassisGeo, [
        chassisSideMat,
        chassisSideMat,
        chassisCoverMat,
        chassisCoverMat,
        frontFaceMat,
        rearFaceMat,
      ]);
      chassisMesh.position.set(0, centerY, zFrontBodyCenter);
      chassisMesh.castShadow = true;
      chassisMesh.receiveShadow = true;
      chassisMesh.userData = { deviceId: item.id, tier };
      deviceGroup.add(chassisMesh);
      pickableMeshes.push(chassisMesh);

      if (item.depthRatio < 0.92) {
        const rearCarrierDepth = 0.14;
        const rearCarrierGeo = trackGeo(
          new THREE.BoxGeometry(CHASSIS_WIDTH, equipHeight, rearCarrierDepth)
        );
        const rearCarrierMesh = new THREE.Mesh(rearCarrierGeo, [
          chassisSideMat,
          chassisSideMat,
          chassisCoverMat,
          chassisCoverMat,
          chassisSideMat,
          rearFaceMat,
        ]);
        rearCarrierMesh.position.set(0, centerY, -FRONT_RAIL_Z + rearCarrierDepth / 2);
        rearCarrierMesh.userData = { deviceId: item.id, tier };
        deviceGroup.add(rearCarrierMesh);
        pickableMeshes.push(rearCarrierMesh);

        const railSliderLen = MAX_CHASSIS_DEPTH - bodyDepth - rearCarrierDepth;
        if (railSliderLen > 0.02) {
          const railSliderGeo = trackGeo(
            new THREE.BoxGeometry(0.04, equipHeight * 0.62, railSliderLen)
          );
          const sliderZ = zFrontFace - bodyDepth - railSliderLen / 2;
          for (const sx of [-1, 1]) {
            const slider = new THREE.Mesh(railSliderGeo, steelRailMat);
            slider.position.set(sx * (CHASSIS_WIDTH / 2 - 0.02), centerY, sliderZ);
            slider.userData = { deviceId: item.id, tier };
            deviceGroup.add(slider);
            pickableMeshes.push(slider);
          }
        }
      }

      const earMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: item.earColor,
          roughness: 0.42,
          metalness: 0.65,
        })
      );
      trackedMaterials.push({
        material: earMat,
        baseColor: earMat.color.clone(),
        tier,
        deviceId: item.id,
      });

      const earGeo = trackGeo(new THREE.BoxGeometry(0.06, equipHeight * 0.92, 0.018));
      for (const sx of [-1, 1]) {
        const frontEar = new THREE.Mesh(earGeo, earMat);
        frontEar.position.set(sx * (CHASSIS_WIDTH / 2 + 0.028), centerY, FRONT_RAIL_Z + 0.004);
        frontEar.userData = { deviceId: item.id, tier };
        deviceGroup.add(frontEar);
        pickableMeshes.push(frontEar);

        const rearEar = new THREE.Mesh(earGeo, earMat);
        rearEar.position.set(sx * (CHASSIS_WIDTH / 2 + 0.028), centerY, -FRONT_RAIL_Z - 0.004);
        rearEar.userData = { deviceId: item.id, tier };
        deviceGroup.add(rearEar);
        pickableMeshes.push(rearEar);
      }

      const outlineGeo = trackGeo(
        new THREE.EdgesGeometry(
          new THREE.BoxGeometry(CHASSIS_WIDTH + 0.1, equipHeight + 0.025, MAX_CHASSIS_DEPTH + 0.05)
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
    AUXILIARY_RACK_FIXTURES.forEach((fixture) => {
      const yPos = getUnitCenterY(fixture.uPosition, fixture.uPosition);
      const patchWidth = CHASSIS_WIDTH * 0.34;
      const patchTex = loadDeviceTexture(fixture.texture);
      const patchFaceMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: patchTex,
          roughness: 0.4,
          metalness: 0.25,
        })
      );
      const patchBodyGeo = trackGeo(new THREE.BoxGeometry(patchWidth, UNIT_HEIGHT * 0.92, 0.22));
      const patchMesh = new THREE.Mesh(patchBodyGeo, [
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        patchFaceMat,
        darkTrimMat,
      ]);
      patchMesh.position.set(-CHASSIS_WIDTH / 2 + patchWidth / 2, yPos, FRONT_RAIL_Z - 0.11);
      auxGroup.add(patchMesh);
    });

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

    for (let u = 1; u <= RACK_TOTAL_UNITS; u++) {
      if (isUnitOccupied(u)) continue;
      const centerY = getUnitCenterY(u, u);

      const frontBlank = new THREE.Mesh(blankGeo, [
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        blankFaceMat,
        darkTrimMat,
      ]);
      frontBlank.position.set(0, centerY, FRONT_RAIL_Z - 0.01);
      frontBlank.castShadow = true;
      frontBlank.receiveShadow = true;
      frontBlanksGroup.add(frontBlank);

      const rearBlank = new THREE.Mesh(blankGeo, [
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        darkTrimMat,
        blankFaceMat,
      ]);
      rearBlank.position.set(0, centerY, -FRONT_RAIL_Z + 0.01);
      rearBlank.castShadow = true;
      rearBlank.receiveShadow = true;
      rearBlanksGroup.add(rearBlank);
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

    // Front & Rear Cabinet Doors (hinged at outer pillars, closed at end of page)
    const doorsGroup = new THREE.Group();
    doorsGroup.visible = false;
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

    // Multi-colored Network Patch-Cable Wiring Animation ("Everything, connected.")
    const wiringGroup = new THREE.Group();
    wiringGroup.visible = false;
    rackGroup.add(wiringGroup);

    const u40Y = getUnitCenterY(40, 40);
    const u38Y = getUnitCenterY(38, 38);
    const u34Y = getUnitCenterY(34, 34);
    const u31Y = getUnitCenterY(31, 31);
    const u28Y = getUnitCenterY(28, 28);
    const u23Y = getUnitCenterY(23, 23);
    const u19Y = getUnitCenterY(18, 19);
    const u17Y = getUnitCenterY(16, 17);
    const u15Y = getUnitCenterY(14, 15);
    const u05Y = getUnitCenterY(4, 5);
    const u02Y = getUnitCenterY(1, 3);
    const zF = FRONT_RAIL_Z;
    const zR = -FRONT_RAIL_Z;

    // Exact UV-to-world port mapping (note: BoxGeometry -Z rear face maps u=0 to +X and u=1 to -X)
    const frontPort = (
      uCenterY: number,
      heightU: number,
      uImg: number,
      vImg: number
    ): [number, number, number, number] => [
      (uImg - 0.5) * CHASSIS_WIDTH,
      uCenterY + (vImg - 0.5) * (heightU * UNIT_HEIGHT - 0.006),
      zF,
      1,
    ];
    const rearPort = (
      uCenterY: number,
      heightU: number,
      uImg: number,
      vImg: number
    ): [number, number, number, number] => [
      (0.5 - uImg) * CHASSIS_WIDTH,
      uCenterY + (vImg - 0.5) * (heightU * UNIT_HEIGHT - 0.006),
      zR,
      -1,
    ];
    const patchWidthU40 = CHASSIS_WIDTH * 0.34;
    const patchCenterXU40 = -CHASSIS_WIDTH / 2 + patchWidthU40 / 2;
    const u40PatchPort = (uImg: number, vImg: number): [number, number, number, number] => [
      patchCenterXU40 + (uImg - 0.5) * patchWidthU40,
      u40Y + (vImg - 0.5) * (UNIT_HEIGHT * 0.92),
      zF,
      1,
    ];

    // Helper to route a cable with straight perpendicular port entry/exit + connector boots
    const makePortToPortPoints = (
      from: [number, number, number, number], // [x, y, zFace, zDir (+1 front, -1 rear)]
      to: [number, number, number, number],
      channelX: number,
      midZExtra = 0
    ): THREE.Vector3[] => {
      const [fx, fy, fz, fDir] = from;
      const [tx, ty, tz, tDir] = to;
      const lead = 0.07;
      const pts: THREE.Vector3[] = [
        new THREE.Vector3(fx, fy, fz + fDir * 0.006),
        new THREE.Vector3(fx, fy, fz + fDir * lead),
      ];
      if (Math.sign(fDir) === Math.sign(tDir)) {
        // Same face (front-to-front or rear-to-rear)
        pts.push(
          new THREE.Vector3(
            channelX,
            (fy + ty) * 0.5 + (fy - ty) * 0.2,
            fz + fDir * (0.16 + midZExtra)
          ),
          new THREE.Vector3(
            channelX,
            (fy + ty) * 0.5 - (fy - ty) * 0.2,
            tz + tDir * (0.16 + midZExtra)
          )
        );
      } else {
        // Pass-through front-to-rear inside the side rail channel
        pts.push(
          new THREE.Vector3(channelX, fy, fz + fDir * 0.14),
          new THREE.Vector3(channelX * 0.96, (fy + ty) * 0.5, 0),
          new THREE.Vector3(channelX, ty, tz + tDir * 0.14)
        );
      }
      pts.push(
        new THREE.Vector3(tx, ty, tz + tDir * lead),
        new THREE.Vector3(tx, ty, tz + tDir * 0.006)
      );
      return pts;
    };

    const cableSpecs: {
      from: [number, number, number, number];
      to: [number, number, number, number];
      channelX: number;
      midZExtra?: number;
      color: number;
      delay: number;
    }[] = [
      // 1-2. Orange fiber pair: U40 LC duplex couplers -> cecloud-router (U38 front 25G SFP28 1 & 2 at u=0.048)
      {
        color: 0xf97316,
        delay: 0.0,
        from: u40PatchPort(0.14, 0.7),
        to: frontPort(u38Y, 1, 0.048, 0.62),
        channelX: -0.92,
      },
      {
        color: 0xf97316,
        delay: 0.04,
        from: u40PatchPort(0.172, 0.6),
        to: frontPort(u38Y, 1, 0.048, 0.26),
        channelX: -0.9,
      },
      // 3-4. Cyan 25GbE/10GbE uplinks: cecloud-router (U38 SFP+ 9/10) -> cecloud-sw-01 (U31 QSFP28 25/26 at u=0.486)
      {
        color: 0x06b6d4,
        delay: 0.08,
        from: frontPort(u38Y, 1, 0.451, 0.26),
        to: frontPort(u31Y, 1, 0.486, 0.62),
        channelX: 0.08,
      },
      {
        color: 0x06b6d4,
        delay: 0.11,
        from: frontPort(u38Y, 1, 0.496, 0.26),
        to: frontPort(u31Y, 1, 0.486, 0.32),
        channelX: 0.12,
        midZExtra: 0.03,
      },
      // 5-6. Violet uplinks: cecloud-router (U38 SFP+ 11/12) -> cecloud-sw-02 (U28 QSFP28 27/28 at u=0.526)
      {
        color: 0x8b5cf6,
        delay: 0.14,
        from: frontPort(u38Y, 1, 0.54, 0.26),
        to: frontPort(u28Y, 1, 0.526, 0.62),
        channelX: 0.16,
        midZExtra: 0.05,
      },
      {
        color: 0x8b5cf6,
        delay: 0.17,
        from: frontPort(u38Y, 1, 0.585, 0.26),
        to: frontPort(u28Y, 1, 0.526, 0.32),
        channelX: 0.2,
        midZExtra: 0.07,
      },
      // 7. Emerald management uplink: cecloud-router (U38 MGMT RJ45 at u=0.646) -> cecloud-sw-03 (U34 SFP+ 1 at u=0.806)
      {
        color: 0x10b981,
        delay: 0.2,
        from: frontPort(u38Y, 1, 0.646, 0.26),
        to: frontPort(u34Y, 1, 0.806, 0.28),
        channelX: 0.72,
      },
      // 8-11. Emerald/Teal management & iDRAC: cecloud-sw-03 (U34 front RJ45 block 1) -> valve-01 & vapor-01..03 (rear iDRAC at u=0.632 -> worldX = -0.25)
      {
        color: 0x10b981,
        delay: 0.22,
        from: frontPort(u34Y, 1, 0.078, 0.28),
        to: rearPort(u23Y, 1, 0.632, 0.26),
        channelX: -0.9,
      },
      {
        color: 0x14b8a6,
        delay: 0.25,
        from: frontPort(u34Y, 1, 0.108, 0.28),
        to: rearPort(u19Y, 2, 0.632, 0.14),
        channelX: -0.91,
      },
      {
        color: 0x14b8a6,
        delay: 0.28,
        from: frontPort(u34Y, 1, 0.138, 0.28),
        to: rearPort(u17Y, 2, 0.632, 0.14),
        channelX: -0.92,
      },
      {
        color: 0x14b8a6,
        delay: 0.31,
        from: frontPort(u34Y, 1, 0.168, 0.28),
        to: rearPort(u15Y, 2, 0.632, 0.14),
        channelX: -0.93,
      },
      // 12-15. Blue primary 25GbE SFP28: cecloud-sw-01 (U31 front SFP28 bank 1) -> valve-01 (rear Riser 3 u=0.685) & vapor-01..03 (rear Slot 7 port 1 u=0.854 -> worldX = -0.68)
      {
        color: 0x3b82f6,
        delay: 0.33,
        from: frontPort(u31Y, 1, 0.104, 0.62),
        to: rearPort(u23Y, 1, 0.685, 0.64),
        channelX: -0.88,
      },
      {
        color: 0x3b82f6,
        delay: 0.36,
        from: frontPort(u31Y, 1, 0.134, 0.62),
        to: rearPort(u19Y, 2, 0.854, 0.82),
        channelX: -0.89,
      },
      {
        color: 0x3b82f6,
        delay: 0.39,
        from: frontPort(u31Y, 1, 0.164, 0.62),
        to: rearPort(u17Y, 2, 0.854, 0.82),
        channelX: -0.9,
      },
      {
        color: 0x3b82f6,
        delay: 0.42,
        from: frontPort(u31Y, 1, 0.194, 0.62),
        to: rearPort(u15Y, 2, 0.854, 0.82),
        channelX: -0.91,
      },
      // 16-19. Amber & Magenta redundant 25GbE SFP28: cecloud-sw-02 (U28 front SFP28 bank 1) -> valve-01 (rear Riser 3 port 2 u=0.736) & vapor-01..03 (rear Slot 7 port 2 u=0.906 -> worldX = -0.78)
      {
        color: 0xf59e0b,
        delay: 0.44,
        from: frontPort(u28Y, 1, 0.104, 0.32),
        to: rearPort(u23Y, 1, 0.736, 0.64),
        channelX: -0.87,
      },
      {
        color: 0xf59e0b,
        delay: 0.46,
        from: frontPort(u28Y, 1, 0.134, 0.32),
        to: rearPort(u19Y, 2, 0.906, 0.82),
        channelX: -0.92,
      },
      {
        color: 0xec4899,
        delay: 0.48,
        from: frontPort(u28Y, 1, 0.164, 0.32),
        to: rearPort(u17Y, 2, 0.906, 0.82),
        channelX: -0.93,
      },
      {
        color: 0xf59e0b,
        delay: 0.5,
        from: frontPort(u28Y, 1, 0.194, 0.32),
        to: rearPort(u15Y, 2, 0.906, 0.82),
        channelX: -0.94,
      },
      // 20. Red DC battery interconnect: SYNDOME UPS (U04-05 rear Anderson at u=0.916) <-> SYNDOME Battery Pack (U01-03 rear Anderson at u=0.118)
      {
        color: 0xef4444,
        delay: 0.52,
        from: rearPort(u05Y, 2, 0.916, 0.26),
        to: rearPort(u02Y, 3, 0.118, 0.48),
        channelX: 0.0,
      },
    ];

    const bootGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.02, 0.036));
    const pulseGeo = trackGeo(new THREE.SphereGeometry(0.018, 10, 10));
    const animatedCables = cableSpecs.map((spec) => {
      const points = makePortToPortPoints(spec.from, spec.to, spec.channelX, spec.midZExtra ?? 0);
      const curve = new THREE.CatmullRomCurve3(points);
      const tubularSegments = 56;
      const radialSegments = 8;
      const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, tubularSegments, 0.0075, radialSegments, false));
      const totalIndices = tubeGeo.index ? tubeGeo.index.count : 0;
      const tubeMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: spec.color,
          emissive: spec.color,
          emissiveIntensity: 0.4,
          roughness: 0.35,
          metalness: 0.2,
        })
      );
      const mesh = new THREE.Mesh(tubeGeo, tubeMat);
      wiringGroup.add(mesh);

      // Realistic RJ45 / SFP28 connector boots plugged into both ports
      const bootMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: spec.color,
          roughness: 0.45,
          metalness: 0.25,
        })
      );
      const startBoot = new THREE.Mesh(bootGeo, bootMat);
      startBoot.position.set(spec.from[0], spec.from[1], spec.from[2] + spec.from[3] * 0.014);
      wiringGroup.add(startBoot);

      const endBoot = new THREE.Mesh(bootGeo, bootMat);
      endBoot.position.set(spec.to[0], spec.to[1], spec.to[2] + spec.to[3] * 0.014);
      wiringGroup.add(endBoot);

      const pulseMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: 0.95,
        })
      );
      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      wiringGroup.add(pulse);

      return { curve, tubeGeo, totalIndices, delay: spec.delay, pulse, startBoot, endBoot };
    });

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
    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3(0, -0.1, 0);

    let lastCamSig = '';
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
    const doorOpenState = { front: false, rear: false };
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

    const onPointerMove = (e: PointerEvent) => {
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
          applyHoverOutline(matched.id);
          setHoveredDevice(matched);
          setHoverPos({
            x: Math.min(Math.max(e.clientX - rect.left, 90), rect.width - 90),
            y: Math.max(e.clientY - rect.top - 14, 40),
          });
          return;
        }
      }
      applyHoverOutline(null);
      setHoveredDevice(null);
      setHoverPos(null);
    };

    const onPointerLeave = () => {
      applyHoverOutline(null);
      setHoveredDevice(null);
      setHoverPos(null);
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
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const dimGrey = new THREE.Color('#94a3b8');
    const liftEmissive = new THREE.Color('#0c2d48');
    const blackEmissive = new THREE.Color(0x000000);

    const animate = () => {
      if (disposed) return;
      animationFrameId = requestAnimationFrame(animate);

      const state = stateRef?.current;
      const buildVal = state ? state.build : 1;
      applyBuild(buildVal);

      if (state) {
        const sig = `${state.camTheta.toFixed(3)}:${state.camPhi.toFixed(3)}:${state.camRadius.toFixed(2)}:${state.camTargetY.toFixed(2)}`;
        if (sig !== lastCamSig) {
          userControlling = false;
          lastCamSig = sig;
        }
        if (!userControlling) {
          camSpherical.radius = state.camRadius;
          camSpherical.phi = THREE.MathUtils.clamp(state.camPhi, 0.2, Math.PI - 0.2);
          camSpherical.theta = state.camTheta;
          desiredTarget.set(0, state.camTargetY, 0);
          desiredPos.setFromSpherical(camSpherical).add(desiredTarget);
          camera.position.lerp(desiredPos, 0.16);
          controls.target.lerp(desiredTarget, 0.16);
        }
      }

      // Power Tier visual story
      const powerAmount = THREE.MathUtils.clamp(state?.powerFlow ?? 0, 0, 1);
      if (powerAmount > 0.01) {
        powerGroup.visible = true;
        const tSec = performance.now() * 0.001;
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
      const vaporAmount = THREE.MathUtils.clamp(state?.vaporCloud ?? 0, 0, 1);

      // Gently slide vapor-01..03 forward on their rails during the Compute story
      if (buildVal >= 0.99) {
        const pullOutZ = Math.sin(vaporAmount * Math.PI * 0.5) * 0.16;
        vaporDeviceGroups.forEach((grp, idx) => {
          grp.position.z = pullOutZ * (1 - idx * 0.08);
        });
      }

      if (vaporAmount > 0.01) {
        vaporCloudGroup.visible = true;
        const tSec = performance.now() * 0.001;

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

      // Front & rear cabinet doors closing animation + interactive click-to-open override
      const doorAmount = THREE.MathUtils.clamp(state?.doorClose ?? 0, 0, 1);
      if (doorAmount > 0.001) {
        doorsGroup.visible = true;
        const closedT = easeOutCubic(doorAmount);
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
          0.14
        );
        rearDoorPivot.rotation.y = THREE.MathUtils.lerp(
          rearDoorPivot.rotation.y,
          targetRearAngle,
          0.14
        );
      } else {
        doorsGroup.visible = false;
      }

      // Multi-colored patch cable wiring animation ("Everything, connected.")
      const wireAmount = THREE.MathUtils.clamp(state?.networkWiring ?? 0, 0, 1);
      if (wireAmount > 0.005) {
        wiringGroup.visible = true;
        const tSec = performance.now() * 0.001;
        animatedCables.forEach((cable, idx) => {
          const drawT = seg(wireAmount, cable.delay, Math.min(1, cable.delay + 0.55));
          // Round down to multiple of 6 indices per segment so faces stay clean
          const rawCount = Math.floor(cable.totalIndices * drawT);
          const alignedCount = rawCount - (rawCount % 6);
          cable.tubeGeo.setDrawRange(0, alignedCount);
          cable.startBoot.visible = drawT > 0.02;
          cable.endBoot.visible = drawT > 0.95;

          if (drawT > 0.1) {
            cable.pulse.visible = true;
            const pulseT = ((tSec * 0.65 + idx * 0.17) % 1) * drawT;
            cable.curve.getPointAt(pulseT, cable.pulse.position);
          } else {
            cable.pulse.visible = false;
          }
        });
      } else {
        wiringGroup.visible = false;
      }

      for (const entry of trackedMaterials) {
        const isHovered = activeHoverId === entry.deviceId;
        if (activeTier !== 'none' && dimAmount > 0.01 && entry.tier !== activeTier && !isHovered) {
          entry.material.color.copy(entry.baseColor).lerp(dimGrey, dimAmount * 0.65);
          entry.material.emissive.copy(blackEmissive);
        } else {
          entry.material.color.copy(entry.baseColor);
          if (isHovered || (activeTier !== 'none' && entry.tier === activeTier && dimAmount > 0.05)) {
            entry.material.emissive.copy(liftEmissive);
            entry.material.emissiveIntensity = isHovered ? 0.9 : 0.35 * dimAmount;
          } else {
            entry.material.emissive.copy(blackEmissive);
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      domElem.removeEventListener('pointerdown', onPointerDown);
      domElem.removeEventListener('pointerup', onPointerUp);
      domElem.removeEventListener('pointermove', onPointerMove);
      domElem.removeEventListener('pointerleave', onPointerLeave);
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [webglSupported, stateRef, allowDoorToggle, transparentBackground]);

  if (!webglSupported) {
    return (
      <div className="bg-white p-4" data-testid="rack-fallback-view">
        <img
          src="/textures/rack-diagram.png"
          alt="CE Cloud 42U Rack Front and Rear Elevation"
          className="mx-auto max-h-[640px] w-auto object-contain"
        />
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
