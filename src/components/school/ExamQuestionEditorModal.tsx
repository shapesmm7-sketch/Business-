import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Plus,
  Sigma,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { compressImageFile } from '../../utils/imageCompressor';
import {
  ExamMatchingPair,
  ExamQuestion,
  ExamQuestionType,
  ExamTableData,
  MATH_SYMBOLS,
  QUESTION_TYPE_LABELS,
  QuestionDifficulty,
  defaultAnswerLinesForType,
  makeExamLocalId,
} from './schoolExamTypes';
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
  const [mathFormula, setMathFormula] = useState('');
  const [showMathBar, setShowMathBar] = useState(false);
  const [mathTarget, setMathTarget] = useState<'prompt' | 'formula'>('prompt');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [imageCaption, setImageCaption] = useState('');
  const [table, setTable] = useState<ExamTableData | undefined>(undefined);
  const [markingNotes, setMarkingNotes] = useState('');

  // Bank classification fields
  const [alsoSaveToBank, setAlsoSaveToBank] = useState(false);
  const [bankSubject, setBankSubject] = useState(initialSubject);
  const [bankClassName, setBankClassName] = useState(initialClassName);
  const [topic, setTopic] = useState(initialTopic);
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>(initialDifficulty);
  const [uploadingImg, setUploadingImg] = useState(false);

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
      setShowMathBar(initialQuestion.type === 'math' || Boolean(initialQuestion.mathFormula));
      setImageDataUrl(initialQuestion.imageDataUrl);
      setImageCaption(initialQuestion.imageCaption || '');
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
      setShowMathBar(false);
      setImageDataUrl(undefined);
      setImageCaption('');
      setTable(undefined);
      setMarkingNotes('');
      setTopic(initialTopic || '');
      setDifficulty(initialDifficulty || 'Medium');
    }
    setAlsoSaveToBank(false);
    setBankSubject(initialSubject || subjects[0] || '');
    setBankClassName(initialClassName || classes[0] || '');
  }, [open, initialQuestion, initialSubject, initialClassName, initialTopic, initialDifficulty]);

  const handleTypeChange = (nextType: ExamQuestionType) => {
    setType(nextType);
    if (!initialQuestion) {
      setAnswerLines(String(defaultAnswerLinesForType(nextType)));
      setMarks(nextType === 'essay' ? '10' : nextType === 'math' || nextType === 'matching' ? '4' : nextType === 'short_answer' ? '2' : '1');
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
    } else {
      setPrompt((prev) => `${prev}${symbol}`);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 900,
        maxHeight: 700,
        quality: 0.82,
      });
      setImageDataUrl(compressed);
    } catch {
      showToast('Could not process the selected image.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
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
    });
  };

  const removeTableRow = (rowIdx: number) => {
    if (!table || table.rows.length <= 1) return;
    setTable({ ...table, rows: table.rows.filter((_, idx) => idx !== rowIdx) });
  };

  const removeTableCol = (colIdx: number) => {
    if (!table || table.headers.length <= 2) return;
    setTable({
      headers: table.headers.filter((_, idx) => idx !== colIdx),
      rows: table.rows.map((r) => r.filter((_, idx) => idx !== colIdx)),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() && !mathFormula.trim()) {
      showToast('Enter a question prompt or formula.');
      return;
    }

    const cleanMarks = Math.max(0, Number(marks) || 0);
    const cleanLines = Math.max(0, Math.min(35, Number(answerLines) || 0));
    const cleanOptions =
      type === 'mcq'
        ? options.map((o) => o.trim()).filter(Boolean)
        : undefined;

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
      imageDataUrl,
      imageCaption: imageCaption.trim() || undefined,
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

  return (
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
      subtitle="Supports MCQ, Short, Essay, Fill-Blank, True/False, Matching, Math, Images & Tables"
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

        {/* Math Symbols Palette + Formula Box */}
        {(showMathBar || type === 'math' || mathFormula.trim()) && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10.5px] font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                <Sigma className="w-3.5 h-3.5 text-[#0E6A33]" />
                Math &amp; Science Formula Builder (inserts into{' '}
                {mathTarget === 'formula' ? 'Formula Box' : 'Question Text'})
              </span>
            </div>

            <div className="flex flex-wrap gap-1">
              {MATH_SYMBOLS.map((sym) => (
                <button
                  key={sym.label}
                  type="button"
                  title={sym.title}
                  onClick={() => insertSymbol(sym.value)}
                  className="min-w-[28px] h-7 px-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-[#0E6A33] cursor-pointer"
                >
                  {sym.label}
                </button>
              ))}
            </div>

            <div>
              <label className={schoolLabelCls}>Equation / Formula Block (optional highlighted box)</label>
              <textarea
                rows={2}
                value={mathFormula}
                onFocus={() => setMathTarget('formula')}
                onChange={(e) => setMathFormula(e.target.value)}
                placeholder="e.g. 2x² + 5x - 3 = 0   or   Area = ½ × base × height"
                className={`${schoolInputCls} font-mono`}
              />
            </div>
          </div>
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

        {/* Attachments: Diagram/Image + Data Table */}
        <div className="flex flex-wrap gap-2">
          <label className={`${schoolSecondaryBtnCls} cursor-pointer`}>
            <Camera className="w-3.5 h-3.5" />
            <span>{uploadingImg ? 'Processing...' : imageDataUrl ? 'Replace Diagram/Image' : 'Add Diagram / Image'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleUploadImage(e)}
            />
          </label>

          <button type="button" onClick={enableTable} className={schoolSecondaryBtnCls}>
            <Table2 className="w-3.5 h-3.5" />
            <span>{table ? 'Remove Table' : 'Add Data Table'}</span>
          </button>
        </div>

        {imageDataUrl && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <img
                src={imageDataUrl}
                alt="Question diagram"
                className="max-h-40 rounded-xl border border-slate-200 bg-white object-contain p-1"
              />
              <button
                type="button"
                onClick={() => {
                  setImageDataUrl(undefined);
                  setImageCaption('');
                }}
                className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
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
                      <th key={ci} className="p-1 min-w-[90px]">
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
                      {row.map((cell, ci) => (
                        <td key={ci} className="p-1">
                          <input
                            type="text"
                            value={cell}
                            onChange={(e) => updateTableCell(ri, ci, e.target.value)}
                            placeholder="Cell"
                            className={schoolInputCls}
                          />
                        </td>
                      ))}
                      <td className="p-1 text-center">
                        {table.rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeTableRow(ri)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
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
                  <input
                    type="text"
                    list="exam-bank-subjects"
                    value={bankSubject}
                    onChange={(e) => setBankSubject(e.target.value)}
                    placeholder="e.g. Mathematics"
                    className={schoolInputCls}
                  />
                  <datalist id="exam-bank-subjects">
                    {subjects.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className={schoolLabelCls}>Class</label>
                  <input
                    type="text"
                    list="exam-bank-classes"
                    value={bankClassName}
                    onChange={(e) => setBankClassName(e.target.value)}
                    placeholder="e.g. Senior 1"
                    className={schoolInputCls}
                  />
                  <datalist id="exam-bank-classes">
                    {classes.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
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
  );
};
