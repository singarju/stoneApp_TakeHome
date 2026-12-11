import { cornerKind, cutoutFits } from './geometry';
import { SHAPES, buildPoints, validateDims, type Dims, type Shape } from './templates';
import {
  CUTOUT_LABELS, EDGE_LABELS, RADII, TIERS,
  type Corner, type Cutout, type EdgeType, type Tier,
} from './types';

// What a job stores in Job.counterJson. The material is stored in Job.material.
export interface SavedCounter {
  version: 1;
  shape: Shape;
  dims: Dims;
  edges: EdgeType[];
  corners: Corner[];
  cutouts: Cutout[];
  tier: Tier;
}

// "{}" and "" both mean the job has no drawing yet.
export const isBlank = (json: string) => json.trim() === '' || json.trim() === '{}';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

// Returns null for anything that does not describe a valid drawing, so bad data never reaches the screen.
export function parseSaved(json: string): SavedCounter | null {
  let raw: any;
  try { raw = JSON.parse(json); } catch { return null; }
  if (raw?.version !== 1 || !isOneOf(SHAPES, raw.shape) || !isOneOf(TIERS, raw.tier)) return null;

  const d = raw.dims;
  if (!isNum(d?.width) || !isNum(d?.height) || !isNum(d?.depth)) return null;
  const dims: Dims = { width: d.width, height: d.height, depth: d.depth };
  if (validateDims(raw.shape, dims)) return null;

  const points = buildPoints(raw.shape, dims);
  if (!Array.isArray(raw.edges) || raw.edges.length !== points.length) return null;
  if (!raw.edges.every((e: unknown) => isOneOf(Object.keys(EDGE_LABELS) as EdgeType[], e))) return null;

  if (!Array.isArray(raw.corners) || raw.corners.length !== points.length) return null;
  const cornersOk = raw.corners.every((c: any, i: number) => {
    if (c?.type === 'Square') return true;
    if (c?.type === 'Radius') return cornerKind(points, i) === 'convex' && RADII.includes(c.radiusIn);
    if (c?.type === 'Clip') return cornerKind(points, i) === 'reflex';
    return false;
  });
  if (!cornersOk) return null;

  if (!Array.isArray(raw.cutouts)) return null;
  const cutouts: Cutout[] = [];
  for (const c of raw.cutouts) {
    if (!isOneOf(Object.keys(CUTOUT_LABELS) as Cutout['type'][], c?.type) || !isNum(c.x) || !isNum(c.y)) return null;
    if (c.rotated !== undefined && typeof c.rotated !== 'boolean') return null;
    const cutout: Cutout = { type: c.type, x: c.x, y: c.y, rotated: c.rotated === true };
    if (!cutoutFits(cutout, cutouts, points)) return null;
    cutouts.push(cutout);
  }

  return {
    version: 1, shape: raw.shape, dims, edges: raw.edges,
    corners: raw.corners.map((c: Corner) => ({ type: c.type, radiusIn: c.radiusIn })),
    cutouts, tier: raw.tier,
  };
}

// One writer for saving and for the unsaved-changes check. The key order must match parseSaved.
export const serialize = (c: SavedCounter) =>
  JSON.stringify({ version: 1, shape: c.shape, dims: c.dims, edges: c.edges, corners: c.corners, tier: c.tier,
    cutouts: c.cutouts.map((k) => ({ type: k.type, x: k.x, y: k.y, rotated: k.rotated === true })) });
