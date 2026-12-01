import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, X, Check } from 'lucide-react';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const pad2 = (n: number) => String(n).padStart(2, '0');

export const formatSingleDate = (iso: string): string => {
  const parts = iso.split('-');
  if (parts.length === 3) {
    const y = parts[0];
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (m >= 0 && m < 12 && !isNaN(d)) {
      return `${MONTH_SHORT[m]} ${d}, ${y}`;
    }
  }
  return iso;
};

export const formatDateFilterLabel = (dateStr?: string | null): string => {
  if (!dateStr || dateStr === 'all') return 'All Time';
  if (dateStr.includes('~')) {
    const [s, e] = dateStr.split('~');
    return `${formatSingleDate(s)} – ${formatSingleDate(e)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return formatSingleDate(dateStr);
  }
  if (/^\d{4}$/.test(dateStr)) {
    return `Year ${dateStr}`;
  }
  return dateStr;
};

export const matchesYearFilter = (
  yearFilter: string,
  ...dates: Array<string | undefined | null>
): boolean => {
  if (!yearFilter || yearFilter === 'all') return true;

  if (yearFilter.includes('~')) {
    const [startStr, endStr] = yearFilter.split('~');
    const minStr = startStr < endStr ? startStr : endStr;
    const maxStr = startStr < endStr ? endStr : startStr;

    for (const raw of dates) {
      if (!raw || typeof raw !== 'string') continue;
      const datePart = raw.slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        if (datePart >= minStr && datePart <= maxStr) {
          return true;
        }
      } else {
        const dt = new Date(raw);
        if (!Number.isNaN(dt.getTime())) {
          const iso = dt.toISOString().slice(0, 10);
          if (iso >= minStr && iso <= maxStr) {
            return true;
          }
        }
      }
    }
    return false;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(yearFilter)) {
    for (const raw of dates) {
      if (!raw || typeof raw !== 'string') continue;
      const datePart = raw.slice(0, 10);
      if (datePart === yearFilter) return true;
    }
    return false;
  }

  for (const raw of dates) {
    if (!raw || typeof raw !== 'string') continue;
    const match = raw.match(/^(\d{4})/);
    if (match && match[1] === yearFilter) return true;
    const dt = new Date(raw);
    if (!Number.isNaN(dt.getTime()) && String(dt.getFullYear()) === yearFilter) {
      return true;
    }
  }
  return false;
};

export const getYearFilterOptions = (
  dates?: Array<string | undefined | null>
): string[] => {
  const currentYear = new Date().getFullYear();
  const years = new Set<number>();

  // Support up to year 2060 and beyond so future users can seamlessly use it
  for (let y = Math.max(currentYear + 34, 2060); y >= 1995; y--) {
    years.add(y);
  }

  if (dates && dates.length > 0) {
    for (const raw of dates) {
      if (!raw || typeof raw !== 'string') continue;
      const match = raw.match(/^(\d{4})/);
      let parsedYear = match ? Number(match[1]) : NaN;
      if (Number.isNaN(parsedYear)) {
        const dt = new Date(raw);
        if (!Number.isNaN(dt.getTime())) {
          parsedYear = dt.getFullYear();
        }
      }
      if (parsedYear >= 1990 && parsedYear <= 2100) {
        years.add(parsedYear);
      }
    }
  }

  return Array.from(years)
    .sort((a, b) => b - a)
    .map((y) => String(y));
};

interface RealCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedFilter: string;
  onApply: (filter: string) => void;
  availableYears?: string[];
}

export const RealCalendarModal: React.FC<RealCalendarModalProps> = ({
  isOpen,
  onClose,
  selectedFilter,
  onApply,
  availableYears,
}) => {
  const today = useMemo(() => new Date(), []);
  const initialYear = useMemo(() => {
    if (selectedFilter && selectedFilter !== 'all') {
      const match = selectedFilter.match(/^(\d{4})/);
      if (match) return parseInt(match[1], 10);
    }
    return today.getFullYear();
  }, [selectedFilter, today]);

  const initialMonth = useMemo(() => {
    if (selectedFilter && selectedFilter !== 'all') {
      const match = selectedFilter.match(/^\d{4}-(\d{2})/);
      if (match) return parseInt(match[1], 10) - 1;
    }
    return today.getMonth();
  }, [selectedFilter, today]);

  const [viewYear, setViewYear] = useState<number>(initialYear);
  const [viewMonth, setViewMonth] = useState<number>(initialMonth);

  // Range selection states
  const [rangeStart, setRangeStart] = useState<string>(() => {
    if (selectedFilter && selectedFilter.includes('~')) {
      return selectedFilter.split('~')[0];
    }
    if (selectedFilter && /^\d{4}-\d{2}-\d{2}$/.test(selectedFilter)) {
      return selectedFilter;
    }
    return '';
  });

  const [rangeEnd, setRangeEnd] = useState<string>(() => {
    if (selectedFilter && selectedFilter.includes('~')) {
      return selectedFilter.split('~')[1];
    }
    return '';
  });

  if (!isOpen || typeof document === 'undefined') return null;

  // Year options list from 1990 to 2100 so all future dates like 2050 are instantly selectable
  const yearOptions: number[] = [];
  for (let y = 2100; y >= 1990; y--) {
    yearOptions.push(y);
  }

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleDayClick = (day: number) => {
    const clickedDateStr = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;

    if (!rangeStart || (rangeStart && rangeEnd)) {
      setRangeStart(clickedDateStr);
      setRangeEnd('');
    } else {
      if (clickedDateStr < rangeStart) {
        setRangeEnd(rangeStart);
        setRangeStart(clickedDateStr);
      } else {
        setRangeEnd(clickedDateStr);
      }
    }
  };

  const isDaySelected = (day: number) => {
    const dateStr = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
    return dateStr === rangeStart || dateStr === rangeEnd;
  };

  const isDayInRange = (day: number) => {
    if (!rangeStart || !rangeEnd) return false;
    const dateStr = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
    const min = rangeStart < rangeEnd ? rangeStart : rangeEnd;
    const max = rangeStart < rangeEnd ? rangeEnd : rangeStart;
    return dateStr > min && dateStr < max;
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[999999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center font-bold">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                Calendar & Date Filter
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Pick any year, single day or date range
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-500 dark:text-slate-300 flex items-center justify-center font-bold text-xs transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Month & Year Navigation Controls */}
        <div className="flex items-center justify-between gap-1.5 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5">
            {/* Month Dropdown */}
            <select
              value={viewMonth}
              onChange={(e) => setViewMonth(parseInt(e.target.value, 10))}
              className="py-1 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden"
              aria-label="Select Month"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx}>
                  {name}
                </option>
              ))}
            </select>

            {/* Year Dropdown with years up to 2100 including 2050 */}
            <select
              value={viewYear}
              onChange={(e) => setViewYear(parseInt(e.target.value, 10))}
              className="py-1 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0E6A33] dark:text-emerald-400 focus:outline-hidden"
              aria-label="Select Year"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNextMonth}
            className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Calendar Days Grid */}
        <div className="space-y-1">
          <div className="grid grid-cols-7 text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 pb-1">
            <span>Su</span>
            <span>Mo</span>
            <span>Tu</span>
            <span>We</span>
            <span>Th</span>
            <span>Fr</span>
            <span>Sa</span>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {/* Blank padding days */}
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <div key={`blank-${idx}`} className="h-8 w-full" />
            ))}

            {/* Month Days */}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const selected = isDaySelected(day);
              const inRange = isDayInRange(day);
              const isToday =
                today.getDate() === day &&
                today.getMonth() === viewMonth &&
                today.getFullYear() === viewYear;

              return (
                <button
                  key={`day-${day}`}
                  type="button"
                  onClick={() => handleDayClick(day)}
                  className={`h-8 w-full rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                    selected
                      ? 'bg-[#0E6A33] text-white shadow-sm scale-105'
                      : inRange
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 font-extrabold rounded-none'
                      : isToday
                      ? 'bg-slate-100 dark:bg-slate-800 border border-emerald-500 text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Period Status Feedback */}
        <div className="bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-1 text-center">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
            Selected Period
          </span>
          <div className="text-xs font-black text-slate-800 dark:text-slate-100">
            {rangeStart && rangeEnd ? (
              <span className="text-[#0E6A33] dark:text-emerald-400">
                {formatSingleDate(rangeStart)} – {formatSingleDate(rangeEnd)}
              </span>
            ) : rangeStart ? (
              <span>
                Start: <strong className="text-emerald-600">{formatSingleDate(rangeStart)}</strong>{' '}
                <span className="text-slate-400">(click an end date)</span>
              </span>
            ) : (
              <span className="text-slate-400">Click a start and end date on calendar</span>
            )}
          </div>
        </div>

        {/* Manual Date Input Fallback */}
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="text-[9px] font-bold text-slate-400 block mb-0.5">From Date</label>
            <input
              type="date"
              value={rangeStart}
              onChange={(e) => setRangeStart(e.target.value)}
              className="w-full py-1 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="text-[9px] font-bold text-slate-400 block mb-0.5">To Date</label>
            <input
              type="date"
              value={rangeEnd}
              onChange={(e) => setRangeEnd(e.target.value)}
              className="w-full py-1 px-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {rangeStart && rangeEnd && (
            <button
              type="button"
              onClick={() => {
                const min = rangeStart < rangeEnd ? rangeStart : rangeEnd;
                const max = rangeStart < rangeEnd ? rangeEnd : rangeStart;
                onApply(`${min}~${max}`);
                onClose();
              }}
              className="w-full py-2.5 px-3 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-xs shadow-md transition active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                Apply Range ({formatSingleDate(rangeStart)} – {formatSingleDate(rangeEnd)})
              </span>
            </button>
          )}

          {rangeStart && !rangeEnd && (
            <button
              type="button"
              onClick={() => {
                onApply(rangeStart);
                onClose();
              }}
              className="w-full py-2.5 px-3 rounded-2xl bg-[#0E6A33] hover:bg-[#0B592B] text-white font-extrabold text-xs shadow-md transition active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Filter Single Day ({formatSingleDate(rangeStart)})</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onApply(String(viewYear));
                onClose();
              }}
              className="w-full py-2 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition text-center"
            >
              Whole Year {viewYear}
            </button>
            <button
              type="button"
              onClick={() => {
                onApply('all');
                onClose();
              }}
              className="w-full py-2 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition text-center"
            >
              All Time
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

