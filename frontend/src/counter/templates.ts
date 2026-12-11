import type { Corner, EdgeType, Point } from './types';

export type Shape = 'rectangle' | 'L' | 'U';
export type DimKey = 'width' | 'height' | 'depth';
export type Dims = Record<DimKey, number>;

export const SHAPES: Shape[] = ['rectangle', 'L', 'U'];

export const SHAPE_LABELS: Record<Shape, string> = { rectangle: 'Rectangle', L: 'L shape', U: 'U shape' };

export const DIM_FIELDS: Record<Shape, { key: DimKey; label: string }[]> = {
  rectangle: [{ key: 'width', label: 'Length' }, { key: 'depth', label: 'Depth' }],
  L: [{ key: 'width', label: 'Back leg length' }, { key: 'height', label: 'Side leg length' }, { key: 'depth', label: 'Depth' }],
  U: [{ key: 'width', label: 'Width' }, { key: 'height', label: 'Leg length' }, { key: 'depth', label: 'Depth' }],
};

// 25.5 in is the standard kitchen counter depth.
export const DEFAULT_DIMS: Record<Shape, Dims> = {
  rectangle: { width: 96, height: 0, depth: 25.5 },
  L: { width: 120, height: 96, depth: 25.5 },
  U: { width: 120, height: 96, depth: 25.5 },
};

const MIN_DEPTH = 12, MAX_DEPTH = 48, MAX_LENGTH = 300, MIN_OPENING = 12;

// Returns a message for the user, or null when the sizes make a valid shape.
export function validateDims(shape: Shape, d: Dims): string | null {
  const used = DIM_FIELDS[shape].map((f) => d[f.key]);
  if (used.some((v) => !Number.isFinite(v))) return 'Enter a number in every size field.';
  if (d.depth < MIN_DEPTH || d.depth > MAX_DEPTH) return `Depth must be ${MIN_DEPTH} to ${MAX_DEPTH} in.`;
  if (used.some((v) => v > MAX_LENGTH)) return `Sizes can be at most ${MAX_LENGTH} in.`;
  if (shape === 'rectangle') return d.width < MIN_DEPTH ? `Length must be at least ${MIN_DEPTH} in.` : null;
  if (d.height < d.depth + MIN_OPENING) return `Leg length must be at least ${d.depth + MIN_OPENING} in (depth plus ${MIN_OPENING}).`;
  if (shape === 'L') return d.width < d.depth + MIN_OPENING ? `Back leg must be at least ${d.depth + MIN_OPENING} in (depth plus ${MIN_OPENING}).` : null;
  return d.width < 2 * d.depth + MIN_OPENING ? `Width must be at least ${2 * d.depth + MIN_OPENING} in (two depths plus ${MIN_OPENING}).` : null;
}

// Points run clockwise on screen. The back wall is the top edge.
export function buildPoints(shape: Shape, d: Dims): Point[] {
  const { width: w, height: h, depth: t } = d;
  const p = (x: number, y: number) => ({ x, y });
  switch (shape) {
    case 'rectangle': return [p(0, 0), p(w, 0), p(w, t), p(0, t)];
    case 'L': return [p(0, 0), p(w, 0), p(w, t), p(t, t), p(t, h), p(0, h)];
    case 'U': return [p(0, 0), p(w, 0), p(w, h), p(w - t, h), p(w - t, t), p(t, t), p(t, h), p(0, h)];
  }
}

// Sides against a wall start as Wall. All other sides start as Eased.
export function defaultEdges(shape: Shape): EdgeType[] {
  switch (shape) {
    case 'rectangle': return ['Wall', 'Eased', 'Eased', 'Eased'];
    case 'L': return ['Wall', 'Eased', 'Eased', 'Eased', 'Eased', 'Wall'];
    case 'U': return ['Wall', 'Wall', 'Eased', 'Eased', 'Eased', 'Eased', 'Eased', 'Wall'];
  }
}

export const defaultCorners = (shape: Shape): Corner[] =>
  Array.from({ length: buildPoints(shape, DEFAULT_DIMS[shape]).length }, () => ({ type: 'Square', radiusIn: 0 }));
