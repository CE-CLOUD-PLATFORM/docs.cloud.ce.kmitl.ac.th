export type TierId = 'none' | 'power' | 'compute' | 'network';

export interface StageState {
  /** 0 -> 1: rack assembly (frame, rails, sides, devices, blank panels) */
  build: number;
  /** Horizontal orbit angle (radians) around Y axis (0 = +Z front, PI = -Z rear) */
  camTheta: number;
  /** Vertical polar angle (radians) from +Y axis (PI/2 = level) */
  camPhi: number;
  /** Camera distance from look-at target */
  camRadius: number;
  /** Look-at target Y height on the rack */
  camTargetY: number;
  /** Active tier highlighted during the infrastructure tour */
  tier: TierId;
  /** 0 -> 1: how strongly non-active tiers are dimmed */
  dim: number;
  /** 0 -> 1: warm power bus glow rising from UPS/battery */
  powerFlow: number;
  /** 0 -> 1: visual transition of vapor rising from vapor-01..03 and forming a cloud */
  vaporCloud: number;
  /** 0 -> 1: color-coded network patch cables drawing between switches, router, and nodes */
  networkWiring: number;
  /** 0 -> 1: front & rear cabinet doors swinging shut */
  doorClose: number;
}

export const createStageState = (): StageState => ({
  build: 0,
  camTheta: 0.32,
  camPhi: 1.5,
  camRadius: 13.6,
  camTargetY: -0.1,
  tier: 'none',
  dim: 0,
  powerFlow: 0,
  vaporCloud: 0,
  networkWiring: 0,
  doorClose: 0,
});
