import React, { useMemo, useState } from 'react';
import { Sigma, Wand2 } from 'lucide-react';
import { MATH_SYMBOLS } from './schoolExamTypes';
import { schoolInputCls, schoolLabelCls, schoolPrimaryBtnCls, schoolSecondaryBtnCls } from './SchoolUi';

interface SymbolEntry {
  label: string;
  value: string;
  title: string;
}

const MATH_CATEGORIES: { id: string; label: string; symbols: SymbolEntry[] }[] = [
  {
    id: 'basic',
    label: 'Arithmetic',
    symbols: [
      { label: '+', value: '+', title: 'Plus' },
      { label: '−', value: '−', title: 'Minus' },
      { label: '×', value: '×', title: 'Multiply' },
      { label: '÷', value: '÷', title: 'Divide' },
      { label: '±', value: '±', title: 'Plus-minus' },
      { label: '∓', value: '∓', title: 'Minus-plus' },
      { label: '=', value: '=', title: 'Equals' },
      { label: '≠', value: '≠', title: 'Not equal' },
      { label: '≈', value: '≈', title: 'Approximately' },
      { label: '∝', value: '∝', title: 'Proportional to' },
      { label: '%', value: '%', title: 'Percent' },
      { label: '‰', value: '‰', title: 'Per mille' },
      { label: '∶', value: ':', title: 'Ratio' },
      { label: '∞', value: '∞', title: 'Infinity' },
    ],
  },
  {
    id: 'fractions',
    label: 'Fractions',
    symbols: [
      { label: '½', value: '½', title: 'Half' },
      { label: '⅓', value: '⅓', title: 'One third' },
      { label: '⅔', value: '⅔', title: 'Two thirds' },
      { label: '¼', value: '¼', title: 'Quarter' },
      { label: '¾', value: '¾', title: 'Three quarters' },
      { label: '⅕', value: '⅕', title: 'One fifth' },
      { label: '⅖', value: '⅖', title: 'Two fifths' },
      { label: '⅗', value: '⅗', title: 'Three fifths' },
      { label: '⅘', value: '⅘', title: 'Four fifths' },
      { label: '⅙', value: '⅙', title: 'One sixth' },
      { label: '⅚', value: '⅚', title: 'Five sixths' },
      { label: '⅛', value: '⅛', title: 'One eighth' },
      { label: '⅜', value: '⅜', title: 'Three eighths' },
      { label: '⅝', value: '⅝', title: 'Five eighths' },
      { label: '⅞', value: '⅞', title: 'Seven eighths' },
    ],
  },
  {
    id: 'algebra',
    label: 'Algebra',
    symbols: [
      { label: '√', value: '√', title: 'Square root' },
      { label: '∛', value: '∛', title: 'Cube root' },
      { label: '∜', value: '∜', title: 'Fourth root' },
      { label: '²', value: '²', title: 'Squared' },
      { label: '³', value: '³', title: 'Cubed' },
      { label: '⁴', value: '⁴', title: 'Power 4' },
      { label: 'ⁿ', value: 'ⁿ', title: 'Power n' },
      { label: '⁻¹', value: '⁻¹', title: 'Inverse' },
      { label: '₁', value: '₁', title: 'Subscript 1' },
      { label: '₂', value: '₂', title: 'Subscript 2' },
      { label: '₃', value: '₃', title: 'Subscript 3' },
      { label: 'ₙ', value: 'ₙ', title: 'Subscript n' },
      { label: '<', value: '<', title: 'Less than' },
      { label: '>', value: '>', title: 'Greater than' },
      { label: '≤', value: '≤', title: 'Less or equal' },
      { label: '≥', value: '≥', title: 'Greater or equal' },
      { label: '|x|', value: '|x|', title: 'Absolute value' },
      { label: 'log', value: 'log', title: 'Logarithm' },
      { label: 'ln', value: 'ln', title: 'Natural log' },
    ],
  },
  {
    id: 'geometry',
    label: 'Geometry',
    symbols: [
      { label: '°', value: '°', title: 'Degrees' },
      { label: '∠', value: '∠', title: 'Angle' },
      { label: '△', value: '△', title: 'Triangle' },
      { label: '□', value: '□', title: 'Square' },
      { label: '○', value: '○', title: 'Circle' },
      { label: '⊥', value: '⊥', title: 'Perpendicular' },
      { label: '∥', value: '∥', title: 'Parallel' },
      { label: '≅', value: '≅', title: 'Congruent' },
      { label: '∼', value: '∼', title: 'Similar' },
      { label: 'π', value: 'π', title: 'Pi' },
      { label: 'AB̅', value: 'A̅B̅', title: 'Line segment AB' },
      { label: '′', value: '′', title: 'Prime / arcminutes' },
      { label: '″', value: '″', title: 'Double prime / arcseconds' },
    ],
  },
  {
    id: 'trig',
    label: 'Trigonometry',
    symbols: [
      { label: 'sin', value: 'sin(θ)', title: 'Sine' },
      { label: 'cos', value: 'cos(θ)', title: 'Cosine' },
      { label: 'tan', value: 'tan(θ)', title: 'Tangent' },
      { label: 'sin⁻¹', value: 'sin⁻¹(x)', title: 'Inverse sine' },
      { label: 'cos⁻¹', value: 'cos⁻¹(x)', title: 'Inverse cosine' },
      { label: 'tan⁻¹', value: 'tan⁻¹(x)', title: 'Inverse tangent' },
      { label: 'θ', value: 'θ', title: 'Theta' },
      { label: 'α', value: 'α', title: 'Alpha' },
      { label: 'β', value: 'β', title: 'Beta' },
      { label: 'γ', value: 'γ', title: 'Gamma' },
      { label: 'φ', value: 'φ', title: 'Phi' },
      { label: 'rad', value: 'rad', title: 'Radians' },
    ],
  },
  {
    id: 'stats',
    label: 'Stats & Prob.',
    symbols: [
      { label: 'x̄', value: 'x̄', title: 'Mean (x bar)' },
      { label: 'σ', value: 'σ', title: 'Standard deviation' },
      { label: 'σ²', value: 'σ²', title: 'Variance' },
      { label: 'μ', value: 'μ', title: 'Population mean' },
      { label: '∑', value: '∑', title: 'Summation' },
      { label: '∑f', value: '∑f', title: 'Sum of frequencies' },
      { label: '∑fx', value: '∑fx', title: 'Sum of f·x' },
      { label: 'P(A)', value: 'P(A)', title: 'Probability of A' },
      { label: 'P(A|B)', value: 'P(A|B)', title: 'Conditional probability' },
      { label: 'n!', value: 'n!', title: 'Factorial' },
      { label: 'ⁿCᵣ', value: 'ⁿCᵣ', title: 'Combination' },
      { label: 'ⁿPᵣ', value: 'ⁿPᵣ', title: 'Permutation' },
    ],
  },
  {
    id: 'calculus',
    label: 'Calculus',
    symbols: [
      { label: '∫', value: '∫', title: 'Integral' },
      { label: '∬', value: '∬', title: 'Double integral' },
      { label: 'd/dx', value: 'd/dx', title: 'Derivative' },
      { label: 'dy/dx', value: 'dy/dx', title: 'dy over dx' },
      { label: '∂', value: '∂', title: 'Partial derivative' },
      { label: 'Δ', value: 'Δ', title: 'Delta / Change' },
      { label: 'lim', value: 'limₓ→₀', title: 'Limit' },
      { label: '∏', value: '∏', title: 'Product' },
      { label: 'f′(x)', value: 'f′(x)', title: 'First derivative' },
      { label: 'f″(x)', value: 'f″(x)', title: 'Second derivative' },
      { label: '→', value: '→', title: 'Approaches / Yields' },
    ],
  },
  {
    id: 'sets',
    label: 'Sets & Logic',
    symbols: [
      { label: '∈', value: '∈', title: 'Element of' },
      { label: '∉', value: '∉', title: 'Not element of' },
      { label: '⊂', value: '⊂', title: 'Subset' },
      { label: '⊆', value: '⊆', title: 'Subset or equal' },
      { label: '∪', value: '∪', title: 'Union' },
      { label: '∩', value: '∩', title: 'Intersection' },
      { label: '∅', value: '∅', title: 'Empty set' },
      { label: 'ε', value: 'ε', title: 'Universal set' },
      { label: '∀', value: '∀', title: 'For all' },
      { label: '∃', value: '∃', title: 'There exists' },
      { label: '⇒', value: '⇒', title: 'Implies' },
      { label: '⇔', value: '⇔', title: 'If and only if' },
      { label: '¬', value: '¬', title: 'Not' },
      { label: '∧', value: '∧', title: 'And' },
      { label: '∨', value: '∨', title: 'Or' },
      { label: '∴', value: '∴', title: 'Therefore' },
      { label: '∵', value: '∵', title: 'Because' },
    ],
  },
  {
    id: 'matrices',
    label: 'Matrices & Vectors',
    symbols: [
      { label: 'a⃗', value: 'a⃗', title: 'Vector a' },
      { label: 'b⃗', value: 'b⃗', title: 'Vector b' },
      { label: 'AB⃗', value: 'AB⃗', title: 'Vector AB' },
      { label: 'î', value: 'î', title: 'Unit vector i' },
      { label: 'ĵ', value: 'ĵ', title: 'Unit vector j' },
      { label: 'k̂', value: 'k̂', title: 'Unit vector k' },
      { label: '·', value: '·', title: 'Dot product' },
      { label: '‖v‖', value: '‖v‖', title: 'Vector magnitude' },
      { label: 'Aᵀ', value: 'Aᵀ', title: 'Transpose' },
      { label: 'A⁻¹', value: 'A⁻¹', title: 'Inverse matrix' },
      { label: 'det', value: 'det(A)', title: 'Determinant' },
    ],
  },
];

