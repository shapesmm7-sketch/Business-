import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpenCheck,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  MessageSquareText,
  Pencil,
  Plus,
  Printer,
  Save,
  Settings2,
  SlidersHorizontal,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { BusinessProfile, SectorRecord } from '../../types';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { SchoolTermBar, useSchoolTerms } from '../SchoolTermBar';
import {
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolClasses,
  getSchoolRecords,
  getSchoolStudents,
  getSchoolSubjects,
  makeSchoolRecordId,
  normalizeClassName,
  saveSchoolRecord,
  todayIsoDate,
} from './schoolShared';
import { resolveTermAcademicYear } from './schoolTermService';
import {
  ASSESSMENT_CATEGORIES,
  COMPETENCY_RATINGS,
  CompetencyEntry,
  CompetencyRating,
  CustomAssessment,
  EDUCATION_LEVELS,
  EducationLevel,
  GradeBand,
  LEGACY_EXAM_TYPES,
  SCALE_PRESETS,
  WeightingConfig,
  assessmentAppliesToClass,
  assessmentAppliesToSubject,
  buildConsolidatedResults,
  buildTermAssessments,
  computeMarkScorePercent,
  entryMatchesYear,
  getAssessmentWeightValidation,
  getDefaultCompetenciesForLevel,
  inferEducationLevel,
  parseCustomAssessment,
  parseStudentComment,
  parseWeightingConfig,
  resolveDefaultScale,
  resolveGrade,
  resolveScaleForLevel,
} from './schoolGradingUtils';
import {
  downloadConsolidatedClassPdf,
  downloadConsolidatedExcel,
  downloadIndividualAssessmentsExcel,
  downloadIndividualAssessmentsPdf,
  downloadReportCardsExcel,
  downloadReportCardsPdf,
} from './schoolReportsExport';
import {
  SchoolBadge,
  SchoolEmptyState,
  SchoolModal,
  SchoolStatCard,
  SchoolSubTabs,
  schoolCardCls,
  schoolInputCls,
  schoolLabelCls,
  schoolPrimaryBtnCls,
  schoolSecondaryBtnCls,
} from './SchoolUi';

interface SchoolMarksPanelProps extends SchoolModuleProps {
  business: BusinessProfile;
}

type MarksTab = 'entry' | 'assessments' | 'consolidated' | 'reports' | 'subjects' | 'grading';
type ReportMode = 'cards' | 'individual' | 'consolidated';
type ScaleScopeKey = 'default' | EducationLevel;

const LEGACY_PREFIX = 'legacy::';

function levelBadgeTone(level: EducationLevel): 'cyan' | 'indigo' | 'violet' {
  if (level === 'nursery') return 'cyan';
  if (level === 'primary') return 'indigo';
  return 'violet';
}

function levelShortLabel(level: EducationLevel): string {
  return EDUCATION_LEVELS.find((l) => l.id === level)?.shortLabel || 'Primary';
}

function scoreTone(percent: number): 'emerald' | 'blue' | 'rose' {
  if (percent >= 70) return 'emerald';
  if (percent >= 50) return 'blue';
  return 'rose';
}

