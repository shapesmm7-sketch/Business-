import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  BookOpenCheck,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Layers,
  MessageSquareText,
  Pencil,
  Plus,
  Power,
  Printer,
  Save,
  Settings2,
  SlidersHorizontal,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { AppSettings, BusinessProfile, SchoolTermFilterId, SectorRecord } from '../../types';
import { CloudflareService } from '../../services/cloudflareService';
import { StorageService } from '../../services/storage';
import { BluetoothPrinterSettings } from '../BluetoothPrinterSettings';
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
  saveSchoolRecordWithStatus,
  todayIsoDate,
} from './schoolShared';
import { normalizeCanonicalYear, resolveTermAcademicYear } from './schoolTermService';
import {
  ASSESSMENT_CATEGORIES,
  AssessmentScoringMode,
  CBC_20_80_CATEGORY_WEIGHTS,
  CBC_EXTRA_ASSESSMENT_CATEGORIES,
  COMPETENCY_RATINGS,
  CompetencyEntry,
  CompetencyRating,
  CustomAssessment,
  CustomExamType,
  DEFAULT_CBC_GENERIC_SKILLS,
  EDUCATION_LEVELS,
  EducationLevel,
  GradeBand,
  GradingScaleConfig,
  GradingScaleKind,
  LEGACY_EXAM_TYPES,
  NCDC_TOPIC_IDENTIFIERS,
  SCALE_PRESETS,
  STANDARD_ASSESSMENT_CATEGORIES,
  TRIANGULATION_EVIDENCE_TYPES,
  UGANDA_CBC_AE_SCALE,
  WeightingConfig,
  assessmentAppliesToClass,
  assessmentAppliesToSubject,
  buildConsolidatedResults,
  buildTermAssessments,
  computeMarkScorePercent,
  computeReportGrandTotals,
  computeSubjectExamTotals,
  entryMatchesYear,
  examTypeAppliesToClass,
  examTypeAppliesToSubject,
  filterAssessmentsForReportBreakdown,
  formatCleanNumber,
  formatFinalMark,
  formatPlainMarkValue,
  formatRawMark,
  formatReportScaleLabel,
  getAssessmentWeightValidation,
  getDefaultCompetenciesForLevel,
  getReportExamColumns,
  groupReportCardAssessments,
  inferEducationLevel,
  isCbcScale,
  parseCustomAssessment,
  parseCustomExamType,
  parseStudentComment,
  parseWeightingConfig,
  resolveDefaultScale,
  resolveGrade,
  resolveNcdcIdentifier,
  resolveScaleForClassOrLevel,
  resolveScaleForLevel,
  scaleUsesPoints,
  shortExamColumnLabel,
} from './schoolGradingUtils';
import {
  downloadConsolidatedClassPdf,
  downloadConsolidatedExcel,
  downloadIndividualAssessmentsExcel,
  downloadIndividualAssessmentsPdf,
  downloadReportCardsExcel,
  downloadReportCardsPdf,
  printSchoolReportCard,
} from './schoolReportsExport';
import {
  CalendarYearPicker,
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
type ScaleScopeKey = 'default' | EducationLevel | `class:${string}`;

const LEGACY_PREFIX = 'legacy::';
const EXAM_TYPE_PREFIX = 'examtype::';
const ADD_CUSTOM_EXAM_TYPE_SENTINEL = '__add_custom_exam_type__';
const QUICK_CUSTOM_EXAM_PRESETS = [
  'Weekly Test',
  'Monthly Test',
  'Pre-Mock',
  'Mock Examination',
  'Practical Test',
  'Mid-Month Quiz',
];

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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onRefresh = () => setTick((t) => t + 1);
    const events = [
      'brivu_more_features_changed',
      'brivu_sector_records_changed',
      'brivu_data_refreshed',
      'brivu_data_restored',
      'brivu_branch_changed',
    ];
    events.forEach((ev) => window.addEventListener(ev, onRefresh));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, onRefresh));
    };
  }, []);

  const syncSchoolMarksToCloud = async (): Promise<{
    attempted: boolean;
    success: boolean;
    message?: string;
  }> => {
    const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
    const hasOwnerEmail = Boolean(CloudflareService.getStorageOwnerEmail());
    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    if ((!hasSession && !hasOwnerEmail) || !isOnline) {
      return { attempted: false, success: false };
    }
    try {
      const res = await CloudflareService.syncAllToCloudflare(undefined, { immediate: true });
      return { attempted: true, success: Boolean(res?.success), message: res?.message };
    } catch (err: any) {
      return { attempted: true, success: false, message: err?.message || 'Cloud sync failed.' };
    }
  };

  // Existing Briivu school data (zero duplication, full preservation)
  const classes = useMemo(() => getSchoolClasses(), [tick]);
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const customSubjects = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SUBJECTS), [tick]);
  const scaleRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SCALES), [tick]);
  const markEntries = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_ENTRIES), [tick]);
  const assessmentRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_ASSESSMENTS), [tick]);
  const examTypeRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_EXAM_TYPES), [tick]);
  const weightingRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_WEIGHTING), [tick]);
  const commentRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_COMMENTS), [tick]);

  const weighting = useMemo(() => parseWeightingConfig(weightingRecords), [weightingRecords]);
  const customAssessments = useMemo(
    () => assessmentRecords.map(parseCustomAssessment),
    [assessmentRecords]
  );
  const customExamTypes = useMemo(
    () => examTypeRecords.map(parseCustomExamType),
    [examTypeRecords]
  );
  const activeCustomExamTypes = useMemo(
    () => customExamTypes.filter((et) => et.isActive),
    [customExamTypes]
  );
  const parsedComments = useMemo(
    () => commentRecords.map(parseStudentComment),
    [commentRecords]
  );
  const allSubjects = useMemo(() => getSchoolSubjects(), [tick, classes, customSubjects]);
  const allSubjectNames = useMemo(() => allSubjects.map((s) => s.name), [allSubjects]);

  const preferredActiveTermId =
    terms.find((t) => t.status === 'active')?.id || terms[0]?.id || 'term1';
  const effectiveTermId = activeTerm === 'all' ? preferredActiveTermId : activeTerm;
  const activeTermObj = terms.find((t) => t.id === effectiveTermId);
  const effectiveTermName = activeTermObj?.name || 'Term 1';
  const filterTermName = activeTerm === 'all' ? 'All Terms' : effectiveTermName;
  const defaultTermYear = activeTermObj
    ? resolveTermAcademicYear(activeTermObj)
    : String(new Date().getFullYear());

  // Item counts per calendar year (terms, assessments & saved marks) for the calendar picker badges
  const yearItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const bump = (yr?: string) => {
      const clean = String(yr || '').match(/\b(19\d{2}|20\d{2}|21\d{2})\b/)?.[1];
      if (!clean) return;
      counts[clean] = (counts[clean] || 0) + 1;
    };
    terms.forEach((t) => bump(resolveTermAcademicYear(t)));
    customAssessments.forEach((a) => bump(a.academicYear));
    markEntries.forEach((m) => {
      if (m.schoolMeta?.academicYear) bump(String(m.schoolMeta.academicYear));
      else if (m.date && /^\d{4}/.test(m.date)) bump(m.date.slice(0, 4));
    });
    return counts;
  }, [terms, customAssessments, markEntries]);

  const [selectedYear, setSelectedYear] = useState<string>(defaultTermYear);
  const effectiveEntryYear = selectedYear === 'all' ? defaultTermYear : selectedYear;
  const activeYearLabel = selectedYear === 'all' ? 'All Years' : selectedYear;

  const [selectedClassKey, setSelectedClassKey] = useState<string>('all');
  const [selectedAssessmentKey, setSelectedAssessmentKey] = useState<string>(`${LEGACY_PREFIX}${LEGACY_EXAM_TYPES[0]}`);
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [assessExamFilter, setAssessExamFilter] = useState<string>('all');
  const [assessSubjectFilter, setAssessSubjectFilter] = useState<string>('all');
  const [consolidatedSubject, setConsolidatedSubject] = useState<string>('all');
  const [reportMode, setReportMode] = useState<ReportMode>('cards');
  const [scaleScope, setScaleScope] = useState<ScaleScopeKey>('default');

  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});
  const [draftAchievedOutcomes, setDraftAchievedOutcomes] = useState<Record<string, string[]>>({});
  const [draftEvidenceTypes, setDraftEvidenceTypes] = useState<Record<string, string>>({});

  // Custom assessment modal
  const [assessModalOpen, setAssessModalOpen] = useState(false);
  const [isSavingAssessment, setIsSavingAssessment] = useState(false);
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
  const [assessScoringMode, setAssessScoringMode] = useState<AssessmentScoringMode>('marks');
  const [assessEvidenceType, setAssessEvidenceType] = useState<string>('');
  const [assessSubjectTopic, setAssessSubjectTopic] = useState<string>('');
  const [assessTopicCompetency, setAssessTopicCompetency] = useState<string>('');
  const [assessLearningOutcomes, setAssessLearningOutcomes] = useState<string[]>([]);
  const [assessNewOutcome, setAssessNewOutcome] = useState<string>('');
  const [assessDate, setAssessDate] = useState(todayIsoDate());
  const [assessWeight, setAssessWeight] = useState('0');
  const [assessIsDiagnostic, setAssessIsDiagnostic] = useState(false);
  const [assessIncludeInFinal, setAssessIncludeInFinal] = useState(true);
  const [assessIncludeInReportCard, setAssessIncludeInReportCard] = useState(true);
  const [assessNotes, setAssessNotes] = useState('');

  // Custom grading scale modal (structured bands editor)
  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [scaleDraftName, setScaleDraftName] = useState('');
  const [scaleDraftNumericOnly, setScaleDraftNumericOnly] = useState(false);
  const [scaleDraftHidePoints, setScaleDraftHidePoints] = useState(false);
  const [scaleDraftKind, setScaleDraftKind] = useState<GradingScaleKind>('standard');
  const [scaleDraftBands, setScaleDraftBands] = useState<GradeBand[]>([]);

  // Report, Individual, Report Card Selector & CBC Guidelines modals
  const [reportStudentId, setReportStudentId] = useState<string | null>(null);
  const [individualStudentId, setIndividualStudentId] = useState<string | null>(null);
  const [reportSelectOpen, setReportSelectOpen] = useState(false);
  const [cbcGuideOpen, setCbcGuideOpen] = useState(false);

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

  // Custom Examination Type modal
  const [examTypeModalOpen, setExamTypeModalOpen] = useState(false);
  const [editingExamTypeId, setEditingExamTypeId] = useState<string | null>(null);
  const [etName, setEtName] = useState('');
  const [etMaxMarks, setEtMaxMarks] = useState('100');
  const [etAllClasses, setEtAllClasses] = useState(true);
  const [etClassIds, setEtClassIds] = useState<string[]>([]);
  const [etAllSubjects, setEtAllSubjects] = useState(true);
  const [etSubjectNames, setEtSubjectNames] = useState<string[]>([]);
  const [etIncludeInFinal, setEtIncludeInFinal] = useState(true);
  const [etIncludeInReportCard, setEtIncludeInReportCard] = useState(true);
  const [etIsActive, setEtIsActive] = useState(true);
  const [etNotes, setEtNotes] = useState('');

  // Thermal / USB / Bluetooth / Network Printer modal
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [appSettings, setAppSettings] = useState<AppSettings>(() => StorageService.getSettings());
  const connectedThermalPrinter =
    appSettings.defaultPrinter && appSettings.defaultPrinter.id !== 'system-default'
      ? appSettings.defaultPrinter
      : undefined;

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
    const matchedCls = classes.find((c) => {
      const cleanTitle = c.title.trim().toLowerCase();
      const normTitle = normalizeClassName(c).trim().toLowerCase();
      const target = classLabel.toLowerCase();
      return target === cleanTitle || target === normTitle || target.includes(cleanTitle);
    });
    const level = inferEducationLevel(classLabel, weighting.classLevelOverrides, matchedCls?.id);
    const scale = resolveScaleForClassOrLevel({
      level,
      scaleRecords,
      classId: matchedCls?.id,
      classLabel,
    });
    return { level, scale, matchedCls };
  };

  // Detect whether Uganda CBC (A–E) is actively configured in the school / current filter / modal selection
  const anySchoolScaleIsCbc = useMemo(() => {
    if (isCbcScale(resolveDefaultScale(scaleRecords))) return true;
    if (
      (['nursery', 'primary', 'secondary'] as EducationLevel[]).some((lvl) =>
        isCbcScale(resolveScaleForLevel(lvl, scaleRecords))
      )
    ) {
      return true;
    }
    return classes.some((cls) => {
      const lvl = inferEducationLevel(cls.title, weighting.classLevelOverrides, cls.id);
      return isCbcScale(
        resolveScaleForClassOrLevel({
          level: lvl,
          scaleRecords,
          classId: cls.id,
          classLabel: cls.title,
        })
      );
    });
  }, [scaleRecords, classes, weighting.classLevelOverrides]);

  const activeContextHasCbc = useMemo(() => {
    if (selectedClassKey !== 'all' && selectedClassObj) {
      const lvl = inferEducationLevel(selectedClassObj.title, weighting.classLevelOverrides, selectedClassObj.id);
      return isCbcScale(
        resolveScaleForClassOrLevel({
          level: lvl,
          scaleRecords,
          classId: selectedClassObj.id,
          classLabel: selectedClassObj.title,
        })
      );
    }
    return anySchoolScaleIsCbc;
  }, [selectedClassKey, selectedClassObj, weighting.classLevelOverrides, scaleRecords, anySchoolScaleIsCbc]);

  const assessModalHasCbc = useMemo(() => {
    if (!assessAllClasses && assessClassIds.length > 0) {
      return assessClassIds.some((cid) => {
        const cls = classes.find((c) => c.id === cid);
        const lvl = inferEducationLevel(cls?.title, weighting.classLevelOverrides, cid);
        return isCbcScale(
          resolveScaleForClassOrLevel({
            level: lvl,
            scaleRecords,
            classId: cid,
            classLabel: cls?.title,
          })
        );
      });
    }
    return anySchoolScaleIsCbc;
  }, [assessAllClasses, assessClassIds, classes, weighting.classLevelOverrides, scaleRecords, anySchoolScaleIsCbc]);

  // Custom assessments for active term (or all terms when "All Terms" is selected) & year
  const termCustomAssessments = useMemo(() => {
    return customAssessments.filter((a) => {
      if (activeTerm !== 'all' && a.termId && a.termId !== effectiveTermId) return false;
      if (selectedYear !== 'all' && a.academicYear && a.academicYear !== selectedYear) return false;
      return true;
    });
  }, [customAssessments, activeTerm, effectiveTermId, selectedYear]);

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

  // Connected filter helpers for Assessments <-> Enter Marks <-> Reports
  const matchesAssessExamFilter = (
    item: Pick<
      CustomAssessment,
      'id' | 'name' | 'category' | 'legacyExamType' | 'isCustomExamType' | 'customExamTypeId' | 'isLegacyVirtual'
    >,
    filterKey: string
  ): boolean => {
    if (!filterKey || filterKey === 'all') return true;
    if (filterKey.startsWith(LEGACY_PREFIX)) {
      const target = filterKey.slice(LEGACY_PREFIX.length).trim().toLowerCase();
      if (item.isLegacyVirtual) {
        return (item.legacyExamType || item.name).trim().toLowerCase() === target;
      }
      return (
        String(item.category || '').trim().toLowerCase() === target ||
        item.name.trim().toLowerCase() === target
      );
    }
    if (filterKey.startsWith(EXAM_TYPE_PREFIX)) {
      const etId = filterKey.slice(EXAM_TYPE_PREFIX.length);
      if (item.customExamTypeId === etId || item.id === filterKey) return true;
      const etObj = customExamTypes.find((et) => et.id === etId);
      const etName = etObj?.name.trim().toLowerCase() || '';
      if (!etName) return false;
      return (
        String(item.category || '').trim().toLowerCase() === etName ||
        item.name.trim().toLowerCase() === etName
      );
    }
    return item.id === filterKey;
  };

  const filteredCustomAssessments = useMemo(() => {
    return scopedCustomForWeighting.filter((a) => {
      if (assessSubjectFilter !== 'all' && !assessmentAppliesToSubject(a, assessSubjectFilter)) {
        return false;
      }
      if (!matchesAssessExamFilter(a, assessExamFilter)) {
        return false;
      }
      return true;
    });
  }, [scopedCustomForWeighting, assessSubjectFilter, assessExamFilter, customExamTypes]);

  const filteredStudentIdSet = useMemo(
    () => new Set(filteredStudents.map((s) => s.id)),
    [filteredStudents]
  );

  const getFilteredMarkStats = (assess: CustomAssessment): { count: number; avgPercent: number | null } => {
    const cleanSubj = assessSubjectFilter === 'all' ? '' : assessSubjectFilter.trim().toLowerCase();
    let count = 0;
    let percentSum = 0;
    for (const m of markEntries) {
      const sid = m.schoolMeta?.studentId ? String(m.schoolMeta.studentId) : '';
      if (!sid || !filteredStudentIdSet.has(sid)) continue;
      if (activeTerm !== 'all' && m.schoolMeta?.termId !== effectiveTermId) continue;
      if (!entryMatchesYear(m, selectedYear)) continue;
      const mSubj = String(m.schoolMeta?.subject || '').trim().toLowerCase();
      if (cleanSubj && mSubj !== cleanSubj) continue;

      let matched = false;
      if (assess.isCustomExamType && assess.customExamTypeId) {
        if (!m.schoolMeta?.assessmentId) {
          if (m.schoolMeta?.examTypeId === assess.customExamTypeId) {
            matched = true;
          } else {
            const targetName = (assess.legacyExamType || assess.name).trim().toLowerCase();
            matched = String(m.schoolMeta?.examType || '').trim().toLowerCase() === targetName;
          }
        }
      } else if (assess.isLegacyVirtual) {
        if (!m.schoolMeta?.assessmentId) {
          const targetName = (assess.legacyExamType || assess.name).trim().toLowerCase();
          matched = String(m.schoolMeta?.examType || '').trim().toLowerCase() === targetName;
        }
      } else {
        matched = m.schoolMeta?.assessmentId === assess.id;
      }

      if (!matched) continue;
      const { percent } = computeMarkScorePercent(m, assess.maxMarks);
      count += 1;
      percentSum += percent;
    }
    return {
      count,
      avgPercent: count > 0 ? Math.round((percentSum / count) * 10) / 10 : null,
    };
  };

  const filteredCustomExamTypes = useMemo(() => {
    const selectedCustomAssess =
      assessExamFilter !== 'all' &&
      !assessExamFilter.startsWith(LEGACY_PREFIX) &&
      !assessExamFilter.startsWith(EXAM_TYPE_PREFIX)
        ? customAssessments.find((a) => a.id === assessExamFilter) || null
        : null;
    return customExamTypes.filter((et) => {
      if (
        selectedClassKey !== 'all' &&
        selectedClassObj &&
        !examTypeAppliesToClass(et, selectedClassObj.id, selectedClassObj.title)
      ) {
        return false;
      }
      if (assessSubjectFilter !== 'all' && !examTypeAppliesToSubject(et, assessSubjectFilter)) {
        return false;
      }
      if (assessExamFilter !== 'all') {
        if (assessExamFilter.startsWith(EXAM_TYPE_PREFIX)) {
          return `${EXAM_TYPE_PREFIX}${et.id}` === assessExamFilter;
        }
        if (assessExamFilter.startsWith(LEGACY_PREFIX)) {
          return false;
        }
        if (selectedCustomAssess) {
          return (
            String(selectedCustomAssess.category || '').trim().toLowerCase() ===
            et.name.trim().toLowerCase()
          );
        }
      }
      return true;
    });
  }, [customExamTypes, selectedClassKey, selectedClassObj, assessSubjectFilter, assessExamFilter, customAssessments]);

  const filteredLegacyExamTypes = useMemo(() => {
    const selectedCustomAssess =
      assessExamFilter !== 'all' &&
      !assessExamFilter.startsWith(LEGACY_PREFIX) &&
      !assessExamFilter.startsWith(EXAM_TYPE_PREFIX)
        ? customAssessments.find((a) => a.id === assessExamFilter) || null
        : null;
    return LEGACY_EXAM_TYPES.filter((stdType) => {
      if (assessExamFilter === 'all') return true;
      if (assessExamFilter.startsWith(LEGACY_PREFIX)) {
        return `${LEGACY_PREFIX}${stdType}`.toLowerCase() === assessExamFilter.toLowerCase();
      }
      if (assessExamFilter.startsWith(EXAM_TYPE_PREFIX)) return false;
      if (selectedCustomAssess) {
        return String(selectedCustomAssess.category || '').trim().toLowerCase() === stdType.toLowerCase();
      }
      return true;
    });
  }, [assessExamFilter, customAssessments]);

  const resolveLegacyReportFlag = (stdType: string): boolean => {
    const vKey = `${LEGACY_PREFIX}${stdType.toLowerCase()}`;
    const explicit = weighting.legacyReportCardInclusion?.[vKey];
    return explicit !== undefined ? Boolean(explicit) : stdType.toLowerCase() !== 'diagnostic';
  };

  // Selected assessment / custom exam type metadata for Enter Marks tab
  const selectedEntryExamType: CustomExamType | null = useMemo(() => {
    if (!selectedAssessmentKey.startsWith(EXAM_TYPE_PREFIX)) return null;
    const id = selectedAssessmentKey.slice(EXAM_TYPE_PREFIX.length);
    return customExamTypes.find((et) => et.id === id) || null;
  }, [selectedAssessmentKey, customExamTypes]);

  const selectedEntryAssessment: CustomAssessment | null = useMemo(() => {
    if (selectedAssessmentKey.startsWith(LEGACY_PREFIX) || selectedAssessmentKey.startsWith(EXAM_TYPE_PREFIX)) {
      return null;
    }
    const found = customAssessments.find((a) => a.id === selectedAssessmentKey);
    return found || null;
  }, [selectedAssessmentKey, customAssessments]);

  const selectedLegacyExamType = selectedAssessmentKey.startsWith(LEGACY_PREFIX)
    ? selectedAssessmentKey.slice(LEGACY_PREFIX.length)
    : selectedEntryExamType
    ? selectedEntryExamType.name
    : selectedEntryAssessment?.category || LEGACY_EXAM_TYPES[0];

  const entryMaxMarks = selectedEntryAssessment?.maxMarks || selectedEntryExamType?.maxMarks || 100;
  const isNcdc03Entry = Boolean(
    selectedEntryAssessment &&
      (selectedEntryAssessment.scoringMode === 'ncdc_0_3' || selectedEntryAssessment.maxMarks === 3)
  );

  const entryScopeWarning = useMemo(() => {
    const scoped = selectedEntryAssessment || selectedEntryExamType;
    if (!scoped) return null;
    const issues: string[] = [];
    if (
      selectedClassKey !== 'all' &&
      selectedClassObj &&
      !(selectedEntryAssessment
        ? assessmentAppliesToClass(selectedEntryAssessment, selectedClassObj.id, selectedClassObj.title)
        : examTypeAppliesToClass(selectedEntryExamType!, selectedClassObj.id, selectedClassObj.title))
    ) {
      issues.push(`class "${selectedClassObj.title}"`);
    }
    if (
      activeSubjectName &&
      !(selectedEntryAssessment
        ? assessmentAppliesToSubject(selectedEntryAssessment, activeSubjectName)
        : examTypeAppliesToSubject(selectedEntryExamType!, activeSubjectName))
    ) {
      issues.push(`subject "${activeSubjectName}"`);
    }
    if (issues.length === 0) return null;
    return `Note: "${scoped.name}" is not configured for ${issues.join(' or ')}.`;
  }, [selectedEntryAssessment, selectedEntryExamType, selectedClassKey, selectedClassObj, activeSubjectName]);

  // Build combined term assessments (custom + custom exam types + legacy virtual) for Consolidated & Reports
  const termAllAssessments = useMemo(
    () =>
      buildTermAssessments({
        customAssessments,
        customExamTypes,
        markEntries,
        termId: activeTerm,
        termName: filterTermName,
        academicYear: selectedYear,
        classId: selectedClassKey === 'all' ? undefined : selectedClassObj?.id,
        classLabel: selectedClassKey === 'all' ? undefined : selectedClassObj?.title,
        legacyReportCardInclusion: weighting.legacyReportCardInclusion,
      }),
    [
      customAssessments,
      customExamTypes,
      markEntries,
      activeTerm,
      filterTermName,
      selectedYear,
      selectedClassKey,
      selectedClassObj,
      weighting.legacyReportCardInclusion,
    ]
  );

  // Assessments explicitly enabled to appear on learner report cards (display only — independent of final calculations)
  const reportCardAssessments = useMemo(
    () => termAllAssessments.filter((a) => a.includeInReportCard),
    [termAllAssessments]
  );

  // Scoped assessments for the Report Cards tab when filtering by Exam Type
  const filteredReportAssessments = useMemo(() => {
    if (assessExamFilter === 'all') return termAllAssessments;
    return termAllAssessments.filter((a) => matchesAssessExamFilter(a, assessExamFilter));
  }, [termAllAssessments, assessExamFilter, customExamTypes]);

  const filteredReportCardAssessments = useMemo(() => {
    if (assessExamFilter === 'all') return reportCardAssessments;
    return filteredReportAssessments.filter((a) => a.includeInReportCard);
  }, [assessExamFilter, reportCardAssessments, filteredReportAssessments]);

  const consolidatedAssessments = useMemo(() => {
    return termAllAssessments.filter((a) => {
      if (assessExamFilter !== 'all' && !matchesAssessExamFilter(a, assessExamFilter)) {
        return false;
      }
      if (
        consolidatedSubject !== 'all' &&
        !a.isLegacyVirtual &&
        !assessmentAppliesToSubject(a, consolidatedSubject)
      ) {
        return false;
      }
      return true;
    });
  }, [termAllAssessments, assessExamFilter, consolidatedSubject, customExamTypes]);

  const selectedConsolidatedExamLabel = useMemo(() => {
    if (assessExamFilter === 'all') return 'All Exam Types';
    if (assessExamFilter.startsWith(LEGACY_PREFIX)) {
      return assessExamFilter.slice(LEGACY_PREFIX.length);
    }
    if (assessExamFilter.startsWith(EXAM_TYPE_PREFIX)) {
      const id = assessExamFilter.slice(EXAM_TYPE_PREFIX.length);
      return customExamTypes.find((et) => et.id === id)?.name || 'Custom Exam';
    }
    return termCustomAssessments.find((a) => a.id === assessExamFilter)?.name || 'Selected Assessment';
  }, [assessExamFilter, customExamTypes, termCustomAssessments]);

  // Full consolidated results (all subjects) for Report Cards & Individual reports
  const fullConsolidatedRows = useMemo(
    () =>
      buildConsolidatedResults({
        students: filteredStudents,
        subjects: allSubjectNames,
        assessments: termAllAssessments,
        markEntries,
        termId: activeTerm,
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
      activeTerm,
      selectedYear,
      weighting,
      scaleRecords,
      parsedComments,
      classes,
    ]
  );

  // Scoped consolidated rows for Consolidated Results tab (filtered by Class, Exam Type, Subject, Term & Year)
  const consolidatedRows = useMemo(() => {
    if (consolidatedSubject === 'all' && assessExamFilter === 'all') {
      return fullConsolidatedRows;
    }
    return buildConsolidatedResults({
      students: filteredStudents,
      subjects: consolidatedSubject === 'all' ? allSubjectNames : [consolidatedSubject],
      assessments: consolidatedAssessments,
      markEntries,
      termId: activeTerm,
      academicYear: selectedYear,
      weighting,
      scaleRecords,
      comments: parsedComments,
      classes,
    });
  }, [
    consolidatedSubject,
    assessExamFilter,
    allSubjectNames,
    fullConsolidatedRows,
    filteredStudents,
    consolidatedAssessments,
    markEntries,
    activeTerm,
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

  // Recorded Standard/Custom Exam Type items matching current Class, Subject & Exam Type filters on Assessments tab
  const filteredRecordedExamAssessments = useMemo(() => {
    return termAllAssessments
      .filter((a) => a.isLegacyVirtual)
      .filter((a) => {
        if (
          selectedClassKey !== 'all' &&
          selectedClassObj &&
          !assessmentAppliesToClass(a, selectedClassObj.id, selectedClassObj.title)
        ) {
          return false;
        }
        if (assessSubjectFilter !== 'all' && !assessmentAppliesToSubject(a, assessSubjectFilter)) {
          return false;
        }
        if (!matchesAssessExamFilter(a, assessExamFilter)) {
          return false;
        }
        return getFilteredMarkStats(a).count > 0;
      });
  }, [
    termAllAssessments,
    selectedClassKey,
    selectedClassObj,
    assessSubjectFilter,
    assessExamFilter,
    filteredStudentIdSet,
    markEntries,
    activeTerm,
    effectiveTermId,
    selectedYear,
    customExamTypes,
  ]);

  const handleSelectClassFilter = (nextClassKey: string) => {
    setSelectedClassKey(nextClassKey);
    if (tab === 'entry') {
      setAssessExamFilter(selectedAssessmentKey);
      if (activeSubjectName) setAssessSubjectFilter(activeSubjectName);
    }
  };

  const handleSelectEntryAssessment = (nextVal: string) => {
    if (nextVal === ADD_CUSTOM_EXAM_TYPE_SENTINEL) {
      openCreateExamType();
      return;
    }
    setSelectedAssessmentKey(nextVal);
    setAssessExamFilter(nextVal);
    if (activeSubjectName) setAssessSubjectFilter(activeSubjectName);
    setDraftScores({});
    setDraftRemarks({});
    setDraftAchievedOutcomes({});
    setDraftEvidenceTypes({});
  };

  const handleSelectEntrySubject = (nextSubj: string) => {
    setSelectedSubject(nextSubj);
    setAssessSubjectFilter(nextSubj || 'all');
    setAssessExamFilter(selectedAssessmentKey);
    if (nextSubj) setConsolidatedSubject(nextSubj);
  };

  const handleSelectAssessExamFilter = (nextVal: string) => {
    if (nextVal === ADD_CUSTOM_EXAM_TYPE_SENTINEL) {
      openCreateExamType();
      return;
    }
    setAssessExamFilter(nextVal);
    if (nextVal !== 'all') {
      setSelectedAssessmentKey(nextVal);
      setDraftScores({});
      setDraftRemarks({});
      setDraftAchievedOutcomes({});
      setDraftEvidenceTypes({});
    }
  };

  const handleSelectAssessSubjectFilter = (nextVal: string) => {
    setAssessSubjectFilter(nextVal);
    setConsolidatedSubject(nextVal);
    if (nextVal !== 'all') {
      setSelectedSubject(nextVal);
    }
  };

  const handleSelectConsolidatedSubject = (nextVal: string) => {
    setConsolidatedSubject(nextVal);
    setAssessSubjectFilter(nextVal);
    if (nextVal !== 'all') {
      setSelectedSubject(nextVal);
    }
  };

  const handleSelectTermFilter = (nextTerm: SchoolTermFilterId) => {
    setActiveTerm(nextTerm);
    setDraftScores({});
    setDraftRemarks({});
    setDraftAchievedOutcomes({});
    setDraftEvidenceTypes({});
  };

  const handleSelectYearFilter = (nextYear: string) => {
    setSelectedYear(nextYear);
    setDraftScores({});
    setDraftRemarks({});
    setDraftAchievedOutcomes({});
    setDraftEvidenceTypes({});
  };

  // Lookup existing mark entry for Enter Marks tab
  const findExistingEntry = (studentId: string, subjectName: string): SectorRecord | undefined => {
    const cleanSubj = subjectName.trim().toLowerCase();
    return markEntries.find((m) => {
      if (m.schoolMeta?.studentId !== studentId) return false;
      if (m.schoolMeta?.termId !== effectiveTermId) return false;
      if (!entryMatchesYear(m, effectiveEntryYear)) return false;
      if (String(m.schoolMeta?.subject || '').trim().toLowerCase() !== cleanSubj) return false;
      if (selectedEntryAssessment) {
        return m.schoolMeta?.assessmentId === selectedEntryAssessment.id;
      }
      if (m.schoolMeta?.assessmentId) return false;
      if (selectedEntryExamType) {
        if (m.schoolMeta?.examTypeId === selectedEntryExamType.id) return true;
        return (
          String(m.schoolMeta?.examType || '').trim().toLowerCase() ===
          selectedEntryExamType.name.trim().toLowerCase()
        );
      }
      return String(m.schoolMeta?.examType || '').trim().toLowerCase() === selectedLegacyExamType.trim().toLowerCase();
    });
  };

  const entryKeyForStudent = (studentId: string) =>
    `${effectiveEntryYear}::${effectiveTermId}::${selectedAssessmentKey}::${activeSubjectName}::${studentId}`;

  // Save marks batch with full historical snapshot preservation
  const handleSaveMarksBatch = () => {
    if (!activeSubjectName) {
      showToast('Add or select a subject first.');
      return;
    }
    const yearToSave = effectiveEntryYear;
    let savedCount = 0;

    for (const stu of filteredStudents) {
      const key = entryKeyForStudent(stu.id);
      const rawDraft = draftScores[key];
      const remarkDraft = draftRemarks[key];
      const outcomesDraft = draftAchievedOutcomes[key];
      const evidenceDraft = draftEvidenceTypes[key];
      const existing = findExistingEntry(stu.id, activeSubjectName);

      if (
        (rawDraft === undefined || rawDraft.trim() === '') &&
        remarkDraft === undefined &&
        outcomesDraft === undefined &&
        evidenceDraft === undefined
      ) {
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
      const { level, scale, matchedCls } = getStudentLevelAndScale(stu);
      const band = resolveGrade(percent, scale.bands);
      const usesPoints = scaleUsesPoints(scale);
      const customRemark = remarkDraft !== undefined ? remarkDraft.trim() : existing?.schoolMeta?.teacherRemark || '';
      const achievedOutcomes =
        outcomesDraft !== undefined
          ? outcomesDraft
          : Array.isArray(existing?.schoolMeta?.achievedOutcomes)
          ? existing.schoolMeta.achievedOutcomes.map(String)
          : [];
      const evidenceTypeOverride =
        evidenceDraft !== undefined
          ? evidenceDraft.trim()
          : existing?.schoolMeta?.evidenceTypeOverride
          ? String(existing.schoolMeta.evidenceTypeOverride).trim()
          : '';
      const displayLabel = selectedEntryAssessment
        ? selectedEntryAssessment.name
        : selectedEntryExamType
        ? selectedEntryExamType.name
        : selectedLegacyExamType;
      const includeFinalFlag = selectedEntryAssessment
        ? selectedEntryAssessment.includeInFinal && !selectedEntryAssessment.isDiagnostic
        : selectedEntryExamType
        ? selectedEntryExamType.includeInFinal
        : true;
      const includeReportFlag = selectedEntryAssessment
        ? selectedEntryAssessment.includeInReportCard
        : selectedEntryExamType
        ? selectedEntryExamType.includeInReportCard
        : undefined;

      saveSchoolRecord({
        id: existing?.id || makeSchoolRecordId('mark'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_ENTRIES,
        title: `${stu.title} · ${activeSubjectName}`,
        subtitle: `${effectiveTermName} · ${displayLabel}`,
        category: stu.subtitle || 'Class',
        amount: percent, // Kept as normalized 0-100% for backward compatibility with SchoolTermService
        date: selectedEntryAssessment?.assessmentDate || todayIsoDate(),
        status: scale.numericOnly ? formatRawMark(rawScore, entryMaxMarks) : band.grade,
        schoolMeta: {
          studentId: stu.id,
          termId: effectiveTermId,
          termName: effectiveTermName,
          academicYear: yearToSave,
          examType: selectedLegacyExamType,
          examTypeId: selectedEntryExamType?.id || undefined,
          assessmentId: selectedEntryAssessment?.id || undefined,
          assessmentName: displayLabel,
          assessmentCategory: selectedEntryAssessment?.category || selectedLegacyExamType,
          subject: activeSubjectName,
          rawScore,
          maxMarks: entryMaxMarks,
          contributionPercent: selectedEntryAssessment ? selectedEntryAssessment.contributionPercent : 0,
          includeInFinal: includeFinalFlag,
          includeInReportCard: includeReportFlag,
          isDiagnostic: selectedEntryAssessment ? selectedEntryAssessment.isDiagnostic : false,
          grade: scale.numericOnly ? formatRawMark(rawScore, entryMaxMarks) : band.grade,
          points: usesPoints ? band.points : undefined,
          remark: band.remark,
          descriptor: band.descriptor || undefined,
          teacherRemark: customRemark || undefined,
          achievedOutcomes: achievedOutcomes.length > 0 ? achievedOutcomes : undefined,
          evidenceTypeOverride: evidenceTypeOverride || undefined,
          scaleName: scale.name,
          educationLevel: level,
          classId: matchedCls?.id,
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
    setDraftAchievedOutcomes({});
    setDraftEvidenceTypes({});
    setAssessExamFilter(selectedAssessmentKey);
    setAssessSubjectFilter(activeSubjectName);
    showToast(`Saved ${savedCount} mark${savedCount === 1 ? '' : 's'} for ${activeSubjectName}.`);
    reload();
    void syncSchoolMarksToCloud();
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
          legacyReportCardInclusion: next.legacyReportCardInclusion || {},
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
    void syncSchoolMarksToCloud();
  };

  // Toggle "Include in Report Card" independently of "Include in Final Term Calculations"
  const handleToggleIncludeInReportCard = (assess: CustomAssessment) => {
    const nextVal = !assess.includeInReportCard;
    if (assess.isCustomExamType && assess.customExamTypeId) {
      const existingEt = examTypeRecords.find((r) => r.id === assess.customExamTypeId);
      if (existingEt) {
        saveSchoolRecord(
          {
            ...existingEt,
            schoolMeta: {
              ...(existingEt.schoolMeta || {}),
              includeInReportCard: nextVal,
            },
          },
          {
            module: 'Marks & Grading',
            action: 'edited',
            summary: `${nextVal ? 'Included' : 'Hidden'} exam type "${assess.name}" on report cards`,
          }
        );
        // Also clear any legacy override key so the exam type record is the single source of truth
        if (weighting.legacyReportCardInclusion && assess.id in weighting.legacyReportCardInclusion) {
          const nextInc = { ...weighting.legacyReportCardInclusion };
          delete nextInc[assess.id];
          persistWeighting(
            { ...weighting, legacyReportCardInclusion: nextInc },
            `${nextVal ? 'Included' : 'Hidden'} "${assess.name}" on report cards`
          );
        } else {
          reload();
        }
        showToast(nextVal ? `"${assess.name}" will appear on report cards.` : `"${assess.name}" hidden from report cards.`);
        void syncSchoolMarksToCloud();
        return;
      }
    }
    if (assess.isLegacyVirtual) {
      persistWeighting(
        {
          ...weighting,
          legacyReportCardInclusion: {
            ...(weighting.legacyReportCardInclusion || {}),
            [assess.id]: nextVal,
          },
        },
        `${nextVal ? 'Included' : 'Hidden'} "${assess.name}" on report cards`
      );
      showToast(nextVal ? `"${assess.name}" will appear on report cards.` : `"${assess.name}" hidden from report cards.`);
      return;
    }
    const existingRec = assessmentRecords.find((r) => r.id === assess.id);
    if (!existingRec) return;
    saveSchoolRecord(
      {
        ...existingRec,
        schoolMeta: {
          ...(existingRec.schoolMeta || {}),
          includeInReportCard: nextVal,
        },
      },
      {
        module: 'Marks & Grading',
        action: 'edited',
        summary: `${nextVal ? 'Included' : 'Hidden'} "${assess.name}" on report cards`,
      }
    );
    showToast(nextVal ? `"${assess.name}" will appear on report cards.` : `"${assess.name}" hidden from report cards.`);
    reload();
    void syncSchoolMarksToCloud();
  };

  const handleToggleLegacyExamReportCard = (stdType: string) => {
    const vKey = `${LEGACY_PREFIX}${stdType.toLowerCase()}`;
    const nextVal = !resolveLegacyReportFlag(stdType);
    persistWeighting(
      {
        ...weighting,
        legacyReportCardInclusion: {
          ...(weighting.legacyReportCardInclusion || {}),
          [vKey]: nextVal,
        },
      },
      `${nextVal ? 'Included' : 'Hidden'} "${stdType}" on report cards`
    );
    showToast(nextVal ? `"${stdType}" will appear on report cards.` : `"${stdType}" hidden from report cards.`);
  };

  const handleToggleCustomExamTypeReportCard = (et: CustomExamType) => {
    const existingEt = examTypeRecords.find((r) => r.id === et.id);
    if (!existingEt) return;
    const nextVal = !et.includeInReportCard;
    saveSchoolRecord(
      {
        ...existingEt,
        schoolMeta: {
          ...(existingEt.schoolMeta || {}),
          includeInReportCard: nextVal,
        },
      },
      {
        module: 'Marks & Grading',
        action: 'edited',
        summary: `${nextVal ? 'Included' : 'Hidden'} exam type "${et.name}" on report cards`,
      }
    );
    const vKey = `${EXAM_TYPE_PREFIX}${et.id}`;
    if (weighting.legacyReportCardInclusion && vKey in weighting.legacyReportCardInclusion) {
      const nextInc = { ...weighting.legacyReportCardInclusion };
      delete nextInc[vKey];
      persistWeighting(
        { ...weighting, legacyReportCardInclusion: nextInc },
        `${nextVal ? 'Included' : 'Hidden'} "${et.name}" on report cards`
      );
    } else {
      reload();
      void syncSchoolMarksToCloud();
    }
    showToast(nextVal ? `"${et.name}" will appear on report cards.` : `"${et.name}" hidden from report cards.`);
  };

  const handleBatchSetFilteredReportVisibility = (showOnReport: boolean) => {
    let changed = 0;
    const nextLegacyInc = { ...(weighting.legacyReportCardInclusion || {}) };
    let legacyUpdated = false;

    for (const a of filteredCustomAssessments) {
      if (a.includeInReportCard === showOnReport) continue;
      const existingRec = assessmentRecords.find((r) => r.id === a.id);
      if (!existingRec) continue;
      saveSchoolRecord({
        ...existingRec,
        schoolMeta: {
          ...(existingRec.schoolMeta || {}),
          includeInReportCard: showOnReport,
        },
      });
      changed += 1;
    }

    for (const et of filteredCustomExamTypes) {
      if (et.includeInReportCard === showOnReport) continue;
      const existingEt = examTypeRecords.find((r) => r.id === et.id);
      if (!existingEt) continue;
      saveSchoolRecord({
        ...existingEt,
        schoolMeta: {
          ...(existingEt.schoolMeta || {}),
          includeInReportCard: showOnReport,
        },
      });
      const vKey = `${EXAM_TYPE_PREFIX}${et.id}`;
      if (vKey in nextLegacyInc) {
        delete nextLegacyInc[vKey];
        legacyUpdated = true;
      }
      changed += 1;
    }

    for (const stdType of filteredLegacyExamTypes) {
      const vKey = `${LEGACY_PREFIX}${stdType.toLowerCase()}`;
      if (resolveLegacyReportFlag(stdType) === showOnReport) continue;
      nextLegacyInc[vKey] = showOnReport;
      legacyUpdated = true;
      changed += 1;
    }

    if (legacyUpdated) {
      persistWeighting(
        { ...weighting, legacyReportCardInclusion: nextLegacyInc },
        `${showOnReport ? 'Included' : 'Hidden'} filtered assessments on report cards`
      );
    } else if (changed > 0) {
      reload();
      void syncSchoolMarksToCloud();
    }

    showToast(
      changed > 0
        ? `${showOnReport ? 'Shown' : 'Hidden'} ${changed} filtered assessment item${changed === 1 ? '' : 's'} ${showOnReport ? 'on' : 'from'} report cards.`
        : `Filtered assessment items are already ${showOnReport ? 'shown on' : 'hidden from'} report cards.`
    );
  };

  // Custom Examination Type CRUD
  const openCreateExamType = () => {
    setEditingExamTypeId(null);
    setEtName('');
    setEtMaxMarks('100');
    setEtAllClasses(selectedClassKey === 'all');
    setEtClassIds(selectedClassKey === 'all' ? [] : [selectedClassKey]);
    const prefillSubj = tab === 'assessments' ? assessSubjectFilter : activeSubjectName;
    setEtAllSubjects(!prefillSubj || prefillSubj === 'all');
    setEtSubjectNames(prefillSubj && prefillSubj !== 'all' ? [prefillSubj] : []);
    setEtIncludeInFinal(true);
    setEtIncludeInReportCard(true);
    setEtIsActive(true);
    setEtNotes('');
    setExamTypeModalOpen(true);
  };

  const openEditExamType = (et: CustomExamType) => {
    setEditingExamTypeId(et.id);
    setEtName(et.name);
    setEtMaxMarks(String(et.maxMarks));
    setEtAllClasses(et.allClasses);
    setEtClassIds(et.classIds);
    setEtAllSubjects(et.allSubjects);
    setEtSubjectNames(et.subjectNames);
    setEtIncludeInFinal(et.includeInFinal);
    setEtIncludeInReportCard(et.includeInReportCard);
    setEtIsActive(et.isActive);
    setEtNotes(et.notes || '');
    setExamTypeModalOpen(true);
  };

  const handleSaveExamType = () => {
    const cleanName = etName.trim();
    if (!cleanName) {
      showToast('Enter an examination type name.');
      return;
    }
    if (LEGACY_EXAM_TYPES.some((std) => std.toLowerCase() === cleanName.toLowerCase())) {
      showToast(`"${cleanName}" is already a standard examination type.`);
      return;
    }
    const maxVal = Math.max(1, Number(etMaxMarks) || 100);
    const chosenClasses = classes.filter((c) => etClassIds.includes(c.id));
    const existing = editingExamTypeId ? examTypeRecords.find((r) => r.id === editingExamTypeId) : undefined;
    const savedId = existing?.id || makeSchoolRecordId('mket');
    saveSchoolRecord(
      {
        id: savedId,
        sectionKey: SCHOOL_SECTION_KEYS.MK_EXAM_TYPES,
        title: cleanName,
        subtitle: `Max ${maxVal}`,
        category: 'Custom Exam Type',
        amount: maxVal,
        status: etIsActive ? 'Active' : 'Inactive',
        notes: etNotes.trim() || undefined,
        schoolMeta: {
          maxMarks: maxVal,
          allClasses: etAllClasses || etClassIds.length === 0,
          classIds: etAllClasses ? [] : etClassIds,
          classNames: etAllClasses ? [] : chosenClasses.map((c) => c.title),
          allSubjects: etAllSubjects || etSubjectNames.length === 0,
          subjectNames: etAllSubjects ? [] : etSubjectNames,
          includeInFinal: etIncludeInFinal,
          includeInReportCard: etIncludeInReportCard,
          isActive: etIsActive,
        },
        createdAt: existing?.createdAt,
      },
      {
        module: 'Marks & Grading',
        action: existing ? 'edited' : 'added',
        summary: `${existing ? 'Updated' : 'Created'} custom exam type "${cleanName}" (Max ${maxVal})`,
      }
    );
    if (!existing && etIsActive) {
      const nextKey = `${EXAM_TYPE_PREFIX}${savedId}`;
      setSelectedAssessmentKey(nextKey);
      setAssessExamFilter(nextKey);
      setDraftScores({});
      setDraftRemarks({});
      setDraftAchievedOutcomes({});
      setDraftEvidenceTypes({});
    }
    setExamTypeModalOpen(false);
    showToast(existing ? `Updated "${cleanName}".` : `Created "${cleanName}".`);
    reload();
    void syncSchoolMarksToCloud();
  };

  const handleToggleExamTypeActive = (et: CustomExamType) => {
    const existing = examTypeRecords.find((r) => r.id === et.id);
    if (!existing) return;
    const nextActive = !et.isActive;
    saveSchoolRecord(
      {
        ...existing,
        status: nextActive ? 'Active' : 'Inactive',
        schoolMeta: {
          ...(existing.schoolMeta || {}),
          isActive: nextActive,
        },
      },
      {
        module: 'Marks & Grading',
        action: 'edited',
        summary: `${nextActive ? 'Activated' : 'Deactivated'} custom exam type "${et.name}"`,
      }
    );
    if (!nextActive && selectedAssessmentKey === `${EXAM_TYPE_PREFIX}${et.id}`) {
      setSelectedAssessmentKey(`${LEGACY_PREFIX}${LEGACY_EXAM_TYPES[0]}`);
    }
    showToast(nextActive ? `"${et.name}" activated.` : `"${et.name}" deactivated (historical marks preserved).`);
    reload();
    void syncSchoolMarksToCloud();
  };

  // Custom assessment CRUD
  const openCreateAssessment = () => {
    setEditingAssessId(null);
    setAssessName('');
    const matchedCatFromFilter = assessExamFilter.startsWith(LEGACY_PREFIX)
      ? assessExamFilter.slice(LEGACY_PREFIX.length)
      : '';
    const defaultCat =
      matchedCatFromFilter && (ASSESSMENT_CATEGORIES as readonly string[]).includes(matchedCatFromFilter)
        ? matchedCatFromFilter
        : 'Coursework';
    setAssessCategory(defaultCat);
    setAssessScoringMode('marks');
    setAssessEvidenceType('');
    setAssessSubjectTopic('');
    setAssessTopicCompetency('');
    setAssessLearningOutcomes([]);
    setAssessNewOutcome('');
    setAssessYear(selectedYear === 'all' ? defaultTermYear : selectedYear);
    setAssessTermId(effectiveTermId);
    setAssessAllClasses(selectedClassKey === 'all');
    setAssessClassIds(selectedClassKey === 'all' ? [] : [selectedClassKey]);
    const prefillSubj = tab === 'assessments' ? assessSubjectFilter : activeSubjectName;
    const useSpecificSubj = Boolean(prefillSubj && prefillSubj !== 'all');
    setAssessAllSubjects(!useSpecificSubj);
    setAssessSubjectNames(useSpecificSubj ? [prefillSubj] : []);
    setAssessMaxMarks('100');
    setAssessDate(todayIsoDate());
    const suggestedWt = weighting.categoryWeights[defaultCat];
    setAssessWeight(suggestedWt !== undefined ? String(suggestedWt) : '10');
    setAssessIsDiagnostic(false);
    setAssessIncludeInFinal(true);
    setAssessIncludeInReportCard(true);
    setAssessNotes('');
    setAssessModalOpen(true);
  };

  const openEditAssessment = (a: CustomAssessment) => {
    setEditingAssessId(a.id);
    setAssessName(a.name);
    setAssessCategory(String(a.category));
    setAssessScoringMode(a.scoringMode || (a.maxMarks === 3 ? 'ncdc_0_3' : 'marks'));
    setAssessEvidenceType(a.evidenceType || '');
    setAssessSubjectTopic(a.subjectTopic || '');
    setAssessTopicCompetency(a.topicCompetency || '');
    setAssessLearningOutcomes(a.learningOutcomes ? [...a.learningOutcomes] : []);
    setAssessNewOutcome('');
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
    setAssessIncludeInReportCard(a.includeInReportCard === true);
    setAssessNotes(a.notes || '');
    setAssessModalOpen(true);
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingAssessment) return;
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

    const cleanYear = normalizeCanonicalYear(assessYear.trim(), assessDate || undefined);
    const targetTermObj = terms.find((t) => t.id === assessTermId) || activeTermObj;
    const targetTermId = targetTermObj?.id || effectiveTermId;
    const termNameForAssess = targetTermObj?.name || effectiveTermName;

    const maxM = assessScoringMode === 'ncdc_0_3' ? 3 : Math.max(1, Number(assessMaxMarks) || 100);
    const weightNum = assessIsDiagnostic || !assessIncludeInFinal ? 0 : Math.min(100, Math.max(0, Number(assessWeight) || 0));
    const selectedClassNames = classes
      .filter((c) => assessClassIds.includes(c.id))
      .map((c) => c.title);

    const existingRec = editingAssessId
      ? assessmentRecords.find((r) => r.id === editingAssessId)
      : undefined;

    const cleanOutcomes = assessLearningOutcomes.map((x) => x.trim()).filter(Boolean);
    const pendingOutcome = assessNewOutcome.trim();
    if (pendingOutcome && !cleanOutcomes.includes(pendingOutcome)) {
      cleanOutcomes.push(pendingOutcome);
    }

    const newId = existingRec?.id || makeSchoolRecordId('assess');
    setIsSavingAssessment(true);
    try {
      const saveRes = saveSchoolRecordWithStatus(
        {
          id: newId,
          sectionKey: SCHOOL_SECTION_KEYS.MK_ASSESSMENTS,
          title: assessName.trim(),
          subtitle: `${cleanYear} · ${termNameForAssess}`,
          category: assessCategory,
          amount: maxM,
          date: assessDate || todayIsoDate(),
          status: assessIsDiagnostic ? 'Diagnostic' : assessIncludeInFinal ? 'Included' : 'Excluded',
          notes: assessNotes.trim() || undefined,
          schoolMeta: {
            category: assessCategory,
            scoringMode: assessScoringMode,
            evidenceType: assessEvidenceType || undefined,
            subjectTopic: assessSubjectTopic.trim() || undefined,
            topicCompetency: assessTopicCompetency.trim() || undefined,
            learningOutcomes: cleanOutcomes.length > 0 ? cleanOutcomes : undefined,
            academicYear: cleanYear,
            termId: targetTermId,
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
            includeInReportCard: assessIncludeInReportCard,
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

      // Keep active filters aligned with the saved assessment so it remains visible immediately
      if (activeTerm !== 'all' && targetTermId !== effectiveTermId) {
        setActiveTerm(targetTermId);
      }
      if (selectedYear !== 'all' && cleanYear !== selectedYear) {
        setSelectedYear(cleanYear);
      }
      if (
        selectedClassKey !== 'all' &&
        !assessAllClasses &&
        !assessClassIds.includes(selectedClassKey)
      ) {
        setSelectedClassKey(assessClassIds[0] || 'all');
      }
      if (!existingRec) {
        setSelectedAssessmentKey(newId);
        setAssessExamFilter(newId);
      }

      reload();

      const cloudRes = await syncSchoolMarksToCloud();
      if (cloudRes.attempted && cloudRes.success) {
        setAssessModalOpen(false);
        showToast(
          existingRec
            ? 'Assessment updated & saved to Cloudflare.'
            : 'Assessment created & saved to Cloudflare.'
        );
      } else if (saveRes.ok) {
        setAssessModalOpen(false);
        showToast(
          cloudRes.attempted && cloudRes.message
            ? `${existingRec ? 'Assessment updated' : 'Assessment created'} locally (${cloudRes.message}).`
            : existingRec
            ? 'Assessment updated locally.'
            : 'Assessment created locally.'
        );
      } else {
        showToast(
          cloudRes.message
            ? `Device storage is full and Cloudflare sync failed: ${cloudRes.message}`
            : 'Device storage is full. Please free space or connect to save to Cloudflare.'
        );
      }
    } finally {
      setIsSavingAssessment(false);
    }
  };

  // Grading scale resolution for selected scope tab (independent per level or class)
  const scopedClassObj = useMemo(() => {
    if (!scaleScope.startsWith('class:')) return undefined;
    const cid = scaleScope.slice(6);
    return classes.find((c) => c.id === cid);
  }, [scaleScope, classes]);

  const currentScopeScale = useMemo(() => {
    if (scaleScope === 'default') return resolveDefaultScale(scaleRecords);
    if (scaleScope.startsWith('class:')) {
      const cid = scaleScope.slice(6);
      const lvl = inferEducationLevel(scopedClassObj?.title, weighting.classLevelOverrides, cid);
      return resolveScaleForClassOrLevel({
        level: lvl,
        scaleRecords,
        classId: cid,
        classLabel: scopedClassObj?.title,
      });
    }
    return resolveScaleForLevel(scaleScope as EducationLevel, scaleRecords);
  }, [scaleScope, scaleRecords, scopedClassObj, weighting.classLevelOverrides]);

  const scopeScaleRecord = useMemo(() => {
    if (scaleScope === 'default') {
      return (
        scaleRecords.find(
          (r) =>
            (!r.schoolMeta?.educationLevel || r.schoolMeta?.educationLevel === 'default') &&
            !r.schoolMeta?.classId
        ) || null
      );
    }
    if (scaleScope.startsWith('class:')) {
      const cid = scaleScope.slice(6);
      return (
        scaleRecords.find(
          (r) => r.schoolMeta?.classId === cid || r.schoolMeta?.educationLevel === scaleScope
        ) || null
      );
    }
    return (
      scaleRecords.find((r) => r.schoolMeta?.educationLevel === scaleScope && !r.schoolMeta?.classId) ||
      null
    );
  }, [scaleScope, scaleRecords]);

  const getScopeDisplayLabel = (targetScope: ScaleScopeKey) => {
    if (targetScope === 'default') return 'Global Default';
    if (targetScope.startsWith('class:')) {
      const cid = targetScope.slice(6);
      const cls = classes.find((c) => c.id === cid);
      return cls ? `Class: ${normalizeClassName(cls)}` : 'Class';
    }
    return EDUCATION_LEVELS.find((l) => l.id === targetScope)?.label || targetScope;
  };

  const applyPresetToExplicitScope = (
    targetScope: ScaleScopeKey,
    presetName: string,
    bands: GradeBand[],
    numericOnly: boolean,
    hidePoints = false,
    scaleKind: GradingScaleKind = numericOnly ? 'numeric' : hidePoints ? 'cbc' : 'standard'
  ) => {
    const isClass = targetScope.startsWith('class:');
    const cid = isClass ? targetScope.slice(6) : undefined;
    const cls = cid ? classes.find((c) => c.id === cid) : undefined;
    const existingRec =
      targetScope === 'default'
        ? scaleRecords.find(
            (r) =>
              (!r.schoolMeta?.educationLevel || r.schoolMeta?.educationLevel === 'default') &&
              !r.schoolMeta?.classId
          )
        : isClass
        ? scaleRecords.find(
            (r) => r.schoolMeta?.classId === cid || r.schoolMeta?.educationLevel === targetScope
          )
        : scaleRecords.find((r) => r.schoolMeta?.educationLevel === targetScope && !r.schoolMeta?.classId);

    const scopeLabel = getScopeDisplayLabel(targetScope);
    saveSchoolRecord(
      {
        id: existingRec?.id || makeSchoolRecordId('gscale'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_SCALES,
        title: presetName,
        subtitle: scopeLabel,
        status: 'Active',
        schoolMeta: {
          educationLevel: targetScope,
          classId: cid,
          className: cls?.title,
          numericOnly,
          hidePoints,
          scaleKind,
          bands,
        },
        createdAt: existingRec?.createdAt,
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

  const applyPresetToScope = (
    presetName: string,
    bands: GradeBand[],
    numericOnly: boolean,
    hidePoints = false,
    scaleKind: GradingScaleKind = numericOnly ? 'numeric' : hidePoints ? 'cbc' : 'standard'
  ) => {
    applyPresetToExplicitScope(scaleScope, presetName, bands, numericOnly, hidePoints, scaleKind);
  };

  const clearClassScaleOverride = (classId: string, classTitle: string) => {
    const existingRec = scaleRecords.find(
      (r) => r.schoolMeta?.classId === classId || r.schoolMeta?.educationLevel === `class:${classId}`
    );
    if (!existingRec) return;
    deleteSchoolRecord(existingRec.id, {
      module: 'Marks & Grading',
      action: 'deleted',
      summary: `Reset "${classTitle}" grading scale to inherit Education Level default`,
    });
    showToast(`${classTitle} now inherits its Education Level grading scale.`);
    reload();
  };

  const openCustomScaleModal = (overrideScope?: ScaleScopeKey) => {
    let targetScale: GradingScaleConfig = currentScopeScale;
    if (overrideScope) {
      setScaleScope(overrideScope);
      if (overrideScope === 'default') targetScale = resolveDefaultScale(scaleRecords);
      else if (overrideScope.startsWith('class:')) {
        const cid = overrideScope.slice(6);
        const cls = classes.find((c) => c.id === cid);
        const lvl = inferEducationLevel(cls?.title, weighting.classLevelOverrides, cid);
        targetScale = resolveScaleForClassOrLevel({
          level: lvl,
          scaleRecords,
          classId: cid,
          classLabel: cls?.title,
        });
      } else {
        targetScale = resolveScaleForLevel(overrideScope as EducationLevel, scaleRecords);
      }
    }
    const cbc = isCbcScale(targetScale);
    setScaleDraftName(targetScale.name);
    setScaleDraftNumericOnly(Boolean(targetScale.numericOnly));
    setScaleDraftHidePoints(Boolean(targetScale.hidePoints || cbc));
    setScaleDraftKind(targetScale.scaleKind || (targetScale.numericOnly ? 'numeric' : cbc ? 'cbc' : 'standard'));
    setScaleDraftBands(targetScale.bands.map((b) => ({ ...b })));
    setScaleModalOpen(true);
  };

  const handleSaveCustomScale = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = scaleDraftBands
      .map((b) => ({
        grade: b.grade.trim() || `${b.minScore}–${b.maxScore}`,
        minScore: Math.max(0, Math.min(100, Number(b.minScore) || 0)),
        maxScore: Math.max(0, Math.min(100, Number(b.maxScore) || 0)),
        points: scaleDraftHidePoints && !scaleDraftNumericOnly ? 0 : Number(b.points) || 0,
        remark: b.remark.trim(),
        descriptor: b.descriptor?.trim() || undefined,
      }))
      .filter((b) => b.maxScore >= b.minScore)
      .sort((a, b) => b.minScore - a.minScore);

    if (cleaned.length === 0) {
      showToast('Add at least one valid grade band (min ≤ max).');
      return;
    }
    const resolvedKind: GradingScaleKind = scaleDraftNumericOnly
      ? 'numeric'
      : scaleDraftHidePoints || scaleDraftKind === 'cbc'
      ? 'cbc'
      : 'standard';
    applyPresetToScope(
      scaleDraftName.trim() || 'Custom Grading Scale',
      cleaned,
      scaleDraftNumericOnly,
      !scaleDraftNumericOnly && scaleDraftHidePoints,
      resolvedKind
    );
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
        getDefaultCompetenciesForLevel(row.educationLevel, isCbcScale(row.scale)).map((area) => ({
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
    void syncSchoolMarksToCloud();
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
      termName: filterTermName,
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
      termName: filterTermName,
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
              assessments: filteredReportAssessments,
              business,
              termName: filterTermName,
              academicYear: yr,
              filenameSuffix:
                assessExamFilter === 'all'
                  ? selectedClassLabel
                  : `${selectedClassLabel}_${selectedConsolidatedExamLabel}`,
            })
          : await downloadIndividualAssessmentsExcel({
              rows: targetRows,
              assessments: filteredReportAssessments,
              termName: filterTermName,
              academicYear: yr,
              filenameSuffix:
                assessExamFilter === 'all'
                  ? selectedClassLabel
                  : `${selectedClassLabel}_${selectedConsolidatedExamLabel}`,
            });
      showToast(res.success ? `All assessment reports (${format.toUpperCase()}) saved!` : res.message || 'Export failed.');
      return;
    }
    const res =
      format === 'pdf'
        ? await downloadReportCardsPdf({
            rows: targetRows,
            business,
            termName: filterTermName,
            academicYear: yr,
            weightedMode: weighting.weightedEnabled,
            filenameSuffix: selectedClassLabel,
            reportCardAssessments: filteredReportCardAssessments,
            examColumnsAssessments: filteredReportAssessments,
            totalRanked: totalRankedStudents,
          })
        : await downloadReportCardsExcel({
            rows: targetRows,
            termName: filterTermName,
            academicYear: yr,
            filenameSuffix: selectedClassLabel,
            reportCardAssessments: filteredReportCardAssessments,
            examColumnsAssessments: filteredReportAssessments,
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
  const showConsolidatedPts = consolidatedRows.some((r) => scaleUsesPoints(r.scale));

  return (
    <div className="space-y-4">
      {/* Shared Academic Term Bar + Academic Year Calendar Picker */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="flex-1 min-w-0">
          <SchoolTermBar
            terms={terms}
            activeTerm={activeTerm}
            onSelectTerm={(nextTerm) => {
              handleSelectTermFilter(nextTerm);
            }}
            compact
          />
        </div>
        <div className="sm:w-40 shrink-0">
          <CalendarYearPicker
            value={tab === 'entry' ? effectiveEntryYear : selectedYear}
            onChange={(yr) => handleSelectYearFilter(yr)}
            allowAll={tab !== 'entry'}
            displayPrefix="Year "
            termCountsByYear={yearItemCounts}
            countLabelSingular="item"
            countLabelPlural="items"
            title="Academic Year Calendar"
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Learners" value={filteredStudents.length} sub={selectedClassLabel} tone="slate" />
        <SchoolStatCard label="Subjects" value={allSubjects.length} sub="Active curriculum" tone="indigo" />
        <SchoolStatCard
          label="Assessments"
          value={termCustomAssessments.length}
          sub={`${filterTermName} · ${activeYearLabel}`}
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

        {tab === 'assessments' && (
          <div className="flex flex-wrap items-center gap-2">
            {activeContextHasCbc && (
              <button
                type="button"
                onClick={() => setCbcGuideOpen(true)}
                className={schoolSecondaryBtnCls}
                title="View Uganda New Curriculum (CBC) A–E & Assessment Guidelines"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Guidelines</span>
              </button>
            )}
            {adminPerms.add && (
              <button type="button" onClick={openCreateAssessment} className={schoolPrimaryBtnCls}>
                <Plus className="w-3.5 h-3.5" />
                <span>New Assessment</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Shared Filters */}
      {(tab === 'entry' || tab === 'assessments' || tab === 'consolidated' || tab === 'reports') && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={tab === 'entry' ? effectiveTermId : activeTerm}
              onChange={(e) => handleSelectTermFilter(e.target.value as SchoolTermFilterId)}
              className={schoolInputCls}
              aria-label="Filter by Term"
            >
              {tab !== 'entry' && <option value="all">All Terms</option>}
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <CalendarYearPicker
              value={tab === 'entry' ? effectiveEntryYear : selectedYear}
              onChange={(yr) => handleSelectYearFilter(yr)}
              allowAll={tab !== 'entry'}
              displayPrefix="Year "
              termCountsByYear={yearItemCounts}
              countLabelSingular="item"
              countLabelPlural="items"
              title="Filter by Academic Year"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={selectedClassKey}
              onChange={(e) => handleSelectClassFilter(e.target.value)}
              className={schoolInputCls}
              aria-label="Filter by Class"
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
                  onChange={(e) => handleSelectEntryAssessment(e.target.value)}
                  className={schoolInputCls}
                  aria-label="Select Exam Type or Assessment"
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
                  {activeCustomExamTypes.length > 0 && (
                    <optgroup label="Custom Examination Types">
                      {activeCustomExamTypes.map((et) => (
                        <option key={et.id} value={`${EXAM_TYPE_PREFIX}${et.id}`}>
                          {et.name} ({et.maxMarks}m{et.includeInFinal ? '' : ' · Excluded'})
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
                  {(adminPerms.add || adminPerms.edit) && (
                    <optgroup label="Custom">
                      <option value={ADD_CUSTOM_EXAM_TYPE_SENTINEL}>
                        + Add Custom Exam Type (Weekly / Monthly Test...)
                      </option>
                    </optgroup>
                  )}
                </select>

                <select
                  value={activeSubjectName}
                  onChange={(e) => handleSelectEntrySubject(e.target.value)}
                  className={schoolInputCls}
                  aria-label="Select Subject"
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

            {tab === 'assessments' && (
              <>
                <select
                  value={assessExamFilter}
                  onChange={(e) => handleSelectAssessExamFilter(e.target.value)}
                  className={schoolInputCls}
                  aria-label="Filter by Exam Type or Assessment"
                >
                  <option value="all">All Exam Types &amp; Assessments</option>
                  {termCustomAssessments.length > 0 && (
                    <optgroup label="Custom Assessments">
                      {termCustomAssessments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.maxMarks}m)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {activeCustomExamTypes.length > 0 && (
                    <optgroup label="Custom Examination Types">
                      {activeCustomExamTypes.map((et) => (
                        <option key={et.id} value={`${EXAM_TYPE_PREFIX}${et.id}`}>
                          {et.name} ({et.maxMarks}m)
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
                  {(adminPerms.add || adminPerms.edit) && (
                    <optgroup label="Custom">
                      <option value={ADD_CUSTOM_EXAM_TYPE_SENTINEL}>
                        + Add Custom Exam Type (Weekly / Monthly Test...)
                      </option>
                    </optgroup>
                  )}
                </select>

                <select
                  value={assessSubjectFilter}
                  onChange={(e) => handleSelectAssessSubjectFilter(e.target.value)}
                  className={schoolInputCls}
                  aria-label="Filter by Subject"
                >
                  <option value="all">All Subjects ({allSubjects.length})</option>
                  {allSubjects.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </>
            )}

            {tab === 'consolidated' && (
              <>
                <select
                  value={assessExamFilter}
                  onChange={(e) => handleSelectAssessExamFilter(e.target.value)}
                  className={schoolInputCls}
                  aria-label="Filter Consolidated by Exam Type or Assessment"
                >
                  <option value="all">All Exam Types &amp; Assessments</option>
                  {termCustomAssessments.length > 0 && (
                    <optgroup label="Custom Assessments">
                      {termCustomAssessments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.maxMarks}m)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {activeCustomExamTypes.length > 0 && (
                    <optgroup label="Custom Examination Types">
                      {activeCustomExamTypes.map((et) => (
                        <option key={et.id} value={`${EXAM_TYPE_PREFIX}${et.id}`}>
                          {et.name} ({et.maxMarks}m)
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
                  {(adminPerms.add || adminPerms.edit) && (
                    <optgroup label="Custom">
                      <option value={ADD_CUSTOM_EXAM_TYPE_SENTINEL}>
                        + Add Custom Exam Type (Weekly / Monthly Test...)
                      </option>
                    </optgroup>
                  )}
                </select>
                <select
                  value={consolidatedSubject}
                  onChange={(e) => handleSelectConsolidatedSubject(e.target.value)}
                  className={schoolInputCls}
                  aria-label="Filter Consolidated by Subject"
                >
                  <option value="all">All Subjects ({allSubjects.length})</option>
                  {allSubjects.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </>
            )}

            {tab === 'reports' && (
              <>
                <select
                  value={assessExamFilter}
                  onChange={(e) => handleSelectAssessExamFilter(e.target.value)}
                  className={schoolInputCls}
                  aria-label="Filter Report Cards by Exam Type or Assessment"
                >
                  <option value="all">All Exam Types &amp; Assessments</option>
                  {termCustomAssessments.length > 0 && (
                    <optgroup label="Custom Assessments">
                      {termCustomAssessments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.maxMarks}m)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {activeCustomExamTypes.length > 0 && (
                    <optgroup label="Custom Examination Types">
                      {activeCustomExamTypes.map((et) => (
                        <option key={et.id} value={`${EXAM_TYPE_PREFIX}${et.id}`}>
                          {et.name} ({et.maxMarks}m)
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
                  {(adminPerms.add || adminPerms.edit) && (
                    <optgroup label="Custom">
                      <option value={ADD_CUSTOM_EXAM_TYPE_SENTINEL}>
                        + Add Custom Exam Type (Weekly / Monthly Test...)
                      </option>
                    </optgroup>
                  )}
                </select>
                <select
                  value={reportMode}
                  onChange={(e) => setReportMode(e.target.value as ReportMode)}
                  className={schoolInputCls}
                  aria-label="Select Report Type"
                >
                  <option value="cards">Final Term Report Cards</option>
                  <option value="individual">Individual Assessment Reports</option>
                  <option value="consolidated">Class Consolidated Marks</option>
                </select>
                <div className="flex flex-wrap gap-2">
                  {reportMode === 'cards' && (adminPerms.edit || adminPerms.add) && (
                    <button
                      type="button"
                      onClick={() => setReportSelectOpen(true)}
                      className={schoolSecondaryBtnCls}
                      title="Choose which assessments appear on learner report cards"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Report Items ({filteredReportCardAssessments.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAppSettings(StorageService.getSettings());
                      setPrinterModalOpen(true);
                    }}
                    className={schoolSecondaryBtnCls}
                    title="Connect Bluetooth, USB, Wi-Fi or LAN thermal printer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span className="truncate max-w-[110px]">
                      {connectedThermalPrinter ? connectedThermalPrinter.name : 'Printer'}
                    </span>
                  </button>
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

          {tab === 'consolidated' && (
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
                    {activeSubjectName} · {effectiveTermName} · {effectiveEntryYear}
                  </h4>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SchoolBadge
                      label={
                        selectedEntryAssessment
                          ? selectedEntryAssessment.name
                          : selectedEntryExamType
                          ? selectedEntryExamType.name
                          : selectedLegacyExamType
                      }
                      tone="emerald"
                    />
                    <SchoolBadge
                      label={isNcdc03Entry && activeContextHasCbc ? 'Max: 3 (NCDC 0–3)' : `Max: ${entryMaxMarks}`}
                      tone="slate"
                    />
                    {activeContextHasCbc && selectedEntryAssessment?.evidenceType && (
                      <SchoolBadge label={selectedEntryAssessment.evidenceType} tone="indigo" />
                    )}
                    {selectedEntryAssessment?.isDiagnostic ? (
                      <SchoolBadge label="Diagnostic (Excluded)" tone="amber" />
                    ) : selectedEntryAssessment && !selectedEntryAssessment.includeInFinal ? (
                      <SchoolBadge label="Excluded from Final" tone="slate" />
                    ) : selectedEntryExamType && !selectedEntryExamType.includeInFinal ? (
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

              {activeContextHasCbc &&
                selectedEntryAssessment &&
                (selectedEntryAssessment.subjectTopic ||
                  selectedEntryAssessment.topicCompetency ||
                  (selectedEntryAssessment.learningOutcomes && selectedEntryAssessment.learningOutcomes.length > 0)) && (
                  <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/60 px-3 py-2.5 text-[11px] text-slate-800 dark:text-slate-100 space-y-1">
                    {selectedEntryAssessment.subjectTopic && (
                      <p>
                        <strong className="text-indigo-800 dark:text-indigo-300">Subject Topic:</strong>{' '}
                        {selectedEntryAssessment.subjectTopic}
                      </p>
                    )}
                    {selectedEntryAssessment.topicCompetency && (
                      <p>
                        <strong className="text-indigo-800 dark:text-indigo-300">Topic Competency:</strong>{' '}
                        {selectedEntryAssessment.topicCompetency}
                      </p>
                    )}
                    {selectedEntryAssessment.learningOutcomes && selectedEntryAssessment.learningOutcomes.length > 0 && (
                      <div className="pt-0.5">
                        <strong className="text-indigo-800 dark:text-indigo-300">Learning Outcomes:</strong>
                        <ul className="list-disc pl-4 mt-0.5 space-y-0.5 text-[10.5px] text-slate-600 dark:text-slate-300">
                          {selectedEntryAssessment.learningOutcomes.map((lo, idx) => (
                            <li key={`${idx}-${lo}`}>{lo}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

              {isNcdc03Entry && activeContextHasCbc && (
                <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 px-3 py-2 text-[10.5px] text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-extrabold">NCDC Topic Competency Identifiers:</span>
                  {NCDC_TOPIC_IDENTIFIERS.map((idBand) => (
                    <span key={idBand.score}>
                      <strong>{idBand.score}</strong> = {idBand.label}
                    </span>
                  ))}
                </div>
              )}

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
                  const savedOutcomes = Array.isArray(existing?.schoolMeta?.achievedOutcomes)
                    ? existing.schoolMeta.achievedOutcomes.map(String)
                    : [];
                  const achievedOutcomesVal =
                    draftAchievedOutcomes[key] !== undefined ? draftAchievedOutcomes[key] : savedOutcomes;
                  const evidenceVal =
                    draftEvidenceTypes[key] !== undefined
                      ? draftEvidenceTypes[key]
                      : String(existing?.schoolMeta?.evidenceTypeOverride || '');
                  const numeric = val !== '' ? Number(val) : NaN;
                  const percent = Number.isFinite(numeric)
                    ? Math.min(100, Math.max(0, (numeric / entryMaxMarks) * 100))
                    : NaN;
                  const { level, scale } = getStudentLevelAndScale(stu);
                  const stuIsCbc = isCbcScale(scale);
                  const rowShowNcdc03 = isNcdc03Entry && stuIsCbc;
                  const band = Number.isFinite(percent) ? resolveGrade(percent, scale.bands) : null;
                  const ncdcId = rowShowNcdc03 && Number.isFinite(numeric) ? resolveNcdcIdentifier(numeric) : null;
                  const definedOutcomes = selectedEntryAssessment?.learningOutcomes || [];

                  return (
                    <div key={stu.id} className="py-2.5 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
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

                        <div className="flex flex-wrap items-center gap-2">
                          {stuIsCbc && (
                            <select
                              disabled={!adminPerms.add && !adminPerms.edit}
                              value={evidenceVal}
                              onChange={(e) =>
                                setDraftEvidenceTypes((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              aria-label={`Evidence approach for ${stu.title}`}
                              className="w-32 px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10.5px] font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500/40"
                            >
                              <option value="">
                                {selectedEntryAssessment?.evidenceType
                                  ? `Default (${selectedEntryAssessment.evidenceType.split(' ')[0]})`
                                  : 'Evidence: Mixed'}
                              </option>
                              {TRIANGULATION_EVIDENCE_TYPES.filter(Boolean).map((ev) => (
                                <option key={ev} value={ev}>
                                  {ev}
                                </option>
                              ))}
                            </select>
                          )}
                          <input
                            type="text"
                            disabled={!adminPerms.add && !adminPerms.edit}
                            value={remarkVal}
                            onChange={(e) => setDraftRemarks((prev) => ({ ...prev, [key]: e.target.value }))}
                            placeholder={stuIsCbc ? 'Actionable feedback (what next)' : 'Optional remark'}
                            className="w-36 sm:w-44 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium focus:outline-hidden focus:ring-2 focus:ring-emerald-500/40"
                          />
                          {rowShowNcdc03 && (
                            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-900">
                              {[0, 1, 2, 3].map((scoreOpt) => {
                                const activeOpt = Number.isFinite(numeric) && Math.round(numeric) === scoreOpt;
                                return (
                                  <button
                                    key={scoreOpt}
                                    type="button"
                                    disabled={!adminPerms.add && !adminPerms.edit}
                                    onClick={() => setDraftScores((prev) => ({ ...prev, [key]: String(scoreOpt) }))}
                                    title={resolveNcdcIdentifier(scoreOpt).descriptor}
                                    className={`px-2.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                                      activeOpt
                                        ? 'bg-[#0E6A33] text-white'
                                        : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                                    }`}
                                  >
                                    {scoreOpt}
                                  </button>
                                );
                              })}
                            </div>
                          )}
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
                              className={`${
                                rowShowNcdc03 ? 'w-14' : 'w-20'
                              } px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-center focus:outline-hidden focus:ring-2 focus:ring-emerald-500/40`}
                            />
                          </div>
                          <div className="w-40 text-right shrink-0">
                            {band && Number.isFinite(numeric) ? (
                              <SchoolBadge
                                label={
                                  ncdcId
                                    ? `${ncdcId.score}/3 · ${ncdcId.shortLabel}`
                                    : scale.numericOnly
                                    ? `${formatRawMark(numeric, entryMaxMarks)} · ${band.remark.split(' ')[0]}`
                                    : stuIsCbc
                                    ? `${formatRawMark(numeric, entryMaxMarks)} · ${band.grade} (${band.remark})`
                                    : `${formatRawMark(numeric, entryMaxMarks)} · ${band.grade}`
                                }
                                tone={scoreTone(percent)}
                              />
                            ) : (
                              <span className="text-[10px] text-slate-400">—</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {stuIsCbc && definedOutcomes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pl-0.5">
                          <span className="text-[10px] font-bold text-slate-500">
                            Outcomes ({achievedOutcomesVal.length}/{definedOutcomes.length}):
                          </span>
                          {definedOutcomes.map((lo, idx) => {
                            const checked = achievedOutcomesVal.includes(lo);
                            return (
                              <button
                                key={`${idx}-${lo}`}
                                type="button"
                                disabled={!adminPerms.add && !adminPerms.edit}
                                onClick={() =>
                                  setDraftAchievedOutcomes((prev) => {
                                    const cur = prev[key] !== undefined ? prev[key] : savedOutcomes;
                                    const next = cur.includes(lo) ? cur.filter((x) => x !== lo) : [...cur, lo];
                                    return { ...prev, [key]: next };
                                  })
                                }
                                title={lo}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition cursor-pointer ${
                                  checked
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-[#0E6A33] dark:text-emerald-300'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                <span>{checked ? '✓' : '○'}</span>
                                <span className="max-w-[180px] truncate">{lo}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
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
                  {activeContextHasCbc && (
                    <button
                      type="button"
                      onClick={() =>
                        persistWeighting(
                          {
                            ...weighting,
                            weightedEnabled: true,
                            categoryWeights: {
                              ...weighting.categoryWeights,
                              ...CBC_20_80_CATEGORY_WEIGHTS,
                            },
                          },
                          'Applied NCDC CBC 20% SBA / 80% Summative preset'
                        )
                      }
                      className={schoolSecondaryBtnCls}
                      title="Enable weighted calculation with 20% School-Based Formative Topics/AoI & 80% Summative/CAT defaults"
                    >
                      <span>CBC 20% / 80% Preset</span>
                    </button>
                  )}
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

          {/* Connected Report Filter Bar */}
          {(() => {
            const visibilityFlags: boolean[] = [
              ...filteredCustomAssessments.map((a) => Boolean(a.includeInReportCard)),
              ...filteredCustomExamTypes.map((et) => Boolean(et.includeInReportCard)),
              ...filteredLegacyExamTypes.map((stdType) => Boolean(resolveLegacyReportFlag(stdType))),
            ];
            const totalVis = visibilityFlags.length;
            const visibleCount = visibilityFlags.filter(Boolean).length;
            const hiddenCount = totalVis - visibleCount;
            const allShown = totalVis > 0 && hiddenCount === 0;
            const allHidden = totalVis > 0 && visibleCount === 0;
            const isMixed = totalVis > 0 && visibleCount > 0 && hiddenCount > 0;
            return (
              <div
                className={`${schoolCardCls} flex flex-wrap items-center justify-between gap-2 transition-colors ${
                  allShown
                    ? '!border-emerald-300 dark:!border-emerald-700/80 !bg-emerald-50/50 dark:!bg-emerald-950/25'
                    : allHidden
                    ? '!border-slate-300 dark:!border-slate-600 !border-dashed !bg-slate-100/80 dark:!bg-slate-800/45'
                    : ''
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                      Filtered Records &amp; Report Visibility
                    </p>
                    {allShown && (
                      <SchoolBadge
                        label={totalVis === 1 ? 'Active on Report' : `Active (${visibleCount})`}
                        tone="emerald"
                      />
                    )}
                    {allHidden && (
                      <SchoolBadge
                        label={totalVis === 1 ? 'Muted · Hidden' : `Muted (${hiddenCount})`}
                        tone="slate"
                      />
                    )}
                    {isMixed && (
                      <SchoolBadge
                        label={`${visibleCount} shown · ${hiddenCount} hidden`}
                        tone="amber"
                      />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {filterTermName} · {activeYearLabel} · {selectedClassLabel} ·{' '}
                    {assessExamFilter === 'all'
                      ? 'All Exam Types'
                      : assessExamFilter.startsWith(LEGACY_PREFIX)
                      ? assessExamFilter.slice(LEGACY_PREFIX.length)
                      : assessExamFilter.startsWith(EXAM_TYPE_PREFIX)
                      ? customExamTypes.find((et) => `${EXAM_TYPE_PREFIX}${et.id}` === assessExamFilter)?.name || 'Custom Exam'
                      : customAssessments.find((a) => a.id === assessExamFilter)?.name || 'Selected Assessment'}{' '}
                    · {assessSubjectFilter === 'all' ? 'All Subjects' : assessSubjectFilter}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(selectedClassKey !== 'all' || assessExamFilter !== 'all' || assessSubjectFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClassKey('all');
                        setAssessExamFilter('all');
                        setAssessSubjectFilter('all');
                      }}
                      className={schoolSecondaryBtnCls}
                    >
                      Show All
                    </button>
                  )}
                  {adminPerms.edit && (
                    <>
                      <button
                        type="button"
                        aria-pressed={allShown}
                        onClick={() => handleBatchSetFilteredReportVisibility(true)}
                        className={
                          allShown
                            ? 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold bg-[#0E6A33] text-white border border-[#0E6A33] shadow-sm transition cursor-pointer'
                            : `${schoolSecondaryBtnCls} ${allHidden ? 'opacity-70 hover:opacity-100' : ''}`
                        }
                        title="Mark all currently filtered assessments and exam types to appear on report cards"
                      >
                        <Eye className={`w-3.5 h-3.5 ${allShown ? 'text-white' : 'text-[#0E6A33] dark:text-emerald-400'}`} />
                        <span>Show on Report</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={allHidden}
                        onClick={() => handleBatchSetFilteredReportVisibility(false)}
                        className={
                          allHidden
                            ? 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold bg-slate-700 dark:bg-slate-200 text-white dark:text-slate-900 border border-slate-700 dark:border-slate-200 shadow-sm transition cursor-pointer'
                            : `${schoolSecondaryBtnCls} ${allShown ? 'opacity-70 hover:opacity-100' : ''}`
                        }
                        title="Hide all currently filtered assessments and exam types from report cards"
                      >
                        <EyeOff className={`w-3.5 h-3.5 ${allHidden ? 'text-white dark:text-slate-900' : ''}`} />
                        <span>Hide from Report</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Assessments & Recorded Exam Results List */}
          {filteredCustomAssessments.length === 0 && filteredRecordedExamAssessments.length === 0 ? (
            <SchoolEmptyState
              icon={ClipboardList}
              title={
                termCustomAssessments.length === 0 && filteredRecordedExamAssessments.length === 0
                  ? 'No Custom Assessments Yet'
                  : 'No Assessments Match These Filters'
              }
              description={
                assessExamFilter !== 'all' || assessSubjectFilter !== 'all' || selectedClassKey !== 'all'
                  ? 'No saved custom assessments or recorded marks match the selected class, exam type, and subject filter.'
                  : 'Create coursework, assignments, homework, weekly/monthly tests, practicals, projects, mid-term, diagnostic, or end-of-term exams.'
              }
              actionLabel={
                assessExamFilter !== 'all' || assessSubjectFilter !== 'all' || selectedClassKey !== 'all'
                  ? 'Show All Assessments'
                  : adminPerms.add
                  ? 'Create First Assessment'
                  : undefined
              }
              onAction={
                assessExamFilter !== 'all' || assessSubjectFilter !== 'all' || selectedClassKey !== 'all'
                  ? () => {
                      setSelectedClassKey('all');
                      setAssessExamFilter('all');
                      setAssessSubjectFilter('all');
                    }
                  : openCreateAssessment
              }
            />
          ) : (
            <div className="space-y-2.5">
              {filteredCustomAssessments.map((a) => {
                const stats = getFilteredMarkStats(a);
                return (
                  <div
                    key={a.id}
                    className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3 transition ${
                      a.includeInReportCard
                        ? 'border-l-4 !border-l-[#0E6A33] dark:!border-l-emerald-500'
                        : 'opacity-75 !bg-slate-50/90 dark:!bg-slate-900/50 !border-dashed !border-slate-300 dark:!border-slate-700'
                    }`}
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{a.name}</h4>
                        <SchoolBadge label={String(a.category)} tone="indigo" />
                        <SchoolBadge
                          label={
                            activeContextHasCbc && a.scoringMode === 'ncdc_0_3'
                              ? '0–3 NCDC Rubric'
                              : `${a.maxMarks} marks`
                          }
                          tone={activeContextHasCbc && a.scoringMode === 'ncdc_0_3' ? 'cyan' : 'slate'}
                        />
                        {activeContextHasCbc && a.evidenceType && <SchoolBadge label={a.evidenceType} tone="blue" />}
                        {a.isDiagnostic ? (
                          <SchoolBadge label="Diagnostic · Excluded" tone="amber" />
                        ) : !a.includeInFinal ? (
                          <SchoolBadge label="Excluded from Final" tone="slate" />
                        ) : (
                          <SchoolBadge label={`Weight: ${a.contributionPercent}%`} tone="emerald" />
                        )}
                        <SchoolBadge
                          label={a.includeInReportCard ? 'On Report Card' : 'Hidden from Report'}
                          tone={a.includeInReportCard ? 'blue' : 'slate'}
                        />
                        {stats.count > 0 && (
                          <SchoolBadge
                            label={`${stats.count} mark${stats.count === 1 ? '' : 's'}${stats.avgPercent !== null ? ` · Avg ${stats.avgPercent}%` : ''}`}
                            tone="emerald"
                          />
                        )}
                      </div>
                      {activeContextHasCbc && (a.subjectTopic || a.topicCompetency || (a.learningOutcomes && a.learningOutcomes.length > 0)) && (
                        <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                          {a.subjectTopic && (
                            <>
                              <strong>Topic:</strong> {a.subjectTopic}
                            </>
                          )}
                          {a.subjectTopic && a.topicCompetency ? ' · ' : ''}
                          {a.topicCompetency && (
                            <>
                              <strong>Competency:</strong> {a.topicCompetency}
                            </>
                          )}
                          {a.learningOutcomes && a.learningOutcomes.length > 0 && (
                            <>
                              {(a.subjectTopic || a.topicCompetency) ? ' · ' : ''}
                              <strong>{a.learningOutcomes.length} Learning Outcome{a.learningOutcomes.length === 1 ? '' : 's'}</strong>
                            </>
                          )}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {a.academicYear} · {a.termName}
                        {a.assessmentDate ? ` · ${a.assessmentDate}` : ''} · Classes:{' '}
                        {a.allClasses ? 'All Classes' : a.classNames.join(', ') || 'Selected'} · Subjects:{' '}
                        {a.allSubjects ? 'All Subjects' : a.subjectNames.join(', ') || 'Selected'}
                      </p>
                      {a.notes && <p className="text-[11px] text-slate-400 italic">{a.notes}</p>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAssessmentKey(a.id);
                          setAssessExamFilter(a.id);
                          if (assessSubjectFilter !== 'all') setSelectedSubject(assessSubjectFilter);
                          setTab('entry');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-100 cursor-pointer"
                        title="Open this assessment in Enter Marks"
                      >
                        Enter Marks
                      </button>
                      {adminPerms.edit && (
                        <button
                          type="button"
                          aria-pressed={Boolean(a.includeInReportCard)}
                          onClick={() => handleToggleIncludeInReportCard(a)}
                          className={`p-2 rounded-lg transition cursor-pointer ${
                            a.includeInReportCard
                              ? 'bg-[#0E6A33] text-white shadow-xs hover:bg-[#0B5529]'
                              : 'bg-slate-700 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs hover:bg-slate-600 dark:hover:bg-slate-300'
                          }`}
                          title={
                            a.includeInReportCard
                              ? 'Shown on report cards — click to hide (keeps final calculations unchanged)'
                              : 'Hidden from report cards — click to show (display only)'
                          }
                        >
                          {a.includeInReportCard ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      )}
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
                );
              })}

              {filteredRecordedExamAssessments.map((a) => {
                const stats = getFilteredMarkStats(a);
                const entryTargetKey =
                  a.isCustomExamType && a.customExamTypeId
                    ? `${EXAM_TYPE_PREFIX}${a.customExamTypeId}`
                    : `${LEGACY_PREFIX}${a.legacyExamType || a.name}`;
                return (
                  <div
                    key={a.id}
                    className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3 transition ${
                      a.includeInReportCard
                        ? 'border-l-4 !border-l-[#0E6A33] dark:!border-l-emerald-500'
                        : 'opacity-75 !bg-slate-50/90 dark:!bg-slate-900/50 !border-dashed !border-slate-300 dark:!border-slate-700'
                    }`}
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{a.name}</h4>
                        <SchoolBadge
                          label={a.isCustomExamType ? 'Custom Exam Type' : 'Standard Exam Type'}
                          tone={a.isCustomExamType ? 'indigo' : 'cyan'}
                        />
                        <SchoolBadge label={`${a.maxMarks} marks`} tone="slate" />
                        <SchoolBadge
                          label={a.includeInFinal ? 'In Final' : 'Excluded'}
                          tone={a.includeInFinal ? 'emerald' : 'amber'}
                        />
                        <SchoolBadge
                          label={a.includeInReportCard ? 'On Report Card' : 'Hidden from Report'}
                          tone={a.includeInReportCard ? 'blue' : 'slate'}
                        />
                        <SchoolBadge
                          label={`${stats.count} mark${stats.count === 1 ? '' : 's'}${stats.avgPercent !== null ? ` · Avg ${stats.avgPercent}%` : ''}`}
                          tone="emerald"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {a.academicYear || activeYearLabel} · {a.termName} · Class: {selectedClassLabel} · Subject:{' '}
                        {assessSubjectFilter === 'all' ? 'All Subjects' : assessSubjectFilter}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAssessmentKey(entryTargetKey);
                          setAssessExamFilter(entryTargetKey);
                          if (assessSubjectFilter !== 'all') setSelectedSubject(assessSubjectFilter);
                          setTab('entry');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-100 cursor-pointer"
                        title="Edit or add marks for this exam type in Enter Marks"
                      >
                        Enter Marks
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('reports')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        title="View these results on Reports & Cards"
                      >
                        Reports
                      </button>
                      {adminPerms.edit && (
                        <button
                          type="button"
                          aria-pressed={Boolean(a.includeInReportCard)}
                          onClick={() => handleToggleIncludeInReportCard(a)}
                          className={`p-2 rounded-lg transition cursor-pointer ${
                            a.includeInReportCard
                              ? 'bg-[#0E6A33] text-white shadow-xs hover:bg-[#0B5529]'
                              : 'bg-slate-700 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs hover:bg-slate-600 dark:hover:bg-slate-300'
                          }`}
                          title={
                            a.includeInReportCard
                              ? 'Shown on report cards — click to hide'
                              : 'Hidden from report cards — click to show'
                          }
                        >
                          {a.includeInReportCard ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Examination Types Section (Standard Preserved + Custom CRUD) */}
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ClipboardList className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
                  <span>Examination Types</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Connected with Enter Marks and Reports. Toggle visibility to control which examination types appear on learner report cards.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {assessExamFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setAssessExamFilter('all')}
                    className={schoolSecondaryBtnCls}
                  >
                    Show All Types
                  </button>
                )}
                {(adminPerms.add || adminPerms.edit) && (
                  <button type="button" onClick={openCreateExamType} className={schoolPrimaryBtnCls}>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Exam Type</span>
                  </button>
                )}
              </div>
            </div>

            {filteredLegacyExamTypes.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                  Standard Examination Types
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLegacyExamTypes.map((stdType) => {
                    const isOnReport = resolveLegacyReportFlag(stdType);
                    const stats = getFilteredMarkStats({
                      id: `${LEGACY_PREFIX}${stdType.toLowerCase()}`,
                      name: stdType,
                      category: stdType,
                      academicYear: selectedYear === 'all' ? defaultTermYear : selectedYear,
                      termId: effectiveTermId,
                      termName: effectiveTermName,
                      allClasses: true,
                      classIds: [],
                      classNames: [],
                      allSubjects: true,
                      subjectNames: [],
                      maxMarks: 100,
                      assessmentDate: '',
                      contributionPercent: 0,
                      includeInFinal: stdType.toLowerCase() !== 'diagnostic',
                      includeInReportCard: isOnReport,
                      isDiagnostic: stdType.toLowerCase() === 'diagnostic',
                      isLegacyVirtual: true,
                      legacyExamType: stdType,
                    });
                    return (
                      <div
                        key={stdType}
                        className={`py-2 px-2 -mx-2 rounded-xl flex flex-wrap items-center justify-between gap-2 transition ${
                          isOnReport
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/15'
                            : 'opacity-70 bg-slate-50/70 dark:bg-slate-800/30'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white">{stdType}</span>
                          <SchoolBadge label="100m" tone="cyan" />
                          <SchoolBadge
                            label={isOnReport ? 'On Report' : 'Hidden'}
                            tone={isOnReport ? 'blue' : 'slate'}
                          />
                          {stats.count > 0 && (
                            <SchoolBadge
                              label={`${stats.count} mark${stats.count === 1 ? '' : 's'}`}
                              tone="emerald"
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const key = `${LEGACY_PREFIX}${stdType}`;
                              setSelectedAssessmentKey(key);
                              setAssessExamFilter(key);
                              if (assessSubjectFilter !== 'all') setSelectedSubject(assessSubjectFilter);
                              setTab('entry');
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10.5px] font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            Select
                          </button>
                          {adminPerms.edit && (
                            <button
                              type="button"
                              aria-pressed={isOnReport}
                              onClick={() => handleToggleLegacyExamReportCard(stdType)}
                              className={`p-2 rounded-lg transition cursor-pointer ${
                                isOnReport
                                  ? 'bg-[#0E6A33] text-white shadow-xs hover:bg-[#0B5529]'
                                  : 'bg-slate-700 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs hover:bg-slate-600 dark:hover:bg-slate-300'
                              }`}
                              title={isOnReport ? 'Shown on report cards — click to hide' : 'Hidden from report cards — click to show'}
                            >
                              {isOnReport ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                Custom Examination Types ({filteredCustomExamTypes.length}
                {filteredCustomExamTypes.length !== customExamTypes.length ? ` of ${customExamTypes.length}` : ''})
              </p>
              {filteredCustomExamTypes.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-2">
                  {customExamTypes.length === 0
                    ? 'No custom examination types yet. Add Mock Examination, Weekly Test, Monthly Test, or Pre-Mock Examination above.'
                    : 'No custom examination types match the active Class, Exam Type, or Subject filters.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredCustomExamTypes.map((et) => (
                    <div
                      key={et.id}
                      className={`py-2.5 px-2 -mx-2 rounded-xl flex flex-col sm:flex-row sm:items-center gap-2.5 transition ${
                        et.includeInReportCard
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/15'
                          : 'opacity-70 bg-slate-50/70 dark:bg-slate-800/30'
                      }`}
                    >
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white">{et.name}</span>
                          <SchoolBadge label={`Max ${et.maxMarks}`} tone="slate" />
                          <SchoolBadge label={et.isActive ? 'Active' : 'Inactive'} tone={et.isActive ? 'emerald' : 'rose'} />
                          <SchoolBadge
                            label={et.includeInFinal ? 'In Final' : 'Excluded'}
                            tone={et.includeInFinal ? 'blue' : 'amber'}
                          />
                          <SchoolBadge
                            label={et.includeInReportCard ? 'On Report' : 'Hidden'}
                            tone={et.includeInReportCard ? 'indigo' : 'slate'}
                          />
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                          Classes: {et.allClasses ? 'All Classes' : et.classNames.join(', ') || 'Selected'} · Subjects:{' '}
                          {et.allSubjects ? 'All Subjects' : et.subjectNames.join(', ') || 'Selected'}
                        </p>
                        {et.notes && <p className="text-[10.5px] text-slate-400 italic">{et.notes}</p>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {et.isActive && (
                          <button
                            type="button"
                            onClick={() => {
                              const key = `${EXAM_TYPE_PREFIX}${et.id}`;
                              setSelectedAssessmentKey(key);
                              setAssessExamFilter(key);
                              if (assessSubjectFilter !== 'all') setSelectedSubject(assessSubjectFilter);
                              setTab('entry');
                            }}
                            className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 text-[10.5px] font-bold hover:bg-emerald-100 cursor-pointer"
                            title="Open this exam type in Enter Marks"
                          >
                            Enter Marks
                          </button>
                        )}
                        {adminPerms.edit && (
                          <>
                            <button
                              type="button"
                              aria-pressed={Boolean(et.includeInReportCard)}
                              onClick={() => handleToggleCustomExamTypeReportCard(et)}
                              className={`p-2 rounded-lg transition cursor-pointer ${
                                et.includeInReportCard
                                  ? 'bg-[#0E6A33] text-white shadow-xs hover:bg-[#0B5529]'
                                  : 'bg-slate-700 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs hover:bg-slate-600 dark:hover:bg-slate-300'
                              }`}
                              title={
                                et.includeInReportCard
                                  ? 'Shown on report cards — click to hide'
                                  : 'Hidden from report cards — click to show'
                              }
                            >
                              {et.includeInReportCard ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleExamTypeActive(et)}
                              className={`p-2 rounded-lg transition cursor-pointer ${
                                et.isActive
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                              title={et.isActive ? 'Deactivate exam type (keeps past marks)' : 'Reactivate exam type'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditExamType(et)}
                              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                              title="Edit / Rename Exam Type"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {adminPerms.delete && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                id: et.id,
                                label: `exam type "${et.name}"`,
                                title: 'Delete Custom Exam Type?',
                              })
                            }
                            className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                            title="Delete Custom Exam Type"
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
          </div>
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
                    {selectedClassLabel} · {selectedConsolidatedExamLabel} ·{' '}
                    {isAllSubjectsView ? 'All Subjects' : consolidatedSubject}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {activeYearLabel} · {filterTermName} ·{' '}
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
                          <th className="text-center px-2 py-2">Avg Mark</th>
                        </>
                      ) : (
                        <th className="text-center px-2 py-2">Final Mark</th>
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
                                <td key={sr.subject} className="px-2 py-2 text-center font-semibold whitespace-nowrap">
                                  {sr.finalPercent !== null ? formatFinalMark(sr) : '—'}
                                </td>
                              ))
                            : consolidatedAssessments.map((a) => {
                                const cell = singleRes?.byAssessment[a.id];
                                const isTopic03 =
                                  isCbcScale(row.scale) &&
                                  (a.scoringMode === 'ncdc_0_3' || a.maxMarks === 3);
                                return (
                                  <td
                                    key={a.id}
                                    title={cell && isTopic03 ? resolveNcdcIdentifier(cell.rawScore).descriptor : undefined}
                                    className={`px-2 py-2 text-center font-semibold ${
                                      a.isDiagnostic ? 'text-amber-700 dark:text-amber-300' : ''
                                    }`}
                                  >
                                    {cell ? (
                                      <span>
                                        {formatCleanNumber(cell.rawScore)}
                                        <span className="text-[10px] text-slate-400">/{formatCleanNumber(cell.maxMarks)}</span>
                                        {isTopic03 && (
                                          <span className="block text-[9px] text-emerald-700 dark:text-emerald-400 font-bold">
                                            {resolveNcdcIdentifier(cell.rawScore).shortLabel}
                                          </span>
                                        )}
                                      </span>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                );
                              })}
                          {isAllSubjectsView ? (
                            <>
                              <td className="px-2 py-2 text-center font-black">{formatCleanNumber(row.total)}</td>
                              <td className="px-2 py-2 text-center font-black whitespace-nowrap">
                                {formatRawMark(row.average, 100)}
                              </td>
                            </>
                          ) : (
                            <td className="px-2 py-2 text-center font-black whitespace-nowrap">
                              {singleRes && singleRes.finalPercent !== null ? (
                                <>
                                  <span>{formatFinalMark(singleRes)}</span>
                                  {isCbcScale(row.scale) && singleRes.topicScore03Avg !== null && (
                                    <span className="block text-[9.5px] font-bold text-emerald-700 dark:text-emerald-400">
                                      Topics: {singleRes.topicScore03Avg.toFixed(1)}/3
                                    </span>
                                  )}
                                </>
                              ) : (
                                '—'
                              )}
                            </td>
                          )}
                          <td className="px-2 py-2 text-center">
                            {isAllSubjectsView ? (
                              row.overallGrade ? (
                                <SchoolBadge
                                  label={
                                    row.scale.numericOnly
                                      ? row.overallGrade.remark
                                      : isCbcScale(row.scale)
                                      ? `${row.overallGrade.grade} · ${row.overallGrade.remark}`
                                      : row.overallGrade.grade
                                  }
                                  tone={scoreTone(row.average)}
                                />
                              ) : (
                                '—'
                              )
                            ) : singleRes?.grade ? (
                              <SchoolBadge
                                label={
                                  row.scale.numericOnly
                                    ? singleRes.grade.remark
                                    : isCbcScale(row.scale)
                                    ? `${singleRes.grade.grade} · ${singleRes.grade.remark}`
                                    : singleRes.grade.grade
                                }
                                tone={scoreTone(singleRes.finalPercent || 0)}
                              />
                            ) : (
                              '—'
                            )}
                          </td>
                          {showConsolidatedPts && (
                            <td className="px-2 py-2 text-center font-bold text-slate-600 dark:text-slate-300">
                              {!scaleUsesPoints(row.scale)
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
          {reportMode !== 'consolidated' && (filteredReportCardAssessments.length > 0 || termCustomAssessments.length > 0 || assessExamFilter !== 'all') && (
            <div className={`${schoolCardCls} flex flex-wrap items-center justify-between gap-2`}>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {assessExamFilter !== 'all' ? (
                  <>
                    Exam type filter: <strong>{selectedConsolidatedExamLabel}</strong> ·{' '}
                    <strong>{filteredReportCardAssessments.length}</strong> matching item
                    {filteredReportCardAssessments.length === 1 ? '' : 's'} in <strong>{selectedClassLabel}</strong> ({filterTermName} · {activeYearLabel}).
                  </>
                ) : filteredReportCardAssessments.length > 0 ? (
                  <>
                    <strong>{filteredReportCardAssessments.length}</strong> exam / assessment item
                    {filteredReportCardAssessments.length === 1 ? '' : 's'} shown on report cards in{' '}
                    <strong>{selectedClassLabel}</strong> ({filterTermName} · {activeYearLabel}).
                  </>
                ) : (
                  <>
                    Assessment breakdown hidden on report cards for <strong>{selectedClassLabel}</strong> ({filterTermName} · {activeYearLabel}).
                  </>
                )}
              </p>
              <div className="flex items-center gap-2">
                {assessExamFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleSelectAssessExamFilter('all')}
                    className={schoolSecondaryBtnCls}
                  >
                    <span>Show All</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab('assessments')}
                  className={schoolSecondaryBtnCls}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Filter on Assessments</span>
                </button>
              </div>
            </div>
          )}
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
              const isCbc = isCbcScale(row.scale);
              const usesPoints = scaleUsesPoints(row.scale);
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
                          label={
                            isNursery
                              ? row.overallGrade.remark
                              : isCbc
                              ? `${row.overallGrade.grade} · ${row.overallGrade.remark}`
                              : row.overallGrade.grade
                          }
                          tone={scoreTone(row.average)}
                        />
                      )}
                    </div>
                    {scoredCount > 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {scoredCount} subject{scoredCount === 1 ? '' : 's'} · Total:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">{formatCleanNumber(row.total)}</strong> · Avg:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">{formatRawMark(row.average, 100)}</strong>
                        {usesPoints ? (
                          <>
                            {' '}
                            · Points: <strong>{row.totalPoints}</strong>
                          </>
                        ) : isCbc && row.overallGrade ? (
                          <>
                            {' '}
                            · Achievement: <strong>{row.overallGrade.remark}</strong>
                          </>
                        ) : null}
                        {row.comment && <span className="ml-1.5 text-emerald-600 dark:text-emerald-400 font-bold">· Comments added</span>}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-400">
                        No marks recorded for {filterTermName} ({activeYearLabel}).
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
          {/* Education level & per-class scope selector */}
          <div className="flex flex-wrap items-center gap-1.5">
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

            {classes.length > 0 && (
              <select
                value={scaleScope.startsWith('class:') ? scaleScope : ''}
                onChange={(e) => {
                  if (e.target.value) setScaleScope(e.target.value as ScaleScopeKey);
                }}
                aria-label="Configure grading scale for a specific class"
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  scaleScope.startsWith('class:')
                    ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                <option value="">Configure Specific Class...</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={`class:${cls.id}`} className="text-slate-900 bg-white">
                    Class: {normalizeClassName(cls)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Active scale panel */}
          {(() => {
            const scopeCbc = isCbcScale(currentScopeScale);
            const scopeUsesPts = scaleUsesPoints(currentScopeScale);
            const classOverrideId = scaleScope.startsWith('class:') ? scaleScope.slice(6) : null;
            return (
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
                      {scopeCbc && (
                        <SchoolBadge label="Competency-Based · No Points / Aggregates" tone="emerald" />
                      )}
                      {!scopeScaleRecord && scaleScope !== 'default' && (
                        <SchoolBadge
                          label={
                            classOverrideId
                              ? 'Inherits Education Level'
                              : scaleScope === 'nursery'
                              ? 'Built-in Default'
                              : 'Inherits Global Default'
                          }
                          tone="slate"
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Changes here apply only to <strong>{getScopeDisplayLabel(scaleScope)}</strong>.
                      Historical marks keep their saved grades &amp; remarks.
                    </p>
                  </div>
                  {adminPerms.edit &&
                    (() => {
                      const normalizeBands = (bands: GradeBand[]) =>
                        [...bands]
                          .sort((a, b) => b.minScore - a.minScore || b.maxScore - a.maxScore)
                          .map((b) => ({
                            grade: String(b.grade || '').trim(),
                            minScore: Number(b.minScore) || 0,
                            maxScore: Number(b.maxScore) || 0,
                            points: Number(b.points) || 0,
                            remark: String(b.remark || '').trim(),
                            descriptor: String(b.descriptor || '').trim(),
                          }));
                      const currentBandsKey = JSON.stringify(normalizeBands(currentScopeScale.bands));
                      const activePreset = SCALE_PRESETS.find(
                        (preset) =>
                          (preset.name === currentScopeScale.name ||
                            (preset.key === 'nursery' && /^nursery(\s*\(0[–-]100\))?$/i.test(currentScopeScale.name))) &&
                          Boolean(preset.numericOnly) === Boolean(currentScopeScale.numericOnly) &&
                          Boolean(preset.hidePoints) === Boolean(currentScopeScale.hidePoints) &&
                          JSON.stringify(normalizeBands(preset.bands)) === currentBandsKey
                      );
                      const isCustomScaleActive = !activePreset;
                      return (
                        <div className="flex flex-wrap gap-1.5">
                          {SCALE_PRESETS.map((preset) => {
                            const isActive = activePreset?.key === preset.key;
                            return (
                              <button
                                key={preset.key}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() =>
                                  applyPresetToScope(
                                    preset.name,
                                    preset.bands,
                                    preset.numericOnly,
                                    preset.hidePoints,
                                    preset.scaleKind
                                  )
                                }
                                className={isActive ? schoolPrimaryBtnCls : schoolSecondaryBtnCls}
                              >
                                {preset.shortLabel}
                              </button>
                            );
                          })}
                          {classOverrideId && scopeScaleRecord && (
                            <button
                              type="button"
                              onClick={() =>
                                clearClassScaleOverride(classOverrideId, scopedClassObj?.title || 'Class')
                              }
                              className={schoolSecondaryBtnCls}
                            >
                              Use Level Default
                            </button>
                          )}
                          <button
                            type="button"
                            aria-pressed={isCustomScaleActive}
                            onClick={() => openCustomScaleModal()}
                            className={isCustomScaleActive ? schoolPrimaryBtnCls : schoolSecondaryBtnCls}
                          >
                            <Settings2 className="w-3.5 h-3.5" />
                            <span>Customize</span>
                          </button>
                        </div>
                      );
                    })()}
                </div>

                {scaleScope === 'default' && (() => {
                  const overrideRecs = scaleRecords.filter(
                    (r) =>
                      Boolean(r.schoolMeta?.classId) ||
                      (r.schoolMeta?.educationLevel && r.schoolMeta.educationLevel !== 'default')
                  );
                  if (overrideRecs.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-900 dark:text-amber-200">
                      <span>
                        <strong>{overrideRecs.length}</strong> level or class override
                        {overrideRecs.length === 1 ? '' : 's'} currently override this global scale.
                      </span>
                      {adminPerms.edit && (
                        <button
                          type="button"
                          onClick={() => {
                            for (const rec of overrideRecs) {
                              deleteSchoolRecord(rec.id, {
                                module: 'Marks & Grading',
                                action: 'deleted',
                                summary: `Cleared override scale "${rec.title}" to use Global Default "${currentScopeScale.name}"`,
                              });
                            }
                            showToast(`All classes now use ${currentScopeScale.name}.`);
                            reload();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10.5px] font-extrabold transition cursor-pointer shrink-0"
                        >
                          Apply {currentScopeScale.name} to All
                        </button>
                      )}
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {currentScopeScale.bands.map((b, idx) => (
                    <div
                      key={`${b.grade}-${b.minScore}-${idx}`}
                      className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {!currentScopeScale.numericOnly && (
                            <span className="font-black text-[#0E6A33] dark:text-emerald-400 w-8">{b.grade}</span>
                          )}
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            {b.minScore}–{b.maxScore}
                            {currentScopeScale.numericOnly ? '' : '%'}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 text-right">
                          {!scopeUsesPts ? b.remark : `${b.points} pt · ${b.remark}`}
                        </div>
                      </div>
                      {b.descriptor && (
                        <p className="text-[10.5px] leading-snug text-slate-500 dark:text-slate-400">
                          {b.descriptor}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Class Level & Per-Class Scale Mapping */}
          {classes.length > 0 && (
            <div className={`${schoolCardCls} space-y-2.5`}>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
                  <span>Class Education Level &amp; Grading Scale Mapping</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Assign Nursery, Primary, or Secondary to each class, and optionally choose a dedicated grading scale per class (e.g. Uganda CBC A–E or Uganda D1–F9).
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {classes.map((cls) => {
                  const detected = inferEducationLevel(cls.title, weighting.classLevelOverrides, cls.id);
                  const levelScale = resolveScaleForLevel(detected, scaleRecords);
                  const classOverrideRec = scaleRecords.find(
                    (r) => r.schoolMeta?.classId === cls.id || r.schoolMeta?.educationLevel === `class:${cls.id}`
                  );
                  const matchedPreset = classOverrideRec
                    ? SCALE_PRESETS.find(
                        (p) =>
                          p.name === classOverrideRec.title ||
                          (p.key === 'nursery' && /^nursery(\s*\(0[–-]100\))?$/i.test(classOverrideRec.title || ''))
                      )?.key || 'custom'
                    : 'inherit';

                  return (
                    <div
                      key={cls.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60"
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate block">
                          {normalizeClassName(cls)}
                        </span>
                        <span className="text-[10.5px] text-slate-500 block">
                          Active Scale: {classOverrideRec ? classOverrideRec.title : `${levelScale.name} (from ${levelShortLabel(detected)})`}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <select
                          disabled={!adminPerms.edit}
                          value={detected}
                          aria-label={`Education level for ${normalizeClassName(cls)}`}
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

                        <select
                          disabled={!adminPerms.edit}
                          value={matchedPreset}
                          aria-label={`Grading scale for ${normalizeClassName(cls)}`}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'inherit') {
                              clearClassScaleOverride(cls.id, cls.title);
                              return;
                            }
                            if (val === 'custom') {
                              openCustomScaleModal(`class:${cls.id}`);
                              return;
                            }
                            const preset = SCALE_PRESETS.find((p) => p.key === val);
                            if (preset) {
                              applyPresetToExplicitScope(
                                `class:${cls.id}`,
                                preset.name,
                                preset.bands,
                                preset.numericOnly,
                                preset.hidePoints,
                                preset.scaleKind
                              );
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100"
                        >
                          <option value="inherit">Inherit ({levelScale.name})</option>
                          {SCALE_PRESETS.map((p) => (
                            <option key={p.key} value={p.key}>
                              {p.name}
                            </option>
                          ))}
                          {matchedPreset === 'custom' && classOverrideRec && (
                            <option value="custom">{classOverrideRec.title} (Custom)</option>
                          )}
                        </select>

                        {adminPerms.edit && (
                          <button
                            type="button"
                            onClick={() => openCustomScaleModal(`class:${cls.id}`)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-emerald-400 cursor-pointer"
                            title={`Customize grading scale for ${normalizeClassName(cls)}`}
                          >
                            <Settings2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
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
                  if (cat === 'Topic / Unit (AoI 0–3)') {
                    setAssessScoringMode('ncdc_0_3');
                    setAssessMaxMarks('3');
                  } else if (cat === 'Observation') {
                    setAssessEvidenceType('Observation');
                  } else if (cat === 'Conversation / Oral') {
                    setAssessEvidenceType('Conversation');
                  } else if (cat === 'Product / Portfolio') {
                    setAssessEvidenceType('Product');
                  }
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
                {(assessModalHasCbc ||
                (CBC_EXTRA_ASSESSMENT_CATEGORIES as readonly string[]).includes(assessCategory)
                  ? ASSESSMENT_CATEGORIES
                  : STANDARD_ASSESSMENT_CATEGORIES
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(assessModalHasCbc ||
            assessScoringMode === 'ncdc_0_3' ||
            Boolean(assessEvidenceType) ||
            Boolean(assessSubjectTopic) ||
            Boolean(assessTopicCompetency) ||
            assessLearningOutcomes.length > 0) && (
            <div className="rounded-xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-black uppercase tracking-wide text-[#0E6A33] dark:text-emerald-400">
                  Uganda CBC Competency Details
                </span>
                <span className="text-[10px] text-slate-500">Shown only when Uganda CBC (A–E) is active</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className={schoolLabelCls}>Scoring Mode</label>
                  <select
                    value={assessScoringMode}
                    onChange={(e) => {
                      const mode = e.target.value as AssessmentScoringMode;
                      setAssessScoringMode(mode);
                      if (mode === 'ncdc_0_3') setAssessMaxMarks('3');
                      else if (assessMaxMarks === '3') setAssessMaxMarks('100');
                    }}
                    className={schoolInputCls}
                  >
                    <option value="marks">Standard Marks (0–Max)</option>
                    <option value="ncdc_0_3">NCDC Topic Competency Identifier (0–3)</option>
                  </select>
                </div>
                <div>
                  <label className={schoolLabelCls}>Evidence Approach</label>
                  <select
                    value={assessEvidenceType}
                    onChange={(e) => setAssessEvidenceType(e.target.value)}
                    className={schoolInputCls}
                  >
                    <option value="">General / Mixed</option>
                    {TRIANGULATION_EVIDENCE_TYPES.filter(Boolean).map((ev) => (
                      <option key={ev} value={ev}>
                        {ev}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {assessScoringMode === 'ncdc_0_3' && (
                <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-emerald-200/70 dark:border-emerald-800/60 px-2.5 py-1.5 text-[10px] text-emerald-900 dark:text-emerald-200 flex flex-wrap gap-x-3 gap-y-0.5">
                  {NCDC_TOPIC_IDENTIFIERS.map((b) => (
                    <span key={b.score}>
                      <strong>{b.score}</strong> = {b.label}
                    </span>
                  ))}
                </div>
              )}

              <div>
                <label className={schoolLabelCls}>Subject Topic (optional)</label>
                <input
                  type="text"
                  value={assessSubjectTopic}
                  onChange={(e) => setAssessSubjectTopic(e.target.value)}
                  placeholder="e.g. Nature of Light & Reflection at Plane Surfaces"
                  className={schoolInputCls}
                />
              </div>

              <div>
                <label className={schoolLabelCls}>Topic Competency (separate from Category)</label>
                <textarea
                  rows={2}
                  value={assessTopicCompetency}
                  onChange={(e) => setAssessTopicCompetency(e.target.value)}
                  placeholder="e.g. The learner should investigate how objects emit or reflect light and apply reflection in everyday life."
                  className={schoolInputCls}
                />
              </div>

              <div className="space-y-1.5">
                <label className={schoolLabelCls}>Learning Outcomes (syllabus criteria)</label>
                {assessLearningOutcomes.length > 0 && (
                  <div className="space-y-1">
                    {assessLearningOutcomes.map((lo, idx) => (
                      <div
                        key={`${idx}-${lo}`}
                        className="flex items-start justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="flex-1">{lo}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setAssessLearningOutcomes((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-rose-500 hover:text-rose-700 font-bold text-[10px] shrink-0 cursor-pointer"
                          title="Remove learning outcome"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={assessNewOutcome}
                    onChange={(e) => setAssessNewOutcome(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const trimmed = assessNewOutcome.trim();
                        if (trimmed && !assessLearningOutcomes.includes(trimmed)) {
                          setAssessLearningOutcomes((prev) => [...prev, trimmed]);
                          setAssessNewOutcome('');
                        }
                      }
                    }}
                    placeholder="Add a syllabus learning outcome (e.g. Understand how shadows are formed)"
                    className={`${schoolInputCls} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = assessNewOutcome.trim();
                      if (!trimmed) return;
                      if (!assessLearningOutcomes.includes(trimmed)) {
                        setAssessLearningOutcomes((prev) => [...prev, trimmed]);
                      }
                      setAssessNewOutcome('');
                    }}
                    className={schoolSecondaryBtnCls}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Academic Year (Calendar)</label>
              <CalendarYearPicker
                value={assessYear || defaultTermYear}
                onChange={(yr) => setAssessYear(yr)}
                termCountsByYear={yearItemCounts}
                countLabelSingular="item"
                countLabelPlural="items"
                title="Assessment Academic Year"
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
                disabled={assessScoringMode === 'ncdc_0_3'}
                value={assessScoringMode === 'ncdc_0_3' ? '3' : assessMaxMarks}
                onChange={(e) => setAssessMaxMarks(e.target.value)}
                className={`${schoolInputCls} disabled:opacity-60`}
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

          {/* Diagnostic, Final Calculation & Report Card Display toggles (strictly independent) */}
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
                Include in Final Term Calculations
              </span>
            </label>
            <div className="border-t border-slate-200/80 dark:border-slate-700 pt-2">
              <label className="flex items-start gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assessIncludeInReportCard}
                  onChange={(e) => setAssessIncludeInReportCard(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-blue-700 dark:text-blue-300">Include in Report Card</span>
                  <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Display only — does not affect final subject average, weights, grade, or class position.
                  </span>
                </span>
              </label>
            </div>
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
            <button
              type="button"
              disabled={isSavingAssessment}
              onClick={() => setAssessModalOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1 disabled:opacity-50`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingAssessment}
              className={`${schoolPrimaryBtnCls} flex-1 disabled:opacity-60`}
            >
              {isSavingAssessment
                ? 'Saving to Cloudflare...'
                : editingAssessId
                ? 'Update Assessment'
                : 'Create Assessment'}
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Structured Custom Grading Scale Modal */}
      <SchoolModal
        open={scaleModalOpen}
        title="Customize Grading Scale"
        subtitle={`Editing: ${getScopeDisplayLabel(scaleScope)}`}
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

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={scaleDraftNumericOnly}
                onChange={(e) => setScaleDraftNumericOnly(e.target.checked)}
              />
              <span>Numeric-only mode (no letter grades required — e.g. Nursery 0–100)</span>
            </label>
            {!scaleDraftNumericOnly && (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={scaleDraftHidePoints}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setScaleDraftHidePoints(checked);
                    if (checked) setScaleDraftKind('cbc');
                    else setScaleDraftKind('standard');
                  }}
                />
                <span>Competency-based / omit points &amp; aggregates (e.g. Uganda CBC A–E)</span>
              </label>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className={schoolLabelCls}>Grade / Score Bands</span>
              <button
                type="button"
                onClick={() =>
                  setScaleDraftBands((prev) => [
                    ...prev,
                    { grade: 'New', minScore: 0, maxScore: 49, points: 0, remark: '', descriptor: '' },
                  ])
                }
                className="text-[11px] font-extrabold text-[#0E6A33] dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Band</span>
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
              {scaleDraftBands.map((b, idx) => (
                <div key={idx} className="space-y-1 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40">
                  <div className="grid grid-cols-12 gap-1.5 items-center">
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
                    {!scaleDraftHidePoints && !scaleDraftNumericOnly ? (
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
                    ) : null}
                    <input
                      type="text"
                      value={b.remark}
                      onChange={(e) =>
                        setScaleDraftBands((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, remark: e.target.value } : row))
                        )
                      }
                      placeholder={scaleDraftHidePoints ? 'Achievement level' : 'Remark'}
                      className={`${schoolInputCls} ${
                        !scaleDraftHidePoints && !scaleDraftNumericOnly ? 'col-span-4' : 'col-span-5'
                      } px-2 py-1.5 text-[11px]`}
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
                  {(scaleDraftHidePoints || Boolean(b.descriptor)) && !scaleDraftNumericOnly && (
                    <input
                      type="text"
                      value={b.descriptor || ''}
                      onChange={(e) =>
                        setScaleDraftBands((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, descriptor: e.target.value } : row))
                        )
                      }
                      placeholder="Achievement description (optional)"
                      className={`${schoolInputCls} px-2 py-1 text-[10.5px]`}
                    />
                  )}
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={schoolLabelCls}>
                  {isCbcScale(commentRow.scale)
                    ? 'NCDC Generic Skills & Developmental Competencies'
                    : 'Developmental Competencies & Skills'}
                </span>
                {isCbcScale(commentRow.scale) && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraftCompetencies((prev) => {
                        const existingMap = new Map(prev.map((c) => [c.area.trim().toLowerCase(), c]));
                        const ncdcRows = DEFAULT_CBC_GENERIC_SKILLS.map(
                          (area) =>
                            existingMap.get(area.toLowerCase()) || {
                              area,
                              rating: '' as CompetencyRating | '',
                              comment: '',
                            }
                        );
                        const extras = prev.filter(
                          (c) => !DEFAULT_CBC_GENERIC_SKILLS.some((g) => g.toLowerCase() === c.area.trim().toLowerCase())
                        );
                        return [...ncdcRows, ...extras];
                      })
                    }
                    className="text-[11px] font-extrabold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Load 5 NCDC Generic Skills
                  </button>
                )}
              </div>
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
      {(() => {
        const reportIsNursery = Boolean(reportRow?.scale.numericOnly);
        const reportIsCbc = Boolean(reportRow && isCbcScale(reportRow.scale));
        const reportUsesPoints = Boolean(reportRow && scaleUsesPoints(reportRow.scale));
        const reportScoredSubjects = reportRow
          ? reportRow.subjectResults.filter((sr) => sr.finalPercent !== null)
          : [];
        const reportExamCols = reportRow
          ? getReportExamColumns(reportRow, filteredReportAssessments)
          : [];
        const reportShowExamCols = reportExamCols.length >= 2;
        const reportGrandTotalsRaw =
          reportRow && reportShowExamCols
            ? computeReportGrandTotals(reportScoredSubjects, reportExamCols)
            : null;
        const reportGrandTotals =
          reportGrandTotalsRaw && reportGrandTotalsRaw.maxTotal > 0 ? reportGrandTotalsRaw : null;
        const reportAnyLinkedAssess =
          !reportShowExamCols && reportScoredSubjects.some((sr) => sr.linkedAssessmentCount > 0);
        const reportAnyTopic03 =
          reportIsCbc && reportScoredSubjects.some((sr) => sr.topicScore03Avg !== null);
        return (
          <SchoolModal
            open={Boolean(reportRow)}
            title={
              reportIsNursery
                ? 'Progress Report'
                : reportIsCbc
                ? 'Competency-Based Learner Report Card'
                : 'Academic Report Card'
            }
            subtitle={reportRow ? `${reportRow.student.title} · ${filterTermName} · ${activeYearLabel}` : ''}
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
                      {reportIsNursery
                        ? 'Progress Report'
                        : reportIsCbc
                        ? 'Competency-Based Learner Report Card'
                        : 'Academic Report Card'}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {activeYearLabel} · {filterTermName}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-[11px] rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2">
                    <div><span className="text-slate-400">Learner:</span> <strong>{reportRow.student.title}</strong></div>
                    <div className="text-right"><span className="text-slate-400">Term:</span> <strong>{filterTermName}</strong></div>
                    <div><span className="text-slate-400">Class:</span> <strong>{reportRow.student.subtitle || '—'}</strong></div>
                    <div className="text-right"><span className="text-slate-400">Year:</span> <strong>{activeYearLabel}</strong></div>
                    <div><span className="text-slate-400">ID:</span> <strong>{reportRow.student.codeOrRef || '—'}</strong></div>
                    <div className="text-right">
                      <span className="text-slate-400">Position:</span>{' '}
                      <strong>
                        {reportRow.position
                          ? `${reportRow.position} of ${Math.max(totalRankedStudents, reportRow.position)}`
                          : '—'}
                      </strong>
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
                          {reportShowExamCols &&
                            reportExamCols.map((col) => (
                              <th
                                key={col.id}
                                title={col.name}
                                className="text-center px-1.5 py-1.5 whitespace-nowrap"
                              >
                                {shortExamColumnLabel(col.name)}
                              </th>
                            ))}
                          {reportAnyLinkedAssess && (
                            <th className="text-center px-2 py-1.5">Assess</th>
                          )}
                          {reportAnyTopic03 && (
                            <th className="text-center px-2 py-1.5">AoI /3</th>
                          )}
                          {reportShowExamCols && (
                            <th className="text-center px-1.5 py-1.5 whitespace-nowrap">Total</th>
                          )}
                          <th className="text-center px-2 py-1.5 whitespace-nowrap">
                            {reportShowExamCols ? 'Avg' : reportIsNursery ? 'Mark' : 'Mark'}
                          </th>
                          {!reportIsNursery && (
                            <>
                              <th className="text-center px-2 py-1.5">Grade</th>
                              {reportUsesPoints && <th className="text-center px-2 py-1.5">Pts</th>}
                            </>
                          )}
                          <th className="text-left px-2 py-1.5 rounded-r-lg">
                            {reportIsCbc ? 'Achievement & Descriptor' : 'Performance Remark'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {reportScoredSubjects.map((sr) => {
                          const subjTotals = reportShowExamCols
                            ? computeSubjectExamTotals(sr, reportExamCols)
                            : null;
                          return (
                          <tr key={sr.subject}>
                            <td className="px-2 py-1.5 font-bold align-top">
                              <span>{sr.subject}</span>
                            </td>
                            {reportShowExamCols &&
                              reportExamCols.map((col) => {
                                const cell = sr.byAssessment[col.id];
                                const val = cell
                                  ? formatPlainMarkValue(cell.rawScore, cell.maxMarks)
                                  : '—';
                                return (
                                  <td
                                    key={col.id}
                                    className="px-1.5 py-1.5 text-center text-[11px] text-slate-700 dark:text-slate-200 align-top whitespace-nowrap tabular-nums"
                                  >
                                    {val}
                                  </td>
                                );
                              })}
                            {reportAnyLinkedAssess && (
                              <td className="px-2 py-1.5 text-center text-[10.5px] text-slate-500 align-top whitespace-nowrap">
                                {sr.linkedAssessmentCount > 0
                                  ? sr.calculationMode === 'weighted'
                                    ? `${sr.linkedAssessmentCount} (${sr.weightCovered}%)`
                                    : String(sr.linkedAssessmentCount)
                                  : '—'}
                              </td>
                            )}
                            {reportAnyTopic03 && (
                              <td className="px-2 py-1.5 text-center text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400 align-top whitespace-nowrap">
                                {sr.topicScore03Avg !== null ? sr.topicScore03Avg.toFixed(1) : '—'}
                              </td>
                            )}
                            {reportShowExamCols && (
                              <td className="px-1.5 py-1.5 text-center font-bold text-[#0E6A33] dark:text-emerald-400 align-top whitespace-nowrap tabular-nums">
                                {subjTotals?.hasAny ? formatCleanNumber(subjTotals.total) : '—'}
                              </td>
                            )}
                            <td className="px-2 py-1.5 text-center font-bold align-top whitespace-nowrap tabular-nums">
                              {sr.finalPercent !== null
                                ? formatPlainMarkValue(
                                    sr.displayRawScore ?? sr.finalPercent,
                                    sr.displayMaxMarks
                                  )
                                : formatFinalMark(sr)}
                            </td>
                            {!reportIsNursery && (
                              <>
                                <td className="px-2 py-1.5 text-center font-black align-top">{sr.grade?.grade || '—'}</td>
                                {reportUsesPoints && (
                                  <td className="px-2 py-1.5 text-center align-top">{sr.grade?.points ?? 0}</td>
                                )}
                              </>
                            )}
                            <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300 align-top">
                              <span className={reportIsCbc ? 'font-bold text-slate-800 dark:text-slate-100' : ''}>
                                {sr.grade?.remark || '—'}
                              </span>
                              {reportIsCbc && sr.grade?.descriptor && (
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                  {sr.grade.descriptor}
                                </span>
                              )}
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-3 gap-2 py-2 px-2 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 text-center text-[11px]">
                    <div>
                      <span className="block text-[9.5px] uppercase text-slate-400">Total</span>
                      <strong className="text-sm">
                        {reportGrandTotals
                          ? `${formatCleanNumber(reportGrandTotals.total)} / ${formatCleanNumber(reportGrandTotals.maxTotal)}`
                          : `${formatCleanNumber(reportRow.total)} / ${reportRow.maxTotal}`}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9.5px] uppercase text-slate-400">Average</span>
                      <strong className="text-sm">
                        {reportIsNursery
                          ? formatCleanNumber(reportRow.average)
                          : `${formatCleanNumber(reportRow.average)}%`}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9.5px] uppercase text-slate-400">
                        {reportIsCbc ? 'Overall Achievement' : 'Overall'}
                      </span>
                      <strong className="text-sm text-[#0E6A33] dark:text-emerald-400">
                        {reportIsNursery
                          ? reportRow.overallGrade?.remark || '—'
                          : !reportUsesPoints
                          ? `${reportRow.overallGrade?.grade || '—'} · ${reportRow.overallGrade?.remark || '—'}`
                          : `${reportRow.overallGrade?.grade || '—'} (${reportRow.totalPoints} pts)`}
                      </strong>
                    </div>
                  </div>

                  {/* Separate section: Assessment Breakdown (A–E/CBC scales or when user added custom assessments) */}
                  {(() => {
                    const groupedSelected = groupReportCardAssessments(
                      filterAssessmentsForReportBreakdown(
                        filteredReportCardAssessments,
                        reportRow.scale,
                        filteredReportAssessments
                      )
                    )
                      .map((period) => ({
                        ...period,
                        categories: period.categories
                          .map((cat) => ({
                            ...cat,
                            items: cat.assessments.flatMap((assess) =>
                              reportRow.subjectResults
                                .map((sr) => ({ sr, assess, cell: sr.byAssessment[assess.id] }))
                                .filter((x) => Boolean(x.cell) && Number.isFinite(x.cell?.rawScore))
                            ),
                          }))
                          .filter((cat) => cat.items.length > 0),
                      }))
                      .filter((p) => p.categories.length > 0);

                    if (groupedSelected.length === 0) return null;
                    const showPeriodHeaders = groupedSelected.length > 1;
                    return (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <h5 className="text-[10.5px] font-black uppercase text-[#0E6A33] dark:text-emerald-400">
                          Assessment Breakdown
                        </h5>
                        {groupedSelected.map((period) => (
                          <div key={period.periodKey} className="space-y-1.5">
                            {showPeriodHeaders && (
                              <div className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-[10px] font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                                {period.periodLabel}
                              </div>
                            )}
                            {period.categories.map((cat) => {
                              const distinctNames = new Set(
                                cat.items.map((x) => x.assess.name.trim().toLowerCase())
                              );
                              const showCategoryTitle =
                                distinctNames.size > 1 ||
                                !distinctNames.has(cat.category.trim().toLowerCase());
                              return (
                                <div key={cat.category} className="space-y-1">
                                  {showCategoryTitle && (
                                    <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 px-1">
                                      {cat.category}
                                    </p>
                                  )}
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-[10.5px] border-collapse">
                                      <thead>
                                        <tr className="text-slate-500 border-b border-slate-200 dark:border-slate-700">
                                          <th className="text-left px-1.5 py-1">Subject</th>
                                          <th className="text-left px-1.5 py-1">Assessment</th>
                                          <th className="text-center px-1.5 py-1">Mark</th>
                                          <th className="text-left px-1.5 py-1">
                                            {reportIsCbc ? 'Achievement' : 'Remark'}
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {cat.items.map(({ sr, assess, cell }) => {
                                          if (!cell) return null;
                                          const is03 =
                                            reportIsCbc &&
                                            (assess.scoringMode === 'ncdc_0_3' || assess.maxMarks === 3);
                                          const ncdcBand = is03 ? resolveNcdcIdentifier(cell.rawScore) : null;
                                          const cellBand = resolveGrade(cell.percent, reportRow.scale.bands);
                                          const ev = cell.evidenceTypeOverride || assess.evidenceType || '';
                                          return (
                                            <tr key={`${sr.subject}-${assess.id}`}>
                                              <td className="px-1.5 py-1 font-semibold align-top">{sr.subject}</td>
                                              <td className="px-1.5 py-1 align-top">
                                                <span className="font-semibold text-slate-800 dark:text-slate-100">
                                                  {assess.name}
                                                </span>
                                                {reportIsCbc && assess.subjectTopic && (
                                                  <span className="block text-[9.5px] text-slate-500">
                                                    Topic: {assess.subjectTopic}
                                                  </span>
                                                )}
                                                {reportIsCbc && assess.topicCompetency && (
                                                  <span className="block text-[9.5px] text-slate-500">
                                                    Competency: {assess.topicCompetency}
                                                  </span>
                                                )}
                                                {reportIsCbc &&
                                                  assess.learningOutcomes &&
                                                  assess.learningOutcomes.length > 0 && (
                                                    <span className="block text-[9.5px] text-emerald-700 dark:text-emerald-400">
                                                      Outcomes: {cell.achievedOutcomes?.length ?? 0}/
                                                      {assess.learningOutcomes.length}
                                                    </span>
                                                  )}
                                                {reportIsCbc && ev && (
                                                  <span className="block text-[9.5px] text-indigo-600 dark:text-indigo-400">
                                                    Evidence: {ev}
                                                  </span>
                                                )}
                                                {cell.teacherRemark && (
                                                  <span className="block text-[9.5px] text-slate-500 italic">
                                                    Note: {cell.teacherRemark}
                                                  </span>
                                                )}
                                              </td>
                                              <td className="px-1.5 py-1 text-center font-bold align-top whitespace-nowrap">
                                                {formatRawMark(cell.rawScore, cell.maxMarks)}
                                              </td>
                                              <td className="px-1.5 py-1 align-top text-slate-600 dark:text-slate-300">
                                                {ncdcBand
                                                  ? `${ncdcBand.score}/3 · ${ncdcBand.label}`
                                                  : reportIsNursery
                                                  ? cellBand.remark
                                                  : `${cellBand.grade} · ${cellBand.remark}`}
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  {(reportRow.comment?.competencies || []).filter((c) => c.rating || c.comment).length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                      <h5 className="text-[10.5px] font-black uppercase text-[#0E6A33] dark:text-emerald-400">
                        {reportIsCbc ? 'NCDC Generic Skills & Competencies' : 'Developmental Competencies'}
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

                  {reportIsCbc ? (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                      <p className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 text-center">
                        Grading Key · {formatReportScaleLabel(reportRow.scale)}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[9.5px] text-slate-500 dark:text-slate-400">
                        {reportRow.scale.bands.map((b, i) => (
                          <p key={`${b.grade}-${i}`} className="leading-snug">
                            <strong className="text-slate-700 dark:text-slate-200">
                              {b.grade} ({b.minScore}–{b.maxScore}%) · {b.remark}
                            </strong>
                            {b.descriptor ? `: ${b.descriptor}` : ''}
                          </p>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[9.5px] text-center text-slate-400 pt-1">
                      Scale: {formatReportScaleLabel(reportRow.scale)} ·{' '}
                      {reportRow.scale.bands
                        .map((b) =>
                          reportIsNursery
                            ? `${b.minScore}–${b.maxScore}: ${b.remark}`
                            : `${b.grade} (${b.minScore}–${b.maxScore})`
                        )
                        .join(' · ')}
                    </p>
                  )}
                </div>

            <div className="flex flex-wrap gap-2 print:hidden">
              <button
                type="button"
                onClick={async () => {
                  const res = await printSchoolReportCard({
                    row: reportRow,
                    totalRanked: totalRankedStudents,
                    business,
                    termName: filterTermName,
                    academicYear: selectedYear === 'all' ? '' : selectedYear,
                    weightedMode: weighting.weightedEnabled,
                    reportCardAssessments: filteredReportCardAssessments,
                    examColumnsAssessments: filteredReportAssessments,
                  });
                  showToast(
                    res.message ||
                      (res.mode === 'thermal' ? 'Sent to thermal printer.' : 'Opened report card print preview.')
                  );
                }}
                className={`${schoolSecondaryBtnCls} flex-1`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{connectedThermalPrinter ? 'Print (Thermal)' : 'Print Report'}</span>
              </button>
              {connectedThermalPrinter && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await printSchoolReportCard({
                      row: reportRow,
                      totalRanked: totalRankedStudents,
                      business,
                      termName: filterTermName,
                      academicYear: selectedYear === 'all' ? '' : selectedYear,
                      weightedMode: weighting.weightedEnabled,
                      reportCardAssessments: filteredReportCardAssessments,
                      examColumnsAssessments: filteredReportAssessments,
                      forceSystemPrint: true,
                    });
                    showToast(res.message || 'Opened A4 print preview.');
                  }}
                  className={schoolSecondaryBtnCls}
                  title="Print only this report card on A4 / system printer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>A4 Print</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAppSettings(StorageService.getSettings());
                  setPrinterModalOpen(true);
                }}
                className={schoolSecondaryBtnCls}
                title="Connect or switch thermal / USB / Bluetooth / LAN printer"
              >
                <Settings2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await downloadReportCardsPdf({
                    rows: [reportRow],
                    business,
                    termName: filterTermName,
                    academicYear: selectedYear === 'all' ? '' : selectedYear,
                    weightedMode: weighting.weightedEnabled,
                    filenameSuffix: reportRow.student.title,
                    reportCardAssessments: filteredReportCardAssessments,
                    examColumnsAssessments: filteredReportAssessments,
                    totalRanked: totalRankedStudents,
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
                    termName: filterTermName,
                    academicYear: selectedYear === 'all' ? '' : selectedYear,
                    filenameSuffix: reportRow.student.title,
                    reportCardAssessments: filteredReportCardAssessments,
                    examColumnsAssessments: filteredReportAssessments,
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
          );
        })()}

      {/* Individual Assessment Breakdown / Internal CBC Progress Report Modal */}
      <SchoolModal
        open={Boolean(individualRow)}
        title={
          individualRow && isCbcScale(individualRow.scale)
            ? 'Internal CBC Progress Report'
            : 'Individual Assessment Report'
        }
        subtitle={individualRow ? `${individualRow.student.title} · ${filterTermName} · ${activeYearLabel}` : ''}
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
                    <th className="text-center px-2 py-2">Mark / Max</th>
                    <th className="text-center px-2 py-2">Wt%</th>
                    <th className="text-left px-2.5 py-2">
                      {individualRow.scale.numericOnly ? 'Remark' : 'Grade / Remark'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {individualRow.subjectResults.every(
                    (sr) => termAllAssessments.filter((a) => Boolean(sr.byAssessment[a.id])).length === 0
                  ) ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-xs text-slate-500">
                        No assessments recorded for this learner in {filterTermName} ({activeYearLabel}).
                      </td>
                    </tr>
                  ) : (
                    individualRow.subjectResults.map((sr) => {
                      const entries = termAllAssessments
                        .map((a) => ({ assess: a, cell: sr.byAssessment[a.id] }))
                        .filter((x) => Boolean(x.cell));
                      if (entries.length === 0) return null;
                      return (
                        <React.Fragment key={sr.subject}>
                          {entries.map(({ assess, cell }) => {
                            if (!cell) return null;
                            const band = resolveGrade(cell.percent, individualRow.scale.bands);
                            const rowIsCbc = isCbcScale(individualRow.scale);
                            const is03 = rowIsCbc && (assess.scoringMode === 'ncdc_0_3' || assess.maxMarks === 3);
                            const ncdcBand = is03 ? resolveNcdcIdentifier(cell.rawScore) : null;
                            const ev = cell.evidenceTypeOverride || assess.evidenceType || '';
                            const achievedSet = new Set(cell.achievedOutcomes || []);
                            return (
                              <tr key={`${sr.subject}-${assess.id}`}>
                                <td className="px-2.5 py-1.5 font-semibold align-top">{sr.subject}</td>
                                <td className="px-2.5 py-1.5 align-top space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="font-semibold">{assess.name}</span>
                                    {assess.isDiagnostic && (
                                      <span className="text-[9.5px] font-bold text-amber-600">(Diag)</span>
                                    )}
                                    <span
                                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                        assess.includeInReportCard
                                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                      }`}
                                    >
                                      {assess.includeInReportCard ? 'On Report' : 'Hidden'}
                                    </span>
                                  </div>
                                  {rowIsCbc && assess.subjectTopic && (
                                    <span className="block text-[9.5px] text-slate-600 dark:text-slate-300">
                                      <strong>Topic:</strong> {assess.subjectTopic}
                                    </span>
                                  )}
                                  {rowIsCbc && assess.topicCompetency && (
                                    <span className="block text-[9.5px] text-slate-600 dark:text-slate-300">
                                      <strong>Competency:</strong> {assess.topicCompetency}
                                    </span>
                                  )}
                                  {rowIsCbc && ev && (
                                    <span className="block text-[9.5px] text-indigo-600 dark:text-indigo-400 font-semibold">
                                      Evidence: {ev}
                                    </span>
                                  )}
                                  {rowIsCbc && assess.learningOutcomes && assess.learningOutcomes.length > 0 && (
                                    <div className="text-[9.5px] text-slate-600 dark:text-slate-300 pt-0.5">
                                      <strong>
                                        Learning Outcomes ({achievedSet.size}/{assess.learningOutcomes.length}):
                                      </strong>
                                      <ul className="space-y-0.5 mt-0.5">
                                        {assess.learningOutcomes.map((lo, idx) => (
                                          <li key={`${idx}-${lo}`}>
                                            <span className={achievedSet.has(lo) ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                                              {achievedSet.has(lo) ? '✓ ' : '○ '}
                                            </span>
                                            <span>{lo}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {cell.teacherRemark && (
                                    <span className="block text-[10px] text-slate-500 italic">
                                      {rowIsCbc ? 'Feedback: ' : 'Remark: '}
                                      {cell.teacherRemark}
                                    </span>
                                  )}
                                </td>
                                <td className="px-2 py-1.5 text-center font-bold align-top whitespace-nowrap">
                                  {formatRawMark(cell.rawScore, cell.maxMarks)}
                                  {ncdcBand && (
                                    <span className="block text-[9.5px] text-emerald-700 dark:text-emerald-400 font-semibold">
                                      {ncdcBand.label}
                                    </span>
                                  )}
                                </td>
                                <td className="px-2 py-1.5 text-center align-top">
                                  {cell.includedInFinal ? `${assess.contributionPercent || '—'}` : 'Excl'}
                                </td>
                                <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300 align-top">
                                  {ncdcBand
                                    ? `${ncdcBand.score}/3 · ${ncdcBand.shortLabel}`
                                    : individualRow.scale.numericOnly
                                    ? band.remark
                                    : `${band.grade} · ${band.remark}`}
                                </td>
                              </tr>
                            );
                          })}
                          <tr className="bg-slate-50 dark:bg-slate-900 font-bold">
                            <td colSpan={2} className="px-2.5 py-1.5">
                              {sr.subject} Final
                            </td>
                            <td className="px-2 py-1.5 text-center whitespace-nowrap">
                              {formatFinalMark(sr)}
                            </td>
                            <td className="px-2 py-1.5 text-center text-[10px] text-slate-400">
                              {sr.linkedAssessmentCount > 0
                                ? sr.calculationMode === 'weighted'
                                  ? `${sr.weightCovered}%`
                                  : `${sr.linkedAssessmentCount} rec`
                                : '—'}
                            </td>
                            <td className="px-2.5 py-1.5 text-[#0E6A33] dark:text-emerald-400">
                              {individualRow.scale.numericOnly
                                ? sr.grade?.remark || '—'
                                : !scaleUsesPoints(individualRow.scale)
                                ? sr.grade
                                  ? `${sr.grade.grade} · ${sr.grade.remark}`
                                  : '—'
                                : sr.grade
                                ? `${sr.grade.grade} (${sr.grade.points} pt)`
                                : '—'}
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })
                  )}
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
                    termName: filterTermName,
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
                    termName: filterTermName,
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

      {/* New Curriculum (CBC) A–E & NCDC Assessment Guidelines Modal */}
      <SchoolModal
        open={cbcGuideOpen}
        title="New Curriculum (CBC) Assessment & Grading Guidelines"
        subtitle="Teacher reference based on NCDC Assessment Guidelines & UNEB A–E Competency Scale"
        maxWidthClass="max-w-2xl"
        onClose={() => setCbcGuideOpen(false)}
      >
        <div className="space-y-4 text-xs text-slate-700 dark:text-slate-200 max-h-[75vh] overflow-y-auto pr-1">
          {/* Section 1: A-E Grading Scale */}
          <div className="space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wide text-[#0E6A33] dark:text-emerald-400">
              1. Uganda CBC A–E Grading Scale &amp; Meaning
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Unlike the old D1–F9 points/aggregates system, CBC A–E measures how well learners apply acquired knowledge and skills in real-life situations.
            </p>
            <div className="space-y-1.5">
              {UGANDA_CBC_AE_SCALE.map((band) => (
                <div
                  key={band.grade}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-2.5 flex items-start gap-2.5"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#0E6A33] text-white font-black text-sm flex items-center justify-center shrink-0">
                    {band.grade}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-extrabold text-slate-900 dark:text-white">{band.remark}</span>
                      <span className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400">
                        {band.minScore}–{band.maxScore}%
                      </span>
                    </div>
                    {band.descriptor && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        {band.descriptor}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: How Formative Assessment & 0-3 Topic Identifiers Work */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-black uppercase tracking-wide text-[#0E6A33] dark:text-emerald-400">
              2. Topic / Unit Competency Identifiers (0–3 Scale)
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Assessment is <strong>criterion-referenced</strong> against each syllabus Topic Competency and its Learning Outcomes (<strong>k</strong> Knowledge, <strong>u</strong> Understanding, <strong>s</strong> Skills, <strong>a</strong> Attitudes). Instead of relying only on recall tests, teachers score each Topic/Unit (Activity of Integration) from <strong>0 to 3</strong>:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {NCDC_TOPIC_IDENTIFIERS.map((idBand) => (
                <div
                  key={idBand.score}
                  className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/30 p-2 flex items-start gap-2"
                >
                  <span className="w-6 h-6 rounded-lg bg-emerald-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                    {idBand.score}
                  </span>
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-900 dark:text-white text-[11px]">{idBand.label}</p>
                    <p className="text-[10.5px] text-slate-600 dark:text-slate-300 leading-snug">{idBand.descriptor}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: 20% / 80% Weighting & CATs */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-black uppercase tracking-wide text-[#0E6A33] dark:text-emerald-400">
              3. Continuous Formative (20%) &amp; Summative / CATs (80%)
            </h4>
            <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <li>
                <strong>School-Based Formative Assessments (20%):</strong> Ongoing topic/unit evaluations recorded throughout the term are averaged across topics (range 0.0–3.0) and contribute 20% toward final achievement.
              </li>
              <li>
                <strong>Summative &amp; Controlled Assessment Tasks (80%):</strong> Longer applied tasks (CATs) and end-of-term evaluations assess deeper understanding and higher-order thinking (<em>Applying, Analysing, Evaluating, Creating</em>). Use the <strong>CBC 20% / 80% Preset</strong> button to apply these weights automatically.
              </li>
            </ul>
          </div>

          {/* Section 4: Triangulation Evidence */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-black uppercase tracking-wide text-[#0E6A33] dark:text-emerald-400">
              4. Triangulation of Evidence (Observation · Conversation · Product)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50/70 dark:bg-slate-800/40">
                <p className="font-extrabold text-slate-900 dark:text-white text-[11px]">Observation</p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">Watching learners carry out practical work and group tasks (best for assessing skills).</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50/70 dark:bg-slate-800/40">
                <p className="font-extrabold text-slate-900 dark:text-white text-[11px]">Conversation</p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">Asking questions and listening to pair/group discussions (best for knowledge &amp; understanding).</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50/70 dark:bg-slate-800/40">
                <p className="font-extrabold text-slate-900 dark:text-white text-[11px]">Product</p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">Appraising permanent work such as written reports, diagrams, maps, calculations, or models.</p>
              </div>
            </div>
          </div>

          {/* Section 5: 5 Generic Skills & Actionable Feedback */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <h4 className="text-xs font-black uppercase tracking-wide text-[#0E6A33] dark:text-emerald-400">
                5. Five Generic Skills
              </h4>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                Developed across all subjects and rated on CBC report cards:
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {DEFAULT_CBC_GENERIC_SKILLS.map((skill) => (
                  <li key={skill}>{skill}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1">
              <h4 className="text-xs font-black uppercase tracking-wide text-[#0E6A33] dark:text-emerald-400">
                6. Actionable Teacher Feedback
              </h4>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Effective feedback must be <strong>Encouraging, Specific, Immediate, Honest,</strong> and <strong>Actionable</strong> — clarifying what the learner did well, closing learning gaps, and telling them clearly what to do next.
              </p>
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button type="button" onClick={() => setCbcGuideOpen(false)} className={schoolPrimaryBtnCls}>
              Got It
            </button>
          </div>
        </div>
      </SchoolModal>

      {/* Select Assessments for Report Cards Modal */}
      <SchoolModal
        open={reportSelectOpen}
        title="Select Assessments for Report Cards"
        subtitle={`${filterTermName} · ${activeYearLabel} · Display only (does not affect final calculations)`}
        maxWidthClass="max-w-xl"
        onClose={() => setReportSelectOpen(false)}
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-800/60 px-3 py-2 text-[11px] text-blue-900 dark:text-blue-200">
            Choose which assessments and examinations appear in the <strong>Selected Assessment Results</strong> section on learner report cards (preview, print, PDF, and Excel). Final subject averages, grades, and class positions are calculated separately using <em>Include in Final Term Calculations</em>.
          </div>

          {termAllAssessments.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              No assessments or saved marks found for {filterTermName} ({activeYearLabel}).
            </p>
          ) : (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {groupReportCardAssessments(termAllAssessments).map((period) => (
                <div key={period.periodKey} className="space-y-1.5">
                  <div className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px] font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    {period.periodLabel}
                  </div>
                  <div className="space-y-1.5">
                    {period.categories.flatMap((cat) =>
                      cat.assessments.map((assess) => (
                        <label
                          key={assess.id}
                          className={`flex items-start gap-2.5 px-3 py-2 rounded-xl border transition cursor-pointer ${
                            assess.includeInReportCard
                              ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-300 dark:border-blue-700'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={assess.includeInReportCard}
                            onChange={() => handleToggleIncludeInReportCard(assess)}
                            className="mt-0.5"
                          />
                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                {assess.name}
                              </span>
                              <SchoolBadge label={cat.category} tone="indigo" />
                              <SchoolBadge label={`Max ${assess.maxMarks}`} tone="slate" />
                              {assess.isCustomExamType ? (
                                <SchoolBadge label="Custom Exam" tone="emerald" />
                              ) : (
                                assess.isLegacyVirtual && <SchoolBadge label="Standard Exam" tone="cyan" />
                              )}
                            </div>
                            <p className="text-[10.5px] text-slate-500">
                              {assess.isDiagnostic
                                ? 'Diagnostic (excluded from final marks)'
                                : assess.includeInFinal
                                ? `Counts in final calculations${assess.contributionPercent > 0 ? ` (${assess.contributionPercent}%)` : ''}`
                                : 'Excluded from final calculations'}
                            </p>
                          </div>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              {reportCardAssessments.length} of {termAllAssessments.length} selected for report cards
            </span>
            <button type="button" onClick={() => setReportSelectOpen(false)} className={schoolPrimaryBtnCls}>
              Done
            </button>
          </div>
        </div>
      </SchoolModal>

      {/* Custom Examination Type Add/Edit Modal */}
      <SchoolModal
        open={examTypeModalOpen}
        title={editingExamTypeId ? 'Edit Custom Exam Type' : 'Add Custom Exam Type'}
        subtitle="Appears automatically in the Enter Marks examination dropdown"
        maxWidthClass="max-w-lg"
        onClose={() => setExamTypeModalOpen(false)}
      >
        <div className="space-y-3">
          {!editingExamTypeId && (
            <div className="space-y-1.5">
              <label className={schoolLabelCls}>Quick Presets (or type your own below)</label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_CUSTOM_EXAM_PRESETS.map((preset) => {
                  const selected = etName.trim().toLowerCase() === preset.toLowerCase();
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEtName(preset)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                        selected
                          ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0E6A33]/60'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className={schoolLabelCls}>Examination Type Name</label>
              <input
                type="text"
                value={etName}
                onChange={(e) => setEtName(e.target.value)}
                placeholder="e.g., Weekly Test, Monthly Test, Mock Examination"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Max Marks</label>
              <input
                type="number"
                min={1}
                step="any"
                value={etMaxMarks}
                onChange={(e) => setEtMaxMarks(e.target.value)}
                placeholder="100"
                className={schoolInputCls}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className={schoolLabelCls}>Applicable Classes</label>
            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={etAllClasses}
                  onChange={() => setEtAllClasses(true)}
                />
                <span>All Classes</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={!etAllClasses}
                  onChange={() => setEtAllClasses(false)}
                />
                <span>Selected Classes</span>
              </label>
            </div>
            {!etAllClasses && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {classes.map((c) => {
                  const active = etClassIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setEtClassIds((prev) =>
                          prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {c.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className={schoolLabelCls}>Applicable Subjects</label>
            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={etAllSubjects}
                  onChange={() => setEtAllSubjects(true)}
                />
                <span>All Subjects</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={!etAllSubjects}
                  onChange={() => setEtAllSubjects(false)}
                />
                <span>Selected Subjects</span>
              </label>
            </div>
            {!etAllSubjects && (
              <div className="flex flex-wrap gap-1.5 pt-1 max-h-32 overflow-y-auto">
                {allSubjects.map((s) => {
                  const active = etSubjectNames.includes(s.name);
                  return (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() =>
                        setEtSubjectNames((prev) =>
                          prev.includes(s.name) ? prev.filter((n) => n !== s.name) : [...prev, s.name]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <label className="flex items-start gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={etIncludeInFinal}
                onChange={(e) => setEtIncludeInFinal(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="block text-slate-900 dark:text-white">Include in Final Calculation</strong>
                <span className="text-[10.5px] text-slate-500">Counts toward subject average &amp; grade</span>
              </span>
            </label>
            <label className="flex items-start gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={etIncludeInReportCard}
                onChange={(e) => setEtIncludeInReportCard(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="block text-slate-900 dark:text-white">Show on Report Card</strong>
                <span className="text-[10.5px] text-slate-500">Independent of final calculation</span>
              </span>
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={etIsActive}
              onChange={(e) => setEtIsActive(e.target.checked)}
            />
            <span>Active (visible in Enter Marks dropdown)</span>
          </label>

          <div>
            <label className={schoolLabelCls}>Notes (Optional)</label>
            <input
              type="text"
              value={etNotes}
              onChange={(e) => setEtNotes(e.target.value)}
              placeholder="Optional description for teachers"
              className={schoolInputCls}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setExamTypeModalOpen(false)} className={schoolSecondaryBtnCls}>
              Cancel
            </button>
            <button type="button" onClick={handleSaveExamType} className={schoolPrimaryBtnCls}>
              <Save className="w-3.5 h-3.5" />
              <span>{editingExamTypeId ? 'Save Changes' : 'Create Exam Type'}</span>
            </button>
          </div>
        </div>
      </SchoolModal>

      {/* Thermal / USB / Bluetooth / Network Printer Settings Modal */}
      <SchoolModal
        open={printerModalOpen}
        title="Printer Settings"
        subtitle="Connect Bluetooth, USB, Wi-Fi or Ethernet printers for report card printing"
        maxWidthClass="max-w-lg"
        onClose={() => setPrinterModalOpen(false)}
      >
        <BluetoothPrinterSettings
          settings={appSettings}
          onUpdateSettings={(next) => setAppSettings(next)}
          onConnected={() => {
            setAppSettings(StorageService.getSettings());
            setPrinterModalOpen(false);
          }}
        />
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.title || 'Delete Record?'}
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const deletedId = deleteTarget.id;
          deleteSchoolRecord(deletedId, {
            module: 'Marks & Grading',
            action: 'deleted',
            summary: `Deleted ${deleteTarget.label}`,
          });
          if (selectedAssessmentKey === deletedId || selectedAssessmentKey === `${EXAM_TYPE_PREFIX}${deletedId}`) {
            setSelectedAssessmentKey(`${LEGACY_PREFIX}${LEGACY_EXAM_TYPES[0]}`);
          }
          if (assessExamFilter === deletedId || assessExamFilter === `${EXAM_TYPE_PREFIX}${deletedId}`) {
            setAssessExamFilter('all');
          }
          setDeleteTarget(null);
          showToast('Deleted.');
          reload();
          void syncSchoolMarksToCloud();
        }}
      />
    </div>
  );
};
