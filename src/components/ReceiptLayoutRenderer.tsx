import React from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Award,
  Coffee,
  Leaf,
  QrCode,
  Sparkles,
  Printer,
  ChevronRight,
} from 'lucide-react';
import { ReceiptTemplateId, TemplateCustomization } from '../types';
import { formatCurrency, formatDateTime } from '../utils/currencies';
import { getTemplateConfig } from '../utils/templates';
import { isValidHex, normalizeHex, getContrastTextHex, resolveEffectiveTheme, rgbToHex, hexToRgb, getLuminance, isValidColorOrGradient, formatBgStyle, formatTextStyle, formatSolidTextStyle, extractPrimaryHex } from '../utils/colors';
import { ReceiptQrCodeSection } from './ReceiptQrCodeSection';


import { t } from '../utils/i18n';

interface SupplementaryStyleConfig {
  bodyStyle?: React.CSSProperties;
  paymentStyle?: React.CSSProperties;
  footerStyle?: React.CSSProperties;
  dividerColor?: string;
  isDarkPaper?: boolean;
}

const renderSupplementaryInfo = (
  amountInWords?: string,
  notes?: string,
  balance: number = 0,
  currency: string = 'UGX',
  nonReturnable: boolean = true,
  nonRefundable: boolean = false,
  isInvoice: boolean = false,
  lang?: string,
  signature?: string,
  styleConfig?: SupplementaryStyleConfig
) => {
  const isOwed = balance < 0;
  const hasChange = balance > 0;
  
  if (!amountInWords && !notes && !isOwed && !hasChange && !nonReturnable && !nonRefundable && !signature) return null;

  const hasThankYouInNotes = notes && notes.toLowerCase().includes('thank');
  const thankYouText = hasThankYouInNotes ? notes.trim() : (!notes ? t('thank_you_business', lang) : null);
  const paymentStyle = styleConfig?.paymentStyle;
  const bodyStyle = styleConfig?.bodyStyle;
  const footerStyle = styleConfig?.footerStyle;
  const isDarkPaper = Boolean(styleConfig?.isDarkPaper);

  return (
    <div
      className="mt-4 pt-3 border-t border-dashed border-slate-200 dark:border-slate-700 space-y-2 font-sans"
      style={styleConfig?.dividerColor ? { borderColor: styleConfig.dividerColor } : undefined}
    >
      {(isOwed || hasChange) && (
        <div
          className="ml-auto max-w-[280px] flex justify-between gap-4 py-0.5 font-bold text-xs"
          style={paymentStyle}
        >
          <span
            className={
              paymentStyle?.color
                ? ''
                : isDarkPaper
                  ? (isOwed ? 'text-amber-300' : 'text-emerald-300')
                  : (isOwed ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400')
            }
          >
            {isOwed ? `${t('balance_due', lang)}:` : 'Change:'}
          </span>
          <span
            className={`font-mono ${
              paymentStyle?.color
                ? ''
                : isDarkPaper
                  ? (isOwed ? 'text-amber-300' : 'text-emerald-300')
                  : (isOwed ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400')
            }`}
          >
            {formatCurrency(Math.abs(balance), currency)}
          </span>
        </div>
      )}
      {amountInWords && (
        <div
          className="text-[11px] text-slate-600 dark:text-slate-400 pt-1 text-left"
          style={paymentStyle}
        >
          <span className={paymentStyle?.color ? 'font-bold' : 'font-bold text-slate-900 dark:text-slate-200'}>
            {isInvoice ? 'Amount in Words' : 'Amount Paid in Words'}:{' '}
          </span>
          <span className="italic uppercase ml-1">{amountInWords}</span>
        </div>
      )}
      {notes && !hasThankYouInNotes && (
        <div
          className="text-[11px] text-slate-600 dark:text-slate-400 text-left"
          style={bodyStyle}
        >
          <span className={bodyStyle?.color ? 'font-semibold' : 'font-semibold text-slate-900 dark:text-slate-200'}>
            {t('notes', lang)}:{' '}
          </span>
          <span>{notes}</span>
        </div>
      )}

      {/* 1. Signature section: Only rendered if the user has added a signature in Business Profile */}
      {signature && signature.trim() !== '' && (
        <div className="pt-2 pb-1 flex justify-end">
          <div className="flex flex-col items-center">
            <img src={signature} alt="Authorized Signature" className="max-h-9 w-auto max-w-[110px] object-contain mb-0.5" />
            <div
              className="w-28 border-b border-slate-300 dark:border-slate-600"
              style={styleConfig?.dividerColor ? { borderColor: styleConfig.dividerColor } : undefined}
            />
            <span className="text-[9px] text-slate-400 mt-0.5" style={footerStyle}>
              Authorized Signature
            </span>
          </div>
        </div>
      )}

      {/* 2. Thank You message and Policies: Placed BELOW the Signature section */}
      {thankYouText && (
        <div
          className="text-center font-bold text-xs text-slate-800 dark:text-slate-200 pt-1 pb-0.5"
          style={footerStyle}
        >
          {thankYouText}
        </div>
      )}
      {nonReturnable && (
        <div
          className="text-center text-[11px] text-slate-500 dark:text-slate-400 italic"
          style={footerStyle}
        >
          {t('goods_not_returnable', lang)}
        </div>
      )}
      {nonRefundable && (
        <div
          className="text-center text-[11px] text-slate-500 dark:text-slate-400 italic"
          style={footerStyle}
        >
          {t('money_not_refundable', lang)}
        </div>
      )}
    </div>
  );
};

export interface ReceiptRenderData {
  storeName: string;
  businessDescription?: string;
  phone?: string;
  email?: string;
  address?: string;
  taxNumber?: string;
  logo?: string;
  signature?: string;
  customFooter?: string;
  receiptNumber: string;
  createdAt: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;
  servedBy?: string;
  documentType?: 'receipt' | 'invoice' | 'quotation';
  dueDate?: string;
  paymentTerms?: string;
  paymentMethod: string;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  items: { id: string; name: string; quantity: number; unitPrice: number; subtotal: number; unitName?: string }[];
  subtotal: number;
  discountAmount?: number;
  total: number;
  amountPaid: number;
  balance: number;
  amountInWords?: string;
  notes?: string;
  nonReturnable?: boolean;
  nonRefundable?: boolean;
  currency: string;
  template: ReceiptTemplateId;
  accentColor?: string;
  customTheme?: TemplateCustomization;
  isSample?: boolean;
}

export const ReceiptLayoutRenderer: React.FC<{ data: ReceiptRenderData }> = ({ data }) => {
  const {
    storeName,
    businessDescription,
    phone,
    email,
    address,
    taxNumber,
    logo,
    signature,
    customFooter,
    receiptNumber,
    createdAt,
    customerName,
    customerPhone,
    customerEmail,
    customerAddress,
    servedBy,
    documentType = 'receipt',
    dueDate,
    paymentTerms,
    paymentMethod,
    paymentStatus,
    items,
    subtotal,
    discountAmount = 0,
    total,
    amountPaid,
    balance,
    amountInWords,
    notes,
    nonReturnable = true,
    nonRefundable = false,
    currency,
    template,
    accentColor,
    customTheme,
    isSample = false,
  } = data;

  const rawStoreName = (storeName || '').trim();
  const cleanStoreName = (rawStoreName && rawStoreName.toLowerCase() !== 'business name') ? rawStoreName : '';

  const isQuotation = documentType === 'quotation';
  const isInvoice = documentType === 'invoice';
  const isBillStyle = isQuotation || isInvoice;
  const defaultBadge = isQuotation ? 'QUOTATION' : isInvoice ? 'INVOICE' : 'RECEIPT';
  let effectiveBadgeText = defaultBadge;
  if (customTheme?.badgeText && customTheme.badgeText.trim()) {
    const trimmed = customTheme.badgeText.trim();
    const upper = trimmed.toUpperCase();
    if (isQuotation && (upper === 'RECEIPT' || upper === 'INVOICE')) {
      effectiveBadgeText = 'QUOTATION';
    } else if (isInvoice && upper === 'RECEIPT') {
      effectiveBadgeText = 'INVOICE';
    } else {
      effectiveBadgeText = trimmed;
    }
  }
  const resolvedTheme = resolveEffectiveTheme(template, accentColor, customTheme);
  const theme = resolvedTheme;
  const formattedDate = isSample ? 'Today, 14:30' : formatDateTime(createdAt);

  // 1. Primary Accent Color Resolution
  const customHex =
    (customTheme?.accentColor && isValidColorOrGradient(customTheme.accentColor)
      ? (isValidHex(customTheme.accentColor) ? normalizeHex(customTheme.accentColor) : customTheme.accentColor)
      : null) ||
    (accentColor && isValidColorOrGradient(accentColor)
      ? (isValidHex(accentColor) ? normalizeHex(accentColor) : accentColor)
      : null);
  const effectiveAccent = customHex || (theme.pdf.accentColor ? rgbToHex(theme.pdf.accentColor[0], theme.pdf.accentColor[1], theme.pdf.accentColor[2]) : '#059669');
  const effectiveAccentHex = extractPrimaryHex(effectiveAccent) || '#059669';
  const accentContrastText = getContrastTextHex(effectiveAccentHex);

  const accentBadgeStyle: React.CSSProperties = {
    ...formatBgStyle(effectiveAccent),
    color: accentContrastText,
    borderColor: effectiveAccentHex,
  };

  const accentTextStyle: React.CSSProperties = formatTextStyle(effectiveAccent);

  const accentBorderStyle: React.CSSProperties = {
    borderColor: effectiveAccentHex,
  };

  // 2. Custom Theme Override Flags
  const isCustomHeader = Boolean(customTheme?.headerBgColor && isValidColorOrGradient(customTheme.headerBgColor));
  const isCustomHeaderText = Boolean(customTheme?.headerTextColor && isValidColorOrGradient(customTheme.headerTextColor));
  const isCustomTotalBg = Boolean(customTheme?.totalBgColor && isValidColorOrGradient(customTheme.totalBgColor));
  const isCustomTotalText = Boolean(customTheme?.totalTextColor && isValidColorOrGradient(customTheme.totalTextColor));
  const isCustomPaperBg = Boolean(customTheme?.paperBgColor && isValidColorOrGradient(customTheme.paperBgColor));

  // 3. Header Background & Text Style
  const customHeaderBg = customTheme?.headerBgColor;
  const headerBgStyle = isCustomHeader && isValidColorOrGradient(customHeaderBg)
    ? customHeaderBg
    : undefined;

  const headerPrimaryHex = extractPrimaryHex(headerBgStyle);
  const effectiveHeaderTextColor =
    isCustomHeaderText && customTheme?.headerTextColor
      ? customTheme.headerTextColor
      : headerBgStyle
        ? (headerPrimaryHex ? getContrastTextHex(headerPrimaryHex) : '#ffffff')
        : undefined;

  const headerStyle: React.CSSProperties = {
    ...(headerBgStyle ? formatBgStyle(headerBgStyle) : {}),
    ...(effectiveHeaderTextColor ? formatSolidTextStyle(effectiveHeaderTextColor) : {}),
  };

  // 4. Total Box Background & Text Style
  const customTotalBg = customTheme?.totalBgColor;
  const totalBgVal = isCustomTotalBg && isValidColorOrGradient(customTotalBg)
    ? customTotalBg
    : effectiveAccent;
  const totalPrimaryHex = extractPrimaryHex(totalBgVal);

  const totalStyle: React.CSSProperties = {
    ...formatBgStyle(totalBgVal),
    ...(customTheme?.totalTextColor
      ? formatSolidTextStyle(customTheme.totalTextColor)
      : { color: (totalPrimaryHex ? getContrastTextHex(totalPrimaryHex) : '#ffffff') }),
  };

  // 5. Paper Background & Element Text Color Styles
  const paperBgVal = isCustomPaperBg && isValidColorOrGradient(customTheme?.paperBgColor)
    ? customTheme!.paperBgColor
    : (theme.pdf.pageBg ? rgbToHex(theme.pdf.pageBg[0], theme.pdf.pageBg[1], theme.pdf.pageBg[2]) : undefined);
  const paperPrimaryHex = extractPrimaryHex(paperBgVal);
  const isDarkPaper = paperPrimaryHex
    ? getLuminance(...hexToRgb(paperPrimaryHex)) < 0.45
    : (template === 'executive-navy' || template === 'indigo-tech');

  const isCustomReceiptText = Boolean(customTheme?.receiptTextColor && isValidColorOrGradient(customTheme.receiptTextColor));
  const isCustomMetaText = Boolean(customTheme?.metaTextColor && isValidColorOrGradient(customTheme.metaTextColor));
  const isCustomPaymentText = Boolean(customTheme?.paymentTextColor && isValidColorOrGradient(customTheme.paymentTextColor));
  const isCustomFooterText = Boolean(customTheme?.footerTextColor && isValidColorOrGradient(customTheme.footerTextColor));

  const receiptTextColorVal = isCustomReceiptText
    ? customTheme!.receiptTextColor
    : (isCustomPaperBg && paperPrimaryHex ? getContrastTextHex(paperPrimaryHex) : undefined);

  const metaTextColorVal = isCustomMetaText
    ? customTheme!.metaTextColor
    : (isCustomPaperBg && paperPrimaryHex ? (isDarkPaper ? 'rgba(255, 255, 255, 0.86)' : '#475569') : undefined);

  const paymentTextColorVal = isCustomPaymentText
    ? customTheme!.paymentTextColor
    : (isCustomPaperBg && paperPrimaryHex ? (isDarkPaper ? 'rgba(255, 255, 255, 0.92)' : '#334155') : undefined);

  const footerTextColorVal = isCustomFooterText
    ? customTheme!.footerTextColor
    : (isCustomPaperBg && paperPrimaryHex ? (isDarkPaper ? 'rgba(255, 255, 255, 0.85)' : '#475569') : undefined);

  const paperDividerColor =
    isCustomPaperBg && paperPrimaryHex
      ? (isDarkPaper ? 'rgba(255, 255, 255, 0.28)' : 'rgba(15, 23, 42, 0.14)')
      : undefined;

  const paperStyle: React.CSSProperties = {
    ...(paperBgVal ? formatBgStyle(paperBgVal) : {}),
    ...(receiptTextColorVal ? formatSolidTextStyle(receiptTextColorVal) : {}),
  };

  const bodyTextStyle: React.CSSProperties | undefined = receiptTextColorVal
    ? formatSolidTextStyle(receiptTextColorVal)
    : undefined;
  const metaTextStyle: React.CSSProperties | undefined = metaTextColorVal
    ? formatSolidTextStyle(metaTextColorVal)
    : undefined;
  const paymentTextStyle: React.CSSProperties | undefined = paymentTextColorVal
    ? formatSolidTextStyle(paymentTextColorVal)
    : undefined;
  const footerTextStyle: React.CSSProperties | undefined = footerTextColorVal
    ? formatSolidTextStyle(footerTextColorVal)
    : undefined;

  const suppStyleConfig: SupplementaryStyleConfig = {
    bodyStyle: bodyTextStyle,
    paymentStyle: paymentTextStyle,
    footerStyle: footerTextStyle,
    dividerColor: paperDividerColor,
    isDarkPaper,
  };

  // 6. Header Specific Element Styles
  const headerNameStyle: React.CSSProperties =
    customTheme?.headerNameColor && isValidColorOrGradient(customTheme.headerNameColor)
      ? formatTextStyle(customTheme.headerNameColor)
      : effectiveHeaderTextColor
        ? formatSolidTextStyle(effectiveHeaderTextColor)
        : {};

  const headerDescStyle: React.CSSProperties =
    customTheme?.headerDescColor && isValidColorOrGradient(customTheme.headerDescColor)
      ? formatTextStyle(customTheme.headerDescColor)
      : effectiveHeaderTextColor
        ? formatSolidTextStyle(effectiveHeaderTextColor)
        : {};

  const headerAddressStyle: React.CSSProperties =
    customTheme?.headerAddressColor && isValidColorOrGradient(customTheme.headerAddressColor)
      ? formatTextStyle(customTheme.headerAddressColor)
      : effectiveHeaderTextColor
        ? formatSolidTextStyle(effectiveHeaderTextColor)
        : {};

  // 6. Header Background Resolution for Contrast Checking
  let effectiveHeaderHex = '#ffffff';
  const customHeaderPrimary = isCustomHeader ? extractPrimaryHex(customTheme?.headerBgColor) : null;
  if (customHeaderPrimary) {
    effectiveHeaderHex = customHeaderPrimary;
  } else if (theme.pdf.headerBg) {
    effectiveHeaderHex = rgbToHex(theme.pdf.headerBg[0], theme.pdf.headerBg[1], theme.pdf.headerBg[2]);
  } else {
    switch (template) {
      case 'modern':
        effectiveHeaderHex = '#0f172a';
        break;
      case 'luxury':
        effectiveHeaderHex = '#090d16';
        break;
      case 'bold':
        effectiveHeaderHex = '#020617';
        break;
      case 'cyber':
        effectiveHeaderHex = '#030712';
        break;
      case 'vintage':
        effectiveHeaderHex = '#1c1917';
        break;
      case 'ocean-breeze':
        effectiveHeaderHex = '#083344';
        break;
      case 'retro-kraft':
        effectiveHeaderHex = '#f4ebd0';
        break;
      case 'thermal':
        effectiveHeaderHex = '#fbfaf5';
        break;
      default:
        effectiveHeaderHex = (isCustomPaperBg && paperPrimaryHex) ? paperPrimaryHex : '#ffffff';
        break;
    }
  }

  const hRgb = hexToRgb(effectiveHeaderHex);
  const headerLum = getLuminance(hRgb[0], hRgb[1], hRgb[2]);
  const isHeaderDark = headerLum < 0.45;

  // 7. RECEIPT Badge Background & Text Style (Prominently visible across all themes)
  let finalBadgeBg = '';
  let finalBadgeText = '';
  let finalBadgeBorder: string | undefined = undefined;

  // Priority A: Explicit badge background from customTheme
  const explicitBadgeBgHex = extractPrimaryHex(customTheme?.badgeBgColor);
  const explicitBadgeTextHex = extractPrimaryHex(customTheme?.badgeTextColor);
  if (explicitBadgeBgHex) {
    finalBadgeBg = explicitBadgeBgHex;
    finalBadgeText = explicitBadgeTextHex || getContrastTextHex(finalBadgeBg);
  } else {
    // Priority B: Theme resolved badge background (which already passed resolveEffectiveTheme contrast checks)
    const resolvedBadgeBg = theme.pdf.badgeBg ? rgbToHex(theme.pdf.badgeBg[0], theme.pdf.badgeBg[1], theme.pdf.badgeBg[2]) : null;

    // Check if custom accent provides sufficient contrast against header
    let candidate = extractPrimaryHex(customHex || undefined);
    if (candidate) {
      const cRgb = hexToRgb(candidate);
      const cLum = getLuminance(cRgb[0], cRgb[1], cRgb[2]);
      const lumDiff = Math.abs(cLum - headerLum);
      const colorDist = Math.abs(cRgb[0] - hRgb[0]) + Math.abs(cRgb[1] - hRgb[1]) + Math.abs(cRgb[2] - hRgb[2]);
      if (lumDiff < 0.25 || colorDist < 80) {
        candidate = null; // reject low-contrast candidate that would blend into header
      }
    }

    if (candidate) {
      finalBadgeBg = candidate;
      finalBadgeText = getContrastTextHex(finalBadgeBg);
    } else if (resolvedBadgeBg && isValidHex(resolvedBadgeBg)) {
      finalBadgeBg = normalizeHex(resolvedBadgeBg);
      finalBadgeText = theme.pdf.badgeText ? rgbToHex(theme.pdf.badgeText[0], theme.pdf.badgeText[1], theme.pdf.badgeText[2]) : getContrastTextHex(finalBadgeBg);
    } else {
      if (isHeaderDark) {
        finalBadgeBg = template === 'modern' ? '#10b981' : '#ffffff';
        finalBadgeText = template === 'modern' ? '#ffffff' : '#0f172a';
      } else {
        finalBadgeBg = '#0f172a';
        finalBadgeText = '#ffffff';
      }
    }
  }

  // Safety fallback for contrast:
  if (isValidHex(finalBadgeBg)) {
    const bRgb = hexToRgb(finalBadgeBg);
    const bLum = getLuminance(bRgb[0], bRgb[1], bRgb[2]);
    const lumDiff = Math.abs(bLum - headerLum);
    const colorDist = Math.abs(bRgb[0] - hRgb[0]) + Math.abs(bRgb[1] - hRgb[1]) + Math.abs(bRgb[2] - hRgb[2]);
    if (lumDiff < 0.22 || colorDist < 75) {
      if (isHeaderDark) {
        finalBadgeBg = template === 'modern' ? '#10b981' : '#ffffff';
        finalBadgeText = template === 'modern' ? '#ffffff' : '#0f172a';
      } else {
        finalBadgeBg = '#0f172a';
        finalBadgeText = '#ffffff';
      }
    }
  }

  if (isHeaderDark && !finalBadgeBorder) {
    finalBadgeBorder = '1px solid rgba(255, 255, 255, 0.35)';
  } else if (!isHeaderDark && !finalBadgeBorder) {
    finalBadgeBorder = '1px solid rgba(0, 0, 0, 0.12)';
  }

  const receiptBadgeStyle: React.CSSProperties = {
    backgroundColor: finalBadgeBg,
    color: finalBadgeText,
    border: finalBadgeBorder,
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.15)',
  };

  /* -------------------------------------------------------------------------- */
  /* 1. CLASSIC STANDARD (Timeless Serif, Double Rules, Signature Line)         */
  /* -------------------------------------------------------------------------- */
  if (template === 'classic') {
    return (
      <div className={`w-full bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-7 border border-slate-300 dark:border-slate-700 shadow-sm ${theme.fontFamily} text-slate-900 dark:text-slate-100`} style={paperStyle}>
        <div>
          <div className={`pb-3 mb-3 border-b-2 border-slate-900 dark:border-slate-100 ${isCustomHeader ? 'p-3.5 rounded-xl shadow-xs' : ''}`} style={headerStyle}>
            <div className="text-center pb-1">
              <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-0.5 rounded-full font-serif inline-block shadow-xs" style={receiptBadgeStyle}>
                {effectiveBadgeText}
              </span>
            </div>
            <div className="relative flex items-center justify-center min-h-[44px]">
              {logo && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2">
                  <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-md border border-slate-200 dark:border-slate-700 bg-white p-0.5" />
                </div>
              )}
              <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
                {cleanStoreName && (
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight uppercase break-words leading-tight text-center" style={headerNameStyle}>{cleanStoreName}</h2>
                )}
                {businessDescription && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 italic font-sans mt-0.5 text-center" style={headerDescStyle}>
                    {businessDescription}
                  </p>
                )}
                {[address, phone, email].filter(Boolean).length > 0 && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-sans mt-0.5 text-center" style={headerAddressStyle}>
                    {[address, phone, email].filter(Boolean).join(' • ')}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-between items-start text-xs font-sans text-slate-600 dark:text-slate-400 mb-3" style={metaTextStyle}>
            <div>
              <div className={metaTextStyle ? 'font-bold' : 'font-bold text-slate-900 dark:text-white'}>
                {isQuotation ? 'QUOTATION TO:' : isInvoice ? 'INVOICE TO:' : 'RECEIVED WITH THANKS FROM:'} {customerName || (isQuotation || isInvoice ? 'Valued Client' : 'General Customer')}
              </div>
              {customerPhone && <div className={metaTextStyle ? 'text-[11px]' : 'text-[11px] text-slate-500'}>Phone: {customerPhone}</div>}
              {customerEmail && <div className={metaTextStyle ? 'text-[11px]' : 'text-[11px] text-slate-500'}>Email: {customerEmail}</div>}
              {customerAddress && <div className={metaTextStyle ? 'text-[11px]' : 'text-[11px] text-slate-500'}>Address: {customerAddress}</div>}
              {servedBy && <div className={metaTextStyle ? 'text-[11px] font-semibold mt-0.5' : 'text-[11px] text-slate-700 dark:text-slate-300 font-semibold mt-0.5'}>Served by: {servedBy}</div>}
            </div>
            <span className="font-mono font-bold whitespace-nowrap" style={isCustomMetaText ? metaTextStyle : undefined}>
              {isQuotation ? 'Quotation No.' : isInvoice ? 'Invoice No.' : 'No.'} {receiptNumber}
            </span>
          </div>

          <div
            className="font-sans text-xs border-t border-b border-slate-300 dark:border-slate-700 py-2.5 space-y-2"
            style={{
              ...(bodyTextStyle || {}),
              ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
            }}
          >
            <div
              className="flex justify-between font-bold text-slate-500 uppercase text-[10px] pb-1 border-b border-slate-200 dark:border-slate-800"
              style={{
                ...(metaTextStyle || {}),
                ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
              }}
            >
              <span>{isQuotation || isInvoice ? 'Item Description' : 'Paid For'}</span>
              <span className="text-center">Qty × Price</span>
              <span>Amount</span>
            </div>
            {items.map((item) => (
              <div key={item.id} className="flex justify-between items-center py-0.5" style={bodyTextStyle}>
                <span className="font-medium">{item.name}</span>
                <span className={bodyTextStyle ? 'text-[11px] opacity-85' : 'text-slate-500 text-[11px]'}>{item.quantity}{item.unitName ? ` ${item.unitName}` : ''} × {formatCurrency(item.unitPrice, currency)}</span>
                <span className="font-bold">{formatCurrency(item.subtotal, currency)}</span>
              </div>
            ))}
          </div>

          <div className="pt-3 font-sans space-y-1.5 text-right text-xs">
            <div className="flex justify-between text-slate-500" style={bodyTextStyle}>
              <span>Subtotal:</span>
              <span>{formatCurrency(subtotal, currency)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-rose-600 font-medium">
                <span>Discount:</span>
                <span>-{formatCurrency(discountAmount, currency)}</span>
              </div>
            )}
            <div
              className="flex justify-between text-sm sm:text-base font-bold border-b-4 border-double border-slate-900 dark:border-slate-100 py-1.5"
              style={(totalStyle.background || totalStyle.backgroundColor) ? { ...totalStyle, paddingLeft: '12px', paddingRight: '12px', borderRadius: '8px' } : undefined}
            >
              <span>GRAND TOTAL:</span>
              <span className="font-mono">{formatCurrency(total, currency)}</span>
            </div>
            <div className="flex justify-between text-slate-500 pt-0.5" style={paymentTextStyle}>
              <span>{isBillStyle ? 'Amount Paid:' : `Amount Paid (${paymentMethod || 'Cash'}):`}</span>
              <span>{formatCurrency(amountPaid, currency)}</span>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-2">
          {renderSupplementaryInfo(amountInWords, notes, balance, currency, nonReturnable, nonRefundable, isInvoice, undefined, signature, suppStyleConfig)}
          {customFooter && (
            <div className="mt-2 text-center text-[10px] text-slate-500" style={footerTextStyle}>
              {customFooter}
            </div>
          )}
          <div className="mt-3 pt-2 flex flex-col items-center justify-center">
            <ReceiptQrCodeSection data={data} size={46} textStyle={footerTextStyle} />
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 2. MINIMAL CLEAN (Airy Scandinavian, Hairline Dividers, Refined Margins)   */
  /* -------------------------------------------------------------------------- */
  if (template === 'minimal') {
    return (
      <div className={`w-full bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-xs ${theme.fontFamily} text-slate-900 dark:text-slate-100`} style={paperStyle}>
        <div className={`pb-4 border-b border-slate-100 dark:border-slate-800 ${isCustomHeader ? 'p-3.5 rounded-xl shadow-xs' : ''}`} style={headerStyle}>
          <div className="text-center pb-1">
            <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-0.5 rounded-full font-sans inline-block shadow-xs" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-md border border-slate-200 dark:border-slate-800 bg-white p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
              {cleanStoreName && (
                <h3 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white break-words leading-tight text-center" style={headerNameStyle}>
                  {cleanStoreName}
                </h3>
              )}
              {businessDescription && (
                <p className="text-xs text-slate-500 dark:text-slate-400 italic mt-0.5 text-center" style={headerDescStyle}>{businessDescription}</p>
              )}
              {address && (
                <p className="text-xs text-slate-400 mt-0.5 text-center" style={headerAddressStyle}>{address}</p>
              )}
              <div className="text-xs font-mono text-slate-400 mt-1 text-center" style={isCustomMetaText ? metaTextStyle : undefined}>#{receiptNumber}</div>
            </div>
          </div>
        </div>

        {(customerName || customerPhone || customerEmail || servedBy) && (
          <div
            className="py-2.5 text-xs text-slate-500 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center gap-2 flex-wrap"
            style={{
              ...(metaTextStyle || {}),
              ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
            }}
          >
            <div>
              <span>Client: <strong className={metaTextStyle ? 'font-bold' : 'text-slate-700 dark:text-slate-300'}>{customerName || 'General Customer'}</strong>{[customerPhone, customerEmail].filter(Boolean).length > 0 ? ` (${[customerPhone, customerEmail].filter(Boolean).join(' • ')})` : ''}</span>
              {servedBy && (
                <div className="text-[11px] mt-0.5">
                  Served by: <strong className={metaTextStyle ? 'font-bold' : 'text-slate-700 dark:text-slate-300'}>{servedBy}</strong>
                </div>
              )}
            </div>
            <span>{formattedDate}</span>
          </div>
        )}

        <div className="py-4 space-y-2.5 text-xs" style={bodyTextStyle}>
          {items.map((item) => (
            <div key={item.id} className="flex justify-between items-baseline">
              <div>
                <span className={bodyTextStyle ? 'font-medium' : 'text-slate-800 dark:text-slate-200 font-medium'}>{item.name}</span>
                <span className={bodyTextStyle ? 'ml-2 text-[11px] opacity-80' : 'text-slate-400 ml-2 text-[11px]'}>× {item.quantity}{item.unitName ? ` ${item.unitName}` : ''}</span>
              </div>
              <span className={bodyTextStyle ? 'font-semibold font-mono' : 'font-semibold text-slate-900 dark:text-white font-mono'}>
                {formatCurrency(item.subtotal, currency)}
              </span>
            </div>
          ))}
        </div>

        <div
          className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs"
          style={paperDividerColor ? { borderColor: paperDividerColor } : undefined}
        >
          <div className="flex justify-between text-slate-400" style={bodyTextStyle}>
            <span>Subtotal</span>
            <span>{formatCurrency(subtotal, currency)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="flex justify-between text-rose-500">
              <span>Discount</span>
              <span>-{formatCurrency(discountAmount, currency)}</span>
            </div>
          )}
          <div
            className="flex justify-between items-baseline pt-2 border-t border-slate-100 dark:border-slate-800"
            style={(totalStyle.background || totalStyle.backgroundColor) ? { ...totalStyle, padding: '8px 12px', borderRadius: '12px' } : (paperDividerColor ? { borderColor: paperDividerColor } : undefined)}
          >
            <span className="text-xs uppercase tracking-wider text-slate-400 font-medium" style={(totalStyle.background || totalStyle.backgroundColor) ? { color: 'inherit' } : undefined}>Total</span>
            <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-mono" style={(totalStyle.background || totalStyle.backgroundColor) ? { color: 'inherit' } : undefined}>
              {formatCurrency(total, currency)}
            </span>
          </div>
          <div className="flex justify-between text-[11px] text-slate-400 pt-1" style={paymentTextStyle}>
            <span>{isBillStyle ? `Amount Paid: ${formatCurrency(amountPaid, currency)}` : `Paid via ${paymentMethod || 'Cash'}`}</span>
            <span>Balance: {formatCurrency(Math.max(0, total - amountPaid), currency)}</span>
          </div>
        </div>

        {renderSupplementaryInfo(amountInWords, notes, balance, currency, nonReturnable, nonRefundable, isInvoice, undefined, signature, suppStyleConfig)}
        {customFooter && (
          <div className="text-center text-xs text-slate-400 mt-2" style={footerTextStyle}>
            {customFooter}
          </div>
        )}
        <div className="mt-3 flex flex-col items-center justify-center">
          <ReceiptQrCodeSection data={data} size={44} textStyle={footerTextStyle} />
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 3. BUSINESS & TAX (Official Tax Invoice, TIN, VAT, Stamp & Signature Box)  */
  /* -------------------------------------------------------------------------- */
  if (template === 'business') {
    return (
      <div className={`w-full bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-7 border border-slate-300 dark:border-slate-700 shadow-sm ${theme.fontFamily} text-slate-900 dark:text-slate-100`} style={paperStyle}>
        <div className={`pb-3 border-b border-slate-200 dark:border-slate-700 ${isCustomHeader ? 'p-3.5 rounded-xl shadow-xs' : ''}`} style={headerStyle}>
          <div className="text-center pb-1">
            <span className="text-[9px] font-bold px-3 py-0.5 rounded-sm uppercase tracking-widest shadow-xs inline-block" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-md border border-slate-200 dark:border-slate-700 bg-white p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
              {cleanStoreName && (
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5 break-words leading-tight text-center" style={headerNameStyle}>{cleanStoreName}</h3>
              )}
              {businessDescription && (
                <p className="text-xs text-slate-600 dark:text-slate-300 italic mt-0.5 text-center" style={headerDescStyle}>{businessDescription}</p>
              )}
              {taxNumber && (
                <div className="text-xs font-mono text-slate-500 mt-0.5 text-center">
                  TIN: {taxNumber} • VAT REGISTERED
                </div>
              )}
              {address && <p className="text-[11px] text-slate-500 text-center" style={headerAddressStyle}>{address}</p>}
              <div className="text-xs font-mono text-slate-500 mt-0.5 text-center font-bold" style={isCustomMetaText ? metaTextStyle : undefined}>
                {isQuotation ? 'QUOTATION NO:' : isInvoice ? 'INVOICE NO:' : 'RECEIPT NO:'} {receiptNumber} • {formattedDate}
              </div>
            </div>
          </div>
        </div>

        <div className="my-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs">
          <span className="font-bold block text-slate-800 dark:text-slate-200">
            {isQuotation ? 'QUOTATION TO:' : isInvoice ? 'INVOICE TO:' : 'RECEIVED WITH THANKS FROM:'} {customerName || (isQuotation || isInvoice ? 'Client' : 'Walk-in Client')}
          </span>
          {customerPhone && <span className="text-slate-500 text-[11px] block">Tel: {customerPhone}</span>}
          {customerEmail && <span className="text-slate-500 text-[11px] block">Email: {customerEmail}</span>}
          {customerAddress && <span className="text-slate-500 text-[11px] block">Address: {customerAddress}</span>}
          {servedBy && <span className="text-slate-700 dark:text-slate-300 text-[11px] font-semibold block mt-0.5">Served by: {servedBy}</span>}
        </div>

        <div
          className="text-xs space-y-1.5 py-2 border-b border-slate-200 dark:border-slate-700"
          style={{
            ...(bodyTextStyle || {}),
            ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
          }}
        >
          <div className="flex justify-between font-bold text-slate-500 text-[10px] uppercase pb-1" style={metaTextStyle}>
            <span>{isQuotation || isInvoice ? 'Item Description' : 'Paid For'}</span>
            <span>Amount</span>
          </div>
          {items.map((item) => (
            <div key={item.id} className="flex justify-between" style={bodyTextStyle}>
              <span>{item.name} × {item.quantity}{item.unitName ? ` ${item.unitName}` : ''}</span>
              <span className="font-medium font-mono">{formatCurrency(item.subtotal, currency)}</span>
            </div>
          ))}
        </div>

        <div className={`pt-3 ${signature && signature.trim() !== '' ? 'grid grid-cols-2 gap-3 items-center' : 'flex justify-end'} text-xs`}>
          {signature && signature.trim() !== '' && (
            <div className="w-full min-h-14 rounded-md border-2 border-dashed border-amber-600/40 dark:border-amber-400/40 flex flex-col items-center justify-center p-1.5 text-center bg-amber-50/40 dark:bg-amber-950/20">
              <div className="flex flex-col items-center py-0.5">
                <img src={signature} alt="Authorized Signature" className="max-h-8 w-auto max-w-[110px] object-contain mb-0.5" />
                <span className="text-[7px] text-amber-700 dark:text-amber-400 font-bold uppercase tracking-wider">
                  OFFICIAL STAMP & SIGN
                </span>
              </div>
            </div>
          )}

          <div className="space-y-1 text-right">
            <div className="text-slate-500 text-[11px]" style={bodyTextStyle}>Subtotal: {formatCurrency(subtotal, currency)}</div>
            <div className="text-slate-500 text-[11px]" style={bodyTextStyle}>VAT (18% Incl.): {formatCurrency(Math.round(total * 0.1525), currency)}</div>
            <div
              className="text-sm font-bold text-slate-900 dark:text-white pt-1 border-t border-slate-200 dark:border-slate-700 font-mono"
              style={(isCustomTotalBg || isCustomTotalText) ? { ...totalStyle, padding: '6px 10px', borderRadius: '8px' } : undefined}
            >
              TOTAL: {formatCurrency(total, currency)}
            </div>
          </div>
        </div>

        {renderSupplementaryInfo(amountInWords, notes, balance, currency, nonReturnable, nonRefundable, isInvoice, undefined, undefined, suppStyleConfig)}
        <div
          className="mt-3 text-center text-[10px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800"
          style={{
            ...(footerTextStyle || {}),
            ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
          }}
        >
          {customFooter || 'Thank you for your business. Valid tax invoice.'}
        </div>
        <div className="mt-3 flex flex-col items-center justify-center">
          <ReceiptQrCodeSection data={data} size={44} textStyle={footerTextStyle} />
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 4. COMPACT THERMAL (Authentic 80mm POS Slip, Serrated Cuts, Monospace)     */
  /* -------------------------------------------------------------------------- */
  if (template === 'compact') {
    return (
      <div className="w-full bg-[#fbfaf5] dark:bg-slate-950 rounded-2xl p-4 sm:p-5 border border-slate-300 dark:border-slate-700 shadow-sm font-mono text-slate-900 dark:text-slate-200 text-xs relative overflow-hidden" style={paperStyle}>
        <div className={`pb-2 border-b border-dashed border-slate-300 dark:border-slate-700 ${isCustomHeader ? 'p-2.5 rounded-xl mb-2' : ''}`} style={headerStyle}>
          <div className="text-center mb-1">
            <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-0.5 rounded-sm inline-block shadow-xs" style={receiptBadgeStyle}>
              *** {effectiveBadgeText} ***
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[36px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-10 w-auto max-w-[80px] sm:max-w-[95px] object-contain rounded-sm border border-slate-300 dark:border-slate-700 bg-white p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-12 sm:px-14' : 'px-1'}`}>
              {cleanStoreName && (
                <h3 className="text-sm font-bold uppercase tracking-tight break-words leading-tight text-center" style={headerNameStyle}>*** {cleanStoreName} ***</h3>
              )}
              {businessDescription && (
                <p className="text-[10px] text-slate-600 dark:text-slate-300 font-sans italic my-0.5 text-center" style={headerDescStyle}>
                  {businessDescription}
                </p>
              )}
              {[address, phone].filter(Boolean).length > 0 && (
                <p className="text-[10px] text-slate-500 dark:text-slate-400 text-center" style={headerAddressStyle}>
                  {[address, phone ? `Tel ${phone}` : ''].filter(Boolean).join(' • ')}
                </p>
              )}
              <div className="text-[10px] text-slate-500 pt-0.5 text-center" style={isCustomMetaText ? metaTextStyle : undefined}>
                RC# {receiptNumber} • {formattedDate}
              </div>
              {servedBy && (
                <div className="text-[10px] font-bold text-slate-700 dark:text-slate-300 pt-0.5 text-center uppercase" style={isCustomMetaText ? metaTextStyle : undefined}>
                  SERVED BY: {servedBy}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-1.5 py-2 text-[11px]" style={bodyTextStyle}>
          {items.map((item) => (
            <div key={item.id} className="flex justify-between">
              <span>{item.quantity}{item.unitName ? ` ${item.unitName.toUpperCase()}` : 'X'} {item.name.toUpperCase()}</span>
              <span className="font-bold">{formatCurrency(item.subtotal, currency)}</span>
            </div>
          ))}
        </div>

        <div className="text-center text-[9px] tracking-widest text-slate-400 select-none" style={footerTextStyle}>
          ---------------------------------------------
        </div>

        <div className="space-y-1 py-2 text-xs">
          <div
            className="flex justify-between text-sm font-black"
            style={(isCustomTotalBg || isCustomTotalText) ? { ...totalStyle, padding: '6px 8px', borderRadius: '6px' } : undefined}
          >
            <span>TOTAL:</span>
            <span>{formatCurrency(total, currency)}</span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-400 text-[11px]" style={paymentTextStyle}>
            <span>AMOUNT PAID:</span>
            <span>{formatCurrency(amountPaid, currency)}</span>
          </div>
          <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400 text-[11px]" style={paymentTextStyle}>
            <span>CHANGE:</span>
            <span>{formatCurrency(Math.max(0, amountPaid - total), currency)}</span>
          </div>
        </div>

        {renderSupplementaryInfo(amountInWords, notes, balance, currency, nonReturnable, nonRefundable, isInvoice, undefined, undefined, suppStyleConfig)}
        {signature && (
          <div className="text-center pt-2 flex flex-col items-center">
            <img src={signature} alt="Authorized Signature" className="max-h-8 w-auto max-w-[100px] object-contain mb-0.5" />
            <div className="w-20 border-b border-dashed border-slate-400" style={paperDividerColor ? { borderColor: paperDividerColor } : undefined} />
            <span className="text-[8px] text-slate-400 mt-0.5" style={footerTextStyle}>Authorized Sign</span>
          </div>
        )}
        <div
          className="text-center pt-2 text-[10px] text-slate-500 space-y-0.5 border-t border-dashed border-slate-300 dark:border-slate-700"
          style={{
            ...(footerTextStyle || {}),
            ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
          }}
        >
          <p className="font-bold">*** THANK YOU FOR VISITING ***</p>
          <p>{customFooter || 'PLEASE KEEP THIS SLIP'}</p>
        </div>
        <div className="pt-2.5 flex flex-col items-center justify-center">
          <ReceiptQrCodeSection data={data} size={42} textStyle={footerTextStyle} />
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 5. EXECUTIVE NAVY & GOLD (Dual Gold Filigree Borders, Formal Crest)        */
  /* -------------------------------------------------------------------------- */
  if (template === 'executive-navy') {
    return (
      <div className="w-full rounded-2xl p-1 bg-gradient-to-b from-amber-500/40 via-amber-600/20 to-amber-500/40 shadow-lg">
        <div className={`w-full bg-slate-950 rounded-[14px] p-5 sm:p-7 border border-amber-500/40 ${theme.fontFamily} text-slate-100`} style={paperStyle}>
          {/* Ornate Header with Crest */}
          <div className={`pb-4 border-b border-amber-500/30 ${isCustomHeader ? 'p-3.5 rounded-xl mb-2' : ''}`} style={headerStyle}>
            <div className="text-center mb-1">
              <span className="text-[10px] font-bold tracking-widest uppercase px-3 py-0.5 rounded-full inline-block font-sans shadow-xs" style={receiptBadgeStyle}>
                {effectiveBadgeText}
              </span>
            </div>
            <div className="relative flex items-center justify-center min-h-[46px]">
              {logo ? (
                <div className="absolute left-0 top-1/2 -translate-y-1/2">
                  <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[80px] sm:max-w-[100px] object-contain rounded-lg border border-amber-500/40 bg-slate-900 p-0.5" />
                </div>
              ) : (
                <div className="absolute left-0 top-1/2 -translate-y-1/2">
                  <div className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-amber-400/50 bg-amber-400/10 text-amber-300 shadow-xs">
                    <Award className="w-3.5 h-3.5" />
                  </div>
                </div>
              )}
              <div className={`text-center ${logo ? 'px-12 sm:px-14' : 'px-8 sm:px-10'}`}>
                {cleanStoreName && (
                  <h2 className="text-base sm:text-lg font-bold tracking-wider text-amber-300 uppercase break-words leading-tight text-center" style={headerNameStyle}>
                    {cleanStoreName}
                  </h2>
                )}
                {businessDescription && (
                  <p className="text-[10px] font-sans tracking-widest text-slate-400 uppercase mt-0.5 text-center" style={headerDescStyle}>
                    {businessDescription}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 2-Column Corporate Dossier */}
          <div className="grid grid-cols-2 gap-3 my-3 p-3 rounded-xl bg-blue-950/40 border border-amber-500/20 text-xs font-sans">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-amber-300 font-bold block">
                ISSUED TO
              </span>
              <span className="font-bold text-white block mt-0.5">{customerName || 'Corporate Client'}</span>
              <span className="text-[11px] text-slate-400 block">{[customerPhone, customerEmail].filter(Boolean).join(' • ') || 'Verified Walk-in'}</span>
              {servedBy && (
                <span className="text-[11px] text-amber-200 font-semibold block mt-0.5">Served by: {servedBy}</span>
              )}
            </div>
            <div className="text-right" style={isCustomMetaText ? metaTextStyle : undefined}>
              <span className="text-[10px] uppercase tracking-wider text-amber-300 font-bold block" style={isCustomMetaText ? metaTextStyle : undefined}>
                RECORD ID
              </span>
              <span className="font-mono font-bold text-white block mt-0.5" style={isCustomMetaText ? metaTextStyle : undefined}>{receiptNumber}</span>
              <span className="text-[11px] text-slate-400" style={isCustomMetaText ? metaTextStyle : undefined}>{formattedDate}</span>
            </div>
          </div>

          {/* Alternating Row Ledger */}
          <div className="text-xs font-sans py-2 space-y-1" style={isCustomReceiptText ? bodyTextStyle : undefined}>
            <div className="flex justify-between font-bold text-amber-300/80 text-[10px] uppercase pb-1.5 border-b border-slate-800" style={isCustomMetaText ? metaTextStyle : undefined}>
              <span>Item Particulars</span>
              <span>Amount</span>
            </div>
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={`flex justify-between items-center p-2 rounded-lg ${
                  idx % 2 === 0 ? 'bg-blue-900/20' : 'bg-transparent'
                }`}
                style={isCustomReceiptText ? bodyTextStyle : undefined}
              >
                <span>{item.quantity}{item.unitName ? ` ${item.unitName}` : ''} × {item.name}</span>
                <span className="font-mono font-bold text-amber-200" style={isCustomReceiptText ? bodyTextStyle : undefined}>
                  {formatCurrency(item.subtotal, currency)}
                </span>
              </div>
            ))}
          </div>

          {/* Double Gold Ruled Total Banner */}
          <div className="mt-3 pt-3 border-t-2 border-amber-500/40 font-sans space-y-2">
            <div className="flex justify-between text-xs text-slate-400" style={isCustomReceiptText ? bodyTextStyle : undefined}>
              <span>Subtotal:</span>
              <span>{formatCurrency(subtotal, currency)}</span>
            </div>
            <div className="flex justify-between items-center p-3 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 text-slate-950 shadow-md" style={(totalStyle.background || totalStyle.backgroundColor) ? totalStyle : undefined}>
              <span className="font-bold text-xs uppercase tracking-wider">TOTAL SETTLED</span>
              <span className="text-base sm:text-lg font-black font-mono">
                {formatCurrency(total, currency)}
              </span>
            </div>
          </div>

          {/* Digital Wax Seal & Verification */}
          <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[10px] text-slate-400 font-sans" style={isCustomPaymentText ? paymentTextStyle : (isCustomFooterText ? footerTextStyle : undefined)}>
            <div className="flex items-center gap-1.5 text-amber-400/90" style={isCustomFooterText ? footerTextStyle : undefined}>
              <ShieldCheck className="w-4 h-4" />
              <span>Cryptographically Verified Transaction</span>
            </div>
            {!isBillStyle && paymentMethod ? (
              <span className="uppercase tracking-wider" style={isCustomPaymentText ? paymentTextStyle : undefined}>{paymentMethod}</span>
            ) : null}
          </div>
          <div className="mt-3 pt-2 flex flex-col items-center justify-center">
            <ReceiptQrCodeSection data={data} darkBg={true} size={44} textStyle={footerTextStyle} />
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 6. EMERALD LUXE (Asymmetric Left Eco-Spine, Rounded Bubble Item Chips)      */
  /* -------------------------------------------------------------------------- */
  if (template === 'emerald-mint') {
    return (
      <div className={`w-full bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm flex ${theme.fontFamily} text-slate-900 dark:text-slate-100`} style={paperStyle}>
        {/* Left Spine */}
        <div className="w-3.5 sm:w-4 shrink-0" style={{ background: effectiveAccent }} />

        <div className="p-4 sm:p-6 flex-1 space-y-3">
          {/* Header */}
          <div className={`border-b border-slate-200 dark:border-slate-800 pb-3 ${isCustomHeader ? 'p-3.5 rounded-xl shadow-xs' : ''}`} style={headerStyle}>
            <div className="flex items-center justify-center mb-1">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase px-3 py-0.5 rounded-full shadow-xs" style={receiptBadgeStyle}>
                <Leaf className="w-3.5 h-3.5" />
                <span>{effectiveBadgeText}</span>
              </span>
            </div>
            <div className="relative flex items-center justify-center min-h-[44px]">
              {logo && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2">
                  <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-white p-0.5" />
                </div>
              )}
              <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
                {cleanStoreName && (
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white break-words leading-tight text-center" style={headerNameStyle}>
                    {cleanStoreName}
                  </h3>
                )}
                {businessDescription && (
                  <p className="text-xs text-slate-500 mt-0.5 text-center" style={headerDescStyle}>{businessDescription}</p>
                )}
                {address && (
                  <p className="text-xs text-slate-500 mt-0.5 text-center" style={headerDescStyle}>{address}</p>
                )}
                <div className="mt-1 flex justify-center">
                  <span className="px-2 py-0.5 rounded-full font-bold text-[10px] border" style={{ background: `${effectiveAccentHex}20`, color: isCustomMetaText ? metaTextStyle?.color : effectiveAccentHex, borderColor: `${effectiveAccentHex}40` }}>
                    #{receiptNumber}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Rounded Item Bubble Cards */}
          <div className="space-y-1.5 pt-1">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full font-bold text-[10px] flex items-center justify-center shrink-0" style={accentBadgeStyle}>
                    {item.quantity}{item.unitName ? ` ${item.unitName}` : ''}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200" style={isCustomReceiptText ? bodyTextStyle : undefined}>{item.name}</span>
                </div>
                <span className="font-bold font-mono" style={isCustomReceiptText ? bodyTextStyle : accentTextStyle}>
                  {formatCurrency(item.subtotal, currency)}
                </span>
              </div>
            ))}
          </div>

          {/* Floating Pill Total Bar */}
          <div className="mt-3 p-3 rounded-2xl flex justify-between items-center shadow-md text-white" style={totalStyle}>
            <span className="font-bold text-xs uppercase tracking-wider">TOTAL AMOUNT</span>
            <span className="text-base sm:text-lg font-black font-mono">
              {formatCurrency(total, currency)}
            </span>
          </div>
          <div className="flex justify-between text-[11px] text-slate-400 mt-2 px-1" style={paymentTextStyle}>
            <span>
              {isBillStyle ? (isQuotation ? 'Quotation' : 'Invoice') : `Method: ${paymentMethod || 'Cash'}`}
              {servedBy ? ` • Served by: ${servedBy}` : ''}
            </span>
            <span style={footerTextStyle}>Thank you for preserving nature!</span>
          </div>
          <div className="pt-2.5 flex flex-col items-center justify-center">
            <ReceiptQrCodeSection data={data} size={42} textStyle={footerTextStyle} />
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 7. CRIMSON & ONYX (Industrial Heavy-Grid Retail Block, Offset Drop Shadow) */
  /* -------------------------------------------------------------------------- */
  if (template === 'crimson-bold') {
    return (
      <div className={`w-full bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border-2 border-slate-950 dark:border-rose-900 shadow-[4px_4px_0px_0px_rgba(159,18,57,1)] ${theme.fontFamily} text-slate-900 dark:text-slate-100`} style={paperStyle}>
        {/* Top Diagonal Stripe Banner */}
        <div className="h-2 w-full bg-[repeating-linear-gradient(45deg,#881337,#881337_10px,#0f172a_10px,#0f172a_20px)]" />

        <div className="bg-slate-950 text-white p-4 sm:p-5" style={headerStyle}>
          <div className="text-center mb-1">
            <span className="text-[10px] font-black uppercase tracking-widest px-3 py-0.5 rounded-full inline-block shadow-xs" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-md border border-rose-900 bg-white p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
              {cleanStoreName && (
                <h3 className="text-base sm:text-lg font-black uppercase tracking-tight break-words leading-tight text-center" style={headerNameStyle}>{cleanStoreName}</h3>
              )}
              {businessDescription && (
                <p className="text-xs text-rose-200/80 italic mt-0.5 text-center">{businessDescription}</p>
              )}
            </div>
          </div>
        </div>

        {/* Heavy Boxed Grid Table */}
        <div className="p-4 sm:p-5 space-y-3">
          <div
            className="flex justify-between items-center gap-2 flex-wrap text-xs font-bold text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 pb-2"
            style={{
              ...(metaTextStyle || {}),
              ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
            }}
          >
            <span>{isQuotation ? 'QUOTATION' : isInvoice ? 'INVOICE' : 'RECEIPT'}: #{receiptNumber}</span>
            {servedBy && <span className="text-[11px] font-bold">Served by: {servedBy}</span>}
            <span>{formattedDate}</span>
          </div>

          <div
            className="border-2 border-slate-900 dark:border-slate-700 rounded-lg overflow-hidden text-xs"
            style={paperDividerColor ? { borderColor: paperDividerColor } : undefined}
          >
            <div className="bg-slate-100 dark:bg-slate-800 font-black p-2 border-b-2 border-slate-900 dark:border-slate-700 flex justify-between uppercase text-[10px] text-slate-900 dark:text-slate-100">
              <span>ITEM DETAILS</span>
              <span>SUBTOTAL</span>
            </div>
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={`p-2.5 flex justify-between items-center ${
                  idx > 0 ? 'border-t border-slate-300 dark:border-slate-700' : ''
                }`}
                style={{
                  ...(bodyTextStyle || {}),
                  ...(idx > 0 && paperDividerColor ? { borderColor: paperDividerColor } : {}),
                }}
              >
                <div>
                  <span className="font-bold">{item.name}</span>
                  <span className={isDarkPaper ? 'text-rose-300 font-bold ml-2' : 'text-rose-600 font-bold ml-2'}>[{item.quantity} {item.unitName ? item.unitName.toUpperCase() : 'UNIT'}]</span>
                </div>
                <span className="font-mono font-black">{formatCurrency(item.subtotal, currency)}</span>
              </div>
            ))}
          </div>

          {/* Heavy Block Total */}
          <div className="p-3 bg-rose-600 text-white rounded-lg border-2 border-slate-950 flex justify-between items-center shadow-[2px_2px_0px_0px_#000]" style={(totalStyle.background || totalStyle.backgroundColor) ? totalStyle : undefined}>
            <span className="font-black text-xs uppercase tracking-wider">GRAND TOTAL:</span>
            <span className="text-base sm:text-lg font-black font-mono">
              {formatCurrency(total, currency)}
            </span>
          </div>

          {renderSupplementaryInfo(amountInWords, notes, balance, currency, nonReturnable, nonRefundable, isInvoice, undefined, undefined, suppStyleConfig)}
          <div className="text-center text-[10px] font-bold text-slate-400 uppercase pt-2" style={footerTextStyle}>
            {customFooter || 'ORIGINAL CUSTOMER TAX RECEIPT • RETAIN FOR WARRANTY'}
          </div>
          <div className="pt-2.5 flex flex-col items-center justify-center">
            <ReceiptQrCodeSection data={data} darkBg={true} size={42} textStyle={footerTextStyle} />
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 8. INDIGO TECH (Cyber Digital Slip, QR Matrix, Metadata Badges)            */
  /* -------------------------------------------------------------------------- */
  if (template === 'indigo-tech') {
    return (
      <div className={`w-full bg-slate-950 rounded-2xl p-5 sm:p-6 border border-indigo-500/40 shadow-xl ${theme.fontFamily} text-slate-100 text-xs`} style={paperStyle}>
        {/* Top Cyber Tech Banner */}
        <div className="pb-3 border-b border-indigo-500/30" style={headerStyle}>
          <div className="text-center mb-1">
            <span className="text-[9px] tracking-widest uppercase font-bold px-3 py-0.5 rounded-full inline-block shadow-xs" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-lg border border-indigo-500/40 bg-slate-900 p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
              {cleanStoreName && (
                <h3 className="text-base font-bold text-white tracking-wide font-sans break-words leading-tight text-center" style={headerNameStyle}>
                  {cleanStoreName}
                </h3>
              )}
              {businessDescription && (
                <p className="text-xs text-indigo-200/80 italic mt-0.5 text-center">{businessDescription}</p>
              )}
              <div className="text-[10px] text-slate-400 mt-0.5 font-mono text-center" style={isCustomMetaText ? metaTextStyle : undefined}>
                TX_HASH: 0x8F2A...{receiptNumber.slice(-4)}
              </div>
              {servedBy && (
                <div className="text-[10px] text-cyan-300 font-semibold mt-0.5 text-center" style={isCustomMetaText ? metaTextStyle : undefined}>
                  Served by: {servedBy}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3-Column Metrics Bar */}
        <div className="grid grid-cols-3 gap-1.5 my-3 p-2 rounded-xl bg-indigo-950/60 border border-indigo-500/20 text-center text-[10px]">
          <div>
            <span className="text-slate-400 block text-[8px]">ITEMS</span>
            <span className="font-bold text-cyan-300">{items.length} Units</span>
          </div>
          <div className="border-x border-indigo-500/20">
            <span className="text-slate-400 block text-[8px]">VERIFICATION</span>
            <span className="font-bold text-emerald-400">100% VALID</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[8px]">{isBillStyle ? 'STATUS' : 'GATEWAY'}</span>
            <span className="font-bold text-white" style={isCustomPaymentText ? paymentTextStyle : undefined}>
              {isQuotation
                ? 'QUOTED'
                : isInvoice
                  ? (paymentStatus ? paymentStatus.toUpperCase() : 'DUE')
                  : (paymentMethod || 'Cash')}
            </span>
          </div>
        </div>

        {/* Tech Item Rows with Chips */}
        <div className="space-y-2 py-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-2 rounded-lg bg-slate-900 border border-indigo-500/20 flex justify-between items-center"
            >
              <div>
                <span className="font-sans font-bold text-white block text-xs" style={isCustomReceiptText ? bodyTextStyle : undefined}>{item.name}</span>
                <span className="text-[9px] text-slate-400">
                  Qty: {item.quantity}{item.unitName ? ` ${item.unitName}` : ''} • Price: {formatCurrency(item.unitPrice, currency)}
                </span>
              </div>
              <span className="font-mono font-bold text-cyan-300" style={isCustomReceiptText ? bodyTextStyle : undefined}>
                {formatCurrency(item.subtotal, currency)}
              </span>
            </div>
          ))}
        </div>

        {/* Total Box */}
        <div className="mt-3 p-3 rounded-xl bg-indigo-600 text-white flex justify-between items-center shadow-lg shadow-indigo-600/30" style={(totalStyle.background || totalStyle.backgroundColor) ? totalStyle : undefined}>
          <span className="font-bold text-xs uppercase tracking-wider font-sans">NET TOTAL:</span>
          <span className="text-base font-black font-mono">{formatCurrency(total, currency)}</span>
        </div>

        <div className="text-center text-[9px] text-slate-400 pt-3 flex items-center justify-center gap-1" style={footerTextStyle}>
          <Sparkles className="w-3 h-3 text-cyan-400" />
          <span>Authenticated Digital {isQuotation ? 'Quotation' : isInvoice ? 'Invoice' : 'Receipt'}</span>
        </div>
        <div className="pt-2.5 flex flex-col items-center justify-center">
          <ReceiptQrCodeSection data={data} darkBg={true} size={42} textStyle={footerTextStyle} />
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 9. CHARCOAL & AMBER (Artisan Bistro Docket, Perforated Teeth, Order Badge) */
  /* -------------------------------------------------------------------------- */
  if (template === 'charcoal-amber') {
    return (
      <div className={`w-full bg-[#f8f5ee] dark:bg-stone-900 rounded-2xl border-2 border-stone-300 dark:border-stone-700 shadow-sm ${theme.fontFamily} text-stone-900 dark:text-stone-100 overflow-hidden`} style={paperStyle}>
        {/* Header */}
        <div className="bg-stone-900 text-amber-300 p-3.5 border-b-2 border-dashed border-stone-600" style={headerStyle}>
          <div className="text-center mb-1">
            <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-0.5 rounded-full inline-block shadow-xs" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-lg border border-amber-500/40 bg-stone-950 p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
              {cleanStoreName && (
                <h3 className="text-base font-bold text-white uppercase tracking-tight break-words leading-tight text-center" style={headerNameStyle}>{cleanStoreName}</h3>
              )}
              {businessDescription && (
                <p className="text-[10px] text-amber-200/80 italic text-center">{businessDescription}</p>
              )}
              {address && (
                <p className="text-[10px] text-stone-400 text-center" style={headerDescStyle}>{address}</p>
              )}
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          <div
            className="flex justify-between items-center gap-2 flex-wrap text-xs text-stone-500 pb-2 border-b border-stone-200 dark:border-stone-800"
            style={{
              ...(metaTextStyle || {}),
              ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
            }}
          >
            <span>Date: {formattedDate}</span>
            {servedBy && <span className="font-semibold">Served by: {servedBy}</span>}
            <span className={metaTextStyle ? 'font-bold' : 'font-bold text-amber-700 dark:text-amber-400'}>TABLE 04</span>
          </div>

          {/* Dot Leader Items */}
          <div className="space-y-2 text-xs" style={bodyTextStyle}>
            {items.map((item) => (
              <div key={item.id} className="flex justify-between items-baseline">
                <span className={bodyTextStyle ? 'font-medium' : 'font-medium text-stone-800 dark:text-stone-200'}>
                  {item.quantity}{item.unitName ? ` ${item.unitName}` : ''}× {item.name}
                </span>
                <span className="flex-1 mx-2 border-b border-dotted border-stone-400/60 dark:border-stone-600" style={paperDividerColor ? { borderColor: paperDividerColor } : undefined} />
                <span className={bodyTextStyle ? 'font-mono font-bold' : 'font-mono font-bold text-stone-900 dark:text-white'}>
                  {formatCurrency(item.subtotal, currency)}
                </span>
              </div>
            ))}
          </div>

          {/* Amber Total & Artisan Stamp */}
          <div
            className="pt-3 border-t-2 border-stone-300 dark:border-stone-700 flex items-center justify-between gap-2"
            style={paperDividerColor ? { borderColor: paperDividerColor } : undefined}
          >
            <div
              className="flex-1"
              style={(isCustomTotalBg || isCustomTotalText) ? { ...totalStyle, padding: '8px 12px', borderRadius: '10px' } : undefined}
            >
              <span
                className="text-[10px] uppercase font-bold text-stone-400 block"
                style={(isCustomTotalBg || isCustomTotalText) ? { color: 'inherit', opacity: 0.85 } : bodyTextStyle}
              >
                TOTAL DUE:
              </span>
              <span
                className="text-base sm:text-lg font-black font-mono text-stone-900 dark:text-white"
                style={(isCustomTotalBg || isCustomTotalText) ? { color: 'inherit' } : bodyTextStyle}
              >
                {formatCurrency(total, currency)}
              </span>
            </div>

            <div className="w-14 h-14 rounded-full border-2 border-dashed border-amber-600 text-amber-700 dark:text-amber-400 flex flex-col items-center justify-center text-center p-1 rotate-[-6deg] bg-amber-500/10" style={isCustomFooterText ? footerTextStyle : undefined}>
              <span className="text-[7px] font-black uppercase leading-tight">FRESH</span>
              <span className="text-[6px] font-bold">★ THANK YOU ★</span>
            </div>
          </div>
          <div className="pt-2.5 flex flex-col items-center justify-center">
            <ReceiptQrCodeSection data={data} darkBg={true} size={42} textStyle={footerTextStyle} />
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 10. OCEAN PACIFIC (Wave Marine Header, Floating Card, Clean Zebra Table)   */
  /* -------------------------------------------------------------------------- */
  if (template === 'ocean-breeze') {
    return (
      <div className={`w-full bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-cyan-200 dark:border-cyan-800 shadow-md ${theme.fontFamily} text-slate-900 dark:text-slate-100`} style={paperStyle}>
        {/* Ocean Wave Gradient Header */}
        <div className="bg-gradient-to-r from-cyan-950 via-teal-900 to-cyan-950 p-4 sm:p-5 text-white" style={headerStyle}>
          <div className="text-center mb-1">
            <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-0.5 rounded-full inline-block shadow-xs" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-lg border border-cyan-400/40 bg-slate-950 p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
              {cleanStoreName && (
                <h3 className="text-base sm:text-lg font-bold tracking-tight break-words leading-tight text-center" style={headerNameStyle}>{cleanStoreName}</h3>
              )}
              {businessDescription && (
                <p className="text-xs text-cyan-200/80 italic mt-0.5 text-center">{businessDescription}</p>
              )}
              <div className="mt-0.5 flex justify-center">
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold text-[10px] border border-cyan-400/40">
                  #{receiptNumber}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          <div
            className="flex justify-between items-center gap-2 flex-wrap text-xs text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-2"
            style={{
              ...(metaTextStyle || {}),
              ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
            }}
          >
            <div>
              <span>Customer: <strong>{customerName || 'Standard Client'}</strong></span>
              {servedBy && <span className="block text-[11px] mt-0.5">Served by: <strong>{servedBy}</strong></span>}
            </div>
            <span>{formattedDate}</span>
          </div>

          {/* Zebra Striped Marine Table */}
          <div
            className="rounded-xl overflow-hidden border border-cyan-100 dark:border-cyan-900/40 text-xs"
            style={paperDividerColor ? { borderColor: paperDividerColor } : undefined}
          >
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={`flex justify-between items-center p-2.5 ${
                  idx % 2 === 0 ? (isDarkPaper ? 'bg-white/10' : 'bg-cyan-50/40 dark:bg-cyan-950/20') : 'bg-transparent'
                }`}
                style={bodyTextStyle}
              >
                <div>
                  <span className={bodyTextStyle ? 'font-semibold' : 'font-semibold text-slate-800 dark:text-slate-200'}>{item.name}</span>
                  <span className={bodyTextStyle ? 'ml-2 text-[11px] opacity-80' : 'text-slate-400 ml-2 text-[11px]'}>× {item.quantity}{item.unitName ? ` ${item.unitName}` : ''}</span>
                </div>
                <span className={bodyTextStyle ? 'font-mono font-bold' : 'font-mono font-bold text-cyan-800 dark:text-cyan-300'}>
                  {formatCurrency(item.subtotal, currency)}
                </span>
              </div>
            ))}
          </div>

          {/* Oceanic Total Banner */}
          <div className="mt-3 p-3 rounded-xl bg-cyan-600 text-white flex justify-between items-center shadow-md shadow-cyan-600/20" style={(totalStyle.background || totalStyle.backgroundColor) ? totalStyle : undefined}>
            <span className="font-bold text-xs uppercase tracking-wider">TOTAL SETTLEMENT</span>
            <span className="text-base sm:text-lg font-black font-mono">
              {formatCurrency(total, currency)}
            </span>
          </div>

          {renderSupplementaryInfo(amountInWords, notes, balance, currency, nonReturnable, nonRefundable, isInvoice, undefined, undefined, suppStyleConfig)}
          <div className="text-center text-[10px] text-slate-400 pt-1" style={footerTextStyle}>
            {customFooter || 'Smooth sailing & thank you for your patronage!'}
          </div>
          <div className="pt-2.5 flex flex-col items-center justify-center">
            <ReceiptQrCodeSection data={data} darkBg={true} size={42} textStyle={footerTextStyle} />
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 11. MONOCHROME STUDIO (Swiss Brutalism, Massive Typography, Sharp Borders)  */
  /* -------------------------------------------------------------------------- */
  if (template === 'monochrome-pro') {
    return (
      <div className={`w-full bg-white dark:bg-black rounded-none border-4 border-black dark:border-white p-5 sm:p-7 ${theme.fontFamily} text-black dark:text-white`} style={paperStyle}>
        {/* Massive Swiss Title */}
        <div className={`border-b-4 border-black dark:border-white pb-3 mb-4 ${isCustomHeader ? 'p-3.5' : ''}`} style={headerStyle}>
          <div className="text-center mb-1">
            <span className="text-xs sm:text-sm font-black uppercase tracking-widest px-3.5 py-1 inline-block border-2 border-current shadow-xs" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-none border-2 border-black dark:border-white bg-white p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
              {cleanStoreName && (
                <h3 className="text-xs sm:text-sm font-bold uppercase tracking-widest break-words leading-tight text-center" style={headerNameStyle}>
                  {cleanStoreName}
                </h3>
              )}
              {businessDescription && (
                <p className="text-[10px] italic mt-0.5 text-center">{businessDescription}</p>
              )}
              <span className="text-[10px] font-mono font-bold block mt-0.5 text-center" style={isCustomMetaText ? metaTextStyle : undefined}>NO. {receiptNumber} • {formattedDate}</span>
            </div>
          </div>
        </div>

        {/* Stark Item Grid */}
        <div
          className="border-b-2 border-black dark:border-white pb-3 space-y-2 text-xs"
          style={{
            ...(bodyTextStyle || {}),
            ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
          }}
        >
          <div className="flex justify-between font-black uppercase text-[10px] tracking-wider pb-1" style={metaTextStyle}>
            <span>DESCRIPTION</span>
            <span>QTY</span>
            <span className="text-right">TOTAL</span>
          </div>
          {items.map((item) => (
            <div key={item.id} className="flex justify-between items-baseline font-mono text-xs" style={bodyTextStyle}>
              <span className="font-sans font-bold w-1/2 truncate">{item.name}</span>
              <span className="text-center w-1/4 font-bold">{item.quantity}{item.unitName ? ` ${item.unitName}` : ''}</span>
              <span className="text-right w-1/4 font-bold">
                {formatCurrency(item.subtotal, currency)}
              </span>
            </div>
          ))}
        </div>

        {/* Massive Total Block */}
        <div
          className="my-4 py-3 border-b-4 border-black dark:border-white flex justify-between items-baseline"
          style={(isCustomTotalBg || isCustomTotalText) ? { ...totalStyle, padding: '10px 12px', borderRadius: '4px' } : (paperDividerColor ? { borderColor: paperDividerColor } : undefined)}
        >
          <span className="text-xs font-black uppercase tracking-widest">TOTAL AMOUNT:</span>
          <span className="text-xl sm:text-2xl font-black font-mono">
            {formatCurrency(total, currency)}
          </span>
        </div>

        {/* Swiss Barcode Block */}
        <div className="flex justify-between items-center text-[10px] font-mono pt-1" style={paymentTextStyle}>
          <div>
            <span>
              {isQuotation
                ? 'OFFICIAL QUOTATION'
                : isInvoice
                  ? 'OFFICIAL INVOICE'
                  : `PAID VIA ${(paymentMethod || 'CASH').toUpperCase()}`}
            </span>
            {servedBy && <div className="text-[10px] font-bold mt-0.5">SERVED BY: {servedBy.toUpperCase()}</div>}
          </div>
          <div className="tracking-[3px] font-bold select-none text-xs">
            ||| | || |||| | ||| |
          </div>
        </div>
        <div className="mt-3 pt-2 flex flex-col items-center justify-center">
          <ReceiptQrCodeSection data={data} darkBg={true} size={44} textStyle={footerTextStyle} />
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 12. BURGUNDY PRESTIGE (Luxury French Salon Ledger, Ornate Flourishes)      */
  /* -------------------------------------------------------------------------- */
  if (template === 'burgundy-prestige') {
    return (
      <div className={`w-full bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-7 border-2 border-rose-900/60 shadow-lg ${theme.fontFamily} text-slate-900 dark:text-slate-100 relative`} style={paperStyle}>
        <div className={`pb-4 border-b border-rose-900/30 ${isCustomHeader ? 'p-3.5 rounded-xl shadow-xs' : ''}`} style={headerStyle}>
          <div className="text-center mb-1">
            <span className="text-[10px] font-bold tracking-widest uppercase px-3 py-0.5 rounded-full inline-block font-serif shadow-xs" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-lg border border-rose-900/40 bg-white p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
              {cleanStoreName && (
                <h2 className="text-lg sm:text-xl font-bold italic tracking-wide text-rose-950 dark:text-rose-300 break-words leading-tight text-center" style={headerNameStyle}>
                  {cleanStoreName}
                </h2>
              )}
              {businessDescription && (
                <p className="text-xs font-sans text-rose-800/80 italic mt-0.5 text-center" style={headerDescStyle}>{businessDescription}</p>
              )}
              {phone && (
                <p className="text-xs font-sans text-slate-500 mt-0.5 text-center" style={headerDescStyle}>
                  Tel: {phone}
                </p>
              )}
            </div>
          </div>
        </div>

        <div
          className="flex justify-between items-center gap-2 flex-wrap text-xs font-sans py-3 border-b border-rose-100 dark:border-rose-900/40 text-slate-600 dark:text-slate-400"
          style={{
            ...(metaTextStyle || {}),
            ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
          }}
        >
          <div>
            <span>Pour: <strong className={metaTextStyle ? 'font-serif italic' : 'font-serif italic text-rose-900 dark:text-rose-200'}>{customerName || 'Distinguished Guest'}</strong></span>
            {servedBy && <div className="text-[11px] mt-0.5">Served by: <strong>{servedBy}</strong></div>}
          </div>
          <span>Bordereau No. {receiptNumber}</span>
        </div>

        <div className="py-3 space-y-2 text-xs" style={bodyTextStyle}>
          {items.map((item) => (
            <div key={item.id} className="flex justify-between items-baseline">
              <div>
                <span className={bodyTextStyle ? 'font-medium' : 'font-medium text-slate-900 dark:text-slate-100'}>{item.name}</span>
                <span className={bodyTextStyle ? 'text-[11px] font-sans opacity-80 ml-2' : 'text-[11px] font-sans text-slate-400 ml-2'}>× {item.quantity}{item.unitName ? ` ${item.unitName}` : ''}</span>
              </div>
              <span className={bodyTextStyle ? 'font-mono font-bold' : 'font-mono font-bold text-rose-900 dark:text-rose-300'}>
                {formatCurrency(item.subtotal, currency)}
              </span>
            </div>
          ))}
        </div>

        <div
          className="mt-3 pt-3 border-t-2 border-rose-900/40 space-y-2"
          style={paperDividerColor ? { borderColor: paperDividerColor } : undefined}
        >
          <div
            className="flex justify-between items-center p-3 rounded-xl bg-rose-950 text-white shadow-md"
            style={(isCustomTotalBg || isCustomTotalText) ? totalStyle : undefined}
          >
            <span className="text-xs font-sans font-bold uppercase tracking-wider text-rose-200" style={(isCustomTotalBg || isCustomTotalText) ? { color: 'inherit' } : undefined}>
              MONTANT TOTAL
            </span>
            <span className="text-base sm:text-lg font-black font-mono">
              {formatCurrency(total, currency)}
            </span>
          </div>
        </div>

        <div
          className="mt-4 text-center text-xs italic text-rose-900/80 dark:text-rose-400 pt-2 border-t border-rose-100 dark:border-rose-900/40"
          style={{
            ...(footerTextStyle || {}),
            ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
          }}
        >
          « Avec nos remerciements les plus chaleureux »
        </div>
        <div className="mt-2.5 flex flex-col items-center justify-center">
          <ReceiptQrCodeSection data={data} size={44} textStyle={footerTextStyle} />
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 13. SKYLINE MODERN (Floating Fintech Card, Capsule Elements, Borderless)  */
  /* -------------------------------------------------------------------------- */
  if (template === 'slate-borderless') {
    return (
      <div className={`w-full bg-gradient-to-br from-sky-50 to-blue-50/50 dark:from-slate-900 dark:to-slate-800 rounded-3xl p-5 sm:p-6 shadow-md ${theme.fontFamily} text-slate-900 dark:text-slate-100`} style={paperStyle}>
        {/* Sky App Floating Header */}
        <div className={`pb-3 border-b border-sky-200/60 dark:border-slate-700 ${isCustomHeader ? 'p-3.5 rounded-2xl shadow-xs' : ''}`} style={headerStyle}>
          <div className="text-center mb-1">
            <span className="text-[10px] font-bold tracking-widest uppercase px-3 py-0.5 rounded-full inline-block shadow-xs" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo ? (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="w-10 h-10 object-contain rounded-2xl border border-sky-200 dark:border-slate-700 bg-white p-0.5" />
              </div>
            ) : cleanStoreName ? (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-sky-500 to-blue-600 text-white flex items-center justify-center shadow-md shadow-sky-500/20 font-black text-xs">
                  {cleanStoreName.slice(0, 2).toUpperCase()}
                </div>
              </div>
            ) : null}
            <div className={`text-center ${logo ? 'px-12 sm:px-14' : cleanStoreName ? 'px-10 sm:px-12' : 'px-2'}`}>
              {cleanStoreName && (
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white break-words leading-tight text-center" style={headerNameStyle}>
                  {cleanStoreName}
                </h3>
              )}
              {businessDescription && (
                <p className="text-xs text-sky-800/80 italic mt-0.5 text-center" style={headerDescStyle}>{businessDescription}</p>
              )}
            </div>
          </div>
        </div>

        {/* Floating Capsule Item Cards */}
        <div className="space-y-1.5 py-3">
          {items.map((item) => (
              <div key={item.id} className="flex justify-between items-center p-2.5 rounded-2xl bg-white dark:bg-slate-800/80 shadow-xs border border-slate-100 dark:border-slate-700 text-xs">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200" style={isCustomReceiptText ? bodyTextStyle : undefined}>{item.name}</span>
                  <span className="text-slate-400 text-[11px] ml-2">Qty {item.quantity}{item.unitName ? ` ${item.unitName}` : ''}</span>
                </div>
                <span className="font-bold text-sky-700 dark:text-sky-300 font-mono" style={isCustomReceiptText ? bodyTextStyle : undefined}>
                  {formatCurrency(item.subtotal, currency)}
                </span>
              </div>
          ))}
        </div>

        {/* Floating Fintech Total Banner */}
        <div
          className="mt-2 p-3.5 rounded-2xl bg-gradient-to-r from-sky-600 to-blue-600 text-white flex justify-between items-center shadow-lg shadow-sky-600/25"
          style={(isCustomTotalBg || isCustomTotalText) ? totalStyle : undefined}
        >
          <span className="font-bold text-xs uppercase tracking-wider">TOTAL AMOUNT</span>
          <span className="text-base sm:text-lg font-black font-mono">
            {formatCurrency(total, currency)}
          </span>
        </div>

        <div className="flex justify-between items-center gap-2 flex-wrap text-[11px] text-slate-400 mt-2 px-1" style={metaTextStyle}>
          <span>Ref: #{receiptNumber}</span>
          {servedBy && <span className="font-semibold text-slate-600 dark:text-slate-300">Served by: {servedBy}</span>}
          <span>{formattedDate}</span>
        </div>
        <div className="pt-2.5 flex flex-col items-center justify-center">
          <ReceiptQrCodeSection data={data} size={42} textStyle={footerTextStyle} />
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 14. VINTAGE KRAFT (1950s Aged Typewriter Ledger, Sepia Typography)        */
  /* -------------------------------------------------------------------------- */
  if (template === 'retro-kraft') {
    return (
      <div className={`w-full bg-[#f4ebd0] dark:bg-[#251e18] rounded-2xl p-5 sm:p-7 border-2 border-[#8c6d58] shadow-sm ${theme.fontFamily} text-[#3e2723] dark:text-[#f4ebd0] relative overflow-hidden`} style={paperStyle}>
        <div className={`pb-3 border-b-2 border-[#8c6d58] ${isCustomHeader ? 'p-3.5 rounded-xl shadow-xs' : ''}`} style={headerStyle}>
          <div className="text-center mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest px-3 py-0.5 rounded-sm inline-block shadow-xs" style={receiptBadgeStyle}>
              {effectiveBadgeText}
            </span>
          </div>
          <div className="relative flex items-center justify-center min-h-[44px]">
            {logo && (
              <div className="absolute left-0 top-1/2 -translate-y-1/2">
                <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[90px] sm:max-w-[110px] object-contain rounded-sm border border-[#8c6d58] bg-[#f4ebd0] p-0.5" />
              </div>
            )}
            <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
              {cleanStoreName && (
                <h2 className="text-base sm:text-lg font-bold uppercase tracking-widest break-words leading-tight text-center" style={headerNameStyle}>{cleanStoreName}</h2>
              )}
              {businessDescription && (
                <p className="text-[10px] font-mono text-[#5d4037] dark:text-[#d7ccc8] mt-0.5 text-center" style={headerDescStyle}>
                  {businessDescription}
                </p>
              )}
              <div className="text-[10px] font-mono text-[#795548] dark:text-[#bcaaa4] mt-0.5 text-center" style={isCustomMetaText ? metaTextStyle : undefined}>
                RECORD NO. {receiptNumber} • {formattedDate}
              </div>
              {servedBy && (
                <div className="text-[10px] font-mono font-bold text-[#5d4037] dark:text-[#d7ccc8] mt-0.5 text-center" style={isCustomMetaText ? metaTextStyle : undefined}>
                  SERVED BY: {servedBy.toUpperCase()}
                </div>
              )}
            </div>
          </div>
        </div>

        <div
          className="py-3 font-mono text-xs border-b border-[#8c6d58] space-y-2"
          style={{
            ...(bodyTextStyle || {}),
            ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
          }}
        >
          <div
            className="flex justify-between font-bold text-[#5d4037] dark:text-[#d7ccc8] text-[10px] uppercase border-b border-dashed border-[#8c6d58] pb-1"
            style={{
              ...(metaTextStyle || {}),
              ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
            }}
          >
            <span>PARTICULARS</span>
            <span>QTY</span>
            <span>PRICE</span>
          </div>
          {items.map((item) => (
            <div key={item.id} className="flex justify-between" style={bodyTextStyle}>
              <span className="w-1/2 truncate font-bold">{item.name}</span>
              <span className="w-1/4 text-center">{item.quantity}{item.unitName ? ` ${item.unitName}` : ''}</span>
              <span className="w-1/4 text-right font-bold">{formatCurrency(item.subtotal, currency)}</span>
            </div>
          ))}
        </div>

        <div className="pt-3 font-mono space-y-1.5 text-xs text-right">
          <div className="flex justify-between text-[#5d4037] dark:text-[#d7ccc8]" style={bodyTextStyle}>
            <span>SUBTOTAL:</span>
            <span>{formatCurrency(subtotal, currency)}</span>
          </div>
          <div
            className="flex justify-between text-base font-bold border-t-2 border-b-2 border-[#8c6d58] py-1.5 text-[#3e2723] dark:text-[#f4ebd0]"
            style={(isCustomTotalBg || isCustomTotalText) ? { ...totalStyle, padding: '8px 12px', borderRadius: '8px' } : (paperDividerColor ? { borderColor: paperDividerColor } : undefined)}
          >
            <span>TOTAL AMOUNT:</span>
            <span>{formatCurrency(total, currency)}</span>
          </div>
        </div>

        {renderSupplementaryInfo(amountInWords, notes, balance, currency, nonReturnable, nonRefundable, isInvoice, undefined, undefined, suppStyleConfig)}
        <div
          className="mt-4 pt-3 border-t border-[#8c6d58] flex justify-between items-end text-[10px] font-mono text-[#5d4037] dark:text-[#d7ccc8]"
          style={{
            ...(footerTextStyle || {}),
            ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
          }}
        >
          <span>{customFooter || 'Goods once sold are gratefully acknowledged.'}</span>
          <div className="text-center">
            <div className="w-24 border-b border-[#5d4037] dark:border-[#d7ccc8] mb-0.5" style={paperDividerColor ? { borderColor: paperDividerColor } : undefined} />
            <span>Checked by Clerk</span>
          </div>
        </div>
        <div className="pt-2 flex flex-col items-center justify-center">
          <ReceiptQrCodeSection data={data} size={42} textStyle={footerTextStyle} />
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* 15. MODERN SLATE (Original Clean Contemporary Layout matching PDF)         */
  /* -------------------------------------------------------------------------- */
  const statusNote = paymentStatus === 'paid' ? 'Paid' : paymentStatus === 'partial' ? 'Partial' : 'Pending';
  const contactSummary = [phone, email].filter(Boolean).join('  •  ');

  return (
    <div className={`w-full bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-6 ${theme.fontFamily} text-slate-900 dark:text-slate-100`} style={paperStyle}>
      {/* Modern Slate Header Banner */}
      <div className="bg-slate-900 text-white rounded-md sm:rounded-lg p-4 sm:p-5" style={headerStyle}>
        <div className="text-center pb-1.5">
          <span className="text-[10px] uppercase tracking-widest font-extrabold px-3 py-0.5 rounded-sm inline-flex items-center justify-center leading-tight shadow-xs" style={receiptBadgeStyle}>
            {effectiveBadgeText}
          </span>
        </div>
        <div className="relative flex items-center justify-center min-h-[40px]">
          {logo && (
            <div className="absolute left-0 top-1/2 -translate-y-1/2">
              <img src={logo} alt="Logo" className="max-h-12 w-auto max-w-[88px] sm:max-w-[105px] object-contain rounded-lg border border-slate-700 bg-white p-0.5" />
            </div>
          )}
          <div className={`text-center ${logo ? 'px-14 sm:px-16' : 'px-2'}`}>
            {cleanStoreName && (
              <h3 className="text-base sm:text-lg font-extrabold text-white break-words leading-tight text-center" style={headerNameStyle}>
                {cleanStoreName}
              </h3>
            )}
            {businessDescription && (
              <p className="text-xs italic mt-0.5 opacity-90 text-center" style={headerDescStyle}>{businessDescription}</p>
            )}
            {contactSummary && (
              <p className="text-[11px] text-slate-300 mt-0.5 text-center" style={headerAddressStyle}>{contactSummary}</p>
            )}
            {address && (
              <p className="text-[11px] text-slate-400 mt-0.5 text-center" style={headerAddressStyle}>{address}</p>
            )}
          </div>
        </div>
      </div>

      {/* 2-Column Info Card */}
      <div className="mt-4 p-3 sm:p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="space-y-0.5 min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400" style={isCustomMetaText ? metaTextStyle : undefined}>
            {isQuotation ? 'QUOTATION TO:' : isInvoice ? 'INVOICE TO:' : 'RECEIVED WITH THANKS FROM:'}
          </div>
          <div className="font-bold text-slate-900 dark:text-white text-xs sm:text-[13px] break-words">
            {customerName || (isBillStyle ? 'Valued Client' : 'General Customer (Walk-in)')}
          </div>
          {customerPhone && <div className="text-slate-600 dark:text-slate-400 text-[11px] break-words">Phone: {customerPhone}</div>}
          {customerEmail && <div className="text-slate-600 dark:text-slate-400 text-[11px] break-words">Email: {customerEmail}</div>}
          {customerAddress && <div className="text-slate-600 dark:text-slate-400 text-[11px] break-words">Address: {customerAddress}</div>}
        </div>

        <div className="space-y-1 text-[11px] sm:pl-2" style={isCustomMetaText ? metaTextStyle : undefined}>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {isQuotation ? 'QUOTATION NO:' : isInvoice ? 'INVOICE NO:' : 'RECEIPT NO:'}
            </span>
            <span className="font-bold text-slate-900 dark:text-white font-mono">
              {receiptNumber}
            </span>
          </div>
          <div className="text-slate-600 dark:text-slate-300">
            Date: {formattedDate}
          </div>
          {isQuotation ? (
            <div className="text-slate-600 dark:text-slate-300">
              {dueDate ? `Valid Until: ${dueDate}` : `Terms: ${paymentTerms || 'Upon acceptance'}`}
            </div>
          ) : isInvoice ? (
            <div className="text-slate-600 dark:text-slate-300">
              {dueDate ? `Due Date: ${dueDate}` : `Terms: ${paymentTerms || 'Due on receipt'}`}
            </div>
          ) : (
            <div className="text-slate-600 dark:text-slate-300" style={isCustomPaymentText ? paymentTextStyle : undefined}>
              Payment: {paymentMethod || 'Cash'} ({statusNote})
            </div>
          )}
          {servedBy && (
            <div className="text-slate-700 dark:text-slate-200 font-semibold">
              Served by: <span className="font-bold">{servedBy}</span>
            </div>
          )}
        </div>
      </div>

      {/* Items Table */}
      <div className="mt-4 text-xs">
        <div
          className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-2.5 sm:px-3 py-2 grid grid-cols-12 gap-1.5 font-bold uppercase text-[10px] text-slate-700 dark:text-slate-200"
          style={paperDividerColor ? { borderColor: paperDividerColor } : undefined}
        >
          <span className="col-span-5">{isBillStyle ? 'ITEM DESCRIPTION' : 'PAID FOR'}</span>
          <span className="col-span-2 text-center">QTY</span>
          <span className="col-span-2 text-right">PRICE</span>
          <span className="col-span-3 text-right">AMOUNT</span>
        </div>

        <div style={bodyTextStyle}>
          {items.map((item, idx) => (
            <div
              key={item.id}
              className={`px-2.5 sm:px-3 py-2 grid grid-cols-12 gap-1.5 items-center border-b border-slate-200/80 dark:border-slate-800 ${
                idx % 2 === 1 && !isDarkPaper ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''
              }`}
              style={{
                ...(bodyTextStyle || {}),
                ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
              }}
            >
              <span className="col-span-5 font-medium break-words">{item.name}</span>
              <span className={bodyTextStyle ? 'col-span-2 text-center opacity-85' : 'col-span-2 text-center text-slate-600 dark:text-slate-300'}>
                {item.quantity}{item.unitName ? ` ${item.unitName}` : ''}
              </span>
              <span className={bodyTextStyle ? 'col-span-2 text-right opacity-85 font-mono text-[11px]' : 'col-span-2 text-right text-slate-600 dark:text-slate-300 font-mono text-[11px]'}>
                {formatCurrency(item.unitPrice, currency)}
              </span>
              <span className="col-span-3 text-right font-bold font-mono text-[11px] sm:text-xs">
                {formatCurrency(item.subtotal, currency)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Right-aligned Subtotal, Grand Total Pill & Amount Paid */}
      <div className="mt-4 flex justify-end">
        <div className="w-full sm:w-[58%] space-y-2 text-xs">
          <div className="flex justify-between px-1 text-slate-600 dark:text-slate-300" style={bodyTextStyle}>
            <span>Subtotal:</span>
            <span className="font-mono">{formatCurrency(subtotal, currency)}</span>
          </div>

          {discountAmount > 0 && (
            <div className="flex justify-between px-1 text-rose-600 font-medium">
              <span>Discount:</span>
              <span className="font-mono">-{formatCurrency(discountAmount, currency)}</span>
            </div>
          )}

          <div
            className="flex items-center justify-between px-3.5 py-2.5 rounded-lg text-white shadow-xs"
            style={totalStyle}
          >
            <span className="font-bold text-xs uppercase tracking-wide">
              {isQuotation ? 'QUOTED TOTAL:' : isInvoice ? 'TOTAL DUE:' : 'GRAND TOTAL:'}
            </span>
            <span className="font-extrabold text-sm sm:text-base font-mono">
              {formatCurrency(total, currency)}
            </span>
          </div>

          {(!isBillStyle || (amountPaid && amountPaid > 0)) && (
            <div
              className="flex justify-between px-1 text-[11px] text-slate-600 dark:text-slate-300"
              style={paymentTextStyle}
            >
              <span>{isBillStyle ? 'Amount Paid:' : `Amount Paid (${paymentMethod || 'Cash'}):`}</span>
              <span className="font-mono font-medium">{formatCurrency(amountPaid, currency)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-2">
        {renderSupplementaryInfo(amountInWords, notes, balance, currency, nonReturnable, nonRefundable, isBillStyle, undefined, signature, suppStyleConfig)}
        {customFooter ? (
          <div
            className="text-center text-[10px] text-slate-400 pt-2 mt-2 border-t border-slate-100 dark:border-slate-800"
            style={{
              ...(footerTextStyle || {}),
              ...(paperDividerColor ? { borderColor: paperDividerColor } : {}),
            }}
          >
            {customFooter}
          </div>
        ) : null}
        <div className="pt-3 flex flex-col items-center justify-center">
          <ReceiptQrCodeSection data={data} size={44} textStyle={footerTextStyle} />
        </div>
      </div>
    </div>
  );
};
