import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Share2,
  Edit,
  Copy,
  Printer,
  ArrowLeft,
  Check,
  CheckCircle2,
  FileCheck,
  Sparkles,
  Palette,
  Camera,
  AlertCircle,
  Mail,
  Send,
  X,
  Loader2,
} from 'lucide-react';
import { Receipt, ReceiptTemplateId } from '../types';
import { formatCurrency, formatDateTime } from '../utils/currencies';
import { PdfGenerator, resolveEffectiveBusinessProfile } from '../services/pdfGenerator';
import { StorageService } from '../services/storage';
import { BluetoothPrinterService } from '../services/bluetoothPrinterService';
import { ThermalPrinterSetupModal } from './BluetoothPrinterSettings';
import { AdMobService } from '../services/admobService';
import { BRAND_COLOR_PRESETS, isValidHex, normalizeHex, getContrastTextHex } from '../utils/colors';
import {
  GmailMarketingService,
  buildDocumentEmailContent,
  parseBulkEmails,
} from '../services/gmailMarketingService';
import { ConfirmActionModal } from './ConfirmActionModal';

interface ReceiptPreviewScreenProps {
  receipt: Receipt;
  onBack: () => void;
  onEdit: (receipt: Receipt) => void;
  onDuplicate: (receipt: Receipt) => void;
}

import { TEMPLATES_CONFIG, getTemplateConfig } from '../utils/templates';
import { ReceiptLayoutRenderer } from './ReceiptLayoutRenderer';

import { DownloadSuccessModal } from './DownloadSuccessModal';

