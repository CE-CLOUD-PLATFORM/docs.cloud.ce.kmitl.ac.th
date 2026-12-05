export type EquipmentCategory = 'routing' | 'switching' | 'compute' | 'power';

export interface RackEquipmentItem {
  id: string;
  name: string;
  model: string;
  category: EquipmentCategory;
  /** Bottom-most rack unit occupied (1 = bottom of rack, 42 = top of rack) */
  uStart: number;
  /** Top-most rack unit occupied */
  uEnd: number;
  heightU: number;
  rackPositionLabel: string;
  quantityInRack: number;
  /** Physical depth ratio (0.35 to 0.96 of inner rack depth) for 3D proportions */
  depthRatio: number;
  chassisColor: string;
  earColor: string;
  assets: {
    frontTexture: string;
    rearTexture: string;
  };
}

export interface AuxiliaryRackFixture {
  id: string;
  name: string;
  uPosition: number;
  texture: string;
}

export const RACK_TOTAL_UNITS = 42;

export const RACK_EQUIPMENT: RackEquipmentItem[] = [
  {
    id: 'cecloud-router',
    name: 'cecloud-router',
    model: 'MikroTik CCR2004-1G-12S+2XS',
    category: 'routing',
    uStart: 38,
    uEnd: 38,
    heightU: 1,
    rackPositionLabel: 'U38 (1U)',
    quantityInRack: 1,
    depthRatio: 0.42,
    chassisColor: '#e8ecef',
    earColor: '#d0d7de',
    assets: {
      frontTexture: '/textures/cecloud-router-front-mfr.png',
      rearTexture: '/textures/cecloud-router-rear-mfr.png',
    },
  },
  {
    id: 'cecloud-sw-03',
    name: 'cecloud-sw-03',
    model: 'MikroTik CRS354-48G-4S+2Q+RM',
    category: 'switching',
    uStart: 34,
    uEnd: 34,
    heightU: 1,
    rackPositionLabel: 'U34 (1U)',
    quantityInRack: 1,
    depthRatio: 0.48,
    chassisColor: '#e2e6ea',
    earColor: '#cbd5e1',
    assets: {
      frontTexture: '/textures/cecloud-sw-03-front-mfr.png',
      rearTexture: '/textures/cecloud-sw-03-rear-mfr.png',
    },
  },
  {
    id: 'cecloud-sw-01',
    name: 'cecloud-sw-01',
    model: 'Dell PowerSwitch S5224F-ON',
    category: 'switching',
    uStart: 31,
    uEnd: 31,
    heightU: 1,
    rackPositionLabel: 'U31 (1U)',
    quantityInRack: 1,
    depthRatio: 0.68,
    chassisColor: '#2d3138',
    earColor: '#4b525c',
    assets: {
      frontTexture: '/textures/cecloud-sw-01-front.png',
      rearTexture: '/textures/cecloud-sw-01-rear.png',
    },
  },
  {
    id: 'cecloud-sw-02',
    name: 'cecloud-sw-02',
    model: 'Dell PowerSwitch S5224F-ON',
    category: 'switching',
    uStart: 28,
    uEnd: 28,
    heightU: 1,
    rackPositionLabel: 'U28 (1U)',
    quantityInRack: 1,
    depthRatio: 0.68,
    chassisColor: '#2d3138',
    earColor: '#4b525c',
    assets: {
      frontTexture: '/textures/cecloud-sw-02-front.png',
      rearTexture: '/textures/cecloud-sw-02-rear.png',
    },
  },
  {
    id: 'valve-01',
    name: 'valve-01',
    model: 'Dell PowerEdge R6515',
    category: 'compute',
    uStart: 23,
    uEnd: 23,
    heightU: 1,
    rackPositionLabel: 'U23 (1U)',
    quantityInRack: 1,
    depthRatio: 0.94,
    chassisColor: '#272b30',
    earColor: '#64748b',
    assets: {
      frontTexture: '/textures/valve-01-front.png',
      rearTexture: '/textures/valve-01-rear.png',
    },
  },
  {
    id: 'vapor-01',
    name: 'vapor-01',
    model: 'Dell PowerEdge R7625',
    category: 'compute',
    uStart: 18,
    uEnd: 19,
    heightU: 2,
    rackPositionLabel: 'U18–U19 (2U)',
    quantityInRack: 1,
    depthRatio: 0.96,
    chassisColor: '#22262b',
    earColor: '#64748b',
    assets: {
      frontTexture: '/textures/vapor-01-front.png',
      rearTexture: '/textures/vapor-01-rear.png',
    },
  },
  {
    id: 'vapor-02',
    name: 'vapor-02',
    model: 'Dell PowerEdge R7625',
    category: 'compute',
    uStart: 16,
    uEnd: 17,
    heightU: 2,
    rackPositionLabel: 'U16–U17 (2U)',
    quantityInRack: 1,
    depthRatio: 0.96,
    chassisColor: '#22262b',
    earColor: '#64748b',
    assets: {
      frontTexture: '/textures/vapor-02-front.png',
      rearTexture: '/textures/vapor-02-rear.png',
    },
  },
  {
    id: 'vapor-03',
    name: 'vapor-03',
    model: 'Dell PowerEdge R7625',
    category: 'compute',
    uStart: 14,
    uEnd: 15,
    heightU: 2,
    rackPositionLabel: 'U14–U15 (2U)',
    quantityInRack: 1,
    depthRatio: 0.96,
    chassisColor: '#22262b',
    earColor: '#64748b',
    assets: {
      frontTexture: '/textures/vapor-03-front.png',
      rearTexture: '/textures/vapor-03-rear.png',
    },
  },
  {
    id: 'syndome-ups',
    name: 'SYNDOME UPS',
    model: 'SYNDOME Rackmount UPS',
    category: 'power',
    uStart: 4,
    uEnd: 5,
    heightU: 2,
    rackPositionLabel: 'U04–U05 (2U)',
    quantityInRack: 1,
    depthRatio: 0.86,
    chassisColor: '#181a1e',
    earColor: '#26292f',
    assets: {
      frontTexture: '/textures/syndome-ups-front.png',
      rearTexture: '/textures/syndome-ups-rear.png',
    },
  },
  {
    id: 'syndome-battery-pack',
    name: 'SYNDOME Battery Pack',
    model: 'SYNDOME External Battery Pack',
    category: 'power',
    uStart: 1,
    uEnd: 3,
    heightU: 3,
    rackPositionLabel: 'U01–U03 (3U)',
    quantityInRack: 1,
    depthRatio: 0.86,
    chassisColor: '#121316',
    earColor: '#22252a',
    assets: {
      frontTexture: '/textures/syndome-battery-front.png',
      rearTexture: '/textures/syndome-battery-rear.png',
    },
  },
];

export const AUXILIARY_RACK_FIXTURES: AuxiliaryRackFixture[] = [
  {
    id: 'u40-fiber-patch',
    name: 'U40 6-Port Duplex Fiber Patch Bracket',
    uPosition: 40,
    texture: '/textures/u40-patch-front.png',
  },
];
