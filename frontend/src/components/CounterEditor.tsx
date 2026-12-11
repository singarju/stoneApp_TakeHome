import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { type Job, updateJob } from '../api';
import { type SavedCounter, isBlank, parseSaved, serialize } from '../counter/saved';
import { cornerKind, cutoutFits, findFreeSpot, nearestFit } from '../counter/geometry';
import {
  DEFAULT_DIMS, DIM_FIELDS, SHAPES, SHAPE_LABELS, buildPoints, defaultCorners, defaultEdges, validateDims,
  type DimKey, type Dims, type Shape,
} from '../counter/templates';
import {
  CUTOUT_LABELS, EDGE_LABELS, MATERIALS, RADII, TIERED, TIERS,
  type Corner, type CornerType, type Counter, type Cutout, type CutoutType, type EdgeType, type Material, type Tier,
} from '../counter/types';
import { CounterCanvas, type Selection } from './CounterCanvas';
import { QuotePanel } from './QuotePanel';

const SNAP = 0.5; // inches

const toText = (d: Dims): Record<DimKey, string> => ({ width: String(d.width), height: String(d.height), depth: String(d.depth) });
const toDims = (t: Record<DimKey, string>): Dims => ({ width: parseFloat(t.width), height: parseFloat(t.height), depth: parseFloat(t.depth) });
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

