import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';

export const schoolInputCls =
  'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/40 focus:border-[#0E6A33]';

export const schoolLabelCls =
  'block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1';

export const schoolPrimaryBtnCls =
  'px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer';

export const schoolSecondaryBtnCls =
  'px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-45 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer';

export const schoolCardCls =
  'bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]';

interface SchoolStatCardProps {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'emerald' | 'blue' | 'amber' | 'rose' | 'slate' | 'indigo' | 'violet';
}

const TONE_MAP: Record<NonNullable<SchoolStatCardProps['tone']>, string> = {
  emerald: 'text-[#0E6A33] dark:text-emerald-400',
  blue: 'text-blue-700 dark:text-blue-400',
  amber: 'text-amber-700 dark:text-amber-400',
  rose: 'text-rose-600 dark:text-rose-400',
  slate: 'text-slate-900 dark:text-white',
  indigo: 'text-indigo-700 dark:text-indigo-400',
  violet: 'text-violet-700 dark:text-violet-400',
};

export const SchoolStatCard: React.FC<SchoolStatCardProps> = ({
  label,
  value,
  sub,
  tone = 'slate',
}) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3 min-w-0">
    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
      {label}
    </div>
    <div className={`text-base sm:text-lg font-black mt-0.5 truncate ${TONE_MAP[tone]}`}>
      {value}
    </div>
    {sub && (
      <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 truncate mt-0.5">
        {sub}
      </div>
    )}
  </div>
);

export interface SchoolSubTabItem<T extends string> {
  key: T;
  label: string;
  count?: number;
}

interface SchoolSubTabsProps<T extends string> {
  tabs: SchoolSubTabItem<NoInfer<T>>[];
  active: T;
  onChange: (key: NoInfer<T>) => void;
}

