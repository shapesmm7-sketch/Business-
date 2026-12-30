import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  Image as ImageIcon,
  PenTool,
  Plus,
  Sigma,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  DiagramLabelMode,
  ExamDrawingData,
  ExamGraphData,
  ExamMatchingPair,
  ExamQuestion,
  ExamQuestionType,
  ExamTableCellContent,
  ExamTableData,
  QUESTION_TYPE_LABELS,
  QuestionDifficulty,
  defaultAnswerLinesForType,
  makeExamLocalId,
} from './schoolExamTypes';
import { ExamDiagramStudioModal } from './ExamDiagramStudioModal';
import { ExamGraphCreator, createDefaultGraph } from './ExamGraphCreator';
import { ExamMathBuilder } from './ExamMathBuilder';
import {
  SchoolModal,
  schoolInputCls,
  schoolLabelCls,
  schoolPrimaryBtnCls,
  schoolSecondaryBtnCls,
} from './SchoolUi';

interface ExamQuestionEditorModalProps {
  open: boolean;
  initialQuestion?: ExamQuestion | null;
  bankMode?: boolean;
  initialSubject?: string;
  initialClassName?: string;
  initialTopic?: string;
  initialDifficulty?: QuestionDifficulty;
  subjects?: string[];
  classes?: string[];
  onClose: () => void;
  onSave: (payload: {
    question: ExamQuestion;
    alsoSaveToBank?: boolean;
    bankSubject?: string;
    bankClassName?: string;
    bankTopic?: string;
    bankDifficulty?: QuestionDifficulty;
  }) => void;
  showToast: (msg: string) => void;
}

