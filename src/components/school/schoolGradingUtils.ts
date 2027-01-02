import { SectorRecord } from '../../types';

export type EducationLevel = 'nursery' | 'primary' | 'secondary';

export const EDUCATION_LEVELS: { id: EducationLevel; label: string; shortLabel: string; description: string }[] = [
  {
    id: 'nursery',
    label: 'Nursery / Pre-Primary',
    shortLabel: 'Nursery',
    description: 'Numerical marks (0–100), remarks & developmental competencies',
  },
  {
    id: 'primary',
    label: 'Primary School',
    shortLabel: 'Primary',
    description: 'Competencies, school exam marks & configurable grading',
  },
  {
    id: 'secondary',
    label: 'Secondary / High School',
    shortLabel: 'Secondary',
    description: 'Coursework, tests, practicals, projects, exams & configurable grading',
  },
];

export interface GradeBand {
  grade: string;
  minScore: number;
  maxScore: number;
  points: number;
  remark: string;
  descriptor?: string;
}

export type GradingScaleKind = 'numeric' | 'cbc' | 'standard';

export interface GradingScaleConfig {
  id?: string;
  name: string;
  educationLevel?: EducationLevel | 'default' | string;
  classId?: string;
  className?: string;
  numericOnly?: boolean; // When true (e.g. Nursery 0–100), reports emphasize numbers & remarks instead of letter grades
  hidePoints?: boolean; // When true (e.g. Uganda CBC A–E), reports omit old points/aggregates and show achievement descriptions
  scaleKind?: GradingScaleKind;
  bands: GradeBand[];
  updatedAt?: string;
}

export const UGANDA_SCALE: GradeBand[] = [
  { grade: 'D1', minScore: 80, maxScore: 100, points: 1, remark: 'Distinction' },
  { grade: 'D2', minScore: 70, maxScore: 79, points: 2, remark: 'Distinction' },
  { grade: 'C3', minScore: 65, maxScore: 69, points: 3, remark: 'Credit' },
  { grade: 'C4', minScore: 60, maxScore: 64, points: 4, remark: 'Credit' },
  { grade: 'C5', minScore: 55, maxScore: 59, points: 5, remark: 'Credit' },
  { grade: 'C6', minScore: 50, maxScore: 54, points: 6, remark: 'Credit' },
  { grade: 'P7', minScore: 45, maxScore: 49, points: 7, remark: 'Pass' },
  { grade: 'P8', minScore: 35, maxScore: 44, points: 8, remark: 'Pass' },
  { grade: 'F9', minScore: 0, maxScore: 34, points: 9, remark: 'Fail' },
];

export const LETTER_SCALE: GradeBand[] = [
  { grade: 'A', minScore: 80, maxScore: 100, points: 4, remark: 'Excellent' },
  { grade: 'B', minScore: 70, maxScore: 79, points: 3, remark: 'Very Good' },
  { grade: 'C', minScore: 60, maxScore: 69, points: 2, remark: 'Good' },
  { grade: 'D', minScore: 50, maxScore: 59, points: 1, remark: 'Fair' },
  { grade: 'F', minScore: 0, maxScore: 49, points: 0, remark: 'Needs Work' },
];

export const NURSERY_SCALE: GradeBand[] = [
  { grade: '80–100', minScore: 80, maxScore: 100, points: 4, remark: 'Excellent' },
  { grade: '70–79', minScore: 70, maxScore: 79, points: 3, remark: 'Very Good' },
  { grade: '60–69', minScore: 60, maxScore: 69, points: 2, remark: 'Good' },
  { grade: '50–59', minScore: 50, maxScore: 59, points: 1, remark: 'Fair' },
  { grade: '0–49', minScore: 0, maxScore: 49, points: 0, remark: 'Needs Improvement' },
];

export const UGANDA_CBC_AE_SCALE: GradeBand[] = [
  {
    grade: 'A',
    minScore: 80,
    maxScore: 100,
    points: 0,
    remark: 'Exceptional',
    descriptor:
      'Demonstrates an extraordinary level of competency by applying innovatively and creatively the acquired knowledge and skills in real life situations.',
  },
  {
    grade: 'B',
    minScore: 70,
    maxScore: 79,
    points: 0,
    remark: 'Outstanding',
    descriptor:
      'Demonstrates a high level of competency by applying the acquired knowledge and skills in real life situations.',
  },
  {
    grade: 'C',
    minScore: 60,
    maxScore: 69,
    points: 0,
    remark: 'Satisfactory',
    descriptor:
      'Demonstrates an adequate level of competency by applying the acquired knowledge and skills in real life situations.',
  },
  {
    grade: 'D',
    minScore: 50,
    maxScore: 59,
    points: 0,
    remark: 'Basic',
    descriptor:
      'Demonstrates a minimum level of competency in applying the acquired knowledge and skills in real life situations.',
  },
  {
    grade: 'E',
    minScore: 0,
    maxScore: 49,
    points: 0,
    remark: 'Elementary',
    descriptor:
      'Demonstrates below the basic level of competency in applying the acquired knowledge and skills in real life situations.',
  },
];

export const SCALE_PRESETS: {
  key: 'letter' | 'uganda' | 'uganda_ae' | 'nursery';
  name: string;
  shortLabel: string;
  numericOnly: boolean;
  hidePoints: boolean;
  scaleKind: GradingScaleKind;
  bands: GradeBand[];
}[] = [
  {
    key: 'nursery',
    name: '0–100 Scale',
    shortLabel: '0–100 Numeric',
    numericOnly: true,
    hidePoints: false,
    scaleKind: 'numeric',
    bands: NURSERY_SCALE,
  },
  {
    key: 'letter',
    name: 'Standard Letter (A–F)',
    shortLabel: 'Letter (A–F)',
    numericOnly: false,
    hidePoints: false,
    scaleKind: 'standard',
    bands: LETTER_SCALE,
  },
  {
    key: 'uganda',
    name: 'Uganda (D1–F9)',
    shortLabel: 'Uganda (D1–F9)',
    numericOnly: false,
    hidePoints: false,
    scaleKind: 'standard',
    bands: UGANDA_SCALE,
  },
  {
    key: 'uganda_ae',
    name: 'Uganda CBC (A–E)',
    shortLabel: 'Uganda CBC (A–E)',
    numericOnly: false,
    hidePoints: true,
    scaleKind: 'cbc',
    bands: UGANDA_CBC_AE_SCALE,
  },
];

export const LEGACY_EXAM_TYPES = [
  'End of Term',
  'Mid-Term',
  'Beginning of Term',
  'Quiz / Continuous',
];

export const STANDARD_ASSESSMENT_CATEGORIES = [
  'Beginning of Term',
  'Coursework',
  'Assignment',
  'Homework',
  'Weekly Test',
  'Monthly Test',
  'Mid-Term',
  'Practical Work',
  'Project',
  'End of Term',
  'Quiz / Continuous',
  'Diagnostic',
  'Other',
] as const;

export const CBC_EXTRA_ASSESSMENT_CATEGORIES = [
  'Topic / Unit (AoI 0–3)',
  'Observation',
  'Conversation / Oral',
  'Product / Portfolio',
  'Controlled Assessment Task (CAT)',
] as const;

export const ASSESSMENT_CATEGORIES = [
  'Beginning of Term',
  'Topic / Unit (AoI 0–3)',
  'Observation',
  'Conversation / Oral',
  'Product / Portfolio',
  'Coursework',
  'Assignment',
  'Homework',
  'Weekly Test',
  'Monthly Test',
  'Mid-Term',
  'Practical Work',
  'Project',
  'Controlled Assessment Task (CAT)',
  'End of Term',
  'Quiz / Continuous',
  'Diagnostic',
  'Other',
] as const;

export type AssessmentCategory = (typeof ASSESSMENT_CATEGORIES)[number] | string;

export type AssessmentScoringMode = 'marks' | 'ncdc_0_3';

