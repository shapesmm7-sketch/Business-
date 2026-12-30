import React from 'react';
import { BarChart3, Plus, Trash2 } from 'lucide-react';
import { ExamGraphData, ExamGraphType } from './schoolExamTypes';
import { schoolInputCls, schoolLabelCls, schoolSecondaryBtnCls } from './SchoolUi';

const SERIES_COLORS = ['#0E6A33', '#2563eb', '#dc2626', '#d97706', '#7c3aed', '#0891b2'];

function esc(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createDefaultGraph(type: ExamGraphType = 'bar'): ExamGraphData {
  if (type === 'coordinate') {
    return {
      type,
      title: 'Coordinate Graph',
      xLabel: 'x',
      yLabel: 'y',
      labels: [],
      series: [],
      showGrid: true,
      showLegend: false,
      showValues: true,
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
      coordinatePoints: [
        { x: -2, y: -1, label: 'A' },
        { x: 0, y: 1, label: 'B' },
        { x: 2, y: 3, label: 'C' },
      ],
      connectPoints: true,
    };
  }
  if (type === 'pie') {
    return {
      type,
      title: 'Distribution Chart',
      xLabel: '',
      yLabel: '',
      labels: ['Math', 'English', 'Science', 'SST'],
      series: [{ label: 'Share', values: [35, 25, 22, 18] }],
      showLegend: true,
      showValues: true,
    };
  }
  return {
    type,
    title:
      type === 'histogram'
        ? 'Marks Histogram'
        : type === 'frequency_polygon'
        ? 'Frequency Polygon'
        : type === 'line'
        ? 'Trend Over Time'
        : 'Comparison Bar Graph',
    xLabel: type === 'histogram' || type === 'frequency_polygon' ? 'Class Interval' : 'Category',
    yLabel: type === 'histogram' || type === 'frequency_polygon' ? 'Frequency' : 'Value',
    labels: ['A', 'B', 'C', 'D', 'E'],
    series: [{ label: 'Series 1', values: [12, 19, 14, 24, 10], color: SERIES_COLORS[0] }],
    showGrid: true,
    showLegend: false,
    showValues: true,
  };
}

/**
 * Pure SVG generator used identically in Editor Preview, Exam Paper Preview, and offline-safe PDF export.
 */
export function renderGraphSvgString(graph: ExamGraphData): string {
  const W = 520;
  const H = 310;
  const titleHtml = graph.title
    ? `<text x="${W / 2}" y="22" text-anchor="middle" font-size="14" font-weight="800" fill="#0f172a">${esc(graph.title)}</text>`
    : '';

  if (graph.type === 'pie') {
    const vals = (graph.series[0]?.values || []).map((v) => Math.max(0, Number(v) || 0));
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const cx = graph.showLegend ? 175 : W / 2;
    const cy = 165;
    const r = 98;
    let angle = -Math.PI / 2;
    const slices: string[] = [];
    const legendItems: string[] = [];

    vals.forEach((v, i) => {
      const frac = v / total;
      const sweep = frac * Math.PI * 2;
      const x1 = cx + Math.cos(angle) * r;
      const y1 = cy + Math.sin(angle) * r;
      const x2 = cx + Math.cos(angle + sweep) * r;
      const y2 = cy + Math.sin(angle + sweep) * r;
      const large = sweep > Math.PI ? 1 : 0;
      const fill = SERIES_COLORS[i % SERIES_COLORS.length];
      if (frac >= 0.999) {
        slices.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="#ffffff" stroke-width="2"/>`);
      } else if (v > 0) {
        slices.push(
          `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${large},1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${fill}" stroke="#ffffff" stroke-width="2"/>`
        );
      }
      if (graph.showValues && v > 0) {
        const mid = angle + sweep / 2;
        const tx = cx + Math.cos(mid) * (r * 0.62);
        const ty = cy + Math.sin(mid) * (r * 0.62) + 4;
        slices.push(
          `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff">${Math.round(frac * 100)}%</text>`
        );
      }
      if (graph.showLegend) {
        const ly = 72 + i * 22;
        legendItems.push(
          `<rect x="315" y="${ly - 10}" width="12" height="12" rx="2" fill="${fill}"/>` +
            `<text x="334" y="${ly}" font-size="11.5" font-weight="700" fill="#1e293b">${esc(graph.labels[i] || `Item ${i + 1}`)} (${v})</text>`
        );
      }
      angle += sweep;
    });

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, sans-serif"><rect width="${W}" height="${H}" fill="#ffffff"/>${titleHtml}${slices.join('')}${legendItems.join('')}</svg>`;
  }

  // Coordinate plane graph
  if (graph.type === 'coordinate') {
    const padL = 56;
    const padR = 30;
    const padT = 40;
    const padB = 46;
    const pW = W - padL - padR;
    const pH = H - padT - padB;
    const xMin = Number.isFinite(Number(graph.xMin)) ? Number(graph.xMin) : -5;
    const xMax = Number.isFinite(Number(graph.xMax)) && Number(graph.xMax) > xMin ? Number(graph.xMax) : xMin + 10;
    const yMin = Number.isFinite(Number(graph.yMin)) ? Number(graph.yMin) : -5;
    const yMax = Number.isFinite(Number(graph.yMax)) && Number(graph.yMax) > yMin ? Number(graph.yMax) : yMin + 10;

    const toX = (xv: number) => padL + ((xv - xMin) / (xMax - xMin)) * pW;
    const toY = (yv: number) => padT + pH - ((yv - yMin) / (yMax - yMin)) * pH;
    const zeroX = Math.max(padL, Math.min(padL + pW, toX(0)));
    const zeroY = Math.max(padT, Math.min(padT + pH, toY(0)));

    let grid = '';
    if (graph.showGrid !== false) {
      const stepsX = Math.min(14, Math.max(2, Math.round(xMax - xMin)));
      for (let i = 0; i <= stepsX; i++) {
        const xv = xMin + ((xMax - xMin) * i) / stepsX;
        const sx = toX(xv);
        grid += `<line x1="${sx.toFixed(1)}" y1="${padT}" x2="${sx.toFixed(1)}" y2="${padT + pH}" stroke="#e2e8f0" stroke-width="1"/>`;
        if (Math.abs(xv) > 0.01) {
          grid += `<text x="${sx.toFixed(1)}" y="${zeroY + 14}" text-anchor="middle" font-size="9.5" fill="#475569">${Number(xv.toFixed(1))}</text>`;
        }
      }
      const stepsY = Math.min(12, Math.max(2, Math.round(yMax - yMin)));
      for (let i = 0; i <= stepsY; i++) {
        const yv = yMin + ((yMax - yMin) * i) / stepsY;
        const sy = toY(yv);
        grid += `<line x1="${padL}" y1="${sy.toFixed(1)}" x2="${padL + pW}" y2="${sy.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`;
        if (Math.abs(yv) > 0.01) {
          grid += `<text x="${zeroX - 6}" y="${sy.toFixed(1)}" text-anchor="end" font-size="9.5" dominant-baseline="middle" fill="#475569">${Number(yv.toFixed(1))}</text>`;
        }
      }
    }

    const pts = (graph.coordinatePoints || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    const poly =
      graph.connectPoints !== false && pts.length >= 2
        ? `<polyline points="${pts.map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ')}" fill="none" stroke="#0E6A33" stroke-width="2.5"/>`
        : '';
    const dots = pts
      .map(
        (p) =>
          `<circle cx="${toX(p.x).toFixed(1)}" cy="${toY(p.y).toFixed(1)}" r="4.5" fill="#0E6A33" stroke="#ffffff" stroke-width="1.5"/>` +
          `<text x="${(toX(p.x) + 7).toFixed(1)}" y="${(toY(p.y) - 6).toFixed(1)}" font-size="10.5" font-weight="700" fill="#0f172a">${esc(p.label ? `${p.label}(${p.x},${p.y})` : `(${p.x},${p.y})`)}</text>`
      )
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, sans-serif"><rect width="${W}" height="${H}" fill="#ffffff"/>${titleHtml}${grid}<line x1="${padL}" y1="${zeroY}" x2="${padL + pW}" y2="${zeroY}" stroke="#0f172a" stroke-width="2"/><line x1="${zeroX}" y1="${padT}" x2="${zeroX}" y2="${padT + pH}" stroke="#0f172a" stroke-width="2"/><text x="${padL + pW + 8}" y="${zeroY + 4}" font-size="12" font-weight="700" fill="#0f172a">${esc(graph.xLabel || 'x')}</text><text x="${zeroX}" y="${padT - 8}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">${esc(graph.yLabel || 'y')}</text>${poly}${dots}</svg>`;
  }

  // Cartesian Bar / Line / Histogram / Frequency Polygon
  const padL = 56;
  const padR = 24;
  const padT = graph.showLegend ? 54 : 38;
  const padB = 54;
  const pW = W - padL - padR;
  const pH = H - padT - padB;
  const series = graph.series.length > 0 ? graph.series : [{ label: 'Series 1', values: [0] }];
  const allVals = series.flatMap((s) => s.values.map((v) => Number(v) || 0));
  const rawMin = graph.yMin !== undefined && graph.yMin !== null ? Number(graph.yMin) : Math.min(0, ...allVals);
  const rawMax =
    graph.yMax !== undefined && graph.yMax !== null && Number(graph.yMax) > rawMin
      ? Number(graph.yMax)
      : Math.max(10, ...allVals) * 1.15;
  const span = Math.max(1, rawMax - rawMin);
  const ticks = 5;

  let gridSvg = '';
  for (let i = 0; i <= ticks; i++) {
    const val = rawMin + (span * i) / ticks;
    const y = padT + pH - (i / ticks) * pH;
    if (graph.showGrid !== false) {
      gridSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + pW}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`;
    }
    gridSvg += `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#475569">${Number(val.toFixed(1))}</text>`;
  }

  const catCount = Math.max(1, graph.labels.length);
  const slotW = pW / catCount;
  let dataSvg = '';

  if (graph.type === 'bar' || graph.type === 'histogram') {
    const isHist = graph.type === 'histogram';
    const barGap = isHist ? 0 : Math.min(12, slotW * 0.2);
    const barW = (slotW - barGap) / series.length;
    series.forEach((s, si) => {
      const fill = s.color || SERIES_COLORS[si % SERIES_COLORS.length];
      graph.labels.forEach((_, ci) => {
        const val = Number(s.values[ci] || 0);
        const h = ((val - rawMin) / span) * pH;
        const x = padL + ci * slotW + barGap / 2 + si * barW;
        const y = padT + pH - h;
        dataSvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(4, barW).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" fill="${fill}" stroke="#0f172a" stroke-width="${isHist ? 1.2 : 0.6}"/>`;
        if (graph.showValues) {
          dataSvg += `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">${val}</text>`;
        }
      });
    });
  } else {
    // Line graph & Frequency polygon
    series.forEach((s, si) => {
      const stroke = s.color || SERIES_COLORS[si % SERIES_COLORS.length];
      const pts = graph.labels.map((_, ci) => {
        const val = Number(s.values[ci] || 0);
        return {
          x: padL + ci * slotW + slotW / 2,
          y: padT + pH - ((val - rawMin) / span) * pH,
          val,
        };
      });
      if (graph.type === 'frequency_polygon' && pts.length > 0) {
        const polyPts = [
          `${(padL).toFixed(1)},${(padT + pH).toFixed(1)}`,
          ...pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
          `${(padL + pW).toFixed(1)},${(padT + pH).toFixed(1)}`,
        ].join(' ');
        dataSvg += `<polygon points="${polyPts}" fill="${stroke}" fill-opacity="0.12" stroke="${stroke}" stroke-width="2.2"/>`;
      } else if (pts.length >= 2) {
        dataSvg += `<polyline points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" fill="none" stroke="${stroke}" stroke-width="2.5"/>`;
      }
      pts.forEach((p) => {
        dataSvg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="${stroke}" stroke="#ffffff" stroke-width="1.5"/>`;
        if (graph.showValues) {
          dataSvg += `<text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">${p.val}</text>`;
        }
      });
    });
  }

  const xLabelsSvg = graph.labels
    .map(
      (lb, i) =>
        `<text x="${(padL + i * slotW + slotW / 2).toFixed(1)}" y="${padT + pH + 17}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#334155">${esc(lb)}</text>`
    )
    .join('');

  const legendSvg =
    graph.showLegend && series.length > 0
      ? series
          .map((s, si) => {
            const lx = padL + si * 110;
            const c = s.color || SERIES_COLORS[si % SERIES_COLORS.length];
            return `<rect x="${lx}" y="32" width="10" height="10" rx="2" fill="${c}"/><text x="${lx + 14}" y="41" font-size="10.5" font-weight="700" fill="#334155">${esc(s.label)}</text>`;
          })
          .join('')
      : '';

  const axesLabels = `
    <text x="${padL + pW / 2}" y="${H - 12}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">${esc(graph.xLabel)}</text>
    <text x="16" y="${padT + pH / 2}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a" transform="rotate(-90 16 ${padT + pH / 2})">${esc(graph.yLabel)}</text>
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, sans-serif"><rect width="${W}" height="${H}" fill="#ffffff"/>${titleHtml}${legendSvg}${gridSvg}<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + pH}" stroke="#0f172a" stroke-width="1.8"/><line x1="${padL}" y1="${padT + pH}" x2="${padL + pW}" y2="${padT + pH}" stroke="#0f172a" stroke-width="1.8"/>${dataSvg}${xLabelsSvg}${axesLabels}</svg>`;
}