export const ExamQuestionEditorModal: React.FC<ExamQuestionEditorModalProps> = ({
  open,
  initialQuestion,
  bankMode = false,
  initialSubject = '',
  initialClassName = '',
  initialTopic = '',
  initialDifficulty = 'Medium',
  subjects = [],
  classes = [],
  onClose,
  onSave,
  showToast,
}) => {
  const [type, setType] = useState<ExamQuestionType>('short_answer');
  const [prompt, setPrompt] = useState('');
  const [marks, setMarks] = useState('2');
  const [answerLines, setAnswerLines] = useState('3');
  const [options, setOptions] = useState<string[]>(['', '', '', '']);
  const [correctAnswer, setCorrectAnswer] = useState('');
  const [matchingPairs, setMatchingPairs] = useState<ExamMatchingPair[]>([
    { left: '', right: '' },
    { left: '', right: '' },
    { left: '', right: '' },
  ]);

  // Math & Formula state
  const [mathFormula, setMathFormula] = useState('');
  const [mathFormulaSize, setMathFormulaSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [showMathBar, setShowMathBar] = useState(false);
  const [mathTarget, setMathTarget] = useState<'prompt' | 'formula' | 'answer'>('prompt');

  // Image / Drawing / Graph / Table state
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [imageCaption, setImageCaption] = useState('');
  const [imageWidthPct, setImageWidthPct] = useState<number>(65);
  const [imageSourceId, setImageSourceId] = useState<string | undefined>(undefined);
  const [imageLabelMode, setImageLabelMode] = useState<DiagramLabelMode | undefined>(undefined);
  const [drawingData, setDrawingData] = useState<ExamDrawingData | undefined>(undefined);
  const [graph, setGraph] = useState<ExamGraphData | undefined>(undefined);
  const [table, setTable] = useState<ExamTableData | undefined>(undefined);
  const [markingNotes, setMarkingNotes] = useState('');

  // Diagram studio modal state (shared for question diagram AND individual table cells)
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<'library' | 'upload' | 'draw' | 'shapes'>('library');
  const [studioCellTarget, setStudioCellTarget] = useState<string | null>(null);

  // Bank classification fields
  const [alsoSaveToBank, setAlsoSaveToBank] = useState(false);
  const [bankSubject, setBankSubject] = useState(initialSubject);
  const [bankClassName, setBankClassName] = useState(initialClassName);
  const [topic, setTopic] = useState(initialTopic);
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>(initialDifficulty);

  useEffect(() => {
    if (!open) return;
    if (initialQuestion) {
      setType(initialQuestion.type);
      setPrompt(initialQuestion.prompt || '');
      setMarks(String(initialQuestion.marks ?? 2));
      setAnswerLines(String(initialQuestion.answerLines ?? defaultAnswerLinesForType(initialQuestion.type)));
      setOptions(
        initialQuestion.options && initialQuestion.options.length > 0
          ? initialQuestion.options
          : ['', '', '', '']
      );
      setCorrectAnswer(initialQuestion.correctAnswer || '');
      setMatchingPairs(
        initialQuestion.matchingPairs && initialQuestion.matchingPairs.length > 0
          ? initialQuestion.matchingPairs
          : [
              { left: '', right: '' },
              { left: '', right: '' },
              { left: '', right: '' },
            ]
      );
      setMathFormula(initialQuestion.mathFormula || '');
      setMathFormulaSize(initialQuestion.mathFormulaSize || 'md');
      setShowMathBar(initialQuestion.type === 'math' || Boolean(initialQuestion.mathFormula));
      setImageDataUrl(initialQuestion.imageDataUrl);
      setImageCaption(initialQuestion.imageCaption || '');
      setImageWidthPct(initialQuestion.imageWidthPct || 65);
      setImageSourceId(initialQuestion.imageSourceId);
      setImageLabelMode(initialQuestion.imageLabelMode);
      setDrawingData(initialQuestion.drawingData ? JSON.parse(JSON.stringify(initialQuestion.drawingData)) : undefined);
      setGraph(initialQuestion.graph ? JSON.parse(JSON.stringify(initialQuestion.graph)) : undefined);
      setTable(initialQuestion.table ? JSON.parse(JSON.stringify(initialQuestion.table)) : undefined);
      setMarkingNotes(initialQuestion.markingNotes || '');
      setTopic(initialQuestion.topic || initialTopic || '');
      setDifficulty(initialQuestion.difficulty || initialDifficulty || 'Medium');
    } else {
      setType('mcq');
      setPrompt('');
      setMarks('1');
      setAnswerLines('0');
      setOptions(['', '', '', '']);
      setCorrectAnswer('');
      setMatchingPairs([
        { left: '', right: '' },
        { left: '', right: '' },
        { left: '', right: '' },
      ]);
      setMathFormula('');
      setMathFormulaSize('md');
      setShowMathBar(false);
      setImageDataUrl(undefined);
      setImageCaption('');
      setImageWidthPct(65);
      setImageSourceId(undefined);
      setImageLabelMode(undefined);
      setDrawingData(undefined);
      setGraph(undefined);
      setTable(undefined);
      setMarkingNotes('');
      setTopic(initialTopic || '');
      setDifficulty(initialDifficulty || 'Medium');
    }
    setAlsoSaveToBank(false);
    setBankSubject(initialSubject || subjects[0] || '');
    setBankClassName(initialClassName || classes[0] || '');
    setStudioOpen(false);
    setStudioCellTarget(null);
  }, [open, initialQuestion, initialSubject, initialClassName, initialTopic, initialDifficulty]);

  const handleTypeChange = (nextType: ExamQuestionType) => {
    setType(nextType);
    if (!initialQuestion) {
      setAnswerLines(String(defaultAnswerLinesForType(nextType)));
      setMarks(
        nextType === 'essay'
          ? '10'
          : nextType === 'math' || nextType === 'matching'
          ? '4'
          : nextType === 'short_answer'
          ? '2'
          : '1'
      );
    }
    if (nextType === 'math') {
      setShowMathBar(true);
      setMathTarget('formula');
    }
    if (nextType === 'true_false' && correctAnswer !== 'True' && correctAnswer !== 'False') {
      setCorrectAnswer('True');
    }
  };

  const insertSymbol = (symbol: string) => {
    if (mathTarget === 'formula') {
      setMathFormula((prev) => `${prev}${symbol}`);
    } else if (mathTarget === 'answer') {
      setCorrectAnswer((prev) => `${prev}${symbol}`);
    } else {
      setPrompt((prev) => `${prev}${symbol}`);
    }
  };

  const openQuestionDiagramStudio = (initialTab: 'library' | 'upload' | 'draw' | 'shapes' = 'library') => {
    setStudioCellTarget(null);
    setStudioTab(initialTab);
    setStudioOpen(true);
  };

  const openTableCellStudio = (rowIdx: number, colIdx: number) => {
    setStudioCellTarget(`${rowIdx}_${colIdx}`);
    setStudioTab('library');
    setStudioOpen(true);
  };

  const handleStudioInsert = (payload: {
    imageDataUrl: string;
    caption?: string;
    drawingData?: ExamDrawingData;
    imageSourceId?: string;
    imageLabelMode?: DiagramLabelMode;
  }) => {
    if (studioCellTarget && table) {
      const richCells = { ...(table.richCells || {}) };
      const existing = richCells[studioCellTarget] || {};
      richCells[studioCellTarget] = {
        ...existing,
        imageDataUrl: payload.imageDataUrl,
        drawingData: payload.drawingData,
        imageWidthPct: existing.imageWidthPct || 90,
      };
      setTable({ ...table, richCells });
      setStudioCellTarget(null);
      return;
    }
    setImageDataUrl(payload.imageDataUrl);
    if (payload.caption !== undefined) setImageCaption(payload.caption);
    setDrawingData(payload.drawingData);
    setImageSourceId(payload.imageSourceId);
    setImageLabelMode(payload.imageLabelMode);
  };

  const clearCellImage = (cellKey: string) => {
    if (!table?.richCells) return;
    const richCells = { ...table.richCells };
    delete richCells[cellKey];
    setTable({ ...table, richCells: Object.keys(richCells).length > 0 ? richCells : undefined });
  };

  const enableTable = () => {
    if (table) {
      setTable(undefined);
      return;
    }
    setTable({
      headers: ['Item', 'Value 1', 'Value 2'],
      rows: [
        ['', '', ''],
        ['', '', ''],
      ],
    });
  };

  const updateTableHeader = (colIdx: number, val: string) => {
    if (!table) return;
    const headers = [...table.headers];
    headers[colIdx] = val;
    setTable({ ...table, headers });
  };

  const updateTableCell = (rowIdx: number, colIdx: number, val: string) => {
    if (!table) return;
    const rows = table.rows.map((r, ri) =>
      ri === rowIdx ? r.map((c, ci) => (ci === colIdx ? val : c)) : r
    );
    setTable({ ...table, rows });
  };

  const addTableRow = () => {
    if (!table) return;
    setTable({
      ...table,
      rows: [...table.rows, Array(table.headers.length).fill('')],
    });
  };

  const addTableCol = () => {
    if (!table || table.headers.length >= 7) return;
    setTable({
      headers: [...table.headers, `Col ${table.headers.length + 1}`],
      rows: table.rows.map((r) => [...r, '']),
      richCells: table.richCells,
    });
  };

  const removeTableRow = (rowIdx: number) => {
    if (!table || table.rows.length <= 1) return;
    const richCells: Record<string, ExamTableCellContent> = {};
    if (table.richCells) {
      for (const [k, v] of Object.entries(table.richCells)) {
        const [rStr, cStr] = k.split('_');
        const r = Number(rStr);
        if (r === rowIdx) continue;
        richCells[`${r > rowIdx ? r - 1 : r}_${cStr}`] = v;
      }
    }
    setTable({
      ...table,
      rows: table.rows.filter((_, idx) => idx !== rowIdx),
      richCells: Object.keys(richCells).length > 0 ? richCells : undefined,
    });
  };

  const removeTableCol = (colIdx: number) => {
    if (!table || table.headers.length <= 2) return;
    const richCells: Record<string, ExamTableCellContent> = {};
    if (table.richCells) {
      for (const [k, v] of Object.entries(table.richCells)) {
        const [rStr, cStr] = k.split('_');
        const c = Number(cStr);
        if (c === colIdx) continue;
        richCells[`${rStr}_${c > colIdx ? c - 1 : c}`] = v;
      }
    }
    setTable({
      headers: table.headers.filter((_, idx) => idx !== colIdx),
      rows: table.rows.map((r) => r.filter((_, idx) => idx !== colIdx)),
      richCells: Object.keys(richCells).length > 0 ? richCells : undefined,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() && !mathFormula.trim() && !imageDataUrl && !graph) {
      showToast('Enter a question prompt, formula, picture, or graph.');
      return;
    }

    const cleanMarks = Math.max(0, Number(marks) || 0);
    const cleanLines = Math.max(0, Math.min(35, Number(answerLines) || 0));
    const cleanOptions =
      type === 'mcq' ? options.map((o) => o.trim()).filter(Boolean) : undefined;

    if (type === 'mcq' && (!cleanOptions || cleanOptions.length < 2)) {
      showToast('Add at least 2 answer choices for a multiple-choice question.');
      return;
    }

    const cleanPairs =
      type === 'matching'
        ? matchingPairs.filter((p) => p.left.trim() || p.right.trim())
        : undefined;

    if (type === 'matching' && (!cleanPairs || cleanPairs.length < 2)) {
      showToast('Add at least 2 matching pairs.');
      return;
    }

    const builtQuestion: ExamQuestion = {
      id: initialQuestion?.id || makeExamLocalId('q'),
      type,
      prompt: prompt.trim(),
      marks: cleanMarks,
      answerLines: cleanLines,
      options: cleanOptions,
      correctAnswer: correctAnswer.trim() || undefined,
      matchingPairs: cleanPairs,
      mathFormula: mathFormula.trim() || undefined,
      mathFormulaSize,
      imageDataUrl,
      imageCaption: imageCaption.trim() || undefined,
      imageWidthPct: imageDataUrl ? imageWidthPct : undefined,
      imageSourceId: imageDataUrl ? imageSourceId : undefined,
      imageLabelMode: imageDataUrl ? imageLabelMode : undefined,
      drawingData: imageDataUrl ? drawingData : undefined,
      graph,
      table: table && table.headers.some((h) => h.trim()) ? table : undefined,
      topic: topic.trim() || undefined,
      difficulty,
      markingNotes: markingNotes.trim() || undefined,
    };

    onSave({
      question: builtQuestion,
      alsoSaveToBank: bankMode ? true : alsoSaveToBank,
      bankSubject: bankSubject.trim() || undefined,
      bankClassName: bankClassName.trim() || undefined,
      bankTopic: topic.trim() || undefined,
      bankDifficulty: difficulty,
    });
  };

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const activeCellRich = studioCellTarget ? table?.richCells?.[studioCellTarget] : undefined;

  return (
    <>
      <SchoolModal
        open={open}
        title={
          initialQuestion
            ? bankMode
              ? 'Edit Bank Question'
              : 'Edit Question'
            : bankMode
            ? 'Add to Question Bank'
            : 'Add Exam Question'
        }
        subtitle="Type your question, then optionally add pictures, diagrams, tables, graphs, or math symbols"
        maxWidthClass="max-w-2xl"
        onClose={onClose}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Question Type + Marks + Answer Space */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Question Type</label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as ExamQuestionType)}
                className={schoolInputCls}
              >
                {(Object.keys(QUESTION_TYPE_LABELS) as ExamQuestionType[]).map((qt) => (
                  <option key={qt} value={qt}>
                    {QUESTION_TYPE_LABELS[qt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Marks</label>
              <input
                type="number"
                min={0}
                max={200}
                step={0.5}
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Answer Lines (Print)</label>
              <input
                type="number"
                min={0}
                max={35}
                value={answerLines}
                onChange={(e) => setAnswerLines(e.target.value)}
                className={schoolInputCls}
              />
            </div>
          </div>

          {/* Prompt + Quick Helpers */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                Question Text *
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {type === 'fill_blank' && (
                  <button
                    type="button"
                    onClick={() => setPrompt((p) => `${p}${p.endsWith(' ') || !p ? '' : ' '}__________ `)}
                    className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-emerald-50 cursor-pointer"
                  >
                    + Insert Blank
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowMathBar((v) => !v);
                    setMathTarget('prompt');
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    showMathBar
                      ? 'bg-[#0E6A33] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Sigma className="w-3 h-3" />
                  <span>Math Symbols</span>
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={prompt}
              onFocus={() => setMathTarget('prompt')}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                type === 'fill_blank'
                  ? 'e.g. The capital city of Uganda is __________.'
                  : type === 'math'
                  ? 'e.g. Solve for x in the equation below:'
                  : 'Type the question clearly...'
              }
              className={schoolInputCls}
            />
          </div>

          {/* Upgraded Math Symbols & Visual Equation Builder */}
          {(showMathBar || type === 'math' || mathFormula.trim()) && (
            <ExamMathBuilder
              targetLabel={
                mathTarget === 'formula'
                  ? 'Formula Box'
                  : mathTarget === 'answer'
                  ? 'Expected Answer'
                  : 'Question Text'
              }
              mathFormula={mathFormula}
              mathFormulaSize={mathFormulaSize}
              onChangeFormula={setMathFormula}
              onChangeFormulaSize={setMathFormulaSize}
              onFocusFormula={() => setMathTarget('formula')}
              onInsertSymbol={insertSymbol}
            />
          )}

          {/* Type-specific fields */}
          {type === 'mcq' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                  Multiple Choice Options
                </span>
                {options.length < 6 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => [...prev, ''])}
                    className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Option
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {options.map((opt, idx) => {
                  const letter = letters[idx] || String(idx + 1);
                  const isCorrect = correctAnswer === letter;
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <button
                        type="button"
                        title="Mark as correct option"
                        onClick={() => setCorrectAnswer(letter)}
                        className={`w-7 h-7 rounded-lg text-xs font-black shrink-0 border flex items-center justify-center cursor-pointer ${
                          isCorrect
                            ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {letter}
                      </button>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) =>
                          setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                        }
                        placeholder={`Option ${letter}`}
                        className={schoolInputCls}
                      />
                      {options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-400">
                Tap an option letter (A–F) to mark the correct answer for the Teacher Marking Key.
              </p>
            </div>
          )}

          {type === 'true_false' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Correct Answer (for Marking Key)
              </span>
              <div className="flex gap-2">
                {(['True', 'False'] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setCorrectAnswer(choice)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1 cursor-pointer ${
                      correctAnswer === choice
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {correctAnswer === choice && <Check className="w-3 h-3" />}
                    {choice}
                  </button>
                ))}
              </div>
            </div>
          )}

          {type === 'matching' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                  Matching Pairs (Column A ↔ Column B)
                </span>
                <button
                  type="button"
                  onClick={() => setMatchingPairs((prev) => [...prev, { left: '', right: '' }])}
                  className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Row
                </button>
              </div>
              <div className="space-y-1.5">
                {matchingPairs.map((pair, idx) => (
                  <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                    <input
                      type="text"
                      value={pair.left}
                      onChange={(e) =>
                        setMatchingPairs((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, left: e.target.value } : p))
                        )
                      }
                      placeholder={`Item ${idx + 1}`}
                      className={schoolInputCls}
                    />
                    <input
                      type="text"
                      value={pair.right}
                      onChange={(e) =>
                        setMatchingPairs((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, right: e.target.value } : p))
                        )
                      }
                      placeholder={`Match ${letters[idx] || idx + 1}`}
                      className={schoolInputCls}
                    />
                    {matchingPairs.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setMatchingPairs((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Clean Attachment Buttons: Picture/Diagram, Table, Graph */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openQuestionDiagramStudio('library')}
              className={schoolSecondaryBtnCls}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{imageDataUrl ? 'Change Diagram / Image' : 'Add Diagram / Image'}</span>
            </button>

            <button type="button" onClick={enableTable} className={schoolSecondaryBtnCls}>
              <Table2 className="w-3.5 h-3.5" />
              <span>{table ? 'Remove Table' : 'Add Data Table'}</span>
            </button>

            <button
              type="button"
              onClick={() => setGraph((g) => (g ? undefined : createDefaultGraph('bar')))}
              className={schoolSecondaryBtnCls}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{graph ? 'Remove Graph' : 'Add Graph'}</span>
            </button>
          </div>

          {/* Attached Diagram / Image Preview + Quick Actions */}
          {imageDataUrl && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <img
                  src={imageDataUrl}
                  alt="Question diagram"
                  className="max-h-44 rounded-xl border border-slate-200 bg-white object-contain p-1"
                  style={{ width: `${imageWidthPct}%`, maxWidth: '100%' }}
                />
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openQuestionDiagramStudio('draw')}
                    className="px-2 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <PenTool className="w-3 h-3" /> Edit / Annotate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImageDataUrl(undefined);
                      setImageCaption('');
                      setDrawingData(undefined);
                      setImageSourceId(undefined);
                      setImageLabelMode(undefined);
                    }}
                    className="px-2 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 text-[10.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Remove
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                <span className="font-bold text-slate-500">Print Size:</span>
                {[
                  { label: 'Small', pct: 40 },
                  { label: 'Medium', pct: 65 },
                  { label: 'Large', pct: 95 },
                ].map((sz) => (
                  <button
                    key={sz.pct}
                    type="button"
                    onClick={() => setImageWidthPct(sz.pct)}
                    className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                      imageWidthPct === sz.pct
                        ? 'bg-[#0E6A33] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={imageCaption}
                onChange={(e) => setImageCaption(e.target.value)}
                placeholder="Optional figure caption (e.g. Fig 1.1: Circuit Diagram)"
                className={schoolInputCls}
              />
            </div>
          )}

          {/* Graph Creator (only shown when added) */}
          {graph && (
            <ExamGraphCreator
              graph={graph}
              onChange={setGraph}
              onRemove={() => setGraph(undefined)}
            />
          )}

          {/* Upgraded Embedded Table (text + optional picture/shape/diagram per cell) */}
          {table && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                  Embedded Question Table
                </span>
                <div className="flex gap-1.5">
                  <button type="button" onClick={addTableRow} className={schoolSecondaryBtnCls}>
                    + Row
                  </button>
                  {table.headers.length < 7 && (
                    <button type="button" onClick={addTableCol} className={schoolSecondaryBtnCls}>
                      + Column
                    </button>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      {table.headers.map((h, ci) => (
                        <th key={ci} className="p-1 min-w-[110px]">
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={h}
                              onChange={(e) => updateTableHeader(ci, e.target.value)}
                              placeholder={`Header ${ci + 1}`}
                              className={`${schoolInputCls} font-bold`}
                            />
                            {table.headers.length > 2 && (
                              <button
                                type="button"
                                onClick={() => removeTableCol(ci)}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </th>
                      ))}
                      <th className="w-6" />
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => {
                          const cellKey = `${ri}_${ci}`;
                          const rich = table.richCells?.[cellKey];
                          return (
                            <td key={ci} className="p-1 align-top">
                              <div className="space-y-1">
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={cell}
                                    onChange={(e) => updateTableCell(ri, ci, e.target.value)}
                                    placeholder="Cell text"
                                    className={schoolInputCls}
                                  />
                                  <button
                                    type="button"
                                    title="Insert picture, shape, or diagram into this cell"
                                    onClick={() => openTableCellStudio(ri, ci)}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0E6A33] hover:border-[#0E6A33] shrink-0 cursor-pointer"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                {rich?.imageDataUrl && (
                                  <div className="relative rounded-lg border border-slate-200 bg-white p-1 flex items-center justify-between gap-1">
                                    <img
                                      src={rich.imageDataUrl}
                                      alt="Table cell diagram"
                                      className="h-10 max-w-full object-contain"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => clearCellImage(cellKey)}
                                      className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                                      title="Remove cell picture"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          );
                        })}
                        <td className="p-1 text-center align-top">
                          {table.rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeTableRow(ri)}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer mt-2"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[10px] text-slate-400">
                Tap the picture icon inside any table cell to insert an illustration, drawing, or shape directly inside that cell.
              </p>
            </div>
          )}

          {/* Answer Key / Topic / Difficulty */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {type !== 'mcq' && type !== 'true_false' && (
              <div>
                <label className={schoolLabelCls}>Expected Answer (Marking Key)</label>
                <input
                  type="text"
                  value={correctAnswer}
                  onFocus={() => setMathTarget('answer')}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  placeholder="Expected answer for marking scheme"
                  className={schoolInputCls}
                />
              </div>
            )}
            <div>
              <label className={schoolLabelCls}>Topic / Unit</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Algebra, Photosynthesis, Grammar"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Difficulty Level</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
                className={schoolInputCls}
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Marking Notes (Optional)</label>
              <input
                type="text"
                value={markingNotes}
                onChange={(e) => setMarkingNotes(e.target.value)}
                placeholder="e.g. 1 mk method, 1 mk accuracy"
                className={schoolInputCls}
              />
            </div>
          </div>

          {(bankMode || !initialQuestion) && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/40">
              {!bankMode && (
                <label className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoSaveToBank}
                    onChange={(e) => setAlsoSaveToBank(e.target.checked)}
                    className="rounded accent-[#0E6A33]"
                  />
                  <span>Also save a reusable copy to the Question Bank</span>
                </label>
              )}
              {(bankMode || alsoSaveToBank) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className={schoolLabelCls}>Subject</label>
                    <select
                      value={bankSubject}
                      onChange={(e) => setBankSubject(e.target.value)}
                      className={schoolInputCls}
                    >
                      <option value="">
                        {subjects.length === 0 ? 'Create subjects on Home first...' : 'Select subject...'}
                      </option>
                      {bankSubject && !subjects.some((s) => s.toLowerCase() === bankSubject.toLowerCase()) && (
                        <option value={bankSubject}>{bankSubject} (Legacy)</option>
                      )}
                      {subjects.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={schoolLabelCls}>Class</label>
                    <select
                      value={bankClassName}
                      onChange={(e) => setBankClassName(e.target.value)}
                      className={schoolInputCls}
                    >
                      <option value="All Classes">All Classes</option>
                      {bankClassName &&
                        bankClassName !== 'All Classes' &&
                        !classes.some((c) => c.toLowerCase() === bankClassName.toLowerCase()) && (
                          <option value={bankClassName}>{bankClassName} (Legacy)</option>
                        )}
                      {classes.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              {initialQuestion ? 'Save Changes' : bankMode ? 'Save to Question Bank' : 'Add Question'}
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* 4-Tab Diagram / Image / Drawing / Shapes Studio */}
      <ExamDiagramStudioModal
        open={studioOpen}
        initialTab={studioTab}
        title={studioCellTarget ? 'Insert Picture into Table Cell' : 'Add Picture or Diagram'}
        className={bankClassName || initialClassName}
        subject={bankSubject || initialSubject}
        initialImageDataUrl={studioCellTarget ? activeCellRich?.imageDataUrl : imageDataUrl}
        initialCaption={studioCellTarget ? '' : imageCaption}
        initialDrawingData={studioCellTarget ? activeCellRich?.drawingData : drawingData}
        initialSourceId={studioCellTarget ? undefined : imageSourceId}
        initialLabelMode={studioCellTarget ? 'unlabelled' : imageLabelMode || 'unlabelled'}
        onClose={() => {
          setStudioOpen(false);
          setStudioCellTarget(null);
        }}
        onInsert={handleStudioInsert}
        showToast={showToast}
      />
    </>
  );
};