export interface NcdcIdentifierBand {
  score: 0 | 1 | 2 | 3;
  shortLabel: string;
  label: string;
  descriptor: string;
}

export const NCDC_TOPIC_IDENTIFIERS: NcdcIdentifierBand[] = [
  {
    score: 3,
    shortLabel: 'All achieved',
    label: 'All learning outcomes achieved',
    descriptor: 'All learning outcomes achieved – achievement of the topic competency with ease',
  },
  {
    score: 2,
    shortLabel: 'Most achieved',
    label: 'Most learning outcomes achieved',
    descriptor: 'Most learning outcomes achieved, enough for overall achievement of the topic competency',
  },
  {
    score: 1,
    shortLabel: 'Some achieved',
    label: 'Some learning outcomes achieved',
    descriptor: 'Some learning outcomes achieved, but not sufficient for overall achievement of the competency',
  },
  {
    score: 0,
    shortLabel: 'None achieved',
    label: 'None achieved',
    descriptor: 'None achieved (no learning outcome achieved yet)',
  },
];

export function resolveNcdcIdentifier(score: number): NcdcIdentifierBand {
  const clamped = Math.min(3, Math.max(0, Math.round(score)));
  return (
    NCDC_TOPIC_IDENTIFIERS.find((b) => b.score === clamped) ||
    NCDC_TOPIC_IDENTIFIERS[NCDC_TOPIC_IDENTIFIERS.length - 1]
  );
}

export const TRIANGULATION_EVIDENCE_TYPES = [
  '',
  'Observation',
  'Conversation',
  'Product',
  'Triangulation (Obs + Conv + Prod)',
] as const;

export type TriangulationEvidenceType = (typeof TRIANGULATION_EVIDENCE_TYPES)[number] | string;

export const COMPETENCY_RATINGS = ['Exceeding', 'Meeting', 'Developing', 'Beginning'] as const;
export type CompetencyRating = (typeof COMPETENCY_RATINGS)[number];

export const DEFAULT_COMPETENCIES_NURSERY = [
  'Literacy & Language',
  'Numeracy & Early Math',
  'Social & Emotional Skills',
  'Physical Development',
  'Creative Arts & Music',
  'Hygiene & Self-Care',
];

export const DEFAULT_COMPETENCIES_PRIMARY = [
  'Communication & Comprehension',
  'Problem Solving & Numeracy',
  'Participation & Teamwork',
  'Discipline & Responsibility',
  'Creativity & Practical Skills',
];

export const DEFAULT_COMPETENCIES_SECONDARY = [
  'Critical Thinking & Analysis',
  'Research & Project Execution',
  'Practical & Lab Competence',
  'Communication & Collaboration',
  'Conduct & Time Management',
];

export const DEFAULT_CBC_GENERIC_SKILLS = [
  'Critical thinking and problem-solving',
  'Creativity and innovation',
  'Communication',
  'Co-operation and Self-directed Learning',
  'Numeracy and ICT Literacy',
];

export function getDefaultCompetenciesForLevel(level: EducationLevel, isCbc = false): string[] {
  if (isCbc) return DEFAULT_CBC_GENERIC_SKILLS;
  if (level === 'nursery') return DEFAULT_COMPETENCIES_NURSERY;
  if (level === 'primary') return DEFAULT_COMPETENCIES_PRIMARY;
  return DEFAULT_COMPETENCIES_SECONDARY;
}

export interface CompetencyEntry {
  area: string;
  rating: CompetencyRating | '';
  comment?: string;
}

export interface StudentTermCommentRecord {
  id: string;
  studentId: string;
  termId: string;
  academicYear: string;
  classTeacherComment: string;
  headTeacherComment: string;
  conductRemark?: string;
  attendanceDays?: string;
  competencies: CompetencyEntry[];
}

export interface CustomAssessment {
  id: string;
  name: string;
  category: AssessmentCategory;
  scoringMode?: AssessmentScoringMode;
  evidenceType?: TriangulationEvidenceType;
  /** Optional CBC syllabus subject topic (kept separate from Assessment Category) */
  subjectTopic?: string;
  /** Optional CBC overall topic competency statement */
  topicCompetency?: string;
  /** Optional CBC syllabus learning outcomes assessed */
  learningOutcomes?: string[];
  academicYear: string;
  termId: string;
  termName: string;
  allClasses: boolean;
  classIds: string[];
  classNames: string[];
  allSubjects: boolean;
  subjectNames: string[];
  maxMarks: number;
  assessmentDate: string;
  contributionPercent: number;
  includeInFinal: boolean;
  /** Display-only flag: controls whether this assessment appears on learner report cards. Strictly independent of includeInFinal. */
  includeInReportCard: boolean;
  isDiagnostic: boolean;
  isLegacyVirtual?: boolean;
  /** True when derived from a school-created Custom Examination Type (not MK_ASSESSMENTS) */
  isCustomExamType?: boolean;
  customExamTypeId?: string;
  legacyExamType?: string;
  notes?: string;
}

export interface CustomExamType {
  id: string;
  name: string;
  maxMarks: number;
  allClasses: boolean;
  classIds: string[];
  classNames: string[];
  allSubjects: boolean;
  subjectNames: string[];
  includeInFinal: boolean;
  includeInReportCard: boolean;
  isActive: boolean;
  notes?: string;
  createdAt?: string;
}

export interface WeightingConfig {
  id?: string;
  weightedEnabled: boolean;
  strictTotalValidation: boolean;
  classLevelOverrides: Record<string, EducationLevel>;
  /** Optional default category weight templates (0–100) for quick setup */
  categoryWeights: Record<string, number>;
  /** Optional display-only inclusion toggles for legacy virtual assessments (e.g. 'legacy::mid-term': true) */
  legacyReportCardInclusion?: Record<string, boolean>;
}

export const CBC_20_80_CATEGORY_WEIGHTS: Record<string, number> = {
  'Topic / Unit (AoI 0–3)': 20,
  Observation: 5,
  'Conversation / Oral': 5,
  'Product / Portfolio': 10,
  Coursework: 20,
  Assignment: 10,
  'Mid-Term': 20,
  'Controlled Assessment Task (CAT)': 80,
  'End of Term': 80,
};

export const DEFAULT_WEIGHTING_CONFIG: WeightingConfig = {
  weightedEnabled: false,
  strictTotalValidation: true,
  classLevelOverrides: {},
  categoryWeights: {
    'Beginning of Term': 10,
    'Topic / Unit (AoI 0–3)': 20,
    Coursework: 15,
    Assignment: 10,
    'Mid-Term': 20,
    'Practical Work': 10,
    Project: 5,
    'Controlled Assessment Task (CAT)': 80,
    'End of Term': 30,
  },
};

export function inferEducationLevel(
  classLabel: string | undefined,
  overrides?: Record<string, EducationLevel>,
  classId?: string
): EducationLevel {
  if (overrides) {
    if (classId && overrides[classId]) return overrides[classId];
    const cleanKey = (classLabel || '').trim().toLowerCase();
    if (cleanKey) {
      for (const [k, lvl] of Object.entries(overrides)) {
        if (k.trim().toLowerCase() === cleanKey) return lvl;
      }
    }
  }
  const s = (classLabel || '').toLowerCase();
  if (
    /\b(nursery|pre[\s-]*primary|baby|middle|top|kg\s*\d*|kindergarten|reception|daycare|ecde|play\s*group|toddler|pp\s*\d*)\b/.test(
      s
    )
  ) {
    return 'nursery';
  }
  if (
    /\b(s\.?\s*[1-6]|senior\s*[1-6]|form\s*[1-6]|secondary|high\s*school|o[\s-]*level|a[\s-]*level|grade\s*(7|8|9|10|11|12)|jss|year\s*(7|8|9|10|11|12|13))\b/.test(
      s
    )
  ) {
    return 'secondary';
  }
  return 'primary';
}

