import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  RefreshCw,
  Table2,
  UploadCloud,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { IntegrationsService } from '../../services/integrationsService';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { extractGoogleSpreadsheetId, openGoogleSheetsPicker } from '../../utils/googlePicker';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';

type DatasetKey = 'sales' | 'inventory' | 'receipts' | 'customers' | 'expenses' | 'cashbook';

interface DatasetOption {
  id: DatasetKey;
  label: string;
  tabName: string;
  description: string;
}

const DATASET_OPTIONS: DatasetOption[] = [
  { id: 'sales', label: 'Sales History', tabName: 'Sales', description: 'Product sales, totals, profit, and customer names' },
  { id: 'inventory', label: 'Inventory Stock', tabName: 'Inventory', description: 'Products, stock quantities, cost, and selling prices' },
  { id: 'receipts', label: 'Receipts & Invoices', tabName: 'Receipts', description: 'Document numbers, totals, balances, and payment status' },
  { id: 'customers', label: 'Customers', tabName: 'Customers', description: 'Saved customer names, phone numbers, and locations' },
  { id: 'expenses', label: 'Expenses', tabName: 'Expenses', description: 'Recorded business expenses by date and category' },
  { id: 'cashbook', label: 'Cashbook & Transactions', tabName: 'Cashbook', description: 'Money in/out ledger entries and payment methods' },
];

