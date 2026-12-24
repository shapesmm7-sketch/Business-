export type ExamQuestionType =
  | 'mcq'
  | 'short_answer'
  | 'essay'
  | 'fill_blank'
  | 'true_false'
  | 'matching'
  | 'math';

export type QuestionDifficulty = 'Easy' | 'Medium' | 'Hard';
export type ExamPaperSize = 'a4' | 'letter' | 'legal';
export type ExamPaperStatus = 'Draft' | 'Finalized';

export interface ExamMatchingPair {
  left: string;
  right: string;
}

export interface ExamTableData {
  headers: string[];
  rows: string[][];
}

export interface ExamQuestion {
  id: string;
  type: ExamQuestionType;
  prompt: string;
  marks: number;
  answerLines: number;
  options?: string[];
  correctAnswer?: string;
  matchingPairs?: ExamMatchingPair[];
  mathFormula?: string;
  imageDataUrl?: string;
  imageCaption?: string;
  table?: ExamTableData;
  topic?: string;
  difficulty?: QuestionDifficulty;
  markingNotes?: string;
}

export interface ExamSection {
  id: string;
  title: string;
  instructions?: string;
  questions: ExamQuestion[];
}

export interface ExamPaperFormatSettings {
  paperSize: ExamPaperSize;
  fontStyle: 'serif' | 'sans';
  fontSize: 'compact' | 'standard' | 'large';
  headerStyle: 'classic' | 'modern' | 'minimal';
  showLogo: boolean;
  showStudentInfoBox: boolean;
  showAnswerSpaces: boolean;
  showMarksPerQuestion: boolean;
  showPageNumbers: boolean;
  borderStyle: 'none' | 'subtle' | 'double';
  footerText: string;
}

export interface ExamPaperData {
  id: string;
  title: string;
  examCategory: string;
  academicYear: string;
  termId: string;
  termName: string;
  className: string;
  stream?: string;
  subject: string;
  examDate?: string;
  duration: string;
  totalMarksOverride?: number | null;
  instructions: string;
  examinerName: string;
  authorId?: string;
  authorName?: string;
  status: ExamPaperStatus;
  sections: ExamSection[];
  format: ExamPaperFormatSettings;
  linkedExamType?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BankQuestionRecord {
  id: string;
  subject: string;
  className: string;
  topic: string;
  difficulty: QuestionDifficulty;
  authorId?: string;
  authorName?: string;
  question: ExamQuestion;
  createdAt: string;
  updatedAt: string;
}

export const QUESTION_TYPE_LABELS: Record<ExamQuestionType, string> = {
  mcq: 'Multiple Choice',
  short_answer: 'Short Answer',
  essay: 'Long Answer / Essay',
  fill_blank: 'Fill in the Blank',
  true_false: 'True or False',
  matching: 'Matching',
  math: 'Mathematics / Formula',
};

export const QUESTION_TYPE_SHORT_LABELS: Record<ExamQuestionType, string> = {
  mcq: 'MCQ',
  short_answer: 'Short',
  essay: 'Essay',
  fill_blank: 'Fill Blank',
  true_false: 'True/False',
  matching: 'Matching',
  math: 'Math/Formula',
};

export const EXAM_CATEGORIES = [
  'Beginning of Term',
  'Midterm',
  'End of Term',
  'Weekly Test',
  'Monthly Assessment',
  'Mock Examination',
  'Custom',
] as const;

export const MARKS_EXAM_TYPES = [
  'End of Term',
  'Mid-Term',
  'Beginning of Term',
  'Quiz / Continuous',
] as const;

export const MATH_SYMBOLS: { label: string; value: string; title: string }[] = [
  { label: '√', value: '√', title: 'Square root' },
  { label: '²', value: '²', title: 'Squared' },
  { label: '³', value: '³', title: 'Cubed' },
  { label: 'ⁿ', value: 'ⁿ', title: 'Power n' },
  { label: '×', value: '×', title: 'Multiply' },
  { label: '÷', value: '÷', title: 'Divide' },
  { label: '±', value: '±', title: 'Plus-minus' },
  { label: '≠', value: '≠', title: 'Not equal' },
  { label: '≤', value: '≤', title: 'Less than or equal' },
  { label: '≥', value: '≥', title: 'Greater than or equal' },
  { label: '≈', value: '≈', title: 'Approximately' },
  { label: 'π', value: 'π', title: 'Pi' },
  { label: 'θ', value: 'θ', title: 'Theta' },
  { label: 'Δ', value: 'Δ', title: 'Delta' },
  { label: '°', value: '°', title: 'Degrees' },
  { label: '∑', value: '∑', title: 'Summation' },
  { label: '∫', value: '∫', title: 'Integral' },
  { label: '∞', value: '∞', title: 'Infinity' },
  { label: '→', value: '→', title: 'Yields / Arrow' },
  { label: '½', value: '½', title: 'Half' },
  { label: '¼', value: '¼', title: 'Quarter' },
  { label: '¾', value: '¾', title: 'Three quarters' },
  { label: '∈', value: '∈', title: 'Element of' },
  { label: '∪', value: '∪', title: 'Union' },
  { label: '∩', value: '∩', title: 'Intersection' },
];

export const DEFAULT_FORMAT_SETTINGS: ExamPaperFormatSettings = {
  paperSize: 'a4',
  fontStyle: 'serif',
  fontSize: 'standard',
  headerStyle: 'classic',
  showLogo: true,
  showStudentInfoBox: true,
  showAnswerSpaces: true,
  showMarksPerQuestion: true,
  showPageNumbers: true,
  borderStyle: 'subtle',
  footerText: 'Attempt all questions carefully. Show all necessary working.',
};

export function makeExamLocalId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function defaultAnswerLinesForType(type: ExamQuestionType): number {
  switch (type) {
    case 'short_answer':
      return 3;
    case 'essay':
      return 10;
    case 'math':
      return 5;
    case 'fill_blank':
      return 0;
    case 'mcq':
    case 'true_false':
    case 'matching':
    default:
      return 0;
  }
}

export function computeSectionMarks(section: ExamSection): number {
  return section.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
}

export function computeExamAutoMarks(paper: Pick<ExamPaperData, 'sections'>): number {
  return paper.sections.reduce((sum, sec) => sum + computeSectionMarks(sec), 0);
}

export function computeExamTotalMarks(
  paper: Pick<ExamPaperData, 'sections' | 'totalMarksOverride'>
): number {
  if (
    paper.totalMarksOverride !== undefined &&
    paper.totalMarksOverride !== null &&
    Number(paper.totalMarksOverride) > 0
  ) {
    return Number(paper.totalMarksOverride);
  }
  return computeExamAutoMarks(paper);
}

export function countExamQuestions(paper: Pick<ExamPaperData, 'sections'>): number {
  return paper.sections.reduce((sum, sec) => sum + sec.questions.length, 0);
}

export function resolveMarksExamType(examCategory: string, explicit?: string): string {
  if (explicit && (MARKS_EXAM_TYPES as readonly string[]).includes(explicit)) return explicit;
  const lower = examCategory.toLowerCase();
  if (lower.includes('beginning')) return 'Beginning of Term';
  if (lower.includes('mid')) return 'Mid-Term';
  if (lower.includes('weekly') || lower.includes('quiz') || lower.includes('monthly')) {
    return 'Quiz / Continuous';
  }
  return 'End of Term';
}