export function resolveGrade(score: number, bands: GradeBand[]): GradeBand {
  if (!Array.isArray(bands) || bands.length === 0) {
    return { grade: '-', minScore: 0, maxScore: 100, points: 0, remark: '' };
  }
  const normalized = Math.round(Number(score || 0) * 1000) / 1000;
  const exact = bands.find((b) => normalized >= b.minScore && normalized <= b.maxScore);
  if (exact) return exact;
  // For decimal scores falling between integer band bounds (e.g., 59.7 between 50–59 and 60–69),
  // place them in the lower band rather than rounding up to the next grade.
  const floored = Math.floor(normalized);
  const byFloor = bands.find((b) => floored >= b.minScore && floored <= b.maxScore);
  if (byFloor) return byFloor;
  const sorted = [...bands].sort((a, b) => b.minScore - a.minScore);
  if (normalized >= sorted[0].minScore) return sorted[0];
  return sorted[sorted.length - 1];
}

function hasCbcBandGrades(bands?: GradeBand[]): boolean {
  if (!Array.isArray(bands) || bands.length !== 5) return false;
  const grades = new Set(bands.map((b) => String(b.grade || '').trim().toUpperCase()));
  return (
    grades.has('A') &&
    grades.has('B') &&
    grades.has('C') &&
    grades.has('D') &&
    grades.has('E') &&
    !grades.has('F')
  );
}

export function isCbcScale(scale?: Partial<GradingScaleConfig> | null): boolean {
  if (!scale || scale.numericOnly) return false;
  if (scale.scaleKind === 'cbc') return true;
  if (/\bcbc\b|competency/i.test(scale.name || '')) return true;
  return hasCbcBandGrades(scale.bands);
}

export function scaleUsesPoints(scale?: Partial<GradingScaleConfig> | null): boolean {
  if (!scale) return true;
  return !scale.numericOnly && !scale.hidePoints && !isCbcScale(scale);
}

/**
 * Formats a grading scale name for display on learner report cards without
 * automatically stamping education level labels like "Nursery" onto 0–100 reports.
 */
export function formatReportScaleLabel(scale?: Partial<GradingScaleConfig> | null): string {
  const raw = String(scale?.name || '').trim();
  if (!raw) return scale?.numericOnly ? '0–100 Scale' : '';
  if (scale?.numericOnly && /^nursery(\s*\(0[–-]100\))?$/i.test(raw)) {
    return '0–100 Scale';
  }
  return raw;
}

const LEGACY_CBC_D_BY =
  'Demonstrates a minimum level of competency by applying the acquired knowledge and skills in real life situations.';
const LEGACY_CBC_E_BY =
  'Demonstrates below the basic level of competency by applying the acquired knowledge and skills in real life situations.';

function enrichScaleBands(bands: GradeBand[], cbcMode: boolean): GradeBand[] {
  if (!cbcMode) return bands;
  const cbcByGrade = new Map(UGANDA_CBC_AE_SCALE.map((b) => [b.grade.toUpperCase(), b]));
  return bands.map((b) => {
    const key = String(b.grade || '').trim().toUpperCase();
    const ref = cbcByGrade.get(key);
    let descriptor = b.descriptor || ref?.descriptor;
    if (key === 'D' && descriptor === LEGACY_CBC_D_BY && ref?.descriptor) descriptor = ref.descriptor;
    if (key === 'E' && descriptor === LEGACY_CBC_E_BY && ref?.descriptor) descriptor = ref.descriptor;
    return {
      ...b,
      points: 0,
      remark: b.remark || ref?.remark || '',
      descriptor,
    };
  });
}

export function parseScaleRecord(rec: SectorRecord): GradingScaleConfig {
  const rawBands = rec.schoolMeta?.bands;
  const level = (rec.schoolMeta?.educationLevel as string | undefined) || 'default';
  const classId = rec.schoolMeta?.classId ? String(rec.schoolMeta.classId) : undefined;
  const className = rec.schoolMeta?.className ? String(rec.schoolMeta.className) : undefined;
  const name = rec.title || 'Standard Letter (A–F)';
  const numericOnly =
    rec.schoolMeta?.numericOnly !== undefined
      ? Boolean(rec.schoolMeta.numericOnly)
      : level === 'nursery' || /nursery/i.test(name);
  const bandsInput: GradeBand[] = Array.isArray(rawBands) && rawBands.length > 0 ? rawBands : LETTER_SCALE;
  const explicitKind = rec.schoolMeta?.scaleKind as GradingScaleKind | undefined;
  const detectedCbc =
    !numericOnly &&
    (explicitKind === 'cbc' || /\bcbc\b|competency/i.test(name) || hasCbcBandGrades(bandsInput));
  const hidePoints =
    rec.schoolMeta?.hidePoints !== undefined ? Boolean(rec.schoolMeta.hidePoints) : detectedCbc;
  const scaleKind: GradingScaleKind = numericOnly
    ? 'numeric'
    : detectedCbc
    ? 'cbc'
    : explicitKind || 'standard';

  return {
    id: rec.id,
    name,
    educationLevel: level,
    classId,
    className,
    numericOnly,
    hidePoints,
    scaleKind,
    bands: enrichScaleBands(bandsInput, detectedCbc),
    updatedAt: rec.updatedAt,
  };
}

export function resolveScaleForLevel(
  level: EducationLevel,
  scaleRecords: SectorRecord[]
): GradingScaleConfig {
  const parsed = scaleRecords.map(parseScaleRecord);
  const levelMatch = parsed.find((s) => s.educationLevel === level && !s.classId);
  if (levelMatch) return levelMatch;

  if (level === 'nursery') {
    const defaultMatch = parsed.find((s) => (!s.educationLevel || s.educationLevel === 'default') && !s.classId);
    if (defaultMatch) return { ...defaultMatch, educationLevel: level };
    return {
      name: '0–100 Scale',
      educationLevel: 'nursery',
      numericOnly: true,
      hidePoints: false,
      scaleKind: 'numeric',
      bands: NURSERY_SCALE,
    };
  }

  // Primary & Secondary preserve existing default/legacy scale record seamlessly
  const defaultMatch = parsed.find((s) => (!s.educationLevel || s.educationLevel === 'default') && !s.classId);
  if (defaultMatch) return { ...defaultMatch, educationLevel: level };

  return {
    name: 'Standard Letter (A–F)',
    educationLevel: level,
    numericOnly: false,
    hidePoints: false,
    scaleKind: 'standard',
    bands: LETTER_SCALE,
  };
}

export function resolveScaleForClassOrLevel(params: {
  level: EducationLevel;
  scaleRecords: SectorRecord[];
  classId?: string;
  classLabel?: string;
}): GradingScaleConfig {
  const { level, scaleRecords, classId, classLabel } = params;
  const parsed = scaleRecords.map(parseScaleRecord);
  const cleanLabel = (classLabel || '').trim().toLowerCase();

  const classMatch = parsed.find((s) => {
    if (classId && (s.classId === classId || s.educationLevel === `class:${classId}`)) return true;
    if (cleanLabel && s.className && s.className.trim().toLowerCase() === cleanLabel) return true;
    return false;
  });
  if (classMatch) return classMatch;

  return resolveScaleForLevel(level, scaleRecords);
}

export function resolveDefaultScale(scaleRecords: SectorRecord[]): GradingScaleConfig {
  const parsed = scaleRecords.map(parseScaleRecord);
  const defaultMatch = parsed.find((s) => (!s.educationLevel || s.educationLevel === 'default') && !s.classId);
  if (defaultMatch) return defaultMatch;
  return {
    name: 'Standard Letter (A–F)',
    educationLevel: 'default',
    numericOnly: false,
    hidePoints: false,
    scaleKind: 'standard',
    bands: LETTER_SCALE,
  };
}

