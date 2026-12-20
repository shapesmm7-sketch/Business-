import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Download,
  FileText,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  Unplug,
  Upload,
  X,
} from 'lucide-react';
import {
  BusinessProfile,
  EfrisAccountConfig,
  EfrisCommodityCategory,
  EfrisCustomsUnitItem,
  EfrisDictionaryData,
  EfrisFiscalLog,
  EfrisInvoiceItemInput,
  EfrisInvoiceRecord,
  EfrisProductMapping,
  EfrisTaxCategory,
  EfrisTinLookupResult,
} from '../types';
import { StorageService } from '../services/storage';
import {
  EFRIS_DEFAULT_QR_PREFIX,
  EFRIS_PRODUCTION_URL,
  EFRIS_SANDBOX_URL,
  IntegrationsService,
  UGA_COMMODITY_CODES,
  UGA_EXCISE_DUTIES,
  URA_CATALOG_EXPECTED_COUNT,
  URA_CUSTOMS_PACKAGE_UNITS,
  URA_CUSTOMS_PACKAGE_UNIT_CODES,
  URA_CUSTOMS_SUPPLEMENTARY_UNITS,
  URA_CUSTOMS_SUPPLEMENTARY_UNIT_CODES,
  URA_CUSTOMS_UNITS,
  URA_DELIVERY_TERMS,
  URA_MEASURE_UNITS,
  URA_PAY_WAYS,
  getCustomsUnitCategory,
  getCustomsUnitName,
  loadUraGoodsCatalog,
  type UraCustomsUnitCategory,
} from '../services/integrationsService';

export interface EfrisWorkspaceProps {
  business: BusinessProfile;
  currency: string;
  onOpenInventoryStock: () => void;
  onBanner: (type: 'success' | 'error' | 'info', text: string) => void;
}

type EfrisTab = 'setup' | 'goods' | 'invoices';

interface InvoiceDraftLine {
  key: string;
  productId: string;
  item: string;
  itemCode: string;
  qty: string;
  unitOfMeasure: string;
  unitOfMeasureLabel: string;
  unitPrice: string;
  taxCategory: EfrisTaxCategory;
  goodsCategoryId: string;
  goodsCategoryName: string;
  exciseFlag: '1' | '2';
  exciseDutyCode?: string;
  exciseDutyName?: string;
  totalWeight?: string;
  pieceQty?: string;
  pieceMeasureUnit?: string;
  hsCode?: string;
  hsName?: string;
}

interface UraGoodsRecord {
  uraGoodsId: string;
  goodsCode: string;
  goodsName: string;
  commodityCategoryCode: string;
  commodityCategoryName: string;
  measureUnit: string;
  unitPrice: number;
  stock?: number;
  isService: boolean;
  haveExciseTax: '101' | '102';
  exciseDutyCode?: string;
  exciseDutyName?: string;
  taxCategory: EfrisTaxCategory;
  statusCode: string;
}

const CREDIT_NOTE_REASONS = [
  { code: '101', label: '101 — Return of products (expiry, damage, etc.)' },
  { code: '102', label: '102 — Cancellation of the purchase' },
  { code: '103', label: '103 — Wrongly stated invoice amount / tax / discount' },
  { code: '104', label: '104 — Partial or complete waive-off after issue' },
  { code: '105', label: '105 — Others (specify reason)' },
];

const STOCK_IN_TYPES: Array<{ code: '101' | '102' | '103' | '104'; label: string }> = [
  { code: '101', label: '101 — Import' },
  { code: '102', label: '102 — Local purchase' },
  { code: '103', label: '103 — Manufacture / assembling' },
  { code: '104', label: '104 — Opening stock' },
];

const STOCK_ADJUST_TYPES = [
  { code: '101', label: '101 — Expired goods' },
  { code: '102', label: '102 — Damaged goods' },
  { code: '103', label: '103 — Personal uses' },
  { code: '104', label: '104 — Others (remarks required)' },
  { code: '105', label: '105 — Raw material(s)' },
];

const BUYER_TYPES: Array<{ code: '0' | '1' | '2' | '3'; label: string }> = [
  { code: '0', label: '0 — B2B (Business)' },
  { code: '1', label: '1 — B2C (Consumer)' },
  { code: '2', label: '2 — Foreigner' },
  { code: '3', label: '3 — B2G (Government)' },
];

const truncate2 = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.trunc(value * 100) / 100;
};

const round2 = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
};

const computeLineTotals = (qty: number, unitPrice: number, taxCategory: EfrisTaxCategory) => {
  const gross = truncate2(Math.max(0, qty) * Math.max(0, unitPrice));
  const taxable = taxCategory === 'STANDARD' || taxCategory === 'DEEMED';
  const tax = taxable ? round2(gross - gross / 1.18) : 0;
  const net = round2(gross - tax);
  return { gross, tax, net };
};

