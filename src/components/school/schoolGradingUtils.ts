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
}

export interface GradingScaleConfig {
  id?: string;
  name: string;
  educationLevel?: EducationLevel | 'default';
  numericOnly?: boolean; // When true (e.g. Nursery 0–100), reports emphasize numbers & remarks instead of letter grades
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
  { grade: 'A', minScore: 80, maxScore: 100, points: 5, remark: 'Exceptional' },
  { grade: 'B', minScore: 70, maxScore: 79, points: 4, remark: 'Outstanding' },
  { grade: 'C', minScore: 60, maxScore: 69, points: 3, remark: 'Satisfactory' },
  { grade: 'D', minScore: 50, maxScore: 59, points: 2, remark: 'Basic' },
  { grade: 'E', minScore: 0, maxScore: 49, points: 1, remark: 'Elementary' },
];

export const SCALE_PRESETS: {
  key: 'letter' | 'uganda' | 'uganda_ae' | 'nursery';
  name: string;
  shortLabel: string;
  numericOnly: boolean;
  bands: GradeBand[];
}[] = [
  {
    key: 'nursery',
    name: 'Nursery (0–100)',
    shortLabel: 'Nursery (0–100)',
    numericOnly: true,
    bands: NURSERY_SCALE,
  },
  {
    key: 'letter',
    name: 'Standard Letter (A–F)',
    shortLabel: 'Letter (A–F)',
    numericOnly: false,
    bands: LETTER_SCALE,
  },
  {
    key: 'uganda',
    name: 'Uganda (D1–F9)',
    shortLabel: 'Uganda (D1–F9)',
    numericOnly: false,
    bands: UGANDA_SCALE,
  },
  {
    key: 'uganda_ae',
    name: 'Uganda CBC (A–E)',
    shortLabel: 'Uganda CBC (A–E)',
    numericOnly: false,
    bands: UGANDA_CBC_AE_SCALE,
  },
];

export const LEGACY_EXAM_TYPES = [
  'End of Term',
  'Mid-Term',
  'Beginning of Term',
  'Quiz / Continuous',
];