export function parseWeightingConfig(records: SectorRecord[]): WeightingConfig {
  const rec = records[0];
  if (!rec?.schoolMeta) return { ...DEFAULT_WEIGHTING_CONFIG, legacyReportCardInclusion: {} };
  return {
    id: rec.id,
    weightedEnabled: Boolean(rec.schoolMeta.weightedEnabled),
    strictTotalValidation: rec.schoolMeta.strictTotalValidation !== false,
    classLevelOverrides:
      rec.schoolMeta.classLevelOverrides && typeof rec.schoolMeta.classLevelOverrides === 'object'
        ? { ...rec.schoolMeta.classLevelOverrides }
        : {},
    categoryWeights:
      rec.schoolMeta.categoryWeights && typeof rec.schoolMeta.categoryWeights === 'object'
        ? { ...rec.schoolMeta.categoryWeights }
        : { ...DEFAULT_WEIGHTING_CONFIG.categoryWeights },
    legacyReportCardInclusion:
      rec.schoolMeta.legacyReportCardInclusion && typeof rec.schoolMeta.legacyReportCardInclusion === 'object'
        ? { ...rec.schoolMeta.legacyReportCardInclusion }
        : {},
  };
}

export function parseCustomAssessment(rec: SectorRecord): CustomAssessment {
  const m = rec.schoolMeta || {};
  const category = String(m.category || rec.category || 'Other');
  const maxMarks = Math.max(1, Number(m.maxMarks || 100));
  const isDiag = Boolean(m.isDiagnostic) || category.toLowerCase() === 'diagnostic';
  const rawScoringMode = m.scoringMode as AssessmentScoringMode | undefined;
  const scoringMode: AssessmentScoringMode =
    rawScoringMode === 'ncdc_0_3' || (maxMarks === 3 && /0[\s–-]3|aoi|topic/i.test(category))
      ? 'ncdc_0_3'
      : 'marks';
  const learningOutcomes = Array.isArray(m.learningOutcomes)
    ? m.learningOutcomes.map((x: unknown) => String(x || '').trim()).filter(Boolean)
    : undefined;
  return {
    id: rec.id,
    name: rec.title || 'Assessment',
    category,
    scoringMode,
    evidenceType: m.evidenceType ? String(m.evidenceType) : undefined,
    subjectTopic: m.subjectTopic ? String(m.subjectTopic).trim() : undefined,
    topicCompetency: m.topicCompetency ? String(m.topicCompetency).trim() : undefined,
    learningOutcomes: learningOutcomes && learningOutcomes.length > 0 ? learningOutcomes : undefined,
    academicYear: String(m.academicYear || (rec.date ? rec.date.slice(0, 4) : String(new Date().getFullYear()))),
    termId: String(m.termId || 'term1'),
    termName: String(m.termName || 'Term 1'),
    allClasses: m.allClasses !== false,
    classIds: Array.isArray(m.classIds) ? m.classIds.map(String) : [],
    classNames: Array.isArray(m.classNames) ? m.classNames.map(String) : [],
    allSubjects: m.allSubjects !== false,
    subjectNames: Array.isArray(m.subjectNames) ? m.subjectNames.map(String) : [],
    maxMarks,
    assessmentDate: String(m.assessmentDate || rec.date || ''),
    contributionPercent: Math.max(0, Number(m.contributionPercent ?? 0)),
    includeInFinal: isDiag ? false : m.includeInFinal !== false,
    includeInReportCard: m.includeInReportCard === true,
    isDiagnostic: isDiag,
    notes: rec.notes,
  };
}

export function parseCustomExamType(rec: SectorRecord): CustomExamType {
  const m = rec.schoolMeta || {};
  return {
    id: rec.id,
    name: String(rec.title || 'Exam').trim(),
    maxMarks: Math.max(1, Number(m.maxMarks || rec.amount || 100)),
    allClasses: m.allClasses !== false,
    classIds: Array.isArray(m.classIds) ? m.classIds.map(String) : [],
    classNames: Array.isArray(m.classNames) ? m.classNames.map(String) : [],
    allSubjects: m.allSubjects !== false,
    subjectNames: Array.isArray(m.subjectNames) ? m.subjectNames.map(String) : [],
    includeInFinal: m.includeInFinal !== false,
    includeInReportCard: m.includeInReportCard === true,
    isActive: m.isActive !== false && rec.status !== 'Inactive',
    notes: rec.notes ? String(rec.notes) : undefined,
    createdAt: rec.createdAt,
  };
}

export function examTypeAppliesToClass(
  examType: Pick<CustomExamType, 'allClasses' | 'classIds' | 'classNames'>,
  classId: string | undefined,
  classLabel: string | undefined
): boolean {
  if (examType.allClasses) return true;
  if (classId && examType.classIds.includes(classId)) return true;
  const cleanLabel = (classLabel || '').trim().toLowerCase();
  if (!cleanLabel) return examType.classIds.length === 0 && examType.classNames.length === 0;
  return examType.classNames.some((cn) => {
    const c = cn.trim().toLowerCase();
    return c === cleanLabel || cleanLabel.includes(c) || c.includes(cleanLabel);
  });
}

export function examTypeAppliesToSubject(
  examType: Pick<CustomExamType, 'allSubjects' | 'subjectNames'>,
  subjectName: string
): boolean {
  if (examType.allSubjects) return true;
  const clean = subjectName.trim().toLowerCase();
  return examType.subjectNames.some((sn) => sn.trim().toLowerCase() === clean);
}

export function parseStudentComment(rec: SectorRecord): StudentTermCommentRecord {
  const m = rec.schoolMeta || {};
  return {
    id: rec.id,
    studentId: String(m.studentId || ''),
    termId: String(m.termId || ''),
    academicYear: String(m.academicYear || ''),
    classTeacherComment: String(m.classTeacherComment || ''),
    headTeacherComment: String(m.headTeacherComment || ''),
    conductRemark: m.conductRemark ? String(m.conductRemark) : undefined,
    attendanceDays: m.attendanceDays ? String(m.attendanceDays) : undefined,
    competencies: Array.isArray(m.competencies) ? m.competencies : [],
  };
}

export function assessmentAppliesToClass(
  assessment: CustomAssessment,
  classId: string | undefined,
  classLabel: string | undefined
): boolean {
  if (assessment.allClasses) return true;
  if (classId && assessment.classIds.includes(classId)) return true;
  const cleanLabel = (classLabel || '').trim().toLowerCase();
  if (!cleanLabel) return assessment.classIds.length === 0 && assessment.classNames.length === 0;
  return assessment.classNames.some((cn) => {
    const c = cn.trim().toLowerCase();
    return c === cleanLabel || cleanLabel.includes(c) || c.includes(cleanLabel);
  });
}

export function assessmentAppliesToSubject(assessment: CustomAssessment, subjectName: string): boolean {
  if (assessment.allSubjects) return true;
  const clean = subjectName.trim().toLowerCase();
  return assessment.subjectNames.some((sn) => sn.trim().toLowerCase() === clean);
}

export function getAssessmentWeightValidation(assessments: CustomAssessment[]): {
  totalPercent: number;
  includedCount: number;
  diagnosticCount: number;
  excludedCount: number;
  isValid: boolean;
  status: 'valid' | 'under' | 'over' | 'empty';
  message: string;
} {
  const included = assessments.filter((a) => a.includeInFinal && !a.isDiagnostic);
  const diagnosticCount = assessments.filter((a) => a.isDiagnostic).length;
  const excludedCount = assessments.filter((a) => !a.includeInFinal && !a.isDiagnostic).length;
  const totalPercent = Math.round(included.reduce((s, a) => s + (Number(a.contributionPercent) || 0), 0) * 100) / 100;

  if (included.length === 0) {
    return {
      totalPercent: 0,
      includedCount: 0,
      diagnosticCount,
      excludedCount,
      isValid: false,
      status: 'empty',
      message: 'No assessments are currently included in final term calculations.',
    };
  }
  if (Math.abs(totalPercent - 100) < 0.01) {
    return {
      totalPercent: 100,
      includedCount: included.length,
      diagnosticCount,
      excludedCount,
      isValid: true,
      status: 'valid',
      message: 'Total weight equals 100% — ready for weighted final calculations.',
    };
  }
  if (totalPercent < 100) {
    const diff = Math.round((100 - totalPercent) * 100) / 100;
    return {
      totalPercent,
      includedCount: included.length,
      diagnosticCount,
      excludedCount,
      isValid: false,
      status: 'under',
      message: `Total weight is ${totalPercent}% (${diff}% remaining to reach 100%).`,
    };
  }
  const diff = Math.round((totalPercent - 100) * 100) / 100;
  return {
    totalPercent,
    includedCount: included.length,
    diagnosticCount,
    excludedCount,
    isValid: false,
    status: 'over',
    message: `Total weight is ${totalPercent}% (${diff}% over 100% — please adjust weights).`,
  };
}