const formatDateTime = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-UG', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatMoney = (value: number, currency: string): string => {
  const n = Number(value || 0);
  return `${currency} ${n.toLocaleString('en-UG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
};

const buildQrValidationUrl = (qrCode: string, prefix?: string): string => {
  const raw = String(qrCode || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const base = String(prefix || EFRIS_DEFAULT_QR_PREFIX).trim().replace(/\?+$/, '');
  return `${base}?qrCode=${encodeURIComponent(raw)}`;
};

const taxCategoryLabel = (cat: EfrisTaxCategory): string => {
  switch (cat) {
    case 'STANDARD':
      return 'Standard (18%)';
    case 'ZERO_RATED':
      return 'Zero-rated (0%)';
    case 'EXEMPT':
      return 'Exempt';
    case 'DEEMED':
      return 'Deemed (18%)';
    default:
      return cat;
  }
};

const statusLabel = (status: string): string => {
  switch (status) {
    case 'fiscalized':
      return 'Fiscalized';
    case 'credit_pending':
      return 'Credit pending';
    case 'credited':
      return 'Credited';
    case 'cancelled':
      return 'Cancelled';
    case 'error':
      return 'Error';
    case 'synced':
      return 'Synced';
    case 'pending':
      return 'Pending';
    case 'needs_mapping':
      return 'Needs mapping';
    default:
      return status;
  }
};

const statusTextClass = (status: string): string => {
  switch (status) {
    case 'fiscalized':
    case 'synced':
    case 'success':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'credit_pending':
    case 'pending':
    case 'queued':
      return 'text-amber-700 dark:text-amber-400';
    case 'error':
    case 'cancelled':
      return 'text-red-700 dark:text-red-400';
    case 'credited':
    case 'needs_mapping':
      return 'text-blue-700 dark:text-blue-400';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
};

const newDraftLine = (currencyDefaultUnit = '101'): InvoiceDraftLine => ({
  key: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  productId: '',
  item: '',
  itemCode: '',
  qty: '1',
  unitOfMeasure: currencyDefaultUnit,
  unitOfMeasureLabel: 'Piece / Each (pcs)',
  unitPrice: '',
  taxCategory: 'STANDARD',
  goodsCategoryId: '50202300',
  goodsCategoryName: 'General Retail & Consumer Goods',
  exciseFlag: '2',
});

const inputClass =
  'w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500';
const labelClass = 'block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1';
const btnPrimaryClass =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer';
const btnSecondaryClass =
  'inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer';
const btnDangerClass =
  'inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer';

export const EfrisWorkspace: React.FC<EfrisWorkspaceProps> = ({
  business,
  currency,
  onOpenInventoryStock,
  onBanner,
}) => {
  const [activeTab, setActiveTab] = useState<EfrisTab>('setup');

  // Shared persisted state
  const [config, setConfig] = useState<EfrisAccountConfig>(() => StorageService.getEfrisConfig());
  const [mappings, setMappings] = useState<EfrisProductMapping[]>(() =>
    IntegrationsService.buildMappingsFromInventory()
  );
  const [logs, setLogs] = useState<EfrisFiscalLog[]>(() => StorageService.getEfrisFiscalLogs());
  const [invoices, setInvoices] = useState<EfrisInvoiceRecord[]>(() =>
    StorageService.getEfrisInvoices()
  );
  const [dictionaries, setDictionaries] = useState<EfrisDictionaryData | null>(() =>
    StorageService.getEfrisDictionaries()
  );

  // Setup tab ephemeral secret state (never written to localStorage)
  const [rsaKeyInput, setRsaKeyInput] = useState('');
  const [apiSecretInput, setApiSecretInput] = useState('');
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isSyncingDict, setIsSyncingDict] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const pemFileInputRef = useRef<HTMLInputElement | null>(null);

  // Goods tab state
  const [goodsSearch, setGoodsSearch] = useState('');
  const [goodsFilter, setGoodsFilter] = useState<'all' | 'pending' | 'synced' | 'error'>('all');
  const [isSyncingAllGoods, setIsSyncingAllGoods] = useState(false);
  const [syncingProductId, setSyncingProductId] = useState<string | null>(null);

  // Category picker modal
  const [categoryTargetId, setCategoryTargetId] = useState<string | null>(null);
  const [categoryQuery, setCategoryQuery] = useState('');
  const [categoryLeafOnly, setCategoryLeafOnly] = useState(true);
  const [categoryTypeFilter, setCategoryTypeFilter] = useState<'all' | 'goods' | 'service'>('all');
  const [categorySegmentFilter, setCategorySegmentFilter] = useState('');
  const [categoryResults, setCategoryResults] = useState<EfrisCommodityCategory[]>([]);
  const [categoryMeta, setCategoryMeta] = useState<{
    total: number;
    cachedTotal: number;
    catalogTotal: number;
  }>({
    total: 0,
    cachedTotal: 0,
    catalogTotal: URA_CATALOG_EXPECTED_COUNT,
  });
  const [isSearchingCategories, setIsSearchingCategories] = useState(false);

  // Full offline URA catalog index metadata (144,375 UNSPSC codes)
  const [catalogSegments, setCatalogSegments] = useState<string[]>([]);
  const [catalogLoadedCount, setCatalogLoadedCount] = useState<number>(0);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);

  // Customs Units (Export) editor modal (T130 customsUnitList)
  const [customsTarget, setCustomsTarget] = useState<EfrisProductMapping | null>(null);
  const [customsEnabled, setCustomsEnabled] = useState(false);
  const [customsRows, setCustomsRows] = useState<
    Array<{
      key: string;
      customsMeasureUnit: string;
      packageScaledValueCustoms: string;
      customsScaledValue: string;
      customsUnitPrice: string;
    }>
  >([]);
  const [customsUnitSearch, setCustomsUnitSearch] = useState('');
  const [customsUnitCategory, setCustomsUnitCategory] = useState<'all' | UraCustomsUnitCategory>('all');
  const [customsFormError, setCustomsFormError] = useState('');

  // URA Goods Inquiry modal (T127 + optional T128)
  const [showInquiryModal, setShowInquiryModal] = useState(false);
  const [inquiryQuery, setInquiryQuery] = useState('');
  const [inquiryIncludeStock, setInquiryIncludeStock] = useState(true);
  const [inquiryResults, setInquiryResults] = useState<UraGoodsRecord[]>([]);
  const [isInquiringGoods, setIsInquiringGoods] = useState(false);

  // Stock Maintain modal (T131)
  const [stockTarget, setStockTarget] = useState<EfrisProductMapping | null>(null);
  const [stockOp, setStockOp] = useState<'101' | '102'>('101');
  const [stockInType, setStockInType] = useState<'101' | '102' | '103' | '104'>('102');
  const [stockAdjustType, setStockAdjustType] = useState('101');
  const [stockSupplierName, setStockSupplierName] = useState('');
  const [stockSupplierTin, setStockSupplierTin] = useState('');
  const [stockBatchNo, setStockBatchNo] = useState('');
  const [stockProdDate, setStockProdDate] = useState('');
  const [stockQty, setStockQty] = useState('1');
  const [stockUnitPrice, setStockUnitPrice] = useState('0');
  const [stockRemarks, setStockRemarks] = useState('');
  const [isSubmittingStock, setIsSubmittingStock] = useState(false);

  // Invoice builder state (T109)
  const [invoiceIndustryCode, setInvoiceIndustryCode] = useState<'101' | '102'>('101');
  const [deliveryTermsCode, setDeliveryTermsCode] = useState('FOB');
  const [buyerType, setBuyerType] = useState<'0' | '1' | '2' | '3'>('1');
  const [buyerTin, setBuyerTin] = useState('');
  const [buyerNinBrn, setBuyerNinBrn] = useState('');
  const [buyerLegalName, setBuyerLegalName] = useState('');
  const [buyerBusinessName, setBuyerBusinessName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerMobilePhone, setBuyerMobilePhone] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [paymentMode, setPaymentMode] = useState('102');
  const [invoiceRemarks, setInvoiceRemarks] = useState('');
  const [tinLookupResult, setTinLookupResult] = useState<EfrisTinLookupResult | null>(null);
  const [isLookingUpTin, setIsLookingUpTin] = useState(false);
  const [draftLines, setDraftLines] = useState<InvoiceDraftLine[]>(() => [newDraftLine()]);
  const [isIssuingInvoice, setIsIssuingInvoice] = useState(false);
  const [isRefreshingInvoices, setIsRefreshingInvoices] = useState(false);

  // QR modal
  const [qrModalData, setQrModalData] = useState<{
    title: string;
    invoiceNo?: string;
    antifakeCode?: string;
    rawQr: string;
    verifyUrl: string;
    dataUrl: string;
  } | null>(null);

  // Credit Note modal
  const [cnTarget, setCnTarget] = useState<EfrisInvoiceRecord | null>(null);
  const [cnReasonCode, setCnReasonCode] = useState('101');
  const [cnReason, setCnReason] = useState('');
  const [cnCancelReasonCode, setCnCancelReasonCode] = useState('101');
  const [cnCancelReason, setCnCancelReason] = useState('');
  const [cnRemarks, setCnRemarks] = useState('');
  const [isSubmittingCn, setIsSubmittingCn] = useState(false);

  // Live URA Invoice query (T106/T108)
  const [uraQueryFdn, setUraQueryFdn] = useState('');
  const [uraQueryLoadDetail, setUraQueryLoadDetail] = useState(true);
  const [uraQueryStartDate, setUraQueryStartDate] = useState('');
  const [uraQueryEndDate, setUraQueryEndDate] = useState('');
  const [uraQueryRecords, setUraQueryRecords] = useState<any[]>([]);
  const [uraQueryDetail, setUraQueryDetail] = useState<any | null>(null);
  const [uraQueryMessage, setUraQueryMessage] = useState('');
  const [isQueryingUra, setIsQueryingUra] = useState(false);

  const reloadLocal = () => {
    setConfig(StorageService.getEfrisConfig());
    setMappings(IntegrationsService.buildMappingsFromInventory());
    setLogs(StorageService.getEfrisFiscalLogs());
    setInvoices(StorageService.getEfrisInvoices());
    setDictionaries(StorageService.getEfrisDictionaries());
  };

  useEffect(() => {
    const onChange = () => reloadLocal();
    window.addEventListener('brivu_integrations_changed', onChange);
    return () => window.removeEventListener('brivu_integrations_changed', onChange);
  }, []);

  // Derived option lists (prefer cached URA dictionaries, fallback to curated defaults)
  const unitOptions = useMemo(() => {
    if (dictionaries?.units && dictionaries.units.length > 0) return dictionaries.units;
    return URA_MEASURE_UNITS;
  }, [dictionaries]);

  const payWayOptions = useMemo(() => {
    if (dictionaries?.payWays && dictionaries.payWays.length > 0) return dictionaries.payWays;
    return URA_PAY_WAYS;
  }, [dictionaries]);

  const exciseOptions = useMemo(() => {
    if (dictionaries?.exciseDuties && dictionaries.exciseDuties.length > 0) {
      return dictionaries.exciseDuties.map((d) => ({
        code: d.exciseDutyCode,
        name: d.goodService,
        rateText: d.rateText || '',
      }));
    }
    return UGA_EXCISE_DUTIES;
  }, [dictionaries]);

  const deliveryTermOptions = useMemo(() => {
    if (dictionaries?.deliveryTerms && dictionaries.deliveryTerms.length > 0) {
      return dictionaries.deliveryTerms.map((t) => ({
        code: t.code,
        name: t.name,
      }));
    }
    return URA_DELIVERY_TERMS.map((t) => ({ code: t.code, name: t.name }));
  }, [dictionaries]);

  const customsPackUnitOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of URA_CUSTOMS_UNITS) {
      map.set(u.code.toUpperCase(), u.name);
    }
    if (dictionaries?.customsPackUnits) {
      for (const u of dictionaries.customsPackUnits) {
        const code = String(u.code || '').trim().toUpperCase();
        if (code) map.set(code, u.label || getCustomsUnitName(code));
      }
    }
    if (dictionaries?.customsPieceUnits) {
      for (const u of dictionaries.customsPieceUnits) {
        const code = String(u.code || '').trim().toUpperCase();
        if (code && !map.has(code)) map.set(code, u.label || getCustomsUnitName(code));
      }
    }
    return Array.from(map.entries())
      .map(([code, name]) => ({ code, name, category: getCustomsUnitCategory(code) }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [dictionaries]);

  const customsPieceUnitOptions = useMemo(() => {
    const map = new Map<string, string>();
    if (dictionaries?.customsPieceUnits && dictionaries.customsPieceUnits.length > 0) {
      for (const u of dictionaries.customsPieceUnits) {
        const code = String(u.code || '').trim().toUpperCase();
        if (code) map.set(code, u.label || getCustomsUnitName(code));
      }
    }
    for (const u of URA_CUSTOMS_SUPPLEMENTARY_UNITS) {
      const code = u.code.toUpperCase();
      if (!map.has(code)) map.set(code, u.name);
    }
    for (const u of URA_CUSTOMS_UNITS) {
      const code = u.code.toUpperCase();
      if (!map.has(code)) map.set(code, u.name);
    }
    return Array.from(map.entries())
      .map(([code, name]) => ({ code, name, category: getCustomsUnitCategory(code) }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [dictionaries]);

  const filteredCustomsPackUnits = useMemo(() => {
    const q = customsUnitSearch.trim().toLowerCase();
    return customsPackUnitOptions.filter((u) => {
      if (customsUnitCategory !== 'all' && u.category !== customsUnitCategory) {
        return false;
      }
      if (!q) return true;
      return u.code.toLowerCase().includes(q) || u.name.toLowerCase().includes(q);
    });
  }, [customsPackUnitOptions, customsUnitCategory, customsUnitSearch]);

  // Preload official 144,375-code URA Goods & Services catalog when needed
  useEffect(() => {
    const needsCatalog = activeTab === 'goods' || activeTab === 'invoices' || Boolean(categoryTargetId);
    if (!needsCatalog || catalogLoadedCount > 0 || isLoadingCatalog) return;
    let cancelled = false;
    setIsLoadingCatalog(true);
    loadUraGoodsCatalog()
      .then((idx) => {
        if (cancelled) return;
        setCatalogSegments(idx.segments);
        setCatalogLoadedCount(idx.total);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoadingCatalog(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, categoryTargetId, catalogLoadedCount, isLoadingCatalog]);

  const filteredMappings = useMemo(() => {
    const q = goodsSearch.trim().toLowerCase();
    return mappings.filter((m) => {
      if (goodsFilter !== 'all' && m.syncStatus !== goodsFilter) return false;
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        (m.sku || '').toLowerCase().includes(q) ||
        (m.commodityCode || '').toLowerCase().includes(q) ||
        (m.commodityName || '').toLowerCase().includes(q)
      );
    });
  }, [mappings, goodsFilter, goodsSearch]);

  const draftSummary = useMemo(() => {
    let gross = 0;
    let tax = 0;
    let net = 0;
    for (const line of draftLines) {
      const q = Number(line.qty);
      const p = Number(line.unitPrice);
      if (!Number.isFinite(q) || !Number.isFinite(p) || q <= 0 || p < 0) continue;
      const calc = computeLineTotals(q, p, line.taxCategory);
      gross += calc.gross;
      tax += calc.tax;
      net += calc.net;
    }
    return {
      gross: round2(gross),
      tax: round2(tax),
      net: round2(net),
    };
  }, [draftLines]);

  const payWayLabel = (code: string): string => {
    const found = payWayOptions.find((p) => p.code === code);
    return found ? found.label : code;
  };

  // Search categories helper (searches full 144,375 official URA catalog + merges live T124 metadata)
  const runCategorySearch = async (
    query: string,
    leafOnly: boolean,
    typeFilter: 'all' | 'goods' | 'service',
    segmentFilter: string
  ) => {
    setIsSearchingCategories(true);
    const res = await IntegrationsService.searchEfrisCategories(query, leafOnly, 60, {
      type: typeFilter,
      segment: segmentFilter || undefined,
    });
    setIsSearchingCategories(false);
    setCategoryResults(res.categories);
    setCategoryMeta({
      total: res.total,
      cachedTotal: res.cachedTotal,
      catalogTotal: res.catalogTotal || URA_CATALOG_EXPECTED_COUNT,
    });
  };

  useEffect(() => {
    if (!categoryTargetId) return;
    const timer = window.setTimeout(() => {
      void runCategorySearch(
        categoryQuery,
        categoryLeafOnly,
        categoryTypeFilter,
        categorySegmentFilter
      );
    }, 180);
    return () => window.clearTimeout(timer);
  }, [categoryTargetId, categoryQuery, categoryLeafOnly, categoryTypeFilter, categorySegmentFilter]);

  // Setup handlers
  const handleEnvironmentChange = (env: 'sandbox' | 'production') => {
    setConfig((prev) => ({
      ...prev,
      environment: env,
      endpointUrl: env === 'production' ? EFRIS_PRODUCTION_URL : EFRIS_SANDBOX_URL,
    }));
  };

  const handlePemFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRsaKeyInput(text.trim());
      onBanner('info', `Loaded key file "${file.name}". Click Save & Verify to store it on the server.`);
    };
    reader.onerror = () => {
      onBanner('error', 'Could not read the selected key file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingConfig(true);
    const endpointUrl =
      (config.endpointUrl || '').trim() ||
      (config.environment === 'production' ? EFRIS_PRODUCTION_URL : EFRIS_SANDBOX_URL);
    const res = await IntegrationsService.connectEfrisAccount({
      tin: config.tin.trim(),
      deviceNo: config.deviceNo.trim(),
      ninBrn: config.ninBrn?.trim() || undefined,
      legalName: config.legalName.trim(),
      businessName: config.businessName?.trim() || undefined,
      branchId: config.branchId?.trim() || undefined,
      branchName: config.branchName?.trim() || undefined,
      branchCode: config.branchCode?.trim() || undefined,
      emailAddress: config.emailAddress?.trim() || undefined,
      mobilePhone: config.mobilePhone?.trim() || undefined,
      linePhone: config.linePhone?.trim() || undefined,
      address: config.address?.trim() || undefined,
      placeOfBusiness: config.placeOfBusiness?.trim() || undefined,
      vatRegistered: Boolean(config.vatRegistered),
      operatorName: config.operatorName?.trim() || undefined,
      longitude: config.longitude?.trim() || undefined,
      latitude: config.latitude?.trim() || undefined,
      environment: config.environment,
      integrationMode: config.integrationMode,
      endpointUrl,
      apiSecret: apiSecretInput.trim() || undefined,
      rsaPrivateKeyPem: rsaKeyInput.trim() || undefined,
      autoSyncProducts: Boolean(config.autoSyncProducts),
      autoFiscalizeReceipts: Boolean(config.autoFiscalizeReceipts),
      syncDictionaries: true,
    });
    setIsSavingConfig(false);
    if (res.ok) {
      // Wipe sensitive inputs from React memory immediately after save
      setRsaKeyInput('');
      setApiSecretInput('');
      reloadLocal();
      const warningText =
        res.warnings && res.warnings.length > 0 ? ` (${res.warnings.join('; ')})` : '';
      onBanner(
        res.verified ? 'success' : 'info',
        (res.message || 'EFRIS settings saved securely on the server.') + warningText
      );
    } else {
      onBanner('error', res.error || 'Could not save EFRIS settings.');
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    const res = await IntegrationsService.testEfrisConnection();
    setIsTesting(false);
    reloadLocal();
    const extra = res.serverTime ? ` · URA time: ${res.serverTime}` : '';
    onBanner(res.ok ? 'success' : 'error', `${res.message}${extra}`);
  };

  const handleSyncDictionaries = async () => {
    setIsSyncingDict(true);
    const res = await IntegrationsService.syncEfrisDictionaries();
    setIsSyncingDict(false);
    reloadLocal();
    const warn = res.warnings && res.warnings.length > 0 ? ` (${res.warnings.join('; ')})` : '';
    onBanner(res.ok ? 'success' : 'error', `${res.message}${warn}`);
  };

  const handleDisconnect = async () => {
    await IntegrationsService.disconnectEfrisAccount();
    setConfirmDisconnect(false);
    setRsaKeyInput('');
    setApiSecretInput('');
    reloadLocal();
    onBanner('info', 'URA EFRIS account disconnected.');
  };

  // Goods handlers
  const updateMapping = (productId: string, patch: Partial<EfrisProductMapping>) => {
    const next = mappings.map((m) =>
      m.productId === productId ? { ...m, ...patch, syncStatus: 'pending' as const } : m
    );
    setMappings(next);
    const updated = next.find((m) => m.productId === productId);
    if (updated) StorageService.saveEfrisProductMapping(updated);
  };

  const handleSyncSingleProduct = async (mapping: EfrisProductMapping) => {
    setSyncingProductId(mapping.productId);
    const res = await IntegrationsService.syncProductsToEfris([mapping]);
    setSyncingProductId(null);
    reloadLocal();
    onBanner(res.ok ? 'success' : 'error', res.message);
  };

  const handleSyncAllProducts = async () => {
    const targets = mappings.filter((m) => m.syncStatus !== 'synced');
    const batch = targets.length > 0 ? targets : mappings;
    if (batch.length === 0) {
      onBanner('info', 'Add products in Stock before syncing to URA EFRIS.');
      return;
    }
    setIsSyncingAllGoods(true);
    const res = await IntegrationsService.syncProductsToEfris(batch);
    setIsSyncingAllGoods(false);
    reloadLocal();
    onBanner(res.ok ? 'success' : 'error', res.message);
  };

  const openCategoryPicker = (productId: string) => {
    setCategoryTargetId(productId);
    setCategoryQuery('');
    setCategoryLeafOnly(true);
    setCategoryTypeFilter('all');
    setCategorySegmentFilter('');
  };

  const pickCategory = (cat: EfrisCommodityCategory) => {
    if (!categoryTargetId) return;
    if (categoryTargetId.startsWith('draft:')) {
      const lineKey = categoryTargetId.slice(6);
      setDraftLines((prev) =>
        prev.map((l) =>
          l.key === lineKey
            ? {
                ...l,
                goodsCategoryId: cat.code,
                goodsCategoryName: cat.name,
                taxCategory: cat.taxCategory || l.taxCategory,
              }
            : l
        )
      );
    } else {
      updateMapping(categoryTargetId, {
        commodityCode: cat.code,
        commodityName: cat.name,
        taxCategory: cat.taxCategory || 'STANDARD',
        isService: cat.isService,
        ...(cat.isService ? { haveCustomsUnit: '102', customsUnitList: [] } : {}),
      });
    }
    setCategoryTargetId(null);
  };

  // Customs Units (Export) modal handlers (T130 customsUnitList)
  const openCustomsModal = (mapping: EfrisProductMapping) => {
    setCustomsTarget(mapping);
    setCustomsUnitSearch('');
    setCustomsUnitCategory('all');
    setCustomsFormError('');
    const enabled =
      mapping.haveCustomsUnit === '101' &&
      Array.isArray(mapping.customsUnitList) &&
      mapping.customsUnitList.length > 0;
    setCustomsEnabled(enabled);
    if (Array.isArray(mapping.customsUnitList) && mapping.customsUnitList.length > 0) {
      setCustomsRows(
        mapping.customsUnitList.map((u, idx) => ({
          key: `cu-${Date.now()}-${idx}`,
          customsMeasureUnit: String(u.customsMeasureUnit || '').toUpperCase(),
          packageScaledValueCustoms: String(u.packageScaledValueCustoms || '1'),
          customsScaledValue: String(u.customsScaledValue || '1'),
          customsUnitPrice: String(u.customsUnitPrice || mapping.sellingPrice || ''),
        }))
      );
    } else {
      setCustomsRows([
        {
          key: `cu-${Date.now()}-0`,
          customsMeasureUnit: 'KGM',
          packageScaledValueCustoms: '1',
          customsScaledValue: '1',
          customsUnitPrice: mapping.sellingPrice ? String(mapping.sellingPrice) : '',
        },
      ]);
    }
  };

  const handleSaveCustomsUnits = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customsTarget) return;
    setCustomsFormError('');

    if (!customsEnabled) {
      updateMapping(customsTarget.productId, {
        haveCustomsUnit: '102',
        customsUnitList: [],
      });
      setCustomsTarget(null);
      onBanner('info', `Disabled export customs units for "${customsTarget.productName}". Sync to apply on URA.`);
      return;
    }

    if (customsRows.length === 0) {
      setCustomsFormError('Add at least one customs unit row or turn off export customs units.');
      return;
    }

    const seen = new Set<string>();
    const cleaned: EfrisCustomsUnitItem[] = [];
    for (let i = 0; i < customsRows.length; i++) {
      const row = customsRows[i];
      const code = row.customsMeasureUnit.trim().toUpperCase();
      if (!code) {
        setCustomsFormError(`Row ${i + 1}: select a valid UN/ECE customs unit code.`);
        return;
      }
      if (seen.has(code)) {
        setCustomsFormError(`Duplicate customs unit "${code}". URA forbids duplicate customs units (error 3364).`);
        return;
      }
      seen.add(code);
      const pkg = Number(row.packageScaledValueCustoms);
      const scl = Number(row.customsScaledValue);
      const price = Number(row.customsUnitPrice);
      if (!Number.isFinite(pkg) || pkg <= 0) {
        setCustomsFormError(`Row ${i + 1} (${code}): package scale must be greater than 0.`);
        return;
      }
      if (!Number.isFinite(scl) || scl <= 0) {
        setCustomsFormError(`Row ${i + 1} (${code}): customs scale must be greater than 0.`);
        return;
      }
      if (!Number.isFinite(price) || price <= 0) {
        setCustomsFormError(`Row ${i + 1} (${code}): customs unit price must be greater than 0.`);
        return;
      }
      cleaned.push({
        customsMeasureUnit: code,
        packageScaledValueCustoms: pkg,
        customsScaledValue: scl,
        customsUnitPrice: price,
      });
    }

    updateMapping(customsTarget.productId, {
      haveCustomsUnit: '101',
      customsUnitList: cleaned,
    });
    setCustomsTarget(null);
    onBanner(
      'success',
      `Saved ${cleaned.length} export customs unit${cleaned.length === 1 ? '' : 's'} for "${customsTarget.productName}". Click Sync to upload to URA.`
    );
  };

  const handleRunGoodsInquiry = async () => {
    setIsInquiringGoods(true);
    const res = await IntegrationsService.inquireEfrisGoods({
      keywords: inquiryQuery.trim() || undefined,
      includeStock: inquiryIncludeStock,
      pageNo: 1,
      pageSize: 30,
    });
    setIsInquiringGoods(false);
    if (res.ok) {
      setInquiryResults(res.records);
      if (res.records.length === 0) {
        onBanner('info', 'No matching products returned by URA EFRIS.');
      }
    } else {
      onBanner('error', res.error || 'Could not query URA goods.');
    }
  };

  const linkUraGoodToLocal = (rec: UraGoodsRecord) => {
    const target = mappings.find(
      (m) =>
        (m.sku && m.sku.toLowerCase() === rec.goodsCode.toLowerCase()) ||
        m.productName.toLowerCase() === rec.goodsName.toLowerCase()
    );
    const unitMatch = unitOptions.find((u) => u.code === rec.measureUnit);
    if (target) {
      const updated: EfrisProductMapping = {
        ...target,
        uraGoodsId: rec.uraGoodsId,
        uraGoodsCode: rec.goodsCode,
        commodityCode: rec.commodityCategoryCode || target.commodityCode,
        commodityName: rec.commodityCategoryName || target.commodityName,
        measureUnitCode: rec.measureUnit || target.measureUnitCode,
        measureUnitLabel: unitMatch?.label || target.measureUnitLabel,
        taxCategory: rec.taxCategory || target.taxCategory,
        isService: rec.isService,
        haveExciseTax: rec.haveExciseTax,
        exciseDutyCode: rec.exciseDutyCode,
        exciseDutyName: rec.exciseDutyName,
        stockQty: rec.stock !== undefined ? rec.stock : target.stockQty,
        syncStatus: 'synced',
        lastSyncedAt: new Date().toISOString(),
        lastError: undefined,
      };
      StorageService.saveEfrisProductMapping(updated);
      reloadLocal();
      onBanner('success', `Linked "${rec.goodsName}" (${rec.goodsCode}) to your local catalog.`);
    } else {
      const next: EfrisProductMapping = {
        productId: `ura-${rec.uraGoodsId || rec.goodsCode}`,
        productName: rec.goodsName,
        sku: rec.goodsCode,
        commodityCode: rec.commodityCategoryCode || '50202300',
        commodityName: rec.commodityCategoryName || 'General Retail & Consumer Goods',
        measureUnitCode: rec.measureUnit || '101',
        measureUnitLabel: unitMatch?.label || rec.measureUnit || '101',
        taxCategory: rec.taxCategory || 'STANDARD',
        isService: rec.isService,
        haveExciseTax: rec.haveExciseTax,
        exciseDutyCode: rec.exciseDutyCode,
        exciseDutyName: rec.exciseDutyName,
        stockQty: rec.stock,
        sellingPrice: Number(rec.unitPrice || 0),
        taxRate: rec.taxCategory === 'ZERO_RATED' || rec.taxCategory === 'EXEMPT' ? 0 : 18,
        syncStatus: 'synced',
        uraGoodsCode: rec.goodsCode,
        uraGoodsId: rec.uraGoodsId,
        lastSyncedAt: new Date().toISOString(),
      };
      StorageService.saveEfrisProductMapping(next);
      reloadLocal();
      onBanner('success', `Imported URA product "${rec.goodsName}" (${rec.goodsCode}).`);
    }
  };

  const openStockModal = (mapping: EfrisProductMapping) => {
    setStockTarget(mapping);
    setStockOp('101');
    setStockInType('102');
    setStockAdjustType('101');
    setStockSupplierName('');
    setStockSupplierTin('');
    setStockBatchNo('');
    setStockProdDate('');
    setStockQty('1');
    setStockUnitPrice(String(mapping.sellingPrice || 0));
    setStockRemarks('');
  };

  const handleSubmitStockMaintain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockTarget) return;
    const qty = Number(stockQty);
    const unitPrice = Number(stockUnitPrice);
    if (!Number.isFinite(qty) || qty <= 0) {
      onBanner('error', 'Enter a quantity greater than zero.');
      return;
    }
    if (stockOp === '101' && stockInType !== '103' && !stockSupplierName.trim()) {
      onBanner('error', 'Supplier name is required for stock-in unless manufacturing/assembling.');
      return;
    }
    if (stockOp === '101' && stockInType === '103' && (!stockBatchNo.trim() || !stockProdDate.trim())) {
      onBanner('error', 'Production batch number and date are required for manufacture/assembling (103).');
      return;
    }
    if (stockOp === '102' && stockAdjustType === '104' && !stockRemarks.trim()) {
      onBanner('error', 'Remarks are required when adjustment type is 104 (Others).');
      return;
    }

    setIsSubmittingStock(true);
    const res = await IntegrationsService.maintainEfrisStock({
      operationType: stockOp,
      stockInType: stockOp === '101' ? stockInType : undefined,
      adjustType: stockOp === '102' ? stockAdjustType : undefined,
      supplierName:
        stockOp === '101' && stockInType !== '103' ? stockSupplierName.trim() : undefined,
      supplierTin:
        stockOp === '101' && stockInType !== '103' ? stockSupplierTin.trim() || undefined : undefined,
      productionBatchNo:
        stockOp === '101' && stockInType === '103' ? stockBatchNo.trim() : undefined,
      productionDate:
        stockOp === '101' && stockInType === '103' ? stockProdDate.trim() : undefined,
      remarks: stockRemarks.trim() || undefined,
      items: [
        {
          productId: stockTarget.productId,
          uraGoodsId: stockTarget.uraGoodsId,
          goodsCode: stockTarget.uraGoodsCode || stockTarget.sku,
          measureUnitCode: stockTarget.measureUnitCode,
          quantity: qty,
          unitPrice: Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : 0,
          remarks: stockRemarks.trim() || undefined,
        },
      ],
    });
    setIsSubmittingStock(false);
    reloadLocal();
    if (res.ok) {
      setStockTarget(null);
      onBanner('success', res.message);
    } else {
      onBanner('error', res.message);
    }
  };

  // Invoices handlers
  const handleLookupTin = async () => {
    if (!buyerTin.trim() && !buyerNinBrn.trim()) {
      onBanner('error', 'Enter a buyer TIN or NIN/BRN first.');
      return;
    }
    setIsLookingUpTin(true);
    setTinLookupResult(null);
    const firstCat = draftLines.find((l) => l.goodsCategoryId)?.goodsCategoryId;
    const res = await IntegrationsService.lookupEfrisTin(
      buyerTin.trim(),
      buyerNinBrn.trim() || undefined,
      firstCat
    );
    setIsLookingUpTin(false);
    if (res.ok && res.taxpayer) {
      const t = res.taxpayer;
      setTinLookupResult(t);
      setBuyerTin(t.tin || buyerTin);
      setBuyerNinBrn(t.ninBrn || buyerNinBrn);
      setBuyerLegalName(t.legalName || '');
      setBuyerBusinessName(t.businessName || '');
      setBuyerEmail(t.contactEmail || '');
      setBuyerMobilePhone(t.contactNumber || '');
      setBuyerAddress(t.address || '');
      if (t.governmentTIN === '1') {
        setBuyerType('3');
      } else if (t.taxpayerType === '202') {
        setBuyerType('0');
      }
      onBanner('success', `Verified URA taxpayer: ${t.legalName}`);
    } else {
      onBanner('error', res.error || 'TIN verification failed.');
    }
  };

  const handleSelectDraftProduct = (lineKey: string, productId: string) => {
    const prod = mappings.find((m) => m.productId === productId);
    if (!prod) {
      setDraftLines((prev) => prev.map((l) => (l.key === lineKey ? { ...l, productId: '' } : l)));
      return;
    }
    setDraftLines((prev) =>
      prev.map((l) =>
        l.key === lineKey
          ? {
              ...l,
              productId: prod.productId,
              item: prod.productName,
              itemCode: prod.uraGoodsCode || prod.sku,
              unitOfMeasure: prod.measureUnitCode || '101',
              unitOfMeasureLabel: prod.measureUnitLabel || 'Piece / Each (pcs)',
              unitPrice: String(prod.sellingPrice || 0),
              taxCategory: prod.taxCategory || 'STANDARD',
              goodsCategoryId: prod.commodityCode || '50202300',
              goodsCategoryName: prod.commodityName || 'General Retail & Consumer Goods',
              exciseFlag: prod.haveExciseTax === '101' ? '1' : '2',
              exciseDutyCode: prod.exciseDutyCode,
              exciseDutyName: prod.exciseDutyName,
            }
          : l
      )
    );
  };

  const handleIssueInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const isExport = invoiceIndustryCode === '102';
    if ((buyerType === '0' || buyerType === '3') && !buyerTin.trim()) {
      onBanner('error', 'Buyer TIN is required for B2B and B2G invoices.');
      return;
    }
    if (isExport) {
      if (!buyerLegalName.trim()) {
        onBanner('error', 'Buyer Legal Name is required for export invoices (URA error 2834).');
        return;
      }
      if (!deliveryTermsCode.trim()) {
        onBanner('error', 'Delivery Terms (Incoterm) is required for export invoices.');
        return;
      }
    }
    const items: EfrisInvoiceItemInput[] = [];
    for (const l of draftLines) {
      const qty = Number(l.qty);
      const unitPrice = Number(l.unitPrice);
      if (!l.item.trim() || !l.itemCode.trim() || !Number.isFinite(qty) || qty <= 0) {
        onBanner('error', 'Each invoice line needs an item name, code, and quantity > 0.');
        return;
      }
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        onBanner('error', `Invalid unit price for "${l.item}".`);
        return;
      }
      let totalWeight: number | undefined;
      let pieceQty: number | undefined;
      let pieceMeasureUnit: string | undefined;
      if (isExport) {
        totalWeight = Number(l.totalWeight);
        pieceQty = Number(l.pieceQty);
        pieceMeasureUnit = (l.pieceMeasureUnit || '').trim().toUpperCase();
        if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
          onBanner('error', `Total weight (KGM) must be greater than 0 for export item "${l.item}".`);
          return;
        }
        if (!Number.isFinite(pieceQty) || pieceQty <= 0) {
          onBanner('error', `Piece quantity must be greater than 0 for export item "${l.item}".`);
          return;
        }
        if (!pieceMeasureUnit) {
          onBanner('error', `Select a piece measure unit for export item "${l.item}".`);
          return;
        }
      }
      items.push({
        productId: l.productId || undefined,
        item: l.item.trim(),
        itemCode: l.itemCode.trim(),
        qty,
        unitOfMeasure: l.unitOfMeasure || '101',
        unitOfMeasureLabel: l.unitOfMeasureLabel,
        unitPrice,
        taxCategory: l.taxCategory,
        goodsCategoryId: l.goodsCategoryId || '50202300',
        goodsCategoryName: l.goodsCategoryName || 'General Retail & Consumer Goods',
        // URA rule 2852: excise duty is not allowed on export invoices
        exciseFlag: isExport ? '2' : l.exciseFlag,
        exciseDutyCode: !isExport && l.exciseFlag === '1' ? l.exciseDutyCode : undefined,
        exciseDutyName: !isExport && l.exciseFlag === '1' ? l.exciseDutyName : undefined,
        ...(isExport
          ? {
              totalWeight,
              pieceQty,
              pieceMeasureUnit,
              hsCode: l.hsCode?.trim() || undefined,
              hsName: l.hsName?.trim() || undefined,
            }
          : {}),
      });
    }
    if (items.length === 0) {
      onBanner('error', 'Add at least one item line to issue a fiscal invoice.');
      return;
    }

    setIsIssuingInvoice(true);
    const res = await IntegrationsService.issueEfrisInvoice({
      currency: currency || 'UGX',
      invoiceIndustryCode,
      deliveryTermsCode: isExport ? deliveryTermsCode.trim().toUpperCase() : undefined,
      buyerType,
      buyerTin: buyerTin.trim() || undefined,
      buyerNinBrn: buyerNinBrn.trim() || undefined,
      buyerLegalName: buyerLegalName.trim() || undefined,
      buyerBusinessName: buyerBusinessName.trim() || undefined,
      buyerEmail: buyerEmail.trim() || undefined,
      buyerMobilePhone: buyerMobilePhone.trim() || undefined,
      buyerAddress: buyerAddress.trim() || undefined,
      paymentMode,
      remarks: invoiceRemarks.trim() || undefined,
      operator: config.operatorName?.trim() || undefined,
      items,
    });
    setIsIssuingInvoice(false);
    reloadLocal();
    if (res.ok) {
      setDraftLines([newDraftLine()]);
      setInvoiceRemarks('');
      onBanner('success', res.message);
    } else {
      onBanner('error', res.message);
    }
  };

  const handleRefreshInvoices = async () => {
    setIsRefreshingInvoices(true);
    const res = await IntegrationsService.fetchEfrisInvoices(50);
    setIsRefreshingInvoices(false);
    reloadLocal();
    if (!res.ok && res.error) {
      onBanner('error', res.error);
    }
  };

  const openQrModal = async (inv: EfrisInvoiceRecord) => {
    const rawQr = inv.qrCode || inv.invoiceNo || inv.referenceNo;
    if (!rawQr) {
      onBanner('info', 'No QR code payload is attached to this record yet.');
      return;
    }
    const verifyUrl = buildQrValidationUrl(rawQr, config.qrCodeUrlPrefix);
    try {
      const dataUrl = await QRCode.toDataURL(verifyUrl, {
        width: 280,
        margin: 1,
        errorCorrectionLevel: 'M',
      });
      setQrModalData({
        title: inv.invoiceNo ? `FDN ${inv.invoiceNo}` : inv.referenceNo,
        invoiceNo: inv.invoiceNo,
        antifakeCode: inv.antifakeCode,
        rawQr,
        verifyUrl,
        dataUrl,
      });
    } catch {
      onBanner('error', 'Failed to render QR code image.');
    }
  };

  const exportInvoicePdf = async (inv: EfrisInvoiceRecord, format: 'a4' | 'thermal') => {
    try {
      const rawQr = inv.qrCode || inv.invoiceNo || inv.referenceNo;
      const verifyUrl = rawQr ? buildQrValidationUrl(rawQr, config.qrCodeUrlPrefix) : '';
      const qrDataUrl = verifyUrl
        ? await QRCode.toDataURL(verifyUrl, { width: 220, margin: 1 })
        : '';

      const sellerName = config.legalName || business.name || 'Seller';
      const sellerBusiness = config.businessName || '';
      const sellerTin = config.tin || business.taxNumber || '—';
      const sellerBrn = config.ninBrn || '';
      const sellerAddr = config.address || config.placeOfBusiness || business.address || '';
      const sellerPhone = config.mobilePhone || config.linePhone || business.phone || '';
      const safeFilePart = (inv.invoiceNo || inv.referenceNo).replace(/[^a-zA-Z0-9_-]/g, '_');

      if (format === 'thermal') {
        const lineHeight = 5;
        const estimatedHeight = Math.max(150, 108 + inv.items.length * 10);
        const doc = new jsPDF({ unit: 'mm', format: [80, estimatedHeight] });
        let y = 7;

        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text(sellerName.slice(0, 34), 40, y, { align: 'center' });
        y += 4.5;
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'normal');
        if (sellerBusiness && sellerBusiness !== sellerName) {
          doc.text(sellerBusiness.slice(0, 40), 40, y, { align: 'center' });
          y += 4;
        }
        doc.text(`TIN: ${sellerTin}${sellerBrn ? `  BRN: ${sellerBrn}` : ''}`, 40, y, {
          align: 'center',
        });
        y += 3.8;
        if (sellerAddr) {
          doc.text(sellerAddr.slice(0, 42), 40, y, { align: 'center' });
          y += 3.8;
        }
        if (sellerPhone) {
          doc.text(`Tel: ${sellerPhone}`, 40, y, { align: 'center' });
          y += 3.8;
        }

        doc.line(4, y, 76, y);
        y += 4.5;
        doc.setFont('helvetica', 'bold');
        doc.text(inv.invoiceKind === '1' ? 'FISCAL TAX INVOICE' : 'FISCAL RECEIPT', 40, y, {
          align: 'center',
        });
        y += 4;
        doc.setFont('helvetica', 'normal');
        doc.text(`FDN: ${inv.invoiceNo || 'PENDING'}`, 4, y);
        y += 3.8;
        if (inv.antifakeCode) {
          doc.text(`Verify: ${inv.antifakeCode}`, 4, y);
          y += 3.8;
        }
        doc.text(`Date: ${formatDateTime(inv.issuedAt)}`, 4, y);
        y += 3.8;
        doc.text(`Ref: ${inv.referenceNo.slice(0, 30)}`, 4, y);
        y += 3.8;
        if (inv.buyerLegalName || inv.buyerTin) {
          doc.text(`Buyer: ${(inv.buyerLegalName || 'Walk-in').slice(0, 30)}`, 4, y);
          y += 3.8;
          if (inv.buyerTin) {
            doc.text(`Buyer TIN: ${inv.buyerTin}`, 4, y);
            y += 3.8;
          }
        }

        doc.line(4, y, 76, y);
        y += 4;
        for (const it of inv.items) {
          const calc = computeLineTotals(it.qty, it.unitPrice, it.taxCategory);
          doc.setFont('helvetica', 'bold');
          doc.text(it.item.slice(0, 36), 4, y);
          y += 3.8;
          doc.setFont('helvetica', 'normal');
          doc.text(`${it.qty} x ${it.unitPrice.toLocaleString('en-UG')}`, 4, y);
          doc.text(calc.gross.toLocaleString('en-UG'), 76, y, { align: 'right' });
          y += lineHeight;
        }

        doc.line(4, y, 76, y);
        y += 4.2;
        doc.text('Net:', 4, y);
        doc.text(formatMoney(inv.netAmount, inv.currency), 76, y, { align: 'right' });
        y += 4;
        doc.text('VAT (18%):', 4, y);
        doc.text(formatMoney(inv.taxAmount, inv.currency), 76, y, { align: 'right' });
        y += 4.5;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text('TOTAL:', 4, y);
        doc.text(formatMoney(inv.grossAmount, inv.currency), 76, y, { align: 'right' });
        y += 5;
        doc.setFontSize(7.2);
        doc.setFont('helvetica', 'normal');
        doc.text(`Pay mode: ${payWayLabel(inv.paymentMode)}`, 4, y);
        y += 5;

        if (qrDataUrl) {
          doc.addImage(qrDataUrl, 'PNG', 25, y, 30, 30);
          y += 33;
          doc.setFontSize(6.5);
          doc.text('Scan to verify on URA EFRIS', 40, y, { align: 'center' });
        }

        doc.save(`EFRIS_Receipt_${safeFilePart}.pdf`);
      } else {
        const doc = new jsPDF({ unit: 'mm', format: 'a4' });
        let y = 18;

        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text(inv.invoiceKind === '1' ? 'FISCAL TAX INVOICE' : 'FISCAL RECEIPT', 14, y);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text('URA EFRIS', 196, y, { align: 'right' });
        y += 8;

        doc.setDrawColor(203, 213, 225);
        doc.line(14, y, 196, y);
        y += 8;

        // Seller & Fiscal Meta
        doc.setFontSize(9.5);
        doc.setFont('helvetica', 'bold');
        doc.text('Seller', 14, y);
        doc.text('Fiscal Details', 115, y);
        y += 5;
        doc.setFont('helvetica', 'normal');
        doc.text(sellerName, 14, y);
        doc.text(`FDN: ${inv.invoiceNo || 'PENDING'}`, 115, y);
        y += 5;
        doc.text(`TIN: ${sellerTin}${sellerBrn ? ` · BRN: ${sellerBrn}` : ''}`, 14, y);
        doc.text(`Verification Code: ${inv.antifakeCode || '—'}`, 115, y);
        y += 5;
        if (sellerAddr) doc.text(sellerAddr.slice(0, 56), 14, y);
        doc.text(`Issued: ${formatDateTime(inv.issuedAt)}`, 115, y);
        y += 5;
        if (sellerPhone) doc.text(`Phone: ${sellerPhone}`, 14, y);
        doc.text(`Reference: ${inv.referenceNo}`, 115, y);
        y += 8;

        // Buyer block
        doc.setFont('helvetica', 'bold');
        doc.text('Buyer', 14, y);
        y += 5;
        doc.setFont('helvetica', 'normal');
        doc.text(inv.buyerLegalName || 'Walk-in Customer', 14, y);
        doc.text(`Payment Mode: ${payWayLabel(inv.paymentMode)}`, 115, y);
        y += 5;
        if (inv.buyerTin) doc.text(`Buyer TIN: ${inv.buyerTin}`, 14, y);
        if (inv.invoiceIndustryCode === '102' && inv.deliveryTermsCode) {
          doc.text(`Export Terms: ${inv.deliveryTermsCode}`, 115, y);
        } else if (inv.buyerAddress) {
          doc.text(inv.buyerAddress.slice(0, 48), 115, y);
        }
        y += 9;

        // Items header
        doc.setFillColor(241, 245, 249);
        doc.rect(14, y - 4, 182, 8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.text('Item', 16, y + 1);
        doc.text('Tax', 98, y + 1);
        doc.text('Qty', 124, y + 1, { align: 'right' });
        doc.text('Unit Price', 152, y + 1, { align: 'right' });
        doc.text('VAT', 174, y + 1, { align: 'right' });
        doc.text('Total', 194, y + 1, { align: 'right' });
        y += 9;

        doc.setFont('helvetica', 'normal');
        for (const it of inv.items) {
          if (y > 245) {
            doc.addPage();
            y = 18;
          }
          const calc = computeLineTotals(it.qty, it.unitPrice, it.taxCategory);
          doc.text(it.item.slice(0, 42), 16, y);
          doc.text(taxCategoryLabel(it.taxCategory).slice(0, 14), 98, y);
          doc.text(String(it.qty), 124, y, { align: 'right' });
          doc.text(it.unitPrice.toLocaleString('en-UG'), 152, y, { align: 'right' });
          doc.text(calc.tax.toLocaleString('en-UG'), 174, y, { align: 'right' });
          doc.text(calc.gross.toLocaleString('en-UG'), 194, y, { align: 'right' });
          y += 6;
        }

        y += 4;
        doc.line(14, y, 196, y);
        y += 8;

        // Totals + QR
        if (qrDataUrl) {
          doc.addImage(qrDataUrl, 'PNG', 14, y - 2, 34, 34);
          doc.setFontSize(7.5);
          doc.text('Scan to verify on URA EFRIS', 14, y + 36);
        }

        doc.setFontSize(9.5);
        doc.text('Net Amount:', 132, y + 4);
        doc.text(formatMoney(inv.netAmount, inv.currency), 194, y + 4, { align: 'right' });
        doc.text('VAT Amount:', 132, y + 11);
        doc.text(formatMoney(inv.taxAmount, inv.currency), 194, y + 11, { align: 'right' });
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Gross Total:', 132, y + 19);
        doc.text(formatMoney(inv.grossAmount, inv.currency), 194, y + 19, { align: 'right' });

        if (inv.remarks) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.text(`Remarks: ${inv.remarks.slice(0, 90)}`, 56, y + 29);
        }

        doc.save(`EFRIS_Invoice_${safeFilePart}.pdf`);
      }

      onBanner(
        'success',
        `Downloaded ${format === 'thermal' ? '80mm thermal receipt' : 'A4 tax invoice'} PDF.`
      );
    } catch {
      onBanner('error', 'Failed to generate PDF.');
    }
  };

  // Credit Note handlers
  const openCreditNoteModal = (inv: EfrisInvoiceRecord) => {
    setCnTarget(inv);
    setCnReasonCode('101');
    setCnReason('');
    setCnCancelReasonCode('101');
    setCnCancelReason('');
    setCnRemarks('');
  };

  const handleCreditNoteAction = async (action: 'apply' | 'status' | 'cancel' | 'void') => {
    if (!cnTarget) return;
    if (action === 'apply' && cnReasonCode === '105' && !cnReason.trim()) {
      onBanner('error', 'Reason text is required when reason code is 105 (Others).');
      return;
    }
    if (action === 'cancel' && cnCancelReasonCode === '103' && !cnCancelReason.trim()) {
      onBanner('error', 'Reason text is required when cancelling with code 103 (Other reasons).');
      return;
    }

    setIsSubmittingCn(true);
    const res = await IntegrationsService.creditNoteAction({
      action,
      invoiceRecordId: cnTarget.id,
      oriInvoiceNo: cnTarget.invoiceNo,
      reasonCode: action === 'cancel' ? cnCancelReasonCode : cnReasonCode,
      reason:
        action === 'cancel'
          ? cnCancelReason.trim() || undefined
          : cnReason.trim() || undefined,
      remarks: cnRemarks.trim() || undefined,
      referenceNo: cnTarget.creditNoteRefNo,
    });
    setIsSubmittingCn(false);
    reloadLocal();
    if (res.ok) {
      if (res.invoice) setCnTarget(res.invoice);
      onBanner('success', res.message);
    } else {
      onBanner('error', res.message);
    }
  };

  // Live URA Invoice Query handler (T106/T108)
  const handleQueryUraInvoices = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsQueryingUra(true);
    setUraQueryRecords([]);
    setUraQueryDetail(null);
    setUraQueryMessage('');
    const res = await IntegrationsService.queryUraInvoices({
      invoiceNo: uraQueryFdn.trim() || undefined,
      detail: Boolean(uraQueryFdn.trim() && uraQueryLoadDetail),
      startDate: uraQueryStartDate || undefined,
      endDate: uraQueryEndDate || undefined,
      pageNo: 1,
      pageSize: 20,
    });
    setIsQueryingUra(false);
    setUraQueryMessage(res.message);
    if (res.ok) {
      if (res.detail) setUraQueryDetail(res.detail);
      if (res.records) setUraQueryRecords(res.records);
    } else {
      onBanner('error', res.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Workspace Header & Sub-Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              URA EFRIS (v24.0.1)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              <span className={config.connected ? 'text-emerald-700 dark:text-emerald-400 font-medium' : ''}>
                {config.connected ? 'Connected' : 'Not connected'}
              </span>
              {' · '}
              <span>{config.environment === 'production' ? 'Production' : 'Sandbox'}</span>
              {config.tin && (
                <>
                  {' · '}
                  <span>TIN {config.tin}</span>
                </>
              )}
              {config.deviceNo && (
                <>
                  {' · '}
                  <span>Device {config.deviceNo}</span>
                </>
              )}
            </p>
          </div>
          {config.connected && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting}
                className={btnSecondaryClass}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                <span>Test</span>
              </button>
              <button
                type="button"
                onClick={handleSyncDictionaries}
                disabled={isSyncingDict}
                className={btnSecondaryClass}
              >
                <Download className={`w-3.5 h-3.5 ${isSyncingDict ? 'animate-spin' : ''}`} />
                <span>Sync Dictionaries</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-6 border-t border-slate-200 dark:border-slate-800 -mx-5 px-5 overflow-x-auto">
          {(
            [
              { id: 'setup', label: 'Setup & Credentials' },
              { id: 'goods', label: `Goods & Stock (${mappings.length})` },
              { id: 'invoices', label: `Invoices & Credit Notes (${invoices.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                activeTab === t.id
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: SETUP & CREDENTIALS                                        */}
      {/* ================================================================= */}
      {activeTab === 'setup' && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5"
        >
          {/* Mode & Environment */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Integration Mode</label>
              <select
                value={config.integrationMode}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    integrationMode: e.target.value as 'system_to_system' | 'efris_middleware',
                  }))
                }
                className={inputClass}
              >
                <option value="system_to_system">Online Direct (System-to-System RSA + AES)</option>
                <option value="efris_middleware">Offline Mode Enabler / Middleware</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>URA Environment</label>
              <select
                value={config.environment}
                onChange={(e) =>
                  handleEnvironmentChange(e.target.value as 'sandbox' | 'production')
                }
                className={inputClass}
              >
                <option value="sandbox">Sandbox (efristest.ura.go.ug)</option>
                <option value="production">Production (efrisws.ura.go.ug)</option>
              </select>
            </div>
          </div>

          {/* Endpoint URL */}
          <div>
            <label className={labelClass}>API Endpoint URL (HTTPS)</label>
            <input
              type="url"
              value={config.endpointUrl || ''}
              onChange={(e) => setConfig((prev) => ({ ...prev, endpointUrl: e.target.value }))}
              placeholder={config.environment === 'production' ? EFRIS_PRODUCTION_URL : EFRIS_SANDBOX_URL}
              className={`${inputClass} font-mono text-xs`}
            />
          </div>

          {/* Core Taxpayer Identifiers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Taxpayer TIN (10 digits) *</label>
              <input
                type="text"
                required
                value={config.tin}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, tin: e.target.value.replace(/\D/g, '').slice(0, 10) }))
                }
                placeholder="1000000000"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>EFRIS Device No. *</label>
              <input
                type="text"
                required
                value={config.deviceNo}
                onChange={(e) => setConfig((prev) => ({ ...prev, deviceNo: e.target.value.trim() }))}
                placeholder="TCS0000000000"
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
            <div>
              <label className={labelClass}>NIN / BRN</label>
              <input
                type="text"
                value={config.ninBrn || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, ninBrn: e.target.value }))}
                placeholder="Business Reg. or NIN"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Legal Name *</label>
              <input
                type="text"
                required
                value={config.legalName}
                onChange={(e) => setConfig((prev) => ({ ...prev, legalName: e.target.value }))}
                placeholder="Registered taxpayer name"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Business / Trading Name</label>
              <input
                type="text"
                value={config.businessName || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, businessName: e.target.value }))}
                placeholder={business.name}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Operator Name</label>
              <input
                type="text"
                value={config.operatorName || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, operatorName: e.target.value }))}
                placeholder="Cashier / Admin"
                className={inputClass}
              />
            </div>
          </div>

          {/* Branch Info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Branch ID</label>
              <input
                type="text"
                value={config.branchId || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, branchId: e.target.value }))}
                placeholder="Optional URA branch ID"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>Branch Code</label>
              <input
                type="text"
                value={config.branchCode || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, branchCode: e.target.value }))}
                placeholder="00"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Branch Name</label>
              <input
                type="text"
                value={config.branchName || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, branchName: e.target.value }))}
                placeholder="Main Branch"
                className={inputClass}
              />
            </div>
          </div>

          {/* Contact & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Email Address</label>
              <input
                type="email"
                value={config.emailAddress || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, emailAddress: e.target.value }))}
                placeholder="tax@business.ug"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Mobile Phone</label>
              <input
                type="text"
                value={config.mobilePhone || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, mobilePhone: e.target.value }))}
                placeholder="0772000000"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>Line Phone</label>
              <input
                type="text"
                value={config.linePhone || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, linePhone: e.target.value }))}
                placeholder="0414000000"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Address</label>
              <input
                type="text"
                value={config.address || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="Plot, Street, Kampala"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Place of Business</label>
              <input
                type="text"
                value={config.placeOfBusiness || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, placeOfBusiness: e.target.value }))}
                placeholder="Nakawa / Central"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Longitude</label>
              <input
                type="text"
                value={config.longitude || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, longitude: e.target.value }))}
                placeholder="32.5825"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass}>Latitude</label>
              <input
                type="text"
                value={config.latitude || ''}
                onChange={(e) => setConfig((prev) => ({ ...prev, latitude: e.target.value }))}
                placeholder="0.3476"
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          {/* Credentials Block */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            {config.integrationMode === 'system_to_system' ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>RSA-2048 Private Key (PKCS#8 / PKCS#1 PEM)</span>
                    {config.hasRsaPrivateKey && (
                      <span className="text-emerald-700 dark:text-emerald-400 font-normal">
                        · Saved on server ({config.rsaKeyHint || 'masked'})
                      </span>
                    )}
                  </label>
                  <button
                    type="button"
                    onClick={() => pemFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload .pem / .key</span>
                  </button>
                  <input
                    ref={pemFileInputRef}
                    type="file"
                    accept=".pem,.key,.txt"
                    className="hidden"
                    onChange={handlePemFileSelected}
                  />
                </div>
                <textarea
                  rows={4}
                  value={rsaKeyInput}
                  onChange={(e) => setRsaKeyInput(e.target.value)}
                  placeholder={
                    config.hasRsaPrivateKey
                      ? 'Leave blank to keep the existing server-stored private key, or paste a new PEM to replace it.'
                      : '-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----'
                  }
                  className={`${inputClass} font-mono text-xs`}
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Your private key is transmitted over HTTPS and stored only on the server. It is never saved in browser storage or backups.
                </p>
              </div>
            ) : (
              <div>
                <label className={labelClass}>
                  Gateway API Secret (optional)
                  {config.hasApiSecret && (
                    <span className="text-emerald-700 dark:text-emerald-400 font-normal ml-1.5">
                      · Saved ({config.secretHint || 'masked'})
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={apiSecretInput}
                  onChange={(e) => setApiSecretInput(e.target.value)}
                  placeholder={
                    config.hasApiSecret
                      ? 'Leave blank to keep existing server secret'
                      : 'Optional bearer/API secret for your Offline Mode Enabler proxy'
                  }
                  className={inputClass}
                />
              </div>
            )}
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.vatRegistered)}
                onChange={(e) => setConfig((prev) => ({ ...prev, vatRegistered: e.target.checked }))}
                className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500"
              />
              <span>
                <span className="font-semibold block">VAT registered</span>
                <span className="text-slate-500 dark:text-slate-400">Issues Tax Invoices (kind 1)</span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.autoSyncProducts)}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, autoSyncProducts: e.target.checked }))
                }
                className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500"
              />
              <span>
                <span className="font-semibold block">Auto-sync products</span>
                <span className="text-slate-500 dark:text-slate-400">Upload stock edits via T130</span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.autoFiscalizeReceipts)}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, autoFiscalizeReceipts: e.target.checked }))
                }
                className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500"
              />
              <span>
                <span className="font-semibold block">Auto-fiscalize sales</span>
                <span className="text-slate-500 dark:text-slate-400">Groups lines into T109</span>
              </span>
            </label>
          </div>

          {/* Unboxed Dictionary Summary Line */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 tabular-nums space-y-1">
            <div>
              <span className="font-medium text-slate-700 dark:text-slate-300">Cached dictionaries:</span>{' '}
              <span>v{dictionaries?.dictionaryVersion || config.dictionaryVersion || '—'}</span>
              {' · '}
              <span>{dictionaries?.units?.length || 0} units</span>
              {' · '}
              <span>{dictionaries?.categoriesCount || 0} live categories</span>
              {' · '}
              <span>{dictionaries?.exciseDuties?.length || 0} excise codes</span>
              {' · '}
              <span>{dictionaries?.branches?.length || 0} branches</span>
              {' · '}
              <span>{dictionaries?.customsPackUnits?.length || 0} customs pack units</span>
              {' · '}
              <span>{dictionaries?.customsPieceUnits?.length || 0} customs piece units</span>
              {' · '}
              <span>{dictionaries?.deliveryTerms?.length || URA_DELIVERY_TERMS.length} delivery terms</span>
              {' · '}
              <span>CN max {dictionaries?.creditNoteMaxDays ?? 90} days</span>
              {' · '}
              <span>Last tested {formatDateTime(config.lastTestedAt)}</span>
            </div>
            <div>
              <span className="font-medium text-slate-700 dark:text-slate-300">Built-in URA reference catalog:</span>{' '}
              <span>
                {(dictionaries?.catalogTotalCount || catalogLoadedCount || URA_CATALOG_EXPECTED_COUNT).toLocaleString('en-UG')}{' '}
                goods &amp; services codes
              </span>
              {' · '}
              <span>
                {URA_CUSTOMS_PACKAGE_UNITS.length} package + {URA_CUSTOMS_SUPPLEMENTARY_UNITS.length} supplementary customs units
              </span>
              {' · '}
              <span>{URA_DELIVERY_TERMS.length} Incoterms</span>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" disabled={isSavingConfig} className={btnPrimaryClass}>
                {isSavingConfig && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save & Verify</span>
              </button>
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting}
                className={btnSecondaryClass}
              >
                {isTesting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Test Connection</span>
              </button>
              <button
                type="button"
                onClick={handleSyncDictionaries}
                disabled={isSyncingDict}
                className={btnSecondaryClass}
              >
                {isSyncingDict && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Sync URA Dictionaries</span>
              </button>
            </div>

            {config.connected &&
              (confirmDisconnect ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">Disconnect EFRIS?</span>
                  <button type="button" onClick={handleDisconnect} className={btnDangerClass}>
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(false)}
                    className={btnSecondaryClass}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(true)}
                  className={btnDangerClass}
                >
                  <Unplug className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              ))}
          </div>
        </form>
      )}

      {/* ================================================================= */}
      {/* TAB 2: GOODS & STOCK                                              */}
      {/* ================================================================= */}
      {activeTab === 'goods' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={goodsSearch}
                  onChange={(e) => setGoodsSearch(e.target.value)}
                  placeholder="Search product, SKU, code..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 w-56"
                />
              </div>
              <div className="flex items-center gap-1 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5">
                {(['all', 'pending', 'synced', 'error'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setGoodsFilter(f)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                      goodsFilter === f
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowInquiryModal(true);
                  setInquiryResults([]);
                }}
                className={btnSecondaryClass}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Inquire URA Goods</span>
              </button>
              <button
                type="button"
                onClick={handleSyncAllProducts}
                disabled={isSyncingAllGoods || mappings.length === 0}
                className={btnPrimaryClass}
              >
                {isSyncingAllGoods && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Sync All</span>
              </button>
            </div>
          </div>

          {mappings.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No products found in your catalog yet. Add stock items or import existing goods from URA.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button type="button" onClick={onOpenInventoryStock} className={btnPrimaryClass}>
                  Open Stock
                </button>
                <button
                  type="button"
                  onClick={() => setShowInquiryModal(true)}
                  className={btnSecondaryClass}
                >
                  Inquire URA Goods
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide text-[11px]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Product / SKU</th>
                    <th className="px-3 py-2.5 font-semibold">UNSPSC Category</th>
                    <th className="px-3 py-2.5 font-semibold">Measure Unit</th>
                    <th className="px-3 py-2.5 font-semibold">Tax</th>
                    <th className="px-3 py-2.5 font-semibold">Excise</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Stock</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Price</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredMappings.map((m) => (
                    <tr
                      key={m.productId}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3 py-2.5 align-top">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {m.productName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {m.sku}
                          {m.uraGoodsCode && m.uraGoodsCode !== m.sku ? ` · URA ${m.uraGoodsCode}` : ''}
                          {' · '}
                          <span className="font-sans">{m.isService ? 'Service' : 'Goods'}</span>
                          {!m.isService &&
                            m.haveCustomsUnit === '101' &&
                            Array.isArray(m.customsUnitList) &&
                            m.customsUnitList.length > 0 && (
                              <span className="font-sans">
                                {' · '}
                                {m.customsUnitList.length} export unit
                                {m.customsUnitList.length === 1 ? '' : 's'}
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <button
                          type="button"
                          onClick={() => openCategoryPicker(m.productId)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400 group-hover:underline">
                            {m.commodityCode}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                            {m.commodityName}
                          </div>
                        </button>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <select
                          value={m.measureUnitCode}
                          onChange={(e) => {
                            const picked = unitOptions.find((u) => u.code === e.target.value);
                            updateMapping(m.productId, {
                              measureUnitCode: e.target.value,
                              measureUnitLabel: picked?.label || e.target.value,
                            });
                          }}
                          className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white max-w-[155px]"
                        >
                          {unitOptions.map((u) => (
                            <option key={u.code} value={u.code}>
                              {u.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <select
                          value={m.taxCategory}
                          onChange={(e) => {
                            const taxCat = e.target.value as EfrisTaxCategory;
                            updateMapping(m.productId, {
                              taxCategory: taxCat,
                              taxRate: taxCat === 'ZERO_RATED' || taxCat === 'EXEMPT' ? 0 : 18,
                            });
                          }}
                          className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                        >
                          <option value="STANDARD">Standard 18%</option>
                          <option value="ZERO_RATED">Zero 0%</option>
                          <option value="EXEMPT">Exempt</option>
                          <option value="DEEMED">Deemed 18%</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <div className="space-y-1">
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={m.haveExciseTax === '101'}
                              onChange={(e) =>
                                updateMapping(m.productId, {
                                  haveExciseTax: e.target.checked ? '101' : '102',
                                  exciseDutyCode: e.target.checked
                                    ? m.exciseDutyCode || exciseOptions[0]?.code
                                    : undefined,
                                  exciseDutyName: e.target.checked
                                    ? m.exciseDutyName || exciseOptions[0]?.name
                                    : undefined,
                                })
                              }
                              className="rounded border-slate-300 dark:border-slate-700 text-blue-600"
                            />
                            <span>Excise</span>
                          </label>
                          {m.haveExciseTax === '101' && (
                            <select
                              value={m.exciseDutyCode || ''}
                              onChange={(e) => {
                                const hit = exciseOptions.find((x) => x.code === e.target.value);
                                updateMapping(m.productId, {
                                  exciseDutyCode: e.target.value,
                                  exciseDutyName: hit?.name || e.target.value,
                                });
                              }}
                              className="block px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white max-w-[160px]"
                            >
                              {exciseOptions.map((ex) => (
                                <option key={ex.code} value={ex.code}>
                                  {ex.code} — {ex.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {m.isService ? '—' : Number(m.stockQty ?? 0).toLocaleString('en-UG')}
                      </td>
                      <td className="px-3 py-2.5 align-top text-right tabular-nums font-medium text-slate-900 dark:text-white">
                        {formatMoney(m.sellingPrice, currency)}
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <div className={`font-medium ${statusTextClass(m.syncStatus)}`}>
                          {statusLabel(m.syncStatus)}
                        </div>
                        {m.lastError && (
                          <div className="text-[11px] text-red-600 dark:text-red-400 max-w-[160px] truncate" title={m.lastError}>
                            {m.lastError}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSyncSingleProduct(m)}
                            disabled={syncingProductId === m.productId}
                            className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                          >
                            {syncingProductId === m.productId ? 'Syncing...' : 'Sync'}
                          </button>
                          {!m.isService && (
                            <>
                              <button
                                type="button"
                                onClick={() => openCustomsModal(m)}
                                className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                {m.haveCustomsUnit === '101' && m.customsUnitList?.length
                                  ? `Export Units (${m.customsUnitList.length})`
                                  : 'Export Units'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openStockModal(m)}
                                className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                Adjust Stock
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: INVOICES & CREDIT NOTES                                    */}
      {/* ================================================================= */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          {/* New Fiscal Invoice Builder (T109) */}
          <form
            onSubmit={handleIssueInvoice}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                New Fiscal Invoice (T109)
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Tax-inclusive pricing · URA truncate-2 math
                {invoiceIndustryCode === '102' ? ' · Export mode (excise disabled)' : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className={labelClass}>Industry</label>
                <select
                  value={invoiceIndustryCode}
                  onChange={(e) => setInvoiceIndustryCode(e.target.value as '101' | '102')}
                  className={inputClass}
                >
                  <option value="101">101 — General Industry</option>
                  <option value="102">102 — Export</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Buyer Type</label>
                <select
                  value={buyerType}
                  onChange={(e) => setBuyerType(e.target.value as '0' | '1' | '2' | '3')}
                  className={inputClass}
                >
                  {BUYER_TYPES.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className={labelClass}>
                  Buyer TIN {(buyerType === '0' || buyerType === '3') && '*'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={buyerTin}
                    onChange={(e) => setBuyerTin(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit buyer TIN"
                    className={`${inputClass} tabular-nums`}
                  />
                  <button
                    type="button"
                    onClick={handleLookupTin}
                    disabled={isLookingUpTin}
                    className={`${btnSecondaryClass} whitespace-nowrap`}
                  >
                    {isLookingUpTin && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Verify TIN</span>
                  </button>
                </div>
              </div>
              <div>
                <label className={labelClass}>Payment Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className={inputClass}
                >
                  {payWayOptions.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} — {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {invoiceIndustryCode === '102' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                <div>
                  <label className={labelClass}>Delivery Terms (Incoterm) *</label>
                  <select
                    value={deliveryTermsCode}
                    onChange={(e) => setDeliveryTermsCode(e.target.value)}
                    className={inputClass}
                    required
                  >
                    {deliveryTermOptions.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.code} — {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-1 lg:col-span-2 flex items-end">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pb-2">
                    Export invoices (102) require buyer legal name, Incoterm, net weight (KGM), piece quantity, and piece measure unit on every line. Excise duty is automatically excluded (URA rule 2852).
                  </p>
                </div>
              </div>
            )}

            {tinLookupResult && (
              <div className="text-xs text-slate-600 dark:text-slate-300 border-t border-b border-slate-200 dark:border-slate-800 py-2.5 space-y-1">
                <div>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">Verified:</span>{' '}
                  {tinLookupResult.legalName}
                  {tinLookupResult.taxpayerType === '202' ? ' · Non-Individual' : ' · Individual'}
                  {tinLookupResult.governmentTIN === '1' ? ' · Government TIN' : ''}
                  {tinLookupResult.exemption?.taxpayerType
                    ? ` · Exemption status ${tinLookupResult.exemption.taxpayerType}`
                    : ''}
                </div>
                {tinLookupResult.exemption?.deemedAndExemptProjectList &&
                  tinLookupResult.exemption.deemedAndExemptProjectList.length > 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Projects:{' '}
                      {tinLookupResult.exemption.deemedAndExemptProjectList
                        .map((pr) => `${pr.projectName} (${pr.deemedExemptCode})`)
                        .join(', ')}
                    </div>
                  )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={labelClass}>
                  Buyer Legal Name {invoiceIndustryCode === '102' && '*'}
                </label>
                <input
                  type="text"
                  value={buyerLegalName}
                  onChange={(e) => setBuyerLegalName(e.target.value)}
                  placeholder="Customer / Company name"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Buyer NIN / BRN</label>
                <input
                  type="text"
                  value={buyerNinBrn}
                  onChange={(e) => setBuyerNinBrn(e.target.value)}
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Buyer Mobile</label>
                <input
                  type="text"
                  value={buyerMobilePhone}
                  onChange={(e) => setBuyerMobilePhone(e.target.value)}
                  placeholder="07..."
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Buyer Email</label>
                <input
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="buyer@email.ug"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Line Items
                </span>
                <button
                  type="button"
                  onClick={() => setDraftLines((prev) => [...prev, newDraftLine()])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add item</span>
                </button>
              </div>

              <div className="space-y-2">
                {draftLines.map((line) => {
                  const calc = computeLineTotals(
                    Number(line.qty || 0),
                    Number(line.unitPrice || 0),
                    line.taxCategory
                  );
                  return (
                    <div
                      key={line.key}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end border border-slate-200 dark:border-slate-800 rounded-lg p-3"
                    >
                      <div className="md:col-span-3">
                        <label className={labelClass}>Catalog Item</label>
                        <select
                          value={line.productId}
                          onChange={(e) => handleSelectDraftProduct(line.key, e.target.value)}
                          className={inputClass}
                        >
                          <option value="">Custom item...</option>
                          {mappings.map((m) => (
                            <option key={m.productId} value={m.productId}>
                              {m.productName} ({m.sku})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <label className={labelClass}>Item Name *</label>
                        <input
                          type="text"
                          required
                          value={line.item}
                          onChange={(e) =>
                            setDraftLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, item: e.target.value } : l
                              )
                            )
                          }
                          placeholder="Product name"
                          className={inputClass}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className={labelClass}>Code / SKU *</label>
                        <input
                          type="text"
                          required
                          value={line.itemCode}
                          onChange={(e) =>
                            setDraftLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, itemCode: e.target.value } : l
                              )
                            )
                          }
                          placeholder="SKU-001"
                          className={`${inputClass} font-mono text-xs`}
                        />
                      </div>
                      <div className="md:col-span-1">
                        <label className={labelClass}>Qty *</label>
                        <input
                          type="number"
                          step="any"
                          min="0.0001"
                          required
                          value={line.qty}
                          onChange={(e) =>
                            setDraftLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, qty: e.target.value } : l
                              )
                            )
                          }
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className={labelClass}>Unit Price *</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          value={line.unitPrice}
                          onChange={(e) =>
                            setDraftLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, unitPrice: e.target.value } : l
                              )
                            )
                          }
                          placeholder="0"
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                      <div className="md:col-span-2 flex items-end gap-2">
                        <div className="flex-1 min-w-0">
                          <label className={labelClass}>Tax</label>
                          <select
                            value={line.taxCategory}
                            onChange={(e) =>
                              setDraftLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key
                                    ? { ...l, taxCategory: e.target.value as EfrisTaxCategory }
                                    : l
                                )
                              )
                            }
                            className={inputClass}
                          >
                            <option value="STANDARD">18%</option>
                            <option value="ZERO_RATED">0%</option>
                            <option value="EXEMPT">Exempt</option>
                            <option value="DEEMED">Deemed</option>
                          </select>
                        </div>
                        {draftLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftLines((prev) => prev.filter((l) => l.key !== line.key))
                            }
                            aria-label="Remove item"
                            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {invoiceIndustryCode === '102' && (
                        <div className="md:col-span-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 mt-1 border-t border-slate-200 dark:border-slate-800">
                          <div>
                            <label className={labelClass}>Total Weight (KGM) *</label>
                            <input
                              type="number"
                              step="any"
                              min="0.0001"
                              required
                              value={line.totalWeight || ''}
                              onChange={(e) =>
                                setDraftLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key ? { ...l, totalWeight: e.target.value } : l
                                  )
                                )
                              }
                              placeholder="e.g. 25.5"
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>Piece Qty *</label>
                            <input
                              type="number"
                              step="any"
                              min="0.0001"
                              required
                              value={line.pieceQty || ''}
                              onChange={(e) =>
                                setDraftLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key ? { ...l, pieceQty: e.target.value } : l
                                  )
                                )
                              }
                              placeholder="e.g. 10"
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>Piece Measure Unit *</label>
                            <input
                              type="text"
                              list={`efris-piece-units-${line.key}`}
                              required
                              value={line.pieceMeasureUnit || ''}
                              onChange={(e) =>
                                setDraftLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key
                                      ? { ...l, pieceMeasureUnit: e.target.value.toUpperCase() }
                                      : l
                                  )
                                )
                              }
                              placeholder="PCE, KGM, CT..."
                              className={`${inputClass} font-mono text-xs uppercase`}
                            />
                            <datalist id={`efris-piece-units-${line.key}`}>
                              {customsPieceUnitOptions.map((u) => (
                                <option key={u.code} value={u.code}>
                                  {u.name}
                                </option>
                              ))}
                            </datalist>
                          </div>
                          <div>
                            <label className={labelClass}>HS Code (optional)</label>
                            <input
                              type="text"
                              value={line.hsCode || ''}
                              onChange={(e) =>
                                setDraftLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key ? { ...l, hsCode: e.target.value } : l
                                  )
                                )
                              }
                              placeholder="e.g. 09011100"
                              className={`${inputClass} font-mono text-xs`}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>HS Name (optional)</label>
                            <input
                              type="text"
                              value={line.hsName || ''}
                              onChange={(e) =>
                                setDraftLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key ? { ...l, hsName: e.target.value } : l
                                  )
                                )
                              }
                              placeholder="HS description"
                              className={inputClass}
                            />
                          </div>
                        </div>
                      )}
                      <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                        <button
                          type="button"
                          onClick={() => openCategoryPicker(`draft:${line.key}`)}
                          className="text-blue-600 dark:text-blue-400 hover:underline font-mono cursor-pointer"
                        >
                          Category: {line.goodsCategoryId} ({line.goodsCategoryName})
                        </button>
                        <div className="tabular-nums">
                          Line total: <strong className="text-slate-800 dark:text-slate-200">{formatMoney(calc.gross, currency)}</strong>
                          {' · '}VAT: {formatMoney(calc.tax, currency)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="md:col-span-2">
                <label className={labelClass}>Remarks</label>
                <input
                  type="text"
                  value={invoiceRemarks}
                  onChange={(e) => setInvoiceRemarks(e.target.value)}
                  placeholder="Optional invoice note"
                  className={inputClass}
                />
              </div>
              <div className="text-right space-y-1 tabular-nums text-xs">
                <div className="text-slate-500 dark:text-slate-400">
                  Net {formatMoney(draftSummary.net, currency)} · VAT{' '}
                  {formatMoney(draftSummary.tax, currency)}
                </div>
                <div className="text-base font-bold text-slate-900 dark:text-white">
                  Gross {formatMoney(draftSummary.gross, currency)}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={isIssuingInvoice} className={btnPrimaryClass}>
                {isIssuingInvoice && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Issue Fiscal Invoice</span>
              </button>
            </div>
          </form>

          {/* Fiscalized Invoices Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Fiscalized Invoices
              </h3>
              <button
                type="button"
                onClick={handleRefreshInvoices}
                disabled={isRefreshingInvoices}
                className={btnSecondaryClass}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingInvoices ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {invoices.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No fiscalized invoices yet. Issue one above or enable Auto-fiscalize sales.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide text-[11px]">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">FDN / Ref</th>
                      <th className="px-3 py-2.5 font-semibold">Buyer</th>
                      <th className="px-3 py-2.5 font-semibold">Issued</th>
                      <th className="px-3 py-2.5 font-semibold">Pay Mode</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Gross</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {invoices.map((inv) => (
                      <tr
                        key={inv.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-3 py-2.5 align-top">
                          <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                            {inv.invoiceNo || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {inv.referenceNo}
                            {inv.invoiceIndustryCode === '102' && (
                              <span className="font-sans">
                                {' · '}Export{inv.deliveryTermsCode ? ` (${inv.deliveryTermsCode})` : ''}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <div className="text-slate-800 dark:text-slate-200">
                            {inv.buyerLegalName || 'Walk-in Customer'}
                          </div>
                          {inv.buyerTin && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              TIN {inv.buyerTin}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 align-top text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {formatDateTime(inv.issuedAt)}
                        </td>
                        <td className="px-3 py-2.5 align-top text-slate-600 dark:text-slate-400">
                          {payWayLabel(inv.paymentMode)}
                        </td>
                        <td className="px-3 py-2.5 align-top text-right font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {formatMoney(inv.grossAmount, inv.currency)}
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <div className={`font-medium ${statusTextClass(inv.status)}`}>
                            {statusLabel(inv.status)}
                          </div>
                          {inv.creditNoteNo && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              CN {inv.creditNoteNo}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openQrModal(inv)}
                              title="View QR code"
                              className="p-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => exportInvoicePdf(inv, 'a4')}
                              title="Download A4 Tax Invoice PDF"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-medium cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>A4</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => exportInvoicePdf(inv, 'thermal')}
                              title="Download 80mm Thermal Receipt PDF"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-medium cursor-pointer"
                            >
                              <Printer className="w-3 h-3" />
                              <span>80mm</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openCreditNoteModal(inv)}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-medium cursor-pointer"
                            >
                              Credit Note
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Query Live URA Invoices Panel (T106 / T108) */}
          <form
            onSubmit={handleQueryUraInvoices}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Query Live URA Invoices (T106 / T108)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label className={labelClass}>FDN / Invoice No.</label>
                <input
                  type="text"
                  value={uraQueryFdn}
                  onChange={(e) => setUraQueryFdn(e.target.value)}
                  placeholder="Optional exact FDN"
                  className={`${inputClass} font-mono text-xs`}
                />
              </div>
              <div>
                <label className={labelClass}>Start Date</label>
                <input
                  type="date"
                  value={uraQueryStartDate}
                  onChange={(e) => setUraQueryStartDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>End Date</label>
                <input
                  type="date"
                  value={uraQueryEndDate}
                  onChange={(e) => setUraQueryEndDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="flex items-center gap-3">
                <button type="submit" disabled={isQueryingUra} className={btnPrimaryClass}>
                  {isQueryingUra && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Query URA</span>
                </button>
              </div>
            </div>
            {uraQueryFdn.trim() && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={uraQueryLoadDetail}
                  onChange={(e) => setUraQueryLoadDetail(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-blue-600"
                />
                <span>Load full T108 invoice detail</span>
              </label>
            )}

            {uraQueryMessage && (
              <p className="text-xs text-slate-600 dark:text-slate-400">{uraQueryMessage}</p>
            )}

            {uraQueryDetail && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-white">
                  T108 Detail — FDN {uraQueryDetail?.basicInformation?.invoiceNo || uraQueryFdn}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-600 dark:text-slate-300 tabular-nums">
                  <div>Antifake: {uraQueryDetail?.basicInformation?.antifakeCode || '—'}</div>
                  <div>Issued: {uraQueryDetail?.basicInformation?.issuedDate || '—'}</div>
                  <div>
                    Gross:{' '}
                    {uraQueryDetail?.summary?.grossAmount
                      ? `${uraQueryDetail?.basicInformation?.currency || currency} ${uraQueryDetail.summary.grossAmount}`
                      : '—'}
                  </div>
                  <div>Buyer: {uraQueryDetail?.buyerDetails?.buyerLegalName || '—'}</div>
                  <div>Buyer TIN: {uraQueryDetail?.buyerDetails?.buyerTin || '—'}</div>
                  <div>Items: {Array.isArray(uraQueryDetail?.goodsDetails) ? uraQueryDetail.goodsDetails.length : 0}</div>
                </div>
              </div>
            )}

            {uraQueryRecords.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[11px] uppercase">
                    <tr>
                      <th className="px-3 py-2 font-semibold">FDN</th>
                      <th className="px-3 py-2 font-semibold">Issued</th>
                      <th className="px-3 py-2 font-semibold">Buyer</th>
                      <th className="px-3 py-2 font-semibold text-right">Gross</th>
                      <th className="px-3 py-2 font-semibold text-right">Tax</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {uraQueryRecords.map((rec, idx) => (
                      <tr key={rec.invoiceNo || rec.id || idx}>
                        <td className="px-3 py-2 font-mono text-slate-900 dark:text-white tabular-nums">
                          {rec.invoiceNo || '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-400 tabular-nums">
                          {rec.issuedDate || '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                          {rec.buyerLegalName || '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums text-slate-900 dark:text-white">
                          {rec.currency || currency} {rec.grossAmount ?? '0'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-400">
                          {rec.taxAmount ?? '0'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </form>

          {/* Recent Fiscal Activity Log */}
          {logs.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                Recent Fiscal Activity
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {logs.slice(0, 15).map((log) => (
                  <div
                    key={log.id}
                    className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] uppercase text-slate-500 dark:text-slate-400">
                        {log.actionType.replace(/_/g, ' ')}
                      </span>
                      {' · '}
                      <span className="text-slate-800 dark:text-slate-200">{log.message}</span>
                    </div>
                    <div className="flex items-center gap-2 whitespace-nowrap tabular-nums">
                      <span className={`font-medium capitalize ${statusTextClass(log.status)}`}>
                        {log.status}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: UNSPSC COMMODITY CATEGORY PICKER                           */}
      {/* ================================================================= */}
      {categoryTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Select URA UNSPSC Commodity Category
              </h3>
              <button
                type="button"
                onClick={() => setCategoryTargetId(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  autoFocus
                  value={categoryQuery}
                  onChange={(e) => setCategoryQuery(e.target.value)}
                  placeholder="Search by code or description (e.g. water, cement, software)..."
                  className={inputClass}
                />
                <div className="flex items-center gap-1 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 shrink-0">
                  {(['all', 'goods', 'service'] as const).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setCategoryTypeFilter(tp)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                        categoryTypeFilter === tp
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tp === 'service' ? 'Services' : tp === 'goods' ? 'Goods' : 'All'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={categorySegmentFilter}
                    onChange={(e) => setCategorySegmentFilter(e.target.value)}
                    className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white max-w-[260px]"
                  >
                    <option value="">All segments ({catalogSegments.length || 66})</option>
                    {catalogSegments.map((seg) => (
                      <option key={seg} value={seg}>
                        {seg}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={categoryLeafOnly}
                      onChange={(e) => setCategoryLeafOnly(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-700 text-blue-600"
                    />
                    <span>Leaf nodes only</span>
                  </label>
                </div>
                <span className="tabular-nums whitespace-nowrap">
                  {categoryMeta.total.toLocaleString('en-UG')} matches ·{' '}
                  {(categoryMeta.catalogTotal || URA_CATALOG_EXPECTED_COUNT).toLocaleString('en-UG')} URA codes
                  {categoryMeta.cachedTotal > 0 ? ` · ${categoryMeta.cachedTotal} live` : ''}
                </span>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
              {isSearchingCategories || isLoadingCatalog ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {isLoadingCatalog ? 'Loading official URA goods & services catalog...' : 'Searching...'}
                </div>
              ) : categoryResults.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No matching categories found.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const fallback = UGA_COMMODITY_CODES.map((c) => ({
                        code: c.code,
                        name: c.name,
                        taxCategory: 'STANDARD' as EfrisTaxCategory,
                        isLeafNode: true,
                        isService: c.isService,
                        source: 'ura_catalog' as const,
                      }));
                      setCategoryResults(fallback);
                    }}
                    className={btnSecondaryClass}
                  >
                    Show default categories
                  </button>
                </div>
              ) : (
                categoryResults.map((cat) => (
                  <button
                    key={cat.code}
                    type="button"
                    onClick={() => pickCategory(cat)}
                    className="w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {cat.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        {cat.code}
                        {' · '}
                        <span className="font-sans">{cat.isService ? 'Service' : 'Goods'}</span>
                        {' · '}
                        <span className="font-sans">{taxCategoryLabel(cat.taxCategory)}</span>
                        {cat.excisable ? <span className="font-sans"> · Excisable</span> : null}
                        {cat.source === 'ura_live' ? (
                          <span className="font-sans text-emerald-700 dark:text-emerald-400"> · URA live</span>
                        ) : null}
                      </div>
                      {(cat.segmentName || cat.familyName) && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                          {cat.segmentName}
                          {cat.segmentName && cat.familyName ? ' › ' : ''}
                          {cat.familyName}
                        </div>
                      )}
                    </div>
                    <span className="text-xs font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap">
                      Select
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: INQUIRE URA GOODS (T127 + T128)                            */}
      {/* ================================================================= */}
      {showInquiryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Inquire URA Registered Goods (T127 / T128)
              </h3>
              <button
                type="button"
                onClick={() => setShowInquiryModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inquiryQuery}
                  onChange={(e) => setInquiryQuery(e.target.value)}
                  placeholder="Keyword, goods code, or leave blank for first 30..."
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={handleRunGoodsInquiry}
                  disabled={isInquiringGoods}
                  className={`${btnPrimaryClass} whitespace-nowrap`}
                >
                  {isInquiringGoods && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Fetch</span>
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inquiryIncludeStock}
                  onChange={(e) => setInquiryIncludeStock(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-blue-600"
                />
                <span>Include live stock quantities (T128)</span>
              </label>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
              {inquiryResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Click Fetch to query products registered under your URA TIN.
                </div>
              ) : (
                inquiryResults.map((rec) => (
                  <div
                    key={rec.uraGoodsId || rec.goodsCode}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {rec.goodsName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="font-mono">{rec.goodsCode}</span>
                        {' · '}
                        <span>Cat {rec.commodityCategoryCode}</span>
                        {' · '}
                        <span>{formatMoney(rec.unitPrice, currency)}</span>
                        {rec.stock !== undefined && ` · Stock ${rec.stock}`}
                        {rec.isService ? ' · Service' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => linkUraGoodToLocal(rec)}
                      className={btnSecondaryClass}
                    >
                      Link
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: STOCK MAINTAIN (T131)                                      */}
      {/* ================================================================= */}
      {stockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSubmitStockMaintain}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  URA Stock Maintain (T131)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {stockTarget.productName} · {stockTarget.uraGoodsCode || stockTarget.sku}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStockTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStockOp('101')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    stockOp === '101'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>101 — Stock-In</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStockOp('102')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    stockOp === '102'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <ArrowUpFromLine className="w-3.5 h-3.5" />
                  <span>102 — Reduction</span>
                </button>
              </div>

              {stockOp === '101' ? (
                <>
                  <div>
                    <label className={labelClass}>Stock-In Type</label>
                    <select
                      value={stockInType}
                      onChange={(e) =>
                        setStockInType(e.target.value as '101' | '102' | '103' | '104')
                      }
                      className={inputClass}
                    >
                      {STOCK_IN_TYPES.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {stockInType !== '103' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>Supplier Name *</label>
                        <input
                          type="text"
                          required
                          value={stockSupplierName}
                          onChange={(e) => setStockSupplierName(e.target.value)}
                          placeholder="Supplier legal name"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Supplier TIN</label>
                        <input
                          type="text"
                          value={stockSupplierTin}
                          onChange={(e) =>
                            setStockSupplierTin(e.target.value.replace(/\D/g, '').slice(0, 10))
                          }
                          placeholder="Optional 10 digits"
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>Production Batch No. *</label>
                        <input
                          type="text"
                          required
                          value={stockBatchNo}
                          onChange={(e) => setStockBatchNo(e.target.value)}
                          placeholder="BATCH-001"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Production Date *</label>
                        <input
                          type="date"
                          required
                          value={stockProdDate}
                          onChange={(e) => setStockProdDate(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <label className={labelClass}>Adjustment Type</label>
                  <select
                    value={stockAdjustType}
                    onChange={(e) => setStockAdjustType(e.target.value)}
                    className={inputClass}
                  >
                    {STOCK_ADJUST_TYPES.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Quantity *</label>
                  <input
                    type="number"
                    step="any"
                    min="0.0001"
                    required
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Unit Cost / Price ({currency})</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={stockUnitPrice}
                    onChange={(e) => setStockUnitPrice(e.target.value)}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>
                  Remarks {stockOp === '102' && stockAdjustType === '104' ? '*' : '(optional)'}
                </label>
                <input
                  type="text"
                  required={stockOp === '102' && stockAdjustType === '104'}
                  value={stockRemarks}
                  onChange={(e) => setStockRemarks(e.target.value)}
                  placeholder="Reason or note"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStockTarget(null)}
                className={btnSecondaryClass}
              >
                Cancel
              </button>
              <button type="submit" disabled={isSubmittingStock} className={btnPrimaryClass}>
                {isSubmittingStock && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit to URA</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: QR VERIFICATION VIEWER                                     */}
      {/* ================================================================= */}
      {qrModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-sm p-5 space-y-4 text-center">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {qrModalData.title}
              </h3>
              <button
                type="button"
                onClick={() => setQrModalData(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white p-3 rounded-lg inline-block border border-slate-200">
              <img
                src={qrModalData.dataUrl}
                alt="URA EFRIS Verification QR Code"
                className="w-56 h-56 mx-auto"
              />
            </div>

            <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
              {qrModalData.invoiceNo && (
                <div>
                  FDN: <span className="font-mono font-semibold">{qrModalData.invoiceNo}</span>
                </div>
              )}
              {qrModalData.antifakeCode && (
                <div>
                  Verification Code:{' '}
                  <span className="font-mono font-semibold">{qrModalData.antifakeCode}</span>
                </div>
              )}
              <div className="text-[11px] text-slate-500 dark:text-slate-400 break-all pt-1">
                {qrModalData.verifyUrl}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setQrModalData(null)}
              className={`${btnSecondaryClass} w-full`}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CREDIT NOTE MANAGER (T110 / T111 / T112 / T114 / T120)     */}
      {/* ================================================================= */}
      {cnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Credit Note Manager
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  FDN {cnTarget.invoiceNo || cnTarget.referenceNo} ·{' '}
                  {formatMoney(cnTarget.grossAmount, cnTarget.currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCnTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 text-xs">
              <div className="text-slate-600 dark:text-slate-300 tabular-nums">
                Status:{' '}
                <span className={`font-semibold ${statusTextClass(cnTarget.status)}`}>
                  {statusLabel(cnTarget.status)}
                </span>
                {cnTarget.creditNoteRefNo && ` · Ref ${cnTarget.creditNoteRefNo}`}
                {cnTarget.creditNoteNo && ` · CN ${cnTarget.creditNoteNo}`}
              </div>

              {cnTarget.status === 'fiscalized' && (
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div>
                    <label className={labelClass}>Reason Code (T110)</label>
                    <select
                      value={cnReasonCode}
                      onChange={(e) => setCnReasonCode(e.target.value)}
                      className={inputClass}
                    >
                      {CREDIT_NOTE_REASONS.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>
                      Reason {cnReasonCode === '105' ? '*' : '(optional)'}
                    </label>
                    <input
                      type="text"
                      value={cnReason}
                      onChange={(e) => setCnReason(e.target.value)}
                      placeholder="Explain why credit note is issued"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Remarks (optional)</label>
                    <input
                      type="text"
                      value={cnRemarks}
                      onChange={(e) => setCnRemarks(e.target.value)}
                      placeholder="Internal or buyer note"
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCreditNoteAction('apply')}
                    disabled={isSubmittingCn}
                    className={`${btnPrimaryClass} w-full`}
                  >
                    {isSubmittingCn && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Apply Credit Note (T110)</span>
                  </button>
                </div>
              )}

              {cnTarget.status === 'credit_pending' && (
                <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <button
                    type="button"
                    onClick={() => handleCreditNoteAction('status')}
                    disabled={isSubmittingCn}
                    className={`${btnPrimaryClass} w-full`}
                  >
                    {isSubmittingCn && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Poll Approval Status (T111 / T112 / T108)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreditNoteAction('void')}
                    disabled={isSubmittingCn}
                    className={`${btnDangerClass} w-full`}
                  >
                    Void Pending Application (T120)
                  </button>
                </div>
              )}

              {cnTarget.status === 'credited' && (
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div>
                    <label className={labelClass}>Cancel Reason Code (T114)</label>
                    <select
                      value={cnCancelReasonCode}
                      onChange={(e) => setCnCancelReasonCode(e.target.value)}
                      className={inputClass}
                    >
                      <option value="101">101 — Buyer refused invoice</option>
                      <option value="102">102 — Not delivered due to wrong invoice</option>
                      <option value="103">103 — Other reasons (specify)</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>
                      Cancel Reason {cnCancelReasonCode === '103' ? '*' : '(optional)'}
                    </label>
                    <input
                      type="text"
                      value={cnCancelReason}
                      onChange={(e) => setCnCancelReason(e.target.value)}
                      placeholder="Cancellation explanation"
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCreditNoteAction('cancel')}
                    disabled={isSubmittingCn}
                    className={`${btnDangerClass} w-full`}
                  >
                    {isSubmittingCn && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Cancel Approved Credit Note (T114)</span>
                  </button>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setCnTarget(null)}
                className={btnSecondaryClass}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ================================================================= */}
      {/* MODAL: CUSTOMS UNITS (EXPORT) EDITOR (T130 customsUnitList)       */}
      {/* ================================================================= */}
      {customsTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveCustomsUnits}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Customs Units (Export) — T130
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {customsTarget.productName} · {customsTarget.uraGoodsCode || customsTarget.sku}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomsTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-4">
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customsEnabled}
                  onChange={(e) => setCustomsEnabled(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 dark:border-slate-700 text-blue-600"
                />
                <span>
                  <span className="font-semibold block">
                    Enable export customs units (haveCustomsUnit = 101)
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Sends official UN/ECE codes via customsUnitList and omits commodityGoodsExtendEntity automatically per URA v24.0.1.
                  </span>
                </span>
              </label>

              {customsEnabled && (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 flex-1">
                      <div className="relative flex-1 min-w-[180px] max-w-xs">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={customsUnitSearch}
                          onChange={(e) => setCustomsUnitSearch(e.target.value)}
                          placeholder={`Filter ${filteredCustomsPackUnits.length} units by code or name...`}
                          className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white w-full"
                        />
                      </div>
                      <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden text-xs">
                        <button
                          type="button"
                          onClick={() => setCustomsUnitCategory('all')}
                          className={`px-2.5 py-1.5 font-medium cursor-pointer ${
                            customsUnitCategory === 'all'
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          All ({customsPackUnitOptions.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomsUnitCategory('package')}
                          className={`px-2.5 py-1.5 font-medium border-l border-slate-300 dark:border-slate-700 cursor-pointer ${
                            customsUnitCategory === 'package'
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          Package ({URA_CUSTOMS_PACKAGE_UNITS.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomsUnitCategory('supplementary')}
                          className={`px-2.5 py-1.5 font-medium border-l border-slate-300 dark:border-slate-700 cursor-pointer ${
                            customsUnitCategory === 'supplementary'
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          Supplementary ({URA_CUSTOMS_SUPPLEMENTARY_UNITS.length})
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomsRows((prev) => [
                          ...prev,
                          {
                            key: `cu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            customsMeasureUnit:
                              filteredCustomsPackUnits.find(
                                (u) => !prev.some((r) => r.customsMeasureUnit === u.code)
                              )?.code || 'CT',
                            packageScaledValueCustoms: '1',
                            customsScaledValue: '1',
                            customsUnitPrice: customsTarget.sellingPrice
                              ? String(customsTarget.sellingPrice)
                              : '',
                          },
                        ])
                      }
                      className={btnSecondaryClass}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Customs Unit</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {customsRows.map((row) => {
                      const unitChoices = filteredCustomsPackUnits.some(
                        (u) => u.code === row.customsMeasureUnit
                      )
                        ? filteredCustomsPackUnits
                        : [
                            ...customsPackUnitOptions.filter(
                              (u) => u.code === row.customsMeasureUnit
                            ),
                            ...filteredCustomsPackUnits,
                          ];
                      return (
                        <div
                          key={row.key}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end border border-slate-200 dark:border-slate-800 rounded-lg p-3"
                        >
                          <div className="sm:col-span-5">
                            <label className={labelClass}>UN/ECE Customs Unit</label>
                            <select
                              value={row.customsMeasureUnit}
                              onChange={(e) =>
                                setCustomsRows((prev) =>
                                  prev.map((r) =>
                                    r.key === row.key
                                      ? { ...r, customsMeasureUnit: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className={`${inputClass} font-mono text-xs`}
                            >
                              {unitChoices.map((u) => (
                                <option key={u.code} value={u.code}>
                                  {u.code} — {u.name}
                                  {u.category === 'package'
                                    ? ' [Package]'
                                    : u.category === 'supplementary'
                                      ? ' [Supplementary]'
                                      : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className={labelClass}>Pkg Scale</label>
                            <input
                              type="number"
                              step="any"
                              min="0.0001"
                              required
                              value={row.packageScaledValueCustoms}
                              onChange={(e) =>
                                setCustomsRows((prev) =>
                                  prev.map((r) =>
                                    r.key === row.key
                                      ? { ...r, packageScaledValueCustoms: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className={labelClass}>Customs Scale</label>
                            <input
                              type="number"
                              step="any"
                              min="0.0001"
                              required
                              value={row.customsScaledValue}
                              onChange={(e) =>
                                setCustomsRows((prev) =>
                                  prev.map((r) =>
                                    r.key === row.key
                                      ? { ...r, customsScaledValue: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                          <div className="sm:col-span-3 flex items-end gap-1.5">
                            <div className="flex-1 min-w-0">
                              <label className={labelClass}>Unit Price</label>
                              <input
                                type="number"
                                step="any"
                                min="0.0001"
                                required
                                value={row.customsUnitPrice}
                                onChange={(e) =>
                                  setCustomsRows((prev) =>
                                    prev.map((r) =>
                                      r.key === row.key
                                        ? { ...r, customsUnitPrice: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Price"
                                className={`${inputClass} tabular-nums`}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setCustomsRows((prev) => prev.filter((r) => r.key !== row.key))
                              }
                              aria-label="Remove customs unit"
                              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {customsFormError && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                  {customsFormError}
                </p>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {filteredCustomsPackUnits.length} of {customsPackUnitOptions.length} customs units ({URA_CUSTOMS_PACKAGE_UNITS.length} pkg · {URA_CUSTOMS_SUPPLEMENTARY_UNITS.length} sup)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomsTarget(null)}
                  className={btnSecondaryClass}
                >
                  Cancel
                </button>
                <button type="submit" className={btnPrimaryClass}>
                  Save Customs Units
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
