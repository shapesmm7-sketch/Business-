import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Cloud,
  FileText,
  Download,
  Trash2,
  Copy,
  Check,
  Upload,
  RefreshCw,
  X,
  ExternalLink,
  HardDrive,
  FileSpreadsheet,
  Image as ImageIcon,
  AlertTriangle,
} from 'lucide-react';
import { CloudflareService, StorageQuotaInfo } from '../services/cloudflareService';
import { StorageService } from '../services/storage';
import { CloudflareFileRecord } from '../types';
import { QrDeleteConfirmModal } from './QrDeleteConfirmModal';
import { t } from '../utils/i18n';

interface CloudflareFilesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CloudflareFilesModal: React.FC<CloudflareFilesModalProps> = ({ isOpen, onClose }) => {
  const [files, setFiles] = useState<CloudflareFileRecord[]>([]);
  const [quota, setQuota] = useState<StorageQuotaInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [fileToDelete, setFileToDelete] = useState<CloudflareFileRecord | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const currentLang = StorageService.getProfile()?.language || 'en';

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadFiles = async () => {
    setIsLoading(true);
    try {
      const [records, quotaInfo] = await Promise.all([
        CloudflareService.listFiles(),
        CloudflareService.getStorageQuota(),
      ]);
      setFiles(records);
      setQuota(quotaInfo);
    } catch {
      showToast('Failed to load files from cloud storage');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadFiles();
    }
  }, [isOpen]);

  const handleCopyUrl = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      showToast('File link copied to clipboard!');
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast('Failed to copy URL');
    }
  };

  const canDeleteFiles = StorageService.canAdminDelete();
  const canAddFiles = StorageService.canAdminAdd();

  const handleDelete = (file: CloudflareFileRecord) => {
    if (!StorageService.canAdminDelete()) {
      showToast('You do not have permission to delete files');
      return;
    }
    setFileToDelete(file);
  };

  const handleConfirmDelete = async () => {
    if (!fileToDelete) return;
    if (!StorageService.canAdminDelete()) {
      setFileToDelete(null);
      showToast('You do not have permission to delete files');
      return;
    }
    const key = fileToDelete.key;
    setFileToDelete(null);
    try {
      const success = await CloudflareService.deleteFile(key);
      if (success) {
        setFiles((prev) => prev.filter((f) => f.key !== key));
        showToast('File deleted from cloud storage');
        const updatedQuota = await CloudflareService.getStorageQuota();
        setQuota(updatedQuota);
      } else {
        showToast('Failed to delete file');
      }
    } catch {
      showToast('Delete operation failed');
    }
  };

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!StorageService.canAdminAdd()) {
      showToast('You do not have permission to upload files');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    const isImageFile =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(file.name);
    if (!isImageFile) {
      showToast('Only photos can be uploaded to cloud storage. Receipts and PDFs are generated on demand.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const effectiveLimitLabel = quota?.limitLabel || StorageService.getEntitlements().storageLabel || '200 MB';
    const isUnlimited = Boolean(quota?.isUnlimited) || StorageService.isCurrentUserAdmin();
    if (quota?.isExceeded && !isUnlimited) {
      showToast(
        `You have used up your ${effectiveLimitLabel} storage limit. Delete unneeded files to save new files.`
      );
      return;
    }

    setUploading(true);
    try {
      const res = await CloudflareService.uploadFile({
        data: file,
        filename: file.name,
        mimeType: file.type || 'image/png',
        folder: 'manual_uploads',
        force: true,
      });

      if (res.success) {
        showToast(`"${file.name}" uploaded to cloud storage!`);
        await loadFiles();
      } else {
        showToast(res.message);
        if (res.storageLimitExceeded) {
          const quotaInfo = await CloudflareService.getStorageQuota();
          setQuota(quotaInfo);
        }
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      showToast(`Upload error: ${errMsg}`);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const formatFileSize = (bytes?: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const getFileIcon = (mime?: string, name?: string) => {
    const filename = (name || '').toLowerCase();
    const type = (mime || '').toLowerCase();

    if (type.includes('pdf') || filename.endsWith('.pdf')) {
      return <FileText className="w-5 h-5 text-rose-500" />;
    }
    if (type.startsWith('image/') || /\.(png|jpg|jpeg|webp|svg)$/i.test(filename)) {
      return <ImageIcon className="w-5 h-5 text-emerald-500" />;
    }
    if (filename.endsWith('.json') || filename.endsWith('.csv')) {
      return <FileSpreadsheet className="w-5 h-5 text-amber-500" />;
    }
    return <HardDrive className="w-5 h-5 text-indigo-500" />;
  };

  if (!isOpen) return null;

  const limitLabel = quota?.limitLabel || StorageService.getEntitlements().storageLabel || '200 MB';
  const limitReachedWarning = `You have used up your ${limitLabel} storage limit. Delete unneeded files to save new files.`;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-scaleUp">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-orange-50/50 via-white to-amber-50/30 dark:from-slate-900 dark:to-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-500 text-white flex items-center justify-center shadow-md">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Cloud Storage Files</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-600 dark:text-orange-400">
                  {files.length} saved
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Photos saved in cloud storage (logos, menu, event, room &amp; QR gallery)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={loadFiles}
              disabled={isLoading}
              title="Refresh"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-orange-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Storage Quota Usage Meter */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300">
              <HardDrive className="w-3.5 h-3.5 text-orange-500" />
              <span>{t('storage_quota', currentLang) || 'Cloud Storage Quota'}</span>
            </span>
            <span className={`font-mono font-bold text-[11px] ${quota?.isExceeded && !quota?.isUnlimited ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300'}`}>
              {quota
                ? quota.isUnlimited || StorageService.isCurrentUserAdmin()
                  ? `${quota.usedMB} MB / Unlimited`
                  : `${quota.usedMB} MB / ${limitLabel} (${quota.percent}%)`
                : 'Calculating...'}
            </span>
          </div>
          {!(quota?.isUnlimited || StorageService.isCurrentUserAdmin()) && (
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  quota?.isExceeded
                    ? 'bg-rose-500'
                    : (quota?.percent || 0) > 85
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(2, quota?.percent || 0))}%` }}
              />
            </div>
          )}
        </div>

        {/* Storage Quota Exceeded Warning Banner */}
        {quota?.isExceeded && !(quota?.isUnlimited || StorageService.isCurrentUserAdmin()) && (
          <div className="mx-4 mt-3 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-900 flex items-start gap-3 text-rose-800 dark:text-rose-200 animate-fadeIn">
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-black text-rose-900 dark:text-rose-100">
                {`Storage Limit Reached (${limitLabel})`}
              </div>
              <div className="font-semibold text-rose-800 dark:text-rose-200 leading-relaxed">
                {limitReachedWarning}
              </div>
            </div>
          </div>
        )}

        {/* Action Bar (Upload & Filter) */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Saved Cloud Photos
          </span>

          {canAddFiles && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleDirectUpload}
                className="hidden"
                id="input-cf-upload-file"
              />
              <button
                type="button"
                disabled={uploading || Boolean(quota?.isExceeded)}
                onClick={() => {
                  if (quota?.isExceeded) {
                    showToast(limitReachedWarning);
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                className={`px-3 py-1.5 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50 ${
                  quota?.isExceeded
                    ? 'bg-slate-400 dark:bg-slate-600 cursor-not-allowed'
                    : 'bg-orange-600 hover:bg-orange-500'
                }`}
                title={quota?.isExceeded ? limitReachedWarning : undefined}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload Photo'}</span>
              </button>
            </>
          )}
        </div>

        {/* Toast */}
        {toastMsg && (
          <div className="px-4 py-2 bg-slate-900 text-white text-xs font-medium flex items-center gap-2 border-b border-slate-800">
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* File List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {isLoading && files.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <RefreshCw className="w-7 h-7 text-orange-500 animate-spin mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">Loading files from cloud storage...</p>
            </div>
          ) : files.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-orange-50 dark:bg-orange-950/40 text-orange-500 flex items-center justify-center mx-auto">
                <Cloud className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">No photos in cloud storage yet</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Only uploaded photos (menu images, business logo, signatures, event &amp; QR photos) are stored here. Receipts, invoices, quotations, reports, and QR PNG/PDF downloads are generated on demand locally.
                </p>
              </div>
              {canAddFiles && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                >
                  Upload Photo
                </button>
              )}
            </div>
          ) : (
            files
              .filter((file) => {
                const name = (file.filename || '').toLowerCase();
                return !name.endsWith('.pem') && !name.includes('certificate');
              })
              .map((file) => (
              <div
                key={file.key}
                className="p-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 hover:border-orange-300 dark:hover:border-orange-500/40 transition flex items-center justify-between gap-3 shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-700/60 flex items-center justify-center shrink-0">
                    {getFileIcon(file.mimeType, file.filename)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {file.filename}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{formatFileSize(file.size)}</span>
                      <span>•</span>
                      <span>{new Date(file.uploadedAt).toLocaleDateString()}</span>
                      {file.folder && (
                        <span className="px-1.5 py-0.2 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-medium">
                          {file.folder}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {/* Copy URL */}
                  <button
                    type="button"
                    onClick={() => handleCopyUrl(file.url, file.key)}
                    title="Copy File URL"
                    className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    {copiedKey === file.key ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>

                  {/* Open / Download */}
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open / Download"
                    className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>

                  {/* Delete */}
                  {canDeleteFiles && (
                    <button
                      type="button"
                      onClick={() => handleDelete(file)}
                      title="Delete File"
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-3 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Backed by Secure Cloud Object Storage
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>

      {/* Delete Cloud Photo Warning Modal */}
      <QrDeleteConfirmModal
        isOpen={Boolean(fileToDelete)}
        title="Delete Cloud Photo?"
        description={`Are you sure you want to permanently delete "${fileToDelete?.filename || 'this file'}" from cloud storage?`}
        warningText="Warning: Deleting this photo will stop any live QR code (such as Menu, Business Gallery, or Event QR codes) using this image from working."
        confirmLabel="Delete Photo"
        onConfirm={handleConfirmDelete}
        onCancel={() => setFileToDelete(null)}
      />
    </div>,
    document.body
  );
};
