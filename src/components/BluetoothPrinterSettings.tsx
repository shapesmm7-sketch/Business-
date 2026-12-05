import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Printer,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Radio,
  Zap,
  Info,
  Bluetooth,
  RefreshCw,
  X,
  Usb,
  Wifi,
  Network,
} from 'lucide-react';
import { ThermalPrinterConnectionType, ThermalPrinterDevice, AppSettings } from '../types';
import {
  BluetoothPrinterService,
  AndroidBluetoothPrinter,
  AndroidUsbPrinter,
} from '../services/bluetoothPrinterService';
import { StorageService } from '../services/storage';

interface BluetoothPrinterSettingsProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: AppSettings) => void;
  onConnected?: (printer: ThermalPrinterDevice) => void;
}

export const BluetoothPrinterSettings: React.FC<BluetoothPrinterSettingsProps> = ({
  settings,
  onUpdateSettings,
  onConnected,
}) => {
  const [activeTab, setActiveTab] = useState<'bluetooth' | 'usb' | 'network'>(() => {
    const conn = settings.defaultPrinter?.connectionType;
    if (conn === 'usb') return 'usb';
    if (conn === 'wifi' || conn === 'ethernet') return 'network';
    return 'bluetooth';
  });
  const [isScanning, setIsScanning] = useState(false);
  const [isPrintingTest, setIsPrintingTest] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);
  const [showDevicePicker, setShowDevicePicker] = useState(false);
  const [discoveredDevices, setDiscoveredDevices] = useState<AndroidBluetoothPrinter[]>([]);
  const [scanStatusNote, setScanStatusNote] = useState<string>('');
  const [connectingAddress, setConnectingAddress] = useState<string | null>(null);

  // USB State
  const [isScanningUsb, setIsScanningUsb] = useState(false);
  const [usbDevices, setUsbDevices] = useState<AndroidUsbPrinter[]>([]);
  const [showUsbPicker, setShowUsbPicker] = useState(false);
  const [usbStatusNote, setUsbStatusNote] = useState<string>('');

  // Wi-Fi / Ethernet (LAN) State
  const [networkMode, setNetworkMode] = useState<'wifi' | 'ethernet'>(() =>
    settings.defaultPrinter?.connectionType === 'ethernet' ? 'ethernet' : 'wifi'
  );
  const [ipAddress, setIpAddress] = useState<string>(
    () => settings.defaultPrinter?.ipAddress || '192.168.1.100'
  );
  const [port, setPort] = useState<string>(
    () => String(settings.defaultPrinter?.port || 9100)
  );
  const [networkPrinterName, setNetworkPrinterName] = useState<string>(
    () =>
      settings.defaultPrinter?.connectionType === 'wifi' ||
      settings.defaultPrinter?.connectionType === 'ethernet'
        ? settings.defaultPrinter.name
        : 'LAN Thermal Printer'
  );
  const [isConnectingNetwork, setIsConnectingNetwork] = useState(false);

  const currentPrinter = settings.defaultPrinter;
  const isAndroidNative = BluetoothPrinterService.isAndroidNative();

  const showToast = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const applySavedPrinter = (printer: ThermalPrinterDevice, message: string) => {
    const updated: AppSettings = {
      ...settings,
      defaultPrinter: printer,
    };
    StorageService.saveSettings(updated);
    onUpdateSettings(updated);
    showToast(message, false);
    onConnected?.(printer);
  };

  // Trigger Native Android Bluetooth Scan OR Web Bluetooth requestDevice
  const handleScanForPrinter = async () => {
    setIsScanning(true);
    try {
      if (isAndroidNative) {
        const res = await BluetoothPrinterService.scanAndroidPrinters();
        if (!res.success) {
          showToast(res.message, true);
          return;
        }
        setDiscoveredDevices(res.devices);
        setScanStatusNote(res.message);
        setShowDevicePicker(true);
        return;
      }

      const res = await BluetoothPrinterService.searchForPrinter(
        currentPrinter?.paperWidth || '58mm'
      );
      if (res.success && res.printer) {
        applySavedPrinter(res.printer, res.message);
      } else {
        showToast(res.message, !res.success);
      }
    } catch (err: any) {
      console.error('Scan error:', err);
      showToast(err.message || 'Error searching for Bluetooth printer', true);
    } finally {
      setIsScanning(false);
    }
  };

  const handleSelectAndroidDevice = async (device: AndroidBluetoothPrinter) => {
    setConnectingAddress(device.address);
    try {
      const res = await BluetoothPrinterService.connectAndroidPrinter(
        device,
        currentPrinter?.paperWidth || '58mm'
      );
      if (res.success && res.printer) {
        setShowDevicePicker(false);
        applySavedPrinter(res.printer, res.message);
      } else {
        showToast(res.message, true);
      }
    } catch (err: any) {
      showToast(err?.message || `Failed to connect to ${device.name}`, true);
    } finally {
      setConnectingAddress(null);
    }
  };

  // USB Thermal Printer Scan & Connect
  const handleScanUsbPrinters = async () => {
    setIsScanningUsb(true);
    try {
      if (isAndroidNative) {
        const res = await BluetoothPrinterService.scanUsbPrinters();
        if (!res.success) {
          showToast(res.message, true);
          return;
        }
        setUsbDevices(res.devices);
        setUsbStatusNote(res.message);
        setShowUsbPicker(true);
        return;
      }

      // Desktop / WebUSB flow
      const res = await BluetoothPrinterService.connectUsbPrinter(
        undefined,
        currentPrinter?.paperWidth || '80mm'
      );
      if (res.success && res.printer) {
        applySavedPrinter(res.printer, res.message);
      } else {
        showToast(res.message, true);
      }
    } catch (err: any) {
      showToast(err?.message || 'USB printer scan failed', true);
    } finally {
      setIsScanningUsb(false);
    }
  };

  const handleSelectUsbDevice = async (dev: AndroidUsbPrinter) => {
    setConnectingAddress(dev.deviceName);
    try {
      const res = await BluetoothPrinterService.connectUsbPrinter(
        dev,
        currentPrinter?.paperWidth || '80mm'
      );
      if (res.success && res.printer) {
        setShowUsbPicker(false);
        applySavedPrinter(res.printer, res.message);
      } else {
        showToast(res.message, true);
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to connect USB printer', true);
    } finally {
      setConnectingAddress(null);
    }
  };

  // Wi-Fi / Ethernet (LAN) Connect
  const handleConnectNetworkPrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanIp = ipAddress.trim();
    const cleanPort = parseInt(port, 10) || 9100;
    if (!cleanIp) {
      showToast('Enter the printer IP address (e.g. 192.168.1.100).', true);
      return;
    }
    setIsConnectingNetwork(true);
    try {
      const res = await BluetoothPrinterService.connectNetworkPrinter({
        host: cleanIp,
        port: cleanPort,
        name: networkPrinterName.trim() || undefined,
        connectionType: networkMode,
        paperWidth: currentPrinter?.paperWidth || '80mm',
      });
      if (res.success && res.printer) {
        applySavedPrinter(res.printer, res.message);
      } else {
        showToast(res.message, true);
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not reach LAN/Wi-Fi printer.', true);
    } finally {
      setIsConnectingNetwork(false);
    }
  };

  // Change paper roll width (58mm vs 80mm)
  const handlePaperWidthChange = (width: '58mm' | '80mm') => {
    if (!currentPrinter) return;
    const updatedPrinter: ThermalPrinterDevice = {
      ...currentPrinter,
      paperWidth: width,
    };
    const updatedSettings = {
      ...settings,
      defaultPrinter: updatedPrinter,
    };
    StorageService.saveSettings(updatedSettings);
    onUpdateSettings(updatedSettings);
    showToast(`Updated paper width to ${width}`);
  };

  // Toggle Auto-Print on save
  const handleToggleAutoPrint = () => {
    if (!currentPrinter) return;
    const nextVal = !currentPrinter.autoPrintOnSave;
    const updatedPrinter: ThermalPrinterDevice = {
      ...currentPrinter,
      autoPrintOnSave: nextVal,
    };
    const updatedSettings = {
      ...settings,
      defaultPrinter: updatedPrinter,
    };
    StorageService.saveSettings(updatedSettings);
    onUpdateSettings(updatedSettings);
    showToast(nextVal ? 'Auto-print on save enabled!' : 'Auto-print on save disabled');
  };

  // Test Print
  const handlePrintTestPage = async () => {
    if (!currentPrinter) {
      showToast('Please connect a Bluetooth, USB, Wi-Fi, or Ethernet thermal printer first.', true);
      return;
    }
    setIsPrintingTest(true);
    try {
      const res = await BluetoothPrinterService.printTestPage(currentPrinter);
      showToast(res.message, !res.success);
    } catch (err: any) {
      showToast(`Test print error: ${err.message || 'Check printer connection'}`, true);
    } finally {
      setIsPrintingTest(false);
    }
  };

  // Remove saved printer
  const handleRemovePrinter = () => {
    const updated = {
      ...settings,
      defaultPrinter: undefined,
    };
    StorageService.saveSettings(updated);
    onUpdateSettings(updated);
    showToast('Saved thermal printer removed');
  };

  const getConnectionBadgeLabel = (conn?: ThermalPrinterConnectionType) => {
    if (conn === 'usb') return 'USB';
    if (conn === 'wifi') return 'Wi-Fi';
    if (conn === 'ethernet') return 'Ethernet LAN';
    return 'Bluetooth';
  };

  return (
    <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
      {/* Toast Alert */}
      {toast && (
        <div className="p-3 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-lg flex items-center gap-2 border border-slate-700 animate-fadeIn">
          {toast.isError ? (
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700/60">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Printer className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span>Thermal Receipt Printer</span>
              <Zap className="w-3.5 h-3.5 text-amber-500" />
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Connect Bluetooth, USB, Wi-Fi, or Ethernet (LAN) ESC/POS printers
            </p>
          </div>
        </div>

        {currentPrinter ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {getConnectionBadgeLabel(currentPrinter.connectionType)} Ready
          </span>
        ) : (
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400">
            Not Configured
          </span>
        )}
      </div>

      {/* Connection Type Mode Tabs */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-100 dark:bg-slate-900/90 p-1 rounded-xl">
        <button
          type="button"
          onClick={() => setActiveTab('bluetooth')}
          className={`py-2 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            activeTab === 'bluetooth'
              ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Bluetooth className="w-3.5 h-3.5" />
          <span>Bluetooth</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('usb')}
          className={`py-2 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            activeTab === 'usb'
              ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Usb className="w-3.5 h-3.5" />
          <span>USB Cable</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('network')}
          className={`py-2 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            activeTab === 'network'
              ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Wifi className="w-3.5 h-3.5" />
          <span>Wi-Fi / LAN</span>
        </button>
      </div>

      {/* TAB 1: BLUETOOTH */}
      {activeTab === 'bluetooth' && (
        <div className="space-y-3">
          <button
            id="btn-discover-bluetooth-printer"
            type="button"
            onClick={handleScanForPrinter}
            disabled={isScanning}
            className="w-full p-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition active:scale-98 cursor-pointer disabled:opacity-50"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Scanning Nearby Bluetooth Printers...</span>
              </>
            ) : (
              <>
                <Radio className="w-4 h-4 text-blue-200 animate-pulse" />
                <span>
                  {currentPrinter?.connectionType === 'bluetooth'
                    ? 'Search & Change Bluetooth Printer'
                    : 'Search & Connect Bluetooth Printer'}
                </span>
              </>
            )}
          </button>

          <div className="p-3 rounded-xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/50 text-[11px] text-blue-900 dark:text-blue-200 leading-relaxed flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1 min-w-0">
              <span className="font-extrabold block">Bluetooth Setup:</span>
              <p>
                Pair your thermal printer (e.g. POS-58, POS-80, MPT-II, Xprinter, GOOJPRT) in{' '}
                <strong>Android Settings &rarr; Bluetooth</strong>, then tap Search above.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USB CABLE */}
      {activeTab === 'usb' && (
        <div className="space-y-3">
          <button
            id="btn-discover-usb-printer"
            type="button"
            onClick={handleScanUsbPrinters}
            disabled={isScanningUsb}
            className="w-full p-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition active:scale-98 cursor-pointer disabled:opacity-50"
          >
            {isScanningUsb ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Detecting Connected USB Printers...</span>
              </>
            ) : (
              <>
                <Usb className="w-4 h-4 text-emerald-100" />
                <span>Scan &amp; Connect USB Thermal Printer</span>
              </>
            )}
          </button>

          <div className="p-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/50 text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed flex items-start gap-2.5">
            <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1 min-w-0">
              <span className="font-extrabold block">USB Direct Printing:</span>
              <p>
                Plug the thermal printer via USB OTG adapter (phone/tablet) or USB cable (PC/Chrome), turn it ON, and tap <strong>Scan &amp; Connect USB Thermal Printer</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: WI-FI / ETHERNET (LAN) */}
      {activeTab === 'network' && (
        <form onSubmit={handleConnectNetworkPrinter} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setNetworkMode('wifi')}
              className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                networkMode === 'wifi'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>Wi-Fi Thermal</span>
            </button>
            <button
              type="button"
              onClick={() => setNetworkMode('ethernet')}
              className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                networkMode === 'ethernet'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>Ethernet (LAN)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2">
              <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                Printer IP Address
              </label>
              <input
                type="text"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="192.168.1.100"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                TCP Port
              </label>
              <input
                type="number"
                min="1"
                max="65535"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="9100"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
              Printer Label (Optional)
            </label>
            <input
              type="text"
              value={networkPrinterName}
              onChange={(e) => setNetworkPrinterName(e.target.value)}
              placeholder="e.g. Kitchen LAN Printer / Counter Wi-Fi"
              className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
            />
          </div>

          <button
            id="btn-connect-network-printer"
            type="submit"
            disabled={isConnectingNetwork}
            className="w-full p-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition active:scale-98 cursor-pointer disabled:opacity-50"
          >
            {isConnectingNetwork ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Testing {networkMode === 'wifi' ? 'Wi-Fi' : 'Ethernet'} Connection...</span>
              </>
            ) : (
              <>
                {networkMode === 'wifi' ? <Wifi className="w-4 h-4" /> : <Network className="w-4 h-4" />}
                <span>Connect &amp; Save {networkMode === 'wifi' ? 'Wi-Fi' : 'Ethernet (LAN)'} Printer</span>
              </>
            )}
          </button>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Ensure your phone/PC is on the same Wi-Fi router or local network as the printer. Standard ESC/POS thermal port is <strong>9100</strong>.
          </p>
        </form>
      )}

      {/* Paired / Connected Printer Details Card */}
      {currentPrinter && (
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                  {currentPrinter.name}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[9px] font-extrabold uppercase">
                  {getConnectionBadgeLabel(currentPrinter.connectionType)}
                </span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono block truncate">
                {currentPrinter.ipAddress
                  ? `${currentPrinter.ipAddress}:${currentPrinter.port || 9100}`
                  : `ID: ${currentPrinter.id}`}
              </span>
            </div>

            <button
              type="button"
              onClick={handleRemovePrinter}
              className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
              title="Remove Printer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {/* Paper Width Selection */}
          <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
              Paper Roll Width
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handlePaperWidthChange('58mm')}
                className={`p-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  currentPrinter.paperWidth === '58mm'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                }`}
              >
                <span>58mm (2 Inch / 32 Cols)</span>
              </button>

              <button
                type="button"
                onClick={() => handlePaperWidthChange('80mm')}
                className={`p-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  currentPrinter.paperWidth === '80mm'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                }`}
              >
                <span>80mm (3 Inch / 48 Cols)</span>
              </button>
            </div>
          </div>

          {/* Auto-Print Toggle */}
          <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                Auto-Print Receipt On Save
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                Automatically trigger thermal print whenever a receipt is issued
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleAutoPrint}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors duration-300 cursor-pointer shrink-0 ${
                currentPrinter.autoPrintOnSave
                  ? 'bg-emerald-600 justify-end'
                  : 'bg-slate-300 dark:bg-slate-600 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>

          {/* Test Print Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handlePrintTestPage}
              disabled={isPrintingTest}
              className="w-full p-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs active:scale-98 disabled:opacity-50"
            >
              {isPrintingTest ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Printing Test Page...</span>
                </>
              ) : (
                <>
                  <Printer className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                  <span>Print Test Receipt Page</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* NATIVE ANDROID BLUETOOTH PRINTER PICKER MODAL */}
      {showDevicePicker && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10050] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[85dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden text-slate-900 dark:text-white my-auto">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Bluetooth className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black">Select Bluetooth Printer</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Paired &amp; nearby thermal printers on your phone
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDevicePicker(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5 flex-1 min-h-0">
              {scanStatusNote && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                  {scanStatusNote}
                </p>
              )}

              {discoveredDevices.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <Printer className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    No Bluetooth printers detected nearby
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    Make sure your thermal printer is powered ON and paired in Android Settings &rarr; Bluetooth, then tap Scan Again.
                  </p>
                </div>
              ) : (
                discoveredDevices.map((dev) => {
                  const isConnecting = connectingAddress === dev.address;
                  const isCurrentlySaved = currentPrinter?.id === dev.address;
                  return (
                    <div
                      key={dev.address}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition ${
                        isCurrentlySaved
                          ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                            {dev.name}
                          </span>
                          {dev.isLikelyPrinter && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[9px] font-bold uppercase">
                              Printer
                            </span>
                          )}
                          {dev.bonded && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold uppercase">
                              Paired
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 block">
                          {dev.address}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectAndroidDevice(dev)}
                        disabled={connectingAddress !== null}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-xs transition active:scale-95 disabled:opacity-50 shrink-0 flex items-center gap-1.5 cursor-pointer"
                      >
                        {isConnecting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Connecting...</span>
                          </>
                        ) : (
                          <span>{isCurrentlySaved ? 'Reconnect' : 'Connect'}</span>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleScanForPrinter}
                disabled={isScanning || connectingAddress !== null}
                className="flex-1 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                {isScanning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Scanning...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Scan Again</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowDevicePicker(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* NATIVE ANDROID USB PRINTER PICKER MODAL */}
      {showUsbPicker && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[10050] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[85dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden text-slate-900 dark:text-white my-auto">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Usb className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black">Select USB Printer</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Connected USB thermal printers
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowUsbPicker(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5 flex-1 min-h-0">
              {usbStatusNote && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                  {usbStatusNote}
                </p>
              )}

              {usbDevices.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <Usb className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    No USB printers detected
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    Connect your USB OTG cable to your thermal printer and make sure it is powered ON.
                  </p>
                </div>
              ) : (
                usbDevices.map((dev) => {
                  const isConnecting = connectingAddress === dev.deviceName;
                  return (
                    <div
                      key={dev.deviceName}
                      className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <span className="text-xs font-black text-slate-900 dark:text-white truncate block">
                          {dev.name || dev.deviceName}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 block">
                          VID:{dev.vendorId} · PID:{dev.productId}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectUsbDevice(dev)}
                        disabled={connectingAddress !== null}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition active:scale-95 disabled:opacity-50 shrink-0 cursor-pointer"
                      >
                        {isConnecting ? 'Connecting...' : 'Connect'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleScanUsbPrinters}
                disabled={isScanningUsb}
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Scan Again</span>
              </button>
              <button
                type="button"
                onClick={() => setShowUsbPicker(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

interface ThermalPrinterSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialError?: string;
  onPrinterConnected?: (printer: ThermalPrinterDevice) => void;
}

export const ThermalPrinterSetupModal: React.FC<ThermalPrinterSetupModalProps> = ({
  isOpen,
  onClose,
  initialError,
  onPrinterConnected,
}) => {
  const [settings, setSettings] = useState<AppSettings>(() => StorageService.getSettings());
  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[10040] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Connect Thermal Printer
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 flex-1 min-h-0">
          {initialError && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{initialError}</span>
            </div>
          )}

          <BluetoothPrinterSettings
            settings={settings}
            onUpdateSettings={(updated) => setSettings(updated)}
            onConnected={(printer) => {
              onPrinterConnected?.(printer);
            }}
          />
        </div>

        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
