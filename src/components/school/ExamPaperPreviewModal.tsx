import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckSquare, Download, FileKey2, Loader2, Printer, X } from 'lucide-react';
import { BusinessProfile } from '../../types';
import {
  ASSESSMENT_MODE_LABELS,
  ExamPaperData,
  ExamPaperSize,
  INSTITUTION_TYPE_LABELS,
  computeExamTotalMarks,
  computeSectionMarks,
} from './schoolExamTypes';
import { graphToDataUrl } from './ExamGraphCreator';
import { downloadExamPaperPdf } from './schoolExamPdf';

interface ExamPaperPreviewModalProps {
  open: boolean;
  paper: ExamPaperData | null;
  business: BusinessProfile;
  onClose: () => void;
  showToast: (msg: string) => void;
}

const PAPER_MAX_WIDTH: Record<ExamPaperSize, string> = {
  a4: 'max-w-[794px]',
  letter: 'max-w-[816px]',
  legal: 'max-w-[816px]',
};

export const ExamPaperPreviewModal: React.FC<ExamPaperPreviewModalProps> = ({
  open,
  paper,
  business,
  onClose,
  showToast,
}) => {
  const [paperSize, setPaperSize] = useState<ExamPaperSize>(paper?.format.paperSize || 'a4');
  const [includeMarkingKey, setIncludeMarkingKey] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (paper) {
      setPaperSize(paper.format.paperSize || 'a4');
    }
  }, [paper]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.classList.remove('printing-exam-paper');
        document.getElementById('briivu-exam-page-style')?.remove();
      }
    };
  }, []);

  if (!open || !paper || typeof document === 'undefined') return null;

  const effectivePaper: ExamPaperData = {
    ...paper,
    format: {
      ...paper.format,
      paperSize,
    },
  };

  const format = effectivePaper.format;
  const totalMarks = computeExamTotalMarks(effectivePaper);
  const classLabel = [effectivePaper.className, effectivePaper.stream].filter(Boolean).join(' · ') || '—';
  const fontCls = format.fontStyle === 'serif' ? 'font-serif' : 'font-sans';
  const textSizeCls =
    format.fontSize === 'compact'
      ? 'text-[12px] leading-snug'
      : format.fontSize === 'large'
      ? 'text-[14.5px] leading-relaxed'
      : 'text-[13px] leading-normal';

  const borderCls =
    format.borderStyle === 'double'
      ? 'ring-1 ring-[#0E6A33] border-[3px] border-double border-[#0E6A33]'
      : format.borderStyle === 'subtle'
      ? 'border border-slate-300'
      : 'border border-transparent';

  const handlePrint = () => {
    document.body.classList.add('printing-exam-paper');
    let styleEl = document.getElementById('briivu-exam-page-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'briivu-exam-page-style';
      document.head.appendChild(styleEl);
    }
    const sizeCss = paperSize === 'letter' ? 'letter' : paperSize === 'legal' ? 'legal' : 'A4';
    styleEl.textContent = `@page { size: ${sizeCss}; margin: 12mm; }`;

    const cleanup = () => {
      document.body.classList.remove('printing-exam-paper');
      document.getElementById('briivu-exam-page-style')?.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const res = await downloadExamPaperPdf(effectivePaper, business, { includeMarkingKey });
      showToast(res.success ? 'Examination PDF downloaded.' : res.message || 'Could not export PDF.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF generation failed.');
    } finally {
      setDownloading(false);
    }
  };

  let runningNumber = 1;
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  return createPortal(
    <div
      className="exam-print-backdrop fixed inset-0 z-[96] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="exam-print-shell bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-auto">
        {/* Top Toolbar (Hidden on Print) */}
        <div className="print:hidden px-3.5 sm:px-5 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
              Paper Preview &amp; Export
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {effectivePaper.title} · {classLabel} · {effectivePaper.subject} ({totalMarks} Marks)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as ExamPaperSize)}
              aria-label="Paper Size"
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="letter">Letter (8.5 × 11 in)</option>
              <option value="legal">Legal (8.5 × 14 in)</option>
            </select>

            <button
              type="button"
              onClick={() => setIncludeMarkingKey((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                includeMarkingKey
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-[#0E6A33] text-[#0E6A33] dark:text-emerald-300'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <FileKey2 className="w-3.5 h-3.5" />
              <span>Marking Key</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadPdf()}
              className="px-3.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{downloading ? 'Building PDF...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close Preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Container */}
        <div className="exam-print-body p-3 sm:p-6 overflow-y-auto flex-1 bg-slate-200/75 dark:bg-slate-950/70">
          <div
            className={`exam-paper-sheet mx-auto ${PAPER_MAX_WIDTH[paperSize]} bg-white text-slate-900 shadow-lg rounded-md p-6 sm:p-10 ${borderCls} ${fontCls} ${textSizeCls} space-y-4`}
          >
            {/* Paper Header */}
            {format.headerStyle === 'modern' ? (
              <div className="rounded-lg border border-[#0E6A33] bg-emerald-50/70 p-4 flex items-center gap-4">
                {format.showLogo && business.logo && (
                  <img
                    src={business.logo}
                    alt={business.name}
                    className="w-16 h-16 object-contain rounded-md bg-white p-1 border border-emerald-200 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-base sm:text-lg font-black text-[#0E6A33] uppercase tracking-wide">
                    {business.name || 'Briivu School'}
                  </div>
                  {(business.address || business.phone || business.email) && (
                    <div className="text-[11px] text-slate-600">
                      {[business.address, business.phone, business.email].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  <div className="text-sm sm:text-base font-extrabold text-slate-900 uppercase mt-1">
                    {effectivePaper.title}
                  </div>
                </div>
              </div>
            ) : format.headerStyle === 'minimal' ? (
              <div className="border-b-2 border-slate-900 pb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {format.showLogo && business.logo && (
                    <img
                      src={business.logo}
                      alt={business.name}
                      className="w-12 h-12 object-contain shrink-0"
                    />
                  )}
                  <div>
                    <div className="text-base font-black uppercase text-slate-900">
                      {business.name || 'Briivu School'}
                    </div>
                    <div className="text-xs font-bold text-slate-700">{effectivePaper.title}</div>
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-600">
                  <div>{[effectivePaper.termName, effectivePaper.academicYear].filter(Boolean).join(' · ')}</div>
                  <div className="font-bold text-slate-900">{classLabel}</div>
                </div>
              </div>
            ) : (
              <div className="text-center border-b-2 border-slate-900 pb-3 space-y-1">
                {format.showLogo && business.logo && (
                  <img
                    src={business.logo}
                    alt={business.name}
                    className="w-14 h-14 object-contain mx-auto mb-1"
                  />
                )}
                <div className="text-lg sm:text-xl font-black uppercase tracking-wide text-slate-900">
                  {business.name || 'Briivu School'}
                </div>
                {(business.address || business.phone || business.email) && (
                  <div className="text-[11px] text-slate-600">
                    {[business.address, business.phone, business.email].filter(Boolean).join(' · ')}
                  </div>
                )}
                <div className="text-sm sm:text-base font-extrabold uppercase text-[#0E6A33] pt-0.5">
                  {effectivePaper.title}
                </div>
              </div>
            )}

            {/* Metadata Box */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 bg-slate-50 border border-slate-300 px-3.5 py-2.5 text-[11.5px]">
              <div>
                <span className="font-bold text-slate-500">SUBJECT: </span>
                <span className="font-extrabold text-slate-900">{effectivePaper.subject || '—'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500">CLASS / STREAM: </span>
                <span className="font-extrabold text-slate-900">{classLabel}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500">TERM / YEAR: </span>
                <span className="font-bold text-slate-900">
                  {[effectivePaper.termName, effectivePaper.academicYear].filter(Boolean).join(' · ') || '—'}
                </span>
              </div>
              <div>
                <span className="font-bold text-slate-500">DURATION: </span>
                <span className="font-bold text-slate-900">{effectivePaper.duration || '—'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500">EXAMINER: </span>
                <span className="font-bold text-slate-900">{effectivePaper.examinerName || '—'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500">TOTAL MARKS: </span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {totalMarks} Marks{effectivePaper.examDate ? `  ·  Date: ${effectivePaper.examDate}` : ''}
                </span>
              </div>
              {(effectivePaper.institutionType || effectivePaper.assessmentMode) && (
                <div>
                  <span className="font-bold text-slate-500">ASSESSMENT: </span>
                  <span className="font-bold text-slate-900">
                    {[
                      effectivePaper.institutionType ? INSTITUTION_TYPE_LABELS[effectivePaper.institutionType] : '',
                      effectivePaper.assessmentMode ? ASSESSMENT_MODE_LABELS[effectivePaper.assessmentMode] : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
              )}
              {(effectivePaper.department || effectivePaper.programme) && (
                <div>
                  <span className="font-bold text-slate-500">DEPT / PROGRAMME: </span>
                  <span className="font-bold text-slate-900">
                    {[effectivePaper.department, effectivePaper.programme].filter(Boolean).join(' · ')}
                  </span>
                </div>
              )}
            </div>

            {/* Candidate Info Box */}
            {format.showStudentInfoBox && (
              <div className="border border-slate-400 px-3.5 py-2.5 space-y-2 text-[11.5px]">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 flex items-end gap-2">
                    <span className="font-bold shrink-0">STUDENT NAME:</span>
                    <span className="flex-1 border-b border-slate-500 h-4" />
                  </div>
                  <div className="flex items-end gap-2">
                    <span className="font-bold shrink-0">ADM NO.:</span>
                    <span className="flex-1 border-b border-slate-500 h-4" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="flex items-end gap-2">
                    <span className="font-bold shrink-0">STREAM:</span>
                    <span className="flex-1 border-b border-slate-500 h-4" />
                  </div>
                  <div className="flex items-end gap-2">
                    <span className="font-bold shrink-0">DATE:</span>
                    <span className="flex-1 border-b border-slate-500 h-4" />
                  </div>
                  <div className="flex items-end gap-2">
                    <span className="font-bold shrink-0">SCORE:</span>
                    <span className="flex-1 border-b border-slate-500 h-4" />
                  </div>
                </div>
              </div>
            )}

            {/* General Instructions */}
            {effectivePaper.instructions.trim() && (
              <div className="bg-slate-50 border border-slate-300 px-3.5 py-2.5 text-[12px]">
                <div className="font-extrabold uppercase text-[11px] tracking-wide text-slate-800 mb-1">
                  Instructions to Candidates:
                </div>
                <p className="whitespace-pre-line text-slate-700">{effectivePaper.instructions.trim()}</p>
              </div>
            )}

            {/* Sections & Questions */}
            <div className="space-y-5 pt-1">
              {effectivePaper.sections.map((section) => {
                const secMarks = computeSectionMarks(section);
                return (
                  <div key={section.id} className="space-y-3">
                    <div className="bg-slate-100 border-l-4 border-[#0E6A33] px-3 py-1.5 flex items-center justify-between gap-2">
                      <span className="font-black uppercase tracking-wide text-slate-900">
                        {section.title}
                      </span>
                      {format.showMarksPerQuestion && secMarks > 0 && (
                        <span className="text-xs font-extrabold text-[#0E6A33] tabular-nums">
                          [{secMarks} Marks]
                        </span>
                      )}
                    </div>

                    {section.instructions?.trim() && (
                      <p className="italic text-[12px] text-slate-600 px-1 whitespace-pre-line">
                        {section.instructions.trim()}
                      </p>
                    )}

                    <div className="space-y-4">
                      {section.questions.map((q) => {
                        const qNo = runningNumber++;
                        const twoColMcq =
                          q.type === 'mcq' &&
                          Array.isArray(q.options) &&
                          q.options.every((o) => o.length <= 28) &&
                          q.options.length <= 6;

                        return (
                          <div key={q.id} className="exam-question-block space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                <span className="font-bold shrink-0 tabular-nums">{qNo}.</span>
                                <span className="whitespace-pre-line min-w-0 flex-1">
                                  {q.prompt || '(Question text)'}
                                </span>
                              </div>
                              {format.showMarksPerQuestion && q.marks > 0 && (
                                <span className="text-[11.5px] font-bold text-slate-600 shrink-0 tabular-nums">
                                  [{q.marks} {q.marks === 1 ? 'mk' : 'mks'}]
                                </span>
                              )}
                            </div>

                            {/* Formula */}
                            {q.mathFormula?.trim() && (
                              <div
                                className={`ml-6 px-3 py-2 rounded border border-slate-300 bg-slate-50 font-semibold whitespace-pre-line font-mono ${
                                  q.mathFormulaSize === 'lg'
                                    ? 'text-[15.5px]'
                                    : q.mathFormulaSize === 'sm'
                                    ? 'text-[11px]'
                                    : 'text-[13px]'
                                }`}
                              >
                                {q.mathFormula.trim()}
                              </div>
                            )}

                            {/* Diagram / Image */}
                            {q.imageDataUrl && (
                              <div className="ml-6 space-y-1">
                                <img
                                  src={q.imageDataUrl}
                                  alt={q.imageCaption || `Question ${qNo} figure`}
                                  className="max-h-64 max-w-full object-contain border border-slate-200 rounded p-1 bg-white"
                                  style={q.imageWidthPct ? { width: `${q.imageWidthPct}%` } : undefined}
                                />
                                {q.imageCaption?.trim() && (
                                  <p className="text-[11px] italic text-slate-500">{q.imageCaption.trim()}</p>
                                )}
                              </div>
                            )}

                            {/* Generated Graph */}
                            {q.graph && (
                              <div className="ml-6">
                                <img
                                  src={graphToDataUrl(q.graph)}
                                  alt={q.graph.title || `Question ${qNo} graph`}
                                  className="max-h-64 max-w-full object-contain border border-slate-200 rounded p-1 bg-white"
                                />
                              </div>
                            )}

                            {/* Table (supports text + inline pictures/diagrams per cell) */}
                            {q.table && q.table.headers.length > 0 && (
                              <div className="ml-6 overflow-x-auto">
                                <table className="w-full border-collapse text-[12px]">
                                  <thead>
                                    <tr className="bg-slate-100">
                                      {q.table.headers.map((h, ci) => (
                                        <th
                                          key={ci}
                                          className="border border-slate-400 px-2.5 py-1.5 text-left font-bold"
                                        >
                                          {h}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {q.table.rows.map((row, ri) => (
                                      <tr key={ri}>
                                        {row.map((cell, ci) => {
                                          const rich = q.table?.richCells?.[`${ri}_${ci}`];
                                          return (
                                            <td key={ci} className="border border-slate-300 px-2.5 py-1.5 align-top">
                                              {cell && <div>{cell}</div>}
                                              {rich?.imageDataUrl && (
                                                <img
                                                  src={rich.imageDataUrl}
                                                  alt=""
                                                  className="max-h-20 max-w-full object-contain mt-1 bg-white"
                                                />
                                              )}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* MCQ Options */}
                            {q.type === 'mcq' && q.options && q.options.length > 0 && (
                              <div
                                className={`ml-6 ${
                                  twoColMcq ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1' : 'space-y-1'
                                }`}
                              >
                                {q.options.map((opt, idx) => (
                                  <div key={idx} className="flex items-start gap-2">
                                    <span className="font-bold shrink-0">{letters[idx] || idx + 1}.</span>
                                    <span>{opt}</span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* True / False */}
                            {q.type === 'true_false' && (
                              <div className="ml-6 flex items-center gap-8 text-[12.5px]">
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="w-3.5 h-3.5 border border-slate-500 inline-block" />
                                  True
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="w-3.5 h-3.5 border border-slate-500 inline-block" />
                                  False
                                </span>
                              </div>
                            )}

                            {/* Matching */}
                            {q.type === 'matching' && q.matchingPairs && q.matchingPairs.length > 0 && (
                              <div className="ml-6">
                                <table className="w-full border-collapse text-[12px]">
                                  <thead>
                                    <tr className="bg-slate-100">
                                      <th className="border border-slate-400 px-2.5 py-1 text-left w-1/2">
                                        Column A
                                      </th>
                                      <th className="border border-slate-400 px-2.5 py-1 text-left w-1/2">
                                        Column B
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {q.matchingPairs.map((pair, idx) => (
                                      <tr key={idx}>
                                        <td className="border border-slate-300 px-2.5 py-1.5">
                                          {idx + 1}. {pair.left}{' '}
                                          <span className="text-slate-500">(____)</span>
                                        </td>
                                        <td className="border border-slate-300 px-2.5 py-1.5">
                                          {letters[idx] || idx + 1}. {pair.right}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* Answer Writing Lines */}
                            {format.showAnswerSpaces && q.answerLines > 0 && (
                              <div className="ml-6 pt-1 space-y-5">
                                {Array.from({ length: q.answerLines }).map((_, lineIdx) => (
                                  <div key={lineIdx} className="border-b border-slate-300 h-4" />
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Practical / Competency Rubric (when configured) */}
            {Array.isArray(effectivePaper.practicalRubric) && effectivePaper.practicalRubric.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-slate-300">
                <div className="font-black uppercase text-xs text-[#0E6A33]">
                  Practical / Competency Assessment Rubric
                </div>
                <table className="w-full border-collapse text-[11.5px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-400 px-2.5 py-1 text-left">Assessment Criterion</th>
                      <th className="border border-slate-400 px-2.5 py-1 text-left">Performance Levels</th>
                      <th className="border border-slate-400 px-2.5 py-1 text-center w-20">Max Marks</th>
                      <th className="border border-slate-400 px-2.5 py-1 text-center w-20">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {effectivePaper.practicalRubric.map((row) => (
                      <tr key={row.id}>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">{row.criterion}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-slate-600">{row.levels || '—'}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-center font-bold">{row.maxMarks}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5" />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="text-center font-bold text-xs text-slate-600 pt-4">
              *** END OF EXAMINATION ***
            </div>

            {/* Paper Footer */}
            {(format.footerText?.trim() || format.showPageNumbers) && (
              <div className="border-t border-slate-300 pt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>{format.footerText?.trim() || ''}</span>
                {format.showPageNumbers && <span className="font-bold">Page Numbers Included in PDF</span>}
              </div>
            )}

            {/* Optional Teacher Marking Scheme */}
            {includeMarkingKey && (
              <div className="exam-page-break border-t-2 border-dashed border-[#0E6A33] pt-5 mt-6 space-y-3">
                <div className="flex items-center gap-2 text-[#0E6A33]">
                  <CheckSquare className="w-4 h-4" />
                  <h4 className="font-black uppercase text-sm">
                    Teacher Marking Scheme &amp; Answer Key
                  </h4>
                </div>
                {(() => {
                  let kNo = 1;
                  return effectivePaper.sections.map((sec) => (
                    <div key={sec.id} className="space-y-1.5">
                      <div className="font-bold text-xs uppercase text-slate-700">{sec.title}</div>
                      {sec.questions.map((q) => {
                        const num = kNo++;
                        const ans =
                          q.type === 'matching' && q.matchingPairs?.length
                            ? q.matchingPairs.map((p, i) => `${i + 1}→${p.left} = ${p.right}`).join('; ')
                            : q.correctAnswer?.trim() || q.markingNotes?.trim() || 'Discretionary marking';
                        return (
                          <div key={q.id} className="text-xs text-slate-800 pl-2">
                            <strong>Q{num}</strong> ({q.marks} mks): {ans}
                            {q.markingNotes && q.correctAnswer ? ` — Note: ${q.markingNotes}` : ''}
                          </div>
                        );
                      })}
                    </div>
                  ));
                })()}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