export function SchoolSubTabs<T extends string>({
  tabs,
  active,
  onChange,
}: SchoolSubTabsProps<T>) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
      {tabs.map((tab) => {
        const isActive = active === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border transition cursor-pointer ${
              isActive
                ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-2xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-emerald-300'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`text-[10px] font-bold ${
                  isActive ? 'text-emerald-100' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                ({tab.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface SchoolEmptyStateProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const SchoolEmptyState: React.FC<SchoolEmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 sm:p-8 text-center space-y-2.5">
    <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center mx-auto">
      <Icon className="w-5 h-5" />
    </div>
    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h3>
    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
      {description}
    </p>
    {actionLabel && onAction && (
      <div className="pt-1">
        <button type="button" onClick={onAction} className={schoolPrimaryBtnCls}>
          {actionLabel}
        </button>
      </div>
    )}
  </div>
);

interface SchoolBadgeProps {
  label: string;
  tone?: 'emerald' | 'amber' | 'rose' | 'blue' | 'slate' | 'indigo' | 'violet' | 'cyan';
}

const BADGE_MAP: Record<NonNullable<SchoolBadgeProps['tone']>, string> = {
  emerald: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/70',
  amber: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/70',
  rose: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-800/70',
  blue: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200/70 dark:border-blue-800/70',
  indigo: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/70',
  violet: 'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-800/70',
  cyan: 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border-cyan-200/70 dark:border-cyan-800/70',
  slate: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
};

export const SchoolBadge: React.FC<SchoolBadgeProps> = ({ label, tone = 'slate' }) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-extrabold whitespace-nowrap ${BADGE_MAP[tone]}`}
  >
    {label}
  </span>
);

interface SchoolModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  allowPrint?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const SchoolModal: React.FC<SchoolModalProps> = ({
  open,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  allowPrint = false,
  onClose,
  children,
}) => {
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[95] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto ${
        allowPrint ? 'print:static print:bg-white print:p-0 print:backdrop-blur-none' : 'print:hidden'
      }`}
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl ${maxWidthClass} w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl my-auto`}
      >
        <div className={`px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 ${allowPrint ? 'print:hidden' : ''}`}>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3">{children}</div>
      </div>
    </div>,
    document.body
  );
};

interface CalendarYearPickerProps {
  value: string;
  onChange: (year: string) => void;
  minYear?: number;
  maxYear?: number;
  termCountsByYear?: Record<string, number>;
  disabled?: boolean;
  compact?: boolean;
  title?: string;
  allowAll?: boolean;
  allLabel?: string;
  displayPrefix?: string;
  countLabelSingular?: string;
  countLabelPlural?: string;
}

export const CalendarYearPicker: React.FC<CalendarYearPickerProps> = ({
  value,
  onChange,
  minYear = 1990,
  maxYear = 2099,
  termCountsByYear,
  disabled = false,
  compact = false,
  title = 'Pick Academic Year',
  allowAll = false,
  allLabel = 'All Years',
  displayPrefix = '',
  countLabelSingular = 'term',
  countLabelPlural = 'terms',
}) => {
  const currentYear = new Date().getFullYear();
  const isAllSelected = allowAll && value === 'all';
  const parsedValue = (() => {
    const match = String(value || '').match(/\b(19\d{2}|20\d{2}|21\d{2})\b/);
    const n = match ? Number(match[1]) : currentYear;
    return n >= minYear && n <= maxYear ? n : currentYear;
  })();

  const [open, setOpen] = useState(false);
  const [customYearInput, setCustomYearInput] = useState('');
  const [windowStart, setWindowStart] = useState<number>(() => {
    const base = Math.floor((parsedValue - 1) / 12) * 12;
    return Math.max(minYear, Math.min(base, maxYear - 11));
  });

  useEffect(() => {
    if (open) {
      const base = Math.max(minYear, parsedValue - 4);
      setWindowStart(Math.min(base, Math.max(minYear, maxYear - 11)));
      setCustomYearInput(isAllSelected ? '' : String(parsedValue));
    }
  }, [open, parsedValue, minYear, maxYear, isAllSelected]);

  const yearsGrid = Array.from({ length: 12 }, (_, idx) => windowStart + idx).filter(
    (yr) => yr >= minYear && yr <= maxYear
  );

  const canPrev = windowStart > minYear;
  const canNext = windowStart + 12 <= maxYear;

  const handleApplyCustomYear = () => {
    const match = customYearInput.trim().match(/\b(19\d{2}|20\d{2}|21\d{2})\b/);
    if (!match) return;
    onChange(match[1]);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen(true)}
        className={`${schoolInputCls} flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          compact ? 'py-1.5 px-2.5 text-[11px]' : ''
        }`}
        aria-label={title}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Calendar className="w-3.5 h-3.5 text-[#0E6A33] dark:text-emerald-400 shrink-0" />
          <span className="font-extrabold tabular-nums text-slate-900 dark:text-white truncate">
            {isAllSelected ? allLabel : `${displayPrefix}${parsedValue}`}
          </span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[10050] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xs w-full overflow-hidden shadow-2xl my-auto">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-[#EAF6EC] dark:bg-emerald-950/70 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center">
                    <Calendar className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900 dark:text-white">{title}</h4>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Choose any calendar year
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Close year picker"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 space-y-3">
                {allowAll && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('all');
                      setOpen(false);
                    }}
                    className={`w-full py-2 px-3 rounded-2xl border text-xs font-extrabold transition cursor-pointer flex items-center justify-between ${
                      isAllSelected
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    <span>{allLabel}</span>
                    {isAllSelected && <span className="text-[10px] font-bold">Active</span>}
                  </button>
                )}

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={!canPrev}
                    onClick={() => setWindowStart((prev) => Math.max(minYear, prev - 12))}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-35 cursor-pointer"
                    aria-label="Previous years"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-black text-slate-700 dark:text-slate-200 tabular-nums">
                    {yearsGrid[0]} – {yearsGrid[yearsGrid.length - 1]}
                  </span>
                  <button
                    type="button"
                    disabled={!canNext}
                    onClick={() =>
                      setWindowStart((prev) => Math.min(Math.max(minYear, maxYear - 11), prev + 12))
                    }
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-35 cursor-pointer"
                    aria-label="Next years"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {yearsGrid.map((yr) => {
                    const yrStr = String(yr);
                    const isSelected = !isAllSelected && yr === parsedValue;
                    const isCurrent = yr === currentYear;
                    const existingCount = termCountsByYear?.[yrStr] || 0;
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => {
                          onChange(yrStr);
                          setOpen(false);
                        }}
                        className={`py-2.5 px-2 rounded-2xl border text-center transition cursor-pointer flex flex-col items-center justify-center ${
                          isSelected
                            ? 'bg-[#0E6A33] text-white border-[#0E6A33] shadow-xs'
                            : isCurrent
                            ? 'bg-[#EAF6EC]/70 dark:bg-emerald-950/40 text-[#0E6A33] dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:border-[#0E6A33]'
                            : 'bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-100 border-slate-200/80 dark:border-slate-700/80 hover:border-emerald-400'
                        }`}
                      >
                        <span className="text-sm font-black tabular-nums leading-tight">{yr}</span>
                        {existingCount > 0 ? (
                          <span
                            className={`text-[9px] font-bold mt-0.5 ${
                              isSelected ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {existingCount} {existingCount === 1 ? countLabelSingular : countLabelPlural}
                          </span>
                        ) : isCurrent ? (
                          <span
                            className={`text-[9px] font-bold mt-0.5 ${
                              isSelected ? 'text-emerald-100' : 'text-[#0E6A33] dark:text-emerald-400'
                            }`}
                          >
                            Current
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <input
                    type="number"
                    min={1900}
                    max={2199}
                    step={1}
                    value={customYearInput}
                    onChange={(e) => setCustomYearInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleApplyCustomYear();
                      }
                    }}
                    placeholder="Type year (e.g. 2024)"
                    className={`${schoolInputCls} flex-1 py-1.5 px-2.5 text-[11px] tabular-nums`}
                    aria-label="Enter any year"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCustomYear}
                    disabled={!/^\s*(19\d{2}|20\d{2}|21\d{2})\s*$/.test(customYearInput)}
                    className="px-2.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] disabled:opacity-40 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                  >
                    Go
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onChange(String(currentYear - 1));
                        setOpen(false);
                      }}
                      className="px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {currentYear - 1}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(String(currentYear));
                        setOpen(false);
                      }}
                      className="px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {currentYear}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(String(currentYear + 1));
                        setOpen(false);
                      }}
                      className="px-2 py-1.5 rounded-xl bg-[#EAF6EC] dark:bg-emerald-950/60 hover:bg-[#DCF0DF] text-[11px] font-extrabold text-[#0E6A33] dark:text-emerald-300 cursor-pointer"
                    >
                      {currentYear + 1}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