export function graphToDataUrl(graph: ExamGraphData): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderGraphSvgString(graph))}`;
}

interface ExamGraphCreatorProps {
  graph: ExamGraphData;
  onChange: (next: ExamGraphData) => void;
  onRemove: () => void;
}

export const ExamGraphCreator: React.FC<ExamGraphCreatorProps> = ({
  graph,
  onChange,
  onRemove,
}) => {
  const previewUrl = graphToDataUrl(graph);

  const handleTypeChange = (nextType: ExamGraphType) => {
    if (nextType === 'coordinate' && graph.type !== 'coordinate') {
      onChange(createDefaultGraph('coordinate'));
      return;
    }
    if (graph.type === 'coordinate' && nextType !== 'coordinate') {
      onChange(createDefaultGraph(nextType));
      return;
    }
    onChange({ ...graph, type: nextType });
  };

  const updateLabel = (idx: number, val: string) => {
    const labels = [...graph.labels];
    labels[idx] = val;
    onChange({ ...graph, labels });
  };

  const updateValue = (sIdx: number, idx: number, val: string) => {
    const series = graph.series.map((s, i) => {
      if (i !== sIdx) return s;
      const values = [...s.values];
      values[idx] = Number(val) || 0;
      return { ...s, values };
    });
    onChange({ ...graph, series });
  };

  const addDataRow = () => {
    onChange({
      ...graph,
      labels: [...graph.labels, `Item ${graph.labels.length + 1}`],
      series: graph.series.map((s) => ({ ...s, values: [...s.values, 10] })),
    });
  };

  const removeDataRow = (idx: number) => {
    if (graph.labels.length <= 2) return;
    onChange({
      ...graph,
      labels: graph.labels.filter((_, i) => i !== idx),
      series: graph.series.map((s) => ({ ...s, values: s.values.filter((_, i) => i !== idx) })),
    });
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 bg-slate-50/50 dark:bg-slate-800/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5 text-[#0E6A33]" />
          <span>Graph Creator</span>
        </span>
        <button
          type="button"
          onClick={onRemove}
          className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          <Trash2 className="w-3 h-3" /> Remove Graph
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className={schoolLabelCls}>Graph Type</label>
          <select
            value={graph.type}
            onChange={(e) => handleTypeChange(e.target.value as ExamGraphType)}
            className={schoolInputCls}
          >
            <option value="bar">Bar Graph</option>
            <option value="line">Line Graph</option>
            <option value="pie">Pie Chart</option>
            <option value="histogram">Histogram</option>
            <option value="frequency_polygon">Frequency Polygon</option>
            <option value="coordinate">Coordinate Graph (x, y)</option>
          </select>
        </div>
        <div>
          <label className={schoolLabelCls}>Graph Title</label>
          <input
            type="text"
            value={graph.title}
            onChange={(e) => onChange({ ...graph, title: e.target.value })}
            placeholder="e.g. Monthly Rainfall"
            className={schoolInputCls}
          />
        </div>
        {graph.type !== 'pie' && (
          <>
            <div>
              <label className={schoolLabelCls}>Horizontal Axis Label (X)</label>
              <input
                type="text"
                value={graph.xLabel}
                onChange={(e) => onChange({ ...graph, xLabel: e.target.value })}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Vertical Axis Label (Y)</label>
              <input
                type="text"
                value={graph.yLabel}
                onChange={(e) => onChange({ ...graph, yLabel: e.target.value })}
                className={schoolInputCls}
              />
            </div>
          </>
        )}
      </div>

      {graph.type === 'coordinate' ? (
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className={schoolLabelCls}>X Min</label>
              <input type="number" value={graph.xMin ?? -5} onChange={(e) => onChange({ ...graph, xMin: Number(e.target.value) })} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>X Max</label>
              <input type="number" value={graph.xMax ?? 5} onChange={(e) => onChange({ ...graph, xMax: Number(e.target.value) })} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Y Min</label>
              <input type="number" value={graph.yMin ?? -5} onChange={(e) => onChange({ ...graph, yMin: Number(e.target.value) })} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Y Max</label>
              <input type="number" value={graph.yMax ?? 5} onChange={(e) => onChange({ ...graph, yMax: Number(e.target.value) })} className={schoolInputCls} />
            </div>
          </div>
          <div className="space-y-1.5">
            {(graph.coordinatePoints || []).map((pt, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1.5 items-center">
                <input
                  type="text"
                  value={pt.label || ''}
                  onChange={(e) => {
                    const next = [...(graph.coordinatePoints || [])];
                    next[idx] = { ...pt, label: e.target.value };
                    onChange({ ...graph, coordinatePoints: next });
                  }}
                  placeholder="Label (A)"
                  className={schoolInputCls}
                />
                <input
                  type="number"
                  value={pt.x}
                  onChange={(e) => {
                    const next = [...(graph.coordinatePoints || [])];
                    next[idx] = { ...pt, x: Number(e.target.value) || 0 };
                    onChange({ ...graph, coordinatePoints: next });
                  }}
                  placeholder="x"
                  className={schoolInputCls}
                />
                <input
                  type="number"
                  value={pt.y}
                  onChange={(e) => {
                    const next = [...(graph.coordinatePoints || [])];
                    next[idx] = { ...pt, y: Number(e.target.value) || 0 };
                    onChange({ ...graph, coordinatePoints: next });
                  }}
                  placeholder="y"
                  className={schoolInputCls}
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...graph,
                      coordinatePoints: (graph.coordinatePoints || []).filter((_, i) => i !== idx),
                    })
                  }
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...graph,
                  coordinatePoints: [...(graph.coordinatePoints || []), { x: 0, y: 0, label: '' }],
                })
              }
              className={schoolSecondaryBtnCls}
            >
              <Plus className="w-3.5 h-3.5" /> Add Point
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold text-slate-500">Data Values</span>
            <button type="button" onClick={addDataRow} className={schoolSecondaryBtnCls}>
              <Plus className="w-3 h-3" /> Add Item
            </button>
          </div>
          {graph.labels.map((lb, idx) => (
            <div key={idx} className="grid grid-cols-[1.4fr_1fr_auto] gap-1.5 items-center">
              <input
                type="text"
                value={lb}
                onChange={(e) => updateLabel(idx, e.target.value)}
                placeholder={`Label ${idx + 1}`}
                className={schoolInputCls}
              />
              <input
                type="number"
                value={graph.series[0]?.values[idx] ?? 0}
                onChange={(e) => updateValue(0, idx, e.target.value)}
                placeholder="Value"
                className={schoolInputCls}
              />
              {graph.labels.length > 2 && (
                <button
                  type="button"
                  onClick={() => removeDataRow(idx)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Simple toggles */}
      <div className="flex flex-wrap gap-3 text-[11px] font-bold text-slate-600 dark:text-slate-300">
        {graph.type !== 'pie' && (
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={graph.showGrid !== false}
              onChange={(e) => onChange({ ...graph, showGrid: e.target.checked })}
              className="accent-[#0E6A33]"
            />
            Show Grid
          </label>
        )}
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(graph.showValues)}
            onChange={(e) => onChange({ ...graph, showValues: e.target.checked })}
            className="accent-[#0E6A33]"
          />
          Show Numbers
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(graph.showLegend)}
            onChange={(e) => onChange({ ...graph, showLegend: e.target.checked })}
            className="accent-[#0E6A33]"
          />
          Show Legend
        </label>
        {graph.type === 'coordinate' && (
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={graph.connectPoints !== false}
              onChange={(e) => onChange({ ...graph, connectPoints: e.target.checked })}
              className="accent-[#0E6A33]"
            />
            Connect Points
          </label>
        )}
      </div>

      {/* Live Preview */}
      <div className="rounded-xl border border-slate-200 bg-white p-2">
        <img src={previewUrl} alt={graph.title || 'Generated graph'} className="w-full max-h-56 object-contain mx-auto" />
      </div>
    </div>
  );
};