export interface MarkEntryCell {
  entryId: string;
  rawScore: number;
  maxMarks: number;
  percent: number;
  weightedContribution: number;
  includedInFinal: boolean;
  isDiagnostic: boolean;
  snapshotGrade?: string;
  snapshotRemark?: string;
  snapshotPoints?: number;
  teacherRemark?: string;
  /** Optional CBC per-learner achieved syllabus learning outcomes */
  achievedOutcomes?: string[];
  /** Optional CBC per-learner evidence approach override (Observation / Conversation / Product / Triangulation) */
  evidenceTypeOverride?: string;
  date?: string;
}

export interface ConsolidatedSubjectResult {
  subject: string;
  byAssessment: Record<string, MarkEntryCell | null>;
  /** Normalized 0–100 score used internally for grading & cross-subject totals */
  finalPercent: number | null;
  /** Actual raw mark for display (equals single exam raw mark if 1 mark exists, or normalized score out of 100 when combined) */
  displayRawScore: number | null;
  /** Max marks matching displayRawScore (e.g. 50 for a single /50 exam, or 100 for combined term total) */
  displayMaxMarks: number;
  topicScore03Avg: number | null;
  topicCount03: number;
  weightCovered: number;
  /** Total included records used to compute finalPercent (includes standard/custom exam marks) */
  assessmentCount: number;
  /** Count of ONLY genuine, saved, non-virtual assessment records from MK_ASSESSMENTS that have a mark for this learner/subject */
  linkedAssessmentCount: number;
  /** Count of genuine non-virtual assessment records included in final calculation */
  linkedIncludedCount: number;
  grade: GradeBand | null;
  calculationMode: 'weighted' | 'average';
}

export interface ConsolidatedStudentRow {
  student: SectorRecord;
  educationLevel: EducationLevel;
  scale: GradingScaleConfig;
  subjectResults: ConsolidatedSubjectResult[];
  total: number;
  maxTotal: number;
  average: number;
  totalPoints: number;
  overallGrade: GradeBand | null;
  position: number;
  comment: StudentTermCommentRecord | null;
}

export function entryMatchesYear(entry: SectorRecord, academicYear: string): boolean {
  if (!academicYear || academicYear === 'all') return true;
  const metaYear = entry.schoolMeta?.academicYear ? String(entry.schoolMeta.academicYear).trim() : '';
  if (metaYear) return metaYear === academicYear;
  if (entry.date && /^\d{4}/.test(entry.date)) return entry.date.slice(0, 4) === academicYear;
  return true;
}

export function computeMarkScorePercent(entry: SectorRecord, fallbackMaxMarks = 100): {
  rawScore: number;
  maxMarks: number;
  percent: number;
} {
  const rawMeta = entry.schoolMeta?.maxMarks;
  const maxParsed = Number(rawMeta ?? fallbackMaxMarks ?? 100);
  const maxMarks = Number.isFinite(maxParsed) && maxParsed > 0 ? maxParsed : 100;
  const hasMetaRaw =
    entry.schoolMeta?.rawScore !== undefined &&
    entry.schoolMeta?.rawScore !== null &&
    String(entry.schoolMeta.rawScore).trim() !== '' &&
    Number.isFinite(Number(entry.schoolMeta.rawScore));
  const rawScore = hasMetaRaw ? Number(entry.schoolMeta!.rawScore) : Number(entry.amount);
  const safeRaw = Number.isFinite(rawScore) ? rawScore : 0;
  // Legacy entries store percentage directly in `amount`
  const percent = hasMetaRaw
    ? Math.min(100, Math.max(0, (safeRaw / maxMarks) * 100))
    : Math.min(100, Math.max(0, Number.isFinite(Number(entry.amount)) ? Number(entry.amount) : 0));
  return {
    rawScore: Math.round(safeRaw * 100) / 100,
    maxMarks,
    percent: Math.round(percent * 10) / 10,
  };
}

/**
 * Builds combined assessment columns for a given term + year:
 * merges custom assessments with any virtual legacy assessments discovered in markEntries
 * so existing marks are ALWAYS preserved and shown.
 */
