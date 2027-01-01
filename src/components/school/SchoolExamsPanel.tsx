import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderPlus,
  Layers,
  Plus,
  Printer,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { BusinessProfile, SectorRecord } from '../../types';
import { StorageService } from '../../services/storage';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { SchoolTermBar, useSchoolTerms } from '../SchoolTermBar';
import {
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolAdminMembers,
  getSchoolClasses,
  getSchoolRecords,
  getSchoolStaff,
  getSchoolSubjects,
  getSchoolStudents,
  makeSchoolRecordId,
  normalizeClassName,
  saveSchoolRecord,
  todayIsoDate,
} from './schoolShared';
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
import { normalizeCanonicalYear, resolveTermAcademicYear } from './schoolTermService';
import {
  ASSESSMENT_MODE_LABELS,
  BankQuestionRecord,
  DEFAULT_FORMAT_SETTINGS,
  EXAM_CATEGORIES,
  ExamAssessmentMode,
  ExamInstitutionType,
  ExamPaperData,
  ExamPaperSize,
  ExamPaperStatus,
  ExamQuestion,
  ExamQuestionType,
  ExamRubricRow,
  ExamSection,
  INSTITUTION_TYPE_LABELS,
  MARKS_EXAM_TYPES,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_SHORT_LABELS,
  QuestionDifficulty,
  computeExamAutoMarks,
  computeExamTotalMarks,
  computeSectionMarks,
  countExamQuestions,
  makeExamLocalId,
  resolveMarksExamType,
} from './schoolExamTypes';
import { ExamPaperPreviewModal } from './ExamPaperPreviewModal';
import { ExamQuestionEditorModal } from './ExamQuestionEditorModal';
import { downloadExamPaperPdf } from './schoolExamPdf';
import {
  LEGACY_EXAM_TYPES,
  inferEducationLevel,
  parseCustomExamType,
  parseWeightingConfig,
  resolveGrade,
  resolveScaleForClassOrLevel,
  scaleUsesPoints,
} from './schoolGradingUtils';

interface SchoolExamsPanelProps extends SchoolModuleProps {
  business: BusinessProfile;
}

type ExamsTab = 'papers' | 'editor' | 'bank' | 'generator' | 'marks';

function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