export const ReceiptPreviewScreen: React.FC<ReceiptPreviewScreenProps> = ({
  receipt: initialReceipt,
  onBack,
  onEdit,
  onDuplicate,
}) => {
  const [receipt, setReceipt] = useState<Receipt>(initialReceipt);

  useEffect(() => {
    setReceipt(initialReceipt);
  }, [initialReceipt]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [toastState, setToastState] = useState<{ text: string; isError?: boolean } | null>(null);
  const [printerFallbackModal, setPrinterFallbackModal] = useState<{
    isOpen: boolean;
    printerName: string;
    errorMessage: string;
  }>({ isOpen: false, printerName: '', errorMessage: '' });
  const [downloadModalData, setDownloadModalData] = useState<{
    isOpen: boolean;
    fileName?: string;
    folderName?: string;
    documentType?: 'receipt' | 'invoice' | 'quotation';
    documentNumber?: string;
  }>({ isOpen: false });
  const [gmailModalOpen, setGmailModalOpen] = useState(false);
  const [gmailTo, setGmailTo] = useState('');
  const [gmailNote, setGmailNote] = useState('');
  const [isSendingGmail, setIsSendingGmail] = useState(false);
  const [confirmGmailSend, setConfirmGmailSend] = useState(false);

  const business = resolveEffectiveBusinessProfile(receipt);
  const currency = business?.currency || receipt.currency || 'UGX';
  const effectiveTemplate = (receipt.template || StorageService.getSettings().defaultTemplate || 'modern') as ReceiptTemplateId;
  const currentTheme = getTemplateConfig(effectiveTemplate);
  const isQuotation = receipt.documentType === 'quotation';
  const isInvoice = receipt.documentType === 'invoice';

  const showToast = (msg: string, isError = false) => {
    setToastState({ text: msg, isError });
    setTimeout(() => {
      setToastState((prev) => (prev?.text === msg ? null : prev));
    }, 3800);
  };

  const handleTemplateChange = (templateId: ReceiptTemplateId) => {
    const updated: Receipt = {
      ...receipt,
      template: templateId,
      accentColor: undefined,
      customTheme: undefined,
    };
    setReceipt(updated);
    StorageService.saveReceipt(updated);
    showToast(`Switched to ${templateId.toUpperCase()} template`);
  };

  const handleAccentColorChange = (newColor: string) => {
    const updated: Receipt = {
      ...receipt,
      accentColor: newColor || undefined,
    };
    setReceipt(updated);
    StorageService.saveReceipt(updated);
    if (newColor) {
      showToast(`Accent color updated to ${newColor.toUpperCase()}`);
    } else {
      showToast('Accent color reset to theme default');
    }
  };

  const handleDownload = async () => {
    try {
      setIsGenerating(true);
      const res = await PdfGenerator.downloadPdf(receipt);
      showToast(res.message);
      AdMobService.showInterstitial('preview_pdf_download');
      setDownloadModalData({
        isOpen: true,
        fileName: res.filename,
        folderName: res.folder || 'Documents/Briivu',
        documentType: isQuotation ? 'quotation' : isInvoice ? 'invoice' : 'receipt',
        documentNumber: receipt.receiptNumber,
      });
    } catch (err) {
      console.error('PDF download error:', err);
      showToast('Error generating PDF file');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSavePhoto = async () => {
    try {
      setIsGenerating(true);
      showToast('Generating photo...');
      const res = await PdfGenerator.downloadReceiptPhoto(receipt);
      showToast(res.message);
      AdMobService.showInterstitial('preview_photo_save');
      setDownloadModalData({
        isOpen: true,
        fileName: res.filename,
        folderName: res.folder || 'Pictures/Briivu',
        documentType: isQuotation ? 'quotation' : isInvoice ? 'invoice' : 'receipt',
        documentNumber: receipt.receiptNumber,
      });
    } catch (err) {
      console.error('Photo save error:', err);
      showToast('Error saving receipt photo');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleShare = async () => {
    try {
      setIsGenerating(true);
      const res = await PdfGenerator.shareReceiptPdf(receipt);
      showToast(res.message);
      AdMobService.showInterstitial('preview_pdf_share');
    } catch (err) {
      console.error('Share error:', err);
      showToast('Sharing cancelled or failed');
    } finally {
      setIsGenerating(false);
    }
  };

  const rawSavedPrinter = StorageService.getSavedThermalPrinter();
  const savedPrinter =
    rawSavedPrinter && rawSavedPrinter.id && rawSavedPrinter.id !== 'system-default'
      ? rawSavedPrinter
      : undefined;
  const [isThermalPrinting, setIsThermalPrinting] = useState(false);

  const handleSmartPrint = async (printerOverride?: any) => {
    const freshSaved =
      printerOverride ||
      (() => {
        const p = StorageService.getSavedThermalPrinter();
        return p && p.id && p.id !== 'system-default' ? p : undefined;
      })();

    if (freshSaved) {
      setIsThermalPrinting(true);
      try {
        showToast(`Sending to ${freshSaved.name}...`);
        const res = await BluetoothPrinterService.printReceipt(freshSaved, receipt);
        if (res.success) {
          showToast(res.message || `Printed successfully to ${freshSaved.name}!`, false);
        } else {
          showToast(res.message || `Could not reach printer "${freshSaved.name}".`, true);
          setPrinterFallbackModal({
            isOpen: true,
            printerName: freshSaved.name,
            errorMessage:
              res.message ||
              `Thermal printer "${freshSaved.name}" could not be reached. Reconnect via Bluetooth, USB, Wi-Fi, or Ethernet.`,
          });
        }
      } catch (err: any) {
        const msg = `Thermal print error: ${err?.message || 'Check printer connection'}`;
        showToast(msg, true);
        setPrinterFallbackModal({
          isOpen: true,
          printerName: freshSaved.name,
          errorMessage: msg,
        });
      } finally {
        setIsThermalPrinting(false);
      }
    } else {
      setPrinterFallbackModal({
        isOpen: true,
        printerName: '',
        errorMessage: 'No thermal printer configured yet. Connect a Bluetooth, USB, Wi-Fi, or Ethernet (LAN) thermal printer to print.',
      });
    }
  };

  const handlePrint = () => {
    void handleSmartPrint();
  };

  const handleThermalPrint = async () => {
    await handleSmartPrint();
  };

  return (
    <div className="space-y-4 pb-36 animate-fadeIn max-w-2xl mx-auto">
      {/* Toast Notification (Centered prominently in screen) */}
      {toastState && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 pointer-events-none z-[99999] flex items-center justify-center p-4">
          <div
            className={`pointer-events-auto max-w-sm sm:max-w-md w-auto px-5 py-3.5 rounded-2xl bg-slate-900/95 dark:bg-slate-950/95 text-white text-xs sm:text-sm font-bold shadow-2xl border flex items-center gap-3 backdrop-blur-md ${
              toastState.isError ? 'border-amber-500/50' : 'border-emerald-500/40'
            }`}
          >
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                toastState.isError
                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                  : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
              }`}
            >
              {toastState.isError ? (
                <AlertCircle className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>
            <span className="leading-snug">{toastState.text}</span>
          </div>
        </div>,
        document.body
      )}

      {/* Top Header Controls */}
      <div className="flex items-center justify-between">
        <button
          id="btn-preview-back"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white p-1 rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to {isInvoice ? 'Invoices' : 'Receipts'}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            id="btn-preview-edit"
            onClick={() => onEdit(receipt)}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title={isInvoice ? 'Edit Invoice' : 'Edit Receipt'}
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            id="btn-preview-duplicate"
            onClick={() => onDuplicate(receipt)}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title={isInvoice ? 'Duplicate Invoice' : 'Duplicate Receipt'}
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            id="btn-preview-gmail"
            type="button"
            onClick={() => {
              setGmailTo(receipt.customerEmail || '');
              setGmailNote('');
              setGmailModalOpen(true);
            }}
            className="p-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
            title="Send via Gmail"
          >
            <Mail className="w-4 h-4" />
          </button>
          <button
            id="btn-preview-print"
            onClick={handlePrint}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title={isInvoice ? 'Print Invoice' : 'Print Receipt'}
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Template Selector Pills & Accent Color Row */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-2.5">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {isInvoice ? 'Invoice Template Theme' : 'Receipt Template Theme'}
            </span>
            <span className={`text-[10px] font-semibold ${isInvoice ? 'text-indigo-600 dark:text-indigo-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {TEMPLATES_CONFIG.length} Professional Themes
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {TEMPLATES_CONFIG.map((t) => {
              const active = effectiveTemplate === t.id;
              return (
                <button
                  key={t.id}
                  id={`btn-template-select-${t.id}`}
                  onClick={() => handleTemplateChange(t.id)}
                  className={`py-1.5 px-3 text-center rounded-xl border text-xs font-bold transition shrink-0 whitespace-nowrap active:scale-95 ${
                    active
                      ? isInvoice
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Accent Color Picker Row */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
            <Palette className="w-3.5 h-3.5 text-emerald-500" />
            <span className="text-[11px]">Accent:</span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar flex-1">
            {(() => {
              const savedTemplate = StorageService.getCustomTemplate(effectiveTemplate);
              const currentAccent = receipt.accentColor || savedTemplate?.accentColor;
              return (
                <>
                  {BRAND_COLOR_PRESETS.map((preset) => {
                    const isSelected =
                      currentAccent && normalizeHex(currentAccent) === normalizeHex(preset.hex);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        id={`btn-preview-accent-${preset.id}`}
                        onClick={() => handleAccentColorChange(preset.hex)}
                        title={preset.name}
                        className={`w-5 h-5 rounded-full shadow-xs flex items-center justify-center transition-transform shrink-0 ${
                          isSelected ? 'ring-2 ring-slate-900 dark:ring-white scale-110' : 'hover:scale-105'
                        }`}
                        style={{ background: preset.hex }}
                      >
                        {isSelected && (
                          <Check
                            className="w-3 h-3 stroke-[3]"
                            style={{ color: getContrastTextHex(preset.hex) }}
                          />
                        )}
                      </button>
                    );
                  })}

                  {/* Custom Eye Dropper */}
                  <div className="relative w-5 h-5 rounded-full overflow-hidden shrink-0 border border-slate-300 dark:border-slate-600">
                    <input
                      id="input-preview-custom-accent"
                      type="color"
                      value={
                        currentAccent && isValidHex(currentAccent)
                          ? normalizeHex(currentAccent)
                          : '#059669'
                      }
                      onChange={(e) => handleAccentColorChange(e.target.value)}
                      className="absolute -top-1 -left-1 w-8 h-8 cursor-pointer border-0 p-0"
                    />
                  </div>

                  {receipt.accentColor && (
                    <button
                      type="button"
                      id="btn-preview-reset-accent"
                      onClick={() => handleAccentColorChange('')}
                      className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition underline shrink-0 ml-1"
                    >
                      Reset
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* REALISTIC RECEIPT PREVIEW CONTAINER                          */}
      {/* ============================================================ */}
      <div
        className="receipt-print-area"
        id="receipt-preview-render-node"
        data-receipt-id={receipt.id}
        data-receipt-number={receipt.receiptNumber}
      >
        <ReceiptLayoutRenderer
          data={{
            storeName: business.name || '',
            businessDescription: business.description || '',
            phone: business.phone || '',
            email: business.email || '',
            address: business.address || '',
            taxNumber: business.taxNumber || '',
            logo: business.logo,
            signature: business.signature,
            customFooter: business.customFooter || '',
            receiptNumber: receipt.receiptNumber,
            createdAt: receipt.createdAt,
            customerName: receipt.customerName,
            customerPhone: receipt.customerPhone,
            customerEmail: receipt.customerEmail,
            customerAddress: receipt.customerAddress,
            servedBy: receipt.servedByName,
            documentType: receipt.documentType || (isQuotation ? 'quotation' : isInvoice ? 'invoice' : 'receipt'),
            dueDate: receipt.dueDate,
            paymentTerms: receipt.paymentTerms,
            paymentMethod:
              receipt.paymentSplits && receipt.paymentSplits.length > 1
                ? receipt.paymentSplits
                    .map((s) => `${s.method}: ${formatCurrency(s.amount, currency)}`)
                    .join(' | ')
                : receipt.paymentMethod,
            paymentStatus: receipt.paymentStatus,
            items: receipt.items || [],
            subtotal: receipt.subtotal,
            discountAmount: receipt.discountAmount,
            total: receipt.total,
            amountPaid: receipt.amountPaid,
            balance: receipt.balance,
            amountInWords: receipt.amountInWords,
            notes: receipt.notes,
            nonReturnable: receipt.nonReturnable === true || (receipt.nonReturnable === undefined && !receipt.nonRefundable),
            nonRefundable: Boolean(receipt.nonRefundable),
            currency: currency,
            template: effectiveTemplate,
            accentColor: receipt.accentColor || StorageService.getCustomTemplate(effectiveTemplate)?.accentColor,
            customTheme: (() => {
              const saved = StorageService.getCustomTemplate(effectiveTemplate);
              const defaultDocBadge = isQuotation ? 'QUOTATION' : isInvoice ? 'INVOICE' : 'RECEIPT';
              const rawBadge = receipt.customTheme?.badgeText || saved?.badgeText;
              const upperBadge = (rawBadge || '').trim().toUpperCase();
              const resolvedBadge = isQuotation
                ? (!rawBadge || upperBadge === 'RECEIPT' || upperBadge === 'INVOICE' ? 'QUOTATION' : rawBadge)
                : isInvoice
                  ? (!rawBadge || upperBadge === 'RECEIPT' ? 'INVOICE' : rawBadge)
                  : rawBadge || defaultDocBadge;
              return {
                headerBgColor: receipt.customTheme?.headerBgColor || saved?.headerBgColor,
                headerTextColor: receipt.customTheme?.headerTextColor || saved?.headerTextColor,
                totalBgColor: receipt.customTheme?.totalBgColor || saved?.totalBgColor,
                totalTextColor: receipt.customTheme?.totalTextColor || saved?.totalTextColor,
                paperBgColor: receipt.customTheme?.paperBgColor || saved?.paperBgColor,
                accentColor: receipt.customTheme?.accentColor || receipt.accentColor || saved?.accentColor,
                fontFamily: receipt.customTheme?.fontFamily || saved?.fontFamily,
                badgeText: resolvedBadge,
                badgeBgColor: receipt.customTheme?.badgeBgColor || saved?.badgeBgColor,
                badgeTextColor: receipt.customTheme?.badgeTextColor || saved?.badgeTextColor,
                headerNameColor: receipt.customTheme?.headerNameColor || saved?.headerNameColor,
                headerDescColor: receipt.customTheme?.headerDescColor || saved?.headerDescColor,
                headerAddressColor: receipt.customTheme?.headerAddressColor || saved?.headerAddressColor,
                receiptTextColor: receipt.customTheme?.receiptTextColor || saved?.receiptTextColor,
                metaTextColor: receipt.customTheme?.metaTextColor || saved?.metaTextColor,
                paymentTextColor: receipt.customTheme?.paymentTextColor || saved?.paymentTextColor,
                footerTextColor: receipt.customTheme?.footerTextColor || saved?.footerTextColor,
              };
            })(),
            isSample: false,
          }}
        />
      </div>

      {/* FIXED BOTTOM FLOATING ACTION BAR: DOWNLOAD & SHARE */}
      <div className="fixed bottom-0 left-0 right-0 z-50 p-2.5 sm:p-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="max-w-2xl mx-auto grid grid-cols-4 gap-1.5 sm:gap-2">
          {/* Download PDF */}
          <button
            id="btn-preview-download-pdf"
            onClick={handleDownload}
            disabled={isGenerating}
            className="py-2.5 px-1 sm:px-2 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs border border-slate-300 dark:border-slate-700 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-95 flex items-center justify-center gap-1 transition disabled:opacity-50"
            title={isQuotation ? 'Download PDF Quotation' : isInvoice ? 'Download PDF Invoice' : 'Download PDF Receipt'}
          >
            <Download className={`w-3.5 h-3.5 shrink-0 ${isQuotation || isInvoice ? 'text-indigo-600' : 'text-emerald-600'}`} />
            <span className="whitespace-nowrap">{isQuotation ? 'Quote PDF' : isInvoice ? 'Invoice PDF' : 'PDF'}</span>
          </button>

          {/* Save Image */}
          <button
            id="btn-preview-save-photo"
            onClick={handleSavePhoto}
            disabled={isGenerating}
            className="py-2.5 px-1 sm:px-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-bold text-xs border border-emerald-300 dark:border-emerald-700 shadow-sm active:scale-95 flex items-center justify-center gap-1 transition disabled:opacity-50"
            title={isQuotation ? 'Save Quotation as Image (PNG)' : isInvoice ? 'Save Invoice as Image (PNG)' : 'Save Receipt as Image (PNG)'}
          >
            <Download className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="whitespace-nowrap">Image</span>
          </button>

          {/* Share PDF (WhatsApp / Android Sheet) */}
          <button
            id="btn-preview-share-pdf"
            onClick={handleShare}
            disabled={isGenerating}
            className={`py-2.5 px-1 sm:px-2 rounded-xl text-white font-bold text-xs shadow-xs active:scale-95 flex items-center justify-center gap-1 transition disabled:opacity-50 ${
              isInvoice
                ? 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:opacity-95'
                : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95'
            }`}
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Share</span>
          </button>

          {/* Print Button (Bluetooth Thermal / System Printer) */}
          <button
            id="btn-preview-thermal-print"
            type="button"
            onClick={handleThermalPrint}
            disabled={isGenerating || isThermalPrinting}
            title={savedPrinter ? `Print directly to ${savedPrinter.name}` : 'Print Invoice / Receipt'}
            className="py-2.5 px-1 sm:px-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs active:scale-95 flex items-center justify-center gap-1 transition disabled:opacity-50 cursor-pointer"
          >
            <Printer className={`w-3.5 h-3.5 shrink-0 ${isThermalPrinting ? 'animate-bounce' : ''}`} />
            <span className="whitespace-nowrap">{isThermalPrinting ? 'Printing...' : savedPrinter ? 'Print (BT)' : 'Print'}</span>
          </button>
        </div>
      </div>

      <DownloadSuccessModal
        isOpen={downloadModalData.isOpen}
        onClose={() => setDownloadModalData({ isOpen: false })}
        fileName={downloadModalData.fileName}
        folderName={downloadModalData.folderName}
        documentType={downloadModalData.documentType}
        documentNumber={downloadModalData.documentNumber}
      />

      <ThermalPrinterSetupModal
        isOpen={printerFallbackModal.isOpen}
        onClose={() => setPrinterFallbackModal({ isOpen: false, printerName: '', errorMessage: '' })}
        initialError={printerFallbackModal.errorMessage}
        onPrinterConnected={(printer) => {
          setPrinterFallbackModal({ isOpen: false, printerName: '', errorMessage: '' });
          void handleSmartPrint(printer);
        }}
      />

      {gmailModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Send {receipt.documentType === 'invoice' ? 'Invoice' : receipt.documentType === 'quotation' ? 'Quotation' : 'Receipt'} via Gmail
                    </h3>
                    <p className="text-[11px] text-slate-500">#{receipt.receiptNumber}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGmailModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Recipient Email(s) *
                  </label>
                  <input
                    type="text"
                    value={gmailTo}
                    onChange={(e) => setGmailTo(e.target.value)}
                    placeholder="customer@example.com (comma-separate for many)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Cover Note (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={gmailNote}
                    onChange={(e) => setGmailNote(e.target.value)}
                    placeholder="Thank you for your business! Please find your document details below."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setGmailModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSendingGmail}
                  onClick={() => {
                    const parsed = parseBulkEmails(gmailTo);
                    if (parsed.valid.length === 0) {
                      showToast('Enter at least one valid customer email address.', true);
                      return;
                    }
                    setConfirmGmailSend(true);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isSendingGmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>Send via Gmail</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmActionModal
        open={confirmGmailSend}
        title="Send document via Gmail?"
        message={`Send #${receipt.receiptNumber} to ${gmailTo.trim()} from your connected Gmail account?`}
        confirmLabel="Confirm & Send"
        onCancel={() => setConfirmGmailSend(false)}
        onConfirm={() => {
          setConfirmGmailSend(false);
          void (async () => {
            const parsed = parseBulkEmails(gmailTo);
            if (parsed.valid.length === 0) return;
            setIsSendingGmail(true);
            try {
              const effBiz = resolveEffectiveBusinessProfile(receipt);
              const built = buildDocumentEmailContent({
                business: effBiz,
                receipt,
                customNote: gmailNote,
              });
              const res = await GmailMarketingService.sendBulkWithProgress({
                type: receipt.documentType || 'receipt',
                recipients: parsed.valid,
                subject: built.subject,
                body: built.text,
                htmlBody: built.html,
                replyTo: effBiz.email,
              });
              if (res.ok) {
                showToast(`${built.docLabel} sent to ${res.sentCount} recipient(s) via Gmail!`, false);
                setGmailModalOpen(false);
              } else {
                showToast(res.error || 'Could not send via Gmail. Check Gmail connection in Integrations.', true);
              }
            } finally {
              setIsSendingGmail(false);
            }
          })();
        }}
      />
    </div>
  );
};