export function CounterEditor({ job }: { job: Job }) {
  const queryClient = useQueryClient();
  // Read the saved drawing once. Later edits live in this component until saved.
  const [start] = useState(() => parseSaved(job.counterJson));
  const [shape, setShape] = useState<Shape>(start?.shape ?? 'rectangle');
  const [dimText, setDimText] = useState(toText(start?.dims ?? DEFAULT_DIMS.rectangle));
  const [edges, setEdges] = useState<EdgeType[]>(start?.edges ?? defaultEdges('rectangle'));
  const [corners, setCorners] = useState<Corner[]>(start?.corners ?? defaultCorners('rectangle'));
  const [cutouts, setCutouts] = useState<Cutout[]>(start?.cutouts ?? []);
  const [material, setMaterial] = useState<Material>(MATERIALS.find((m) => m === job.material) ?? 'Quartz');
  const [tier, setTier] = useState<Tier>(start?.tier ?? 'Mid');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [notice, setNotice] = useState(
    !start && !isBlank(job.counterJson) ? 'The saved drawing could not be read. This is a new drawing.' : '',
  );
  const [savedJson, setSavedJson] = useState<string | null>(start ? serialize(start) : null);
  const [savedMaterial, setSavedMaterial] = useState(job.material);

  const dims = toDims(dimText);
  const dimError = validateDims(shape, dims);
  const points = useMemo(() => (dimError ? null : buildPoints(shape, dims)), [dimError, shape, dimText]); // eslint-disable-line react-hooks/exhaustive-deps

  const current: SavedCounter = { version: 1, shape, dims, edges, corners, cutouts, tier };
  const currentJson = dimError ? null : serialize(current);
  const dirty = currentJson !== savedJson || material !== savedMaterial;

  const save = useMutation({
    mutationFn: (json: string) => updateJob({ ...job, material, counterJson: json }),
    onSuccess: (updated, json) => {
      setSavedJson(json);
      setSavedMaterial(updated.material);
      queryClient.setQueryData(['jobs', job.id], updated);
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const changeShape = (next: Shape) => {
    setShape(next);
    setDimText(toText(DEFAULT_DIMS[next]));
    setEdges(defaultEdges(next));
    setCorners(defaultCorners(next));
    setCutouts([]);
    setSelection(null);
    setNotice('');
  };

  const changeDim = (key: DimKey, text: string) => {
    const nextText = { ...dimText, [key]: text };
    setDimText(nextText);
    const nextDims = toDims(nextText);
    if (validateDims(shape, nextDims)) return;
    const nextPoints = buildPoints(shape, nextDims);
    const kept = cutouts.filter((c, i) => cutoutFits(c, cutouts.filter((_, j) => j < i), nextPoints));
    if (kept.length !== cutouts.length) {
      setCutouts(kept);
      setSelection(null);
      setNotice(`Removed ${cutouts.length - kept.length} cutout(s) that no longer fit. Add them again.`);
    } else {
      setNotice('');
    }
  };

  const addCutout = (type: CutoutType) => {
    if (!points) return;
    const spot = findFreeSpot(type, cutouts, points);
    if (!spot) { setNotice(`No room for a ${CUTOUT_LABELS[type].toLowerCase()}.`); return; }
    setNotice('');
    setCutouts([...cutouts, { type, x: snap(spot.x), y: snap(spot.y) }]);
    setSelection({ kind: 'cutout', index: cutouts.length });
  };

  // Tries the full move first, then each axis alone, so a cutout slides along a wall.
  const moveCutout = (index: number, x: number, y: number) => {
    if (!points) return;
    const current = cutouts[index];
    const others = cutouts.filter((_, i) => i !== index);
    const target = { x: snap(x), y: snap(y) };
    const tries = [target, { x: target.x, y: current.y }, { x: current.x, y: target.y }];
    const next = tries.find((t) => cutoutFits({ ...current, ...t }, others, points));
    if (next) setCutouts(cutouts.map((c, i) => (i === index ? { ...c, ...next } : c)));
  };

  // Turns a cutout 90 degrees. It shifts a little if it needs room, or stays put when none exists.
  const rotateCutout = (index: number) => {
    if (!points || cutouts[index].type === 'FaucetHole') return;
    const others = cutouts.filter((_, i) => i !== index);
    const turned = nearestFit({ ...cutouts[index], rotated: !cutouts[index].rotated }, others, points);
    if (!turned) { setNotice('No room to turn this cutout here. Move it first.'); return; }
    setNotice('');
    setCutouts(cutouts.map((c, i) => (i === index ? turned : c)));
  };

  const removeCutout = (index: number) => {
    setCutouts(cutouts.filter((_, i) => i !== index));
    setSelection(null);
  };

  const setEdge = (index: number, type: EdgeType) => setEdges(edges.map((e, i) => (i === index ? type : e)));
  const setCorner = (index: number, corner: Corner) => setCorners(corners.map((c, i) => (i === index ? corner : c)));

  const counter: Counter | null = points && {
    points, edges, corners, material, tier,
    cutouts: cutouts.map((c) => ({ type: c.type })), // position does not change the price
  };

  return (
    <>
    <div className="savebar">
      <span className={save.isError ? 'status-error' : 'muted'} role="status">
        {save.isPending ? 'Saving…' : save.isError ? `Not saved: ${save.error.message}` : dirty ? (savedJson ? 'Unsaved changes' : 'Not saved yet') : 'All changes saved'}
      </span>
      <button type="button" className="button" disabled={!currentJson || !dirty || save.isPending} onClick={() => currentJson && save.mutate(currentJson)}>
        Save
      </button>
    </div>
    <div className="editor">
      <div className="editor-main">
        <section className="card">
          <div className="toolbar">
            <div className="segmented" role="radiogroup" aria-label="Shape">
              {SHAPES.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={shape === s} className={shape === s ? 'is-on' : ''} onClick={() => changeShape(s)}>
                  {SHAPE_LABELS[s]}
                </button>
              ))}
            </div>
            {DIM_FIELDS[shape].map((f) => (
              <label key={f.key} className="field">
                {f.label} (in)
                <input type="number" inputMode="decimal" min={0} step={0.5} value={dimText[f.key]} onChange={(e) => changeDim(f.key, e.target.value)} />
              </label>
            ))}
          </div>
          {dimError && <p className="errors">{dimError}</p>}
          {notice && <p className="warning">{notice}</p>}
          {points
            ? <CounterCanvas points={points} edges={edges} corners={corners} cutouts={cutouts} selection={selection} onSelect={setSelection} onMoveCutout={moveCutout} onRotateCutout={rotateCutout} />
            : <div className="canvas canvas-empty muted">No drawing yet.</div>}
          <div className="toolbar">
            <span className="muted">Add:</span>
            {(Object.keys(CUTOUT_LABELS) as CutoutType[]).map((t) => (
              <button key={t} type="button" className="button secondary" disabled={!points} onClick={() => addCutout(t)}>{CUTOUT_LABELS[t]}</button>
            ))}
          </div>
        </section>
      </div>

      <aside className="editor-side">
        <section className="card form">
          <h2>Material</h2>
          <label>
            Material
            <select value={material} onChange={(e) => setMaterial(e.target.value as Material)}>
              {MATERIALS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          {TIERED.includes(material) && (
            <label>
              Grade
              <select value={tier} onChange={(e) => setTier(e.target.value as Tier)}>
                {TIERS.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
          )}
        </section>

        <Inspector
          points={points}
          edges={edges}
          corners={corners}
          cutouts={cutouts}
          selection={selection}
          onEdge={setEdge}
          onAllEdges={(type) => setEdges(edges.map((e) => (e === 'Wall' ? e : type)))}
          onCorner={setCorner}
          onRotateCutout={rotateCutout}
          onRemoveCutout={removeCutout}
        />

        <QuotePanel body={counter ? JSON.stringify(counter) : null} />
      </aside>
    </div>
    </>
  );
}

interface InspectorProps {
  points: ReturnType<typeof buildPoints> | null;
  edges: EdgeType[];
  corners: Corner[];
  cutouts: Cutout[];
  selection: Selection | null;
  onEdge: (index: number, type: EdgeType) => void;
  onAllEdges: (type: EdgeType) => void;
  onCorner: (index: number, corner: Corner) => void;
  onRotateCutout: (index: number) => void;
  onRemoveCutout: (index: number) => void;
}

function Inspector({ points, edges, corners, cutouts, selection, onEdge, onAllEdges, onCorner, onRotateCutout, onRemoveCutout }: InspectorProps) {
  if (!points || !selection) {
    return <section className="card"><h2>Selection</h2><p className="muted">Click a side, a corner or a cutout in the drawing to change it.</p></section>;
  }
  const i = selection.index;

  if (selection.kind === 'edge') {
    return (
      <section className="card form">
        <h2>Side {i + 1}</h2>
        <label>
          Edge
          <select value={edges[i]} onChange={(e) => onEdge(i, e.target.value as EdgeType)}>
            {(Object.keys(EDGE_LABELS) as EdgeType[]).map((t) => <option key={t} value={t}>{EDGE_LABELS[t]}</option>)}
          </select>
        </label>
        {edges[i] !== 'Wall' && (
          <button type="button" className="button secondary" onClick={() => onAllEdges(edges[i])}>Use for all sides not on a wall</button>
        )}
      </section>
    );
  }

  if (selection.kind === 'corner') {
    const kind = cornerKind(points, i);
    const options: CornerType[] = kind === 'reflex' ? ['Square', 'Clip'] : kind === 'convex' ? ['Square', 'Radius'] : ['Square'];
    const corner = corners[i];
    return (
      <section className="card form">
        <h2>Corner {i + 1} <span className="muted">({kind === 'reflex' ? 'inside' : 'outside'})</span></h2>
        <label>
          Corner
          <select value={corner.type} onChange={(e) => onCorner(i, { type: e.target.value as CornerType, radiusIn: e.target.value === 'Radius' ? 2 : 0 })}>
            {options.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        {corner.type === 'Radius' && (
          <label>
            Radius (in)
            <select value={corner.radiusIn} onChange={(e) => onCorner(i, { type: 'Radius', radiusIn: Number(e.target.value) })}>
              {RADII.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
        )}
      </section>
    );
  }

  const cutout = cutouts[i];
  if (!cutout) return null;
  return (
    <section className="card form">
      <h2>{CUTOUT_LABELS[cutout.type]}</h2>
      <p className="muted small">Drag it, or use the arrow keys. Hold Shift for bigger steps. Press R to turn it.</p>
      {cutout.type !== 'FaucetHole' && (
        <button type="button" className="button secondary" onClick={() => onRotateCutout(i)}>Rotate 90°</button>
      )}
      <button type="button" className="button secondary" onClick={() => onRemoveCutout(i)}>Remove</button>
    </section>
  );
}