export function buildTermAssessments(params: {
  customAssessments: CustomAssessment[];
  customExamTypes?: CustomExamType[];
  markEntries: SectorRecord[];
  termId: string;
  termName: string;
  academicYear: string;
  classId?: string;
  classLabel?: string;
  subjectName?: string; // if omitted, returns assessments across all subjects
  legacyReportCardInclusion?: Record<string, boolean>;
}): CustomAssessment[] {
  const {
    customAssessments,
    customExamTypes = [],
    markEntries,
    termId,
    termName,
    academicYear,
    classId,
    classLabel,
    subjectName,
    legacyReportCardInclusion,
  } = params;

  const matchedCustom = customAssessments.filter((a) => {
    if (termId && termId !== 'all' && a.termId !== termId) return false;
    if (academicYear && academicYear !== 'all' && a.academicYear && a.academicYear !== academicYear) return false;
    if (classId && classId !== 'all' && !assessmentAppliesToClass(a, classId, classLabel)) return false;
    if (subjectName && subjectName !== 'all' && !assessmentAppliesToSubject(a, subjectName)) return false;
    return true;
  });

  // Sort chronologically / logical order
  const categoryOrder: Record<string, number> = {
    'Beginning of Term': 1,
    'Topic / Unit (AoI 0–3)': 2,
    Observation: 3,
    'Conversation / Oral': 4,
    'Product / Portfolio': 5,
    Coursework: 6,
    Assignment: 7,
    Homework: 8,
    'Weekly Test': 9,
    'Monthly Test': 10,
    'Mid-Term': 11,
    'Practical Work': 12,
    Project: 13,
    'Quiz / Continuous': 14,
    'Controlled Assessment Task (CAT)': 15,
    'End of Term': 16,
    Diagnostic: 17,
    Other: 18,
  };

  const customIds = new Set(matchedCustom.map((a) => a.id));
  const examTypesById = new Map(customExamTypes.map((et) => [et.id, et]));
  const examTypesByName = new Map(customExamTypes.map((et) => [et.name.trim().toLowerCase(), et]));
  const virtualMap = new Map<string, CustomAssessment>();

  for (const m of markEntries) {
    const mTermId = String(m.schoolMeta?.termId || 'term1');
    const mTermName = String(m.schoolMeta?.termName || termName || 'Term 1');
    if (termId && termId !== 'all' && mTermId !== termId) continue;
    if (!entryMatchesYear(m, academicYear)) continue;
    const aid = m.schoolMeta?.assessmentId ? String(m.schoolMeta.assessmentId) : '';
    if (aid && customIds.has(aid)) continue;
    if (subjectName && subjectName !== 'all') {
      const mSubj = String(m.schoolMeta?.subject || '').trim().toLowerCase();
      if (mSubj !== subjectName.trim().toLowerCase()) continue;
    }

    const etId = m.schoolMeta?.examTypeId ? String(m.schoolMeta.examTypeId) : '';
    const examType = String(m.schoolMeta?.examType || 'End of Term').trim();
    const matchedCustomEt =
      (etId ? examTypesById.get(etId) : undefined) || examTypesByName.get(examType.toLowerCase());
    const vTermPrefix = termId === 'all' ? `${mTermId}::` : '';

    if (matchedCustomEt) {
      const baseKey = `examtype::${matchedCustomEt.id}`;
      const vKey = `${vTermPrefix}${baseKey}`;
      if (!virtualMap.has(vKey)) {
        const overrideFlag = legacyReportCardInclusion?.[baseKey] ?? legacyReportCardInclusion?.[vKey];
        virtualMap.set(vKey, {
          id: vKey,
          name: matchedCustomEt.name,
          category: matchedCustomEt.name,
          academicYear: academicYear === 'all' ? String(m.schoolMeta?.academicYear || '') : academicYear,
          termId: termId === 'all' ? mTermId : termId,
          termName: termId === 'all' ? mTermName : termName,
          allClasses: matchedCustomEt.allClasses,
          classIds: matchedCustomEt.classIds,
          classNames: matchedCustomEt.classNames,
          allSubjects: matchedCustomEt.allSubjects,
          subjectNames: matchedCustomEt.subjectNames,
          maxMarks: matchedCustomEt.maxMarks || Number(m.schoolMeta?.maxMarks || 100),
          assessmentDate: m.date || '',
          contributionPercent: 0,
          includeInFinal: matchedCustomEt.includeInFinal,
          includeInReportCard:
            overrideFlag !== undefined ? Boolean(overrideFlag) : matchedCustomEt.includeInReportCard,
          isDiagnostic: !matchedCustomEt.includeInFinal,
          isLegacyVirtual: true,
          isCustomExamType: true,
          customExamTypeId: matchedCustomEt.id,
          legacyExamType: matchedCustomEt.name,
        });
      }
      continue;
    }

    const baseKey = `legacy::${examType.toLowerCase()}`;
    const vKey = `${vTermPrefix}${baseKey}`;
    if (!virtualMap.has(vKey)) {
      const explicitReportFlag = legacyReportCardInclusion?.[baseKey] ?? legacyReportCardInclusion?.[vKey];
      const defaultReportFlag = true;
      virtualMap.set(vKey, {
        id: vKey,
        name: examType,
        category: examType,
        academicYear: academicYear === 'all' ? String(m.schoolMeta?.academicYear || '') : academicYear,
        termId: termId === 'all' ? mTermId : termId,
        termName: termId === 'all' ? mTermName : termName,
        allClasses: true,
        classIds: [],
        classNames: [],
        allSubjects: true,
        subjectNames: [],
        maxMarks: Number(m.schoolMeta?.maxMarks || 100),
        assessmentDate: m.date || '',
        contributionPercent: 0,
        includeInFinal: examType.toLowerCase() !== 'diagnostic',
        includeInReportCard:
          explicitReportFlag !== undefined ? Boolean(explicitReportFlag) : defaultReportFlag,
        isDiagnostic: examType.toLowerCase() === 'diagnostic',
        isLegacyVirtual: true,
        legacyExamType: examType,
      });
    }
  }

  return [...matchedCustom, ...Array.from(virtualMap.values())].sort((a, b) => {
    const oa = categoryOrder[a.category] ?? 99;
    const ob = categoryOrder[b.category] ?? 99;
    if (oa !== ob) return oa - ob;
    if (a.assessmentDate && b.assessmentDate && a.assessmentDate !== b.assessmentDate) {
      return a.assessmentDate.localeCompare(b.assessmentDate);
    }
    return a.name.localeCompare(b.name);
  });
}

export function findEntryForStudentAssessment(
  markEntries: SectorRecord[],
  studentId: string,
  termId: string,
  academicYear: string,
  subjectName: string,
  assessment: CustomAssessment
): SectorRecord | undefined {
  const cleanSubj = subjectName.trim().toLowerCase();
  return markEntries.find((m) => {
    if (m.schoolMeta?.studentId !== studentId) return false;
    if (termId && termId !== 'all') {
      if (m.schoolMeta?.termId !== termId) return false;
    } else if (assessment.termId && assessment.termId !== 'all' && m.schoolMeta?.termId !== assessment.termId) {
      return false;
    }
    if (!entryMatchesYear(m, academicYear)) return false;
    if (String(m.schoolMeta?.subject || '').trim().toLowerCase() !== cleanSubj) return false;
    if (assessment.isCustomExamType && assessment.customExamTypeId) {
      if (m.schoolMeta?.assessmentId) return false;
      if (m.schoolMeta?.examTypeId === assessment.customExamTypeId) return true;
      return (
        String(m.schoolMeta?.examType || '').trim().toLowerCase() ===
        (assessment.legacyExamType || assessment.name).trim().toLowerCase()
      );
    }
    if (assessment.isLegacyVirtual) {
      if (m.schoolMeta?.assessmentId) return false;
      return String(m.schoolMeta?.examType || '').trim().toLowerCase() === (assessment.legacyExamType || assessment.name).trim().toLowerCase();
    }
    if (m.schoolMeta?.assessmentId === assessment.id) return true;
    return false;
  });
}

