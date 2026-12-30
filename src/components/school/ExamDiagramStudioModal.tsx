import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Circle,
  Eraser,
  Highlighter,
  Image as ImageIcon,
  Minus,
  MousePointer2,
  PenTool,
  Redo2,
  Search,
  Shapes,
  Sparkles,
  Square,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { compressImageFile } from '../../utils/imageCompressor';
import {
  DiagramLabelMode,
  ExamDrawingData,
  VectorPoint,
  VectorShape,
  VectorToolType,
  makeExamLocalId,
} from './schoolExamTypes';
import {
  EDUCATIONAL_IMAGE_LIBRARY,
  EducationalImageItem,
  searchEducationalImages,
  svgToDataUrl,
} from './educationalImageLibrary';
import {
  getShapeBounds,
  recognizeAndSnapShape,
  renderDrawingToSvgDataUrl,
  scaleShapeFromBounds,
  translateShape,
} from './examGeometry';
import { SchoolModal, schoolInputCls, schoolPrimaryBtnCls, schoolSecondaryBtnCls } from './SchoolUi';

type StudioTab = 'library' | 'upload' | 'draw' | 'shapes';

interface ExamDiagramStudioModalProps {
  open: boolean;
  initialTab?: StudioTab;
  title?: string;
  className?: string;
  subject?: string;
  initialImageDataUrl?: string;
  initialCaption?: string;
  initialDrawingData?: ExamDrawingData;
  initialSourceId?: string;
  initialLabelMode?: DiagramLabelMode;
  onClose: () => void;
  onInsert: (payload: {
    imageDataUrl: string;
    caption?: string;
    drawingData?: ExamDrawingData;
    imageSourceId?: string;
    imageLabelMode?: DiagramLabelMode;
  }) => void;
  showToast: (msg: string) => void;
}

const CANVAS_W = 600;
const CANVAS_H = 360;
const COLOR_SWATCHES = ['#0f172a', '#0E6A33', '#2563eb', '#dc2626', '#d97706', '#7c3aed', '#64748b'];

