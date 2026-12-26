import React, { useEffect } from 'react';
import { Eye, X } from 'lucide-react';

interface GmailPreviewModalProps {
  open: boolean;
  title: string;
  subject?: string;
  html: string;
  onClose: () => void;
}

export const GmailPreviewModal: React.FC<GmailPreviewModalProps> = ({
  open,
  title,
  subject,
  html,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0 bg-slate-50 dark:bg-slate-800/70">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
              <Eye className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                {title}
              </div>
              {subject && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  Subject: {subject}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 transition"
            aria-label="Close preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 bg-slate-100 dark:bg-slate-950 p-2 sm:p-3 overflow-hidden">
          <iframe
            title={title}
            sandbox=""
            srcDoc={html}
            className="w-full h-[68vh] max-h-[620px] bg-white rounded-xl border border-slate-200 dark:border-slate-800"
          />
        </div>

        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0 bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer hover:opacity-90 transition"
          >
            Close Preview
          </button>
        </div>
      </div>
    </div>
  );
};
