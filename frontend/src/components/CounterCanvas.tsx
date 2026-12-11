import { type KeyboardEvent, type PointerEvent, useRef } from 'react';
import { bounds, cornerKind, cutoutRect, dist, signedArea } from '../counter/geometry';
import { CUTOUT_LABELS, EDGE_LABELS, type Corner, type Cutout, type EdgeType, type Point } from '../counter/types';

export type Selection = { kind: 'edge' | 'corner' | 'cutout'; index: number };

interface Props {
  points: Point[];
  edges: EdgeType[];
  corners: Corner[];
  cutouts: Cutout[];
  selection: Selection | null;
  onSelect: (s: Selection | null) => void;
  onMoveCutout: (index: number, x: number, y: number) => void;
  onRotateCutout: (index: number) => void;
}

const VIEW_W = 720, VIEW_H = 420, PAD = 56;

const activate = (action: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action(); }
};

export function CounterCanvas({ points, edges, corners, cutouts, selection, onSelect, onMoveCutout, onRotateCutout }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ index: number; dx: number; dy: number } | null>(null);

  const { minX, maxX, minY, maxY } = bounds(points);
  const scale = Math.min((VIEW_W - 2 * PAD) / (maxX - minX), (VIEW_H - 2 * PAD) / (maxY - minY));
  const ox = (VIEW_W - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (VIEW_H - (maxY - minY) * scale) / 2 - minY * scale;
  const px = (p: Point): Point => ({ x: ox + p.x * scale, y: oy + p.y * scale });
  const orientation = signedArea(points) > 0 ? 1 : -1;

  const toInches = (e: PointerEvent): Point => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: (p.x - ox) / scale, y: (p.y - oy) / scale };
  };

  const isSelected = (kind: Selection['kind'], index: number) => selection?.kind === kind && selection.index === index;
  const outline = points.map((p) => `${px(p).x},${px(p).y}`).join(' ');

  return (
    <svg
      ref={svgRef}
      className="canvas"
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      role="group"
      aria-label="Counter drawing"
      onPointerDown={(e) => { if (e.target === e.currentTarget) onSelect(null); }}
    >
      <polygon points={outline} className="counter-fill" onPointerDown={() => onSelect(null)} />

      {edges.map((type, i) => {
        const a = px(points[i]), b = px(points[(i + 1) % points.length]);
        const len = dist(a, b) || 1;
        const nx = (orientation * (b.y - a.y)) / len, ny = (orientation * -(b.x - a.x)) / len;
        const label = `${Math.round(dist(points[i], points[(i + 1) % points.length]) * 100) / 100}″`;
        // Keep the text clear of the line. Side labels need room for half their width.
        const gap = 14 + Math.abs(nx) * label.length * 3.6;
        const select = () => onSelect({ kind: 'edge', index: i });
        return (
          <g key={`e${i}`} role="button" tabIndex={0} aria-label={`Side ${i + 1}, ${label}, ${EDGE_LABELS[type]}`} onClick={select} onKeyDown={activate(select)}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`edge ${type === 'Wall' ? 'edge-wall' : 'edge-open'} ${isSelected('edge', i) ? 'is-selected' : ''}`} />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="hit" />
            <text x={(a.x + b.x) / 2 + nx * gap} y={(a.y + b.y) / 2 + ny * gap} className="dim-label">{label}</text>
          </g>
        );
      })}

      {cutouts.map((c, i) => {
        const center = px(c);
        const size = cutoutRect(c);
        const w = size.w * scale, h = size.h * scale;
        const move = (dx: number, dy: number) => onMoveCutout(i, c.x + dx, c.y + dy);
        return (
          <g
            key={`c${i}`}
            role="button"
            tabIndex={0}
            aria-label={`${CUTOUT_LABELS[c.type]}. Arrow keys move it. R turns it.`}
            className="cutout"
            onClick={() => onSelect({ kind: 'cutout', index: i })}
            onFocus={() => onSelect({ kind: 'cutout', index: i })}
            onKeyDown={(e) => {
              if (e.key === 'r' || e.key === 'R') { e.preventDefault(); onRotateCutout(i); return; }
              const step = e.shiftKey ? 6 : 1;
              const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
              if (moves[e.key]) { e.preventDefault(); move(...moves[e.key]); }
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              const p = toInches(e);
              drag.current = { index: i, dx: c.x - p.x, dy: c.y - p.y };
              onSelect({ kind: 'cutout', index: i });
            }}
            onPointerMove={(e) => {
              if (drag.current?.index !== i) return;
              const p = toInches(e);
              onMoveCutout(i, p.x + drag.current.dx, p.y + drag.current.dy);
            }}
            onPointerUp={() => { drag.current = null; }}
          >
            {c.type === 'FaucetHole'
              ? <circle cx={center.x} cy={center.y} r={Math.max(w / 2, 5)} className={`cutout-shape ${isSelected('cutout', i) ? 'is-selected' : ''}`} />
              : <rect x={center.x - w / 2} y={center.y - h / 2} width={w} height={h} rx={6} className={`cutout-shape ${isSelected('cutout', i) ? 'is-selected' : ''}`} />}
            {c.type !== 'FaucetHole' && (
              <text x={center.x} y={center.y} className="cutout-label" transform={c.rotated ? `rotate(-90 ${center.x} ${center.y})` : undefined}>
                {CUTOUT_LABELS[c.type]}
              </text>
            )}
          </g>
        );
      })}

      {corners.map((corner, i) => {
        const p = px(points[i]);
        const select = () => onSelect({ kind: 'corner', index: i });
        const kind = cornerKind(points, i) === 'reflex' ? 'inside' : 'outside';
        return (
          <circle
            key={`k${i}`}
            cx={p.x}
            cy={p.y}
            r={8}
            role="button"
            tabIndex={0}
            aria-label={`Corner ${i + 1}, ${kind}, ${corner.type}`}
            className={`corner corner-${corner.type.toLowerCase()} ${isSelected('corner', i) ? 'is-selected' : ''}`}
            onClick={select}
            onKeyDown={activate(select)}
          />
        );
      })}
    </svg>
  );
}
