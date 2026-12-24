import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Award,
  BookOpenCheck,
  Download,
  FileText,
  Plus,
  Printer,
  Save,
  Settings2,
  Trash2,
} from 'lucide-react';
import { BusinessProfile, SectorRecord } from '../../types';
import { saveJsPdf } from '../../services/fileSaver';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { SchoolTermBar, useSchoolTerms } from '../SchoolTermBar';
import {
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolClasses,
  getSchoolRecords,
  getSchoolStudents,
  makeSchoolRecordId,
  normalizeClassName,
  saveSchoolRecord,
  todayIsoDate,
} from './schoolShared';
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

type MarksTab = 'entry' | 'reports' | 'subjects' | 'grading';

interface GradeBand {
  grade: string;
  minScore: number;
  maxScore: number;
  points: number;
  remark: string;
}

const UGANDA_SCALE: GradeBand[] = [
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

const LETTER_SCALE: GradeBand[] = [
  { grade: 'A', minScore: 80, maxScore: 100, points: 4, remark: 'Excellent' },
  { grade: 'B', minScore: 70, maxScore: 79, points: 3, remark: 'Very Good' },
  { grade: 'C', minScore: 60, maxScore: 69, points: 2, remark: 'Good' },
  { grade: 'D', minScore: 50, maxScore: 59, points: 1, remark: 'Fair' },
  { grade: 'F', minScore: 0, maxScore: 49, points: 0, remark: 'Needs Work' },
];

const EXAM_TYPES = ['End of Term', 'Mid-Term', 'Beginning of Term', 'Quiz / Continuous'];

function resolveGrade(score: number, bands: GradeBand[]): GradeBand {
  const rounded = Math.round(score);
  const found = bands.find((b) => rounded >= b.minScore && rounded <= b.maxScore);
  return found || bands[bands.length - 1] || { grade: '-', minScore: 0, maxScore: 100, points: 0, remark: '' };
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

  // Existing Briivu school data (zero duplication)
  const classes = useMemo(() => getSchoolClasses(), [tick]);
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const customSubjects = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SUBJECTS), [tick]);
  const scaleRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SCALES), [tick]);
  const markEntries = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_ENTRIES), [tick]);

  const effectiveTermId = activeTerm === 'all' ? terms[0]?.id || 'term1' : activeTerm;
  const effectiveTermName = terms.find((t) => t.id === effectiveTermId)?.name || 'Term 1';

  const [selectedClassKey, setSelectedClassKey] = useState<string>('all');
  const [selectedExamType, setSelectedExamType] = useState<string>(EXAM_TYPES[0]);
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});

  // Subject modal
  const [subOpen, setSubOpen] = useState(false);
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subClass, setSubClass] = useState('All Classes');

  // Scale state
  const activeScaleRecord = scaleRecords[0] || null;
  const activeScaleName = activeScaleRecord?.title || 'Standard Letter (A–F)';
  const activeBands: GradeBand[] = useMemo(() => {
    const raw = activeScaleRecord?.schoolMeta?.bands;
    return Array.isArray(raw) && raw.length > 0 ? raw : LETTER_SCALE;
  }, [activeScaleRecord]);

  const [scaleDraftText, setScaleDraftText] = useState('');
  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [scaleDraftName, setScaleDraftName] = useState('');

  // Report Card modal
  const [reportStudentId, setReportStudentId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  // Merge subjects from custom list + existing Class Teacher assignments (zero duplication)
  const allSubjects = useMemo(() => {
    const map = new Map<string, { name: string; code?: string; classLabel: string; customId?: string }>();
    for (const c of classes) {
      for (const ct of c.classTeachers || []) {
        const nm = (ct.subject || '').trim();
        if (nm && !map.has(nm.toLowerCase())) {
          map.set(nm.toLowerCase(), { name: nm, classLabel: normalizeClassName(c) });
        }
      }
    }
    for (const s of customSubjects) {
      map.set(s.title.toLowerCase(), {
        name: s.title,
        code: s.codeOrRef,
        classLabel: s.category || 'All Classes',
        customId: s.id,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [classes, customSubjects]);

  const activeSubjectName = selectedSubject || allSubjects[0]?.name || '';

  const filteredStudents = useMemo(() => {
    if (selectedClassKey === 'all') return students;
    const cls = classes.find((c) => c.id === selectedClassKey);
    const label = cls ? cls.title.toLowerCase() : selectedClassKey.toLowerCase();
    return students.filter((s) => (s.subtitle || '').toLowerCase().includes(label));
  }, [students, classes, selectedClassKey]);

  const getEntryScore = (studentId: string, subjectName: string): number | null => {
    const found = markEntries.find(
      (m) =>
        m.schoolMeta?.studentId === studentId &&
        m.schoolMeta?.termId === effectiveTermId &&
        m.schoolMeta?.examType === selectedExamType &&
        String(m.schoolMeta?.subject || '').toLowerCase() === subjectName.toLowerCase()
    );
    if (!found) return null;
    const val = Number(found.amount);
    return Number.isFinite(val) ? val : null;
  };

  // Compute full ranked performance table for current Term + Exam Type + Class Filter
  const rankedReport = useMemo(() => {
    const rows = filteredStudents.map((stu) => {
      const subjectScores: { subject: string; score: number; grade: GradeBand }[] = [];
      for (const subj of allSubjects) {
        const sc = getEntryScore(stu.id, subj.name);
        if (sc !== null) {
          subjectScores.push({ subject: subj.name, score: sc, grade: resolveGrade(sc, activeBands) });
        }
      }
      const total = subjectScores.reduce((s, r) => s + r.score, 0);
      const average = subjectScores.length > 0 ? total / subjectScores.length : 0;
      const totalPoints = subjectScores.reduce((s, r) => s + r.grade.points, 0);
      const overallGrade = subjectScores.length > 0 ? resolveGrade(average, activeBands) : null;
      return {
        student: stu,
        subjectScores,
        total,
        average,
        totalPoints,
        overallGrade,
        position: 0,
      };
    });

    const scored = rows.filter((r) => r.subjectScores.length > 0).sort((a, b) => b.total - a.total);
    scored.forEach((r, idx) => {
      if (idx > 0 && r.total === scored[idx - 1].total) {
        r.position = scored[idx - 1].position;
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
  }, [filteredStudents, allSubjects, markEntries, effectiveTermId, selectedExamType, activeBands]);

  const handleSaveMarksBatch = () => {
    if (!activeSubjectName) {
      showToast('Add or select a subject first.');
      return;
    }
    let savedCount = 0;
    for (const stu of filteredStudents) {
      const key = `${effectiveTermId}::${selectedExamType}::${activeSubjectName}::${stu.id}`;
      const rawDraft = draftScores[key];
      if (rawDraft === undefined || rawDraft.trim() === '') continue;
      const score = Math.min(100, Math.max(0, Number(rawDraft)));
      if (!Number.isFinite(score)) continue;

      const existing = markEntries.find(
        (m) =>
          m.schoolMeta?.studentId === stu.id &&
          m.schoolMeta?.termId === effectiveTermId &&
          m.schoolMeta?.examType === selectedExamType &&
          String(m.schoolMeta?.subject || '').toLowerCase() === activeSubjectName.toLowerCase()
      );
      const band = resolveGrade(score, activeBands);
      saveSchoolRecord({
        id: existing?.id || makeSchoolRecordId('mark'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_ENTRIES,
        title: `${stu.title} · ${activeSubjectName}`,
        subtitle: `${effectiveTermName} · ${selectedExamType}`,
        category: stu.subtitle || 'Class',
        amount: score,
        date: todayIsoDate(),
        status: band.grade,
        schoolMeta: {
          studentId: stu.id,
          termId: effectiveTermId,
          termName: effectiveTermName,
          examType: selectedExamType,
          subject: activeSubjectName,
          grade: band.grade,
          points: band.points,
          remark: band.remark,
        },
        createdAt: existing?.createdAt,
      });
      savedCount += 1;
    }

    if (savedCount === 0) {
      showToast('Enter at least one mark (0–100) before saving.');
      return;
    }
    setDraftScores({});
    showToast(`Saved ${savedCount} mark${savedCount === 1 ? '' : 's'} for ${activeSubjectName}.`);
    reload();
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim()) {
      showToast('Enter subject name.');
      return;
    }
    saveSchoolRecord(
      {
        id: makeSchoolRecordId('subj'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_SUBJECTS,
        title: subName.trim(),
        codeOrRef: subCode.trim() || undefined,
        category: subClass,
        status: 'Active',
      },
      {
        module: 'Marks & Grading',
        action: 'added',
        summary: `Added subject "${subName.trim()}"`,
      }
    );
    setSubOpen(false);
    setSubName('');
    setSubCode('');
    setSelectedSubject(subName.trim());
    showToast('Subject added.');
    reload();
  };

  const applyPresetScale = (name: string, bands: GradeBand[]) => {
    saveSchoolRecord(
      {
        id: activeScaleRecord?.id || makeSchoolRecordId('gscale'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_SCALES,
        title: name,
        status: 'Active',
        schoolMeta: { bands },
        createdAt: activeScaleRecord?.createdAt,
      },
      {
        module: 'Marks & Grading',
        action: 'edited',
        summary: `Set grading scale to "${name}"`,
      }
    );
    showToast(`Grading scale updated to ${name}.`);
    reload();
  };

  const openCustomScaleModal = () => {
    setScaleDraftName(activeScaleName);
    setScaleDraftText(
      activeBands
        .map((b) => `${b.grade}:${b.minScore}-${b.maxScore}:${b.points}:${b.remark}`)
        .join('\n')
    );
    setScaleModalOpen(true);
  };

  const handleSaveCustomScale = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = scaleDraftText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: GradeBand[] = [];
    for (const line of lines) {
      const [grade, range, pts, remark] = line.split(':');
      const [minS, maxS] = (range || '0-100').split('-').map((n) => Number(n.trim()));
      if (!grade?.trim() || Number.isNaN(minS) || Number.isNaN(maxS)) continue;
      parsed.push({
        grade: grade.trim(),
        minScore: Math.max(0, minS),
        maxScore: Math.min(100, maxS),
        points: Number(pts?.trim()) || 0,
        remark: (remark || '').trim(),
      });
    }
    if (parsed.length === 0) {
      showToast('Use format: A:80-100:4:Excellent (one per line).');
      return;
    }
    applyPresetScale(scaleDraftName.trim() || 'Custom Grading Scale', parsed);
    setScaleModalOpen(false);
  };

  const reportRow = reportStudentId
    ? rankedReport.find((r) => r.student.id === reportStudentId) || null
    : null;

  const totalRankedStudents = rankedReport.filter((r) => r.position > 0).length;

  const handleDownloadReportPdf = async () => {
    if (!reportRow) return;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    let y = 18;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(14, 106, 51);
    doc.text(business.name || 'Briivu School', pageW / 2, y, { align: 'center' });
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(80, 80, 80);
    doc.text([business.address, business.phone].filter(Boolean).join(' · ') || 'Student Report Card', pageW / 2, y, {
      align: 'center',
    });
    y += 8;

    doc.setDrawColor(14, 106, 51);
    doc.setLineWidth(0.5);
    doc.line(15, y, pageW - 15, y);
    y += 8;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(20, 20, 20);
    doc.text('ACADEMIC REPORT CARD', pageW / 2, y, { align: 'center' });
    y += 9;

    doc.setFontSize(10);
    doc.text(`Student: ${reportRow.student.title}`, 16, y);
    doc.text(`Term: ${effectiveTermName}`, pageW - 16, y, { align: 'right' });
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.text(`Class: ${reportRow.student.subtitle || '—'}`, 16, y);
    doc.text(`Assessment: ${selectedExamType}`, pageW - 16, y, { align: 'right' });
    y += 6;
    doc.text(`Student ID: ${reportRow.student.codeOrRef || '—'}`, 16, y);
    doc.text(
      `Position: ${reportRow.position ? `${reportRow.position} of ${totalRankedStudents}` : '—'}`,
      pageW - 16,
      y,
      { align: 'right' }
    );
    y += 9;

    // Table Header
    doc.setFillColor(234, 246, 236);
    doc.rect(15, y - 5, pageW - 30, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(14, 106, 51);
    doc.text('Subject', 18, y);
    doc.text('Score (%)', 98, y, { align: 'center' });
    doc.text('Grade', 126, y, { align: 'center' });
    doc.text('Pts', 148, y, { align: 'center' });
    doc.text('Remark', 160, y);
    y += 8;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 30, 30);
    for (const s of reportRow.subjectScores) {
      doc.text(s.subject, 18, y);
      doc.text(String(s.score), 98, y, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text(s.grade.grade, 126, y, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.text(String(s.grade.points), 148, y, { align: 'center' });
      doc.text(s.grade.remark || '—', 160, y);
      doc.setDrawColor(230, 230, 230);
      doc.line(15, y + 2, pageW - 15, y + 2);
      y += 8;
    }

    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(`Total Score: ${reportRow.total} / ${reportRow.subjectScores.length * 100}`, 16, y);
    doc.text(`Average: ${reportRow.average.toFixed(1)}%`, pageW / 2, y, { align: 'center' });
    doc.text(`Overall Grade: ${reportRow.overallGrade?.grade || '—'}`, pageW - 16, y, { align: 'right' });
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Total Points: ${reportRow.totalPoints}`, 16, y);
    doc.text(`Grading System: ${activeScaleName}`, pageW - 16, y, { align: 'right' });

    y += 22;
    doc.line(16, y, 75, y);
    doc.line(pageW - 75, y, pageW - 16, y);
    y += 5;
    doc.setFontSize(8.5);
    doc.text('Class Teacher Signature', 16, y);
    doc.text('Head Teacher Signature', pageW - 16, y, { align: 'right' });

    const safeName = reportRow.student.title.replace(/[^a-zA-Z0-9]+/g, '_');
    const res = await saveJsPdf(
      doc,
      `ReportCard_${safeName}_${effectiveTermName.replace(/\s+/g, '_')}.pdf`,
      `${reportRow.student.title} Report Card`
    );
    showToast(res.success ? 'Report card PDF saved!' : res.message || 'Could not save PDF.');
  };

  return (
    <div className="space-y-4">
      {/* Shared Academic Terms Bar (reuses existing Briivu terms) */}
      <SchoolTermBar terms={terms} activeTerm={activeTerm} onSelectTerm={setActiveTerm} compact />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Students" value={filteredStudents.length} sub="Existing registry" tone="slate" />
        <SchoolStatCard label="Subjects" value={allSubjects.length} sub="Active subjects" tone="indigo" />
        <SchoolStatCard label="Marks Logged" value={markEntries.length} sub={effectiveTermName} tone="emerald" />
        <SchoolStatCard label="Grading Scale" value={activeBands.length} sub={activeScaleName} tone="blue" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchoolSubTabs
          tabs={[
            { key: 'entry', label: 'Enter Marks' },
            { key: 'reports', label: 'Reports & Cards', count: totalRankedStudents },
            { key: 'subjects', label: 'Subjects', count: allSubjects.length },
            { key: 'grading', label: 'Grading Scale' },
          ]}
          active={tab}
          onChange={setTab}
        />

        {tab === 'subjects' && adminPerms.add && (
          <button type="button" onClick={() => setSubOpen(true)} className={schoolPrimaryBtnCls}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add Subject</span>
          </button>
        )}
      </div>

      {/* Shared Class & Exam filters */}
      {(tab === 'entry' || tab === 'reports') && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={selectedClassKey}
            onChange={(e) => setSelectedClassKey(e.target.value)}
            className={schoolInputCls}
          >
            <option value="all">All Classes ({students.length} students)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {normalizeClassName(c)}
              </option>
            ))}
          </select>

          <select
            value={selectedExamType}
            onChange={(e) => setSelectedExamType(e.target.value)}
            className={schoolInputCls}
          >
            {EXAM_TYPES.map((et) => (
              <option key={et} value={et}>
                {et}
              </option>
            ))}
          </select>

          {tab === 'entry' && (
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
          )}
        </div>
      )}

      {/* ENTER MARKS TAB */}
      {tab === 'entry' && (
        <div className="space-y-2.5">
          {allSubjects.length === 0 ? (
            <SchoolEmptyState
              icon={BookOpenCheck}
              title="Add a Subject First"
              description="Add subjects here (or assign subjects to teachers under Classes & Teachers) to start entering student marks."
              actionLabel={adminPerms.add ? 'Add Subject' : undefined}
              onAction={() => setTab('subjects')}
            />
          ) : filteredStudents.length === 0 ? (
            <SchoolEmptyState
              icon={Award}
              title="No Students Found"
              description="Register students in your School Manager Students tab first so they appear automatically here."
            />
          ) : (
            <>
              <div className={`${schoolCardCls} space-y-2`}>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {activeSubjectName} · {effectiveTermName}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {selectedExamType} · Enter scores out of 100
                    </p>
                  </div>
                  {(adminPerms.add || adminPerms.edit) && (
                    <button type="button" onClick={handleSaveMarksBatch} className={schoolPrimaryBtnCls}>
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Marks</span>
                    </button>
                  )}
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredStudents.map((stu) => {
                    const key = `${effectiveTermId}::${selectedExamType}::${activeSubjectName}::${stu.id}`;
                    const saved = getEntryScore(stu.id, activeSubjectName);
                    const val = draftScores[key] !== undefined ? draftScores[key] : saved !== null ? String(saved) : '';
                    const numeric = val !== '' ? Number(val) : NaN;
                    const band = Number.isFinite(numeric) ? resolveGrade(numeric, activeBands) : null;
                    return (
                      <div key={stu.id} className="py-2.5 flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {stu.title}
                          </p>
                          <p className="text-[10.5px] text-slate-500 truncate">{stu.subtitle || 'Class N/A'}</p>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          disabled={!adminPerms.add && !adminPerms.edit}
                          value={val}
                          onChange={(e) => setDraftScores((prev) => ({ ...prev, [key]: e.target.value }))}
                          placeholder="0–100"
                          className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-center focus:outline-hidden focus:ring-2 focus:ring-emerald-500/40"
                        />
                        <div className="w-14 text-right shrink-0">
                          {band ? (
                            <SchoolBadge
                              label={band.grade}
                              tone={numeric >= 70 ? 'emerald' : numeric >= 50 ? 'blue' : 'rose'}
                            />
                          ) : (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* REPORTS & REPORT CARDS TAB */}
      {tab === 'reports' && (
        <div className="space-y-2.5">
          {rankedReport.length === 0 ? (
            <SchoolEmptyState
              icon={FileText}
              title="No Student Reports Yet"
              description="Enter marks under the Enter Marks tab to automatically calculate totals, averages, grades, positions, and report cards."
            />
          ) : (
            rankedReport.map((row) => (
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
                    {row.overallGrade && (
                      <SchoolBadge
                        label={row.overallGrade.grade}
                        tone={row.average >= 70 ? 'emerald' : row.average >= 50 ? 'blue' : 'rose'}
                      />
                    )}
                  </div>
                  {row.subjectScores.length > 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {row.subjectScores.length} subject{row.subjectScores.length === 1 ? '' : 's'} · Total:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">{row.total}</strong> · Avg:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">{row.average.toFixed(1)}%</strong> · Points:{' '}
                      {row.totalPoints}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-400">No marks recorded for {effectiveTermName}.</p>
                  )}
                </div>
                {row.subjectScores.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setReportStudentId(row.student.id)}
                    className={schoolSecondaryBtnCls}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Report Card</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SUBJECTS TAB */}
      {tab === 'subjects' && (
        <div className="space-y-2.5">
          {allSubjects.length === 0 ? (
            <SchoolEmptyState
              icon={BookOpenCheck}
              title="No Subjects Configured"
              description="Add subjects here or assign subjects to teachers inside Classes & Teachers — they sync automatically."
              actionLabel={adminPerms.add ? 'Add First Subject' : undefined}
              onAction={() => setSubOpen(true)}
            />
          ) : (
            allSubjects.map((s) => (
              <div key={s.name} className={`${schoolCardCls} flex items-center justify-between gap-3`}>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{s.name}</h4>
                    {s.code && <SchoolBadge label={s.code} tone="slate" />}
                    <SchoolBadge label={s.classLabel} tone="indigo" />
                  </div>
                </div>
                {s.customId && adminPerms.delete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ id: s.customId!, label: `subject "${s.name}"` })}
                    className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* GRADING SCALE TAB */}
      {tab === 'grading' && (
        <div className="space-y-3">
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Active Scale: {activeScaleName}
                </h4>
                <p className="text-[11px] text-slate-500">Used to calculate grades, points &amp; remarks on report cards.</p>
              </div>
              {adminPerms.edit && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPresetScale('Uganda (D1–F9)', UGANDA_SCALE)}
                    className={schoolSecondaryBtnCls}
                  >
                    Use D1–F9
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetScale('Standard Letter (A–F)', LETTER_SCALE)}
                    className={schoolSecondaryBtnCls}
                  >
                    Use A–F
                  </button>
                  <button type="button" onClick={openCustomScaleModal} className={schoolPrimaryBtnCls}>
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>Customize</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeBands.map((b) => (
                <div
                  key={`${b.grade}-${b.minScore}`}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-black text-[#0E6A33] dark:text-emerald-400 w-7">{b.grade}</span>
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {b.minScore}–{b.maxScore}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {b.points} pt · {b.remark}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Subject Modal */}
      <SchoolModal open={subOpen} title="Add Subject" onClose={() => setSubOpen(false)}>
        <form onSubmit={handleAddSubject} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Subject Name *</label>
            <input type="text" value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="e.g. Mathematics" className={schoolInputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Code (optional)</label>
              <input type="text" value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="e.g. MTH" className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Class Scope</label>
              <select value={subClass} onChange={(e) => setSubClass(e.target.value)} className={schoolInputCls}>
                <option value="All Classes">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={normalizeClassName(c)}>
                    {normalizeClassName(c)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setSubOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Subject</button>
          </div>
        </form>
      </SchoolModal>

      {/* Custom Grading Scale Modal */}
      <SchoolModal
        open={scaleModalOpen}
        title="Customize Grading Scale"
        subtitle="One line per grade: Grade:Min-Max:Points:Remark"
        onClose={() => setScaleModalOpen(false)}
      >
        <form onSubmit={handleSaveCustomScale} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Scale Name</label>
            <input type="text" value={scaleDraftName} onChange={(e) => setScaleDraftName(e.target.value)} className={schoolInputCls} required />
          </div>
          <div>
            <label className={schoolLabelCls}>Grade Bands</label>
            <textarea
              rows={8}
              value={scaleDraftText}
              onChange={(e) => setScaleDraftText(e.target.value)}
              className={`${schoolInputCls} font-mono text-[11px]`}
              required
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setScaleModalOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Scale</button>
          </div>
        </form>
      </SchoolModal>

      {/* Report Card Preview + Print + Download PDF */}
      <SchoolModal
        open={Boolean(reportRow)}
        title="Student Report Card"
        subtitle={reportRow ? `${reportRow.student.title} · ${effectiveTermName}` : ''}
        maxWidthClass="max-w-xl"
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
                  {[business.address, business.phone].filter(Boolean).join(' · ') || 'Academic Report Card'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div><span className="text-slate-400">Student:</span> <strong>{reportRow.student.title}</strong></div>
                <div className="text-right"><span className="text-slate-400">Term:</span> <strong>{effectiveTermName}</strong></div>
                <div><span className="text-slate-400">Class:</span> <strong>{reportRow.student.subtitle || '—'}</strong></div>
                <div className="text-right"><span className="text-slate-400">Exam:</span> <strong>{selectedExamType}</strong></div>
                <div><span className="text-slate-400">ID:</span> <strong>{reportRow.student.codeOrRef || '—'}</strong></div>
                <div className="text-right">
                  <span className="text-slate-400">Position:</span>{' '}
                  <strong>{reportRow.position ? `${reportRow.position} of ${totalRankedStudents}` : '—'}</strong>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 text-[10.5px]">
                      <th className="text-left px-2 py-1.5 rounded-l-lg">Subject</th>
                      <th className="text-center px-2 py-1.5">Score</th>
                      <th className="text-center px-2 py-1.5">Grade</th>
                      <th className="text-center px-2 py-1.5">Pts</th>
                      <th className="text-left px-2 py-1.5 rounded-r-lg">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reportRow.subjectScores.map((s) => (
                      <tr key={s.subject}>
                        <td className="px-2 py-1.5 font-bold">{s.subject}</td>
                        <td className="px-2 py-1.5 text-center">{s.score}</td>
                        <td className="px-2 py-1.5 text-center font-black">{s.grade.grade}</td>
                        <td className="px-2 py-1.5 text-center">{s.grade.points}</td>
                        <td className="px-2 py-1.5 text-slate-500">{s.grade.remark}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-center text-[11px]">
                <div>
                  <span className="block text-[9.5px] uppercase text-slate-400">Total</span>
                  <strong className="text-sm">{reportRow.total}</strong>
                </div>
                <div>
                  <span className="block text-[9.5px] uppercase text-slate-400">Average</span>
                  <strong className="text-sm">{reportRow.average.toFixed(1)}%</strong>
                </div>
                <div>
                  <span className="block text-[9.5px] uppercase text-slate-400">Grade</span>
                  <strong className="text-sm text-[#0E6A33] dark:text-emerald-400">
                    {reportRow.overallGrade?.grade || '—'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className={`${schoolSecondaryBtnCls} flex-1`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadReportPdf()}
                className={`${schoolPrimaryBtnCls} flex-1`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
            </div>
          </div>
        )}
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Subject?"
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