type TemplateId =
  | 'fraction'
  | 'mixed'
  | 'power'
  | 'subscript'
  | 'sqrt'
  | 'cuberoot'
  | 'simultaneous'
  | 'inequality'
  | 'matrix2'
  | 'determinant2'
  | 'integral'
  | 'derivative'
  | 'limit'
  | 'summation'
  | 'log';

interface EquationTemplateSpec {
  id: TemplateId;
  label: string;
  fields: { key: string; label: string; placeholder: string }[];
  build: (v: Record<string, string>) => string;
}

const EQUATION_TEMPLATES: EquationTemplateSpec[] = [
  {
    id: 'fraction',
    label: 'Fraction (a / b)',
    fields: [
      { key: 'num', label: 'Top (Numerator)', placeholder: '3' },
      { key: 'den', label: 'Bottom (Denominator)', placeholder: '4' },
    ],
    build: (v) => `(${v.num || 'a'} / ${v.den || 'b'})`,
  },
  {
    id: 'mixed',
    label: 'Mixed Number',
    fields: [
      { key: 'whole', label: 'Whole', placeholder: '2' },
      { key: 'num', label: 'Top', placeholder: '1' },
      { key: 'den', label: 'Bottom', placeholder: '3' },
    ],
    build: (v) => `${v.whole || '2'} (${v.num || '1'}/${v.den || '3'})`,
  },
  {
    id: 'power',
    label: 'Power (x^n)',
    fields: [
      { key: 'base', label: 'Base', placeholder: 'x' },
      { key: 'exp', label: 'Power', placeholder: '2' },
    ],
    build: (v) => {
      const supMap: Record<string, string> = {
        '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺', n: 'ⁿ',
      };
      const expStr = v.exp || '2';
      const mapped = expStr.split('').every((c) => supMap[c])
        ? expStr.split('').map((c) => supMap[c]).join('')
        : `^(${expStr})`;
      return `${v.base || 'x'}${mapped}`;
    },
  },
  {
    id: 'subscript',
    label: 'Subscript (xₙ)',
    fields: [
      { key: 'base', label: 'Symbol', placeholder: 'x' },
      { key: 'sub', label: 'Subscript', placeholder: '1' },
    ],
    build: (v) => {
      const subMap: Record<string, string> = {
        '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', n: 'ₙ',
      };
      const subStr = v.sub || '1';
      const mapped = subStr.split('').every((c) => subMap[c])
        ? subStr.split('').map((c) => subMap[c]).join('')
        : `_${subStr}`;
      return `${v.base || 'x'}${mapped}`;
    },
  },
  {
    id: 'sqrt',
    label: 'Square Root (√x)',
    fields: [{ key: 'val', label: 'Inside root', placeholder: 'x² + 4' }],
    build: (v) => `√(${v.val || 'x'})`,
  },
  {
    id: 'cuberoot',
    label: 'Cube Root (∛x)',
    fields: [{ key: 'val', label: 'Inside root', placeholder: '27' }],
    build: (v) => `∛(${v.val || 'x'})`,
  },
  {
    id: 'simultaneous',
    label: 'Simultaneous Equations',
    fields: [
      { key: 'eq1', label: 'Equation 1', placeholder: '2x + y = 7' },
      { key: 'eq2', label: 'Equation 2', placeholder: 'x − y = 2' },
    ],
    build: (v) => `⎧ ${v.eq1 || '2x + y = 7'}\n⎩ ${v.eq2 || 'x − y = 2'}`,
  },
  {
    id: 'inequality',
    label: 'Inequality Range',
    fields: [
      { key: 'left', label: 'Left value', placeholder: '−2' },
      { key: 'mid', label: 'Expression', placeholder: 'x + 1' },
      { key: 'right', label: 'Right value', placeholder: '5' },
    ],
    build: (v) => `${v.left || '−2'} ≤ ${v.mid || 'x'} < ${v.right || '5'}`,
  },
  {
    id: 'matrix2',
    label: '2×2 Matrix',
    fields: [
      { key: 'a', label: 'Row 1 Col 1', placeholder: '2' },
      { key: 'b', label: 'Row 1 Col 2', placeholder: '1' },
      { key: 'c', label: 'Row 2 Col 1', placeholder: '4' },
      { key: 'd', label: 'Row 2 Col 2', placeholder: '3' },
    ],
    build: (v) => `⎡ ${v.a || 'a'}   ${v.b || 'b'} ⎤\n⎣ ${v.c || 'c'}   ${v.d || 'd'} ⎦`,
  },
  {
    id: 'determinant2',
    label: '2×2 Determinant',
    fields: [
      { key: 'a', label: 'Row 1 Col 1', placeholder: '3' },
      { key: 'b', label: 'Row 1 Col 2', placeholder: '2' },
      { key: 'c', label: 'Row 2 Col 1', placeholder: '1' },
      { key: 'd', label: 'Row 2 Col 2', placeholder: '4' },
    ],
    build: (v) => `│ ${v.a || 'a'}   ${v.b || 'b'} │\n│ ${v.c || 'c'}   ${v.d || 'd'} │`,
  },
  {
    id: 'integral',
    label: 'Definite Integral',
    fields: [
      { key: 'low', label: 'Lower limit', placeholder: '0' },
      { key: 'high', label: 'Upper limit', placeholder: '2' },
      { key: 'fn', label: 'Expression', placeholder: '3x² dx' },
    ],
    build: (v) => `∫[${v.low || 'a'}→${v.high || 'b'}] (${v.fn || 'f(x) dx'})`,
  },
  {
    id: 'derivative',
    label: 'Derivative (d/dx)',
    fields: [
      { key: 'var', label: 'Variable', placeholder: 'x' },
      { key: 'fn', label: 'Expression', placeholder: 'x³ + 2x' },
    ],
    build: (v) => `d/d${v.var || 'x'} (${v.fn || 'f(x)'})`,
  },
  {
    id: 'limit',
    label: 'Limit (lim)',
    fields: [
      { key: 'to', label: 'Approaches', placeholder: 'x → 0' },
      { key: 'fn', label: 'Expression', placeholder: 'sin(x)/x' },
    ],
    build: (v) => `lim(${v.to || 'x → 0'}) [ ${v.fn || 'f(x)'} ]`,
  },
  {
    id: 'summation',
    label: 'Summation (∑)',
    fields: [
      { key: 'from', label: 'From', placeholder: 'i=1' },
      { key: 'to', label: 'To', placeholder: 'n' },
      { key: 'fn', label: 'Term', placeholder: 'xᵢ' },
    ],
    build: (v) => `∑[${v.from || 'i=1'} to ${v.to || 'n'}] ${v.fn || 'xᵢ'}`,
  },
  {
    id: 'log',
    label: 'Logarithm',
    fields: [
      { key: 'base', label: 'Base', placeholder: '10' },
      { key: 'val', label: 'Value', placeholder: '100' },
    ],
    build: (v) => `log_${v.base || '10'}(${v.val || 'x'})`,
  },
];

