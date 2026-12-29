import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Link2, Loader2, Trash2 } from 'lucide-react';
import { compressImageFileForEmail } from '../../services/gmailMarketingService';

interface EmailHeaderImagePickerProps {
  label?: string;
  value: string;
  onChange: (nextValue: string) => void;
  onBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-rose-500/40';
const secondaryBtnCls =
  'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition';

export const EmailHeaderImagePicker: React.FC<EmailHeaderImagePickerProps> = ({
  label = 'Header Image (Optional)',
  value,
  onChange,
  onBanner,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const isDataUrl = value.startsWith('data:image/');
  const [mode, setMode] = useState<'upload' | 'url'>(() =>
    value && !value.startsWith('data:image/') ? 'url' : 'upload'
  );
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (value.startsWith('data:image/')) {
      setMode('upload');
    } else if (value.trim()) {
      setMode('url');
    }
  }, [value]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProcessing(true);
    try {
      const processed = await compressImageFileForEmail(file);
      onChange(processed.dataUrl);
      setMode('upload');
      onBanner('success', `Image "${processed.filename}" ready.`);
    } catch (err: any) {
      onBanner('error', String(err?.message || 'Could not load image from device.'));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
          {label}
        </label>
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
              mode === 'upload'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ImagePlus className="w-3 h-3" />
            <span>Upload from Device</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
              mode === 'url'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Link2 className="w-3 h-3" />
            <span>Image URL</span>
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <div className="space-y-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          {isDataUrl ? (
            <div className="flex flex-wrap items-center gap-3 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <img
                src={value}
                alt="Uploaded email header"
                className="w-20 h-14 object-contain rounded-md border border-slate-200 dark:border-slate-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  Uploaded photo
                </div>
                <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Ready — embedded directly inside the email
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => fileRef.current?.click()}
                  className={secondaryBtnCls}
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => onChange('')}
                  className="p-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  aria-label="Remove uploaded image"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileRef.current?.click()}
              className="w-full py-3.5 px-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-rose-400 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              {isProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
              ) : (
                <ImagePlus className="w-4 h-4 text-rose-600" />
              )}
              <span>
                {isProcessing ? 'Preparing image...' : 'Choose image from phone or computer'}
              </span>
            </button>
          )}
        </div>
      ) : (
        <input
          type="url"
          value={isDataUrl ? '' : value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://example.com/banner.jpg"
          className={inputCls}
        />
      )}
    </div>
  );
};