export const ASSESSMENT_CATEGORIES = [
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

export type AssessmentCategory = (typeof ASSESSMENT_CATEGORIES)[number] | string;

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

export function getDefaultCompetenciesForLevel(level: EducationLevel): string[] {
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
  isDiagnostic: boolean;
  isLegacyVirtual?: boolean;
  legacyExamType?: string;
  notes?: string;
}

export interface WeightingConfig {
  id?: string;
  weightedEnabled: boolean;
  strictTotalValidation: boolean;
  classLevelOverrides: Record<string, EducationLevel>;
  /** Optional default category weight templates (0–100) for quick setup */
  categoryWeights: Record<string, number>;
}

export const DEFAULT_WEIGHTING_CONFIG: WeightingConfig = {
  weightedEnabled: false,
  strictTotalValidation: true,
  classLevelOverrides: {},
  categoryWeights: {
    'Beginning of Term': 10,
    Coursework: 15,
    Assignment: 10,
    'Mid-Term': 20,
    'Practical Work': 10,
    Project: 5,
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
  const rounded = Math.round(score);
  const found = bands.find((b) => rounded >= b.minScore && rounded <= b.maxScore);
  if (found) return found;
  const sorted = [...bands].sort((a, b) => b.minScore - a.minScore);
  if (rounded >= sorted[0].minScore) return sorted[0];
  return sorted[sorted.length - 1];
}

export function parseScaleRecord(rec: SectorRecord): GradingScaleConfig {
  const rawBands = rec.schoolMeta?.bands;
  const level = (rec.schoolMeta?.educationLevel as EducationLevel | 'default' | undefined) || 'default';
  const name = rec.title || 'Standard Letter (A–F)';
  const numericOnly =
    rec.schoolMeta?.numericOnly !== undefined
      ? Boolean(rec.schoolMeta.numericOnly)
      : level === 'nursery' || /nursery/i.test(name);
  return {
    id: rec.id,
    name,
    educationLevel: level,
    numericOnly,
    bands: Array.isArray(rawBands) && rawBands.length > 0 ? rawBands : LETTER_SCALE,
    updatedAt: rec.updatedAt,
  };
}

export function resolveScaleForLevel(
  level: EducationLevel,
  scaleRecords: SectorRecord[]
): GradingScaleConfig {
  const parsed = scaleRecords.map(parseScaleRecord);
  const levelMatch = parsed.find((s) => s.educationLevel === level);
  if (levelMatch) return levelMatch;

  if (level === 'nursery') {
    // Nursery defaults cleanly to Nursery (0–100) unless user explicitly saved a Nursery scale
    return {
      name: 'Nursery (0–100)',
      educationLevel: 'nursery',
      numericOnly: true,
      bands: NURSERY_SCALE,
    };
  }

  // Primary & Secondary preserve existing default/legacy scale record seamlessly
  const defaultMatch = parsed.find((s) => !s.educationLevel || s.educationLevel === 'default');
  if (defaultMatch) return { ...defaultMatch, educationLevel: level };

  return {
    name: 'Standard Letter (A–F)',
    educationLevel: level,
    numericOnly: false,
    bands: LETTER_SCALE,
  };
}

export function resolveDefaultScale(scaleRecords: SectorRecord[]): GradingScaleConfig {
  const parsed = scaleRecords.map(parseScaleRecord);
  const defaultMatch = parsed.find((s) => !s.educationLevel || s.educationLevel === 'default');
  if (defaultMatch) return defaultMatch;
  return {
    name: 'Standard Letter (A–F)',
    educationLevel: 'default',
    numericOnly: false,
    bands: LETTER_SCALE,
  };
}

export function parseWeightingConfig(records: SectorRecord[]): WeightingConfig {
  const rec = records[0];
  if (!rec?.schoolMeta) return { ...DEFAULT_WEIGHTING_CONFIG };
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
  };
}

export function parseCustomAssessment(rec: SectorRecord): CustomAssessment {
  const m = rec.schoolMeta || {};
  const isDiag = Boolean(m.isDiagnostic) || String(m.category || '').toLowerCase() === 'diagnostic';
  return {
    id: rec.id,
    name: rec.title || 'Assessment',
    category: String(m.category || rec.category || 'Other'),
    academicYear: String(m.academicYear || (rec.date ? rec.date.slice(0, 4) : String(new Date().getFullYear()))),
    termId: String(m.termId || 'term1'),
    termName: String(m.termName || 'Term 1'),
    allClasses: m.allClasses !== false,
    classIds: Array.isArray(m.classIds) ? m.classIds.map(String) : [],
    classNames: Array.isArray(m.classNames) ? m.classNames.map(String) : [],
    allSubjects: m.allSubjects !== false,
    subjectNames: Array.isArray(m.subjectNames) ? m.subjectNames.map(String) : [],
    maxMarks: Math.max(1, Number(m.maxMarks || 100)),
    assessmentDate: String(m.assessmentDate || rec.date || ''),
    contributionPercent: Math.max(0, Number(m.contributionPercent ?? 0)),
    includeInFinal: isDiag ? false : m.includeInFinal !== false,
    isDiagnostic: isDiag,
    notes: rec.notes,
  };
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
  date?: string;
}

export interface ConsolidatedSubjectResult {
  subject: string;
  byAssessment: Record<string, MarkEntryCell | null>;
  finalPercent: number | null;
  weightCovered: number;
  assessmentCount: number;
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
  const maxMarks = Math.max(1, Number(entry.schoolMeta?.maxMarks || fallbackMaxMarks || 100));
  const rawScore =
    entry.schoolMeta?.rawScore !== undefined && Number.isFinite(Number(entry.schoolMeta.rawScore))
      ? Number(entry.schoolMeta.rawScore)
      : Number(entry.amount || 0);
  // Legacy entries store percentage directly in `amount`
  const percent =
    entry.schoolMeta?.rawScore !== undefined
      ? Math.min(100, Math.max(0, (rawScore / maxMarks) * 100))
      : Math.min(100, Math.max(0, Number(entry.amount || 0)));
  return {
    rawScore: Math.round(rawScore * 100) / 100,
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
  markEntries: SectorRecord[];
  termId: string;
  termName: string;
  academicYear: string;
  classId?: string;
  classLabel?: string;
  subjectName?: string; // if omitted, returns assessments across all subjects
}): CustomAssessment[] {
  const { customAssessments, markEntries, termId, termName, academicYear, classId, classLabel, subjectName } = params;

  const matchedCustom = customAssessments.filter((a) => {
    if (a.termId !== termId) return false;
    if (academicYear && academicYear !== 'all' && a.academicYear && a.academicYear !== academicYear) return false;
    if (classId && classId !== 'all' && !assessmentAppliesToClass(a, classId, classLabel)) return false;
    if (subjectName && subjectName !== 'all' && !assessmentAppliesToSubject(a, subjectName)) return false;
    return true;
  });

  // Sort chronologically / logical order
  const categoryOrder: Record<string, number> = {
    'Beginning of Term': 1,
    Coursework: 2,
    Assignment: 3,
    Homework: 4,
    'Weekly Test': 5,
    'Monthly Test': 6,
    'Mid-Term': 7,
    'Practical Work': 8,
    Project: 9,
    'Quiz / Continuous': 10,
    'End of Term': 11,
    Diagnostic: 12,
    Other: 13,
  };

  const customIds = new Set(matchedCustom.map((a) => a.id));
  const virtualMap = new Map<string, CustomAssessment>();

  for (const m of markEntries) {
    if (m.schoolMeta?.termId !== termId) continue;
    if (!entryMatchesYear(m, academicYear)) continue;
    const aid = m.schoolMeta?.assessmentId ? String(m.schoolMeta.assessmentId) : '';
    if (aid && customIds.has(aid)) continue;
    if (subjectName && subjectName !== 'all') {
      const mSubj = String(m.schoolMeta?.subject || '').trim().toLowerCase();
      if (mSubj !== subjectName.trim().toLowerCase()) continue;
    }
    const examType = String(m.schoolMeta?.examType || 'End of Term').trim();
    const vKey = `legacy::${examType.toLowerCase()}`;
    if (!virtualMap.has(vKey)) {
      virtualMap.set(vKey, {
        id: vKey,
        name: examType,
        category: examType,
        academicYear: academicYear === 'all' ? String(m.schoolMeta?.academicYear || '') : academicYear,
        termId,
        termName,
        allClasses: true,
        classIds: [],
        classNames: [],
        allSubjects: true,
        subjectNames: [],
        maxMarks: 100,
        assessmentDate: m.date || '',
        contributionPercent: 0,
        includeInFinal: examType.toLowerCase() !== 'diagnostic',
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
    if (m.schoolMeta?.termId !== termId) return false;
    if (!entryMatchesYear(m, academicYear)) return false;
    if (String(m.schoolMeta?.subject || '').trim().toLowerCase() !== cleanSubj) return false;
    if (assessment.isLegacyVirtual) {
      if (m.schoolMeta?.assessmentId) return false;
      return String(m.schoolMeta?.examType || '').trim().toLowerCase() === (assessment.legacyExamType || assessment.name).trim().toLowerCase();
    }
    if (m.schoolMeta?.assessmentId === assessment.id) return true;
    // Allow soft link only if no assessmentId is present and examType matches assessment name? No, keep strict so custom assessments stay distinct from legacy exams.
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
    const scale = resolveScaleForLevel(educationLevel, scaleRecords);
    const stuComment =
      comments.find(
        (c) =>
          c.studentId === stu.id &&
          c.termId === termId &&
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
      let anyHasWeight = false;

      for (const assess of applicableAssessments) {
        const entry = findEntryForStudentAssessment(markEntries, stu.id, termId, academicYear, subj, assess);
        if (!entry) {
          byAssessment[assess.id] = null;
          continue;
        }
        const { rawScore, maxMarks, percent } = computeMarkScorePercent(entry, assess.maxMarks);
        const included = assess.includeInFinal && !assess.isDiagnostic;
        const w = included ? Number(assess.contributionPercent || 0) : 0;
        if (included && w > 0) anyHasWeight = true;
        const weightedContribution = included && w > 0 ? Math.round(((percent * w) / 100) * 100) / 100 : 0;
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
          date: entry.date,
        };
        if (included) {
          includedPercentSum += percent;
          includedCount += 1;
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

      return {
        subject: subj,
        byAssessment,
        finalPercent,
        weightCovered: Math.round(weightCovered * 100) / 100,
        assessmentCount: includedCount,
        grade: finalPercent !== null ? resolveGrade(finalPercent, scale.bands) : null,
        calculationMode: useWeighted ? 'weighted' : 'average',
      };
    });

    const scoredSubjects = subjectResults.filter((sr) => sr.finalPercent !== null);
    const total = Math.round(scoredSubjects.reduce((s, r) => s + (r.finalPercent || 0), 0) * 10) / 10;
    const maxTotal = scoredSubjects.length * 100;
    const average = scoredSubjects.length > 0 ? Math.round((total / scoredSubjects.length) * 10) / 10 : 0;
    const totalPoints = scoredSubjects.reduce((s, r) => s + (r.grade?.points || 0), 0);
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

export function formatGradeOrNumeric(score: number | null, grade: GradeBand | null, scale: GradingScaleConfig): string {
  if (score === null) return '—';
  if (scale.numericOnly) {
    return grade?.remark ? `${score.toFixed(0)} (${grade.remark})` : `${score.toFixed(0)}`;
  }
  return grade?.grade || '—';
}