interface ExamMathBuilderProps {
  targetLabel: string;
  mathFormula: string;
  mathFormulaSize: 'sm' | 'md' | 'lg';
  onChangeFormula: (value: string) => void;
  onChangeFormulaSize: (size: 'sm' | 'md' | 'lg') => void;
  onFocusFormula: () => void;
  onInsertSymbol: (text: string) => void;
}

export const ExamMathBuilder: React.FC<ExamMathBuilderProps> = ({
  targetLabel,
  mathFormula,
  mathFormulaSize,
  onChangeFormula,
  onChangeFormulaSize,
  onFocusFormula,
  onInsertSymbol,
}) => {
  const [activeCat, setActiveCat] = useState<string>('quick');
  const [showBuilder, setShowBuilder] = useState(false);
  const [templateId, setTemplateId] = useState<TemplateId>('fraction');
  const [fields, setFields] = useState<Record<string, string>>({});

  const activeSymbols = useMemo(() => {
    if (activeCat === 'quick') return MATH_SYMBOLS;
    return MATH_CATEGORIES.find((c) => c.id === activeCat)?.symbols || MATH_SYMBOLS;
  }, [activeCat]);

  const activeTemplate = useMemo(
    () => EQUATION_TEMPLATES.find((t) => t.id === templateId) || EQUATION_TEMPLATES[0],
    [templateId]
  );

  const previewEq = activeTemplate.build(fields);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10.5px] font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
          <Sigma className="w-3.5 h-3.5 text-[#0E6A33]" />
          <span>Math &amp; Science Builder (inserts into {targetLabel})</span>
        </span>
        <button
          type="button"
          onClick={() => setShowBuilder((v) => !v)}
          className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer border ${
            showBuilder
              ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
              : 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
          }`}
        >
          <Wand2 className="w-3 h-3" />
          <span>{showBuilder ? 'Hide Equation Helper' : 'Build Equation'}</span>
        </button>
      </div>

      {/* Category tabs */}
      <div className="flex gap-1 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveCat('quick')}
          className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap cursor-pointer ${
            activeCat === 'quick'
              ? 'bg-[#0E6A33] text-white'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
          }`}
        >
          Quick
        </button>
        {MATH_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCat(cat.id)}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap cursor-pointer ${
              activeCat === cat.id
                ? 'bg-[#0E6A33] text-white'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Symbol palette */}
      <div className="flex flex-wrap gap-1">
        {activeSymbols.map((sym) => (
          <button
            key={`${activeCat}-${sym.label}`}
            type="button"
            title={sym.title}
            onClick={() => onInsertSymbol(sym.value)}
            className="min-w-[30px] h-7 px-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-[#0E6A33] cursor-pointer"
          >
            {sym.label}
          </button>
        ))}
      </div>

      {/* Visual Equation Builder */}
      {showBuilder && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-2.5 space-y-2">
          <div>
            <label className={schoolLabelCls}>Choose Structure</label>
            <select
              value={templateId}
              onChange={(e) => {
                setTemplateId(e.target.value as TemplateId);
                setFields({});
              }}
              className={schoolInputCls}
            >
              {EQUATION_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {activeTemplate.fields.map((f) => (
              <div key={f.key}>
                <label className={schoolLabelCls}>{f.label}</label>
                <input
                  type="text"
                  value={fields[f.key] || ''}
                  onChange={(e) => setFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                  className={schoolInputCls}
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold font-mono whitespace-pre-line text-slate-900 dark:text-white">
              {previewEq}
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setFields({})} className={schoolSecondaryBtnCls}>
                Clear
              </button>
              <button
                type="button"
                onClick={() => onInsertSymbol(previewEq)}
                className={schoolPrimaryBtnCls}
              >
                Insert Equation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Formula Box + Size */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <label className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
            Equation / Formula Block (optional highlighted box)
          </label>
          <div className="flex items-center gap-1">
            {([
              { id: 'sm', label: 'Small' },
              { id: 'md', label: 'Normal' },
              { id: 'lg', label: 'Large' },
            ] as const).map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => onChangeFormulaSize(sz.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                  mathFormulaSize === sz.id
                    ? 'bg-[#0E6A33] text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>
        </div>
        <textarea
          rows={2}
          value={mathFormula}
          onFocus={onFocusFormula}
          onChange={(e) => onChangeFormula(e.target.value)}
          placeholder="e.g. 2x² + 5x − 3 = 0   or   Area = ½ × base × height"
          className={`${schoolInputCls} font-mono`}
        />
      </div>
    </div>
  );
};
