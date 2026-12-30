import { jsPDF } from 'jspdf';
import { BusinessProfile } from '../../types';
import { saveJsPdf } from '../../services/fileSaver';
import {
  ASSESSMENT_MODE_LABELS,
  ExamPaperData,
  ExamQuestion,
  INSTITUTION_TYPE_LABELS,
  computeExamTotalMarks,
  computeSectionMarks,
} from './schoolExamTypes';
import { renderDrawingToPngDataUrl } from './examGeometry';
import { graphToDataUrl } from './ExamGraphCreator';

interface RasterizedImage {
  dataUrl: string;
  width: number;
  height: number;
}

const NON_WINANSI_RE = /[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/;

function hasUnicodeMath(text: string): boolean {
  return NON_WINANSI_RE.test(text);
}

async function rasterizeImageToPng(
  src: string,
  maxPx = 1000
): Promise<RasterizedImage | null> {
  if (!src || typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 300;
        const natH = img.naturalHeight || img.height || 200;
        const scale = natW > maxPx ? maxPx / natW : 1;
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({ dataUrl: canvas.toDataURL('image/png'), width: w, height: h });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function renderUnicodeLinePng(
  text: string,
  opts: {
    fontPt: number;
    bold?: boolean;
    italic?: boolean;
    serif?: boolean;
    color?: string;
    maxWidthMm: number;
  }
): { dataUrl: string; widthMm: number; heightMm: number } | null {
  if (typeof document === 'undefined') return null;
  const pxPerMm = 11.811; // ~300 DPI for razor-sharp print math glyphs
  const fontSizePx = (opts.fontPt * 25.4) / 72 * pxPerMm;
  const family = opts.serif
    ? '"Cambria Math", "Times New Roman", Georgia, serif'
    : 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
  const weight = opts.bold ? '700' : '400';
  const style = opts.italic ? 'italic' : 'normal';
  const fontDecl = `${style} ${weight} ${fontSizePx}px ${family}`;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.font = fontDecl;
  const measuredPx = Math.ceil(ctx.measureText(text).width) + 12;
  const maxWidthPx = Math.ceil(opts.maxWidthMm * pxPerMm);
  const wPx = Math.max(16, Math.min(measuredPx, maxWidthPx));
  const hPx = Math.ceil(fontSizePx * 1.42);

  canvas.width = wPx;
  canvas.height = hPx;
  const drawCtx = canvas.getContext('2d');
  if (!drawCtx) return null;
  drawCtx.font = fontDecl;
  drawCtx.fillStyle = opts.color || '#111827';
  drawCtx.textBaseline = 'middle';
  drawCtx.fillText(text, 2, hPx / 2);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    widthMm: wPx / pxPerMm,
    heightMm: hPx / pxPerMm,
  };
}

function getFontMetricsScale(size: ExamPaperData['format']['fontSize']): number {
  if (size === 'compact') return 0.9;
  if (size === 'large') return 1.12;
  return 1;
}

export interface GenerateExamPdfOptions {
  includeMarkingKey?: boolean;
}

export async function generateExamPaperPdf(
  paper: ExamPaperData,
  business: BusinessProfile,
  options: GenerateExamPdfOptions = {}
): Promise<jsPDF> {
  const format = paper.format;
  const pageSize = format.paperSize || 'a4';
  const doc = new jsPDF({ unit: 'mm', format: pageSize, compress: true });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 15;
  const topMargin = 14;
  const bottomMargin = 16;
  const contentW = pageW - marginX * 2;

  const pdfFont = format.fontStyle === 'serif' ? 'times' : 'helvetica';
  const scale = getFontMetricsScale(format.fontSize);
  const baseFontPt = 10.5 * scale;
  const lineH = 4.9 * scale;
  const totalMarks = computeExamTotalMarks(paper);

  let y = topMargin;

  // Pre-rasterize logo and question images in parallel
  const logoPromise =
    format.showLogo && business.logo
      ? rasterizeImageToPng(business.logo, 400)
      : Promise.resolve(null);

  const imageMap = new Map<string, RasterizedImage>();
  const graphMap = new Map<string, RasterizedImage>();
  const cellImageMap = new Map<string, RasterizedImage>();
  const questionImgPromises: Promise<void>[] = [];
  for (const sec of paper.sections) {
    for (const q of sec.questions) {
      if (q.drawingData && q.drawingData.shapes.length > 0) {
        questionImgPromises.push(
          renderDrawingToPngDataUrl(q.drawingData, q.drawingData.backgroundImageUrl || q.imageDataUrl, 1000).then((res) => {
            if (res) imageMap.set(q.id, res);
          })
        );
      } else if (q.imageDataUrl) {
        questionImgPromises.push(
          rasterizeImageToPng(q.imageDataUrl, 900).then((res) => {
            if (res) imageMap.set(q.id, res);
          })
        );
      }
      if (q.graph) {
        const gUrl = graphToDataUrl(q.graph);
        questionImgPromises.push(
          rasterizeImageToPng(gUrl, 1000).then((res) => {
            if (res) graphMap.set(q.id, res);
          })
        );
      }
      if (q.table?.richCells) {
        for (const [cellKey, cellVal] of Object.entries(q.table.richCells)) {
          if (cellVal.drawingData && cellVal.drawingData.shapes.length > 0) {
            questionImgPromises.push(
              renderDrawingToPngDataUrl(cellVal.drawingData, cellVal.drawingData.backgroundImageUrl || cellVal.imageDataUrl, 450).then((res) => {
                if (res) cellImageMap.set(`${q.id}::${cellKey}`, res);
              })
            );
          } else if (cellVal.imageDataUrl) {
            questionImgPromises.push(
              rasterizeImageToPng(cellVal.imageDataUrl, 450).then((res) => {
                if (res) cellImageMap.set(`${q.id}::${cellKey}`, res);
              })
            );
          }
        }
      }
    }
  }
  const [logoImg] = await Promise.all([logoPromise, ...questionImgPromises]);

  const drawContinuationHeader = () => {
    doc.setFont(pdfFont, 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    const leftText = `${business.name || 'School'} · ${paper.title}`;
    const rightText = `${paper.className}${paper.stream ? ` (${paper.stream})` : ''} · ${paper.subject}`;
    doc.text(leftText, marginX, topMargin - 2);
    doc.text(rightText, pageW - marginX, topMargin - 2, { align: 'right' });
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, topMargin + 0.5, pageW - marginX, topMargin + 0.5);
    y = topMargin + 6;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageH - bottomMargin) {
      doc.addPage();
      drawContinuationHeader();
    }
  };

  const drawWrappedText = (
    text: string,
    x: number,
    maxW: number,
    opts: {
      fontPt?: number;
      bold?: boolean;
      italic?: boolean;
      color?: [number, number, number];
      lineStep?: number;
    } = {}
  ) => {
    const fontPt = opts.fontPt ?? baseFontPt;
    const step = opts.lineStep ?? lineH;
    const styleStr = opts.bold && opts.italic ? 'bolditalic' : opts.bold ? 'bold' : opts.italic ? 'italic' : 'normal';
    const rgb = opts.color ?? [17, 24, 39];
    doc.setFont(pdfFont, styleStr);
    doc.setFontSize(fontPt);
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);

    const paragraphs = String(text || '').split('\n');
    for (const para of paragraphs) {
      if (!para.trim()) {
        y += step * 0.55;
        continue;
      }
      const wrapped: string[] = doc.splitTextToSize(para, maxW);
      for (const line of wrapped) {
        ensureSpace(step + 1);
        if (hasUnicodeMath(line)) {
          const hex = `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
          const png = renderUnicodeLinePng(line, {
            fontPt,
            bold: opts.bold,
            italic: opts.italic,
            serif: format.fontStyle === 'serif',
            color: hex,
            maxWidthMm: maxW,
          });
          if (png) {
            doc.addImage(png.dataUrl, 'PNG', x, y - step * 0.72, png.widthMm, png.heightMm);
          } else {
            doc.text(line, x, y);
          }
        } else {
          doc.text(line, x, y);
        }
        y += step;
      }
    }
  };

  // =========================================================================
  // 1. PAPER HEADER
  // =========================================================================
  const headerTopY = y;
  const schoolTitle = (business.name || 'BRIIVU SCHOOL').toUpperCase();
  const schoolSub = [business.address, business.phone, business.email]
    .filter(Boolean)
    .join(' · ');

  if (format.headerStyle === 'modern') {
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(14, 106, 51);
    doc.setLineWidth(0.4);
    doc.roundedRect(marginX, y, contentW, 25, 2, 2, 'FD');

    let textStartX = marginX + 5;
    if (logoImg) {
      const logoSize = 18;
      const ratio = Math.min(logoSize / logoImg.width, logoSize / logoImg.height);
      const drawW = logoImg.width * ratio;
      const drawH = logoImg.height * ratio;
      doc.addImage(logoImg.dataUrl, 'PNG', marginX + 4, y + (25 - drawH) / 2, drawW, drawH);
      textStartX = marginX + 4 + drawW + 4;
    }
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(13.5 * scale);
    doc.setTextColor(14, 106, 51);
    doc.text(schoolTitle, textStartX, y + 8);

    if (schoolSub) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(8.2 * scale);
      doc.setTextColor(71, 85, 105);
      doc.text(schoolSub, textStartX, y + 13, { maxWidth: contentW - (textStartX - marginX) - 4 });
    }

    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(11 * scale);
    doc.setTextColor(15, 23, 42);
    doc.text(paper.title.toUpperCase(), textStartX, y + 20.5);
    y += 29;
  } else if (format.headerStyle === 'minimal') {
    if (logoImg) {
      const maxH = 14;
      const ratio = Math.min(maxH / logoImg.width, maxH / logoImg.height);
      doc.addImage(logoImg.dataUrl, 'PNG', marginX, y, logoImg.width * ratio, logoImg.height * ratio);
    }
    const offset = logoImg ? 18 : 0;
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(12.5 * scale);
    doc.setTextColor(15, 23, 42);
    doc.text(schoolTitle, marginX + offset, y + 5);
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(9 * scale);
    doc.setTextColor(71, 85, 105);
    doc.text(paper.title, marginX + offset, y + 10.5);
    y += Math.max(15, y - headerTopY + 14);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.5);
    doc.line(marginX, y, pageW - marginX, y);
    y += 5;
  } else {
    // Classic centered institutional header
    if (logoImg) {
      const maxH = 16;
      const ratio = Math.min(maxH / logoImg.width, maxH / logoImg.height);
      const drawW = logoImg.width * ratio;
      const drawH = logoImg.height * ratio;
      doc.addImage(logoImg.dataUrl, 'PNG', (pageW - drawW) / 2, y, drawW, drawH);
      y += drawH + 3;
    }
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(14 * scale);
    doc.setTextColor(15, 23, 42);
    doc.text(schoolTitle, pageW / 2, y + 3, { align: 'center' });
    y += 7.5;

    if (schoolSub) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(8.2 * scale);
      doc.setTextColor(75, 85, 99);
      doc.text(schoolSub, pageW / 2, y, { align: 'center', maxWidth: contentW });
      y += 4.5;
    }

    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(11.5 * scale);
    doc.setTextColor(14, 106, 51);
    doc.text(paper.title.toUpperCase(), pageW / 2, y + 1, { align: 'center' });
    y += 5;

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.6);
    doc.line(marginX, y, pageW - marginX, y);
    doc.setLineWidth(0.2);
    doc.line(marginX, y + 1, pageW - marginX, y + 1);
    y += 5;
  }

  // =========================================================================
  // 2. EXAM METADATA GRID
  // =========================================================================
  const classLabel = [paper.className, paper.stream].filter(Boolean).join(' · ') || '—';
  const metaRows: [string, string, string, string][] = [
    ['SUBJECT:', paper.subject || '—', 'CLASS / STREAM:', classLabel],
    [
      'TERM / YEAR:',
      [paper.termName, paper.academicYear].filter(Boolean).join(' · ') || '—',
      'DURATION:',
      paper.duration || '—',
    ],
    [
      'EXAMINER:',
      paper.examinerName || '—',
      'TOTAL MARKS:',
      `${totalMarks} Marks${paper.examDate ? `  |  DATE: ${paper.examDate}` : ''}`,
    ],
    ...(paper.institutionType || paper.assessmentMode || paper.department || paper.programme
      ? [
          [
            'ASSESSMENT:',
            [
              paper.institutionType ? INSTITUTION_TYPE_LABELS[paper.institutionType] : '',
              paper.assessmentMode ? ASSESSMENT_MODE_LABELS[paper.assessmentMode] : '',
            ]
              .filter(Boolean)
              .join(' · ') || '—',
            'DEPT / PROG:',
            [paper.department, paper.programme].filter(Boolean).join(' · ') || '—',
          ] as [string, string, string, string],
        ]
      : []),
  ];

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  const metaH = metaRows.length * 5.6 + 3;
  doc.rect(marginX, y, contentW, metaH, 'FD');

  let my = y + 4.8;
  for (const [l1, v1, l2, v2] of metaRows) {
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(8.2 * scale);
    doc.setTextColor(71, 85, 105);
    doc.text(l1, marginX + 3, my);
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(v1, marginX + 27, my, { maxWidth: contentW * 0.45 - 27 });

    const midX = marginX + contentW * 0.5;
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(l2, midX, my);
    doc.setTextColor(15, 23, 42);
    doc.text(v2, midX + 28, my, { maxWidth: contentW * 0.5 - 30 });
    my += 5.5;
  }
  y += metaH + 3.5;

  // =========================================================================
  // 3. STUDENT NAME & ADMISSION NUMBER BOX
  // =========================================================================
  if (format.showStudentInfoBox) {
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, 13.5, 'S');
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(8.8 * scale);
    doc.setTextColor(30, 41, 59);
    doc.text('STUDENT NAME:', marginX + 3, y + 5.3);
    doc.setDrawColor(100, 116, 139);
    doc.line(marginX + 33, y + 5.6, marginX + contentW * 0.65, y + 5.6);

    doc.text('ADM / INDEX NO.:', marginX + contentW * 0.67, y + 5.3);
    doc.line(marginX + contentW * 0.67 + 31, y + 5.6, pageW - marginX - 3, y + 5.6);

    doc.text('STREAM:', marginX + 3, y + 11.1);
    doc.line(marginX + 20, y + 11.4, marginX + contentW * 0.38, y + 11.4);

    doc.text('DATE:', marginX + contentW * 0.41, y + 11.1);
    doc.line(marginX + contentW * 0.41 + 12, y + 11.4, marginX + contentW * 0.68, y + 11.4);

    doc.text('SCORE:', marginX + contentW * 0.71, y + 11.1);
    doc.line(marginX + contentW * 0.71 + 14, y + 11.4, pageW - marginX - 3, y + 11.4);
    y += 17;
  }

  // =========================================================================
  // 4. GENERAL INSTRUCTIONS
  // =========================================================================
  if (paper.instructions.trim()) {
    const instrLines: string[] = doc.splitTextToSize(paper.instructions.trim(), contentW - 8);
    const boxH = 6.5 + instrLines.length * (4.3 * scale) + 2;
    ensureSpace(boxH);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, contentW, boxH, 'FD');
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(8.8 * scale);
    doc.setTextColor(15, 23, 42);
    doc.text('INSTRUCTIONS TO CANDIDATES:', marginX + 3.5, y + 4.8);
    y += 8.6;
    drawWrappedText(paper.instructions.trim(), marginX + 3.5, contentW - 7, {
      fontPt: 8.8 * scale,
      color: [51, 65, 85],
      lineStep: 4.3 * scale,
    });
    y += 4;
  }

  // =========================================================================
  // 5. SECTIONS & QUESTIONS
  // =========================================================================
  let questionNumber = 1;

  const estimateQuestionHeight = (q: ExamQuestion): number => {
    let h = 8;
    const lines = Math.max(1, Math.ceil((q.prompt || '').length / 72));
    h += lines * lineH;
    if (q.mathFormula?.trim()) h += 9;
    const img = imageMap.get(q.id);
    if (img) {
      const targetW = Math.min(contentW - 14, ((q.imageWidthPct || 65) / 100) * (contentW - 10));
      const imgH = Math.min(68, (img.height / img.width) * targetW);
      h += imgH + 6;
    }
    const gImg = graphMap.get(q.id);
    if (gImg) {
      const gTargetW = Math.min(contentW - 14, 125);
      h += Math.min(72, (gImg.height / gImg.width) * gTargetW) + 5;
    }
    if (q.table && q.table.rows.length > 0) {
      h += (q.table.rows.length + 1) * 8 + 4;
    }
    if (q.type === 'mcq' && q.options?.length) {
      const shortOpts = q.options.every((o) => o.length <= 28);
      h += (shortOpts ? Math.ceil(q.options.length / 2) : q.options.length) * (lineH + 1.2);
    } else if (q.type === 'true_false') {
      h += 7;
    } else if (q.type === 'matching' && q.matchingPairs?.length) {
      h += (q.matchingPairs.length + 1) * 6.5 + 4;
    }
    if (format.showAnswerSpaces && q.answerLines > 0) {
      h += Math.min(q.answerLines, 6) * 6.2;
    }
    return Math.min(h, pageH - topMargin - bottomMargin - 12);
  };

  for (const section of paper.sections) {
    const secMarks = computeSectionMarks(section);
    ensureSpace(16);

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(14, 106, 51);
    doc.setLineWidth(0.5);
    doc.rect(marginX, y, contentW, 7.2, 'F');
    doc.line(marginX, y, marginX, y + 7.2);

    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(10.5 * scale);
    doc.setTextColor(15, 23, 42);
    doc.text(section.title.toUpperCase(), marginX + 3, y + 5);

    if (format.showMarksPerQuestion && secMarks > 0) {
      doc.setFontSize(9 * scale);
      doc.setTextColor(14, 106, 51);
      doc.text(`[${secMarks} Marks]`, pageW - marginX - 3, y + 5, { align: 'right' });
    }
    y += 9.5;

    if (section.instructions?.trim()) {
      drawWrappedText(section.instructions.trim(), marginX + 1, contentW - 2, {
        fontPt: 9 * scale,
        italic: true,
        color: [71, 85, 105],
        lineStep: 4.3 * scale,
      });
      y += 2;
    }

    for (const q of section.questions) {
      const est = estimateQuestionHeight(q);
      ensureSpace(est);

      const qNumStr = `${questionNumber}.`;
      questionNumber += 1;

      const marksLabel =
        format.showMarksPerQuestion && q.marks > 0
          ? `[${q.marks} ${q.marks === 1 ? 'mk' : 'mks'}]`
          : '';
      const marksReserveW = marksLabel ? 19 : 0;
      const promptIndent = 8.5;
      const promptW = contentW - promptIndent - marksReserveW;

      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(baseFontPt);
      doc.setTextColor(15, 23, 42);
      doc.text(qNumStr, marginX + 0.5, y);

      if (marksLabel) {
        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(8.8 * scale);
        doc.setTextColor(71, 85, 105);
        doc.text(marksLabel, pageW - marginX, y, { align: 'right' });
      }

      drawWrappedText(q.prompt || '(Question text)', marginX + promptIndent, promptW, {
        fontPt: baseFontPt,
        color: [17, 24, 39],
      });

      // Math formula block (respects Small / Normal / Large size)
      if (q.mathFormula?.trim()) {
        const fPt =
          q.mathFormulaSize === 'lg'
            ? baseFontPt * 1.25
            : q.mathFormulaSize === 'sm'
            ? baseFontPt * 0.85
            : baseFontPt;
        const fStep = fPt * 0.48;
        ensureSpace(9);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.2);
        const fLines: string[] = doc.splitTextToSize(q.mathFormula.trim(), contentW - 22);
        const boxH = Math.max(7, fLines.length * (fStep + 0.5) + 3);
        doc.roundedRect(marginX + promptIndent, y - 0.5, contentW - promptIndent - 4, boxH, 1, 1, 'FD');
        y += 3.5;
        drawWrappedText(q.mathFormula.trim(), marginX + promptIndent + 3, contentW - promptIndent - 10, {
          fontPt: fPt,
          bold: true,
          color: [15, 23, 42],
          lineStep: fStep,
        });
        y += 1.5;
      }

      // Embedded diagram / image (with vector annotations pre-rendered into crisp PNG)
      const img = imageMap.get(q.id);
      if (img) {
        const maxImgW = Math.min(contentW - promptIndent - 6, ((q.imageWidthPct || 65) / 100) * (contentW - promptIndent - 4));
        const ratio = Math.min(maxImgW / img.width, 72 / img.height);
        const drawW = img.width * ratio;
        const drawH = img.height * ratio;
        ensureSpace(drawH + (q.imageCaption ? 6 : 3));
        doc.addImage(img.dataUrl, 'PNG', marginX + promptIndent + 2, y, drawW, drawH);
        y += drawH + 2.5;
        if (q.imageCaption?.trim()) {
          drawWrappedText(q.imageCaption.trim(), marginX + promptIndent + 2, contentW - promptIndent - 4, {
            fontPt: 8.2 * scale,
            italic: true,
            color: [100, 116, 139],
            lineStep: 4,
          });
        }
      }

      // Embedded generated graph (high-DPI offline-safe PNG)
      const gImg = graphMap.get(q.id);
      if (gImg) {
        const maxGW = Math.min(contentW - promptIndent - 6, 130);
        const ratio = Math.min(maxGW / gImg.width, 76 / gImg.height);
        const drawW = gImg.width * ratio;
        const drawH = gImg.height * ratio;
        ensureSpace(drawH + 4);
        doc.addImage(gImg.dataUrl, 'PNG', marginX + promptIndent + 2, y, drawW, drawH);
        y += drawH + 3;
      }

      // Embedded table (supports text + inline diagrams/images per cell)
      if (q.table && q.table.headers.length > 0) {
        const cols = q.table.headers.length;
        const tableW = contentW - promptIndent - 4;
        const colW = tableW / cols;
        const drawTableRow = (cells: string[], isHeader: boolean, rowIdx?: number) => {
          const wrappedCells = cells.map((cell) =>
            doc.splitTextToSize(String(cell || ''), colW - 3) as string[]
          );
          const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
          let maxCellImgH = 0;
          if (!isHeader && rowIdx !== undefined) {
            for (let c = 0; c < cols; c++) {
              const ci = cellImageMap.get(`${q.id}::${rowIdx}_${c}`);
              if (ci) {
                const ratio = Math.min((colW - 4) / ci.width, 18 / ci.height);
                maxCellImgH = Math.max(maxCellImgH, ci.height * ratio + 2);
              }
            }
          }
          const rowH = maxLines * 4.2 + 2.8 + maxCellImgH;
          ensureSpace(rowH + 1);
          if (isHeader) {
            doc.setFillColor(241, 245, 249);
            doc.rect(marginX + promptIndent, y, tableW, rowH, 'F');
          }
          doc.setDrawColor(148, 163, 184);
          doc.setLineWidth(0.25);
          for (let c = 0; c < cols; c++) {
            const cx = marginX + promptIndent + c * colW;
            doc.rect(cx, y, colW, rowH, 'S');
            let cy = y + 4.2;
            const cellLines = wrappedCells[c] || [''];
            for (const line of cellLines) {
              if (line) {
                if (hasUnicodeMath(line)) {
                  const png = renderUnicodeLinePng(line, {
                    fontPt: 8.6 * scale,
                    bold: isHeader,
                    serif: format.fontStyle === 'serif',
                    color: '#0f172a',
                    maxWidthMm: colW - 2.5,
                  });
                  if (png) {
                    doc.addImage(png.dataUrl, 'PNG', cx + 1.5, cy - 3.1, png.widthMm, png.heightMm);
                  } else {
                    doc.text(line, cx + 1.5, cy);
                  }
                } else {
                  doc.setFont(pdfFont, isHeader ? 'bold' : 'normal');
                  doc.setFontSize(8.6 * scale);
                  doc.setTextColor(15, 23, 42);
                  doc.text(line, cx + 1.5, cy);
                }
              }
              cy += 4.2;
            }
            if (!isHeader && rowIdx !== undefined) {
              const ci = cellImageMap.get(`${q.id}::${rowIdx}_${c}`);
              if (ci) {
                const ratio = Math.min((colW - 4) / ci.width, 18 / ci.height);
                const dw = ci.width * ratio;
                const dh = ci.height * ratio;
                doc.addImage(ci.dataUrl, 'PNG', cx + 1.5, cy - 2, dw, dh);
              }
            }
          }
          y += rowH;
        };

        y += 1;
        drawTableRow(q.table.headers, true);
        q.table.rows.forEach((row, rIdx) => drawTableRow(row, false, rIdx));
        y += 3;
      }

      // Question-type specifics
      if (q.type === 'mcq' && q.options && q.options.length > 0) {
        const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        const useTwoCols = q.options.every((opt) => opt.length <= 26) && q.options.length <= 6;
        const optAreaW = contentW - promptIndent - 2;
        if (useTwoCols) {
          const halfW = optAreaW / 2;
          for (let i = 0; i < q.options.length; i += 2) {
            ensureSpace(lineH + 1);
            const leftOpt = `${letters[i] || i + 1}.  ${q.options[i]}`;
            const rightOpt =
              q.options[i + 1] !== undefined
                ? `${letters[i + 1] || i + 2}.  ${q.options[i + 1]}`
                : '';

            const drawOpt = (txt: string, ox: number, maxW: number) => {
              if (hasUnicodeMath(txt)) {
                const png = renderUnicodeLinePng(txt, {
                  fontPt: 9.5 * scale,
                  serif: format.fontStyle === 'serif',
                  color: '#1e293b',
                  maxWidthMm: maxW,
                });
                if (png) {
                  doc.addImage(png.dataUrl, 'PNG', ox, y - 3.3, png.widthMm, png.heightMm);
                  return;
                }
              }
              doc.setFont(pdfFont, 'normal');
              doc.setFontSize(9.5 * scale);
              doc.setTextColor(30, 41, 59);
              doc.text(txt, ox, y, { maxWidth: maxW });
            };

            drawOpt(leftOpt, marginX + promptIndent + 2, halfW - 4);
            if (rightOpt) {
              drawOpt(rightOpt, marginX + promptIndent + halfW + 2, halfW - 4);
            }
            y += lineH + 0.6;
          }
        } else {
          for (let i = 0; i < q.options.length; i++) {
            const optText = `${letters[i] || i + 1}.  ${q.options[i]}`;
            drawWrappedText(optText, marginX + promptIndent + 2, optAreaW - 4, {
              fontPt: 9.5 * scale,
              color: [30, 41, 59],
            });
          }
        }
        y += 1.5;
      } else if (q.type === 'true_false') {
        ensureSpace(7);
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.3);
        doc.rect(marginX + promptIndent + 2, y - 3.2, 3.6, 3.6, 'S');
        doc.setFont(pdfFont, 'normal');
        doc.setFontSize(9.5 * scale);
        doc.setTextColor(30, 41, 59);
        doc.text('True', marginX + promptIndent + 7.5, y);

        doc.rect(marginX + promptIndent + 26, y - 3.2, 3.6, 3.6, 'S');
        doc.text('False', marginX + promptIndent + 31.5, y);
        y += 6;
      } else if (q.type === 'matching' && q.matchingPairs && q.matchingPairs.length > 0) {
        const colW = (contentW - promptIndent - 6) / 2;
        ensureSpace(8);
        doc.setFillColor(241, 245, 249);
        doc.rect(marginX + promptIndent, y, colW * 2, 6, 'F');
        doc.setDrawColor(148, 163, 184);
        doc.rect(marginX + promptIndent, y, colW, 6, 'S');
        doc.rect(marginX + promptIndent + colW, y, colW, 6, 'S');
        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(8.8 * scale);
        doc.text('Column A', marginX + promptIndent + 2, y + 4.2);
        doc.text('Column B', marginX + promptIndent + colW + 2, y + 4.2);
        y += 6;

        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        q.matchingPairs.forEach((pair, idx) => {
          ensureSpace(6.5);
          doc.setDrawColor(203, 213, 225);
          doc.rect(marginX + promptIndent, y, colW, 6.2, 'S');
          doc.rect(marginX + promptIndent + colW, y, colW, 6.2, 'S');
          doc.setFont(pdfFont, 'normal');
          doc.setFontSize(9 * scale);
          doc.setTextColor(17, 24, 39);
          doc.text(`${idx + 1}. ${pair.left}  (____)`, marginX + promptIndent + 2, y + 4.3, {
            maxWidth: colW - 4,
          });
          doc.text(
            `${letters[idx] || idx + 1}. ${pair.right}`,
            marginX + promptIndent + colW + 2,
            y + 4.3,
            { maxWidth: colW - 4 }
          );
          y += 6.2;
        });
        y += 3;
      }

      // Ruled writing lines for answer space
      if (format.showAnswerSpaces && q.answerLines > 0) {
        y += 1.5;
        doc.setDrawColor(180, 190, 204);
        doc.setLineWidth(0.2);
        for (let ln = 0; ln < q.answerLines; ln++) {
          ensureSpace(6.8);
          y += 6.2;
          doc.line(marginX + promptIndent, y, pageW - marginX - 2, y);
        }
        y += 2;
      }

      y += 3.2;
    }

    y += 2;
  }

  // Optional Practical / Competency Assessment Rubric
  if (Array.isArray(paper.practicalRubric) && paper.practicalRubric.length > 0) {
    ensureSpace(18);
    y += 3;
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(10 * scale);
    doc.setTextColor(14, 106, 51);
    doc.text('PRACTICAL / COMPETENCY ASSESSMENT RUBRIC', marginX, y);
    y += 4;
    const colsW = [contentW * 0.38, contentW * 0.38, contentW * 0.12, contentW * 0.12];
    const drawRubricRow = (cells: string[], header: boolean) => {
      const h = 7;
      ensureSpace(h + 1);
      if (header) {
        doc.setFillColor(241, 245, 249);
        doc.rect(marginX, y, contentW, h, 'F');
      }
      let rx = marginX;
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.25);
      cells.forEach((txt, i) => {
        doc.rect(rx, y, colsW[i], h, 'S');
        doc.setFont(pdfFont, header ? 'bold' : 'normal');
        doc.setFontSize(8.3 * scale);
        doc.setTextColor(15, 23, 42);
        doc.text(String(txt || ''), rx + 1.5, y + 4.6, { maxWidth: colsW[i] - 3 });
        rx += colsW[i];
      });
      y += h;
    };
    drawRubricRow(['Criterion', 'Performance Levels', 'Max', 'Score'], true);
    paper.practicalRubric.forEach((r) => {
      drawRubricRow([r.criterion, r.levels || '—', String(r.maxMarks), ''], false);
    });
    y += 3;
  }

  // End of exam marker
  ensureSpace(10);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(9.5 * scale);
  doc.setTextColor(71, 85, 105);
  doc.text('*** END OF EXAMINATION ***', pageW / 2, y + 3, { align: 'center' });

  // =========================================================================
  // 6. OPTIONAL TEACHER MARKING SCHEME / ANSWER KEY
  // =========================================================================
  if (options.includeMarkingKey) {
    doc.addPage();
    y = topMargin;
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(13 * scale);
    doc.setTextColor(14, 106, 51);
    doc.text(`${paper.title.toUpperCase()} — MARKING SCHEME`, pageW / 2, y + 3, { align: 'center' });
    y += 7;
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(9 * scale);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${paper.subject} · ${classLabel} · Total: ${totalMarks} Marks`,
      pageW / 2,
      y,
      { align: 'center' }
    );
    y += 6;
    doc.setDrawColor(14, 106, 51);
    doc.setLineWidth(0.4);
    doc.line(marginX, y, pageW - marginX, y);
    y += 6;

    let keyNum = 1;
    for (const sec of paper.sections) {
      ensureSpace(10);
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(10 * scale);
      doc.setTextColor(15, 23, 42);
      doc.text(sec.title, marginX, y);
      y += 5.5;

      for (const q of sec.questions) {
        const answerSummary =
          q.type === 'matching' && q.matchingPairs?.length
            ? q.matchingPairs.map((p, i) => `${i + 1}→${p.left}=${p.right}`).join('; ')
            : q.correctAnswer?.trim() || q.markingNotes?.trim() || 'Teacher discretionary marking';
        drawWrappedText(
          `Q${keyNum} (${q.marks} mks): ${answerSummary}${
            q.markingNotes && q.correctAnswer ? ` — Note: ${q.markingNotes}` : ''
          }`,
          marginX + 2,
          contentW - 4,
          { fontPt: 9.2 * scale, color: [30, 41, 59] }
        );
        keyNum += 1;
      }
      y += 3;
    }
  }

  // =========================================================================
  // 7. PAGE BORDERS, FOOTERS & PAGE NUMBERS PASS
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (format.borderStyle === 'subtle') {
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.rect(8, 8, pageW - 16, pageH - 16, 'S');
    } else if (format.borderStyle === 'double') {
      doc.setDrawColor(14, 106, 51);
      doc.setLineWidth(0.45);
      doc.rect(7.5, 7.5, pageW - 15, pageH - 15, 'S');
      doc.setLineWidth(0.2);
      doc.rect(9, 9, pageW - 18, pageH - 18, 'S');
    }

    const footerY = pageH - 10;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 3.5, pageW - marginX, footerY - 3.5);

    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    if (format.footerText?.trim()) {
      doc.text(format.footerText.trim(), marginX, footerY, { maxWidth: contentW - 32 });
    }
    if (format.showPageNumbers) {
      doc.setFont(pdfFont, 'bold');
      doc.text(`Page ${p} of ${totalPages}`, pageW - marginX, footerY, { align: 'right' });
    }
  }

  return doc;
}

export async function downloadExamPaperPdf(
  paper: ExamPaperData,
  business: BusinessProfile,
  options: GenerateExamPdfOptions = {}
): Promise<{ success: boolean; message?: string }> {
  const doc = await generateExamPaperPdf(paper, business, options);
  const safeBase = [paper.title, paper.className, paper.subject]
    .filter(Boolean)
    .join('_')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const filename = `${safeBase || 'Exam_Paper'}${options.includeMarkingKey ? '_WithKey' : ''}.pdf`;
  return saveJsPdf(doc, filename, paper.title);
}