export const ExamDiagramStudioModal: React.FC<ExamDiagramStudioModalProps> = ({
  open,
  initialTab = 'library',
  title = 'Add Picture or Diagram',
  className = '',
  subject = '',
  initialImageDataUrl,
  initialCaption = '',
  initialDrawingData,
  initialSourceId,
  initialLabelMode = 'unlabelled',
  onClose,
  onInsert,
  showToast,
}) => {
  const [tab, setTab] = useState<StudioTab>(initialTab);

  // Library state (search-only, no duplicate class/subject selectors)
  const [searchQuery, setSearchQuery] = useState('');
  const [browseAll, setBrowseAll] = useState(false);
  const [labelMode, setLabelMode] = useState<DiagramLabelMode>(initialLabelMode || 'unlabelled');

  // Upload state
  const [uploading, setUploading] = useState(false);

  // Shared canvas/vector state
  const [baseImageUrl, setBaseImageUrl] = useState<string | undefined>(undefined);
  const [caption, setCaption] = useState('');
  const [sourceId, setSourceId] = useState<string | undefined>(undefined);
  const [shapes, setShapes] = useState<VectorShape[]>([]);
  const [historyPast, setHistoryPast] = useState<VectorShape[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<VectorShape[][]>([]);

  // Drawing tool state
  const [tool, setTool] = useState<VectorToolType>('draw');
  const [makePerfect, setMakePerfect] = useState(true);
  const [color, setColor] = useState('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [labelText, setLabelText] = useState('');
  const [activePoints, setActivePoints] = useState<VectorPoint[]>([]);
  const [dragState, setDragState] = useState<{
    id: string;
    startX: number;
    startY: number;
    origShapes: VectorShape[];
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setBaseImageUrl(initialDrawingData?.backgroundImageUrl || initialImageDataUrl || undefined);
    setCaption(initialCaption || '');
    setSourceId(initialSourceId);
    setLabelMode(initialLabelMode || 'unlabelled');
    setShapes(initialDrawingData?.shapes ? JSON.parse(JSON.stringify(initialDrawingData.shapes)) : []);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedId(null);
    setActivePoints([]);
    setDragState(null);
    setSearchQuery('');
    setBrowseAll(false);
  }, [open, initialTab, initialImageDataUrl, initialCaption, initialDrawingData, initialSourceId, initialLabelMode]);

  const libraryResults = useMemo(() => {
    // Search-only browsing, auto-filtered to exam class & subject, max 20 results
    const hasFilter = Boolean(searchQuery.trim() || browseAll || className.trim() || subject.trim());
    if (!hasFilter) return EDUCATIONAL_IMAGE_LIBRARY.slice(0, 12);
    const matched = searchEducationalImages({
      query: searchQuery,
      className,
      subject,
      browseAll,
      limit: 20,
    });
    if (matched.length === 0 && !searchQuery.trim() && !browseAll) {
      // Fallback to showing top recommended illustrations when subject has no exact match
      return EDUCATIONAL_IMAGE_LIBRARY.slice(0, 12);
    }
    return matched;
  }, [searchQuery, className, subject, browseAll]);

  const pushShapes = (next: VectorShape[]) => {
    setHistoryPast((past) => [...past.slice(-25), shapes]);
    setHistoryFuture([]);
    setShapes(next);
  };

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [shapes, ...f.slice(0, 25)]);
    setShapes(prev);
    setSelectedId(null);
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p.slice(-25), shapes]);
    setShapes(next);
    setSelectedId(null);
  };

  const handlePickLibraryItem = (item: EducationalImageItem, annotate = false) => {
    const mode: DiagramLabelMode = item.supportsLabels ? labelMode : 'unlabelled';
    const dataUrl = svgToDataUrl(item.renderSvg(mode));
    if (annotate) {
      setBaseImageUrl(dataUrl);
      setCaption(item.caption);
      setSourceId(item.id);
      setTab('draw');
      return;
    }
    onInsert({
      imageDataUrl: dataUrl,
      caption: item.caption,
      imageSourceId: item.id,
      imageLabelMode: mode,
    });
    onClose();
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 960,
        maxHeight: 720,
        quality: 0.82,
      });
      setBaseImageUrl(compressed);
      setSourceId(undefined);
      if (!caption) setCaption('');
      setTab('draw');
      showToast('Picture loaded — click Insert Picture or add labels/annotations.');
    } catch {
      showToast('Could not read the selected image.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const toCanvasPoint = (e: React.PointerEvent<SVGSVGElement>): VectorPoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * CANVAS_W,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * CANVAS_H,
    };
  };

  const hitTestShape = (pt: VectorPoint): VectorShape | null => {
    for (let i = shapes.length - 1; i >= 0; i--) {
      const s = shapes[i];
      const b = getShapeBounds(s);
      if (pt.x >= b.x - 10 && pt.x <= b.x + b.w + 10 && pt.y >= b.y - 10 && pt.y <= b.y + b.h + 10) {
        return s;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvasPoint(e);

    if (tool === 'select') {
      const hit = hitTestShape(pt);
      if (hit) {
        setSelectedId(hit.id);
        setDragState({ id: hit.id, startX: pt.x, startY: pt.y, origShapes: shapes });
      } else {
        setSelectedId(null);
      }
      return;
    }

    if (tool === 'label') {
      const text = labelText.trim() || 'Label';
      const nextShape: VectorShape = {
        id: makeExamLocalId('lbl'),
        kind: 'label',
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        text,
        color,
        fontSize: strokeWidth >= 5 ? 20 : strokeWidth >= 3 ? 16 : 13,
      };
      pushShapes([...shapes, nextShape]);
      setSelectedId(nextShape.id);
      return;
    }

    setActivePoints([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = toCanvasPoint(e);
    if (dragState && tool === 'select') {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      setShapes(dragState.origShapes.map((s) => (s.id === dragState.id ? translateShape(s, dx, dy) : s)));
      return;
    }
    if (activePoints.length > 0) {
      setActivePoints((prev) => [...prev, pt]);
    }
  };

  const handlePointerUp = () => {
    if (dragState) {
      setHistoryPast((p) => [...p.slice(-25), dragState.origShapes]);
      setHistoryFuture([]);
      setDragState(null);
      return;
    }
    if (activePoints.length < 2) {
      setActivePoints([]);
      return;
    }

    const id = makeExamLocalId('vec');
    if (tool === 'draw' && makePerfect) {
      const snapped = recognizeAndSnapShape(activePoints, { id, color, strokeWidth });
      if (snapped) {
        pushShapes([...shapes, snapped]);
        setSelectedId(snapped.id);
        setActivePoints([]);
        return;
      }
    }

    const start = activePoints[0];
    const end = activePoints[activePoints.length - 1];

    if (tool === 'line' || tool === 'arrow') {
      pushShapes([
        ...shapes,
        {
          id,
          kind: tool,
          x1: Math.round(start.x),
          y1: Math.round(start.y),
          x2: Math.round(end.x),
          y2: Math.round(end.y),
          color,
          strokeWidth,
        },
      ]);
      setActivePoints([]);
      return;
    }

    if (tool === 'rect' || tool === 'square' || tool === 'circle' || tool === 'triangle') {
      const x = Math.min(start.x, end.x);
      const y = Math.min(start.y, end.y);
      const w = Math.max(24, Math.abs(end.x - start.x));
      const h = Math.max(24, Math.abs(end.y - start.y));
      let newShape: VectorShape;
      if (tool === 'circle') {
        newShape = { id, kind: 'circle', cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2, color, strokeWidth };
      } else if (tool === 'triangle') {
        newShape = { id, kind: 'triangle', x1: x + w / 2, y1: y, x2: x, y2: y + h, x3: x + w, y3: y + h, color, strokeWidth };
      } else if (tool === 'square') {
        const s = Math.max(w, h);
        newShape = { id, kind: 'square', x, y, w: s, h: s, color, strokeWidth };
      } else {
        newShape = { id, kind: 'rect', x, y, w, h, color, strokeWidth };
      }
      pushShapes([...shapes, newShape]);
      setSelectedId(id);
      setActivePoints([]);
      return;
    }

    const mode: 'draw' | 'highlight' | 'shade' | 'blur' | 'eraser' =
      tool === 'highlight' || tool === 'shade' || tool === 'blur' || tool === 'eraser' ? tool : 'draw';
    pushShapes([
      ...shapes,
      {
        id,
        kind: 'freehand',
        mode,
        points: activePoints.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })),
        color,
        strokeWidth,
      },
    ]);
    setActivePoints([]);
  };

  const insertPresetShape = (kind: 'circle' | 'square' | 'rect' | 'triangle' | 'arrow' | 'line') => {
    const id = makeExamLocalId('shp');
    const offset = (shapes.length % 5) * 18;
    let s: VectorShape;
    if (kind === 'circle') {
      s = { id, kind: 'circle', cx: 280 + offset, cy: 170 + offset, rx: 56, ry: 56, color, strokeWidth };
    } else if (kind === 'square') {
      s = { id, kind: 'square', x: 230 + offset, y: 120 + offset, w: 100, h: 100, color, strokeWidth };
    } else if (kind === 'rect') {
      s = { id, kind: 'rect', x: 205 + offset, y: 125 + offset, w: 160, h: 90, color, strokeWidth };
    } else if (kind === 'triangle') {
      s = {
        id,
        kind: 'triangle',
        x1: 290 + offset,
        y1: 110 + offset,
        x2: 220 + offset,
        y2: 225 + offset,
        x3: 360 + offset,
        y3: 225 + offset,
        color,
        strokeWidth,
      };
    } else if (kind === 'arrow') {
      s = { id, kind: 'arrow', x1: 210 + offset, y1: 180 + offset, x2: 360 + offset, y2: 180 + offset, color, strokeWidth };
    } else {
      s = { id, kind: 'line', x1: 200 + offset, y1: 180 + offset, x2: 370 + offset, y2: 180 + offset, color, strokeWidth };
    }
    pushShapes([...shapes, s]);
    setSelectedId(id);
    setTool('select');
    setTab('draw');
    showToast('Shape inserted — drag to move or resize.');
  };

  const handleResizeSelected = (factor: number) => {
    if (!selectedId) return;
    pushShapes(shapes.map((s) => (s.id === selectedId ? scaleShapeFromBounds(s, factor) : s)));
  };

  const handleDeleteSelected = () => {
    if (!selectedId) return;
    pushShapes(shapes.filter((s) => s.id !== selectedId));
    setSelectedId(null);
  };

  const handleInsertCanvas = () => {
    if (!baseImageUrl && shapes.length === 0) {
      showToast('Choose a picture, upload an image, or draw something first.');
      return;
    }
    const drawingData: ExamDrawingData | undefined =
      shapes.length > 0
        ? {
            width: CANVAS_W,
            height: CANVAS_H,
            shapes,
            backgroundImageUrl: baseImageUrl,
          }
        : undefined;
    const outputUrl = drawingData
      ? renderDrawingToSvgDataUrl(drawingData, baseImageUrl)
      : baseImageUrl!;

    onInsert({
      imageDataUrl: outputUrl,
      caption: caption.trim() || undefined,
      drawingData,
      imageSourceId: sourceId,
      imageLabelMode: labelMode,
    });
    onClose();
  };

  const renderShapeNode = (s: VectorShape) => {
    const isSelected = selectedId === s.id;
    const b = isSelected ? getShapeBounds(s) : null;
    return (
      <g key={s.id}>
        {s.kind === 'freehand' && s.points.length >= 2 && (
          <path
            d={s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={s.mode === 'eraser' ? '#ffffff' : s.mode === 'blur' ? '#cbd5e1' : s.color}
            strokeOpacity={
              s.mode === 'highlight' ? 0.35 : s.mode === 'shade' ? 0.18 : s.mode === 'blur' ? 0.72 : 1
            }
            strokeWidth={
              s.mode === 'eraser'
                ? s.strokeWidth * 3
                : s.mode === 'highlight'
                ? s.strokeWidth * 4.5
                : s.mode === 'shade'
                ? s.strokeWidth * 6
                : s.mode === 'blur'
                ? s.strokeWidth * 6.5
                : s.strokeWidth
            }
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {s.kind === 'line' && (
          <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.color} strokeWidth={s.strokeWidth} strokeLinecap="round" />
        )}
        {s.kind === 'arrow' && (() => {
          const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
          const hl = Math.max(10, s.strokeWidth * 4);
          const p1x = s.x2 - hl * Math.cos(ang - Math.PI / 6);
          const p1y = s.y2 - hl * Math.sin(ang - Math.PI / 6);
          const p2x = s.x2 - hl * Math.cos(ang + Math.PI / 6);
          const p2y = s.y2 - hl * Math.sin(ang + Math.PI / 6);
          return (
            <g>
              <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.color} strokeWidth={s.strokeWidth} strokeLinecap="round" />
              <polygon points={`${s.x2},${s.y2} ${p1x},${p1y} ${p2x},${p2y}`} fill={s.color} />
            </g>
          );
        })()}
        {(s.kind === 'rect' || s.kind === 'square') && (
          <rect x={s.x} y={s.y} width={s.w} height={s.h} fill={s.fill || 'none'} stroke={s.color} strokeWidth={s.strokeWidth} />
        )}
        {s.kind === 'circle' && (
          <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={s.fill || 'none'} stroke={s.color} strokeWidth={s.strokeWidth} />
        )}
        {s.kind === 'triangle' && (
          <polygon
            points={`${s.x1},${s.y1} ${s.x2},${s.y2} ${s.x3},${s.y3}`}
            fill={s.fill || 'none'}
            stroke={s.color}
            strokeWidth={s.strokeWidth}
            strokeLinejoin="round"
          />
        )}
        {s.kind === 'label' && (
          <text x={s.x} y={s.y} fill={s.color} fontSize={s.fontSize} fontWeight="700" fontFamily="Arial, sans-serif">
            {s.text}
          </text>
        )}
        {b && (
          <rect
            x={b.x - 4}
            y={b.y - 4}
            width={b.w + 8}
            height={b.h + 8}
            fill="none"
            stroke="#0E6A33"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
        )}
      </g>
    );
  };

  return (
    <SchoolModal
      open={open}
      title={title}
      subtitle="Pick from the picture library, upload your own photo, draw with a finger/mouse, or add shapes"
      maxWidthClass="max-w-3xl"
      onClose={onClose}
    >
      <div className="space-y-3">
        {/* 4 Simple Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          {([
            { id: 'library', label: 'Image Library', icon: Search },
            { id: 'upload', label: 'Upload Image', icon: Upload },
            { id: 'draw', label: 'Draw Diagram', icon: PenTool },
            { id: 'shapes', label: 'Insert Shapes', icon: Shapes },
          ] as const).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`py-2 px-2 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: EDUCATIONAL IMAGE LIBRARY */}
        {tab === 'library' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search picture or diagram (e.g. heart, circuit, triangle, clock)..."
                  className={`${schoolInputCls} pl-8`}
                />
              </div>
              <button
                type="button"
                onClick={() => setBrowseAll((v) => !v)}
                className={browseAll ? schoolPrimaryBtnCls : schoolSecondaryBtnCls}
              >
                {browseAll ? 'Showing All' : 'Browse All'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
              <span>
                {browseAll
                  ? 'Showing all available illustrations'
                  : className || subject
                  ? `Recommended for ${[className, subject].filter(Boolean).join(' · ')}`
                  : 'Showing ready-to-use exam illustrations'}{' '}
                (max 20 results)
              </span>
              <div className="flex items-center gap-1">
                <span className="font-bold">Labels:</span>
                {([
                  { id: 'unlabelled', label: 'Unlabelled' },
                  { id: 'letter_labelled', label: 'A, B, C' },
                  { id: 'labelled', label: 'Labelled' },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setLabelMode(m.id)}
                    className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                      labelMode === m.id
                        ? 'bg-[#0E6A33] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
              {libraryResults.map((item) => {
                const mode: DiagramLabelMode = item.supportsLabels ? labelMode : 'unlabelled';
                const preview = svgToDataUrl(item.renderSvg(mode));
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 flex flex-col gap-1.5"
                  >
                    <img
                      src={preview}
                      alt={item.name}
                      className="w-full h-24 object-contain bg-white rounded-lg border border-slate-100"
                    />
                    <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                      {item.name}
                    </div>
                    <div className="text-[9.5px] text-slate-400 truncate">{item.subject}</div>
                    <div className="flex gap-1 mt-auto">
                      <button
                        type="button"
                        onClick={() => handlePickLibraryItem(item, false)}
                        className="flex-1 py-1.5 rounded-lg bg-[#0E6A33] text-white text-[10px] font-extrabold cursor-pointer"
                      >
                        Insert
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePickLibraryItem(item, true)}
                        className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold cursor-pointer"
                      >
                        Annotate
                      </button>
                    </div>
                  </div>
                );
              })}
              {libraryResults.length === 0 && (
                <div className="col-span-full py-8 text-center text-xs text-slate-400">
                  No matching pictures found. Try a different word or tap &ldquo;Browse All&rdquo;.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: UPLOAD IMAGE */}
        {tab === 'upload' && (
          <div className="py-8 text-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3 px-4">
            <ImageIcon className="w-9 h-9 mx-auto text-[#0E6A33]" />
            <div>
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Upload Your Own Picture or Diagram
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose a photo, scanned diagram, or screenshot from your phone or computer. It will be resized automatically for fast printing.
              </p>
            </div>
            <label className={`${schoolPrimaryBtnCls} cursor-pointer`}>
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Processing...' : 'Choose Image File'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleUploadFile(e)} />
            </label>
          </div>
        )}

        {/* TAB 3: DRAW DIAGRAM */}
        {tab === 'draw' && (
          <div className="space-y-2.5">
            {/* Compact Drawing Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'select', label: 'Move', icon: MousePointer2 },
                { id: 'draw', label: 'Free Draw', icon: PenTool },
                { id: 'highlight', label: 'Highlight', icon: Highlighter },
                { id: 'shade', label: 'Shade', icon: Square },
                { id: 'blur', label: 'Blur', icon: Sparkles },
                { id: 'eraser', label: 'Eraser', icon: Eraser },
                { id: 'label', label: 'Label', icon: Type },
              ] as const).map((t) => {
                const Icon = t.icon;
                const active = tool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTool(t.id)}
                    className={`px-2 py-1.5 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer border ${
                      active
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setMakePerfect((v) => !v)}
                title="Automatically straighten rough lines, circles, squares, rectangles and triangles"
                className={`px-2 py-1.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer border ${
                  makePerfect
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Make It Perfect {makePerfect ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            {tool === 'label' && (
              <input
                type="text"
                value={labelText}
                onChange={(e) => setLabelText(e.target.value)}
                placeholder="Type label text, then tap on the diagram to place it..."
                className={schoolInputCls}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {COLOR_SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() => setColor(sw)}
                    className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                      color === sw ? 'border-slate-900 scale-110' : 'border-white shadow-xs'
                    }`}
                    style={{ backgroundColor: sw }}
                    aria-label={`Color ${sw}`}
                  />
                ))}
                <select
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="ml-2 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10.5px] font-bold"
                >
                  <option value={2}>Thin</option>
                  <option value={3}>Medium</option>
                  <option value={5}>Thick</option>
                </select>
              </div>
              <div className="flex items-center gap-1">
                {selectedId && (
                  <>
                    <button type="button" onClick={() => handleResizeSelected(1.15)} className={schoolSecondaryBtnCls} title="Enlarge selected">
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => handleResizeSelected(0.85)} className={schoolSecondaryBtnCls} title="Shrink selected">
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={handleDeleteSelected} className="px-2 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-[10.5px] font-bold cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button type="button" disabled={historyPast.length === 0} onClick={handleUndo} className={schoolSecondaryBtnCls} title="Undo">
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button type="button" disabled={historyFuture.length === 0} onClick={handleRedo} className={schoolSecondaryBtnCls} title="Redo">
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (shapes.length === 0) return;
                    pushShapes([]);
                    setSelectedId(null);
                  }}
                  className={schoolSecondaryBtnCls}
                >
                  Clear Drawings
                </button>
              </div>
            </div>

            {/* Interactive SVG Drawing Surface */}
            <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white overflow-hidden touch-none">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                className="w-full h-auto max-h-[310px] block cursor-crosshair select-none touch-none"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                <rect width={CANVAS_W} height={CANVAS_H} fill="#ffffff" />
                {baseImageUrl && (
                  <image
                    href={baseImageUrl}
                    x="0"
                    y="0"
                    width={CANVAS_W}
                    height={CANVAS_H}
                    preserveAspectRatio="xMidYMid meet"
                  />
                )}
                {shapes.map(renderShapeNode)}
                {activePoints.length >= 2 && (
                  <path
                    d={activePoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')}
                    fill="none"
                    stroke={tool === 'eraser' ? '#ffffff' : tool === 'blur' ? '#cbd5e1' : color}
                    strokeOpacity={tool === 'highlight' ? 0.35 : tool === 'shade' ? 0.18 : 1}
                    strokeWidth={tool === 'eraser' ? strokeWidth * 3 : strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            </div>
            <p className="text-[10px] text-slate-400">
              Draw with your finger or mouse. Turn on &ldquo;Make It Perfect&rdquo; to automatically neaten rough circles, squares, rectangles, triangles and straight lines.
            </p>
          </div>
        )}

        {/* TAB 4: INSERT SHAPES */}
        {tab === 'shapes' && (
          <div className="space-y-3 py-2">
            <p className="text-xs text-slate-500">
              Tap a shape to place it on your diagram canvas, where you can move, resize, colour, and label it.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {([
                { id: 'circle', label: 'Circle', icon: Circle },
                { id: 'square', label: 'Square', icon: Square },
                { id: 'rect', label: 'Rectangle', icon: Square },
                { id: 'triangle', label: 'Triangle', icon: Triangle },
                { id: 'arrow', label: 'Arrow', icon: ArrowRight },
                { id: 'line', label: 'Straight Line', icon: Minus },
              ] as const).map((shp) => {
                const Icon = shp.icon;
                return (
                  <button
                    key={shp.id}
                    type="button"
                    onClick={() => insertPresetShape(shp.id)}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0E6A33] flex flex-col items-center gap-2 cursor-pointer transition"
                  >
                    <Icon className="w-7 h-7 text-[#0E6A33]" />
                    <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">{shp.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Caption & Footer */}
        {(tab === 'draw' || tab === 'shapes' || baseImageUrl) && (
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Optional figure caption (e.g. Fig 1: Circuit Diagram)"
            className={schoolInputCls}
          />
        )}

        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className={`${schoolSecondaryBtnCls} flex-1`}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleInsertCanvas}
            disabled={!baseImageUrl && shapes.length === 0}
            className={`${schoolPrimaryBtnCls} flex-1 disabled:opacity-40`}
          >
            Insert Picture / Diagram
          </button>
        </div>
      </div>
    </SchoolModal>
  );
};
