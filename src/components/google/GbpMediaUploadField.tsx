import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Upload, X } from 'lucide-react';
import { CloudflareService } from '../../services/cloudflareService';

interface GbpMediaUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  onUploaded?: (url: string) => void;
  onFileReady?: (file: { dataUrl: string; mimeType: 'image/jpeg' | 'image/png' }) => void;
  placeholder?: string;
  helperText?: string;
  onError?: (msg: string) => void;
  aspectClass?: string;
  preferPng?: boolean;
  skipCloudUpload?: boolean;
  hasLocalFile?: boolean;
  previewUrl?: string;
  emptyLabel?: string;
  onClear?: () => void;
}

async function compressImageForGbp(
  file: File,
  preferPng = false
): Promise<{
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png';
  filename: string;
}> {
  const safeBase = (file.name || 'business_photo')
    .replace(/\.[^.]+$/, '')
    .replace(/logo/gi, 'brand')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 48) || 'media';

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => {
        const fallbackMime: 'image/jpeg' | 'image/png' =
          file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        if (file.type === 'image/webp' || (file.type && file.type !== 'image/jpeg' && file.type !== 'image/png')) {
          reject(new Error('Please choose a JPG or PNG image for Google Business Profile.'));
          return;
        }
        resolve({
          dataUrl: rawUrl,
          mimeType: fallbackMime,
          filename: `gbp_media_${Date.now()}_${safeBase}.${fallbackMime === 'image/png' ? 'png' : 'jpg'}`,
        });
      };
      img.onload = () => {
        // Keep uploads compact so mobile LTE finishes quickly while exceeding Google's 250px minimum
        const maxDim = preferPng ? 800 : 1280;
        const minDim = 260;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) {
          reject(new Error('Selected image has invalid dimensions.'));
          return;
        }
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        if (Math.min(w, h) < minDim) {
          const upRatio = minDim / Math.min(w, h);
          w = Math.min(maxDim, Math.round(w * upRatio));
          h = Math.min(maxDim, Math.round(h * upRatio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not prepare the selected image in this browser.'));
          return;
        }

        const outMime: 'image/jpeg' | 'image/png' = preferPng ? 'image/png' : 'image/jpeg';
        if (outMime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);

        let finalMime: 'image/jpeg' | 'image/png' = outMime;
        let dataUrl = canvas.toDataURL(finalMime, finalMime === 'image/jpeg' ? 0.86 : undefined);

        const getB64Len = (du: string) => (du.includes(',') ? du.split(',')[1].length : du.length);

        // Google Business Profile requires photo bytes >= 10 KB (~13,500 base64 chars).
        if (finalMime === 'image/jpeg' && getB64Len(dataUrl) < 16000) {
          finalMime = 'image/png';
          dataUrl = canvas.toDataURL('image/png');
        }
        // Keep payload lean (~450 KB base64 max) so mobile uploads never hang or time out
        if (finalMime === 'image/png' && getB64Len(dataUrl) > 620000) {
          finalMime = 'image/jpeg';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        }
        if (finalMime === 'image/jpeg' && getB64Len(dataUrl) > 950000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        }

        resolve({
          dataUrl,
          mimeType: finalMime,
          filename: `gbp_media_${Date.now()}_${safeBase}.${finalMime === 'image/png' ? 'png' : 'jpg'}`,
        });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const GbpMediaUploadField: React.FC<GbpMediaUploadFieldProps> = ({
  label,
  value,
  onChange,
  onUploaded,
  onFileReady,
  placeholder = 'https://yourstore.com/photo.jpg',
  helperText,
  onError,
  aspectClass = 'h-36',
  preferPng = false,
  skipCloudUpload = false,
  hasLocalFile,
  previewUrl,
  emptyLabel = 'Tap to pick a photo from your device',
  onClear,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [localPreview, setLocalPreview] = useState('');

  useEffect(() => {
    if (hasLocalFile === false && !value) {
      setLocalPreview('');
    }
  }, [hasLocalFile, value]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onError?.('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      onError?.('Please choose an image smaller than 12 MB.');
      return;
    }
    setUploading(true);
    try {
      const compressed = await compressImageForGbp(file, preferPng);
      setLocalPreview(compressed.dataUrl);
      onFileReady?.({ dataUrl: compressed.dataUrl, mimeType: compressed.mimeType });

      // Logo, Cover, and Photos publish directly to Google via imageDataUrl — no Briivu Cloud wait needed!
      if (skipCloudUpload) {
        onError?.('');
        return;
      }

      const uploadOpts = {
        filename: compressed.filename,
        data: compressed.dataUrl,
        mimeType: compressed.mimeType,
        folder: 'photos',
        force: true,
        skipOptimization: true,
        timeoutMs: 45000,
      };
      let res = await CloudflareService.uploadFile(uploadOpts);
      if (!res.success && /timed out|unreachable|fetch/i.test(res.message || '')) {
        res = await CloudflareService.uploadFile(uploadOpts);
      }
      if (res.success && res.url && /^https?:\/\//i.test(res.url)) {
        onChange(res.url);
        onUploaded?.(res.url);
      } else {
        onError?.(res.message || 'Could not upload photo to Briivu Cloud. You can also paste a public JPG/PNG image URL.');
      }
    } catch (err: any) {
      onError?.(err?.message || 'Could not process the selected image.');
    } finally {
      setUploading(false);
    }
  };

  const remotePreview = /^https?:\/\/[^\s]+$/i.test((value || '').trim()) ? value.trim() : '';
  const externalPreview =
    previewUrl && (/^https?:\/\/[^\s]+$/i.test(previewUrl.trim()) || previewUrl.trim().startsWith('data:image/'))
      ? previewUrl.trim()
      : '';
  const previewSrc = externalPreview || remotePreview || localPreview;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
          {label}
        </label>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
          <span>{uploading ? 'Uploading...' : previewSrc ? 'Change photo' : 'Upload from device'}</span>
        </button>
      </div>

      {previewSrc ? (
        <div className="relative rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-800">
          <img src={previewSrc} alt={label} className={`w-full ${aspectClass} object-contain`} />
          {uploading && (
            <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] font-semibold inline-flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Saving photo link...</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setLocalPreview('');
              onChange('');
              onClear?.();
            }}
            aria-label="Clear image"
            className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className={`w-full ${aspectClass} rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-sky-400 flex flex-col items-center justify-center gap-1.5 text-slate-500 dark:text-slate-400 cursor-pointer`}
        >
          {uploading ? (
            <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
          ) : (
            <ImagePlus className="w-5 h-5 text-sky-600" />
          )}
          <span className="text-xs font-medium">
            {uploading ? 'Preparing photo...' : emptyLabel}
          </span>
        </button>
      )}

      <input
        type="url"
        value={value}
        onChange={(e) => {
          setLocalPreview('');
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
      />
      {helperText && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{helperText}</p>
      )}
    </div>
  );
};
