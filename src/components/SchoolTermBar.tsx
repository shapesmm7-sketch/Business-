import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, SlidersHorizontal, X } from 'lucide-react';
import { SchoolTermConfig, SchoolTermFilterId } from '../types';
import { StorageService } from '../services/storage';
import { CalendarYearPicker } from './school/SchoolUi';
import { normalizeCanonicalYear, resolveTermAcademicYear } from './school/schoolTermService';

export const formatShortTermDate = (dateStr?: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const isDateInSchoolTerm = (
  dateStr: string | undefined,
  termId: SchoolTermFilterId,
  terms: SchoolTermConfig[]
): boolean => {
  if (termId === 'all') return true;
  const term = terms.find((t) => t.id === termId);
  if (!term || (!term.startDate && !term.endDate)) return true;
  if (!dateStr) return false;
  const d = dateStr.substring(0, 10);
  if (term.startDate && d < term.startDate) return false;
  if (term.endDate && d > term.endDate) return false;
  return true;
};

export const useSchoolTerms = () => {
  const [terms, setTerms] = useState<SchoolTermConfig[]>(() => StorageService.getSchoolTerms());
  const [activeTerm, setActiveTermState] = useState<SchoolTermFilterId>(() =>
    StorageService.getActiveSchoolTerm()
  );

  useEffect(() => {
    const sync = () => {
      setTerms(StorageService.getSchoolTerms());
      setActiveTermState(StorageService.getActiveSchoolTerm());
    };
    window.addEventListener('brivu_school_terms_changed', sync);
    window.addEventListener('brivu_data_refreshed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('brivu_school_terms_changed', sync);
      window.removeEventListener('brivu_data_refreshed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setActiveTerm = (termId: SchoolTermFilterId) => {
    setActiveTermState(termId);
    StorageService.setActiveSchoolTerm(termId);
  };

  return { terms, activeTerm, setActiveTerm };
};

interface SchoolTermBarProps {
  terms: SchoolTermConfig[];
  activeTerm: SchoolTermFilterId;
  onSelectTerm: (termId: SchoolTermFilterId) => void;
  compact?: boolean;
}

export const SchoolTermBar: React.FC<SchoolTermBarProps> = ({
  terms,
  activeTerm,
  onSelectTerm,
  compact = false,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [draftTerms, setDraftTerms] = useState<SchoolTermConfig[]>(terms);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftTerms(terms);
  }, [terms]);

  const openSetupModal = () => {
    setDraftTerms(terms.map((t) => ({ ...t, academicYear: resolveTermAcademicYear(t) })));
    setSavedNotice(false);
    setIsModalOpen(true);
  };

  const handleTermClick = (term: SchoolTermConfig) => {
    onSelectTerm(term.id);
    if (!term.startDate && !term.endDate) {
      openSetupModal();
    }
  };

  const handleSaveTerms = (e: React.FormEvent) => {
    e.preventDefault();
    StorageService.saveSchoolTerms(draftTerms);
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      setIsModalOpen(false);
    }, 350);
  };

  const activeTermObj = activeTerm !== 'all' ? terms.find((t) => t.id === activeTerm) : undefined;
  const activeHasDates = Boolean(activeTermObj && (activeTermObj.startDate || activeTermObj.endDate));
  const distinctYearsCount = new Set(terms.map((t) => resolveTermAcademicYear(t))).size;

  return (
    <>
      <div
        className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
          compact ? 'p-2.5' : 'p-3'
        } space-y-2`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
            <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 truncate">
              School Terms
            </span>
            {activeTermObj && activeHasDates && (
              <span className="text-[10px] font-bold text-[#0E6A33] dark:text-emerald-400 truncate">
                · {resolveTermAcademicYear(activeTermObj)} · {formatShortTermDate(activeTermObj.startDate) || '...'} – {formatShortTermDate(activeTermObj.endDate) || '...'}
              </span>
            )}
          </div>

          <button
            id="btn-open-school-terms-setup"
            type="button"
            onClick={openSetupModal}
            className="px-2.5 py-1 rounded-lg bg-[#EAF6EC] dark:bg-emerald-950/70 hover:bg-[#DCF0DF] dark:hover:bg-emerald-900/70 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Set Terms</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => onSelectTerm('all')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
              activeTerm === 'all'
                ? 'bg-[#0E6A33] text-white shadow-2xs'
                : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:border-emerald-300'
            }`}
          >
            All Terms
          </button>

          {terms.map((term) => {
            const isActive = activeTerm === term.id;
            const termYear = resolveTermAcademicYear(term);
            const hasRange = Boolean(term.startDate || term.endDate);
            const rangeText = hasRange
              ? `${formatShortTermDate(term.startDate) || '?'}–${formatShortTermDate(term.endDate) || '?'}`
              : '';
            const statusSuffix =
              term.status === 'active'
                ? 'Active'
                : term.status === 'closed'
                ? 'Closed'
                : '';
            const metaText = [
              distinctYearsCount > 1 ? termYear : '',
              statusSuffix,
              rangeText,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <button
                key={term.id}
                type="button"
                onClick={() => handleTermClick(term)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[#0E6A33] text-white shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:border-emerald-300'
                }`}
              >
                <span>{term.name}</span>
                {metaText && (
                  <span
                    className={`text-[9px] font-semibold ${
                      isActive ? 'text-emerald-100' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    ({metaText})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeTermObj && !activeHasDates && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/60 text-[10px] text-amber-800 dark:text-amber-300">
            <span>Set start and end dates for {activeTermObj.name} to filter records.</span>
            <button
              type="button"
              onClick={openSetupModal}
              className="font-extrabold underline shrink-0 cursor-pointer"
            >
              Set Dates
            </button>
          </div>
        )}
      </div>

      {isModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
            <form
              onSubmit={handleSaveTerms}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-auto"
            >
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#0E6A33]" />
                    <span>Set School Terms</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pick calendar year &amp; term dates to organize school records cleanly
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs">
                {draftTerms.map((term, idx) => (
                  <div
                    key={term.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-800 dark:text-white text-xs">
                        {term.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="w-24">
                          <CalendarYearPicker
                            compact
                            value={resolveTermAcademicYear(term)}
                            onChange={(yr) =>
                              setDraftTerms((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, academicYear: yr } : item
                                )
                              )
                            }
                            title={`Select Year for ${term.name}`}
                          />
                        </div>
                        {(term.startDate || term.endDate) && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftTerms((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, startDate: '', endDate: '' } : item
                                )
                              )
                            }
                            className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                          Starting Date
                        </label>
                        <input
                          type="date"
                          value={term.startDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftTerms((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      startDate: val,
                                      academicYear:
                                        /^\d{4}-\d{2}-\d{2}$/.test(val)
                                          ? normalizeCanonicalYear(val.slice(0, 4))
                                          : item.academicYear,
                                    }
                                  : item
                              )
                            );
                          }}
                          className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                          Ending Date
                        </label>
                        <input
                          type="date"
                          value={term.endDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftTerms((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, endDate: val } : item))
                            );
                          }}
                          className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-extrabold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savedNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <span>Save Terms</span>
                  )}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </>
  );
};
