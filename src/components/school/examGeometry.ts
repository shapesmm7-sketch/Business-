import {
  ExamDrawingData,
  VectorCircleShape,
  VectorLineShape,
  VectorPoint,
  VectorRectShape,
  VectorShape,
  VectorTriangleShape,
} from './schoolExamTypes';

/**
 * Computes perpendicular distance from point p to segment (a, b).
 */
function pointToSegmentDist(p: VectorPoint, a: VectorPoint, b: VectorPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Ramer-Douglas-Peucker polyline simplification for corner detection.
 */
function simplifyPolyline(pts: VectorPoint[], epsilon: number): VectorPoint[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let idx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = pointToSegmentDist(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyPolyline(pts.slice(0, idx + 1), epsilon);
    const right = simplifyPolyline(pts.slice(idx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function getBounds(pts: VectorPoint[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    w: Math.max(1, maxX - minX),
    h: Math.max(1, maxY - minY),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function pathLength(pts: VectorPoint[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return total;
}

function polygonArea(pts: VectorPoint[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function angleAt(prev: VectorPoint, curr: VectorPoint, next: VectorPoint): number {
  const v1x = prev.x - curr.x;
  const v1y = prev.y - curr.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 < 1e-4 || m2 < 1e-4) return Math.PI;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
  return Math.acos(cos);
}

/**
 * Local geometric shape recognizer ("Make It Perfect") — NO AI APIs.
 * Automatically snaps rough freehand strokes to crisp straight lines,
 * circles/ellipses, triangles, squares, or rectangles.
 */
export function recognizeAndSnapShape(
  points: VectorPoint[],
  style: { id: string; color: string; strokeWidth: number }
): VectorShape | null {
  if (points.length < 3) return null;

  const b = getBounds(points);
  const diag = Math.hypot(b.w, b.h);
  if (diag < 16) return null;

  const start = points[0];
  const end = points[points.length - 1];
  const endDist = Math.hypot(end.x - start.x, end.y - start.y);
  const len = pathLength(points);
  const isClosed = endDist < Math.max(26, diag * 0.28) && len > diag * 1.4;

  // 1. Straight Line (open stroke with low perpendicular deviation)
  if (!isClosed) {
    let maxDev = 0;
    for (const p of points) {
      const d = pointToSegmentDist(p, start, end);
      if (d > maxDev) maxDev = d;
    }
    const straightness = endDist > 10 ? maxDev / endDist : 1;
    if (straightness < 0.14 || (endDist > 30 && len / endDist < 1.12)) {
      const dx = Math.abs(end.x - start.x);
      const dy = Math.abs(end.y - start.y);
      // Lightly snap nearly horizontal or vertical lines
      let x2 = end.x;
      let y2 = end.y;
      if (dy < dx * 0.08) y2 = start.y;
      else if (dx < dy * 0.08) x2 = start.x;

      const line: VectorLineShape = {
        id: style.id,
        kind: 'line',
        x1: Math.round(start.x),
        y1: Math.round(start.y),
        x2: Math.round(x2),
        y2: Math.round(y2),
        color: style.color,
        strokeWidth: style.strokeWidth,
      };
      return line;
    }
    return null;
  }

  // 2. Circle / Ellipse check (low normalized radial variance)
  const rx = b.w / 2;
  const ry = b.h / 2;
  let radialErr = 0;
  for (const p of points) {
    const nx = (p.x - b.cx) / Math.max(1, rx);
    const ny = (p.y - b.cy) / Math.max(1, ry);
    const r = Math.hypot(nx, ny);
    radialErr += Math.abs(r - 1);
  }
  const avgRadialErr = radialErr / points.length;

  // Check simplified polygon corners
  const closedPts = [...points, start];
  const eps = Math.max(10, diag * 0.075);
  let simplified = simplifyPolyline(closedPts, eps);
  if (simplified.length > 1) {
    const lastS = simplified[simplified.length - 1];
    if (Math.hypot(lastS.x - simplified[0].x, lastS.y - simplified[0].y) < eps * 1.4) {
      simplified = simplified.slice(0, -1);
    }
  }
  // Remove collinear vertices
  const filteredCorners: VectorPoint[] = [];
  for (let i = 0; i < simplified.length; i++) {
    const prev = simplified[(i - 1 + simplified.length) % simplified.length];
    const curr = simplified[i];
    const next = simplified[(i + 1) % simplified.length];
    if (angleAt(prev, curr, next) < 2.62) {
      filteredCorners.push(curr);
    }
  }

  const area = polygonArea(points);
  const bboxArea = b.w * b.h;
  const fillRatio = bboxArea > 0 ? area / bboxArea : 0;

  // Strong circle match: low radial variance & fill ratio near pi/4 (~0.785)
  if (avgRadialErr < 0.16 && fillRatio > 0.62 && fillRatio < 0.9) {
    const aspect = Math.min(b.w, b.h) / Math.max(b.w, b.h);
    const finalRx = aspect > 0.78 ? (rx + ry) / 2 : rx;
    const finalRy = aspect > 0.78 ? (rx + ry) / 2 : ry;
    const circle: VectorCircleShape = {
      id: style.id,
      kind: 'circle',
      cx: Math.round(b.cx),
      cy: Math.round(b.cy),
      rx: Math.round(finalRx),
      ry: Math.round(finalRy),
      color: style.color,
      strokeWidth: style.strokeWidth,
    };
    return circle;
  }

  // 3. Triangle check
  if (filteredCorners.length === 3 || (fillRatio > 0.32 && fillRatio < 0.64 && avgRadialErr >= 0.14)) {
    const triPts =
      filteredCorners.length === 3
        ? filteredCorners
        : [
            { x: b.cx, y: b.minY },
            { x: b.minX, y: b.maxY },
            { x: b.maxX, y: b.maxY },
          ];
    const tri: VectorTriangleShape = {
      id: style.id,
      kind: 'triangle',
      x1: Math.round(triPts[0].x),
      y1: Math.round(triPts[0].y),
      x2: Math.round(triPts[1].x),
      y2: Math.round(triPts[1].y),
      x3: Math.round(triPts[2].x),
      y3: Math.round(triPts[2].y),
      color: style.color,
      strokeWidth: style.strokeWidth,
    };
    return tri;
  }

  // 4. Square / Rectangle check
  if (filteredCorners.length === 4 || (fillRatio >= 0.74 && fillRatio <= 1.05)) {
    const aspect = Math.min(b.w, b.h) / Math.max(b.w, b.h);
    const isSquare = aspect > 0.8;
    const side = Math.round((b.w + b.h) / 2);
    const rect: VectorRectShape = {
      id: style.id,
      kind: isSquare ? 'square' : 'rect',
      x: Math.round(isSquare ? b.cx - side / 2 : b.minX),
      y: Math.round(isSquare ? b.cy - side / 2 : b.minY),
      w: Math.round(isSquare ? side : b.w),
      h: Math.round(isSquare ? side : b.h),
      color: style.color,
      strokeWidth: style.strokeWidth,
    };
    return rect;
  }

  // Fallback circle if fairly rounded
  if (avgRadialErr < 0.24) {
    const circle: VectorCircleShape = {
      id: style.id,
      kind: 'circle',
      cx: Math.round(b.cx),
      cy: Math.round(b.cy),
      rx: Math.round(rx),
      ry: Math.round(ry),
      color: style.color,
      strokeWidth: style.strokeWidth,
    };
    return circle;
  }

  return null;
}

export function getShapeBounds(s: VectorShape): { x: number; y: number; w: number; h: number } {
  switch (s.kind) {
    case 'freehand': {
      if (s.points.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
      const b = getBounds(s.points);
      return { x: b.minX, y: b.minY, w: b.w, h: b.h };
    }
    case 'line':
    case 'arrow': {
      const minX = Math.min(s.x1, s.x2);
      const minY = Math.min(s.y1, s.y2);
      return {
        x: minX,
        y: minY,
        w: Math.max(12, Math.abs(s.x2 - s.x1)),
        h: Math.max(12, Math.abs(s.y2 - s.y1)),
      };
    }
    case 'rect':
    case 'square':
      return { x: s.x, y: s.y, w: s.w, h: s.h };
    case 'circle':
      return { x: s.cx - s.rx, y: s.cy - s.ry, w: s.rx * 2, h: s.ry * 2 };
    case 'triangle': {
      const minX = Math.min(s.x1, s.x2, s.x3);
      const maxX = Math.max(s.x1, s.x2, s.x3);
      const minY = Math.min(s.y1, s.y2, s.y3);
      const maxY = Math.max(s.y1, s.y2, s.y3);
      return { x: minX, y: minY, w: Math.max(10, maxX - minX), h: Math.max(10, maxY - minY) };
    }
    case 'label': {
      const estW = Math.max(24, s.text.length * s.fontSize * 0.58);
      return { x: s.x, y: s.y - s.fontSize, w: estW, h: s.fontSize * 1.35 };
    }
  }
}

export function translateShape(s: VectorShape, dx: number, dy: number): VectorShape {
  switch (s.kind) {
    case 'freehand':
      return { ...s, points: s.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
    case 'line':
    case 'arrow':
      return { ...s, x1: s.x1 + dx, y1: s.y1 + dy, x2: s.x2 + dx, y2: s.y2 + dy };
    case 'rect':
    case 'square':
      return { ...s, x: s.x + dx, y: s.y + dy };
    case 'circle':
      return { ...s, cx: s.cx + dx, cy: s.cy + dy };
    case 'triangle':
      return {
        ...s,
        x1: s.x1 + dx,
        y1: s.y1 + dy,
        x2: s.x2 + dx,
        y2: s.y2 + dy,
        x3: s.x3 + dx,
        y3: s.y3 + dy,
      };
    case 'label':
      return { ...s, x: s.x + dx, y: s.y + dy };
  }
}

export function scaleShapeFromBounds(s: VectorShape, factor: number): VectorShape {
  const b = getShapeBounds(s);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const clamped = Math.max(0.25, Math.min(3.5, factor));
  const scalePt = (x: number, y: number) => ({
    x: cx + (x - cx) * clamped,
    y: cy + (y - cy) * clamped,
  });

  switch (s.kind) {
    case 'freehand':
      return { ...s, points: s.points.map((p) => scalePt(p.x, p.y)) };
    case 'line':
    case 'arrow': {
      const p1 = scalePt(s.x1, s.y1);
      const p2 = scalePt(s.x2, s.y2);
      return { ...s, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    }
    case 'rect':
    case 'square': {
      const nw = Math.max(12, s.w * clamped);
      const nh = Math.max(12, s.h * clamped);
      return { ...s, x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh };
    }
    case 'circle':
      return {
        ...s,
        rx: Math.max(8, s.rx * clamped),
        ry: Math.max(8, s.ry * clamped),
      };
    case 'triangle': {
      const p1 = scalePt(s.x1, s.y1);
      const p2 = scalePt(s.x2, s.y2);
      const p3 = scalePt(s.x3, s.y3);
      return { ...s, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, x3: p3.x, y3: p3.y };
    }
    case 'label':
      return { ...s, fontSize: Math.max(10, Math.min(48, Math.round(s.fontSize * clamped))) };
  }
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderVectorShapesToSvgElements(shapes: VectorShape[]): string {
  const parts: string[] = [];
  for (const s of shapes) {
    if (s.kind === 'freehand') {
      if (s.points.length < 2) continue;
      const d = s.points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      if (s.mode === 'eraser') {
        parts.push(
          `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="${s.strokeWidth * 3}" stroke-linecap="round" stroke-linejoin="round"/>`
        );
      } else if (s.mode === 'highlight') {
        parts.push(
          `<path d="${d}" fill="none" stroke="${escapeXml(s.color)}" stroke-opacity="0.35" stroke-width="${s.strokeWidth * 4.5}" stroke-linecap="round" stroke-linejoin="round"/>`
        );
      } else if (s.mode === 'shade') {
        parts.push(
          `<path d="${d}" fill="none" stroke="${escapeXml(s.color)}" stroke-opacity="0.18" stroke-width="${s.strokeWidth * 6}" stroke-linecap="round" stroke-linejoin="round"/>`
        );
      } else if (s.mode === 'blur') {
        parts.push(
          `<path d="${d}" fill="none" stroke="#cbd5e1" stroke-opacity="0.72" stroke-width="${s.strokeWidth * 6.5}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 1"/>`
        );
      } else {
        parts.push(
          `<path d="${d}" fill="none" stroke="${escapeXml(s.color)}" stroke-width="${s.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`
        );
      }
    } else if (s.kind === 'line') {
      parts.push(
        `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${escapeXml(s.color)}" stroke-width="${s.strokeWidth}" stroke-linecap="round"${s.dashed ? ' stroke-dasharray="6 4"' : ''}/>`
      );
    } else if (s.kind === 'arrow') {
      const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const headLen = Math.max(10, s.strokeWidth * 4);
      const a1x = s.x2 - headLen * Math.cos(angle - Math.PI / 6);
      const a1y = s.y2 - headLen * Math.sin(angle - Math.PI / 6);
      const a2x = s.x2 - headLen * Math.cos(angle + Math.PI / 6);
      const a2y = s.y2 - headLen * Math.sin(angle + Math.PI / 6);
      parts.push(
        `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${escapeXml(s.color)}" stroke-width="${s.strokeWidth}" stroke-linecap="round"/>` +
          `<polygon points="${s.x2},${s.y2} ${a1x.toFixed(1)},${a1y.toFixed(1)} ${a2x.toFixed(1)},${a2y.toFixed(1)}" fill="${escapeXml(s.color)}"/>`
      );
    } else if (s.kind === 'rect' || s.kind === 'square') {
      parts.push(
        `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${s.fill ? escapeXml(s.fill) : 'none'}" stroke="${escapeXml(s.color)}" stroke-width="${s.strokeWidth}"/>`
      );
    } else if (s.kind === 'circle') {
      parts.push(
        `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" fill="${s.fill ? escapeXml(s.fill) : 'none'}" stroke="${escapeXml(s.color)}" stroke-width="${s.strokeWidth}"/>`
      );
    } else if (s.kind === 'triangle') {
      parts.push(
        `<polygon points="${s.x1},${s.y1} ${s.x2},${s.y2} ${s.x3},${s.y3}" fill="${s.fill ? escapeXml(s.fill) : 'none'}" stroke="${escapeXml(s.color)}" stroke-width="${s.strokeWidth}" stroke-linejoin="round"/>`
      );
    } else if (s.kind === 'label') {
      parts.push(
        `<text x="${s.x}" y="${s.y}" fill="${escapeXml(s.color)}" font-family="Arial, sans-serif" font-size="${s.fontSize}" font-weight="700">${escapeXml(s.text)}</text>`
      );
    }
  }
  return parts.join('');
}

export function renderDrawingToSvgDataUrl(drawing: ExamDrawingData, backgroundImageUrl?: string): string {
  const w = drawing.width || 600;
  const h = drawing.height || 360;
  const bgUrl = backgroundImageUrl || drawing.backgroundImageUrl;
  const bgTag = bgUrl
    ? `<image href="${escapeXml(bgUrl)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`
    : '';
  const body = renderVectorShapesToSvgElements(drawing.shapes);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${bgTag}${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Draws vector annotations directly on a CanvasRenderingContext2D for crisp, offline-safe PNG/PDF rendering.
 */
export function drawVectorShapesOnCanvas(
  ctx: CanvasRenderingContext2D,
  shapes: VectorShape[]
): void {
  for (const s of shapes) {
    ctx.save();
    if (s.kind === 'freehand') {
      if (s.points.length < 2) {
        ctx.restore();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (s.mode === 'eraser') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = s.strokeWidth * 3;
      } else if (s.mode === 'highlight') {
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.strokeWidth * 4.5;
      } else if (s.mode === 'shade') {
        ctx.globalAlpha = 0.18;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.strokeWidth * 6;
      } else if (s.mode === 'blur') {
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = s.strokeWidth * 6.5;
        ctx.filter = 'blur(4px)';
      } else {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.strokeWidth;
      }
      ctx.stroke();
    } else if (s.kind === 'line') {
      ctx.beginPath();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.strokeWidth;
      ctx.lineCap = 'round';
      if (s.dashed) ctx.setLineDash([6, 4]);
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    } else if (s.kind === 'arrow') {
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.strokeWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const headLen = Math.max(10, s.strokeWidth * 4);
      ctx.beginPath();
      ctx.moveTo(s.x2, s.y2);
      ctx.lineTo(s.x2 - headLen * Math.cos(angle - Math.PI / 6), s.y2 - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(s.x2 - headLen * Math.cos(angle + Math.PI / 6), s.y2 - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    } else if (s.kind === 'rect' || s.kind === 'square') {
      if (s.fill) {
        ctx.fillStyle = s.fill;
        ctx.fillRect(s.x, s.y, s.w, s.h);
      }
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.strokeWidth;
      ctx.strokeRect(s.x, s.y, s.w, s.h);
    } else if (s.kind === 'circle') {
      ctx.beginPath();
      ctx.ellipse(s.cx, s.cy, s.rx, s.ry, 0, 0, Math.PI * 2);
      if (s.fill) {
        ctx.fillStyle = s.fill;
        ctx.fill();
      }
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.strokeWidth;
      ctx.stroke();
    } else if (s.kind === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.lineTo(s.x3, s.y3);
      ctx.closePath();
      if (s.fill) {
        ctx.fillStyle = s.fill;
        ctx.fill();
      }
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.strokeWidth;
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else if (s.kind === 'label') {
      ctx.fillStyle = s.color;
      ctx.font = `700 ${s.fontSize}px Arial, sans-serif`;
      ctx.fillText(s.text, s.x, s.y);
    }
    ctx.restore();
  }
}

export async function renderDrawingToPngDataUrl(
  drawing: ExamDrawingData,
  fallbackBgUrl?: string,
  maxPx = 1000
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof document === 'undefined') return null;
  const w = drawing.width || 600;
  const h = drawing.height || 360;
  const scale = w > maxPx ? maxPx / w : Math.max(1, Math.min(2, maxPx / w));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const bgUrl = fallbackBgUrl || drawing.backgroundImageUrl;
  if (bgUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const ratio = Math.min(canvas.width / (img.naturalWidth || w), canvas.height / (img.naturalHeight || h));
          const dw = (img.naturalWidth || w) * ratio;
          const dh = (img.naturalHeight || h) * ratio;
          ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
        } catch {
          // ignore tainted image fallback
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = bgUrl;
    });
  }

  ctx.save();
  ctx.scale(scale, scale);
  drawVectorShapesOnCanvas(ctx, drawing.shapes);
  ctx.restore();

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
}
