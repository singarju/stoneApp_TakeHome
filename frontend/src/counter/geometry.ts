import { CUTOUT_SIZE, type Cutout, type Point } from './types';

export const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export function signedArea(pts: Point[]): number {
  let sum = 0;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  });
  return sum / 2;
}

export function bounds(pts: Point[]) {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

// convex = outside corner. reflex = inside corner.
export function cornerKind(pts: Point[], i: number): 'convex' | 'reflex' | 'flat' {
  const n = pts.length;
  const prev = pts[(i + n - 1) % n], here = pts[i], next = pts[(i + 1) % n];
  const cross = (here.x - prev.x) * (next.y - here.y) - (here.y - prev.y) * (next.x - here.x);
  const s = cross * signedArea(pts);
  return s > 1e-9 ? 'convex' : s < -1e-9 ? 'reflex' : 'flat';
}

export function pointInPolygon(p: Point, pts: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const orient = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);

function cross(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = orient(c, d, a), d2 = orient(c, d, b), d3 = orient(a, b, c), d4 = orient(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

interface Rect { x: number; y: number; w: number; h: number } // x, y is the center

const GAP = 1; // inches of clearance between a cutout and an edge or another cutout

function corners(r: Rect): Point[] {
  const w = r.w / 2 + GAP, h = r.h / 2 + GAP;
  return [
    { x: r.x - w, y: r.y - h }, { x: r.x + w, y: r.y - h },
    { x: r.x + w, y: r.y + h }, { x: r.x - w, y: r.y + h },
  ];
}

export function rectInsidePolygon(r: Rect, pts: Point[]): boolean {
  const box = corners(r);
  if (!box.every((c) => pointInPolygon(c, pts))) return false;
  const [minX, maxX, minY, maxY] = [box[0].x, box[2].x, box[0].y, box[2].y];
  if (pts.some((p) => p.x > minX && p.x < maxX && p.y > minY && p.y < maxY)) return false;
  return !pts.some((a, i) => {
    const b = pts[(i + 1) % pts.length];
    return box.some((c, k) => cross(a, b, c, box[(k + 1) % 4]));
  });
}

const rectsOverlap = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + GAP && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + GAP;

export const cutoutRect = (c: Pick<Cutout, 'type' | 'x' | 'y' | 'rotated'>): Rect => {
  const { w, h } = CUTOUT_SIZE[c.type];
  return c.rotated ? { x: c.x, y: c.y, w: h, h: w } : { x: c.x, y: c.y, w, h };
};

// True when the cutout fits inside the counter and clears every other cutout.
export function cutoutFits(c: Cutout, others: Cutout[], pts: Point[]): boolean {
  const r = cutoutRect(c);
  return rectInsidePolygon(r, pts) && !others.some((o) => rectsOverlap(r, cutoutRect(o)));
}

// Finds free space for a new cutout. Searches a 3 in grid, nearest to the center first.
export function findFreeSpot(type: Cutout['type'], others: Cutout[], pts: Point[]): Point | null {
  const { minX, maxX, minY, maxY } = bounds(pts);
  const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  const spots: Point[] = [];
  for (let x = minX; x <= maxX; x += 3) for (let y = minY; y <= maxY; y += 3) spots.push({ x, y });
  spots.sort((a, b) => dist(a, center) - dist(b, center));
  return spots.find((s) => cutoutFits({ type, ...s }, others, pts)) ?? null;
}

// Returns the cutout moved the shortest way (up to reach inches) to a place where it fits, or null.
export function nearestFit(c: Cutout, others: Cutout[], pts: Point[], reach = 12): Cutout | null {
  const offsets: Point[] = [];
  for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) offsets.push({ x: dx, y: dy });
  offsets.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  for (const o of offsets) {
    const moved = { ...c, x: c.x + o.x, y: c.y + o.y };
    if (cutoutFits(moved, others, pts)) return moved;
  }
  return null;
}