export const GoogleSheetsWorkspace: React.FC<GoogleWorkspaceProps> = ({
  business,
  connection,
  onBack,
  onRefreshStatus,
  onBanner,
  onOAuthConnect,
  onDisconnect,
  isConnecting,
}) => {
  const summary = connection?.lastSummary || {};
  const [spreadsheetId, setSpreadsheetId] = useState<string>(connection?.config?.spreadsheetId || '');
  const [newTitle, setNewTitle] = useState<string>(`${business.name || 'Briivu'} Business Records`);
  const [selectedDataset, setSelectedDataset] = useState<DatasetKey>('sales');
  const [customTabName, setCustomTabName] = useState<string>('Sales');
  const [writeMode, setWriteMode] = useState<'replace' | 'append'>('replace');
  const [activePreviewTab, setActivePreviewTab] = useState<string>(summary.activeTab || '');
  const [sheetData, setSheetData] = useState<any>(summary);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsgState] = useState('');
  const [needsPickerGrant, setNeedsPickerGrant] = useState(false);
  const [needsSheetsReauth, setNeedsSheetsReauth] = useState(false);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const setErrorMsg = (msg: string) => {
    setErrorMsgState(msg);
    if (msg) onBanner('error', msg);
  };

  const buildRowsForDataset = (key: DatasetKey): (string | number)[][] => {
    const currency = business.currency || 'UGX';
    if (key === 'sales') {
      const sales = StorageService.getInventorySales();
      return [
        ['Date', 'Product', 'Qty', 'Unit', `Selling Price (${currency})`, `Total (${currency})`, `Profit (${currency})`, 'Customer', 'Payment'],
        ...sales.slice(0, 1000).map((s) => [
          s.date || s.createdAt?.slice(0, 10) || '',
          s.productName || '',
          s.quantity ?? 0,
          s.unitName || 'unit',
          s.sellingPrice ?? 0,
          s.totalPrice ?? 0,
          s.profit ?? 0,
          s.customerName || 'Walk-in',
          s.paymentMethod || 'Cash',
        ]),
      ];
    }
    if (key === 'inventory') {
      const products = StorageService.getInventoryProducts();
      return [
        ['Item ID', 'Product Name', 'Category', 'Quantity in Stock', 'Unit', `Cost Price (${currency})`, `Selling Price (${currency})`, 'Supplier'],
        ...products.slice(0, 1000).map((p) => [
          p.itemId || '',
          p.name || '',
          p.category || '',
          p.quantity ?? 0,
          p.baseUnit || p.unit || 'pcs',
          p.costPrice ?? 0,
          p.sellingPrice ?? 0,
          p.supplierName || '',
        ]),
      ];
    }
    if (key === 'receipts') {
      const receipts = StorageService.getReceipts();
      return [
        ['Date', 'Type', 'Number', 'Customer', 'Phone', `Subtotal (${currency})`, `Total (${currency})`, `Paid (${currency})`, 'Status', 'Payment Method'],
        ...receipts.slice(0, 1000).map((r) => [
          r.createdAt?.slice(0, 10) || '',
          (r.documentType || 'receipt').toUpperCase(),
          r.receiptNumber || '',
          r.customerName || 'Walk-in',
          r.customerPhone || '',
          r.subtotal ?? 0,
          r.total ?? 0,
          r.amountPaid ?? 0,
          r.paymentStatus || '',
          r.paymentMethod || '',
        ]),
      ];
    }
    if (key === 'customers') {
      const customers = StorageService.getCustomers();
      return [
        ['Name', 'Phone / Contact', 'Email', 'Location', 'Notes', 'Added'],
        ...customers.slice(0, 1000).map((c) => [
          c.name || '',
          c.contact || '',
          c.email || '',
          c.location || '',
          c.notes || '',
          c.createdAt?.slice(0, 10) || '',
        ]),
      ];
    }
    if (key === 'expenses') {
      const expenses = StorageService.getInventoryExpenses();
      return [
        ['Date', 'Title', 'Category', `Amount (${currency})`, 'Notes'],
        ...expenses.slice(0, 1000).map((e) => [
          e.date || e.createdAt?.slice(0, 10) || '',
          e.title || '',
          e.category || 'General',
          e.amount ?? 0,
          e.notes || '',
        ]),
      ];
    }
    const txns = StorageService.getMoneyTransactions();
    return [
      ['Date', 'Type', 'Title', 'Category', `Amount (${currency})`, 'Method', 'Party', 'Reference'],
      ...txns.slice(0, 1000).map((t) => [
        t.date || t.createdAt?.slice(0, 10) || '',
        t.type || '',
        t.title || '',
        t.category || '',
        t.amount ?? 0,
        t.paymentMethod || '',
        t.partyName || '',
        t.referenceNumber || '',
      ]),
    ];
  };

  const rowsToExport = useMemo(() => buildRowsForDataset(selectedDataset), [selectedDataset, business.currency]);
  const recordCount = Math.max(0, rowsToExport.length - 1);

  const handleSelectDataset = (opt: DatasetOption) => {
    setSelectedDataset(opt.id);
    setCustomTabName(opt.tabName);
  };

  const handleCreateWithData = async (withRows: boolean) => {
    setBusyAction('create');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-sheets', 'create', {
      title: newTitle.trim() || `${business.name || 'Briivu'} Export`,
      sheetName: customTabName.trim() || 'Briivu Export',
      rows: withRows ? rowsToExport : [],
    });
    setBusyAction(null);
    if (res.ok && res.result) {
      setSheetData(res.result);
      if (res.result.spreadsheetId) setSpreadsheetId(res.result.spreadsheetId);
      await onRefreshStatus();
      onBanner(
        'success',
        withRows
          ? `Created spreadsheet and exported ${recordCount} ${selectedDataset} records.`
          : 'Created new Google Spreadsheet.'
      );
    } else {
      setErrorMsg(res.error || 'Could not create spreadsheet.');
    }
  };

  const executeExportToExisting = async () => {
    const cleanId = extractGoogleSpreadsheetId(spreadsheetId);
    if (!cleanId) {
      setErrorMsg('Create a new spreadsheet or choose one from Google Drive first.');
      return;
    }
    if (cleanId !== spreadsheetId.trim()) setSpreadsheetId(cleanId);
    if (recordCount === 0) {
      setErrorMsg(`No ${selectedDataset} records found in Briivu yet.`);
      return;
    }
    setBusyAction('export');
    setErrorMsg('');
    setNeedsPickerGrant(false);
    setNeedsSheetsReauth(false);
    const rowsPayload =
      writeMode === 'append' ? rowsToExport.slice(1) : rowsToExport;
    const res = await IntegrationsService.runGoogleAction('google-sheets', 'export_rows', {
      spreadsheetId: cleanId,
      sheetName: customTabName.trim() || 'Briivu Export',
      mode: writeMode,
      rows: rowsPayload,
    });
    setBusyAction(null);
    if (res.ok && res.result) {
      setSheetData(res.result);
      await onRefreshStatus();
      onBanner(
        'success',
        `Exported ${recordCount} records to "${res.result.lastExportedTab || customTabName}".`
      );
    } else {
      setNeedsPickerGrant(Boolean(res.needsPickerGrant));
      setNeedsSheetsReauth(Boolean(res.needsSheetsReauth));
      setErrorMsg(res.error || 'Failed to export rows to Google Sheets.');
    }
  };

  const handleExportToExisting = () => {
    const cleanId = extractGoogleSpreadsheetId(spreadsheetId);
    if (!cleanId) {
      setErrorMsg('Create a new spreadsheet or choose one from Google Drive first.');
      return;
    }
    if (recordCount === 0) {
      setErrorMsg(`No ${selectedDataset} records found in Briivu yet.`);
      return;
    }
    if (writeMode === 'replace') {
      setConfirmReplaceOpen(true);
      return;
    }
    void executeExportToExisting();
  };

  const handleVerifyAndRead = async (tabOverride?: string, idOverride?: string) => {
    const cleanId = extractGoogleSpreadsheetId(idOverride ?? spreadsheetId);
    if (!cleanId) {
      setErrorMsg('Choose a spreadsheet from Google Drive or paste its ID/link to load.');
      return;
    }
    if (cleanId !== spreadsheetId.trim()) setSpreadsheetId(cleanId);
    setBusyAction('fetch');
    setErrorMsg('');
    setNeedsPickerGrant(false);
    setNeedsSheetsReauth(false);
    const res = await IntegrationsService.runGoogleAction('google-sheets', 'fetch', {
      spreadsheetId: cleanId,
      sheetName: tabOverride || activePreviewTab || undefined,
    });
    setBusyAction(null);
    if (res.ok && res.result) {
      setSheetData(res.result);
      if (res.result.activeTab) setActivePreviewTab(res.result.activeTab);
      await onRefreshStatus();
    } else {
      setNeedsPickerGrant(Boolean(res.needsPickerGrant));
      setNeedsSheetsReauth(Boolean(res.needsSheetsReauth));
      setErrorMsg(res.error || 'Could not read spreadsheet.');
    }
  };

  const handleOpenGooglePicker = async (preselectCurrentId = false) => {
    setBusyAction('picker');
    setErrorMsg('');
    setNeedsPickerGrant(false);
    setNeedsSheetsReauth(false);
    try {
      const tokenRes = await IntegrationsService.runGoogleAction('google-sheets', 'picker_token', {});
      if (!tokenRes.ok || !tokenRes.result?.accessToken) {
        setNeedsSheetsReauth(Boolean(tokenRes.needsSheetsReauth));
        setErrorMsg(tokenRes.error || 'Connect Google Sheets first to pick a spreadsheet.');
        return;
      }
      const targetId = preselectCurrentId ? extractGoogleSpreadsheetId(spreadsheetId) : '';
      const picked = await openGoogleSheetsPicker({
        accessToken: tokenRes.result.accessToken,
        appId: tokenRes.result.appId,
        developerKey: tokenRes.result.developerKey,
        fileIds: targetId ? [targetId] : undefined,
        title: targetId ? 'Grant Briivu access to this spreadsheet' : 'Select a Google Spreadsheet',
      });
      if (!picked) return;
      setSpreadsheetId(picked.id);
      setSheetData((prev: any) => ({
        ...(prev || {}),
        spreadsheetId: picked.id,
        spreadsheetUrl: picked.url,
        title: picked.name,
      }));
      onBanner('success', `Selected "${picked.name}". Loading spreadsheet...`);
      await handleVerifyAndRead(undefined, picked.id);
    } catch (err: any) {
      setErrorMsg(String(err?.message || 'Could not open Google Picker.'));
    } finally {
      setBusyAction(null);
    }
  };

  const previewRows: any[][] = Array.isArray(sheetData?.previewRows) && sheetData.previewRows.length > 0
    ? sheetData.previewRows
    : rowsToExport.slice(0, 8);
  const showingLiveSheet = Array.isArray(sheetData?.previewRows) && sheetData.previewRows.length > 0;

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Sheets"
        subtitle="Export Briivu sales, stock, receipts, customers & cashbook to Google Sheets"
        icon={FileSpreadsheet}
        accentBg="bg-green-600 text-white"
        connection={connection}
        isConnecting={isConnecting}
        onBack={onBack}
        onOAuthConnect={onOAuthConnect}
        onDisconnect={onDisconnect}
      />

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span>{errorMsg}</span>
          {needsPickerGrant && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleOpenGooglePicker(true)}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Grant Access in Google Picker</span>
            </button>
          )}
          {needsSheetsReauth && !needsPickerGrant && (
            <button
              type="button"
              disabled={isConnecting}
              onClick={onOAuthConnect}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reconnect Google Sheets
            </button>
          )}
        </div>
      )}

      {/* Spreadsheet Target & Creation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Target Spreadsheet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Create a new spreadsheet here or pick an existing one from Google Drive. Briivu only accesses files you create or select.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                New Spreadsheet Title
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Briivu Business Records"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleCreateWithData(true)}
                className="flex-1 py-2 px-3 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {busyAction === 'create' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus2 className="w-3.5 h-3.5" />}
                <span>Create &amp; Export ({recordCount})</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="space-y-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleOpenGooglePicker(false)}
                className="w-full py-2 px-3 rounded-lg border border-green-600/30 dark:border-green-500/40 bg-green-50/70 dark:bg-green-950/30 hover:bg-green-100/70 dark:hover:bg-green-950/50 disabled:opacity-50 text-green-800 dark:text-green-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busyAction === 'picker' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderOpen className="w-3.5 h-3.5" />}
                <span>Choose from Google Drive</span>
              </button>

              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 pt-1">
                Linked Spreadsheet ID or URL
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={spreadsheetId}
                  onChange={(e) => setSpreadsheetId(e.target.value)}
                  placeholder="Paste Google Sheet URL or ID"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleVerifyAndRead()}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {busyAction === 'fetch' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>Load</span>
                </button>
              </div>
            </div>

            {sheetData?.spreadsheetUrl && (
              <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 truncate">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{sheetData.title || 'Linked Spreadsheet'}</span>
                  </div>
                  {sheetData.lastExportedRows ? (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                      Last export: {sheetData.lastExportedRows} rows in {sheetData.lastExportedTab || 'Sheet'}
                    </p>
                  ) : null}
                </div>
                <a
                  href={sheetData.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:underline"
                >
                  <span>Open Sheet</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Export Briivu Data Builder */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Export Briivu Data to Sheet
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pick a dataset below to sync directly into your Google Spreadsheet.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {recordCount} ready rows
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {DATASET_OPTIONS.map((opt) => {
              const active = selectedDataset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectDataset(opt)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-green-600 bg-green-50/70 dark:bg-green-950/30 dark:border-green-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{opt.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {opt.description}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Sheet Tab Name
              </label>
              <input
                type="text"
                value={customTabName}
                onChange={(e) => setCustomTabName(e.target.value)}
                placeholder="Sales"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Sync Mode
              </label>
              <div className="flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setWriteMode('replace')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    writeMode === 'replace'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Replace Tab
                </button>
                <button
                  type="button"
                  onClick={() => setWriteMode('append')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    writeMode === 'append'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Append Rows
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction !== null || !spreadsheetId.trim()}
              onClick={handleExportToExisting}
              className="py-2 px-4 rounded-lg bg-slate-900 dark:bg-green-600 hover:bg-slate-800 dark:hover:bg-green-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer h-[36px]"
            >
              {busyAction === 'export' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
              <span>Sync to Sheet</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Preview Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Table2 className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {showingLiveSheet ? `Sheet Preview: ${sheetData.activeTab || sheetData.lastExportedTab || 'Tab'}` : `Ready to Export: ${DATASET_OPTIONS.find((d) => d.id === selectedDataset)?.label}`}
            </h3>
          </div>
          {Array.isArray(sheetData?.tabs) && sheetData.tabs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {sheetData.tabs.map((tab: string) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActivePreviewTab(tab);
                    void handleVerifyAndRead(tab);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                    tab === (sheetData.activeTab || activePreviewTab)
                      ? 'bg-green-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            {previewRows.length > 0 && (
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                  {previewRows[0].map((col: any, idx: number) => (
                    <th key={idx} className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {String(col ?? '')}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {previewRows.slice(1).length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, previewRows[0]?.length || 1)} className="py-6 px-4 text-center text-slate-500 dark:text-slate-400">
                    No rows available yet for this selection.
                  </td>
                </tr>
              ) : (
                previewRows.slice(1).map((row: any[], rIdx: number) => (
                  <tr key={rIdx} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800/70 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    {row.map((cell: any, cIdx: number) => (
                      <td key={cIdx} className="py-2 px-3 text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap max-w-[220px] truncate">
                        {String(cell ?? '')}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmActionModal
        open={confirmReplaceOpen}
        title={`Replace "${customTabName.trim() || 'Briivu Export'}" tab?`}
        message={`This will clear and overwrite the existing contents of the "${customTabName.trim() || 'Briivu Export'}" tab in your Google Sheet with ${recordCount} ${selectedDataset} rows. Are you sure you want to continue?`}
        confirmLabel="Replace Tab"
        onCancel={() => setConfirmReplaceOpen(false)}
        onConfirm={() => {
          setConfirmReplaceOpen(false);
          void executeExportToExisting();
        }}
      />
    </div>
  );
};