export function buildConsolidatedResults(params: {
  students: SectorRecord[];
  subjects: string[];
  assessments: CustomAssessment[];
  markEntries: SectorRecord[];
  termId: string;
  academicYear: string;
  weighting: WeightingConfig;
  scaleRecords: SectorRecord[];
  comments: StudentTermCommentRecord[];
  classes: SectorRecord[];
}): ConsolidatedStudentRow[] {
  const { students, subjects, assessments, markEntries, termId, academicYear, weighting, scaleRecords, comments, classes } =
    params;

  const classIdByLabel = new Map<string, string>();
  for (const c of classes) {
    classIdByLabel.set(c.title.trim().toLowerCase(), c.id);
    if (c.subtitle) {
      classIdByLabel.set(`${c.title.trim()} · ${c.subtitle.trim()}`.toLowerCase(), c.id);
    }
  }

  const rows: ConsolidatedStudentRow[] = students.map((stu) => {
    const classLabel = (stu.subtitle || '').trim();
    const matchedClassId =
      classIdByLabel.get(classLabel.toLowerCase()) ||
      classes.find((c) => classLabel.toLowerCase().includes(c.title.trim().toLowerCase()))?.id;
    const educationLevel = inferEducationLevel(classLabel, weighting.classLevelOverrides, matchedClassId);
    const scale = resolveScaleForClassOrLevel({
      level: educationLevel,
      scaleRecords,
      classId: matchedClassId,
      classLabel,
    });
    const stuComment =
      comments.find(
        (c) =>
          c.studentId === stu.id &&
          (!termId || termId === 'all' || c.termId === termId) &&
          (!academicYear || academicYear === 'all' || !c.academicYear || c.academicYear === academicYear)
      ) || null;

    const subjectResults: ConsolidatedSubjectResult[] = subjects.map((subj) => {
      const applicableAssessments = assessments.filter(
        (a) => assessmentAppliesToClass(a, matchedClassId, classLabel) && assessmentAppliesToSubject(a, subj)
      );
      const byAssessment: Record<string, MarkEntryCell | null> = {};
      let weightedSum = 0;
      let weightCovered = 0;
      let includedPercentSum = 0;
      let includedCount = 0;
      let linkedAssessmentCount = 0;
      let linkedIncludedCount = 0;
      let singleIncludedRaw: number | null = null;
      let singleIncludedMax = 100;
      let anyHasWeight = false;
      let topic03Sum = 0;
      let topic03Count = 0;

      for (const assess of applicableAssessments) {
        const entry = findEntryForStudentAssessment(markEntries, stu.id, termId, academicYear, subj, assess);
        if (!entry) {
          byAssessment[assess.id] = null;
          continue;
        }
        const metaRaw = entry.schoolMeta?.rawScore;
        const hasValidMetaRaw =
          metaRaw !== undefined &&
          metaRaw !== null &&
          String(metaRaw).trim() !== '' &&
          Number.isFinite(Number(metaRaw));
        const hasValidAmount =
          entry.amount !== undefined &&
          entry.amount !== null &&
          Number.isFinite(Number(entry.amount));
        if (!hasValidMetaRaw && !hasValidAmount) {
          byAssessment[assess.id] = null;
          continue;
        }
        const { rawScore, maxMarks, percent } = computeMarkScorePercent(entry, assess.maxMarks);
        if (!Number.isFinite(rawScore) || !Number.isFinite(percent)) {
          byAssessment[assess.id] = null;
          continue;
        }
        const included = assess.includeInFinal && !assess.isDiagnostic;
        const w = included ? Number(assess.contributionPercent || 0) : 0;
        if (included && w > 0) anyHasWeight = true;
        const weightedContribution = included && w > 0 ? Math.round(((percent * w) / 100) * 100) / 100 : 0;
        const achievedOutcomes = Array.isArray(entry.schoolMeta?.achievedOutcomes)
          ? entry.schoolMeta.achievedOutcomes.map((x: unknown) => String(x || '').trim()).filter(Boolean)
          : undefined;
        const evidenceTypeOverride = entry.schoolMeta?.evidenceTypeOverride
          ? String(entry.schoolMeta.evidenceTypeOverride).trim()
          : undefined;
        byAssessment[assess.id] = {
          entryId: entry.id,
          rawScore,
          maxMarks,
          percent,
          weightedContribution,
          includedInFinal: included,
          isDiagnostic: assess.isDiagnostic,
          snapshotGrade: entry.schoolMeta?.grade ? String(entry.schoolMeta.grade) : undefined,
          snapshotRemark: entry.schoolMeta?.remark ? String(entry.schoolMeta.remark) : undefined,
          snapshotPoints:
            entry.schoolMeta?.points !== undefined ? Number(entry.schoolMeta.points) : undefined,
          teacherRemark: entry.schoolMeta?.teacherRemark ? String(entry.schoolMeta.teacherRemark) : undefined,
          achievedOutcomes: achievedOutcomes && achievedOutcomes.length > 0 ? achievedOutcomes : undefined,
          evidenceTypeOverride: evidenceTypeOverride || undefined,
          date: entry.date,
        };
        if (!assess.isLegacyVirtual) {
          linkedAssessmentCount += 1;
          if (included) linkedIncludedCount += 1;
        }
        if (assess.scoringMode === 'ncdc_0_3' || assess.maxMarks === 3) {
          topic03Sum += Math.min(3, Math.max(0, rawScore));
          topic03Count += 1;
        }
        if (included) {
          includedPercentSum += percent;
          includedCount += 1;
          if (includedCount === 1) {
            singleIncludedRaw = rawScore;
            singleIncludedMax = maxMarks;
          } else {
            singleIncludedRaw = null;
            singleIncludedMax = 100;
          }
          if (w > 0) {
            weightedSum += (percent * w) / 100;
            weightCovered += w;
          }
        }
      }

      const useWeighted = weighting.weightedEnabled && anyHasWeight && weightCovered > 0;
      let finalPercent: number | null = null;
      if (includedCount > 0) {
        if (useWeighted) {
          finalPercent = Math.round(weightedSum * 10) / 10;
        } else {
          finalPercent = Math.round((includedPercentSum / includedCount) * 10) / 10;
        }
      }

      const displayRawScore =
        finalPercent === null
          ? null
          : includedCount === 1 && !useWeighted && singleIncludedRaw !== null
          ? singleIncludedRaw
          : finalPercent;
      const displayMaxMarks =
        includedCount === 1 && !useWeighted && singleIncludedRaw !== null ? singleIncludedMax : 100;

      return {
        subject: subj,
        byAssessment,
        finalPercent,
        displayRawScore,
        displayMaxMarks,
        topicScore03Avg: topic03Count > 0 ? Math.round((topic03Sum / topic03Count) * 10) / 10 : null,
        topicCount03: topic03Count,
        weightCovered: Math.round(weightCovered * 100) / 100,
        assessmentCount: includedCount,
        linkedAssessmentCount,
        linkedIncludedCount,
        grade: finalPercent !== null ? resolveGrade(finalPercent, scale.bands) : null,
        calculationMode: useWeighted ? 'weighted' : 'average',
      };
    });

    const scoredSubjects = subjectResults.filter((sr) => sr.finalPercent !== null);
    const total = Math.round(scoredSubjects.reduce((s, r) => s + (r.finalPercent || 0), 0) * 10) / 10;
    const maxTotal = scoredSubjects.length * 100;
    const average = scoredSubjects.length > 0 ? Math.round((total / scoredSubjects.length) * 10) / 10 : 0;
    const totalPoints = scaleUsesPoints(scale)
      ? scoredSubjects.reduce((s, r) => s + (r.grade?.points || 0), 0)
      : 0;
    const overallGrade = scoredSubjects.length > 0 ? resolveGrade(average, scale.bands) : null;

    return {
      student: stu,
      educationLevel,
      scale,
      subjectResults,
      total,
      maxTotal,
      average,
      totalPoints,
      overallGrade,
      position: 0,
      comment: stuComment,
    };
  });

  const ranked = rows.filter((r) => r.subjectResults.some((sr) => sr.finalPercent !== null)).sort((a, b) => b.total - a.total);
  ranked.forEach((r, idx) => {
    if (idx > 0 && Math.abs(r.total - ranked[idx - 1].total) < 0.01) {
      r.position = ranked[idx - 1].position;
    } else {
      r.position = idx + 1;
    }
  });

  return rows.sort((a, b) => {
    if (a.position && b.position) return a.position - b.position;
    if (a.position) return -1;
    if (b.position) return 1;
    return a.student.title.localeCompare(b.student.title);
  });
}

export function formatCleanNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatRawMark(rawScore: number, maxMarks: number): string {
  return `${formatCleanNumber(rawScore)}/${formatCleanNumber(maxMarks)}`;
}

export function formatFinalMark(sr: ConsolidatedSubjectResult): string {
  if (sr.finalPercent === null) return '—';
  const score = sr.displayRawScore ?? sr.finalPercent;
  const max = sr.displayMaxMarks || 100;
  return formatRawMark(score, max);
}

export function formatResultForScale(params: {
  rawScore: number;
  maxMarks: number;
  percent: number;
  grade: GradeBand | null;
  scale: GradingScaleConfig;
  isNcdc03?: boolean;
}): string {
  const { rawScore, maxMarks, grade, scale, isNcdc03 } = params;
  const isCbc = isCbcScale(scale);
  if (isCbc && isNcdc03) {
    const ncdc = resolveNcdcIdentifier(rawScore);
    return `${ncdc.score}/3 · ${ncdc.label}`;
  }
  const markStr = formatRawMark(rawScore, maxMarks);
  if (scale.numericOnly) {
    return grade?.remark ? `${markStr} · ${grade.remark}` : markStr;
  }
  if (isCbc) {
    return grade ? `${markStr} · ${grade.grade} (${grade.remark})` : markStr;
  }
  return grade ? `${markStr} · ${grade.grade}` : markStr;
}

export function formatGradeOrNumeric(score: number | null, grade: GradeBand | null, scale: GradingScaleConfig): string {
  if (score === null) return '—';
  if (scale.numericOnly) {
    return grade?.remark ? `${formatCleanNumber(score)}/100 (${grade.remark})` : `${formatCleanNumber(score)}/100`;
  }
  if (isCbcScale(scale)) {
    return grade ? (grade.remark ? `${grade.grade} (${grade.remark})` : grade.grade) : '—';
  }
  return grade?.grade || '—';
}

export type AssessmentPeriodKey = 'beginning' | 'continuous' | 'midterm' | 'endterm';

export const ASSESSMENT_PERIOD_LABELS: Record<AssessmentPeriodKey, string> = {
  beginning: 'Beginning of Term Examinations',
  continuous: 'Continuous & Formative Assessments',
  midterm: 'Mid-Term Examinations',
  endterm: 'End of Term Examinations',
};

const PERIOD_ORDER: AssessmentPeriodKey[] = ['beginning', 'continuous', 'midterm', 'endterm'];