interface YearFilterButtonProps {
  active: boolean;
  selectedYear: string;
  years: string[];
  onSelectYear: (year: string) => void;
  variant?: 'inventory' | 'receipts' | 'staff' | 'agent';
  id?: string;
}

export const YearFilterButton: React.FC<YearFilterButtonProps> = ({
  active,
  selectedYear,
  years,
  onSelectYear,
  variant = 'inventory',
  id,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const displayLabel = active && selectedYear ? formatDateFilterLabel(selectedYear) : 'Calendar / Year';

  const wrapperClass =
    variant === 'receipts'
      ? 'relative shrink-0'
      : 'relative flex-1 min-w-[70px] shrink-0';

  let buttonClass = '';
  if (variant === 'inventory') {
    buttonClass = `w-full py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap flex items-center justify-center gap-1 cursor-pointer ${
      active
        ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
    }`;
  } else if (variant === 'receipts') {
    buttonClass = `shrink-0 font-semibold px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer ${
      active
        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50'
    }`;
  } else if (variant === 'staff') {
    buttonClass = `w-full py-1.5 px-2 rounded-xl font-bold text-xs text-center transition whitespace-nowrap flex items-center justify-center gap-1 cursor-pointer ${
      active
        ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-md scale-[1.02]'
        : 'text-white/80 dark:text-slate-400 hover:text-white dark:hover:text-slate-200 hover:bg-white/10 dark:hover:bg-slate-800/50'
    }`;
  } else {
    buttonClass = `w-full py-1.5 px-2 rounded-xl font-bold text-xs text-center transition whitespace-nowrap flex items-center justify-center gap-1 cursor-pointer ${
      active
        ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-md scale-[1.02]'
        : 'text-white/80 dark:text-slate-400 hover:text-white dark:hover:text-slate-200 hover:bg-white/10 dark:hover:bg-slate-800/50'
    }`;
  }

  return (
    <div className={wrapperClass}>
      <button
        id={id}
        type="button"
        onClick={() => setIsOpen(true)}
        className={buttonClass}
        aria-label="Filter by real calendar, year or dates"
      >
        <CalendarIcon className="w-3.5 h-3.5 shrink-0 opacity-80" />
        <span className="truncate max-w-[120px]">{displayLabel}</span>
        <ChevronDown className="w-3 h-3 opacity-80 shrink-0" />
      </button>

      <RealCalendarModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        selectedFilter={active ? selectedYear : ''}
        onApply={(f) => onSelectYear(f)}
        availableYears={years}
      />
    </div>
  );
};

interface YearFilterBarProps {
  selectedYear: string;
  years: string[];
  onChange: (year: string) => void;
  id?: string;
}

export const YearFilterBar: React.FC<YearFilterBarProps> = ({
  selectedYear,
  years,
  onChange,
  id,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const isAll = !selectedYear || selectedYear === 'all';
  const displayLabel = isAll ? 'Year / Calendar' : formatDateFilterLabel(selectedYear);

  return (
    <div className="relative inline-block text-left">
      <button
        id={id}
        type="button"
        onClick={() => setIsOpen(true)}
        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
        aria-label="Filter by real calendar, year or date range"
      >
        <CalendarIcon className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
        <span>{displayLabel}</span>
        <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
      </button>

      <RealCalendarModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        selectedFilter={selectedYear}
        onApply={(f) => onChange(f)}
        availableYears={years}
      />
    </div>
  );
};
