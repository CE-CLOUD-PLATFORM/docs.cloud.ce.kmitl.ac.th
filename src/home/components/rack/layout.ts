import { RACK_TOTAL_UNITS } from '../../data/equipment';

export const UNIT_HEIGHT = 0.2;
export const CHASSIS_WIDTH = 1.92;
export const RAIL_WIDTH = 0.14;
export const RACK_OUTER_WIDTH = CHASSIS_WIDTH + RAIL_WIDTH * 2 + 0.16;
export const RACK_INNER_HEIGHT = RACK_TOTAL_UNITS * UNIT_HEIGHT;
export const MAX_CHASSIS_DEPTH = 2.35;
export const RACK_OUTER_DEPTH = MAX_CHASSIS_DEPTH + 0.26;
export const FRONT_RAIL_Z = MAX_CHASSIS_DEPTH / 2;
/** Clear D-ring interior, between the inboard guide and the channel's steel wall.
 * These are clear-space bounds, not the cabinet's nominal outside dimensions.
 */
export const CABLE_CHANNEL = {
  minX: 1.001, maxX: 1.095, minZ: 0.701, maxZ: 0.969,
  // Service passage around the rail ends and the back of the U-channel flange.
  railBypassX: 1.131, railGapZ: 1.208, flangeBypassZ: 0.59, entryX: 1.017,
} as const;
export function getUnitCenterY(uStart: number, uEnd: number): number {
  return -RACK_INNER_HEIGHT / 2 + ((uStart + uEnd) / 2 - 0.5) * UNIT_HEIGHT;
}