export function classifyAssessmentPeriod(assessment: Pick<CustomAssessment, 'category' | 'name'>): AssessmentPeriodKey {
  const cat = String(assessment.category || '').toLowerCase();
  const nm = String(assessment.name || '').toLowerCase();
  const combined = `${cat} ${nm}`;
  if (/beginning\s*of\s*term|\bb\.?o\.?t\b/.test(cat) || /\bbeginning\s*of\s*term\b/.test(nm)) return 'beginning';
  if (/mid[\s-]*term|\bm\.?t\b/.test(cat) || /\bmid[\s-]*term\b/.test(nm)) return 'midterm';
  if (/end\s*of\s*term|\be\.?o\.?t\b|final\s*exam|controlled\s*assessment\s*task|\bcat\b/.test(cat) || /\bend\s*of\s*term\b/.test(nm)) {
    return 'endterm';
  }
  if (/beginning/.test(combined) && /exam|test/.test(combined)) return 'beginning';
  return 'continuous';
}

export interface GroupedReportCardAssessments {
  periodKey: AssessmentPeriodKey;
  periodLabel: string;
  categories: {
    category: string;
    assessments: CustomAssessment[];
  }[];
}

/**
 * Filters assessments eligible for the "Assessment Breakdown" section on a report card.
 * - Only items enabled for report cards (`includeInReportCard`) qualify.
 * - On Uganda's New Curriculum (A–E / CBC) grading scale, all enabled assessments & exam types may appear.
 * - On all other grading scales, standard/virtual exam types are excluded so simple reports only
 *   include an assessment breakdown when the user explicitly added custom assessments.
 */
export function filterAssessmentsForReportBreakdown(
  assessments: CustomAssessment[] | undefined,
  scale?: Partial<GradingScaleConfig> | null,
  calculatedAssessments?: CustomAssessment[]
): CustomAssessment[] {
  const cbc = isCbcScale(scale);
  if (cbc && calculatedAssessments && calculatedAssessments.length > 0) {
    const mergedMap = new Map<string, CustomAssessment>();
    for (const a of assessments || []) {
      if (a.includeInReportCard) mergedMap.set(a.id, a);
    }
    for (const a of calculatedAssessments) {
      if ((a.includeInReportCard || (a.includeInFinal && !a.isDiagnostic)) && !mergedMap.has(a.id)) {
        mergedMap.set(a.id, a);
      }
    }
    return Array.from(mergedMap.values());
  }
  const enabled = (assessments || []).filter((a) => a.includeInReportCard);
  if (enabled.length === 0) return [];
  if (cbc) return enabled;
  return enabled.filter((a) => !a.isLegacyVirtual);
}

/**
 * Produces a concise column header for an exam type / assessment shown in a report card table.
 */
export function shortExamColumnLabel(name: string): string {
  const clean = String(name || '').trim();
  const lower = clean.toLowerCase();
  if (/^beginning\s+of\s+term$/.test(lower) || lower === 'bot') return 'Beginning';
  if (/^mid[\s-]*term$/.test(lower) || lower === 'mid' || lower === 'midterm') return 'Midterm';
  if (/^end\s+of\s+term$/.test(lower) || lower === 'eot') return 'End of Term';
  if (/^pre[\s-]*mock$/.test(lower)) return 'Pre-Mock';
  if (/^mock$/.test(lower)) return 'Mock';
  if (/^diagnostic$/.test(lower)) return 'Diag';
  if (/^class\s+work$/.test(lower)) return 'CW';
  if (/^home\s*work$/.test(lower)) return 'HW';
  if (clean.length <= 12) return clean;
  return `${clean.slice(0, 11)}…`;
}

/**
 * Formats a mark cleanly without "/100" when out of 100 (e.g., "60", "69.3", "70").
 * Non-100 assessments keep their denominator (e.g., "18/20").
 */
export function formatPlainMarkValue(rawScore: number, maxMarks = 100): string {
  if (maxMarks === 100) return formatCleanNumber(rawScore);
  return `${formatCleanNumber(rawScore)}/${formatCleanNumber(maxMarks)}`;
}

/**
 * Computes the summed total marks across the displayed exam columns for a subject row.
 */
export function computeSubjectExamTotals(
  sr: ConsolidatedSubjectResult,
  examCols: CustomAssessment[]
): { total: number; maxTotal: number; hasAny: boolean } {
  let total = 0;
  let maxTotal = 0;
  let hasAny = false;
  for (const col of examCols) {
    const cell = sr.byAssessment[col.id];
    if (!cell || !cell.includedInFinal || cell.isDiagnostic) continue;
    if (!Number.isFinite(cell.rawScore)) continue;
    const max = Number.isFinite(Number(cell.maxMarks)) && Number(cell.maxMarks) > 0 ? Number(cell.maxMarks) : 100;
    total += Number(cell.rawScore);
    maxTotal += max;
    hasAny = true;
  }
  return {
    total: Math.round(total * 10) / 10,
    maxTotal: Math.round(maxTotal * 10) / 10,
    hasAny,
  };
}

/**
 * Sums the subject exam totals across all scored subjects for the report summary bar.
 */
export function computeReportGrandTotals(
  scoredSubjects: ConsolidatedSubjectResult[],
  examCols: CustomAssessment[]
): { total: number; maxTotal: number } {
  let total = 0;
  let maxTotal = 0;
  for (const sr of scoredSubjects) {
    const s = computeSubjectExamTotals(sr, examCols);
    if (!s.hasAny || s.maxTotal <= 0) continue;
    total += s.total;
    maxTotal += s.maxTotal;
  }
  return {
    total: Math.round(total * 10) / 10,
    maxTotal: Math.round(maxTotal * 10) / 10,
  };
}

/**
 * Returns the side-by-side exam/assessment columns to show inside a learner's main
 * report card table when 2 or more items have recorded marks for that learner.
 * Any exam included in final calculations OR enabled on reports qualifies so the
 * main table's Total & Average always reconcile transparently with the shown exams.
 * Returns an empty array when 0 or 1 item has marks so single-exam reports stay simple.
 */
export function getReportExamColumns(
  row: ConsolidatedStudentRow,
  assessments: CustomAssessment[] | undefined
): CustomAssessment[] {
  if (!assessments || assessments.length === 0) return [];
  const eligible = assessments.filter(
    (a) => a.includeInReportCard || (a.includeInFinal && !a.isDiagnostic)
  );
  const withMarks = eligible.filter((a) =>
    row.subjectResults.some((sr) => {
      const cell = sr.byAssessment[a.id];
      return sr.finalPercent !== null && Boolean(cell) && Number.isFinite(cell?.rawScore);
    })
  );
  if (withMarks.length < 2) return [];
  return withMarks;
}

/**
 * Organizes assessments selected for display on report cards clearly by
 * Examination Period (Beginning of Term, Continuous/Formative, Mid-Term, End of Term)
 * and Category within each period.
 */
export function groupReportCardAssessments(assessments: CustomAssessment[]): GroupedReportCardAssessments[] {
  const byPeriod = new Map<AssessmentPeriodKey, Map<string, CustomAssessment[]>>();
  for (const a of assessments) {
    const pKey = classifyAssessmentPeriod(a);
    let catMap = byPeriod.get(pKey);
    if (!catMap) {
      catMap = new Map<string, CustomAssessment[]>();
      byPeriod.set(pKey, catMap);
    }
    const catName = String(a.category || 'Other').trim() || 'Other';
    const list = catMap.get(catName) || [];
    list.push(a);
    catMap.set(catName, list);
  }

  return PERIOD_ORDER.filter((pk) => byPeriod.has(pk)).map((pk) => {
    const catMap = byPeriod.get(pk)!;
    return {
      periodKey: pk,
      periodLabel: ASSESSMENT_PERIOD_LABELS[pk],
      categories: Array.from(catMap.entries()).map(([category, list]) => ({
        category,
        assessments: list,
      })),
    };
  });
}
