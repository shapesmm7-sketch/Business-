import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  Check,
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Clock,
  Users,
  BookOpen,
  CheckCircle2,
  XCircle,
  Calendar,
  GraduationCap,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BusinessWorker,
  SchoolClassTeacher,
  SchoolTermConfig,
  SchoolTermFilterId,
  SchoolTeacherLessonLog,
  SectorRecord,
} from '../types';
import { StorageService } from '../services/storage';
import { getClassSubjects, getSchoolSubjects } from './school/schoolShared';
import { matchesYearFilter } from './YearFilterButton';
import { isDateInSchoolTerm } from './SchoolTermBar';

interface SchoolClassesSectionProps {
  records: SectorRecord[];
  allTabRecords: SectorRecord[];
  yearFilter: string;
  onResetYearFilter: () => void;
  activeSchoolTerm: SchoolTermFilterId;
  schoolTerms: SchoolTermConfig[];
  onRecordsChanged: () => void;
  showToast: (msg: string) => void;
}

type MainSubView = 'classes' | 'director_log';
type ManageTab = 'teachers' | 'history';
type LogFilterStatus = 'ALL' | 'attended' | 'missed';

const MISSED_REASON_PRESETS = [
  'Sick / Medical Leave',
  'Family Emergency',
  'Late Arrival',
  'School Meeting / Official Duty',
  'Transport Issue',
  'Personal Leave',
  'No Notice Given',
];

const formatTime12h = (timeStr?: string): string => {
  if (!timeStr) return '—';
  const trimmed = timeStr.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return trimmed;
  let hour = parseInt(match[1], 10);
  const mins = match[2];
  if (Number.isNaN(hour)) return trimmed;
  const ampm = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${mins} ${ampm}`;
};

const formatDisplayDate = (dateStr?: string): string => {
  if (!dateStr) return '—';
  const parts = dateStr.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const createEmptyTeacherRow = (): SchoolClassTeacher => ({
  id: `ct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  teacherName: '',
  subject: '',
  entryTime: '08:00',
  exitTime: '09:00',
  days: '',
});

