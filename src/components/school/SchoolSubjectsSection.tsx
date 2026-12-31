import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { SectorRecord } from '../../types';
import { StorageService } from '../../services/storage';
import { ConfirmActionModal } from '../ConfirmActionModal';
import {
  SCHOOL_SECTION_KEYS,
  deleteSchoolRecord,
  getSchoolRecords,
  getSchoolSubjects,
  makeSchoolRecordId,
  parseSubjectLevels,
  saveSchoolRecord,
  todayIsoDate,
} from './schoolShared';
import {
  SchoolBadge,
  SchoolEmptyState,
  SchoolModal,
  schoolCardCls,
  schoolInputCls,
  schoolLabelCls,
  schoolPrimaryBtnCls,
  schoolSecondaryBtnCls,
} from './SchoolUi';

interface SchoolSubjectsSectionProps {
  onRecordsChanged: () => void;
  showToast: (msg: string) => void;
}

const INDIVIDUAL_LEVEL_OPTIONS = [
  'Nursery',
  'Primary',
  'Secondary',
  'College / Vocational',
  'University',
] as const;

export const SchoolSubjectsSection: React.FC<SchoolSubjectsSectionProps> = ({
  onRecordsChanged,
  showToast,
}) => {
  const [tick, setTick] = useState(0);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SectorRecord | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [selectedLevels, setSelectedLevels] = useState<string[]>(['All Levels']);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const canAdd = StorageService.canAdminAdd();
  const canEdit = StorageService.canAdminEdit();
  const canDelete = StorageService.canAdminDelete();

  const reload = () => {
    setTick((t) => t + 1);
    onRecordsChanged();
  };

  const masterRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.MK_SUBJECTS), [tick]);
  const allSubjects = useMemo(() => getSchoolSubjects(), [tick, masterRecords]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allSubjects;
    return allSubjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.code || '').toLowerCase().includes(q) ||
        s.classLabel.toLowerCase().includes(q) ||
        (s.levels || []).some((lv) => lv.toLowerCase().includes(q)) ||
        s.teachers.some((t) => t.toLowerCase().includes(q))
    );
  }, [allSubjects, search]);

  const toggleLevel = (opt: string) => {
    if (opt === 'All Levels') {
      setSelectedLevels(['All Levels']);
      return;
    }
    setSelectedLevels((prev) => {
      const base = prev.filter((item) => item !== 'All Levels');
      const exists = base.includes(opt);
      const next = exists ? base.filter((item) => item !== opt) : [...base, opt];
      if (next.length === 0) {
        return ['All Levels'];
      }
      if (next.length === INDIVIDUAL_LEVEL_OPTIONS.length) {
        return ['All Levels'];
      }
      return INDIVIDUAL_LEVEL_OPTIONS.filter((lvl) => next.includes(lvl));
    });
  };

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCode('');
    setSelectedLevels(['All Levels']);
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (subjName: string, customId?: string) => {
    const rec = customId ? masterRecords.find((r) => r.id === customId) || null : null;
    const parsedLevels = parseSubjectLevels(rec?.category, rec?.schoolMeta?.levels);
    setEditing(rec);
    setName(rec?.title || subjName);
    setCode(rec?.codeOrRef || '');
    setSelectedLevels(parsedLevels.length > 0 ? parsedLevels : ['All Levels']);
    setNotes(rec?.notes || '');
    setError(null);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter the subject name.');
      return;
    }
    const dup = masterRecords.find(
      (r) => r.id !== editing?.id && r.title.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (dup) {
      setError(`"${cleanName}" already exists in Subjects.`);
      return;
    }

    const isAllLevels = selectedLevels.length === 0 || selectedLevels.includes('All Levels');
    const normalizedLevels = isAllLevels ? ['All Levels'] : selectedLevels;
    const levelLabel = normalizedLevels.join(', ');

    saveSchoolRecord(
      {
        id: editing?.id || makeSchoolRecordId('subj'),
        sectionKey: SCHOOL_SECTION_KEYS.MK_SUBJECTS,
        title: cleanName,
        codeOrRef: code.trim() || undefined,
        category: levelLabel,
        status: 'Active',
        date: editing?.date || todayIsoDate(),
        notes: notes.trim() || undefined,
        schoolMeta: {
          ...(editing?.schoolMeta || {}),
          levels: normalizedLevels,
        },
        createdAt: editing?.createdAt,
      },
      {
        module: 'Subjects',
        action: editing ? 'edited' : 'added',
        summary: `${editing ? 'Updated' : 'Created'} school subject "${cleanName}" (${levelLabel})`,
      }
    );

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
    }
    setModalOpen(false);
    showToast(editing ? `Updated "${cleanName}"` : `Added "${cleanName}"`);
    reload();
  };

  return (
    <div className="space-y-3.5">
      {/* Header summary card */}
      <div className={`${schoolCardCls} space-y-2.5`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Central School Subjects
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
              {allSubjects.length} {allSubjects.length === 1 ? 'Subject' : 'Subjects'}
            </div>
          </div>
          {canAdd && (
            <button
              id="btn-school-add-subject"
              type="button"
              onClick={openCreate}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs active:scale-95 transition cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add Subject</span>
            </button>
          )}
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Create all subjects here once. Classes &amp; Teachers, Marks &amp; Grading, and Tests &amp; Exams will all use this exact list to prevent duplicates.
        </p>
      </div>

      {/* Search */}
      {allSubjects.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects, codes, classes or teachers..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      )}

      {/* List */}
      {allSubjects.length === 0 ? (
        <SchoolEmptyState
          icon={BookOpen}
          title="No Subjects Created Yet"
          description="Add your school subjects (like Mathematics, English, Science, Social Studies) so you can assign them to classes, teachers, marks, and exams."
          actionLabel={canAdd ? 'Add First Subject' : undefined}
          onAction={openCreate}
        />
      ) : filtered.length === 0 ? (
        <div className={`${schoolCardCls} text-center py-6 text-xs text-slate-500`}>
          No subjects match "{search}".
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((s) => (
            <div key={s.name} className={`${schoolCardCls} flex items-start justify-between gap-3`}>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{s.name}</h4>
                  {s.code && <SchoolBadge label={s.code} tone="slate" />}
                  {!s.customId && <SchoolBadge label="From Class (Legacy)" tone="amber" />}
                </div>
                {s.levels && s.levels.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {s.levels.map((lv) => (
                      <SchoolBadge key={lv} label={lv} tone="emerald" />
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Classes: <strong className="text-slate-700 dark:text-slate-200">{s.classes.length > 0 ? s.classes.join(', ') : s.classLabel}</strong></span>
                  {s.teachers.length > 0 && (
                    <span>· Teachers: <strong className="text-emerald-700 dark:text-emerald-400">{s.teachers.join(', ')}</strong></span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openEdit(s.name, s.customId)}
                    className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    title={s.customId ? 'Edit subject' : 'Save to central Subjects list'}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                )}
                {s.customId && canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ id: s.customId!, name: s.name })}
                    className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                    title="Delete subject"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      <SchoolModal
        open={modalOpen}
        title={editing ? 'Edit Subject' : 'Add School Subject'}
        subtitle="Available everywhere: Classes, Teachers, Marks & Grading, Tests & Exams"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold">
              {error}
            </div>
          )}
          <div>
            <label className={schoolLabelCls}>Subject Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Mathematics, English, Science"
              className={schoolInputCls}
              autoFocus
              required
            />
          </div>
          <div>
            <label className={schoolLabelCls}>Code (Optional)</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. MTH"
              className={schoolInputCls}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className={`${schoolLabelCls} mb-0`}>Education Level(s)</label>
              <span className="text-[11px] font-bold text-[#0E6A33] dark:text-emerald-400">
                {selectedLevels.includes('All Levels')
                  ? 'All Levels'
                  : `${selectedLevels.length} selected`}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Select one or more levels (e.g. Nursery and Primary).
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(['All Levels', ...INDIVIDUAL_LEVEL_OPTIONS] as const).map((opt) => {
                const isSelected = selectedLevels.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => toggleLevel(opt)}
                    aria-pressed={isSelected}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                      opt === 'All Levels' ? 'col-span-2' : ''
                    } ${
                      isSelected
                        ? 'bg-[#EAF6EC] dark:bg-emerald-950/60 border-[#0E6A33] dark:border-emerald-500 text-[#0E6A33] dark:text-emerald-300 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition ${
                        isSelected
                          ? 'bg-[#0E6A33] border-[#0E6A33] text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span className="truncate">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Core subject or department"
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setModalOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              {editing ? 'Save Changes' : 'Save Subject'}
            </button>
          </div>
        </form>
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Subject?"
        message={`This removes "${deleteTarget?.name || ''}" from the central Subjects list. Existing recorded marks remain preserved.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'Subjects',
            action: 'deleted',
            summary: `Deleted subject "${deleteTarget.name}"`,
          });
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('brivu_data_refreshed'));
          }
          setDeleteTarget(null);
          showToast('Subject deleted.');
          reload();
        }}
      />
    </div>
  );
};
