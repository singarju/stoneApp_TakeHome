// These types mirror backend/CounterQuote.Api/Pricing. Enum values are the C# names.
export type Material = 'Granite' | 'Quartz' | 'Marble' | 'Quartzite' | 'Laminate';
export type Tier = 'Entry' | 'Mid' | 'Premium';
export type EdgeType = 'Wall' | 'Eased' | 'HalfBullnose' | 'FullBullnose' | 'Ogee' | 'DoubleOgee' | 'Mitered';
export type CornerType = 'Square' | 'Radius' | 'Clip';
export type CutoutType = 'SinkUndermount' | 'SinkDropIn' | 'SinkFarmhouse' | 'Cooktop' | 'FaucetHole';

export interface Point { x: number; y: number }
export interface Corner { type: CornerType; radiusIn: number }
// rotated turns the cutout 90 degrees. The width and height swap.
export interface Cutout { type: CutoutType; x: number; y: number; rotated?: boolean }

export interface Counter {
  points: Point[];
  edges: EdgeType[];
  corners: Corner[];
  cutouts: Pick<Cutout, 'type'>[];
  material: Material;
  tier: Tier;
}

export interface QuoteLine { label: string; quantity: number; unit: string; rate: number; amount: number }
export interface Quote { areaSqFt: number; lines: QuoteLine[]; total: number; seams: number; warnings: string[] }

export const MATERIALS: Material[] = ['Granite', 'Quartz', 'Marble', 'Quartzite', 'Laminate'];
export const TIERS: Tier[] = ['Entry', 'Mid', 'Premium'];
export const TIERED: Material[] = ['Granite', 'Quartz'];

export const EDGE_LABELS: Record<EdgeType, string> = {
  Wall: 'Wall (no charge)',
  Eased: 'Eased (included)',
  HalfBullnose: 'Half bullnose',
  FullBullnose: 'Full bullnose',
  Ogee: 'Ogee',
  DoubleOgee: 'Double ogee',
  Mitered: 'Mitered',
};

export const CUTOUT_LABELS: Record<CutoutType, string> = {
  SinkUndermount: 'Undermount sink',
  SinkDropIn: 'Drop-in sink',
  SinkFarmhouse: 'Farmhouse sink',
  Cooktop: 'Cooktop',
  FaucetHole: 'Faucet hole',
};

// Cutout size in inches.
export const CUTOUT_SIZE: Record<CutoutType, { w: number; h: number }> = {
  SinkUndermount: { w: 30, h: 18 },
  SinkDropIn: { w: 33, h: 22 },
  SinkFarmhouse: { w: 33, h: 21 },
  Cooktop: { w: 30, h: 21 },
  FaucetHole: { w: 2, h: 2 },
};

// Radius choices in inches. The backend accepts 1.5 to 6.
export const RADII = [1.5, 2, 3, 4, 5, 6];