function recordToExamPaper(rec: SectorRecord): ExamPaperData | null {
  const meta = rec.schoolMeta || {};
  const sections: ExamSection[] = Array.isArray(meta.sections) ? meta.sections : [];
  const format = {
    ...DEFAULT_FORMAT_SETTINGS,
    ...(meta.format && typeof meta.format === 'object' ? meta.format : {}),
  };
  return {
    id: rec.id,
    title: rec.title || 'Examination Paper',
    examCategory: meta.examCategory || 'End of Term',
    academicYear: meta.academicYear || new Date().getFullYear().toString(),
    termId: meta.termId || '',
    termName: meta.termName || '',
    className: meta.className || '',
    stream: meta.stream || '',
    subject: meta.subject || '',
    examDate: meta.examDate || '',
    duration: meta.duration || '2 Hours',
    totalMarksOverride:
      meta.totalMarksOverride !== undefined ? meta.totalMarksOverride : null,
    instructions: meta.instructions || '',
    examinerName: meta.examinerName || '',
    authorId: meta.authorId || '',
    authorName: meta.authorName || '',
    institutionType: meta.institutionType || undefined,
    assessmentMode: meta.assessmentMode || undefined,
    department: meta.department || '',
    programme: meta.programme || '',
    practicalRubric: Array.isArray(meta.practicalRubric) ? meta.practicalRubric : undefined,
    status: (rec.status === 'Finalized' ? 'Finalized' : 'Draft') as ExamPaperStatus,
    sections,
    format,
    linkedExamType: meta.linkedExamType || resolveMarksExamType(meta.examCategory || ''),
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

function recordToBankQuestion(rec: SectorRecord): BankQuestionRecord | null {
  const meta = rec.schoolMeta || {};
  if (!meta.question || typeof meta.question !== 'object') return null;
  return {
    id: rec.id,
    subject: meta.subject || rec.category || 'General',
    className: meta.className || rec.subtitle || 'All Classes',
    topic: meta.topic || '',
    difficulty: (meta.difficulty as QuestionDifficulty) || 'Medium',
    authorId: meta.authorId || '',
    authorName: meta.authorName || '',
    question: meta.question as ExamQuestion,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

export const SchoolExamsPanel: React.FC<SchoolExamsPanelProps> = ({
  business,
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const { terms, activeTerm, setActiveTerm } = useSchoolTerms();
  const [tab, setTab] = useState<ExamsTab>('papers');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  // Current actor / teacher permissions context
  const adminAccess = useMemo(() => StorageService.getActiveAdminAccess(), [tick]);
  const actorCtx = useMemo(() => StorageService.getActiveActorContext(), [tick]);
  const currentActorId = adminAccess.adminMember?.id || actorCtx.actorId || 'owner';
  const currentActorName =
    adminAccess.adminMember?.name || actorCtx.actorName || business.name || 'Teacher';

  // Existing school data (zero duplication)
  const classes = useMemo(() => getSchoolClasses(), [tick]);
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const staffList = useMemo(() => getSchoolStaff(), [tick]);
  const adminMembers = useMemo(() => getSchoolAdminMembers(), [tick]);
  const customSubjects = useMemo(
    () => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SUBJECTS),
    [tick]
  );
  const scaleRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SCALES), [tick]);
  const weightingRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_WEIGHTING), [tick]);
  const weighting = useMemo(() => parseWeightingConfig(weightingRecords), [weightingRecords]);
  const markEntries = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_ENTRIES), [tick]);
  const examTypeRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_EXAM_TYPES), [tick]);
  const activeCustomExamTypes = useMemo(
    () => examTypeRecords.map(parseCustomExamType).filter((et) => et.isActive),
    [examTypeRecords]
  );
  const [customExamTypeModalOpen, setCustomExamTypeModalOpen] = useState(false);
  const [customExamTypeName, setCustomExamTypeName] = useState('');
  const [customExamTypeMaxMarks, setCustomExamTypeMaxMarks] = useState('100');

  const rawPaperRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.EX_PAPERS), [tick]);
  const rawBankRecords = useMemo(
    () => getSchoolRecords(SCHOOL_SECTION_KEYS.EX_QUESTIONS),
    [tick]
  );

  const papers = useMemo(
    () =>
      rawPaperRecords
        .map(recordToExamPaper)
        .filter((p): p is ExamPaperData => Boolean(p))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
    [rawPaperRecords]
  );

  const bankQuestions = useMemo(
    () =>
      rawBankRecords
        .map(recordToBankQuestion)
        .filter((q): q is BankQuestionRecord => Boolean(q))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
    [rawBankRecords]
  );

  const resolveExamStudentScale = (stu: SectorRecord, fallbackClassName?: string) => {
    const classLabel = (stu.subtitle || fallbackClassName || '').trim();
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

  // Unique class options & subject options pulled from existing directories
  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of classes) {
      if (c.title?.trim()) set.add(c.title.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [classes]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of getSchoolSubjects()) {
      if (s.name?.trim() && !map.has(s.name.toLowerCase())) {
        map.set(s.name.toLowerCase(), s.name.trim());
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [classes, customSubjects]);

  const examinerSuggestions = useMemo(() => {
    const set = new Set<string>();
    if (currentActorName) set.add(currentActorName);
    for (const w of staffList) {
      if (w.name?.trim()) set.add(w.name.trim());
    }
    for (const a of adminMembers) {
      if (a.name?.trim()) set.add(a.name.trim());
    }
    return Array.from(set);
  }, [currentActorName, staffList, adminMembers]);

  const academicYears = useMemo(() => {
    const set = new Set<string>();
    const currentYear = String(new Date().getFullYear());
    set.add(currentYear);
    for (const t of terms) {
      set.add(resolveTermAcademicYear(t));
    }
    for (const p of papers) {
      if (p.academicYear) set.add(normalizeCanonicalYear(p.academicYear));
    }
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [terms, papers]);

  const defaultTerm = useMemo(
    () =>
      terms.find((t) => t.id === activeTerm) ||
      terms.find((t) => t.status === 'active') ||
      terms[0] || {
        id: 'term1',
        name: 'Term 1',
        academicYear: String(new Date().getFullYear()),
      },
    [terms, activeTerm]
  );

  // =========================================================================
  // PERMISSION HELPERS (MULTI-TEACHER SUPPORT)
  // =========================================================================
  const canCreatePaper = adminPerms.add;
  const canEditPaper = (p: ExamPaperData): boolean => {
    if (adminAccess.isOwner) return true;
    if (!adminPerms.edit) return false;
    if (!p.authorId || p.authorId === currentActorId) return true;
    return Boolean(adminAccess.permissions.delete);
  };
  const canDeletePaper = (p: ExamPaperData): boolean => {
    if (adminAccess.isOwner) return true;
    if (!adminPerms.delete) return false;
    return !p.authorId || p.authorId === currentActorId || p.status === 'Draft';
  };

  // =========================================================================
  // DRAFT PAPER BUILDER HELPER
  // =========================================================================
  const createBlankPaper = (): ExamPaperData => {
    const now = new Date().toISOString();
    return {
      id: makeSchoolRecordId('exam'),
      title: 'End of Term Examination',
      examCategory: 'End of Term',
      academicYear: defaultTerm.academicYear || String(new Date().getFullYear()),
      termId: defaultTerm.id,
      termName: defaultTerm.name,
      className: classOptions[0] || '',
      stream: '',
      subject: subjectOptions[0] || '',
      examDate: '',
      duration: '2 Hours',
      totalMarksOverride: null,
      instructions:
        '1. Write your Name and Admission Number clearly in the spaces provided.\n2. Answer all questions in Section A and follow instructions in Section B.\n3. Show all necessary working neatly.',
      examinerName: currentActorName,
      authorId: currentActorId,
      authorName: currentActorName,
      status: 'Draft',
      sections: [
        {
          id: makeExamLocalId('sec'),
          title: 'Section A',
          instructions: 'Attempt all questions in this section.',
          questions: [],
        },
      ],
      format: { ...DEFAULT_FORMAT_SETTINGS },
      linkedExamType: 'End of Term',
      createdAt: now,
      updatedAt: now,
    };
  };

  // =========================================================================
  // TAB 1: PAPERS MANAGEMENT STATE
  // =========================================================================
  const [paperSearch, setPaperSearch] = useState('');
  const [filterClass, setFilterClass] = useState('all');
  const [filterSubject, setFilterSubject] = useState('all');
  const [filterYear, setFilterYear] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | ExamPaperStatus>('all');
  const [filterTeacherScope, setFilterTeacherScope] = useState<'all' | 'mine'>('all');

  const filteredPapers = useMemo(() => {
    const q = paperSearch.trim().toLowerCase();
    return papers.filter((p) => {
      if (activeTerm !== 'all' && p.termId && p.termId !== activeTerm) return false;
      if (filterClass !== 'all' && p.className.toLowerCase() !== filterClass.toLowerCase()) {
        return false;
      }
      if (filterSubject !== 'all' && p.subject.toLowerCase() !== filterSubject.toLowerCase()) {
        return false;
      }
      if (filterYear !== 'all' && normalizeCanonicalYear(p.academicYear) !== filterYear) return false;
      if (filterStatus !== 'all' && p.status !== filterStatus) return false;
      if (filterTeacherScope === 'mine' && p.authorId && p.authorId !== currentActorId) {
        return false;
      }
      if (q) {
        const hay = `${p.title} ${p.subject} ${p.className} ${p.stream || ''} ${p.examinerName} ${p.termName} ${p.academicYear}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    papers,
    activeTerm,
    filterClass,
    filterSubject,
    filterYear,
    filterStatus,
    filterTeacherScope,
    currentActorId,
    paperSearch,
  ]);

  // Group filtered papers by Academic Year + Term
  const groupedPapers = useMemo(() => {
    const groups = new Map<string, { label: string; items: ExamPaperData[] }>();
    for (const p of filteredPapers) {
      const yr = normalizeCanonicalYear(p.academicYear);
      const key = `${yr}::${p.termName || 'General'}`;
      const label = [yr, p.termName].filter(Boolean).join(' · ') || 'General Papers';
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(p);
      } else {
        groups.set(key, { label, items: [p] });
      }
    }
    return Array.from(groups.values());
  }, [filteredPapers]);

  // =========================================================================
  // TAB 2: PAPER EDITOR STATE
  // =========================================================================
  const [draftPaper, setDraftPaper] = useState<ExamPaperData>(() => createBlankPaper());
  const [editingPaperExists, setEditingPaperExists] = useState(false);
  const [formatPanelOpen, setFormatPanelOpen] = useState(false);
  const [previewPaper, setPreviewPaper] = useState<ExamPaperData | null>(null);

  // Question editor modal for paper section OR Question Bank
  const [qModalOpen, setQModalOpen] = useState(false);
  const [qModalBankMode, setQModalBankMode] = useState(false);
  const [qTargetSectionId, setQTargetSectionId] = useState<string>('');
  const [qEditingQuestion, setQEditingQuestion] = useState<ExamQuestion | null>(null);
  const [qEditingBankRecord, setQEditingBankRecord] = useState<BankQuestionRecord | null>(null);

  // Section modal (add / edit section title & instructions)
  const [secModalOpen, setSecModalOpen] = useState(false);
  const [secEditingId, setSecEditingId] = useState<string | null>(null);
  const [secTitle, setSecTitle] = useState('');
  const [secInstructions, setSecInstructions] = useState('');

  // Bank picker modal inside Paper Editor
  const [bankPickerSectionId, setBankPickerSectionId] = useState<string | null>(null);
  const [bankPickerSearch, setBankPickerSearch] = useState('');
  const [bankPickerSelected, setBankPickerSelected] = useState<Set<string>>(new Set());

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    kind: 'paper' | 'bank';
    label: string;
  } | null>(null);

  // =========================================================================
  // TAB 3: QUESTION BANK STATE
  // =========================================================================
  const [bankSearch, setBankSearch] = useState('');
  const [bankSubjFilter, setBankSubjFilter] = useState('all');
  const [bankClassFilter, setBankClassFilter] = useState('all');
  const [bankTopicFilter, setBankTopicFilter] = useState('all');
  const [bankDiffFilter, setBankDiffFilter] = useState<'all' | QuestionDifficulty>('all');
  const [bankTypeFilter, setBankTypeFilter] = useState<'all' | ExamQuestionType>('all');
  const [addToPaperPromptQuestion, setAddToPaperPromptQuestion] =
    useState<BankQuestionRecord | null>(null);

  const bankTopics = useMemo(() => {
    const set = new Set<string>();
    for (const q of bankQuestions) {
      if (q.topic?.trim()) set.add(q.topic.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [bankQuestions]);

  const filteredBankQuestions = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return bankQuestions.filter((item) => {
      if (bankSubjFilter !== 'all' && item.subject.toLowerCase() !== bankSubjFilter.toLowerCase()) {
        return false;
      }
      if (
        bankClassFilter !== 'all' &&
        item.className.toLowerCase() !== bankClassFilter.toLowerCase()
      ) {
        return false;
      }
      if (bankTopicFilter !== 'all' && item.topic.toLowerCase() !== bankTopicFilter.toLowerCase()) {
        return false;
      }
      if (bankDiffFilter !== 'all' && item.difficulty !== bankDiffFilter) return false;
      if (bankTypeFilter !== 'all' && item.question.type !== bankTypeFilter) return false;
      if (q) {
        const hay = `${item.question.prompt} ${item.subject} ${item.className} ${item.topic} ${item.question.mathFormula || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    bankQuestions,
    bankSearch,
    bankSubjFilter,
    bankClassFilter,
    bankTopicFilter,
    bankDiffFilter,
    bankTypeFilter,
  ]);

  // =========================================================================
  // TAB 4: PAPER GENERATOR STATE
  // =========================================================================
  const [genClass, setGenClass] = useState(classOptions[0] || '');
  const [genSubject, setGenSubject] = useState(subjectOptions[0] || '');
  const [genTopics, setGenTopics] = useState<string[]>([]);
  const [genCount, setGenCount] = useState('10');
  const [genTotalMarks, setGenTotalMarks] = useState('50');
  const [genDuration, setGenDuration] = useState('1 Hour 30 Minutes');
  const [genTitle, setGenTitle] = useState('Midterm Examination');
  const [genTypes, setGenTypes] = useState<ExamQuestionType[]>([
    'mcq',
    'short_answer',
    'math',
    'essay',
    'fill_blank',
    'true_false',
    'matching',
  ]);
  const [genDifficultyMix, setGenDifficultyMix] = useState<'balanced' | QuestionDifficulty>('balanced');

  const genAvailableTopics = useMemo(() => {
    const set = new Set<string>();
    for (const item of bankQuestions) {
      const subjOk = !genSubject || item.subject.toLowerCase() === genSubject.toLowerCase();
      const clsOk =
        !genClass ||
        item.className.toLowerCase() === 'all classes' ||
        item.className.toLowerCase() === genClass.toLowerCase();
      if (subjOk && clsOk && item.topic.trim()) set.add(item.topic.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [bankQuestions, genSubject, genClass]);

  const genMatchingPool = useMemo(() => {
    return bankQuestions.filter((item) => {
      if (genSubject && item.subject.toLowerCase() !== genSubject.toLowerCase()) return false;
      if (
        genClass &&
        item.className.toLowerCase() !== 'all classes' &&
        item.className.toLowerCase() !== genClass.toLowerCase()
      ) {
        return false;
      }
      if (genTopics.length > 0 && !genTopics.includes(item.topic)) return false;
      if (genTypes.length > 0 && !genTypes.includes(item.question.type)) return false;
      return true;
    });
  }, [bankQuestions, genSubject, genClass, genTopics, genTypes]);

  // =========================================================================
  // TAB 5: MARKS & GRADING INTEGRATION STATE
  // =========================================================================
  const [selectedMarksPaperId, setSelectedMarksPaperId] = useState<string>(papers[0]?.id || '');
  const [showAllStudentsInMarks, setShowAllStudentsInMarks] = useState(false);
  const [rawScoreDrafts, setRawScoreDrafts] = useState<Record<string, string>>({});

  const activeMarksPaper = useMemo(
    () => papers.find((p) => p.id === selectedMarksPaperId) || papers[0] || null,
    [papers, selectedMarksPaperId]
  );

  const marksStudents = useMemo(() => {
    if (!activeMarksPaper) return students;
    if (showAllStudentsInMarks || !activeMarksPaper.className.trim()) return students;
    const clsLower = activeMarksPaper.className.trim().toLowerCase();
    const matched = students.filter((s) =>
      (s.subtitle || '').toLowerCase().includes(clsLower)
    );
    return matched.length > 0 ? matched : students;
  }, [activeMarksPaper, students, showAllStudentsInMarks]);

  const getExistingPaperMark = (studentId: string, paper: ExamPaperData): { raw: number | null; pct: number | null } => {
    const examType = resolveMarksExamType(paper.examCategory, paper.linkedExamType);
    const termId = paper.termId || defaultTerm.id;
    const found = markEntries.find(
      (m) =>
        m.schoolMeta?.studentId === studentId &&
        (m.schoolMeta?.examPaperId === paper.id ||
          (m.schoolMeta?.termId === termId &&
            m.schoolMeta?.examType === examType &&
            String(m.schoolMeta?.subject || '').toLowerCase() === paper.subject.toLowerCase()))
    );
    if (!found) return { raw: null, pct: null };
    const pct = Number(found.amount);
    const rawFromMeta =
      found.schoolMeta?.rawScore !== undefined ? Number(found.schoolMeta.rawScore) : null;
    if (rawFromMeta !== null && Number.isFinite(rawFromMeta)) {
      return { raw: rawFromMeta, pct: Number.isFinite(pct) ? pct : null };
    }
    const maxMarks = Math.max(1, computeExamTotalMarks(paper));
    const derivedRaw = Number.isFinite(pct) ? Math.round((pct / 100) * maxMarks * 10) / 10 : null;
    return { raw: derivedRaw, pct: Number.isFinite(pct) ? pct : null };
  };

  // =========================================================================
  // HANDLERS: PAPERS CRUD & EDITOR ACTIONS
  // =========================================================================
  const startNewPaper = () => {
    if (!canCreatePaper) {
      showToast('You do not have permission to create papers.');
      return;
    }
    setDraftPaper(createBlankPaper());
    setEditingPaperExists(false);
    setTab('editor');
  };

  const openPaperInEditor = (paper: ExamPaperData) => {
    setDraftPaper(JSON.parse(JSON.stringify(paper)));
    setEditingPaperExists(true);
    setTab('editor');
  };

  const savePaperToStorage = (overrideStatus?: ExamPaperStatus) => {
    if (!draftPaper.title.trim()) {
      showToast('Enter an examination name.');
      return false;
    }
    if (!draftPaper.subject.trim()) {
      showToast('Select or enter a subject.');
      return false;
    }
    if (!draftPaper.className.trim()) {
      showToast('Select or enter a class.');
      return false;
    }

    const nextStatus = overrideStatus || draftPaper.status;
    const total = computeExamTotalMarks(draftPaper);
    const termObj = terms.find((t) => t.id === draftPaper.termId);
    const finalPaper: ExamPaperData = {
      ...draftPaper,
      status: nextStatus,
      termName: termObj?.name || draftPaper.termName || defaultTerm.name,
      academicYear: draftPaper.academicYear || termObj?.academicYear || defaultTerm.academicYear,
      linkedExamType: resolveMarksExamType(draftPaper.examCategory, draftPaper.linkedExamType),
      authorId: draftPaper.authorId || currentActorId,
      authorName: draftPaper.authorName || currentActorName,
      updatedAt: new Date().toISOString(),
    };

    saveSchoolRecord(
      {
        id: finalPaper.id,
        sectionKey: SCHOOL_SECTION_KEYS.EX_PAPERS,
        title: finalPaper.title.trim(),
        subtitle: `${[finalPaper.className, finalPaper.stream].filter(Boolean).join(' · ')} · ${finalPaper.subject}`,
        category: finalPaper.subject,
        amount: total,
        date: finalPaper.examDate || todayIsoDate(),
        status: nextStatus,
        schoolMeta: {
          ...finalPaper,
        },
        createdAt: editingPaperExists ? finalPaper.createdAt : undefined,
      },
      {
        module: 'Tests & Exams',
        action: editingPaperExists ? 'edited' : 'added',
        summary: `${editingPaperExists ? 'Updated' : 'Created'} ${finalPaper.title} (${finalPaper.className} · ${finalPaper.subject})`,
      }
    );

    setDraftPaper(finalPaper);
    setEditingPaperExists(true);
    showToast(
      nextStatus === 'Finalized'
        ? 'Examination paper finalized & saved!'
        : 'Examination draft saved!'
    );
    reload();
    return true;
  };

  const handleDuplicatePaper = (paper: ExamPaperData) => {
    if (!canCreatePaper) {
      showToast('Permission required to duplicate papers.');
      return;
    }
    const now = new Date().toISOString();
    const copy: ExamPaperData = {
      ...JSON.parse(JSON.stringify(paper)),
      id: makeSchoolRecordId('exam'),
      title: `${paper.title} (Copy)`,
      status: 'Draft',
      authorId: currentActorId,
      authorName: currentActorName,
      createdAt: now,
      updatedAt: now,
    };
    saveSchoolRecord(
      {
        id: copy.id,
        sectionKey: SCHOOL_SECTION_KEYS.EX_PAPERS,
        title: copy.title,
        subtitle: `${[copy.className, copy.stream].filter(Boolean).join(' · ')} · ${copy.subject}`,
        category: copy.subject,
        amount: computeExamTotalMarks(copy),
        date: copy.examDate || todayIsoDate(),
        status: 'Draft',
        schoolMeta: copy,
      },
      {
        module: 'Tests & Exams',
        action: 'added',
        summary: `Duplicated exam "${paper.title}"`,
      }
    );
    showToast('Paper duplicated as Draft.');
    reload();
  };

  const handleDirectDownloadPdf = async (paper: ExamPaperData) => {
    const res = await downloadExamPaperPdf(paper, business);
    showToast(res.success ? 'Examination PDF downloaded.' : res.message || 'Could not save PDF.');
  };

  // =========================================================================
  // HANDLERS: SECTIONS & QUESTIONS IN EDITOR
  // =========================================================================
  const openAddSectionModal = () => {
    const nextLetter = String.fromCharCode(65 + draftPaper.sections.length);
    setSecEditingId(null);
    setSecTitle(`Section ${nextLetter}`);
    setSecInstructions('');
    setSecModalOpen(true);
  };

  const openEditSectionModal = (sec: ExamSection) => {
    setSecEditingId(sec.id);
    setSecTitle(sec.title);
    setSecInstructions(sec.instructions || '');
    setSecModalOpen(true);
  };

  const handleSaveSectionModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!secTitle.trim()) {
      showToast('Enter a section title.');
      return;
    }
    if (secEditingId) {
      setDraftPaper((prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === secEditingId
            ? { ...s, title: secTitle.trim(), instructions: secInstructions.trim() }
            : s
        ),
      }));
    } else {
      setDraftPaper((prev) => ({
        ...prev,
        sections: [
          ...prev.sections,
          {
            id: makeExamLocalId('sec'),
            title: secTitle.trim(),
            instructions: secInstructions.trim(),
            questions: [],
          },
        ],
      }));
    }
    setSecModalOpen(false);
  };

  const moveSection = (secIdx: number, dir: -1 | 1) => {
    const targetIdx = secIdx + dir;
    if (targetIdx < 0 || targetIdx >= draftPaper.sections.length) return;
    setDraftPaper((prev) => {
      const next = [...prev.sections];
      const [moved] = next.splice(secIdx, 1);
      next.splice(targetIdx, 0, moved);
      return { ...prev, sections: next };
    });
  };

  const removeSection = (secId: string) => {
    if (draftPaper.sections.length <= 1) {
      showToast('An examination needs at least one section.');
      return;
    }
    setDraftPaper((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== secId),
    }));
  };

  const moveQuestion = (secId: string, qIdx: number, dir: -1 | 1) => {
    setDraftPaper((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => {
        if (sec.id !== secId) return sec;
        const targetIdx = qIdx + dir;
        if (targetIdx < 0 || targetIdx >= sec.questions.length) return sec;
        const nextQs = [...sec.questions];
        const [moved] = nextQs.splice(qIdx, 1);
        nextQs.splice(targetIdx, 0, moved);
        return { ...sec, questions: nextQs };
      }),
    }));
  };

  const duplicateQuestionInSection = (secId: string, q: ExamQuestion) => {
    const copy: ExamQuestion = {
      ...JSON.parse(JSON.stringify(q)),
      id: makeExamLocalId('q'),
    };
    setDraftPaper((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) =>
        sec.id === secId ? { ...sec, questions: [...sec.questions, copy] } : sec
      ),
    }));
  };

  const removeQuestionFromSection = (secId: string, qId: string) => {
    setDraftPaper((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) =>
        sec.id === secId
          ? { ...sec, questions: sec.questions.filter((q) => q.id !== qId) }
          : sec
      ),
    }));
  };

  const saveQuestionRecordToBank = (
    question: ExamQuestion,
    meta: {
      id?: string;
      subject: string;
      className: string;
      topic: string;
      difficulty: QuestionDifficulty;
      createdAt?: string;
    }
  ) => {
    saveSchoolRecord(
      {
        id: meta.id || makeSchoolRecordId('qbank'),
        sectionKey: SCHOOL_SECTION_KEYS.EX_QUESTIONS,
        title: question.prompt.slice(0, 80) || question.mathFormula || 'Question',
        subtitle: meta.className || 'All Classes',
        category: meta.subject || 'General',
        amount: question.marks,
        status: meta.difficulty,
        schoolMeta: {
          subject: meta.subject || 'General',
          className: meta.className || 'All Classes',
          topic: meta.topic || '',
          difficulty: meta.difficulty,
          authorId: currentActorId,
          authorName: currentActorName,
          question,
        },
        createdAt: meta.createdAt,
      },
      {
        module: 'Question Bank',
        action: meta.id ? 'edited' : 'added',
        summary: `${meta.id ? 'Updated' : 'Saved'} ${QUESTION_TYPE_SHORT_LABELS[question.type]} question in ${meta.subject || 'General'}`,
      }
    );
  };

  const handleSaveQuestionFromModal = (payload: {
    question: ExamQuestion;
    alsoSaveToBank?: boolean;
    bankSubject?: string;
    bankClassName?: string;
    bankTopic?: string;
    bankDifficulty?: QuestionDifficulty;
  }) => {
    if (qModalBankMode) {
      saveQuestionRecordToBank(payload.question, {
        id: qEditingBankRecord?.id,
        subject: payload.bankSubject || genSubject || 'General',
        className: payload.bankClassName || 'All Classes',
        topic: payload.bankTopic || '',
        difficulty: payload.bankDifficulty || 'Medium',
        createdAt: qEditingBankRecord?.createdAt,
      });
      setQModalOpen(false);
      setQEditingBankRecord(null);
      showToast(qEditingBankRecord ? 'Bank question updated.' : 'Question saved to Question Bank.');
      reload();
      return;
    }

    setDraftPaper((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => {
        if (sec.id !== qTargetSectionId) return sec;
        const exists = sec.questions.some((q) => q.id === payload.question.id);
        return {
          ...sec,
          questions: exists
            ? sec.questions.map((q) => (q.id === payload.question.id ? payload.question : q))
            : [...sec.questions, payload.question],
        };
      }),
    }));

    if (payload.alsoSaveToBank) {
      saveQuestionRecordToBank(
        { ...payload.question, id: makeExamLocalId('q') },
        {
          subject: payload.bankSubject || draftPaper.subject || 'General',
          className: payload.bankClassName || draftPaper.className || 'All Classes',
          topic: payload.bankTopic || payload.question.topic || '',
          difficulty: payload.bankDifficulty || payload.question.difficulty || 'Medium',
        }
      );
      showToast('Question saved to paper & Question Bank.');
      reload();
    } else {
      showToast(qEditingQuestion ? 'Question updated.' : 'Question added to section.');
    }

    setQModalOpen(false);
    setQEditingQuestion(null);
  };

  const handleInsertSelectedFromBank = () => {
    if (!bankPickerSectionId || bankPickerSelected.size === 0) return;
    const picked = bankQuestions
      .filter((b) => bankPickerSelected.has(b.id))
      .map((b) => ({
        ...JSON.parse(JSON.stringify(b.question)),
        id: makeExamLocalId('q'),
      }));

    setDraftPaper((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) =>
        sec.id === bankPickerSectionId
          ? { ...sec, questions: [...sec.questions, ...picked] }
          : sec
      ),
    }));
    showToast(`Added ${picked.length} question${picked.length === 1 ? '' : 's'} from Question Bank.`);
    setBankPickerSelected(new Set());
    setBankPickerSectionId(null);
  };

  // =========================================================================
  // HANDLER: PAPER GENERATOR
  // =========================================================================
  const handleGeneratePaper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreatePaper) {
      showToast('Permission required to generate exam papers.');
      return;
    }
    if (genMatchingPool.length === 0) {
      showToast('No Question Bank items match those filters yet. Add questions to the bank first.');
      return;
    }

    const wantedCount = Math.max(1, Math.min(80, Number(genCount) || 10));
    const targetMarks = Math.max(5, Number(genTotalMarks) || 50);

    // Score/rank pool according to difficulty preference and shuffle slightly within buckets
    const weightFor = (d: QuestionDifficulty) => {
      if (genDifficultyMix === 'balanced') return 1;
      return d === genDifficultyMix ? 3 : 1;
    };
    const weighted = [...genMatchingPool].sort((a, b) => {
      const diff = weightFor(b.difficulty) - weightFor(a.difficulty);
      if (diff !== 0) return diff;
      return Math.random() - 0.5;
    });

    const chosen = weighted.slice(0, wantedCount).map((b) => ({
      ...JSON.parse(JSON.stringify(b.question)) as ExamQuestion,
      id: makeExamLocalId('q'),
    }));

    // Proportionally adjust marks so sum approximates targetMarks nicely
    const rawSum = chosen.reduce((s, q) => s + Math.max(1, Number(q.marks) || 1), 0);
    if (rawSum > 0 && rawSum !== targetMarks) {
      const ratio = targetMarks / rawSum;
      let running = 0;
      chosen.forEach((q, idx) => {
        if (idx === chosen.length - 1) {
          q.marks = Math.max(1, targetMarks - running);
        } else {
          const scaled = Math.max(1, Math.round((Number(q.marks) || 1) * ratio));
          q.marks = scaled;
          running += scaled;
        }
      });
    }

    // Group into logical Section A (Objective) & Section B (Structured / Essay)
    const objectiveTypes = new Set<ExamQuestionType>(['mcq', 'true_false', 'fill_blank', 'matching']);
    const secAQs = chosen.filter((q) => objectiveTypes.has(q.type));
    const secBQs = chosen.filter((q) => !objectiveTypes.has(q.type));

    const sections: ExamSection[] = [];
    if (secAQs.length > 0 && secBQs.length > 0) {
      sections.push({
        id: makeExamLocalId('sec'),
        title: 'Section A — Objective & Short Questions',
        instructions: 'Answer all questions in this section.',
        questions: secAQs,
      });
      sections.push({
        id: makeExamLocalId('sec'),
        title: 'Section B — Structured, Math & Essay Questions',
        instructions: 'Show all clear steps and explanations.',
        questions: secBQs,
      });
    } else {
      sections.push({
        id: makeExamLocalId('sec'),
        title: 'Section A',
        instructions: 'Attempt all questions carefully.',
        questions: chosen,
      });
    }

    const now = new Date().toISOString();
    const generated: ExamPaperData = {
      id: makeSchoolRecordId('exam'),
      title: genTitle.trim() || 'Generated Examination',
      examCategory: EXAM_CATEGORIES.includes(genTitle.trim() as any)
        ? genTitle.trim()
        : 'Custom',
      academicYear: defaultTerm.academicYear || String(new Date().getFullYear()),
      termId: defaultTerm.id,
      termName: defaultTerm.name,
      className: genClass || classOptions[0] || '',
      stream: '',
      subject: genSubject || chosen[0]?.topic || subjectOptions[0] || '',
      examDate: '',
      duration: genDuration.trim() || '1 Hour 30 Minutes',
      totalMarksOverride: null,
      instructions:
        '1. Write your Name and Admission Number clearly.\n2. Answer all questions in the spaces provided.',
      examinerName: currentActorName,
      authorId: currentActorId,
      authorName: currentActorName,
      status: 'Draft',
      sections,
      format: { ...DEFAULT_FORMAT_SETTINGS },
      linkedExamType: resolveMarksExamType(genTitle),
      createdAt: now,
      updatedAt: now,
    };

    setDraftPaper(generated);
    setEditingPaperExists(false);
    setTab('editor');
    showToast(`Generated draft paper with ${chosen.length} questions (${computeExamTotalMarks(generated)} marks). Review & save!`);
  };

  // =========================================================================
  // HANDLER: SAVE MARKS TO MARKS & GRADING
  // =========================================================================
  const handleSavePaperMarks = () => {
    if (!activeMarksPaper) return;
    if (!adminPerms.add && !adminPerms.edit) {
      showToast('Permission required to record marks.');
      return;
    }

    const maxMarks = Math.max(1, computeExamTotalMarks(activeMarksPaper));
    const examType = resolveMarksExamType(
      activeMarksPaper.examCategory,
      activeMarksPaper.linkedExamType
    );
    const termId = activeMarksPaper.termId || defaultTerm.id;
    const termName =
      terms.find((t) => t.id === termId)?.name || activeMarksPaper.termName || defaultTerm.name;

    let savedCount = 0;
    for (const stu of marksStudents) {
      const key = `${activeMarksPaper.id}::${stu.id}`;
      const rawStr = rawScoreDrafts[key];
      if (rawStr === undefined || rawStr.trim() === '') continue;
      const rawVal = Math.max(0, Math.min(maxMarks, Number(rawStr)));
      if (!Number.isFinite(rawVal)) continue;

      const pct = Math.min(100, Math.max(0, Math.round((rawVal / maxMarks) * 100)));
      const { level, scale, matchedCls } = resolveExamStudentScale(stu, activeMarksPaper.className);
      const band = resolveGrade(pct, scale.bands);
      const usesPts = scaleUsesPoints(scale);

      const existing = markEntries.find(
        (m) =>
          m.schoolMeta?.studentId === stu.id &&
          (m.schoolMeta?.examPaperId === activeMarksPaper.id ||
            (m.schoolMeta?.termId === termId &&
              m.schoolMeta?.examType === examType &&
              String(m.schoolMeta?.subject || '').toLowerCase() ===
                activeMarksPaper.subject.toLowerCase()))
      );

      const matchedCustomExamType = activeCustomExamTypes.find(
        (et) => et.name.trim().toLowerCase() === examType.trim().toLowerCase()
      );

      saveSchoolRecord({
        id: existing?.id || makeSchoolRecordId('mark'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_ENTRIES,
        title: `${stu.title} · ${activeMarksPaper.subject}`,
        subtitle: `${termName} · ${examType}`,
        category: stu.subtitle || activeMarksPaper.className || 'Class',
        amount: pct,
        date: todayIsoDate(),
        status: scale.numericOnly ? `${pct}/100` : band.grade,
        schoolMeta: {
          studentId: stu.id,
          termId,
          termName,
          examType,
          examTypeId: matchedCustomExamType?.id || undefined,
          includeInFinal: matchedCustomExamType ? matchedCustomExamType.includeInFinal : true,
          includeInReportCard: matchedCustomExamType ? matchedCustomExamType.includeInReportCard : undefined,
          subject: activeMarksPaper.subject,
          grade: scale.numericOnly ? `${pct}/100` : band.grade,
          points: usesPts ? band.points : undefined,
          remark: band.remark,
          descriptor: band.descriptor || undefined,
          scaleName: scale.name,
          educationLevel: level,
          classId: matchedCls?.id,
          examPaperId: activeMarksPaper.id,
          examPaperTitle: activeMarksPaper.title,
          rawScore: rawVal,
          maxMarks,
        },
        createdAt: existing?.createdAt,
      });
      savedCount += 1;
    }

    if (savedCount === 0) {
      showToast(`Enter at least one student mark (0–${maxMarks}) before saving.`);
      return;
    }

    StorageService.logActivity({
      module: 'Marks & Grading',
      action: 'edited',
      summary: `Transferred ${savedCount} script score(s) from "${activeMarksPaper.title}" (${activeMarksPaper.subject})`,
    });
    setRawScoreDrafts({});
    showToast(`Saved & synced ${savedCount} mark${savedCount === 1 ? '' : 's'} to Marks & Grading!`);
    reload();
  };

  // =========================================================================
  // COMPUTED STATS
  // =========================================================================
  const finalizedCount = papers.filter((p) => p.status === 'Finalized').length;
  const markedPapersCount = useMemo(() => {
    const ids = new Set(
      markEntries.map((m) => m.schoolMeta?.examPaperId).filter(Boolean)
    );
    return ids.size;
  }, [markEntries]);

  return (
    <div className="space-y-4">
      <SchoolTermBar terms={terms} activeTerm={activeTerm} onSelectTerm={setActiveTerm} compact />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Exam Papers" value={papers.length} sub={`${finalizedCount} finalized`} tone="emerald" />
        <SchoolStatCard label="Question Bank" value={bankQuestions.length} sub={`${subjectOptions.length} subjects`} tone="blue" />
        <SchoolStatCard label="Classes" value={classOptions.length} sub="Synced from Classes" tone="indigo" />
        <SchoolStatCard label="Marked Exams" value={markedPapersCount} sub="Synced to Grading" tone="violet" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchoolSubTabs<ExamsTab>
          active={tab}
          onChange={setTab}
          tabs={[
            { key: 'papers', label: 'Exam Papers', count: papers.length },
            { key: 'editor', label: editingPaperExists ? 'Edit Paper' : 'Create Paper' },
            { key: 'bank', label: 'Question Bank', count: bankQuestions.length },
            { key: 'generator', label: 'Paper Generator' },
            { key: 'marks', label: 'Record Marks' },
          ]}
        />
        {tab === 'papers' && canCreatePaper && (
          <button type="button" onClick={startNewPaper} className={schoolPrimaryBtnCls}>
            <Plus className="w-3.5 h-3.5" />
            <span>New Exam Paper</span>
          </button>
        )}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: EXAMINATION MANAGEMENT                                       */}
      {/* =================================================================== */}
      {tab === 'papers' && (
        <div className="space-y-3">
          <div className={`${schoolCardCls} space-y-2.5`}>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={paperSearch}
                  onChange={(e) => setPaperSearch(e.target.value)}
                  placeholder="Search paper title, subject, class or teacher..."
                  className={`${schoolInputCls} pl-8`}
                />
              </div>
              <div className="flex gap-1.5">
                {(['all', 'mine'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setFilterTeacherScope(sc)}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                      filterTeacherScope === sc
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {sc === 'all' ? 'All Teachers' : 'My Papers'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className={schoolInputCls}
              >
                <option value="all">All Classes</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                className={schoolInputCls}
              >
                <option value="all">All Subjects</option>
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className={schoolInputCls}
              >
                <option value="all">All Academic Years</option>
                {academicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'all' | ExamPaperStatus)}
                className={schoolInputCls}
              >
                <option value="all">All Statuses</option>
                <option value="Draft">Drafts</option>
                <option value="Finalized">Finalized</option>
              </select>
            </div>
          </div>

          {groupedPapers.length === 0 ? (
            <SchoolEmptyState
              icon={FileText}
              title="No Examination Papers Yet"
              description="Create a formatted examination paper from scratch or assemble one automatically from your Question Bank."
              actionLabel={canCreatePaper ? 'Create First Exam Paper' : undefined}
              onAction={startNewPaper}
            />
          ) : (
            groupedPapers.map((group) => (
              <div key={group.label} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {group.label}
                  </h3>
                  <span className="text-[10.5px] font-bold text-slate-400">
                    {group.items.length} paper{group.items.length === 1 ? '' : 's'}
                  </span>
                </div>

                {group.items.map((paper) => {
                  const totalMarks = computeExamTotalMarks(paper);
                  const qCount = countExamQuestions(paper);
                  return (
                    <div key={paper.id} className={`${schoolCardCls} space-y-2.5`}>
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                              {paper.title}
                            </h4>
                            <SchoolBadge
                              label={paper.status}
                              tone={paper.status === 'Finalized' ? 'emerald' : 'amber'}
                            />
                            <SchoolBadge label={paper.subject || 'Subject'} tone="indigo" />
                            <SchoolBadge
                              label={[paper.className, paper.stream].filter(Boolean).join(' · ') || 'Class'}
                              tone="slate"
                            />
                          </div>
                          <p className="text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {paper.sections.length} section{paper.sections.length === 1 ? '' : 's'} ·{' '}
                            {qCount} question{qCount === 1 ? '' : 's'} ·{' '}
                            <strong className="text-slate-800 dark:text-slate-200">{totalMarks} Marks</strong> ·{' '}
                            {paper.duration || '—'} · Examiner: {paper.examinerName || '—'}
                          </p>
                          <p className="text-[10.5px] text-slate-400 tabular-nums">
                            Created {formatShortDate(paper.createdAt)} · Updated{' '}
                            {formatShortDate(paper.updatedAt)} · Paper Size:{' '}
                            {paper.format.paperSize.toUpperCase()}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewPaper(paper)}
                            className={schoolPrimaryBtnCls}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview &amp; Print</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDirectDownloadPdf(paper)}
                            className={schoolSecondaryBtnCls}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          {canEditPaper(paper) && (
                            <button
                              type="button"
                              onClick={() => openPaperInEditor(paper)}
                              className={schoolSecondaryBtnCls}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMarksPaperId(paper.id);
                              setTab('marks');
                            }}
                            className={schoolSecondaryBtnCls}
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>Marks</span>
                          </button>
                          {canCreatePaper && (
                            <button
                              type="button"
                              onClick={() => handleDuplicatePaper(paper)}
                              title="Duplicate Paper"
                              className={schoolSecondaryBtnCls}
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeletePaper(paper) && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  id: paper.id,
                                  kind: 'paper',
                                  label: `"${paper.title}"`,
                                })
                              }
                              title="Delete Paper"
                              className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: PAPER EDITOR & QUESTION BUILDER                              */}
      {/* =================================================================== */}
      {tab === 'editor' && (
        <div className="space-y-3">
          {/* Top Action Bar */}
          <div className={`${schoolCardCls} flex flex-wrap items-center justify-between gap-2`}>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {editingPaperExists ? 'Editing Examination Paper' : 'New Examination Paper'}
              </h3>
              <p className="text-[11px] text-slate-500 tabular-nums">
                Auto Total: <strong>{computeExamAutoMarks(draftPaper)} Marks</strong> ·{' '}
                {countExamQuestions(draftPaper)} questions · Active Total:{' '}
                <strong className="text-[#0E6A33] dark:text-emerald-400">
                  {computeExamTotalMarks(draftPaper)} Marks
                </strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewPaper(draftPaper)}
                className={schoolSecondaryBtnCls}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Preview / Print / PDF</span>
              </button>
              <button
                type="button"
                onClick={() => savePaperToStorage('Draft')}
                className={schoolSecondaryBtnCls}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                onClick={() => savePaperToStorage('Finalized')}
                className={schoolPrimaryBtnCls}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Finalize Paper</span>
              </button>
            </div>
          </div>

          {/* Paper Details */}
          <div className={`${schoolCardCls} space-y-3`}>
            <div>
              <label className={schoolLabelCls}>Quick Exam Name Templates</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {EXAM_CATEGORIES.filter((c) => c !== 'Custom').map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setDraftPaper((prev) => ({
                        ...prev,
                        examCategory: cat,
                        title: `${cat} Examination`,
                        linkedExamType: resolveMarksExamType(cat),
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      draftPaper.examCategory === cat
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <label className={schoolLabelCls}>Examination Title *</label>
              <input
                type="text"
                value={draftPaper.title}
                onChange={(e) => setDraftPaper((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. Midterm Examination"
                className={schoolInputCls}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className={schoolLabelCls}>Academic Year (Calendar)</label>
                <CalendarYearPicker
                  value={normalizeCanonicalYear(draftPaper.academicYear)}
                  onChange={(yr) =>
                    setDraftPaper((prev) => ({ ...prev, academicYear: yr }))
                  }
                  title="Select Exam Academic Year"
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Academic Term</label>
                <select
                  value={draftPaper.termId}
                  onChange={(e) => {
                    const t = terms.find((item) => item.id === e.target.value);
                    setDraftPaper((prev) => ({
                      ...prev,
                      termId: e.target.value,
                      termName: t?.name || prev.termName,
                      academicYear: t ? resolveTermAcademicYear(t) : prev.academicYear,
                    }));
                  }}
                  className={schoolInputCls}
                >
                  {terms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({resolveTermAcademicYear(t)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={schoolLabelCls}>Marks &amp; Grading Category</label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={draftPaper.linkedExamType || resolveMarksExamType(draftPaper.examCategory)}
                    onChange={(e) => {
                      if (e.target.value === '__add_custom_exam_type__') {
                        setCustomExamTypeName('');
                        setCustomExamTypeMaxMarks('100');
                        setCustomExamTypeModalOpen(true);
                        return;
                      }
                      setDraftPaper((prev) => ({ ...prev, linkedExamType: e.target.value }));
                    }}
                    className={`${schoolInputCls} flex-1 min-w-0`}
                  >
                    {activeCustomExamTypes.length > 0 && (
                      <optgroup label="Custom Examination Types">
                        {activeCustomExamTypes.map((et) => (
                          <option key={et.id} value={et.name}>
                            {et.name} ({et.maxMarks}m)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Standard Exam Types">
                      {MARKS_EXAM_TYPES.map((mt) => (
                        <option key={mt} value={mt}>
                          {mt}
                        </option>
                      ))}
                    </optgroup>
                    {(adminPerms.add || adminPerms.edit) && (
                      <optgroup label="Custom">
                        <option value="__add_custom_exam_type__">
                          + Add Custom Exam Type...
                        </option>
                      </optgroup>
                    )}
                  </select>
                  {(adminPerms.add || adminPerms.edit) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomExamTypeName('');
                        setCustomExamTypeMaxMarks('100');
                        setCustomExamTypeModalOpen(true);
                      }}
                      className={`${schoolSecondaryBtnCls} shrink-0 whitespace-nowrap`}
                      title="Add a custom exam type (e.g. Weekly Test, Monthly Test)"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
                      <span>Add Custom</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className={schoolLabelCls}>Class *</label>
                <select
                  value={draftPaper.className}
                  onChange={(e) =>
                    setDraftPaper((prev) => ({ ...prev, className: e.target.value }))
                  }
                  className={schoolInputCls}
                >
                  <option value="">
                    {classOptions.length === 0 ? 'Create classes first...' : 'Select class...'}
                  </option>
                  {draftPaper.className &&
                    !classOptions.some((c) => c.toLowerCase() === draftPaper.className.toLowerCase()) && (
                      <option value={draftPaper.className}>{draftPaper.className} (Legacy)</option>
                    )}
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {classOptions.length === 0 && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                    Create classes in Classes &amp; Teachers first.
                  </p>
                )}
              </div>
              <div>
                <label className={schoolLabelCls}>Stream (Optional)</label>
                <input
                  type="text"
                  value={draftPaper.stream || ''}
                  onChange={(e) => setDraftPaper((prev) => ({ ...prev, stream: e.target.value }))}
                  placeholder="e.g. East, Blue, Science"
                  className={schoolInputCls}
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Subject *</label>
                <select
                  value={draftPaper.subject}
                  onChange={(e) => setDraftPaper((prev) => ({ ...prev, subject: e.target.value }))}
                  className={schoolInputCls}
                >
                  <option value="">
                    {subjectOptions.length === 0 ? 'Create subjects on Home first...' : 'Select subject...'}
                  </option>
                  {draftPaper.subject &&
                    !subjectOptions.some((s) => s.toLowerCase() === draftPaper.subject.toLowerCase()) && (
                      <option value={draftPaper.subject}>{draftPaper.subject} (Legacy)</option>
                    )}
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {subjectOptions.length === 0 && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                    Create subjects in Home → Subjects first.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className={schoolLabelCls}>Duration</label>
                <input
                  type="text"
                  value={draftPaper.duration}
                  onChange={(e) => setDraftPaper((prev) => ({ ...prev, duration: e.target.value }))}
                  placeholder="e.g. 2 Hours"
                  className={schoolInputCls}
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Exam Date (Optional)</label>
                <input
                  type="date"
                  value={draftPaper.examDate || ''}
                  onChange={(e) => setDraftPaper((prev) => ({ ...prev, examDate: e.target.value }))}
                  className={schoolInputCls}
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Total Marks Override</label>
                <input
                  type="number"
                  min={0}
                  value={draftPaper.totalMarksOverride ?? ''}
                  onChange={(e) =>
                    setDraftPaper((prev) => ({
                      ...prev,
                      totalMarksOverride: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                  placeholder={`Auto (${computeExamAutoMarks(draftPaper)})`}
                  className={schoolInputCls}
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Teacher / Examiner</label>
                <select
                  value={draftPaper.examinerName}
                  onChange={(e) =>
                    setDraftPaper((prev) => ({ ...prev, examinerName: e.target.value }))
                  }
                  className={schoolInputCls}
                >
                  <option value="">
                    {examinerSuggestions.length === 0 ? 'Add teachers in Staff first...' : 'Select teacher...'}
                  </option>
                  {draftPaper.examinerName &&
                    !examinerSuggestions.some(
                      (ex) => ex.toLowerCase() === draftPaper.examinerName.toLowerCase()
                    ) && (
                      <option value={draftPaper.examinerName}>{draftPaper.examinerName} (Legacy)</option>
                    )}
                  {examinerSuggestions.map((ex) => (
                    <option key={ex} value={ex}>
                      {ex}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={schoolLabelCls}>General Examination Instructions</label>
              <textarea
                rows={3}
                value={draftPaper.instructions}
                onChange={(e) =>
                  setDraftPaper((prev) => ({ ...prev, instructions: e.target.value }))
                }
                placeholder="Instructions printed at the top of the exam paper..."
                className={schoolInputCls}
              />
            </div>

            {/* Formatting & Appearance Drawer */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5">
              <button
                type="button"
                onClick={() => setFormatPanelOpen((v) => !v)}
                className="text-xs font-extrabold text-[#0E6A33] dark:text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>
                  {formatPanelOpen ? 'Hide' : 'Customize'} Paper Appearance &amp; Print Layout
                </span>
              </button>

              {formatPanelOpen && (
                <div className="mt-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div>
                      <label className={schoolLabelCls}>Paper Size</label>
                      <select
                        value={draftPaper.format.paperSize}
                        onChange={(e) =>
                          setDraftPaper((prev) => ({
                            ...prev,
                            format: { ...prev.format, paperSize: e.target.value as ExamPaperSize },
                          }))
                        }
                        className={schoolInputCls}
                      >
                        <option value="a4">A4</option>
                        <option value="letter">Letter</option>
                        <option value="legal">Legal</option>
                      </select>
                    </div>
                    <div>
                      <label className={schoolLabelCls}>Typography</label>
                      <select
                        value={draftPaper.format.fontStyle}
                        onChange={(e) =>
                          setDraftPaper((prev) => ({
                            ...prev,
                            format: {
                              ...prev.format,
                              fontStyle: e.target.value as 'serif' | 'sans',
                            },
                          }))
                        }
                        className={schoolInputCls}
                      >
                        <option value="serif">Formal Serif</option>
                        <option value="sans">Clean Sans</option>
                      </select>
                    </div>
                    <div>
                      <label className={schoolLabelCls}>Font Scale</label>
                      <select
                        value={draftPaper.format.fontSize}
                        onChange={(e) =>
                          setDraftPaper((prev) => ({
                            ...prev,
                            format: {
                              ...prev.format,
                              fontSize: e.target.value as 'compact' | 'standard' | 'large',
                            },
                          }))
                        }
                        className={schoolInputCls}
                      >
                        <option value="compact">Compact</option>
                        <option value="standard">Standard</option>
                        <option value="large">Large Print</option>
                      </select>
                    </div>
                    <div>
                      <label className={schoolLabelCls}>Header Style</label>
                      <select
                        value={draftPaper.format.headerStyle}
                        onChange={(e) =>
                          setDraftPaper((prev) => ({
                            ...prev,
                            format: {
                              ...prev.format,
                              headerStyle: e.target.value as 'classic' | 'modern' | 'minimal',
                            },
                          }))
                        }
                        className={schoolInputCls}
                      >
                        <option value="classic">Classic Centered</option>
                        <option value="modern">Modern Banner</option>
                        <option value="minimal">Minimal Compact</option>
                      </select>
                    </div>
                    <div>
                      <label className={schoolLabelCls}>Page Border</label>
                      <select
                        value={draftPaper.format.borderStyle}
                        onChange={(e) =>
                          setDraftPaper((prev) => ({
                            ...prev,
                            format: {
                              ...prev.format,
                              borderStyle: e.target.value as 'none' | 'subtle' | 'double',
                            },
                          }))
                        }
                        className={schoolInputCls}
                      >
                        <option value="subtle">Subtle Frame</option>
                        <option value="double">Double Academic</option>
                        <option value="none">No Border</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs font-bold text-slate-700 dark:text-slate-200">
                    {(
                      [
                        ['showLogo', 'School Logo'],
                        ['showStudentInfoBox', 'Student Name & Adm Box'],
                        ['showAnswerSpaces', 'Ruled Answer Lines'],
                        ['showMarksPerQuestion', 'Question Marks'],
                        ['showPageNumbers', 'Page Numbers'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftPaper.format[key]}
                          onChange={(e) =>
                            setDraftPaper((prev) => ({
                              ...prev,
                              format: { ...prev.format, [key]: e.target.checked },
                            }))
                          }
                          className="rounded accent-[#0E6A33]"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>

                  <div>
                    <label className={schoolLabelCls}>Footer Text / School Motto</label>
                    <input
                      type="text"
                      value={draftPaper.format.footerText}
                      onChange={(e) =>
                        setDraftPaper((prev) => ({
                          ...prev,
                          format: { ...prev.format, footerText: e.target.value },
                        }))
                      }
                      placeholder="e.g. Strive for Excellence"
                      className={schoolInputCls}
                    />
                  </div>

                  {/* Institution & Practical Assessment Settings (optional) */}
                  <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                    <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                      Institution &amp; Practical Assessment (Optional)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className={schoolLabelCls}>Institution Type</label>
                        <select
                          value={draftPaper.institutionType || ''}
                          onChange={(e) =>
                            setDraftPaper((prev) => ({
                              ...prev,
                              institutionType: (e.target.value || undefined) as ExamInstitutionType | undefined,
                            }))
                          }
                          className={schoolInputCls}
                        >
                          <option value="">Default (School)</option>
                          {(Object.keys(INSTITUTION_TYPE_LABELS) as ExamInstitutionType[]).map((it) => (
                            <option key={it} value={it}>
                              {INSTITUTION_TYPE_LABELS[it]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={schoolLabelCls}>Assessment Type</label>
                        <select
                          value={draftPaper.assessmentMode || ''}
                          onChange={(e) =>
                            setDraftPaper((prev) => ({
                              ...prev,
                              assessmentMode: (e.target.value || undefined) as ExamAssessmentMode | undefined,
                            }))
                          }
                          className={schoolInputCls}
                        >
                          <option value="">Written Examination (Default)</option>
                          {(Object.keys(ASSESSMENT_MODE_LABELS) as ExamAssessmentMode[]).map((am) => (
                            <option key={am} value={am}>
                              {ASSESSMENT_MODE_LABELS[am]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={schoolLabelCls}>Department / Faculty (Optional)</label>
                        <input
                          type="text"
                          value={draftPaper.department || ''}
                          onChange={(e) =>
                            setDraftPaper((prev) => ({ ...prev, department: e.target.value }))
                          }
                          placeholder="e.g. Science, Electrical Eng."
                          className={schoolInputCls}
                        />
                      </div>
                      <div>
                        <label className={schoolLabelCls}>Programme / Course (Optional)</label>
                        <input
                          type="text"
                          value={draftPaper.programme || ''}
                          onChange={(e) =>
                            setDraftPaper((prev) => ({ ...prev, programme: e.target.value }))
                          }
                          placeholder="e.g. Diploma in Civil Eng."
                          className={schoolInputCls}
                        />
                      </div>
                    </div>

                    {/* Optional Practical / Competency Evaluation Rubric */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold text-slate-500">
                          Practical / Performance Evaluation Rubric
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftPaper((prev) => ({
                              ...prev,
                              practicalRubric: [
                                ...(prev.practicalRubric || []),
                                {
                                  id: makeExamLocalId('rub'),
                                  criterion: '',
                                  maxMarks: 5,
                                  levels: 'Excellent / Good / Fair / Needs Support',
                                },
                              ],
                            }))
                          }
                          className={schoolSecondaryBtnCls}
                        >
                          + Add Criterion
                        </button>
                      </div>
                      {(draftPaper.practicalRubric || []).map((row: ExamRubricRow, idx: number) => (
                        <div key={row.id} className="grid grid-cols-[1.4fr_1.4fr_70px_auto] gap-1.5 items-center">
                          <input
                            type="text"
                            value={row.criterion}
                            onChange={(e) =>
                              setDraftPaper((prev) => ({
                                ...prev,
                                practicalRubric: (prev.practicalRubric || []).map((r, i) =>
                                  i === idx ? { ...r, criterion: e.target.value } : r
                                ),
                              }))
                            }
                            placeholder="Criterion (e.g. Safety & Setup)"
                            className={schoolInputCls}
                          />
                          <input
                            type="text"
                            value={row.levels || ''}
                            onChange={(e) =>
                              setDraftPaper((prev) => ({
                                ...prev,
                                practicalRubric: (prev.practicalRubric || []).map((r, i) =>
                                  i === idx ? { ...r, levels: e.target.value } : r
                                ),
                              }))
                            }
                            placeholder="Performance levels"
                            className={schoolInputCls}
                          />
                          <input
                            type="number"
                            min={0}
                            value={row.maxMarks}
                            onChange={(e) =>
                              setDraftPaper((prev) => ({
                                ...prev,
                                practicalRubric: (prev.practicalRubric || []).map((r, i) =>
                                  i === idx ? { ...r, maxMarks: Number(e.target.value) || 0 } : r
                                ),
                              }))
                            }
                            placeholder="Marks"
                            className={schoolInputCls}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraftPaper((prev) => {
                                const next = (prev.practicalRubric || []).filter((_, i) => i !== idx);
                                return { ...prev, practicalRubric: next.length > 0 ? next : undefined };
                              })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sections & Questions Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Sections &amp; Questions ({draftPaper.sections.length} Sections)
              </h3>
              <button
                type="button"
                onClick={openAddSectionModal}
                className={schoolSecondaryBtnCls}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Add Section</span>
              </button>
            </div>

            {(() => {
              let runningQNo = 1;
              return draftPaper.sections.map((section, secIdx) => {
                const secMarks = computeSectionMarks(section);
                return (
                  <div key={section.id} className={`${schoolCardCls} space-y-3`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-black text-slate-900 dark:text-white">
                            {section.title}
                          </h4>
                          <SchoolBadge label={`${secMarks} mks`} tone="emerald" />
                          <SchoolBadge
                            label={`${section.questions.length} Qs`}
                            tone="slate"
                          />
                        </div>
                        {section.instructions && (
                          <p className="text-[11px] text-slate-500 mt-0.5 italic">
                            {section.instructions}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          disabled={secIdx === 0}
                          onClick={() => moveSection(secIdx, -1)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                          title="Move Section Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={secIdx === draftPaper.sections.length - 1}
                          onClick={() => moveSection(secIdx, 1)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                          title="Move Section Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditSectionModal(section)}
                          className={schoolSecondaryBtnCls}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {draftPaper.sections.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeSection(section.id)}
                            className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                            title="Delete Section"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {section.questions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center text-xs text-slate-500">
                        No questions in {section.title} yet. Add a question below or pick from the Question Bank.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {section.questions.map((q, qIdx) => {
                          const qNumber = runningQNo++;
                          return (
                            <div
                              key={q.id}
                              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-black text-slate-900 dark:text-white tabular-nums">
                                    Q{qNumber}.
                                  </span>
                                  <SchoolBadge
                                    label={QUESTION_TYPE_SHORT_LABELS[q.type]}
                                    tone="blue"
                                  />
                                  <SchoolBadge label={`${q.marks} mks`} tone="emerald" />
                                  {q.answerLines > 0 && (
                                    <SchoolBadge label={`${q.answerLines} lines`} tone="slate" />
                                  )}
                                  {q.imageDataUrl && <SchoolBadge label="Image" tone="cyan" />}
                                  {q.table && <SchoolBadge label="Table" tone="violet" />}
                                  {q.topic && <SchoolBadge label={q.topic} tone="indigo" />}
                                </div>
                                <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-line">
                                  {q.prompt}
                                </p>
                                {q.mathFormula && (
                                  <p className="text-xs font-mono bg-white dark:bg-slate-900 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 inline-block">
                                    {q.mathFormula}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={qIdx === 0}
                                  onClick={() => moveQuestion(section.id, qIdx, -1)}
                                  className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={qIdx === section.questions.length - 1}
                                  onClick={() => moveQuestion(section.id, qIdx, 1)}
                                  className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Save question to Question Bank"
                                  onClick={() => {
                                    saveQuestionRecordToBank(
                                      { ...q, id: makeExamLocalId('q') },
                                      {
                                        subject: draftPaper.subject || 'General',
                                        className: draftPaper.className || 'All Classes',
                                        topic: q.topic || '',
                                        difficulty: q.difficulty || 'Medium',
                                      }
                                    );
                                    showToast('Saved question to Question Bank.');
                                    reload();
                                  }}
                                  className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0E6A33] dark:text-emerald-400 cursor-pointer"
                                >
                                  <BookMarked className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Duplicate Question"
                                  onClick={() => duplicateQuestionInSection(section.id, q)}
                                  className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQTargetSectionId(section.id);
                                    setQEditingQuestion(q);
                                    setQEditingBankRecord(null);
                                    setQModalBankMode(false);
                                    setQModalOpen(true);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeQuestionFromSection(section.id, q.id)}
                                  className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setQTargetSectionId(section.id);
                          setQEditingQuestion(null);
                          setQEditingBankRecord(null);
                          setQModalBankMode(false);
                          setQModalOpen(true);
                        }}
                        className={schoolPrimaryBtnCls}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Question</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBankPickerSelected(new Set());
                          setBankPickerSearch('');
                          setBankPickerSectionId(section.id);
                        }}
                        className={schoolSecondaryBtnCls}
                      >
                        <Database className="w-3.5 h-3.5" />
                        <span>Pick from Question Bank</span>
                      </button>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: QUESTION BANK                                                */}
      {/* =================================================================== */}
      {tab === 'bank' && (
        <div className="space-y-3">
          <div className={`${schoolCardCls} space-y-2.5`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Search saved questions, formulas, topics..."
                  className={`${schoolInputCls} pl-8`}
                />
              </div>
              {adminPerms.add && (
                <button
                  type="button"
                  onClick={() => {
                    setQEditingQuestion(null);
                    setQEditingBankRecord(null);
                    setQModalBankMode(true);
                    setQModalOpen(true);
                  }}
                  className={schoolPrimaryBtnCls}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Bank Question</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <select
                value={bankSubjFilter}
                onChange={(e) => setBankSubjFilter(e.target.value)}
                className={schoolInputCls}
              >
                <option value="all">All Subjects</option>
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={bankClassFilter}
                onChange={(e) => setBankClassFilter(e.target.value)}
                className={schoolInputCls}
              >
                <option value="all">All Classes</option>
                <option value="All Classes">All Classes Scope</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={bankTopicFilter}
                onChange={(e) => setBankTopicFilter(e.target.value)}
                className={schoolInputCls}
              >
                <option value="all">All Topics</option>
                {bankTopics.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
              <select
                value={bankDiffFilter}
                onChange={(e) => setBankDiffFilter(e.target.value as 'all' | QuestionDifficulty)}
                className={schoolInputCls}
              >
                <option value="all">All Difficulties</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
              <select
                value={bankTypeFilter}
                onChange={(e) => setBankTypeFilter(e.target.value as 'all' | ExamQuestionType)}
                className={schoolInputCls}
              >
                <option value="all">All Question Types</option>
                {(Object.keys(QUESTION_TYPE_LABELS) as ExamQuestionType[]).map((qt) => (
                  <option key={qt} value={qt}>
                    {QUESTION_TYPE_LABELS[qt]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredBankQuestions.length === 0 ? (
            <SchoolEmptyState
              icon={Database}
              title="Question Bank Empty"
              description="Save reusable questions organized by subject, class, topic, and difficulty to build new exam papers in seconds."
              actionLabel={adminPerms.add ? 'Add First Question' : undefined}
              onAction={() => {
                setQEditingQuestion(null);
                setQEditingBankRecord(null);
                setQModalBankMode(true);
                setQModalOpen(true);
              }}
            />
          ) : (
            <div className="space-y-2">
              {filteredBankQuestions.map((item) => (
                <div
                  key={item.id}
                  className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-start justify-between gap-2.5`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SchoolBadge label={item.subject} tone="indigo" />
                      <SchoolBadge label={item.className} tone="slate" />
                      <SchoolBadge
                        label={QUESTION_TYPE_SHORT_LABELS[item.question.type]}
                        tone="blue"
                      />
                      <SchoolBadge
                        label={item.difficulty}
                        tone={
                          item.difficulty === 'Easy'
                            ? 'emerald'
                            : item.difficulty === 'Hard'
                            ? 'rose'
                            : 'amber'
                        }
                      />
                      <SchoolBadge label={`${item.question.marks} mks`} tone="emerald" />
                      {item.topic && <SchoolBadge label={item.topic} tone="violet" />}
                    </div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-pre-line">
                      {item.question.prompt}
                    </p>
                    {item.question.mathFormula && (
                      <p className="text-xs font-mono bg-slate-50 dark:bg-slate-800 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 inline-block">
                        {item.question.mathFormula}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {canCreatePaper && (
                      <button
                        type="button"
                        onClick={() => setAddToPaperPromptQuestion(item)}
                        className={schoolSecondaryBtnCls}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Use in Exam</span>
                      </button>
                    )}
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => {
                          setQEditingBankRecord(item);
                          setQEditingQuestion(item.question);
                          setQModalBankMode(true);
                          setQModalOpen(true);
                        }}
                        className={schoolSecondaryBtnCls}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            id: item.id,
                            kind: 'bank',
                            label: 'this Question Bank item',
                          })
                        }
                        className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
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

      {/* =================================================================== */}
      {/* TAB 4: EXAMINATION PAPER GENERATOR                                  */}
      {/* =================================================================== */}
      {tab === 'generator' && (
        <form onSubmit={handleGeneratePaper} className={`${schoolCardCls} space-y-4`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Wand2 className="w-4 h-4 text-[#0E6A33]" />
                <span>Automatic Exam Paper Generator</span>
              </h3>
              <p className="text-[11.5px] text-slate-500 mt-0.5">
                Select your criteria to assemble a draft examination paper from your saved Question Bank. You can review and edit every question before saving or printing.
              </p>
            </div>
            <SchoolBadge
              label={`${genMatchingPool.length} matching in Bank`}
              tone={genMatchingPool.length > 0 ? 'emerald' : 'amber'}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Examination Title</label>
              <input
                type="text"
                value={genTitle}
                onChange={(e) => setGenTitle(e.target.value)}
                placeholder="e.g. Midterm Examination"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Class</label>
              <select
                value={genClass}
                onChange={(e) => {
                  setGenClass(e.target.value);
                  setGenTopics([]);
                }}
                className={schoolInputCls}
              >
                <option value="">Any Class</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Subject</label>
              <select
                value={genSubject}
                onChange={(e) => {
                  setGenSubject(e.target.value);
                  setGenTopics([]);
                }}
                className={schoolInputCls}
              >
                <option value="">Any Subject</option>
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Topics */}
          <div>
            <label className={schoolLabelCls}>
              Topics ({genTopics.length === 0 ? 'All topics included' : `${genTopics.length} selected`})
            </label>
            {genAvailableTopics.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                No tagged topics for this Class/Subject yet — generator will include all matching questions.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {genAvailableTopics.map((tp) => {
                  const active = genTopics.includes(tp);
                  return (
                    <button
                      key={tp}
                      type="button"
                      onClick={() =>
                        setGenTopics((prev) =>
                          prev.includes(tp) ? prev.filter((x) => x !== tp) : [...prev, tp]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {active && <Check className="w-3 h-3" />}
                      <span>{tp}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Number of Questions</label>
              <input
                type="number"
                min={1}
                max={80}
                value={genCount}
                onChange={(e) => setGenCount(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Target Total Marks</label>
              <input
                type="number"
                min={5}
                max={500}
                value={genTotalMarks}
                onChange={(e) => setGenTotalMarks(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Duration</label>
              <input
                type="text"
                value={genDuration}
                onChange={(e) => setGenDuration(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Difficulty Focus</label>
              <select
                value={genDifficultyMix}
                onChange={(e) =>
                  setGenDifficultyMix(e.target.value as 'balanced' | QuestionDifficulty)
                }
                className={schoolInputCls}
              >
                <option value="balanced">Balanced Mix</option>
                <option value="Easy">Mostly Easy</option>
                <option value="Medium">Mostly Medium</option>
                <option value="Hard">Mostly Hard</option>
              </select>
            </div>
          </div>

          <div>
            <label className={schoolLabelCls}>Question Types to Include</label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(QUESTION_TYPE_LABELS) as ExamQuestionType[]).map((qt) => {
                const selected = genTypes.includes(qt);
                return (
                  <button
                    key={qt}
                    type="button"
                    onClick={() =>
                      setGenTypes((prev) =>
                        prev.includes(qt) ? prev.filter((t) => t !== qt) : [...prev, qt]
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
                      selected
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    <span>{QUESTION_TYPE_LABELS[qt]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={genMatchingPool.length === 0}
              className={schoolPrimaryBtnCls}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Assemble Draft Examination Paper</span>
            </button>
          </div>
        </form>
      )}

      {/* =================================================================== */}
      {/* TAB 5: INTEGRATION WITH MARKS & GRADING                             */}
      {/* =================================================================== */}
      {tab === 'marks' && (
        <div className="space-y-3">
          {papers.length === 0 ? (
            <SchoolEmptyState
              icon={ClipboardCheck}
              title="No Exam Papers Linked Yet"
              description="Create an examination paper first, then enter students' marked script scores here to transfer results into Marks & Grading and Report Cards."
              actionLabel={canCreatePaper ? 'Create Exam Paper' : undefined}
              onAction={startNewPaper}
            />
          ) : (
            <>
              <div className={`${schoolCardCls} space-y-3`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                  <div>
                    <label className={schoolLabelCls}>Select Examination Paper</label>
                    <select
                      value={activeMarksPaper?.id || ''}
                      onChange={(e) => {
                        setSelectedMarksPaperId(e.target.value);
                        setRawScoreDrafts({});
                      }}
                      className={schoolInputCls}
                    >
                      {papers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} — {p.className} · {p.subject} ({computeExamTotalMarks(p)} mks)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showAllStudentsInMarks}
                        onChange={(e) => setShowAllStudentsInMarks(e.target.checked)}
                        className="rounded accent-[#0E6A33]"
                      />
                      <span>Show all school students</span>
                    </label>
                    {(adminPerms.add || adminPerms.edit) && (
                      <button
                        type="button"
                        onClick={handleSavePaperMarks}
                        className={schoolPrimaryBtnCls}
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save to Marks &amp; Grading</span>
                      </button>
                    )}
                  </div>
                </div>

                {activeMarksPaper && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2">
                    <SchoolBadge label={activeMarksPaper.subject} tone="indigo" />
                    <SchoolBadge label={activeMarksPaper.className} tone="slate" />
                    <SchoolBadge
                      label={activeMarksPaper.termName || defaultTerm.name}
                      tone="blue"
                    />
                    <SchoolBadge
                      label={resolveMarksExamType(
                        activeMarksPaper.examCategory,
                        activeMarksPaper.linkedExamType
                      )}
                      tone="violet"
                    />
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                      Configured Total:{' '}
                      <strong>{computeExamTotalMarks(activeMarksPaper)} Marks</strong> ·
                      Automatically converts to % and saves to Marks &amp; Grading report cards.
                    </span>
                  </div>
                )}
              </div>

              {activeMarksPaper && (
                <div className={`${schoolCardCls} space-y-2`}>
                  {marksStudents.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-4">
                      No students found in {activeMarksPaper.className || 'this school'}. Register students in the Students tab first.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {marksStudents.map((stu) => {
                        const maxMarks = Math.max(1, computeExamTotalMarks(activeMarksPaper));
                        const existing = getExistingPaperMark(stu.id, activeMarksPaper);
                        const draftKey = `${activeMarksPaper.id}::${stu.id}`;
                        const val =
                          rawScoreDrafts[draftKey] !== undefined
                            ? rawScoreDrafts[draftKey]
                            : existing.raw !== null
                            ? String(existing.raw)
                            : '';
                        const numericRaw = val.trim() === '' ? NaN : Number(val);
                        const pct = Number.isFinite(numericRaw)
                          ? Math.min(100, Math.max(0, Math.round((numericRaw / maxMarks) * 100)))
                          : null;
                        const { scale } = resolveExamStudentScale(stu, activeMarksPaper.className);
                        const band = pct !== null ? resolveGrade(pct, scale.bands) : null;

                        return (
                          <div key={stu.id} className="py-2 flex items-center gap-2.5">
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {stu.title}
                              </p>
                              <p className="text-[10.5px] text-slate-500 truncate">
                                {stu.subtitle || 'Class N/A'}
                                {stu.codeOrRef ? ` · ${stu.codeOrRef}` : ''} · {scale.name}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={maxMarks}
                                step={0.5}
                                disabled={!adminPerms.add && !adminPerms.edit}
                                value={val}
                                onChange={(e) =>
                                  setRawScoreDrafts((prev) => ({
                                    ...prev,
                                    [draftKey]: e.target.value,
                                  }))
                                }
                                placeholder={`0–${maxMarks}`}
                                className="w-20 px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-center tabular-nums"
                              />
                              <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                                /{maxMarks}
                              </span>
                            </div>
                            <div className="w-16 text-right text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                              {pct !== null ? `${pct}%` : '—'}
                            </div>
                            <div className="w-14 text-right shrink-0">
                              {band && pct !== null ? (
                                <SchoolBadge
                                  label={scale.numericOnly ? band.remark.split(' ')[0] : band.grade}
                                  tone={pct >= 70 ? 'emerald' : pct >= 50 ? 'blue' : 'rose'}
                                />
                              ) : (
                                <span className="text-[10px] text-slate-400">—</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODALS                                                              */}
      {/* =================================================================== */}
      <ExamQuestionEditorModal
        open={qModalOpen}
        initialQuestion={qEditingQuestion}
        bankMode={qModalBankMode}
        initialSubject={
          qEditingBankRecord?.subject || draftPaper.subject || subjectOptions[0] || ''
        }
        initialClassName={
          qEditingBankRecord?.className || draftPaper.className || classOptions[0] || ''
        }
        initialTopic={qEditingBankRecord?.topic || qEditingQuestion?.topic || ''}
        initialDifficulty={
          qEditingBankRecord?.difficulty || qEditingQuestion?.difficulty || 'Medium'
        }
        subjects={subjectOptions}
        classes={classOptions}
        onClose={() => {
          setQModalOpen(false);
          setQEditingQuestion(null);
          setQEditingBankRecord(null);
        }}
        onSave={handleSaveQuestionFromModal}
        showToast={showToast}
      />

      {/* Section Create/Edit Modal */}
      <SchoolModal
        open={secModalOpen}
        title={secEditingId ? 'Edit Section' : 'Add Section'}
        subtitle="Organize your paper into parts like Section A, Section B, Section C"
        onClose={() => setSecModalOpen(false)}
      >
        <form onSubmit={handleSaveSectionModal} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Section Title *</label>
            <input
              type="text"
              value={secTitle}
              onChange={(e) => setSecTitle(e.target.value)}
              placeholder="e.g. Section B"
              className={schoolInputCls}
              required
            />
          </div>
          <div>
            <label className={schoolLabelCls}>Section Instructions (Optional)</label>
            <textarea
              rows={2}
              value={secInstructions}
              onChange={(e) => setSecInstructions(e.target.value)}
              placeholder="e.g. Answer any THREE questions from this section."
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSecModalOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Section
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Pick Questions from Bank Modal */}
      <SchoolModal
        open={Boolean(bankPickerSectionId)}
        title="Insert Questions from Bank"
        subtitle={
          draftPaper.subject
            ? `Showing bank questions (highlight matches for ${draftPaper.subject})`
            : 'Select one or more questions to add to this section'
        }
        maxWidthClass="max-w-2xl"
        onClose={() => setBankPickerSectionId(null)}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={bankPickerSearch}
              onChange={(e) => setBankPickerSearch(e.target.value)}
              placeholder="Search question bank by prompt, subject, topic..."
              className={`${schoolInputCls} pl-8`}
            />
          </div>

          {bankQuestions.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              Your Question Bank is empty. Save questions under the Question Bank tab or check "Also save to Question Bank" when creating questions.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {bankQuestions
                .filter((b) => {
                  const q = bankPickerSearch.trim().toLowerCase();
                  if (!q) return true;
                  return `${b.question.prompt} ${b.subject} ${b.className} ${b.topic}`
                    .toLowerCase()
                    .includes(q);
                })
                .map((b) => {
                  const checked = bankPickerSelected.has(b.id);
                  return (
                    <label
                      key={b.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer ${
                        checked
                          ? 'border-[#0E6A33] bg-emerald-50/50 dark:bg-emerald-950/40'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBankPickerSelected((prev) => {
                            const next = new Set(prev);
                            if (next.has(b.id)) next.delete(b.id);
                            else next.add(b.id);
                            return next;
                          })
                        }
                        className="mt-1 rounded accent-[#0E6A33]"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <SchoolBadge label={b.subject} tone="indigo" />
                          <SchoolBadge label={b.className} tone="slate" />
                          <SchoolBadge
                            label={QUESTION_TYPE_SHORT_LABELS[b.question.type]}
                            tone="blue"
                          />
                          <SchoolBadge label={`${b.question.marks} mks`} tone="emerald" />
                        </div>
                        <p className="text-xs text-slate-800 dark:text-slate-100 line-clamp-2">
                          {b.question.prompt}
                        </p>
                      </div>
                    </label>
                  );
                })}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setBankPickerSectionId(null)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={bankPickerSelected.size === 0}
              onClick={handleInsertSelectedFromBank}
              className={`${schoolPrimaryBtnCls} flex-1`}
            >
              Add Selected ({bankPickerSelected.size})
            </button>
          </div>
        </div>
      </SchoolModal>

      {/* Use Bank Question in Exam Paper Modal */}
      <SchoolModal
        open={Boolean(addToPaperPromptQuestion)}
        title="Add Question to Exam Paper"
        subtitle="Choose an existing draft paper or start a new paper with this question"
        onClose={() => setAddToPaperPromptQuestion(null)}
      >
        {addToPaperPromptQuestion && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                const cloned: ExamQuestion = {
                  ...JSON.parse(JSON.stringify(addToPaperPromptQuestion.question)),
                  id: makeExamLocalId('q'),
                };
                const blank = createBlankPaper();
                blank.subject = addToPaperPromptQuestion.subject || blank.subject;
                blank.className =
                  addToPaperPromptQuestion.className !== 'All Classes'
                    ? addToPaperPromptQuestion.className
                    : blank.className;
                blank.sections[0].questions.push(cloned);
                setDraftPaper(blank);
                setEditingPaperExists(false);
                setAddToPaperPromptQuestion(null);
                setTab('editor');
                showToast('Started a new exam paper with selected question.');
              }}
              className={`${schoolPrimaryBtnCls} w-full`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Start New Exam Paper with This Question</span>
            </button>

            {papers.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-500">Or insert into an existing paper:</p>
                <div className="max-h-56 overflow-y-auto space-y-1.5">
                  {papers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const cloned: ExamQuestion = {
                          ...JSON.parse(JSON.stringify(addToPaperPromptQuestion.question)),
                          id: makeExamLocalId('q'),
                        };
                        const copy: ExamPaperData = JSON.parse(JSON.stringify(p));
                        if (copy.sections.length === 0) {
                          copy.sections.push({
                            id: makeExamLocalId('sec'),
                            title: 'Section A',
                            questions: [cloned],
                          });
                        } else {
                          copy.sections[0].questions.push(cloned);
                        }
                        setDraftPaper(copy);
                        setEditingPaperExists(true);
                        setAddToPaperPromptQuestion(null);
                        setTab('editor');
                        showToast(`Added question to "${p.title}". Remember to save.`);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#0E6A33] text-xs font-bold flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">
                        {p.title} ({p.className} · {p.subject})
                      </span>
                      <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </SchoolModal>

      {/* Preview / Print / Download PDF Modal */}
      <ExamPaperPreviewModal
        open={Boolean(previewPaper)}
        paper={previewPaper}
        business={business}
        onClose={() => setPreviewPaper(null)}
        showToast={showToast}
      />

      {/* Add Custom Exam Type Modal */}
      <SchoolModal
        open={customExamTypeModalOpen}
        title="Add Custom Exam Type"
        subtitle="Available immediately in Tests & Exams and Enter Marks"
        maxWidthClass="max-w-md"
        onClose={() => setCustomExamTypeModalOpen(false)}
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className={schoolLabelCls}>Quick Presets (or type your own below)</label>
            <div className="flex flex-wrap gap-1.5">
              {['Weekly Test', 'Monthly Test', 'Pre-Mock', 'Mock Examination', 'Practical Test'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCustomExamTypeName(preset)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                    customExamTypeName.trim().toLowerCase() === preset.toLowerCase()
                      ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className={schoolLabelCls}>Exam Type Name *</label>
              <input
                type="text"
                value={customExamTypeName}
                onChange={(e) => setCustomExamTypeName(e.target.value)}
                placeholder="e.g. Weekly Test, Monthly Test"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Max Marks</label>
              <input
                type="number"
                min={1}
                step="any"
                value={customExamTypeMaxMarks}
                onChange={(e) => setCustomExamTypeMaxMarks(e.target.value)}
                placeholder="100"
                className={schoolInputCls}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setCustomExamTypeModalOpen(false)}
              className={schoolSecondaryBtnCls}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const cleanName = customExamTypeName.trim();
                if (!cleanName) {
                  showToast('Enter an exam type name.');
                  return;
                }
                if (LEGACY_EXAM_TYPES.some((std) => std.toLowerCase() === cleanName.toLowerCase())) {
                  showToast(`"${cleanName}" is already a standard exam type.`);
                  return;
                }
                const maxVal = Math.max(1, Number(customExamTypeMaxMarks) || 100);
                saveSchoolRecord(
                  {
                    id: makeSchoolRecordId('mket'),
                    sectionKey: SCHOOL_SECTION_KEYS.MK_EXAM_TYPES,
                    title: cleanName,
                    subtitle: `Max ${maxVal}`,
                    category: 'Custom Exam Type',
                    amount: maxVal,
                    status: 'Active',
                    schoolMeta: {
                      maxMarks: maxVal,
                      allClasses: true,
                      classIds: [],
                      classNames: [],
                      allSubjects: true,
                      subjectNames: [],
                      includeInFinal: true,
                      includeInReportCard: true,
                      isActive: true,
                    },
                  },
                  {
                    module: 'Marks & Grading',
                    action: 'added',
                    summary: `Created custom exam type "${cleanName}" (Max ${maxVal})`,
                  }
                );
                setDraftPaper((prev) => ({
                  ...prev,
                  linkedExamType: cleanName,
                  examCategory: 'Custom',
                }));
                setCustomExamTypeModalOpen(false);
                showToast(`Created custom exam type "${cleanName}".`);
                reload();
              }}
              className={schoolPrimaryBtnCls}
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save &amp; Select</span>
            </button>
          </div>
        </div>
      </SchoolModal>

      {/* Delete Confirmation */}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'bank' ? 'Delete Bank Question?' : 'Delete Exam Paper?'}
        message={`This will permanently remove ${deleteTarget?.label || 'this item'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: deleteTarget.kind === 'bank' ? 'Question Bank' : 'Tests & Exams',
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
