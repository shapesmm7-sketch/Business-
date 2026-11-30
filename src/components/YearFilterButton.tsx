import React from 'react';
import { Calendar, ChevronDown } from 'lucide-react';

export const matchesYearFilter = (
  yearFilter: string,
  ...dates: Array<string | undefined | null>
): boolean => {
  if (!yearFilter || yearFilter === 'all') return true;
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

  // Always offer a practical range around the current year
  for (let y = currentYear + 1; y >= currentYear - 6; y--) {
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
  const displayLabel = active && selectedYear ? selectedYear : 'Year';

  const wrapperClass =
    variant === 'receipts'
      ? 'relative shrink-0'
      : 'relative flex-1 min-w-[70px] shrink-0';

  let buttonClass = '';
  if (variant === 'inventory') {
    buttonClass = `w-full py-2 px-2.5 rounded-xl font-bold text-xs text-center transition whitespace-nowrap flex items-center justify-center gap-1 ${
      active
        ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-sm'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
    }`;
  } else if (variant === 'receipts') {
    buttonClass = `shrink-0 font-semibold px-3 py-1.5 rounded-xl transition flex items-center gap-1 ${
      active
        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50'
    }`;
  } else if (variant === 'staff') {
    buttonClass = `w-full py-1.5 px-2 rounded-xl font-bold text-xs text-center transition whitespace-nowrap flex items-center justify-center gap-1 ${
      active
        ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-md scale-[1.02]'
        : 'text-white/80 dark:text-slate-400 hover:text-white dark:hover:text-slate-200 hover:bg-white/10 dark:hover:bg-slate-800/50'
    }`;
  } else {
    buttonClass = `w-full py-1.5 px-2 rounded-xl font-bold text-xs text-center transition whitespace-nowrap flex items-center justify-center gap-1 ${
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
        className={buttonClass}
        aria-label="Filter by specific year"
      >
        <span>{displayLabel}</span>
        <ChevronDown className="w-3 h-3 opacity-80 shrink-0" />
      </button>
      <select
        aria-label="Select Year"
        value={active ? selectedYear : ''}
        onChange={(e) => {
          if (e.target.value) {
            onSelectYear(e.target.value);
          }
        }}
        className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
      >
        <option value="" disabled>
          Select Year
        </option>
        {years.map((yr) => (
          <option key={yr} value={yr}>
            {yr}
          </option>
        ))}
      </select>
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
  const isAll = !selectedYear || selectedYear === 'all';
  return (
    <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] px-3 py-1.5">
      <div className="flex items-center gap-1.5 min-w-0">
        <Calendar className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
        <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 whitespace-nowrap">
          Year
        </span>
      </div>

      <div className="flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/80 p-0.5 rounded-xl shrink-0">
        <button
          id={id ? `${id}-all` : undefined}
          type="button"
          onClick={() => onChange('all')}
          className={`px-3 py-1.5 rounded-[10px] font-bold text-xs whitespace-nowrap transition cursor-pointer ${
            isAll
              ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          All Years
        </button>

        <div className="relative shrink-0 min-w-[74px]">
          <button
            id={id}
            type="button"
            className={`w-full px-3 py-1.5 rounded-[10px] font-bold text-xs whitespace-nowrap flex items-center justify-center gap-1 transition cursor-pointer ${
              !isAll
                ? 'bg-[#0E6A33] dark:bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
            aria-label="Filter by specific year"
          >
            <span>{!isAll ? selectedYear : 'Select Year'}</span>
            <ChevronDown className="w-3 h-3 opacity-80 shrink-0" />
          </button>
          <select
            aria-label="Select Year"
            value={!isAll ? selectedYear : ''}
            onChange={(e) => {
              if (e.target.value) {
                onChange(e.target.value);
              }
            }}
            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
          >
            <option value="" disabled>
              Select Year
            </option>
            {years.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};