export const SchoolClassesSection: React.FC<SchoolClassesSectionProps> = ({
  records,
  allTabRecords,
  yearFilter,
  onResetYearFilter,
  activeSchoolTerm,
  schoolTerms,
  onRecordsChanged,
  showToast,
}) => {
  const workers: BusinessWorker[] = useMemo(() => StorageService.getWorkers().filter((w) => w && w.isActive !== false), [records]);
  const masterSubjects = useMemo(() => getSchoolSubjects(), [records]);
  const masterSubjectNames = useMemo(() => masterSubjects.map((s) => s.name), [masterSubjects]);

  const [mainSubView, setMainSubView] = useState<MainSubView>('classes');
  const [searchQuery, setSearchQuery] = useState('');
  const [managingClassId, setManagingClassId] = useState<string | null>(null);
  const [manageTab, setManageTab] = useState<ManageTab>('teachers');
  const [classLogFilter, setClassLogFilter] = useState<LogFilterStatus>('ALL');

  // Director cross-class report filters
  const [directorTeacherFilter, setDirectorTeacherFilter] = useState<string>('ALL');
  const [directorClassFilter, setDirectorClassFilter] = useState<string>('ALL');
  const [directorStatusFilter, setDirectorStatusFilter] = useState<LogFilterStatus>('ALL');
  const [directorSearch, setDirectorSearch] = useState<string>('');

  // Add / Edit Class Modal
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SectorRecord | null>(null);
  const [formClassName, setFormClassName] = useState('');
  const [formStream, setFormStream] = useState('');
  const [formStudentCount, setFormStudentCount] = useState('');
  const [formLevel, setFormLevel] = useState('Primary');
  const [formClassNotes, setFormClassNotes] = useState('');
  const [formClassSubjects, setFormClassSubjects] = useState<string[]>([]);
  const [formTeachers, setFormTeachers] = useState<SchoolClassTeacher[]>([createEmptyTeacherRow()]);
  const [classFormError, setClassFormError] = useState<string | null>(null);

  // Add / Edit Single Teacher inside Manage View
  const [teacherModalTargetClass, setTeacherModalTargetClass] = useState<SectorRecord | null>(null);
  const [editingTeacherSlot, setEditingTeacherSlot] = useState<SchoolClassTeacher | null>(null);
  const [tWorkerId, setTWorkerId] = useState('');
  const [tName, setTName] = useState('');
  const [tSubject, setTSubject] = useState('');
  const [tEntryTime, setTEntryTime] = useState('08:00');
  const [tExitTime, setTExitTime] = useState('09:00');
  const [tDays, setTDays] = useState('');
  const [teacherFormError, setTeacherFormError] = useState<string | null>(null);

  // Mark Teacher Lesson Attendance (Attended / Missed) Modal
  const [attendanceModal, setAttendanceModal] = useState<{
    classRec: SectorRecord;
    teacher: SchoolClassTeacher;
    status: 'attended' | 'missed';
    editingLog?: SchoolTeacherLessonLog;
  } | null>(null);
  const [logDate, setLogDate] = useState('');
  const [logEntryTime, setLogEntryTime] = useState('');
  const [logExitTime, setLogExitTime] = useState('');
  const [logReason, setLogReason] = useState('');
  const [logNotes, setLogNotes] = useState('');
  const [logError, setLogError] = useState<string | null>(null);

  // Confirm Deletions
  const [pendingDeleteClass, setPendingDeleteClass] = useState<SectorRecord | null>(null);
  const [pendingDeleteLog, setPendingDeleteLog] = useState<{
    classRec: SectorRecord;
    log: SchoolTeacherLessonLog;
  } | null>(null);

  const classRecords = useMemo(
    () => records.filter((r) => !r.sectionKey || r.sectionKey === 'notices'),
    [records]
  );
  const allClassRecords = useMemo(
    () => allTabRecords.filter((r) => !r.sectionKey || r.sectionKey === 'notices'),
    [allTabRecords]
  );

  const managingClass = useMemo(
    () =>
      managingClassId
        ? classRecords.find((r) => r.id === managingClassId) ||
          allClassRecords.find((r) => r.id === managingClassId) ||
          null
        : null,
    [managingClassId, classRecords, allClassRecords]
  );

  const filterLogsByPeriod = (rawLogs: SchoolTeacherLessonLog[]) => {
    return rawLogs.filter((log) => {
      if (activeSchoolTerm !== 'all') {
        if (!isDateInSchoolTerm(log.date || log.createdAt?.slice(0, 10), activeSchoolTerm, schoolTerms)) {
          return false;
        }
      }
      if (yearFilter !== 'all') {
        if (!matchesYearFilter(yearFilter, log.date, log.createdAt)) return false;
      }
      return true;
    });
  };

  const getClassStats = (rec: SectorRecord) => {
    const teachers = Array.isArray(rec.classTeachers) ? rec.classTeachers : [];
    const rawLogs = Array.isArray(rec.teacherLessonLogs) ? rec.teacherLessonLogs : [];
    const logs = filterLogsByPeriod(rawLogs);
    const attendedCount = logs.filter((l) => l.status === 'attended').length;
    const missedCount = logs.filter((l) => l.status === 'missed').length;
    const studentsCount = Number(rec.quantity) || 0;

    return {
      teachers,
      logs,
      attendedCount,
      missedCount,
      studentsCount,
    };
  };

  const schoolSummary = useMemo(() => {
    let totalClasses = classRecords.length;
    let totalStudents = 0;
    let totalTeacherSlots = 0;
    let totalAttended = 0;
    let totalMissed = 0;

    for (const rec of classRecords) {
      const st = getClassStats(rec);
      totalStudents += st.studentsCount;
      totalTeacherSlots += st.teachers.length;
      totalAttended += st.attendedCount;
      totalMissed += st.missedCount;
    }

    return {
      totalClasses,
      totalStudents,
      totalTeacherSlots,
      totalAttended,
      totalMissed,
    };
  }, [classRecords, yearFilter, activeSchoolTerm, schoolTerms]);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classRecords;
    return classRecords.filter((rec) => {
      const teachers = Array.isArray(rec.classTeachers) ? rec.classTeachers : [];
      const matchClass =
        rec.title.toLowerCase().includes(q) ||
        (rec.subtitle || '').toLowerCase().includes(q) ||
        (rec.category || '').toLowerCase().includes(q) ||
        (rec.notes || '').toLowerCase().includes(q);
      const matchTeacher = teachers.some(
        (t) =>
          t.teacherName.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q)
      );
      return matchClass || matchTeacher;
    });
  }, [classRecords, searchQuery]);

  // Flatten all lesson logs across all classes for the Director Attendance Report
  const allDirectorLogs = useMemo(() => {
    const combined: Array<{ classRec: SectorRecord; log: SchoolTeacherLessonLog }> = [];
    for (const rec of allClassRecords) {
      const rawLogs = Array.isArray(rec.teacherLessonLogs) ? rec.teacherLessonLogs : [];
      const filteredPeriod = filterLogsByPeriod(rawLogs);
      for (const log of filteredPeriod) {
        combined.push({ classRec: rec, log });
      }
    }
    return combined.sort((a, b) => {
      const dateCmp = (b.log.date || '').localeCompare(a.log.date || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.log.createdAt || '').localeCompare(a.log.createdAt || '');
    });
  }, [allClassRecords, yearFilter, activeSchoolTerm, schoolTerms]);

  const distinctDirectorTeachers = useMemo(() => {
    const names = new Set<string>();
    for (const rec of allClassRecords) {
      (rec.classTeachers || []).forEach((t) => {
        if (t.teacherName.trim()) names.add(t.teacherName.trim());
      });
      (rec.teacherLessonLogs || []).forEach((l) => {
        if (l.teacherName.trim()) names.add(l.teacherName.trim());
      });
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [allClassRecords]);

  const filteredDirectorLogs = useMemo(() => {
    const q = directorSearch.trim().toLowerCase();
    return allDirectorLogs.filter(({ classRec, log }) => {
      if (directorStatusFilter !== 'ALL' && log.status !== directorStatusFilter) return false;
      if (directorClassFilter !== 'ALL' && classRec.id !== directorClassFilter) return false;
      if (
        directorTeacherFilter !== 'ALL' &&
        log.teacherName.trim().toLowerCase() !== directorTeacherFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        log.teacherName.toLowerCase().includes(q) ||
        log.subject.toLowerCase().includes(q) ||
        classRec.title.toLowerCase().includes(q) ||
        (log.reason || '').toLowerCase().includes(q) ||
        (log.notes || '').toLowerCase().includes(q)
      );
    });
  }, [allDirectorLogs, directorStatusFilter, directorClassFilter, directorTeacherFilter, directorSearch]);

  const directorFilteredStats = useMemo(() => {
    const attended = filteredDirectorLogs.filter((x) => x.log.status === 'attended').length;
    const missed = filteredDirectorLogs.filter((x) => x.log.status === 'missed').length;
    return { attended, missed, total: filteredDirectorLogs.length };
  }, [filteredDirectorLogs]);

  // Open Add / Edit Class Modal
  const openCreateClassModal = () => {
    setEditingClass(null);
    setFormClassName('');
    setFormStream('');
    setFormStudentCount('');
    setFormLevel('Primary');
    setFormClassNotes('');
    setFormClassSubjects([]);
    setFormTeachers([]);
    setClassFormError(null);
    setIsClassModalOpen(true);
  };

  const openEditClassModal = (rec: SectorRecord) => {
    setEditingClass(rec);
    setFormClassName(rec.title || '');
    setFormStream(rec.subtitle || '');
    setFormStudentCount(rec.quantity !== undefined ? String(rec.quantity) : '');
    setFormLevel(rec.category || 'Primary');
    setFormClassNotes(rec.notes || '');
    setFormClassSubjects(getClassSubjects(rec));
    const existingTeachers = Array.isArray(rec.classTeachers) ? rec.classTeachers : [];
    setFormTeachers(existingTeachers.map((t) => ({ ...t })));
    setClassFormError(null);
    setIsClassModalOpen(true);
  };

  const handleUpdateTeacherRow = (id: string, patch: Partial<SchoolClassTeacher>) => {
    setFormTeachers((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleSaveClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formClassName.trim()) {
      setClassFormError('Please enter the class name.');
      return;
    }

    const studentsNum = formStudentCount.trim() ? Math.max(0, Math.round(Number(formStudentCount) || 0)) : 0;

    const cleanTeachers: SchoolClassTeacher[] = [];
    for (const row of formTeachers) {
      const hasAny = row.teacherName.trim() || row.subject.trim();
      if (!hasAny) continue;
      if (!row.teacherName.trim()) {
        setClassFormError('Please select a teacher from School Staff for every row.');
        return;
      }
      if (!row.subject.trim()) {
        setClassFormError('Please select a subject for every teacher row.');
        return;
      }
      cleanTeachers.push({
        id: row.id,
        workerId: row.workerId || undefined,
        teacherName: row.teacherName.trim(),
        subject: row.subject.trim(),
        entryTime: row.entryTime || '08:00',
        exitTime: row.exitTime || '09:00',
        days: row.days?.trim() || undefined,
      });
    }

    const combinedSubjects = Array.from(
      new Set([
        ...formClassSubjects.map((s) => s.trim()).filter(Boolean),
        ...cleanTeachers.map((t) => t.subject).filter((s) => s && s.toLowerCase() !== 'general'),
      ])
    ).sort((a, b) => a.localeCompare(b));

    const now = new Date().toISOString();
    const today = now.split('T')[0];
    const nextRecord: SectorRecord = {
      id: editingClass?.id || `sec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      businessType: 'school',
      sectionKey: 'notices',
      title: formClassName.trim(),
      subtitle: formStream.trim() || undefined,
      category: formLevel || 'Primary',
      quantity: studentsNum,
      unit: 'students',
      classTeachers: cleanTeachers,
      teacherLessonLogs: editingClass?.teacherLessonLogs || [],
      schoolMeta: {
        ...(editingClass?.schoolMeta || {}),
        subjects: combinedSubjects,
      },
      date: editingClass?.date || today,
      status: editingClass?.status || 'Active',
      notes: formClassNotes.trim() || undefined,
      createdAt: editingClass?.createdAt || now,
      updatedAt: now,
    };

    StorageService.saveSectorRecord(nextRecord);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    setIsClassModalOpen(false);
    showToast(editingClass ? 'Class updated' : 'Class added');
  };

  // Single Teacher Add/Edit inside Manage page
  const openAddTeacherSlotModal = (classRec: SectorRecord) => {
    setTeacherModalTargetClass(classRec);
    setEditingTeacherSlot(null);
    setTWorkerId('');
    setTName('');
    setTSubject('');
    setTEntryTime('08:00');
    setTExitTime('09:00');
    setTDays('');
    setTeacherFormError(null);
  };

  const openEditTeacherSlotModal = (classRec: SectorRecord, slot: SchoolClassTeacher) => {
    setTeacherModalTargetClass(classRec);
    setEditingTeacherSlot(slot);
    setTWorkerId(slot.workerId || '');
    setTName(slot.teacherName);
    setTSubject(slot.subject);
    setTEntryTime(slot.entryTime || '08:00');
    setTExitTime(slot.exitTime || '09:00');
    setTDays(slot.days || '');
    setTeacherFormError(null);
  };

  const handleSaveTeacherSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherModalTargetClass) return;
    if (!tName.trim()) {
      setTeacherFormError('Please select a teacher from School Staff.');
      return;
    }
    if (!tSubject.trim()) {
      setTeacherFormError('Please select a subject from the Subjects list.');
      return;
    }

    const existing = Array.isArray(teacherModalTargetClass.classTeachers)
      ? teacherModalTargetClass.classTeachers
      : [];

    const slotObj: SchoolClassTeacher = {
      id: editingTeacherSlot?.id || `ct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      workerId: tWorkerId || undefined,
      teacherName: tName.trim(),
      subject: tSubject.trim(),
      entryTime: tEntryTime || '08:00',
      exitTime: tExitTime || '09:00',
      days: tDays.trim() || undefined,
    };

    const nextTeachers = editingTeacherSlot
      ? existing.map((t) => (t.id === editingTeacherSlot.id ? slotObj : t))
      : [...existing, slotObj];

    const updated: SectorRecord = {
      ...teacherModalTargetClass,
      classTeachers: nextTeachers,
      updatedAt: new Date().toISOString(),
    };

    StorageService.saveSectorRecord(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    setTeacherModalTargetClass(null);
    showToast(editingTeacherSlot ? 'Teacher updated' : 'Teacher added to class');
  };

  const canDeleteSchoolRecords = StorageService.canAdminDelete();

  const handleRemoveTeacherSlot = (classRec: SectorRecord, slotId: string) => {
    if (!StorageService.canAdminDelete()) {
      showToast('Permission required to remove teacher');
      return;
    }
    const existing = Array.isArray(classRec.classTeachers) ? classRec.classTeachers : [];
    const updated: SectorRecord = {
      ...classRec,
      classTeachers: existing.filter((t) => t.id !== slotId),
      updatedAt: new Date().toISOString(),
    };
    StorageService.saveSectorRecord(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    showToast('Teacher removed from class');
  };

  // Mark Lesson Attended / Missed
  const openAttendanceModal = (
    classRec: SectorRecord,
    teacher: SchoolClassTeacher,
    status: 'attended' | 'missed',
    editingLog?: SchoolTeacherLessonLog
  ) => {
    const today = new Date().toISOString().split('T')[0];
    setAttendanceModal({ classRec, teacher, status, editingLog });
    setLogDate(editingLog?.date || today);
    setLogEntryTime(editingLog?.entryTime || teacher.entryTime || '08:00');
    setLogExitTime(editingLog?.exitTime || teacher.exitTime || '09:00');
    setLogReason(editingLog?.reason || '');
    setLogNotes(editingLog?.notes || '');
    setLogError(null);
  };

  const handleSaveAttendanceLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!attendanceModal) return;
    const { classRec, teacher, status, editingLog } = attendanceModal;
    if (!logDate) {
      setLogError('Please choose a date.');
      return;
    }
    if (status === 'missed' && !logReason.trim()) {
      setLogError('Please enter or select the reason the teacher missed the lesson.');
      return;
    }

    const now = new Date().toISOString();
    const nextEntry: SchoolTeacherLessonLog = {
      id: editingLog?.id || `tlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      classId: classRec.id,
      className: classRec.title,
      teacherSlotId: teacher.id,
      workerId: teacher.workerId,
      teacherName: teacher.teacherName,
      subject: teacher.subject,
      date: logDate,
      entryTime: logEntryTime || teacher.entryTime,
      exitTime: logExitTime || teacher.exitTime,
      status,
      reason: status === 'missed' ? logReason.trim() : undefined,
      notes: logNotes.trim() || undefined,
      createdAt: editingLog?.createdAt || now,
    };

    const existingLogs = Array.isArray(classRec.teacherLessonLogs) ? classRec.teacherLessonLogs : [];
    const nextLogs = editingLog
      ? existingLogs.map((l) => (l.id === editingLog.id ? nextEntry : l))
      : [nextEntry, ...existingLogs];

    const updated: SectorRecord = {
      ...classRec,
      teacherLessonLogs: nextLogs,
      updatedAt: now,
    };

    StorageService.saveSectorRecord(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    setAttendanceModal(null);
    showToast(
      status === 'attended'
        ? `Marked ${teacher.teacherName} as Attended`
        : `Marked ${teacher.teacherName} as Missed Lesson`
    );
  };

  const handleConfirmDeleteClass = () => {
    if (!pendingDeleteClass || !StorageService.canAdminDelete()) {
      setPendingDeleteClass(null);
      return;
    }
    const deletedId = pendingDeleteClass.id;
    StorageService.deleteSectorRecord(deletedId);
    if (managingClassId === deletedId) setManagingClassId(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    setPendingDeleteClass(null);
    showToast('Class deleted');
  };

  const handleConfirmDeleteLog = () => {
    if (!pendingDeleteLog || !StorageService.canAdminDelete()) {
      setPendingDeleteLog(null);
      return;
    }
    const { classRec, log } = pendingDeleteLog;
    const existingLogs = Array.isArray(classRec.teacherLessonLogs) ? classRec.teacherLessonLogs : [];
    const updated: SectorRecord = {
      ...classRec,
      teacherLessonLogs: existingLogs.filter((l) => l.id !== log.id),
      updatedAt: new Date().toISOString(),
    };
    StorageService.saveSectorRecord(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    onRecordsChanged();
    setPendingDeleteLog(null);
    showToast('Lesson log deleted');
  };

  /* -------------------------------------------------------------------------- */
  /* DEDICATED CLASS MANAGEMENT PAGE                                            */
  /* -------------------------------------------------------------------------- */
  const renderClassManagePage = (rec: SectorRecord) => {
    const st = getClassStats(rec);
    const filteredLogs = st.logs
      .filter((l) => classLogFilter === 'ALL' || l.status === classLogFilter)
      .sort((a, b) => {
        const d = (b.date || '').localeCompare(a.date || '');
        if (d !== 0) return d;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });

    return (
      <div className="space-y-4 animate-fadeIn">
        {/* Top Navigation & Class Header Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setManagingClassId(null)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Classes</span>
            </button>

            <button
              type="button"
              onClick={() => openEditClassModal(rec)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Class</span>
            </button>
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900 dark:text-white leading-tight">
                  {rec.title}
                </h2>
                {rec.category && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 text-[10px] font-extrabold">
                    {rec.category}
                  </span>
                )}
              </div>
              {rec.subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{rec.subtitle}</p>
              )}
              {rec.notes && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{rec.notes}</p>
              )}
              {getClassSubjects(rec).length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {getClassSubjects(rec).map((subj) => (
                    <span
                      key={subj}
                      className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold border border-indigo-200/70 dark:border-indigo-800/60"
                    >
                      {subj}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4-Metric Class Summary Strip */}
          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-center">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Students</div>
              <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {st.studentsCount}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-center">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Teachers</div>
              <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {st.teachers.length}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-center">
              <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Attended</div>
              <div className="text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                {st.attendedCount}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-center">
              <div className="text-[10px] font-bold text-rose-700 dark:text-rose-300">Missed</div>
              <div className="text-sm font-black text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">
                {st.missedCount}
              </div>
            </div>
          </div>
        </div>

        {/* Sub-tab inside Manage View */}
        <div className="p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl flex items-center gap-1 border border-slate-200/80 dark:border-slate-700/80">
          <button
            type="button"
            onClick={() => setManageTab('teachers')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${
              manageTab === 'teachers'
                ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Teachers & Times ({st.teachers.length})
          </button>
          <button
            type="button"
            onClick={() => setManageTab('history')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${
              manageTab === 'history'
                ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Attendance Log ({st.logs.length})
          </button>
        </div>

        {manageTab === 'teachers' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Teachers Teaching {rec.title}
              </h3>
              <button
                type="button"
                onClick={() => openAddTeacherSlotModal(rec)}
                className="px-3 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center gap-1 shadow-2xs active:scale-95 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Teacher</span>
              </button>
            </div>

            {st.teachers.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No teachers assigned to {rec.title} yet. Add teachers, subjects, and class entry/exit times.
                </p>
                <button
                  type="button"
                  onClick={() => openAddTeacherSlotModal(rec)}
                  className="px-4 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Teacher</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {st.teachers.map((teacher) => {
                  const tLogs = st.logs.filter(
                    (l) =>
                      l.teacherSlotId === teacher.id ||
                      (l.teacherName.trim().toLowerCase() === teacher.teacherName.trim().toLowerCase() &&
                        l.subject.trim().toLowerCase() === teacher.subject.trim().toLowerCase())
                  );
                  const tAttended = tLogs.filter((l) => l.status === 'attended').length;
                  const tMissed = tLogs.filter((l) => l.status === 'missed').length;
                  const latestLog = [...tLogs].sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];

                  return (
                    <div
                      key={teacher.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {teacher.teacherName}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[10px] font-extrabold border border-sky-200/70 dark:border-sky-800/60">
                              {teacher.subject}
                            </span>
                          </div>

                          <div className="mt-1.5 flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400" />
                              Enters: {formatTime12h(teacher.entryTime)} → Moves out: {formatTime12h(teacher.exitTime)}
                            </span>
                            {teacher.days && (
                              <span className="text-slate-500 dark:text-slate-400">· {teacher.days}</span>
                            )}
                          </div>

                          <div className="mt-1.5 flex items-center gap-2 text-[11px] font-bold">
                            <span className="text-emerald-700 dark:text-emerald-400">
                              Attended: {tAttended}
                            </span>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span className={tMissed > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}>
                              Missed: {tMissed}
                            </span>
                          </div>

                          {latestLog && (
                            <div
                              className={`mt-2 px-2.5 py-1.5 rounded-xl text-[11px] ${
                                latestLog.status === 'missed'
                                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60'
                                  : 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/50'
                              }`}
                            >
                              <span className="font-bold">
                                Last ({formatDisplayDate(latestLog.date)}):{' '}
                                {latestLog.status === 'attended' ? 'Attended' : 'Missed'}
                              </span>
                              {latestLog.status === 'missed' && latestLog.reason && (
                                <span> — Reason: {latestLog.reason}</span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditTeacherSlotModal(rec, teacher)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Edit teacher & times"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {canDeleteSchoolRecords && (
                            <button
                              type="button"
                              onClick={() => handleRemoveTeacherSlot(rec, teacher.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              title="Remove teacher from class"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Mark Attended / Mark Missed Buttons */}
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => openAttendanceModal(rec, teacher, 'attended')}
                          className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 transition cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Mark Attended</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openAttendanceModal(rec, teacher, 'missed')}
                          className="py-2.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Mark Missed</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {([
                { id: 'ALL', label: `All (${st.logs.length})` },
                { id: 'attended', label: `Attended (${st.attendedCount})` },
                { id: 'missed', label: `Missed (${st.missedCount})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setClassLogFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold whitespace-nowrap cursor-pointer transition ${
                    classLogFilter === tab.id
                      ? 'bg-[#0E6A33] text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredLogs.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
                No lesson attendance records yet for this filter. Use "Mark Attended" or "Mark Missed" on any teacher in this class.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl p-3.5 border shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2 ${
                      log.status === 'missed'
                        ? 'border-rose-200 dark:border-rose-900/60'
                        : 'border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                              log.status === 'attended'
                                ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {log.status === 'attended' ? 'Attended' : 'Missed Lesson'}
                          </span>
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {log.teacherName}
                          </span>
                          <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                            · {log.subject}
                          </span>
                        </div>

                        <div className="mt-1 flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Calendar className="w-3 h-3" />
                            {formatDisplayDate(log.date)}
                          </span>
                          {(log.entryTime || log.exitTime) && (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3 h-3" />
                              {formatTime12h(log.entryTime)} – {formatTime12h(log.exitTime)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const matchedTeacher: SchoolClassTeacher =
                              st.teachers.find((t) => t.id === log.teacherSlotId) || {
                                id: log.teacherSlotId || `ct-temp`,
                                teacherName: log.teacherName,
                                subject: log.subject,
                                entryTime: log.entryTime || '08:00',
                                exitTime: log.exitTime || '09:00',
                              };
                            openAttendanceModal(rec, matchedTeacher, log.status, log);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Edit record"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {canDeleteSchoolRecords && (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteLog({ classRec: rec, log })}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            title="Delete log"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {log.status === 'missed' && log.reason && (
                      <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/60 text-xs text-rose-800 dark:text-rose-200">
                        <span className="font-extrabold">Reason Missed: </span>
                        <span>{log.reason}</span>
                      </div>
                    )}
                    {log.notes && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Note: {log.notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  /* -------------------------------------------------------------------------- */
  /* MAIN CLASSES/TEACHERS VIEW                                                 */
  /* -------------------------------------------------------------------------- */
  return (
    <div className="space-y-4">
      {managingClass ? (
        renderClassManagePage(managingClass)
      ) : (
        <>
          {/* Summary Strip & Primary Add Button */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  School · Classes/Teachers
                </div>
                <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {schoolSummary.totalClasses} {schoolSummary.totalClasses === 1 ? 'Class' : 'Classes'}
                </div>
              </div>

              <button
                id="btn-school-add-class"
                type="button"
                onClick={openCreateClassModal}
                className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs active:scale-95 transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add Class</span>
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Students</div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {schoolSummary.totalStudents}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Teachers</div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {schoolSummary.totalTeacherSlots}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Attended</div>
                <div className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  {schoolSummary.totalAttended}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Missed</div>
                <div className="text-xs sm:text-sm font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                  {schoolSummary.totalMissed}
                </div>
              </div>
            </div>
          </div>

          {/* Sub-view Switcher: Classes List vs Director Attendance Report */}
          <div className="p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl flex items-center gap-1 border border-slate-200/80 dark:border-slate-700/80">
            <button
              type="button"
              onClick={() => setMainSubView('classes')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                mainSubView === 'classes'
                  ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Classes ({classRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setMainSubView('director_log')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                mainSubView === 'director_log'
                  ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Director Teacher Report ({allDirectorLogs.length})
            </button>
          </div>

          {mainSubView === 'classes' ? (
            <>
              {classRecords.length > 0 && (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search classes, teachers, or subjects..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              {filteredClasses.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#EAF6EC] dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {allClassRecords.length === 0
                        ? 'No Classes Added Yet'
                        : classRecords.length === 0 && yearFilter !== 'all'
                        ? `No Classes in ${yearFilter}`
                        : 'No Matching Classes'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                      {allClassRecords.length === 0
                        ? 'Add classes, number of students, teachers and their subjects, class entry & exit times, and mark attended or missed lessons.'
                        : classRecords.length === 0 && yearFilter !== 'all'
                        ? `No classes or lesson attendance recorded for ${yearFilter}.`
                        : 'Try clearing your search filter.'}
                    </p>
                  </div>
                  {allClassRecords.length === 0 ? (
                    <button
                      type="button"
                      onClick={openCreateClassModal}
                      className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-bold text-xs shadow-xs active:scale-95 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add First Class</span>
                    </button>
                  ) : classRecords.length === 0 && yearFilter !== 'all' ? (
                    <button
                      type="button"
                      onClick={onResetYearFilter}
                      className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Show All Years</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredClasses.map((rec) => {
                    const st = getClassStats(rec);
                    return (
                      <div
                        key={rec.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div
                            className="min-w-0 flex-1 cursor-pointer"
                            onClick={() => {
                              setManagingClassId(rec.id);
                              setManageTab('teachers');
                              setClassLogFilter('ALL');
                            }}
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                                {rec.title}
                              </h3>
                              {rec.category && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                                  {rec.category}
                                </span>
                              )}
                              {rec.subtitle && (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  · {rec.subtitle}
                                </span>
                              )}
                            </div>

                            <div className="mt-1.5 flex items-center flex-wrap gap-2 text-[11px] font-bold">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300">
                                <Users className="w-3 h-3" />
                                {st.studentsCount} Students
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                <BookOpen className="w-3 h-3" />
                                {st.teachers.length} {st.teachers.length === 1 ? 'Teacher' : 'Teachers'}
                              </span>
                              {st.attendedCount > 0 && (
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  ✓ {st.attendedCount} Attended
                                </span>
                              )}
                              {st.missedCount > 0 && (
                                <span className="text-rose-600 dark:text-rose-400">
                                  ✕ {st.missedCount} Missed
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditClassModal(rec)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              title="Edit class"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {canDeleteSchoolRecords && (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteClass(rec)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                title="Delete class"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setManagingClassId(rec.id);
                            setManageTab('teachers');
                            setClassLogFilter('ALL');
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#EAF6EC] dark:bg-emerald-950/70 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/70 text-[#0E6A33] dark:text-emerald-300 font-extrabold text-xs flex items-center justify-center gap-1.5 transition active:scale-[0.99] cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Manage Class & Add All Teachers ({st.teachers.length})</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* DIRECTOR TEACHER ATTENDANCE REPORT (ACROSS ALL CLASSES) */
            <div className="space-y-3 animate-fadeIn">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  Filter Lesson Attendance
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label="Filter by teacher"
                    value={directorTeacherFilter}
                    onChange={(e) => setDirectorTeacherFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white"
                  >
                    <option value="ALL">All Teachers</option>
                    {distinctDirectorTeachers.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by class"
                    value={directorClassFilter}
                    onChange={(e) => setDirectorClassFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white"
                  >
                    <option value="ALL">All Classes</option>
                    {allClassRecords.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={directorSearch}
                    onChange={(e) => setDirectorSearch(e.target.value)}
                    placeholder="Search teacher, subject, class or reason missed..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {([
                    { id: 'ALL', label: `All (${directorFilteredStats.total})` },
                    { id: 'attended', label: `Attended (${directorFilteredStats.attended})` },
                    { id: 'missed', label: `Missed Only (${directorFilteredStats.missed})` },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDirectorStatusFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold whitespace-nowrap cursor-pointer transition ${
                        directorStatusFilter === tab.id
                          ? tab.id === 'missed'
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#0E6A33] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredDirectorLogs.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
                  No teacher attendance records match this filter yet. Open a class and tap "Manage Class & Mark Attendance" to record when teachers attend or miss lessons.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredDirectorLogs.map(({ classRec, log }) => (
                    <div
                      key={log.id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl p-3.5 border shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2 ${
                        log.status === 'missed'
                          ? 'border-rose-200 dark:border-rose-900/60'
                          : 'border-slate-200/80 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                                log.status === 'attended'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {log.status === 'attended' ? 'Attended' : 'Missed'}
                            </span>
                            <span className="text-xs font-black text-slate-900 dark:text-white">
                              {log.teacherName}
                            </span>
                            <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                              · {log.subject}
                            </span>
                          </div>

                          <div className="mt-1 flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-bold text-slate-700 dark:text-slate-300">
                              {classRec.title}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatDisplayDate(log.date)}
                            </span>
                            {(log.entryTime || log.exitTime) && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3 h-3" />
                                {formatTime12h(log.entryTime)} – {formatTime12h(log.exitTime)}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setManagingClassId(classRec.id);
                            setManageTab('history');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 shrink-0 cursor-pointer"
                        >
                          Open Class
                        </button>
                      </div>

                      {log.status === 'missed' && log.reason && (
                        <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/60 text-xs text-rose-800 dark:text-rose-200">
                          <span className="font-extrabold">Reason Missed: </span>
                          <span>{log.reason}</span>
                        </div>
                      )}
                      {log.notes && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Note: {log.notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ADD / EDIT CLASS MODAL */}
      {isClassModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
            <form
              onSubmit={handleSaveClass}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-auto"
            >
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {editingClass ? 'Edit Class & Teachers' : 'Add Class & Teachers'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Class name, number of students, teachers, subjects & lesson times
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsClassModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs">
                {classFormError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{classFormError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Class Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formClassName}
                      onChange={(e) => setFormClassName(e.target.value)}
                      placeholder="e.g. Primary 6 East"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Number of Students in Class
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={formStudentCount}
                      onChange={(e) => setFormStudentCount(e.target.value)}
                      placeholder="e.g. 45"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Section / Stream (Optional)
                    </label>
                    <input
                      type="text"
                      value={formStream}
                      onChange={(e) => setFormStream(e.target.value)}
                      placeholder="e.g. Room 4 · Science"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Level
                    </label>
                    <select
                      value={formLevel}
                      onChange={(e) => setFormLevel(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold"
                    >
                      {['Nursery', 'Primary', 'Secondary', 'College / Vocational'].map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Subjects Taught in This Class (picked from Home -> Subjects) */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="block font-extrabold text-slate-800 dark:text-slate-200">
                        Subjects for This Class
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pick all subjects taught in this class (e.g. English, Math, Science)
                      </span>
                    </div>
                    {formClassSubjects.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 text-[10px] font-extrabold shrink-0">
                        {formClassSubjects.length} selected
                      </span>
                    )}
                  </div>

                  {masterSubjectNames.length === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Please first create the subjects in the <strong>Subjects</strong> section on the Home page, then come back and pick all subjects for this class.
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {masterSubjectNames.map((subj) => {
                        const checked = formClassSubjects.some((s) => s.toLowerCase() === subj.toLowerCase());
                        return (
                          <label
                            key={subj}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition ${
                              checked
                                ? 'bg-[#EAF6EC] dark:bg-emerald-950/60 border-[#0E6A33] text-[#0E6A33] dark:text-emerald-300'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setFormClassSubjects((prev) =>
                                  e.target.checked
                                    ? [...prev.filter((s) => s.toLowerCase() !== subj.toLowerCase()), subj]
                                    : prev.filter((s) => s.toLowerCase() !== subj.toLowerCase())
                                );
                              }}
                              className="rounded accent-[#0E6A33]"
                            />
                            <span>{subj}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Teachers Teaching This Class (picked from School Staff & Class Subjects) */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="block font-extrabold text-slate-800 dark:text-slate-200">
                        Teachers &amp; Lesson Times
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Choose teachers from School Staff and assign their subject &amp; lesson times
                      </span>
                    </div>
                    {workers.length > 0 && (masterSubjectNames.length > 0 || formClassSubjects.length > 0) && (
                      <button
                        type="button"
                        onClick={() => setFormTeachers((prev) => [...prev, createEmptyTeacherRow()])}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EAF6EC] dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Teacher</span>
                      </button>
                    )}
                  </div>

                  {workers.length === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Please first add teachers in the <strong>School Staff</strong> section, then come back and choose them here.
                      </span>
                    </div>
                  ) : null}

                  <div className="space-y-2.5">
                    {formTeachers.map((row, idx) => {
                      const availableSubjForRow = formClassSubjects.length > 0 ? formClassSubjects : masterSubjectNames;
                      const isLegacyTeacher =
                        Boolean(row.teacherName) &&
                        !workers.some(
                          (w) =>
                            w.id === row.workerId ||
                            w.name.trim().toLowerCase() === row.teacherName.trim().toLowerCase()
                        );
                      const isLegacySubj =
                        Boolean(row.subject) &&
                        !availableSubjForRow.some((s) => s.toLowerCase() === row.subject.trim().toLowerCase());
                      return (
                        <div
                          key={row.id}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                              Teacher #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setFormTeachers((prev) => prev.filter((item) => item.id !== row.id))
                              }
                              className="text-rose-500 hover:text-rose-600 text-[11px] font-bold flex items-center gap-0.5 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Remove
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              aria-label="Choose teacher from School Staff"
                              value={
                                row.workerId ||
                                workers.find((w) => w.name.trim().toLowerCase() === row.teacherName.trim().toLowerCase())?.id ||
                                (isLegacyTeacher ? `__legacy__:${row.teacherName}` : '')
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val.startsWith('__legacy__:')) {
                                  return;
                                }
                                const picked = workers.find((w) => w.id === val);
                                handleUpdateTeacherRow(row.id, {
                                  workerId: picked?.id || '',
                                  teacherName: picked?.name || '',
                                });
                              }}
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-white"
                            >
                              <option value="">Choose teacher from Staff...</option>
                              {isLegacyTeacher && (
                                <option value={`__legacy__:${row.teacherName}`}>
                                  {row.teacherName} (Legacy)
                                </option>
                              )}
                              {workers.map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name}{w.role ? ` (${w.role})` : ''}
                                </option>
                              ))}
                            </select>

                            <select
                              aria-label="Choose subject for teacher"
                              value={row.subject}
                              onChange={(e) => handleUpdateTeacherRow(row.id, { subject: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-white"
                            >
                              <option value="">Choose subject...</option>
                              {isLegacySubj && (
                                <option value={row.subject}>{row.subject} (Legacy)</option>
                              )}
                              {availableSubjForRow.map((subj) => (
                                <option key={subj} value={subj}>
                                  {subj}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">
                              Time Enters Class
                            </label>
                            <input
                              type="time"
                              value={row.entryTime}
                              onChange={(e) =>
                                handleUpdateTeacherRow(row.id, { entryTime: e.target.value })
                              }
                              className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">
                              Time Moves Out
                            </label>
                            <input
                              type="time"
                              value={row.exitTime}
                              onChange={(e) =>
                                handleUpdateTeacherRow(row.id, { exitTime: e.target.value })
                              }
                              className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                            />
                          </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={formClassNotes}
                    onChange={(e) => setFormClassNotes(e.target.value)}
                    placeholder="Class timetable notes or classroom details"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white resize-none"
                  />
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsClassModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-xs shadow-sm cursor-pointer"
                >
                  {editingClass ? 'Save Changes' : 'Save Class'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* ADD / EDIT SINGLE TEACHER SLOT MODAL */}
      {teacherModalTargetClass &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <form
              onSubmit={handleSaveTeacherSlot}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {editingTeacherSlot ? 'Edit Class Teacher' : 'Add Teacher to Class'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {teacherModalTargetClass.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTeacherModalTargetClass(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {teacherFormError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{teacherFormError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Teacher (from School Staff) <span className="text-rose-500">*</span>
                </label>
                {workers.length === 0 ? (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Please first add teachers in the <strong>School Staff</strong> section, then come back and choose them here.
                    </span>
                  </div>
                ) : (
                  <select
                    value={
                      tWorkerId ||
                      workers.find((w) => w.name.trim().toLowerCase() === tName.trim().toLowerCase())?.id ||
                      ''
                    }
                    onChange={(e) => {
                      const w = workers.find((item) => item.id === e.target.value);
                      setTWorkerId(w?.id || '');
                      setTName(w?.name || '');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                    required
                  >
                    <option value="">Choose teacher from School Staff...</option>
                    {editingTeacherSlot &&
                      tName &&
                      !workers.some((w) => w.name.trim().toLowerCase() === tName.trim().toLowerCase()) && (
                        <option value="">{tName} (Legacy)</option>
                      )}
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}{w.role ? ` (${w.role})` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Subject Taught <span className="text-rose-500">*</span>
                </label>
                {(() => {
                  const classSubjs = getClassSubjects(teacherModalTargetClass);
                  const subjChoices = classSubjs.length > 0 ? classSubjs : masterSubjectNames;
                  if (subjChoices.length === 0) {
                    return (
                      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          Please first create subjects in the <strong>Subjects</strong> section on the Home page, then assign them here.
                        </span>
                      </div>
                    );
                  }
                  const hasLegacy =
                    Boolean(tSubject) &&
                    !subjChoices.some((s) => s.toLowerCase() === tSubject.trim().toLowerCase());
                  return (
                    <select
                      value={tSubject}
                      onChange={(e) => setTSubject(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                      required
                    >
                      <option value="">Choose subject...</option>
                      {hasLegacy && <option value={tSubject}>{tSubject} (Legacy)</option>}
                      {subjChoices.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Time Enters Class
                  </label>
                  <input
                    type="time"
                    value={tEntryTime}
                    onChange={(e) => setTEntryTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Time Moves Out
                  </label>
                  <input
                    type="time"
                    value={tExitTime}
                    onChange={(e) => setTExitTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Days (Optional)
                </label>
                <input
                  type="text"
                  value={tDays}
                  onChange={(e) => setTDays(e.target.value)}
                  placeholder="e.g. Mon, Wed, Fri"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTeacherModalTargetClass(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold cursor-pointer"
                >
                  {editingTeacherSlot ? 'Save Teacher' : 'Add Teacher'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MARK LESSON ATTENDED / MISSED MODAL */}
      {attendanceModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <form
              onSubmit={handleSaveAttendanceLog}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 text-xs max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {attendanceModal.status === 'attended'
                      ? 'Mark Teacher Attended Lesson'
                      : 'Mark Teacher Missed Lesson'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {attendanceModal.teacher.teacherName} · {attendanceModal.teacher.subject} ({attendanceModal.classRec.title})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAttendanceModal(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Status Toggle (in case director switches Attended <-> Missed) */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    setAttendanceModal((prev) => (prev ? { ...prev, status: 'attended' } : null))
                  }
                  className={`py-2 rounded-lg font-extrabold text-xs cursor-pointer transition ${
                    attendanceModal.status === 'attended'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Attended Lesson
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAttendanceModal((prev) => (prev ? { ...prev, status: 'missed' } : null))
                  }
                  className={`py-2 rounded-lg font-extrabold text-xs cursor-pointer transition ${
                    attendanceModal.status === 'missed'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Missed Lesson
                </button>
              </div>

              {logError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{logError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Lesson Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {attendanceModal.status === 'attended' ? 'Time Entered Class' : 'Scheduled Start'}
                  </label>
                  <input
                    type="time"
                    value={logEntryTime}
                    onChange={(e) => setLogEntryTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {attendanceModal.status === 'attended' ? 'Time Moved Out' : 'Scheduled End'}
                  </label>
                  <input
                    type="time"
                    value={logExitTime}
                    onChange={(e) => setLogExitTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>

              {attendanceModal.status === 'missed' && (
                <div className="space-y-2">
                  <label className="block font-bold text-rose-700 dark:text-rose-300">
                    Reason Teacher Missed the Lesson <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {MISSED_REASON_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setLogReason(preset)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          logReason === preset
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={logReason}
                    onChange={(e) => setLogReason(e.target.value)}
                    placeholder="Write exact reason why teacher missed class..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-rose-50/40 dark:bg-slate-800 border border-rose-200 dark:border-rose-800 font-semibold text-slate-900 dark:text-white"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Additional Notes (Optional)
                </label>
                <input
                  type="text"
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder={
                    attendanceModal.status === 'attended'
                      ? 'e.g. Topic covered, arrived on time'
                      : 'e.g. Covered by Tr. Peter'
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAttendanceModal(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`flex-1 py-2.5 rounded-xl font-extrabold text-white cursor-pointer ${
                    attendanceModal.status === 'attended'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-rose-600 hover:bg-rose-500'
                  }`}
                >
                  {attendanceModal.status === 'attended' ? 'Save Attended' : 'Save Missed'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* DELETE CLASS CONFIRMATION */}
      {pendingDeleteClass &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Delete "{pendingDeleteClass.title}"?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  This removes the class, assigned teachers, and its lesson attendance history.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteClass(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteClass}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-extrabold text-white cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* DELETE LOG CONFIRMATION */}
      {pendingDeleteLog &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Delete Attendance Entry?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Remove {pendingDeleteLog.log.teacherName}'s {pendingDeleteLog.log.status} log on {pendingDeleteLog.log.date}?
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteLog(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteLog}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-extrabold text-white cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
