import React, { useEffect } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';

export interface ActionResultNotice {
  type: 'success' | 'error' | 'info';
  title?: string;
  text: string;
}

interface ActionResultOverlayProps {
  notice: ActionResultNotice | null;
  onClose: () => void;
}

export const ActionResultOverlay: React.FC<ActionResultOverlayProps> = ({ notice, onClose }) => {
  useEffect(() => {
    if (!notice) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notice, onClose]);

  if (!notice) return null;

  const isSuccess = notice.type === 'success';
  const isError = notice.type === 'error';

  const heading =
    notice.title ||
    (isSuccess ? 'Successful' : isError ? 'Not Successful' : 'Notice');

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="action-result-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl text-center space-y-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notification"
          className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4.5 h-4.5" />
        </button>

        <div className="flex justify-center pt-1">
          {isSuccess ? (
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/70 border-2 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
          ) : isError ? (
            <div className="w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-950/70 border-2 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <XCircle className="w-9 h-9" />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-full bg-sky-100 dark:bg-sky-950/70 border-2 border-sky-200 dark:border-sky-800 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Info className="w-9 h-9" />
            </div>
          )}
        </div>

        <div className="space-y-2">
          <h3
            id="action-result-heading"
            className={`text-xl font-extrabold tracking-tight ${
              isSuccess
                ? 'text-emerald-700 dark:text-emerald-300'
                : isError
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {heading}
          </h3>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed break-words whitespace-pre-line">
            {notice.text}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className={`w-full py-3 px-5 rounded-xl text-sm font-bold text-white shadow-sm cursor-pointer transition-colors ${
            isSuccess
              ? 'bg-emerald-600 hover:bg-emerald-700'
              : isError
              ? 'bg-rose-600 hover:bg-rose-700'
              : 'bg-sky-600 hover:bg-sky-700'
          }`}
        >
          OK
        </button>
      </div>
    </div>
  );
};
