import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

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