export const SchoolMarksPanel: React.FC<SchoolMarksPanelProps> = ({
  business,
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const { terms, activeTerm, setActiveTerm } = useSchoolTerms();
  const [tab, setTab] = useState<MarksTab>('entry');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  // Existing Briivu school data (zero duplication, full preservation)
  const classes = useMemo(() => getSchoolClasses(), [tick]);
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const customSubjects = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SUBJECTS), [tick]);
  const scaleRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SCALES), [tick]);
  const markEntries = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_ENTRIES), [tick]);
  const assessmentRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_ASSESSMENTS), [tick]);
  const weightingRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_WEIGHTING), [tick]);
  const commentRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_COMMENTS), [tick]);

  const weighting = useMemo(() => parseWeightingConfig(weightingRecords), [weightingRecords]);
  const customAssessments = useMemo(
    () => assessmentRecords.map(parseCustomAssessment),
    [assessmentRecords]
  );
  const parsedComments = useMemo(
    () => commentRecords.map(parseStudentComment),
    [commentRecords]
  );
  const allSubjects = useMemo(() => getSchoolSubjects(), [tick, classes, customSubjects]);
  const allSubjectNames = useMemo(() => allSubjects.map((s) => s.name), [allSubjects]);

  const effectiveTermId = activeTerm === 'all' ? terms[0]?.id || 'term1' : activeTerm;
  const activeTermObj = terms.find((t) => t.id === effectiveTermId);
  const effectiveTermName = activeTermObj?.name || 'Term 1';
  const defaultTermYear = activeTermObj
    ? resolveTermAcademicYear(activeTermObj)
    : String(new Date().getFullYear());

  // Academic Year selector derived from terms, assessments, entries & current year
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    set.add(String(new Date().getFullYear()));
    set.add(defaultTermYear);
    terms.forEach((t) => set.add(resolveTermAcademicYear(t)));
    customAssessments.forEach((a) => {
      if (a.academicYear) set.add(a.academicYear);
    });
    markEntries.forEach((m) => {
      if (m.schoolMeta?.academicYear) set.add(String(m.schoolMeta.academicYear));
      else if (m.date && /^\d{4}/.test(m.date)) set.add(m.date.slice(0, 4));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [terms, customAssessments, markEntries, defaultTermYear]);

  const [selectedYear, setSelectedYear] = useState<string>(defaultTermYear);
  const activeYearLabel = selectedYear === 'all' ? 'All Years' : selectedYear;

  const [selectedClassKey, setSelectedClassKey] = useState<string>('all');
  const [selectedAssessmentKey, setSelectedAssessmentKey] = useState<string>(`${LEGACY_PREFIX}${LEGACY_EXAM_TYPES[0]}`);
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [consolidatedSubject, setConsolidatedSubject] = useState<string>('all');
  const [reportMode, setReportMode] = useState<ReportMode>('cards');
  const [scaleScope, setScaleScope] = useState<ScaleScopeKey>('default');

  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});

  // Custom assessment modal
  const [assessModalOpen, setAssessModalOpen] = useState(false);
  const [editingAssessId, setEditingAssessId] = useState<string | null>(null);
  const [assessName, setAssessName] = useState('');
  const [assessCategory, setAssessCategory] = useState<string>('Coursework');
  const [assessYear, setAssessYear] = useState<string>(defaultTermYear);
  const [assessTermId, setAssessTermId] = useState<string>(effectiveTermId);
  const [assessAllClasses, setAssessAllClasses] = useState(true);
  const [assessClassIds, setAssessClassIds] = useState<string[]>([]);
  const [assessAllSubjects, setAssessAllSubjects] = useState(true);
  const [assessSubjectNames, setAssessSubjectNames] = useState<string[]>([]);
  const [assessMaxMarks, setAssessMaxMarks] = useState('100');
  const [assessDate, setAssessDate] = useState(todayIsoDate());
  const [assessWeight, setAssessWeight] = useState('0');
  const [assessIsDiagnostic, setAssessIsDiagnostic] = useState(false);
  const [assessIncludeInFinal, setAssessIncludeInFinal] = useState(true);
  const [assessNotes, setAssessNotes] = useState('');

  // Custom grading scale modal (structured bands editor)
  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [scaleDraftName, setScaleDraftName] = useState('');
  const [scaleDraftNumericOnly, setScaleDraftNumericOnly] = useState(false);
  const [scaleDraftBands, setScaleDraftBands] = useState<GradeBand[]>([]);

  // Report & Individual modals
  const [reportStudentId, setReportStudentId] = useState<string | null>(null);
  const [individualStudentId, setIndividualStudentId] = useState<string | null>(null);

  // Comments & Competencies modal
  const [commentStudentId, setCommentStudentId] = useState<string | null>(null);
  const [draftClassComment, setDraftClassComment] = useState('');
  const [draftHeadComment, setDraftHeadComment] = useState('');
  const [draftConduct, setDraftConduct] = useState('');
  const [draftAttendance, setDraftAttendance] = useState('');
  const [draftCompetencies, setDraftCompetencies] = useState<CompetencyEntry[]>([]);
  const [newCompArea, setNewCompArea] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    label: string;
    title: string;
  } | null>(null);

  const selectedClassObj = useMemo(
    () => (selectedClassKey === 'all' ? undefined : classes.find((c) => c.id === selectedClassKey)),
    [classes, selectedClassKey]
  );
  const selectedClassLabel = selectedClassObj ? selectedClassObj.title : 'All Classes';

  const activeSubjectName = selectedSubject || allSubjects[0]?.name || '';

  const filteredStudents = useMemo(() => {
    if (selectedClassKey === 'all') return students;
    const label = (selectedClassObj ? selectedClassObj.title : selectedClassKey).toLowerCase();
    return students.filter((s) => (s.subtitle || '').toLowerCase().includes(label));
  }, [students, selectedClassKey, selectedClassObj]);

  // Helper to resolve a student's class ID, education level, and scale
  const getStudentLevelAndScale = (stu: SectorRecord) => {
    const classLabel = (stu.subtitle || '').trim();
    const matchedCls = classes.find((c) =>
      classLabel.toLowerCase().includes(c.title.trim().toLowerCase())
    );
    const level = inferEducationLevel(classLabel, weighting.classLevelOverrides, matchedCls?.id);
    const scale = resolveScaleForLevel(level, scaleRecords);
    return { level, scale, matchedCls };
  };

  // Custom assessments for active term & year
  const termCustomAssessments = useMemo(() => {
    return customAssessments.filter((a) => {
      if (a.termId !== effectiveTermId) return false;
      if (selectedYear !== 'all' && a.academicYear && a.academicYear !== selectedYear) return false;
      return true;
    });
  }, [customAssessments, effectiveTermId, selectedYear]);

  // Weighting validation (scoped to class filter if a specific class is selected)
  const scopedCustomForWeighting = useMemo(() => {
    if (selectedClassKey === 'all') return termCustomAssessments;
    return termCustomAssessments.filter((a) =>
      assessmentAppliesToClass(a, selectedClassObj?.id, selectedClassObj?.title)
    );
  }, [termCustomAssessments, selectedClassKey, selectedClassObj]);

  const weightValidation = useMemo(
    () => getAssessmentWeightValidation(scopedCustomForWeighting),
    [scopedCustomForWeighting]
  );

  // Selected assessment metadata for Enter Marks tab
  const selectedEntryAssessment: CustomAssessment | null = useMemo(() => {
    if (selectedAssessmentKey.startsWith(LEGACY_PREFIX)) return null;
    const found = customAssessments.find((a) => a.id === selectedAssessmentKey);
    return found || null;
  }, [selectedAssessmentKey, customAssessments]);

  const selectedLegacyExamType = selectedAssessmentKey.startsWith(LEGACY_PREFIX)
    ? selectedAssessmentKey.slice(LEGACY_PREFIX.length)
    : selectedEntryAssessment?.category || LEGACY_EXAM_TYPES[0];

  const entryMaxMarks = selectedEntryAssessment?.maxMarks || 100;

  const entryScopeWarning = useMemo(() => {
    if (!selectedEntryAssessment) return null;
    const issues: string[] = [];
    if (
      selectedClassKey !== 'all' &&
      selectedClassObj &&
      !assessmentAppliesToClass(selectedEntryAssessment, selectedClassObj.id, selectedClassObj.title)
    ) {
      issues.push(`class "${selectedClassObj.title}"`);
    }
    if (
      activeSubjectName &&
      !assessmentAppliesToSubject(selectedEntryAssessment, activeSubjectName)
    ) {
      issues.push(`subject "${activeSubjectName}"`);
    }
    if (issues.length === 0) return null;
    return `Note: "${selectedEntryAssessment.name}" is not configured for ${issues.join(' or ')}.`;
  }, [selectedEntryAssessment, selectedClassKey, selectedClassObj, activeSubjectName]);

  // Build combined term assessments (custom + legacy virtual) for Consolidated & Reports
  const termAllAssessments = useMemo(
    () =>
      buildTermAssessments({
        customAssessments,
        markEntries,
        termId: effectiveTermId,
        termName: effectiveTermName,
        academicYear: selectedYear,
        classId: selectedClassKey === 'all' ? undefined : selectedClassObj?.id,
        classLabel: selectedClassKey === 'all' ? undefined : selectedClassObj?.title,
      }),
    [customAssessments, markEntries, effectiveTermId, effectiveTermName, selectedYear, selectedClassKey, selectedClassObj]
  );

  const consolidatedAssessments = useMemo(() => {
    if (consolidatedSubject === 'all') return termAllAssessments;
    return termAllAssessments.filter(
      (a) => a.isLegacyVirtual || assessmentAppliesToSubject(a, consolidatedSubject)
    );
  }, [termAllAssessments, consolidatedSubject]);

  // Full consolidated results (all subjects) for Report Cards & Individual reports
  const fullConsolidatedRows = useMemo(
    () =>
      buildConsolidatedResults({
        students: filteredStudents,
        subjects: allSubjectNames,
        assessments: termAllAssessments,
        markEntries,
        termId: effectiveTermId,
        academicYear: selectedYear,
        weighting,
        scaleRecords,
        comments: parsedComments,
        classes,
      }),
    [
      filteredStudents,
      allSubjectNames,
      termAllAssessments,
      markEntries,
      effectiveTermId,
      selectedYear,
      weighting,
      scaleRecords,
      parsedComments,
      classes,
    ]
  );

  // Scoped consolidated rows for Consolidated Results tab (single subject OR all subjects)
  const consolidatedRows = useMemo(() => {
    if (consolidatedSubject === 'all') return fullConsolidatedRows;
    return buildConsolidatedResults({
      students: filteredStudents,
      subjects: [consolidatedSubject],
      assessments: consolidatedAssessments,
      markEntries,
      termId: effectiveTermId,
      academicYear: selectedYear,
      weighting,
      scaleRecords,
      comments: parsedComments,
      classes,
    });
  }, [
    consolidatedSubject,
    fullConsolidatedRows,
    filteredStudents,
    consolidatedAssessments,
    markEntries,
    effectiveTermId,
    selectedYear,
    weighting,
    scaleRecords,
    parsedComments,
    classes,
  ]);

  const totalRankedStudents = useMemo(
    () => fullConsolidatedRows.filter((r) => r.position > 0).length,
    [fullConsolidatedRows]
  );
  const scoredReportRows = useMemo(
    () => fullConsolidatedRows.filter((r) => r.subjectResults.some((sr) => sr.finalPercent !== null)),
    [fullConsolidatedRows]
  );

  // Lookup existing mark entry for Enter Marks tab
  const findExistingEntry = (studentId: string, subjectName: string): SectorRecord | undefined => {
    const cleanSubj = subjectName.trim().toLowerCase();
    return markEntries.find((m) => {
      if (m.schoolMeta?.studentId !== studentId) return false;
      if (m.schoolMeta?.termId !== effectiveTermId) return false;
      if (!entryMatchesYear(m, selectedYear)) return false;
      if (String(m.schoolMeta?.subject || '').trim().toLowerCase() !== cleanSubj) return false;
      if (selectedEntryAssessment) {
        return m.schoolMeta?.assessmentId === selectedEntryAssessment.id;
      }
      if (m.schoolMeta?.assessmentId) return false;
      return String(m.schoolMeta?.examType || '').trim().toLowerCase() === selectedLegacyExamType.trim().toLowerCase();
    });
  };

  const entryKeyForStudent = (studentId: string) =>
    `${selectedYear}::${effectiveTermId}::${selectedAssessmentKey}::${activeSubjectName}::${studentId}`;

  // Save marks batch with full historical snapshot preservation
  const handleSaveMarksBatch = () => {
    if (!activeSubjectName) {
      showToast('Add or select a subject first.');
      return;
    }
    const yearToSave = selectedYear === 'all' ? defaultTermYear : selectedYear;
    let savedCount = 0;

    for (const stu of filteredStudents) {
      const key = entryKeyForStudent(stu.id);
      const rawDraft = draftScores[key];
      const remarkDraft = draftRemarks[key];
      const existing = findExistingEntry(stu.id, activeSubjectName);

      if ((rawDraft === undefined || rawDraft.trim() === '') && remarkDraft === undefined) {
        continue;
      }

      let rawScore: number;
      if (rawDraft !== undefined && rawDraft.trim() !== '') {
        rawScore = Math.min(entryMaxMarks, Math.max(0, Number(rawDraft)));
      } else if (existing) {
        rawScore = computeMarkScorePercent(existing, entryMaxMarks).rawScore;
      } else {
        continue;
      }
      if (!Number.isFinite(rawScore)) continue;

      const percent = Math.min(100, Math.max(0, Math.round((rawScore / entryMaxMarks) * 1000) / 10));
      const { level, scale } = getStudentLevelAndScale(stu);
      const band = resolveGrade(percent, scale.bands);
      const customRemark = remarkDraft !== undefined ? remarkDraft.trim() : existing?.schoolMeta?.teacherRemark || '';
      const displayLabel = selectedEntryAssessment ? selectedEntryAssessment.name : selectedLegacyExamType;

      saveSchoolRecord({
        id: existing?.id || makeSchoolRecordId('mark'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_ENTRIES,
        title: `${stu.title} · ${activeSubjectName}`,
        subtitle: `${effectiveTermName} · ${displayLabel}`,
        category: stu.subtitle || 'Class',
        amount: percent, // Kept as normalized 0-100% for backward compatibility with SchoolTermService
        date: selectedEntryAssessment?.assessmentDate || todayIsoDate(),
        status: scale.numericOnly ? `${percent.toFixed(0)}/100` : band.grade,
        schoolMeta: {
          studentId: stu.id,
          termId: effectiveTermId,
          termName: effectiveTermName,
          academicYear: yearToSave,
          examType: selectedLegacyExamType,
          assessmentId: selectedEntryAssessment?.id || undefined,
          assessmentName: displayLabel,
          assessmentCategory: selectedEntryAssessment?.category || selectedLegacyExamType,
          subject: activeSubjectName,
          rawScore,
          maxMarks: entryMaxMarks,
          contributionPercent: selectedEntryAssessment ? selectedEntryAssessment.contributionPercent : 0,
          includeInFinal: selectedEntryAssessment ? selectedEntryAssessment.includeInFinal && !selectedEntryAssessment.isDiagnostic : true,
          isDiagnostic: selectedEntryAssessment ? selectedEntryAssessment.isDiagnostic : false,
          grade: scale.numericOnly ? `${percent.toFixed(0)}/100` : band.grade,
          points: band.points,
          remark: band.remark,
          teacherRemark: customRemark || undefined,
          scaleName: scale.name,
          educationLevel: level,
        },
        createdAt: existing?.createdAt,
      });
      savedCount += 1;
    }

    if (savedCount === 0) {
      showToast(`Enter at least one mark (0–${entryMaxMarks}) before saving.`);
      return;
    }
    setDraftScores({});
    setDraftRemarks({});
    showToast(`Saved ${savedCount} mark${savedCount === 1 ? '' : 's'} for ${activeSubjectName}.`);
    reload();
  };

  // Persist weighting config & class level overrides
  const persistWeighting = (next: WeightingConfig, summary: string) => {
    saveSchoolRecord(
      {
        id: weighting.id || makeSchoolRecordId('mkwgt'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_WEIGHTING,
        title: 'Assessment Weighting Settings',
        status: next.weightedEnabled ? 'Weighted' : 'Equal Average',
        schoolMeta: {
          weightedEnabled: next.weightedEnabled,
          strictTotalValidation: next.strictTotalValidation,
          classLevelOverrides: next.classLevelOverrides,
          categoryWeights: next.categoryWeights,
        },
        createdAt: weightingRecords[0]?.createdAt,
      },
      {
        module: 'Marks & Grading',
        action: 'edited',
        summary,
      }
    );
    reload();
  };

  // Custom assessment CRUD
  const openCreateAssessment = () => {
    setEditingAssessId(null);
    setAssessName('');
    setAssessCategory('Coursework');
    setAssessYear(selectedYear === 'all' ? defaultTermYear : selectedYear);
    setAssessTermId(effectiveTermId);
    setAssessAllClasses(selectedClassKey === 'all');
    setAssessClassIds(selectedClassKey === 'all' ? [] : [selectedClassKey]);
    setAssessAllSubjects(true);
    setAssessSubjectNames([]);
    setAssessMaxMarks('100');
    setAssessDate(todayIsoDate());
    const suggestedWt = weighting.categoryWeights['Coursework'];
    setAssessWeight(suggestedWt !== undefined ? String(suggestedWt) : '10');
    setAssessIsDiagnostic(false);
    setAssessIncludeInFinal(true);
    setAssessNotes('');
    setAssessModalOpen(true);
  };

  const openEditAssessment = (a: CustomAssessment) => {
    setEditingAssessId(a.id);
    setAssessName(a.name);
    setAssessCategory(String(a.category));
    setAssessYear(a.academicYear || defaultTermYear);
    setAssessTermId(a.termId || effectiveTermId);
    setAssessAllClasses(a.allClasses);
    setAssessClassIds(a.classIds);
    setAssessAllSubjects(a.allSubjects);
    setAssessSubjectNames(a.subjectNames);
    setAssessMaxMarks(String(a.maxMarks || 100));
    setAssessDate(a.assessmentDate || todayIsoDate());
    setAssessWeight(String(a.contributionPercent ?? 0));
    setAssessIsDiagnostic(a.isDiagnostic);
    setAssessIncludeInFinal(a.isDiagnostic ? false : a.includeInFinal);
    setAssessNotes(a.notes || '');
    setAssessModalOpen(true);
  };

  const handleSaveAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessName.trim()) {
      showToast('Enter an assessment name.');
      return;
    }
    if (!assessAllClasses && assessClassIds.length === 0) {
      showToast('Select at least one class or choose All Classes.');
      return;
    }
    if (!assessAllSubjects && assessSubjectNames.length === 0) {
      showToast('Select at least one subject or choose All Subjects.');
      return;
    }
    const maxM = Math.max(1, Number(assessMaxMarks) || 100);
    const weightNum = assessIsDiagnostic || !assessIncludeInFinal ? 0 : Math.min(100, Math.max(0, Number(assessWeight) || 0));
    const termNameForAssess = terms.find((t) => t.id === assessTermId)?.name || effectiveTermName;
    const selectedClassNames = classes
      .filter((c) => assessClassIds.includes(c.id))
      .map((c) => c.title);

    const existingRec = editingAssessId
      ? assessmentRecords.find((r) => r.id === editingAssessId)
      : undefined;

    const newId = existingRec?.id || makeSchoolRecordId('assess');
    saveSchoolRecord(
      {
        id: newId,
        sectionKey: SCHOOL_SECTION_KEYS.MK_ASSESSMENTS,
        title: assessName.trim(),
        subtitle: `${assessYear} · ${termNameForAssess}`,
        category: assessCategory,
        amount: maxM,
        date: assessDate || todayIsoDate(),
        status: assessIsDiagnostic ? 'Diagnostic' : assessIncludeInFinal ? 'Included' : 'Excluded',
        notes: assessNotes.trim() || undefined,
        schoolMeta: {
          category: assessCategory,
          academicYear: assessYear,
          termId: assessTermId,
          termName: termNameForAssess,
          allClasses: assessAllClasses,
          classIds: assessAllClasses ? [] : assessClassIds,
          classNames: assessAllClasses ? [] : selectedClassNames,
          allSubjects: assessAllSubjects,
          subjectNames: assessAllSubjects ? [] : assessSubjectNames,
          maxMarks: maxM,
          assessmentDate: assessDate || todayIsoDate(),
          contributionPercent: weightNum,
          includeInFinal: assessIsDiagnostic ? false : assessIncludeInFinal,
          isDiagnostic: assessIsDiagnostic,
        },
        createdAt: existingRec?.createdAt,
      },
      {
        module: 'Marks & Grading',
        action: existingRec ? 'edited' : 'added',
        summary: `${existingRec ? 'Updated' : 'Created'} assessment "${assessName.trim()}"`,
      }
    );

    setAssessModalOpen(false);
    showToast(existingRec ? 'Assessment updated.' : 'Assessment created.');
    reload();
  };

  // Grading scale resolution for selected scope tab (independent per level)
  const currentScopeScale = useMemo(() => {
    if (scaleScope === 'default') return resolveDefaultScale(scaleRecords);
    return resolveScaleForLevel(scaleScope, scaleRecords);
  }, [scaleScope, scaleRecords]);

  const scopeScaleRecord = useMemo(() => {
    if (scaleScope === 'default') {
      return scaleRecords.find((r) => !r.schoolMeta?.educationLevel || r.schoolMeta?.educationLevel === 'default') || null;
    }
    return scaleRecords.find((r) => r.schoolMeta?.educationLevel === scaleScope) || null;
  }, [scaleScope, scaleRecords]);

  const applyPresetToScope = (presetName: string, bands: GradeBand[], numericOnly: boolean) => {
    const scopeLabel =
      scaleScope === 'default'
        ? 'Global Default'
        : EDUCATION_LEVELS.find((l) => l.id === scaleScope)?.label || scaleScope;
    saveSchoolRecord(
      {
        id: scopeScaleRecord?.id || makeSchoolRecordId('gscale'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_SCALES,
        title: presetName,
        subtitle: scopeLabel,
        status: 'Active',
        schoolMeta: {
          educationLevel: scaleScope,
          numericOnly,
          bands,
        },
        createdAt: scopeScaleRecord?.createdAt,
      },
      {
        module: 'Marks & Grading',
        action: 'edited',
        summary: `Set ${scopeLabel} grading scale to "${presetName}"`,
      }
    );
    showToast(`${scopeLabel} scale set to ${presetName}.`);
    reload();
  };

  const openCustomScaleModal = () => {
    setScaleDraftName(currentScopeScale.name);
    setScaleDraftNumericOnly(Boolean(currentScopeScale.numericOnly));
    setScaleDraftBands(currentScopeScale.bands.map((b) => ({ ...b })));
    setScaleModalOpen(true);
  };

  const handleSaveCustomScale = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = scaleDraftBands
      .map((b) => ({
        grade: b.grade.trim() || `${b.minScore}–${b.maxScore}`,
        minScore: Math.max(0, Math.min(100, Number(b.minScore) || 0)),
        maxScore: Math.max(0, Math.min(100, Number(b.maxScore) || 0)),
        points: Number(b.points) || 0,
        remark: b.remark.trim(),
      }))
      .filter((b) => b.maxScore >= b.minScore)
      .sort((a, b) => b.minScore - a.minScore);

    if (cleaned.length === 0) {
      showToast('Add at least one valid grade band (min ≤ max).');
      return;
    }
    applyPresetToScope(scaleDraftName.trim() || 'Custom Grading Scale', cleaned, scaleDraftNumericOnly);
    setScaleModalOpen(false);
  };

  // Comments & Competencies modal handlers
  const openCommentsModal = (stuId: string) => {
    const row = fullConsolidatedRows.find((r) => r.student.id === stuId);
    if (!row) return;
    setCommentStudentId(stuId);
    setDraftClassComment(row.comment?.classTeacherComment || '');
    setDraftHeadComment(row.comment?.headTeacherComment || '');
    setDraftConduct(row.comment?.conductRemark || '');
    setDraftAttendance(row.comment?.attendanceDays || '');
    const existingComps = row.comment?.competencies || [];
    if (existingComps.length > 0) {
      setDraftCompetencies(existingComps.map((c) => ({ ...c })));
    } else {
      setDraftCompetencies(
        getDefaultCompetenciesForLevel(row.educationLevel).map((area) => ({
          area,
          rating: '',
          comment: '',
        }))
      );
    }
    setNewCompArea('');
  };

  const handleSaveComments = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentStudentId) return;
    const stu = students.find((s) => s.id === commentStudentId);
    const yearToSave = selectedYear === 'all' ? defaultTermYear : selectedYear;
    const existing = commentRecords.find(
      (r) =>
        r.schoolMeta?.studentId === commentStudentId &&
        r.schoolMeta?.termId === effectiveTermId &&
        (!r.schoolMeta?.academicYear || String(r.schoolMeta.academicYear) === yearToSave)
    );
    saveSchoolRecord(
      {
        id: existing?.id || makeSchoolRecordId('mkcmt'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_COMMENTS,
        title: `${stu?.title || 'Learner'} · ${effectiveTermName}`,
        subtitle: yearToSave,
        status: 'Saved',
        date: todayIsoDate(),
        schoolMeta: {
          studentId: commentStudentId,
          termId: effectiveTermId,
          academicYear: yearToSave,
          classTeacherComment: draftClassComment.trim(),
          headTeacherComment: draftHeadComment.trim(),
          conductRemark: draftConduct.trim(),
          attendanceDays: draftAttendance.trim(),
          competencies: draftCompetencies.filter((c) => c.area.trim()),
        },
        createdAt: existing?.createdAt,
      },
      {
        module: 'Marks & Grading',
        action: existing ? 'edited' : 'added',
        summary: `Updated report comments & competencies for ${stu?.title || 'learner'}`,
      }
    );
    setCommentStudentId(null);
    showToast('Comments & competencies saved.');
    reload();
  };

  // Export handlers
  const handleConsolidatedPdf = async () => {
    if (consolidatedRows.length === 0) {
      showToast('No learners available to export.');
      return;
    }
    const res = await downloadConsolidatedClassPdf({
      rows: consolidatedRows,
      assessments: consolidatedAssessments,
      business,
      classLabel: selectedClassLabel,
      subjectLabel: consolidatedSubject === 'all' ? 'All Subjects' : consolidatedSubject,
      termName: effectiveTermName,
      academicYear: selectedYear === 'all' ? '' : selectedYear,
      weightedMode: weighting.weightedEnabled,
    });
    showToast(res.success ? 'Consolidated PDF saved!' : res.message || 'Could not export PDF.');
  };

  const handleConsolidatedExcel = async () => {
    if (consolidatedRows.length === 0) {
      showToast('No learners available to export.');
      return;
    }
    const res = await downloadConsolidatedExcel({
      rows: consolidatedRows,
      assessments: consolidatedAssessments,
      classLabel: selectedClassLabel,
      subjectLabel: consolidatedSubject === 'all' ? 'All Subjects' : consolidatedSubject,
      termName: effectiveTermName,
      academicYear: selectedYear === 'all' ? '' : selectedYear,
      subjects: consolidatedSubject === 'all' ? allSubjectNames : [consolidatedSubject],
    });
    showToast(res.success ? 'Consolidated Excel saved!' : res.message || 'Could not export Excel.');
  };

  const handleBulkReportsDownload = async (format: 'pdf' | 'xlsx') => {
    const targetRows = reportMode === 'consolidated' ? consolidatedRows : scoredReportRows;
    if (targetRows.length === 0) {
      showToast('No marks recorded yet for this selection.');
      return;
    }
    const yr = selectedYear === 'all' ? '' : selectedYear;
    if (reportMode === 'consolidated') {
      if (format === 'pdf') await handleConsolidatedPdf();
      else await handleConsolidatedExcel();
      return;
    }
    if (reportMode === 'individual') {
      const res =
        format === 'pdf'
          ? await downloadIndividualAssessmentsPdf({
              rows: targetRows,
              assessments: termAllAssessments,
              business,
              termName: effectiveTermName,
              academicYear: yr,
              filenameSuffix: selectedClassLabel,
            })
          : await downloadIndividualAssessmentsExcel({
              rows: targetRows,
              assessments: termAllAssessments,
              termName: effectiveTermName,
              academicYear: yr,
              filenameSuffix: selectedClassLabel,
            });
      showToast(res.success ? `All assessment reports (${format.toUpperCase()}) saved!` : res.message || 'Export failed.');
      return;
    }
    const res =
      format === 'pdf'
        ? await downloadReportCardsPdf({
            rows: targetRows,
            business,
            termName: effectiveTermName,
            academicYear: yr,
            weightedMode: weighting.weightedEnabled,
            filenameSuffix: selectedClassLabel,
          })
        : await downloadReportCardsExcel({
            rows: targetRows,
            termName: effectiveTermName,
            academicYear: yr,
            filenameSuffix: selectedClassLabel,
          });
    showToast(res.success ? `All report cards (${format.toUpperCase()}) saved!` : res.message || 'Export failed.');
  };

  const reportRow = reportStudentId
    ? fullConsolidatedRows.find((r) => r.student.id === reportStudentId) || null
    : null;
  const individualRow = individualStudentId
    ? fullConsolidatedRows.find((r) => r.student.id === individualStudentId) || null
    : null;
  const commentRow = commentStudentId
    ? fullConsolidatedRows.find((r) => r.student.id === commentStudentId) || null
    : null;

  const isAllSubjectsView = consolidatedSubject === 'all';
  const showConsolidatedPts = consolidatedRows.some((r) => !r.scale.numericOnly);

  return (
    <div className="space-y-4">
      {/* Shared Academic Term Bar + Academic Year Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="flex-1 min-w-0">
          <SchoolTermBar terms={terms} activeTerm={activeTerm} onSelectTerm={setActiveTerm} compact />
        </div>
        <select
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          className={`${schoolInputCls} sm:w-36 shrink-0`}
          aria-label="Academic Year"
        >
          <option value="all">All Years</option>
          {availableYears.map((yr) => (
            <option key={yr} value={yr}>
              Year {yr}
            </option>
          ))}
        </select>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Learners" value={filteredStudents.length} sub={selectedClassLabel} tone="slate" />
        <SchoolStatCard label="Subjects" value={allSubjects.length} sub="Active curriculum" tone="indigo" />
        <SchoolStatCard
          label="Assessments"
          value={termCustomAssessments.length}
          sub={`${effectiveTermName} · ${activeYearLabel}`}
          tone="emerald"
        />
        <SchoolStatCard
          label="Calculation"
          value={weighting.weightedEnabled ? 'Weighted' : 'Average'}
          sub={weighting.weightedEnabled ? `${weightValidation.totalPercent}% weight set` : 'Equal weight mode'}
          tone={weighting.weightedEnabled ? (weightValidation.isValid ? 'emerald' : 'amber') : 'blue'}
        />
      </div>

      {/* Sub-tabs + Primary Context Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchoolSubTabs<MarksTab>
          tabs={[
            { key: 'entry', label: 'Enter Marks' },
            { key: 'assessments', label: 'Assessments', count: termCustomAssessments.length },
            { key: 'consolidated', label: 'Consolidated' },
            { key: 'reports', label: 'Reports & Cards', count: totalRankedStudents },
            { key: 'subjects', label: 'Subjects', count: allSubjects.length },
            { key: 'grading', label: 'Grading Scale' },
          ]}
          active={tab}
          onChange={setTab}
        />

        {tab === 'assessments' && adminPerms.add && (
          <button type="button" onClick={openCreateAssessment} className={schoolPrimaryBtnCls}>
            <Plus className="w-3.5 h-3.5" />
            <span>New Assessment</span>
          </button>
        )}
      </div>

      {/* Shared Filters */}
      {(tab === 'entry' || tab === 'assessments' || tab === 'consolidated' || tab === 'reports') && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={selectedClassKey}
            onChange={(e) => setSelectedClassKey(e.target.value)}
            className={schoolInputCls}
          >
            <option value="all">All Classes ({students.length} learners)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {normalizeClassName(c)}
              </option>
            ))}
          </select>

          {tab === 'entry' && (
            <>
              <select
                value={selectedAssessmentKey}
                onChange={(e) => {
                  setSelectedAssessmentKey(e.target.value);
                  setDraftScores({});
                  setDraftRemarks({});
                }}
                className={schoolInputCls}
              >
                {termCustomAssessments.length > 0 && (
                  <optgroup label="Custom Assessments">
                    {termCustomAssessments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.maxMarks}m
                        {a.isDiagnostic ? ' · Diagnostic' : a.includeInFinal ? ` · ${a.contributionPercent}%` : ' · Excluded'}
                        )
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Standard Exam Types">
                  {LEGACY_EXAM_TYPES.map((et) => (
                    <option key={et} value={`${LEGACY_PREFIX}${et}`}>
                      {et} (100m)
                    </option>
                  ))}
                </optgroup>
              </select>

              <select
                value={activeSubjectName}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className={schoolInputCls}
              >
                {allSubjects.length === 0 ? (
                  <option value="">No subjects yet — add one</option>
                ) : (
                  allSubjects.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))
                )}
              </select>
            </>
          )}

          {tab === 'consolidated' && (
            <>
              <select
                value={consolidatedSubject}
                onChange={(e) => setConsolidatedSubject(e.target.value)}
                className={schoolInputCls}
              >
                <option value="all">All Subjects ({allSubjects.length})</option>
                {allSubjects.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <button type="button" onClick={() => void handleConsolidatedPdf()} className={`${schoolSecondaryBtnCls} flex-1`}>
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button type="button" onClick={() => void handleConsolidatedExcel()} className={`${schoolPrimaryBtnCls} flex-1`}>
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
              </div>
            </>
          )}

          {tab === 'reports' && (
            <>
              <select
                value={reportMode}
                onChange={(e) => setReportMode(e.target.value as ReportMode)}
                className={schoolInputCls}
              >
                <option value="cards">Final Term Report Cards</option>
                <option value="individual">Individual Assessment Reports</option>
                <option value="consolidated">Class Consolidated Marks</option>
              </select>
              <div className="flex gap-2">
                <button type="button" onClick={() => void handleBulkReportsDownload('pdf')} className={`${schoolSecondaryBtnCls} flex-1`}>
                  <Download className="w-3.5 h-3.5" />
                  <span>All PDF</span>
                </button>
                <button type="button" onClick={() => void handleBulkReportsDownload('xlsx')} className={`${schoolPrimaryBtnCls} flex-1`}>
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>All Excel</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 1: ENTER MARKS ==================== */}
      {tab === 'entry' && (
        <div className="space-y-2.5">
          {allSubjects.length === 0 ? (
            <SchoolEmptyState
              icon={BookOpenCheck}
              title="Create Subjects First"
              description="Please first create your subjects in the Subjects section on the Home page, then return here to enter marks."
            />
          ) : filteredStudents.length === 0 ? (
            <SchoolEmptyState
              icon={Award}
              title="No Learners Found"
              description="Register students in your School Manager Students tab first so they appear automatically here."
            />
          ) : (
            <div className={`${schoolCardCls} space-y-2.5`}>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0 space-y-1">
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    {activeSubjectName} · {effectiveTermName}
                  </h4>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SchoolBadge
                      label={selectedEntryAssessment ? selectedEntryAssessment.name : selectedLegacyExamType}
                      tone="emerald"
                    />
                    <SchoolBadge label={`Max: ${entryMaxMarks}`} tone="slate" />
                    {selectedEntryAssessment?.isDiagnostic ? (
                      <SchoolBadge label="Diagnostic (Excluded)" tone="amber" />
                    ) : selectedEntryAssessment && !selectedEntryAssessment.includeInFinal ? (
                      <SchoolBadge label="Excluded from Final" tone="slate" />
                    ) : selectedEntryAssessment && selectedEntryAssessment.contributionPercent > 0 ? (
                      <SchoolBadge label={`Weight: ${selectedEntryAssessment.contributionPercent}%`} tone="blue" />
                    ) : null}
                  </div>
                </div>
                {(adminPerms.add || adminPerms.edit) && (
                  <button type="button" onClick={handleSaveMarksBatch} className={schoolPrimaryBtnCls}>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Marks</span>
                  </button>
                )}
              </div>

              {entryScopeWarning && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{entryScopeWarning} You can still enter marks if needed.</span>
                </div>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.map((stu) => {
                  const key = entryKeyForStudent(stu.id);
                  const existing = findExistingEntry(stu.id, activeSubjectName);
                  const savedRaw = existing ? computeMarkScorePercent(existing, entryMaxMarks).rawScore : null;
                  const val = draftScores[key] !== undefined ? draftScores[key] : savedRaw !== null ? String(savedRaw) : '';
                  const remarkVal =
                    draftRemarks[key] !== undefined
                      ? draftRemarks[key]
                      : String(existing?.schoolMeta?.teacherRemark || '');
                  const numeric = val !== '' ? Number(val) : NaN;
                  const percent = Number.isFinite(numeric)
                    ? Math.min(100, Math.max(0, (numeric / entryMaxMarks) * 100))
                    : NaN;
                  const { level, scale } = getStudentLevelAndScale(stu);
                  const band = Number.isFinite(percent) ? resolveGrade(percent, scale.bands) : null;

                  return (
                    <div key={stu.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {stu.title}
                          </p>
                          <SchoolBadge label={levelShortLabel(level)} tone={levelBadgeTone(level)} />
                        </div>
                        <p className="text-[10.5px] text-slate-500 truncate">
                          {stu.subtitle || 'Class N/A'} · {scale.name}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          disabled={!adminPerms.add && !adminPerms.edit}
                          value={remarkVal}
                          onChange={(e) => setDraftRemarks((prev) => ({ ...prev, [key]: e.target.value }))}
                          placeholder="Optional remark"
                          className="w-32 sm:w-40 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium focus:outline-hidden focus:ring-2 focus:ring-emerald-500/40"
                        />
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            max={entryMaxMarks}
                            step="any"
                            disabled={!adminPerms.add && !adminPerms.edit}
                            value={val}
                            onChange={(e) => setDraftScores((prev) => ({ ...prev, [key]: e.target.value }))}
                            placeholder={`0–${entryMaxMarks}`}
                            className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-center focus:outline-hidden focus:ring-2 focus:ring-emerald-500/40"
                          />
                        </div>
                        <div className="w-24 text-right shrink-0">
                          {band ? (
                            <SchoolBadge
                              label={
                                scale.numericOnly
                                  ? `${percent.toFixed(0)} · ${band.remark.split(' ')[0]}`
                                  : `${band.grade} (${percent.toFixed(0)}%)`
                              }
                              tone={scoreTone(percent)}
                            />
                          ) : (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: ASSESSMENTS & WEIGHTING ==================== */}
      {tab === 'assessments' && (
        <div className="space-y-3">
          {/* Weighting Configuration Card */}
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
                  <span>Assessment Weighting</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Combine coursework, assignments, tests, practicals, projects &amp; exams using custom contribution percentages.
                </p>
              </div>
              {adminPerms.edit && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={weighting.weightedEnabled}
                      onChange={(e) =>
                        persistWeighting(
                          { ...weighting, weightedEnabled: e.target.checked },
                          `Set weighted calculations ${e.target.checked ? 'enabled' : 'disabled'}`
                        )
                      }
                      className="rounded border-slate-300 text-[#0E6A33] focus:ring-emerald-500"
                    />
                    <span>Enable Weighting</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={weighting.strictTotalValidation}
                      onChange={(e) =>
                        persistWeighting(
                          { ...weighting, strictTotalValidation: e.target.checked },
                          `Updated strict 100% validation`
                        )
                      }
                      className="rounded border-slate-300 text-[#0E6A33] focus:ring-emerald-500"
                    />
                    <span>Validate 100%</span>
                  </label>
                </div>
              )}
            </div>

            {weighting.weightedEnabled && (
              <div className="space-y-2">
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      weightValidation.status === 'valid'
                        ? 'bg-emerald-600'
                        : weightValidation.status === 'over'
                        ? 'bg-rose-500'
                        : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, weightValidation.totalPercent))}%` }}
                  />
                </div>
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[11px] font-semibold ${
                    weightValidation.status === 'valid'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200'
                      : weightValidation.status === 'over'
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200'
                      : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {weightValidation.status === 'valid' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{weightValidation.message}</span>
                  </span>
                  <span className="text-[10.5px] opacity-85">
                    {weightValidation.includedCount} included · {weightValidation.diagnosticCount} diagnostic ·{' '}
                    {weightValidation.excludedCount} excluded
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Assessments List */}
          {scopedCustomForWeighting.length === 0 ? (
            <SchoolEmptyState
              icon={ClipboardList}
              title="No Custom Assessments Yet"
              description="Create coursework, assignments, homework, weekly/monthly tests, practicals, projects, mid-term, diagnostic, or end-of-term exams."
              actionLabel={adminPerms.add ? 'Create First Assessment' : undefined}
              onAction={openCreateAssessment}
            />
          ) : (
            <div className="space-y-2.5">
              {scopedCustomForWeighting.map((a) => (
                <div key={a.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{a.name}</h4>
                      <SchoolBadge label={String(a.category)} tone="indigo" />
                      <SchoolBadge label={`${a.maxMarks} marks`} tone="slate" />
                      {a.isDiagnostic ? (
                        <SchoolBadge label="Diagnostic · Excluded" tone="amber" />
                      ) : !a.includeInFinal ? (
                        <SchoolBadge label="Excluded from Final" tone="slate" />
                      ) : (
                        <SchoolBadge label={`Weight: ${a.contributionPercent}%`} tone="emerald" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {a.academicYear} · {a.termName}
                      {a.assessmentDate ? ` · ${a.assessmentDate}` : ''} · Classes:{' '}
                      {a.allClasses ? 'All Classes' : a.classNames.join(', ') || 'Selected'} · Subjects:{' '}
                      {a.allSubjects ? 'All Subjects' : a.subjectNames.join(', ') || 'Selected'}
                    </p>
                    {a.notes && <p className="text-[11px] text-slate-400 italic">{a.notes}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => openEditAssessment(a)}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        title="Edit Assessment"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            id: a.id,
                            label: `assessment "${a.name}"`,
                            title: 'Delete Assessment?',
                          })
                        }
                        className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                        title="Delete Assessment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: CONSOLIDATED RESULTS ==================== */}
      {tab === 'consolidated' && (
        <div className="space-y-3">
          {consolidatedRows.length === 0 ? (
            <SchoolEmptyState
              icon={Layers}
              title="No Consolidated Results Yet"
              description="Enter marks for learners in this academic year and term to view the consolidated results matrix."
            />
          ) : (
            <div className={`${schoolCardCls} space-y-2.5 overflow-hidden`}>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {selectedClassLabel} · {isAllSubjectsView ? 'All Subjects' : consolidatedSubject}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {activeYearLabel} · {effectiveTermName} ·{' '}
                    {weighting.weightedEnabled ? 'Weighted Final Calculation' : 'Equal Average Calculation'}
                    {!isAllSubjectsView ? ' · (Diag) = excluded from final mark' : ''}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto -mx-3.5 px-3.5">
                <table className="w-full text-xs border-collapse min-w-[640px]">
                  <thead>
                    <tr className="bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 text-[10.5px]">
                      <th className="text-center px-2 py-2 rounded-l-lg w-10">Pos</th>
                      <th className="text-left px-2.5 py-2 min-w-[160px]">Learner</th>
                      {isAllSubjectsView
                        ? allSubjectNames.map((subj) => (
                            <th key={subj} className="text-center px-2 py-2 whitespace-nowrap">
                              {subj}
                            </th>
                          ))
                        : consolidatedAssessments.map((a) => (
                            <th key={a.id} className="text-center px-2 py-2 whitespace-nowrap">
                              <div>{a.name}</div>
                              <div className="text-[9px] font-semibold opacity-80">
                                /{a.maxMarks}
                                {a.isDiagnostic
                                  ? ' · Diag'
                                  : a.includeInFinal && a.contributionPercent > 0
                                  ? ` · ${a.contributionPercent}%`
                                  : !a.includeInFinal
                                  ? ' · Excl'
                                  : ''}
                              </div>
                            </th>
                          ))}
                      {isAllSubjectsView ? (
                        <>
                          <th className="text-center px-2 py-2">Total</th>
                          <th className="text-center px-2 py-2">Avg %</th>
                        </>
                      ) : (
                        <th className="text-center px-2 py-2">Final %</th>
                      )}
                      <th className={`text-center px-2 py-2 ${!showConsolidatedPts ? 'rounded-r-lg' : ''}`}>
                        Grade / Remark
                      </th>
                      {showConsolidatedPts && <th className="text-center px-2 py-2 rounded-r-lg">Pts</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {consolidatedRows.map((row) => {
                      const singleRes = !isAllSubjectsView ? row.subjectResults[0] : null;
                      return (
                        <tr key={row.student.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-2 py-2 text-center font-black text-slate-600 dark:text-slate-300">
                            {row.position || '—'}
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="font-bold text-slate-900 dark:text-white">{row.student.title}</div>
                            <div className="text-[10px] text-slate-400">
                              {row.student.subtitle || '—'} · {levelShortLabel(row.educationLevel)}
                            </div>
                          </td>
                          {isAllSubjectsView
                            ? row.subjectResults.map((sr) => (
                                <td key={sr.subject} className="px-2 py-2 text-center font-semibold">
                                  {sr.finalPercent !== null ? sr.finalPercent.toFixed(1) : '—'}
                                </td>
                              ))
                            : consolidatedAssessments.map((a) => {
                                const cell = singleRes?.byAssessment[a.id];
                                return (
                                  <td
                                    key={a.id}
                                    className={`px-2 py-2 text-center font-semibold ${
                                      a.isDiagnostic ? 'text-amber-700 dark:text-amber-300' : ''
                                    }`}
                                  >
                                    {cell ? (
                                      <span>
                                        {cell.rawScore}
                                        <span className="text-[10px] text-slate-400">/{cell.maxMarks}</span>
                                      </span>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                );
                              })}
                          {isAllSubjectsView ? (
                            <>
                              <td className="px-2 py-2 text-center font-black">{row.total.toFixed(1)}</td>
                              <td className="px-2 py-2 text-center font-black">{row.average.toFixed(1)}%</td>
                            </>
                          ) : (
                            <td className="px-2 py-2 text-center font-black">
                              {singleRes?.finalPercent !== null && singleRes?.finalPercent !== undefined
                                ? `${singleRes.finalPercent.toFixed(1)}%`
                                : '—'}
                            </td>
                          )}
                          <td className="px-2 py-2 text-center">
                            {isAllSubjectsView ? (
                              row.overallGrade ? (
                                <SchoolBadge
                                  label={row.scale.numericOnly ? row.overallGrade.remark : row.overallGrade.grade}
                                  tone={scoreTone(row.average)}
                                />
                              ) : (
                                '—'
                              )
                            ) : singleRes?.grade ? (
                              <SchoolBadge
                                label={row.scale.numericOnly ? singleRes.grade.remark : singleRes.grade.grade}
                                tone={scoreTone(singleRes.finalPercent || 0)}
                              />
                            ) : (
                              '—'
                            )}
                          </td>
                          {showConsolidatedPts && (
                            <td className="px-2 py-2 text-center font-bold text-slate-600 dark:text-slate-300">
                              {row.scale.numericOnly
                                ? '—'
                                : isAllSubjectsView
                                ? row.totalPoints
                                : singleRes?.grade?.points ?? '—'}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: REPORTS & CARDS ==================== */}
      {tab === 'reports' && (
        <div className="space-y-2.5">
          {reportMode === 'consolidated' ? (
            <div className={`${schoolCardCls} space-y-2.5 text-center py-6`}>
              <FileSpreadsheet className="w-8 h-8 text-[#0E6A33] dark:text-emerald-400 mx-auto" />
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Class Consolidated Marks Report
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Export all {consolidatedRows.length} learners and their marks across every assessment (one subject or all subjects) to PDF or multi-sheet Excel.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button type="button" onClick={() => setTab('consolidated')} className={schoolSecondaryBtnCls}>
                  <Layers className="w-3.5 h-3.5" />
                  <span>Preview Matrix</span>
                </button>
                <button type="button" onClick={() => void handleConsolidatedPdf()} className={schoolSecondaryBtnCls}>
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
                <button type="button" onClick={() => void handleConsolidatedExcel()} className={schoolPrimaryBtnCls}>
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Download Excel</span>
                </button>
              </div>
            </div>
          ) : fullConsolidatedRows.length === 0 ? (
            <SchoolEmptyState
              icon={FileText}
              title="No Learner Reports Yet"
              description="Enter marks under the Enter Marks tab to automatically compute totals, averages, grades, competencies, and report cards."
            />
          ) : (
            fullConsolidatedRows.map((row) => {
              const scoredCount = row.subjectResults.filter((sr) => sr.finalPercent !== null).length;
              const isNursery = Boolean(row.scale.numericOnly);
              return (
                <div key={row.student.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {row.position > 0 && (
                        <SchoolBadge label={`#${row.position}`} tone={row.position <= 3 ? 'emerald' : 'slate'} />
                      )}
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {row.student.title}
                      </h4>
                      <SchoolBadge label={row.student.subtitle || 'Class N/A'} tone="slate" />
                      <SchoolBadge label={levelShortLabel(row.educationLevel)} tone={levelBadgeTone(row.educationLevel)} />
                      {row.overallGrade && (
                        <SchoolBadge
                          label={isNursery ? row.overallGrade.remark : row.overallGrade.grade}
                          tone={scoreTone(row.average)}
                        />
                      )}
                    </div>
                    {scoredCount > 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {scoredCount} subject{scoredCount === 1 ? '' : 's'} · Total:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">{row.total.toFixed(1)}</strong> · Avg:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">{row.average.toFixed(1)}%</strong>
                        {!isNursery && (
                          <>
                            {' '}
                            · Points: <strong>{row.totalPoints}</strong>
                          </>
                        )}
                        {row.comment && <span className="ml-1.5 text-emerald-600 dark:text-emerald-400 font-bold">· Comments added</span>}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-400">
                        No marks recorded for {effectiveTermName} ({activeYearLabel}).
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => openCommentsModal(row.student.id)}
                        className={schoolSecondaryBtnCls}
                        title="Edit teacher comments & developmental competencies"
                      >
                        <MessageSquareText className="w-3.5 h-3.5" />
                        <span>Comments &amp; Skills</span>
                      </button>
                    )}
                    {scoredCount > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setIndividualStudentId(row.student.id)}
                          className={schoolSecondaryBtnCls}
                        >
                          <ClipboardList className="w-3.5 h-3.5" />
                          <span>Assessments</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setReportStudentId(row.student.id)}
                          className={schoolPrimaryBtnCls}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Report Card</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ==================== TAB 5: SUBJECTS (READ-ONLY FROM HOME SUBJECTS) ==================== */}
      {tab === 'subjects' && (
        <div className="space-y-2.5">
          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
            Showing subjects created from the <strong>Subjects</strong> section on the Home page. To add, edit, or remove subjects, open <strong>Home → Subjects</strong>.
          </div>
          {allSubjects.length === 0 ? (
            <SchoolEmptyState
              icon={BookOpenCheck}
              title="No Subjects Created Yet"
              description="Please first create your subjects in the Subjects section on the Home page. They will appear here automatically."
            />
          ) : (
            allSubjects.map((s) => (
              <div key={s.name} className={`${schoolCardCls} flex items-center justify-between gap-3`}>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{s.name}</h4>
                    {s.code && <SchoolBadge label={s.code} tone="slate" />}
                    <SchoolBadge label={s.classLabel} tone="indigo" />
                    {s.teachers.length > 0 && <SchoolBadge label={s.teachers.join(', ')} tone="emerald" />}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ==================== TAB 6: INDEPENDENT GRADING SCALE ==================== */}
      {tab === 'grading' && (
        <div className="space-y-3">
          {/* Education level tabs */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'default', label: 'Global Default' },
                { key: 'nursery', label: 'Nursery / Pre-Primary' },
                { key: 'primary', label: 'Primary' },
                { key: 'secondary', label: 'Secondary' },
              ] as { key: ScaleScopeKey; label: string }[]
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setScaleScope(opt.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  scaleScope === opt.key
                    ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-emerald-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Active scale panel */}
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {currentScopeScale.name}
                  </h4>
                  {currentScopeScale.numericOnly && (
                    <SchoolBadge label="Numeric-Only (No Letter Grades)" tone="cyan" />
                  )}
                  {!scopeScaleRecord && scaleScope !== 'default' && (
                    <SchoolBadge
                      label={scaleScope === 'nursery' ? 'Built-in Default' : 'Inherits Global Default'}
                      tone="slate"
                    />
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Changes here apply only to{' '}
                  <strong>
                    {scaleScope === 'default'
                      ? 'the global fallback scale'
                      : EDUCATION_LEVELS.find((l) => l.id === scaleScope)?.label}
                  </strong>
                  . Historical marks keep their saved grades &amp; remarks.
                </p>
              </div>
              {adminPerms.edit && (
                <div className="flex flex-wrap gap-1.5">
                  {SCALE_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => applyPresetToScope(preset.name, preset.bands, preset.numericOnly)}
                      className={schoolSecondaryBtnCls}
                    >
                      {preset.shortLabel}
                    </button>
                  ))}
                  <button type="button" onClick={openCustomScaleModal} className={schoolPrimaryBtnCls}>
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>Customize</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {currentScopeScale.bands.map((b, idx) => (
                <div
                  key={`${b.grade}-${b.minScore}-${idx}`}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <div className="flex items-center gap-2">
                    {!currentScopeScale.numericOnly && (
                      <span className="font-black text-[#0E6A33] dark:text-emerald-400 w-8">{b.grade}</span>
                    )}
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {b.minScore}–{b.maxScore}
                      {currentScopeScale.numericOnly ? '' : '%'}
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {currentScopeScale.numericOnly ? b.remark : `${b.points} pt · ${b.remark}`}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Class Level Mapping */}
          {classes.length > 0 && (
            <div className={`${schoolCardCls} space-y-2.5`}>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
                  <span>Class Education Level Mapping</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Assign Nursery, Primary, or Secondary to each class so it automatically uses the right grading scale and competencies.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {classes.map((cls) => {
                  const detected = inferEducationLevel(cls.title, weighting.classLevelOverrides, cls.id);
                  return (
                    <div
                      key={cls.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60"
                    >
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {normalizeClassName(cls)}
                      </span>
                      <select
                        disabled={!adminPerms.edit}
                        value={detected}
                        onChange={(e) => {
                          const lvl = e.target.value as EducationLevel;
                          persistWeighting(
                            {
                              ...weighting,
                              classLevelOverrides: {
                                ...weighting.classLevelOverrides,
                                [cls.id]: lvl,
                              },
                            },
                            `Assigned "${cls.title}" to ${lvl} grading level`
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100"
                      >
                        {EDUCATION_LEVELS.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODALS ==================== */}

      {/* Create / Edit Custom Assessment Modal */}
      <SchoolModal
        open={assessModalOpen}
        title={editingAssessId ? 'Edit Assessment' : 'New Custom Assessment'}
        subtitle="Configure scope, max marks, weight %, and diagnostic exclusion."
        maxWidthClass="max-w-xl"
        onClose={() => setAssessModalOpen(false)}
      >
        <form onSubmit={handleSaveAssessment} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Assessment Name *</label>
              <input
                type="text"
                value={assessName}
                onChange={(e) => setAssessName(e.target.value)}
                placeholder="e.g. Week 4 Maths Quiz"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Category</label>
              <select
                value={assessCategory}
                onChange={(e) => {
                  const cat = e.target.value;
                  setAssessCategory(cat);
                  if (cat === 'Diagnostic') {
                    setAssessIsDiagnostic(true);
                    setAssessIncludeInFinal(false);
                    setAssessWeight('0');
                  } else if (!editingAssessId && weighting.categoryWeights[cat] !== undefined) {
                    setAssessWeight(String(weighting.categoryWeights[cat]));
                  }
                }}
                className={schoolInputCls}
              >
                {ASSESSMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Academic Year</label>
              <input
                type="text"
                value={assessYear}
                onChange={(e) => setAssessYear(e.target.value)}
                placeholder="2026"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Term</label>
              <select value={assessTermId} onChange={(e) => setAssessTermId(e.target.value)} className={schoolInputCls}>
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Max Marks *</label>
              <input
                type="number"
                min={1}
                value={assessMaxMarks}
                onChange={(e) => setAssessMaxMarks(e.target.value)}
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Weight (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                disabled={assessIsDiagnostic || !assessIncludeInFinal}
                value={assessIsDiagnostic || !assessIncludeInFinal ? '0' : assessWeight}
                onChange={(e) => setAssessWeight(e.target.value)}
                className={`${schoolInputCls} disabled:opacity-50`}
              />
            </div>
          </div>

          <div>
            <label className={schoolLabelCls}>Assessment Date</label>
            <input type="date" value={assessDate} onChange={(e) => setAssessDate(e.target.value)} className={schoolInputCls} />
          </div>

          {/* Class Scope */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">Classes</span>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={assessAllClasses}
                  onChange={(e) => setAssessAllClasses(e.target.checked)}
                />
                <span>All Classes</span>
              </label>
            </div>
            {!assessAllClasses && (
              <div className="flex flex-wrap gap-2">
                {classes.length === 0 ? (
                  <p className="text-[11px] text-slate-400">No classes registered yet.</p>
                ) : (
                  classes.map((c) => {
                    const checked = assessClassIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          checked
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-[#0E6A33] dark:text-emerald-300'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setAssessClassIds((prev) =>
                              e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                            )
                          }
                        />
                        <span>{normalizeClassName(c)}</span>
                      </label>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Subject Scope */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">Subjects</span>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={assessAllSubjects}
                  onChange={(e) => setAssessAllSubjects(e.target.checked)}
                />
                <span>All Subjects</span>
              </label>
            </div>
            {!assessAllSubjects && (
              <div className="flex flex-wrap gap-2">
                {allSubjects.length === 0 ? (
                  <p className="text-[11px] text-slate-400">No subjects configured yet.</p>
                ) : (
                  allSubjects.map((s) => {
                    const checked = assessSubjectNames.includes(s.name);
                    return (
                      <label
                        key={s.name}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          checked
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 text-indigo-700 dark:text-indigo-300'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setAssessSubjectNames((prev) =>
                              e.target.checked ? [...prev, s.name] : prev.filter((n) => n !== s.name)
                            )
                          }
                        />
                        <span>{s.name}</span>
                      </label>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Diagnostic & Include toggles */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={assessIsDiagnostic}
                onChange={(e) => {
                  const diag = e.target.checked;
                  setAssessIsDiagnostic(diag);
                  if (diag) {
                    setAssessIncludeInFinal(false);
                    setAssessWeight('0');
                  }
                }}
              />
              <span>Diagnostic assessment (does not contribute to final marks)</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                disabled={assessIsDiagnostic}
                checked={!assessIsDiagnostic && assessIncludeInFinal}
                onChange={(e) => setAssessIncludeInFinal(e.target.checked)}
              />
              <span className={assessIsDiagnostic ? 'opacity-50' : ''}>
                Include in final term calculations
              </span>
            </label>
          </div>

          <div>
            <label className={schoolLabelCls}>Notes (optional)</label>
            <input
              type="text"
              value={assessNotes}
              onChange={(e) => setAssessNotes(e.target.value)}
              placeholder="e.g. Covers Term 1 fractions and decimals"
              className={schoolInputCls}
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setAssessModalOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              {editingAssessId ? 'Update Assessment' : 'Create Assessment'}
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Structured Custom Grading Scale Modal */}
      <SchoolModal
        open={scaleModalOpen}
        title="Customize Grading Scale"
        subtitle={`Editing: ${
          scaleScope === 'default'
            ? 'Global Default'
            : EDUCATION_LEVELS.find((l) => l.id === scaleScope)?.label
        }`}
        maxWidthClass="max-w-xl"
        onClose={() => setScaleModalOpen(false)}
      >
        <form onSubmit={handleSaveCustomScale} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Scale Name</label>
            <input
              type="text"
              value={scaleDraftName}
              onChange={(e) => setScaleDraftName(e.target.value)}
              className={schoolInputCls}
              required
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
            <input
              type="checkbox"
              checked={scaleDraftNumericOnly}
              onChange={(e) => setScaleDraftNumericOnly(e.target.checked)}
            />
            <span>Numeric-only mode (no letter grades required — e.g. Nursery 0–100)</span>
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className={schoolLabelCls}>Grade / Score Bands</span>
              <button
                type="button"
                onClick={() =>
                  setScaleDraftBands((prev) => [
                    ...prev,
                    { grade: 'New', minScore: 0, maxScore: 49, points: 0, remark: '' },
                  ])
                }
                className="text-[11px] font-extrabold text-[#0E6A33] dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Band</span>
              </button>
            </div>

            <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
              {scaleDraftBands.map((b, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    type="text"
                    value={b.grade}
                    onChange={(e) =>
                      setScaleDraftBands((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, grade: e.target.value } : row))
                      )
                    }
                    placeholder="Grade"
                    className={`${schoolInputCls} col-span-2 px-2 py-1.5 text-[11px]`}
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={b.minScore}
                    onChange={(e) =>
                      setScaleDraftBands((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, minScore: Number(e.target.value) } : row))
                      )
                    }
                    placeholder="Min"
                    className={`${schoolInputCls} col-span-2 px-2 py-1.5 text-[11px] text-center`}
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={b.maxScore}
                    onChange={(e) =>
                      setScaleDraftBands((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, maxScore: Number(e.target.value) } : row))
                      )
                    }
                    placeholder="Max"
                    className={`${schoolInputCls} col-span-2 px-2 py-1.5 text-[11px] text-center`}
                  />
                  <input
                    type="number"
                    value={b.points}
                    onChange={(e) =>
                      setScaleDraftBands((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, points: Number(e.target.value) } : row))
                      )
                    }
                    placeholder="Pts"
                    className={`${schoolInputCls} col-span-1 px-1 py-1.5 text-[11px] text-center`}
                  />
                  <input
                    type="text"
                    value={b.remark}
                    onChange={(e) =>
                      setScaleDraftBands((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, remark: e.target.value } : row))
                      )
                    }
                    placeholder="Remark"
                    className={`${schoolInputCls} col-span-4 px-2 py-1.5 text-[11px]`}
                  />
                  <button
                    type="button"
                    onClick={() => setScaleDraftBands((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer flex justify-center"
                    aria-label="Remove band"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setScaleModalOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Scale
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Comments & Developmental Competencies Modal */}
      <SchoolModal
        open={Boolean(commentRow)}
        title="Comments & Developmental Competencies"
        subtitle={commentRow ? `${commentRow.student.title} · ${levelShortLabel(commentRow.educationLevel)} · ${effectiveTermName}` : ''}
        maxWidthClass="max-w-xl"
        onClose={() => setCommentStudentId(null)}
      >
        {commentRow && (
          <form onSubmit={handleSaveComments} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className={schoolLabelCls}>Attendance (e.g. 58 / 60 days)</label>
                <input
                  type="text"
                  value={draftAttendance}
                  onChange={(e) => setDraftAttendance(e.target.value)}
                  placeholder="Optional"
                  className={schoolInputCls}
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Conduct / Behaviour</label>
                <input
                  type="text"
                  value={draftConduct}
                  onChange={(e) => setDraftConduct(e.target.value)}
                  placeholder="e.g. Polite and cooperative"
                  className={schoolInputCls}
                />
              </div>
            </div>

            <div>
              <label className={schoolLabelCls}>Class Teacher Comment</label>
              <textarea
                rows={2}
                value={draftClassComment}
                onChange={(e) => setDraftClassComment(e.target.value)}
                placeholder="Write a remark about the learner's term progress..."
                className={schoolInputCls}
              />
            </div>

            <div>
              <label className={schoolLabelCls}>Head Teacher Comment</label>
              <textarea
                rows={2}
                value={draftHeadComment}
                onChange={(e) => setDraftHeadComment(e.target.value)}
                placeholder="Optional head teacher remark..."
                className={schoolInputCls}
              />
            </div>

            <div className="space-y-2">
              <span className={schoolLabelCls}>Developmental Competencies &amp; Skills</span>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                {draftCompetencies.map((c, idx) => (
                  <div
                    key={`${c.area}-${idx}`}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50/70 dark:bg-slate-800/50"
                  >
                    <span className="sm:col-span-5 text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                      {c.area}
                    </span>
                    <select
                      value={c.rating}
                      onChange={(e) =>
                        setDraftCompetencies((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, rating: e.target.value as CompetencyRating | '' } : row
                          )
                        )
                      }
                      className="sm:col-span-3 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold"
                    >
                      <option value="">Not rated</option>
                      {COMPETENCY_RATINGS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={c.comment || ''}
                      onChange={(e) =>
                        setDraftCompetencies((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, comment: e.target.value } : row))
                        )
                      }
                      placeholder="Short note"
                      className="sm:col-span-4 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newCompArea}
                  onChange={(e) => setNewCompArea(e.target.value)}
                  placeholder="Add custom competency area..."
                  className={`${schoolInputCls} flex-1`}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCompArea.trim()) return;
                    setDraftCompetencies((prev) => [...prev, { area: newCompArea.trim(), rating: '', comment: '' }]);
                    setNewCompArea('');
                  }}
                  className={schoolSecondaryBtnCls}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setCommentStudentId(null)} className={`${schoolSecondaryBtnCls} flex-1`}>
                Cancel
              </button>
              <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
                Save Comments
              </button>
            </div>
          </form>
        )}
      </SchoolModal>

      {/* Final Term Report Card Preview Modal */}
      <SchoolModal
        open={Boolean(reportRow)}
        title={reportRow?.scale.numericOnly ? 'Nursery Progress Report Card' : 'Final Term Report Card'}
        subtitle={reportRow ? `${reportRow.student.title} · ${effectiveTermName} · ${activeYearLabel}` : ''}
        maxWidthClass="max-w-2xl"
        allowPrint
        onClose={() => setReportStudentId(null)}
      >
        {reportRow && (
          <div className="space-y-4">
            <div className="border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3 bg-white dark:bg-slate-950">
              <div className="text-center border-b border-emerald-600/40 pb-2.5">
                <h4 className="text-base font-black text-[#0E6A33] dark:text-emerald-400">
                  {business.name || 'Briivu School'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {[business.address, business.phone, business.email].filter(Boolean).join(' · ') || 'Academic Report Card'}
                </p>
                <p className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mt-1 uppercase tracking-wide">
                  {reportRow.scale.numericOnly ? 'Nursery Progress Report Card' : 'Final Term Academic Report Card'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div><span className="text-slate-400">Learner:</span> <strong>{reportRow.student.title}</strong></div>
                <div className="text-right"><span className="text-slate-400">Term:</span> <strong>{effectiveTermName}</strong></div>
                <div><span className="text-slate-400">Class:</span> <strong>{reportRow.student.subtitle || '—'}</strong></div>
                <div className="text-right"><span className="text-slate-400">Year:</span> <strong>{activeYearLabel}</strong></div>
                <div><span className="text-slate-400">ID:</span> <strong>{reportRow.student.codeOrRef || '—'}</strong></div>
                <div className="text-right">
                  <span className="text-slate-400">Position:</span>{' '}
                  <strong>{reportRow.position ? `${reportRow.position} of ${totalRankedStudents}` : '—'}</strong>
                </div>
                {reportRow.comment?.attendanceDays && (
                  <div className="col-span-2">
                    <span className="text-slate-400">Attendance:</span> <strong>{reportRow.comment.attendanceDays}</strong>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 text-[10.5px]">
                      <th className="text-left px-2 py-1.5 rounded-l-lg">Subject</th>
                      <th className="text-center px-2 py-1.5">{reportRow.scale.numericOnly ? 'Mark / 100' : 'Final %'}</th>
                      {!reportRow.scale.numericOnly && (
                        <>
                          <th className="text-center px-2 py-1.5">Grade</th>
                          <th className="text-center px-2 py-1.5">Pts</th>
                        </>
                      )}
                      <th className="text-left px-2 py-1.5 rounded-r-lg">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportRow.subjectResults
                      .filter((sr) => sr.finalPercent !== null)
                      .map((sr) => (
                        <tr key={sr.subject}>
                          <td className="px-2 py-1.5 font-bold">{sr.subject}</td>
                          <td className="px-2 py-1.5 text-center font-bold">{sr.finalPercent?.toFixed(1)}</td>
                          {!reportRow.scale.numericOnly && (
                            <>
                              <td className="px-2 py-1.5 text-center font-black">{sr.grade?.grade || '—'}</td>
                              <td className="px-2 py-1.5 text-center">{sr.grade?.points ?? 0}</td>
                            </>
                          )}
                          <td className="px-2 py-1.5 text-slate-500">{sr.grade?.remark || '—'}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-center text-[11px]">
                <div>
                  <span className="block text-[9.5px] uppercase text-slate-400">Total</span>
                  <strong className="text-sm">
                    {reportRow.total.toFixed(1)} / {reportRow.maxTotal}
                  </strong>
                </div>
                <div>
                  <span className="block text-[9.5px] uppercase text-slate-400">Average</span>
                  <strong className="text-sm">{reportRow.average.toFixed(1)}%</strong>
                </div>
                <div>
                  <span className="block text-[9.5px] uppercase text-slate-400">Overall</span>
                  <strong className="text-sm text-[#0E6A33] dark:text-emerald-400">
                    {reportRow.scale.numericOnly
                      ? reportRow.overallGrade?.remark || '—'
                      : `${reportRow.overallGrade?.grade || '—'} (${reportRow.totalPoints} pts)`}
                  </strong>
                </div>
              </div>

              {(reportRow.comment?.competencies || []).filter((c) => c.rating || c.comment).length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                  <h5 className="text-[10.5px] font-black uppercase text-[#0E6A33] dark:text-emerald-400">
                    Developmental Competencies
                  </h5>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                    {(reportRow.comment?.competencies || [])
                      .filter((c) => c.rating || c.comment)
                      .map((c, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900 rounded-lg px-2 py-1">
                          <span className="font-semibold truncate">{c.area}</span>
                          <SchoolBadge label={c.rating || 'Noted'} tone="cyan" />
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {(reportRow.comment?.classTeacherComment || reportRow.comment?.headTeacherComment || reportRow.comment?.conductRemark) && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px]">
                  {reportRow.comment.classTeacherComment && (
                    <p><strong className="text-slate-600 dark:text-slate-300">Class Teacher:</strong> {reportRow.comment.classTeacherComment}</p>
                  )}
                  {reportRow.comment.headTeacherComment && (
                    <p><strong className="text-slate-600 dark:text-slate-300">Head Teacher:</strong> {reportRow.comment.headTeacherComment}</p>
                  )}
                  {reportRow.comment.conductRemark && (
                    <p><strong className="text-slate-600 dark:text-slate-300">Conduct:</strong> {reportRow.comment.conductRemark}</p>
                  )}
                </div>
              )}

              <p className="text-[9.5px] text-center text-slate-400 pt-1">
                Scale: {reportRow.scale.name} ·{' '}
                {reportRow.scale.bands
                  .map((b) =>
                    reportRow.scale.numericOnly
                      ? `${b.minScore}–${b.maxScore}: ${b.remark}`
                      : `${b.grade} (${b.minScore}–${b.maxScore})`
                  )
                  .join(' · ')}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 print:hidden">
              <button type="button" onClick={() => window.print()} className={`${schoolSecondaryBtnCls} flex-1`}>
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await downloadReportCardsPdf({
                    rows: [reportRow],
                    business,
                    termName: effectiveTermName,
                    academicYear: selectedYear === 'all' ? '' : selectedYear,
                    weightedMode: weighting.weightedEnabled,
                    filenameSuffix: reportRow.student.title,
                  });
                  showToast(res.success ? 'Report card PDF saved!' : res.message || 'Could not save PDF.');
                }}
                className={`${schoolSecondaryBtnCls} flex-1`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await downloadReportCardsExcel({
                    rows: [reportRow],
                    termName: effectiveTermName,
                    academicYear: selectedYear === 'all' ? '' : selectedYear,
                    filenameSuffix: reportRow.student.title,
                  });
                  showToast(res.success ? 'Report card Excel saved!' : res.message || 'Could not save Excel.');
                }}
                className={`${schoolPrimaryBtnCls} flex-1`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
            </div>
          </div>
        )}
      </SchoolModal>

      {/* Individual Assessment Breakdown Modal */}
      <SchoolModal
        open={Boolean(individualRow)}
        title="Individual Assessment Report"
        subtitle={individualRow ? `${individualRow.student.title} · ${effectiveTermName} · ${activeYearLabel}` : ''}
        maxWidthClass="max-w-2xl"
        onClose={() => setIndividualStudentId(null)}
      >
        {individualRow && (
          <div className="space-y-4">
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-2xl">
              <table className="w-full text-xs border-collapse min-w-[520px]">
                <thead>
                  <tr className="bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 text-[10.5px]">
                    <th className="text-left px-2.5 py-2">Subject</th>
                    <th className="text-left px-2.5 py-2">Assessment</th>
                    <th className="text-center px-2 py-2">Raw / Max</th>
                    <th className="text-center px-2 py-2">%</th>
                    <th className="text-center px-2 py-2">Wt%</th>
                    <th className="text-left px-2.5 py-2">
                      {individualRow.scale.numericOnly ? 'Remark' : 'Grade / Remark'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {individualRow.subjectResults.map((sr) => {
                    const entries = termAllAssessments
                      .map((a) => ({ assess: a, cell: sr.byAssessment[a.id] }))
                      .filter((x) => Boolean(x.cell));
                    if (entries.length === 0) return null;
                    return (
                      <React.Fragment key={sr.subject}>
                        {entries.map(({ assess, cell }) => {
                          if (!cell) return null;
                          const band = resolveGrade(cell.percent, individualRow.scale.bands);
                          return (
                            <tr key={`${sr.subject}-${assess.id}`}>
                              <td className="px-2.5 py-1.5 font-semibold">{sr.subject}</td>
                              <td className="px-2.5 py-1.5">
                                {assess.name}
                                {assess.isDiagnostic && (
                                  <span className="ml-1 text-[10px] font-bold text-amber-600">(Diag)</span>
                                )}
                              </td>
                              <td className="px-2 py-1.5 text-center font-bold">
                                {cell.rawScore} / {cell.maxMarks}
                              </td>
                              <td className="px-2 py-1.5 text-center">{cell.percent.toFixed(1)}%</td>
                              <td className="px-2 py-1.5 text-center">
                                {cell.includedInFinal ? `${assess.contributionPercent || '—'}` : 'Excl'}
                              </td>
                              <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300">
                                {individualRow.scale.numericOnly
                                  ? band.remark
                                  : `${band.grade} · ${band.remark}`}
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="bg-slate-50 dark:bg-slate-900 font-bold">
                          <td colSpan={3} className="px-2.5 py-1.5">
                            {sr.subject} Final
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            {sr.finalPercent !== null ? `${sr.finalPercent.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-2 py-1.5 text-center text-[10px] text-slate-400">
                            {sr.calculationMode === 'weighted' ? `${sr.weightCovered}%` : 'avg'}
                          </td>
                          <td className="px-2.5 py-1.5 text-[#0E6A33] dark:text-emerald-400">
                            {individualRow.scale.numericOnly
                              ? sr.grade?.remark || '—'
                              : sr.grade
                              ? `${sr.grade.grade} (${sr.grade.points} pt)`
                              : '—'}
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await downloadIndividualAssessmentsPdf({
                    rows: [individualRow],
                    assessments: termAllAssessments,
                    business,
                    termName: effectiveTermName,
                    academicYear: selectedYear === 'all' ? '' : selectedYear,
                    filenameSuffix: individualRow.student.title,
                  });
                  showToast(res.success ? 'Assessment PDF saved!' : res.message || 'Export failed.');
                }}
                className={`${schoolSecondaryBtnCls} flex-1`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await downloadIndividualAssessmentsExcel({
                    rows: [individualRow],
                    assessments: termAllAssessments,
                    termName: effectiveTermName,
                    academicYear: selectedYear === 'all' ? '' : selectedYear,
                    filenameSuffix: individualRow.student.title,
                  });
                  showToast(res.success ? 'Assessment Excel saved!' : res.message || 'Export failed.');
                }}
                className={`${schoolPrimaryBtnCls} flex-1`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Download Excel</span>
              </button>
            </div>
          </div>
        )}
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.title || 'Delete Record?'}
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'Marks & Grading',
            action: 'deleted',
            summary: `Deleted ${deleteTarget.label}`,
          });
          setDeleteTarget(null);
          showToast('Deleted.');
          reload();
        }}
      />
    </div>
  );
};
